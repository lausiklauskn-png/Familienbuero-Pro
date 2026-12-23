import { schriftenBestimmen } from './textkern';
import { getLanguage, withLocale } from '@ranuts/shared/i18n';
import { isNativeShell } from '../offline-worker-control';
import { FARBEN, farbeFuer, gemerkteFarbe } from '../onlyoffice/farbpalette';
import { stashPendingFile } from '../pending-open';
import type { ImportArt } from './docx';
import * as ocr from './ocr';
import { ocrAn, type Fortschritt } from './ocr';

/**
 * Familienbüro Pro: „Datei → Öffnen“ und „Datei → PDF importieren“ im Editor
 * (Klaus 17.11.2026). Der Import liest die PDF auf dem Gerät, baut daraus eine
 * Word-Datei -- wahlweise als Fließtext oder seitengetreu mit Textrahmen -- und
 * öffnet sie über dieselbe Übergabe wie „Datei öffnen“.
 */
const deutsch = (): boolean => getLanguage() === 'de';

function zumEditor(): void {
  const seite = isNativeShell() ? './editor.html' : './editor';
  window.location.href = withLocale(`${seite}?open=local`, getLanguage());
}

function dateiWaehlen(annehmen: string): Promise<File | null> {
  return new Promise((resolve) => {
    const eingabe = document.createElement('input');
    eingabe.type = 'file';
    eingabe.accept = annehmen;
    eingabe.style.display = 'none';
    eingabe.id = 'fb-datei-wahl';
    eingabe.addEventListener('change', () => {
      const datei = eingabe.files?.[0] ?? null;
      eingabe.remove();
      resolve(datei);
    });
    eingabe.addEventListener('cancel', () => {
      eingabe.remove();
      resolve(null);
    });
    document.body.appendChild(eingabe);
    eingabe.click();
  });
}

/** „Datei → Öffnen“: eine Datei wählen und im passenden Programm öffnen. */
export async function dateiOeffnen(): Promise<void> {
  const datei = await dateiWaehlen('.docx,.xlsx,.pptx,.doc,.xls,.ppt,.csv,.pdf');
  if (!datei) return;
  if (await stashPendingFile(datei)) zumEditor();
}

/** Die Frage nach der Art des Imports; `null` heißt abgebrochen. */
function artWaehlen(): Promise<ImportArt | null> {
  return new Promise((resolve) => {
    const d = deutsch();
    const schleier = document.createElement('div');
    schleier.id = 'fb-pdf-import';
    schleier.setAttribute('role', 'dialog');
    schleier.setAttribute('aria-modal', 'true');
    schleier.setAttribute('aria-label', d ? 'PDF importieren' : 'Import PDF');
    schleier.style.cssText =
      'position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(11,49,84,.28);' +
      "font-family:'Segoe UI Variable','Segoe UI',system-ui,Roboto,Arial,sans-serif";
    const karte = document.createElement('div');
    karte.style.cssText =
      'width:min(420px,calc(100vw - 32px));padding:22px;border-radius:18px;background:#fff;color:#14273a;' +
      'box-shadow:0 24px 60px rgba(11,49,84,.28)';
    const titel = document.createElement('div');
    titel.textContent = d ? 'PDF importieren' : 'Import PDF';
    titel.style.cssText = 'font-size:19px;font-weight:600;color:#0b3154;margin-bottom:14px';
    karte.appendChild(titel);
    const fertig = (art: ImportArt | null): void => {
      document.removeEventListener('keydown', taste);
      schleier.remove();
      resolve(art);
    };
    const taste = (ereignis: KeyboardEvent): void => {
      if (ereignis.key === 'Escape') fertig(null);
    };
    const knopf = (text: string, art: ImportArt | null, kraeftig: boolean): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      if (art) b.dataset.art = art;
      b.style.cssText =
        'display:block;width:100%;margin-top:8px;padding:12px 14px;border-radius:12px;font:inherit;font-size:15px;' +
        'cursor:pointer;text-align:left;' +
        (kraeftig
          ? 'border:1px solid #c3d6e6;background:linear-gradient(160deg,#f4f9fd,#dcedf5);color:#0b3154;font-weight:600'
          : 'border:0;background:none;color:#5d6c7c;text-align:center');
      b.addEventListener('click', () => fertig(art));
      return b;
    };
    karte.append(
      knopf(d ? 'Als Fließtext' : 'As flowing text', 'fliesstext', true),
      knopf(d ? 'Seitengetreu' : 'Keep the page layout', 'seitengetreu', true),
      knopf(d ? 'Abbrechen' : 'Cancel', null, false),
    );
    schleier.appendChild(karte);
    schleier.addEventListener('click', (ereignis) => {
      if (ereignis.target === schleier) fertig(null);
    });
    document.addEventListener('keydown', taste);
    document.body.appendChild(schleier);
    (karte.querySelector('button') as HTMLButtonElement).focus();
  });
}

