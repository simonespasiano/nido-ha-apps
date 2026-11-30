// Diario, statistiche, distributore (calibrazione e impostazioni del C1) e avvisi.

/* ---------- diario ---------- */
const KIND_IC = { pasto: '🍽', saltato: '⚠️', comando: '📱', programma: '⏱', serbatoio: '🧺', manutenzione: '🧽', errore: '🚨', connessione: '📡', impostazioni: '⚙️', dispositivi: '🆕', sistema: 'ℹ️' };
async function renderEvents() {
  const qs = new URLSearchParams({ limit: 400 });
  if (ov.feeders.length > 1 && F()) qs.set('feeder', F().id);
  if ($('#ev-kind').value) qs.set('kind', $('#ev-kind').value);
  const ev = await api(`api/events?${qs}`);
  const name = id => ov.feeders.find(f => f.id === id)?.name ?? '';
  const dl = ts => new Date(ts).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  let day = '', html = '';
  ev.forEach((e, i) => {
    const d = dl(e.ts);
    if (d !== day) { day = d; html += `<div class="day">${d}</div>`; }
    const last = i === ev.length - 1 || dl(ev[i + 1].ts) !== d;
    html += `<div class="ev ${last ? 'last' : ''}"><time>${hhmm(e.ts)}</time><span class="ic">${KIND_IC[e.kind] ?? '•'}</span><span>${e.feeder && ov.feeders.length > 1 ? `<span class="room">${esc(name(e.feeder))}</span>` : ''}${esc(e.message)}</span></div>`;
  });
  $('#events').innerHTML = html || '<div class="empty">Nessun evento.</div>';
  const dt = $('#demo-tools');
  dt.hidden = !ov.demo;
  if (ov.demo && !dt.innerHTML) {
    dt.innerHTML = `<span class="note">Simula:</span>${[['pulsante', '👆 pulsante'], ['inceppamento', '🚨 inceppamento'], ['sblocca', '✓ sblocca'], ['offline', '📡 offline'], ['online', '📡 online']].map(([k, l]) => `<button class="btn small" data-sim="${k}">${l}</button>`).join('')}`;
    dt.querySelectorAll('[data-sim]').forEach(b => b.onclick = async () => { await run(() => api('api/demo/simulate', { kind: b.dataset.sim })); setTimeout(() => { refresh(); renderEvents(); }, 700); });
  }
}
$('#ev-kind').onchange = () => renderEvents();
loaders.diario = () => renderEvents().catch(e => toast(e.message, true));

