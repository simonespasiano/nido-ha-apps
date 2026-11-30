import type { Store } from './db.js';
import { dayKey } from './model.js';

/** Statistiche di un distributore sugli ultimi `days` giorni (oggi compreso). */
export function statistics(store: Store, ieee: string, days: number, target: number | null) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1)).getTime();
  const feeds = store.feedings(start, Date.now() + 1, ieee).filter(f => f.reason !== 'calibrazione');
  const perDay: { day: string; schedule: number; manual: number; remote: number; portions: number; meals: number }[] = [];
  const idx = new Map<string, number>();
  for (let i = 0; i < days; i++) {
    const k = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1) + i).getTime());
    idx.set(k, perDay.length);
    perDay.push({ day: k, schedule: 0, manual: 0, remote: 0, portions: 0, meals: 0 });
  }
  const byHour = Array.from({ length: 24 }, () => 0);
  const bySource = { schedule: { grams: 0, n: 0 }, manual: { grams: 0, n: 0 }, remote: { grams: 0, n: 0 } };
  const byWho = new Map<string, number>();
  let lateSum = 0, lateN = 0;
  for (const f of feeds) {
    const d = perDay[idx.get(dayKey(f.ts)) ?? -1];
    if (!d) continue;
    d[f.source] += f.grams; d.portions += f.portions; d.meals++;
    byHour[new Date(f.ts).getHours()] += f.grams;
    bySource[f.source].grams += f.grams; bySource[f.source].n++;
    if (f.source === 'remote') byWho.set(f.who ?? 'Home Assistant', (byWho.get(f.who ?? 'Home Assistant') ?? 0) + 1);
    if (f.planned) { lateSum += (f.ts - f.planned) / 1000; lateN++; }
  }
  const total = feeds.reduce((s, f) => s + f.grams, 0);
  // il giorno di oggi non è finito: medie sui giorni completi (se ce ne sono)
  const full = perDay.slice(0, -1).filter(d => d.meals > 0);
  const avg = full.length ? full.reduce((s, d) => s + d.schedule + d.manual + d.remote, 0) / full.length : total;
  const inTarget = target ? full.filter(d => Math.abs(d.schedule + d.manual + d.remote - target) <= target * 0.1).length : null;
  const missed = store.events(1000, ieee, 'saltato', start).length;
  const refills = store.refills(ieee, start).map(r => ({ ts: r.ts, kind: r.kind, grams: r.grams, levelAfter: r.levelAfter, who: r.who }));
  return {
    days, perDay, byHour, bySource, total: Math.round(total), avg: Math.round(avg), target,
    fullDays: full.length, inTarget, missed, refills,
    meals: feeds.length, avgMeals: full.length ? full.reduce((s, d) => s + d.meals, 0) / full.length : feeds.length,
    punctuality: lateN ? Math.round(lateSum / lateN) : null,
    byWho: [...byWho.entries()].map(([who, n]) => ({ who, n })).sort((a, b) => b.n - a.n),
  };
}
