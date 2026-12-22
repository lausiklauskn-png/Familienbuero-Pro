import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const nachtraeglichLesen = vi.fn(async (_offen: OffenesDokument, _zeile?: unknown) => 'fertig' as const);
vi.mock('../../lib/pdf-import', () => ({ nachtraeglichLesen }));
let ungespeichert = false;
let bearbeitet = 0;
vi.mock('../../lib/unsaved-guard', () => ({
  hasUnsavedChanges: () => ungespeichert,
  getLastEditAt: () => bearbeitet,
}));
const confirmDialog = vi.fn(async () => true);
vi.mock('../../lib/confirm-dialog', () => ({ confirmDialog }));
let offen: string | undefined = 'Brief.docx';
vi.mock('@ranuts/shared/store', () => ({ getDocmentObj: () => ({ fileName: offen }) }));

import type { OffenesDokument } from '../../lib/pdf-import';
import { OCR_SCHLUESSEL } from '../../lib/pdf-import/ocr';
import { ocrKnopfEinrichten, ocrKnopfEinsetzen, ocrKnopfPlatzieren } from '../../lib/onlyoffice/ocr-knopf';

/** Ein Editor-Rahmen in klein: Kopfleiste mit rechter Knopfgruppe. */
const TEXT = '/web-apps/apps/documenteditor/main/index.html';
function rahmen(): Document {
  const r = document.createElement('iframe');
  document.body.append(r);
  const doc = r.contentDocument!;
  doc.body.innerHTML =
    '<div id="toolbar"></div><div id="box-right-btn-group"><div class="hedset"><button id="nachbar">x</button></div></div>';
  return doc;
}
const einrichten = (doc: Document, pfad = TEXT) => ocrKnopfEinrichten(doc, window, { pfad, deutsch: true });
const warten = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  document.body.innerHTML = '';
  localStorage.removeItem(OCR_SCHLUESSEL);
  nachtraeglichLesen.mockClear();
  confirmDialog.mockClear();
  ungespeichert = false;
  bearbeitet = 0;
  offen = 'Brief.docx';
});
afterEach(() => localStorage.removeItem(OCR_SCHLUESSEL));

