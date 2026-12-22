import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { textBreite, zeilenAus, type Stueck } from '../../lib/pdf-import/modell';
import {
  OCR_SCHLUESSEL,
  fortschrittsZeile,
  lesekernOrdner,
  ocrAn,
  ocrSetzen,
  QUELLEN_ZAHL,
  quelleFinden,
  quelleMerken,
  quelleVergessen,
  seiteErkennen,
  seiteOhneText,
  stueckeAusOcr,
  type OcrErgebnis,
} from '../../lib/pdf-import/ocr';

const s = (text: string): Stueck => ({ text, x: 0, oben: 0, breite: 10, groesse: 11, schrift: 'sans' });

/** Zwei erkannte Zeilen, gelesen auf einer Leinwand im Maßstab 2 (Bildpunkte je PDF-Punkt). */
const ERKANNT: OcrErgebnis = {
  blocks: [
    {
      paragraphs: [
        {
          lines: [
            {
              text: 'Sehr geehrte Frau Muster,',
              bbox: { x0: 100, y0: 200, x1: 600, y1: 240 },
              words: [
                { text: 'Sehr', bbox: { x0: 100, y0: 200, x1: 180, y1: 240 } },
                { text: 'geehrte', bbox: { x0: 196, y0: 200, x1: 340, y1: 240 } },
                { text: 'Frau', bbox: { x0: 356, y0: 200, x1: 440, y1: 240 } },
                { text: 'Muster,', bbox: { x0: 456, y0: 200, x1: 600, y1: 240 } },
              ],
            },
            { text: 'Abschlag 64,00 Euro', bbox: { x0: 100, y0: 300, x1: 500, y1: 340 } },
          ],
        },
      ],
    },
  ],
};

afterEach(() => {
  localStorage.removeItem(OCR_SCHLUESSEL);
  delete (window as unknown as { __fbOcrLeser?: unknown }).__fbOcrLeser;
  document.body.innerHTML = '';
});

