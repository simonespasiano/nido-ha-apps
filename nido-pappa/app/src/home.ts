/** Collegamento a Home Assistant: notifiche e credenziali del broker MQTT. I dati del distributore arrivano da Zigbee2MQTT. */

export interface MqttCreds { host: string; port: number; username?: string; password?: string; ssl?: boolean }

export interface Home {
  readonly kind: 'ha' | 'demo';
  connected: boolean;
  start(): Promise<void>;
  notifyServices(): Promise<string[]>;
  notify(service: string, title: string, message: string, tag?: string): Promise<void>;
  mqttService(): Promise<MqttCreds | null>;
  people(): { id: string; name: string; home: boolean }[];
}

export class HAHome implements Home {
  readonly kind = 'ha' as const;
  connected = false;
  private ws?: WebSocket;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>();
  private persons = new Map<string, { name: string; state: string }>();
  private readonly wsUrl: string;
  private readonly token: string;
  private readonly supervised: boolean;

  constructor(private log: (m: string) => void) {
    const base = process.env.HA_URL;
    this.token = process.env.HA_TOKEN ?? process.env.SUPERVISOR_TOKEN ?? '';
    this.supervised = !base && !!process.env.SUPERVISOR_TOKEN;
    this.wsUrl = base ? base.replace(/^http/, 'ws') + '/api/websocket' : 'ws://supervisor/core/websocket';
    if (!this.token) throw new Error('Token di Home Assistant mancante (SUPERVISOR_TOKEN o HA_TOKEN)');
  }

  async start() { await this.connect(); }

  private connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      let authed = false;
      ws.onmessage = async ev => {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'auth_required') ws.send(JSON.stringify({ type: 'auth', access_token: this.token }));
        else if (msg.type === 'auth_invalid') reject(new Error('Autenticazione Home Assistant fallita'));
        else if (msg.type === 'auth_ok') {
          authed = true;
          try {
            const states: any[] = await this.call({ type: 'get_states' });
            for (const s of states) if (s.entity_id.startsWith('person.')) this.persons.set(s.entity_id, { name: s.attributes.friendly_name ?? s.entity_id, state: s.state });
            await this.call({ type: 'subscribe_events', event_type: 'state_changed' });
            this.connected = true;
            this.log('Collegato a Home Assistant');
            resolve();
          } catch (e) { reject(e); }
        } else if (msg.type === 'result') {
          const p = this.pending.get(msg.id);
          if (p) { this.pending.delete(msg.id); msg.success ? p.resolve(msg.result) : p.reject(new Error(msg.error?.message ?? 'errore')); }
        } else if (msg.type === 'event' && msg.event?.event_type === 'state_changed') {
          const id: string = msg.event.data.entity_id;
          if (!id.startsWith('person.')) return;
          const ns = msg.event.data.new_state;
          if (ns) this.persons.set(id, { name: ns.attributes.friendly_name ?? id, state: ns.state }); else this.persons.delete(id);
        }
      };
      ws.onerror = () => { if (!authed) reject(new Error('Connessione a Home Assistant non riuscita')); };
      ws.onclose = () => {
        this.pending.forEach(p => p.reject(new Error('connessione chiusa')));
        this.pending.clear();
        if (authed) { this.connected = false; this.log('Connessione a Home Assistant persa, ritento tra 10 secondi'); setTimeout(() => this.reconnect(), 10_000); }
      };
    });
  }

  private async reconnect() { try { await this.connect(); } catch { setTimeout(() => this.reconnect(), 30_000); } }

  private call(msg: Record<string, unknown>): Promise<any> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try { this.ws!.send(JSON.stringify({ id, ...msg })); } catch (e) { this.pending.delete(id); reject(e); }
    });
  }

  people() { return [...this.persons.entries()].map(([id, p]) => ({ id, name: p.name, home: p.state === 'home' })); }

  async notifyServices(): Promise<string[]> {
    try {
      const s = await this.call({ type: 'get_services' });
      return ['persistent_notification', ...Object.keys(s.notify ?? {}).filter(n => !['persistent_notification', 'send_message'].includes(n)).sort()];
    } catch { return []; }
  }

  async notify(service: string, title: string, message: string, tag?: string) {
    if (service === 'persistent_notification')
      await this.call({ type: 'call_service', domain: 'persistent_notification', service: 'create', service_data: { title, message, notification_id: tag ? `nido_pappa_${tag}` : undefined } });
    else
      await this.call({ type: 'call_service', domain: 'notify', service, service_data: { title, message, data: tag ? { tag: `nido_pappa_${tag}`, group: 'nido_pappa' } : { group: 'nido_pappa' } } });
  }

  async mqttService(): Promise<MqttCreds | null> {
    if (process.env.MQTT_HOST) return { host: process.env.MQTT_HOST, port: Number(process.env.MQTT_PORT ?? 1883), username: process.env.MQTT_USER, password: process.env.MQTT_PASSWORD };
    if (!this.supervised) return null;
    try {
      const r = await fetch('http://supervisor/services/mqtt', { headers: { Authorization: `Bearer ${process.env.SUPERVISOR_TOKEN}` } });
      if (!r.ok) return null;
      const j: any = await r.json();
      const d = j.data ?? j;
      return d?.host ? { host: d.host, port: Number(d.port ?? 1883), username: d.username, password: d.password, ssl: !!d.ssl } : null;
    } catch { return null; }
  }
}
