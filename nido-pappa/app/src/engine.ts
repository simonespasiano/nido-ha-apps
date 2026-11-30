/**
 * Il cuore di NIDO Pappa: stato dei distributori, riconoscimento dei pasti, comandi, programma a bordo,
 * crocchette rimaste, pasti saltati, manutenzione e avvisi.
 */
import type { Store, Feeding } from './db.js';
import type { Home } from './home.js';
import type { FeederDevice, Link } from './link.js';
import {
  DAYS_LABEL, DEFAULT_FEEDER, DEFAULT_GLOBAL, MAX_PORTIONS, SOURCE_LABEL, dayKey, mealTime, occurrences, parseMeals, plannedPortions,
  sanitizeFeeder, type FeederSettings, type GlobalSettings, type Maintenance, type Meal, type Pet, type Source, type Suspension,
} from './model.js';

export const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const hm = (ts: number) => new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const g0 = (g: number) => `${Math.round(g)} g`;
const portionsTxt = (n: number) => `${n} ${n === 1 ? 'porzione' : 'porzioni'}`;
const minutesOf = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

export interface Ctx { who: string | null; reason: string | null }

export interface Feeder {
  dev: FeederDevice;
  online: boolean | null;
  offlineSince: number | null;
  state: Record<string, any>;
  lastSeen: number | null;
  settings: FeederSettings;
}

interface Counters { day: string; portions: number; weight: number | null; ts: number }
interface Pending { ieee: string; ts: number; who: string | null; reason: string | null; portions: number }
/** una pesata: porzioni erogate davvero e grammi sulla bilancia */
export interface Weighing { ts: number; portions: number; grams: number; per: number }
/** prova di calibrazione in corso: porzioni chieste e, quando il distributore le conferma, quelle erogate */
export interface CalTest { ts: number; requested: number; dispensed: number | null; feedingId: number | null }
export interface Calibration { test: CalTest | null; history: Weighing[] }
export const MAX_WEIGHINGS = 5;
type Listener = (what: string) => void;

export class Engine {
  readonly feeders = new Map<string, Feeder>();
  global: GlobalSettings;
  pets: Pet[];
  private pending: Pending[] = [];
  private ownWrites = new Map<string, number>(); // `${ieee}:${chiave}` → istante dell'ultima scrittura di NIDO
  private listeners: Listener[] = [];
  private startedAt = Date.now();
  /** ultimo valore di porzioni pubblicato da Zigbee2MQTT per distributore, con l'istante */
  private servingEcho = new Map<string, { v: number | null; ts: number }>();
  /** ultimo errore di scrittura segnalato da Zigbee2MQTT per distributore */
  private writeError = new Map<string, { ts: number; message: string }>();
  /** distributore occupato da un comando (dall'invio fino al ripristino del pulsante) */
  private busy = new Map<string, number>();
  /** chi aspetta la fine di un'erogazione */
  private waiters = new Map<string, ((portions: number) => void)[]>();
  /** ultima volta che NIDO ha riscritto le porzioni del pulsante */
  private asserted = new Map<string, number>();

  constructor(readonly link: Link, readonly home: Home, readonly store: Store, private logFn: (m: string) => void) {
    this.global = { ...DEFAULT_GLOBAL, ...(store.getSetting<GlobalSettings>('global') ?? {}) };
    this.global.alerts = { ...DEFAULT_GLOBAL.alerts, ...(this.global.alerts ?? {}) };
    this.pets = store.getSetting<Pet[]>('pets') ?? [];
  }

  /* ---------- utilità ---------- */
  on(cb: Listener) { this.listeners.push(cb); }
  emit(what: string) { this.listeners.forEach(cb => { try { cb(what); } catch { /* ignora */ } }); }

  log(message: string, feeder: string | null = null, kind = 'sistema', who: string | null = null) {
    this.store.insertEvent({ ts: Date.now(), feeder, kind, message, who });
    this.logFn(`${feeder ? `[${this.nameOf(feeder)}] ` : ''}${message}`);
    this.emit('event');
  }

  list() { return [...this.feeders.values()]; }
  get(ieee: string) { return this.feeders.get(ieee); }
  must(ieee: string) { const f = this.feeders.get(ieee); if (!f) throw new Error('Distributore non trovato'); return f; }
  nameOf(ieee: string | Feeder) { const f = typeof ieee === 'string' ? this.feeders.get(ieee) : ieee; return f ? f.settings.name || f.dev.friendly : String(ieee); }

  private key(k: string, ieee: string) { return `${k}:${ieee}`; }
  private getS<T>(k: string, ieee: string, def: T): T { return this.store.getSetting<T>(this.key(k, ieee)) ?? def; }
  private setS(k: string, ieee: string, v: unknown) { this.store.setSetting(this.key(k, ieee), v); }

  /** grammi di una porzione: quelli misurati con la bilancia, altrimenti quelli impostati sul distributore */
  gpp(f: Feeder): number { return f.settings.calibratedGrams ?? num(f.state.portion_weight) ?? 0; }
  meals(f: Feeder): Meal[] { return parseMeals(f.state.schedule); }
  suspension(f: Feeder): Suspension | null { return this.getS<Suspension | null>('suspend', f.dev.ieee, null); }
  maintenance(f: Feeder): Maintenance { return this.getS<Maintenance>('maint', f.dev.ieee, { desiccant: null, bowl: null, tank: null }); }
  scheduleActive(f: Feeder) { return f.state.mode !== 'manual'; }

