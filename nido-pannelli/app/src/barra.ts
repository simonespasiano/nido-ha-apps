/** Barra in alto del pannello: indicatori scelti dall'utente, calcolati qui e mandati al pannello. */
import type { HAState, Home } from './home.js';
import { ICONE } from './icone.js';
import { vista } from './formato.js';

export type TipoIndicatore = 'notifiche' | 'aggiornamenti' | 'conteggio' | 'entita';
export type Gruppo = 'luci' | 'aperture' | 'persone' | 'batterie' | 'elenco';
export type Quando = 'sempre' | 'attivo' | 'soglia';

export interface IndicatoreCfg {
  id: string;
  tipo: TipoIndicatore;
  nome: string;
  icona: string;
  colore: string;
  /** conteggio: quali entità contare */
  gruppo: Gruppo;
  /** entita: l'entità; conteggio "elenco": le entità separate da virgola */
  entita: string;
  /** entita: quando mostrarlo */
  quando: Quando;
  soglia: number;
  /** entita: mostra il valore accanto all'icona */
  valore: boolean;
}

export interface BarraCfg { wifi: boolean; batteria: boolean; indicatori: IndicatoreCfg[] }

/** Quello che riceve il pannello: icona (codice), colore, numero a fumetto, testo, cosa apre. */
export interface IndicatorePannello { i: string; c: string; n?: string; t?: string; a?: string }

export const barraVuota = (): BarraCfg => ({ wifi: true, batteria: true, indicatori: [] });

const idCasuale = () => Math.random().toString(36).slice(2, 10);

/** Indicatori pronti da aggiungere dall'editor. */
export const PRESET: (Omit<IndicatoreCfg, 'id'> & { descrizione: string })[] = [
  { tipo: 'notifiche', nome: 'Notifiche', icona: 'bell', colore: 'F2F3F5', gruppo: 'elenco', entita: '', quando: 'sempre', soglia: 0, valore: false,
    descrizione: 'Campanella con il numero delle notifiche di Home Assistant; toccandola si apre l\'elenco' },
  { tipo: 'aggiornamenti', nome: 'Aggiornamenti', icona: 'arrow-down', colore: '5EB1FF', gruppo: 'elenco', entita: '', quando: 'attivo', soglia: 0, valore: false,
    descrizione: 'Quante app e integrazioni hanno un aggiornamento' },
  { tipo: 'conteggio', nome: 'Aperture', icona: 'door-open', colore: 'F5A524', gruppo: 'aperture', entita: '', quando: 'attivo', soglia: 0, valore: false,
    descrizione: 'Porte e finestre aperte, con il numero' },
  { tipo: 'conteggio', nome: 'Luci accese', icona: 'lightbulb', colore: 'F5A524', gruppo: 'luci', entita: '', quando: 'attivo', soglia: 0, valore: false,
    descrizione: 'Quante luci sono accese' },
  { tipo: 'conteggio', nome: 'Persone a casa', icona: 'account', colore: '34D399', gruppo: 'persone', entita: '', quando: 'attivo', soglia: 0, valore: false,
    descrizione: 'Quante persone sono a casa' },
  { tipo: 'conteggio', nome: 'Batterie scariche', icona: 'alert-circle', colore: 'F87171', gruppo: 'batterie', entita: '', quando: 'attivo', soglia: 20, valore: false,
    descrizione: 'Sensori con la batteria sotto il 20%' },
  { tipo: 'conteggio', nome: 'Riscaldamento', icona: 'radiator', colore: 'F5A524', gruppo: 'elenco', entita: '', quando: 'attivo', soglia: 0, valore: false,
    descrizione: 'Quanti caloriferi stanno scaldando (scegli i sensori)' },
  { tipo: 'entita', nome: 'Raspberry caldo', icona: 'thermometer', colore: 'F87171', gruppo: 'elenco', entita: 'sensor.raspberry_pi_temperatura_cpu', quando: 'soglia', soglia: 70, valore: true,
    descrizione: 'Termometro rosso con la temperatura, solo sopra la soglia' },
  { tipo: 'entita', nome: 'Meteo', icona: 'weather-partly-cloudy', colore: '5EB1FF', gruppo: 'elenco', entita: '', quando: 'sempre', soglia: 0, valore: true,
    descrizione: 'Icona e temperatura dell\'entità meteo' },
  { tipo: 'entita', nome: 'Entità', icona: 'home-assistant', colore: 'F5A524', gruppo: 'elenco', entita: '', quando: 'attivo', soglia: 0, valore: false,
    descrizione: 'Qualsiasi entità: sempre, solo quando è attiva o sopra una soglia' },
];