/** Familienbüro Pro: Texterkennung beim PDF-Import (Klaus 18.12.2026, Knopf „OCR“). */
describe('Texterkennung (OCR)', () => {
  it('ist ab Werk an und merkt die Wahl', () => {
    expect(ocrAn()).toBe(true);
    ocrSetzen(false);
    expect(localStorage.getItem(OCR_SCHLUESSEL)).toBe('aus');
    expect(ocrAn()).toBe(false);
    ocrSetzen(true);
    expect(ocrAn()).toBe(true);
  });

  it('erkennt eine Seite ohne Textschicht (Scan) an weniger als 20 Zeichen', () => {
    expect(seiteOhneText([])).toBe(true);
    expect(seiteOhneText([s(' 1 '), s('Kopf')])).toBe(true);
    expect(seiteOhneText([s('Sehr geehrte Frau Muster, ab Februar')])).toBe(false);
  });

  it('macht aus jeder erkannten Zeile ein Stück in PDF-Punkten, das zu derselben Zeile wird wie eine Textschicht', () => {
    const stuecke = stueckeAusOcr(ERKANNT, 2);
    expect(stuecke).toHaveLength(2);
    // Lage und Breite der ganzen Zeile (die Wortkästen sind am Rand zu knapp).
    expect(stuecke[0]).toMatchObject({ text: 'Sehr geehrte Frau Muster,', x: 50, breite: 250, schrift: 'sans' });
    // Oberkante des Kastens = `oben` (Grundlinie − 0,8 Größen); Größe höchstens 1,1 × Höhe (20 PDF-Punkte),
    // nicht breiter als die Zeile im Scan.
    expect(stuecke[0].oben).toBe(100);
    expect(stuecke[0].groesse).toBeLessThanOrEqual(22);
    expect(stuecke[0].groesse).toBeGreaterThanOrEqual(16.5);
    const breiteBeiGroesse = textBreite('Sehr geehrte Frau Muster,', 'sans', stuecke[0].groesse);
    expect(breiteBeiGroesse).toBeLessThanOrEqual(250 * 1.03);
    // Der Übermal-Kasten (lesen.ts: 0,12 Größen über `oben`, 1,3 Größen hoch) deckt die Zeile ganz.
    expect(stuecke[0].oben - stuecke[0].groesse * 0.12).toBeLessThanOrEqual(100);
    expect(stuecke[0].oben + stuecke[0].groesse * 1.18).toBeGreaterThanOrEqual(120);
    // Zeile ohne Wörter: ein Stück für die ganze Zeile.
    expect(stuecke[1]).toMatchObject({ text: 'Abschlag 64,00 Euro', x: 50, breite: 200 });
    expect(zeilenAus(stuecke).map((z) => z.text)).toEqual(['Sehr geehrte Frau Muster,', 'Abschlag 64,00 Euro']);
  });

  it('nimmt bei einer Zeile mit Unterlängen (höherer Kasten) die Größe aus der Breite', () => {
    const zeile = (h: number): OcrErgebnis => ({
      blocks: [
        {
          paragraphs: [
            {
              lines: [
                {
                  text: 'Musterweg 1, 12345',
                  bbox: { x0: 100, y0: 200, x1: 100 + 2 * textBreite('Musterweg 1, 12345', 'sans', 20), y1: 200 + h },
                },
              ],
            },
          ],
        },
      ],
    });
    // Schrift 20 pt: ohne Unterlängen Kasten ≈ 0,9 × 20 = 18 pt hoch, mit Unterlängen 24 pt.
    const ohne = stueckeAusOcr(zeile(36), 2)[0];
    const mit = stueckeAusOcr(zeile(48), 2)[0];
    expect(ohne.groesse).toBeCloseTo(19.8, 1);
    expect(mit.groesse).toBeCloseTo(20.4, 1);
    // Gegenprobe: nur aus der Höhe wären es 26,4 pt -- 30 % zu breit, die Zeile bräche im Rahmen um.
    expect(mit.groesse).toBeLessThan(24 * 1.1 * 0.9);
  });

  it('trennt eine Zeile nur an einer großen Lücke (Spalten, Tabelle) in mehrere Stücke', () => {
    const spalten: OcrErgebnis = {
      blocks: [
        {
          paragraphs: [
            {
              lines: [
                {
                  text: 'Kaltmiete 520,00 Euro',
                  bbox: { x0: 100, y0: 200, x1: 900, y1: 240 },
                  words: [
                    { text: 'Euro', bbox: { x0: 840, y0: 200, x1: 896, y1: 240 } },
                    { text: 'Kaltmiete', bbox: { x0: 104, y0: 200, x1: 280, y1: 240 } },
                    { text: '520,00', bbox: { x0: 720, y0: 200, x1: 826, y1: 240 } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const stuecke = stueckeAusOcr(spalten, 2);
    expect(stuecke.map((x) => x.text)).toEqual(['Kaltmiete', '520,00 Euro']);
    expect(stuecke[0].x).toBe(50);
    expect(stuecke[1].x + stuecke[1].breite).toBe(450);
    expect(zeilenAus(stuecke)[0].text).toBe('Kaltmiete\t520,00 Euro');
  });

  it('überspringt leere Wörter und Zeilen ohne Höhe', () => {
    const leer: OcrErgebnis = {
      blocks: [
        {
          paragraphs: [
            {
              lines: [
                { text: 'x', bbox: { x0: 0, y0: 10, x1: 5, y1: 10 } },
                {
                  text: ' ',
                  bbox: { x0: 0, y0: 0, x1: 5, y1: 10 },
                  words: [{ text: ' ', bbox: { x0: 0, y0: 0, x1: 5, y1: 10 } }],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(stueckeAusOcr(leer, 0)).toEqual([]);
    expect(stueckeAusOcr({}, 2)).toEqual([]);
  });

  it('findet den Lesekern im Klon von Workflow PDF', () => {
    expect(lesekernOrdner('/Familienbuero-Pro/')).toBe('/Familienbuero-Pro/workflow-pdf/assets/lesekern/');
    expect(lesekernOrdner('/')).toBe('/workflow-pdf/assets/lesekern/');
  });

  it('liest mit einem gestellten Leser (Proben) und ohne Lesekern mit einer Fehlermeldung', async () => {
    const leinwand = document.createElement('canvas');
    (window as unknown as { __fbOcrLeser: unknown }).__fbOcrLeser = vi.fn(async () => ERKANNT);
    await expect(seiteErkennen(leinwand)).resolves.toBe(ERKANNT);
    delete (window as unknown as { __fbOcrLeser?: unknown }).__fbOcrLeser;
    // jsdom lädt keine Skripte: der Lesekern fehlt, die Seite bleibt ein Bild (Aufrufer fängt den Fehler).
    const laden = seiteErkennen(leinwand);
    await vi.waitFor(() => expect(document.querySelectorAll('script[data-fb-lesekern]')).toHaveLength(2));
    const skripte = [...document.querySelectorAll<HTMLScriptElement>('script[data-fb-lesekern]')];
    expect(skripte.map((x) => x.dataset.fbLesekern)).toEqual([
      '/workflow-pdf/assets/lesekern/seite-putzen.js',
      '/workflow-pdf/assets/lesekern/paddle-leser.js',
    ]);
    skripte[0].dispatchEvent(new Event('error'));
    await expect(laden).rejects.toThrow(/Lesekern/);
  });

  it('liest mit dem Lesekern: putzen, genau lesen, Schräglage melden statt zurückrechnen, freigeben', async () => {
    const leinwand = document.createElement('canvas');
    const geputzt = document.createElement('canvas');
    const w = window as unknown as Record<string, unknown>;
    const zurueck = vi.fn();
    const frei = vi.fn();
    w.WFPSeitePutzen = {
      putzenImHintergrund: vi.fn(async () => ({ leinwand: geputzt, winkel: 0.4, gedreht: true })),
      zurueckrechnen: zurueck,
      freigeben: frei,
    };
    w.WFPPaddleLeser = { lesen: vi.fn(async () => ({ data: ERKANNT })) };
    // 22.12.2026: zurückgerechnete Kästen wachsen mit der Zeilenlänge (zu große, überlappende Schrift). Die Kästen gelten
    // für die geradegezogene Seite, `winkel` sagt lesen.ts, wie weit es das Seitenbild gerade ziehen muss.
    await expect(seiteErkennen(leinwand)).resolves.toEqual({ ...ERKANNT, winkel: 0.4 });
    expect(zurueck).not.toHaveBeenCalled();
    // Nicht gedreht: ein Winkel aus dem Lesekern selbst darf das Seitenbild nicht drehen.
    (w.WFPSeitePutzen as { putzenImHintergrund: unknown }).putzenImHintergrund = async () => ({
      leinwand: geputzt,
      winkel: 0.1,
      gedreht: false,
    });
    w.WFPPaddleLeser = { lesen: async () => ({ data: { ...ERKANNT, winkel: 0.1 } }) };
    expect((await seiteErkennen(leinwand)).winkel).toBeUndefined();
    expect(frei).toHaveBeenCalledWith(geputzt, leinwand);
    delete w.WFPSeitePutzen;
    delete w.WFPPaddleLeser;
  });

  it('zeigt eine schmale Zeile „Seite 2 von 4 wird gelesen“ mit Punkten und räumt sie weg', () => {
    const kopf = document.createElement('div');
    kopf.id = 'toolbar';
    document.body.appendChild(kopf);
    const zeile = fortschrittsZeile(document, () => kopf, true);
    zeile.zeigen(2, 4);
    const el = document.getElementById('fb-ocr-zeile') as HTMLElement;
    expect(el.textContent).toContain('Seite 2 von 4 wird gelesen');
    expect(el.querySelectorAll('.fb-ocr-pkt b')).toHaveLength(3);
    expect(el.getAttribute('aria-valuenow')).toBe('2');
    expect(el.querySelector<HTMLElement>('.fb-ocr-bahn')?.style.width).toBe('38%');
    expect(document.getElementById('fb-ocr-zeile-css')?.textContent).toContain('height:28px');
    zeile.zeigen(3, 4);
    expect(document.querySelectorAll('#fb-ocr-zeile')).toHaveLength(1);
    zeile.weg();
    expect(document.getElementById('fb-ocr-zeile')).toBeNull();
    const englisch = fortschrittsZeile(document, undefined, false);
    englisch.zeigen(1, 2);
    expect(document.getElementById('fb-ocr-zeile')?.textContent).toContain('Reading page 1 of 2');
    englisch.weg();
  });

  const quelle = (name: string) => ({
    name,
    pdf: new Blob(['%PDF']),
    pdfName: name.replace('docx', 'pdf'),
    art: 'seitengetreu' as const,
    ziel: 'text' as const,
    offen: 3,
  });
  const datei = (inhalt: string) => new File([inhalt], 'x.docx');

  it('merkt das Original je Dokument: am Inhalt sicher, am Namen nur mit Rückfrage', async () => {
    await quelleMerken(datei('eins'), quelle('Brief.docx'));
    await quelleMerken(datei('zwei'), quelle('Rechnung.docx'));
    // Das ältere Dokument ist noch da, auch unter neuem Namen
    expect(await quelleFinden('Umbenannt.docx', datei('eins'))).toMatchObject({
      unveraendert: true,
      q: { name: 'Brief.docx', offen: 3 },
    });
    // Geändert: nur der Name passt noch, das darf nicht als „unverändert“ gelten
    const geaendert = await quelleFinden('Brief.docx', datei('eins, geändert'));
    expect(geaendert).toMatchObject({ unveraendert: false, q: { pdfName: 'Brief.pdf' } });
    expect(await quelleFinden('Fremd.docx', datei('fremd'))).toBeNull();
    await quelleVergessen(geaendert!.schluessel);
    expect(await quelleFinden('Brief.docx', datei('eins'))).toBeNull();
    expect(await quelleFinden('Rechnung.docx', datei('zwei'))).toMatchObject({ unveraendert: true });
  });

  it('hebt nur eine begrenzte Zahl Originale auf, die ältesten gehen zuerst', async () => {
    const uhr = vi.spyOn(Date, 'now');
    for (let i = 0; i <= QUELLEN_ZAHL; i++) {
      uhr.mockReturnValue(4e12 + i);
      await quelleMerken(datei(`Nr ${i}`), quelle(`Nr${i}.docx`));
    }
    uhr.mockRestore();
    expect(await quelleFinden('Nr0.docx', datei('Nr 0'))).toBeNull();
    expect(await quelleFinden('Nr1.docx', datei('Nr 1'))).toMatchObject({ unveraendert: true });
    expect(await quelleFinden(`Nr${QUELLEN_ZAHL}.docx`)).not.toBeNull();
  });
});
