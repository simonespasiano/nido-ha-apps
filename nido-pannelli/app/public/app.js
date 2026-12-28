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
  fire: 'fuoco clima riscaldamento', 'weather-sunny': 'meteo sole', 'weather-cloudy': 'meteo nuvole', 'weather-rainy': 'meteo pioggia', 'weather-pouring': 'meteo diluvio', 'weather-snowy': 'meteo neve',
  'weather-snowy-rainy': 'meteo nevischio', 'weather-lightning': 'meteo temporale fulmine', 'weather-lightning-rainy': 'meteo temporale', 'weather-fog': 'meteo nebbia', 'weather-hail': 'meteo grandine', 'weather-windy': 'meteo vento', 'weather-night-partly-cloudy': 'meteo notte nuvole',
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

const S = { ov: null, slug: null, cfg: null, salvata: '', pagina: 0, sel: null, ent: [], stati: {}, entScopo: null, icoScopo: null, dominio: null, vista: 'casa', quadrante: {}, meteo: {} };

const pannello = () => S.ov?.pannelli.find(p => p.slug === S.slug);
const paginaCorrente = () => S.cfg?.pagine[S.pagina] ?? null;
const cardCorrente = () => S.sel?.tipo === 'card' ? paginaCorrente()?.card.find(c => c.id === S.sel.id) ?? null : null;
const indCorrente = () => S.sel?.tipo === 'ind' ? S.cfg.barra.indicatori.find(i => i.id === S.sel.id) ?? null : null;
/** Scorciatoia scelta nell'anteprima di Casa: posto 0-3 (angoli) o 'centro'. */
const postoRapido = () => S.sel?.tipo === 'rap' ? S.sel.id : null;
const rapidoCorrente = () => { const p = postoRapido(); return p == null ? null : p === 'centro' ? S.cfg.casa.centro : S.cfg.casa.angoli[Number(p)]; };
const mettiRapido = v => { const p = postoRapido(); if (p === 'centro') S.cfg.casa.centro = v; else S.cfg.casa.angoli[Number(p)] = v; };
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
  S.cfg = p ? structuredClone(p.config) : { pagine: [], barra: { wifi: true, batteria: true, indicatori: [] }, casa: structuredClone(S.ov.casaBase) };
  S.salvata = JSON.stringify(S.cfg);
  S.pagina = 0; S.sel = null; S.vista = 'casa'; S.quadrante = {};
  render(); aggiornaStati();
}

async function aggiornaStati() {
  const ent = [...new Set((S.cfg?.pagine ?? []).flatMap(p => p.card.flatMap(c => [c.entita, ...(c.pulsanti ?? []).map(b => b.entita)])).concat([...(S.cfg?.casa.angoli ?? []), S.cfg?.casa.centro].flatMap(r => r?.entita ? [r.entita] : [])))];
  try {
    if (S.slug) S.quadrante = await api(`api/quadrante?p=${encodeURIComponent(S.slug)}`);
    await aggiornaMeteo();
    if (ent.length) Object.assign(S.stati, await api(`api/stati?e=${encodeURIComponent(ent.join(','))}`));
    renderAnteprima();
  } catch { /* riprova al giro dopo */ }
}

