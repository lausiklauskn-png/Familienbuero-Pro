/**
 * Familienbüro Pro: Arbeitsplatz und Backup in der Web-App (und unter Windows, WebView2) über die Ordnerwahl des Browsers
 * (File System Access, nur Chromium). Ein Arbeitsplatz, Klaus 03.12.2026. Der Nutzer wählt den Speicher; die App findet den
 * Pro-Tresor am Inhalt bzw. legt `Family_Projekt_de/Familienbuero/` an, das Backup in `Familienbuero-Backup/`.
 * Die Ordner-Griffe liegen in einer eigenen kleinen Datenbank; die Erlaubnis fragt der Browser nach einem Neustart neu.
 */
import {
  ARBEIT,
  BACKUP,
  TRESOR_KOPF,
  backupErlaubt,
  sha256,
  tresorRegel,
  type Datei,
  type Kind,
  type Ort,
} from './abgleich';

interface Schreiber {
  write(d: BufferSource | Blob): Promise<void>;
  close(): Promise<void>;
}
export interface DateiGriff {
  kind: 'file';
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<Schreiber>;
}
export interface OrdnerGriff {
  kind: 'directory';
  name: string;
  values(): AsyncIterable<DateiGriff | OrdnerGriff>;
  getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<OrdnerGriff>;
  getFileHandle(name: string, o?: { create?: boolean }): Promise<DateiGriff>;
  queryPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(o: { mode: 'readwrite' }): Promise<PermissionState>;
}
type Wahl = (o: { id?: string; mode?: 'readwrite' }) => Promise<OrdnerGriff>;

export function ordnerWahlMoeglich(scope: object = globalThis): boolean {
  return typeof (scope as { showDirectoryPicker?: Wahl }).showDirectoryPicker === 'function';
}

async function kinder(o: OrdnerGriff): Promise<Kind[]> {
  const aus: Kind[] = [];
  for await (const k of o.values()) {
    if (k.kind === 'directory') {
      let tresor = false;
      try {
        await k.getFileHandle(TRESOR_KOPF);
        tresor = true;
      } catch {
        /* kein Tresor */
      }
      aus.push({ name: k.name, ordner: true, tresor });
    } else aus.push({ name: k.name, ordner: false });
  }
  return aus;
}

export async function erlaubt(o: OrdnerGriff): Promise<boolean> {
  if (!o.queryPermission && !o.requestPermission) return true;
  try {
    if ((await o.queryPermission?.({ mode: 'readwrite' })) === 'granted') return true;
    return (await o.requestPermission?.({ mode: 'readwrite' })) === 'granted';
  } catch {
    return false;
  }
}

/** Ein Ordner des Browsers als `Ort` (nur Dateien direkt darin). */
export function ordnerOrt(o: OrdnerGriff): Ort {
  const lesen = async (name: string): Promise<Uint8Array> =>
    new Uint8Array(await (await (await o.getFileHandle(name)).getFile()).arrayBuffer());
  return {
    liste: async () => {
      const aus: Datei[] = [];
      for await (const k of o.values()) {
        if (k.kind !== 'file' || k.name.startsWith('.')) continue;
        const f = await k.getFile();
        aus.push({ name: k.name, groesse: f.size, sha256: await sha256(new Uint8Array(await f.arrayBuffer())) });
      }
      return aus;
    },
    lesen,
    schreiben: async (name, bytes, ueberschreiben) => {
      if (/[\\/:*?"<>|]/.test(name) || !name || name === '.' || name === '..') throw new Error('FB_NAME');
      let da = true;
      try {
        await o.getFileHandle(name);
      } catch {
        da = false;
      }
      if (da && !ueberschreiben) throw new Error('FB_DATEI_DA');
      const w = await (await o.getFileHandle(name, { create: true })).createWritable();
      await w.write(bytes as BufferSource);
      await w.close();
      return { sha256: await sha256(await lesen(name)) };
    },
  };
}

// ---------- gemerkte Griffe (eigene Datenbank, nicht die des Verlaufs) ----------

const DB = 'FamilienbueroArbeitsplatz';
const STORE = 'orte';
export interface Gemerkt {
  griff: OrdnerGriff;
  anzeige: string;
}

function db(): Promise<IDBDatabase | null> {
  return new Promise((ok) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ok(null);
    } catch {
      ok(null);
    }
  });
}
export async function gemerkt(wer: 'arbeit' | 'backup'): Promise<Gemerkt | null> {
  const d = await db();
  if (!d) return null;
  return new Promise((ok) => {
    const r = d.transaction(STORE, 'readonly').objectStore(STORE).get(wer);
    r.onsuccess = () => ok((r.result as Gemerkt | undefined) ?? null);
    r.onerror = () => ok(null);
  });
}
async function merken(wer: 'arbeit' | 'backup', g: Gemerkt): Promise<void> {
  const d = await db();
  if (!d) return;
  await new Promise<void>((ok) => {
    const t = d.transaction(STORE, 'readwrite');
    t.objectStore(STORE).put(g, wer);
    t.oncomplete = () => ok();
    t.onerror = () => ok();
  });
}

/** Fehler mit Kennung, die die Seite in einen Satz übersetzt. */
export class Abgewiesen extends Error {}

/** „Wo arbeitest du?“ – Speicher wählen, Tresor finden oder Family_Projekt_de anlegen, darin Familienbuero/. */
export async function arbeitsplatzWaehlen(scope: object = globalThis): Promise<Gemerkt> {
  const wahl = (scope as { showDirectoryPicker: Wahl }).showDirectoryPicker;
  const o = await wahl({ id: 'fb-arbeitsplatz', mode: 'readwrite' });
  const r = tresorRegel(o.name, await kinder(o));
  if (r.art === 'unterordner') throw new Abgewiesen('FB_SPEICHER_WAEHLEN');
  if (r.art === 'mehrere') throw new Abgewiesen('FB_TRESOR_MEHRERE');
  const basis = r.pfad ? await o.getDirectoryHandle(r.pfad, { create: true }) : o;
  const griff = await basis.getDirectoryHandle(ARBEIT, { create: true });
  const g = { griff, anzeige: `${o.name}${r.pfad ? `/${r.pfad}` : ''}/${ARBEIT}` };
  await merken('arbeit', g);
  return g;
}

/** „Wohin sicherst du?“ – Speicher wählen, darin Familienbuero-Backup/ (nie im Tresor). */
export async function backupWaehlen(scope: object = globalThis): Promise<Gemerkt> {
  const wahl = (scope as { showDirectoryPicker: Wahl }).showDirectoryPicker;
  const o = await wahl({ id: 'fb-backup', mode: 'readwrite' });
  if (!backupErlaubt(o.name, await kinder(o))) throw new Abgewiesen('FB_BACKUP_IM_TRESOR');
  const griff = o.name === BACKUP ? o : await o.getDirectoryHandle(BACKUP, { create: true });
  const g = { griff, anzeige: o.name === BACKUP ? o.name : `${o.name}/${BACKUP}` };
  await merken('backup', g);
  return g;
}