function melden(text: string): void {
  const hinweis = document.createElement('div');
  hinweis.id = 'fb-pdf-import-meldung';
  hinweis.setAttribute('role', 'status');
  hinweis.textContent = text;
  hinweis.style.cssText =
    'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483000;max-width:calc(100vw - 32px);' +
    'padding:12px 18px;border-radius:12px;background:#0b3154;color:#fff;font:15px system-ui,sans-serif;' +
    'box-shadow:0 12px 30px rgba(11,49,84,.3)';
  document.body.appendChild(hinweis);
  window.setTimeout(() => hinweis.remove(), 7000);
}

const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export const istPdf = (datei: File): boolean => datei.type === 'application/pdf' || /\.pdf$/i.test(datei.name);

/** Der Ladebalken beim Lesen einer PDF: Seite für Seite, damit ein langer Scan nicht wie ein Absturz aussieht. */
export function ladebalken(programm: 'documenteditor' | 'presentationeditor' = 'documenteditor'): {
  zeigen: (n: number, von: number) => void;
  weg: () => void;
} {
  // In der gewählten Farbe des Programms (Farbknopf); „Kräftig“ nimmt das dunkle Blau der Familienakte.
  const id = farbeFuer(gemerkteFarbe(window, programm), programm);
  const f = FARBEN.find((farbe) => farbe.id === id);
  const ton = f
    ? { schrift: f.schrift, bahn: f.flaeche, von: f.tief, bis: f.akzent, rand: f.rand }
    : { schrift: '#0b3154', bahn: '#dbe3ec', von: '#2f6ea8', bis: '#0b3154', rand: '#0b3154' };
  const kasten = document.createElement('div');
  kasten.id = 'fb-pdf-fortschritt';
  kasten.dataset.farbe = f ? id : 'kraeftig';
  kasten.setAttribute('role', 'progressbar');
  kasten.setAttribute('aria-valuemin', '0');
  kasten.style.cssText =
    'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483600;width:min(360px,calc(100vw - 48px));' +
    `padding:18px 20px;border-radius:16px;background:#fff;color:${ton.schrift};border:1px solid ${ton.rand};` +
    'box-shadow:0 24px 60px rgba(11,49,84,.3);' +
    "font:15px 'Segoe UI Variable','Segoe UI',system-ui,Roboto,Arial,sans-serif";
  const text = document.createElement('div');
  text.style.cssText = 'margin-bottom:10px;font-weight:600';
  const bahn = document.createElement('div');
  bahn.style.cssText = `height:8px;border-radius:4px;background:${ton.bahn};overflow:hidden`;
  const balken = document.createElement('div');
  balken.style.cssText = `height:100%;width:0;border-radius:4px;background:linear-gradient(90deg,${ton.von},${ton.bis});transition:width .25s ease`;
  bahn.appendChild(balken);
  kasten.append(text, bahn);
  return {
    zeigen(n, von) {
      if (!kasten.isConnected) document.body.appendChild(kasten);
      text.textContent = deutsch() ? `PDF wird gelesen – Seite ${n} von ${von}` : `Reading PDF – page ${n} of ${von}`;
      // Die laufende Seite zählt halb: der Balken steht nie bei null und springt am Ende nicht.
      balken.style.width = `${Math.round(((n - 0.5) / Math.max(1, von)) * 100)}%`;
      kasten.setAttribute('aria-valuemax', String(von));
      kasten.setAttribute('aria-valuenow', String(n));
    },
    weg() {
      kasten.remove();
    },
  };
}

