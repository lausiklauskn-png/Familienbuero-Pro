/**
 * Familienbüro Pro: Ein Arbeitsplatz, zwei Fragen (Klaus 03.12.2026). Steuerung für die Seite (sprache.html, Karte „Arbeitsplatz
 * und Backup“) und das Speichern (save-target.ts): Android-App über das Plugin, Web-App und Windows über die Ordnerwahl des Browsers.
 *
 * - Arbeitsplatz: Speicher wählen → `…/Family_Projekt_de/Familienbuero/` (bzw. im gefundenen Pro-Tresor). In der Android-App wird erst
 *   umgestellt, wenn alles vom früheren Ort (Dokumente/Familienbuero, früherer Arbeitsplatz) kopiert und geprüft ist; der frühere Ort bleibt.
 * - Backup: Speicher wählen → `Familienbuero-Backup/`; „Jetzt sichern“ und in der Android-App einmal am Tag nach dem Speichern.
 * - Einlesen: Backup → Arbeitsplatz, ergänzt nur (Kennung = Inhalt, SHA-256), nichts doppelt, nichts überschrieben.
 */
import { ZULETZT_SCHLUESSEL, abgleichen, backupFaellig, type Ergebnis, type Ort } from './abgleich';
import { dokumenteOrt, plugin, pluginOrt, zuBase64, type Gewaehlt } from './android';
import {
  arbeitsplatzWaehlen,
  backupWaehlen,
  erlaubt,
  gemerkt,
  ordnerOrt,
  ordnerWahlMoeglich,
  type OrdnerGriff,
} from './web';

export type Art = 'android' | 'web' | 'keins';
export interface Stand {
  art: Art;
  arbeit: { anzeige: string; aktiv: boolean; erreichbar: boolean } | null;
  backup: { anzeige: string; erreichbar: boolean } | null;
  /** Android: Arbeitsplatz und Backup auf demselben Datenträger (ruhiger Hinweis). */
  gleicherDatentraeger: boolean;
  /** Android: Dateien am früheren Ort, solange nicht umgezogen ist. */
  altDateien: number;
  zuletzt: number | null;
}