/* ---------- statistiche ---------- */
let statDays = 14;
async function renderStats() {
  const f = F();
  if (!f) { $('#statistiche').innerHTML = '<div class="empty">Nessun distributore.</div>'; return; }
  const s = await api(`api/stats?feeder=${encodeURIComponent(f.id)}&days=${statDays}`);
  const tot = d => d.schedule + d.manual + d.remote;
  const max = Math.max(1, s.target ?? 0, ...s.perDay.map(tot)) * 1.1;
  const hmax = Math.max(1, ...s.byHour);
  const smax = Math.max(1, ...Object.values(s.bySource).map(x => x.grams));
  const every = Math.ceil(s.perDay.length / 8);
  $('#statistiche').innerHTML = `
    <div class="seg" id="st-range">${[7, 14, 30, 90, 365].map(d => `<button data-d="${d}" class="${d === statDays ? 'on' : ''}">${d === 365 ? '1 anno' : `${d} giorni`}</button>`).join('')}</div>
    <div class="kpis" style="margin:14px 0">
      <div class="kpi"><span>Media al giorno</span><b>${s.fullDays ? Math.round(s.avg) : '–'}<small>g</small></b><small>${s.target ? `razione ${s.target} g` : 'giorni completi'}</small></div>
      <div class="kpi"><span>Giorni in razione</span><b>${s.inTarget != null && s.fullDays ? `${s.inTarget}<small>/${s.fullDays}</small>` : '–'}</b><small>entro il 10%</small></div>
      <div class="kpi"><span>Pasti al giorno</span><b>${n1(s.avgMeals)}</b><small>${s.meals} in tutto</small></div>
      <div class="kpi"><span>Non confermati</span><b>${s.missed}</b><small>pasti del programma</small></div>
      <div class="kpi"><span>Puntualità</span><b>${s.punctuality != null ? s.punctuality : '–'}<small>s</small></b><small>ritardo medio sul programma</small></div>
      <div class="kpi"><span>Crocchette erogate</span><b>${(s.total / 1000).toFixed(2).replace('.', ',')}<small>kg</small></b><small>in ${s.days} giorni</small></div>
    </div>
    <div class="two">
      <div class="card"><h2>Grammi al giorno</h2>
        <div class="daychart">${s.target ? `<div class="tgt" style="bottom:${s.target / max * 100}%"><span>razione ${s.target} g</span></div>` : ''}
          ${s.perDay.map(d => `<div class="col" title="${d.day}: ${Math.round(tot(d))} g · ${d.meals} pasti">${['schedule', 'manual', 'remote'].map(k => d[k] ? `<i class="s-${k}" style="height:${d[k] / max * 100}%"></i>` : '').join('')}</div>`).join('')}</div>
        <div class="dayaxis">${s.perDay.filter((_, i) => i % every === 0).map(d => `<span>${d.day.slice(8)}/${d.day.slice(5, 7)}</span>`).join('')}<span>oggi</span></div>
        <p class="lg">${['schedule', 'manual', 'remote'].map(k => `<span><i class="s-${k}" style="height:10px;width:10px;border-radius:3px"></i>${{ schedule: 'Programma', manual: 'Pulsante', remote: 'A distanza' }[k]}</span>`).join('')}</p></div>
      <div class="card"><h2>A che ora</h2>
        <div class="hourchart">${s.byHour.map((v, h) => `<i style="height:${v / hmax * 100}%" title="${h}:00 · ${Math.round(v)} g"></i>`).join('')}</div>
        <div class="dayaxis"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>
        <h2 style="margin-top:12px">Da dove</h2>
        <div class="bars">${['schedule', 'manual', 'remote'].map(k => `<div class="bar"><span>${{ schedule: 'Programma', manual: 'Pulsante sul distributore', remote: 'A distanza' }[k]} <small class="muted">(${s.bySource[k].n})</small></span><i class="s-${k}" style="width:${s.bySource[k].grams / smax * 100}%"></i><b>${g(s.bySource[k].grams)}</b></div>`).join('')}</div>
        ${s.byWho.length ? `<p class="note" style="margin:6px 0 0">A distanza: ${s.byWho.map(w => `${esc(w.who)} ${w.n}`).join(' · ')}</p>` : ''}</div>
    </div>`;
  $('#st-range').querySelectorAll('button').forEach(b => b.onclick = () => { statDays = Number(b.dataset.d); renderStats(); });
}
loaders.statistiche = () => renderStats().catch(e => toast(e.message, true));