  /* ---------- dispositivi ---------- */
  syncDevices() {
    const seen = new Set<string>();
    for (const d of this.link.devices()) {
      seen.add(d.ieee);
      const cur = this.feeders.get(d.ieee);
      if (cur) { cur.dev = d; continue; }
      const known = this.store.getSetting<boolean>(this.key('known', d.ieee));
      const settings = { ...DEFAULT_FEEDER, ...(this.getS<Partial<FeederSettings>>('feeder', d.ieee, {})) };
      this.feeders.set(d.ieee, { dev: d, online: null, offlineSince: null, state: {}, lastSeen: null, settings });
      if (!known) {
        this.setS('known', d.ieee, true);
        this.setS('missedChecked', d.ieee, Date.now());
        this.log(`Nuovo distributore trovato: ${d.friendly} (${d.model})`, d.ieee, 'dispositivi');
      }
    }
    for (const id of [...this.feeders.keys()]) if (!seen.has(id)) this.feeders.delete(id);
    this.emit('devices');
  }

  saveFeeder(ieee: string, s: FeederSettings) {
    const f = this.must(ieee);
    f.settings = s;
    this.setS('feeder', ieee, s);
    this.emit('settings');
  }

  saveGlobal(g: GlobalSettings) { this.global = g; this.store.setSetting('global', g); this.emit('settings'); }
  savePets(p: Pet[]) { this.pets = p; this.store.setSetting('pets', p); this.emit('settings'); }
  petsOf(ieee: string) { return this.pets.filter(p => p.feeder === ieee || (!p.feeder && this.feeders.size === 1)); }

  /* ---------- messaggi da Zigbee2MQTT ---------- */
  onAvailability(ieee: string, online: boolean) {
    const f = this.feeders.get(ieee);
    if (!f || f.online === online) { if (f) f.online = online; return; }
    const was = f.online;
    f.online = online;
    if (!online) { f.offlineSince = Date.now(); if (was !== null) this.log('Distributore non raggiungibile da Zigbee2MQTT', ieee, 'connessione'); }
    else {
      const notified = this.getS<boolean>('offlineNotified', ieee, false);
      if (was === false) this.log(`Di nuovo raggiungibile${f.offlineSince ? ` dopo ${((m: number) => m === 1 ? "1 minuto" : `${m} minuti`)(Math.max(1, Math.round((Date.now() - f.offlineSince) / 60_000)))}` : ''}`, ieee, 'connessione');
      if (notified) { this.setS('offlineNotified', ieee, false); this.notify('offline', `${this.nameOf(f)} è di nuovo raggiungibile`, 'Il distributore risponde di nuovo.', false, `offline_${ieee}`); }
      f.offlineSince = null;
    }
    this.emit('state');
  }

  onState(ieee: string, p: Record<string, any>) {
    const f = this.feeders.get(ieee);
    if (!f) return;
    const prev = f.state;
    f.state = { ...prev, ...p };
    if ('serving_size' in p) this.servingEcho.set(ieee, { v: num(p.serving_size), ts: Date.now() });
    f.lastSeen = Date.now();
    if (f.online === null) f.online = true;
    this.detectFeeding(f, p);
    // problema segnalato dal distributore (crocchette incastrate o finite)
    if (p.error === true && prev.error !== true) {
      this.log('Il distributore segnala un problema di erogazione: crocchette incastrate o serbatoio vuoto', ieee, 'errore');
      this.notify('error', `${this.nameOf(f)}: problema di erogazione`, 'Il distributore segnala un errore: controlla che le crocchette non siano incastrate e che il serbatoio non sia vuoto.', true, `error_${ieee}`);
    } else if (p.error === false && prev.error === true) this.log('Problema di erogazione risolto', ieee, 'errore');
    // modifiche fatte fuori da NIDO (app Aqara, Zigbee2MQTT, pulsanti)
    if ('schedule' in p && prev.schedule !== undefined && JSON.stringify(p.schedule) !== JSON.stringify(prev.schedule) && !this.recentOwn(ieee, 'schedule'))
      this.log(`Programma cambiato fuori da NIDO: ${this.describeMeals(parseMeals(p.schedule))}`, ieee, 'programma');
    if ('mode' in p && prev.mode !== undefined && p.mode !== prev.mode && !this.recentOwn(ieee, 'mode')) {
      this.log(p.mode === 'manual' ? 'Programma disattivato fuori da NIDO (modalità manuale)' : 'Programma riattivato fuori da NIDO', ieee, 'programma');
      if (p.mode === 'schedule' && this.suspension(f)) this.setS('suspend', ieee, null);
    }
    for (const [k, on, off, label] of [['child_lock', 'LOCK', 'UNLOCK', 'Blocco dei tasti'], ['led_indicator', 'ON', 'OFF', 'Spegnimento notturno del LED']] as const)
      if (k in p && prev[k] !== undefined && p[k] !== prev[k] && !this.recentOwn(ieee, k)) this.log(`${label} ${p[k] === on ? 'attivato' : p[k] === off ? 'disattivato' : p[k]} fuori da NIDO`, ieee, 'impostazioni');
    if (p.update?.state === 'available' && prev.update?.state !== 'available')
      this.log(`Aggiornamento del firmware disponibile${p.update.latest_version ? ` (${p.update.latest_version})` : ''}: si installa da Zigbee2MQTT → OTA`, ieee, 'dispositivi');
    this.emit('state');
  }

  /** Zigbee2MQTT segnala che una scrittura sul distributore non è riuscita */
  onDeviceError(ieee: string, message: string) {
    if (!this.feeders.has(ieee)) return;
    this.writeError.set(ieee, { ts: Date.now(), message });
    this.logFn(`[${this.nameOf(ieee)}] Zigbee2MQTT: ${message}`);
  }

  private recentOwn(ieee: string, k: string) { return Date.now() - (this.ownWrites.get(`${ieee}:${k}`) ?? 0) < 60_000; }
  private own(ieee: string, ...keys: string[]) { for (const k of keys) this.ownWrites.set(`${ieee}:${k}`, Date.now()); }

