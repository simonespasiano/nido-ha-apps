// Crocchette (serbatoio stimato, ricariche, manutenzione) e Animali.

/* ---------- crocchette ---------- */
async function renderSerbatoio() {
  const el = $('#serbatoio');
  const f = F();
  if (!f) { el.innerHTML = '<div class="empty">Nessun distributore.</div>'; return; }
  const t = f.tank, s = f.settings;
  const st = await api(`api/stats?feeder=${encodeURIComponent(f.id)}&days=120`).catch(() => ({ refills: [] }));
  el.innerHTML = `
    <div class="two">
      <div class="card">
        <h2>Nel serbatoio</h2>
        <div class="tank-big">
          <div class="jar"><i class="${t.low ? 'low' : ''}" style="height:${t.known ? t.pct : 0}%"></i><span>${t.known ? `${t.pct}%` : '?'}</span></div>
          <div class="kv">
            <span>Crocchette</span><b>${t.known ? `≈ ${g(t.level)}` : 'non si sa ancora'}</b>
            <span>Consumo</span><b>${g(t.perDay)} al giorno <small class="muted">(${t.perDayFrom === 'storico' ? 'media degli ultimi 14 giorni' : 'dal programma'})</small></b>
            <span>Bastano per</span><b>${t.known && t.daysLeft != null ? `${Math.floor(t.daysLeft)} giorni` : '–'}</b>
            <span>Finiscono</span><b>${t.known && t.emptyAt ? new Date(t.emptyAt).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }) : '–'}</b>
            <span>Ultima ricarica</span><b>${t.known ? `${when(t.refill.ts)} · ${t.refill.kind === 'pieno' ? 'pieno' : t.refill.kind === 'aggiunta' ? `+${g(t.refill.grams)}` : `impostato a ${g(t.refill.levelAfter)}`}` : '–'}</b>
            <span>Erogate da allora</span><b>${t.known ? g(t.used) : '–'}</b>
          </div>
        </div>
        <div class="actions"><button class="btn primary" id="t-refill">🧺 Ho riempito / aggiunto</button></div>
        <p class="note" style="margin:0">Il C1 non ha un sensore di livello: è una stima, che si corregge ogni volta che lo riempi. Usa solo <b>crocchette secche</b> da 2 a 12 mm; quelle più grandi o umide si incastrano.</p>
      </div>
      <div class="card">
        <h2>Capienza e avvisi</h2>
        <div class="form">
          <label class="frow"><span>Serbatoio pieno<small>4 litri: il peso dipende dalle crocchette. Pesa il sacchetto prima e dopo averlo riempito fino all'orlo.</small></span><span><input type="number" id="t-cap" min="200" max="4000" step="10" value="${s.capacityGrams}"> g</span></label>
          <label class="frow"><span>Avvisa sotto il<small>della capienza</small></span><span><input type="number" id="t-pct" min="0" max="80" value="${s.lowPct}"> %</span></label>
          <label class="frow"><span>…o quando bastano per meno di</span><span><input type="number" id="t-days" min="0" max="30" value="${s.lowDays}"> giorni</span></label>
        </div>
        <div class="dlg-actions"><button class="btn primary" id="t-save">Salva</button></div>
      </div>
    </div>
    <h3 style="font-size:14px;margin:20px 0 8px">Manutenzione</h3>
    <div class="maint">${f.maintenance.map(m => `
      <div class="card ${m.overdue ? 'due' : ''}">
        <div class="card-head"><h2>${{ desiccant: '💨 Essiccante', bowl: '🥣 Ciotola', tank: '🧴 Serbatoio' }[m.key]}</h2>${m.overdue ? '<span class="badge warm">da fare</span>' : ''}</div>
        <p class="note" style="margin:0">${{ desiccant: 'La bustina nel coperchio tiene asciutte le crocchette.', bowl: 'La ciotola in acciaio va in lavastoviglie.', tank: 'Serbatoio e ruota in gomma si smontano e si lavano a mano, poi vanno asciugati bene.' }[m.key]}</p>
        <div class="kv"><span>Ultima volta</span><b>${m.last ? when(m.last) : 'mai segnata'}</b><span>Prossima</span><b>${m.days ? (m.due ? new Date(m.due).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }) : '–') : 'nessun promemoria'}</b></div>
        <label class="frow"><span>Ogni</span><span><input type="number" data-every="${m.key}" min="0" max="180" value="${m.days}"> giorni</span></label>
        <div class="actions"><button class="btn small" data-done="${m.key}">✓ Fatto oggi</button></div>
      </div>`).join('')}</div>
    <h3 style="font-size:14px;margin:20px 0 8px">Ricariche</h3>
    ${st.refills?.length ? `<div class="scroll"><table class="mini"><tr><th>Quando</th><th>Cosa</th><th>Dopo</th><th>Chi</th></tr>
      ${st.refills.map(r => `<tr><td>${when(r.ts)}</td><td>${r.kind === 'pieno' ? 'Riempito' : r.kind === 'aggiunta' ? `Aggiunte ${g(r.grams)}` : 'Livello corretto'}</td><td>${g(r.levelAfter)}</td><td>${esc(r.who ?? '–')}</td></tr>`).join('')}</table></div>` : '<p class="note">Nessuna ricarica negli ultimi 4 mesi.</p>'}`;
  el.querySelector('#t-refill').onclick = () => refillDialog();
  el.querySelector('#t-save').onclick = async () => {
    await run(() => fApi('settings', { capacityGrams: Number(el.querySelector('#t-cap').value), lowPct: Number(el.querySelector('#t-pct').value), lowDays: Number(el.querySelector('#t-days').value) }), 'Salvato');
    refresh();
  };
  el.querySelectorAll('[data-done]').forEach(b => b.onclick = async () => { await run(() => fApi('maintenance', { what: b.dataset.done }), 'Segnato'); refresh(); });
  el.querySelectorAll('[data-every]').forEach(i => i.onchange = async () => {
    const key = { desiccant: 'desiccantDays', bowl: 'bowlDays', tank: 'tankDays' }[i.dataset.every];
    await run(() => fApi('settings', { [key]: Number(i.value) }), 'Promemoria salvato'); refresh();
  });
}
loaders.serbatoio = () => renderSerbatoio().catch(e => toast(e.message, true));