/* ---------- distributore ---------- */
function renderDistributore() {
  const el = $('#distributore');
  const f = F();
  if (!f) { el.innerHTML = '<div class="empty">Nessun distributore.</div>'; return; }
  const s = f.settings, d = f.dev;
  const tog = (id, on, dis) => `<label class="toggle"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><span></span></label>`;
  el.innerHTML = `
    <div class="two">
      <div class="card" id="cal-card"></div>
      <div class="card">
        <h2>Pulsante, spuntino e limiti</h2>
        <div class="form">
          <label class="frow"><span>Pulsante sul distributore<small>porzioni a ogni pressione; anche il pasto da Home Assistant</small></span><span><input type="number" id="s-btn" min="1" max="10" value="${s.buttonPortions}"> porz.</span></label>
          <label class="frow"><span>Spuntino</span><span><input type="number" id="s-snack" min="1" max="10" value="${s.snackPortions}"> porz.</span></label>
          <label class="frow"><span>Pasto non confermato dopo<small>minuti dall'orario del programma</small></span><span><input type="number" id="s-miss" min="3" max="120" value="${s.missedAfterMin}"> min</span></label>
          <label class="frow"><span>Massimo al giorno<small>oltre, NIDO e Home Assistant non danno altri pasti a distanza (0 = nessun limite). Il programma e il pulsante non sono limitati.</small></span><span><input type="number" id="s-max" min="0" max="2000" value="${s.maxDailyGrams}"> g</span></label>
          <label class="frow"><span>Nome in NIDO<small>vuoto = nome di Zigbee2MQTT</small></span><input type="text" id="s-name" maxlength="60" value="${esc(s.name ?? '')}" placeholder="${esc(d.friendly)}"></label>
        </div>
        <div class="dlg-actions"><button class="btn primary" id="s-save">Salva</button></div>
      </div>
      <div class="card">
        <h2>Sul distributore</h2>
        <div class="ctl"><span>Blocca i tasti<small>per evitare che l'animale (o un bambino) si serva da solo</small></span>${tog('o-lock', f.childLock === 'LOCK', f.online === false)}</div>
        <div class="ctl"><span>Spegni il LED di notte<small>dalle 21 alle 9</small></span>${tog('o-led', f.led === 'ON', f.online === false)}</div>
        <div class="ctl"><span>Peso della porzione sul distributore<small>numero intero 1–20 g, usato dal C1 per i suoi contatori. La calibrazione lo aggiorna da sola.</small></span><span class="numset"><input type="number" id="o-pw" min="1" max="20" value="${f.portionWeight ?? ''}"><button class="btn small" id="o-pw-ok">Imposta</button></span></div>
        <div class="ctl"><span>Messaggio vocale<small>si registra tenendo premuto il tasto del microfono sul distributore: viene riprodotto a ogni pasto</small></span><span class="muted">dal dispositivo</span></div>
      </div>
      <div class="card">
        <h2>Dispositivo</h2>
        <div class="kv">
          <span>Modello</span><b>${esc(d.vendor)} ${esc(d.model)} · ${esc(d.description)}</b>
          <span>Nome Zigbee2MQTT</span><b>${esc(d.friendly)}</b>
          <span>Indirizzo</span><code>${esc(d.ieee)}</code>
          <span>Firmware</span><b>${esc(d.firmware ?? '–')}${d.dateCode ? ` · ${esc(d.dateCode)}` : ''}${f.update?.state === 'available' ? ' · <span class="warn">aggiornamento disponibile</span>' : ''}</b>
          <span>Alimentazione</span><b>${esc(d.power ?? '–')}</b>
          <span>Collegamento</span><b>${f.online === false ? 'non raggiungibile' : f.online ? 'raggiungibile' : '–'}${f.linkquality != null ? ` · segnale ${f.linkquality}/255` : ''}</b>
          <span>Ultimo messaggio</span><b>${f.lastSeen ? ago(f.lastSeen) : '–'}</b>
          <span>Contatori del C1</span><b>${f.counters.portions ?? '–'} porzioni · ${f.counters.weight ?? '–'} g oggi</b>
        </div>
        <div class="actions"><button class="btn small" id="d-refresh" ${ov.demo ? 'disabled' : ''}>↻ Rileggi dal distributore</button></div>
        <p class="note" style="margin:0">Alimentazione: 5 V 1 A (alimentatore non incluso). Con 3 batterie D (LR20) nel fondo continua a erogare e resta collegato durante un blackout. È anche un ripetitore Zigbee.</p>
      </div>
    </div>`;
  renderCal();
  el.querySelector('#s-save').onclick = async () => {
    const v = id => el.querySelector(id).value;
    await run(() => fApi('settings', { buttonPortions: Number(v('#s-btn')), snackPortions: Number(v('#s-snack')), missedAfterMin: Number(v('#s-miss')), maxDailyGrams: Number(v('#s-max')), name: v('#s-name') }), r => r.warning || 'Salvato');
    refresh();
  };
  el.querySelector('#o-lock').onchange = async e => { await run(() => fApi('option', { key: 'child_lock', value: e.target.checked ? 'LOCK' : 'UNLOCK' }), e.target.checked ? 'Tasti bloccati' : 'Tasti sbloccati').catch(() => refresh()); };
  el.querySelector('#o-led').onchange = async e => { await run(() => fApi('option', { key: 'led_indicator', value: e.target.checked ? 'ON' : 'OFF' }), 'Fatto').catch(() => refresh()); };
  el.querySelector('#o-pw-ok').onclick = async () => { await run(() => fApi('option', { key: 'portion_weight', value: Number(el.querySelector('#o-pw').value) }), 'Impostato'); refresh(); };
  el.querySelector('#d-refresh').onclick = async () => { await run(() => fApi('refresh', {}), 'Richiesta inviata'); later(); };
}
loaders.distributore = () => renderDistributore();

