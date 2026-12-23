/**
 * Familienbüro Pro: Schriftart, Größe, Fett und Kursiv gescannter Zeilen (Klaus 22.12.2026, für 0.1.19).
 *
 * Geschätzt wird im gemeinsamen Textkern aus Workflow PDF Pro (`workflow-pdf/native/textkern/`, byte-gleich, nie hier nachbauen);
 * hier steht nur der Anschluss: Der Textkern braucht eine PDF, darum kommt das Seitenbild in eine einseitige PDF, die nur im
 * Speicher lebt und nie abgelegt oder weitergegeben wird. Fehlt der Textkern oder scheitert er, bleibt die Zeile, wie die
 * Texterkennung sie liefert -- das Lesen selbst hängt nie daran.
 */
import type { Stueck } from './modell';

/** Antwort von `schriftErkennen` (SCHNITTSTELLE.md des Textkerns); `null` = lässt sich nicht sagen. */
export interface Stil {
  familie: 'sans' | 'serif' | 'mono' | 'calibri';
  fett: boolean;
  kursiv: boolean;
  /** Schriftgröße in PDF-Punkt. */
  groesse: number;
}
/** Wort in Prozent der Seite: Text, links, oben, Breite, Höhe. */
export type Wort = [string, number, number, number, number];
interface KernZeile {
  text: string;
  art: string;
  lage: { x: number; y: number; b: number; h: number };
}
interface Auftrag {
  bytes: Uint8Array;
  seite: number;
  woerter: Wort[];
  gelesen: true;
}
interface Textkern {
  zeilen(o: Auftrag): Promise<{ zeilen: KernZeile[] }>;
  schriftErkennen(o: Auftrag & { zeile: KernZeile; zeilen: KernZeile[] }, umgebung: unknown): Promise<Stil | null>;
}
interface PdfSeite {
  drawImage(bild: unknown, lage: { x: number; y: number; width: number; height: number }): void;
}
interface PdfLib {
  PDFDocument: {
    create(): Promise<{
      embedJpg(b: Uint8Array): Promise<unknown>;
      addPage(groesse: [number, number]): PdfSeite;
      save(): Promise<Uint8Array>;
    }>;
  };
}
interface KernFenster {
  PDFLib?: PdfLib;
  WFPTextAendern?: Textkern;
  WFPTextUmgebung?: { browser(o: { schriften: string }): unknown };
}

const SKRIPTE = ['text-kern.js', 'text-bild.js', 'text-aendern.js', 'text-umgebung.js'];

function skript(src: string): Promise<void> {
  return new Promise((ok, nein) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => ok();
    s.onerror = () => {
      s.remove();
      nein(new Error('lädt nicht: ' + src));
    };
    document.head.appendChild(s);
  });
}

interface Bereit {
  pdf: PdfLib;
  kern: Textkern;
  umgebung: unknown;
}
let bereit: Promise<Bereit> | null = null;
function laden(): Promise<Bereit> {
  bereit ??= (async () => {
    const { appRoot } = await import('../offline-worker-control');
    const klon = new URL('workflow-pdf/', new URL(appRoot().replace(/\/?$/, '/'), location.href)).href;
    const w = window as unknown as KernFenster;
    if (!w.PDFLib) await skript(klon + 'vendor/pdf-lib.min.js');
    for (const n of SKRIPTE) await skript(`${klon}native/textkern/${n}`);
    if (!w.PDFLib || !w.WFPTextAendern?.schriftErkennen || !w.WFPTextUmgebung) throw new Error('Textkern fehlt');
    return {
      pdf: w.PDFLib,
      kern: w.WFPTextAendern,
      umgebung: w.WFPTextUmgebung.browser({ schriften: klon + 'native/textkern/schriften/' }),
    };
  })();
  bereit.catch(() => (bereit = null));
  return bereit;
}

/** Die Stücke einer Seite (PDF-Punkte) als Wörter in Prozent der Seite. */
export function woerterAus(stuecke: readonly Stueck[], breite: number, hoehe: number): Wort[] {
  return stuecke.map((s) => [
    s.text,
    (s.x / breite) * 100,
    (s.oben / hoehe) * 100,
    (s.breite / breite) * 100,
    (s.groesse / hoehe) * 100,
  ]);
}

/** Die Zeile des Textkerns, in deren Kasten die Mitte des Stücks liegt. */
export function zeileZu(s: Stueck, zeilen: readonly KernZeile[], breite: number, hoehe: number): KernZeile | undefined {
  const x = ((s.x + s.breite / 2) / breite) * 100;
  const y = ((s.oben + s.groesse / 2) / hoehe) * 100;
  return zeilen.find((z) => {
    const l = z.lage;
    return x >= l.x && x <= l.x + l.b && y >= l.y && y <= l.y + l.h;
  });
}

/** Den geschätzten Stil in ein Stück übernehmen; eine Größe weit weg von der gelesenen gilt als verschätzt. */
export function stilUebernehmen(s: Stueck, stil: Stil | null): void {
  if (!stil) return;
  const verhaeltnis = stil.groesse / s.groesse;
  if (!(verhaeltnis > 0.6 && verhaeltnis < 1.5)) return;
  // Die Grundlinie bleibt, wo sie ist: `oben` ist Grundlinie − 0,8 Größen.
  s.oben += (s.groesse - stil.groesse) * 0.8;
  s.groesse = stil.groesse;
  s.schrift = stil.familie;
  s.fett = stil.fett;
  s.kursiv = stil.kursiv;
}

/** Schrift, Größe, Fett und Kursiv der gelesenen Stücke bestimmen; `leinwand` zeigt die Seite noch mit ihrer Schrift. */
export async function schriftenBestimmen(
  leinwand: HTMLCanvasElement,
  massstab: number,
  stuecke: Stueck[],
): Promise<void> {
  if (stuecke.length === 0) return;
  try {
    const { pdf, kern, umgebung } = await laden();
    const breite = leinwand.width / massstab;
    const hoehe = leinwand.height / massstab;
    const blob = await new Promise<Blob | null>((ok) => leinwand.toBlob(ok, 'image/jpeg', 0.92));
    if (!blob) return;
    const dok = await pdf.PDFDocument.create();
    const bild = await dok.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    dok.addPage([breite, hoehe]).drawImage(bild, { x: 0, y: 0, width: breite, height: hoehe });
    const auftrag: Auftrag = {
      bytes: await dok.save(),
      seite: 0,
      woerter: woerterAus(stuecke, breite, hoehe),
      gelesen: true,
    };
    const { zeilen } = await kern.zeilen(auftrag);
    const stile = new Map<KernZeile, Stil | null>();
    // Erst alle zuordnen, dann ändern: das Übernehmen verschiebt die Stücke.
    const paare = stuecke.map((s) => [s, zeileZu(s, zeilen, breite, hoehe)] as const);
    for (const [s, zeile] of paare) {
      if (!zeile) continue;
      if (!stile.has(zeile))
        stile.set(zeile, await kern.schriftErkennen({ ...auftrag, zeile, zeilen }, umgebung).catch(() => null));
      stilUebernehmen(s, stile.get(zeile) ?? null);
    }
  } catch (fehler) {
    console.warn('Schriften der gelesenen Zeilen', fehler);
  }
}
