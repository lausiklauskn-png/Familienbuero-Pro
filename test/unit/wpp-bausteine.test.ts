import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { istGepatcht, wppSkripte, wppStile } from '../../bin/wfpdf-nachziehen.mjs';
import { SKRIPTE, ZIEL, pruefen } from '../../bin/wpp-nachziehen.mjs';

const wurzel = resolve(__dirname, '../..');
const lies = (pfad: string): string => readFileSync(resolve(wurzel, pfad), 'utf8');
const index = lies('familienbuero/workflow-pdf/index.html');

/** Familienbüro Pro: Dokumentansicht und Schutz vor Datenverlust aus Workflow PDF Pro, byte-gleich mit Pin. */
describe('Bausteine aus Workflow PDF Pro', () => {
  it('stimmen Datei für Datei mit den Pins überein', () => {
    expect(pruefen(wurzel)).toEqual([]);
  });

  it('Gegenprobe: ein verändertes Byte und eine fremde Datei werden rot', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'wpp-gegen-'));
    try {
      for (const p of [ZIEL, 'familienbuero/wpp.herkunft.json'])
        cpSync(resolve(wurzel, p), join(tmp, p), { recursive: true });
      const datei = join(tmp, ZIEL, 'native-ocr.js');
      const b = readFileSync(datei);
      b[b.length - 2] ^= 1;
      writeFileSync(datei, b);
      writeFileSync(join(tmp, ZIEL, 'eigenes.js'), '');
      expect(pruefen(tmp)).toEqual(['verändert: native-ocr.js', 'zusätzlich: eigenes.js']);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('stehen im Klon in der Reihenfolge der Quelle: Schutz zuerst, dann die Ansicht, dann app.js', () => {
    expect(istGepatcht(index)).toBe(true);
    const lage = [...SKRIPTE.map((n: string) => `native/${n}?v=`), 'assets/app.js?v='].map((s) => index.indexOf(s));
    expect(lage.every((n) => n > 0)).toBe(true);
    expect(lage).toEqual([...lage].sort((a, b) => a - b));
    // Die Farben des Familienbüros kommen nach den Stilen der Bausteine.
    expect(index.indexOf(wppStile())).toBeLessThan(index.indexOf('fb-wfpdf-thema.css'));
    // Gegenprobe: fehlt ein Skript oder zeigt es auf einen alten Stand, gilt der Klon als nicht vollständig.
    expect(istGepatcht(index.replace(wppSkripte().split('\n')[1] + '\n', ''))).toBe(false);
    expect(istGepatcht(index.replace(/(native-dokument\.js\?v=)\w+/, '$1alt'))).toBe(false);
  });

  it('jeder gemerkte Schlüssel bekommt das Präfix des Familienbüros', () => {
    const namen = SKRIPTE.flatMap((n: string) =>
      [...lies(`${ZIEL}/${n}`).matchAll(/(?:KEY|SCHLUESSEL|MERK|SCHRIFT) = '([^']+)'/g)].map((m) => m[1]),
    );
    expect(namen).toEqual(
      expect.arrayContaining([
        'wpp_ocr_v1',
        'wpp_werkzeugleiste_v1',
        'wpp_zusammen_v1',
        'pro_schrift_v1',
        'wpp_einst_offen_v1',
      ]),
    );
    const praefixe = [...lies('familienbuero/wfpdf/fb-wfpdf-bruecke.js').matchAll(/KEY_ALT\d? = '([^']+)'/g)].map(
      (m) => m[1],
    );
    for (const name of namen)
      expect(
        praefixe.some((p) => name.startsWith(p)),
        name,
      ).toBe(true);
    // Eigene Datenbanken legen die Bausteine nicht an (sie müssten sonst in die Tabelle der Brücke).
    for (const n of SKRIPTE) expect(lies(`${ZIEL}/${n}`), n).not.toContain('indexedDB');
  });

  it('jede Stelle, die pdf-lib lädt, trägt auch den Baustein „PDFs ohne Reste“', () => {
    const html = readdirSync(resolve(wurzel, 'familienbuero'), { recursive: true })
      .map(String)
      .filter((p) => p.endsWith('.html'));
    const mitPdfLib = html.filter((p) => lies(`familienbuero/${p}`).includes('pdf-lib.min.js'));
    expect(mitPdfLib.map((p) => p.split('\\').join('/'))).toEqual(['workflow-pdf/index.html']);
    expect(index).toMatch(
      /native\/pro-pdf-rein\.js\?v=\w+"><\/script>\n<script defer src="native\/native-pdf-rein\.js/,
    );
    // Fassung 1 aus Workflow PDF Pro; der Anschluss umhüllt PDFDocument.save und bereinigt schon abgelegte Dateien beim Lesen.
    expect(lies(`${ZIEL}/native-pdf-rein.js`)).toContain('speichernUmhuellen(window.PDFLib)');
  });

  it('kommen in den Bau', () => {
    const bau = lies('bin/build.sh');
    expect(bau).toContain('node bin/wpp-nachziehen.mjs --pruefen');
    expect(bau).toContain('cp -r "familienbuero/wpp" "$DIST_DIR/workflow-pdf/native"');
    expect(bau).toContain('fb-wpp-anschluss.js');
    expect(bau).toContain('fb-wpp-einstellungen.js');
  });
});
