/**
 * Familienbüro Pro: Ein Arbeitsplatz, zwei Fragen (Klaus 03.12.2026, Plan Privat-Brain-Pro
 * docs/PLAN_2026-12-03_EIN-ARBEITSPLATZ-ZWEI-FRAGEN.md).
 *
 * Regel: ein Gerät, ein Arbeitsplatz; jede Kopie auf einem anderen Datenträger; von Gerät zu Gerät über das Backup.
 * Hier steht, was überall gleich ist (Android-App, Web-App, Windows): die festen Namen, die Tresor-Regel für den Browser
 * und der Abgleich zweier Orte. Der Abgleich ergänzt nur: die feste Kennung einer Datei ist ihr Inhalt (SHA-256). Ist derselbe
 * Inhalt am Ziel schon da – unter welchem Namen auch immer –, wird nichts geschrieben; ein belegter Name mit anderem Inhalt
 * bekommt „ (2)“. Nie wird eine Datei am Ziel überschrieben oder gelöscht. Jede geschriebene Datei wird zurückgelesen und geprüft.
 */

/** Gemeinsamer Pro-Tresor (Klaus' Tablet: SD-Karte/Family_Projekt_de). */
export const FAMILY = 'Family_Projekt_de';
/** Eigener Unterordner des Familienbüros im Tresor; nur das Familienbüro schreibt hinein. */
export const ARBEIT = 'Familienbuero';
/** Fester Backup-Ordner auf dem anderen Datenträger. */
export const BACKUP = 'Familienbuero-Backup';
/** Kopf eines verschlüsselten Pro-Tresors (Tresor-Paket, TresorOrdner.KOPF): daran wird er erkannt, nie am Namen. */
export const TRESOR_KOPF = 'tresorordner.json';

export interface Datei {
  name: string;
  sha256: string;
  groesse?: number;
}

/** Ein Ort mit Dateien (Arbeitsplatz, Backup, früherer Ordner). Unterordner zählen nicht. */
export interface Ort {
  liste(): Promise<Datei[]>;
  lesen(name: string): Promise<Uint8Array>;
  /** Mit ueberschreiben=false nie über eine vorhandene Datei. Antwort: SHA-256 des zurückgelesenen Inhalts. */
  schreiben(name: string, bytes: Uint8Array, ueberschreiben: boolean): Promise<{ sha256: string }>;
}

