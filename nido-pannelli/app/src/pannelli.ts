/** I pannelli NIDO: configurazione delle pagine, invio al pannello e aggiornamento degli stati. */
import type { Home } from './home.js';
import type { Store } from './db.js';
import type { Options } from './config.js';
import { ICONE } from './icone.js';
import { COLORI, COLORI_PAGINE, SFONDI, coloreAttuale, eScenario, maxPulsanti, nomeScenario, vista, type CardCfg, type PulsanteCfg, type TipoCard } from './formato.js';
import { casaBase, casaPerIlPannello, entitaCasa, meteoDi, sanitizzaCasa, type CasaCfg } from './casa.js';
import { barraVuota, calcolaBarra, sanitizzaBarra, testoSemplice, type BarraCfg } from './barra.js';

export interface PaginaCfg { id: string; nome: string; icona: string; colore: string; card: CardCfg[] }
export interface PannelloCfg { pagine: PaginaCfg[]; barra: BarraCfg; casa: CasaCfg }

/** Pagine nel menu del pannello (la sesta voce è Sistema). */
export const MAX_PAGINE = 5;

export interface PannelloInfo {
  slug: string;          // es. "nido_pannello" (servizi esphome.<slug>_dashboard / _stato)
  nome: string;          // es. "nido-pannello"
  trovato: boolean;      // il pannello espone i servizi in Home Assistant
  barra: boolean;        // il firmware ha la barra in alto (azione _barra); il Quadrante non ce l'ha
  meteo: boolean;        // il firmware mostra meteo e scorciatoie scelte (azione _meteo)
  notifiche: boolean;    // il firmware mostra l'elenco delle notifiche (azione _notifiche)
  ultimoInvio: number | null;
  ultimaRichiesta: number | null;
  errore: string | null;
}

/** Valore numerico "assente" per il pannello (il firmware lo legge come NaN). */
const NESSUN_NUMERO = -9999;
const TIPI: TipoCard[] = ['interruttore', 'pulsante', 'sensore', 'tapparella', 'clima', 'scenari'];
const ENTITA = /^[a-z_]+\.[a-z0-9_]+$/, AZIONE = /^[a-z_]+\.[a-z_]+$/;
const vuoto = (): PannelloCfg => ({ pagine: [], barra: barraVuota(), casa: casaBase() });

const idCasuale = () => Math.random().toString(36).slice(2, 10);
const testo = (v: unknown, max: number, def = '') => String(v ?? def).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) || def;

/** Controlla e ripulisce una configurazione arrivata dall'editor. */
export function sanitizza(raw: any): PannelloCfg {
  const pagine: PaginaCfg[] = [];
  const pulsanti = (c: any): PulsanteCfg[] => (Array.isArray(c?.pulsanti) ? c.pulsanti : [])
    .filter((b: any) => ENTITA.test(String(b?.entita)) && AZIONE.test(String(b?.azione))).slice(0, maxPulsanti(!!c?.largo))
    .map((b: any) => ({
      nome: testo(b.nome, 24, 'Scenario'), icona: ICONE[b.icona] ? String(b.icona) : 'play', colore: coloreAttuale(String(b.colore), COLORI[0]),
      azione: String(b.azione).slice(0, 60), entita: String(b.entita).slice(0, 120),
    }));
  for (const p of Array.isArray(raw?.pagine) ? raw.pagine.slice(0, MAX_PAGINE) : []) {
    const card: CardCfg[] = [];
    for (const c of Array.isArray(p?.card) ? p.card.slice(0, 40) : []) {
      const entita = testo(c?.entita, 120);
      if (!/^[a-z_]+\.[a-z0-9_]+$/.test(entita)) continue;
      const tipo = TIPI.includes(c?.tipo) ? c.tipo as TipoCard : 'sensore';
      const colore = coloreAttuale(String(c?.colore), COLORI[0]);
      const azione = testo(c?.azione, 60);
      card.push({
        id: testo(c?.id, 20) || idCasuale(), tipo, entita, nome: testo(c?.nome, 40, entita),
        icona: ICONE[c?.icona] ? String(c.icona) : 'help-circle', colore,
        azione: /^[a-z_]+\.[a-z_]+$/.test(azione) ? azione : '', largo: !!c?.largo,
        passo: [0.1, 0.5, 1].includes(Number(c?.passo)) ? Number(c.passo) : 0.5,
        ...(tipo === 'scenari' ? { pulsanti: pulsanti(c) } : {}),
      });
    }
    pagine.push({ id: testo(p?.id, 20) || idCasuale(), nome: testo(p?.nome, 24, 'Pagina'), icona: ICONE[p?.icona] ? String(p.icona) : 'view-dashboard',
      colore: coloreAttuale(String(p?.colore), COLORI_PAGINE[pagine.length % COLORI_PAGINE.length]), card });
  }
  return { pagine, barra: sanitizzaBarra(raw?.barra ?? {}), casa: sanitizzaCasa(raw?.casa, pagine.map(p => p.id)) };
}

