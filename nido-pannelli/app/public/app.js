/* NIDO Pannelli: editor delle pagine dei pannelli a muro */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const api = p => fetch(p, { cache: 'no-store' }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j; });
const post = (p, b = {}) => fetch(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j; });
let tt; const toast = (m, err = false) => { const t = $('#toast'); t.textContent = m; t.className = err ? 'error' : ''; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), err ? 6000 : 3000); };
const uid = () => Math.random().toString(36).slice(2, 10);
const ora = ts => ts ? new Date(ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '–';

// Parole italiane per cercare le icone
const PAROLE = {
  home: 'casa', thermometer: 'temperatura termometro', radiator: 'termosifone calorifero', 'heat-wave': 'caldo', snowflake: 'freddo neve',
  fan: 'ventilatore', water: 'acqua perdita', 'water-percent': 'umidità', 'water-boiler': 'caldaia boiler', gauge: 'misura consumo',
  lightbulb: 'luce lampadina', 'lightbulb-outline': 'luce spenta', 'lightbulb-group': 'luci gruppo', lamp: 'lampada', 'led-strip': 'striscia led',
  'power-socket-eu': 'presa', power: 'accensione', flash: 'energia elettricità', 'window-shutter': 'tapparella', 'window-shutter-open': 'tapparella aperta',
  'window-open': 'finestra', door: 'porta', 'door-open': 'porta aperta', gate: 'cancello', lock: 'serratura chiusa', 'lock-open': 'serratura aperta',
  'shield-home': 'allarme sicurezza', 'motion-sensor': 'movimento presenza', cctv: 'telecamera', camera: 'fotocamera', webcam: 'telecamera',
  alert: 'avviso', 'alert-circle': 'avviso problema', 'help-circle': 'aiuto', cat: 'gatto pappa', 'food-drumstick': 'cibo', bowl: 'ciotola',
  'robot-vacuum': 'robot aspirapolvere pulizie', 'washing-machine': 'lavatrice', stove: 'fornello cucina', kettle: 'bollitore', television: 'tv televisore',
  speaker: 'altoparlante cassa', music: 'musica', 'volume-high': 'volume', sofa: 'divano salotto', leaf: 'foglia eco', palette: 'scena', play: 'avvia',
  'script-text': 'script automazione', cog: 'impostazioni', monitor: 'schermo', tablet: 'pannello', 'weather-night': 'notte', 'white-balance-sunny': 'sole giorno',
  'weather-partly-cloudy': 'meteo nuvole', 'view-dashboard': 'pagina', 'view-grid': 'griglia', 'toggle-switch': 'interruttore', account: 'persona',
  'air-conditioner': 'condizionatore', bed: 'letto camera', bell: 'campanello', blinds: 'veneziana', 'ceiling-light': 'plafoniera', coffee: 'caffè',
  curtains: 'tende', dishwasher: 'lavastoviglie', flower: 'fiore giardino', garage: 'garage', car: 'auto', 'desk-lamp': 'lampada scrivania',
  'floor-lamp': 'piantana', fridge: 'frigorifero', bathtub: 'bagno vasca', dog: 'cane',
};
const TIPI_AZIONE = { interruttore: true, pulsante: true };
const DOMINI_NOME = { light: 'Luci', switch: 'Interruttori', input_boolean: 'Aiutanti', cover: 'Tapparelle', climate: 'Clima', sensor: 'Sensori', binary_sensor: 'Sensori sì/no', script: 'Script', scene: 'Scene', button: 'Pulsanti', fan: 'Ventilatori', lock: 'Serrature', media_player: 'Media', person: 'Persone', weather: 'Meteo' };

const S = { ov: null, slug: null, cfg: null, salvata: '', pagina: 0, card: null, ent: [], stati: {}, entTarget: null, icoTarget: null, dominio: null };

const pannello = () => S.ov?.pannelli.find(p => p.slug === S.slug);
const paginaCorrente = () => S.cfg?.pagine[S.pagina] ?? null;
const cardCorrente = () => paginaCorrente()?.card.find(c => c.id === S.card) ?? null;
const sporca = () => JSON.stringify(S.cfg) !== S.salvata;

async function carica() {
  try {
    S.ov = await api('api/overview');
    S.ent = await api('api/entities');
    S.stati = Object.fromEntries(S.ent.map(e => [e.entita, e.vista]));
  } catch (e) { $('#subtitle').textContent = `Server non raggiungibile (${e.message})`; return; }
  const sel = $('#sel-pannello');
  sel.innerHTML = S.ov.pannelli.map(p => `<option value="${esc(p.slug)}">${esc(p.nome)}${p.trovato ? '' : ' (non trovato)'}</option>`).join('');
  if (!S.slug || !pannello()) S.slug = S.ov.pannelli[0]?.slug ?? null;
  sel.value = S.slug ?? '';
  apriPannello();
  setInterval(aggiornaStati, 4000);
  setInterval(aggiornaStatoPannello, 10000);
}

function apriPannello() {
  const p = pannello();
  S.cfg = p ? structuredClone(p.config) : { pagine: [] };
  S.salvata = JSON.stringify(S.cfg);
  S.pagina = 0; S.card = null;
  render();
}

async function aggiornaStati() {
  const ent = [...new Set((S.cfg?.pagine ?? []).flatMap(p => p.card.map(c => c.entita)))];
  if (!ent.length) return;
  try { Object.assign(S.stati, await api(`api/stati?e=${encodeURIComponent(ent.join(','))}`)); renderAnteprima(); } catch { /* riprova al giro dopo */ }
}

async function aggiornaStatoPannello() {
  try { const ov = await api('api/overview'); S.ov.pannelli = ov.pannelli; S.ov.ha = ov.ha; renderTesta(); } catch { /* ignora */ }
}

function render() { renderTesta(); renderPagine(); renderAnteprima(); renderCard(); }

function renderTesta() {
  const o = S.ov, p = pannello();
  $('#subtitle').textContent = `Le pagine dei pannelli a muro${o.demo ? ' · demo simulata' : ''}`;
  const pill = $('#stato-pannello');
  if (p) {
    pill.hidden = false;
    pill.innerHTML = p.errore ? `<span class="dot bad"></span>Invio non riuscito`
      : p.trovato ? `<span class="dot on"></span>${p.ultimoInvio ? `Inviato alle ${ora(p.ultimoInvio)}` : 'Collegato'}`
      : `<span class="dot warn"></span>Pannello non trovato`;
    pill.title = p.errore ?? '';
  } else pill.hidden = true;
  $('#btn-salva').disabled = !p || !sporca();
  $('#btn-invia').disabled = !p || !p.trovato;
  const ban = [];
  if (!o.pannelli.length) ban.push('<div class="banner"><b>Nessun pannello trovato</b>Installa sul pannello il firmware con le pagine configurabili (azioni <code>dashboard</code> e <code>stato</code>), poi premi "Cerca di nuovo".<br><button class="btn small" id="btn-scopri" type="button">Cerca di nuovo</button></div>');
  else if (p && !p.trovato) ban.push(`<div class="banner"><b>${esc(p.nome)} non risponde</b>Home Assistant non vede i servizi del pannello: controlla che sia acceso e collegato.</div>`);
  if (p?.errore) ban.push(`<div class="banner bad"><b>Ultimo invio non riuscito</b>${esc(p.errore)}</div>`);
  $('#banner').innerHTML = ban.join('');
  $('#btn-scopri')?.addEventListener('click', async () => { try { S.ov.pannelli = (await post('api/scopri')).pannelli; if (!S.slug) S.slug = S.ov.pannelli[0]?.slug ?? null; apriPannello(); } catch (e) { toast(e.message, true); } });
  $('#footer').textContent = `NIDO Pannelli ${o.version} · ${o.ha.connected ? 'collegata a Home Assistant' : 'Home Assistant non raggiungibile'}`;
}

function renderPagine() {
  const pg = S.cfg.pagine;
  $('#lista-pagine').innerHTML = pg.length ? pg.map((p, i) => `<li><button type="button" data-i="${i}" aria-current="${i === S.pagina}">
    <i class="mdi mdi-${esc(p.icona)}"></i>${esc(p.nome)}<small>${p.card.length}</small></button></li>`).join('')
    : '<li class="note">Nessuna pagina: creane una con "+ Pagina".</li>';
  const p = paginaCorrente();
  $('#pagina-edit').hidden = !p;
  if (p) {
    $('#pg-nome').value = p.nome;
    $('#pg-icona-i').className = `mdi mdi-${p.icona}`;
    $('#pg-su').disabled = S.pagina === 0;
    $('#pg-giu').disabled = S.pagina === pg.length - 1;
  }
  $('#btn-card').disabled = !p;
}

/** Posizioni delle card come nel firmware: 2 colonne da 216, righe da 120. */
function layout(cards) {
  let col = 0, y = 4;
  return cards.map(c => {
    if (c.largo && col === 1) { col = 0; y += 120; }
    const pos = { x: 16 + col * 232, y, w: c.largo ? 448 : 216 };
    if (c.largo || col === 1) { col = 0; y += 120; } else col = 1;
    return pos;
  });
}

function renderAnteprima() {
  const sc = $('#schermo');
  const pg = S.cfg.pagine, p = paginaCorrente();
  const head = `<div class="p-head"><span>${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}</span><span>Le mie pagine</span>
    <span class="st"><i class="mdi mdi-power-plug"></i><i class="mdi mdi-wifi-strength-4"></i></span></div>`;
  const chips = `<div class="p-chips">${pg.map((x, i) => `<button type="button" class="p-chip${i === S.pagina ? ' on' : ''}" data-i="${i}"><i class="mdi mdi-${esc(x.icona)}"></i>${esc(x.nome)}</button>`).join('')}</div>`;
  let griglia = '';
  if (!p) griglia = `<div class="p-vuoto">Le tue pagine si creano dall'app NIDO Pannelli in Home Assistant</div>`;
  else {
    const pos = layout(p.card);
    const alt = pos.length ? Math.max(...pos.map(q => q.y)) + 122 : 0;
    griglia = `<div class="p-griglia"><div class="p-griglia-in" style="height:${alt}px">${p.card.map((c, i) => {
      const v = S.stati[c.entita] ?? { testo: '--', sotto: '', attivo: false };
      const q = pos[i];
      const colorata = ['sensore', 'clima', 'pulsante'].includes(c.tipo) || v.attivo;
      let extra = '';
      if (c.tipo === 'tapparella') {
        const bw = (q.w - 28 - 16) / 3;
        extra = ['arrow-up', 'stop', 'arrow-down'].map((ic, k) => `<span class="bt" style="left:${14 + k * (bw + 8)}px;width:${bw}px"><i class="mdi mdi-${ic}"></i></span>`).join('');
      } else if (c.tipo === 'clima') {
        extra = `<span class="bt" style="left:${q.w - 14 - 82}px;width:38px"><i class="mdi mdi-minus"></i></span><span class="bt" style="left:${q.w - 52}px;width:38px"><i class="mdi mdi-plus"></i></span>`;
      }
      return `<button type="button" class="p-card ${c.tipo}${v.attivo && ['interruttore', 'tapparella'].includes(c.tipo) ? ' attiva' : ''}${c.id === S.card ? ' sel' : ''}"
        data-id="${esc(c.id)}" style="left:${q.x}px;top:${q.y}px;width:${q.w}px">
        <i class="mdi mdi-${esc(c.icona)} ic" style="color:#${colorata ? c.colore : 'A3A9B5'}"></i>
        <span class="nm">${esc(c.nome)}</span><span class="tx">${esc(v.testo)}</span>
        ${c.tipo !== 'tapparella' ? `<span class="so">${esc(v.sotto)}</span>` : ''}${extra}</button>`;
    }).join('')}</div></div>`;
  }
  const nav = `<div class="p-nav">${[['home', 'Casa'], ['thermometer', 'Clima'], ['window-shutter', 'Tapparelle'], ['cat', 'Pappa'], ['view-dashboard', 'Pagine'], ['cog', 'Sistema']]
    .map(([ic, n]) => `<span class="${n === 'Pagine' ? 'on' : ''}"><i class="mdi mdi-${ic}"></i>${n}</span>`).join('')}</div>`;
  const scroll = $('.p-griglia', sc)?.scrollTop ?? 0;
  sc.innerHTML = head + chips + griglia + nav;
  const g = $('.p-griglia', sc); if (g) g.scrollTop = scroll;
  ridimensiona();
}

function ridimensiona() {
  const dev = $('#device');
  const disp = dev.parentElement.clientWidth - 40;
  dev.style.setProperty('--s', String(Math.min(1, Math.max(0.55, disp / 480))));
}

function renderCard() {
  const c = cardCorrente();
  $('#card-vuota').hidden = !!c;
  $('#card-edit').hidden = !c;
  if (!c) return;
  const e = S.ent.find(x => x.entita === c.entita);
  $('#c-entita').innerHTML = `<b>${esc(e?.nome ?? c.entita)}</b><small>${esc(c.entita)}${e?.area ? ' · ' + esc(e.area) : ''} — cambia</small>`;
  $('#c-nome').value = c.nome;
  document.querySelectorAll('#c-tipo button').forEach(b => b.classList.toggle('on', b.dataset.v === c.tipo));
  const azioni = e?.azioni ?? [];
  const opz = [...new Set([...(c.azione ? [c.azione] : []), ...azioni])];
  $('#c-azione').innerHTML = opz.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('') || '<option value="">Nessuna azione per questa entità</option>';
  $('#c-azione').value = c.azione;
  $('#c-azione-l').hidden = !TIPI_AZIONE[c.tipo];
  $('#c-passo-l').hidden = c.tipo !== 'clima';
  $('#c-passo').value = String(c.passo);
  $('#c-icona-i').className = `mdi mdi-${c.icona}`;
  $('#c-colori').innerHTML = S.ov.colori.map(k => `<button type="button" data-c="${k}" class="${k === c.colore ? 'on' : ''}" style="background:#${k}" aria-label="Colore #${k}"></button>`).join('');
  document.querySelectorAll('#c-largo button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === !!c.largo));
  const p = paginaCorrente(), i = p.card.indexOf(c);
  $('#c-su').disabled = i === 0;
  $('#c-giu').disabled = i === p.card.length - 1;
  $('#c-prova').disabled = !c.azione || !TIPI_AZIONE[c.tipo];
}

function modifica(fn) { fn(); render(); }

// ── pagine ──
$('#lista-pagine').addEventListener('click', ev => { const b = ev.target.closest('button[data-i]'); if (b) { S.pagina = Number(b.dataset.i); S.card = null; render(); } });
$('#schermo').addEventListener('click', ev => {
  const chip = ev.target.closest('.p-chip'); if (chip) { S.pagina = Number(chip.dataset.i); S.card = null; render(); return; }
  const card = ev.target.closest('.p-card'); if (card) { S.card = card.dataset.id; renderAnteprima(); renderCard(); }
});
$('#btn-pagina').addEventListener('click', () => modifica(() => {
  S.cfg.pagine.push({ id: uid(), nome: `Pagina ${S.cfg.pagine.length + 1}`, icona: 'view-dashboard', card: [] });
  S.pagina = S.cfg.pagine.length - 1; S.card = null;
  setTimeout(() => $('#pg-nome').select(), 0);
}));
$('#pg-nome').addEventListener('input', ev => { const p = paginaCorrente(); if (p) { p.nome = ev.target.value; renderPagine(); renderAnteprima(); renderTesta(); } });
$('#pg-icona').addEventListener('click', () => apriIcone('pagina'));
const spostaPagina = d => modifica(() => { const a = S.cfg.pagine, i = S.pagina, j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; S.pagina = j; });
$('#pg-su').addEventListener('click', () => spostaPagina(-1));
$('#pg-giu').addEventListener('click', () => spostaPagina(1));
$('#pg-elimina').addEventListener('click', () => {
  const p = paginaCorrente(); if (!p) return;
  if (p.card.length && !confirm(`Eliminare la pagina "${p.nome}" con ${p.card.length} card?`)) return;
  modifica(() => { S.cfg.pagine.splice(S.pagina, 1); S.pagina = Math.max(0, S.pagina - 1); S.card = null; });
});

// ── card ──
$('#btn-card').addEventListener('click', () => apriEntita('nuova'));
$('#c-entita').addEventListener('click', () => apriEntita('cambia'));
$('#c-nome').addEventListener('input', ev => { const c = cardCorrente(); if (c) { c.nome = ev.target.value; renderAnteprima(); renderTesta(); } });
$('#c-tipo').addEventListener('click', ev => { const b = ev.target.closest('button'); const c = cardCorrente(); if (!b || !c) return;
  modifica(() => { c.tipo = b.dataset.v; if (c.tipo === 'clima') c.azione = 'climate.set_temperature'; else if (!TIPI_AZIONE[c.tipo]) c.azione = ''; else if (!c.azione) c.azione = S.ent.find(x => x.entita === c.entita)?.azioni[0] ?? ''; }); });
$('#c-azione').addEventListener('change', ev => modifica(() => { cardCorrente().azione = ev.target.value; }));
$('#c-passo').addEventListener('change', ev => modifica(() => { cardCorrente().passo = Number(ev.target.value); }));
$('#c-icona').addEventListener('click', () => apriIcone('card'));
$('#c-colori').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) modifica(() => { cardCorrente().colore = b.dataset.c; }); });
$('#c-largo').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) modifica(() => { cardCorrente().largo = b.dataset.v === '1'; }); });
const spostaCard = d => modifica(() => { const a = paginaCorrente().card, i = a.indexOf(cardCorrente()), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; });
$('#c-su').addEventListener('click', () => spostaCard(-1));
$('#c-giu').addEventListener('click', () => spostaCard(1));
$('#c-dup').addEventListener('click', () => modifica(() => { const a = paginaCorrente().card, c = cardCorrente(); const n = { ...structuredClone(c), id: uid() }; a.splice(a.indexOf(c) + 1, 0, n); S.card = n.id; }));
$('#c-elimina').addEventListener('click', () => modifica(() => { const a = paginaCorrente().card; a.splice(a.indexOf(cardCorrente()), 1); S.card = null; }));
$('#c-prova').addEventListener('click', async () => { const c = cardCorrente(); try { await post('api/prova', { azione: c.azione, entita: c.entita }); toast(`Eseguito ${c.azione}`); setTimeout(aggiornaStati, 800); } catch (e) { toast(e.message, true); } });

