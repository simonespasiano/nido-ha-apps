/**
 * NIDO Pappa in Home Assistant: per ogni distributore un dispositivo con pulsanti (pasto, spuntino, salta il prossimo,
 * serbatoio riempito, essiccante cambiato), il programma on/off e i sensori (oggi, ultimo e prossimo pasto,
 * crocchette rimaste, problemi), creati via MQTT discovery sullo stesso broker di Zigbee2MQTT.
 *
 * Per le automazioni c'è anche un comando libero: pubblica il numero di porzioni su
 *   nido_pappa/cmd/<ieee>/porzioni
 */
import type { Engine, Feeder } from './engine.js';
import { SOURCE_LABEL } from './model.js';
import type { Z2MLink } from './link.js';

const BASE = 'nido_pappa';
const AVAIL = `${BASE}/disponibile`;

export class Bridge {
  private published = new Set<string>();
  private last = new Map<string, string>();
  mode: 'mqtt' | 'off' = 'off';

  constructor(private e: Engine, private link: Z2MLink | null, private enabled: boolean, private log: (m: string) => void) {}

  start() {
    if (!this.enabled || !this.link?.mqtt) return;
    this.mode = 'mqtt';
    const m = this.link.mqtt;
    this.link.connectCbs.push(() => { m.publish(AVAIL, 'online', true); this.last.clear(); this.discovery(); this.push(); });
    this.link.extra.push((t, p) => this.onCommand(t, p).catch(err => this.log(`Comando da Home Assistant non eseguito: ${err instanceof Error ? err.message : err}`)));
    m.subscribe(`${BASE}/cmd/#`);
    m.subscribe('homeassistant/status');
    if (m.connected) { m.publish(AVAIL, 'online', true); this.discovery(); this.push(); }
    this.e.on(what => {
      if (what === 'devices' || what === 'settings') { this.discovery(); this.push(true); }
      else if (['state', 'feeding', 'tick', 'missed'].includes(what)) this.push();
    });
  }

  private cfg(f: Feeder, component: string, key: string, conf: Record<string, unknown>) {
    const id = f.dev.ieee.replace(/^0x/, '');
    const uid = `${BASE}_${id}_${key}`;
    const topic = `homeassistant/${component}/${uid}/config`;
    this.published.add(topic);
    const name = this.e.nameOf(f);
    this.link!.mqtt!.publish(topic, JSON.stringify({
      unique_id: uid, object_id: `nido_pappa_${name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${key}`,
      device: { identifiers: [`${BASE}_${id}`], name: `NIDO Pappa · ${name}`, manufacturer: 'NIDO', model: 'Distributore Aqara C1', via_device: undefined },
      availability_topic: AVAIL, ...conf,
    }), true);
  }

  private discovery() {
    const m = this.link?.mqtt;
    if (!m?.connected) return;
    const before = new Set(this.published);
    this.published.clear();
    for (const f of this.e.list()) {
      const st = `${BASE}/${f.dev.ieee}/stato`, cmd = `${BASE}/cmd/${f.dev.ieee}`;
      const attrs = { json_attributes_topic: st };
      this.cfg(f, 'button', 'pasto', { name: 'Dai da mangiare', icon: 'mdi:food-drumstick', command_topic: `${cmd}/pasto`, payload_press: 'PRESS' });
      this.cfg(f, 'button', 'spuntino', { name: 'Spuntino', icon: 'mdi:cookie', command_topic: `${cmd}/spuntino`, payload_press: 'PRESS' });
      this.cfg(f, 'button', 'salta', { name: 'Salta il prossimo pasto', icon: 'mdi:debug-step-over', command_topic: `${cmd}/salta`, payload_press: 'PRESS' });
      this.cfg(f, 'button', 'riempito', { name: 'Serbatoio riempito', icon: 'mdi:basket-fill', command_topic: `${cmd}/riempito`, payload_press: 'PRESS' });
      this.cfg(f, 'button', 'essiccante', { name: 'Essiccante cambiato', icon: 'mdi:water-off', command_topic: `${cmd}/essiccante`, payload_press: 'PRESS', entity_category: 'config' });
      this.cfg(f, 'switch', 'programma', { name: 'Programma pasti', icon: 'mdi:calendar-clock', state_topic: st, value_template: '{{ "ON" if value_json.programma else "OFF" }}', command_topic: `${cmd}/programma` });
      this.cfg(f, 'sensor', 'oggi', { name: 'Crocchette oggi', icon: 'mdi:scale', unit_of_measurement: 'g', device_class: 'weight', state_class: 'total_increasing', state_topic: st, value_template: '{{ value_json.oggi_g }}' });
      this.cfg(f, 'sensor', 'pasti_oggi', { name: 'Pasti oggi', icon: 'mdi:bowl-mix', state_topic: st, value_template: '{{ value_json.pasti_oggi }}' });
      this.cfg(f, 'sensor', 'ultimo', { name: 'Ultimo pasto', icon: 'mdi:clock-check-outline', device_class: 'timestamp', state_topic: st, value_template: '{{ value_json.ultimo or None }}', json_attributes_topic: st, json_attributes_template: '{{ value_json.ultimo_info | tojson }}' });
      this.cfg(f, 'sensor', 'prossimo', { name: 'Prossimo pasto', icon: 'mdi:clock-outline', device_class: 'timestamp', state_topic: st, value_template: '{{ value_json.prossimo or None }}', json_attributes_topic: st, json_attributes_template: '{{ value_json.prossimo_info | tojson }}' });
      this.cfg(f, 'sensor', 'crocchette', { name: 'Crocchette rimaste', icon: 'mdi:basket', unit_of_measurement: 'g', device_class: 'weight', state_class: 'measurement', state_topic: st, value_template: '{{ value_json.rimaste_g if value_json.rimaste_g is not none else None }}' });
      this.cfg(f, 'sensor', 'livello', { name: 'Livello serbatoio', icon: 'mdi:gauge', unit_of_measurement: '%', state_class: 'measurement', state_topic: st, value_template: '{{ value_json.livello if value_json.livello is not none else None }}' });
      this.cfg(f, 'sensor', 'giorni', { name: 'Crocchette per', icon: 'mdi:calendar-end', unit_of_measurement: 'd', device_class: 'duration', state_topic: st, value_template: '{{ value_json.giorni if value_json.giorni is not none else None }}' });
      this.cfg(f, 'binary_sensor', 'problema', { name: 'Problema', device_class: 'problem', state_topic: st, value_template: '{{ "ON" if value_json.problema else "OFF" }}', ...attrs, json_attributes_template: '{{ {"motivo": value_json.problema_motivo} | tojson }}' });
      this.cfg(f, 'binary_sensor', 'scorta', { name: 'Crocchette in esaurimento', icon: 'mdi:basket-off', device_class: 'problem', state_topic: st, value_template: '{{ "ON" if value_json.in_esaurimento else "OFF" }}' });
      this.cfg(f, 'binary_sensor', 'manutenzione', { name: 'Manutenzione da fare', icon: 'mdi:spray-bottle', device_class: 'problem', state_topic: st, value_template: '{{ "ON" if value_json.manutenzione else "OFF" }}', entity_category: 'diagnostic' });
    }
    for (const t of before) if (!this.published.has(t)) m.publish(t, '', true);
  }

