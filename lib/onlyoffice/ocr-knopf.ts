/**
 * Familienbüro Pro: Knopf „OCR“ in der Kopfleiste (Klaus 18.12.2026). EIN kleiner Knopf: grün = Texterkennung an,
 * rot = aus, ab Werk an. Die Aufschrift bleibt „OCR“; was ein Druck bewirkt, steht im Namen für Vorleser und im
 * Hinweis („Texterkennung einschalten“/„ausschalten“). Gesetzt wie Farbknopf und Mikrofon in die rechte Knopfgruppe
 * der Kopfleiste, ohne Eingriff in den Kern.
 *
 * Wirkt dort, wo eine PDF hereinkommt: im Schreibprogramm (PDF öffnen / „PDF importieren“) und im Folienprogramm
 * („PDF importieren“). Die Tabelle hat keinen PDF-Import, dort gibt es den Knopf nicht.
 *
 * An: Seiten ohne Text werden beim Import gelesen. Einschalten, während ein importiertes Dokument mit ungelesenen
 * Scan-Seiten offen ist, liest es sofort nachträglich (aus dem gemerkten Original) und öffnet es im selben Editor.
 * Aus: es wird nichts gelesen.
 */
import { getLanguage } from '@ranuts/shared/i18n';
import { getDocmentObj } from '@ranuts/shared/store';
import { fortschrittsZeile, ocrAn, ocrSetzen } from '../pdf-import/ocr';

const CSS = [
  '#fb-ocr { display: inline-flex; align-items: center; margin: 0 4px; }',
  // Knopfmaß der Familienakte: 28 px hoch, Schrift 13 px, Gewicht 600. Zustand als Fläche: grün = an, rot = aus,
  // „OCR“ weiß darauf (Kontrast 5,4:1 auf Grün, 6,2:1 auf Rot; Klaus: „OCR muss gut lesbar sein“).
  '#fb-ocr-knopf { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 8px; border-radius: 14px; border: 0; background: #b3261e; color: #fff; cursor: pointer; font-family: inherit; font-size: 13px; font-weight: 600; line-height: 1; letter-spacing: .03em; box-shadow: 0 0 0 1px rgba(0,0,0,.12); }',
  '#fb-ocr-knopf::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: #fff; opacity: .55; }',
  '#fb-ocr-knopf[aria-pressed="true"] { background: #1f7a3a; }',
  '#fb-ocr-knopf[aria-pressed="true"]::before { opacity: 1; }',
  '#fb-ocr-knopf[aria-busy="true"] { opacity: .85; }',
  '#fb-ocr-knopf:hover { filter: brightness(1.08); }',
  '#fb-ocr-knopf:focus-visible { outline: 2px solid #fff; outline-offset: -4px; box-shadow: 0 0 0 2px #16324f; }',
  '#fb-ocr-knopf:active { transform: scale(.96); }',
].join('\n');

function beschriften(knopf: HTMLButtonElement, deutsch: boolean, an: boolean): void {
  knopf.setAttribute('aria-pressed', String(an));
  const tut = deutsch
    ? an
      ? 'Texterkennung ausschalten'
      : 'Texterkennung einschalten'
    : an
      ? 'Turn text recognition off'
      : 'Turn text recognition on';
  knopf.setAttribute('aria-label', tut);
  knopf.title = deutsch
    ? `${tut} – ${an ? 'an: gescannte Seiten werden beim Import gelesen' : 'aus: es wird nichts gelesen'}`
    : tut;
}

/** Setzt den Knopf in die Kopfleiste. `parent` = Seite des Editors (dort laufen Import und Speicher). */
export interface KnopfWahl {
  /** Pfad des Editor-Rahmens (Vorgabe: seine Adresse); entscheidet Schreib-/Folienprogramm. */
  pfad?: string;
  deutsch?: boolean;
}

