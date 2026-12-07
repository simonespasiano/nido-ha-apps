/** Pagine pronte: ricostruiscono l'interfaccia NIDO di partenza con le entità trovate in Home Assistant. */
import type { HAState, Home } from './home.js';
import { proposta, type CardCfg, type TipoCard } from './formato.js';
import type { PaginaCfg } from './pannelli.js';
import type { BarraCfg } from './barra.js';

const idCasuale = () => Math.random().toString(36).slice(2, 10);

export function paginePronte(home: Home): { pagine: PaginaCfg[]; barra: BarraCfg } {
  const tutte = home.states();
  const trova = (re: RegExp) => tutte.filter(s => re.test(s.entity_id));
  const una = (re: RegExp) => trova(re)[0];
  const nomeBreve = (s: HAState) => String(s.attributes?.friendly_name ?? s.entity_id)
    .replace(/^NIDO \w+( · \S+)? /, '').replace(/^Calorifero /, '').replace(/^Sensore /, '');

  const card = (s: HAState | undefined, extra: Partial<CardCfg> = {}): CardCfg | null => {
    if (!s) return null;
    return { id: idCasuale(), ...proposta(s), nome: nomeBreve(s), ...extra };
  };
  const tipo = (t: TipoCard, azione = ''): Partial<CardCfg> => ({ tipo: t, azione });
  const pagina = (nome: string, icona: string, cards: (CardCfg | null)[]): PaginaCfg | null => {
    const c = cards.filter((x): x is CardCfg => !!x);
    return c.length ? { id: idCasuale(), nome, icona, card: c } : null;
  };

  const climi = trova(/^climate\./);
  const tapparelle = trova(/^cover\./);
  const pappa = (suffisso: string) => una(new RegExp(`^[a-z_]+\\.nido_pappa_.*_${suffisso}$`));
  const camera = (suffisso: string) => una(new RegExp(`^[a-z_]+\\.nido_camera_${suffisso}$`));
  const impianto = una(/^sensor\.nido_clima_impianto$/);

  const pagine = [
    pagina('Casa', 'home', [
      card(climi.find(c => /sala|soggiorno/.test(c.entity_id)) ?? climi[0]),
      card(tapparelle[0]),
      card(pappa('prossimo_pasto'), { nome: 'Prossimo pasto', icona: 'cat' }),
      card(pappa('crocchette_rimaste'), { nome: 'Crocchette rimaste', icona: 'bowl' }),
      card(camera('movimenti_oggi'), { nome: 'Movimenti oggi', icona: 'cctv' }),
      card(impianto, { nome: 'Riscaldamento', icona: 'radiator', colore: 'F5A524' }),
    ]),
    pagina('Clima', 'thermometer', [
      ...climi.map(c => card(c, { passo: 0.5 })),
      card(una(/^sensor\.sensore_cucina_temperature$/), { nome: 'Cucina' }),
      card(una(/^sensor\.sensore_cucina_humidity$/), { nome: 'Umidità cucina' }),
    ]),
    pagina('Tapparelle', 'window-shutter', [
      ...tapparelle.map(c => card(c, { largo: tapparelle.length === 1 })),
      card(una(/^switch\.nido_tapparelle_.*_automatica$/), { nome: 'Automatica', ...tipo('interruttore', 'switch.toggle') }),
      card(una(/^switch\.nido_tapparelle_protezione_dal_sole$/), { nome: 'Protezione dal sole', icona: 'white-balance-sunny', ...tipo('interruttore', 'switch.toggle') }),
      card(una(/^select\.nido_tapparelle_modalita$/), { nome: 'Modalità', icona: 'cog' }),
      card(una(/^sensor\.nido_tapparelle_prossimo_movimento$/), { nome: 'Prossimo movimento', icona: 'bell' }),
    ]),
    pagina('Pappa', 'cat', [
      card(pappa('prossimo_pasto'), { nome: 'Prossimo pasto', icona: 'cat' }),
      card(pappa('ultimo_pasto'), { nome: 'Ultimo pasto', icona: 'bowl' }),
      card(pappa('pasti_oggi'), { nome: 'Pasti oggi', icona: 'food-drumstick' }),
      card(pappa('crocchette_rimaste'), { nome: 'Crocchette rimaste', icona: 'bowl' }),
      card(pappa('crocchette_in_esaurimento'), { nome: 'Crocchette', icona: 'alert-circle', colore: 'F87171' }),
      card(pappa('programma_pasti'), { nome: 'Programma pasti', ...tipo('interruttore', 'switch.toggle') }),
      card(pappa('spuntino'), { nome: 'Spuntino' }),
      card(pappa('salta_il_prossimo_pasto'), { nome: 'Salta il prossimo' }),
      card(pappa('dai_da_mangiare'), { nome: 'Dai da mangiare', icona: 'cat', colore: 'F5A524', largo: true }),
    ]),
    pagina('Camera', 'cctv', [
      card(camera('movimenti_oggi'), { nome: 'Movimenti oggi', icona: 'motion-sensor' }),
      card(camera('ultimo_movimento'), { nome: 'Ultimo movimento', icona: 'bell' }),
      card(camera('scatta_foto'), { nome: 'Scatta foto', icona: 'camera' }),
      card(camera('registra_30_secondi'), { nome: 'Registra 30 s', icona: 'webcam' }),
      card(camera('registrazione_e_notifiche'), { nome: 'Registrazione e notifiche', ...tipo('interruttore', 'switch.toggle'), largo: true }),
    ]),
  ].filter((p): p is PaginaCfg => !!p).slice(0, 5);

  const caloriferi = trova(/^binary_sensor\.nido_clima_.*_calorifero$/).map(s => s.entity_id).join(',');
  const barra: BarraCfg = {
    wifi: true, batteria: true,
    indicatori: [
      { id: idCasuale(), tipo: 'notifiche', nome: 'Notifiche', icona: 'bell', colore: 'F2F3F5', gruppo: 'elenco', entita: '', quando: 'sempre', soglia: 0, valore: false },
      { id: idCasuale(), tipo: 'aggiornamenti', nome: 'Aggiornamenti', icona: 'arrow-down', colore: '5EB1FF', gruppo: 'elenco', entita: '', quando: 'attivo', soglia: 0, valore: false },
      { id: idCasuale(), tipo: 'conteggio', nome: 'Aperture', icona: 'door-open', colore: 'F5A524', gruppo: 'aperture', entita: '', quando: 'attivo', soglia: 0, valore: false },
      ...(caloriferi ? [{ id: idCasuale(), tipo: 'conteggio' as const, nome: 'Riscaldamento', icona: 'radiator', colore: 'F5A524', gruppo: 'elenco' as const, entita: caloriferi, quando: 'attivo' as const, soglia: 0, valore: false }] : []),
      ...(home.get('sensor.raspberry_pi_temperatura_cpu') ? [{ id: idCasuale(), tipo: 'entita' as const, nome: 'Raspberry caldo', icona: 'thermometer', colore: 'F87171', gruppo: 'elenco' as const, entita: 'sensor.raspberry_pi_temperatura_cpu', quando: 'soglia' as const, soglia: 70, valore: true }] : []),
    ],
  };
  return { pagine, barra };
}
