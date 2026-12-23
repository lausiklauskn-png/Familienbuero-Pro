/**
 * Familienbüro Pro: Knopf „OCR“ in der Kopfleiste (Klaus 18.12.2026). EIN runder Knopf mit Klaus' O-C-R-Zeichen; eine
 * kleine Lampe darin leuchtet grün = Texterkennung an, rot = aus, ab Werk an. Was ein Druck bewirkt, steht im Namen für
 * Vorleser und im Hinweis („Texterkennung einschalten“/„ausschalten“). Gesetzt wie Farbknopf und Mikrofon in die rechte Knopfgruppe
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

/**
 * Klaus' Zeichen (Vorlage `docs/vorlagen/ocr-knopf-vorlage.png` auf dem Zweig `claude/ocr-knopf-bild`, als SVG
 * nachgebaut, damit es bei 28 px scharf ist): Ring links weiß, rechts orange, darin C orange und R weiß, dunkle Kontur.
 */
export const OCR_ZEICHEN =
  '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
  '<defs><linearGradient id="fb-ocr-or" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc23a"/><stop offset=".55" stop-color="#ff7d14"/><stop offset="1" stop-color="#f2450c"/></linearGradient>' +
  '<linearGradient id="fb-ocr-ws" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e4e8f2"/></linearGradient></defs>' +
  '<path d="M50 2.5 A47.5 47.5 0 0 0 50 97.5 L50 88.5 A38.5 38.5 0 0 1 50 11.5 Z" fill="url(#fb-ocr-ws)" stroke="#5b6473" stroke-width="1.5"/>' +
  '<path d="M50 2.5 A47.5 47.5 0 0 1 50 97.5 L50 88.5 A38.5 38.5 0 0 0 50 11.5 Z" fill="url(#fb-ocr-or)" stroke="#b8360a" stroke-width="1.5"/>' +
  '<path class="fb-ocr-c" d="M46 28.2 A22.5 22.5 0 1 0 46 69.8 L46 57.5 A12 12 0 1 1 46 40.5 Z" fill="url(#fb-ocr-or)" stroke="#7a2a0c" stroke-width="1.5"/>' +
  '<path class="fb-ocr-r" fill-rule="evenodd" d="M46.5 26.5 H66 A13.5 13.5 0 0 1 69.5 53 L82 72 H70.5 L59.5 54.5 H56.5 V72 H46.5 Z M56.5 35 V46 H65 A5.5 5.5 0 0 0 65 35 Z" fill="url(#fb-ocr-ws)" stroke="#3d4552" stroke-width="1.5"/>' +
  '</svg>';

/** Lampe (Klaus' Wahl A, 18.12.2026): ruhiges Grün = an, klares Rot = aus. */
export const LAMPE = { an: '#3f9b5a', aus: '#c62828' } as const;

