/* NIDO Pannelli: editor dell'interfaccia dei pannelli a muro */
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
  'account-group': 'persone famiglia', 'air-conditioner': 'condizionatore', bed: 'letto camera', bell: 'campanello notifiche', 'bell-ring': 'notifiche',
  blinds: 'veneziana', 'ceiling-light': 'plafoniera', coffee: 'caffè', curtains: 'tende', dishwasher: 'lavastoviglie', flower: 'fiore giardino',
  garage: 'garage', car: 'auto', 'desk-lamp': 'lampada scrivania', 'floor-lamp': 'piantana', fridge: 'frigorifero', bathtub: 'bagno vasca', dog: 'cane',
  'arrow-up-bold-circle': 'aggiornamenti', 'raspberry-pi': 'raspberry', 'thermometer-alert': 'temperatura alta caldo', 'battery-alert': 'batteria scarica',
  'home-assistant': 'home assistant', 'chip': 'processore cpu', 'memory': 'memoria ram', 'harddisk': 'disco',
};
const TIPI_AZIONE = { interruttore: true, pulsante: true };
const DOMINI_NOME = { light: 'Luci', switch: 'Interruttori', input_boolean: 'Aiutanti', cover: 'Tapparelle', climate: 'Clima', sensor: 'Sensori', binary_sensor: 'Sensori sì/no', script: 'Script', scene: 'Scene', button: 'Pulsanti', fan: 'Ventilatori', lock: 'Serrature', media_player: 'Media', person: 'Persone', weather: 'Meteo', update: 'Aggiornamenti' };
const DESCR_IND = {
  notifiche: 'Campanella con il numero delle notifiche di Home Assistant. Sul pannello, toccandola si apre l\'elenco; un tocco su una notifica la chiude.',
  aggiornamenti: 'Compare quando app o integrazioni hanno un aggiornamento, con il numero.',
  conteggio: 'Compare con il numero quando c\'è qualcosa da contare; sparisce quando è zero.',
  entita: 'Un\'entità qualsiasi: sempre visibile, solo quando è attiva, oppure solo sopra una soglia.',
};
const NOMI_GRUPPO = { luci: 'luci accese', aperture: 'aperte', persone: 'a casa', batterie: 'scariche', elenco: 'scelte' };
const NOMI_QUANDO = { sempre: 'sempre', attivo: 'se attiva', soglia: 'sopra soglia' };

const S = { ov: null, slug: null, cfg: null, salvata: '', pagina: 0, sel: null, ent: [], stati: {}, entScopo: null, icoScopo: null, dominio: null, vista: 'casa', quadrante: {} };

const pannello = () => S.ov?.pannelli.find(p => p.slug === S.slug);
const paginaCorrente = () => S.cfg?.pagine[S.pagina] ?? null;
const cardCorrente = () => S.sel?.tipo === 'card' ? paginaCorrente()?.card.find(c => c.id === S.sel.id) ?? null : null;
const indCorrente = () => S.sel?.tipo === 'ind' ? S.cfg.barra.indicatori.find(i => i.id === S.sel.id) ?? null : null;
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
  $('#ind-preset').innerHTML = '<option value="">+ Aggiungi un indicatore…</option>'
    + S.ov.preset.map((p, i) => `<option value="${i}">${esc(p.nome)} — ${esc(p.descrizione)}</option>`).join('');
  apriPannello();
  setInterval(aggiornaStati, 4000);
  setInterval(aggiornaStatoPannello, 10000);
}

function apriPannello() {
  const p = pannello();
  S.cfg = p ? structuredClone(p.config) : { pagine: [], barra: { wifi: true, batteria: true, indicatori: [] } };
  S.salvata = JSON.stringify(S.cfg);
  S.pagina = 0; S.sel = null; S.vista = 'casa'; S.quadrante = {};
  render(); aggiornaStati();
}

async function aggiornaStati() {
  const ent = [...new Set((S.cfg?.pagine ?? []).flatMap(p => p.card.flatMap(c => [c.entita, ...(c.pulsanti ?? []).map(b => b.entita)])))];
  try {
    if (S.slug) S.quadrante = await api(`api/quadrante?p=${encodeURIComponent(S.slug)}`);
    if (ent.length) Object.assign(S.stati, await api(`api/stati?e=${encodeURIComponent(ent.join(','))}`));
    renderAnteprima();
  } catch { /* riprova al giro dopo */ }
}

async function aggiornaStatoPannello() {
  try { const ov = await api('api/overview'); S.ov.pannelli = ov.pannelli; S.ov.ha = ov.ha; renderTesta(); } catch { /* ignora */ }
}

function render() { renderTesta(); renderPagine(); renderBarra(); renderAnteprima(); renderEditor(); }

