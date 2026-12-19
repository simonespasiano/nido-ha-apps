/**
 * Firmware dei pannelli: scarica da GitHub i file del progetto nido-pannello e li copia
 * nella cartella di ESPHome di Home Assistant, così da ESPHome basta premere Installa.
 * Copia solo i file del progetto (yaml, nido_utils.h, components/, sounds/, icone.json):
 * secrets.yaml e gli altri dispositivi ESPHome non vengono mai toccati.
 */
import { gunzipSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join, normalize, sep } from 'node:path';

export interface FirmwareOpzioni { token: string; repo: string; ramo: string; cartella: string; dati: string }

interface Versione { sha: string; messaggio: string; data: string; scaricato: string; file: string[] }
export interface Commit { sha: string; messaggio: string; data: string }

/** I file del repository che servono a ESPHome. */
const DA_COPIARE = (p: string) =>
  p === 'nido-pannello.yaml' || p === 'nido_utils.h' || p === 'icone.json' || p.startsWith('components/') || p.startsWith('sounds/');

export class Firmware {
  private cache: { quando: number; commit: Commit } | null = null;
  private occupato = false;

  constructor(private o: FirmwareOpzioni, private log: (m: string) => void) {}

  private get fileVersione() { return join(this.o.dati, 'firmware.json'); }

  installato(): Versione | null {
    try { return JSON.parse(readFileSync(this.fileVersione, 'utf8')); } catch { return null; }
  }

  private async gh(path: string, accept = 'application/vnd.github+json'): Promise<Response> {
    const r = await fetch(`https://api.github.com/repos/${this.o.repo}${path}`, {
      headers: { Accept: accept, Authorization: `Bearer ${this.o.token}`, 'User-Agent': 'nido-pannelli', 'X-GitHub-Api-Version': '2022-11-28' },
      signal: AbortSignal.timeout(60_000),
    });
    if (r.status === 401) throw new Error('Il token GitHub non è valido o è scaduto');
    if (r.status === 404) throw new Error(`Repository ${this.o.repo} o ramo ${this.o.ramo} non trovato (il token può leggerlo?)`);
    if (!r.ok) throw new Error(`GitHub ha risposto ${r.status}`);
    return r;
  }

  async ultimo(forza = false): Promise<Commit> {
    if (!forza && this.cache && Date.now() - this.cache.quando < 60_000) return this.cache.commit;
    const j: any = await (await this.gh(`/commits/${encodeURIComponent(this.o.ramo)}`)).json();
    const commit = { sha: String(j.sha), messaggio: String(j.commit?.message ?? '').split('\n')[0], data: String(j.commit?.committer?.date ?? '') };
    this.cache = { quando: Date.now(), commit };
    return commit;
  }

  async stato(forza = false) {
    const base = { repo: this.o.repo, ramo: this.o.ramo, cartella: this.o.cartella, installato: this.installato() };
    if (!this.o.token) return { ...base, configurato: false, cartellaTrovata: existsSync(this.o.cartella) };
    try {
      const ultimo = await this.ultimo(forza);
      return { ...base, configurato: true, cartellaTrovata: existsSync(this.o.cartella), ultimo, aggiornato: base.installato?.sha === ultimo.sha };
    } catch (e) {
      return { ...base, configurato: true, cartellaTrovata: existsSync(this.o.cartella), errore: e instanceof Error ? e.message : String(e) };
    }
  }

