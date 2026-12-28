/**
 * Dati delle pagine fisse del pannello (Casa, Clima, Scenari…), per disegnarle nell'anteprima.
 * Le entità sono le stesse scritte nel firmware (nido-pannello.yaml): se cambiano lì, vanno cambiate qui.
 */
import type { Home } from './home.js';

const PAPPA = 'nido_pappa_0x54ef4410006a3925';
const TAPPARELLA = 'cover.tapparella_soggiorno';

/** Nome breve → entità, oppure entità e attributo. */
const FISSE: Record<string, string | [string, string]> = {
  t_sala: 'sensor.sensore_sala_temperature', t_letto: 'sensor.sensore_camera_da_letto_temperature',
  t_cameretta: 'sensor.sensore_cameretta_temperature', t_bagno: 'sensor.sensore_bagno_temperature', t_cucina: 'sensor.sensore_cucina_temperature',
  h_sala: 'sensor.sensore_sala_humidity', h_letto: 'sensor.sensore_camera_da_letto_humidity',
  h_cameretta: 'sensor.sensore_cameretta_humidity', h_bagno: 'sensor.sensore_bagno_humidity',
  sp_sala: ['climate.calorifero_sala', 'temperature'], sp_letto: ['climate.calorifero_camera_da_letto', 'temperature'],
  sp_cameretta: ['climate.calorifero_cameretta', 'temperature'], sp_bagno: ['climate.calorifero_bagno', 'temperature'],
  scalda_sala: 'binary_sensor.nido_clima_soggiorno_calorifero', scalda_letto: 'binary_sensor.nido_clima_camera_da_letto_calorifero',
  scalda_cameretta: 'binary_sensor.nido_clima_cameretta_calorifero', scalda_bagno: 'binary_sensor.nido_clima_bagno_calorifero',
  impianto: 'sensor.nido_clima_impianto',
  alba: ['sun.sun', 'next_rising'], tramonto: ['sun.sun', 'next_setting'],
  tapp_stato: TAPPARELLA, tapp_pos: [TAPPARELLA, 'current_position'],
  tapp_modalita: 'select.nido_tapparelle_modalita', scenari: ['select.nido_tapparelle_modalita', 'scenari'],
  tapp_prossimo: 'sensor.nido_tapparelle_prossimo_movimento',
  tapp_pausa: 'binary_sensor.nido_tapparelle_tapparella_soggiorno_in_pausa_manuale',
  tapp_auto: 'switch.nido_tapparelle_tapparella_soggiorno_automatica', tapp_sole: 'switch.nido_tapparelle_protezione_dal_sole',
  pappa_prossimo: `sensor.${PAPPA}_prossimo_pasto`, pappa_ultimo: `sensor.${PAPPA}_ultimo_pasto`, pappa_pasti: `sensor.${PAPPA}_pasti_oggi`,
  pappa_oggi: `sensor.${PAPPA}_crocchette_oggi`, pappa_rimaste: `sensor.${PAPPA}_crocchette_rimaste`, pappa_serbatoio: `sensor.${PAPPA}_livello_serbatoio`,
  pappa_problema: `binary_sensor.${PAPPA}_problema`, pappa_esaurimento: `binary_sensor.${PAPPA}_crocchette_in_esaurimento`,
  pappa_manutenzione: `binary_sensor.${PAPPA}_manutenzione_da_fare`, pappa_orari: `switch.${PAPPA}_programma_pasti`,
  cam_movimenti: 'sensor.nido_camera_movimenti_oggi', cam_ultimo: 'sensor.nido_camera_ultimo_movimento',
  cam_registra: 'select.nido_camera_registra', cam_notifica: 'select.nido_camera_notifica', cam_attiva: 'switch.nido_camera_registrazione_e_notifiche',
};

/** Entità del pannello stesso: il nome comincia con quello del pannello. */
const DEL_PANNELLO: Record<string, [string, string, string?]> = {
  bat: ['sensor', 'batteria'], bat_presente: ['binary_sensor', 'batteria_collegata'], bat_stato: ['sensor', 'stato_alimentazione'],
  usb: ['binary_sensor', 'alimentazione_usb'], wifi: ['sensor', 'segnale_wi_fi'], acceso_da: ['sensor', 'acceso_da'],
  luminosita: ['number', 'luminosita'], volume: ['media_player', 'altoparlante', 'volume_level'],
};

/** Valori come li riceve il pannello; quelli sconosciuti mancano. */
export function datiQuadrante(home: Home, slug: string): Record<string, string> {
  const out: Record<string, string> = {};
  const metti = (chiave: string, entita: string, attributo?: string) => {
    const s = home.get(entita);
    const v = attributo ? s?.attributes?.[attributo] : s?.state;
    if (v != null && !['unknown', 'unavailable', ''].includes(String(v))) out[chiave] = String(v);
  };
  for (const [k, e] of Object.entries(FISSE)) typeof e === 'string' ? metti(k, e) : metti(k, ...e);
  for (const [k, [dominio, nome, attributo]] of Object.entries(DEL_PANNELLO)) metti(k, `${dominio}.${slug}_${nome}`, attributo);
  return out;
}