/** Familienbüro Pro: Knopf „OCR“ in der Kopfleiste (Klaus 18.12.2026). */
describe('Knopf „OCR“', () => {
  it('steht im Schreib- und Folienprogramm vorn in der rechten Knopfgruppe, nicht in der Tabelle', () => {
    const text = rahmen();
    einrichten(text);
    const knopf = text.getElementById('fb-ocr-knopf') as HTMLButtonElement;
    // Rund, nur Klaus' Zeichen (SVG) und die Lampe – kein Text.
    expect(knopf.textContent).toBe('');
    expect(knopf.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 100 100');
    expect(knopf.querySelector('.fb-ocr-lampe')).not.toBeNull();
    expect(text.querySelector('.hedset')?.firstElementChild?.id).toBe('fb-ocr');
    expect(text.getElementById('fb-ocr-css')?.textContent).toContain('height: 32px');
    expect(text.getElementById('fb-ocr-css')?.textContent).toContain('width: 32px');
    expect(text.getElementById('fb-ocr-css')?.textContent).toContain('border-radius: 50%');
    // Lampe: ruhiges Grün an, klares Rot aus (Klaus' Wahl A).
    expect(text.getElementById('fb-ocr-css')?.textContent).toContain('--farbe: #3f9b5a');
    expect(text.getElementById('fb-ocr-css')?.textContent).toContain('--farbe: #c62828');
    const folien = rahmen();
    einrichten(folien, '/web-apps/apps/presentationeditor/main/index.html');
    expect(folien.getElementById('fb-ocr-knopf')).not.toBeNull();
    const tabelle = rahmen();
    einrichten(tabelle, '/web-apps/apps/spreadsheeteditor/main/index.html');
    expect(tabelle.getElementById('fb-ocr-knopf')).toBeNull();
    // Kein zweiter Knopf beim Nachsetzen.
    expect(ocrKnopfEinsetzen(text)).toBe(false);
    expect(ocrKnopfEinsetzen(rahmen().implementation.createHTMLDocument('leer'))).toBe(false);
    // Ohne eigene Wahl: Deutsch aus der Adresse oder der Sprache der App (hier Englisch).
    const ohne = rahmen();
    ocrKnopfEinrichten(ohne, window, { pfad: TEXT });
    expect(ohne.getElementById('fb-ocr-knopf')?.getAttribute('aria-label')).toBe('Turn text recognition off');
  });

  it('ab Werk grün (an); der Name sagt, was ein Druck bewirkt; Tippen schaltet sofort um', async () => {
    offen = undefined;
    const doc = rahmen();
    einrichten(doc);
    const knopf = doc.getElementById('fb-ocr-knopf') as HTMLButtonElement;
    expect(knopf.getAttribute('aria-pressed')).toBe('true');
    expect(knopf.getAttribute('aria-label')).toBe('Texterkennung ausschalten');
    knopf.click();
    expect(knopf.getAttribute('aria-pressed')).toBe('false');
    expect(knopf.getAttribute('aria-label')).toBe('Texterkennung einschalten');
    expect(knopf.title).toContain('aus: es wird nichts gelesen');
    expect(localStorage.getItem(OCR_SCHLUESSEL)).toBe('aus');
    knopf.click();
    expect(knopf.getAttribute('aria-pressed')).toBe('true');
    await warten();
    expect(nachtraeglichLesen).not.toHaveBeenCalled(); // kein Dokument offen
  });

  it('Einschalten liest das offene Dokument nachträglich, Ausschalten liest nichts', async () => {
    localStorage.setItem(OCR_SCHLUESSEL, 'aus');
    const doc = rahmen();
    einrichten(doc);
    const knopf = doc.getElementById('fb-ocr-knopf') as HTMLButtonElement;
    knopf.click();
    await vi.waitFor(() => expect(nachtraeglichLesen).toHaveBeenCalledTimes(1));
    expect(nachtraeglichLesen.mock.calls[0][0]).toMatchObject({ name: 'Brief.docx', geaendert: false });
    await vi.waitFor(() => expect(knopf.hasAttribute('aria-busy')).toBe(false));
    knopf.click(); // aus
    await warten();
    expect(nachtraeglichLesen).toHaveBeenCalledTimes(1);
  });

  it('meldet Änderungen, auch schon gespeicherte, und reicht die Rückfrage mit dem Namen der PDF weiter', async () => {
    for (const [offenGeblieben, zuletzt] of [
      [true, 0],
      [false, 1234],
    ] as const) {
      nachtraeglichLesen.mockClear();
      ungespeichert = offenGeblieben;
      bearbeitet = zuletzt;
      localStorage.setItem(OCR_SCHLUESSEL, 'aus');
      const doc = rahmen();
      einrichten(doc);
      (doc.getElementById('fb-ocr-knopf') as HTMLButtonElement).click();
      await vi.waitFor(() => expect(nachtraeglichLesen).toHaveBeenCalledTimes(1));
      expect(nachtraeglichLesen.mock.calls[0][0].geaendert).toBe(true);
    }
    confirmDialog.mockResolvedValueOnce(false);
    expect(await nachtraeglichLesen.mock.calls[0][0].fragen('Brief.pdf')).toBe(false);
    expect(JSON.stringify(confirmDialog.mock.calls)).toContain('Brief.pdf');
  });

  it('am Handy (unter 760 px) in der zweiten Zeile neben „Mehr“, breit wieder oben (Klaus: Wahl A)', () => {
    const doc = rahmen();
    doc.body.insertAdjacentHTML(
      'beforeend',
      '<div id="toolbar"><section class="box-controls"><section class="box-panels"></section></section></div>',
    );
    let schmal = true;
    const lauscher: (() => void)[] = [];
    Object.defineProperty(doc.defaultView!, 'matchMedia', {
      configurable: true,
      value: () => ({
        get matches() {
          return schmal;
        },
        addEventListener: (_: string, f: () => void) => lauscher.push(f),
      }),
    });
    einrichten(doc);
    const slot = doc.getElementById('fb-ocr')!;
    expect(slot.parentElement?.classList.contains('box-controls')).toBe(true);
    expect(slot.classList.contains('fb-ocr-zeile2')).toBe(true);
    expect(doc.querySelector('.hedset')?.querySelector('#fb-ocr')).toBeNull();
    expect(doc.getElementById('fb-ocr-css')?.textContent).toContain('margin-right: 52px');
    expect(ocrKnopfPlatzieren(doc)).toBe(false); // schon am Platz
    // Gerät gedreht / Fenster breit: zurück vorn in die Kopfleiste.
    schmal = false;
    lauscher.forEach((f) => f());
    expect(doc.querySelector('.hedset')?.firstElementChild?.id).toBe('fb-ocr');
    expect(slot.classList.contains('fb-ocr-zeile2')).toBe(false);
  });
});
