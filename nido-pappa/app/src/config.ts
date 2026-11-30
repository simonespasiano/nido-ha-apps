import { existsSync, readFileSync } from 'node:fs';

export interface Options {
  /** base_topic di Zigbee2MQTT */
  base_topic: string;
  /** nomi Zigbee2MQTT dei distributori da gestire. Vuoto = tutti gli Aqara C1 trovati */
  distributori: string[];
  pubblica_in_home_assistant: boolean;
  conserva_giorni: number;
  /** crea la plancia di Home Assistant con l'app (predefinito: sì) */
  plancia?: boolean;
}

const DEFAULTS: Options = { base_topic: 'zigbee2mqtt', distributori: [], pubblica_in_home_assistant: true, conserva_giorni: 730 };

export const DEMO = process.env.DEMO === '1';
export const DATA_DIR = process.env.DATA_DIR ?? '/data';
export const PORT = Number(process.env.PORT ?? 8099);

export function loadOptions(): Options {
  const path = process.env.OPTIONS_PATH ?? `${DATA_DIR}/options.json`;
  if (!existsSync(path)) return { ...DEFAULTS };
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    const arr = (v: unknown) => (Array.isArray(v) ? v.map(String).map(s => s.trim()).filter(Boolean) : []);
    const base = String(raw.base_topic ?? '').trim().replace(/\/+$/, '') || DEFAULTS.base_topic;
    return { ...DEFAULTS, ...raw, base_topic: base, distributori: arr(raw.distributori) };
  } catch (err) {
    console.error('[config] options.json non leggibile, uso i valori predefiniti:', err);
    return { ...DEFAULTS };
  }
}