/* ---------- animali ---------- */
function age(birth) {
  if (!birth) return null;
  const [y, m] = birth.split('-').map(Number);
  const months = (new Date().getFullYear() - y) * 12 + (new Date().getMonth() + 1 - (m || 1));
  return months < 12 ? `${months} mesi` : `${Math.floor(months / 12)} anni${months % 12 ? ` e ${months % 12} mesi` : ''}`;
}

async function renderAnimali() {
  const el = $('#animali');
  const stats = {};
  for (const f of ov.feeders) stats[f.id] = await api(`api/stats?feeder=${encodeURIComponent(f.id)}&days=8`).catch(() => null);
  const card = p => {
    const f = ov.feeders.find(x => x.id === p.feeder) ?? (ov.feeders.length === 1 ? ov.feeders[0] : null);
    const shared = f ? ov.pets.filter(x => (x.feeder ?? ov.feeders[0]?.id) === f.id).length > 1 : false;
    const st = f ? stats[f.id] : null;
    return `<div class="card">
      <div class="pet-head"><span class="pet-ic">${SPECIES_IC[p.species]}</span><div style="flex:1"><h2>${esc(p.name)}</h2><small class="muted">${[p.species, p.weightKg ? `${n1(p.weightKg)} kg` : null, age(p.birth)].filter(Boolean).join(' · ')}</small></div>
        <button class="btn small" data-edit="${p.id}">Modifica</button></div>
      <div class="mstats">
        <div><span>Razione</span><b>${p.dailyGrams ? g(p.dailyGrams) : '–'}</b><small>al giorno</small></div>
        <div><span>Oggi dal distributore</span><b>${f ? g(f.today.grams) : '–'}</b><small>${f ? esc(f.name) : 'nessun distributore'}</small></div>
        <div><span>Media 7 giorni</span><b>${st?.fullDays ? g(st.avg) : '–'}</b><small>${st?.fullDays && p.dailyGrams && !shared ? `${st.avg > p.dailyGrams * 1.1 ? 'sopra' : st.avg < p.dailyGrams * 0.9 ? 'sotto' : 'in linea con'} la razione` : ''}</small></div>
        <div><span>Crocchette</span><b style="font-size:15px">${esc(p.food || '–')}</b></div>
      </div>
      ${shared ? '<p class="note" style="margin:0">Condivide il distributore: i grammi sono quelli erogati in totale, il C1 non sa chi mangia.</p>' : ''}
      ${p.notes ? `<p class="note" style="margin:0">${esc(p.notes)}</p>` : ''}
    </div>`;
  };
  el.innerHTML = `<div class="actions" style="margin-bottom:14px"><button class="btn primary" id="pet-add">+ Aggiungi animale</button></div>
    ${ov.pets.length ? `<div class="pets">${ov.pets.map(card).join('')}</div>` : `<div class="empty">Aggiungi il tuo animale con la razione giornaliera indicata sulla confezione delle crocchette (o dal veterinario): NIDO la confronta con il programma e con quanto viene erogato.</div>`}
    <p class="note">La razione è un riferimento che decidi tu: NIDO non la calcola e il distributore non sa se l'animale ha davvero mangiato.</p>`;
  el.querySelector('#pet-add').onclick = () => petDialog(null);
  el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => petDialog(ov.pets.find(p => p.id === b.dataset.edit)));
}
loaders.animali = () => renderAnimali().catch(e => toast(e.message, true));

