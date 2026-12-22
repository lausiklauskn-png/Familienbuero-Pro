// Familienbüro Pro: ein früher importiertes Dokument aus sich heraus lesen (0.1.19), im echten Editor mit echtem Lesekern.
// Nur erfundene Daten. Aufruf wie ocr-probe.mjs (gebauter Stand, Server liefert `dist`):
//   PROBE_BASIS=http://localhost:4173 [BILDER=/pfad] node test/probe/ocr-aeltere-probe.mjs
//   1  Scan mit Knopf aus importieren, etwas dazuschreiben, speichern – der Stand, den jemand heute liegen hat
//   2  neues Gerät ohne gemerktes Original: Datei öffnen, „OCR“ einschalten → Text da, das Dazugeschriebene auch, keine Rückfrage
//   3  dasselbe mit einer Änderung, die noch nicht gespeichert ist
//   4  Gegenprobe: ein gewöhnlicher Brief wird nicht angerührt
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

const BASIS = process.env.PROBE_BASIS || 'http://localhost:4173';
const BILDER = process.env.BILDER || '';
if (BILDER) mkdirSync(BILDER, { recursive: true });
let gruen = 0,
  rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
const SEITEN = [
  ['Stadtwerke Musterstadt', 'Musterweg 1, 12345 Musterstadt', 'Ihr Abschlag ab Februar'],
  ['Sehr geehrte Frau Muster,', 'ab Februar beträgt Ihr Abschlag', 'für Strom 64,00 Euro im Monat.'],
];
/** Den Text der Word-Datei, Absatz für Absatz (eine Datei aus dem ZIP holen). */
function docxText(b) {
  let e = b.length - 22;
  while (b.readUInt32LE(e) !== 0x06054b50) e--;
  for (let p = b.readUInt32LE(e + 16), i = b.readUInt16LE(e + 10); i > 0; i--) {
    const n = b.readUInt16LE(p + 28),
      name = b.toString('utf8', p + 46, p + 46 + n);
    if (name === 'word/document.xml') {
      const k = b.readUInt32LE(p + 42),
        ab = k + 30 + b.readUInt16LE(k + 26) + b.readUInt16LE(k + 28),
        roh = b.subarray(ab, ab + b.readUInt32LE(p + 20)),
        xml = (b.readUInt16LE(p + 10) === 8 ? inflateRawSync(roh) : roh).toString('utf8');
      return [...xml.matchAll(/<w:p[ >].*?<\/w:p>/gs)]
        .map((m) => [...m[0].matchAll(/<w:t(?: [^>]*)?>([^<]*)/g)].map((t) => t[1]).join(''))
        .filter(Boolean)
        .join('\n');
    }
    p += 46 + n + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return '';
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
/** Rahmen des fertig geladenen Editors. */
async function editor(p) {
  const bis = Date.now() + 180000;
  while (Date.now() < bis) {
    const f = p.frames().find((x) => x.name() === 'frameEditor');
    const da = await f
      ?.evaluate(() => !!document.getElementById('fb-ocr-knopf') && !!window.Asc?.editor?.isDocumentLoadComplete)
      .catch(() => false);
    if (da) {
      await p.waitForTimeout(2500);
      return p.frames().find((x) => x.name() === 'frameEditor');
    }
    await p.waitForTimeout(400);
  }
  throw new Error('Editor lädt nicht');
}
/** Der jetzige Stand als Word-Datei, wie beim Speichern. */
async function speichern(p, f) {
  await p.evaluate(() => {
    window.__datei = null;
    window.addEventListener(
      'message',
      (e) => {
        if (e.data?.type === 'onlyoffice-file-stream')
          window.__datei = Array.from(new Uint8Array(e.data.buffer), (z) => String.fromCharCode(z)).join('');
      },
      true,
    );
  });
  await f.evaluate(() => Asc.editor.asc_DownloadAs(new Asc.asc_CDownloadOptions(65)));
  await p.waitForFunction(() => window.__datei, null, { timeout: 90000 });
  return Buffer.from(await p.evaluate(() => window.__datei), 'latin1');
}
const tippen = (f, text) => f.evaluate((t) => void Asc.editor.pluginMethod_InputText(t), text);
async function kontext(breite = 1280) {
  const c = await browser.newContext({
    viewport: { width: breite, height: breite < 600 ? 740 : 800 },
    locale: 'de-DE',
    hasTouch: breite < 600,
  });
  await c.addInitScript(() => {
    if (!localStorage.getItem('fb-ocr')) localStorage.setItem('fb-ocr', 'aus');
  });
  const p = await c.newPage();
  p.on('dialog', (d) => {
    p.__warnung = d.type();
    void d.accept();
  });
  return { c, p };
}
/** Eine Word-Datei öffnen wie über „Datei öffnen“ (dieselbe Übergabe). */
async function oeffnen(p, bytes, name) {
  await p.goto(`${BASIS}/workflow-pdf/LICENSE`).catch(() => null);
  await p.goto(`${BASIS}/index.html`);
  await p.evaluate(
    ({ b, name }) =>
      new Promise((ok, nein) => {
        const o = indexedDB.open('document-handoff', 1);
        o.onupgradeneeded = () => o.result.createObjectStore('files');
        o.onerror = () => nein(o.error);
        o.onsuccess = () => {
          const t = o.result.transaction('files', 'readwrite');
          t.objectStore('files').put(new File([Uint8Array.from(b, (z) => z.charCodeAt(0))], name), 'pending');
          t.oncomplete = () => (o.result.close(), ok());
        };
      }),
    { b: bytes.toString('latin1'), name },
  );
  await p.goto(`${BASIS}/editor.html?locale=de&open=local`);
  return editor(p);
}
/** Knopf einschalten; wartet auf das neu geöffnete Dokument, `null`, wenn nichts neu öffnet. */
async function lesenLassen(p, f, frist = 200000) {
  await p.evaluate(() => (window.__alteSeite = true));
  if (p.viewportSize().width < 600) await f.tap('#fb-ocr-knopf');
  else await f.click('#fb-ocr-knopf');
  let frage = false,
    meldung = '',
    zeile = '';
  const bis = Date.now() + frist;
  while (Date.now() < bis) {
    const s = await p
      .evaluate(() => ({
        alt: !!window.__alteSeite,
        frage: !!document.querySelector('r-modal[open], .confirm-ok'),
        meldung: document.getElementById('fb-pdf-import-meldung')?.textContent || '',
      }))
      .catch(() => null);
    const g = p.frames().find((x) => x.name() === 'frameEditor');
    zeile ||= await g?.evaluate(() => document.getElementById('fb-ocr-zeile')?.textContent || '').catch(() => '');
    if (s?.frage) frage = true;
    if (s?.meldung) meldung = s.meldung;
    if (s && !s.alt) return { f: await editor(p), frage, zeile, meldung };
    if (frage) break;
    await p.waitForTimeout(150);
  }
  return { f: null, frage, zeile, meldung };
}
const ALLES = ['Stadtwerke', '64,00', 'Abschlag'];
try {
  const bau = await browser.newPage();
  await bau.goto(`${BASIS}/workflow-pdf/index.html`);
  await bau.waitForFunction(() => window.PDFLib, null, { timeout: 30000 });
  const pdf = Buffer.from(
    await bau.evaluate(async (seiten) => {
      const doc = await PDFLib.PDFDocument.create();
      for (const zeilen of seiten) {
        const cv = document.createElement('canvas');
        cv.width = 1240;
        cv.height = 1754;
        const x = cv.getContext('2d');
        x.fillStyle = '#f6f3ec';
        x.fillRect(0, 0, cv.width, cv.height);
        x.fillStyle = '#1a1a1a';
        x.font = '44px sans-serif';
        zeilen.forEach((t, i) => x.fillText(t, 130, 220 + i * 80));
        const png = await new Promise((r) => cv.toBlob((b) => b.arrayBuffer().then(r), 'image/png'));
        doc.addPage([595.28, 841.89]).drawImage(await doc.embedPng(png), { x: 0, y: 0, width: 595.28, height: 841.89 });
      }
      const f = await doc.embedFont('Helvetica');
      doc
        .addPage([595.28, 841.89])
        .drawText('Seite drei hat eine Textschicht mit Inhalt', { x: 60, y: 700, size: 12, font: f });
      return [...(await doc.save())];
    }, SEITEN),
  );
  await bau.close();

  // 1 Der Stand, den jemand heute liegen hat
  const eins = await kontext();
  let f = await oeffnen(eins.p, pdf, 'Alt.pdf');
  await tippen(f, 'Notiz von mir ');
  const alt = await speichern(eins.p, f);
  const vorher = docxText(alt);
  soll(vorher.includes('Notiz von mir') && vorher.includes('Seite drei'), '1: importiert, ergänzt, gespeichert');
  soll(!ALLES.some((w) => vorher.includes(w)), '1: Gegenprobe – der Scan hat vorher keinen Text');
  await eins.c.close();

  // 2 Ohne gemerktes Original (anderes Gerät), breit und am Handy
  for (const breite of [1280, 360]) {
    const { c, p } = await kontext(breite);
    f = await oeffnen(p, alt, 'Alt.docx');
    if (BILDER) await p.screenshot({ path: `${BILDER}/aelter-vorher-${breite}.png` });
    const r = await lesenLassen(p, f);
    soll(!!r.f && !r.frage, `2 (${breite}): ein Druck auf „OCR“ öffnet das Dokument gelesen, ohne Rückfrage`);
    soll(/Seite \d von 2 wird gelesen/.test(r.zeile), `2 (${breite}): nur die 2 ungelesenen Seiten („${r.zeile}“)`);
    if (r.f) {
      if (BILDER) await p.screenshot({ path: `${BILDER}/aelter-danach-${breite}.png` });
      const nach = docxText(await speichern(p, r.f));
      soll(
        ALLES.every((w) => nach.includes(w)),
        `2 (${breite}): der Scan ist jetzt Text`,
      );
      soll(
        nach.split('\n').some((z) => z.trim() === 'Notiz von mir'),
        `2 (${breite}): das früher Dazugeschriebene ist noch da, als eigener Absatz`,
      );
      soll(
        (nach.match(/Seite drei/g) || []).length === 1,
        `2 (${breite}): die Seite mit Text ist unverändert, nicht doppelt`,
      );
      const stelle = (w) => nach.indexOf(w);
      soll(
        stelle('Stadtwerke') < stelle('64,00') && stelle('64,00') < stelle('Seite drei'),
        `2 (${breite}): Reihenfolge stimmt`,
      );
      if (breite === 1280) {
        p.__warnung = '';
        await p.mouse.click(640, 500);
        await p.goto(`${BASIS}/index.html`).catch(() => null);
        soll(p.__warnung === 'beforeunload', '2: der neue Text gilt als ungespeichert, beim Verlassen wird gewarnt');
      }
    }
    await c.close();
  }

  // 3 Änderung noch nicht gespeichert
  const drei = await kontext();
  f = await oeffnen(drei.p, alt, 'Alt.docx');
  await tippen(f, 'Eben getippt ');
  await drei.p.waitForTimeout(1500);
  const r3 = await lesenLassen(drei.p, f);
  soll(!!r3.f && !r3.frage && !drei.p.__warnung, '3: ungespeicherte Änderung – keine Rückfrage, keine Warnung nötig');
  if (r3.f) {
    const nach = docxText(await speichern(drei.p, r3.f));
    soll(
      nach.includes('Eben getippt') && ALLES.every((w) => nach.includes(w)),
      '3: das eben Getippte ist noch da, der Scan ist Text',
    );
  }
  await drei.c.close();

  // 4 Gewöhnlicher Brief: neu und leer sagt nichts, aus einer Datei geöffnet ein kurzer Satz (HS-WPP: nicht still)
  const vier = await kontext();
  await vier.p.goto(`${BASIS}/editor.html?locale=de&new=docx`);
  f = await editor(vier.p);
  await tippen(f, 'Ein gewöhnlicher Brief');
  const r4 = await lesenLassen(vier.p, f, 8000);
  soll(!r4.f && !r4.frage && !r4.zeile, '4: Gegenprobe – ein gewöhnlicher Brief wird nicht angerührt');
  soll(!r4.meldung, '4: in einem neuen Dokument auch keine Meldung');
  const brief = await speichern(vier.p, f);
  await vier.p.evaluate(() => localStorage.setItem('fb-ocr', 'aus'));
  f = await oeffnen(vier.p, brief, 'Brief.docx');
  const r5 = await lesenLassen(vier.p, f, 8000);
  soll(!r5.f && !r5.frage && /neu importieren/.test(r5.meldung), `4: geöffneter Brief ohne Scan: „${r5.meldung}“`);
  await vier.c.close();
} finally {
  await browser.close();
}
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