// ── scelta entità ──
function apriEntita(scopo) {
  S.entTarget = scopo; S.dominio = null;
  $('#ent-cerca').value = '';
  const dom = [...new Set(S.ent.map(e => e.dominio))].sort((a, b) => (DOMINI_NOME[a] ?? a).localeCompare(DOMINI_NOME[b] ?? b, 'it'));
  $('#ent-domini').innerHTML = `<button type="button" class="chip on" data-d="">Tutte</button>` + dom.map(d => `<button type="button" class="chip" data-d="${d}">${esc(DOMINI_NOME[d] ?? d)}</button>`).join('');
  renderEntita();
  $('#dlg-entita').showModal();
  $('#ent-cerca').focus();
}
function renderEntita() {
  const q = $('#ent-cerca').value.trim().toLowerCase();
  const list = S.ent.filter(e => (!S.dominio || e.dominio === S.dominio) && (!q || e.nome.toLowerCase().includes(q) || e.entita.includes(q)));
  let html = '', area = undefined;
  for (const e of list.slice(0, 400)) {
    if (e.area !== area) { area = e.area; html += `<h4>${esc(area ?? 'Senza stanza')}</h4>`; }
    html += `<button type="button" data-e="${esc(e.entita)}"><i class="mdi mdi-${esc(e.proposta.icona)}"></i><span><b>${esc(e.nome)}</b><small>${esc(e.entita)}</small></span><em>${esc(e.vista.testo)}</em></button>`;
  }
  $('#ent-lista').innerHTML = html || '<p class="note">Nessuna entità trovata.</p>';
}
$('#ent-cerca').addEventListener('input', renderEntita);
$('#ent-domini').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; S.dominio = b.dataset.d || null; document.querySelectorAll('#ent-domini .chip').forEach(x => x.classList.toggle('on', x === b)); renderEntita(); });
$('#ent-lista').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-e]'); if (!b) return;
  const e = S.ent.find(x => x.entita === b.dataset.e);
  $('#dlg-entita').close();
  modifica(() => {
    if (S.entTarget === 'nuova') {
      const c = { id: uid(), ...e.proposta };
      paginaCorrente().card.push(c); S.card = c.id;
    } else {
      const c = cardCorrente(); const old = S.ent.find(x => x.entita === c.entita);
      if (!c.nome || c.nome === old?.nome) c.nome = e.nome;
      Object.assign(c, { entita: e.entita, tipo: e.proposta.tipo, azione: e.proposta.azione, icona: e.proposta.icona });
    }
    S.stati[e.entita] = e.vista;
  });
});