export interface Ergebnis {
  /** neu geschrieben und geprüft */
  neu: number;
  /** Inhalt war am Ziel schon da */
  schon: number;
  /** davon unter einem freien Namen, weil der Name mit anderem Inhalt belegt war */
  umbenannt: number;
  /** Namen, die nicht geprüft angekommen sind */
  fehler: string[];
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** „Brief.docx“ → „Brief (2).docx“, „Brief (3).docx“ …; belegt in Kleinbuchstaben (SD-Karten unterscheiden die Schreibung nicht). */
export function freierName(name: string, belegt: Set<string>): string {
  const punkt = name.lastIndexOf('.');
  const stamm = punkt > 0 ? name.slice(0, punkt) : name;
  const endung = punkt > 0 ? name.slice(punkt) : '';
  for (let n = 2; ; n++) {
    const kandidat = `${stamm} (${n})${endung}`;
    if (!belegt.has(kandidat.toLowerCase())) return kandidat;
  }
}

export interface Schritt {
  name: string;
  ziel: string;
  sha256: string;
}

/** Was ein Abgleich schreiben würde (rein, ohne Dateien): je neuer Inhalt genau ein Schritt. */
export function abgleichPlan(quelle: Datei[], ziel: Datei[]): { schritte: Schritt[]; schon: number } {
  const bekannt = new Set(ziel.map((d) => d.sha256));
  const belegt = new Set(ziel.map((d) => d.name.toLowerCase()));
  const schritte: Schritt[] = [];
  let schon = 0;
  for (const q of [...quelle].sort((a, b) => a.name.localeCompare(b.name))) {
    if (bekannt.has(q.sha256)) {
      schon++;
      continue;
    }
    const zielName = belegt.has(q.name.toLowerCase()) ? freierName(q.name, belegt) : q.name;
    schritte.push({ name: q.name, ziel: zielName, sha256: q.sha256 });
    bekannt.add(q.sha256);
    belegt.add(zielName.toLowerCase());
  }
  return { schritte, schon };
}

/** Kopiert, was am Ziel fehlt, und prüft jede Datei (Quelle beim Lesen, Ziel nach dem Schreiben). */
export async function abgleichen(
  von: Ort,
  nach: Ort,
  fortschritt?: (fertig: number, alle: number) => void,
): Promise<Ergebnis> {
  const { schritte, schon } = abgleichPlan(await von.liste(), await nach.liste());
  const e: Ergebnis = { neu: 0, schon, umbenannt: 0, fehler: [] };
  for (const [i, s] of schritte.entries()) {
    fortschritt?.(i, schritte.length);
    try {
      const bytes = await von.lesen(s.name);
      if ((await sha256(bytes)) !== s.sha256) throw new Error('FB_QUELLE_GEAENDERT');
      const { sha256: zurueck } = await nach.schreiben(s.ziel, bytes, false);
      if (zurueck !== s.sha256) throw new Error('FB_PRUEFUNG');
      e.neu++;
      if (s.ziel !== s.name) e.umbenannt++;
    } catch {
      e.fehler.push(s.name);
    }
  }
  fortschritt?.(schritte.length, schritte.length);
  return e;
}

/** Fächer und Verwaltung eines Pro-Tresors (Tresor-Paket Fach.ALLE, TresorOrdner.VERWALTUNG): wer so einen Ordner wählt, ist schon drin. */
const TRESOR_INNEN = [
  'Tresorordner',
  'Private Brain',
  'Workflow PDF Pro',
  'BookLedgerPro',
  'Eingang-BookLedgerPro',
  'Eingang-WorkflowPDF',
  'Private Brain V3',
  'Familienakte',
  'Eingang-Familienakte',
  'Eingang-Private-Brain',
  'Eingang-Private-Akte',
  'Maske-Profile',
].map((n) => n.toLowerCase());

export interface Kind {
  name: string;
  ordner: boolean;
  /** nur bei Ordnern: liegt darin tresorordner.json? */
  tresor?: boolean;
}

export type TresorArt = 'tresor' | 'family' | 'unterordner' | 'mehrere';

/**
 * Wo entsteht der Arbeitsplatz im gewählten Speicher? Dieselbe Regel wie Hauptordner.suchen im Tresor-Paket (am Inhalt, nicht am
 * Namen), ergänzt um den festen Namen: ohne Tresor gilt bzw. entsteht `Family_Projekt_de`. pfad = Tresor relativ zum gewählten Ordner.
 */
export function tresorRegel(name: string, kinder: Kind[]): { art: TresorArt; pfad: string } {
  if (kinder.some((k) => !k.ordner && k.name === TRESOR_KOPF)) return { art: 'tresor', pfad: '' };
  const n = name.trim().toLowerCase();
  if (TRESOR_INNEN.includes(n) || n === ARBEIT.toLowerCase() || n === BACKUP.toLowerCase())
    return { art: 'unterordner', pfad: '' };
  if (
    kinder.some(
      (k) =>
        !k.ordner && (/^(kennwort-|ersatz-|fach-)[A-Za-z0-9-]+\.json$/.test(k.name) || k.name.endsWith('.tresor.json')),
    )
  )
    return { art: 'unterordner', pfad: '' };
  const treffer = kinder.filter((k) => k.ordner && k.tresor);
  if (treffer.length === 1) return { art: 'tresor', pfad: treffer[0]!.name };
  if (treffer.length > 1) return { art: 'mehrere', pfad: '' };
  if (name === FAMILY) return { art: 'family', pfad: '' };
  return { art: 'family', pfad: FAMILY };
}

/** Darf hier das Backup entstehen? Nie im Tresor oder im Arbeitsplatz. */
export function backupErlaubt(name: string, kinder: Kind[]): boolean {
  const r = tresorRegel(name, kinder);
  if (r.art === 'unterordner' || (r.art === 'tresor' && r.pfad === '')) return false;
  return name !== FAMILY && name !== ARBEIT;
}

/** Ein Tag zwischen zwei Auto-Backups (Plan: höchstens einmal am Tag, wenn der Datenträger steckt). */
export const AUTO_ABSTAND_MS = 24 * 60 * 60 * 1000;
export const ZULETZT_SCHLUESSEL = 'fb-backup-zuletzt';

export function backupFaellig(zuletzt: number | null, jetzt = Date.now()): boolean {
  return !zuletzt || jetzt - zuletzt >= AUTO_ABSTAND_MS;
}