type Ziel = 'text' | 'folien';

/** Was beim Bauen herauskam: die Datei und ob Scan-Seiten ohne Text blieben (Texterkennung aus oder gescheitert). */
interface Gebaut {
  datei: File | null;
  /** Seiten ohne Textschicht, die nicht gelesen wurden. */
  offen: number;
  /** Seiten, bei denen die Texterkennung lief, aber scheiterte. */
  gescheitert: number;
}

/**
 * Die PDF auf dem Gerät lesen und als Word-Datei (`ziel: 'text'`) oder Folien bauen. Ist die Texterkennung an
 * (Knopf „OCR“, Klaus 18.12.2026), werden Seiten ohne Textschicht gelesen; der Fortschritt steht dann in einer
 * schmalen Zeile („Seite 2 von 4 wird gelesen“) statt im Kasten.
 */
async function bauen(datei: File, art: ImportArt, ziel: Ziel, mitOcr = ocrAn(), zeile?: Fortschritt): Promise<Gebaut> {
  const [{ pdfLesen }, bau] = await Promise.all([
    import('./lesen'),
    ziel === 'folien' ? import('./pptx') : import('./docx'),
  ]);
  const balken = mitOcr
    ? (zeile ?? ocr.fortschrittsZeile())
    : ladebalken(ziel === 'folien' ? 'presentationeditor' : 'documenteditor');
  try {
    const pdf = new Uint8Array(await datei.arrayBuffer());
    // Vor dem Lesen kopieren: PDF.js übergibt die Bytes an seinen Worker, danach ist `pdf` leer.
    const original = new Blob([pdf], { type: 'application/pdf' });
    const seiten = await pdfLesen(pdf, {
      bilder: ziel === 'folien' || art === 'seitengetreu',
      fortschritt: balken.zeigen,
      ...(mitOcr ? { ocr: { erkennen: ocr.seiteErkennen, schriften: schriftenBestimmen } } : {}),
    });
    const offen = seiten.filter((s) => s.ohneText && !s.erkannt).length;
    // Für Proben (wie `__wfpdfScanText` im Klon): was gelesen wurde, übersteht das Neuladen des Editors.
    try {
      sessionStorage.setItem(
        'fb-ocr-lauf',
        JSON.stringify({
          ocr: mitOcr,
          seiten: seiten.length,
          ohneText: seiten.filter((s) => s.ohneText).length,
          erkannt: seiten.filter((s) => s.erkannt).length,
          text: seiten
            .map((s) => s.zeilen.map((z) => z.text).join('\n'))
            .join('\n\f')
            .slice(0, 2000),
        }),
      );
    } catch {
      // ohne Sitzungsspeicher keine Auskunft
    }
    const gescheitert = mitOcr ? offen : 0;
    const name = datei.name.replace(/\.pdf$/i, '') + (ziel === 'folien' ? '.pptx' : '.docx');
    if (!seiten.some((seite) => seite.zeilen.length > 0 || seite.bild)) return { datei: null, offen, gescheitert };
    const inhalt =
      ziel === 'folien'
        ? (bau as typeof import('./pptx')).pptxAus(seiten)
        : (bau as typeof import('./docx')).docxAus(seiten, art);
    const fertig = new File([inhalt], name, { type: ziel === 'folien' ? FOLIEN : WORD });
    // Das Original merken, solange Scan-Seiten ohne Text blieben: dann liest der Knopf sie nachträglich.
    if (offen > 0) await ocr.quelleMerken(fertig, { name, pdf: original, pdfName: datei.name, art, ziel, offen });
    return { datei: fertig, offen, gescheitert };
  } finally {
    balken.weg();
  }
}

