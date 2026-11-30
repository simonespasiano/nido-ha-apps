// NIDO Pappa — interfaccia. Tutti gli URL sono relativi: funziona dentro l'ingress di Home Assistant.
const $ = sel => document.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hhmm = ts => new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const isToday = ts => new Date(ts).toDateString() === new Date().toDateString();
const when = ts => isToday(ts) ? `oggi ${hhmm(ts)}` : new Date(ts).toDateString() === new Date(Date.now() + 864e5).toDateString() ? `domani ${hhmm(ts)}`
  : new Date(ts).toDateString() === new Date(Date.now() - 864e5).toDateString() ? `ieri ${hhmm(ts)}` : `${new Date(ts).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' })} ${hhmm(ts)}`;
const ago = ts => { const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? 'adesso' : m < 60 ? `${m} min fa` : m < 1440 ? `${Math.round(m / 60)} h fa` : `${Math.round(m / 1440)} giorni fa`; };
const g = v => v == null ? '–' : `${Math.round(v)} g`;
const n1 = v => v == null ? '–' : (Math.round(v * 10) / 10).toString().replace('.', ',');
const porz = n => `${n} ${n === 1 ? 'porzione' : 'porzioni'}`;
const SRC = { schedule: 'programma', manual: 'pulsante', remote: 'a distanza' };
const SRC_IC = { schedule: '⏱', manual: '👆', remote: '📱' };
const SPECIES_IC = { gatto: '🐈', cane: '🐕', altro: '🐾' };

