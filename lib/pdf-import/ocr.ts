import { getLanguage } from '@ranuts/shared/i18n';
import { textBreite, type Stueck } from './modell';

/**
 * Familienbüro Pro: Texterkennung (OCR) für gescannte PDF-Seiten beim Import ins Schreib- und Folienprogramm
 * (Klaus 18.12.2026: ein Knopf „OCR“ oben, grün = an, rot = aus, ab Werk an; nur die genaue Erkennung).
 *
 * Gelesen wird mit dem Lesekern, der schon im Klon von Workflow PDF liegt (`workflow-pdf/assets/lesekern/`:
 * „Seiten putzen“ + PaddleOCR, alles auf dem Gerät, ohne Netz) -- der Klon bleibt byte-gleich, hier wird er nur
 * benutzt. Das Ergebnis geht als „Stücke“ in denselben Weg wie die Textschicht einer PDF mit eingebautem Text
 * (`lesen.ts`): jede Zeile wird ein Textrahmen an ihrer Stelle, die Schrift im Seitenbild dahinter übermalt.
 * Die gescannte Seite wirkt danach wie eine PDF, die ihre Textschicht schon mitbrachte. Das Original bleibt unverändert.
 */

/** Gemerkt je Gerät; ab Werk an (Klaus 18.12.2026). */
export const OCR_SCHLUESSEL = 'fb-ocr';

export function ocrAn(win: Window = window): boolean {
  try {
    return win.localStorage.getItem(OCR_SCHLUESSEL) !== 'aus';
  } catch {
    return true;
  }
}

export function ocrSetzen(an: boolean, win: Window = window): void {
  try {
    win.localStorage.setItem(OCR_SCHLUESSEL, an ? 'an' : 'aus');
  } catch {
    // Ohne Speicher gilt die Wahl bis zum Schließen nicht weiter -- ab Werk bleibt an.
  }
}

/** Weniger Zeichen in der Textschicht = gescannte Seite (wie die Scan-Suche in Workflow PDF). */
export const OCR_LEER = 20;

export function seiteOhneText(stuecke: readonly Stueck[]): boolean {
  let zeichen = 0;
  for (const s of stuecke) zeichen += s.text.trim().length;
  return zeichen < OCR_LEER;
}

