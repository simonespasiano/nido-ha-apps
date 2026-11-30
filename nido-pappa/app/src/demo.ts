/** Modalità demo: un distributore Aqara C1 simulato, con un mese di storico, per provare l'app sul computer. */
import type { Store } from './db.js';
import type { Home } from './home.js';
import type { FeederDevice, Link } from './link.js';
import { DEFAULT_FEEDER, dayKey, occurrences, parseMeals, type Meal, type Pet } from './model.js';

const IEEE = '0x54ef441000a1c2d3';
const NAME = 'Distributore cucina';
const SCHEDULE: Meal[] = [
  { days: 'everyday', hour: 7, minute: 30, size: 2 },
  { days: 'everyday', hour: 12, minute: 30, size: 1 },
  { days: 'everyday', hour: 18, minute: 0, size: 2 },
  { days: 'everyday', hour: 22, minute: 0, size: 1 },
];
const GPP = 9.2;

export class DemoHome implements Home {
  readonly kind = 'demo' as const;
  connected = true;
  sent: { service: string; title: string; message: string }[] = [];
  async start() { /* niente da fare */ }
  async notifyServices() { return ['persistent_notification', 'mobile_app_iphone_di_simone']; }
  async notify(service: string, title: string, message: string) { this.sent.push({ service, title, message }); console.log(`[demo] notifica ${service}: ${title} — ${message}`); }
  async mqttService() { return null; }
  people() { return [{ id: 'person.simone', name: 'Simone', home: true }]; }
}

export class DemoLink implements Link {
  readonly kind = 'demo' as const;
  connected = true;
  bridge = { online: true as boolean | null, version: '2.6.3', permitJoin: false };
  private stateCbs: ((ieee: string, p: Record<string, any>) => void)[] = [];
  private availCbs: ((ieee: string, online: boolean) => void)[] = [];
  private devCbs: (() => void)[] = [];
  private online = true;
  private lastCheck = Date.now();
  private day = dayKey(Date.now());
  state: Record<string, any>;
  readonly dev: FeederDevice = {
    ieee: IEEE, friendly: NAME, model: 'ZNCWWSQ01LM', vendor: 'Aqara', description: 'Smart pet feeder C1',
    firmware: '0.0.0_0025', dateCode: '20221020', power: 'Mains (single phase)', supported: true, interviewed: true,
  };

  constructor(todayPortions: number) {
    this.state = {
      mode: 'schedule', schedule: SCHEDULE, serving_size: 1, portion_weight: 9, child_lock: 'UNLOCK', led_indicator: 'ON',
      error: false, portions_per_day: todayPortions, weight_per_day: todayPortions * 9, feeding_source: 'schedule', feeding_size: 2,
      linkquality: 132, update: { state: 'idle', installed_version: 25, latest_version: 25 }, feed: '',
    };
  }

  async start() {
    setTimeout(() => {
      this.devCbs.forEach(cb => cb());
      this.availCbs.forEach(cb => cb(IEEE, true));
      this.emit({});
    }, 50);
    setInterval(() => this.clock(), 5_000);
  }

  devices() { return [this.dev]; }
  onState(cb: (ieee: string, p: Record<string, any>) => void) { this.stateCbs.push(cb); }
  onAvailability(cb: (ieee: string, online: boolean) => void) { this.availCbs.push(cb); }
  onDevices(cb: () => void) { this.devCbs.push(cb); }

  private emit(changes: Record<string, any>) {
    if (!this.online) return;
    Object.assign(this.state, changes);
    const snap = { ...this.state };
    setTimeout(() => this.stateCbs.forEach(cb => cb(IEEE, snap)), 30);
  }

  set(_friendly: string, p: Record<string, unknown>) {
    if (!this.online) return;
    const ch: Record<string, any> = {};
    for (const k of ['serving_size', 'portion_weight', 'child_lock', 'led_indicator', 'mode', 'schedule']) if (k in p) ch[k] = p[k];
    if (Object.keys(ch).length) this.emit(ch);
    if (p.feed === 'START') { const n = Number(this.state.serving_size) || 1; setTimeout(() => this.dispense(n, 'remote'), 400); }
  }

  private dispense(n: number, source: string) {
    if (this.state.error) return;
    this.resetIfNewDay();
    // prima il resoconto dell'erogazione, poi i contatori (come fa il C1)
    this.emit({ feeding_source: source, feeding_size: n });
    setTimeout(() => this.emit({ portions_per_day: this.state.portions_per_day + n, weight_per_day: this.state.weight_per_day + n * this.state.portion_weight }), 120);
  }

  private resetIfNewDay() {
    const d = dayKey(Date.now());
    if (d !== this.day) { this.day = d; this.state.portions_per_day = 0; this.state.weight_per_day = 0; }
  }

  private clock() {
    const now = Date.now();
    this.resetIfNewDay();
    if (this.online && this.state.mode === 'schedule')
      for (const o of occurrences(parseMeals(this.state.schedule), this.lastCheck + 1, now)) this.dispense(o.meal.size, 'schedule');
    this.lastCheck = now;
  }

  /** prove dal pannello demo: pulsante, inceppamento, offline */
  simulate(kind: string) {
    if (kind === 'pulsante') this.dispense(Number(this.state.serving_size) || 1, 'manual');
    else if (kind === 'inceppamento') this.emit({ error: true });
    else if (kind === 'sblocca') this.emit({ error: false });
    else if (kind === 'offline') { this.online = false; this.availCbs.forEach(cb => cb(IEEE, false)); }
    else if (kind === 'online') { this.online = true; this.availCbs.forEach(cb => cb(IEEE, true)); this.emit({}); }
  }
}

