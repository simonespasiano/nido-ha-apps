// Programma dei pasti (salvato a bordo del distributore: funziona anche con Home Assistant spento).
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const WD = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
const pad2 = n => String(n).padStart(2, '0');
let draft = null, draftFor = null, dirty = false;

function renderProgramma() {
  const el = $('#programma');
  const f = F();
  if (!f) { el.innerHTML = '<div class="empty">Nessun distributore.</div>'; return; }
  if (draftFor !== f.id || !dirty) { draft = f.meals.map(m => ({ ...m })); draftFor = f.id; dirty = false; }
  const daysOpt = sel => ov.days.map(d => `<option value="${d.id}" ${d.id === sel ? 'selected' : ''}>${esc(d.label)}</option>`).join('');
  const target = f.target;
  const week = WEEK.map(dow => {
    const p = draft.filter(m => ov.days.find(d => d.id === m.days).set.includes(dow)).reduce((s, m) => s + m.size, 0);
    const gr = p * f.gpp;
    const cls = !target ? '' : Math.abs(gr - target) <= target * 0.1 ? 'ok' : gr > target ? 'hi' : 'lo';
    return `<div class="${cls} ${new Date().getDay() === dow ? 'today' : ''}">${WD[dow]}<b>${Math.round(gr)} g</b>${porz(p)}</div>`;
  }).join('');
  const s = f.suspension;
  el.innerHTML = `
    <div class="two">
      <div class="card">
        <div class="card-head"><h2>Pasti programmati</h2><span class="muted" style="font-size:12px">${draft.length}/${ov.limits.meals}</span></div>
        <p class="note" style="margin:0">Il programma è salvato <b>nel distributore</b>: continua a funzionare anche se Home Assistant o il Wi-Fi sono spenti${f.dev.power ? '' : ''}, e con le batterie D (LR20) anche durante un blackout.</p>
        <div id="meals">${draft.length ? draft.map((m, i) => `
          <div class="meal-row" data-i="${i}">
            <input type="time" value="${pad2(m.hour)}:${pad2(m.minute)}" data-k="time" aria-label="Orario">
            <select data-k="days" aria-label="Giorni">${daysOpt(m.days)}</select>
            <span class="mini-step"><button data-d="-1" aria-label="Meno">−</button><span>${m.size} porz.</span><button data-d="1" aria-label="Più">+</button></span>
            <span class="mg muted">≈ ${g(m.size * f.gpp)}</span>
            <button class="icon-btn" data-del aria-label="Elimina">✕</button>
          </div>`).join('') : '<p class="note">Nessun pasto: il distributore eroga solo con il pulsante o a distanza.</p>'}</div>
        <div class="actions"><button class="btn" id="m-add" ${draft.length >= ov.limits.meals ? 'disabled' : ''}>+ Aggiungi pasto</button><button class="btn" id="m-wiz">🪄 Distribuisci la razione</button></div>
        ${dirty ? `<div class="dirty-bar"><span>Modifiche non salvate</span><span style="flex:1"></span><button class="btn" id="m-undo">Annulla</button><button class="btn primary" id="m-save">Salva sul distributore</button></div>` : ''}
      </div>
      <div class="form" style="gap:14px">
        <div class="card">
          <h2>La settimana</h2>
          <div class="week">${week}</div>
          <p class="note" style="margin:0">${target ? `Razione giornaliera: <b>${g(target)}</b> (${f.pets.map(p => esc(p.name)).join(' + ')}). In verde i giorni entro il 10%.` : 'Aggiungi la razione giornaliera nella scheda Animali per confrontarla con il programma.'}
            ${f.settings.calibratedGrams ? '' : ` I grammi usano ${f.portionWeight ?? '?'} g a porzione: calibra il distributore per valori precisi.`}</p>
        </div>
        <div class="card">
          <div class="card-head"><h2>Stato</h2>${f.scheduleActive ? '<span class="badge good">attivo</span>' : '<span class="badge on">sospeso</span>'}</div>
          ${!f.scheduleActive ? `<p style="margin:0">Sospeso${s?.until ? ` fino a <b>${when(s.until)}</b>` : ' finché non lo riattivi'}${s?.reason ? ` · ${esc(s.reason)}` : ''}${s?.who ? ` · da ${esc(s.who)}` : ''}.</p>` : ''}
          <div class="actions">${f.scheduleActive ? '<button class="btn" id="p-skip">⏭ Salta il prossimo</button><button class="btn" id="p-sus">⏸ Sospendi…</button>' : '<button class="btn primary" id="p-res">▶︎ Riattiva</button>'}</div>
          <h3 class="muted" style="font-size:12px;margin:6px 0 0;text-transform:uppercase;letter-spacing:.4px">Prossimi pasti</h3>
          <div class="slots">${f.next.length ? f.next.map(n => `<div class="slot ${n.skipped ? 'saltato_voluto' : ''}"><time>${hhmm(n.ts)}</time><span class="st">${n.skipped ? '⏭' : '○'}</span><span>${when(n.ts).replace(/ \d\d:\d\d$/, '')} · ${porz(n.size)}</span><span class="muted">${g(n.size * f.gpp)}</span></div>`).join('') : '<p class="note">Nessuno.</p>'}</div>
        </div>
      </div>
    </div>`;
  const touch = () => { dirty = true; renderProgramma(); };
  el.querySelectorAll('.meal-row').forEach(row => {
    const m = draft[Number(row.dataset.i)];
    row.querySelector('[data-k=time]').onchange = e => { const [h, mi] = e.target.value.split(':').map(Number); if (Number.isFinite(h)) { m.hour = h; m.minute = mi; touch(); } };
    row.querySelector('[data-k=days]').onchange = e => { m.days = e.target.value; touch(); };
    row.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { m.size = Math.min(ov.limits.portions, Math.max(1, m.size + Number(b.dataset.d))); touch(); });
    row.querySelector('[data-del]').onclick = () => { draft.splice(Number(row.dataset.i), 1); touch(); };
  });
  el.querySelector('#m-add').onclick = () => {
    const last = draft[draft.length - 1];
    draft.push({ days: 'everyday', hour: last ? Math.min(23, last.hour + 4) : 8, minute: last ? last.minute : 0, size: f.settings.buttonPortions || 1 });
    touch();
  };
  el.querySelector('#m-wiz').onclick = () => wizard(f);
  el.querySelector('#m-undo')?.addEventListener('click', () => { dirty = false; renderProgramma(); });
  el.querySelector('#m-save')?.addEventListener('click', async () => {
    const meals = draft.map(m => ({ ...m })).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
    await run(() => fApi('schedule', { meals }), 'Programma salvato sul distributore');
    dirty = false; await refresh(); renderProgramma();
  });
  el.querySelector('#p-skip')?.addEventListener('click', async () => { await run(() => fApi('skip', {}), r => r.message); await refresh(); renderProgramma(); });
  el.querySelector('#p-sus')?.addEventListener('click', () => suspendDialog());
  el.querySelector('#p-res')?.addEventListener('click', async () => { await run(() => fApi('resume', {}), 'Programma riattivato'); await refresh(); renderProgramma(); });
}
loaders.programma = () => renderProgramma();

