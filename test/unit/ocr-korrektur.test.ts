import { describe, expect, it } from 'vitest';
import { dokumentXml, rahmenBreite } from '../../lib/pdf-import/docx';
import {
  bildKaesten,
  nurBeiwerk,
  ohneDoppelte,
  scanBild,
  stueckeDrehen,
  textAufBild,
  zeilenAus,
  type Stueck,
} from '../../lib/pdf-import/modell';

const A4 = { breite: 595, hoehe: 842 };
const s = (text: string, x: number, oben: number, breite = text.length * 5): Stueck => ({
  text,
  x,
  oben,
  breite,
  groesse: 10,
  schrift: 'sans',
});

/** Familienbüro Pro: gescannten Text im Schreibprogramm korrigieren (Befund 22.12.2026). */
describe('Erkannten Text korrigieren', () => {
  it('gibt einer Zeile Platz bis zum Seitenrand, einer Tabellenzelle bis zur nächsten Spalte', () => {
    const zeile = { text: 'Kurz', x: 70, breite: 200 };
    expect(rahmenBreite(zeile, undefined, 595)).toBe(595 - 12 - 70);
    expect(rahmenBreite(zeile, { text: 'Zelle', x: 400, breite: 50 }, 595)).toBe(400 - 4 - 70);
    // Nie schmaler als vorher (15 % Luft), auch wenn die nächste Spalte dicht daneben steht; nie über die Seite hinaus.
    expect(rahmenBreite(zeile, { text: 'Zelle', x: 275, breite: 50 }, 595)).toBeCloseTo(240);
    expect(rahmenBreite({ text: 'Lang', x: 70, breite: 520 }, undefined, 595)).toBe(525);
  });

  it('gibt dem Zeilenanfang die Schrift der Zeile, auch vor dem Seitenbild', () => {
    const xml = dokumentXml(
      [{ ...A4, zeilen: zeilenAus([s('Stadtwerke', 70, 90)]), bild: new Uint8Array([1]) }],
      'seitengetreu',
    );
    // Der Lauf mit dem Bild und die Absatzmarke tragen die Schrift; ohne sie schriebe man in Calibri 11 weiter.
    expect(xml).toMatch(/<w:r><w:rPr><w:rFonts w:ascii="Arial"[^>]*\/><w:sz w:val="20"\/>[^d]*<\/w:rPr><w:drawing>/);
    expect(xml).toMatch(
      /<w:rPr><w:rFonts w:ascii="Arial"[^>]*\/><w:sz w:val="20"\/><w:szCs w:val="20"\/><\/w:rPr><\/w:pPr>/,
    );
  });

  it('erkennt einen Scan auch mit Rand oder Stempel, aber nicht jede Seite mit Bild', () => {
    const rand = { x: 40, oben: 60, breite: 510, hoehe: 720 };
    const logo = { x: 40, oben: 40, breite: 120, hoehe: 60 };
    expect(scanBild([logo, rand], A4)).toBe(rand);
    expect(scanBild([logo], A4)).toBeUndefined();
    expect(nurBeiwerk([s('Eingegangen am 03.12.2026 Poststelle', 330, 20)])).toBe(true);
    expect(nurBeiwerk([s('x'.repeat(300), 40, 100)])).toBe(false);
    // Textschicht auf dem Scan → der Scan bleibt Hintergrund; Text neben einem großen Bild nicht.
    expect(textAufBild([s('Sehr geehrte Frau Muster,', 70, 200)], rand)).toBe(true);
    expect(textAufBild([s('Überschrift über dem Bild', 70, 10), s('Fußzeile', 70, 800)], rand)).toBe(false);
  });

  it('nimmt für den Scan auch Bilder, die die ganze Seite füllen (sonst fehlen sie in der Liste)', () => {
    const ops = { save: 1, restore: 2, transform: 3, formAnfang: 4, formEnde: 5, bilder: [6] };
    const befehle: [number[], unknown[]] = [
      [3, 6],
      [[595, 0, 0, 842, 0, 0], null],
    ];
    expect(bildKaesten(...befehle, ops, A4)).toEqual([]);
    expect(scanBild(bildKaesten(...befehle, ops, A4, true), A4)).toBeTruthy();
  });

  it('setzt erkannten Text nicht noch einmal auf den echten Stempel', () => {
    const stempel = s('Eingegangen am 03.12.2026', 330, 20);
    const neu = [s('Eingegangen am 03.12.2026', 331, 21), s('Sehr geehrte Frau Muster,', 70, 200)];
    expect(ohneDoppelte(neu, [stempel]).map((x) => x.text)).toEqual(['Sehr geehrte Frau Muster,']);
  });

  it('dreht vorhandenen Text mit der geradegezogenen Seite', () => {
    const a = s('Mitte', 0, 0, 20);
    a.x = A4.breite / 2 - 10;
    a.oben = A4.hoehe / 2 - 5;
    const rechts = s('Rand', 0, 0, 20);
    rechts.x = A4.breite - 20;
    rechts.oben = A4.hoehe / 2 - 5;
    stueckeDrehen([a, rechts], 2, A4);
    expect(a.oben).toBeCloseTo(A4.hoehe / 2 - 5);
    expect(rechts.oben).toBeCloseTo(A4.hoehe / 2 - 5 - (A4.breite / 2 - 10) * Math.sin((2 * Math.PI) / 180));
  });
});
