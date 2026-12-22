// Familienbüro Pro: Scan → Text erkennen → im Schreibprogramm korrigieren (Klaus 22.12.2026). Ein erfundener Brief als Scan in
// fünf Fassungen: gerade, 1,5° schief, mit Rand und unsichtbarer Textschicht, ganze Seite mit Textschicht, mit Stempel.
// Aufruf: gebauten Stand ausliefern (Server, der `/editor` als `editor.html` liefert, z. B. `npx serve dist -l 4173`), dann
//   PROBE_BASIS=http://localhost:4173 [FOTOS=/pfad] [NUR=gerade,schief] node test/probe/ocr-korrektur-probe.mjs
//   SCANS=/pfad schreibt die erfundenen Scans als PDF (abgelegt in test/probe/scans/, auch für andere Apps).
// Gegenprobe: derselbe Aufruf gegen einen Bau bis 0.1.14 muss rot sein.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BASIS = process.env.PROBE_BASIS || 'http://localhost:4173';
let gruen = 0;
let rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
const ZEILEN = [
  'Stadtwerke Musterstadt',
  'Musterweg 1, 12345 Musterstadt',
  '',
  'Sehr geehrte Frau Muster,',
  '',
  'ab Februar beträgt Ihr monatlicher Abschlag für Strom 64,00 Euro.',
  'Bitte überweisen Sie den Betrag bis zum 15. jedes Monats auf unser',
  'Konto. Bei Fragen erreichen Sie uns Montag bis Freitag von acht bis',
  'sechzehn Uhr unter der Rufnummer 555-0199.',
  '',
  'Verbrauch 2025   2310 kWh   712,40 Euro',
  'Verbrauch 2026   2140 kWh   689,10 Euro',
  '',
  'Mit freundlichen Grüßen',
  'Mara Testfeld',
];
const FAELLE = {
  gerade: {},
  schief: { grad: 1.5 },
  rand: { anteil: 0.86, schicht: true },
  schicht: { schicht: true },
  stempel: { stempel: true },
};
const nur = process.env.NUR?.split(',') ?? Object.keys(FAELLE);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});

const scanBauen = (bau, o) =>
  bau.evaluate(
    async ({ zeilen, o }) => {
      const L = window.PDFLib;
      const doc = await L.PDFDocument.create();
      const schrift = await doc.embedFont('Helvetica');
      const cv = document.createElement('canvas');
      [cv.width, cv.height] = [1240, 1754];
      const x = cv.getContext('2d');
      x.fillStyle = '#f6f3ec';
      x.fillRect(0, 0, 1240, 1754);
      x.translate(620, 877);
      x.rotate(((o.grad || 0) * Math.PI) / 180);
      x.translate(-620, -877);
      x.fillStyle = '#1a1a1a';
      const lagen = [];
      zeilen.forEach((zeile, i) => {
        const g = i ? 25 : 40;
        x.font = `${i ? '' : 'bold '}${g}px Arial`;
        zeile.split(/ {3}/).forEach((t, k) => {
          x.fillText(t, 150 + k * 350, 220 + i * 36);
          if (t) lagen.push([t, 150 + k * 350, 220 + i * 36, g]);
        });
      });
      const png = await new Promise((r) => cv.toBlob((b) => b.arrayBuffer().then(r)));
      const p = doc.addPage([595.28, 841.89]);
      const k = o.anteil ?? 1;
      const links = (595.28 * (1 - k)) / 2;
      const unten = (841.89 * (1 - k)) / 2;
      const m = (595.28 / 1240) * k;
      p.drawImage(await doc.embedPng(png), { x: links, y: unten, width: 595.28 * k, height: 841.89 * k });
      if (o.schicht)
        for (const [t, tx, ty, g] of lagen)
          p.drawText(t, { x: links + tx * m, y: 841.89 - unten - ty * m, size: g * m, font: schrift, opacity: 0 });
      if (o.stempel) p.drawText('Eingegangen am 03.12.2026 Poststelle', { x: 330, y: 810, size: 9, font: schrift });
      return [...(await doc.save())];
    },
    { zeilen: ZEILEN, o },
  );

async function rahmen(p) {
  for (let i = 0; i < 250; i++) {
    const f = p.frames().find((x) => x.name() === 'frameEditor');
    if (f && (await f.$('#fb-ocr-knopf').catch(() => null))) return f;
    await p.waitForTimeout(400);
  }
  throw new Error('Editor öffnet nicht');
}

/** Absätze mit Text, Zeilenzahl, Lage und Schrift aus dem offenen Dokument; dazu Bilder VOR dem Text. */
const lesen = (p) =>
  p.evaluate(() => {
    const w = document.querySelector('iframe[name=frameEditor]').contentWindow;
    const e = w.editor ?? w.Asc?.editor;
    const doc = e.WordControl.m_oLogicDocument;
    const absaetze = doc
      .GetAllParagraphs({ All: true })
      .map((q) => {
        const fuss = q.Lines[q.Lines.length - 1];
        const oben = q.Pages[0].Y;
        const text = q.GetText().trim();
        return { text, zeilen: q.Lines.length, oben, unten: oben + fuss.Bottom, links: q.Pages[0].X };
      })
      .filter((q) => q.text);
    const bilder = doc.GetAllDrawingObjects().filter((b) => !b.behindDoc).length;
    return { absaetze, bilder };
  });