const OCR_GESCHEITERT = 'Texterkennung ging nicht – Scan-Seiten bleiben ein Bild.';

/**
 * Eine über „Datei öffnen“ gewählte PDF (Klaus 17.11.2026): sie geht im Schreibprogramm auf --
 * das Bild jeder Seite im Hintergrund, der Text als bearbeitbare Zeilen an seiner Stelle. Seiten
 * ohne Text (Scans) liest die Texterkennung, wenn der Knopf „OCR“ an ist (Klaus 18.12.2026; vorher blieben
 * sie ein Bild). Nur bei deutscher Oberfläche; sonst und bei einem Fehler bleibt es bei der Datei selbst.
 */
export async function pdfBearbeitbar(datei: File): Promise<File> {
  if (!deutsch() || !istPdf(datei)) return datei;
  try {
    const gebaut = await bauen(datei, 'seitengetreu', 'text');
    if (gebaut.gescheitert) melden(OCR_GESCHEITERT);
    return gebaut.datei ?? datei;
  } catch {
    return datei;
  }
}

const FOLIEN = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

/** Das offene Dokument, aus Sicht des Knopfs „OCR“. */
export interface OffenesDokument {
  name: string;
  /** Die Datei, wie sie geöffnet wurde. */
  datei?: File;
  /** Seit dem Öffnen je geändert (auch wenn inzwischen gespeichert)? */
  geaendert: boolean;
  /** Der jetzige Stand aus dem Editor, mit allen Änderungen. */
  jetzt: () => Promise<File>;
  /** Rückfrage, bevor aus dem Original neu gebaut wird (Änderungen gingen verloren). */
  fragen: (pdfName: string) => Promise<boolean>;
}

/** Neu öffnen; der erkannte Text steht noch in keiner Datei, das Dokument gilt darum als ungespeichert. */
async function neuOeffnen(datei: File): Promise<boolean> {
  if (!(await stashPendingFile(datei))) return false;
  const { markDocumentSaved } = await import('../unsaved-guard');
  markDocumentSaved(); // alles ist in der Übergabe: keine Warnung „Seite verlassen?“
  try {
    sessionStorage.setItem(UNGESPEICHERT, datei.name);
  } catch {
    // ohne Sitzungsspeicher fehlt nur die Warnung beim Schließen
  }
  zumEditor();
  return true;
}

export const UNGESPEICHERT = 'fb-ocr-ungespeichert';

/** Nach dem Öffnen einmal fragen: trägt dieses Dokument frisch erkannten Text, der noch nirgends gespeichert ist? */
export function frischGelesen(name: string): boolean {
  try {
    const ja = sessionStorage.getItem(UNGESPEICHERT) === name;
    sessionStorage.removeItem(UNGESPEICHERT);
    return ja;
  } catch {
    return false;
  }
}

/**
 * Knopf „OCR“ eingeschaltet, während ein importiertes Dokument offen ist (Klaus 18.12.2026: „reicht ein Druck auf den
 * einen Knopf“; 22.12.2026: auch bei älteren Importen, direkt aus dem Dokument heraus).
 *  1. Unverändert seit dem Import und das Original ist da: daraus neu bauen, ohne Frage.
 *  2. Word-Datei mit Seitenbildern: die ungelesenen Seiten darin ergänzen, alles andere bleibt. Kein Original nötig.
 *  3. Sonst das Original mit demselben Namen, nach einer Rückfrage.
 * 'fertig' (öffnet gleich), 'nichts' (nichts zu lesen), 'fehler'.
 */