/** Divide la razione giornaliera in N pasti fra il primo e l'ultimo orario. */
function wizard(f) {
  const target = f.target ?? Math.round(f.today.planned.grams) ?? 50;
  const body = openDlg('Distribuisci la razione', 'Crea un programma uguale tutti i giorni', `
    <div class="form">
      <label class="frow"><span>Grammi al giorno<small>${f.target ? 'dalla scheda dell\'animale' : 'dalla confezione delle crocchette'}</small></span><input type="number" id="w-g" min="5" max="1000" value="${target || 50}"></label>
      <label class="frow"><span>Numero di pasti<small>i gatti preferiscono pasti piccoli e frequenti</small></span><input type="number" id="w-n" min="1" max="${ov.limits.meals}" value="${Math.max(2, Math.min(5, f.meals.length || 4))}"></label>
      <label class="frow"><span>Primo pasto</span><input type="time" id="w-a" value="07:00"></label>
      <label class="frow"><span>Ultimo pasto</span><input type="time" id="w-b" value="22:00"></label>
    </div>
    <div id="w-prev" class="slots" style="margin-top:10px"></div>
    <div class="dlg-actions"><button class="btn primary" id="w-ok">Usa questo programma</button></div>`);
  let meals = [];
  const calc = () => {
    const gr = Number(body.querySelector('#w-g').value), n = Math.max(1, Math.min(ov.limits.meals, Number(body.querySelector('#w-n').value) || 1));
    const [ah, am] = body.querySelector('#w-a').value.split(':').map(Number), [bh, bm] = body.querySelector('#w-b').value.split(':').map(Number);
    const a = ah * 60 + am, b = Math.max(a, bh * 60 + bm);
    const total = Math.max(n, Math.round(gr / (f.gpp || 1)));
    const base = Math.floor(total / n), extra = total - base * n;
    meals = Array.from({ length: n }, (_, i) => {
      const t = n === 1 ? a : Math.round((a + (b - a) * i / (n - 1)) / 5) * 5;
      return { days: 'everyday', hour: Math.floor(t / 60) % 24, minute: t % 60, size: Math.min(ov.limits.portions, base + (i < extra ? 1 : 0)) };
    });
    const sum = meals.reduce((s, m) => s + m.size, 0);
    body.querySelector('#w-prev').innerHTML = meals.map(m => `<div class="slot"><time>${pad2(m.hour)}:${pad2(m.minute)}</time><span class="st">○</span><span>${porz(m.size)}</span><span class="muted">≈ ${g(m.size * f.gpp)}</span></div>`).join('')
      + `<p class="note">Totale ${porz(sum)} ≈ <b>${g(sum * f.gpp)}</b>${f.gpp ? ` (con ${n1(f.gpp)} g a porzione la razione si arrotonda alla porzione intera)` : ''}.</p>`;
  };
  body.querySelectorAll('input').forEach(i => i.oninput = calc);
  calc();
  body.querySelector('#w-ok').onclick = () => { draft = meals; draftFor = f.id; dirty = true; closeDlg(); renderProgramma(); };
}
