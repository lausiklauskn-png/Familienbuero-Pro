// Familienbüro Pro: Probe der Texterkennung (Knopf „OCR“, Klaus 18.12.2026) im echten Editor mit echtem Lesekern
// (Seiten putzen + PaddleOCR aus dem Klon von Workflow PDF). Nur erfundene Daten: ein 4-seitiger Brief, als reines
// Bild-PDF (Scan ohne Textschicht) im Browser gezeichnet.
// Aufruf: gebauten Stand ausliefern (`node bin/einfacher-server.mjs dist`, dann mit einem Server, der wie GitHub Pages
// `/editor` als `editor.html` liefert, z. B. `npx serve dist -l 4173`), dann
//   PROBE_BASIS=http://localhost:4173 [BILDER=/pfad] node test/probe/ocr-probe.mjs
// Fälle:
//   A  Import mit OCR an (ab Werk): vorher kein Text im PDF, nachher Text auf allen 4 Seiten, schmale Zeile beim Lesen
//   B  Gegenprobe: Knopf aus → nichts gelesen, Seiten bleiben Bild
//   C  nachträglich: nach B ein Druck auf „OCR“ → dasselbe Dokument kommt mit Text zurück
//   D  Knopf: im Schreib- und Folienprogramm, nicht in der Tabelle; 28 px hoch, 13 px Schrift; grün/rot
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASIS = process.env.PROBE_BASIS || 'http://localhost:4173';
const BILDER = process.env.BILDER || '';
let gruen = 0;
let rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
if (BILDER) mkdirSync(BILDER, { recursive: true });

const SEITEN = [
  ['Stadtwerke Musterstadt', 'Musterweg 1, 12345 Musterstadt', 'Ihr Abschlag ab Februar'],
  ['Sehr geehrte Frau Muster,', 'ab Februar beträgt Ihr Abschlag', 'für Strom 64,00 Euro im Monat.'],
  ['Übersicht Zählernummer 555-0199', 'Verbrauch 2026: 2140 kWh', 'Vorjahr: 2310 kWh'],
  ['Mit freundlichen Grüßen', 'Ihre Stadtwerke Musterstadt', 'Kundenservice Montag bis Freitag'],
];

/** Auskunft des Imports lesen; das Neuladen des Editors darf dazwischenkommen. */
async function laufLesen(p) {
  const t0 = Date.now();
  while (Date.now() - t0 < 300000) {
    const roh = await p.evaluate(() => sessionStorage.getItem('fb-ocr-lauf')).catch(() => null);
    if (roh) return JSON.parse(roh);
    await p.waitForTimeout(500);
  }
  throw new Error('kein Ergebnis des Imports');
}

/** Den Knopf antippen wie am Handy (Mitte des Knopfs, in Bildschirm-Koordinaten). */
async function tippen(p, f) {
  const k = await (await f.$('#fb-ocr-knopf')).boundingBox();
  await p.touchscreen.tap(k.x + k.width / 2, k.y + k.height / 2);
  await p.waitForTimeout(500);
}

async function rahmen(p) {
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const f = p.frames().find((x) => x.name() === 'frameEditor');
    if (f && (await f.$('#box-right-btn-group .hedset').catch(() => null))) return f;
    await p.waitForTimeout(500);
  }
  return null;
}