async function api(path, body) {
  const r = await fetch(path, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Errore ${r.status}`);
  return j;
}
function toast(msg, isError = false) {
  const t = $('#toast'); t.textContent = msg; t.className = isError ? 'error' : ''; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, isError ? 6000 : 3000);
}
const run = async (fn, ok) => { try { const r = await fn(); if (ok) toast(typeof ok === 'function' ? ok(r) : ok); return r; } catch (e) { toast(e.message, true); throw e; } };

function openDlg(title, sub, html, wide = false) {
  $('#dlg-title').textContent = title; $('#dlg-sub').innerHTML = sub || '';
  $('#dlg-body').innerHTML = `<div class="dlg-pad">${html}</div>`;
  $('#dlg').classList.toggle('wide', wide);
  if (!$('#dlg').open) $('#dlg').showModal();
  return $('#dlg-body');
}
const closeDlg = () => $('#dlg').close();

let ov = null;          // ultima panoramica
let current = null;     // distributore scelto
const F = () => ov?.feeders.find(f => f.id === current) ?? ov?.feeders[0] ?? null;
const fApi = (path, body) => api(`api/feeders/${encodeURIComponent(F().id)}/${path}`, body);

/* ---------- schede ---------- */
const loaders = {};
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
function showTab(name) {
  document.querySelectorAll('.tabs button').forEach(x => x.setAttribute('aria-selected', x.dataset.tab === name));
  document.querySelectorAll('.tab').forEach(t => t.hidden = t.id !== `tab-${name}`);
  history.replaceState(null, '', `#${name}`);
  loaders[name]?.();
}
const activeTab = () => document.querySelector('.tabs button[aria-selected="true"]').dataset.tab;
$('#feeder-sel').onchange = e => { current = e.target.value; localStorageSet('feeder', current); loaders[activeTab()]?.(); header(); };
function localStorageSet(k, v) { try { localStorage.setItem(`nido_pappa_${k}`, v); } catch { /* niente memoria locale */ } }
function localStorageGet(k) { try { return localStorage.getItem(`nido_pappa_${k}`); } catch { return null; } }

/* ---------- intestazione ---------- */
function header() {
  const f = F();
  const sel = $('#feeder-sel');
  sel.hidden = ov.feeders.length < 2;
  sel.innerHTML = ov.feeders.map(x => `<option value="${esc(x.id)}" ${x.id === f?.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  const pets = ov.pets.map(p => p.name);
  $('#subtitle').textContent = !ov.feeders.length ? 'Nessun distributore' : `${ov.feeders.length === 1 ? esc(f.name) : `${ov.feeders.length} distributori`}${pets.length ? ` · ${pets.join(', ')}` : ''}${ov.demo ? ' · demo' : ''}`;
  const sp = $('#statepill');
  if (f) {
    const st = f.error ? ['err', 'Problema di erogazione'] : f.online === false ? ['err', 'Non raggiungibile'] : !f.scheduleActive ? ['spento', 'Programma sospeso'] : ['ok', 'Tutto a posto'];
    sp.hidden = false;
    sp.innerHTML = `<span class="dot ${st[0]}"></span> ${st[1]}`;
  } else sp.hidden = true;
  const l = ov.link;
  $('#footer').textContent = `NIDO Pappa ${ov.version} · ${ov.demo ? 'modalità demo' : l.connected ? `Zigbee2MQTT${l.bridge.version ? ' ' + l.bridge.version : ''} ${l.bridge.online === false ? 'non attivo' : 'collegato'}` : 'broker MQTT non collegato'}${ov.ha.entities === 'mqtt' ? ' · entità in Home Assistant via MQTT' : ''}`;
}

/* ---------- Oggi ---------- */
function ring(done, target) {
  const R = 54, C = 2 * Math.PI * R;
  const pct = target ? Math.min(1, done / target) : done > 0 ? 1 : 0;
  const over = target && done > target * 1.1;
  return `<div class="ring"><svg viewBox="0 0 132 132"><circle class="bg" cx="66" cy="66" r="${R}" fill="none" stroke-width="12"/>
    <circle class="fg ${over ? 'over' : ''}" cx="66" cy="66" r="${R}" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg>
    <div class="c"><b>${Math.round(done)}</b><small>${target ? `su ${Math.round(target)} g` : 'grammi oggi'}</small></div></div>`;
}

function dayLine(f) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  const x = ts => Math.max(0, Math.min(100, (ts - d.getTime()) / 864e5 * 100));
  const pts = f.today.slots.map(s => `<span class="pt ${s.status}" style="left:${x(s.ts)}%" title="${hhmm(s.ts)} · ${porz(s.size)}">${s.size}</span>`).join('')
    + f.today.extra.map(e => `<span class="pt extra-${e.source === 'manual' ? 'manual' : 'remote'}" style="left:${x(e.ts)}%" title="${hhmm(e.ts)} · ${porz(e.portions)} · ${SRC[e.source]}"></span>`).join('');
  return `<div class="day-line"><div class="axis"></div><div class="nowmark" style="left:${x(Date.now())}%"></div>${pts}
    ${[0, 6, 12, 18, 24].map(h => `<span class="tlbl" style="left:${h / 24 * 100}%">${h}</span>`).join('')}</div>`;
}

function slotList(f) {
  const rows = [
    ...f.today.slots.map(s => ({ ts: s.feeding?.ts ?? s.ts, html: `<div class="slot ${s.status}"><time>${hhmm(s.ts)}</time><span class="st">${{ fatto: '✅', mancato: '⚠️', saltato_voluto: '⏭', previsto: '○', in_corso: '⏳' }[s.status]}</span>
      <span>${porz(s.size)} · ${{ fatto: `erogato alle ${hhmm(s.feeding?.ts)}`, mancato: 'non confermato', saltato_voluto: 'saltato (programma sospeso)', previsto: 'previsto', in_corso: 'in corso…' }[s.status]}</span>
      <span class="muted">${s.feeding ? g(s.feeding.grams) : g(s.size * f.gpp)}</span></div>` })),
    ...f.today.extra.map(e => ({ ts: e.ts, html: `<div class="slot"><time>${hhmm(e.ts)}</time><span class="st">${SRC_IC[e.source]}</span>
      <span>${porz(e.portions)} · ${e.reason === 'calibrazione' ? 'prova di calibrazione' : `${SRC[e.source]}${e.who ? ` (${esc(e.who)})` : ''}${e.reason ? ` · ${esc(e.reason)}` : ''}`}</span><span class="muted">${g(e.grams)}</span></div>` })),
  ].sort((a, b) => a.ts - b.ts);
  return rows.length ? `<div class="slots">${rows.map(r => r.html).join('')}</div>` : '<p class="note">Nessun pasto previsto oggi.</p>';
}

function problems(f) {
  const out = [];
  if (f.online === false) out.push(['bad', `📡 Il distributore non risponde${f.offlineSince ? ` dalle ${hhmm(f.offlineSince)}` : ''}. Se è alimentato il programma a bordo continua, ma NIDO non vede i pasti.`]);
  if (f.error) out.push(['bad', '⚠️ Il distributore segnala un problema di erogazione: controlla che le crocchette non siano incastrate e che il serbatoio non sia vuoto.']);
  const miss = f.today.slots.filter(s => s.status === 'mancato');
  if (miss.length) out.push(['bad', `⚠️ ${miss.length === 1 ? `Il pasto delle ${hhmm(miss[0].ts)} non è stato confermato` : `${miss.length} pasti di oggi non confermati`}. <button class="btn small" data-feed="${miss[0].size}" data-reason="recupero del pasto">Eroga ${porz(miss[0].size)}</button>`]);
  if (f.tank.known && f.tank.low) out.push(['warn', `🥣 Crocchette in esaurimento: circa ${g(f.tank.level)}${f.tank.daysLeft != null ? `, per ${((d) => d === 1 ? '1 giorno' : `${d} giorni`)(Math.max(0, Math.floor(f.tank.daysLeft)))}` : ''}. <button class="btn small" data-refill="1">L'ho riempito</button>`]);
  if (!f.tank.known) out.push(['warn', `🥣 NIDO non sa quante crocchette ci sono nel serbatoio. <button class="btn small" data-refill="1">Indicalo</button>`]);
  for (const m of f.maintenance.filter(m => m.overdue)) out.push(['warn', `🧽 ${m.label}: ${m.key === 'desiccant' ? 'cambia la bustina di essiccante' : 'da lavare'} (ultima volta ${new Date(m.last).toLocaleDateString('it-IT')}). <button class="btn small" data-maint="${m.key}">Fatto</button>`]);
  if (f.update?.state === 'available') out.push(['warn', `⬆️ Aggiornamento del firmware disponibile: si installa da Zigbee2MQTT (scheda OTA).`]);
  if (!f.settings.calibratedGrams) out.push(['', `⚖️ I grammi sono stimati dal valore del distributore (${f.portionWeight ?? '?'} g a porzione). <button class="btn small" data-tab-go="distributore">Calibra con la bilancia</button>`]);
  return out;
}

function feederCard(f) {
  const t = f.today, s = f.suspension;
  const next = f.next.find(n => !n.skipped);
  const pets = f.pets.map(p => `${SPECIES_IC[p.species] ?? '🐾'} ${esc(p.name)}`).join(' · ');
  const target = f.target ?? (t.planned.grams || null);
  const badges = [
    f.online === false ? '<span class="badge bad">non raggiungibile</span>' : f.online ? `<span class="badge good">collegato${f.linkquality != null ? ` · segnale ${f.linkquality}` : ''}</span>` : '<span class="badge">in attesa di dati</span>',
    f.error ? '<span class="badge bad">⚠️ problema di erogazione</span>' : '',
    !f.scheduleActive ? `<span class="badge on">⏸ programma sospeso${s?.until ? ` fino a ${when(s.until)}` : ''}${s?.reason ? ` · ${esc(s.reason)}` : ''} <button data-resume>riattiva</button></span>` : '',
    f.childLock === 'LOCK' ? '<span class="badge">🔒 tasti bloccati</span>' : '',
  ].join('');
  const alerts = problems(f);
  const st = Math.min(10, Math.max(1, Number(localStorageGet(`portions_${f.id}`)) || f.settings.buttonPortions));
  return `<div class="card fd" data-id="${esc(f.id)}">
    <div class="fd-head"><div><h2>${esc(f.name)}</h2><small>${pets || 'nessun animale collegato'}${f.friendly !== f.name ? ` · ${esc(f.friendly)}` : ''}</small></div><div class="badges">${badges}</div></div>
    ${alerts.length ? `<div class="alert-list">${alerts.map(a => `<p class="${a[0]}">${a[1]}</p>`).join('')}</div>` : ''}
    <div class="fd-top">
      <div class="form" style="gap:12px">
        <div class="ring-wrap">${ring(t.grams, target)}
          <div class="ring-info">
            <b>${porz(t.portions)} oggi</b>
            <span class="muted">${f.target ? `razione ${g(f.target)}${t.planned.grams ? ` · programma ${g(t.planned.grams)}` : ''}` : t.planned.portions ? `programma: ${porz(t.planned.portions)} ≈ ${g(t.planned.grams)}` : 'nessun programma oggi'}</span>
            <span>${f.last ? `Ultimo: <b>${when(f.last.ts)}</b> · ${porz(f.last.portions)} (${SRC[f.last.source]})` : 'Nessun pasto registrato'}</span>
            <span>${next ? `Prossimo: <b>${when(next.ts)}</b> · ${porz(next.size)} ≈ ${g(next.size * f.gpp)}` : f.scheduleActive ? 'Nessun pasto in programma' : 'Programma sospeso'}</span>
          </div></div>
        ${dayLine(f)}
        <div class="feed-box">
          <div class="stepper"><button class="btn round" data-step="-1" aria-label="Meno">−</button>
            <div class="sp center"><b data-portions>${st}</b><small>${st === 1 ? 'porz.' : 'porz.'}</small><div class="muted" data-grams style="font-size:12px">≈ ${g(st * f.gpp)}</div></div>
            <button class="btn round" data-step="1" aria-label="Più">+</button></div>
          <div class="actions"><button class="btn primary big" data-feed-now ${f.online === false || f.busy ? 'disabled' : ''}>${f.busy ? '⏳ Sto erogando…' : '🍽 Dai da mangiare'}</button>
            <button class="btn" data-feed="${f.settings.snackPortions}" data-reason="spuntino" ${f.online === false || f.busy ? 'disabled' : ''}>🍪 Spuntino</button></div>
        </div>
        <div class="actions">
          ${f.scheduleActive ? `<button class="btn small" data-skip ${next ? '' : 'disabled'}>⏭ Salta il prossimo</button><button class="btn small" data-suspend>⏸ Sospendi il programma</button>` : '<button class="btn small" data-resume>▶︎ Riattiva il programma</button>'}
          <button class="btn small" data-tab-go="programma">✏️ Modifica programma</button>
        </div>
      </div>
      <div class="form" style="gap:12px">
        <div><div class="card-head"><b>Pasti di oggi</b><span class="muted" style="font-size:12px">${t.slots.filter(x => x.status === 'fatto').length}/${t.slots.length} dal programma${t.extra.length ? ` · ${t.extra.length} extra` : ''}</span></div>${slotList(f)}</div>
        <div>
          <div class="card-head"><b>Crocchette</b><span class="muted" style="font-size:12px">${f.tank.known ? `${g(f.tank.level)} · ${f.tank.pct}%${f.tank.daysLeft != null ? ` · ${Math.floor(f.tank.daysLeft)} giorni` : ''}` : 'quantità sconosciuta'}</span></div>
          <div class="tankbar" style="margin-top:6px"><i class="${f.tank.low ? 'low' : ''}" style="width:${f.tank.known ? f.tank.pct : 0}%"></i><b style="left:${f.settings.lowPct}%"></b></div>
          <div class="actions" style="margin-top:8px"><button class="btn small" data-refill="1">🧺 Riempito</button><button class="btn small" data-tab-go="serbatoio">Dettagli</button></div>
        </div>
      </div>
    </div>
  </div>`;
}

function renderOggi() {
  const el = $('#oggi');
  if (!ov.feeders.length) {
    el.innerHTML = `<div class="empty"><h2 style="margin-top:0">Nessun distributore Aqara C1 trovato</h2>
      ${ov.link.error ? `<p><b>${esc(ov.link.error)}</b></p>` : ''}
      <ol class="steps">
        <li><span>Installa e avvia <b>Mosquitto</b> e <b>Zigbee2MQTT</b> (li usi già per tapparelle e valvole).</span></li>
        <li><span>In Zigbee2MQTT premi <b>Permetti l'accesso</b>, poi tieni premuto il tasto di reset del distributore per <b>5 secondi</b>: il LED lampeggia veloce e suona quando è abbinato. A volte servono due bip.</span></li>
        <li><span>Dai al distributore un nome chiaro in Zigbee2MQTT (es. <i>Pappa cucina</i>). Compare qui da solo.</span></li>
        <li><span>Se Zigbee2MQTT usa un topic diverso da <code>${esc(ov.link.baseTopic)}</code>, cambialo nella Configurazione dell'app.</span></li>
      </ol></div>`;
    return;
  }
  const list = ov.feeders.length > 1 ? ov.feeders : [F()];
  el.innerHTML = `<div class="feeders">${list.map(feederCard).join('')}</div>`;
  el.querySelectorAll('.fd').forEach(card => {
    const f = ov.feeders.find(x => x.id === card.dataset.id);
    const fa = (p, b) => api(`api/feeders/${encodeURIComponent(f.id)}/${p}`, b);
    const pEl = card.querySelector('[data-portions]'), gEl = card.querySelector('[data-grams]');
    card.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
      const n = Math.min(ov.limits.portions, Math.max(1, Number(pEl.textContent) + Number(b.dataset.step)));
      pEl.textContent = n; gEl.textContent = `≈ ${g(n * f.gpp)}`; localStorageSet(`portions_${f.id}`, n);
    });
    card.querySelector('[data-feed-now]').onclick = async () => { await run(() => fa('feed', { portions: Number(pEl.textContent) }), r => r.message); later(); };
    card.querySelectorAll('[data-feed]').forEach(b => b.onclick = async () => { await run(() => fa('feed', { portions: Number(b.dataset.feed), reason: b.dataset.reason || null }), r => r.message); later(); });
    card.querySelectorAll('[data-resume]').forEach(b => b.onclick = async () => { await run(() => fa('resume', {}), 'Programma riattivato'); refresh(); });
    card.querySelector('[data-skip]')?.addEventListener('click', async () => { await run(() => fa('skip', {}), r => r.message); refresh(); });
    card.querySelector('[data-suspend]')?.addEventListener('click', () => { current = f.id; suspendDialog(); });
    card.querySelectorAll('[data-refill]').forEach(b => b.onclick = () => { current = f.id; refillDialog(); });
    card.querySelectorAll('[data-maint]').forEach(b => b.onclick = async () => { await run(() => fa('maintenance', { what: b.dataset.maint }), 'Segnato'); refresh(); });
    card.querySelectorAll('[data-tab-go]').forEach(b => b.onclick = () => { current = f.id; header(); showTab(b.dataset.tabGo); });
  });
}
loaders.oggi = () => renderOggi();
const later = () => { refresh(); [2500, 6000, 12000, 20000, 35000].forEach(ms => setTimeout(() => refresh(true), ms)); };

