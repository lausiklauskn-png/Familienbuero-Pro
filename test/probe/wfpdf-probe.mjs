// Familienbüro Pro: Probe des eingebetteten Workflow PDF (ab 1.2.0: Lesekern „Seiten putzen“, PaddleOCR, „Stapel prüfen“).
// Aufruf: gebauten Stand ausliefern (`node bin/einfacher-server.mjs dist`, Port 4173), dann
//   PROBE_URL=http://localhost:4173/workflow-pdf/index.html node test/probe/wfpdf-probe.mjs
// Prüft: der Klon startet in der Hülle (Brücke, Pfeil zurück, kein eigener Service Worker), die Texterkennung liest eine
// gezeichnete Seite mit Tesseract („Schnell“) und PaddleOCR („Genau“), „Stapel prüfen“ ist da, und die Datenbanken heißen
// am Ursprung wie die des Familienbüros (nicht wie die der Web-App Workflow PDF). Gegenprobe: ohne Brücke fremde Namen.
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

// Eine Seite mit klarem Text zeichnen und über den Weg der App lesen (Tesseract.createWorker ist vom Lesekern umhüllt).
const lesen = (wahl) => async (page) =>
  page.evaluate(async (wahl) => {
    localStorage.setItem('wfp_texterkennung_v1', wahl);
    const c = document.createElement('canvas');
    c.width = 1400;
    c.height = 500;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000';
    g.font = '56px Arial';
    g.fillText('Rechnung Nummer 4711', 80, 160);
    g.fillText('Stadtwerke Konstanz', 80, 300);
    if (!window.Tesseract)
      await new Promise((ok, nein) => {
        const s = document.createElement('script');
        s.src = 'vendor/tesseract/tesseract.min.js';
        s.onload = ok;
        s.onerror = nein;
        document.head.appendChild(s);
      });
    const w = await window.Tesseract.createWorker('deu', 1, {
      workerPath: 'vendor/tesseract/worker.min.js',
      corePath: 'vendor/tesseract/',
      langPath: 'vendor/tesseract/lang',
      gzip: false,
      cacheMethod: 'none',
    });
    const e = await w.recognize(c);
    await w.terminate();
    return {
      text: e.data.text,
      leser: e.data.leser || 'tesseract',
      stand: window.WFPLesekern && window.WFPLesekern.stand,
    };
  }, wahl);

const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const fehler = [];
page.on('pageerror', (e) => fehler.push(String(e)));
await page.goto(URL_);
await page.waitForFunction(() => window.WFP && window.WFP.Stapel && window.WFPLesekern, null, { timeout: 30000 });

const start = await page.evaluate(async () => ({
  bruecke: !!window.FB_BRUECKE,
  zurueck: !!document.getElementById('fb-zurueck'),
  farbe: !!document.getElementById('fb-farbe-knopf'),
  version: document.querySelector('meta[name="wfp-version"]').content,
  sw: navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0,
  stapelLeiste: !!document.getElementById('stapelLeiste'),
  stapel: Object.keys(window.WFP.Stapel),
  vorgabe: window.WFPLesekern.vorgabe,
}));
soll(start.bruecke && start.zurueck && start.farbe, 'Klon startet in der Hülle (Brücke, Pfeil zurück, Farbknopf)');
soll(start.version.startsWith('1.2.'), `Workflow PDF ${start.version}`);
soll(start.sw === 0, 'kein eigener Service Worker im Klon');
soll(
  start.stapelLeiste && ['starten', 'oeffnen', 'leiste'].every((k) => start.stapel.includes(k)),
  '„Stapel prüfen“ ist da (Leiste und Schnittstelle)',
);
soll(start.vorgabe === 'schnell', 'ohne Isolation ab Werk „Schnell“ (Tesseract)');