function renderTesta() {
  const o = S.ov, p = pannello();
  $('#subtitle').textContent = `L'interfaccia dei pannelli a muro${o.demo ? ' · demo simulata' : ''}`;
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
  if (!o.pannelli.length) ban.push('<div class="banner"><b>Nessun pannello trovato</b>Installa sul pannello il firmware NIDO con l\'interfaccia configurabile, poi premi "Cerca di nuovo".<br><button class="btn small" id="btn-scopri" type="button">Cerca di nuovo</button></div>');
  else if (p && !p.trovato) ban.push(`<div class="banner"><b>${esc(p.nome)} non risponde</b>Home Assistant non vede i servizi del pannello: controlla che sia acceso, collegato e con il firmware aggiornato.</div>`);
  if (p?.errore) ban.push(`<div class="banner bad"><b>Ultimo invio non riuscito</b>${esc(p.errore)}</div>`);
  $('#banner').innerHTML = ban.join('');
  $('#btn-scopri')?.addEventListener('click', async () => {
    try { S.ov.pannelli = (await post('api/scopri')).pannelli; if (!S.slug) S.slug = S.ov.pannelli[0]?.slug ?? null; apriPannello(); } catch (e) { toast(e.message, true); }
  });
  $('#footer').textContent = `NIDO Pannelli ${o.version} · ${o.ha.connected ? 'collegata a Home Assistant' : 'Home Assistant non raggiungibile'}`;
}

function renderPagine() {
  const pg = S.cfg.pagine;
  $('#lista-pagine').innerHTML = pg.length ? pg.map((p, i) => `<li><button type="button" data-i="${i}" aria-current="${S.vista === 'mie' && i === S.pagina}">
    <i class="mdi mdi-${esc(p.icona)}"></i>${esc(p.nome)}<small>${p.card.length}</small></button></li>`).join('')
    : '<li class="note">Nessuna pagina: creane una con "+ Pagina" o usa le pagine NIDO pronte.</li>';
  $('#pagine-fisse').innerHTML = Quadrante.PAGINE.map(x => `<button type="button" class="chip small${S.vista === x.id ? ' on' : ''}" data-vista="${x.id}" aria-pressed="${S.vista === x.id}"><i class="mdi mdi-${x.icona}"></i> ${x.nome}</button>`).join('');
  const p = S.vista === 'mie' ? paginaCorrente() : null;
  $('#pagina-edit').hidden = !p;
  if (p) {
    if (document.activeElement !== $('#pg-nome')) $('#pg-nome').value = p.nome;
    $('#pg-icona-i').className = `mdi mdi-${p.icona}`;
    $('#pg-colori').innerHTML = swatch(p.colore, false);
    $('#pg-su').disabled = S.pagina === 0;
    $('#pg-giu').disabled = S.pagina === pg.length - 1;
  }
  const piena = pg.length >= S.ov.maxPagine;
  $('#btn-pagina').disabled = piena;
  $('#btn-pg-scenari').disabled = piena;
  $('#btn-pagina').title = piena ? `Al massimo ${S.ov.maxPagine} pagine: di più non stanno nel menu del pannello` : '';
  $('#btn-card').hidden = S.vista !== 'mie';
  $('#btn-card').disabled = !p;
}

