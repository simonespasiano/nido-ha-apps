/** Come si mostra un'entità sul pannello: testo principale, riga sotto, attiva/spenta, numero (clima). */
import type { HAState } from './home.js';

export interface Vista { testo: string; sotto: string; attivo: boolean; numero: number | null }

export type TipoCard = 'interruttore' | 'pulsante' | 'sensore' | 'tapparella' | 'clima' | 'scenari';

/** Un pulsante dentro la card "scenari". */
export interface PulsanteCfg { nome: string; icona: string; colore: string; azione: string; entita: string }
/** Quanti pulsanti stanno in una card: mezza riga o riga intera. */
export const maxPulsanti = (largo: boolean) => (largo ? 4 : 2);

export interface CardCfg {
  id: string;
  tipo: TipoCard;
  entita: string;
  nome: string;
  icona: string;   // nome Material Design Icons, es. "lightbulb"
  colore: string;  // esadecimale senza #, es. "38BDF8"
  azione: string;  // es. "light.toggle"
  largo: boolean;
  passo: number;
  pulsanti?: PulsanteCfg[]; // solo per il tipo "scenari"
}

export const COLORI = ['38BDF8', '2DD4BF', '34D399', 'FACC15', 'FB923C', 'F87171', 'F472B6', 'A78BFA', '94A3B8'];

/** Fondo della pagina per ogni colore: scelti a mano, perché scurire il giallo darebbe un verde oliva. */
export const SFONDI: Record<string, string> = {
  '38BDF8': '1C2B6B', '2DD4BF': '0E4A5C', '34D399': '12504A', FACC15: '63301C', FB923C: '4A2145',
  F87171: '5A2136', F472B6: '571E55', A78BFA: '38276F', '94A3B8': '27405E',
};
/** Colori proposti alle pagine nell'ordine in cui si creano. */
export const COLORI_PAGINE = ['2DD4BF', 'FACC15', 'A78BFA', '38BDF8', 'F472B6'];

/** Colori della vecchia palette (ambra e grigi caldi) portati su quella nuova: le pagine salvate si aggiornano da sole. */
const VECCHI: Record<string, string> = { F5A524: 'FACC15', '38BDF8': '38BDF8', A3A9B5: '94A3B8', F2F3F5: 'F1F5F9' };
export const coloreAttuale = (hex: string, ripiego: string): string => {
  if (!/^[0-9A-Fa-f]{6}$/.test(hex)) return ripiego;
  const k = hex.toUpperCase();
  return VECCHI[k] ?? k;
};

const n = (v: unknown): number | null => {
  const x = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(x) ? x : null;
};

export const numero = (v: number, dec: number) =>
  v.toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const ora = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const oggi = new Date();
  const hm = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === oggi.toDateString() ? hm : `${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })} ${hm}`;
};

const ACCESO: Record<string, [string, string]> = {
  light: ['Accesa', 'Spenta'],
  switch: ['Acceso', 'Spento'],
  input_boolean: ['Acceso', 'Spento'],
  fan: ['Accesa', 'Spenta'],
  automation: ['Attiva', 'Disattivata'],
  siren: ['Suona', 'Spenta'],
  humidifier: ['Acceso', 'Spento'],
};

const BINARIO: Record<string, [string, string]> = {
  door: ['Aperta', 'Chiusa'], window: ['Aperta', 'Chiusa'], opening: ['Aperto', 'Chiuso'], garage_door: ['Aperta', 'Chiusa'],
  motion: ['Movimento', 'Nessun movimento'], occupancy: ['Occupato', 'Libero'], presence: ['Presente', 'Assente'],
  moisture: ['Bagnato', 'Asciutto'], problem: ['Problema', 'OK'], battery: ['Scarica', 'OK'], smoke: ['Fumo!', 'OK'],
  gas: ['Gas!', 'OK'], connectivity: ['Collegato', 'Scollegato'], plug: ['Collegata', 'Scollegata'],
  power: ['Alimentato', 'Spento'], running: ['In funzione', 'Fermo'], lock: ['Aperta', 'Chiusa'],
  battery_charging: ['In carica', 'Non in carica'], light: ['Luce', 'Buio'], sound: ['Suono', 'Silenzio'],
  vibration: ['Vibrazione', 'Ferma'], heat: ['Caldo', 'Normale'], cold: ['Freddo', 'Normale'], safety: ['Pericolo', 'OK'],
  tamper: ['Manomesso', 'OK'], update: ['Aggiornamento', 'Aggiornato'],
};

