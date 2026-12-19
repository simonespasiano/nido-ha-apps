import { existsSync, readFileSync } from 'node:fs';

export interface Options {
  /** Pannelli da gestire (nome del dispositivo ESPHome, es. "nido-pannello"). Vuoto = tutti quelli trovati. */
  pannelli: string[];
  /** Token GitHub (sola lettura) per scaricare il firmware dal repository privato. */
  github_token: string;
  /** Repository del firmware, es. "simonespasiano/nido-pannello". */
  firmware_repo: string;
  /** Ramo da cui scaricare il firmware. */
  firmware_ramo: string;
  debug: boolean;
}

const DEFAULTS: Options = { pannelli: [], github_token: '', firmware_repo: 'simonespasiano/nido-pannello', firmware_ramo: 'main', debug: false };
/** Cartella di ESPHome dentro la configurazione di Home Assistant. */
export const ESPHOME_DIR = process.env.ESPHOME_DIR ?? '/homeassistant/esphome';

export const DEMO = process.env.DEMO === '1';
export const DATA_DIR = process.env.DATA_DIR ?? '/data';
export const PORT = Number(process.env.PORT ?? 8099);

export function loadOptions(): Options {
  const path = process.env.OPTIONS_PATH ?? `${DATA_DIR}/options.json`;
  if (!existsSync(path)) return { ...DEFAULTS };
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    const arr = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : []);
    const txt = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v.trim() : d);
    return {
      ...DEFAULTS, ...raw, pannelli: arr(raw.pannelli),
      github_token: txt(raw.github_token, ''), firmware_repo: txt(raw.firmware_repo, DEFAULTS.firmware_repo),
      firmware_ramo: txt(raw.firmware_ramo, DEFAULTS.firmware_ramo),
    };
  } catch (err) {
    console.error('[config] options.json non leggibile, uso i valori predefiniti:', err);
    return { ...DEFAULTS };
  }
}
