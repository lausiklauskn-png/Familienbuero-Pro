// Familienbüro Pro: Probe der zwei Funde gegen Datenverlust aus Workflow PDF 1.2.5 im eingebetteten Klon.
// Dazu 1.2.6: lange Arbeit im Hintergrund schreibt über „WFP.dokSetzen“ nur ihre eigenen Angaben.
// Aufruf: gebauten Stand ausliefern (`node bin/einfacher-server.mjs dist`, Port 4173), dann
//   PROBE_URL=http://localhost:4173/workflow-pdf/index.html node test/probe/wfpdf-datenverlust-probe.mjs
// Prüft in der Hülle (mit Brücke): „DB.aendern“ ist da, schreibt in die Datenbank des Familienbüros und verliert bei
// gleichzeitigen Änderungen nichts; „Seite anhängen“ überschreibt beim Wechsel des Dokuments nicht das andere.
// Gegenproben: ohne Brücke, mit get/put statt aendern, mit app.js von VOR_STAND (Workflow PDF 1.2.2). Alles erfunden.
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const URL_ = process.env.PROBE_URL || 'http://localhost:4173/workflow-pdf/index.html';
// Letzter Stand des Familienbüros mit Workflow PDF 1.2.2 im Klon (0.1.13).
const VOR_STAND = '623f647';
const altApp = execFileSync('git', ['show', `${VOR_STAND}:familienbuero/workflow-pdf/assets/app.js`], {
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024,
});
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
const fehler = [];

// `kern`: „Seite anhängen“ geht den Weg des Kerns. Sonst fängt die Dokumentansicht aus Workflow PDF Pro (familienbuero/wpp/)
// die Dateiwahl vorher ab (Schalter des Bausteins für Gegenproben) – beide Wege müssen B in Ruhe lassen.
async function seite({ ohneBruecke = false, alt = false, kern = false } = {}) {
  const c = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => fehler.push(String(e)));
  // Knopf „OCR“ aus: die kurzen erfundenen Seiten gelten sonst als Scan, und die Textschicht änderte die Bytes ebenfalls.
  await pg.addInitScript(() => localStorage.setItem('fb_wpp_ocr_v1', 'aus'));
  if (kern) await pg.addInitScript(() => (window.__dokAlt = { anhaengenKern: true }));
  if (ohneBruecke)
    await pg.route('**/fb-wfpdf-bruecke.js*', (r) =>
      r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }),
    );
  if (alt)
    await pg.route('**/workflow-pdf/assets/app.js*', (r) =>
      r.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: altApp }),
    );
  await pg.goto(URL_);
  await pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.pdfjsLib, null, { timeout: 30000 });
  return { c, pg };
}

async function aendernProbe(ohneBruecke) {
  const { c, pg } = await seite({ ohneBruecke });
  const r = await pg.evaluate(async () => {
    const D = window.WFP.DB;
    const da = typeof D.aendern === 'function';
    await D.put('docs', { id: 'erfunden-1', name: 'Erfunden', pages: [], fields: [], zahl: 0 });
    const hoch = (d) => {
      d.zahl += 1;
    };
    await Promise.all(Array.from({ length: 20 }, () => D.aendern('docs', 'erfunden-1', hoch)));
    const mit = (await D.get('docs', 'erfunden-1')).zahl;
    // Gegenprobe: derselbe Lauf mit get und put von Hand verliert Änderungen. (`WFP.dbAendern` reiht sie seit Kern 1.2.8 selbst auf.)
    const vonHand = async () => {
      const d = await D.get('docs', 'erfunden-1');
      hoch(d);
      await D.put('docs', d);
    };
    await Promise.all(Array.from({ length: 20 }, vonHand));
    return { da, mit, ohne: (await D.get('docs', 'erfunden-1')).zahl - mit };
  });
  const draussen = await c.newPage();
  await draussen.goto(new URL('../sprache.html', URL_).href);
  r.lage = await draussen.evaluate(async () => {
    const namen = (await indexedDB.databases()).map((d) => d.name);
    const lies = (name) =>
      new Promise((ok) => {
        if (!namen.includes(name)) return ok(null);
        const q = indexedDB.open(name);
        q.onsuccess = () => {
          const g = q.result.transaction('docs').objectStore('docs').get('erfunden-1');
          g.onsuccess = () => (q.result.close(), ok(g.result ? g.result.zahl : 0));
        };
      });
    return { fb: await lies('FamilienbueroWFPDF1'), fremd: await lies('WorkflohPDF1') };
  });
  await c.close();
  return r;
}

// 1.2.6: eine lange Arbeit im Hintergrund hält einen alten Stand, währenddessen speichern Nutzer (Name) und Baustein der
// Dokumentansicht (WPPDocAendern, Feldwert). `ganz` = Gegenprobe: der alte Stand wird als Ganzes zurückgeschrieben.
async function hintergrundProbe(ganz) {
  const { c, pg } = await seite();
  const r = await pg.evaluate(async (ganz) => {
    const D = window.WFP.DB;
    const S = window.__wfpdf.S;
    const id = 'erfunden-2';
    const feld = { id: 'f1', value: '' };
    await D.put('docs', { id, name: 'Alt', pages: [], fields: [feld] });
    const alt = await D.get('docs', id);
    await window.WFP.dokSetzen(S, D, id, (x) => {
      x.name = 'Neu benannt';
    });
    await window.WPPDocAendern(id, (x) => {
      x.fields[0].value = 'Mara Testfeld';
    });
    if (ganz) await D.put('docs', Object.assign(alt, { stapelGeprueft: 'ja' }));
    else
      await window.WFP.dokSetzen(S, D, id, (x) => {
        x.stapelGeprueft = 'ja';
      });
    const n = await D.get('docs', id);
    return [n.name, n.fields[0].value, n.stapelGeprueft].join(' | ');
  }, ganz);
  await c.close();
  return r;
}