async function aggiornaMeteo() {
  const m = S.cfg.casa.meteo;
  S.meteo = await api(`api/meteo?e=${encodeURIComponent(m.entita)}&t=${encodeURIComponent(m.temperatura)}&u=${encodeURIComponent(m.umidita)}`);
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
  if (p?.trovato && !p.meteo) ban.push('<div class="banner"><b>Firmware da aggiornare</b>Meteo, scorciatoie scelte e scorrimento tra le pagine arrivano sul pannello con il firmware nuovo: scaricalo da "Firmware del pannello" e installalo da ESPHome.</div>');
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
  const extra = { casa: S.cfg.casa, meteo: S.meteo, stati: S.stati, sel: S.sel?.tipo === 'rap' ? String(S.sel.id) : S.sel?.tipo === 'meteo' ? 'meteo' : null };
  sc.style.background = fissa ? Quadrante.fondo(S.vista, extra) : `#${S.ov.sfondi[p?.colore] ?? '1C2B6B'}`;
  $('#nota-anteprima').textContent = S.vista === 'casa' ? 'Tocca un angolo, il pulsante al centro o il meteo per cambiarli. Per girare tra le pagine scorri di lato, come sul pannello.'
    : fissa ? 'Tocca i cerchi o scorri di lato per girare tra le pagine, come sul pannello. Qui i comandi non partono.'
    : 'Tocca una card o il nome di una pagina per modificarli. Il cerchio con la casa torna al quadrante.';
  if (fissa) { sc.innerHTML = Quadrante.html(S.vista, S.quadrante, pg, extra); ridimensiona(); return; }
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
  const c = cardCorrente(), ind = indCorrente(), rap = postoRapido(), met = S.sel?.tipo === 'meteo';
  const POSTI = { 0: 'Angolo in alto a sinistra', 1: 'Angolo in alto a destra', 2: 'Angolo in basso a sinistra', 3: 'Angolo in basso a destra', centro: 'Pulsante al centro' };
  $('#t-card').textContent = ind ? 'Indicatore' : rap != null ? POSTI[rap] : met ? 'Meteo' : S.vista === 'casa' ? 'Pagina Casa' : 'Card';
  $('#card-vuota').hidden = !!(c || ind || rap != null || met);
  $('#card-vuota').textContent = S.vista === 'casa' ? 'Tocca nell\'anteprima un angolo, il pulsante al centro o il meteo per scegliere cosa mostrano.'
    : S.vista === 'mie' ? 'Seleziona una card nell\'anteprima, oppure aggiungine una nuova.' : 'Questa pagina è fissa: si guarda ma non si modifica.';
  $('#rap-edit').hidden = rap == null;
  $('#meteo-edit').hidden = !met;
  if (rap != null) renderRapido(rap);
  if (met) renderMeteo();
  $('#card-edit').hidden = !c;
  $('#ind-edit').hidden = !ind;
  if (c) renderCard(c);
  if (ind) renderInd(ind);
}

/** Pagine che una scorciatoia può aprire: quelle fisse e le tue. */
const destinazioni = () => [...Object.entries(S.ov.pagineFisse).map(([id, p]) => ({ id, ...p })), ...S.cfg.pagine.map(p => ({ id: `pagina:${p.id}`, nome: p.nome, icona: p.icona, colore: p.colore }))];
const verso = id => { const { id: vai, nome, icona, colore } = destinazioni().find(d => d.id === id) ?? destinazioni()[0]; return { nome, icona, colore, vai, azione: '', entita: '' }; };
const daEntita = e => { const { nome, icona, colore, azione, entita } = e.pulsante; return { nome: nome.slice(0, 20), icona, colore, vai: '', azione, entita }; };

/** Le scorciatoie verso pagine che non ci sono più lasciano il posto vuoto. */
function togliOrfane() {
  const c = S.cfg.casa, orfana = r => r?.vai?.startsWith('pagina:') && !S.cfg.pagine.some(p => `pagina:${p.id}` === r.vai);
  c.angoli = c.angoli.map(r => orfana(r) ? null : r);
  if (orfana(c.centro)) c.centro = 'auto';
}

function renderRapido(posto) {
  const r = rapidoCorrente(), tipo = r === 'auto' ? 'auto' : !r ? 'niente' : r.vai ? 'vai' : 'azione';
  document.querySelectorAll('#r-tipo button').forEach(b => { b.classList.toggle('on', b.dataset.v === tipo); b.hidden = b.dataset.v === 'auto' && posto !== 'centro'; });
  $('#r-nota').hidden = tipo === 'vai' || tipo === 'azione';
  $('#r-nota').textContent = tipo === 'auto' ? 'Mostra il primo scenario delle tapparelle che non è già in atto.' : 'Il posto resta vuoto sul pannello.';
  $('#r-pagina-l').hidden = tipo !== 'vai';
  $('#r-entita').hidden = $('#r-azione-l').hidden = tipo !== 'azione';
  $('#r-aspetto').hidden = tipo === 'auto' || tipo === 'niente';
  $('#r-icona').parentElement.hidden = posto === 'centro';  // il pulsante al centro ha solo il nome
  $('#r-apri').hidden = tipo !== 'vai';
  if (tipo === 'vai') { $('#r-pagina').innerHTML = destinazioni().map(d => `<option value="${esc(d.id)}">${esc(d.nome)}</option>`).join(''); $('#r-pagina').value = r.vai; }
  if (tipo === 'azione') {
    const e = S.ent.find(x => x.entita === r.entita), az = [...new Set([r.azione, ...(e?.azioni ?? [])])];
    $('#r-entita').innerHTML = `<b>${esc(e?.nome ?? r.entita)}</b><small>${esc(r.entita)}${e?.area ? ' · ' + esc(e.area) : ''} — cambia</small>`;
    $('#r-azione').innerHTML = az.map(a => `<option>${esc(a)}</option>`).join(''); $('#r-azione').value = r.azione;
    $('#r-azione-l').hidden = az.length < 2;
  }
  if (tipo === 'vai' || tipo === 'azione') {
    $('#r-nome').maxLength = posto === 'centro' ? 20 : 12;
    if (document.activeElement !== $('#r-nome')) $('#r-nome').value = r.nome;
    $('#r-icona-i').className = `mdi mdi-${r.icona}`;
    $('#r-colori').innerHTML = swatch(r.colore);
  }
}

