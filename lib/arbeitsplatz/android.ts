/**
 * Familienbüro Pro: Brücke zum Plugin „FbArbeitsplatz“ der Android-App (handy/vorlagen/ArbeitsplatzPlugin.java.vorlage) und der
 * frühere Ordner Dokumente/Familienbuero (Capacitor-Dateisystem, nur lesen). Ein Arbeitsplatz, Klaus 03.12.2026.
 */
import { sha256, type Datei, type Ort } from './abgleich';

/** Bis 0.1.7 speicherte die Android-App nach Dokumente/Familienbuero (save-target.ts, ANDROID_SAVE_FOLDER). */
const ALT = 'Familienbuero';

export type OrtName = 'arbeit' | 'backup' | 'vorher';

export interface OrtStand {
  anzeige: string;
  ort: string;
  datentraeger: string;
  erreichbar: boolean;
  aktiv?: boolean;
}
export interface Zustand {
  arbeit: OrtStand | null;
  backup: OrtStand | null;
  vorher: boolean;
}
export interface Gewaehlt {
  anzeige: string;
  ort: string;
  datentraeger: string;
  gleicherDatentraeger: boolean;
}

interface Plugin {
  zustand(): Promise<Zustand>;
  waehlen(o: { zweck: 'arbeit' | 'backup' }): Promise<Gewaehlt>;
  aktivieren(): Promise<{ aktiv: boolean }>;
  liste(o: { ort: OrtName }): Promise<{ dateien: Datei[] }>;
  lesen(o: { ort: OrtName; name: string }): Promise<{ daten: string }>;
  schreiben(o: {
    ort: OrtName;
    name: string;
    daten: string;
    ueberschreiben: boolean;
  }): Promise<{ name: string; sha256: string }>;
}
interface Dateisystem {
  readdir(o: {
    path: string;
    directory: string;
  }): Promise<{ files: Array<string | { name: string; type?: string; size?: number }> }>;
  readFile(o: { path: string; directory: string }): Promise<{ data: string | Blob }>;
}
type Cap = { isNativePlatform?: () => boolean; Plugins?: { FbArbeitsplatz?: Plugin; Filesystem?: Dateisystem } };

const cap = (scope: object): Cap | undefined => (scope as { Capacitor?: Cap }).Capacitor;

/** Das Plugin, nur in der Android-App; sonst null (Browser, Windows). */
export function plugin(scope: object = globalThis): Plugin | null {
  const c = cap(scope);
  return c?.isNativePlatform?.() && c.Plugins?.FbArbeitsplatz ? c.Plugins.FbArbeitsplatz : null;
}

export function zuBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function ausBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Ein Ort des Plugins als `Ort` für den Abgleich. */
export function pluginOrt(p: Plugin, ort: OrtName): Ort {
  return {
    liste: async () => (await p.liste({ ort })).dateien,
    lesen: async (name) => ausBase64((await p.lesen({ ort, name })).daten),
    schreiben: async (name, bytes, ueberschreiben) => {
      const r = await p.schreiben({ ort, name, daten: zuBase64(bytes), ueberschreiben });
      return { sha256: r.sha256 };
    },
  };
}

/** Der frühere Ort Dokumente/Familienbuero (bis 0.1.7 speicherte die App dorthin). Nur lesen; er bleibt, bis der Nutzer ihn löscht. */
export function dokumenteOrt(scope: object = globalThis): Ort | null {
  const fs = cap(scope)?.Plugins?.Filesystem;
  if (!cap(scope)?.isNativePlatform?.() || !fs) return null;
  const lesen = async (name: string): Promise<Uint8Array> => {
    const r = await fs.readFile({ path: `${ALT}/${name}`, directory: 'DOCUMENTS' });
    return typeof r.data === 'string' ? ausBase64(r.data) : new Uint8Array(await r.data.arrayBuffer());
  };
  return {
    liste: async () => {
      let files: Array<string | { name: string; type?: string }>;
      try {
        files = (await fs.readdir({ path: ALT, directory: 'DOCUMENTS' })).files;
      } catch {
        return []; // den Ordner gab es nie
      }
      const aus: Datei[] = [];
      for (const f of files) {
        const name = typeof f === 'string' ? f : f.name;
        if ((typeof f !== 'string' && f.type === 'directory') || name.startsWith('.')) continue;
        aus.push({ name, sha256: await sha256(await lesen(name)) });
      }
      return aus;
    },
    lesen,
    schreiben: async () => {
      throw new Error('FB_ORT');
    },
  };
}
