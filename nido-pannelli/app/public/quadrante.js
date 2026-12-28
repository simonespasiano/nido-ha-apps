/* Le pagine fisse del pannello, disegnate come nel firmware (components/quadrante e nido-pannello.yaml) */
const Quadrante = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BIANCO = '#F1F5F9', GRIGIO = '#D3DDF0', SCURO = '#0B1730';
  const ARANCIO = '#FB923C', TURCHESE = '#2DD4BF', GIALLO = '#FACC15', LILLA = '#C084FC', AZZURRO = '#38BDF8';
  const FONDO = { casa: '#1C2B6B', clima: '#4A2145', scen: '#0E4A5C', tapp: '#0E4A5C', pappa: '#63301C', cam: '#38276F', menu: '#1C2B6B', sis: '#27405E', riposo: '#000' };
  const PAGINE = [
    { id: 'casa', nome: 'Casa', icona: 'home' }, { id: 'clima', nome: 'Clima', icona: 'fire' }, { id: 'scen', nome: 'Scenari', icona: 'window-shutter' },
    { id: 'tapp', nome: 'Tapparella', icona: 'arrow-up-down' }, { id: 'pappa', nome: 'Pappa', icona: 'cat' }, { id: 'cam', nome: 'Camera', icona: 'camera' },
    { id: 'menu', nome: 'Menu', icona: 'circle-multiple-outline' }, { id: 'sis', nome: 'Sistema', icona: 'cog' }, { id: 'riposo', nome: 'Riposo', icona: 'weather-night' },
  ];
  const STANZE = [['sala', 'Sala'], ['letto', 'Camera'], ['cameretta', 'Cameretta'], ['bagno', 'Bagno']];
  const stato = { stanza: 0, volume: false, primo: 0 };

  // ── formati, come in nido_utils.h ──
  const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  const gradi = v => num(v) == null ? '--°' : `${num(v).toFixed(1).replace('.', ',')}°`;
  const intero = (prima, v, dopo) => `${prima}${num(v) == null ? '--' : Math.round(num(v))}${dopo}`;
  const data = v => { const d = v ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
  const due = n => String(n).padStart(2, '0');
  const hm = d => d ? `${due(d.getHours())}:${due(d.getMinutes())}` : '--:--';
  const minuti = d => d ? d.getHours() * 60 + d.getMinutes() : -1;
  const oggi = d => !!d && d.toDateString() === new Date().toDateString();
  const tra = v => {
    const d = data(v), ora = Date.now();
    if (!d || d < ora) return '';
    const m = Math.ceil((d - ora) / 60000);
    return m < 60 ? `tra ${m} min` : `${oggi(d) ? 'alle' : 'domani'} ${hm(d)}`;
  };
  const si = v => v === 'on';

  // ── pezzi del disegno ──
  const polare = (r, gradi) => { const a = gradi * Math.PI / 180; return [240 + r * Math.cos(a), 240 + r * Math.sin(a)]; };
  const oraGradi = m => m / 4 + 90;  // mezzanotte in basso, mezzogiorno in alto
  /** Arco in senso orario, dalle ore 3: raggio esterno e spessore come in LVGL. */
  function arco(r, spessore, colore, da, a, tondo = false, opacita = 1) {
    const m = r - spessore / 2, stile = `fill="none" stroke="${colore}" stroke-width="${spessore}" stroke-opacity="${opacita}"${tondo ? ' stroke-linecap="round"' : ''}`;
    if (a - da >= 360) return `<circle cx="240" cy="240" r="${m}" ${stile}/>`;
    const largo = (a - da + 360) % 360, [x1, y1] = polare(m, da), [x2, y2] = polare(m, a);
    return `<path d="M${x1} ${y1}A${m} ${m} 0 ${largo > 180 ? 1 : 0} 1 ${x2} ${y2}" ${stile}/>`;
  }
  const traccia = () => arco(209, 30, '#fff', 0, 360, false, .14);
  const lancetta = (r = 216, w = 44, c = GIALLO) => { const g = oraGradi(minuti(new Date())); return arco(r, w, c, g - 1, g + 1); };
  function punto(m, pieno, fondo) {
    if (m < 0) return '';
    const [x, y] = polare(194, oraGradi(m));
    return `<circle cx="${x}" cy="${y}" r="9" fill="${pieno ? '#F8FAFC' : fondo}" stroke="#F8FAFC" stroke-width="3"/>`;
  }
  const svg = c => `<svg class="q-svg" viewBox="0 0 480 480" aria-hidden="true">${c}</svg>`;
  const testo = (y, px, colore, t, w = 280, peso = 400) =>
    `<span class="q-t" style="top:${y}px;left:${240 - w / 2}px;width:${w}px;font-size:${px}px;font-weight:${peso};color:${colore}">${esc(t)}</span>`;
  const ora = (y, t) => testo(y, 82, BIANCO, t, 280, 500);
  const POS = { TL: [8, 8], TR: [384, 8], BL: [8, 384], BR: [384, 384] };
  /** Comando d'angolo: `vai` apre una pagina, senza `vai` è un comando (che qui non parte). */
  function angolo(pos, icona, nome, { vai, colore, acceso, inchiostro, modo } = {}) {
    const [x, y] = POS[pos], pieno = colore && (acceso ?? true);
    const dati = vai ? `data-vai="${vai}"` : modo != null ? `data-modo="${modo}"` : 'data-cmd';
    return `<button type="button" class="q-ang" ${dati} style="left:${x}px;top:${y}px;${pieno ? `background:${colore};color:${SCURO}` : `color:${inchiostro ?? BIANCO}`}"><i class="mdi mdi-${icona}"></i><b>${esc(nome)}</b></button>`;
  }
  const casaBR = () => angolo('BR', 'home', 'Casa', { vai: 'casa' });
  const tondo = (x, y, icona, dati, nome) => `<button type="button" class="p-tondo" ${dati} aria-label="${nome}" style="left:${x}px;top:${y}px"><i class="mdi mdi-${icona}"></i></button>`;
  /** Manopola da 270 gradi, frazione da 0 a 1; il pomello c'è solo su quelle che si trascinano. */
  function manopola(f, colore, pomello) {
    const g = 135 + 270 * Math.max(0, Math.min(1, f)), [x, y] = polare(172, g);
    return arco(187, 30, '#fff', 135, 405, true, .14) + (f > 0 ? arco(187, 30, colore, 135, Math.max(g, 135.1), true) : '')
      + (pomello ? `<circle cx="${x}" cy="${y}" r="15" fill="${BIANCO}"/>` : '');
  }
  /** Oblò della tapparella: cielo, telo a stecche fino alla posizione, bordo turchese. */
  function oblo(raggio, pos) {
    const d = raggio * 2, x = 240 - raggio, h = (d - 6) * (100 - Math.max(0, Math.min(100, num(pos) ?? 0))) / 100, passo = raggio > 120 ? 25 : 18;
    let stecche = '';
    for (let y = passo - 3; y < h; y += passo) stecche += `<rect x="${x}" y="${x + y}" width="${d}" height="${Math.min(3, h - y)}" fill="#304668"/>`;
    return `<clipPath id="q-o"><circle cx="240" cy="240" r="${raggio}"/></clipPath><g clip-path="url(#q-o)"><rect x="${x}" y="${x}" width="${d}" height="${d}" fill="#2183BD"/>
      <rect x="${x}" y="${x}" width="${d}" height="${h}" fill="#46618A"/>${stecche}<rect x="${x}" y="${x + h}" width="${d}" height="6" fill="${TURCHESE}"/></g>`;
  }
  /** Cerchi disposti attorno al centro: scenari e menu. */
  function cerchi(voci) {
    const n = voci.length;
    return voci.map((v, k) => {
      const a = n <= 2 ? 180 + k * 180 : -90 + k * 360 / n, [x, y] = polare(172, a);
      const lunga = v.nome.split(' ').some(w => w.length > 9);
      return `<button type="button" class="p-voce${lunga ? ' lunga' : ''}${v.icona ? '' : ' solo'}" ${v.dati}
        style="background:${v.colore ?? 'rgba(255,255,255,.14)'};color:${v.colore ? SCURO : '#F8FAFC'};left:${Math.round(x) - 56}px;top:${Math.round(y) - 56}px">${v.icona ? `<i class="mdi mdi-${esc(v.icona)}"></i>` : ''}<span>${esc(v.nome)}</span></button>`;
    }).join('');
  }
  const scenari = d => (d.scenari ?? '').split(';').map(v => v.split('|')).filter(v => v.length === 3 && v[0]).map(([id, nome, on]) => ({ id, nome, attivo: on === '1' }));
  const avviso = d => si(d.pappa_problema) || si(d.pappa_esaurimento) || si(d.pappa_manutenzione);
  const scaldaCasa = d => STANZE.some(([k]) => si(d[`scalda_${k}`]));

  // ── pagine ──
  const disegna = {
    casa(d) {
      const adesso = new Date(), m = minuti(adesso), alba = minuti(data(d.alba)), tram = minuti(data(d.tramonto));
      const q = Math.floor(m / 15) * 15, ultimo = data(d.pappa_ultimo);
      const evento = () => {
        if (si(d.pappa_problema)) return 'Problema mangiatoia';
        if (si(d.pappa_esaurimento)) return 'Crocchette quasi finite';
        if (si(d.pappa_manutenzione)) return 'Pulisci la mangiatoia';
        const p = tra(d.pappa_prossimo), t = tra(d.tapp_prossimo);
        if (t && (!p || data(d.tapp_prossimo) < data(d.pappa_prossimo))) return `Tapparella ${t}`;
        return p ? `Pappa ${p}` : 'Tutto in ordine';
      };
      const preferito = scenari(d).find(s => !s.attivo);
      return svg(traccia() + (alba >= 0 && tram > alba ? arco(209, 30, '#3B82F6', oraGradi(alba), oraGradi(tram)) : '')
          + (scaldaCasa(d) ? arco(171, 7, ARANCIO, oraGradi(q), oraGradi(Math.max(m, q + 4)), true) : '')
          + (oggi(ultimo) ? punto(minuti(ultimo), true) : '') + punto(minuti(data(d.pappa_prossimo)), false, FONDO.casa) + lancetta())
        + testo(124, 18, GRIGIO, `${adesso.toLocaleDateString('it-IT', { weekday: 'long' })} ${adesso.getDate()}`) + ora(150, hm(adesso))
        + testo(260, 18, avviso(d) ? '#FDE047' : '#fff', evento())
        + '<button type="button" class="q-centro" data-vai="menu" aria-label="Apri il menu"></button>'
        + (preferito ? `<button type="button" class="q-pill" data-cmd style="left:145px;top:306px;width:190px;background:${TURCHESE};font-size:22px;font-weight:500"><span>${esc(preferito.nome)}</span></button>` : '')
        + angolo('TL', 'fire', 'Clima', { vai: 'clima', colore: ARANCIO }) + angolo('TR', 'window-shutter', 'Scenari', { vai: 'scen', colore: TURCHESE })
        + angolo('BL', 'cat', 'Pappa', { vai: 'pappa', colore: avviso(d) ? '#F87171' : GIALLO }) + angolo('BR', 'camera', 'Camera', { vai: 'cam', colore: LILLA });
    },
    clima(d) {
      const [k, nome] = STANZE[stato.stanza], sp = num(d[`sp_${k}`]), t = num(d[`t_${k}`]), scalda = si(d[`scalda_${k}`]);
      const f = v => (Math.max(15, Math.min(25, v)) - 15) / 10, g = t == null ? 0 : 135 + 270 * f(t);
      return svg(manopola(sp == null ? 0 : f(sp), scalda ? ARANCIO : AZZURRO, true) + (t == null ? '' : arco(194, 44, '#F8FAFC', g - 1, g + 1)))
        + testo(14, 14, GRIGIO, `Cucina ${gradi(d.t_cucina)}`, 200) + testo(122, 22, GRIGIO, nome, 280, 500) + ora(150, gradi(t))
        + testo(256, 18, scalda ? '#FDE047' : '#fff', `${scalda ? 'scalda fino a' : 'impostata a'} ${gradi(sp)}`)
        + testo(288, 14, GRIGIO, intero('Umidità ', d[`h_${k}`], '%')) + testo(312, 14, GRIGIO, `Impianto ${d.impianto ?? '--'}`, 240)
        + STANZE.map(([s, n], i) => `<button type="button" class="q-stanza${i % 2 ? ' dx' : ''}" data-stanza="${i}" style="${i % 2 ? 'right' : 'left'}:0;top:${i < 2 ? 0 : 408}px;color:${i === stato.stanza ? BIANCO : '#B9C6E0'}"><small>${n}</small><b>${gradi(d[`t_${s}`])}</b></button>`).join('')
        + tondo(130, 386, 'minus', 'data-cmd', 'Abbassa') + tondo(206, 400, 'home', 'data-vai="casa"', 'Casa') + tondo(282, 386, 'plus', 'data-cmd', 'Alza');
    },
    scen(d) {
      const tutti = scenari(d);
      if (stato.primo >= tutti.length) stato.primo = 0;
      const voci = (tutti.length <= 6 ? tutti : tutti.slice(stato.primo, stato.primo + 5)).map(s => ({ nome: s.nome, colore: s.attivo ? TURCHESE : null, dati: 'data-cmd' }));
      if (tutti.length > 6) voci.push({ nome: 'Altri', dati: 'data-altri' });
      const muove = ['opening', 'closing'].includes(d.tapp_stato);
      return svg(oblo(98, d.tapp_pos)) + testo(210, 30, BIANCO, intero('', d.tapp_pos, '%'), 150, 500) + testo(250, 14, BIANCO, muove ? 'ferma' : 'a mano', 120)
        + `<button type="button" class="q-centro" ${muove ? 'data-cmd' : 'data-vai="tapp"'} style="left:142px;top:142px;width:196px;height:196px" aria-label="Regola a mano"></button>`
        + cerchi(voci) + (voci.length ? '' : `<span class="q-t q-vuoto">Crea gli scenari nell'app NIDO Tapparelle</span>`)
        + angolo('TL', 'autorenew', 'Auto', { colore: TURCHESE, acceso: si(d.tapp_auto) }) + angolo('TR', 'white-balance-sunny', 'Sole', { colore: TURCHESE, acceso: si(d.tapp_sole) })
        + angolo('BL', 'window-shutter', 'A mano', { vai: 'tapp' }) + casaBR();
    },
    tapp(d) {
      const nomi = { open: 'Aperta', closed: 'Chiusa', opening: 'Si apre…', closing: 'Si chiude…' };
      return svg(oblo(184, d.tapp_pos)) + ora(176, intero('', d.tapp_pos, '%'))
        + testo(278, 22, BIANCO, si(d.tapp_pausa) ? 'In pausa manuale' : nomi[d.tapp_stato] ?? 'Non disponibile', 280, 500)
        + testo(312, 14, BIANCO, `${d.tapp_modalita ?? ''}  ·  ${hm(data(d.tapp_prossimo))}`)
        + angolo('TL', 'arrow-up', 'Apri') + angolo('TR', 'stop', 'Stop') + angolo('BL', 'arrow-down', 'Chiudi') + angolo('BR', 'arrow-left', 'Scenari', { vai: 'scen' });
    },
    pappa(d) {
      const nota = si(d.pappa_problema) ? 'Problema alla mangiatoia' : si(d.pappa_esaurimento) ? 'Crocchette quasi finite' : si(d.pappa_manutenzione) ? 'Manutenzione da fare'
        : `${intero('', d.pappa_oggi, ' g oggi')}  ·  ${intero('restano ', d.pappa_rimaste, ' g')}`;
      return svg(manopola((num(d.pappa_serbatoio) ?? 0) / 100, GIALLO, false)) + testo(118, 18, GRIGIO, 'Prossimo pasto') + ora(142, hm(data(d.pappa_prossimo)))
        + testo(246, 18, BIANCO, `Ultimo ${hm(data(d.pappa_ultimo))}${intero('  ·  ', d.pappa_pasti, ' oggi')}`) + testo(274, 14, avviso(d) ? GIALLO : GRIGIO, nota, 290)
        + `<button type="button" class="q-pill" data-cmd style="left:140px;top:306px;width:200px;background:${GIALLO}"><span>Dai da mangiare</span></button>`
        + testo(410, 14, GRIGIO, intero('Serbatoio ', d.pappa_serbatoio, '%'), 200)
        + angolo('TL', 'cookie', 'Spuntino') + angolo('TR', 'skip-next', 'Salta') + angolo('BL', 'calendar-clock', 'Orari', { colore: GIALLO, acceso: si(d.pappa_orari) }) + casaBR();
    },
    cam(d) {
      const u = data(d.cam_ultimo);
      return svg(traccia() + (oggi(u) ? punto(minuti(u), true) : '') + lancetta()) + testo(122, 18, GRIGIO, 'Movimenti oggi') + ora(146, intero('', d.cam_movimenti, ''))
        + testo(256, 18, '#fff', `Ultimo ${u ? `${due(u.getDate())}/${due(u.getMonth() + 1)} ${hm(u)}` : '--'}`)
        + testo(290, 14, GRIGIO, `Registra: ${d.cam_registra ?? '--'}`) + testo(312, 14, GRIGIO, `Notifiche: ${d.cam_notifica ?? '--'}`, 250)
        + angolo('TL', 'camera', 'Foto') + angolo('TR', 'video', '30 s') + angolo('BL', 'bell', 'Attiva', { colore: LILLA, acceso: si(d.cam_attiva) }) + casaBR();
    },
    menu(d, pagine) {
      const b = num(d.bat), w = num(d.wifi), c = b == null || d.bat_presente === 'off' ? null : Math.round(b / 10);
      const batteria = c == null ? '' : `${Math.round(b)}% <i class="mdi mdi-battery${c <= 0 ? '-outline' : c >= 10 ? '' : `-${c * 10}`}"${b < 20 && !si(d.usb) ? ` style="color:${GIALLO}"` : ''}></i>`;
      const wifi = w == null ? 'off' : `strength-${w > -55 ? 4 : w > -65 ? 3 : w > -75 ? 2 : 1}`;
      return cerchi([...pagine.map((p, i) => ({ nome: p.nome, icona: p.icona, colore: `#${esc(p.colore)}`, dati: `data-i="${i}"` })),
        { nome: 'Sistema', icona: 'cog', colore: '#94A3B8', dati: 'data-vai="sis"' }])
        + `<div class="p-stato">${batteria}${si(d.usb) ? '<i class="mdi mdi-power-plug"></i>' : ''}<i class="mdi mdi-wifi-${wifi}"></i></div>`
        + tondo(206, 220, 'home', 'data-vai="casa"', 'Casa');
    },
    sis(d) {
      const v = stato.volume ? (num(d.volume) == null ? null : num(d.volume) * 100) : num(d.luminosita), s = num(d.acceso_da);
      const m = s == null ? 0 : Math.floor(s / 60), h = Math.floor(m / 60), g = Math.floor(h / 24);
      return svg(manopola(v == null ? 0 : (v - 5) / 95, AZZURRO, true)) + testo(122, 22, GRIGIO, stato.volume ? 'Volume' : 'Luminosità', 280, 500) + ora(150, intero('', v, '%'))
        + testo(262, 22, BIANCO, d.bat_presente === 'off' ? 'USB' : intero('', d.bat, '%'), 280, 500) + testo(292, 14, GRIGIO, d.bat_stato ?? '--')
        + testo(314, 14, GRIGIO, `Acceso da ${s == null ? '--' : g ? `${g} g ${h % 24} h` : h ? `${h} h ${m % 60} min` : `${m} min`}`)
        + angolo('TL', 'brightness-7', 'Luce', { colore: AZZURRO, acceso: !stato.volume, modo: 0 }) + angolo('TR', 'volume-high', 'Volume', { colore: AZZURRO, acceso: stato.volume, modo: 1 })
        + angolo('BL', 'cog', 'Altro') + casaBR();
    },
    riposo(d) {
      return svg(arco(208, 3, '#24324F', 0, 360) + lancetta(220, 28, '#7DD3FC')) + testo(164, 112, '#DCE7F5', hm(new Date()), 400, 500)
        + testo(300, 30, GRIGIO, gradi(d.t_sala), 280, 500) + '<button type="button" class="q-centro" data-vai="casa" style="inset:0;width:auto;height:auto" aria-label="Torna a Casa"></button>';
    },
  };

  return {
    PAGINE, FONDO,
    html: (vista, dati, pagine) => disegna[vista](dati, pagine),
    /** Gestisce un tocco: la pagina da aprire, 'ridisegna', 'comando' oppure null. */
    tocco(el) {
      const b = el.closest('[data-vai],[data-stanza],[data-modo],[data-altri],[data-cmd]');
      if (!b) return null;
      if (b.dataset.vai) return b.dataset.vai;
      if (b.dataset.stanza) stato.stanza = Number(b.dataset.stanza);
      else if (b.dataset.modo) stato.volume = b.dataset.modo === '1';
      else if ('altri' in b.dataset) stato.primo += 5;
      else return 'comando';
      return 'ridisegna';
    },
  };
})();