  /**
   * Un pasto si riconosce dall'aumento del contatore "porzioni di oggi" del distributore.
   * Il contatore riparte da zero a mezzanotte: se scende, le porzioni nuove sono il valore attuale.
   */
  private detectFeeding(f: Feeder, p: Record<string, any>) {
    const portions = num(p.portions_per_day);
    if (portions == null) return;
    const weight = num(p.weight_per_day);
    const ieee = f.dev.ieee, now = Date.now();
    const c = this.getS<Counters | null>('counters', ieee, null);
    this.setS('counters', ieee, { day: dayKey(now), portions, weight, ts: now } satisfies Counters);
    if (!c) return; // primo valore: è il punto di partenza
    let delta = 0, dw: number | null = null;
    if (portions > c.portions) { delta = portions - c.portions; dw = weight != null && c.weight != null ? weight - c.weight : null; }
    else if (portions < c.portions) { delta = portions; dw = weight; }
    if (delta <= 0) return;
    const late = now - c.ts > 15 * 60_000 && now - this.startedAt < 120_000;
    this.recordFeeding(f, delta, dw, (p.feeding_source as Source) ?? 'manual', late);
  }

  private recordFeeding(f: Feeder, portions: number, deltaWeight: number | null, src: Source, late = false) {
    const ieee = f.dev.ieee, now = Date.now();
    let source: Source = ['schedule', 'manual', 'remote'].includes(src) ? src : 'manual';
    // comando partito da NIDO (o da Home Assistant tramite NIDO): chi e perché
    const pi = this.pending.findIndex(x => x.ieee === ieee && now - x.ts < 120_000);
    let who: string | null = null, reason: string | null = null;
    let asked: number | null = null;
    if (pi >= 0 && source !== 'schedule') { ({ who, reason } = this.pending[pi]); asked = this.pending[pi].portions; this.pending.splice(pi, 1); source = 'remote'; }
    const gpp = this.gpp(f);
    const grams = f.settings.calibratedGrams ? portions * f.settings.calibratedGrams : deltaWeight != null && deltaWeight > 0 ? deltaWeight : portions * gpp;
    let planned: number | null = null;
    if (source === 'schedule') {
      const near = occurrences(this.meals(f), now - 20 * 60_000, now + 5 * 60_000).sort((a, b) => Math.abs(a.ts - now) - Math.abs(b.ts - now))[0];
      planned = near?.ts ?? null;
    }
    const fd: Feeding = { ts: now, feeder: ieee, portions, grams: Math.round(grams * 10) / 10, source, who, reason, planned };
    fd.id = this.store.insertFeeding(fd);
    if (reason === 'calibrazione') {
      const c = this.calibration(f);
      if (c.test && c.test.dispensed == null) this.setS('calib', ieee, { ...c, test: { ...c.test, dispensed: portions, feedingId: fd.id } });
    }
    const what = source === 'schedule' ? `programma${planned ? ` delle ${hm(planned)}` : ''}` : source === 'remote' ? `a distanza${who ? ` da ${who}` : ''}${reason ? ` (${reason})` : ''}` : 'pulsante sul distributore';
    this.log(`${portionsTxt(portions)}${grams ? ` (≈ ${g0(grams)})` : ''} — ${what}${late ? ' · rilevato all\'avvio di NIDO' : ''}`, ieee, 'pasto', who);
    this.waiters.get(ieee)?.splice(0).forEach(w => w(portions));
    // il distributore ha erogato un numero di porzioni diverso da quello atteso: lo si dice subito e si corregge il pulsante
    const expected = asked ?? (source === 'manual' && !this.busy.has(ieee) ? f.settings.buttonPortions : null);
    if (expected != null && portions !== expected) {
      const msg = source === 'manual'
        ? `Il pulsante ha erogato ${portionsTxt(portions)} invece di ${expected}: NIDO lo riporta a ${portionsTxt(expected)}`
        : `Chieste ${portionsTxt(expected)}, il distributore ne ha erogate ${portions}`;
      this.log(msg, ieee, 'errore');
      this.notify('error', `${this.nameOf(f)}: porzioni diverse da quelle chieste`, `${msg} (≈ ${g0(grams)}).`, true, `mismatch_${ieee}`);
      if (source === 'manual') this.asserted.delete(ieee);
    }
    if (source === 'manual' && this.global.alerts.manual) {
      const ppl = this.home.people();
      const nobody = ppl.length > 0 && !ppl.some(x => x.home);
      this.notify('manual', `${this.nameOf(f)}: pulsante premuto`, `Erogate ${portionsTxt(portions)}${grams ? ` (≈ ${g0(grams)})` : ''} con il pulsante sul distributore${nobody ? ', mentre in casa non c\'è nessuno' : ''}.`, false, `manual_${ieee}`);
    }
    this.emit('feeding');
  }

  /* ---------- comandi ---------- */
  private send(f: Feeder, payload: Record<string, unknown>) {
    this.own(f.dev.ieee, ...Object.keys(payload));
    this.link.set(f.dev.friendly, payload);
  }

  todayGrams(ieee: string) {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    return this.store.feedings(d.getTime(), Date.now() + 1, ieee).filter(x => x.reason !== 'calibrazione').reduce((s, x) => s + x.grams, 0);
  }

  isBusy(ieee: string) { const t = this.busy.get(ieee); return t != null && Date.now() - t < 120_000; }

  /**
   * Imposta le porzioni sul distributore e aspetta la conferma di Zigbee2MQTT. Non si fida mai del valore
   * già in memoria: il C1 può non applicare una scrittura (ad esempio mentre il motore gira) e allora il valore
   * in memoria non è quello vero.
   */
  private async setServing(f: Feeder, n: number) {
    const ieee = f.dev.ieee, t0 = Date.now();
    this.send(f, { serving_size: n });
    const step = this.link.kind === 'demo' ? 20 : 100;
    for (let waited = 0; waited < 6000; waited += step) {
      await sleep(step);
      const err = this.writeError.get(ieee);
      if (err && err.ts >= t0 && /serving_size/.test(err.message)) throw new Error('Il distributore non ha accettato il numero di porzioni');
      const echo = this.servingEcho.get(ieee);
      if (echo && echo.ts >= t0 && echo.v === n) { await sleep(this.link.kind === 'demo' ? 20 : 400); return; }
    }
    throw new Error('Il distributore non ha confermato il numero di porzioni');
  }