// Genau EIN Stapel-Werkzeug und EIN Lesekern-Anschluss (der im Klon mitgelieferte; das Familienbüro hat keinen eigenen).
const zaehlen = (pg) =>
  pg.evaluate(async () => {
    const n = (sel) => document.querySelectorAll(sel).length;
    document.getElementById('btnEinst').click();
    await new Promise((r) => setTimeout(r, 400));
    const z = {
      leiste: n('[data-stapel-leiste]'),
      skripte: ['stapel.js', 'lesekern-anschluss.js', 'seite-putzen.js', 'paddle-leser.js'].map(
        (d) => [...document.scripts].filter((s) => s.src.includes('/' + d)).length,
      ),
      einstellung: n('[data-lesekern]'),
    };
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    return z;
  });
const einmal = await zaehlen(page);
soll(einmal.leiste === 1, `ein Stapel-Werkzeug (Leisten: ${einmal.leiste})`);
soll(
  einmal.skripte.every((k) => k === 1),
  `Stapel und Lesekern je einmal geladen (${einmal.skripte.join('/')})`,
);
soll(
  einmal.einstellung === 1,
  `Einstellungen öffnen mit genau einem Abschnitt „Texterkennung“ (${einmal.einstellung})`,
);

// Einstellungen: Abschnitt „Texterkennung“ mit beiden Wahlen
const einst = await page.evaluate(() => window.WFPLesekern.abschnittHtml());
soll(
  /Genau \(PaddleOCR\)/.test(einst) && /Schnell \(Tesseract\)/.test(einst),
  'Einstellung „Texterkennung“: Genau und Schnell',
);

const t = await lesen('schnell')(page);
const huelle = await page.evaluate(async () => {
  const w = await window.Tesseract.createWorker('deu', 1, {
    workerPath: 'vendor/tesseract/worker.min.js',
    corePath: 'vendor/tesseract/',
    langPath: 'vendor/tesseract/lang',
    gzip: false,
    cacheMethod: 'none',
  });
  const r = {
    tess: window.Tesseract.__seitePutzen,
    arbeiter: w.__seitePutzen,
    kern: window.WFPSeitePutzen.FASSUNG,
    geputzt: window.WFPLesekern.stand.geputzt,
  };
  await w.terminate();
  return r;
});
soll(
  huelle.tess === huelle.kern && huelle.arbeiter === huelle.kern && huelle.kern >= 1,
  `Tesseract einmal umhüllt (Lesekern Fassung ${huelle.kern})`,
);
soll(huelle.geputzt === 1, `nach einer gelesenen Seite genau einmal geputzt (${huelle.geputzt})`);
soll(/Rechnung/.test(t.text) && /4711/.test(t.text), `Tesseract liest: ${JSON.stringify(t.text.trim().slice(0, 60))}`);
const p = await lesen('genau')(page);
soll(
  p.leser === 'paddle' && /Rechnung/i.test(p.text) && /4711/.test(p.text),
  `PaddleOCR liest (${p.leser}): ${JSON.stringify(p.text.trim().slice(0, 60))}`,
);
soll(!(p.stand && p.stand.ersatz), 'PaddleOCR ohne Rückfall auf Tesseract');

// Einstellungen landen unter dem Präfix des Familienbüros
const schluessel = await page.evaluate(() => {
  const roh = Storage.prototype.key;
  return Array.from({ length: localStorage.length }, (_, i) => roh.call(localStorage, i));
});
soll(
  schluessel.includes('fb_wfp_texterkennung_v1') && !schluessel.includes('wfp_texterkennung_v1'),
  'Wahl der Texterkennung unter „fb_wfp_…“',
);

// Datenbanken: Stapel öffnen lassen, dann von außerhalb des Klons (ohne Brücke) die echten Namen ansehen
await page.evaluate(async () => {
  await new Promise((ok, nein) => {
    const r = indexedDB.open('WorkflohPDFStapel1', 1);
    r.onupgradeneeded = () => {};
    r.onsuccess = () => {
      r.result.close();
      ok();
    };
    r.onerror = () => nein(r.error);
  });
});
const draussen = await ctx.newPage();
await draussen.goto(new URL('../sprache.html', URL_).href);
const dbs = (await draussen.evaluate(() => indexedDB.databases())).map((d) => d.name);
soll(
  dbs.includes('FamilienbueroWFPDF1') && dbs.includes('FamilienbueroWFPDFStapel1'),
  `eigene Datenbanken am Ursprung: ${dbs.filter((n) => /WFPDF|Workfloh/.test(n)).join(', ')}`,
);
soll(
  !dbs.includes('WorkflohPDF1') && !dbs.includes('WorkflohPDFStapel1'),
  'keine Datenbank der Web-App Workflow PDF angelegt',
);
soll(fehler.length === 0, `keine Seitenfehler${fehler.length ? ': ' + fehler.join(' | ') : ''}`);

