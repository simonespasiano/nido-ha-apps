/**
 * Collegamento diretto al distributore tramite Zigbee2MQTT (stesso broker MQTT di Home Assistant).
 * Si legge lo stato completo pubblicato da Zigbee2MQTT e si scrive su <base>/<nome>/set: così NIDO usa
 * tutto quello che il C1 espone (programma a bordo compreso), non solo le entità create in Home Assistant.
 */
import type { MqttCreds } from './home.js';
import { Mqtt } from './mqtt.js';

export const C1_MODELS = ['ZNCWWSQ01LM'];
export const C1_MODEL_IDS = ['aqara.feeder.acn001'];

export interface FeederDevice {
  ieee: string; friendly: string; model: string; vendor: string; description: string;
  firmware: string | null; dateCode: string | null; power: string | null; supported: boolean; interviewed: boolean;
}

export interface Link {
  readonly kind: 'z2m' | 'demo';
  connected: boolean;
  /** stato di Zigbee2MQTT (online/offline), null se sconosciuto */
  bridge: { online: boolean | null; version: string | null; permitJoin: boolean };
  start(): Promise<void>;
  devices(): FeederDevice[];
  set(friendly: string, payload: Record<string, unknown>): void;
  onState(cb: (ieee: string, payload: Record<string, any>) => void): void;
  onAvailability(cb: (ieee: string, online: boolean) => void): void;
  onDevices(cb: () => void): void;
  /** errori di scrittura segnalati da Zigbee2MQTT per un distributore */
  onDeviceError?(cb: (ieee: string, message: string) => void): void;
  /** per le entità di NIDO in Home Assistant (stesso broker) */
  mqtt?: Mqtt;
}

export class Z2MLink implements Link {
  readonly kind = 'z2m' as const;
  connected = false;
  bridge = { online: null as boolean | null, version: null as string | null, permitJoin: false };
  mqtt?: Mqtt;
  private list: FeederDevice[] = [];
  private stateCbs: ((ieee: string, p: Record<string, any>) => void)[] = [];
  private availCbs: ((ieee: string, online: boolean) => void)[] = [];
  private devCbs: (() => void)[] = [];
  private errCbs: ((ieee: string, message: string) => void)[] = [];
  private subscribed = new Set<string>();
  /** handler aggiuntivi per altri topic (comandi delle entità di NIDO) */
  extra: ((topic: string, payload: string) => void)[] = [];
  /** chiamate a ogni (ri)collegamento al broker */
  connectCbs: (() => void)[] = [];

  constructor(private base: string, private only: string[], private creds: () => Promise<MqttCreds | null>, private log: (m: string) => void) {}

  async start() {
    const c = await this.creds();
    if (!c) throw new Error('Broker MQTT non trovato: NIDO Pappa parla con il distributore tramite Zigbee2MQTT e serve l\'app Mosquitto');
    this.mqtt = new Mqtt({ ...c, clientId: `nido_pappa-${Math.random().toString(16).slice(2, 8)}`, will: { topic: 'nido_pappa/disponibile', payload: 'offline', retain: true }, log: this.log });
    this.mqtt.onConnect = () => { this.connected = true; this.connectCbs.forEach(cb => cb()); };
    this.mqtt.onMessage = (t, p) => this.onMessage(t, p);
    for (const t of ['bridge/devices', 'bridge/state', 'bridge/info', 'bridge/logging']) this.mqtt.subscribe(`${this.base}/${t}`);
    this.mqtt.start();
    // aspetta il collegamento (al massimo 10 s): se il broker non risponde l'app parte lo stesso e ritenta
    for (let i = 0; i < 40 && !this.mqtt.connected; i++) await new Promise(r => setTimeout(r, 250));
    this.connected = this.mqtt.connected;
  }

  devices() { return this.list; }
  onState(cb: (ieee: string, p: Record<string, any>) => void) { this.stateCbs.push(cb); }
  onAvailability(cb: (ieee: string, online: boolean) => void) { this.availCbs.push(cb); }
  onDevices(cb: () => void) { this.devCbs.push(cb); }
  onDeviceError(cb: (ieee: string, message: string) => void) { this.errCbs.push(cb); }