/** La configurazione come la legge il firmware: icone in codice, chiavi brevi. */
export function perIlPannello(cfg: PannelloCfg): string {
  return JSON.stringify({
    v: 2,
    barra: { wifi: cfg.barra.wifi, batteria: cfg.barra.batteria },
    casa: casaPerIlPannello(cfg.casa, cfg.pagine.map(p => p.id)),
    pagine: cfg.pagine.map(p => ({
      nome: p.nome, icona: ICONE[p.icona] ?? ICONE['view-dashboard'], colore: p.colore, sfondo: SFONDI[p.colore] ?? SFONDI['38BDF8'],
      card: p.card.map(c => {
        const o: Record<string, unknown> = { tipo: c.tipo, entita: c.entita, nome: c.nome, icona: ICONE[c.icona] ?? ICONE['help-circle'], colore: c.colore };
        if (c.azione) o.azione = c.azione;
        if (c.largo) o.largo = true;
        if (c.tipo === 'clima') o.passo = c.passo;
        if (c.tipo === 'scenari') o.pulsanti = (c.pulsanti ?? []).map(b => ({ ...b, icona: ICONE[b.icona] ?? ICONE.play }));
        return o;
      }),
    })),
  });
}

const MODALITA = ['select.nido_tapparelle_modalita', 'sensor.nido_tapparelle_modalita'];

/** Come `vista`, ma un pulsante di NIDO Tapparelle risulta attivo quando il suo scenario è in atto. */
export function vistaIn(home: Home, entita: string) {
  const s = home.get(entita), v = vista(s);
  if (!s || !eScenario(entita)) return v;
  const elenco = MODALITA.map(m => home.get(m)?.attributes?.scenari).find(x => typeof x === 'string' && x) as string | undefined;
  const nome = nomeScenario(s).toLowerCase();
  const attivo = !!elenco?.split(';').some(x => { const p = x.split('|'); return p.length >= 3 && p.at(-1) === '1' && p[1].toLowerCase() === nome; });
  return { ...v, attivo };
}

export class Pannelli {
  private cfg = new Map<string, PannelloCfg>();
  private info = new Map<string, PannelloInfo>();
  private timers = new Map<string, NodeJS.Timeout>();
  private inCoda = new Map<string, Set<string>>();
  private invii = new Map<string, Promise<void>>();
  private barraInviata = new Map<string, string>();
  private notificheInviate = new Map<string, string>();
  private meteoInviato = new Map<string, string>();
  private timerBarra?: NodeJS.Timeout;

  constructor(private home: Home, private store: Store, private opts: Options, private log: (m: string) => void) {
    for (const k of store.keys('pannello:')) {
      const slug = k.slice('pannello:'.length);
      const c = store.getSetting<PannelloCfg>(k);
      if (c) this.cfg.set(slug, sanitizza(c));
      this.info.set(slug, this.nuovaInfo(slug, false));
    }
  }

  private nuovaInfo(slug: string, trovato: boolean): PannelloInfo {
    return { slug, nome: slug.replace(/_/g, '-'), trovato, barra: false, meteo: false, notifiche: false, ultimoInvio: null, ultimaRichiesta: null, errore: null };
  }

