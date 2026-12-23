// Familienbüro Pro: Schriftart, Größe, Fett und Kursiv eines Scans kommen im Schreibprogramm an (für 0.1.19). Ein erfundener Brief,
// jede Zeile in einer bekannten Schrift, als Bild in einer PDF; gelesen mit dem echten Lesekern und dem Textkern aus Workflow PDF Pro.
// Aufruf: gebauten Stand mit Textkern (Bausteine ab 1.0.33) ausliefern, dann
//   PROBE_BASIS=http://localhost:4173 [FOTOS=/pfad] node test/probe/ocr-schriften-probe.mjs
// Gegenproben: ohne Textkern bleibt alles Arial, der Text ist trotzdem da.
import { chromium } from '@playwright/test';

const BASIS = process.env.PROBE_BASIS || 'http://localhost:4173';
let gruen = 0;
let rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
// Text, Schriftdatei, Größe in Punkt, erwartet: Name im Dokument, fett, kursiv.
const ZEILEN = [
  ['Stadtwerke Musterstadt am Lindenplatz', 'LiberationSans-Bold', 18, 'Arial', true, false],
  ['Ihr Schreiben vom vergangenen Montag', 'LiberationSerif-Bold', 13, 'Times New Roman', true, false],
  ['Wir haben Ihren Antrag erhalten und geprüft', 'LiberationSerif-Regular', 12, 'Times New Roman', false, false],
  ['Der neue Abschlag gilt ab dem ersten Februar', 'LiberationSans-Regular', 12, 'Arial', false, false],
  ['Bitte bewahren Sie dieses Schreiben gut auf', 'LiberationSerif-Italic', 12, 'Times New Roman', false, true],
  ['Vorgang Nummer 4711 Abteilung Kundendienst', 'LiberationMono-Regular', 11, 'Courier New', false, false],
  ['Mit freundlichen Grüßen aus dem Rathaus', 'Carlito-Regular', 12, 'Calibri', false, false],
];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});

const bau = await browser.newPage();
await bau.goto(`${BASIS}/workflow-pdf/index.html`);
await bau.waitForFunction(() => window.PDFLib, null, { timeout: 30000 });
const pdf = Buffer.from(
  await bau.evaluate(async (zeilen) => {
    const m = 1240 / 595.28;
    const cv = document.createElement('canvas');
    [cv.width, cv.height] = [1240, 1754];
    const x = cv.getContext('2d');
    x.fillStyle = '#f6f3ec';
    x.fillRect(0, 0, 1240, 1754);
    x.fillStyle = '#1a1a1a';
    let y = 220;
    for (const [text, datei, groesse] of zeilen) {
      const schrift = new FontFace(`Probe ${datei}`, `url(native/textkern/schriften/${datei}.ttf)`);
      document.fonts.add(await schrift.load());
      x.font = `${groesse * m}px "Probe ${datei}"`;
      x.fillText(text, 150, y);
      y += 70;
    }
    const bild = await new Promise((r) => cv.toBlob((b) => b.arrayBuffer().then(r), 'image/jpeg', 0.85));
    const doc = await window.PDFLib.PDFDocument.create();
    doc.addPage([595.28, 841.89]).drawImage(await doc.embedJpg(bild), { x: 0, y: 0, width: 595.28, height: 841.89 });
    return [...(await doc.save())];
  }, ZEILEN),
);
await bau.close();

async function rahmen(p) {
  for (let i = 0; i < 250; i++) {
    const f = p.frames().find((x) => x.name() === 'frameEditor');
    if (f && (await f.$('#fb-ocr-knopf').catch(() => null))) return f;
    await p.waitForTimeout(400);
  }
  throw new Error('Editor öffnet nicht');
}

async function einlesen(name, { w = 1280, h = 800, ohneKern = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'de-DE' });
  const p = await ctx.newPage();
  if (ohneKern) await p.route('**/native/textkern/**', (r) => r.fulfill({ status: 404, body: '' }));
  await p.goto(`${BASIS}/editor.html?locale=de&new=docx`);
  let f = await rahmen(p);
  for (let i = 0; i < 25 && !(await f.$('#fb-fm-pdf-import')); i++) {
    await f.click('a[data-tab="file"]', { timeout: 3000 }).catch(() => null);
    await p.waitForTimeout(800);
  }
  const waehler = p.waitForEvent('filechooser');
  await f.evaluate(() => document.getElementById('fb-fm-pdf-import').click());
  await (await waehler).setFiles({ name: `${name}.pdf`, mimeType: 'application/pdf', buffer: pdf });
  await p.click('#fb-pdf-import button[data-art="seitengetreu"]');
  await p.waitForURL(/open=local/, { timeout: 120000 });
  f = await rahmen(p);
  await p.waitForTimeout(4000);
  if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/ocr-schriften-${name}-${w}x${h}.png` });
  const absaetze = await p.evaluate(() => {
    const w = document.querySelector('iframe[name=frameEditor]').contentWindow;
    const doc = (w.editor ?? w.Asc.editor).WordControl.m_oLogicDocument;
    return doc
      .GetAllParagraphs({ All: true })
      .map((q) => {
        const lauf = q.Content.find((r) => r.GetText?.().trim() || r.Content?.some((z) => z.IsText?.()));
        const t = lauf?.Get_CompiledPr?.(false) ?? {};
        return {
          text: q.GetText().trim(),
          zeilen: q.Lines.length,
          name: t.RFonts?.Ascii?.Name ?? t.FontFamily?.Name,
          groesse: t.FontSize,
          fett: !!t.Bold,
          kursiv: !!t.Italic,
        };
      })
      .filter((q) => q.text);
  });
  await ctx.close();
  return absaetze;
}

const passt = (a, z) => a?.name === z[3] && a.fett === z[4] && a.kursiv === z[5];
const zu = (absaetze, z) => absaetze.find((a) => a.text.startsWith(z[0].slice(0, 12)));
const mit = await einlesen('mit');
for (const z of ZEILEN) {
  const a = zu(mit, z);
  soll(passt(a, z), `${z[1]} ${z[2]} pt → ${JSON.stringify(a)}`);
  soll(a && Math.abs(a.groesse - z[2]) <= 0.5 && a.zeilen === 1, `${z[1]}: Größe stimmt, die Zeile bricht nicht um`);
}
const ohne = await einlesen('ohne', { ohneKern: true });
soll(
  ZEILEN.every((z) => zu(ohne, z)?.name === 'Arial' && !zu(ohne, z).fett),
  'Gegenprobe ohne Textkern: jede Zeile ist da, alles in Arial',
);
if (process.env.FOTOS) await einlesen('mit', { w: 360, h: 740 });
await browser.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