function renderMeteo() {
  const m = S.cfg.casa.meteo;
  $('#m-attivo').checked = m.attivo; $('#m-sfondo').checked = m.sfondo;
  $('#m-sfondo-l').hidden = $('#m-fonti').hidden = !m.attivo;
  const elenco = (att, prima, list) => `<option value="">${prima}</option>` + [...list, ...(att && !list.some(e => e.entita === att) ? [{ entita: att, nome: att }] : [])]
    .map(e => `<option value="${esc(e.entita)}">${esc(e.nome)}${e.area ? ` (${esc(e.area)})` : ''}</option>`).join('');
  const sensori = icona => S.ent.filter(e => e.dominio === 'sensor' && e.proposta.icona === icona);
  const servizi = S.ent.filter(e => e.dominio === 'weather');
  for (const [id, att, prima, list] of [['entita', m.entita, servizi.length ? 'Automatico' : 'Nessun servizio meteo trovato', servizi],
    ['temperatura', m.temperatura, 'Dal servizio meteo', sensori('thermometer')], ['umidita', m.umidita, 'Dal servizio meteo', sensori('water-percent')]]) {
    $(`#m-${id}`).innerHTML = elenco(att, prima, list); $(`#m-${id}`).value = att;
  }
}

const maxPulsanti = c => (c.largo ? 4 : 2);
const swatch = (att, bianco = true) => [...new Set([...S.ov.colori, ...(bianco ? ['F1F5F9'] : []), ...(att ? [att] : [])])].map(k => `<button type="button" data-c="${k}" class="${k === att ? 'on' : ''}" style="background:#${k}" aria-label="Colore #${k}"></button>`).join('');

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
// scorrere di lato cambia pagina, nello stesso ordine del pannello
let dito = null, scorso = false;
$('#schermo').addEventListener('pointerdown', ev => { dito = { x: ev.clientX, y: ev.clientY }; scorso = false; });
window.addEventListener('pointerup', ev => {
  if (!dito) return;
  const dx = ev.clientX - dito.x, dy = ev.clientY - dito.y; dito = null;
  if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
  scorso = true; setTimeout(() => { scorso = false; }, 50);
  if (S.vista === 'riposo') return;
  const ordine = ['casa', 'clima', 'scen', 'pappa', 'cam', ...S.cfg.pagine.map((_, i) => i), 'sis'];
  const qui = S.vista === 'mie' ? S.pagina : { tapp: 'scen', menu: 'casa' }[S.vista] ?? S.vista;
  const k = Math.max(0, ordine.indexOf(qui)), v = ordine[(k + (dx < 0 ? 1 : -1) + ordine.length) % ordine.length];
  if (typeof v === 'number') { S.pagina = v; S.sel = null; S.vista = 'mie'; render(); } else apriVista(v);
});
window.addEventListener('pointercancel', () => { dito = null; });
$('#schermo').addEventListener('dragstart', ev => ev.preventDefault());
$('#schermo').addEventListener('click', ev => {
  if (scorso) return;
  const mod = ev.target.closest('[data-modifica]');
  if (mod) { const m = mod.dataset.modifica; S.sel = m === 'meteo' ? { tipo: 'meteo' } : { tipo: 'rap', id: m }; renderAnteprima(); renderEditor(); return; }
  if (ev.target.closest('#p-casa')) { apriVista('casa'); return; }
  const t = S.vista === 'mie' ? null : Quadrante.tocco(ev.target);
  if (t === 'comando') { toast('Dall\'anteprima i comandi non partono'); return; }
  if (t === 'ridisegna') { renderAnteprima(); return; }
  if (t) { apriVista(t); return; }
  const nav = ev.target.closest('[data-i]'); if (nav) { S.pagina = Number(nav.dataset.i); S.sel = null; S.vista = 'mie'; render(); return; }
  const card = ev.target.closest('.p-card'); if (card) { S.sel = { tipo: 'card', id: card.dataset.id }; renderAnteprima(); renderBarra(); renderEditor(); }
});