const CSS = [
  '#fb-ocr { display: inline-flex; align-items: center; margin: 0 4px; }',
  // Rund, 32 × 32 – Ausnahme vom Knopfmaß 28 (Klaus 18.12.2026: O, C und R müssen gut erkennbar sein; bei 28 px war das
  // „R“ kaum lesbar). Das Zeichen (26 px) sitzt oben links, die Lampe (9 px, weißer Rand 1,5 px, Neon-Schein ~3 px) als runde
  // Plakette in der freien Ecke unten rechts – sie berührt nur den Ring, nicht C oder R, und bleibt im 32er-Feld.
  '#fb-ocr-knopf { position: relative; display: inline-grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 50%; background: transparent; cursor: pointer; flex: none; }',
  '#fb-ocr-knopf svg { position: absolute; left: 0; top: 0; width: 26px; height: 26px; display: block; }',
  `#fb-ocr-knopf .fb-ocr-lampe { --farbe: ${LAMPE.aus}; --hell: #e48686; --tief: #811a1a; --schein: rgba(198,40,40,.6); position: absolute; right: 1.5px; bottom: 1.5px; width: 9px; height: 9px; border-radius: 50%; background: radial-gradient(circle at 42% 38%, #fff 0 14%, var(--hell) 34%, var(--farbe) 62%, var(--tief) 100%); box-shadow: 0 0 0 1.5px #fff, 0 0 0 2.1px rgba(0,0,0,.3), 0 0 3px 1.5px var(--farbe), 0 0 3px 3px var(--schein); transition: background .2s, box-shadow .2s; }`,
  `#fb-ocr-knopf[aria-pressed="true"] .fb-ocr-lampe { --farbe: ${LAMPE.an}; --hell: #97c8a5; --tief: #29653b; --schein: rgba(63,155,90,.6); }`,
  '#fb-ocr-knopf[aria-busy="true"] .fb-ocr-lampe { animation: fb-ocr-puls 1s ease-in-out infinite; }',
  '@keyframes fb-ocr-puls { 50% { opacity: .55; } }',
  '#fb-ocr-knopf:hover svg { filter: brightness(1.06); }',
  '#fb-ocr-knopf:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }',
  '#fb-ocr-knopf:active { transform: scale(.94); }',
  '@media (prefers-reduced-motion: reduce) { #fb-ocr-knopf .fb-ocr-lampe { transition: none; animation: none; } }',
  // Handy (unter 760 px, Klaus 18.12.2026: Wahl A): der Knopf steht in der zweiten Zeile rechts neben „Mehr“, die Reiter
  // oben behalten ihren Platz. Die Werkzeuge rücken dafür um die Breite des Knopfs nach links (auch „Mehr“).
  '@media (max-width: 760px) { #toolbar .box-controls { position: relative; } #toolbar .box-controls .box-panels { margin-right: 52px !important; } #toolbar .box-controls .more-box { right: 52px !important; } #fb-ocr.fb-ocr-zeile2 { position: absolute; right: 12px; top: 50%; transform: translateY(-50%); margin: 0; } }',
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

const SCHMAL = '(max-width: 760px)';

/** Wohin der Knopf gehört: Kopfleiste (vorn in der rechten Knopfgruppe) oder am Handy die Werkzeugzeile. */
function ziel(doc: Document): Element | null {
  const win = doc.defaultView;
  if (win?.matchMedia?.(SCHMAL).matches) {
    const zeile = doc.querySelector('#toolbar .box-controls');
    if (zeile) return zeile;
  }
  const gruppen = doc.querySelectorAll('#box-right-btn-group .hedset');
  return gruppen[gruppen.length - 1] ?? null;
}

/** Den Knopf an seinen Platz setzen (auch nach Drehen des Geräts); true = verschoben. */
export function ocrKnopfPlatzieren(doc: Document): boolean {
  const slot = doc.getElementById('fb-ocr');
  const z = ziel(doc);
  if (!slot || !z) return false;
  const zeile2 = z.matches('.box-controls');
  slot.classList.toggle('fb-ocr-zeile2', zeile2);
  if (zeile2 ? slot.parentElement === z : z.firstChild === slot) return false;
  if (zeile2) z.appendChild(slot);
  else z.insertBefore(slot, z.firstChild);
  // Der Editor verteilt seine Werkzeuge (und „Mehr“) nach der Breite neu.
  doc.defaultView?.dispatchEvent(new Event('resize'));
  return true;
}

export function ocrKnopfEinsetzen(doc: Document, parent: Window = window, wahl: KnopfWahl = {}): boolean {
  if (doc.getElementById('fb-ocr')) return false;
  if (!ziel(doc)) return false;
  const deutsch = istDeutsch(doc, wahl);

  const slot = doc.createElement('div');
  slot.id = 'fb-ocr';
  const knopf = doc.createElement('button');
  knopf.id = 'fb-ocr-knopf';
  knopf.type = 'button';
  knopf.innerHTML = OCR_ZEICHEN + '<span class="fb-ocr-lampe" aria-hidden="true"></span>';
  beschriften(knopf, deutsch, ocrAn(parent));
  slot.appendChild(knopf);

  let laeuft = false;
  knopf.addEventListener('click', () => {
    // Sofort umschalten (Klaus: der Knopf antwortet beim Tippen), dann im Hintergrund lesen.
    const an = !ocrAn(parent);
    ocrSetzen(an, parent);
    beschriften(knopf, deutsch, an);
    if (!an || laeuft) return;
    const dokument = getDocmentObj();
    const name = dokument?.fileName;
    if (!name) return;
    laeuft = true;
    knopf.setAttribute('aria-busy', 'true');
    void (async () => {
      try {
        const [{ hasUnsavedChanges, getLastEditAt }, { nachtraeglichLesen }] = await Promise.all([
          import('../unsaved-guard'),
          import('../pdf-import'),
        ]);
        const zeile = fortschrittsZeile(
          doc,
          () => doc.getElementById('toolbar') ?? doc.getElementById('box-document-title'),
          deutsch,
        );
        await nachtraeglichLesen(
          {
            name,
            datei: dokument.file,
            // Auch nach dem Speichern: `file` ist der Stand beim Öffnen, nicht der jetzige.
            geaendert: hasUnsavedChanges() || getLastEditAt() > 0,
            jetzt: async () => (await import('./save-stream')).requestSaveDocument('DOCX'),
            fragen: async (pdfName) =>
              (await import('../confirm-dialog')).confirmDialog({
                title: deutsch ? 'Text erkennen' : 'Recognize text',
                body: deutsch
                  ? `Das Dokument wird aus „${pdfName}“ neu gebaut, mit erkanntem Text. Änderungen seit dem Import gehen dabei verloren.`
                  : `The document is rebuilt from “${pdfName}” with recognized text. Changes since the import are lost.`,
                confirmLabel: deutsch ? 'Text erkennen' : 'Recognize text',
                cancelLabel: deutsch ? 'Abbrechen' : 'Cancel',
              }),
          },
          zeile,
        );
      } finally {
        laeuft = false;
        knopf.removeAttribute('aria-busy');
      }
    })();
  });

  // Erst in die Kopfleiste (falls vorhanden), dann an den richtigen Platz.
  const kopf = doc.querySelectorAll('#box-right-btn-group .hedset');
  const oben = kopf[kopf.length - 1];
  if (oben) oben.insertBefore(slot, oben.firstChild);
  else ziel(doc)?.appendChild(slot);
  ocrKnopfPlatzieren(doc);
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
      if (geplant) return;
      geplant = true;
      win.setTimeout(() => {
        geplant = false;
        if (!ocrKnopfEinsetzen(doc, parent, wahl)) ocrKnopfPlatzieren(doc);
      }, 200);
    }).observe(doc.body, { childList: true, subtree: true });
  }
  // Drehen des Geräts oder Fenster schmaler/breiter: Platz wechseln.
  const mq = win.matchMedia?.(SCHMAL);
  if (mq && typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', () => ocrKnopfPlatzieren(doc));
  }
}
