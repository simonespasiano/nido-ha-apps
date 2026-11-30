import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { IncomingMessage } from 'node:http';
import { DATA_DIR, DEMO, PORT, loadOptions } from './config.js';
import { Store } from './db.js';
import { Engine } from './engine.js';
import { HAHome, type Home } from './home.js';
import { DemoHome, DemoLink, seedDemo } from './demo.js';
import { HttpError, MiniServer } from './http.js';
import { Z2MLink, type Link } from './link.js';
import { Bridge } from './bridge.js';
import { statistics } from './stats.js';
import { DAYS, DAYS_LABEL, DAYS_SET, MAX_MEALS, MAX_PORTIONS, SOURCE_LABEL, sanitizeFeeder, sanitizeGlobal, sanitizeMeals, sanitizePet } from './model.js';
import { setupPlancia } from './plancia.js';

const VERSION = '0.1.2';
const here = dirname(fileURLToPath(import.meta.url));
const log = (m: string) => console.log(`[nido-pappa] ${m}`);

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'x';
const who = (req: IncomingMessage) => { const w = req.headers['x-remote-user-display-name'] ?? req.headers['x-remote-user-name']; return (Array.isArray(w) ? w[0] : w) ?? null; };
const bad = (e: unknown) => new HttpError(400, e instanceof Error ? e.message : String(e));
const tryBad = <T>(fn: () => T) => { try { return fn(); } catch (e) { throw bad(e); } };