// 360 px: kein Querlaufen
await page.setViewportSize({ width: 360, height: 780 });
const quer = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
soll(quer <= 1, '360 px ohne Querlaufen');

// Gegenprobe: ohne Brücke heißt die Stapel-Datenbank wie in der Web-App (die Probe sieht den Unterschied).
const gegen = await browser.newContext();
const gp = await gegen.newPage();
await gp.route('**/fb-wfpdf-bruecke.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
await gp.goto(URL_);
await gp.waitForFunction(() => window.WFP && window.WFP.Stapel, null, { timeout: 30000 });
await gp.evaluate(
  () =>
    new Promise((ok) => {
      const r = indexedDB.open('WorkflohPDFStapel1', 1);
      r.onsuccess = () => {
        r.result.close();
        ok();
      };
    }),
);
const gdbs = (await gp.evaluate(() => indexedDB.databases())).map((d) => d.name);
soll(
  gdbs.includes('WorkflohPDFStapel1'),
  'Gegenprobe: ohne Brücke fremder Name „WorkflohPDFStapel1“ (rot erwartet → hier grün)',
);

// Workflow PDF 1.2.1: gescanntes PDF (nur Bild) wird beim Öffnen erkannt; das Ergebnis liegt im Fach „texte“. Es muss in der
// Datenbank des Familienbüros landen (FamilienbueroWFPDF1), nicht in der der Web-App Workflow PDF. Gegenprobe ohne Brücke.
// Workflow PDF 1.2.3: der Prüfkern richtet seinen Tesseract-Worker mit debug_file '/dev/null' ein (sonst Diagnosesätze als
// console.error). Aufgezeichnet am Tesseract-Objekt, außen um die Hülle des Lesekerns. Gegenprobe „alterKern“: dieselbe Datei
// ohne das 4. Argument (Stand 1.2.2) → der Worker des Prüfkerns ist nicht stumm.
const TESS_AUFZEICHNEN = () => {
  window.__tess = [];
  const haken = setInterval(() => {
    const T = window.Tesseract;
    if (!T || T.__aufgezeichnet || typeof T.createWorker !== 'function') return;
    const cw = T.createWorker;
    T.createWorker = async function (sprachen, oem, cfg, init) {
      const e = {
        pruefkern: /pruefer-anhang\.js/.test(new Error().stack || ''),
        init: init ? JSON.parse(JSON.stringify(init)) : null,
        param: [],
        vorErstemLesen: null,
      };
      window.__tess.push(e);
      const w = await cw.apply(this, arguments);
      const sp = w.setParameters.bind(w);
      const rc = w.recognize.bind(w);
      w.setParameters = (p) => (e.param.push(Object.assign({}, p)), sp(p));
      w.recognize = function () {
        if (e.vorErstemLesen === null) e.vorErstemLesen = e.param.map((p) => Object.assign({}, p));
        return rc.apply(this, arguments);
      };
      return w;
    };
    Object.defineProperty(T, '__aufgezeichnet', { value: true });
    clearInterval(haken);
  }, 2);
};
const stumm = (e) =>
  (e.init && e.init.debug_file === '/dev/null') || (e.vorErstemLesen || []).some((p) => p.debug_file === '/dev/null');

async function scanProbe({ ohneBruecke = false, alterKern = false } = {}) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const pg = await c.newPage();
  const konsole = [];
  pg.on('console', (m) => m.type() === 'error' && konsole.push(m.text()));
  await pg.addInitScript(TESS_AUFZEICHNEN);
  if (alterKern)
    await pg.route('**/workflow-pdf/assets/pruefer-anhang.js*', async (r) => {
      const a = await r.fetch();
      const js = await a.text();
      const alt = js.replace(', { debug_file: "/dev/null" });', ');');
      await r.fulfill({ response: a, body: alt === js ? 'throw new Error("Stelle nicht gefunden")' : alt });
    });
  if (ohneBruecke)
    await pg.route('**/fb-wfpdf-bruecke.js*', (r) =>
      r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }),
    );
  await pg.goto(URL_);
  await pg.waitForFunction(() => window.__wfpdf && window.WFPLesekern && window.PDFLib, null, { timeout: 30000 });
  await pg.evaluate(async () => {
    const doc = await PDFLib.PDFDocument.create();
    const cv = document.createElement('canvas');
    cv.width = 1240;
    cv.height = 1754;
    const x = cv.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, cv.width, cv.height);
    x.fillStyle = '#111';
    x.font = '40px sans-serif';
    ['Stadtwerke Musterstadt', 'Rechnung Nummer 4711', 'Der Zitronenbaum im Hof'].forEach((t, i) =>
      x.fillText(t, 120, 200 + i * 70),
    );
    const png = await new Promise((r) => cv.toBlob((b) => b.arrayBuffer().then(r), 'image/png'));
    const img = await doc.embedPng(png);
    doc.addPage([595.28, 841.89]).drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
    const neu = await window.__wfpdf.importDateien(
      [new File([await doc.save()], 'Scan.pdf', { type: 'application/pdf' })],
      null,
      {
        still: true,
      },
    );
    window.__scanId = neu[0].id;
    window.__wfpdf.oeffneDok(neu[0].id);
  });
  const hinweis = await pg
    .waitForFunction(
      () => {
        const e = document.getElementById('edOcr');
        return e && !e.hidden ? e.textContent : null;
      },
      null,
      { timeout: 30000 },
    )
    .then((h) => h.jsonValue())
    .catch(() => null);
  await pg.waitForFunction(() => document.getElementById('edOcr').hidden, null, { timeout: 180000 }).catch(() => null);
  await pg.fill('#edSuche', 'Zitronenbaum');
  const fund = await pg
    .waitForFunction(() => /^1 \/ 1$/.test(document.getElementById('edSuchZahl').textContent), null, { timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  // 1.2.2: die Prüfung auf versteckte Anweisungen läuft beim Öffnen von selbst (≤ 60 Seiten); ihr Ergebnis steht als
  // „pruefung“ im Fach „docs“.
  // Echtes Abwarten (waitForFunction mit async-Prädikat sähe das Promise als „wahr“ und wartete nicht).
  let geprueft = false;
  for (let i = 0; i < 180 && !geprueft; i++) {
    geprueft = await pg.evaluate(async () => !!(await window.WFP.DB.get('docs', window.__scanId))?.pruefung);
    if (!geprueft) await pg.waitForTimeout(1000);
  }
  const geputzt = await pg.evaluate(() => window.WFPLesekern.stand.geputzt);
  const draussen = await c.newPage();
  await draussen.goto(new URL('../sprache.html', URL_).href);
  const lage = await draussen.evaluate(async () => {
    const namen = (await indexedDB.databases()).map((d) => d.name);
    const lies = (name) =>
      new Promise((ok) => {
        if (!namen.includes(name)) return ok(null);
        const r = indexedDB.open(name);
        r.onsuccess = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('texte')) return (db.close(), ok([]));
          const q = db.transaction('texte').objectStore('texte').getAll();
          q.onsuccess = () => (
            db.close(),
            ok(
              q.result
                .filter((t) => t.ocr)
                .map((t) =>
                  t.seiten
                    .flat()
                    .map((a) => a[0])
                    .join(' '),
                ),
            )
          );
        };
      });
    const pruefungen = (name) =>
      new Promise((ok) => {
        if (!namen.includes(name)) return ok(null);
        const r = indexedDB.open(name);
        r.onsuccess = () => {
          const db = r.result;
          if (!db.objectStoreNames.contains('docs')) return (db.close(), ok(0));
          const q = db.transaction('docs').objectStore('docs').getAll();
          q.onsuccess = () => (db.close(), ok(q.result.filter((d) => d.pruefung).length));
        };
      });
    return {
      fb: await lies('FamilienbueroWFPDF1'),
      fremd: await lies('WorkflohPDF1'),
      pruefFb: await pruefungen('FamilienbueroWFPDF1'),
      pruefFremd: await pruefungen('WorkflohPDF1'),
    };
  });
  const tess = await pg.evaluate(() => window.__tess);
  await c.close();
  return { hinweis, fund, geputzt, geprueft, lage, kern: tess.filter((e) => e.pruefkern), konsole };
}
const scan = await scanProbe();
soll(
  /Text wird erkannt/.test(scan.hinweis || ''),
  `PDF 1.2.1: gescanntes PDF wird beim Öffnen erkannt („${scan.hinweis}“)`,
);
soll(scan.fund, 'PDF 1.2.1: die Suche findet erkannten Text („Zitronenbaum“ 1 / 1)');
soll(scan.geputzt >= 1, `PDF 1.2.1: die Erkennung läuft über den Lesekern des Klons (geputzt: ${scan.geputzt})`);
soll(
  !!scan.lage.fb && scan.lage.fb.some((t) => /Zitronenbaum/.test(t)) && !scan.lage.fremd,
  `PDF 1.2.1: Erkennungsergebnis liegt in FamilienbueroWFPDF1, nicht in WorkflohPDF1 (${JSON.stringify(scan.lage).slice(0, 160)})`,
);
soll(scan.geprueft, 'PDF 1.2.2: Prüfung beim Öffnen läuft von selbst (1 Seite ≤ 60) und legt ein Ergebnis ab');
soll(
  scan.lage.pruefFb === 1 && scan.lage.pruefFremd === null,
  `PDF 1.2.2: Prüfergebnis liegt in FamilienbueroWFPDF1, nicht in WorkflohPDF1 (fb ${scan.lage.pruefFb}, fremd ${scan.lage.pruefFremd})`,
);
soll(
  scan.kern.length >= 1 && scan.kern.every(stumm),
  `PDF 1.2.3: der Tesseract-Worker des Prüfkerns schreibt keine Diagnose (debug_file /dev/null vor dem ersten Lesen; ${scan.kern.length} Worker)`,
);
soll(
  !scan.konsole.some((t) => /Image too small|Line cannot be recognized|tesseract/i.test(t)),
  `PDF 1.2.3: keine Tesseract-Meldung in der Konsole nach Erkennung und Prüfung (${JSON.stringify(scan.konsole).slice(0, 200)})`,
);
const scanAlt = await scanProbe({ alterKern: true });
soll(
  scanAlt.geprueft && scanAlt.kern.length >= 1 && !scanAlt.kern.some(stumm),
  `Gegenprobe PDF 1.2.3: mit dem Prüfkern aus 1.2.2 ist der Worker nicht stumm (rot erwartet → hier grün; ${scanAlt.kern.length} Worker)`,
);
const scanOhne = await scanProbe({ ohneBruecke: true });
soll(
  !!scanOhne.lage.fremd && scanOhne.lage.fremd.length > 0,
  'Gegenprobe PDF 1.2.1: ohne Brücke landet das Ergebnis in der Datenbank der Web-App (rot erwartet → hier grün)',
);
soll(
  scanOhne.lage.pruefFremd === 1 && scanOhne.lage.pruefFb === null,
  'Gegenprobe PDF 1.2.2: ohne Brücke landet das Prüfergebnis in der Datenbank der Web-App (rot erwartet → hier grün)',
);