/** Un mese di vita del distributore: pasti, qualche pulsante premuto, ricariche, un pasto saltato, manutenzione. */
export function seedDemo(store: Store): number {
  const now = Date.now();
  const ieee = IEEE;
  let todayPortions = 0;
  if (store.counts().feedings > 0) return store.getSetting<{ portions: number }>(`counters:${ieee}`)?.portions ?? 0;
  const pets: Pet[] = [{ id: 'micia', name: 'Micia', species: 'gatto', feeder: ieee, weightKg: 4.3, dailyGrams: 55, birth: '2019-05', food: 'Crocchette adulto sterilizzato', notes: '' }];
  store.setSetting('pets', pets);
  store.setSetting(`feeder:${ieee}`, { ...DEFAULT_FEEDER, calibratedGrams: GPP, capacityGrams: 1500 });
  store.setSetting(`known:${ieee}`, true);
  store.setSetting('global', { notify: ['mobile_app_iphone_di_simone'], alerts: { error: true, offline: true, missed: true, low: true, manual: true, maintenance: true, summary: true, summaryAt: '20:30', quietFrom: '22:30', quietTo: '07:30' } });
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - 30);
  const ev = (ts: number, kind: string, message: string, who: string | null = null) => store.insertEvent({ ts, feeder: ieee, kind, message, who });
  let rnd = 7;
  const rand = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
  // ricariche: livello finale circa a un terzo
  let level = 0;
  const refillDays = [0, 10, 21];
  for (const o of occurrences(SCHEDULE, start.getTime(), now)) {
    const dayIdx = Math.floor((o.ts - start.getTime()) / 86_400_000);
    if (refillDays.includes(dayIdx) && o.meal.hour === 7) {
      const ts = o.ts - 25 * 60_000;
      store.insertRefill({ ts, feeder: ieee, kind: 'pieno', grams: 1500 - level, levelAfter: 1500, who: 'Simone' });
      ev(ts, 'serbatoio', 'Serbatoio riempito (≈ 1500 g)', 'Simone');
      level = 1500;
    }
    if (dayIdx === 27 && o.meal.hour === 12) {
      ev(o.ts + 10 * 60_000, 'saltato', 'Pasto delle 12:30 (1 porzione) non confermato: il distributore segnala un problema di erogazione');
      ev(o.ts + 60_000, 'errore', 'Il distributore segnala un problema di erogazione: crocchette incastrate o serbatoio vuoto');
      ev(o.ts + 45 * 60_000, 'errore', 'Problema di erogazione risolto');
      store.insertFeeding({ ts: o.ts + 46 * 60_000, feeder: ieee, portions: 1, grams: GPP, source: 'remote', who: 'Simone', reason: 'recupero del pasto', planned: null });
      ev(o.ts + 46 * 60_000, 'pasto', `1 porzione (≈ ${Math.round(GPP)} g) — a distanza da Simone (recupero del pasto)`, 'Simone');
      level -= GPP;
      continue;
    }
    const ts = o.ts + Math.round(rand() * 40_000);
    const g = o.meal.size * GPP;
    store.insertFeeding({ ts, feeder: ieee, portions: o.meal.size, grams: g, source: 'schedule', who: null, reason: null, planned: o.ts });
    ev(ts, 'pasto', `${o.meal.size} ${o.meal.size === 1 ? 'porzione' : 'porzioni'} (≈ ${Math.round(g)} g) — programma delle ${String(o.meal.hour).padStart(2, '0')}:${String(o.meal.minute).padStart(2, '0')}`);
    level -= g;
    if (ts >= new Date().setHours(0, 0, 0, 0)) todayPortions += o.meal.size;
    // ogni tanto uno spuntino o il pulsante premuto
    if (o.meal.hour === 18 && rand() < 0.25) {
      const t2 = ts + 3 * 3_600_000 * rand() + 1_800_000;
      if (t2 < now) {
        const manual = rand() < 0.5;
        store.insertFeeding({ ts: t2, feeder: ieee, portions: 1, grams: GPP, source: manual ? 'manual' : 'remote', who: manual ? null : 'Simone', reason: manual ? null : 'spuntino', planned: null });
        ev(t2, 'pasto', `1 porzione (≈ ${Math.round(GPP)} g) — ${manual ? 'pulsante sul distributore' : 'a distanza da Simone (spuntino)'}`, manual ? null : 'Simone');
        level -= GPP;
        if (t2 >= new Date().setHours(0, 0, 0, 0)) todayPortions += 1;
      }
    }
  }
  const m = { desiccant: now - 34 * 86_400_000, bowl: now - 3 * 86_400_000, tank: now - 21 * 86_400_000 };
  store.setSetting(`maint:${ieee}`, m);
  store.setSetting(`missedChecked:${ieee}`, now);
  store.setSetting(`counters:${ieee}`, { day: dayKey(now), portions: todayPortions, weight: todayPortions * 9, ts: now });
  ev(start.getTime() + 3_600_000, 'dispositivi', `Nuovo distributore trovato: ${NAME} (ZNCWWSQ01LM)`);
  return todayPortions;
}
