/**
 * Pagine pronte con le entità trovate in Home Assistant.
 * Clima, tapparelle, pappa e camera hanno già una pagina fissa sul pannello: qui c'è il resto della casa.
 */
import type { HAState, Home } from './home.js';
import { COLORI_PAGINE, eScenario, nomeScenario, proposta, pulsanteProposto, type CardCfg } from './formato.js';
import type { PaginaCfg } from './pannelli.js';

/** Card al massimo per pagina pronta: di più si scorre troppo. */
const MAX_CARD = 12;

const idCasuale = () => Math.random().toString(36).slice(2, 10);

export function paginePronte(home: Home): { pagine: PaginaCfg[] } {
  const tutte = home.states();
  const nomeBreve = (s: HAState) => String(s.attributes?.friendly_name ?? s.entity_id)
    .replace(/^NIDO \w+( · \S+)? /, '').replace(/^Calorifero /, '').replace(/^Sensore /, '');

  const card = (s: HAState | undefined, extra: Partial<CardCfg> = {}): CardCfg | null => {
    if (!s) return null;
    return { id: idCasuale(), ...proposta(s), nome: nomeBreve(s), ...extra };
  };
  const pagina = (nome: string, icona: string, colore: string, cards: (CardCfg | null)[]): PaginaCfg | null => {
    const c = cards.filter((x): x is CardCfg => !!x);
    return c.length ? { id: idCasuale(), nome, icona, colore, card: c } : null;
  };

  const inizia = (...domini: string[]) => tutte.filter(s => domini.some(d => s.entity_id.startsWith(`${d}.`)));
  // gli interruttori delle app NIDO sono già nelle pagine fisse del pannello
  const prese = inizia('switch').filter(s => s.attributes?.device_class === 'outlet' || /presa|prese/.test(s.entity_id));

  const pagine = [
    pagina('Luci', 'lightbulb', 'FACC15', inizia('light').slice(0, MAX_CARD).map(s => card(s))),
    pagina('Prese', 'power-socket-eu', '38BDF8', prese.slice(0, MAX_CARD).map(s => card(s))),
    pagina('Scene', 'palette', 'F472B6', inizia('scene', 'script').slice(0, MAX_CARD).map(s => card(s))),
    pagina('Casa', 'home', 'A78BFA', [
      ...inizia('person').slice(0, 4).map(s => card(s)),
      ...tutte.filter(s => s.entity_id.startsWith('binary_sensor.')
        && ['door', 'window', 'garage_door', 'opening'].includes(s.attributes?.device_class)).slice(0, 6).map(s => card(s)),
      card(inizia('weather')[0], { largo: true }),
    ]),
  ].filter((p): p is PaginaCfg => !!p);
  return { pagine };
}

/**
 * Una card per tapparella con due scenari ciascuna. Se il nome di uno scenario contiene quello della tapparella
 * o della stanza ("Cucina notte") va solo lì; altrimenti si propongono i primi due che valgono per tutta la casa.
 */
export function paginaScenari(home: Home): PaginaCfg | null {
  const tutte = home.states();
  const covers = tutte.filter(s => s.entity_id.startsWith('cover.')).slice(0, MAX_CARD);
  if (!covers.length) return null;
  const scenari = tutte.filter(s => eScenario(s.entity_id));
  const pulito = (t: string) => t.toLowerCase().replace(/_/g, ' ').replace(/\b(nido|tapparelle|tapparella)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const maiuscola = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const luoghi = covers.map(c => [pulito(String(c.attributes?.friendly_name ?? c.entity_id.slice(6))), pulito(home.areaOf(c.entity_id) ?? '')].filter(Boolean));
  const contiene = (sc: HAState, l: string[]) => l.some(x => ` ${pulito(nomeScenario(sc))} `.includes(` ${x} `));
  const comuni = scenari.filter(sc => !luoghi.some(l => contiene(sc, l)));
  return {
    id: idCasuale(), nome: 'Scenari', icona: 'window-shutter', colore: COLORI_PAGINE[0],
    card: covers.map((c, i) => ({
      id: idCasuale(), ...proposta(c), tipo: 'scenari' as const, nome: maiuscola(luoghi[i][0] ?? 'Tapparella'),
      pulsanti: [...scenari.filter(sc => contiene(sc, luoghi[i])), ...comuni].slice(0, 2).map((s, k) => {
        const b = pulsanteProposto(s, k);
        // "Cucina pranzo" nella card della cucina diventa "Pranzo"
        const luogo = luoghi[i].find(l => contiene(s, [l]));
        const breve = luogo ? ` ${b.nome.toLowerCase()} `.replace(` ${luogo} `, ' ').trim() : '';
        return breve ? { ...b, nome: maiuscola(breve) } : b;
      }),
    })),
  };
}