const TIPI: TipoIndicatore[] = ['notifiche', 'aggiornamenti', 'conteggio', 'entita'];
const GRUPPI: Gruppo[] = ['luci', 'aperture', 'persone', 'batterie', 'elenco'];
const QUANDO: Quando[] = ['sempre', 'attivo', 'soglia'];

export function sanitizzaBarra(raw: any): BarraCfg {
  const indicatori: IndicatoreCfg[] = [];
  for (const o of Array.isArray(raw?.indicatori) ? raw.indicatori.slice(0, 6) : []) {
    const entita = String(o?.entita ?? '').split(',').map(s => s.trim()).filter(s => /^[a-z_]+\.[a-z0-9_]+$/.test(s)).slice(0, 30).join(',');
    indicatori.push({
      id: String(o?.id ?? '').slice(0, 20) || idCasuale(),
      tipo: TIPI.includes(o?.tipo) ? o.tipo : 'entita',
      nome: String(o?.nome ?? 'Indicatore').slice(0, 30),
      icona: ICONE[o?.icona] ? String(o.icona) : 'help-circle',
      colore: /^[0-9A-Fa-f]{6}$/.test(String(o?.colore)) ? String(o.colore).toUpperCase() : 'A3A9B5',
      gruppo: GRUPPI.includes(o?.gruppo) ? o.gruppo : 'elenco',
      entita,
      quando: QUANDO.includes(o?.quando) ? o.quando : 'attivo',
      soglia: Number.isFinite(Number(o?.soglia)) ? Number(o.soglia) : 0,
      valore: !!o?.valore,
    });
  }
  return { wifi: raw?.wifi !== false, batteria: raw?.batteria !== false, indicatori };
}

const num = (v: unknown) => { const n = parseFloat(String(v)); return Number.isFinite(n) ? n : null; };

function conta(home: Home, ind: IndicatoreCfg): number {
  const tutte = home.states();
  const on = (s: HAState) => vista(s).attivo;
  switch (ind.gruppo) {
    case 'luci': return tutte.filter(s => s.entity_id.startsWith('light.') && s.state === 'on').length;
    case 'aperture': return tutte.filter(s => s.entity_id.startsWith('binary_sensor.') && s.state === 'on'
      && ['door', 'window', 'garage_door', 'opening'].includes(s.attributes?.device_class)).length;
    case 'persone': return tutte.filter(s => s.entity_id.startsWith('person.') && s.state === 'home').length;
    case 'batterie': return tutte.filter(s => s.entity_id.startsWith('sensor.') && s.attributes?.device_class === 'battery'
      && (num(s.state) ?? 100) < (ind.soglia || 20)).length;
    default: return ind.entita.split(',').filter(Boolean).map(e => home.get(e)).filter((s): s is HAState => !!s && on(s)).length;
  }
}

/** Gli indicatori da mostrare adesso, nell'ordine scelto. */
export function calcolaBarra(home: Home, barra: BarraCfg): IndicatorePannello[] {
  const out: IndicatorePannello[] = [];
  for (const ind of barra.indicatori) {
    const i = ICONE[ind.icona] ?? ICONE['help-circle'];
    if (ind.tipo === 'notifiche' || ind.tipo === 'aggiornamenti' || ind.tipo === 'conteggio') {
      const n = ind.tipo === 'notifiche' ? home.notifiche().length
        : ind.tipo === 'aggiornamenti' ? home.states().filter(s => s.entity_id.startsWith('update.') && s.state === 'on').length
        : conta(home, ind);
      if (n === 0 && ind.quando !== 'sempre') continue;
      const p: IndicatorePannello = { i, c: n > 0 ? ind.colore : 'A3A9B5' };
      if (n > 0) p.n = n > 9 ? '9+' : String(n);
      if (ind.tipo === 'notifiche') p.a = 'notifiche';
      out.push(p);
    } else {
      const s = home.get(ind.entita);
      if (!s) continue;
      const v = vista(s);
      const valore = v.numero ?? num(s.state);
      const visibile = ind.quando === 'sempre' || (ind.quando === 'attivo' && v.attivo)
        || (ind.quando === 'soglia' && valore != null && valore > ind.soglia);
      if (!visibile) continue;
      const p: IndicatorePannello = { i, c: ind.colore };
      if (ind.valore) p.t = v.testo.length > 8 ? v.testo.slice(0, 8) : v.testo;
      out.push(p);
    }
  }
  return out;
}

/** Testo semplice per il pannello: niente markdown, lunghezza limitata. */
export function testoSemplice(s: string, max: number) {
  const t = s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max - 1) + '…' : t;
}