/* ---------- calibrazione ----------
   I valori scritti stanno in calForm, così ridisegnare la scheda non li cancella mai. */
const calForm = { portions: 5, grams: '', manual: '', putBack: true };
let calPoll = null;
function renderCal() {
  const el = $('#cal-card');
  const f = F();
  if (!el || !f) return;
  const c = f.calibration, t = c.test, s = f.settings;
  const avg = s.calibratedGrams;
  const waiting = t && t.dispensed == null && !t.failed;
  const needManual = !t || t.failed;
  const spreadTxt = c.spread == null ? '' : c.spread <= 5 ? `pesate coerenti (±${c.spread}%)` : c.spread <= 15 ? `differenza normale per crocchette irregolari (±${c.spread}%)` : `pesate molto diverse (±${c.spread}%): controlla la tara e fai un'altra pesata`;
  el.innerHTML = `
    <h2>⚖️ Calibrazione con la bilancia</h2>
    <p class="note" style="margin:0">Il C1 non pesa: una porzione è un giro della ruota e i grammi dipendono dalla forma delle crocchette. Con la bilancia NIDO conosce i grammi veri. Più pesate fai (fino a ${c.max}), più il valore è stabile: NIDO usa la media.</p>
    <div class="kv"><span>Valore usato</span><b>${avg ? `${n1(avg)} g a porzione · ${c.history.length ? `media di ${c.history.length} ${c.history.length === 1 ? 'pesata' : 'pesate'}` : 'misurato'}` : `${f.portionWeight ?? '?'} g a porzione · valore del distributore, non misurato`}</b>
      ${spreadTxt ? `<span>Affidabilità</span><b class="${c.spread > 15 ? 'warn' : ''}">${spreadTxt}</b>` : ''}</div>
    <ol class="steps">
      <li><span>Togli la ciotola dal distributore, <b>svuotala</b>, appoggiala sulla bilancia e fai <b>tara</b>. Poi rimettila al suo posto.</span></li>
      <li><span>${waiting ? `⏳ Erogo ${porz(t.requested)}… aspetto la conferma del distributore`
        : t && !t.failed ? `✅ Il distributore ha erogato <b>${porz(t.dispensed)}</b> alle ${hhmm(t.ts)}${t.dispensed !== t.requested ? ` <span class="warn">(chieste ${t.requested})</span>` : ''} <button class="btn small" id="c-again">Rifai</button>`
        : `Eroga <input type="number" id="c-n" min="1" max="10" value="${calForm.portions}" style="width:60px"> porzioni di prova <button class="btn small" id="c-test" ${f.online === false ? 'disabled' : ''}>Eroga</button>
           ${t?.failed ? `<br><span class="warn">Il distributore non ha confermato l'erogazione delle ${t.requested} porzioni.</span>` : ''}
           <br><small class="muted">Almeno 5 porzioni per una misura precisa. Le prove non contano come pasto dell'animale.</small>`}</span></li>
      <li><span>Rimetti la ciotola sulla bilancia: <input type="number" id="c-g" min="1" max="500" step="0.1" value="${esc(calForm.grams)}" style="width:80px"> g
        ${needManual ? `<br><small class="muted">${t?.failed ? 'Quante porzioni sono uscite?' : 'Se le crocchette sono uscite in un altro modo (pulsante, app Aqara), indica quante porzioni hai pesato:'}</small> <input type="number" id="c-man" min="1" max="10" value="${esc(calForm.manual)}" style="width:60px"> porz.` : ''}</span></li>
      <li><span><label class="inline"><input type="checkbox" id="c-back" ${calForm.putBack ? 'checked' : ''}> Rimetto le crocchette nel serbatoio</label></span></li>
    </ol>
    <div class="dlg-actions">${c.history.length || avg ? '<button class="btn danger small" id="c-reset">Azzera calibrazione</button><span style="flex:1"></span>' : ''}<button class="btn primary" id="c-ok" ${waiting ? 'disabled' : ''}>Salva la pesata</button></div>
    ${c.history.length ? `<div class="scroll"><table class="mini"><tr><th>Pesata</th><th>Porzioni</th><th>Grammi</th><th>g a porzione</th></tr>
      ${c.history.slice().reverse().map(w => `<tr><td>${when(w.ts)}</td><td>${w.portions}</td><td>${n1(w.grams)}</td><td>${n1(w.per)}</td></tr>`).join('')}</table></div>` : ''}`;
  const bind = (id, k, fn = v => v) => { const i = el.querySelector(id); if (i) i.oninput = () => calForm[k] = fn(i.value); };
  bind('#c-n', 'portions', Number); bind('#c-g', 'grams'); bind('#c-man', 'manual');
  el.querySelector('#c-back').onchange = e => calForm.putBack = e.target.checked;
  el.querySelector('#c-test')?.addEventListener('click', async () => {
    await run(() => fApi('calibrate/test', { portions: calForm.portions }), r => r.message);
    pollCal();
  });
  el.querySelector('#c-again')?.addEventListener('click', async () => {
    if (!confirm('Erogare di nuovo le porzioni di prova? La prova precedente non pesata viene scartata.')) return;
    await run(() => fApi('calibrate/test', { portions: calForm.portions }), r => r.message);
    pollCal();
  });
  el.querySelector('#c-ok').onclick = async () => {
    const r = await run(() => fApi('calibrate', { grams: Number(calForm.grams), putBack: calForm.putBack, portions: calForm.manual ? Number(calForm.manual) : null }));
    toast(`Pesata salvata: ${n1(r.per)} g a porzione${r.history.length > 1 ? ` · media ${n1(r.avg)} g` : ''}`);
    calForm.grams = ''; calForm.manual = '';
    await refresh(true); renderCal();
  };
  el.querySelector('#c-reset')?.addEventListener('click', async () => {
    if (!confirm('Cancellare tutte le pesate e tornare al peso impostato sul distributore?')) return;
    await run(() => fApi('calibrate/reset', {}), 'Calibrazione azzerata'); await refresh(true); renderCal();
  });
}
/** dopo "Eroga" ridisegna solo la calibrazione finché il distributore conferma (al massimo 70 secondi) */
function pollCal() {
  clearInterval(calPoll);
  const until = Date.now() + 70_000;
  const step = async () => {
    await refresh(true);
    renderCal();
    const t = F()?.calibration.test;
    if (!t || t.dispensed != null || t.failed || Date.now() > until) clearInterval(calPoll);
  };
  calPoll = setInterval(step, 1500);
  step();
}

/* ---------- avvisi ---------- */
async function renderAvvisi() {
  const el = $('#impostazioni');
  const [st, data] = await Promise.all([api('api/settings'), api('api/data')]);
  const g0 = st.global, a = g0.alerts;
  const svcName = s => s === 'persistent_notification' ? 'Notifica in Home Assistant' : s.replace(/^mobile_app_/, '📱 ').replace(/_/g, ' ');
  const row = (k, label, sub, urgent) => `<div class="ctl"><span>${label}${urgent ? ' <span class="pill">anche di notte</span>' : ''}<small>${sub}</small></span><label class="toggle"><input type="checkbox" data-al="${k}" ${a[k] ? 'checked' : ''}><span></span></label></div>`;
  el.innerHTML = `
    <div class="two">
      <div class="card">
        <h2>Dove arrivano</h2>
        <div class="chips">${st.notifyServices.map(s => `<button class="chip ${g0.notify.includes(s) ? 'on' : ''}" data-svc="${esc(s)}">${esc(svcName(s))}</button>`).join('') || '<span class="note">Nessun servizio di notifica: installa l\'app Home Assistant sul telefono.</span>'}</div>
        <div class="actions"><button class="btn small" id="n-test">Invia una prova</button></div>
        <h2 style="margin-top:8px">Ore di silenzio</h2>
        <div class="f-row">dalle <input type="time" id="q-from" value="${a.quietFrom}"> alle <input type="time" id="q-to" value="${a.quietTo}"></div>
        <p class="note" style="margin:0">Di notte arrivano solo gli avvisi urgenti; gli altri aspettano il mattino.</p>
        <h2 style="margin-top:8px">Riepilogo della sera</h2>
        <div class="ctl"><span>Riepilogo della giornata<small>grammi, pasti, crocchette rimaste</small></span><span class="numset"><input type="time" id="q-sum" value="${a.summaryAt}"><label class="toggle"><input type="checkbox" data-al="summary" ${a.summary ? 'checked' : ''}><span></span></label></span></div>
      </div>
      <div class="card">
        <h2>Cosa segnalare</h2>
        ${row('missed', 'Pasto non confermato', 'un pasto del programma non è uscito', true)}
        ${row('error', 'Problema di erogazione', 'crocchette incastrate o serbatoio vuoto', true)}
        ${row('offline', 'Distributore non raggiungibile', 'da più di 5 minuti, e quando torna', true)}
        ${row('low', 'Crocchette in esaurimento', 'secondo la stima e le soglie della scheda Crocchette')}
        ${row('maintenance', 'Manutenzione', 'essiccante, ciotola e serbatoio')}
        ${row('manual', 'Pulsante premuto', 'qualcuno (o l\'animale) ha usato il tasto sul distributore; dice anche se in casa non c\'è nessuno')}
      </div>
    </div>
    <div class="dlg-actions" style="justify-content:flex-start"><button class="btn primary" id="n-save">Salva avvisi</button></div>
    <div class="two" style="margin-top:14px">
      <div class="card">
        <h2>In Home Assistant</h2>
        <p class="note" style="margin:0">${ov.ha.entities === 'mqtt' ? 'Per ogni distributore c\'è il dispositivo <b>NIDO Pappa</b> con i pulsanti <i>Dai da mangiare</i>, <i>Spuntino</i>, <i>Salta il prossimo pasto</i>, <i>Serbatoio riempito</i>, l\'interruttore <i>Programma pasti</i> e i sensori di oggi, ultimo e prossimo pasto, crocchette rimaste e problemi. Si usano in plance, automazioni e con Alexa o Google tramite Home Assistant.' : 'Le entità in Home Assistant sono spente (opzione “Crea le entità in Home Assistant”).'}</p>
        <p class="note" style="margin:0">Per dare un numero preciso di porzioni da un'automazione: <code>mqtt.publish</code> sul topic <code>nido_pappa/cmd/&lt;indirizzo&gt;/porzioni</code> con il numero come payload.</p>
      </div>
      <div class="card">
        <h2>Dati</h2>
        <p class="note" style="margin:0">${data.feedings} pasti e ${data.events} eventi${data.since ? ` dal ${new Date(data.since).toLocaleDateString('it-IT')}` : ''}. Restano sul Raspberry, nell'app.</p>
        <div class="actions"><button class="btn danger small" id="d-reset">Azzera storico</button></div>
      </div>
    </div>`;
  el.querySelectorAll('[data-svc]').forEach(b => b.onclick = () => b.classList.toggle('on'));
  const collect = () => {
    const alerts = { ...a };
    el.querySelectorAll('[data-al]').forEach(i => alerts[i.dataset.al] = i.checked);
    alerts.quietFrom = el.querySelector('#q-from').value; alerts.quietTo = el.querySelector('#q-to').value; alerts.summaryAt = el.querySelector('#q-sum').value;
    return { notify: [...el.querySelectorAll('[data-svc].on')].map(b => b.dataset.svc), alerts };
  };
  el.querySelector('#n-save').onclick = () => run(() => api('api/settings', collect()), 'Avvisi salvati');
  el.querySelector('#n-test').onclick = () => run(() => api('api/notify/test', { services: collect().notify }), 'Notifica inviata');
  el.querySelector('#d-reset').onclick = async () => {
    const v = prompt('Cancella pasti, diario e ricariche. Scrivi CANCELLA per confermare');
    if (v !== 'CANCELLA') return;
    await run(() => api('api/data/reset', { confirm: 'CANCELLA' }), 'Storico azzerato'); refresh(); renderAvvisi();
  };
}
loaders.impostazioni = () => renderAvvisi().catch(e => toast(e.message, true));