// Seite an A anhängen, während B geöffnet wird: die Reihenfolge wird erzwungen (PDF bauen wartet, bis B offen ist).
async function anhangProbe(opt) {
  const { c, pg } = await seite(opt);
  const r = await pg.evaluate(async () => {
    const bis = async (f) => {
      const t = Date.now();
      while (Date.now() - t < 20000) {
        if (await f()) return true;
        await new Promise((x) => setTimeout(x, 25));
      }
      return false;
    };
    const datei = async (name, seiten) => {
      const doc = await PDFLib.PDFDocument.create();
      for (let i = 0; i < seiten; i++) doc.addPage([595, 842]).drawText(`${name} erfunden`, { x: 60, y: 760 });
      return new File([await doc.save()], `${name}.pdf`, { type: 'application/pdf' });
    };
    const w = window.__wfpdf;
    const neu = async (n, s) => (await w.importDateien([await datei(n, s)], null, { still: true }))[0].id;
    const a = await neu('Akte-A', 1);
    const b = await neu('Akte-B', 2);
    const bytes = async (id) => (await window.WFP.DB.getFile(id)).join(',');
    const vorher = { a: await bytes(a), b: await bytes(b) };
    const offen = async (id) => {
      w.oeffneDok(id);
      return bis(() => w.S.doc && w.S.doc.id === id && w.S.pdf && w.S.pdf.numPages === w.S.doc.pages.length);
    };
    await offen(a);
    const anhang = await datei('Anhang', 1);
    const P = PDFLib.PDFDocument.prototype;
    const save = P.save;
    let los;
    let erreicht = false;
    const warten = new Promise((x) => (los = x));
    P.save = function (...args) {
      P.save = save;
      erreicht = true;
      return warten.then(() => save.apply(this, args));
    };
    const dt = new DataTransfer();
    dt.items.add(anhang);
    const inp = document.getElementById('inAnhang');
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change'));
    await bis(() => erreicht);
    const bOffen = await offen(b);
    los();
    // Fertig ist es, wenn sich A ODER B geändert hat; auf einem langsamen Rechner dauert das länger als zwei Sekunden. Der Weg des Kerns
    // ändert bei einem Wechsel nichts: dort wird die ganze Zeit gewartet.
    for (let i = 0; i < 40 && (await bytes(a)) === vorher.a && (await bytes(b)) === vorher.b; i++)
      await new Promise((x) => setTimeout(x, 250));
    await new Promise((x) => setTimeout(x, 1500));
    return { erreicht, bOffen, aGleich: (await bytes(a)) === vorher.a, bGleich: (await bytes(b)) === vorher.b };
  });
  await c.close();
  return r;
}

const [hinter, hinterAlt] = await Promise.all([hintergrundProbe(false), hintergrundProbe(true)]);
soll(hinter === 'Neu benannt | Mara Testfeld | ja', `Arbeit im Hintergrund nimmt nichts zurück (${hinter})`);
soll(hinterAlt === 'Alt |  | ja', `Gegenprobe: der ganze alte Stand nähme Name und Eintrag zurück (${hinterAlt})`);
const mitBruecke = await aendernProbe(false);
soll(mitBruecke.da, 'in der Hülle: „DB.aendern“ ist da');
soll(mitBruecke.mit === 20, `20 gleichzeitige Änderungen, keine verloren (${mitBruecke.mit})`);
soll(
  mitBruecke.ohne < 20,
  `Gegenprobe: get und put einzeln verlieren Änderungen (${mitBruecke.ohne} von 20, rot erwartet → hier grün)`,
);
soll(
  mitBruecke.lage.fb > 0 && mitBruecke.lage.fremd === null,
  `„aendern“ schreibt in FamilienbueroWFPDF1, nicht in WorkflohPDF1 (${JSON.stringify(mitBruecke.lage)})`,
);
const ohneBruecke = await aendernProbe(true);
soll(
  ohneBruecke.lage.fremd > 0 && ohneBruecke.lage.fb === null,
  `Gegenprobe: ohne Brücke schreibt „aendern“ in die Datenbank der Web-App (${JSON.stringify(ohneBruecke.lage)})`,
);
const neu = await anhangProbe({ kern: true });
soll(neu.erreicht && neu.bOffen, 'Seite anhängen: Wechsel zu B während des Bauens ist erzwungen');
soll(neu.aGleich && neu.bGleich, `Weg des Kerns: beim Wechsel bleiben A und B byte-gleich (${JSON.stringify(neu)})`);
const ansicht = await anhangProbe({});
soll(
  ansicht.erreicht && ansicht.bOffen && !ansicht.aGleich && ansicht.bGleich,
  `Weg der Dokumentansicht: A bekommt die Seite trotz Wechsel, B bleibt byte-gleich (${JSON.stringify(ansicht)})`,
);
const vorStand = await anhangProbe({ alt: true, kern: true });
soll(
  vorStand.erreicht && !vorStand.bGleich,
  `Gegenprobe: mit app.js aus 1.2.2 wird B überschrieben (rot erwartet → hier grün) (${JSON.stringify(vorStand)})`,
);
soll(fehler.length === 0, `keine Seitenfehler${fehler.length ? ': ' + fehler.join(' | ') : ''}`);

await browser.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
