/** La pagina Casa del pannello: scorciatoie agli angoli e al centro, meteo e sfondo che lo segue. */
import type { Home, HAState } from './home.js';
import { ICONE } from './icone.js';
import { COLORI, coloreAttuale, numero } from './formato.js';

/** Una scorciatoia: apre una pagina (`vai`) oppure manda un comando (`azione` su `entita`). */
export interface RapidoCfg { nome: string; icona: string; colore: string; vai: string; azione: string; entita: string }
export interface MeteoCfg {
  attivo: boolean;
  entita: string;       // weather.*, vuoto = il primo trovato
  temperatura: string;  // sensore da usare al posto del servizio meteo, vuoto = dal servizio meteo
  umidita: string;
  sfondo: boolean;      // lo sfondo di Casa segue il tempo
}
export interface CasaCfg {
  angoli: (RapidoCfg | null)[];         // in alto a sinistra, in alto a destra, in basso a sinistra, in basso a destra
  centro: RapidoCfg | 'auto' | null;    // auto = il prossimo scenario delle tapparelle
  meteo: MeteoCfg;
}

/** Pagine fisse che una scorciatoia può aprire, con l'aspetto proposto. Le altre sono "pagina:<id>". */
export const PAGINE_FISSE: Record<string, Pick<RapidoCfg, 'nome' | 'icona' | 'colore'>> = {
  clima: { nome: 'Clima', icona: 'fire', colore: 'FB923C' },
  scen: { nome: 'Scenari', icona: 'window-shutter', colore: '2DD4BF' },
  tapp: { nome: 'Tapparella', icona: 'window-shutter-open', colore: '2DD4BF' },
  pappa: { nome: 'Pappa', icona: 'cat', colore: 'FACC15' },
  cam: { nome: 'Camera', icona: 'camera', colore: 'C084FC' },
  menu: { nome: 'Menu', icona: 'view-grid', colore: '38BDF8' },
  sis: { nome: 'Sistema', icona: 'cog', colore: '94A3B8' },
};

const verso = (vai: string): RapidoCfg => ({ ...PAGINE_FISSE[vai], vai, azione: '', entita: '' });
/** Come esce di fabbrica: uguale alle scorciatoie scritte nel firmware. */
export const casaBase = (): CasaCfg => ({
  angoli: ['clima', 'scen', 'pappa', 'cam'].map(verso), centro: 'auto',
  meteo: { attivo: true, entita: '', temperatura: '', umidita: '', sfondo: true },
});

const ENTITA = /^[a-z_]+\.[a-z0-9_]+$/, AZIONE = /^[a-z_]+\.[a-z_]+$/;

export function sanitizzaCasa(raw: any, idPagine: string[]): CasaCfg {
  const base = casaBase();
  if (!raw || typeof raw !== 'object') return base;
  const rapido = (r: any): RapidoCfg | null => {
    if (!r || typeof r !== 'object') return null;
    const vai = String(r.vai ?? '');
    const pagina = Object.hasOwn(PAGINE_FISSE, vai) || (vai.startsWith('pagina:') && idPagine.includes(vai.slice(7)));
    const comando = !vai && ENTITA.test(String(r.entita)) && AZIONE.test(String(r.azione));
    if (!pagina && !comando) return null;  // anche una pagina che non c'è più
    return {
      nome: String(r.nome ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 20), icona: Object.hasOwn(ICONE, String(r.icona)) ? String(r.icona) : 'help-circle',
      colore: coloreAttuale(String(r.colore), COLORI[0]), vai: pagina ? vai : '',
      azione: comando ? String(r.azione).slice(0, 60) : '', entita: comando ? String(r.entita).slice(0, 120) : '',
    };
  };
  const m = raw.meteo ?? {};
  const scelta = (v: unknown, dominio: string) => { const e = String(v ?? ''); return ENTITA.test(e) && e.startsWith(`${dominio}.`) ? e.slice(0, 120) : ''; };
  return {
    angoli: base.angoli.map((b, i) => Array.isArray(raw.angoli) ? rapido(raw.angoli[i]) : b),
    centro: raw.centro === undefined || raw.centro === 'auto' ? 'auto' : rapido(raw.centro),
    meteo: {
      attivo: m.attivo !== false, sfondo: m.sfondo !== false,
      entita: scelta(m.entita, 'weather'), temperatura: scelta(m.temperatura, 'sensor'), umidita: scelta(m.umidita, 'sensor'),
    },
  };
}

