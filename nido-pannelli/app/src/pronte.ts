/**
 * Pagine pronte con le entità trovate in Home Assistant.
 * Clima, tapparelle, pappa e camera hanno già una pagina fissa sul pannello: qui c'è il resto della casa.
 */
import type { HAState, Home } from './home.js';
import { proposta, type CardCfg } from './formato.js';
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
  const pagina = (nome: string, icona: string, cards: (CardCfg | null)[]): PaginaCfg | null => {
    const c = cards.filter((x): x is CardCfg => !!x);
    return c.length ? { id: idCasuale(), nome, icona, card: c } : null;
  };

  const inizia = (...domini: string[]) => tutte.filter(s => domini.some(d => s.entity_id.startsWith(`${d}.`)));
  // gli interruttori delle app NIDO sono già nelle pagine fisse del pannello
  const prese = inizia('switch').filter(s => s.attributes?.device_class === 'outlet' || /presa|prese/.test(s.entity_id));

  const pagine = [
    pagina('Luci', 'lightbulb', inizia('light').slice(0, MAX_CARD).map(s => card(s))),
    pagina('Prese', 'power-socket-eu', prese.slice(0, MAX_CARD).map(s => card(s))),
    pagina('Scene', 'palette', inizia('scene', 'script').slice(0, MAX_CARD).map(s => card(s))),
    pagina('Casa', 'home', [
      ...inizia('person').slice(0, 4).map(s => card(s)),
      ...tutte.filter(s => s.entity_id.startsWith('binary_sensor.')
        && ['door', 'window', 'garage_door', 'opening'].includes(s.attributes?.device_class)).slice(0, 6).map(s => card(s)),
      card(inizia('weather')[0], { largo: true }),
    ]),
  ].filter((p): p is PaginaCfg => !!p);
  return { pagine };
}
