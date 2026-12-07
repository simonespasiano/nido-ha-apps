import { existsSync, readFileSync } from 'node:fs';

export interface Options {
  /** Pannelli da gestire (nome del dispositivo ESPHome, es. "nido-pannello"). Vuoto = tutti quelli trovati. */
  pannelli: string[];
  debug: boolean;
}

const DEFAULTS: Options = { pannelli: [], debug: false };

export const DEMO = process.env.DEMO === '1';
export const DATA_DIR = process.env.DATA_DIR ?? '/data';
export const PORT = Number(process.env.PORT ?? 8099);

export function loadOptions(): Options {
  const path = process.env.OPTIONS_PATH ?? `${DATA_DIR}/options.json`;
  if (!existsSync(path)) return { ...DEFAULTS };
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    const arr = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
    return { ...DEFAULTS, ...raw, pannelli: arr(raw.pannelli) };
  } catch (err) {
    console.error('[config] options.json non leggibile, uso i valori predefiniti:', err);
    return { ...DEFAULTS };
  }
}
