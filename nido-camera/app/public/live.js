/*
 * Diretta: apre il video e lo tiene aperto.
 * Il lettore di go2rtc, quando il server risponde con un errore, resta fermo senza riprovare; e non si accorge
 * se l'immagine si congela. Qui ogni tentativo è sorvegliato: se non parte o si blocca se ne fa subito un altro,
 * e intanto (dopo qualche tentativo andato male) si mostrano le foto della camera.
 */
import { VideoRTC } from './video-rtc.js';

const FIRST_FRAME_MS = 15_000;   // con HomeKit il primo fotogramma può richiedere diversi secondi
const FROZEN_MS = 7_000;         // immagine ferma: go2rtc stesso rinuncia dopo 5 s senza pacchetti
const RETRY_MS = [1000, 2000, 4000, 6000, 10_000, 20_000, 30_000];
const PHOTOS_AFTER = 2;          // tentativi falliti prima di passare alle foto
const PHOTO_EVERY_MS = 2_000;

class NidoVideo extends VideoRTC {
  constructor() { super(); this.mode = 'mse,mp4'; this.visibilityCheck = false; this.onfail = null; }
  oninit() { super.oninit(); this.video.muted = !this.media.includes('audio'); }
  onopen() {
    const modes = super.onopen();
    this.onmessage.nido = msg => { if (msg.type === 'error') this.onfail?.(String(msg.value)); };
    return modes;
  }
  // il nuovo tentativo lo decide LivePlayer: qui niente riconnessione automatica
  onclose() {
    if (this.wsState === WebSocket.CLOSED) return false;
    this.wsState = WebSocket.CLOSED; this.ws = null;
    this.onfail?.('collegamento interrotto');
    return false;
  }
  // si chiude subito: aspettando, la camera resterebbe occupata dalla sessione vecchia
  disconnectedCallback() { if (this.video) this.ondisconnect(); }
}
customElements.define('nido-video', NidoVideo);

export class LivePlayer {
  /** @param on.state(testo|null) messaggio da mostrare; on.report(dati) esito da annotare; on.audioLost() audio non disponibile */
  constructor(box, { url, photoUrl, audio, on }) {
    Object.assign(this, { box, url, photoUrl, audio, on });
    this.closed = false; this.el = null; this.fails = 0; this.attempt = 0; this.begun = Date.now(); this.photos = false;
    this.open();
  }

  open() {
    if (this.closed) return;
    this.attempt++;
    const el = document.createElement('nido-video');
    el.media = this.audio ? 'video,audio' : 'video';
    el.onfail = why => { if (this.el === el) this.fail(why); };
    el.classList.add('waiting');
    this.el = el; this.playing = false; this.lastTime = 0;
    this.lastMove = Date.now();
    this.box.appendChild(el);
    el.src = this.url;
    clearInterval(this.watch);
    this.watch = setInterval(() => this.check(), 500);
    if (!this.photos) this.on.state(this.attempt === 1 ? 'Collegamento alla camera…' : 'Riprovo il collegamento…');
  }

  check() {
    const v = this.el?.video;
    if (!v) return;
    // in modalità mp4 (browser senza MSE) le immagini arrivano come poster
    const now = Date.now(), poster = v.poster;
    const moved = v.currentTime !== this.lastTime || (poster && poster !== this.lastPoster);
    if (moved) { this.lastTime = v.currentTime; this.lastPoster = poster; this.lastMove = now; }
    // fermo ma con l'immagine pronta: il telefono (es. risparmio energetico) vuole un tocco su play
    if (!this.playing && ((v.readyState >= 2 && (v.currentTime > 0 || v.paused)) || poster)) return this.started();
    if (this.playing && v.paused) { this.lastMove = now; return; } // pausa voluta dai controlli
    if (now - this.lastMove > (this.playing ? FROZEN_MS : FIRST_FRAME_MS)) this.fail(this.playing ? 'immagine bloccata' : 'nessuna immagine dalla camera');
  }

  started() {
    this.playing = true;
    this.lastMove = this.playingSince = Date.now();
    this.stopPhotos();
    this.el.classList.remove('waiting');
    this.on.state(null);
    this.on.report({ ok: true, ms: Date.now() - this.begun, attempt: this.attempt });
    if (this.audio && this.el.mseCodecs && !/mp4a|opus|flac/.test(this.el.mseCodecs)) this.on.audioLost();
  }

  fail(why) {
    if (this.closed) return;
    // un video che ha funzionato a lungo riparte da zero con i tentativi
    if (this.playing && Date.now() - this.playingSince > 30_000) this.fails = 0;
    if (this.playing) { this.begun = Date.now(); }
    const wait = RETRY_MS[Math.min(this.fails, RETRY_MS.length - 1)];
    this.fails++;
    this.on.report({ ok: false, attempt: this.attempt, error: why });
    this.drop();
    // con l'audio non parte: il video conta di più
    if (this.audio && this.fails === 2) { this.audio = false; this.on.audioLost(); }
    if (this.fails >= PHOTOS_AFTER) this.startPhotos();
    if (!this.photos) this.on.state('Riprovo il collegamento…');
    this.retry = setTimeout(() => this.open(), wait);
  }

  drop() {
    clearInterval(this.watch); clearTimeout(this.retry);
    const el = this.el; this.el = null; this.playing = false;
    if (el) { el.onfail = null; el.remove(); }
  }

  startPhotos() {
    if (this.photos) return;
    this.photos = true;
    this.on.state('Collegamento alla camera…');
    const img = this.img = new Image();
    img.alt = 'Foto dalla camera'; img.className = 'photos';
    const next = () => { this.photoTimer = setTimeout(load, PHOTO_EVERY_MS); };
    const load = () => { img.src = `${this.photoUrl}?t=${Date.now()}`; };
    img.onload = () => { if (!this.photos) return; if (!img.isConnected) this.box.appendChild(img); this.on.state('Video non disponibile: foto ogni pochi secondi, intanto riprovo.', true); next(); };
    img.onerror = () => { if (!this.photos) return; img.remove(); this.on.state('La camera non risponde. Continuo a riprovare: se dura, controlla che sia accesa e in rete.'); next(); };
    load();
  }
  stopPhotos() { if (!this.photos) return; this.photos = false; clearTimeout(this.photoTimer); this.img.onload = this.img.onerror = null; this.img.remove(); this.img = null; }

  close() { this.closed = true; this.drop(); this.stopPhotos(); }
}