async function main() {
  const opts = loadOptions();
  const store = new Store(DATA_DIR);
  const home: Home = DEMO ? new DemoHome() : new HAHome(log);
  try { await home.start(); }
  catch (err) { log(`Avvio non riuscito: ${err instanceof Error ? err.message : err}`); process.exit(1); }

  const link: Link = DEMO ? new DemoLink(seedDemo(store)) : new Z2MLink(opts.base_topic, opts.distributori, () => home.mqttService(), log);
  const engine = new Engine(link, home, store, log);
  link.onDevices(() => engine.syncDevices());
  link.onState((id, p) => { try { engine.onState(id, p); } catch (e) { log(`Errore: ${e instanceof Error ? e.stack : e}`); } });
  link.onAvailability((id, on) => engine.onAvailability(id, on));
  link.onDeviceError?.((id, m) => engine.onDeviceError(id, m));
  let linkError: string | null = null;
  try { await link.start(); }
  catch (err) { linkError = err instanceof Error ? err.message : String(err); log(linkError); }
  engine.log(`NIDO Pappa ${VERSION} avviata${DEMO ? ' (demo)' : ''}`);

  const bridge = new Bridge(engine, link instanceof Z2MLink ? link : null, opts.pubblica_in_home_assistant && !DEMO, log);
  bridge.start();

  const tick = () => engine.tick().catch(e => log(`Errore nel ciclo: ${e instanceof Error ? e.stack : e}`));
  setTimeout(tick, 5_000);
  setInterval(tick, 30_000);
  setInterval(() => store.prune(opts.conserva_giorni), 6 * 3_600_000);

  const app = new MiniServer(join(here, '..', 'public'));
  const F = (id: string) => { const f = engine.get(id); if (!f) throw new HttpError(404, 'Distributore non trovato'); return f; };
  const ctx = (req: IncomingMessage, reason: string | null = null) => ({ who: who(req) ?? 'pannello NIDO', reason });

  app.get('/api/overview', () => ({
    version: VERSION, demo: DEMO,
    link: { kind: link.kind, connected: link.connected, bridge: link.bridge, error: linkError, baseTopic: opts.base_topic },
    ha: { connected: home.connected, entities: bridge.mode },
    feeders: engine.list().map(f => engine.view(f)), pets: engine.pets,
    days: DAYS.map(d => ({ id: d, label: DAYS_LABEL[d], set: DAYS_SET[d] })), sources: SOURCE_LABEL,
    limits: { meals: MAX_MEALS, portions: MAX_PORTIONS }, quiet: engine.quiet(),
  }));

  /* ---------- comandi ---------- */
  app.post('/api/feeders/:id/feed', async (p, _q, req, b) => {
    F(p.id);
    try { return { ok: true, message: await engine.feed(p.id, Number(b?.portions), ctx(req, b?.reason ? String(b.reason).slice(0, 40) : null)) }; }
    catch (e) { throw bad(e); }
  });
  app.post('/api/feeders/:id/schedule', (p, _q, req, b) => {
    F(p.id);
    const meals = tryBad(() => sanitizeMeals(b?.meals));
    tryBad(() => engine.setSchedule(p.id, meals, who(req)));
    return { ok: true, meals };
  });
  app.post('/api/feeders/:id/option', (p, _q, req, b) => {
    F(p.id);
    if (!['child_lock', 'led_indicator', 'portion_weight'].includes(b?.key)) throw new HttpError(400, 'Impostazione sconosciuta');
    tryBad(() => engine.setOption(p.id, b.key, b.value, who(req)));
    return { ok: true };
  });
  app.post('/api/feeders/:id/suspend', (p, _q, req, b) => {
    F(p.id);
    const until = b?.until == null || b.until === '' ? null : Number(b.until);
    tryBad(() => engine.suspend(p.id, until, ctx(req, b?.reason ? String(b.reason).slice(0, 60) : null)));
    return { ok: true };
  });
  app.post('/api/feeders/:id/resume', (p, _q, req) => { F(p.id); tryBad(() => engine.resume(p.id, ctx(req))); return { ok: true }; });
  app.post('/api/feeders/:id/skip', (p, _q, req) => { F(p.id); return { ok: true, message: tryBad(() => engine.skipNext(p.id, who(req))) }; });
  app.post('/api/feeders/:id/refill', (p, _q, req, b) => {
    F(p.id);
    if (!['pieno', 'aggiunta', 'livello'].includes(b?.kind)) throw new HttpError(400, 'Tipo di ricarica non valido');
    tryBad(() => engine.refill(p.id, b.kind, b.grams ?? null, who(req)));
    return { ok: true };
  });
  app.post('/api/feeders/:id/maintenance', (p, _q, req, b) => {
    F(p.id);
    if (!['desiccant', 'bowl', 'tank'].includes(b?.what)) throw new HttpError(400, 'Voce non valida');
    engine.setMaintenance(p.id, b.what, who(req));
    return { ok: true };
  });
  app.post('/api/feeders/:id/calibrate/test', async (p, _q, req, b) => {
    F(p.id);
    try { return { ok: true, message: await engine.calibrationTest(p.id, Number(b?.portions ?? 5), who(req) ?? 'pannello NIDO') }; }
    catch (e) { throw bad(e); }
  });
  app.post('/api/feeders/:id/calibrate', (p, _q, req, b) => {
    F(p.id);
    return { ok: true, ...tryBad(() => engine.calibrate(p.id, Number(b?.grams), !!b?.putBack, who(req), b?.portions == null ? null : Number(b.portions))) };
  });
  app.post('/api/feeders/:id/calibrate/reset', (p, _q, req) => { F(p.id); engine.calibrationReset(p.id, who(req)); return { ok: true }; });
  app.post('/api/feeders/:id/settings', async (p, _q, req, b) => {
    const f = F(p.id);
    const next = tryBad(() => sanitizeFeeder(b ?? {}, f.settings));
    engine.saveFeeder(p.id, next);
    engine.log(`Impostazioni modificate${who(req) ? ` — da ${who(req)}` : ''}`, p.id, 'impostazioni', who(req));
    // le porzioni del pulsante si scrivono sul distributore con conferma, anche se sembrano già giuste
    if (b?.buttonPortions != null && f.online !== false) {
      try { await engine.setButtonPortions(p.id, next.buttonPortions, who(req)); }
      catch (e) { return { ok: true, settings: next, warning: `Salvato, ma ${e instanceof Error ? e.message.toLowerCase() : e}; NIDO riprova da solo` }; }
    }
    return { ok: true, settings: next };
  });
  app.post('/api/feeders/:id/refresh', (p) => {
    const f = F(p.id);
    if (link instanceof Z2MLink) link.get(f.dev.friendly, ['portions_per_day', 'weight_per_day', 'error', 'mode', 'schedule', 'child_lock', 'led_indicator', 'serving_size', 'portion_weight']);
    return { ok: true };
  });
  app.get('/api/feeders/:id/feedings', (p, q) => {
    F(p.id);
    const days = Math.min(365, Math.max(1, Number(q.get('days') ?? 7)));
    return store.feedings(Date.now() - days * 86_400_000, Date.now() + 1, p.id).reverse();
  });
  app.post('/api/feedings/:id/delete', (p, _q, req) => {
    store.deleteFeeding(Number(p.id));
    engine.log(`Pasto cancellato dallo storico${who(req) ? ` — da ${who(req)}` : ''}`, null, 'impostazioni', who(req));
    engine.emit('feeding');
    return { ok: true };
  });

  /* ---------- animali ---------- */
  app.post('/api/pets', (_p, _q, req, b) => {
    const id = b?.id && engine.pets.some(x => x.id === b.id) ? String(b.id) : (() => {
      let base = slug(String(b?.name ?? 'animale')), id = base, n = 2;
      while (engine.pets.some(x => x.id === id)) id = `${base}_${n++}`;
      return id;
    })();
    const pet = tryBad(() => sanitizePet(b, id));
    const list = engine.pets.filter(x => x.id !== id);
    const idx = engine.pets.findIndex(x => x.id === id);
    list.splice(idx < 0 ? list.length : idx, 0, pet);
    engine.savePets(list);
    engine.log(`Scheda di ${pet.name} salvata${who(req) ? ` — da ${who(req)}` : ''}`, pet.feeder, 'impostazioni', who(req));
    return { ok: true, pet };
  });
  app.post('/api/pets/:id/delete', (p, _q, req) => {
    const pet = engine.pets.find(x => x.id === p.id);
    if (!pet) throw new HttpError(404, 'Animale non trovato');
    engine.savePets(engine.pets.filter(x => x.id !== p.id));
    engine.log(`Scheda di ${pet.name} eliminata${who(req) ? ` — da ${who(req)}` : ''}`, pet.feeder, 'impostazioni', who(req));
    return { ok: true };
  });

  /* ---------- impostazioni, avvisi ---------- */
  app.get('/api/settings', async () => ({ global: engine.global, notifyServices: await home.notifyServices() }));
  app.post('/api/settings', (_p, _q, req, b) => {
    const g = tryBad(() => sanitizeGlobal(b ?? {}, engine.global));
    engine.saveGlobal(g);
    engine.log(`Avvisi e notifiche modificati${who(req) ? ` — da ${who(req)}` : ''}`, null, 'impostazioni', who(req));
    return { ok: true, global: g };
  });
  app.post('/api/notify/test', async (_p, _q, _r, b) => {
    const list: string[] = Array.isArray(b?.services) ? b.services.map(String) : engine.global.notify;
    if (!list.length) throw new HttpError(400, 'Scegli almeno un servizio di notifica');
    const errors: string[] = [];
    for (const s of list) { try { await home.notify(s, 'NIDO Pappa', 'Notifica di prova: gli avvisi del distributore arriveranno così.', 'test'); } catch (e) { errors.push(`${s}: ${e instanceof Error ? e.message : e}`); } }
    if (errors.length) throw new HttpError(400, errors.join(' · '));
    return { ok: true };
  });

  /* ---------- diario e statistiche ---------- */
  app.get('/api/events', (_p, q) => store.events(Math.min(1000, Number(q.get('limit') ?? 300)), q.get('feeder') || undefined, q.get('kind') || undefined));
  app.get('/api/stats', (_p, q) => {
    const f = F(q.get('feeder') ?? '');
    const days = Math.min(365, Math.max(1, Number(q.get('days') ?? 14)));
    const target = engine.petsOf(f.dev.ieee).reduce((s, p) => s + (p.dailyGrams ?? 0), 0) || null;
    return { ...statistics(store, f.dev.ieee, days, target), gpp: engine.gpp(f), planned: engine.view(f).today.planned };
  });
  app.get('/api/data', () => store.counts());
  app.post('/api/data/reset', (_p, _q, req, b) => {
    if (b?.confirm !== 'CANCELLA') throw new HttpError(400, 'Conferma mancante');
    store.reset();
    engine.log(`Storico, diario e ricariche azzerati${who(req) ? ` — da ${who(req)}` : ''}`);
    return store.counts();
  });

  if (DEMO) app.post('/api/demo/simulate', (_p, _q, _r, b) => { (link as DemoLink).simulate(String(b?.kind)); return { ok: true }; });

  await app.listen(PORT);
  log(`Interfaccia in ascolto sulla porta ${PORT}`);

  if (!DEMO && opts.plancia !== false)
    setupPlancia({ addon: 'nido_pappa', urlPath: 'nido-pappa', title: 'NIDO Pappa', icon: 'mdi:bowl-mix', cardDir: join(here, '..', 'plancia'), log }).catch(e => log(`Plancia: ${e}`));
}

main();
