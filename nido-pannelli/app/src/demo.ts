/** Home Assistant simulato per provare l'app sul computer (npm run demo). */
import type { Area, HAState, Home, Notifica } from './home.js';

const ora = () => new Date().toISOString();
const st = (entity_id: string, state: string, attributes: Record<string, any>): HAState => ({ entity_id, state, attributes, last_changed: ora() });

export class DemoHome implements Home {
  readonly kind = 'demo' as const;
  connected = true;
  private map = new Map<string, HAState>();
  private changeCbs: ((e: string, n: HAState | undefined) => void)[] = [];
  private notifCbs: (() => void)[] = [];
  private notif: Notifica[] = [
    { id: 'demo1', titolo: 'Nuovo dispositivo trovato', messaggio: 'Home Assistant ha trovato un nuovo dispositivo ESPHome: NIDO Pannello.', creata: new Date().toISOString() },
    { id: 'demo2', titolo: 'Accesso non riuscito', messaggio: 'Tentativo di accesso da 192.168.1.77 non riuscito.', creata: new Date(Date.now() - 3600_000).toISOString() },
  ];
  private area = new Map<string, string>();
  private areaList: Area[] = ['Sala', 'Cucina', 'Camera da letto', 'Cameretta', 'Bagno'].map(n => ({ id: n.toLowerCase().replace(/ /g, '_'), name: n }));

