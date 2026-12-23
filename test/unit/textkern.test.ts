// Familienbüro Pro: Schriften der gelesenen Zeilen über den Textkern (für 0.1.19). Der Textkern selbst ist hier gestellt.
import { describe, expect, it } from 'vitest';
import { docxAus } from '../../lib/pdf-import/docx';
import { absaetzeAus, textBreite, zeilenAus, type Stueck } from '../../lib/pdf-import/modell';
import { stilUebernehmen, woerterAus, zeileZu } from '../../lib/pdf-import/textkern';
import { zipLesen } from '../../lib/pdf-import/zip';

const stueck = (o: Partial<Stueck> = {}): Stueck => ({
  text: 'Der Termin gilt weiter',
  x: 59.5,
  oben: 84.2,
  breite: 238,
  groesse: 10,
  schrift: 'sans',
  ...o,
});

describe('Anschluss an den Textkern', () => {
  it('gibt die Stücke als Wörter in Prozent der Seite weiter und findet ihre Zeile wieder', () => {
    const s = stueck();
    const [w] = woerterAus([s], 595, 842);
    expect(w.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))).toEqual([s.text, 10, 10, 40, 1.19]);
    const richtig = { text: s.text, art: 'scan', lage: { x: 10, y: 9.8, b: 40, h: 1.6 } };
    const darunter = { text: 'zwei', art: 'scan', lage: { x: 10, y: 12, b: 40, h: 1.6 } };
    expect(zeileZu(s, [darunter, richtig], 595, 842)).toBe(richtig);
    expect(zeileZu(s, [darunter], 595, 842)).toBeUndefined();
  });

  it('übernimmt Schrift, Größe, Fett und Kursiv, die Grundlinie bleibt', () => {
    const s = stueck();
    const grundlinie = s.oben + s.groesse * 0.8;
    stilUebernehmen(s, { familie: 'calibri', fett: true, kursiv: false, groesse: 12 });
    expect(s).toMatchObject({ schrift: 'calibri', fett: true, kursiv: false, groesse: 12 });
    expect(s.oben + s.groesse * 0.8).toBeCloseTo(grundlinie);
  });

  it('Gegenprobe: ohne Aussage oder mit unmöglicher Größe bleibt die Zeile, wie sie war', () => {
    const s = stueck();
    stilUebernehmen(s, null);
    stilUebernehmen(s, { familie: 'serif', fett: true, kursiv: true, groesse: 40 });
    stilUebernehmen(s, { familie: 'serif', fett: true, kursiv: true, groesse: Number.NaN });
    expect(s).toEqual(stueck());
  });

  it('Calibri kommt in der Word-Datei an und läuft schmaler als Arial', () => {
    const zeilen = zeilenAus([stueck({ schrift: 'calibri', kursiv: true })]);
    const seite = { breite: 595, hoehe: 842, zeilen };
    for (const art of ['seitengetreu', 'fliesstext'] as const) {
      const teile = zipLesen(docxAus([seite], art));
      const xml = new TextDecoder().decode(teile['word/document.xml']);
      expect(xml).toContain('w:ascii="Calibri"');
      expect(xml).toContain('<w:i/>');
    }
    expect(textBreite('Termin', 'calibri', 10)).toBeLessThan(textBreite('Termin', 'sans', 10));
  });

  it('eine ganz fette Zeile steht im Fließtext für sich; Gegenprobe: ohne Fett ein Absatz', () => {
    const zeilen = (fett: boolean) =>
      zeilenAus([
        stueck({ text: 'Ihr Antrag vom Montag', breite: 400, fett }),
        stueck({ text: 'wir haben ihn erhalten', oben: 97, breite: 400 }),
      ]);
    const bilden = (fett: boolean) => absaetzeAus([{ breite: 595, hoehe: 842, zeilen: zeilen(fett) }]);
    expect(bilden(true).map((a) => [a.text, !!a.fett])).toEqual([
      ['Ihr Antrag vom Montag', true],
      ['wir haben ihn erhalten', false],
    ]);
    expect(bilden(false)).toHaveLength(1);
  });
});