  /** Cerca i pannelli: dispositivi ESPHome che espongono i servizi <slug>_dashboard e <slug>_stato. */
  async scopri() {
    let servizi: Record<string, Record<string, unknown>> = {};
    try { servizi = await this.home.services(); } catch (e) { this.log(`Elenco dei servizi non disponibile: ${e}`); return; }
    const esp = Object.keys(servizi.esphome ?? {});
    const trovati = esp.filter(s => s.endsWith('_dashboard')).map(s => s.slice(0, -'_dashboard'.length))
      .filter(s => esp.includes(`${s}_stato`))
      .filter(s => !this.opts.pannelli.length || this.opts.pannelli.map(p => p.replace(/-/g, '_')).includes(s));
    for (const s of trovati) if (!this.info.has(s)) { this.info.set(s, this.nuovaInfo(s, true)); this.log(`Trovato il pannello ${s.replace(/_/g, '-')}`); }
    for (const i of this.info.values()) {
      i.trovato = trovati.includes(i.slug);
      i.barra = esp.includes(`${i.slug}_barra`);
      i.meteo = esp.includes(`${i.slug}_meteo`);
      i.notifiche = esp.includes(`${i.slug}_notifiche`);
    }
  }

  elenco() {
    return [...this.info.values()].sort((a, b) => a.slug.localeCompare(b.slug))
      .map(i => ({ ...i, config: this.cfg.get(i.slug) ?? vuoto() }));
  }

  config(slug: string) { return this.cfg.get(slug) ?? vuoto(); }

  salva(slug: string, raw: unknown, chi: string | null) {
    if (!this.info.has(slug)) throw new Error('Pannello sconosciuto');
    const c = sanitizza(raw);
    this.cfg.set(slug, c);
    this.store.setSetting(`pannello:${slug}`, c);
    const nCard = c.pagine.reduce((t, p) => t + p.card.length, 0);
    this.store.log('impostazioni', `${this.info.get(slug)!.nome}: salvate ${c.pagine.length} pagine e ${nCard} card`, chi);
    return c;
  }

  private entitaDi(slug: string) {
    const c = this.config(slug);
    return new Set([...entitaCasa(c.casa), ...c.pagine.flatMap(p => p.card.flatMap(x => [x.entita, ...(x.pulsanti ?? []).map(b => b.entita)]))]);
  }

  /** Manda al pannello configurazione e stati di tutte le entità usate. */
  invia(slug: string, motivo: string): Promise<void> {
    const prec = this.invii.get(slug) ?? Promise.resolve();
    const p = prec.then(() => this.inviaOra(slug, motivo)).catch(() => undefined);
    this.invii.set(slug, p);
    return p;
  }

  private async inviaOra(slug: string, motivo: string) {
    const info = this.info.get(slug);
    if (!info) return;
    try {
      await this.home.callService('esphome', `${slug}_dashboard`, { config: perIlPannello(this.config(slug)) });
      for (const e of this.entitaDi(slug)) await this.inviaStato(slug, e);
      this.barraInviata.delete(slug);
      this.notificheInviate.delete(slug);
      this.meteoInviato.delete(slug);
      await this.inviaMeteo(slug);
      await this.inviaBarra(slug);
      await this.inviaNotifiche(slug);
      info.ultimoInvio = Date.now();
      info.errore = null;
      this.log(`${info.nome}: pagine inviate (${motivo})`);
    } catch (e) {
      info.errore = e instanceof Error ? e.message : String(e);
      this.log(`${info.nome}: invio non riuscito — ${info.errore}`);
      throw e;
    }
  }

  private async inviaStato(slug: string, entita: string) {
    const v = vistaIn(this.home, entita);
    await this.home.callService('esphome', `${slug}_stato`, {
      entita, testo: v.testo, sotto: v.sotto, attivo: v.attivo, numero: v.numero ?? NESSUN_NUMERO,
    });
  }

  /** Meteo e sfondo della pagina Casa, solo se sono cambiati. */
  private async inviaMeteo(slug: string) {
    if (!this.info.get(slug)?.meteo) return;
    const m = meteoDi(this.home, this.config(slug).casa.meteo);
    const dati = { ...m, icona: ICONE[m.icona] ?? '' }, chiave = JSON.stringify(dati);
    if (this.meteoInviato.get(slug) === chiave) return;
    await this.home.callService('esphome', `${slug}_meteo`, dati);
    this.meteoInviato.set(slug, chiave);
  }