export function art(scope: object = globalThis): Art {
  if (plugin(scope)) return 'android';
  if ((scope as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) return 'keins';
  return ordnerWahlMoeglich(scope) ? 'web' : 'keins';
}

export function zuletzt(): number | null {
  try {
    const n = Number(localStorage.getItem(ZULETZT_SCHLUESSEL));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}
function zuletztSetzen(): void {
  try {
    localStorage.setItem(ZULETZT_SCHLUESSEL, String(Date.now()));
  } catch {
    /* ohne Speicher sichert die App beim nächsten Mal wieder */
  }
}

export async function stand(scope: object = globalThis): Promise<Stand> {
  const a = art(scope);
  const s: Stand = {
    art: a,
    arbeit: null,
    backup: null,
    gleicherDatentraeger: false,
    altDateien: 0,
    zuletzt: zuletzt(),
  };
  if (a === 'android') {
    const z = await plugin(scope)!.zustand();
    if (z.arbeit) s.arbeit = { anzeige: z.arbeit.anzeige, aktiv: !!z.arbeit.aktiv, erreichbar: z.arbeit.erreichbar };
    if (z.backup) s.backup = { anzeige: z.backup.anzeige, erreichbar: z.backup.erreichbar };
    s.gleicherDatentraeger =
      !!z.arbeit && !!z.backup && !!z.arbeit.datentraeger && z.arbeit.datentraeger === z.backup.datentraeger;
    if (!s.arbeit?.aktiv)
      s.altDateien =
        (
          await dokumenteOrt(scope)
            ?.liste()
            .catch(() => [])
        )?.length ?? 0;
  } else if (a === 'web') {
    const ar = await gemerkt('arbeit');
    const b = await gemerkt('backup');
    if (ar) s.arbeit = { anzeige: ar.anzeige, aktiv: true, erreichbar: true };
    if (b) s.backup = { anzeige: b.anzeige, erreichbar: true };
  }
  return s;
}

/** Ergebnis eines Umzugs: aktiv = ab jetzt wird im Arbeitsplatz gespeichert. */
export interface Umzug extends Ergebnis {
  aktiv: boolean;
}
const leer = (): Ergebnis => ({ neu: 0, schon: 0, umbenannt: 0, fehler: [] });
const plus = (a: Ergebnis, b: Ergebnis): Ergebnis => ({
  neu: a.neu + b.neu,
  schon: a.schon + b.schon,
  umbenannt: a.umbenannt + b.umbenannt,
  fehler: [...a.fehler, ...b.fehler],
});

/**
 * Android: alles vom früheren Ort in den Arbeitsplatz kopieren, jede Datei prüfen und erst dann umstellen. Mit einem Fehler bleibt
 * der Arbeitsplatz aus (gespeichert wird weiter am früheren Ort) und der Hinweis „In den Tresor umziehen“ steht weiter da.
 */
export async function umziehen(scope: object = globalThis): Promise<Umzug> {
  const p = plugin(scope);
  if (!p) throw new Error('FB_ORT');
  const z = await p.zustand();
  if (!z.arbeit) throw new Error('FB_KEIN_ARBEITSPLATZ');
  const ziel = pluginOrt(p, 'arbeit');
  let e = leer();
  if (z.vorher) e = plus(e, await abgleichen(pluginOrt(p, 'vorher'), ziel));
  const alt = dokumenteOrt(scope);
  if (alt) e = plus(e, await abgleichen(alt, ziel));
  if (e.fehler.length) return { ...e, aktiv: false };
  await p.aktivieren();
  return { ...e, aktiv: true };
}

/** „Wo arbeitest du?“ Android: wählen, dann umziehen. Web: wählen (es gibt keinen früheren Ort). */
export async function arbeitsplatzEinrichten(scope: object = globalThis): Promise<{ anzeige: string; umzug?: Umzug }> {
  const p = plugin(scope);
  if (p) {
    const g: Gewaehlt = await p.waehlen({ zweck: 'arbeit' });
    return { anzeige: g.anzeige, umzug: await umziehen(scope) };
  }
  return { anzeige: (await arbeitsplatzWaehlen(scope)).anzeige };
}

/** „Wohin sicherst du?“ Antwort mit gleicherDatentraeger (nur Android messbar). */
export async function backupEinrichten(
  scope: object = globalThis,
): Promise<{ anzeige: string; gleicherDatentraeger: boolean }> {
  const p = plugin(scope);
  if (p) {
    const g = await p.waehlen({ zweck: 'backup' });
    return { anzeige: g.anzeige, gleicherDatentraeger: g.gleicherDatentraeger };
  }
  return { anzeige: (await backupWaehlen(scope)).anzeige, gleicherDatentraeger: false };
}

async function webOrt(wer: 'arbeit' | 'backup'): Promise<Ort> {
  const g = await gemerkt(wer);
  if (!g || !(await erlaubt(g.griff))) throw new Error('FB_NICHT_ERREICHBAR');
  return ordnerOrt(g.griff);
}
async function orte(scope: object): Promise<{ arbeit: Ort; backup: Ort }> {
  const p = plugin(scope);
  if (p) return { arbeit: pluginOrt(p, 'arbeit'), backup: pluginOrt(p, 'backup') };
  return { arbeit: await webOrt('arbeit'), backup: await webOrt('backup') };
}

/** Arbeitsplatz → Backup (ergänzt nur). */
export async function sichern(scope: object = globalThis): Promise<Ergebnis> {
  const o = await orte(scope);
  const e = await abgleichen(o.arbeit, o.backup);
  if (!e.fehler.length) zuletztSetzen();
  return e;
}

/** Backup → Arbeitsplatz (ergänzt nur; dieselbe Datei aus mehreren Geräten wird ein Eintrag). */
export async function einlesen(scope: object = globalThis): Promise<Ergebnis> {
  const o = await orte(scope);
  return abgleichen(o.backup, o.arbeit);
}

let autoLaeuft = false;
/** Android: höchstens einmal am Tag, nur wenn der Backup-Datenträger erreichbar ist; still, ohne Rückfrage. */
export async function autoBackup(scope: object = globalThis): Promise<boolean> {
  const p = plugin(scope);
  if (!p || autoLaeuft || !backupFaellig(zuletzt())) return false;
  autoLaeuft = true;
  try {
    const z = await p.zustand();
    if (!z.arbeit?.aktiv || !z.arbeit.erreichbar || !z.backup?.erreichbar) return false;
    const e = await abgleichen(pluginOrt(p, 'arbeit'), pluginOrt(p, 'backup'));
    if (e.fehler.length) return false;
    zuletztSetzen();
    return true;
  } catch {
    return false; // Datenträger steckt nicht: beim nächsten Speichern wieder
  } finally {
    autoLaeuft = false;
  }
}

/**
 * Android: ein Dokument im Arbeitsplatz speichern (an seinem Platz, gleicher Name überschreibt wie bisher in Dokumente/Familienbuero).
 * Gibt den angezeigten Ort zurück oder null (kein aktiver Arbeitsplatz, Datenträger fehlt) – dann speichert save-target wie bisher.
 */
export async function inArbeitsplatzSpeichern(
  name: string,
  bytes: Uint8Array,
  scope: object = globalThis,
): Promise<string | null> {
  const p = plugin(scope);
  if (!p) return null;
  try {
    const z = await p.zustand();
    if (!z.arbeit?.aktiv || !z.arbeit.erreichbar) return null;
    await p.schreiben({ ort: 'arbeit', name, daten: zuBase64(bytes), ueberschreiben: true });
    void autoBackup(scope);
    return `${z.arbeit.anzeige}/${name}`;
  } catch {
    return null;
  }
}

/** Web-App: das „Speichern unter“-Fenster öffnet im Arbeitsplatz, wenn einer gewählt ist. */
export async function webStartOrdner(): Promise<OrdnerGriff | null> {
  try {
    return (await gemerkt('arbeit'))?.griff ?? null;
  } catch {
    return null;
  }
}