function petDialog(p) {
  const v = p ?? { name: '', species: 'gatto', feeder: F()?.id ?? null, weightKg: null, dailyGrams: null, birth: '', food: '', notes: '' };
  const body = openDlg(p ? p.name : 'Nuovo animale', '', `
    <div class="form">
      <label class="frow"><span>Nome</span><input type="text" id="p-name" maxlength="40" value="${esc(v.name)}"></label>
      <label class="frow"><span>Specie</span><select id="p-sp">${['gatto', 'cane', 'altro'].map(s => `<option value="${s}" ${v.species === s ? 'selected' : ''}>${SPECIES_IC[s]} ${s}</option>`).join('')}</select></label>
      <label class="frow"><span>Distributore</span><select id="p-f"><option value="">—</option>${ov.feeders.map(f => `<option value="${esc(f.id)}" ${v.feeder === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
      <label class="frow"><span>Razione giornaliera<small>grammi di crocchette al giorno</small></span><span><input type="number" id="p-g" min="1" max="2000" value="${v.dailyGrams ?? ''}"> g</span></label>
      <label class="frow"><span>Peso</span><span><input type="number" id="p-w" min="0.1" max="120" step="0.1" value="${v.weightKg ?? ''}"> kg</span></label>
      <label class="frow"><span>Nato/a<small>anno e mese</small></span><input type="month" id="p-b" value="${esc(v.birth ?? '')}"></label>
      <label class="frow"><span>Crocchette</span><input type="text" id="p-food" maxlength="80" value="${esc(v.food)}" placeholder="marca e tipo"></label>
      <label class="frow"><span>Note</span><textarea id="p-notes" rows="2" maxlength="300">${esc(v.notes)}</textarea></label>
    </div>
    <div class="dlg-actions">${p ? '<button class="btn danger" id="p-del">Elimina</button><span style="flex:1"></span>' : ''}<button class="btn primary" id="p-ok">Salva</button></div>`);
  body.querySelector('#p-ok').onclick = async () => {
    const val = id => body.querySelector(id).value;
    await run(() => api('api/pets', { id: p?.id, name: val('#p-name'), species: val('#p-sp'), feeder: val('#p-f') || null, dailyGrams: val('#p-g') || null, weightKg: val('#p-w') || null, birth: val('#p-b') || null, food: val('#p-food'), notes: val('#p-notes') }), 'Salvato');
    closeDlg(); await refresh(); renderAnimali();
  };
  body.querySelector('#p-del')?.addEventListener('click', async () => {
    if (!confirm(`Eliminare la scheda di ${p.name}? I pasti registrati restano.`)) return;
    await run(() => api(`api/pets/${encodeURIComponent(p.id)}/delete`, {}), 'Eliminato');
    closeDlg(); await refresh(); renderAnimali();
  });
}