// ── scorciatoie e meteo di Casa ──
$('#r-tipo').addEventListener('click', ev => {
  const b = ev.target.closest('button'), r = rapidoCorrente(); if (!b) return;
  if (b.dataset.v === 'azione') { if (!r?.entita) apriEntita('rap'); return; }
  if (b.dataset.v === 'vai' && r?.vai) return;
  modifica(() => mettiRapido(b.dataset.v === 'auto' ? 'auto' : b.dataset.v === 'niente' ? null : verso('clima')));
});
$('#r-pagina').addEventListener('change', ev => modifica(() => mettiRapido(verso(ev.target.value))));
$('#r-entita').addEventListener('click', () => apriEntita('rap'));
$('#r-azione').addEventListener('change', ev => modifica(() => { rapidoCorrente().azione = ev.target.value; }));
$('#r-nome').addEventListener('input', ev => { const r = rapidoCorrente(); if (r?.colore) { r.nome = ev.target.value; renderAnteprima(); renderTesta(); } });
$('#r-icona').addEventListener('click', () => apriIcone('rap'));
$('#r-colori').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) modifica(() => { rapidoCorrente().colore = b.dataset.c; }); });
$('#r-base').addEventListener('click', () => modifica(() => { const p = postoRapido(), b = structuredClone(S.ov.casaBase); mettiRapido(p === 'centro' ? b.centro : b.angoli[Number(p)]); }));
$('#r-apri').addEventListener('click', () => {
  const v = rapidoCorrente()?.vai ?? '', i = S.cfg.pagine.findIndex(p => `pagina:${p.id}` === v);
  if (i >= 0) { S.pagina = i; S.sel = null; S.vista = 'mie'; render(); } else apriVista(v);
});
for (const id of ['attivo', 'sfondo']) $(`#m-${id}`).addEventListener('change', ev => modifica(() => { S.cfg.casa.meteo[id] = ev.target.checked; }));
for (const id of ['entita', 'temperatura', 'umidita']) $(`#m-${id}`).addEventListener('change', async ev => {
  modifica(() => { S.cfg.casa.meteo[id] = ev.target.value; });
  try { await aggiornaMeteo(); renderAnteprima(); } catch (e) { toast(e.message, true); }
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
  modifica(() => {
    S.cfg.pagine.splice(S.pagina, 1); togliOrfane(); S.pagina = Math.max(0, S.pagina - 1); S.sel = null; if (!S.cfg.pagine.length) S.vista = 'casa'; });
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
    modifica(() => { S.cfg.pagine = r.pagine; togliOrfane(); S.pagina = 0; S.sel = null; S.vista = 'mie'; });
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
const entitaScelte = () => (!['puls', 'rap'].includes(S.entScopo) ? S.ent : S.ent.filter(e => e.azioni.length).sort((a, b) => primaScenari(a) - primaScenari(b)));
function apriEntita(scopo) {
  S.entScopo = scopo; S.dominio = null;
  $('#ent-cerca').value = '';
  $('#ent-sotto').textContent = sceltaMultipla()
    ? 'Tocca tutte le entità da contare (verranno contate quelle accese o aperte), poi chiudi.'
    : scopo === 'puls' || scopo === 'rap' ? 'Scegli lo scenario, la scena, lo script o il comando da avviare.' : 'Dalle entità di Home Assistant, divise per stanza.';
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
  if (S.entScopo === 'rap') { modifica(() => { mettiRapido(daEntita(e)); S.stati[e.entita] = e.vista; }); return; }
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
  const att = S.icoScopo === 'rap' ? rapidoCorrente()?.icona : S.icoScopo === 'pagina' ? paginaCorrente()?.icona : S.icoScopo === 'ind' ? indCorrente()?.icona : S.icoScopo === 'puls' ? cardCorrente()?.pulsanti?.[S.puls]?.icona : cardCorrente()?.icona;
  const list = S.ov.icone.filter(n => !q || n.includes(q) || (PAROLE[n] ?? '').includes(q));
  $('#ico-lista').innerHTML = list.map(n => `<button type="button" data-n="${esc(n)}" class="${n === att ? 'on' : ''}" title="${esc(n)}"><i class="mdi mdi-${esc(n)}"></i><small>${esc(PAROLE[n]?.split(' ')[0] ?? n)}</small></button>`).join('')
    || '<p class="note">Nessuna icona trovata.</p>';
}
$('#ico-cerca').addEventListener('input', renderIcone);
$('#ico-lista').addEventListener('click', ev => {
  const b = ev.target.closest('button[data-n]'); if (!b) return;
  $('#dlg-icona').close();
  modifica(() => {
    if (S.icoScopo === 'rap') rapidoCorrente().icona = b.dataset.n;
    else if (S.icoScopo === 'pagina') paginaCorrente().icona = b.dataset.n;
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