  /** Scarica l'ultima versione e la copia nella cartella di ESPHome. */
  async scarica() {
    if (!this.o.token) throw new Error('Manca il token GitHub nella configurazione dell\'app');
    if (!existsSync(this.o.cartella)) throw new Error(`Cartella di ESPHome non trovata (${this.o.cartella}): ESPHome è installato?`);
    if (this.occupato) throw new Error('Scaricamento già in corso');
    this.occupato = true;
    try {
      const commit = await this.ultimo(true);
      const tgz = Buffer.from(await (await this.gh(`/tarball/${commit.sha}`, 'application/vnd.github+json')).arrayBuffer());
      const file = leggiTar(gunzipSync(tgz)).filter(f => DA_COPIARE(f.percorso));
      if (!file.some(f => f.percorso === 'nido-pannello.yaml')) throw new Error('Nel repository manca nido-pannello.yaml');

      const precedente = this.installato();
      const copia = join(this.o.dati, 'copia-precedente');
      rmSync(copia, { recursive: true, force: true });
      const nuovi = new Set(file.map(f => f.percorso));
      // Copia di sicurezza dei file che verranno sostituiti o tolti
      for (const p of new Set([...nuovi, ...(precedente?.file ?? [])])) {
        const dove = sicuro(this.o.cartella, p);
        if (existsSync(dove) && statSync(dove).isFile()) {
          const dst = join(copia, p);
          mkdirSync(dirname(dst), { recursive: true });
          copyFileSync(dove, dst);
        }
      }
      for (const f of file) {
        const dove = sicuro(this.o.cartella, f.percorso);
        mkdirSync(dirname(dove), { recursive: true });
        writeFileSync(dove, f.dati);
      }
      // File scaricati la volta scorsa che nel repository non ci sono più
      let tolti = 0;
      for (const p of precedente?.file ?? []) {
        if (nuovi.has(p)) continue;
        rmSync(sicuro(this.o.cartella, p), { force: true });
        tolti++;
      }
      pulisciCartelleVuote(join(this.o.cartella, 'components'));

      const v: Versione = { ...commit, scaricato: new Date().toISOString(), file: [...nuovi].sort() };
      writeFileSync(this.fileVersione, JSON.stringify(v, null, 2));
      this.log(`Firmware ${commit.sha.slice(0, 7)} copiato in ${this.o.cartella}: ${file.length} file${tolti ? `, ${tolti} tolti` : ''}`);
      return { ok: true, commit, file: file.length, tolti };
    } finally {
      this.occupato = false;
    }
  }
}

/** Percorso dentro la cartella di ESPHome, senza poterne uscire. */
function sicuro(base: string, rel: string) {
  const p = normalize(join(base, rel));
  if (!p.startsWith(normalize(base) + sep)) throw new Error(`Percorso non valido: ${rel}`);
  return p;
}

function pulisciCartelleVuote(dir: string) {
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) pulisciCartelleVuote(join(dir, e.name));
  if (readdirSync(dir).length === 0) rmSync(dir, { recursive: true, force: true });
}

/** Lettore tar minimo (ustar + intestazioni pax/GNU per i nomi lunghi). Toglie la prima cartella dell'archivio di GitHub. */
export function leggiTar(buf: Buffer): { percorso: string; dati: Buffer }[] {
  const out: { percorso: string; dati: Buffer }[] = [];
  const str = (a: number, b: number) => buf.subarray(a, b).toString('utf8').replace(/\0.*$/s, '');
  let off = 0;
  let nomeLungo: string | null = null;
  while (off + 512 <= buf.length) {
    if (buf[off] === 0) break; // blocchi vuoti finali
    const nome = str(off, off + 100);
    const dim = parseInt(str(off + 124, off + 136).trim() || '0', 8);
    const tipo = String.fromCharCode(buf[off + 156] || 48);
    const prefisso = str(off + 345, off + 500);
    const inizio = off + 512;
    const dati = buf.subarray(inizio, inizio + dim);
    off = inizio + Math.ceil(dim / 512) * 512;
    if (tipo === 'x') { // pax: può contenere path=
      const m = /\d+ path=([^\n]*)\n/.exec(dati.toString('utf8'));
      if (m) nomeLungo = m[1];
      continue;
    }
    if (tipo === 'L') { nomeLungo = dati.toString('utf8').replace(/\0.*$/s, ''); continue; }
    if (tipo === 'g') continue;
    const completo = nomeLungo ?? (prefisso ? `${prefisso}/${nome}` : nome);
    nomeLungo = null;
    if (tipo !== '0' && tipo !== '\0' && tipo !== '7') continue; // solo file normali
    const percorso = completo.split('/').slice(1).join('/');
    if (!percorso || percorso.split('/').some(x => x === '..' || x === '')) continue;
    out.push({ percorso, dati: Buffer.from(dati) });
  }
  return out;
}
