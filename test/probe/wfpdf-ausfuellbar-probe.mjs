// Familienbüro Pro: „Teilen → Ausfüllbar“ aus der Bibliothek des PDF-Teils (28.12.2026). Seit Kern 1.2.20 gelten Dokumente ohne Seitenangaben;
// bis Workflow PDF Pro 1.0.38 gingen sie ohne einen einzigen Eintrag hinaus, ohne dass die App etwas sagte. Alles erfunden.
//   PROBE_URL=http://localhost:4173/workflow-pdf/index.html node test/probe/wfpdf-ausfuellbar-probe.mjs
// Vorbild: tools/native/test-kaputt.mjs, Fall K, in Workflow PDF Pro. Am Ende Gegenproben: ohne das Nachsehen und ohne den Hinweis wird es rot.
import { chromium } from '@playwright/test';

const URL_ = process.env.PROBE_URL || 'http://localhost:4173/workflow-pdf/index.html';
let gruen = 0;
let rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});
const ALLE = 'Erika Musterfrau|Zweitname';

async function lauf(sag, breite, ersatz = []) {
  const c = await browser.newContext({ viewport: { width: breite, height: 800 }, locale: 'de-DE' });
  await c.route(/^https:\/\//, (r) => r.abort());
  if (ersatz.length)
    await c.route('**/native/native-dokument.js*', async (r) => {
      const a = await r.fetch();
      let s = await a.text();
      for (const [alt, neu] of ersatz) {
        if (s.split(alt).length !== 2) throw new Error('toter Anker: ' + alt);
        s = s.replace(alt, () => neu);
      }
      return r.fulfill({ response: a, body: s });
    });
  await c.addInitScript(() => localStorage.setItem('wpp_ocr_v1', 'aus'));
  const pg = await c.newPage();
  const fehler = [];
  pg.on('pageerror', (e) => fehler.push(String(e)));
  await pg.goto(URL_);
  await pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.WPPDokument && window.WPPLuecken, null, {
    timeout: 30000,
  });
  const id = await pg.evaluate(async () => {
    const L = window.PDFLib;
    const d = await L.PDFDocument.create();
    const f = await d.embedFont(L.StandardFonts.Helvetica);
    for (let i = 0; i < 3; i++)
      d.addPage([595, 842]).drawText('Erfundene Seite ' + (i + 1), { x: 50, y: 780, font: f });
    const [n] = await window.__wfpdf.importDateien([new File([await d.save()], 'Erfundenes Formular.pdf')], null, {
      still: true,
    });
    await window.WPPDocAendern(n.id, (x) => {
      const feld = (i, value) => ({
        id: 'f' + i,
        type: 'text',
        page: i,
        x: 10,
        y: 60,
        w: 40,
        h: 3,
        label: 'Feld ' + i,
        value,
      });
      x.fields = [feld(0, 'Erika Musterfrau'), feld(2, 'Zweitname')];
    });
    window.__raus = [];
    const neu = (k, value) => Object.defineProperty(navigator, k, { configurable: true, value });
    neu('canShare', () => true);
    neu('share', async (a) => {
      for (const x of a.files) window.__raus.push(new Uint8Array(await x.arrayBuffer()));
    });
    const P = window.pdfjsLib;
    window.__lib = (g) => {
      window.pdfjsLib = new Proxy(P, { get: (t, k) => (k === 'getDocument' && g ? g : t[k]) });
    };
    window.__langsam = () =>
      window.__lib((...a) => ({
        promise: new Promise((r) => (window.__weiter = r)).then(() => P.getDocument(...a).promise),
      }));
    return n.id;
  });
  await pg.waitForFunction(() => !window.__wfpdf.eingang.PRUEF.laufend.size, null, { timeout: 30000 });
  // Wie gleich nach dem Start: der Kern hat die Lücke im Speicher schon zu [] gemacht, die PDF aber noch nicht geöffnet
  const luecke = () =>
    pg.evaluate(async (id) => {
      const d = await window.WFP.DB.get('docs', id);
      delete d.pages;
      await window.WFP.DB.put('docs', d);
      window.__wfpdf.S.docs.find((x) => x.id === id).pages = [];
    }, id);
  const teilen = async (vorher) => {
    const k = `#dokGitter .dok[data-id="${id}"] [data-teilen]`;
    await pg.waitForSelector(k, { state: 'attached' });
    if (vorher) await vorher();
    await pg.locator(k).evaluate((b) => b.click());
    await pg.click('#wppFormWahl [data-form="ausfuellbar"]');
  };
  const raus = () => pg.evaluate(() => window.__raus.length);
  const warten = (fn, arg) =>
    pg.waitForFunction(fn, arg, { timeout: 8000 }).then(
      () => true,
      () => false,
    );
  const werte = () =>
    pg.evaluate(async () => {
      const p = await window.PDFLib.PDFDocument.load(window.__raus.at(-1) || new Uint8Array());
      return p
        .getForm()
        .getFields()
        .map((f) => f.getText?.() || '')
        .sort()
        .join('|');
    });
  const frage = pg.locator('.wpp-ausgabe-hinweise');

  await teilen(luecke);
  let da = await warten(() => window.__raus.length === 1);
  let w = da ? await werte() : 'nichts geteilt';
  sag(w === ALLE, `${breite}: sofort geteilt, alle Einträge in der Datei → ${w}`);

  // Langsames Lesen, und die Liste der Bibliothek wird inzwischen neu geladen
  const vor = await raus();
  await pg.evaluate(() => window.__langsam());
  await teilen(luecke);
  await warten(() => window.__weiter);
  const still = (await raus()) === vor;
  await pg.evaluate(() => {
    window.__wfpdf.S.docs = window.__wfpdf.S.docs.map((d) => structuredClone(d));
    window.__lib(null);
    window.__weiter?.();
  });
  da = await warten((n) => window.__raus.length > n, vor);
  w = da ? await werte() : 'nichts geteilt';
  sag(still && w === ALLE, `${breite}: langsames Lesen: wartet, dann vollständig → ${w}`);

  // Die PDF lässt sich nicht öffnen: ein Satz, nie ein leeres Formular
  const n = await raus();
  await pg.evaluate(() => window.__lib(() => ({ promise: Promise.reject(new Error('gestellt')) })));
  await teilen(luecke);
  const satz = await warten(() => /ließen sich nicht lesen/.test(document.getElementById('toast').textContent));
  sag(satz && (await raus()) === n, `${breite}: PDF nicht zu lesen: gesagt, nichts geteilt`);

  // Falsch gemerkte Seiten: der Hinweis steht VOR dem Teilen da
  await pg.evaluate(async (id) => {
    window.__lib(null);
    await window.WPPDocAendern(id, (d) => {
      d.pages = [{ w: 595, h: 842, t: [1, 0, 0, -1, 0, 842], rot: 0 }];
    });
  }, id);
  await teilen();
  const steht = await frage.waitFor({ timeout: 8000 }).then(
    () => true,
    () => false,
  );
  const text = steht ? await frage.innerText() : '';
  sag(/1 Eintrag fehlt in der Ausgabe/.test(text), `${breite}: Hinweis vor dem Teilen → ${text.split('\n').join(' ')}`);
  if (steht) {
    const q = await frage.locator('.dlg').boundingBox();
    sag(q.x >= 0 && q.x + q.width <= breite, `${breite}: Fenster ganz im Bild`);
    await frage.locator('[data-n]').click();
    await pg.waitForTimeout(300);
    sag((await raus()) === n, `${breite}: Abbrechen teilt nichts`);
  }
  sag(fehler.length === 0, `${breite}: keine Skriptfehler ${fehler.join(' ')}`);
  await c.close();
}

await Promise.all([lauf(soll, 360), lauf(soll, 1280)]);
const NACHSEHEN = ['if ((d.fields || []).length) d = await mitSeiten(d);', ''];
const HINWEIS = ['if (!await hinweisFrage(liste.map(', 'if (false && !await hinweisFrage(liste.map('];
for (const [name, ersatz, muster] of [
  ['ohne Nachsehen', [NACHSEHEN, HINWEIS], /sofort geteilt/],
  ['ohne Hinweis', [HINWEIS], /Hinweis vor dem Teilen/],
]) {
  const falsch = [];
  await lauf((ok, satz) => void (ok || falsch.push(satz)), 1280, ersatz);
  soll(
    falsch.some((x) => muster.test(x)),
    `Gegenprobe ${name}: ${falsch[0] || 'nicht bemerkt'}`,
  );
}
await browser.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