  private waitDispense(ieee: string, ms: number): Promise<number | null> {
    return new Promise(resolve => {
      const done = (p: number | null) => { clearTimeout(t); const l = this.waiters.get(ieee) ?? []; const i = l.indexOf(cb); if (i >= 0) l.splice(i, 1); resolve(p); };
      const cb = (p: number) => done(p);
      const t = setTimeout(() => done(null), ms);
      this.waiters.set(ieee, [...(this.waiters.get(ieee) ?? []), cb]);
    });
  }

  async feed(ieee: string, portions: number, ctx: Ctx, opts: { ignoreLimit?: boolean } = {}) {
    const f = this.must(ieee);
    const n = Math.round(portions);
    if (!(n >= 1 && n <= MAX_PORTIONS)) throw new Error(`Porzioni da 1 a ${MAX_PORTIONS}`);
    if (f.online === false) throw new Error('Il distributore non è raggiungibile');
    if (this.isBusy(ieee)) throw new Error('Il distributore sta ancora erogando il comando precedente: riprova tra qualche secondo');
    const gpp = this.gpp(f);
    if (!opts.ignoreLimit && f.settings.maxDailyGrams > 0 && gpp > 0 && this.todayGrams(ieee) + n * gpp > f.settings.maxDailyGrams)
      throw new Error(`Supererebbe il limite di ${f.settings.maxDailyGrams} g al giorno (oggi già ${g0(this.todayGrams(ieee))})`);
    this.busy.set(ieee, Date.now());
    try {
      // sempre: le porzioni giuste, confermate, prima di erogare. Senza conferma non si eroga.
      await this.setServing(f, n);
    } catch (e) {
      this.busy.delete(ieee);
      this.log(`Comando di ${portionsTxt(n)} non inviato: ${e instanceof Error ? e.message.toLowerCase() : e}`, ieee, 'errore', ctx.who);
      throw e;
    }
    this.pending.push({ ieee, ts: Date.now(), who: ctx.who, reason: ctx.reason, portions: n });
    const dispensed = this.waitDispense(ieee, (this.link.kind === 'demo' ? 3_000 : 20_000) + n * 4_000);
    this.send(f, { feed: 'START' });
    this.log(`Comando inviato: ${portionsTxt(n)}${ctx.who ? ` — da ${ctx.who}` : ''}`, ieee, 'comando', ctx.who);
    // il pulsante torna alle sue porzioni solo a erogazione finita (con il motore in funzione il C1 può ignorare la scrittura)
    void this.afterFeed(f, n, dispensed);
    return `Erogo ${portionsTxt(n)}${gpp ? ` (≈ ${g0(n * gpp)})` : ''}`;
  }

  private async afterFeed(f: Feeder, n: number, dispensed: Promise<number | null>) {
    const ieee = f.dev.ieee;
    try {
      const got = await dispensed;
      if (got == null) this.log(`Il distributore non ha confermato l'erogazione di ${portionsTxt(n)}`, ieee, 'errore');
      await sleep(this.link.kind === 'demo' ? 50 : 2_000);
      await this.restoreButton(f);
    } finally { this.busy.delete(ieee); this.emit('state'); }
  }

  /** riporta il pulsante alle porzioni delle impostazioni, con conferma e fino a 3 tentativi */
  private async restoreButton(f: Feeder, silent = true) {
    const want = f.settings.buttonPortions;
    let last: unknown = null;
    for (let i = 0; i < 3; i++) {
      try { await this.setServing(f, want); this.asserted.set(f.dev.ieee, Date.now()); if (!silent) this.log(`Il pulsante eroga ${portionsTxt(want)}`, f.dev.ieee, 'impostazioni'); return true; }
      catch (e) { last = e; await sleep(this.link.kind === 'demo' ? 50 : 5_000); }
    }
    this.log(`Non riesco a riportare il pulsante a ${portionsTxt(want)} (${last instanceof Error ? last.message.toLowerCase() : last}): il pulsante potrebbe erogarne un numero diverso`, f.dev.ieee, 'errore');
    this.notify('error', `${this.nameOf(f)}: porzioni del pulsante da controllare`, `NIDO non riesce a riportare il pulsante a ${portionsTxt(want)}. Controlla il distributore.`, true, `button_${f.dev.ieee}`);
    return false;
  }

  /** porzioni del pulsante cambiate dalle impostazioni */
  async setButtonPortions(ieee: string, n: number, who: string | null) {
    const f = this.must(ieee);
    if (this.isBusy(ieee)) throw new Error('Il distributore sta erogando: riprova tra qualche secondo');
    f.settings = sanitizeFeeder({ buttonPortions: n }, f.settings);
    this.setS('feeder', ieee, f.settings);
    this.busy.set(ieee, Date.now());
    try {
      await this.setServing(f, f.settings.buttonPortions);
      this.asserted.set(ieee, Date.now());
      this.log(`Il pulsante eroga ${portionsTxt(f.settings.buttonPortions)}${who ? ` — da ${who}` : ''}`, ieee, 'impostazioni', who);
    } finally { this.busy.delete(ieee); this.emit('settings'); }
  }

  setSchedule(ieee: string, meals: Meal[], who: string | null) {
    const f = this.must(ieee);
    if (f.online === false) throw new Error('Il distributore non è raggiungibile');
    this.send(f, { schedule: meals });
    f.state.schedule = meals; // Zigbee2MQTT lo conferma subito dopo
    this.log(`Programma salvato sul distributore: ${this.describeMeals(meals)}${who ? ` — da ${who}` : ''}`, ieee, 'programma', who);
    this.setS('missedChecked', ieee, Date.now());
    this.emit('state');
  }

