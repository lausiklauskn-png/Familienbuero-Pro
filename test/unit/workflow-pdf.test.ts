import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { istGepatcht, patchImpressum, patchIndex, pruefen, VERDECKT } from '../../bin/wfpdf-nachziehen.mjs';

const wurzel = resolve(__dirname, '../..');
const lies = (pfad: string): string => readFileSync(resolve(wurzel, pfad), 'utf8');

/**
 * Familienbüro Pro: Workflow PDF liegt als eigener Teil daneben -- byte-gleich
 * aus dem Repo Workflow-PDF, gepflegt nur über bin/wfpdf-nachziehen.mjs.
 */
describe('Workflow PDF als eigener Teil', () => {
  it('stimmt Datei für Datei mit den Pins überein', () => {
    expect(pruefen(wurzel)).toEqual([]);
  });

  it('Gegenprobe: ein verändertes Byte im Klon wird rot', () => {
    // Kopie aus Verweisen auf die echten Dateien; nur die Datei mit dem geänderten Byte ist echt.
    const pins = JSON.parse(lies('familienbuero/workflow-pdf.herkunft.json')).dateien as Record<string, string>;
    const tmp = mkdtempSync(join(tmpdir(), 'wfpdf-gegen-'));
    try {
      mkdirSync(join(tmp, 'familienbuero'), { recursive: true });
      symlinkSync(
        resolve(wurzel, 'familienbuero/workflow-pdf.herkunft.json'),
        join(tmp, 'familienbuero/workflow-pdf.herkunft.json'),
      );
      const ziel = 'assets/lesekern/paddle-leser.js';
      expect(Object.keys(pins)).toContain(ziel);
      for (const rel of Object.keys(pins)) {
        const nach = join(tmp, 'familienbuero/workflow-pdf', rel);
        mkdirSync(dirname(nach), { recursive: true });
        const von = resolve(wurzel, 'familienbuero/workflow-pdf', rel);
        if (rel === ziel) {
          const b = readFileSync(von);
          b[b.length - 2] ^= 1;
          writeFileSync(nach, b);
        } else symlinkSync(von, nach);
      }
      expect(pruefen(tmp)).toEqual(['verändert: ' + ziel]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('Datenschutz: beschreibt die Maske, „Mit KI erkennen“ ist aus; fehlt eine Stelle, bricht der Nachzug ab', () => {
    const seite = lies('familienbuero/workflow-pdf/impressum.html');
    expect(seite).toContain(VERDECKT);
    expect(seite).not.toContain('im Klartext hinaus');
    expect(seite).toContain("window.WFP={wegeAus:['kiErkennen']}");
    expect(lies('familienbuero/wfpdf/fb-wfpdf-bruecke.js')).toContain("W.WFP.wegeAus = ['kiErkennen'];");
    // Gegenprobe: eine schon angepasste oder anders gebaute Seite wird nicht still durchgelassen.
    expect(() => patchImpressum(seite)).toThrow(/Klartext/);
  });

  it('bringt das Embedding für die Bedeutungssuche mit, lässt aber den Mycel-Knoten weg', () => {
    // vendor/sbkim/ fehlte zuerst: die Ausschlussregel galt für jeden Ordner namens „sbkim“,
    // gemeint ist nur der Mycel-Knoten ganz oben. Ohne die zwei Dateien lädt das Modell nicht.
    const pins = JSON.parse(lies('familienbuero/workflow-pdf.herkunft.json')).dateien;
    expect(Object.keys(pins)).toContain('vendor/sbkim/03_embedding.js');
    expect(Object.keys(pins)).toContain('vendor/sbkim/04_match.js');
    expect(Object.keys(pins).some((pfad) => pfad.startsWith('sbkim/'))).toBe(false);
    expect(lies('familienbuero/workflow-pdf/assets/app.js')).toContain("skriptLaden('vendor/sbkim/03_embedding.js");
  });

  it('behält seine eigene Lizenz und trägt nur die kontrollierte Abweichung in index.html', () => {
    expect(lies('familienbuero/workflow-pdf/LICENSE')).toContain('Nutzungslizenz');
    const index = lies('familienbuero/workflow-pdf/index.html');
    expect(istGepatcht(index)).toBe(true);
    // Ein zweites Mal darf der Patch nicht greifen.
    expect(() => patchIndex(index)).toThrow();
  });

  it('kommt in den Bau und hat eine Kachel auf der Startseite', () => {
    const bau = lies('bin/build.sh');
    expect(bau).toContain('node bin/wfpdf-nachziehen.mjs --pruefen');
    expect(bau).toContain('fb-wfpdf-bruecke.js');
    expect(lies('familienbuero/start.html')).toContain('href="./workflow-pdf/index.html"');
  });

  it('hält den Klon von fremden Vorräten und Datenbanken am selben Ursprung fern', () => {
    const bruecke = lies('familienbuero/wfpdf/fb-wfpdf-bruecke.js');
    expect(bruecke).toContain("'FamilienbueroWFPDF1'");
    expect(bruecke).toContain('SWC.register = function');
    expect(bruecke).toContain('CS.keys = function');
  });

  it('hat keinen eigenen Stapel- oder Lesekern-Anschluss neben dem des Klons', () => {
    // Workflow PDF bringt „Stapel prüfen“ und den Lesekern selbst mit. Ein zweiter Anschluss im Familienbüro
    // umhüllte Tesseract doppelt und zeigte zwei Stapel-Werkzeuge.
    for (const datei of [
      'familienbuero/wfpdf/fb-wfpdf-bruecke.js',
      'familienbuero/wfpdf/fb-wfpdf-thema.css',
      'bin/wfpdf-nachziehen.mjs',
    ]) {
      expect(lies(datei), datei).not.toMatch(
        /WFPLesekern|WFPPaddleLeser|WFPSeitePutzen|WFP\.Stapel|tesseractAnbinden|createWorker/,
      );
    }
    const index = lies('familienbuero/workflow-pdf/index.html');
    for (const skript of ['assets/stapel.js', 'assets/lesekern-anschluss.js', 'assets/lesekern/seite-putzen.js']) {
      expect(index.split('src="' + skript).length - 1, skript).toBe(1);
    }
  });

  it('benennt jede Datenbank des Klons um (sonst teilt er sie mit der Web-App Workflow PDF)', () => {
    // Workflow PDF 1.2.0 legt für „Stapel prüfen“ eine zweite Datenbank an. Jeder Name, den der Klon
    // öffnet, muss in der Tabelle der Brücke stehen.
    const pins = JSON.parse(lies('familienbuero/workflow-pdf.herkunft.json')).dateien as Record<string, string>;
    const namen = new Set<string>();
    for (const pfad of Object.keys(pins).filter((p) => p.endsWith('.js'))) {
      const text = lies('familienbuero/workflow-pdf/' + pfad);
      for (const m of text.matchAll(/(?:DB_?NAME|DBNAME)\s*=\s*'([^']+)'/g)) namen.add(m[1]);
      for (const m of text.matchAll(/indexedDB\.open\('([^']+)'/g)) namen.add(m[1]);
    }
    expect([...namen]).toContain('WorkflohPDF1');
    const bruecke = lies('familienbuero/wfpdf/fb-wfpdf-bruecke.js');
    const tabelle = bruecke.match(/var DBS = \{([^}]*)\}/);
    expect(tabelle).not.toBeNull();
    for (const name of namen) expect(tabelle![1], name).toContain(name + ':');
  });

  it('die Hülle ersetzt oder umhüllt die Ablage des Klons nicht (sonst müsste sie „DB.aendern“ anbieten)', () => {
    // Workflow PDF 1.2.5: DB.aendern(store, id, fn) nimmt eine Funktion. Ein Tor, das DB-Methoden über eine feste
    // Liste oder structuredClone weiterreicht, ließe sie fallen. Die Brücke benennt nur die Datenbanken um.
    const ersetzt = /WFP\.DB\b|WFP\s*\[\s*['"]DB['"]\s*\]|structuredClone/;
    for (const datei of ['familienbuero/wfpdf/fb-wfpdf-bruecke.js', 'bin/wfpdf-nachziehen.mjs']) {
      expect(lies(datei), datei).not.toMatch(ersetzt);
    }
    // Gegenprobe: so ein Tor würde gefunden.
    expect('const o = WFP.DB; WFP.DB = { get: (...a) => o.get(...structuredClone(a)) };').toMatch(ersetzt);
    expect(lies('familienbuero/workflow-pdf/assets/db.js')).toMatch(/const DB = \{\s*aendern,/);
  });
});

describe('Kein KI-Richter und kein Mycel im Klon (22.12.2026)', () => {
  const klon = resolve(__dirname, '../../familienbuero/workflow-pdf');
  // Der Richter sendet Frage und Treffer-Titel im Klartext. Er sitzt in Modul 04, angestoßen vom Mycel-Fenster (Modul 23).
  const ruftRichter = (text: string) => /\b(?:hybridMatch|queryLocalJudged|explainMatchLLM)\b/.test(text);
  it('Modul 23 fehlt, der Knoten wird nicht geladen, und keine Datei ruft den Richter in Modul 04 auf', () => {
    expect(existsSync(resolve(klon, 'sbkim'))).toBe(false);
    const dateien = readdirSync(resolve(klon, 'assets'), { recursive: true, encoding: 'utf8' })
      .filter((n) => /\.m?js$/.test(n))
      .map((n) => `assets/${n}`);
    expect(dateien.length).toBeGreaterThan(10);
    for (const n of ['index.html', ...dateien]) {
      const text = readFileSync(resolve(klon, n), 'utf8');
      // Seit Kern 1.2.9 sperrt eine eigene Datei die Aufrufe; was sie tut, prüft der nächste Fall.
      if (n !== 'assets/richter-sperre.js') expect(ruftRichter(text), n).toBe(false);
      // Die Startdatei des Knotens liegt byte-gleich im Klon; sie nennt sich nur selbst.
      if (n !== 'assets/sbkim-init.js')
        expect(text, n).not.toMatch(/(?:src\s*=|import)[^\n]{0,80}(?:sbkim-init|23_rendezvous)/);
    }
    // Gegenproben: das Modul trägt die Aufrufe, und die Quelle von Workflow PDF lüde den Knoten.
    expect(ruftRichter(readFileSync(resolve(klon, 'vendor/sbkim/04_match.js'), 'utf8'))).toBe(true);
    expect('<script defer src="assets/sbkim-init.js?v=1"></script>').toMatch(/src\s*=[^\n]{0,80}sbkim-init/);
  });

  it('der Riegel des Kerns steht vor allen anderen Skripten und sperrt Modul 04, egal wann es kommt', async () => {
    const html = readFileSync(resolve(klon, 'index.html'), 'utf8'),
      eigene = [...html.matchAll(/<script defer src="(assets\/[^"?]+|\.\.\/[^"?]+)/g)].map((m) => m[1]);
    expect(eigene[0]).toBe('assets/richter-sperre.js');
    const W: Record<string, unknown> = {};
    new Function('window', readFileSync(resolve(klon, 'assets/richter-sperre.js'), 'utf8'))(W);
    let gerufen = 0;
    const modul = {
      hybridMatch: () => gerufen++,
      explainMatchLLM: () => gerufen++,
      queryLocalJudged: () => gerufen++,
      queryLocal: () => ['Treffer am Gerät'],
    };
    W.SbkimMatch = modul;
    const m = W.SbkimMatch as Record<string, (...a: unknown[]) => Promise<Record<string, unknown>>>;
    expect((await m.hybridMatch('Frage')).available).toBe(false);
    expect((await m.explainMatchLLM('Frage')).available).toBe(false);
    expect(await m.queryLocalJudged('Frage', 3)).toMatchObject({ judged: false, candidates: ['Treffer am Gerät'] });
    expect(gerufen).toBe(0);
  });
});