/** Le scorciatoie come le legge il firmware: icone in codice, le tue pagine per posizione ("p0", "p1"...). */
export function casaPerIlPannello(c: CasaCfg, idPagine: string[]) {
  const r = (x: RapidoCfg | null) => {
    if (!x) return null;
    const i = x.vai.startsWith('pagina:') ? idPagine.indexOf(x.vai.slice(7)) : -1;
    if (x.vai.startsWith('pagina:') && i < 0) return null;
    return { nome: x.nome, icona: ICONE[x.icona] ?? ICONE['help-circle'], colore: x.colore, ...(x.vai ? { vai: i >= 0 ? `p${i}` : x.vai } : { azione: x.azione, entita: x.entita }) };
  };
  return { angoli: c.angoli.map(r), centro: c.centro === 'auto' ? 'auto' : r(c.centro) };
}

export const entitaCasa = (c: CasaCfg) => [...c.angoli, c.centro].flatMap(x => x && x !== 'auto' && x.entita ? [x.entita] : []);

const ICONA_METEO: Record<string, string> = {
  sunny: 'weather-sunny', 'clear-night': 'weather-night', partlycloudy: 'weather-partly-cloudy', cloudy: 'weather-cloudy', rainy: 'weather-rainy',
  pouring: 'weather-pouring', snowy: 'weather-snowy', 'snowy-rainy': 'weather-snowy-rainy', lightning: 'weather-lightning', 'lightning-rainy': 'weather-lightning-rainy',
  fog: 'weather-fog', hail: 'weather-hail', windy: 'weather-windy', 'windy-variant': 'weather-windy', exceptional: 'alert-circle',
};

export interface MeteoVista { icona: string; temperatura: string; umidita: string; cielo: string; notte: boolean }

const buono = (s?: HAState) => !!s && !['unavailable', 'unknown', ''].includes(s.state);

/** Il tempo da mostrare su Casa; tutto vuoto se è spento o se in Home Assistant non c'è un servizio meteo. */
export function meteoDi(home: Home, m: MeteoCfg): MeteoVista {
  const niente = { icona: '', temperatura: '', umidita: '', cielo: '', notte: false };
  if (!m.attivo) return niente;
  const s = m.entita ? home.get(m.entita) : home.states().filter(x => x.entity_id.startsWith('weather.') && buono(x)).sort((a, b) => a.entity_id.localeCompare(b.entity_id))[0];
  const tondo = (v: unknown, dopo: string) => { const x = parseFloat(String(v)); return Number.isFinite(x) ? `${numero(Math.round(x) + 0, 0)}${dopo}` : ''; };
  const misura = (sensore: string, attributo: string, dopo: string) => tondo(sensore ? home.get(sensore)?.state : s?.attributes?.[attributo], dopo);
  const cond = buono(s) ? s!.state : '';
  const notte = home.get('sun.sun')?.state === 'below_horizon' || cond === 'clear-night';
  const icona = notte && cond === 'sunny' ? 'weather-night' : notte && cond === 'partlycloudy' ? 'weather-night-partly-cloudy' : ICONA_METEO[cond] ?? '';
  return { icona, temperatura: misura(m.temperatura, 'temperature', '°'), umidita: misura(m.umidita, 'humidity', '%'), cielo: m.sfondo ? cond : '', notte };
}