  describeMeals(meals: Meal[]) {
    if (!meals.length) return 'nessun pasto';
    return meals.map(m => `${mealTime(m)} ×${m.size}${m.days === 'everyday' ? '' : ` (${DAYS_LABEL[m.days]})`}`).join(', ');
  }

  setOption(ieee: string, key: 'child_lock' | 'led_indicator' | 'portion_weight', value: string | number, who: string | null) {
    const f = this.must(ieee);
    const ok = key === 'child_lock' ? ['LOCK', 'UNLOCK'].includes(String(value))
      : key === 'led_indicator' ? ['ON', 'OFF'].includes(String(value))
      : Number(value) >= 1 && Number(value) <= 20;
    if (!ok) throw new Error('Valore non valido');
    const v = typeof value === 'number' ? Math.round(value) : value;
    this.send(f, { [key]: v });
    f.state[key] = v;
    const label: Record<string, string> = {
      child_lock: v === 'LOCK' ? 'Tasti del distributore bloccati' : 'Tasti del distributore sbloccati',
      led_indicator: v === 'ON' ? 'LED spento di notte (21–9)' : 'LED sempre acceso',
      portion_weight: `Peso della porzione sul distributore: ${v} g`,
    };
    this.log(`${label[key]}${who ? ` — da ${who}` : ''}`, ieee, 'impostazioni', who);
    this.emit('state');
  }