const CLIMA_AZIONE: Record<string, string> = {
  heating: 'Scalda', cooling: 'Raffredda', idle: 'In pausa', off: 'Spento', drying: 'Deumidifica', fan: 'Ventila', preheating: 'Preriscalda',
};
const CLIMA_MODO: Record<string, string> = { heat: 'Riscaldamento', cool: 'Raffrescamento', auto: 'Automatico', off: 'Spento', heat_cool: 'Automatico', dry: 'Deumidifica', fan_only: 'Ventilazione' };
const MEDIA: Record<string, string> = { playing: 'In riproduzione', paused: 'In pausa', idle: 'Inattivo', off: 'Spento', on: 'Acceso', buffering: 'Caricamento', standby: 'Standby' };
const METEO: Record<string, string> = {
  'clear-night': 'Sereno', cloudy: 'Nuvoloso', exceptional: 'Eccezionale', fog: 'Nebbia', hail: 'Grandine', lightning: 'Temporale',
  'lightning-rainy': 'Temporale', partlycloudy: 'Poco nuvoloso', pouring: 'Pioggia forte', rainy: 'Pioggia', snowy: 'Neve',
  'snowy-rainy': 'Nevischio', sunny: 'Sole', windy: 'Vento', 'windy-variant': 'Vento',
};

/** Testo pronto per il pannello, a partire dallo stato di Home Assistant. */
export function vista(s: HAState | undefined): Vista {
  if (!s) return { testo: 'Non trovata', sotto: '', attivo: false, numero: null };
  const st = s.state, a = s.attributes ?? {};
  const d = s.entity_id.split('.')[0];
  if (st === 'unavailable') return { testo: 'Non disponibile', sotto: '', attivo: false, numero: null };
  if (st === 'unknown' && !['button', 'input_button', 'scene'].includes(d)) return { testo: '--', sotto: '', attivo: false, numero: null };

  if (ACCESO[d]) {
    const on = st === 'on';
    let sotto = '';
    if (d === 'light' && on && n(a.brightness) != null) sotto = `Luminosità ${Math.round((n(a.brightness)! / 255) * 100)}%`;
    if (d === 'fan' && on && n(a.percentage) != null) sotto = `Velocità ${n(a.percentage)}%`;
    return { testo: on ? ACCESO[d][0] : ACCESO[d][1], sotto, attivo: on, numero: null };
  }
  if (d === 'cover') {
    const pos = n(a.current_position);
    const testo = st === 'opening' ? 'Si apre…' : st === 'closing' ? 'Si chiude…' : st === 'closed' ? 'Chiusa'
      : pos != null && pos < 100 ? `Aperta al ${pos}%` : 'Aperta';
    return { testo, sotto: '', attivo: st === 'open' || st === 'opening', numero: pos };
  }
  if (d === 'climate') {
    const cur = n(a.current_temperature), set = n(a.temperature);
    const az = a.hvac_action ? CLIMA_AZIONE[a.hvac_action] ?? a.hvac_action : CLIMA_MODO[st] ?? st;
    return {
      testo: cur != null ? `${numero(cur, 1)}°` : CLIMA_MODO[st] ?? st,
      // riga corta: nella card clima accanto ci sono i tasti − e +
      sotto: set != null ? `Imposta ${numero(set, 1)}°` : az,
      attivo: a.hvac_action === 'heating' || a.hvac_action === 'cooling', numero: set,
    };
  }
  if (d === 'sensor') {
    const v = n(st);
    if (a.device_class === 'timestamp') return { testo: ora(st), sotto: '', attivo: false, numero: null };
    if (v == null) return { testo: st, sotto: '', attivo: false, numero: null };
    const dec = Math.abs(v) >= 100 || Number.isInteger(v) && Math.abs(v) >= 10 ? 0 : 1;
    const unit = a.unit_of_measurement ? (a.unit_of_measurement === '°C' ? '°' : ` ${a.unit_of_measurement}`) : '';
    return { testo: `${numero(v, dec)}${unit}`, sotto: '', attivo: false, numero: v };
  }
  if (d === 'binary_sensor') {
    const on = st === 'on';
    const t = BINARIO[a.device_class] ?? ['Attivo', 'Non attivo'];
    return { testo: on ? t[0] : t[1], sotto: '', attivo: on, numero: null };
  }
  if (d === 'lock') return { testo: st === 'locked' ? 'Chiusa' : st === 'unlocked' ? 'Aperta' : st === 'jammed' ? 'Bloccata' : st, sotto: '', attivo: st === 'unlocked', numero: null };
  if (d === 'script') return { testo: st === 'on' ? 'In corso…' : 'Tocca per avviare', sotto: '', attivo: st === 'on', numero: null };
  if (d === 'scene') return { testo: 'Tocca per attivare', sotto: st && st !== 'unknown' ? `Ultima: ${ora(st)}` : '', attivo: false, numero: null };
  if (d === 'button' || d === 'input_button') return { testo: 'Premi', sotto: st && st !== 'unknown' ? `Ultima: ${ora(st)}` : '', attivo: false, numero: null };
  if (d === 'media_player') return { testo: MEDIA[st] ?? st, sotto: a.media_title ?? '', attivo: st === 'playing', numero: null };
  if (d === 'person' || d === 'device_tracker') return { testo: st === 'home' ? 'A casa' : st === 'not_home' ? 'Fuori' : st, sotto: '', attivo: st === 'home', numero: null };
  if (d === 'weather') {
    const t = n(a.temperature);
    return { testo: t != null ? `${numero(t, 1)}°` : METEO[st] ?? st, sotto: METEO[st] ?? st, attivo: false, numero: t };
  }
  if (d === 'select' || d === 'input_select') return { testo: st, sotto: '', attivo: false, numero: null };
  if (d === 'number' || d === 'input_number') {
    const v = n(st);
    return { testo: v != null ? `${numero(v, Number.isInteger(v) ? 0 : 1)}${a.unit_of_measurement ? ' ' + a.unit_of_measurement : ''}` : st, sotto: '', attivo: false, numero: v };
  }
  if (d === 'update') return { testo: st === 'on' ? 'Aggiornamento disponibile' : 'Aggiornato', sotto: a.latest_version ?? '', attivo: st === 'on', numero: null };
  return { testo: st, sotto: '', attivo: st === 'on', numero: null };
}