  private payload(f: Feeder) {
    const v = this.e.view(f);
    const t = v.tank;
    const missedToday = v.today.slots.some(s => s.status === 'mancato');
    const problem = v.error ? 'problema di erogazione' : f.online === false ? 'non raggiungibile' : missedToday ? 'pasto non confermato oggi' : null;
    const next = v.next.find(n => !n.skipped);
    return {
      programma: v.scheduleActive, oggi_g: Math.round(v.today.grams), pasti_oggi: v.today.slots.filter(s => s.status === 'fatto').length + v.today.extra.length,
      ultimo: v.last ? new Date(v.last.ts).toISOString() : null,
      ultimo_info: v.last ? { porzioni: v.last.portions, grammi: v.last.grams, origine: SOURCE_LABEL[v.last.source], chi: v.last.who } : {},
      prossimo: next ? new Date(next.ts).toISOString() : null,
      prossimo_info: next ? { porzioni: next.size, grammi: Math.round(next.size * v.gpp) } : {},
      rimaste_g: t.known ? t.level : null, livello: t.known ? t.pct : null,
      giorni: t.known && t.daysLeft != null ? Math.round(t.daysLeft * 10) / 10 : null,
      in_esaurimento: t.known ? t.low : false,
      problema: !!problem, problema_motivo: problem,
      manutenzione: v.maintenance.some(m => m.overdue),
    };
  }

  private push(force = false) {
    const m = this.link?.mqtt;
    if (this.mode !== 'mqtt' || !m?.connected) return;
    for (const f of this.e.list()) {
      const json = JSON.stringify(this.payload(f));
      if (!force && this.last.get(f.dev.ieee) === json) continue;
      this.last.set(f.dev.ieee, json);
      m.publish(`${BASE}/${f.dev.ieee}/stato`, json, true);
    }
  }

  private async onCommand(topic: string, payload: string) {
    if (topic === 'homeassistant/status') { if (payload === 'online') { this.discovery(); this.push(true); } return; }
    if (!topic.startsWith(`${BASE}/cmd/`)) return;
    const [ieee, what] = topic.slice(BASE.length + 5).split('/');
    const f = this.e.get(ieee);
    if (!f) return;
    const ctx = { who: 'Home Assistant', reason: null };
    switch (what) {
      case 'pasto': await this.e.feed(ieee, f.settings.buttonPortions, { ...ctx, reason: 'pasto' }); break;
      case 'spuntino': await this.e.feed(ieee, f.settings.snackPortions, { ...ctx, reason: 'spuntino' }); break;
      case 'porzioni': {
        const n = parseInt(payload, 10);
        if (Number.isFinite(n)) await this.e.feed(ieee, n, ctx);
        break;
      }
      case 'salta': this.e.skipNext(ieee, 'Home Assistant'); break;
      case 'riempito': this.e.refill(ieee, 'pieno', null, 'Home Assistant'); break;
      case 'essiccante': this.e.setMaintenance(ieee, 'desiccant', 'Home Assistant'); break;
      case 'programma':
        if (payload === 'ON') this.e.resume(ieee, ctx); else this.e.suspend(ieee, null, ctx);
        break;
    }
    this.push(true);
  }
}