function suspendDialog() {
  const f = F();
  const tomorrow = new Date(Date.now() + 864e5); tomorrow.setHours(7, 0, 0, 0);
  const loc = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const body = openDlg('Sospendi il programma', esc(f.name), `
    <p class="note">Il distributore passa in modalità manuale: i pasti programmati non escono finché il programma non viene riattivato. Il pulsante e i comandi a distanza funzionano sempre.</p>
    <div class="list">
      <label class="check"><input type="radio" name="sw" value="until" checked><span><b>Fino a</b> <input type="datetime-local" id="sus-until" value="${loc(tomorrow)}"><small>NIDO lo riattiva da solo all'ora scelta</small></span></label>
      <label class="check"><input type="radio" name="sw" value="forever"><span><b>Finché non lo riattivo io</b><small>ad esempio se l'animale è dal veterinario o in pensione</small></span></label>
      <label class="frow"><span>Motivo <small>facoltativo, finisce nel diario</small></span><input type="text" id="sus-reason" maxlength="60" placeholder="es. dal veterinario"></label>
    </div>
    <p class="note warn">Se Home Assistant è spento all'ora di fine, il programma riparte alla riaccensione di NIDO.</p>
    <div class="dlg-actions"><button class="btn primary" id="sus-ok">Sospendi</button></div>`);
  body.querySelector('#sus-ok').onclick = async () => {
    const forever = body.querySelector('input[name=sw]:checked').value === 'forever';
    const v = body.querySelector('#sus-until').value;
    await run(() => fApi('suspend', { until: forever ? null : new Date(v).getTime(), reason: body.querySelector('#sus-reason').value || null }), 'Programma sospeso');
    closeDlg(); refresh();
  };
}