/** Il nome dello scenario senza quello dell'app: sul pannello c'è poco spazio. */
export const nomeScenario = (s: HAState) => String(s.attributes?.friendly_name ?? s.entity_id).replace(/^NIDO Tapparelle\s+/i, '').replace(/^Scenario\s+/i, '');
export const eScenario = (entita: string) => /^button\.nido_tapparelle_scenario_/.test(entita);

const ASPETTO_SCENARIO: [RegExp, string, string][] = [
  [/notte|dorm|nanna|buio|sera|chius/i, 'weather-night', 'A78BFA'],
  [/giorno|mattin|alba|svegli|apert|apri/i, 'white-balance-sunny', 'FACC15'],
  [/film|tv|cinema/i, 'television', 'F472B6'],
  [/sole|ombra|caldo|estate/i, 'weather-partly-cloudy', 'FB923C'],
  [/privacy|fuori|vacanz|via/i, 'lock', 'F87171'],
];
const COLORI_LIBERI = ['38BDF8', '34D399', 'FB923C', 'F472B6'];

/** Pulsante proposto per un'entità, con icona e colore dedotti dal nome dello scenario. */
export function pulsanteProposto(s: HAState, posizione = 0): PulsanteCfg {
  const p = proposta(s), nome = nomeScenario(s);
  const a = eScenario(s.entity_id) || /^(scene|script)\./.test(s.entity_id) ? ASPETTO_SCENARIO.find(x => x[0].test(nome)) : undefined;
  return { nome, entita: s.entity_id, azione: p.azione || azioniPossibili(s.entity_id)[0] || '', icona: a?.[1] ?? p.icona, colore: a?.[2] ?? COLORI_LIBERI[posizione % COLORI_LIBERI.length] };
}