export async function nachtraeglichLesen(
  offen: OffenesDokument,
  zeile?: Fortschritt,
): Promise<'fertig' | 'nichts' | 'fehler'> {
  try {
    const fund = await ocr.quelleFinden(offen.name, offen.datei);
    const ausOriginal = async (f: ocr.Quellenfund): Promise<'fertig' | 'fehler'> => {
      const pdf = new File([f.q.pdf], f.q.pdfName, { type: 'application/pdf' });
      const gebaut = await bauen(pdf, f.q.art, f.q.ziel, true, zeile);
      if (!gebaut.datei || gebaut.gescheitert) {
        melden(OCR_GESCHEITERT);
        return 'fehler';
      }
      if (await neuOeffnen(gebaut.datei)) await ocr.quelleVergessen(f.schluessel);
      return 'fertig';
    };
    if (fund?.unveraendert && !offen.geaendert) return await ausOriginal(fund);

    if (/\.docx$/i.test(offen.name)) {
      const [{ dokumentNachlesen, hatUngelesene }, { seiteAusBild }] = await Promise.all([
        import('./im-dokument'),
        import('./lesen'),
      ]);
      // Erst an der geöffneten Datei nachsehen: ein gewöhnlicher Brief wird dafür nicht eigens exportiert.
      if (offen.datei && hatUngelesene(new Uint8Array(await offen.datei.arrayBuffer()))) {
        const anzeige = zeile ?? ocr.fortschrittsZeile();
        try {
          const stand = offen.geaendert ? await offen.jetzt() : offen.datei;
          const r = await dokumentNachlesen(
            new Uint8Array(await stand.arrayBuffer()),
            (bild, breite, hoehe) =>
              seiteAusBild(bild, breite, hoehe, { erkennen: ocr.seiteErkennen, schriften: schriftenBestimmen }),
            anzeige.zeigen,
          );
          if (r.gescheitert) melden(OCR_GESCHEITERT);
          if (!r.bytes) return r.gescheitert ? 'fehler' : 'nichts';
          await neuOeffnen(new File([r.bytes], offen.name, { type: WORD }));
          return 'fertig';
        } finally {
          anzeige.weg();
        }
      }
    }
    if (!fund) {
      // Ein neues, leeres Dokument hat keine Datei: dort ist nichts zu sagen.
      if (!offen.datei) return 'nichts';
      melden('Hier ist kein ungelesenes Seitenbild. Fehlt Text, bitte die PDF neu importieren.');
      return 'nichts';
    }
    if (!(await offen.fragen(fund.q.pdfName))) return 'nichts';
    return await ausOriginal(fund);
  } catch (fehler) {
    console.warn('Texterkennung nachträglich', fehler);
    melden(OCR_GESCHEITERT);
    return 'fehler';
  }
}

/** „Datei → PDF importieren“; im Folienprogramm (`ziel: 'folien'`) ohne Rückfrage als Folien. */
export async function pdfImportieren(vorgabe?: File, ziel: 'text' | 'folien' = 'text'): Promise<void> {
  const datei = vorgabe ?? (await dateiWaehlen('.pdf,application/pdf'));
  if (!datei) return;
  const art = ziel === 'folien' ? 'seitengetreu' : await artWaehlen();
  if (!art) return;
  try {
    const gebaut = await bauen(datei, art, ziel);
    const docx = gebaut.datei;
    if (!docx) {
      melden(
        deutsch()
          ? gebaut.gescheitert
            ? OCR_GESCHEITERT
            : 'Diese PDF enthält keinen Text (Scan). Oben „OCR“ einschalten, dann wird sie gelesen.'
          : 'This PDF has no text layer (scan).',
      );
      return;
    }
    if (gebaut.gescheitert) melden(OCR_GESCHEITERT);
    // Schon fertig gebaut: der Editor soll die Word-Datei öffnen, nicht noch einmal umwandeln.
    if (await stashPendingFile(docx)) zumEditor();
  } catch {
    melden(deutsch() ? 'Diese PDF ließ sich nicht importieren.' : 'This PDF could not be imported.');
  }
}