// ── scelta icona ──
function apriIcone(scopo) {
  S.icoTarget = scopo;
  $('#ico-cerca').value = '';
  renderIcone();
  $('#dlg-icona').showModal();
  $('#ico-cerca').focus();
}
function renderIcone() {
  const q = $('#ico-cerca').value.trim().toLowerCase();
  const att = S.icoTarget === 'pagina' ? paginaCorrente()?.icona : cardCorrente()?.icona;
  const list = S.ov.icone.filter(n => !q || n.includes(q) || (PAROLE[n] ?? '').includes(q));
  $('#ico-lista').innerHTML = list.map(n => `<button type="button" data-n="${esc(n)}" class="${n === att ? 'on' : ''}"><i class="mdi mdi-${esc(n)}"></i><small>${esc(PAROLE[n]?.split(' ')[0] ?? n)}</small></button>`).join('') || '<p class="note">Nessuna icona trovata.</p>';
}
$('#ico-cerca').addEventListener('input', renderIcone);
$('#ico-lista').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-n]'); if (!b) return;
  $('#dlg-icona').close();
  modifica(() => { if (S.icoTarget === 'pagina') paginaCorrente().icona = b.dataset.n; else cardCorrente().icona = b.dataset.n; });
});
document.querySelectorAll('[data-chiudi]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

// ── salvataggio ──
$('#sel-pannello').addEventListener('change', ev => {
  if (sporca() && !confirm('Ci sono modifiche non salvate: cambiare pannello e perderle?')) { ev.target.value = S.slug; return; }
  S.slug = ev.target.value; apriPannello();
});
$('#btn-salva').addEventListener('click', async () => {
  const b = $('#btn-salva'); b.disabled = true;
  try {
    const r = await post(`api/pannelli/${encodeURIComponent(S.slug)}`, S.cfg);
    S.cfg = r.config; S.salvata = JSON.stringify(S.cfg);
    const p = pannello(); if (p) p.config = structuredClone(r.config);
    toast(r.inviato ? 'Salvato e inviato al pannello' : 'Salvato, ma il pannello non ha risposto: riprova con "Invia di nuovo"', !r.inviato);
    await aggiornaStatoPannello();
    render();
  } catch (e) { toast(e.message, true); renderTesta(); }
});
$('#btn-invia').addEventListener('click', async () => {
  try { await post(`api/pannelli/${encodeURIComponent(S.slug)}/invia`); toast('Pagine e stati inviati al pannello'); }
  catch (e) { toast(e.message, true); }
  aggiornaStatoPannello();
});
window.addEventListener('beforeunload', ev => { if (sporca()) { ev.preventDefault(); ev.returnValue = ''; } });
window.addEventListener('resize', ridimensiona);

carica();