  constructor() {
    const add = (s: HAState, area?: string) => { this.map.set(s.entity_id, s); if (area) this.area.set(s.entity_id, area); };
    add(st('light.sala', 'on', { friendly_name: 'Luce sala', brightness: 180 }), 'sala');
    add(st('light.cucina', 'off', { friendly_name: 'Luce cucina' }), 'cucina');
    add(st('light.camera_da_letto', 'off', { friendly_name: 'Abat-jour camera' }), 'camera_da_letto');
    add(st('switch.presa_caffe', 'off', { friendly_name: 'Presa macchina caffè', device_class: 'outlet' }), 'cucina');
    add(st('cover.tapparella_soggiorno', 'open', { friendly_name: 'tapparella_soggiorno', current_position: 100 }), 'sala');
    for (const [k, n, pos] of [['camera_da_letto', 'Camera da letto', 0], ['cucina', 'Cucina', 40], ['cameretta', 'Cameretta', 100]] as const)
      add(st(`cover.tapparella_${k}`, pos ? 'open' : 'closed', { friendly_name: `Tapparella ${n.toLowerCase()}`, current_position: pos }), k);
    for (const n of ['Giorno', 'Notte', 'Film', 'Cucina pranzo'])
      add(st(`button.nido_tapparelle_scenario_${n.toLowerCase().replace(/ /g, '_')}`, 'unknown', { friendly_name: `NIDO Tapparelle Scenario ${n}` }));
    add(st('select.nido_tapparelle_modalita', 'Automatica', { friendly_name: 'NIDO Tapparelle Modalità', scenari: 'giorno|Giorno|1;notte|Notte|0;film|Film|0;cucina_pranzo|Cucina pranzo|0' }));
    for (const [k, n, t, sp, act] of [['sala', 'Sala', 19.5, 21, 'heating'], ['camera_da_letto', 'Camera da Letto', 18.6, 19, 'idle'], ['cameretta', 'Cameretta', 19.2, 20, 'heating'], ['bagno', 'Bagno', 19.3, 21, 'idle']] as const) {
      add(st(`climate.calorifero_${k}`, 'heat', { friendly_name: `Calorifero ${n}`, current_temperature: t, temperature: sp, hvac_action: act }), k);
      add(st(`sensor.sensore_${k}_temperature`, String(t), { friendly_name: `Sensore ${n} Temperatura`, device_class: 'temperature', unit_of_measurement: '°C' }), k);
      add(st(`sensor.sensore_${k}_humidity`, '55.2', { friendly_name: `Sensore ${n} Umidità`, device_class: 'humidity', unit_of_measurement: '%' }), k);
    }
    add(st('sensor.raspberry_pi_temperatura_cpu', '53.45', { friendly_name: 'Raspberry Pi Temperatura CPU', device_class: 'temperature', unit_of_measurement: '°C' }));
    add(st('binary_sensor.porta_ingresso', 'off', { friendly_name: 'Porta ingresso', device_class: 'door' }));
    add(st('script.buonanotte', 'off', { friendly_name: 'Buonanotte' }));
    add(st('scene.film', 'unknown', { friendly_name: 'Film' }));
    add(st('button.nido_pappa_0x54ef4410006a3925_dai_da_mangiare', 'unknown', { friendly_name: 'NIDO Pappa · Magiatoia Dai da mangiare' }));
    add(st('sensor.nido_pappa_0x54ef4410006a3925_prossimo_pasto', new Date(Date.now() + 3 * 3600_000).toISOString(), { friendly_name: 'Prossimo pasto', device_class: 'timestamp' }));
    add(st('person.simone', 'home', { friendly_name: 'Simone' }));
    add(st('sensor.balcone_temperature', '8.7', { friendly_name: 'Sensore Balcone Temperatura', device_class: 'temperature', unit_of_measurement: '°C' }));
    add(st('sensor.balcone_humidity', '64', { friendly_name: 'Sensore Balcone Umidità', device_class: 'humidity', unit_of_measurement: '%' }));
    add(st('weather.casa', 'partlycloudy', { friendly_name: 'Meteo casa', temperature: 9.4, humidity: 71 }));
    add(st('binary_sensor.finestra_cucina', 'on', { friendly_name: 'Finestra cucina', device_class: 'window' }), 'cucina');
    add(st('update.nido_clima_update', 'on', { friendly_name: 'NIDO Clima Update', latest_version: '0.8.4' }));
    add(st('sensor.nido_clima_impianto', 'acceso', { friendly_name: 'Impianto di riscaldamento' }));
    for (const k of ['soggiorno', 'camera_da_letto', 'cameretta', 'bagno'])
      add(st(`binary_sensor.nido_clima_${k}_calorifero`, k === 'cameretta' ? 'on' : 'off', { friendly_name: `Calorifero ${k}` }));
    const P = 'nido_pappa_0x54ef4410006a3925';
    add(st(`sensor.${P}_ultimo_pasto`, new Date(Date.now() - 4 * 3600_000).toISOString(), { friendly_name: 'NIDO Pappa · Magiatoia Ultimo pasto', device_class: 'timestamp' }));
    add(st(`sensor.${P}_pasti_oggi`, '2', { friendly_name: 'NIDO Pappa · Magiatoia Pasti oggi' }));
    add(st(`sensor.${P}_crocchette_rimaste`, '217', { friendly_name: 'NIDO Pappa · Magiatoia Crocchette rimaste' }));
    add(st(`binary_sensor.${P}_crocchette_in_esaurimento`, 'on', { friendly_name: 'NIDO Pappa · Magiatoia Crocchette in esaurimento', device_class: 'problem' }));
    add(st(`switch.${P}_programma_pasti`, 'on', { friendly_name: 'NIDO Pappa · Magiatoia Programma pasti' }));
    const fra = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
    const alle = (h: number, m: number) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString(); };
    add(st('sun.sun', 'above_horizon', { friendly_name: 'Sole', next_rising: alle(7, 37), next_setting: alle(16, 43) }));
    add(st('sensor.sensore_cucina_temperature', '19.8', { friendly_name: 'Sensore Cucina Temperatura', device_class: 'temperature', unit_of_measurement: '°C' }), 'cucina');
    add(st('sensor.nido_tapparelle_prossimo_movimento', fra(540), { friendly_name: 'NIDO Tapparelle Prossimo movimento', device_class: 'timestamp' }));
    add(st('switch.nido_tapparelle_tapparella_soggiorno_automatica', 'on', { friendly_name: 'NIDO Tapparelle Soggiorno automatica' }));
    add(st('switch.nido_tapparelle_protezione_dal_sole', 'off', { friendly_name: 'NIDO Tapparelle Protezione dal sole' }));
    add(st(`sensor.${P}_crocchette_oggi`, '38', { friendly_name: 'NIDO Pappa · Magiatoia Crocchette oggi' }));
    add(st(`sensor.${P}_livello_serbatoio`, '72', { friendly_name: 'NIDO Pappa · Magiatoia Livello serbatoio' }));
    add(st('sensor.nido_camera_ultimo_movimento', fra(-90), { friendly_name: 'NIDO Camera Ultimo movimento', device_class: 'timestamp' }));
    add(st('select.nido_camera_registra', 'Movimento', { friendly_name: 'NIDO Camera Registra' }));
    add(st('select.nido_camera_notifica', 'Persone', { friendly_name: 'NIDO Camera Notifica' }));
    add(st('switch.nido_camera_registrazione_e_notifiche', 'on', { friendly_name: 'NIDO Camera Registrazione e notifiche' }));
    for (const [e, v] of [['sensor.nido_pannello_batteria', '84'], ['binary_sensor.nido_pannello_batteria_collegata', 'on'], ['sensor.nido_pannello_stato_alimentazione', 'In carica'],
      ['binary_sensor.nido_pannello_alimentazione_usb', 'on'], ['sensor.nido_pannello_segnale_wi_fi', '-58'], ['sensor.nido_pannello_acceso_da', '190000'], ['number.nido_pannello_luminosita', '80']] as const)
      add(st(e, v, { friendly_name: e.split('.')[1].replace(/_/g, ' ') }));
    add(st('media_player.nido_pannello_altoparlante', 'idle', { friendly_name: 'Altoparlante', volume_level: 0.6 }));
    add(st('sensor.nido_camera_movimenti_oggi', '0', { friendly_name: 'NIDO Camera Movimenti oggi' }));
    add(st('button.nido_camera_scatta_foto', 'unknown', { friendly_name: 'NIDO Camera Scatta foto' }));
  }

  async start() { /* niente da collegare */ }
  states() { return [...this.map.values()]; }
  get(e: string) { return this.map.get(e); }
  areas() { return this.areaList; }
  areaOf(e: string) { const a = this.area.get(e); return a ? this.areaList.find(x => x.id === a)?.name ?? null : null; }
  onChange(cb: (e: string, n: HAState | undefined) => void) { this.changeCbs.push(cb); }
  onEvent() { /* nessun evento nel demo */ }
  async services() { return { esphome: { nido_pannello_dashboard: {}, nido_pannello_stato: {}, nido_pannello_meteo: {} } }; }
  notifiche() { return this.notif; }
  onNotifiche(cb: () => void) { this.notifCbs.push(cb); }

  async callService(domain: string, service: string, data: Record<string, unknown>) {
    if (domain === 'esphome') return;  // il pannello simulato riceve e basta
    if (domain === 'persistent_notification' && service === 'dismiss') {
      this.notif = this.notif.filter(n => n.id !== data.notification_id);
      this.notifCbs.forEach(cb => cb());
      return;
    }
    const e = String(data.entity_id ?? '');
    const s = this.map.get(e);
    if (!s) return;
    const next = { ...s, attributes: { ...s.attributes }, last_changed: ora() };
    if (service === 'toggle') next.state = s.state === 'on' ? 'off' : 'on';
    if (service === 'turn_on') next.state = 'on';
    if (service === 'turn_off') next.state = 'off';
    this.map.set(e, next);
    this.changeCbs.forEach(cb => cb(e, next));
  }
}