  /** Manda gli indicatori solo se sono cambiati. */
  private async inviaBarra(slug: string) {
    if (!this.info.get(slug)?.barra) return;
    const json = JSON.stringify(calcolaBarra(this.home, this.config(slug).barra));
    if (this.barraInviata.get(slug) === json) return;
    await this.home.callService('esphome', `${slug}_barra`, { indicatori: json });
    this.barraInviata.set(slug, json);
  }

  /** Elenco delle notifiche per il pannello (le ultime 10, testo semplice). */
  private async inviaNotifiche(slug: string) {
    if (!this.info.get(slug)?.notifiche) return;
    const fmt = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }); };
    const json = JSON.stringify(this.home.notifiche().slice(0, 10).map(n => ({
      id: n.id, t: testoSemplice(n.titolo || 'Notifica', 60), m: testoSemplice(n.messaggio, 140), o: fmt(n.creata),
    })));
    if (this.notificheInviate.get(slug) === json) return;
    await this.home.callService('esphome', `${slug}_notifiche`, { elenco: json });
    this.notificheInviate.set(slug, json);
  }

  /** Ricalcola meteo, barra e notifiche di tutti i pannelli (raggruppando i cambi ravvicinati). */
  aggiornaBarre() {
    if (this.timerBarra) return;
    this.timerBarra = setTimeout(async () => {
      this.timerBarra = undefined;
      for (const slug of this.info.keys()) {  // anche i pannelli senza pagine salvate hanno il meteo
        if (!this.info.get(slug)?.trovato) continue;
        try { await this.inviaMeteo(slug); await this.inviaBarra(slug); await this.inviaNotifiche(slug); }
        catch (err) { const i = this.info.get(slug); if (i) i.errore = err instanceof Error ? err.message : String(err); }
      }
    }, 800);
  }

  /** Comando arrivato dal pannello (es. chiudere una notifica). */
  async comando(dati: Record<string, any>) {
    if (dati.comando === 'chiudi_notifica' && dati.id) {
      await this.home.callService('persistent_notification', 'dismiss', { notification_id: String(dati.id) });
      this.log(`Notifica chiusa dal pannello ${String(dati.pannello ?? '')}`);
    }
  }

  /** Un'entità è cambiata: aggiorna i pannelli che la mostrano (raggruppando i cambi ravvicinati). */
  cambiata(entita: string) {
    // gli scenari in atto stanno negli attributi della modalità: se cambia, si aggiornano i loro pulsanti
    if (MODALITA.includes(entita)) {
      const usate = new Set([...this.cfg.keys()].flatMap(s => [...this.entitaDi(s)]).filter(eScenario));
      for (const e of usate) this.cambiata(e);
    }
    this.aggiornaBarre();
    for (const slug of this.cfg.keys()) {
      if (!this.info.get(slug)?.trovato || !this.entitaDi(slug).has(entita)) continue;
      const coda = this.inCoda.get(slug) ?? new Set<string>();
      coda.add(entita);
      this.inCoda.set(slug, coda);
      if (this.timers.has(slug)) continue;
      this.timers.set(slug, setTimeout(async () => {
        this.timers.delete(slug);
        const lista = [...(this.inCoda.get(slug) ?? [])];
        this.inCoda.delete(slug);
        for (const e of lista) {
          try { await this.inviaStato(slug, e); }
          catch (err) { const i = this.info.get(slug); if (i) i.errore = err instanceof Error ? err.message : String(err); break; }
        }
      }, 250));
    }
  }

  /** Il pannello si è (ri)collegato a Home Assistant e chiede pagine e stati. */
  async richiesta(dati: Record<string, any>) {
    const slug = String(dati.pannello ?? '').replace(/-/g, '_');
    if (!slug) return;
    if (!this.info.has(slug)) await this.scopri();
    const info = this.info.get(slug);
    if (!info) return;
    info.ultimaRichiesta = Date.now();
    await this.invia(slug, 'richiesta del pannello');
  }
}