/** Nach dem Neuladen: den Rahmen suchen, bis der Knopf darin steht (der Editor baut seinen Rahmen mehrmals neu). */
async function knopfRahmen(p) {
  const t0 = Date.now();
  while (Date.now() - t0 < 180000) {
    const f = p.frames().find((x) => x.name() === 'frameEditor');
    const da = f && (await f.$('#fb-ocr-knopf').catch(() => null));
    if (da) {
      await p.waitForTimeout(2000);
      const g = p.frames().find((x) => x.name() === 'frameEditor');
      if (g && (await g.$('#fb-ocr-knopf').catch(() => null))) return g;
    }
    await p.waitForTimeout(500);
  }
  return null;
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});
try {
  // Das Bild-PDF im Klon von Workflow PDF bauen (dort liegt pdf-lib).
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
        const img = await doc.embedPng(png);
        doc.addPage([595.28, 841.89]).drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
      }
      return [...(await doc.save())];
    }, SEITEN),
  );
  await bau.close();
  soll(pdf.length > 10000, `Bild-PDF gebaut (${pdf.length} B, 4 Seiten ohne Textschicht)`);

  /** PDF über „Datei → PDF importieren → Seitengetreu“ ins Schreibprogramm; wartet, bis das neue Dokument offen ist. */
  async function importieren(p, f, { zeileSehen = false } = {}) {
    await p.evaluate(() => sessionStorage.removeItem('fb-ocr-lauf'));
    // Menü „Datei“ öffnen, bis der Eintrag da ist (der Editor baut sein Menü verzögert).
    for (let i = 0; i < 20 && !(await f.$('#fb-fm-pdf-import')); i++) {
      await f.click('a[data-tab="file"]').catch(() => null);
      await p.waitForTimeout(1500);
    }
    const waehler = p.waitForEvent('filechooser');
    await f.evaluate(() => document.getElementById('fb-fm-pdf-import').click());
    await (await waehler).setFiles({ name: 'Brief_Stadtwerke_Muster.pdf', mimeType: 'application/pdf', buffer: pdf });
    await p.click('#fb-pdf-import button[data-art="seitengetreu"]');
    let zeile = null;
    if (zeileSehen) {
      zeile = await p
        .waitForFunction(() => document.getElementById('fb-ocr-zeile')?.textContent, null, { timeout: 60000 })
        .then((h) => h.jsonValue())
        .catch(() => null);
      if (BILDER) await p.screenshot({ path: `${BILDER}/waehrend-${p.viewportSize().width}.png` });
    }
    const lauf = await laufLesen(p);
    if (lauf.text.trim() || lauf.ohneText) await p.waitForURL(/open=local/, { timeout: 60000 }).catch(() => null);
    await p.waitForLoadState('load');
    return { lauf, zeile };
  }

  for (const breite of [1280, 360]) {
    const hoehe = breite === 360 ? 740 : 800;
    // Handy wie am Gerät: mit dem Finger tippen (ein Maus-Klick der Probe schob die Ansicht seitlich, ein Tippen nicht).
    const ctx = await browser.newContext({
      viewport: { width: breite, height: hoehe },
      locale: 'de-DE',
      hasTouch: breite === 360,
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => console.log('Seitenfehler:', e.message));
    await p.goto(`${BASIS}/editor.html?locale=de&new=docx`);
    let f = await rahmen(p);
    soll(!!f, `${breite}: Schreibprogramm offen`);
    await f.waitForSelector('#fb-ocr-knopf', { timeout: 30000 });
    // Runder Knopf mit Klaus' Zeichen und Lampe: Maß, Form, Lampenfarbe und deren Kontrast (gegen den hellen Rand und
    // gegen das Orange des Zeichens) im echten Editor messen.
    const KNOPF = () => {
      const k = document.getElementById('fb-ocr-knopf');
      const r = k.getBoundingClientRect();
      const cs = getComputedStyle(k);
      const lampe = k.querySelector('.fb-ocr-lampe');
      const farbe = lampe ? getComputedStyle(lampe).getPropertyValue('--farbe').trim().toLowerCase() : '';
      // Lampe samt weißem Rand (1,5 px) ganz im 32er-Feld des Knopfs, und nicht über C oder R (Kreis gegen die
      // Umrisskästen der beiden Buchstaben).
      const l = lampe?.getBoundingClientRect();
      const lampeInnen =
        !!l &&
        l.left - 1.5 >= r.left - 0.25 &&
        l.top - 1.5 >= r.top - 0.25 &&
        l.right + 1.5 <= r.right + 0.25 &&
        l.bottom + 1.5 <= r.bottom + 0.25;
      const ueberBuchstabe = (sel) => {
        const e = k.querySelector(sel);
        if (!e || !l) return true;
        const kb = e.getBoundingClientRect();
        const cx = l.left + l.width / 2;
        const cy = l.top + l.height / 2;
        const nx = Math.max(kb.left, Math.min(cx, kb.right));
        const ny = Math.max(kb.top, Math.min(cy, kb.bottom));
        return Math.hypot(cx - nx, cy - ny) < l.width / 2 + 1.5;
      };
      const freiVonCR = !ueberBuchstabe('.fb-ocr-c') && !ueberBuchstabe('.fb-ocr-r');
      !!l &&
        Math.hypot(l.right + 1.2 - (r.left + r.width / 2), l.bottom + 1.2 - (r.top + r.height / 2)) <=
          r.width / 2 + 0.5;
      const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const hell = (h) => {
        const [R, G, B] = hex(h).map((v) => {
          v /= 255;
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * R + 0.7152 * G + 0.0722 * B;
      };
      const kr = (x, y) => {
        const a = hell(x);
        const b = hell(y);
        return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 10) / 10;
      };
      return {
        h: r.height,
        w: r.width,
        rund: cs.borderTopLeftRadius === '50%',
        lampeInnen,
        freiVonCR,
        lampeGroesse: l ? Math.round(l.width) : 0,
        zeichen: !!k.querySelector('svg path') && k.textContent.trim() === '',
        an: k.getAttribute('aria-pressed'),
        name: k.getAttribute('aria-label'),
        farbe,
        gegenRand: /^#[0-9a-f]{6}$/.test(farbe) ? kr(farbe, '#ffffff') : 0,
        gegenOrange: /^#[0-9a-f]{6}$/.test(farbe) ? kr(farbe, '#ff7d14') : 0,
      };
    };
    const masse = await f.evaluate(KNOPF);
    soll(
      masse.zeichen && masse.rund && masse.h === 32 && masse.w === 32,
      `${breite}: Knopf 32×32 nur mit dem O-C-R-Zeichen (${masse.w}×${masse.h})`,
    );
    soll(
      masse.lampeInnen && masse.lampeGroesse >= 9,
      `${breite}: Lampe ${masse.lampeGroesse} px samt Rand ganz im Knopf`,
    );
    soll(masse.freiVonCR, `${breite}: Lampe liegt nicht über C oder R`);
    soll(
      masse.an === 'true' && masse.name === 'Texterkennung ausschalten',
      `${breite}: ab Werk an (grün), Name sagt, was ein Druck bewirkt`,
    );
    soll(
      masse.farbe === '#3f9b5a' && masse.gegenRand >= 3,
      `${breite}: Lampe grün #3f9b5a, Kontrast gegen hellen Rand ${masse.gegenRand}:1 (mind. 3), gegen Orange ${masse.gegenOrange}:1`,
    );
    if (BILDER) await p.waitForTimeout(5000); // Foto erst, wenn der Editor fertig geladen hat
    if (BILDER)
      await p.screenshot({
        path: `${BILDER}/leiste-an-${breite}.png`,
      });

    if (breite === 1280) {
      // A: Import mit OCR an
      const a = await importieren(p, f, { zeileSehen: true });
      soll(/Seite \d von 4 wird gelesen/.test(a.zeile || ''), `A: schmale Zeile „${a.zeile}“`);
      soll(
        a.lauf.ocr && a.lauf.ohneText === 4 && a.lauf.erkannt === 4,
        `A: 4 Seiten ohne Text, 4 erkannt (${a.lauf.erkannt})`,
      );
      for (const wort of ['Stadtwerke', 'Muster', '64,00', 'Grüßen'])
        soll(a.lauf.text.includes(wort), `A: erkannter Text enthält „${wort}“`);
      f = await knopfRahmen(p);
      soll(!!f, 'A: Dokument mit Text im Editor offen');
      await p.waitForTimeout(3000);
      if (BILDER) await p.screenshot({ path: `${BILDER}/danach-${breite}.png` });

      // B: Gegenprobe – Knopf aus, nichts gelesen
      await f.click('#fb-ocr-knopf');
      const aus = await f.evaluate(KNOPF);
      soll(
        aus.an === 'false' && aus.name === 'Texterkennung einschalten' && aus.farbe === '#c62828' && aus.gegenRand >= 3,
        `B: Knopf antwortet sofort: aus, Lampe rot #c62828 (gegen Rand ${aus.gegenRand}:1, gegen Orange ${aus.gegenOrange}:1)`,
      );
      if (BILDER)
        await p.screenshot({
          path: `${BILDER}/leiste-aus-${breite}.png`,
        });
      const b = await importieren(p, f);
      soll(
        !b.lauf.ocr && b.lauf.erkannt === 0 && b.lauf.text.trim() === '',
        'B: Gegenprobe aus → nichts gelesen, kein Text',
      );

      // C: nachträglich – ein Druck auf „OCR“
      f = await knopfRahmen(p);
      if (BILDER) await p.screenshot({ path: `${BILDER}/scan-ohne-text-${breite}.png` });
      await p.evaluate(() => sessionStorage.removeItem('fb-ocr-lauf'));
      await f.click('#fb-ocr-knopf');
      const zeileC = await f
        .waitForFunction(() => document.getElementById('fb-ocr-zeile')?.textContent, null, { timeout: 60000 })
        .then((h) => h.jsonValue())
        .catch(() => null);
      if (BILDER) await p.screenshot({ path: `${BILDER}/nachtraeglich-${breite}.png` });
      soll(/wird gelesen/.test(zeileC || ''), `C: nachträglich, Zeile im Editor „${zeileC}“`);
      const c = await laufLesen(p);
      soll(
        c.ocr && c.erkannt === 4 && c.text.includes('Stadtwerke'),
        `C: nachträglich 4 Seiten erkannt (${c.erkannt})`,
      );
      await p.waitForURL(/open=local/, { timeout: 60000 }).catch(() => null);
      f = await knopfRahmen(p);
      soll(!!f, 'C: Dokument im selben Editor wieder offen');
      if (BILDER) {
        await p.waitForTimeout(3000);
        await p.screenshot({ path: `${BILDER}/nachtraeglich-danach-${breite}.png` });
      }
    } else {
      // Erst tippen, wenn der Editor fertig geladen hat (vorher liegt seine Ladefläche über der Kopfleiste).
      f = await knopfRahmen(p);
      await p.waitForTimeout(3000);
      await tippen(p, f);
      const nachEins = await f.evaluate(KNOPF);
      soll(
        nachEins.an === 'false' && nachEins.farbe === '#c62828' && nachEins.gegenRand >= 3,
        `360: Tippen → aus, Lampe rot (gegen Rand ${nachEins.gegenRand}:1)`,
      );
      if (BILDER)
        await p.screenshot({
          path: `${BILDER}/leiste-aus-${breite}.png`,
        });
      await tippen(p, f);
      await p.waitForTimeout(800);
      soll((await f.evaluate(KNOPF)).an === 'true', '360: nochmal tippen → an (grün)');
      const kasten = await (await f.$('#fb-ocr-knopf')).boundingBox();
      const r = { links: kasten.x, rechts: kasten.x + kasten.width, breite: 360 };
      soll(
        r.links >= 0 && r.breite - r.rechts >= 8,
        `360: Knopf ganz sichtbar, mind. 8 px zum Rand (${Math.round(r.links)}–${Math.round(r.rechts)} von ${r.breite})`,
      );
      // Wahl A (Klaus): zweite Zeile rechts neben „Mehr“, nichts überdeckt; die Reiter oben so breit wie ohne Knopf.
      const lage = await f.evaluate(() => {
        const r = (e) => e && e.getBoundingClientRect();
        const k = r(document.getElementById('fb-ocr-knopf'));
        const mehr = r(document.querySelector('#toolbar .more-box'));
        const zeile = document.getElementById('fb-ocr').parentElement?.className || '';
        const tabs = r(document.querySelector('#toolbar .box-tabs .tabs'));
        const start = r(document.querySelector('#toolbar .box-tabs .tabs li:nth-child(2)'));
        // alles Sichtbare in der Werkzeugzeile, das sich mit dem Knopf überschneidet
        const deckt = [
          ...document.querySelectorAll(
            '#toolbar .box-panels .btn-slot, #toolbar .box-panels button, #toolbar .more-box',
          ),
        ]
          .map(r)
          .filter(
            (b) => b.width > 0 && b.right > k.left + 1 && b.left < k.right - 1 && b.bottom > k.top && b.top < k.bottom,
          ).length;
        return {
          zeile,
          oben: k.top > (tabs?.bottom ?? 0),
          rechtsVonMehr: mehr ? Math.round(k.left - mehr.right) : null,
          deckt,
          tabsBreite: tabs ? Math.round(tabs.width) : 0,
          startGanz: start && tabs ? start.right <= tabs.right : false,
        };
      });
      soll(
        /box-controls/.test(lage.zeile) && lage.oben && lage.rechtsVonMehr !== null && lage.rechtsVonMehr >= 0,
        `360: Knopf in der zweiten Zeile rechts neben „Mehr“ (Abstand ${lage.rechtsVonMehr} px)`,
      );
      soll(lage.deckt === 0, `360: Knopf überdeckt kein Werkzeug (${lage.deckt})`);
      soll(
        lage.tabsBreite >= 140 && lage.startGanz,
        `360: Reiter oben wie ohne Knopf (${lage.tabsBreite} px, „Startseite“ ganz)`,
      );
      // Auch am Handy: Import mit OCR an, schmale Zeile, danach Text.
      const h = await importieren(p, f, { zeileSehen: true });
      soll(
        /wird gelesen/.test(h.zeile || '') && h.lauf.erkannt === 4,
        `360: Import mit Zeile „${h.zeile}“, ${h.lauf.erkannt} von 4 Seiten erkannt`,
      );
      f = await knopfRahmen(p);
      if (BILDER) {
        await p.waitForTimeout(3000);
        await p.screenshot({ path: `${BILDER}/danach-${breite}.png` });
      }
    }
    await ctx.close();
  }

  // D: Folien ja, Tabelle nein
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
  for (const [art, da] of [
    ['pptx', true],
    ['xlsx', false],
  ]) {
    const p = await ctx.newPage();
    await p.goto(`${BASIS}/editor.html?locale=de&new=${art}`);
    const f = await rahmen(p);
    await p.waitForTimeout(4000);
    soll(!!(await f.$('#fb-ocr-knopf')) === da, `D: ${art}: Knopf ${da ? 'da' : 'nicht da (kein PDF-Import)'}`);
    await p.close();
  }
  await ctx.close();
} finally {
  await browser.close();
}
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
