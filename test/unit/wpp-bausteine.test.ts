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
    // Jede Datenbank, die ein Baustein anlegt, steht in der Tabelle der Brücke; sonst teilte er sie mit Workflow PDF Pro am selben Ursprung.
    const tabelle = lies('familienbuero/wfpdf/fb-wfpdf-bruecke.js').match(/var DBS = \{([^}]*)\}/)![1];
    const datenbanken: string[] = [];
    for (const n of SKRIPTE) {
      const text = lies(`${ZIEL}/${n}`);
      for (const m of text.matchAll(/indexedDB\s*\.\s*open\(\s*([^,)]+)/g)) {
        const wert = /^'[^']+'$/.test(m[1])
          ? m[1].slice(1, -1)
          : // Ab 1.0.33 darf eine Hülle den Namen vorgeben: `(…).striche || 'WPPStricheNotstand1'`.
            text.match(new RegExp(`\\b${m[1].trim()} = (?:[^;'\\n]*\\|\\| *)?'([^']+)'`))?.[1];
        expect(wert, `${n}: Name der Datenbank nicht gefunden (${m[1]})`).toBeTruthy();
        datenbanken.push(wert!);
      }
    }
    expect(datenbanken).toEqual(['WPPStricheNotstand1']);
    for (const name of datenbanken) expect(tabelle, name).toContain(name + ':');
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
    // Der Anschluss umhüllt PDFDocument.save und bereinigt schon abgelegte Dateien beim Lesen.
    expect(lies(`${ZIEL}/native-pdf-rein.js`)).toContain('window.WFPPdfRein.speichernUmhuellen()');
    // Freigegeben ist Fassung 9 (HS-WPP, 23.12.2026) mit genau diesen Prüfsummen; 1 bis 6 und 8 dürfen nicht hinaus.
    // Der Anschluss kam mit Workflow PDF Pro 1.0.37 (cd3b95df), geprüft mit 1.0.37, Prüfsumme bestätigt von HS-WPP am 28.12.2026: Er kennt jetzt auch
    // beschädigte Dokumente (S.kaputt) in der Frage vor dem Weitergeben; die Rechnung ist unverändert.
    const pins = JSON.parse(lies('familienbuero/wpp.herkunft.json')).dateien;
    expect(pins['pro-pdf-rein.js']).toBe('e0ad3d257e825dfdfd39a5a0584f6a906fc232a2ce53c5d117acdd98636bc828');
    expect(pins['native-pdf-rein.js']).toBe('abfff93752fa7c527713312d6615e0932d7b9e76cdde33a367cb3963eaa2cb0e');
  });

  it('kommen in den Bau', () => {
    const bau = lies('bin/build.sh');
    expect(bau).toContain('node bin/wpp-nachziehen.mjs --pruefen');
    expect(bau).toContain('cp -r "familienbuero/wpp" "$DIST_DIR/workflow-pdf/native"');
    expect(bau).toContain('fb-wpp-anschluss.js');
    expect(bau).toContain('fb-wpp-einstellungen.js');
  });
});
