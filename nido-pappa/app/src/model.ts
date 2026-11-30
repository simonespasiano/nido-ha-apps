/** Tipi, valori predefiniti e controlli dei dati di NIDO Pappa. */

/** Giorni del programma, come li accetta il distributore C1 (Zigbee2MQTT). */
export const DAYS = ['everyday', 'workdays', 'weekend', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', 'mon-wed-fri-sun', 'tue-thu-sat'] as const;
export type Days = typeof DAYS[number];

export const DAYS_LABEL: Record<Days, string> = {
  everyday: 'Tutti i giorni', workdays: 'Lun–Ven', weekend: 'Sab e Dom',
  mon: 'Lunedì', tue: 'Martedì', wed: 'Mercoledì', thu: 'Giovedì', fri: 'Venerdì', sat: 'Sabato', sun: 'Domenica',
  'mon-wed-fri-sun': 'Lun, Mer, Ven, Dom', 'tue-thu-sat': 'Mar, Gio, Sab',
};

/** Giorni della settimana (0 = domenica, come Date.getDay()) di ogni scelta. */
export const DAYS_SET: Record<Days, number[]> = {
  everyday: [0, 1, 2, 3, 4, 5, 6], workdays: [1, 2, 3, 4, 5], weekend: [0, 6],
  mon: [1], tue: [2], wed: [3], thu: [4], fri: [5], sat: [6], sun: [0],
  'mon-wed-fri-sun': [1, 3, 5, 0], 'tue-thu-sat': [2, 4, 6],
};

/** Un pasto del programma salvato a bordo del distributore. */
export interface Meal { days: Days; hour: number; minute: number; size: number }

export const MAX_MEALS = 10;
export const MAX_PORTIONS = 10;

/** Da dove arriva un pasto. */
export type Source = 'schedule' | 'manual' | 'remote';
export const SOURCE_LABEL: Record<Source, string> = { schedule: 'programma', manual: 'pulsante sul distributore', remote: 'comando a distanza' };

export interface FeederSettings {
  /** nome mostrato (vuoto = nome in Zigbee2MQTT) */
  name: string | null;
  /** grammi reali di una porzione misurati con la bilancia (più preciso del valore intero del distributore) */
  calibratedGrams: number | null;
  /** grammi di crocchette a serbatoio pieno (4 litri: dipende dalle crocchette) */
  capacityGrams: number;
  /** avviso quando restano meno di questa percentuale… */
  lowPct: number;
  /** …o meno di questi giorni */
  lowDays: number;
  /** ogni quanti giorni cambiare l'essiccante */
  desiccantDays: number;
  /** ogni quanti giorni lavare la ciotola */
  bowlDays: number;
  /** ogni quanti giorni lavare il serbatoio (0 = mai) */
  tankDays: number;
  /** porzioni erogate dal pulsante sul distributore e dal comando "pasto" */
  buttonPortions: number;
  /** porzioni dello spuntino */
  snackPortions: number;
  /** dopo quanti minuti un pasto programmato non arrivato è "saltato" */
  missedAfterMin: number;
  /** massimo di grammi al giorno (0 = nessun limite): oltre, NIDO non dà pasti a distanza */
  maxDailyGrams: number;
}

export const DEFAULT_FEEDER: FeederSettings = {
  name: null, calibratedGrams: null, capacityGrams: 1600, lowPct: 20, lowDays: 4,
  desiccantDays: 30, bowlDays: 7, tankDays: 30, buttonPortions: 1, snackPortions: 1,
  missedAfterMin: 10, maxDailyGrams: 0,
};

export type Species = 'gatto' | 'cane' | 'altro';
export interface Pet {
  id: string; name: string; species: Species; feeder: string | null;
  weightKg: number | null; dailyGrams: number | null; birth: string | null; food: string; notes: string;
}

export interface Alerts {
  error: boolean; offline: boolean; missed: boolean; low: boolean; manual: boolean;
  maintenance: boolean; summary: boolean; summaryAt: string; quietFrom: string; quietTo: string;
}

export interface GlobalSettings { notify: string[]; alerts: Alerts }

export const DEFAULT_GLOBAL: GlobalSettings = {
  notify: [],
  alerts: { error: true, offline: true, missed: true, low: true, manual: false, maintenance: true, summary: false, summaryAt: '20:30', quietFrom: '22:30', quietTo: '07:30' },
};

/** Sospensione del programma (il distributore passa in modalità manuale). */
export interface Suspension { until: number | null; reason: string; who: string | null; since: number }

export interface Maintenance { desiccant: number | null; bowl: number | null; tank: number | null }

/* ---------- controlli ---------- */
const fin = (v: unknown) => { const n = typeof v === 'number' ? v : parseFloat(String(v)); return Number.isFinite(n) ? n : null; };
const clamp = (v: unknown, lo: number, hi: number, def: number) => { const n = fin(v); return n == null ? def : Math.min(hi, Math.max(lo, n)); };
const int = (v: unknown, lo: number, hi: number, def: number) => Math.round(clamp(v, lo, hi, def));
const hhmm = (v: unknown, def: string) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : def;
const text = (v: unknown, max = 60) => String(v ?? '').trim().slice(0, max);

export function sanitizeMeals(list: unknown): Meal[] {
  if (!Array.isArray(list)) throw new Error('Programma non valido');
  if (list.length > MAX_MEALS) throw new Error(`Al massimo ${MAX_MEALS} pasti`);
  const out = list.map((m: any) => {
    if (!DAYS.includes(m?.days)) throw new Error('Giorni non validi');
    const hour = fin(m.hour), minute = fin(m.minute), size = fin(m.size);
    if (hour == null || hour < 0 || hour > 23 || minute == null || minute < 0 || minute > 59) throw new Error('Orario non valido');
    if (size == null || size < 1 || size > MAX_PORTIONS) throw new Error(`Porzioni da 1 a ${MAX_PORTIONS}`);
    return { days: m.days as Days, hour: Math.round(hour), minute: Math.round(minute), size: Math.round(size) };
  });
  const keys = new Set<string>();
  for (const m of out) {
    const k = `${m.days}-${m.hour}-${m.minute}`;
    if (keys.has(k)) throw new Error(`Due pasti uguali alle ${String(m.hour).padStart(2, '0')}:${String(m.minute).padStart(2, '0')}`);
    keys.add(k);
  }
  return out.sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
}

/** Il programma come lo pubblica Zigbee2MQTT (tollerante: valori mancanti o strani vengono scartati). */
export function parseMeals(v: unknown): Meal[] {
  if (!Array.isArray(v)) return [];
  return v.filter((m: any) => DAYS.includes(m?.days) && fin(m.hour) != null && fin(m.minute) != null)
    .map((m: any) => ({ days: m.days, hour: Number(m.hour), minute: Number(m.minute), size: Math.max(1, Number(m.size) || 1) }))
    .sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
}

export function sanitizeFeeder(b: any, cur: FeederSettings): FeederSettings {
  const name = b.name === undefined ? cur.name : text(b.name) || null;
  const cal = b.calibratedGrams === undefined ? cur.calibratedGrams : b.calibratedGrams === null || b.calibratedGrams === '' ? null : clamp(b.calibratedGrams, 0.5, 40, 0);
  return {
    name,
    calibratedGrams: cal ? Math.round(cal * 10) / 10 : null,
    capacityGrams: int(b.capacityGrams ?? cur.capacityGrams, 200, 4000, cur.capacityGrams),
    lowPct: int(b.lowPct ?? cur.lowPct, 0, 80, cur.lowPct),
    lowDays: int(b.lowDays ?? cur.lowDays, 0, 30, cur.lowDays),
    desiccantDays: int(b.desiccantDays ?? cur.desiccantDays, 0, 180, cur.desiccantDays),
    bowlDays: int(b.bowlDays ?? cur.bowlDays, 0, 60, cur.bowlDays),
    tankDays: int(b.tankDays ?? cur.tankDays, 0, 180, cur.tankDays),
    buttonPortions: int(b.buttonPortions ?? cur.buttonPortions, 1, MAX_PORTIONS, cur.buttonPortions),
    snackPortions: int(b.snackPortions ?? cur.snackPortions, 1, MAX_PORTIONS, cur.snackPortions),
    missedAfterMin: int(b.missedAfterMin ?? cur.missedAfterMin, 3, 120, cur.missedAfterMin),
    maxDailyGrams: int(b.maxDailyGrams ?? cur.maxDailyGrams, 0, 2000, cur.maxDailyGrams),
  };
}

export function sanitizePet(b: any, id: string): Pet {
  const name = text(b?.name, 40);
  if (!name) throw new Error('Serve un nome');
  const species: Species = ['gatto', 'cane', 'altro'].includes(b.species) ? b.species : 'gatto';
  const w = fin(b.weightKg), d = fin(b.dailyGrams);
  const birth = typeof b.birth === 'string' && /^\d{4}-\d{2}(-\d{2})?$/.test(b.birth) ? b.birth : null;
  return {
    id, name, species, feeder: b.feeder ? String(b.feeder) : null,
    weightKg: w != null && w > 0 && w < 120 ? Math.round(w * 10) / 10 : null,
    dailyGrams: d != null && d > 0 && d < 2000 ? Math.round(d) : null,
    birth, food: text(b.food, 80), notes: text(b.notes, 300),
  };
}

export function sanitizeGlobal(b: any, cur: GlobalSettings): GlobalSettings {
  const a = b.alerts ?? {};
  const bool = (k: keyof Alerts) => typeof a[k] === 'boolean' ? a[k] : cur.alerts[k];
  return {
    notify: Array.isArray(b.notify) ? b.notify.map(String).filter(Boolean).slice(0, 10) : cur.notify,
    alerts: {
      error: bool('error') as boolean, offline: bool('offline') as boolean, missed: bool('missed') as boolean, low: bool('low') as boolean,
      manual: bool('manual') as boolean, maintenance: bool('maintenance') as boolean, summary: bool('summary') as boolean,
      summaryAt: hhmm(a.summaryAt, cur.alerts.summaryAt), quietFrom: hhmm(a.quietFrom, cur.alerts.quietFrom), quietTo: hhmm(a.quietTo, cur.alerts.quietTo),
    },
  };
}

/* ---------- calendario ---------- */
const startOfDay = (ts: number) => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const dayKey = (ts: number) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const pad = (n: number) => String(n).padStart(2, '0');
export const mealTime = (m: Meal) => `${pad(m.hour)}:${pad(m.minute)}`;

/** Istanti in cui il programma eroga, fra `from` e `to`. */
export function occurrences(meals: Meal[], from: number, to: number): { ts: number; meal: Meal }[] {
  const out: { ts: number; meal: Meal }[] = [];
  const first = new Date(startOfDay(from));
  // un giorno alla volta con il calendario (non con 24 h fisse, che sbagliano nei cambi d'ora)
  for (let i = 0; ; i++) {
    const base = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
    if (base.getTime() > to) break;
    const dow = base.getDay();
    for (const m of meals) {
      if (!DAYS_SET[m.days].includes(dow)) continue;
      const ts = new Date(base.getFullYear(), base.getMonth(), base.getDate(), m.hour, m.minute).getTime();
      if (ts >= from && ts <= to) out.push({ ts, meal: m });
    }
  }
  return out.sort((a, b) => a.ts - b.ts);
}

/** Porzioni previste dal programma in un giorno. */
export function plannedPortions(meals: Meal[], ts: number) {
  const dow = new Date(ts).getDay();
  const list = meals.filter(m => DAYS_SET[m.days].includes(dow));
  return { meals: list.length, portions: list.reduce((s, m) => s + m.size, 0) };
}