const istDeutsch = (doc: Document, wahl: KnopfWahl): boolean =>
  wahl.deutsch ?? (/[?&]lang=de/.test(doc.defaultView?.location.search ?? '') || getLanguage() === 'de');

export function ocrKnopfEinsetzen(doc: Document, parent: Window = window, wahl: KnopfWahl = {}): boolean {
  if (doc.getElementById('fb-ocr')) return false;
  const gruppen = doc.querySelectorAll('#box-right-btn-group .hedset');
  const ziel = gruppen[gruppen.length - 1];
  if (!ziel) return false;
  const deutsch = istDeutsch(doc, wahl);

  const slot = doc.createElement('div');
  slot.id = 'fb-ocr';
  const knopf = doc.createElement('button');
  knopf.id = 'fb-ocr-knopf';
  knopf.type = 'button';
  knopf.textContent = 'OCR';
  beschriften(knopf, deutsch, ocrAn(parent));
  slot.appendChild(knopf);

  let laeuft = false;
  knopf.addEventListener('click', () => {
    // Sofort umschalten (Klaus: der Knopf antwortet beim Tippen), dann im Hintergrund lesen.
    const an = !ocrAn(parent);
    ocrSetzen(an, parent);
    beschriften(knopf, deutsch, an);
    if (!an || laeuft) return;
    const offen = getDocmentObj()?.fileName;
    if (!offen) return;
    laeuft = true;
    knopf.setAttribute('aria-busy', 'true');
    void (async () => {
      try {
        const { hasUnsavedChanges } = await import('../unsaved-guard');
        if (hasUnsavedChanges()) {
          const { quelleHolen } = await import('../pdf-import/ocr');
          const q = await quelleHolen();
          if (!q || q.name !== offen || q.offen <= 0) return;
          const { confirmDialog } = await import('../confirm-dialog');
          const ja = await confirmDialog({
            title: deutsch ? 'Text erkennen' : 'Recognize text',
            body: deutsch
              ? 'Das Dokument wird mit erkanntem Text neu geöffnet. Änderungen seit dem Import gehen dabei verloren.'
              : 'The document reopens with recognized text. Changes since the import are lost.',
            confirmLabel: deutsch ? 'Text erkennen' : 'Recognize text',
            cancelLabel: deutsch ? 'Abbrechen' : 'Cancel',
          });
          if (!ja) return;
        }
        const zeile = fortschrittsZeile(
          doc,
          () => doc.getElementById('toolbar') ?? doc.getElementById('box-document-title'),
          deutsch,
        );
        const { nachtraeglichLesen } = await import('../pdf-import');
        await nachtraeglichLesen(offen, zeile);
      } finally {
        laeuft = false;
        knopf.removeAttribute('aria-busy');
      }
    })();
  });

  ziel.insertBefore(slot, ziel.firstChild);
  return true;
}

/** Einmal je Editor-Rahmen (Schreib- und Folienprogramm); der Editor baut seine Kopfleiste nach und nach, darum nachsetzen. */
export function ocrKnopfEinrichten(doc: Document, parent: Window = window, wahl: KnopfWahl = {}): void {
  const win = doc.defaultView;
  if (!win || !doc.body || doc.getElementById('fb-ocr-css')) return;
  if (!/(document|presentation)editor/.test(wahl.pfad ?? doc.location?.pathname ?? '')) return;
  const style = doc.createElement('style');
  style.id = 'fb-ocr-css';
  style.textContent = CSS;
  (doc.head || doc.documentElement).appendChild(style);
  ocrKnopfEinsetzen(doc, parent, wahl);
  const Observer = win.MutationObserver;
  if (Observer) {
    let geplant = false;
    new Observer(() => {
      if (geplant || doc.getElementById('fb-ocr')) return;
      geplant = true;
      win.setTimeout(() => {
        geplant = false;
        ocrKnopfEinsetzen(doc, parent, wahl);
      }, 200);
    }).observe(doc.body, { childList: true, subtree: true });
  }
}