  /** Sospende il programma (il distributore passa in modalità manuale), fino a un istante o a tempo indeterminato. */
  suspend(ieee: string, until: number | null, ctx: Ctx) {
    const f = this.must(ieee);
    if (until != null && until <= Date.now()) throw new Error('L\'orario di fine è già passato');
    this.send(f, { mode: 'manual' });
    f.state.mode = 'manual';
    this.setS('suspend', ieee, { until, reason: ctx.reason ?? 'sospeso', who: ctx.who, since: Date.now() } satisfies Suspension);
    this.log(`Programma sospeso${until ? ` fino a ${new Date(until).toLocaleString('it-IT', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}${ctx.reason ? ` (${ctx.reason})` : ''}${ctx.who ? ` — da ${ctx.who}` : ''}`, ieee, 'programma', ctx.who);
    this.emit('state');
  }

  resume(ieee: string, ctx: Ctx) {
    const f = this.must(ieee);
    this.send(f, { mode: 'schedule' });
    f.state.mode = 'schedule';
    this.setS('suspend', ieee, null);
    this.setS('missedChecked', ieee, Date.now());
    this.log(`Programma riattivato${ctx.reason ? ` (${ctx.reason})` : ''}${ctx.who ? ` — da ${ctx.who}` : ''}`, ieee, 'programma', ctx.who);
    this.emit('state');
  }

  nextMeals(f: Feeder, n = 3, from = Date.now()) {
    const s = this.suspension(f);
    return occurrences(this.meals(f), from, from + 8 * 86_400_000)
      .map(o => ({ ts: o.ts, size: o.meal.size, skipped: !this.scheduleActive(f) && (!s || s.until == null || o.ts < s.until) }))
      .slice(0, n);
  }

  skipNext(ieee: string, who: string | null) {
    const f = this.must(ieee);
    if (!this.scheduleActive(f)) throw new Error('Il programma è già sospeso');
    const next = this.nextMeals(f, 1)[0];
    if (!next) throw new Error('Nessun pasto in programma');
    this.suspend(ieee, next.ts + 2 * 60_000, { who, reason: `salta il pasto delle ${hm(next.ts)}` });
    return `Salto il pasto delle ${hm(next.ts)}`;
  }

  /* ---------- serbatoio ---------- */
  /** consumo medio al giorno: dai pasti degli ultimi 14 giorni, o dal programma se non ci sono ancora dati */
  perDay(f: Feeder) {
    const now = Date.now();
    const since = now - 14 * 86_400_000;
    // le prove di calibrazione non sono cibo per l'animale: non entrano nel consumo medio
    const list = this.store.feedings(since, now + 1, f.dev.ieee).filter(x => x.reason !== 'calibrazione');
    const first = list[0]?.ts;
    if (first && now - first > 2 * 86_400_000) {
      const days = (now - Math.max(since, first)) / 86_400_000;
      return { grams: list.reduce((s, x) => s + x.grams, 0) / days, from: 'storico' as const };
    }
    const meals = this.meals(f);
    let tot = 0;
    for (let i = 0; i < 7; i++) tot += plannedPortions(meals, now + i * 86_400_000).portions;
    return { grams: this.scheduleActive(f) ? tot / 7 * this.gpp(f) : 0, from: 'programma' as const };
  }

  tank(f: Feeder) {
    const r = this.store.lastRefill(f.dev.ieee);
    const per = this.perDay(f);
    if (!r) return { known: false as const, perDay: per.grams, perDayFrom: per.from, capacity: f.settings.capacityGrams };
    const used = this.store.gramsSince(f.dev.ieee, r.ts);
    const level = Math.max(0, r.levelAfter - used);
    const pct = Math.min(100, level / f.settings.capacityGrams * 100);
    const daysLeft = per.grams > 0 ? level / per.grams : null;
    return {
      known: true as const, level: Math.round(level), pct: Math.round(pct), capacity: f.settings.capacityGrams,
      perDay: per.grams, perDayFrom: per.from, daysLeft, emptyAt: daysLeft != null ? Date.now() + daysLeft * 86_400_000 : null,
      used: Math.round(used), refill: r,
      low: pct <= f.settings.lowPct || (daysLeft != null && daysLeft <= f.settings.lowDays),
    };
  }

  refill(ieee: string, kind: 'pieno' | 'aggiunta' | 'livello', grams: number | null, who: string | null) {
    const f = this.must(ieee);
    const t = this.tank(f);
    const cur = t.known ? t.level : 0;
    const cap = f.settings.capacityGrams;
    let after: number;
    if (kind === 'pieno') after = cap;
    else {
      const g = num(grams);
      if (g == null || g < 0 || g > 5000) throw new Error('Indica i grammi');
      after = kind === 'aggiunta' ? Math.min(cap, cur + g) : Math.min(cap, g);
    }
    this.store.insertRefill({ ts: Date.now(), feeder: ieee, kind, grams: kind === 'pieno' ? cap - cur : kind === 'aggiunta' ? Number(grams) : after, levelAfter: after, who });
    this.setS('lowNotified', ieee, false);
    this.log(kind === 'pieno' ? `Serbatoio riempito (≈ ${g0(cap)})` : kind === 'aggiunta' ? `Aggiunte crocchette: ${g0(Number(grams))} (ora ≈ ${g0(after)})` : `Crocchette nel serbatoio: ${g0(after)}`, ieee, 'serbatoio', who);
    this.emit('state');
  }

  setMaintenance(ieee: string, what: keyof Maintenance, who: string | null) {
    const f = this.must(ieee);
    const m = { ...this.maintenance(f), [what]: Date.now() };
    this.setS('maint', ieee, m);
    this.setS(`maintNotified_${what}`, ieee, null);
    const label = { desiccant: 'Essiccante cambiato', bowl: 'Ciotola lavata', tank: 'Serbatoio lavato' }[what];
    this.log(`${label}${who ? ` — da ${who}` : ''}`, ieee, 'manutenzione', who);
    this.emit('state');
  }

  maintenanceView(f: Feeder) {
    const m = this.maintenance(f), now = Date.now();
    const item = (k: keyof Maintenance, days: number, label: string) => {
      const last = m[k];
      const due = days > 0 && last ? last + days * 86_400_000 : null;
      return { key: k, label, last, days, due, overdue: days > 0 && (!last || (due != null && due <= now)) && !!last, never: !last && days > 0 };
    };
    return [item('desiccant', f.settings.desiccantDays, 'Essiccante'), item('bowl', f.settings.bowlDays, 'Ciotola'), item('tank', f.settings.tankDays, 'Serbatoio')];
  }

  calibration(f: Feeder): Calibration { return this.getS<Calibration>('calib', f.dev.ieee, { test: null, history: [] }); }

  /** eroga le porzioni di prova: non contano come pasto e il numero erogato lo conferma il distributore */
  async calibrationTest(ieee: string, portions: number, who: string | null) {
    const f = this.must(ieee);
    const c = this.calibration(f);
    // la prova si registra prima del comando: la conferma del distributore può arrivare subito
    this.setS('calib', ieee, { ...c, test: { ts: Date.now(), requested: Math.round(portions), dispensed: null, feedingId: null } });
    try { return await this.feed(ieee, portions, { who, reason: 'calibrazione' }, { ignoreLimit: true }); }
    catch (e) { this.setS('calib', ieee, c); throw e; }
    finally { this.emit('state'); }
  }

  /**
   * Una pesata. Le porzioni sono quelle che il distributore ha confermato per la prova in corso
   * (o quelle indicate, se le crocchette sono uscite in un altro modo). Il valore usato è la media
   * pesata delle ultime pesate: più pesate, valore più stabile.
   */
  calibrate(ieee: string, grams: number, putBack: boolean, who: string | null, portions?: number | null) {
    const f = this.must(ieee);
    const c = this.calibration(f);
    if (c.test && c.test.dispensed == null && Date.now() - c.test.ts < 60_000) throw new Error('Il distributore non ha ancora confermato le porzioni erogate: aspetta qualche secondo');
    const n = Math.round(Number(c.test?.dispensed ?? portions));
    const g = Number(grams);
    if (!(n >= 1 && n <= MAX_PORTIONS)) throw new Error(c.test ? 'Il distributore non ha confermato l\'erogazione: indica quante porzioni sono uscite' : 'Indica quante porzioni hai pesato');
    if (!(g > 0 && g < 500)) throw new Error('Indica i grammi pesati');
    const per = g / n;
    if (per < 0.5 || per > 40) throw new Error(`${(Math.round(per * 10) / 10).toString().replace('.', ',')} g a porzione non è plausibile: controlla la tara e ripeti la pesata`);
    const history = [...c.history, { ts: Date.now(), portions: n, grams: Math.round(g * 10) / 10, per: Math.round(per * 100) / 100 }].slice(-MAX_WEIGHINGS);
    const avg = history.reduce((s, w) => s + w.grams, 0) / history.reduce((s, w) => s + w.portions, 0);
    f.settings = sanitizeFeeder({ calibratedGrams: avg }, f.settings);
    this.setS('feeder', ieee, f.settings);
    const dev = Math.min(20, Math.max(1, Math.round(avg)));
    try { if (num(f.state.portion_weight) !== dev) { this.send(f, { portion_weight: dev }); f.state.portion_weight = dev; } } catch { /* si aggiorna al prossimo collegamento */ }
    // il pasto di prova prende i grammi veri; se le crocchette tornano nel serbatoio, tornano anche nel conto
    if (c.test?.feedingId) this.store.updateFeedingGrams(c.test.feedingId, Math.round(g * 10) / 10);
    const t = this.tank(f);
    if (putBack && t.known) this.store.insertRefill({ ts: Date.now(), feeder: ieee, kind: 'aggiunta', grams: g, levelAfter: Math.min(f.settings.capacityGrams, t.level + g), who });
    this.setS('calib', ieee, { test: null, history } satisfies Calibration);
    const fmt = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');
    this.log(`Pesata: ${portionsTxt(n)} = ${fmt(g)} g → ${fmt(per)} g a porzione${history.length > 1 ? `; media di ${history.length} pesate ${fmt(avg)} g` : ''} (sul distributore ${dev} g)`, ieee, 'impostazioni', who);
    this.emit('state');
    return { per, avg, history };
  }

  /** cancella le pesate e torna al peso impostato sul distributore */
  calibrationReset(ieee: string, who: string | null) {
    const f = this.must(ieee);
    this.setS('calib', ieee, { test: null, history: [] } satisfies Calibration);
    f.settings = { ...f.settings, calibratedGrams: null };
    this.setS('feeder', ieee, f.settings);
    this.log(`Calibrazione azzerata: si usa il peso del distributore (${num(f.state.portion_weight) ?? '?'} g)${who ? ` — da ${who}` : ''}`, ieee, 'impostazioni', who);
    this.emit('state');
  }

  calibrationView(f: Feeder) {
    const c = this.calibration(f);
    const h = c.history;
    const pers = h.map(w => w.per);
    const mean = pers.length ? pers.reduce((a, b) => a + b, 0) / pers.length : null;
    // differenza fra le pesate (scarto massimo dalla media, in %): dice se le porzioni sono regolari
    const spread = mean && pers.length > 1 ? Math.round(Math.max(...pers.map(p => Math.abs(p - mean))) / mean * 100) : null;
    const stale = c.test && c.test.dispensed == null && Date.now() - c.test.ts > 60_000;
    return { test: stale ? { ...c.test, dispensed: null, failed: true } : c.test, history: h, spread, max: MAX_WEIGHINGS };
  }

  /* ---------- giornata ---------- */
  today(f: Feeder) {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    const start = d.getTime(), end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const feeds = this.store.feedings(start, end, f.dev.ieee);
    const occ = occurrences(this.meals(f), start, end - 1);
    const s = this.suspension(f);
    const used = new Set<number>();
    const now = Date.now();
    const missedAfter = f.settings.missedAfterMin * 60_000;
    const slots = occ.map(o => {
      const hit = feeds.find(x => !used.has(x.id!) && x.source === 'schedule' && Math.abs(x.ts - o.ts) < Math.max(missedAfter, 5 * 60_000) + 60_000);
      if (hit) used.add(hit.id!);
      const inSusp = !!s && s.since <= o.ts + 60_000 && (s.until == null || o.ts < s.until);
      const skipped = !hit && (inSusp || (!s && !this.scheduleActive(f) && o.ts > now));
      const status = hit ? 'fatto' : skipped ? 'saltato_voluto' : o.ts + missedAfter < now ? 'mancato' : o.ts <= now ? 'in_corso' : 'previsto';
      return { ts: o.ts, size: o.meal.size, status, feeding: hit ?? null };
    });
    const extra = feeds.filter(x => !used.has(x.id!));
    const grams = feeds.filter(x => x.reason !== 'calibrazione').reduce((a, x) => a + x.grams, 0);
    const portions = feeds.filter(x => x.reason !== 'calibrazione').reduce((a, x) => a + x.portions, 0);
    const plan = plannedPortions(this.meals(f), start + 12 * 3_600_000);
    return { slots, extra, grams, portions, planned: { ...plan, grams: plan.portions * this.gpp(f) } };
  }

  view(f: Feeder) {
    const s = f.state;
    const last = this.store.lastFeeding(f.dev.ieee);
    const pets = this.petsOf(f.dev.ieee);
    const target = pets.reduce((a, p) => a + (p.dailyGrams ?? 0), 0) || null;
    return {
      id: f.dev.ieee, name: this.nameOf(f), friendly: f.dev.friendly, dev: f.dev,
      online: f.online, offlineSince: f.offlineSince, lastSeen: f.lastSeen, linkquality: num(s.linkquality),
      mode: s.mode ?? null, scheduleActive: this.scheduleActive(f), suspension: this.suspension(f),
      childLock: s.child_lock ?? null, led: s.led_indicator ?? null, servingSize: num(s.serving_size), portionWeight: num(s.portion_weight),
      error: s.error === true, counters: { portions: num(s.portions_per_day), weight: num(s.weight_per_day) },
      update: s.update ?? null, meals: this.meals(f), next: this.nextMeals(f, 4), gpp: this.gpp(f),
      last, lastText: last ? SOURCE_LABEL[last.source] : null,
      today: this.today(f), tank: this.tank(f), maintenance: this.maintenanceView(f),
      pets, target, settings: f.settings, calibration: this.calibrationView(f), busy: this.isBusy(f.dev.ieee),
    };
  }

  /* ---------- controlli periodici ---------- */
  async tick() {
    const now = Date.now();
    for (const f of this.list()) {
      const ieee = f.dev.ieee;
      // fine della sospensione
      const s = this.suspension(f);
      if (s?.until != null && now >= s.until && f.online !== false) { try { this.resume(ieee, { who: null, reason: s.reason.startsWith('salta') ? 'pasto saltato, si riprende' : 'fine della sospensione' }); } catch { /* ritenta */ } }
      this.checkMissed(f, now);
      // ogni ora (e all'avvio) NIDO riscrive le porzioni del pulsante: una scrittura persa non resta mai a lungo
      if (f.online && f.lastSeen && !this.isBusy(ieee) && now - (this.asserted.get(ieee) ?? 0) > 3_600_000) {
        this.asserted.set(ieee, now);
        this.busy.set(ieee, now);
        const was = num(f.state.serving_size);
        this.restoreButton(f).then(ok => { if (ok && was != null && was !== f.settings.buttonPortions) this.log(`Pulsante riportato a ${portionsTxt(f.settings.buttonPortions)} (il distributore era a ${was})`, ieee, 'impostazioni'); })
          .finally(() => this.busy.delete(ieee));
      }
      // distributore offline da più di 5 minuti
      if (f.online === false && f.offlineSince && now - f.offlineSince > 5 * 60_000 && !this.getS<boolean>('offlineNotified', ieee, false)) {
        this.setS('offlineNotified', ieee, true);
        this.notify('offline', `${this.nameOf(f)} non risponde`, `Il distributore non è raggiungibile da ${hm(f.offlineSince)}. Il programma a bordo continua a funzionare se è alimentato, ma NIDO non può confermare i pasti.`, true, `offline_${ieee}`);
      }
      // crocchette in esaurimento
      const t = this.tank(f);
      if (t.known && t.low && !this.getS<boolean>('lowNotified', ieee, false)) {
        const msg = t.level <= 0 ? 'Il serbatoio potrebbe essere vuoto.' : `Restano circa ${g0(t.level)} (${t.pct}%)${t.daysLeft != null ? `, per ${((d: number) => d === 1 ? '1 giorno' : `${d} giorni`)(Math.max(0, Math.floor(t.daysLeft)))}` : ''}.`;
        if (await this.notify('low', `${this.nameOf(f)}: crocchette in esaurimento`, `${msg} Quando lo riempi, toccalo in NIDO Pappa.`, false, `low_${ieee}`)) {
          this.setS('lowNotified', ieee, true);
          this.log(`Crocchette in esaurimento. ${msg}`, ieee, 'serbatoio');
        }
      }
      // manutenzione
      for (const m of this.maintenanceView(f)) {
        if (!m.overdue) continue;
        const k = `maintNotified_${m.key}`;
        if (this.getS<string | null>(k, ieee, null) === dayKey(now)) continue;
        const txt = { desiccant: 'è ora di cambiare la bustina di essiccante nel coperchio', bowl: 'è ora di lavare la ciotola', tank: 'è ora di lavare il serbatoio' }[m.key];
        if (await this.notify('maintenance', `${this.nameOf(f)}: manutenzione`, `${txt[0].toUpperCase()}${txt.slice(1)} (ultima volta ${new Date(m.last!).toLocaleDateString('it-IT')}).`, false, `maint_${m.key}_${ieee}`))
          this.setS(k, ieee, dayKey(now));
      }
    }
    await this.dailySummary(now);
    this.emit('tick');
  }

  private checkMissed(f: Feeder, now: number) {
    const ieee = f.dev.ieee;
    const after = f.settings.missedAfterMin * 60_000;
    const from = Math.max(this.getS<number>('missedChecked', ieee, now), now - 12 * 3_600_000);
    const to = now - after;
    if (to <= from) return;
    const occ = occurrences(this.meals(f), from + 1, to);
    this.setS('missedChecked', ieee, to);
    if (!this.scheduleActive(f)) return;
    for (const o of occ) {
      const hit = this.store.feedings(o.ts - 5 * 60_000, o.ts + after + 60_000, ieee).some(x => x.reason !== 'calibrazione' && (x.source === 'schedule' || Math.abs(x.ts - o.ts) < 3 * 60_000));
      if (hit) continue;
      const why = f.online === false ? 'il distributore non era raggiungibile' : f.state.error ? 'il distributore segnala un problema di erogazione' : 'il distributore non ha segnalato nessuna erogazione';
      this.log(`Pasto delle ${hm(o.ts)} (${portionsTxt(o.meal.size)}) non confermato: ${why}`, ieee, 'saltato');
      this.notify('missed', `${this.nameOf(f)}: pasto delle ${hm(o.ts)} non confermato`, `${why[0].toUpperCase()}${why.slice(1)}. Controlla il distributore o dai il pasto da NIDO Pappa.`, true, `missed_${ieee}`);
      this.emit('missed');
    }
  }

  private async dailySummary(now: number) {
    const a = this.global.alerts;
    if (!a.summary || !this.list().length) return;
    const d = new Date(now);
    if (d.getHours() * 60 + d.getMinutes() < minutesOf(a.summaryAt)) return;
    if (this.store.getSetting<string>('summarySent') === dayKey(now)) return;
    const lines = this.list().map(f => {
      const t = this.today(f), tk = this.tank(f);
      const pets = this.petsOf(f.dev.ieee).map(p => p.name).join(' e ');
      const target = this.petsOf(f.dev.ieee).reduce((s, p) => s + (p.dailyGrams ?? 0), 0);
      const miss = t.slots.filter(x => x.status === 'mancato').length;
      return `${pets || this.nameOf(f)}: ${g0(t.grams)} in ${t.slots.filter(x => x.status === 'fatto').length + t.extra.length} pasti${target ? ` su ${target} g` : ''}${miss ? `, ${miss} non confermati` : ''}${tk.known ? ` · crocchette ≈ ${g0(tk.level)}${tk.daysLeft != null ? ` (${Math.floor(tk.daysLeft)} giorni)` : ''}` : ''}`;
    });
    await this.notify('summary', 'NIDO Pappa — oggi', lines.join('\n'), false, 'summary');
    this.store.setSetting('summarySent', dayKey(now));
  }

  /** Invia una notifica ai servizi scelti. Gli avvisi non urgenti aspettano la fine delle ore di silenzio. */
  async notify(kind: keyof GlobalSettings['alerts'], title: string, message: string, urgent: boolean, tag?: string): Promise<boolean> {
    const a = this.global.alerts;
    if (a[kind] === false) return true;
    if (!urgent && this.quiet()) return false;
    for (const svc of this.global.notify) {
      try { await this.home.notify(svc, title, message, tag); }
      catch (e) { this.logFn(`Notifica a ${svc} non riuscita: ${e instanceof Error ? e.message : e}`); }
    }
    return true;
  }

  quiet(now = Date.now()) {
    const d = new Date(now), m = d.getHours() * 60 + d.getMinutes();
    const f = minutesOf(this.global.alerts.quietFrom), t = minutesOf(this.global.alerts.quietTo);
    return f === t ? false : f < t ? m >= f && m < t : m >= f || m < t;
  }
}
