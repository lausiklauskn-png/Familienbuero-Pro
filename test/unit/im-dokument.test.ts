// Familienbüro Pro: gescannte Seiten im schon importierten Dokument nachlesen (0.1.19). Alle Inhalte sind erfunden.
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { docxAus } from '../../lib/pdf-import/docx';
import { dokumentNachlesen, folienOhneText, hatUngelesene } from '../../lib/pdf-import/im-dokument';
import type { Seite, Zeile } from '../../lib/pdf-import/modell';
import { pptxAus } from '../../lib/pdf-import/pptx';
import { entpacken, zipLesen, zipSpeichern } from '../../lib/pdf-import/zip';

const zeile = (text: string, oben = 80): Zeile => ({ text, x: 60, oben, breite: 120, groesse: 14, schrift: 'sans' });
const BILD = (n: number) => new Uint8Array([0xff, 0xd8, n]);
const seite = (n: number, ...zeilen: Zeile[]): Seite => ({ breite: 595.3, hoehe: 841.9, zeilen, bild: BILD(n) });
const text = (b: Uint8Array, name = 'word/document.xml') => new TextDecoder().decode(zipLesen(b)[name]);
const worte = (b: Uint8Array) => [...text(b).matchAll(/<w:t[^>]*>([^<]*)/g)].map((m) => m[1]);
const aendern = (b: Uint8Array, von: string | RegExp, zu: string) => {
  const d = zipLesen(b),
    alt = new TextDecoder().decode(d['word/document.xml']),
    neu = alt.replace(von, zu);
  expect(neu).not.toBe(alt);
  return zipSpeichern({ ...d, 'word/document.xml': neu });
};
const gelesen = vi.fn(async (bild: Uint8Array, breite: number, hoehe: number) => ({
  breite,
  hoehe,
  bild: new Uint8Array([...bild, 99]),
  zeilen: [zeile(`Erkannt ${bild[2]}`), zeile('Zweite Zeile', 120)],
}));