function renderBarra() {
  // solo per i firmware che hanno ancora la barra in alto
  $('#sez-barra').hidden = !pannello()?.barra;
  const b = S.cfg.barra;
  $('#b-wifi').checked = b.wifi;
  $('#b-batteria').checked = b.batteria;
  $('#lista-ind').innerHTML = b.indicatori.map(i => {
    const nota = i.tipo === 'conteggio' ? NOMI_GRUPPO[i.gruppo] : i.tipo === 'entita' ? NOMI_QUANDO[i.quando] : '';
    return `<li><button type="button" data-id="${esc(i.id)}" aria-current="${S.sel?.id === i.id}">
      <i class="mdi mdi-${esc(i.icona)}" style="color:#${i.colore === 'F2F3F5' ? '777' : i.colore}"></i>${esc(i.nome)}<small>${esc(nota)}</small></button></li>`;
  }).join('') || '<li class="note">Nessun indicatore.</li>';
  $('#ind-preset').disabled = b.indicatori.length >= 6;
  $('#ind-preset').title = b.indicatori.length >= 6 ? 'Al massimo 6 indicatori' : '';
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
  const fissa = S.vista !== 'mie';
  sc.style.background = fissa ? Quadrante.FONDO[S.vista] : `#${S.ov.sfondi[p?.colore] ?? '1C2B6B'}`;
  $('#nota-anteprima').textContent = fissa ? 'Tocca i cerchi per girare tra le pagine, come sul pannello. Qui i comandi non partono.'
    : 'Tocca una card o il nome di una pagina per modificarli. Il cerchio con la casa torna al quadrante.';
  if (fissa) { sc.innerHTML = Quadrante.html(S.vista, S.quadrante, pg); ridimensiona(); return; }
  let griglia;
  if (!pg.length) griglia = `<div class="p-vuoto">Le tue pagine si creano dall'app NIDO Pannelli in Home Assistant</div>`;
  else if (!p.card.length) griglia = `<div class="p-vuoto">Pagina vuota: aggiungi le card</div>`;
  else {
    const pos = layout(p.card);
    const alt = Math.max(...pos.map(q => q.y)) + 122;
    griglia = `<div class="p-griglia"><div class="p-griglia-in" style="height:${alt}px">${p.card.map((c, i) => {
      const v = S.stati[c.entita] ?? { testo: '--', sotto: '', attivo: false };
      const q = pos[i];
      // come nel firmware: pulsanti e interruttori accesi pieni di colore, gli altri con l'icona colorata
      const piena = c.tipo === 'pulsante' || (c.tipo === 'interruttore' && v.attivo);
      const colorata = c.tipo !== 'interruttore' && (c.tipo !== 'tapparella' || v.attivo);
      let extra = '';
      if (c.tipo === 'scenari') {
        const pu = (c.pulsanti ?? []).slice(0, maxPulsanti(c)), bw = pu.length ? (q.w - 20 - 8 * (pu.length - 1)) / pu.length : 0;
        extra = pu.map((b, k) => `<span class="pu${S.stati[b.entita]?.attivo ? ' on' : ''}" style="left:${10 + k * (bw + 8)}px;width:${bw}px;background:#${esc(b.colore)}"><i class="mdi mdi-${esc(b.icona)}"></i><b>${esc(b.nome)}</b></span>`).join('');
      } else if (c.tipo === 'tapparella') {
        const bw = (q.w - 28 - 16) / 3;
        extra = ['arrow-up', 'stop', 'arrow-down'].map((ic, k) => `<span class="bt" style="left:${14 + k * (bw + 8)}px;width:${bw}px"><i class="mdi mdi-${ic}"></i></span>`).join('');
      } else if (c.tipo === 'clima') {
        extra = `<span class="bt" style="left:${q.w - 14 - 82}px;width:38px"><i class="mdi mdi-minus"></i></span><span class="bt" style="left:${q.w - 52}px;width:38px"><i class="mdi mdi-plus"></i></span>`;
      }
      return `<button type="button" class="p-card ${c.tipo}${piena ? ' piena' : ''}${c.largo ? ' larga' : ''}${S.sel?.id === c.id ? ' sel' : ''}"
        data-id="${esc(c.id)}" style="left:${q.x}px;top:${q.y}px;width:${q.w}px;--c:#${esc(c.colore)}">
        <i class="mdi mdi-${esc(c.icona)} ic${colorata ? ' col' : ''}"></i>
        <span class="nm">${esc(c.nome)}</span>${c.tipo !== 'scenari' || c.largo ? `<span class="tx">${esc(v.testo)}</span>` : ''}
        ${!['tapparella', 'scenari'].includes(c.tipo) ? `<span class="so">${esc(v.sotto)}</span>` : ''}${extra}</button>`;
    }).join('')}</div></div>`;
  }
  // in alto: il cerchio che torna a Casa e i nomi delle pagine
  const testa = `<button type="button" class="p-tondo" id="p-casa" title="Torna a Casa" aria-label="Torna a Casa"><i class="mdi mdi-home"></i></button>
    <div class="p-schede">${pg.map((x, i) => `<button type="button" data-i="${i}" class="${i === S.pagina ? 'on' : ''}"${i === S.pagina ? ` style="background:#${esc(x.colore)}"` : ''}><i class="mdi mdi-${esc(x.icona)}"></i>${esc(x.nome)}</button>`).join('')}</div>`;
  const scroll = $('.p-griglia', sc)?.scrollTop ?? 0, scrollX = $('.p-schede', sc)?.scrollLeft ?? 0;
  sc.innerHTML = testa + griglia;
  // la pagina scelta resta sempre in vista, come sul pannello
  const schede = $('.p-schede', sc), on = $('.on', schede);
  schede.scrollLeft = on ? Math.min(on.offsetLeft, Math.max(scrollX, on.offsetLeft + on.offsetWidth + 16 - schede.clientWidth)) : 0;
  const g = $('.p-griglia', sc); if (g) g.scrollTop = scroll;
  ridimensiona();
}

function ridimensiona() {
  const dev = $('#device');
  const disp = dev.parentElement.clientWidth - 40;
  dev.style.setProperty('--s', String(Math.min(1, Math.max(0.55, disp / 480))));
}

function renderEditor() {
  const c = cardCorrente(), ind = indCorrente();
  $('#t-card').textContent = ind ? 'Indicatore' : 'Card';
  $('#card-vuota').hidden = !!(c || ind);
  $('#card-edit').hidden = !c;
  $('#ind-edit').hidden = !ind;
  if (c) renderCard(c);
  if (ind) renderInd(ind);
}

const maxPulsanti = c => (c.largo ? 4 : 2);
const swatch = (att, bianco = true) => [...S.ov.colori, ...(bianco ? ['F1F5F9'] : [])].map(k => `<button type="button" data-c="${k}" class="${k === att ? 'on' : ''}" style="background:#${k}" aria-label="Colore #${k}"></button>`).join('');