  set(friendly: string, payload: Record<string, unknown>) {
    if (!this.mqtt?.connected) throw new Error('Broker MQTT non collegato');
    this.mqtt.publish(`${this.base}/${friendly}/set`, JSON.stringify(payload));
  }

  /** chiede a Zigbee2MQTT di rileggere alcuni valori dal distributore */
  get(friendly: string, keys: string[]) {
    if (this.mqtt?.connected) this.mqtt.publish(`${this.base}/${friendly}/get`, JSON.stringify(Object.fromEntries(keys.map(k => [k, '']))));
  }

  private onMessage(topic: string, payload: string) {
    this.connected = true;
    if (!topic.startsWith(this.base + '/')) { this.extra.forEach(h => h(topic, payload)); return; }
    const rest = topic.slice(this.base.length + 1);
    if (rest === 'bridge/devices') return this.onDeviceList(payload);
    if (rest === 'bridge/state') {
      let s = payload; try { s = JSON.parse(payload).state ?? payload; } catch { /* testo semplice */ }
      this.bridge.online = s === 'online';
      return;
    }
    if (rest === 'bridge/info') {
      try { const j = JSON.parse(payload); this.bridge.version = j.version ?? null; this.bridge.permitJoin = !!j.permit_join; } catch { /* ignora */ }
      return;
    }
    if (rest === 'bridge/logging') {
      // es. "Publish 'set' 'serving_size' to 'Pappa cucina' failed: ..."
      try {
        const j = JSON.parse(payload);
        if (j.level !== 'error' || typeof j.message !== 'string') return;
        const dev = this.list.find(d => j.message.includes(`'${d.friendly}'`));
        if (dev) this.errCbs.forEach(cb => cb(dev.ieee, j.message));
      } catch { /* ignora */ }
      return;
    }
    if (rest.startsWith('bridge/')) return;
    const avail = rest.endsWith('/availability');
    const friendly = avail ? rest.slice(0, -'/availability'.length) : rest;
    const dev = this.list.find(d => d.friendly === friendly);
    if (!dev) return;
    if (avail) {
      let s = payload; try { s = JSON.parse(payload).state ?? payload; } catch { /* testo semplice */ }
      this.availCbs.forEach(cb => cb(dev.ieee, s === 'online'));
      return;
    }
    let j: any; try { j = JSON.parse(payload); } catch { return; }
    if (j && typeof j === 'object') this.stateCbs.forEach(cb => cb(dev.ieee, j));
  }

  private onDeviceList(payload: string) {
    let arr: any[]; try { arr = JSON.parse(payload); } catch { return; }
    if (!Array.isArray(arr)) return;
    const found = arr.filter(d => C1_MODELS.includes(d?.definition?.model) || C1_MODEL_IDS.includes(d?.model_id))
      .filter(d => !this.only.length || this.only.includes(d.friendly_name) || this.only.includes(d.ieee_address))
      .filter(d => !d.disabled)
      .map(d => ({
        ieee: String(d.ieee_address), friendly: String(d.friendly_name),
        model: d.definition?.model ?? d.model_id ?? '?', vendor: d.definition?.vendor ?? 'Aqara', description: d.definition?.description ?? 'Smart pet feeder C1',
        firmware: d.software_build_id ?? null, dateCode: d.date_code ?? null, power: d.power_source ?? null,
        supported: d.supported !== false && !!d.definition, interviewed: d.interview_completed !== false,
      }));
    const before = JSON.stringify(this.list);
    this.list = found;
    for (const d of found) {
      for (const t of [`${this.base}/${d.friendly}`, `${this.base}/${d.friendly}/availability`]) {
        if (this.subscribed.has(t)) continue;
        this.subscribed.add(t); this.mqtt!.subscribe(t);
      }
    }
    if (before !== JSON.stringify(found)) {
      this.log(found.length ? `Distributori trovati in Zigbee2MQTT: ${found.map(d => d.friendly).join(', ')}` : 'Nessun distributore Aqara C1 in Zigbee2MQTT');
      this.devCbs.forEach(cb => cb());
    }
  }
}