function refillDialog() {
  const f = F();
  const t = f.tank;
  const body = openDlg('Crocchette nel serbatoio', esc(f.name), `
    <p class="note">Il C1 non ha un sensore di livello: NIDO stima le crocchette rimaste togliendo i grammi erogati da quelle che indichi qui.
      ${t.known ? `Adesso ne stima <b>${g(t.level)}</b>.` : ''}</p>
    <div class="list">
      <label class="check"><input type="radio" name="rk" value="pieno" checked><span><b>Riempito fino all'orlo</b><small>≈ ${g(f.settings.capacityGrams)} (si cambia in Crocchette → Capienza)</small></span></label>
      <label class="check"><input type="radio" name="rk" value="aggiunta"><span><b>Ho aggiunto</b> <input type="number" id="rk-add" min="0" max="5000" step="10" placeholder="grammi" style="width:100px"> g<small>pesa il sacchetto prima e dopo: la differenza è quanto hai versato</small></span></label>
      <label class="check"><input type="radio" name="rk" value="livello"><span><b>Ora ce ne sono</b> <input type="number" id="rk-lvl" min="0" max="5000" step="10" placeholder="grammi" style="width:100px"> g<small>per correggere la stima</small></span></label>
    </div>
    <div class="dlg-actions"><button class="btn primary" id="rk-ok">Salva</button></div>`);
  body.querySelector('#rk-add').onfocus = () => body.querySelector('input[value=aggiunta]').checked = true;
  body.querySelector('#rk-lvl').onfocus = () => body.querySelector('input[value=livello]').checked = true;
  body.querySelector('#rk-ok').onclick = async () => {
    const kind = body.querySelector('input[name=rk]:checked').value;
    const grams = kind === 'aggiunta' ? Number(body.querySelector('#rk-add').value) : kind === 'livello' ? Number(body.querySelector('#rk-lvl').value) : null;
    await run(() => fApi('refill', { kind, grams }), 'Crocchette aggiornate');
    closeDlg(); refresh();
  };
}

/* ---------- aggiornamento ---------- */
async function refresh(auto = false) {
  try {
    ov = await api('api/overview');
    if (!current || !ov.feeders.some(f => f.id === current)) current = localStorageGet('feeder');
    if (!ov.feeders.some(f => f.id === current)) current = ov.feeders[0]?.id ?? null;
    header();
    const t = activeTab();
    if (t === 'oggi') renderOggi();
    if ($('#dlg').open) return;
    // le schede con campi da compilare si ridisegnano solo dopo un'azione, non con l'aggiornamento automatico
    if (!auto && ['serbatoio', 'animali', 'distributore'].includes(t)) loaders[t]?.();
  } catch (e) { $('#subtitle').textContent = `Errore: ${e.message}`; }
}

window.addEventListener('DOMContentLoaded', async () => {
  await refresh();
  const t = location.hash.slice(1);
  if (t && document.querySelector(`.tabs button[data-tab="${t}"]`)) showTab(t);
  setInterval(() => { if (!document.hidden) refresh(true); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(true); });
});