function renderCard(c) {
  const e = S.ent.find(x => x.entita === c.entita);
  $('#c-entita').innerHTML = `<b>${esc(e?.nome ?? c.entita)}</b><small>${esc(c.entita)}${e?.area ? ' · ' + esc(e.area) : ''} — cambia</small>`;
  if (document.activeElement !== $('#c-nome')) $('#c-nome').value = c.nome;
  document.querySelectorAll('#c-tipo button').forEach(b => b.classList.toggle('on', b.dataset.v === c.tipo));
  const opz = [...new Set([...(c.azione ? [c.azione] : []), ...(e?.azioni ?? [])])];
  $('#c-azione').innerHTML = opz.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('') || '<option value="">Nessuna azione per questa entità</option>';
  $('#c-azione').value = c.azione;
  $('#c-azione-l').hidden = !TIPI_AZIONE[c.tipo];
  $('#c-passo-l').hidden = c.tipo !== 'clima';
  $('#c-passo').value = String(c.passo);
  $('#c-icona-i').className = `mdi mdi-${c.icona}`;
  $('#c-colori').innerHTML = swatch(c.colore);
  document.querySelectorAll('#c-largo button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === !!c.largo));
  renderPulsanti(c);
  const p = paginaCorrente(), i = p.card.indexOf(c);
  $('#c-su').disabled = i === 0;
  $('#c-giu').disabled = i === p.card.length - 1;
  $('#c-prova').disabled = !c.azione || !TIPI_AZIONE[c.tipo];
}

/** Pulsanti della card "scenari": icona, nome, entità e colore di ognuno. */
function renderPulsanti(c) {
  $('#c-puls-sez').hidden = c.tipo !== 'scenari';
  if (c.tipo !== 'scenari') return;
  const pu = c.pulsanti ?? [];
  $('#c-puls-nota').textContent = `${c.largo ? 'Fino a 4 pulsanti.' : 'Fino a 2 pulsanti; con "Riga intera" ne stanno 4.'} Lo scenario in atto ha il bordo bianco.`;
  $('#c-puls-add').disabled = pu.length >= maxPulsanti(c);
  $('#c-puls').innerHTML = pu.map((b, k) => {
    const e = S.ent.find(x => x.entita === b.entita);
    const az = [...new Set([b.azione, ...(e?.azioni ?? [])])];
    return `<div class="puls" data-k="${k}">
      <div class="puls-riga"><button class="btn small" type="button" data-f="icona" style="background:#${esc(b.colore)};color:#0B1730" aria-label="Cambia icona"><i class="mdi mdi-${esc(b.icona)}"></i></button>
        <input type="text" data-f="nome" maxlength="24" value="${esc(b.nome)}" aria-label="Nome del pulsante">
        <button class="btn small" type="button" data-f="togli" aria-label="Togli il pulsante">✕</button></div>
      <button class="btn ent-btn" type="button" data-f="entita"><small>${esc(e?.nome ?? b.entita)} — cambia</small></button>
      ${az.length > 1 ? `<select data-f="azione" aria-label="Azione al tocco">${az.map(a => `<option${a === b.azione ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>` : ''}
      <div class="colori">${swatch(b.colore)}</div></div>`;
  }).join('');
}

function renderInd(ind) {
  $('#i-descr').textContent = DESCR_IND[ind.tipo] ?? '';
  if (document.activeElement !== $('#i-nome')) $('#i-nome').value = ind.nome;
  $('#i-gruppo-l').hidden = ind.tipo !== 'conteggio';
  $('#i-gruppo').value = ind.gruppo;
  const conEntita = ind.tipo === 'entita' || (ind.tipo === 'conteggio' && ind.gruppo === 'elenco');
  $('#i-entita-box').hidden = !conEntita;
  $('#i-entita-t').textContent = ind.tipo === 'entita' ? 'Entità' : 'Entità da contare';
  $('#i-entita-add').textContent = ind.tipo === 'entita' ? (ind.entita ? 'Cambia' : 'Scegli') : '+ Aggiungi';
  const lista = ind.entita.split(',').filter(Boolean);
  $('#i-entita').innerHTML = lista.map(e => `<span class="chip">${esc(S.ent.find(x => x.entita === e)?.nome ?? e)}`
    + `<button type="button" data-rm="${esc(e)}" aria-label="Togli ${esc(e)}">✕</button></span>`).join('') || '<span class="note">Nessuna entità scelta</span>';
  $('#i-quando-l').hidden = ind.tipo !== 'entita';
  $('#i-quando').value = ind.quando;
  $('#i-soglia-l').hidden = !((ind.tipo === 'entita' && ind.quando === 'soglia') || (ind.tipo === 'conteggio' && ind.gruppo === 'batterie'));
  if (document.activeElement !== $('#i-soglia')) $('#i-soglia').value = String(ind.soglia);
  $('#i-valore-l').hidden = ind.tipo !== 'entita';
  $('#i-valore').checked = ind.valore;
  $('#i-icona-i').className = `mdi mdi-${ind.icona}`;
  $('#i-colori').innerHTML = swatch(ind.colore);
  const a = S.cfg.barra.indicatori, i = a.indexOf(ind);
  $('#i-su').disabled = i === 0;
  $('#i-giu').disabled = i === a.length - 1;
}

/** Applica una modifica e ridisegna. */
function modifica(fn) { fn(); render(); }

/** Mostra una pagina fissa del pannello nell'anteprima. */
function apriVista(v) { S.vista = v; S.sel = null; render(); }

// ── selezione dall'anteprima ──
$('#pagine-fisse').addEventListener('click', ev => { const b = ev.target.closest('[data-vista]'); if (b) apriVista(b.dataset.vista); });
$('#lista-pagine').addEventListener('click', ev => { const b = ev.target.closest('button[data-i]'); if (b) { S.pagina = Number(b.dataset.i); S.sel = null; S.vista = 'mie'; render(); } });
$('#lista-ind').addEventListener('click', ev => { const b = ev.target.closest('button[data-id]'); if (b) { S.sel = { tipo: 'ind', id: b.dataset.id }; render(); } });
$('#schermo').addEventListener('click', ev => {
  if (ev.target.closest('#p-casa')) { apriVista('casa'); return; }
  const t = S.vista === 'mie' ? null : Quadrante.tocco(ev.target);
  if (t === 'comando') { toast('Dall\'anteprima i comandi non partono'); return; }
  if (t === 'ridisegna') { renderAnteprima(); return; }
  if (t) { apriVista(t); return; }
  const nav = ev.target.closest('[data-i]'); if (nav) { S.pagina = Number(nav.dataset.i); S.sel = null; S.vista = 'mie'; render(); return; }
  const card = ev.target.closest('.p-card'); if (card) { S.sel = { tipo: 'card', id: card.dataset.id }; renderAnteprima(); renderBarra(); renderEditor(); }
});

// ── pagine ──
$('#btn-pagina').addEventListener('click', () => modifica(() => {
  if (S.cfg.pagine.length >= S.ov.maxPagine) return;
  S.vista = 'mie';
  S.cfg.pagine.push({ id: uid(), nome: `Pagina ${S.cfg.pagine.length + 1}`, icona: 'view-dashboard', colore: S.ov.coloriPagine[S.cfg.pagine.length % S.ov.coloriPagine.length], card: [] });
  S.pagina = S.cfg.pagine.length - 1; S.sel = null;
  setTimeout(() => $('#pg-nome').select(), 0);
}));
$('#pg-nome').addEventListener('input', ev => { const p = paginaCorrente(); if (p) { p.nome = ev.target.value; renderPagine(); renderAnteprima(); renderTesta(); } });
$('#pg-icona').addEventListener('click', () => apriIcone('pagina'));
$('#pg-colori').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) modifica(() => { paginaCorrente().colore = b.dataset.c; }); });
const spostaPagina = d => modifica(() => { const a = S.cfg.pagine, i = S.pagina, j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; S.pagina = j; });
$('#pg-su').addEventListener('click', () => spostaPagina(-1));
$('#pg-giu').addEventListener('click', () => spostaPagina(1));
$('#pg-elimina').addEventListener('click', () => {
  const p = paginaCorrente(); if (!p) return;
  if (p.card.length && !confirm(`Eliminare la pagina "${p.nome}" con ${p.card.length} card?`)) return;
  modifica(() => { S.cfg.pagine.splice(S.pagina, 1); S.pagina = Math.max(0, S.pagina - 1); S.sel = null; if (!S.cfg.pagine.length) S.vista = 'casa'; });
});
$('#btn-pg-scenari').addEventListener('click', async () => {
  try {
    const { pagina } = await api('api/pronte/scenari');
    if (!pagina) { toast('Non ho trovato tapparelle in Home Assistant', true); return; }
    const conScenari = pagina.card.some(c => c.pulsanti.length);
    modifica(() => { S.cfg.pagine.push(pagina); S.pagina = S.cfg.pagine.length - 1; S.sel = null; S.vista = 'mie'; });
    toast(conScenari ? 'Pagina creata: tocca una card per scegliere i suoi scenari' : 'Pagina creata, ma non ho trovato scenari: creali in NIDO Tapparelle', !conScenari);
  } catch (e) { toast(e.message, true); }
});
$('#btn-pronte').addEventListener('click', async () => {
  if (S.cfg.pagine.length
    && !confirm('Sostituire le pagine con quelle NIDO pronte? Puoi sempre modificarle prima di salvare.')) return;
  try {
    const r = await api('api/pronte');
    if (!r.pagine.length) { toast('Non ho trovato luci, prese o scene in Home Assistant', true); return; }
    modifica(() => { S.cfg.pagine = r.pagine; S.pagina = 0; S.sel = null; S.vista = 'mie'; });
    toast(`${r.pagine.length} pagine pronte: controllale e premi "Salva e invia"`);
  } catch (e) { toast(e.message, true); }
});

// ── card ──
$('#btn-card').addEventListener('click', () => apriEntita('nuova'));
$('#c-entita').addEventListener('click', () => apriEntita('cambia'));
$('#c-nome').addEventListener('input', ev => { const c = cardCorrente(); if (c) { c.nome = ev.target.value; renderAnteprima(); renderTesta(); } });
$('#c-tipo').addEventListener('click', ev => {
  const b = ev.target.closest('button'); const c = cardCorrente(); if (!b || !c) return;
  modifica(() => {
    c.tipo = b.dataset.v;
    if (c.tipo === 'scenari') c.pulsanti ??= S.ent.filter(e => e.entita.startsWith('button.nido_tapparelle_scenario_')).slice(0, maxPulsanti(c)).map(e => ({ ...e.pulsante }));
    if (c.tipo === 'clima') c.azione = 'climate.set_temperature';
    else if (!TIPI_AZIONE[c.tipo]) c.azione = '';
    else if (!c.azione) c.azione = S.ent.find(x => x.entita === c.entita)?.azioni[0] ?? '';
  });
});
$('#c-azione').addEventListener('change', ev => modifica(() => { cardCorrente().azione = ev.target.value; }));
$('#c-passo').addEventListener('change', ev => modifica(() => { cardCorrente().passo = Number(ev.target.value); }));
$('#c-icona').addEventListener('click', () => apriIcone('card'));
$('#c-colori').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) modifica(() => { cardCorrente().colore = b.dataset.c; }); });
$('#c-largo').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) modifica(() => {
  const c = cardCorrente(); c.largo = b.dataset.v === '1';
  if (c.pulsanti) c.pulsanti = c.pulsanti.slice(0, maxPulsanti(c));
}); });

// ── pulsanti della card "scenari" ──
$('#c-puls-add').addEventListener('click', () => { S.puls = null; apriEntita('puls'); });
$('#c-puls').addEventListener('click', ev => {
  const riga = ev.target.closest('.puls'), c = cardCorrente(); if (!riga || !c) return;
  const k = Number(riga.dataset.k), col = ev.target.closest('[data-c]'), f = ev.target.closest('[data-f]')?.dataset.f;
  if (col) modifica(() => { c.pulsanti[k].colore = col.dataset.c; });
  else if (f === 'togli') modifica(() => { c.pulsanti.splice(k, 1); });
  else if (f === 'entita') { S.puls = k; apriEntita('puls'); }
  else if (f === 'icona') { S.puls = k; apriIcone('puls'); }
});
$('#c-puls').addEventListener('input', ev => {
  const riga = ev.target.closest('.puls'), c = cardCorrente(), f = ev.target.dataset.f;
  if (!riga || !c || !['nome', 'azione'].includes(f)) return;
  c.pulsanti[Number(riga.dataset.k)][f] = ev.target.value; renderAnteprima(); renderTesta();
});
const spostaCard = d => modifica(() => { const a = paginaCorrente().card, i = a.indexOf(cardCorrente()), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; });
$('#c-su').addEventListener('click', () => spostaCard(-1));
$('#c-giu').addEventListener('click', () => spostaCard(1));
$('#c-dup').addEventListener('click', () => modifica(() => { const a = paginaCorrente().card, c = cardCorrente(); const n = { ...structuredClone(c), id: uid() }; a.splice(a.indexOf(c) + 1, 0, n); S.sel = { tipo: 'card', id: n.id }; }));
$('#c-elimina').addEventListener('click', () => modifica(() => { const a = paginaCorrente().card; a.splice(a.indexOf(cardCorrente()), 1); S.sel = null; }));
$('#c-prova').addEventListener('click', async () => {
  const c = cardCorrente();
  try { await post('api/prova', { azione: c.azione, entita: c.entita }); toast(`Eseguito ${c.azione}`); setTimeout(aggiornaStati, 800); } catch (e) { toast(e.message, true); }
});

// ── barra in alto ──
$('#b-wifi').addEventListener('change', ev => modifica(() => { S.cfg.barra.wifi = ev.target.checked; }));
$('#b-batteria').addEventListener('change', ev => modifica(() => { S.cfg.barra.batteria = ev.target.checked; }));
$('#ind-preset').addEventListener('change', ev => {
  const p = S.ov.preset[Number(ev.target.value)]; ev.target.value = '';
  if (!p || S.cfg.barra.indicatori.length >= 6) return;
  const { descrizione, ...cfg } = p;
  const ind = { ...structuredClone(cfg), id: uid() };
  modifica(() => { S.cfg.barra.indicatori.push(ind); S.sel = { tipo: 'ind', id: ind.id }; });
  const serveEntita = ind.tipo === 'entita' || (ind.tipo === 'conteggio' && ind.gruppo === 'elenco');
  if (serveEntita && !ind.entita) apriEntita('ind');
});
const campoInd = (sel, fn) => $(sel).addEventListener('change', e => { const i = indCorrente(); if (i) modifica(() => fn(i, e.target)); });
campoInd('#i-gruppo', (i, t) => { i.gruppo = t.value; });
campoInd('#i-quando', (i, t) => { i.quando = t.value; });
campoInd('#i-soglia', (i, t) => { i.soglia = Number(t.value) || 0; });
campoInd('#i-valore', (i, t) => { i.valore = t.checked; });
$('#i-nome').addEventListener('input', ev => { const i = indCorrente(); if (i) { i.nome = ev.target.value; renderBarra(); renderTesta(); } });
$('#i-icona').addEventListener('click', () => apriIcone('ind'));
$('#i-colori').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) modifica(() => { indCorrente().colore = b.dataset.c; }); });
$('#i-entita-add').addEventListener('click', () => apriEntita('ind'));
$('#i-entita').addEventListener('click', ev => {
  const x = ev.target.closest('[data-rm]'); const i = indCorrente();
  if (x && i) modifica(() => { i.entita = i.entita.split(',').filter(e => e && e !== x.dataset.rm).join(','); });
});
const spostaInd = d => modifica(() => { const a = S.cfg.barra.indicatori, i = a.indexOf(indCorrente()), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; });
$('#i-su').addEventListener('click', () => spostaInd(-1));
$('#i-giu').addEventListener('click', () => spostaInd(1));
$('#i-elimina').addEventListener('click', () => modifica(() => { const a = S.cfg.barra.indicatori; a.splice(a.indexOf(indCorrente()), 1); S.sel = null; }));

// ── scelta entità ──
const sceltaMultipla = () => S.entScopo === 'ind' && indCorrente()?.tipo === 'conteggio';
/** Per un pulsante si mostrano solo le entità che si possono comandare, con gli scenari in cima. */
const primaScenari = e => (e.entita.startsWith('button.nido_tapparelle_scenario_') ? 0 : 1);
const entitaScelte = () => (S.entScopo !== 'puls' ? S.ent : S.ent.filter(e => e.azioni.length).sort((a, b) => primaScenari(a) - primaScenari(b)));
function apriEntita(scopo) {
  S.entScopo = scopo; S.dominio = null;
  $('#ent-cerca').value = '';
  $('#ent-sotto').textContent = sceltaMultipla()
    ? 'Tocca tutte le entità da contare (verranno contate quelle accese o aperte), poi chiudi.'
    : scopo === 'puls' ? 'Scegli lo scenario, la scena, lo script o il comando da avviare.' : 'Dalle entità di Home Assistant, divise per stanza.';
  const dom = [...new Set(entitaScelte().map(e => e.dominio))].sort((a, b) => (DOMINI_NOME[a] ?? a).localeCompare(DOMINI_NOME[b] ?? b, 'it'));
  $('#ent-domini').innerHTML = `<button type="button" class="chip on" data-d="">Tutte</button>` + dom.map(d => `<button type="button" class="chip" data-d="${d}">${esc(DOMINI_NOME[d] ?? d)}</button>`).join('');
  renderEntita();
  $('#dlg-entita').showModal();
  $('#ent-cerca').focus();
}
function renderEntita() {
  const q = $('#ent-cerca').value.trim().toLowerCase();
  const scelte = S.entScopo === 'ind' ? (indCorrente()?.entita ?? '').split(',').filter(Boolean) : [];
  const list = entitaScelte().filter(e => (!S.dominio || e.dominio === S.dominio) && (!q || e.nome.toLowerCase().includes(q) || e.entita.includes(q)));
  let html = '', area;
  for (const e of list.slice(0, 400)) {
    if (e.area !== area) { area = e.area; html += `<h4>${esc(area ?? 'Senza stanza')}</h4>`; }
    const si = scelte.includes(e.entita);
    html += `<button type="button" data-e="${esc(e.entita)}" class="${si ? 'scelta' : ''}" aria-pressed="${si}"><i class="mdi mdi-${esc(e.proposta.icona)}"></i>`
      + `<span><b>${esc(e.nome)}</b><small>${esc(e.entita)}</small></span><em>${si ? '✓ ' : ''}${esc(e.vista.testo)}</em></button>`;
  }
  $('#ent-lista').innerHTML = html || '<p class="note">Nessuna entità trovata.</p>';
}
$('#ent-cerca').addEventListener('input', renderEntita);
$('#ent-domini').addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  S.dominio = b.dataset.d || null;
  document.querySelectorAll('#ent-domini .chip').forEach(x => x.classList.toggle('on', x === b));
  renderEntita();
});
$('#ent-lista').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-e]'); if (!b) return;
  const e = S.ent.find(x => x.entita === b.dataset.e);
  if (S.entScopo === 'ind') {
    const ind = indCorrente(); if (!ind) return;
    if (sceltaMultipla()) {
      const l = ind.entita.split(',').filter(Boolean);
      modifica(() => { ind.entita = (l.includes(e.entita) ? l.filter(x => x !== e.entita) : [...l, e.entita]).join(','); });
      renderEntita();
    } else {
      $('#dlg-entita').close();
      modifica(() => {
        ind.entita = e.entita;
        if (ind.nome === 'Entità' || ind.nome === '') ind.nome = e.nome.slice(0, 30);
        if (ind.icona === 'help-circle') ind.icona = e.proposta.icona;
      });
    }
    return;
  }
  $('#dlg-entita').close();
  if (S.entScopo === 'puls') {
    const c = cardCorrente(); if (!c) return;
    modifica(() => { c.pulsanti ??= []; c.pulsanti[S.puls ?? c.pulsanti.length] = { ...e.pulsante }; S.stati[e.entita] = e.vista; });
    return;
  }
  modifica(() => {
    if (S.entScopo === 'nuova') {
      const c = { id: uid(), ...e.proposta };
      paginaCorrente().card.push(c); S.sel = { tipo: 'card', id: c.id };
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
  S.icoScopo = scopo;
  $('#ico-cerca').value = '';
  renderIcone();
  $('#dlg-icona').showModal();
  $('#ico-cerca').focus();
}
function renderIcone() {
  const q = $('#ico-cerca').value.trim().toLowerCase();
  const att = S.icoScopo === 'pagina' ? paginaCorrente()?.icona : S.icoScopo === 'ind' ? indCorrente()?.icona : S.icoScopo === 'puls' ? cardCorrente()?.pulsanti?.[S.puls]?.icona : cardCorrente()?.icona;
  const list = S.ov.icone.filter(n => !q || n.includes(q) || (PAROLE[n] ?? '').includes(q));
  $('#ico-lista').innerHTML = list.map(n => `<button type="button" data-n="${esc(n)}" class="${n === att ? 'on' : ''}" title="${esc(n)}"><i class="mdi mdi-${esc(n)}"></i><small>${esc(PAROLE[n]?.split(' ')[0] ?? n)}</small></button>`).join('')
    || '<p class="note">Nessuna icona trovata.</p>';
}
$('#ico-cerca').addEventListener('input', renderIcone);
$('#ico-lista').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-n]'); if (!b) return;
  $('#dlg-icona').close();
  modifica(() => {
    if (S.icoScopo === 'pagina') paginaCorrente().icona = b.dataset.n;
    else if (S.icoScopo === 'ind') indCorrente().icona = b.dataset.n;
    else if (S.icoScopo === 'puls') cardCorrente().pulsanti[S.puls].icona = b.dataset.n;
    else cardCorrente().icona = b.dataset.n;
  }, S.icoScopo === 'ind');
});
document.querySelectorAll('[data-chiudi]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

// ── salvataggio ──
$('#sel-pannello').addEventListener('change', ev => {
  if (sporca() && !confirm('Ci sono modifiche non salvate: cambiare pannello e perderle?')) { ev.target.value = S.slug; return; }
  S.slug = ev.target.value; apriPannello();
});
$('#btn-salva').addEventListener('click', async () => {
  $('#btn-salva').disabled = true;
  try {
    const r = await post(`api/pannelli/${encodeURIComponent(S.slug)}`, S.cfg);
    S.cfg = r.config; S.salvata = JSON.stringify(S.cfg);
    const p = pannello(); if (p) p.config = structuredClone(r.config);
    if (S.sel?.tipo === 'ind' && !indCorrente()) S.sel = null;
    toast(r.inviato ? 'Salvato e inviato al pannello' : 'Salvato, ma il pannello non ha risposto: riprova con "Invia di nuovo"', !r.inviato);
    await aggiornaStatoPannello();
    render();
  } catch (e) { toast(e.message, true); renderTesta(); }
});
$('#btn-invia').addEventListener('click', async () => {
  try { await post(`api/pannelli/${encodeURIComponent(S.slug)}/invia`); toast('Pagine, stati e barra inviati al pannello'); }
  catch (e) { toast(e.message, true); }
  aggiornaStatoPannello();
});
window.addEventListener('beforeunload', ev => { if (sporca()) { ev.preventDefault(); ev.returnValue = ''; } });
window.addEventListener('resize', ridimensiona);

// --- Firmware del pannello: scarica da GitHub nella cartella di ESPHome ---
const quando = iso => iso ? new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const corto = sha => sha ? sha.slice(0, 7) : '';
function renderFirmware(f) {
  const el = $('#fw-stato'), btn = $('#fw-scarica');
  btn.disabled = true;
  if (!f) { el.innerHTML = '<p class="note">Stato del firmware non disponibile.</p>'; return; }
  if (!f.configurato) {
    el.innerHTML = '<p class="note">Per scaricare il firmware serve un <b>token GitHub</b> di sola lettura: mettilo nella scheda <i>Configurazione</i> dell\'app (Token GitHub) e riavviala.</p>';
    return;
  }
  if (!f.cartellaTrovata) { el.innerHTML = `<p class="note">Non trovo la cartella di ESPHome (<code>${esc(f.cartella)}</code>): installa l'app ESPHome.</p>`; return; }
  if (f.errore) { el.innerHTML = `<p class="note late">${esc(f.errore)}</p>`; return; }
  const inst = f.installato;
  const righe = [
    `<div><span>Su GitHub</span><b>${esc(corto(f.ultimo.sha))}</b><small>${esc(f.ultimo.messaggio)} · ${esc(quando(f.ultimo.data))}</small></div>`,
    `<div><span>In ESPHome</span><b>${inst ? esc(corto(inst.sha)) : '—'}</b><small>${inst ? `scaricato ${esc(quando(inst.scaricato))}` : 'mai scaricato da qui'}</small></div>`,
  ];
  el.innerHTML = `<p><span class="pill ${f.aggiornato ? 'ok' : 'warn'}">${f.aggiornato ? 'Aggiornato' : 'C\'è una versione nuova'}</span></p><div class="facts">${righe.join('')}</div>`;
  btn.disabled = false;
  btn.textContent = f.aggiornato ? 'Scarica di nuovo' : 'Scarica l\'ultima versione';
}
async function caricaFirmware(forza = false) {
  try { renderFirmware(await api(`api/firmware${forza ? '?forza=1' : ''}`)); } catch { renderFirmware(null); }
}
$('#fw-scarica').addEventListener('click', async () => {
  const btn = $('#fw-scarica'); btn.disabled = true; btn.textContent = 'Scarico…';
  try {
    const r = await post('api/firmware/scarica');
    renderFirmware(r.stato);
    toast(`Firmware ${corto(r.commit.sha)} copiato in ESPHome (${r.file} file). Ora in ESPHome: Installa → Wirelessly`);
  } catch (e) { toast(e.message, true); caricaFirmware(); }
});

carica();
caricaFirmware(true);