export interface OcrKasten {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface OcrWort {
  text: string;
  confidence?: number;
  bbox: OcrKasten;
}
export interface OcrZeile {
  text: string;
  bbox: OcrKasten;
  words?: OcrWort[];
}
/** Das Ergebnis des Lesekerns in der Form von Tesseract.js (`data`). */
export interface OcrErgebnis {
  /** Um so viel Grad lag die Seite schief; die Kästen gelten für die geradegezogene Seite (siehe `geradeZiehen`). */
  winkel?: number;
  blocks?: { paragraphs?: { lines?: OcrZeile[] }[] }[];
}

/**
 * Erkannte Zeilen (Bildpunkte der Leinwand, `massstab` Bildpunkte je PDF-Punkt) → Stücke in PDF-Punkten.
 *
 * Gemessen am Lesekern (PaddleOCR, Schrift 24/44/70 px): die Oberkante des Zeilenkastens liegt 0,77–0,83
 * Schriftgrößen über der Grundlinie -- `oben` (Grundlinie − 0,8 Größen, wie die Textschicht in lesen.ts) ist also die
 * Oberkante. Die Höhe des Kastens hängt an den Unterlängen (g, Komma): ohne sie 0,85–0,96 Größen, mit ihnen mehr.
 * Darum kommt die Größe aus Höhe UND Breite: höchstens 1,1 × Höhe, und nicht breiter, als die Zeile im Scan ist
 * (Breite der Zeile ÷ Breite des Textes in der Ersatzschrift); nie unter drei Viertel des Werts aus der Höhe.
 * Die Wortkästen sind ungenau (aus dem Zeitschritt der Zeichen, am Rand zu knapp); genau ist der Kasten der ganzen
 * Zeile. Darum wird je Zeile EIN Stück gebaut (der ganze Text, Lage und Breite der Zeile) -- nur eine große Lücke
 * (Spalte, Tabelle) trennt sie in mehrere Stücke, deren
 * innere Ränder aus den Wörtern kommen. So übermalt der Hintergrund jede Zeile ganz, und es bleiben keine Reste der
 * gescannten Schrift neben dem neuen Text.
 */
export function stueckeAusOcr(daten: OcrErgebnis, massstab: number): Stueck[] {
  const stuecke: Stueck[] = [];
  const m = massstab > 0 ? massstab : 1;
  for (const block of daten.blocks ?? [])
    for (const absatz of block.paragraphs ?? [])
      for (const zeile of absatz.lines ?? []) {
        const hoehe = (zeile.bbox.y1 - zeile.bbox.y0) / m;
        if (!(hoehe > 0)) continue;
        const ausHoehe = Math.max(4, hoehe * 1.1);
        const oben = zeile.bbox.y0 / m;
        const woerter = (zeile.words ?? []).filter((w) => w.text.trim() !== '').sort((a, b) => a.bbox.x0 - b.bbox.x0);
        // Gruppen: Wörter ohne große Lücke dazwischen.
        const gruppen: OcrWort[][] = [];
        for (const w of woerter) {
          const letzte = gruppen[gruppen.length - 1];
          const vor = letzte?.[letzte.length - 1];
          if (vor && (w.bbox.x0 - vor.bbox.x1) / m <= ausHoehe * 1.2) letzte.push(w);
          else gruppen.push([w]);
        }
        const rand = ausHoehe * 0.25 * m;
        const teile = gruppen.length
          ? gruppen.map((g, i) => ({
              text: g.map((w) => w.text.trim()).join(' '),
              x0: i === 0 ? zeile.bbox.x0 : g[0].bbox.x0 - rand,
              x1: i === gruppen.length - 1 ? zeile.bbox.x1 : g[g.length - 1].bbox.x1 + rand,
            }))
          : [{ text: zeile.text.trim(), x0: zeile.bbox.x0, x1: zeile.bbox.x1 }];
        // Größe aus der Breite: am längsten Stück der Zeile gemessen.
        const laengstes = teile.reduce((a, b) => (b.x1 - b.x0 > a.x1 - a.x0 ? b : a));
        const jePunkt = textBreite(laengstes.text, 'sans', 1);
        const ausBreite = jePunkt > 0 ? (laengstes.x1 - laengstes.x0) / m / jePunkt : ausHoehe;
        const groesse = Math.min(ausHoehe, Math.max(ausHoehe * 0.75, ausBreite * 1.02));
        for (const t of teile) {
          if (!t.text) continue;
          stuecke.push({
            text: t.text,
            x: t.x0 / m,
            oben,
            breite: Math.max(1, (t.x1 - t.x0) / m),
            groesse,
            schrift: 'sans',
          });
        }
      }
  return stuecke;
}

interface SeitePutzen {
  putzenImHintergrund: (
    quelle: HTMLCanvasElement,
    opt?: object,
  ) => Promise<{ leinwand: HTMLCanvasElement; winkel: number; gedreht: boolean }>;
  freigeben: (leinwand: HTMLCanvasElement, quelle?: HTMLCanvasElement) => void;
}
interface PaddleLeser {
  lesen: (quelle: HTMLCanvasElement, opt?: { frist?: number }) => Promise<{ data: OcrErgebnis }>;
}
interface LesekernFenster {
  WFPSeitePutzen?: SeitePutzen;
  WFPPaddleLeser?: PaddleLeser;
  /** Nur für Proben: ein gestellter Leser statt PaddleOCR. */
  __fbOcrLeser?: (leinwand: HTMLCanvasElement) => Promise<OcrErgebnis>;
}

/** Der Lesekern liegt im Klon von Workflow PDF; die Adresse relativ zur Wurzel der App. */
export function lesekernOrdner(wurzel: string): string {
  return wurzel.replace(/\/?$/, '/') + 'workflow-pdf/assets/lesekern/';
}

function skriptLaden(src: string): Promise<void> {
  return new Promise((ok, nein) => {
    const vorhanden = document.querySelector(`script[data-fb-lesekern="${src}"]`);
    if (vorhanden) {
      ok();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.dataset.fbLesekern = src;
    s.onload = () => ok();
    s.onerror = () => nein(new Error('Lesekern lädt nicht: ' + src));
    document.head.appendChild(s);
  });
}

let geladen: Promise<void> | null = null;
async function lesekern(): Promise<Required<Pick<LesekernFenster, 'WFPSeitePutzen' | 'WFPPaddleLeser'>>> {
  const w = window as unknown as LesekernFenster;
  if (!w.WFPSeitePutzen || !w.WFPPaddleLeser) {
    if (!geladen) {
      const { appRoot } = await import('../offline-worker-control');
      const ordner = lesekernOrdner(appRoot());
      geladen = Promise.all([skriptLaden(ordner + 'seite-putzen.js'), skriptLaden(ordner + 'paddle-leser.js')]).then(
        () => undefined,
      );
      geladen.catch(() => {
        geladen = null;
      });
    }
    await geladen;
  }
  if (!w.WFPSeitePutzen || !w.WFPPaddleLeser) throw new Error('Lesekern fehlt');
  return { WFPSeitePutzen: w.WFPSeitePutzen, WFPPaddleLeser: w.WFPPaddleLeser };
}

/**
 * Eine gezeichnete Seite lesen: putzen (dabei geradeziehen), mit PaddleOCR („Genau“) lesen.
 * Lag die Seite schief, gelten die Kästen für die geradegezogene Seite und `winkel` sagt, um wie viel; der Aufrufer
 * zieht das Seitenbild ebenso gerade (`geradeZiehen`). Nicht zurückrechnen: auf der schiefen Seite wächst die Höhe eines
 * Zeilenkastens mit der Länge der Zeile, die Schrift würde viel zu groß und die Zeilen lägen übereinander
 * (22.12.2026, schon bei 1,5°). Die Leinwand selbst bleibt hier unverändert.
 */
export async function seiteErkennen(leinwand: HTMLCanvasElement): Promise<OcrErgebnis> {
  const gestellt = (window as unknown as LesekernFenster).__fbOcrLeser;
  if (gestellt) return gestellt(leinwand);
  const k = await lesekern();
  const r = await k.WFPSeitePutzen.putzenImHintergrund(leinwand);
  try {
    const { data } = await k.WFPPaddleLeser.lesen(r.leinwand, { frist: 180000 });
    // Nur der Winkel des Putzens zählt: neuere Lesekerne tragen in `data.winkel` auch Schräglagen ein, die nicht gedreht wurden.
    return { ...data, winkel: r.gedreht ? r.winkel : undefined };
  } finally {
    k.WFPSeitePutzen.freigeben(r.leinwand, leinwand);
  }
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Die schmale Fortschrittszeile (Klaus 18.12.2026: kein zusätzliches Fenster, nur „Seite 2 von 4 wird gelesen“). */

const ZEILE_CSS =
  '#fb-ocr-zeile{position:fixed;left:0;right:0;z-index:2147483600;height:28px;display:flex;align-items:center;gap:2px;' +
  'padding:0 max(16px,env(safe-area-inset-left,0px));background:#fdeee9;color:#7a2a1d;overflow:hidden;' +
  "font:600 13px 'Segoe UI Variable','Segoe UI',system-ui,Roboto,Arial,sans-serif;box-shadow:0 1px 0 rgba(122,42,29,.18)}" +
  '#fb-ocr-zeile .fb-ocr-bahn{position:absolute;inset:0 auto 0 0;background:#c8432f;opacity:.18;transition:width .3s ease}' +
  '#fb-ocr-zeile span{position:relative}' +
  '#fb-ocr-zeile .fb-ocr-pkt b{display:inline-block;animation:fb-ocr-w 1s infinite}' +
  '#fb-ocr-zeile .fb-ocr-pkt b:nth-child(2){animation-delay:.15s}#fb-ocr-zeile .fb-ocr-pkt b:nth-child(3){animation-delay:.3s}' +
  '@keyframes fb-ocr-w{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}' +
  '@media (prefers-reduced-motion:reduce){#fb-ocr-zeile .fb-ocr-pkt b{animation:none}}';

export interface Fortschritt {
  zeigen: (n: number, von: number) => void;
  weg: () => void;
}

/**
 * Die Zeile in `doc` (Seite oder Editor-Rahmen), direkt unter `unter` (der Kopfleiste des Editors), sonst ganz oben.
 */
export function fortschrittsZeile(
  doc: Document = document,
  unter?: () => Element | null,
  deutsch = getLanguage() === 'de',
): Fortschritt {
  let zeile: HTMLElement | null = null;
  let bahn: HTMLElement | null = null;
  let text: HTMLElement | null = null;
  return {
    zeigen(n, von) {
      if (!zeile) {
        if (!doc.getElementById('fb-ocr-zeile-css')) {
          const st = doc.createElement('style');
          st.id = 'fb-ocr-zeile-css';
          st.textContent = ZEILE_CSS;
          (doc.head || doc.documentElement).appendChild(st);
        }
        doc.getElementById('fb-ocr-zeile')?.remove();
        zeile = doc.createElement('div');
        zeile.id = 'fb-ocr-zeile';
        zeile.setAttribute('role', 'progressbar');
        zeile.setAttribute('aria-valuemin', '0');
        bahn = doc.createElement('i');
        bahn.className = 'fb-ocr-bahn';
        text = doc.createElement('span');
        const pkt = doc.createElement('span');
        pkt.className = 'fb-ocr-pkt';
        pkt.setAttribute('aria-hidden', 'true');
        pkt.innerHTML = '<b>.</b><b>.</b><b>.</b>';
        zeile.append(bahn, text, pkt);
        doc.body.appendChild(zeile);
      }
      const kante = unter?.()?.getBoundingClientRect().bottom;
      zeile.style.top = kante && kante > 0 ? `${Math.round(kante)}px` : 'env(safe-area-inset-top,0px)';
      if (text) text.textContent = deutsch ? `Seite ${n} von ${von} wird gelesen` : `Reading page ${n} of ${von}`;
      if (bahn) bahn.style.width = `${Math.round(((n - 0.5) / Math.max(1, von)) * 100)}%`;
      zeile.setAttribute('aria-valuemax', String(von));
      zeile.setAttribute('aria-valuenow', String(n));
    },
    weg() {
      zeile?.remove();
      zeile = null;
    },
  };
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Das Original merken: damit der Knopf ein schon importiertes Dokument nachträglich lesen kann. */

export interface OcrQuelle {
  /** Name der gebauten Datei, wie sie im Editor offen ist (z. B. „Brief.docx“). */
  name: string;
  pdf: Blob;
  pdfName: string;
  art: 'fliesstext' | 'seitengetreu';
  ziel: 'text' | 'folien';
  /** Seiten ohne Text, die noch nicht gelesen sind. */
  offen: number;
  /** Wann importiert (seit 0.1.19). */
  zeit?: number;
}

const DB = 'FamilienbueroOCR1';
const FACH = 'quelle';

function dbOeffnen(): Promise<IDBDatabase> {
  return new Promise((ok, nein) => {
    const anfrage = indexedDB.open(DB, 1);
    anfrage.onupgradeneeded = () => anfrage.result.createObjectStore(FACH);
    anfrage.onsuccess = () => ok(anfrage.result);
    anfrage.onerror = () => nein(anfrage.error);
  });
}

/** Bis 0.1.18 lag hier nur das zuletzt importierte Dokument. */
const FRUEHER = 'letzte';
/** So viele Originale bleiben höchstens liegen, die ältesten gehen zuerst. */
export const QUELLEN_ZAHL = 20;
export const QUELLEN_BYTES = 200 * 1024 * 1024;

/** Fingerabdruck einer Datei: nur daran ist sicher zu erkennen, dass ein Dokument noch genau so ist, wie der Import es gebaut hat. */
export async function fingerabdruck(datei: Blob): Promise<string> {
  const summe = await crypto.subtle.digest('SHA-256', await datei.arrayBuffer());
  return Array.from(new Uint8Array(summe), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function fach<T>(
  modus: IDBTransactionMode,
  tun: (f: IDBObjectStore, fertig: (wert: T) => void) => void,
): Promise<T> {
  const db = await dbOeffnen();
  try {
    return await new Promise<T>((ok, nein) => {
      const tx = db.transaction(FACH, modus);
      let wert: T;
      tx.oncomplete = () => ok(wert);
      tx.onerror = () => nein(tx.error);
      tx.onabort = () => nein(tx.error);
      tun(tx.objectStore(FACH), (w) => (wert = w));
    });
  } finally {
    db.close();
  }
}

/** Alle gemerkten Originale, das jüngste zuerst. */
const alleQuellen = (f: IDBObjectStore, dann: (liste: { schluessel: string; q: OcrQuelle }[]) => void): void => {
  const liste: { schluessel: string; q: OcrQuelle }[] = [];
  const zeiger = f.openCursor();
  zeiger.onsuccess = () => {
    const z = zeiger.result;
    if (!z) return dann(liste.sort((a, b) => (b.q.zeit ?? 0) - (a.q.zeit ?? 0)));
    liste.push({ schluessel: String(z.key), q: z.value as OcrQuelle });
    z.continue();
  };
};

/** Das Original zu der gebauten Datei merken, je Dokument. Nur für Dokumente mit ungelesenen Scan-Seiten. */
export async function quelleMerken(gebaut: Blob, q: OcrQuelle): Promise<void> {
  try {
    const schluessel = await fingerabdruck(gebaut);
    await fach<void>('readwrite', (f) => {
      f.put({ ...q, zeit: Date.now() }, schluessel);
      alleQuellen(f, (liste) => {
        let bytes = 0;
        liste.forEach((e, i) => {
          bytes += e.q.pdf.size;
          // Das eben Gemerkte bleibt immer, auch wenn es allein über der Grenze liegt.
          if (i > 0 && (i >= QUELLEN_ZAHL || bytes > QUELLEN_BYTES)) f.delete(e.schluessel);
        });
      });
    });
  } catch {
    // Ohne Speicher (oder voll) geht das Nachlesen nur aus dem Seitenbild im Dokument.
  }
}

/** Das Dokument ist gelesen: sein Original wird nicht mehr gebraucht. */
export async function quelleVergessen(schluessel: string): Promise<void> {
  await fach<void>('readwrite', (f) => void f.delete(schluessel)).catch(() => undefined);
}

export interface Quellenfund {
  schluessel: string;
  q: OcrQuelle;
  /** Die offene Datei ist genau die, die der Import gebaut hat: nichts zu verlieren. */
  unveraendert: boolean;
}

/** Das Original zu einem offenen Dokument: am Inhalt, sonst das jüngste mit demselben Namen (dann muss gefragt werden). */
export async function quelleFinden(name: string, datei?: Blob): Promise<Quellenfund | null> {
  try {
    const abdruck = datei ? await fingerabdruck(datei) : '';
    return await fach<Quellenfund | null>('readonly', (f, fertig) =>
      alleQuellen(f, (liste) => {
        const genau = liste.find((e) => e.schluessel === abdruck);
        const treffer = genau ?? liste.find((e) => e.q.name === name && e.q.offen > 0);
        fertig(treffer ? { ...treffer, unveraendert: !!genau && genau.schluessel !== FRUEHER } : null);
      }),
    );
  } catch {
    return null;
  }
}