async function fall(name, pdf) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'de-DE' });
  const p = await ctx.newPage();
  const foto = async (n) => {
    if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/ocr-${name}-${n}.png` });
  };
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
  await p.waitForURL(/open=local/, { timeout: 90000 });
  f = await rahmen(p);
  await p.waitForTimeout(4000);
  await foto('offen');
  const vor = await lesen(p);
  const texte = vor.absaetze.map((a) => a.text);
  const ziel = vor.absaetze.find((a) => a.text.startsWith('ab Februar'));
  soll(!!ziel && texte.some((t) => t.includes('Rufnummer 555-0199')), `${name}: der Brief ist als Text da`);
  soll(vor.bilder === 0, `${name}: kein Bild liegt über dem Text (${vor.bilder})`);
  const um = vor.absaetze.filter((a) => a.zeilen > 1).length;
  soll(um === 0, `${name}: keine Zeile bricht um (${um})`);
  const sortiert = vor.absaetze.toSorted((a, b) => a.oben - b.oben);
  const ueber = sortiert.filter((a, i) =>
    sortiert.slice(i + 1).some((b) => b.oben - a.oben > 1 && b.oben < a.unten - 1),
  );
  soll(ueber.length === 0, `${name}: keine Zeile liegt auf der nächsten (${ueber.map((a) => a.text.slice(0, 20))})`);
  soll(new Set(texte).size === texte.length, `${name}: nichts steht doppelt da`);
  if (name === 'stempel')
    soll(texte.filter((t) => t.includes('Poststelle')).length === 1, 'stempel: der echte Stempel bleibt, einmal');
  if (ziel) {
    // Mit der Maus ins Wort „Februar“ doppelklicken und es durch ein längeres ersetzen.
    // Die Stelle steht im Scan fest (Bildpunkt 225, 392), nach dem Einlesen muss der Text genau dort stehen.
    const k = FAELLE[name].anteil ?? 1;
    const punkt = await p.evaluate(
      ([x, y]) => {
        const rahmen = document.querySelector('iframe[name=frameEditor]');
        const w = rahmen.contentWindow;
        const d = (w.editor ?? w.Asc.editor).WordControl.m_oDrawingDocument;
        const c = d.ConvertCoordsToCursorWR(x, y, 0);
        const r = rahmen.getBoundingClientRect();
        const blatt = w.document.getElementById('editor_sdk').getBoundingClientRect();
        return { x: c.X + r.left + blatt.left, y: c.Y + r.top + blatt.top };
      },
      [105 + (225 / 1240 - 0.5) * 210 * k, 148.5 + (392 / 1754 - 0.5) * 297 * k],
    );
    await p.mouse.click(punkt.x, punkt.y);
    await p.waitForTimeout(700);
    await p.mouse.dblclick(punkt.x, punkt.y, { delay: 30 });
    await p.waitForTimeout(500);
    await p.keyboard.type('September', { delay: 30 });
    await p.waitForTimeout(1000);
    await foto('korrigiert');
    const nach = (await lesen(p)).absaetze.find((a) => a.text.includes('monatlicher'));
    soll(/^ab September ?beträgt/.test(nach.text), `${name}: das Wort ist ersetzt („${nach.text.slice(0, 32)}“)`);
    soll(nach.zeilen === 1, `${name}: die längere Zeile bleibt eine Zeile (${nach.zeilen})`);
    // Über den Text ziehen markiert ihn und verschiebt nicht die Zeile; an der Kante lässt sie sich weiter verschieben.
    const zeile = async () => (await lesen(p)).absaetze.find((a) => a.text.includes('monatlicher'));
    const ziehen = async (dy) => {
      await p.mouse.click(punkt.x, punkt.y);
      await p.waitForTimeout(700);
      await p.mouse.move(punkt.x, punkt.y + dy);
      await p.mouse.down();
      await p.mouse.move(punkt.x + 40, punkt.y + dy, { steps: 5 });
      await p.mouse.move(punkt.x + 80, punkt.y + dy, { steps: 5 });
      await p.mouse.up();
      await p.waitForTimeout(600);
      return p.evaluate(() => {
        const w = document.querySelector('iframe[name=frameEditor]').contentWindow;
        return (w.editor ?? w.Asc.editor).WordControl.m_oLogicDocument.GetSelectedText(false) || '';
      });
    };
    const lage = (await zeile()).links;
    const markiert = await ziehen(0);
    soll(
      markiert.trim().length > 3 && Math.abs((await zeile()).links - lage) < 0.1,
      `${name}: Ziehen markiert Text („${markiert}“), die Zeile bleibt an ihrer Stelle`,
    );
    // Am Anfang der ersten Zeile tippen: gleiche Schrift und Größe wie die Zeile.
    await p.keyboard.press('Control+Home');
    await p.keyboard.type('Neu', { delay: 30 });
    await p.waitForTimeout(600);
    const schrift = await p.evaluate(() => {
      const w = document.querySelector('iframe[name=frameEditor]').contentWindow;
      const t = (w.editor ?? w.Asc.editor).WordControl.m_oLogicDocument.GetCalculatedTextPr();
      return { name: t.FontFamily?.Name ?? t.RFonts?.Ascii?.Name, groesse: t.FontSize };
    });
    soll(
      schrift.name === 'Arial',
      `${name}: Tippen am Zeilenanfang in der Schrift der Zeile (${JSON.stringify(schrift)})`,
    );
  }
  await ctx.close();
}

const bau = await browser.newPage();
await bau.goto(`${BASIS}/workflow-pdf/index.html`);
await bau.waitForFunction(() => window.PDFLib, null, { timeout: 30000 });
const pdfs = {};
for (const n of nur) pdfs[n] = Buffer.from(await scanBauen(bau, FAELLE[n]));
await bau.close();
if (process.env.SCANS) {
  mkdirSync(process.env.SCANS, { recursive: true });
  for (const n of nur) writeFileSync(`${process.env.SCANS}/erfundener-scan-${n}.pdf`, pdfs[n]);
}
await Promise.all(nur.map((n) => fall(n, pdfs[n]).catch((e) => soll(false, `${n}: ${String(e).split('\n')[0]}`))));
await browser.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