describe('Scan-Seiten im Dokument nachlesen', () => {
  // Seite 1 und 3 sind ungelesene Scans, Seite 2 hat Text
  const docx = docxAus([seite(1), seite(2, zeile('Diese Seite hat schon ihren Text')), seite(3)], 'seitengetreu');

  it('ergänzt nur die ungelesenen Seiten, in der richtigen Reihenfolge, mit dem übermalten Bild', async () => {
    gelesen.mockClear();
    const r = await dokumentNachlesen(docx, gelesen);
    expect(r).toMatchObject({ offen: 2, gelesen: 2, gescheitert: 0 });
    expect(gelesen.mock.calls.map((c) => c[0][2])).toEqual([1, 3]);
    expect(gelesen.mock.calls[0][1]).toBeCloseTo(595.3, 1);
    expect(worte(r.bytes!)).toEqual([
      'Erkannt 1',
      'Zweite Zeile',
      'Diese Seite hat schon ihren Text',
      'Erkannt 3',
      'Zweite Zeile',
    ]);
    const xml = text(r.bytes!),
      d = zipLesen(r.bytes!),
      bezuege = text(r.bytes!, 'word/_rels/document.xml.rels');
    expect(xml.match(/w:type="page"/g)).toHaveLength(2);
    // Jedes gelesene Bild hängt am ersten Textrahmen seiner Seite und zeigt auf die übermalte Fassung
    for (const [n, alt] of [
      [1, 1],
      [2, 3],
    ]) {
      expect(xml).toContain(`r:embed="rIdGelesen${n}"`);
      expect(bezuege).toContain(`media/gelesen${n}.jpg`);
      expect([...d[`word/media/gelesen${n}.jpg`]]).toEqual([0xff, 0xd8, alt, 99]);
      expect(xml.slice(0, xml.indexOf(`rIdGelesen${n}"`)).lastIndexOf('<w:framePr')).toBeGreaterThan(
        xml.slice(0, xml.indexOf(`rIdGelesen${n}"`)).lastIndexOf('<w:p>'),
      );
    }
    // Danach gibt es nichts mehr zu lesen
    expect(hatUngelesene(docx)).toBe(true);
    expect(hatUngelesene(r.bytes!)).toBe(false);
  });

  it('behält alles, was seit dem Import dazukam, auch auf einer ungelesenen Seite', async () => {
    const notiz = '<w:p><w:r><w:t>Meine Notiz seit dem Import, länger als zwanzig Zeichen</w:t></w:r></w:p>';
    const geaendert = aendern(
      aendern(docx, 'schon ihren Text', 'einen korrigierten Text'),
      '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
      `${notiz}<w:p><w:r><w:br w:type="page"/></w:r></w:p>`,
    );
    const r = await dokumentNachlesen(geaendert, gelesen);
    expect(r.gelesen).toBe(2);
    expect(worte(r.bytes!)).toContain('Meine Notiz seit dem Import, länger als zwanzig Zeichen');
    expect(worte(r.bytes!)).toContain('Diese Seite hat einen korrigierten Text');
  });

  it('lässt Text stehen, den der Editor in denselben Lauf wie das Seitenbild geschrieben hat', async () => {
    const r = await dokumentNachlesen(aendern(docx, '</w:drawing>', '</w:drawing><w:t>Notiz von mir</w:t>'), gelesen);
    const absaetze = [...text(r.bytes!).matchAll(/<w:p>.*?<\/w:p>/gs)].map((m) => m[0]);
    const erste = absaetze.find((a) => a.includes('Erkannt 1'))!;
    expect(erste).toContain('rIdGelesen1');
    expect(erste).not.toContain('Notiz von mir');
    expect(worte(r.bytes!)).toContain('Notiz von mir');
  });

  it('eine gescheiterte Seite bleibt, wie sie ist; ein leeres Blatt ebenso', async () => {
    const r = await dokumentNachlesen(docx, async (bild, b, h) => (bild[2] === 1 ? null : gelesen(bild, b, h)));
    expect(r).toMatchObject({ offen: 2, gelesen: 1, gescheitert: 1 });
    expect(worte(r.bytes!)).not.toContain('Erkannt 1');
    const leer = await dokumentNachlesen(docx, async (bild, breite, hoehe) => ({
      breite,
      hoehe,
      bild: new Uint8Array(bild),
      zeilen: [],
    }));
    expect(leer).toEqual({ offen: 2, gelesen: 0, gescheitert: 0 });
  });

  it('rührt fremde Dokumente nicht an', async () => {
    gelesen.mockClear();
    // Ein Hintergrundbild, das nicht vom Import stammt; ein Brief ohne Bild; etwas, das keine Word-Datei ist
    const fremd = aendern(aendern(docx, 'name="Seite1"', 'name="Grafik 1"'), 'name="Seite3"', 'name="Seite drei"');
    for (const b of [fremd, docxAus([seite(1, zeile('Text'))], 'fliesstext')]) {
      expect(hatUngelesene(b)).toBe(false);
      expect((await dokumentNachlesen(b, gelesen)).bytes).toBeUndefined();
    }
    expect(hatUngelesene(new Uint8Array([1, 2, 3]))).toBe(false);
    expect(gelesen).not.toHaveBeenCalled();
  });

  it('erkennt gescannte Folien ohne Text', () => {
    expect(folienOhneText(pptxAus([seite(1), seite(2, zeile('Text'))]))).toBe(true);
    expect(folienOhneText(pptxAus([seite(1, zeile('Text'))]))).toBe(false);
  });
});

describe('ZIP lesen', () => {
  it('entpackt wie zlib: gespeichert, feste und eigene Codes, lange Wiederholungen', () => {
    const zufall = Uint8Array.from({ length: 70000 }, (_, i) => (i * 7919 + (i >> 3) * 31) & 255);
    const proben = [
      new Uint8Array(),
      new TextEncoder().encode('kurz'),
      new TextEncoder().encode('ab '.repeat(40000)),
      zufall,
    ];
    for (const p of proben)
      for (const wahl of [{ level: 0 }, { level: 9 }, { strategy: 4 }, { strategy: 2 }])
        expect(Buffer.from(entpacken(deflateRawSync(p, wahl), p.length)).equals(Buffer.from(p))).toBe(true);
  });
  it('meldet Beschädigtes, statt Falsches zu liefern', () => {
    const zip = zipSpeichern({ 'a.txt': 'Erfundener Inhalt' });
    expect(new TextDecoder().decode(zipLesen(zip)['a.txt'])).toBe('Erfundener Inhalt');
    const b = zip.slice();
    b[40] ^= 1; // ein Bit im Inhalt
    expect(() => zipLesen(b)).toThrow('beschädigt');
    expect(() => zipLesen(zip.slice(0, 60))).toThrow();
    expect(() => entpacken(deflateRawSync(Buffer.from('abcabcabc')).subarray(0, 3), 9)).toThrow();
  });
});