// Spracheingabe: die EINE Wahl des Familienbüros gilt auch im Klon (Klaus 09.12.2026). Android-App gestellt; das
// Such-Mikrofon (#bibMic) nimmt bei Wahl „Android“ das Plugin AndroidDiktat, bei „Google“ das Sprachfenster (ProSpeech).
// Gegenprobe: ohne Brücke ignoriert der Klon die Wahl.
const SPRACH_HUELLE = (weg) => `
  localStorage.setItem('fb-spracherkennung', JSON.stringify({ weg: '${weg}' }));
  window.__start = []; window.__fenster = 0;
  const h = {};
  window.Capacitor = { isNativePlatform: () => true, Plugins: {
    AndroidDiktat: {
      verfuegbar: async () => ({ da: true }),
      start: async (o) => { window.__start.push(o); setTimeout(() => (h.teil||[]).forEach(f => f({ text: 'Rechnung', fertig: true })), 50); return {}; },
      stop: async () => { (h.ende||[]).forEach(f => f({})); return {}; },
      addListener: (e, f) => { (h[e] ||= []).push(f); return { remove() { h[e] = (h[e]||[]).filter(x => x !== f); } }; },
    },
    ProSpeech: { listen: async () => { window.__fenster++; return { text: 'Rechnung' }; } },
  } };`;