/** Card proposta per un'entità: tipo, azione, icona e colore secondo dominio e classe. */
export function proposta(s: HAState): Omit<CardCfg, 'id'> {
  const d = s.entity_id.split('.')[0];
  const dc = s.attributes?.device_class as string | undefined;
  const nome = String(s.attributes?.friendly_name ?? s.entity_id);
  const base = { entita: s.entity_id, nome, largo: false, passo: 0.5 };
  switch (d) {
    case 'light': return { ...base, tipo: 'interruttore', azione: 'light.toggle', icona: 'lightbulb', colore: 'FACC15' };
    case 'switch': return { ...base, tipo: 'interruttore', azione: 'switch.toggle', icona: dc === 'outlet' ? 'power-socket-eu' : 'toggle-switch', colore: '38BDF8' };
    case 'input_boolean': return { ...base, tipo: 'interruttore', azione: 'input_boolean.toggle', icona: 'toggle-switch', colore: '38BDF8' };
    case 'fan': return { ...base, tipo: 'interruttore', azione: 'fan.toggle', icona: 'fan', colore: '2DD4BF' };
    case 'automation': return { ...base, tipo: 'interruttore', azione: 'automation.toggle', icona: 'script-text', colore: 'A78BFA' };
    case 'cover': return { ...base, tipo: 'tapparella', azione: '', icona: dc === 'garage' ? 'garage' : dc === 'curtain' ? 'curtains' : 'window-shutter', colore: '2DD4BF' };
    case 'climate': return { ...base, tipo: 'clima', azione: 'climate.set_temperature', icona: 'radiator', colore: 'FB923C' };
    case 'script': return { ...base, tipo: 'pulsante', azione: 'script.turn_on', icona: 'script-text', colore: 'A78BFA' };
    case 'scene': return { ...base, tipo: 'pulsante', azione: 'scene.turn_on', icona: 'palette', colore: 'F472B6' };
    case 'button': {
      const sc = eScenario(s.entity_id) ? ASPETTO_SCENARIO.find(x => x[0].test(nomeScenario(s))) : undefined;
      return { ...base, nome: eScenario(s.entity_id) ? nomeScenario(s) : nome, tipo: 'pulsante', azione: 'button.press', icona: sc?.[1] ?? 'play', colore: sc?.[2] ?? '34D399' };
    }
    case 'input_button': return { ...base, tipo: 'pulsante', azione: 'input_button.press', icona: 'play', colore: '34D399' };
    case 'lock': return { ...base, tipo: 'sensore', azione: '', icona: 'lock', colore: 'F87171' };
    case 'media_player': return { ...base, tipo: 'interruttore', azione: 'media_player.media_play_pause', icona: dc === 'tv' ? 'television' : 'speaker', colore: 'F472B6' };
    case 'person': case 'device_tracker': return { ...base, tipo: 'sensore', azione: '', icona: 'account', colore: '34D399' };
    case 'weather': return { ...base, tipo: 'sensore', azione: '', icona: 'weather-partly-cloudy', colore: '38BDF8' };
    case 'camera': return { ...base, tipo: 'sensore', azione: '', icona: 'cctv', colore: '38BDF8' };
    case 'binary_sensor': {
      const ic = dc === 'door' ? 'door' : dc === 'window' ? 'window-open' : dc === 'garage_door' ? 'garage'
        : ['motion', 'occupancy', 'presence'].includes(dc ?? '') ? 'motion-sensor' : dc === 'moisture' ? 'water'
        : dc === 'problem' || dc === 'safety' || dc === 'smoke' || dc === 'gas' ? 'alert-circle' : dc === 'lock' ? 'lock' : 'help-circle';
      return { ...base, tipo: 'sensore', azione: '', icona: ic, colore: dc === 'problem' ? 'F87171' : '38BDF8' };
    }
    case 'sensor': {
      const ic = dc === 'temperature' ? 'thermometer' : dc === 'humidity' ? 'water-percent' : dc === 'power' || dc === 'energy' ? 'flash'
        : dc === 'timestamp' ? 'bell' : dc === 'pressure' ? 'gauge' : 'gauge';
      const col = dc === 'temperature' ? 'FACC15' : dc === 'humidity' ? '38BDF8' : dc === 'power' || dc === 'energy' ? 'FACC15' : '94A3B8';
      return { ...base, tipo: 'sensore', azione: '', icona: ic, colore: col };
    }
    default: return { ...base, tipo: 'sensore', azione: '', icona: 'home-assistant', colore: '94A3B8' };
  }
}

/** Azioni che una card può eseguire al tocco, per dominio. */
export function azioniPossibili(entity: string): string[] {
  const d = entity.split('.')[0];
  const m: Record<string, string[]> = {
    light: ['toggle', 'turn_on', 'turn_off'], switch: ['toggle', 'turn_on', 'turn_off'], input_boolean: ['toggle', 'turn_on', 'turn_off'],
    fan: ['toggle', 'turn_on', 'turn_off'], automation: ['toggle', 'trigger'], script: ['turn_on', 'toggle'], scene: ['turn_on'],
    button: ['press'], input_button: ['press'], media_player: ['media_play_pause', 'toggle', 'volume_mute'],
    lock: ['unlock', 'lock', 'open'], cover: ['toggle', 'open_cover', 'close_cover'], siren: ['toggle'], humidifier: ['toggle'],
  };
  return (m[d] ?? []).map(s => `${d}.${s}`);
}
