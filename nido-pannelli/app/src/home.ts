/** Collegamento a Home Assistant: stati, aree, eventi e chiamate ai servizi. */

export interface HAState { entity_id: string; state: string; attributes: Record<string, any>; last_changed: string; last_updated?: string }
export interface Area { id: string; name: string }

export interface Home {
  readonly kind: 'ha' | 'demo';
  connected: boolean;
  start(): Promise<void>;
  states(): HAState[];
  get(entity: string): HAState | undefined;
  areas(): Area[];
  areaOf(entity: string): string | null;
  /** Servizi disponibili, per dominio. */
  services(): Promise<Record<string, Record<string, unknown>>>;
  callService(domain: string, service: string, data: Record<string, unknown>): Promise<void>;
  onChange(cb: (entity: string, now: HAState | undefined) => void): void;
  /** Eventi di Home Assistant di un tipo (es. esphome.nido_pannelli_richiesta). */
  onEvent(type: string, cb: (data: Record<string, any>) => void): void;
  /** Notifiche persistenti di Home Assistant (quelle della campanella). */
  notifiche(): Notifica[];
  onNotifiche(cb: () => void): void;
}

export interface Notifica { id: string; titolo: string; messaggio: string; creata: string }

export class HAHome implements Home {
  readonly kind = 'ha' as const;
  connected = false;
  private ws?: WebSocket;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>();
  private stateMap = new Map<string, HAState>();
  private areaList: Area[] = [];
  private entityArea = new Map<string, string>();
  private changeCbs: ((e: string, n: HAState | undefined) => void)[] = [];
  private eventCbs = new Map<string, ((d: Record<string, any>) => void)[]>();
  private notifMap = new Map<string, Notifica>();
  private notifCbs: (() => void)[] = [];
  private notifSub: number | null = null;
  private readonly wsUrl: string;
  private readonly token: string;

  constructor(private log: (m: string) => void) {
    const base = process.env.HA_URL;
    this.token = process.env.HA_TOKEN ?? process.env.SUPERVISOR_TOKEN ?? '';
    this.wsUrl = base ? base.replace(/^http/, 'ws') + '/api/websocket' : 'ws://supervisor/core/websocket';
    if (!this.token) throw new Error('Token di Home Assistant mancante (SUPERVISOR_TOKEN o HA_TOKEN)');
  }

  async start() {
    await this.connect();
    setInterval(() => { if (this.connected) this.loadRegistries().catch(() => undefined); }, 10 * 60_000);
  }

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
            const states: HAState[] = await this.call({ type: 'get_states' });
            this.stateMap.clear();
            states.forEach(s => this.stateMap.set(s.entity_id, s));
            await this.call({ type: 'subscribe_events', event_type: 'state_changed' });
            for (const t of this.eventCbs.keys()) await this.call({ type: 'subscribe_events', event_type: t });
            for (const t of ['area_registry_updated', 'entity_registry_updated', 'device_registry_updated'])
              await this.call({ type: 'subscribe_events', event_type: t }).catch(() => undefined);
            await this.loadRegistries();
            // notifiche persistenti: arrivano come eventi legati a questa sottoscrizione
            this.notifMap.clear();
            this.notifSub = this.nextId;
            await this.call({ type: 'persistent_notification/subscribe' }).catch(() => { this.notifSub = null; });
            this.connected = true;
            this.log('Collegato a Home Assistant');
            resolve();
          } catch (e) { reject(e); }
        } else if (msg.type === 'result') {
          const p = this.pending.get(msg.id);
          if (p) { this.pending.delete(msg.id); msg.success ? p.resolve(msg.result) : p.reject(new Error(msg.error?.message ?? 'errore')); }
        } else if (msg.type === 'event' && this.notifSub !== null && msg.id === this.notifSub) {
          this.onNotificheEvento(msg.event ?? {});
        } else if (msg.type === 'event') {
          const et: string | undefined = msg.event?.event_type;
          if (et === 'state_changed') {
            const id: string = msg.event.data.entity_id;
            const ns: HAState | null = msg.event.data.new_state;
            if (ns) this.stateMap.set(id, ns); else this.stateMap.delete(id);
            this.changeCbs.forEach(cb => cb(id, ns ?? undefined));
          } else if (et?.endsWith('_registry_updated')) {
            this.loadRegistries().catch(() => undefined);
          } else if (et && this.eventCbs.has(et)) {
            this.eventCbs.get(et)!.forEach(cb => cb(msg.event.data ?? {}));
          }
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

  private async reconnect() {
    try { await this.connect(); } catch { setTimeout(() => this.reconnect(), 30_000); }
  }

  private call(msg: Record<string, unknown>): Promise<any> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try { this.ws!.send(JSON.stringify({ id, ...msg })); } catch (e) { this.pending.delete(id); reject(e); }
    });
  }

  private async loadRegistries() {
    const [areas, devices, entities] = await Promise.all([
      this.call({ type: 'config/area_registry/list' }),
      this.call({ type: 'config/device_registry/list' }),
      this.call({ type: 'config/entity_registry/list' }),
    ]);
    this.areaList = (areas as any[]).map(a => ({ id: a.area_id, name: a.name })).sort((a, b) => a.name.localeCompare(b.name, 'it'));
    const devArea = new Map<string, string>((devices as any[]).filter(d => d.area_id).map(d => [d.id, d.area_id]));
    this.entityArea.clear();
    for (const e of entities as any[]) {
      const a = e.area_id ?? (e.device_id ? devArea.get(e.device_id) : undefined);
      if (a) this.entityArea.set(e.entity_id, a);
    }
  }

  states() { return [...this.stateMap.values()]; }
  get(entity: string) { return this.stateMap.get(entity); }
  areas() { return this.areaList; }
  areaOf(entity: string) { const a = this.entityArea.get(entity); return a ? this.areaList.find(x => x.id === a)?.name ?? null : null; }
  onChange(cb: (e: string, n: HAState | undefined) => void) { this.changeCbs.push(cb); }
  onEvent(type: string, cb: (d: Record<string, any>) => void) {
    const list = this.eventCbs.get(type) ?? [];
    list.push(cb);
    this.eventCbs.set(type, list);
    if (this.connected) this.call({ type: 'subscribe_events', event_type: type }).catch(() => undefined);
  }
  async services() { return (await this.call({ type: 'get_services' })) as Record<string, Record<string, unknown>>; }

  private onNotificheEvento(ev: { type?: string; notifications?: Record<string, any> }) {
    const elenco = ev.notifications ?? {};
    if (ev.type === 'current') this.notifMap.clear();
    for (const [id, n] of Object.entries(elenco)) {
      if (ev.type === 'removed') this.notifMap.delete(id);
      else this.notifMap.set(id, { id, titolo: String(n?.title ?? ''), messaggio: String(n?.message ?? ''), creata: String(n?.created_at ?? '') });
    }
    this.notifCbs.forEach(cb => cb());
  }
  notifiche() { return [...this.notifMap.values()].sort((a, b) => b.creata.localeCompare(a.creata)); }
  onNotifiche(cb: () => void) { this.notifCbs.push(cb); }
  async callService(domain: string, service: string, data: Record<string, unknown>) {
    await this.call({ type: 'call_service', domain, service, service_data: data });
  }
}
