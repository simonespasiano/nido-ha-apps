import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { IncomingMessage } from 'node:http';
import { DATA_DIR, DEMO, ESPHOME_DIR, PORT, loadOptions } from './config.js';
import { Firmware } from './firmware.js';
import { Store } from './db.js';
import { HAHome, type Home } from './home.js';
import { DemoHome } from './demo.js';
import { HttpError, MiniServer } from './http.js';
import { MAX_PAGINE, Pannelli, vistaIn } from './pannelli.js';
import { PRESET } from './barra.js';
import { datiQuadrante } from './quadrante.js';
import { paginePronte, paginaScenari } from './pronte.js';
import { PAGINE_FISSE, casaBase, meteoDi, sanitizzaCasa } from './casa.js';
import { ICONE } from './icone.js';
import { COLORI, COLORI_PAGINE, SFONDI, azioniPossibili, proposta, pulsanteProposto } from './formato.js';

const VERSION = '0.6.0';
const here = dirname(fileURLToPath(import.meta.url));
const log = (m: string) => console.log(`[nido-pannelli] ${m}`);
const who = (req: IncomingMessage) => { const w = req.headers['x-remote-user-display-name'] ?? req.headers['x-remote-user-name']; return (Array.isArray(w) ? w[0] : w) ?? null; };

/** Domini che ha senso mettere su un pannello. */
const DOMINI = new Set(['light', 'switch', 'input_boolean', 'fan', 'cover', 'climate', 'sensor', 'binary_sensor', 'script', 'scene',
  'button', 'input_button', 'lock', 'media_player', 'person', 'weather', 'automation', 'select', 'input_select', 'number', 'input_number', 'update', 'siren', 'humidifier']);

async function main() {
  const opts = loadOptions();
  const store = new Store(DATA_DIR);
  const home: Home = DEMO ? new DemoHome() : new HAHome(log);
  const pannelli = new Pannelli(home, store, opts, log);
  const firmware = new Firmware({ token: opts.github_token, repo: opts.firmware_repo, ramo: opts.firmware_ramo, cartella: ESPHOME_DIR, dati: DATA_DIR }, log);

  home.onEvent('esphome.nido_pannelli_richiesta', d => { pannelli.richiesta(d).catch(e => log(`Errore richiesta: ${e}`)); });
  home.onEvent('esphome.nido_pannelli_comando', d => { pannelli.comando(d).catch(e => log(`Errore comando: ${e}`)); });
  home.onNotifiche(() => pannelli.aggiornaBarre());
  try { await home.start(); }
  catch (err) { log(`Avvio non riuscito: ${err instanceof Error ? err.message : err}`); process.exit(1); }

  home.onChange(e => pannelli.cambiata(e));
  await pannelli.scopri();
  setInterval(() => pannelli.scopri().catch(() => undefined), 5 * 60_000);
  // All'avvio dell'app ogni pannello riceve subito le sue pagine
  setTimeout(() => {
    for (const p of pannelli.elenco()) if (p.trovato) pannelli.invia(p.slug, 'avvio dell\'app');
  }, 3000);
  log(`NIDO Pannelli ${VERSION} avviata${DEMO ? ' (demo)' : ''} — ${pannelli.elenco().length} pannelli`);

  const app = new MiniServer(join(here, '..', 'public'));

  app.get('/api/overview', () => ({
    version: VERSION, demo: DEMO, ha: { kind: home.kind, connected: home.connected },
    pannelli: pannelli.elenco(), icone: Object.keys(ICONE), colori: COLORI, sfondi: SFONDI, coloriPagine: COLORI_PAGINE, maxPagine: MAX_PAGINE, preset: PRESET,
    notifiche: home.notifiche().length, pagineFisse: PAGINE_FISSE, casaBase: casaBase(),
  }));

  // Stati delle pagine fisse del pannello, per l'anteprima
  app.get('/api/quadrante', (_p, q) => datiQuadrante(home, (q.get('p') ?? '').replace(/[^a-z0-9_]/g, '')));

  // Meteo di Casa con le scelte dell'editor, anche se non sono ancora salvate
  app.get('/api/meteo', (_p, q) => meteoDi(home, sanitizzaCasa({ meteo: { entita: q.get('e'), temperatura: q.get('t'), umidita: q.get('u') } }, []).meteo));

  app.get('/api/entities', () => home.states()
    .filter(s => DOMINI.has(s.entity_id.split('.')[0]))
    .map(s => ({
      entita: s.entity_id, nome: String(s.attributes?.friendly_name ?? s.entity_id), dominio: s.entity_id.split('.')[0],
      area: home.areaOf(s.entity_id), vista: vistaIn(home, s.entity_id), proposta: proposta(s), pulsante: pulsanteProposto(s), azioni: azioniPossibili(s.entity_id),
    }))
    .sort((a, b) => (a.area ?? '~').localeCompare(b.area ?? '~', 'it') || a.nome.localeCompare(b.nome, 'it')));

  app.get('/api/stati', (_p, q) => {
    const list = (q.get('e') ?? '').split(',').filter(Boolean).slice(0, 300);
    return Object.fromEntries(list.map(e => [e, vistaIn(home, e)]));
  });

  app.post('/api/pannelli/:slug', async (p, _q, req, b) => {
    let cfg;
    try { cfg = pannelli.salva(p.slug, b, who(req)); } catch (e) { throw new HttpError(400, e instanceof Error ? e.message : String(e)); }
    try { await pannelli.invia(p.slug, 'salvataggio'); }
    catch { return { ok: true, config: cfg, inviato: false }; }
    const info = pannelli.elenco().find(x => x.slug === p.slug);
    return { ok: true, config: cfg, inviato: !info?.errore };
  });

  app.post('/api/pannelli/:slug/invia', async p => {
    await pannelli.invia(p.slug, 'invio manuale');
    const info = pannelli.elenco().find(x => x.slug === p.slug);
    if (info?.errore) throw new HttpError(502, info.errore);
    return { ok: true };
  });

  // Pagine pronte costruite con le entità trovate (non salvate: le carica l'editor)
  app.get('/api/pronte', () => paginePronte(home));
  app.get('/api/pronte/scenari', () => ({ pagina: paginaScenari(home) }));

  app.post('/api/scopri', async () => { await pannelli.scopri(); return { ok: true, pannelli: pannelli.elenco() }; });

  // Prova di un'azione dall'anteprima (stesso comando che manderebbe il pannello)
  app.post('/api/prova', async (_p, _q, _req, b) => {
    const [domain, service] = String(b?.azione ?? '').split('.');
    const entita = String(b?.entita ?? '');
    if (!domain || !service || !/^[a-z_]+\.[a-z0-9_]+$/.test(entita)) throw new HttpError(400, 'Azione non valida');
    await home.callService(domain, service, { entity_id: entita });
    return { ok: true };
  });

  app.get('/api/diario', () => ({ log: store.logs(100) }));

  // Firmware: ultima versione su GitHub e copia nella cartella di ESPHome
  app.get('/api/firmware', (_p, q) => firmware.stato(q.get('forza') === '1'));
  app.post('/api/firmware/scarica', async (_p, _q, req) => {
    const r = await firmware.scarica();
    store.log('firmware', `Firmware ${r.commit.sha.slice(0, 7)} copiato in ESPHome (${r.file} file)`, who(req));
    return { ...r, stato: await firmware.stato() };
  });

  await app.listen(PORT);
  log(`Interfaccia su http://localhost:${PORT}`);
}

main().catch(err => { console.error(err); process.exit(1); });