async function sprachProbe(weg, ohneBruecke = false) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const pg = await c.newPage();
  await pg.addInitScript(SPRACH_HUELLE(weg));
  if (ohneBruecke)
    await pg.route('**/fb-wfpdf-bruecke.js*', (r) =>
      r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }),
    );
  await pg.goto(URL_);
  await pg.waitForFunction(() => window.WFP && window.WFP.Stapel, null, { timeout: 30000 });
  await pg.waitForSelector('#bibMic', { timeout: 10000 }).catch(() => null);
  const z0 = await pg.evaluate(() => ({
    da: !!document.getElementById('bibMic'),
    aus: !!document.getElementById('bibMic')?.disabled,
  }));
  if (z0.da && !z0.aus) await pg.click('#bibMic');
  await pg.waitForTimeout(1500);
  const z = await pg.evaluate(() => ({
    starts: window.__start.length,
    fenster: window.__fenster,
    suche: document.getElementById('bibSuche')?.value || '',
  }));
  await pg.evaluate(() => document.querySelector('.wfs-fertig')?.click());
  await c.close();
  return { ...z0, ...z };
}
const pdfAndroid = await sprachProbe('android');
soll(
  pdfAndroid.starts === 1 && pdfAndroid.fenster === 0 && /Rechnung/.test(pdfAndroid.suche),
  `PDF: Wahl „Android“ → Such-Mikrofon nimmt das Android-Plugin, Text im Suchfeld (${JSON.stringify(pdfAndroid)})`,
);
const pdfGoogle = await sprachProbe('google');
soll(
  pdfGoogle.starts === 0 && pdfGoogle.fenster === 1,
  `Gegenprobe PDF: Wahl „Google“ → Sprachfenster, nicht das Plugin (${JSON.stringify(pdfGoogle)})`,
);
const pdfOhne = await sprachProbe('android', true);
soll(
  pdfOhne.starts === 0,
  `Gegenprobe PDF: ohne Brücke ignoriert der Klon die Wahl (rot erwartet → hier grün) (${JSON.stringify(pdfOhne)})`,
);

// Gegenprobe zur Zählung: ein zweiter Anschluss (doppelte Skripte) wird gesehen.
const doppelt = await browser.newContext();
const dp = await doppelt.newPage();
await dp.route('**/workflow-pdf/index.html*', async (r) => {
  const a = await r.fetch();
  const html = (await a.text()).replace(
    '<script defer src="assets/stapel.js?v=1"></script>',
    '<script defer src="assets/stapel.js?v=1"></script><script defer src="assets/stapel.js?v=1#2"></script>',
  );
  await r.fulfill({ response: a, body: html });
});
await dp.goto(URL_);
await dp.waitForFunction(() => window.WFP && window.WFP.Stapel, null, { timeout: 30000 });
const zweimal = await zaehlen(dp);
soll(
  zweimal.skripte[0] === 2,
  `Gegenprobe: doppelter Stapel-Anschluss wird gezählt (${zweimal.skripte[0]}, rot erwartet → hier grün)`,
);

await browser.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
