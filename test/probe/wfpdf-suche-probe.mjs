// Familienbüro Pro: Suche im eingebetteten Workflow PDF (ab 1.2.18, Klaus 25.12.2026): Die Suche nach Bedeutung läuft nach jeder Wortsuche, und
// Alltagswörter wie „Krankschreibung“ finden die Arbeitsunfähigkeitsbescheinigung. Nur erfundene Unterlagen, Sprachmodell gestellt.
//   PROBE_URL=http://localhost:4173/workflow-pdf/index.html node test/probe/wfpdf-suche-probe.mjs   (FOTOS=<Ordner> legt Bilder ab)
// Vorbild: tools/native/test-suche-bedeutung.mjs in Workflow PDF Pro. Gegenproben: ohne Wortliste, ohne Anschluss.
import { chromium } from '@playwright/test';

const URL_ = process.env.PROBE_URL || 'http://localhost:4173/workflow-pdf/index.html';
const FOTOS = process.env.FOTOS || '';
const AU = 'Arbeitsunfähigkeitsbescheinigung März 2026';
const GEHALT = 'Gehaltsabrechnung März 2026';
const FRAGE = 'ich suche meine Krankschreibungen';
const UNTERLAGEN = [
  [
    GEHALT,
    [
      'Muster GmbH, Lohnburo. Bruttobezüge für März 2026.',
      'Fehlzeit laut Krankschreibung: 5 Tage, Entgeltfortzahlung 100 Prozent.',
    ],
  ],
  [
    AU,
    [
      'Arbeitsunfähigkeitsbescheinigung, Erstbescheinigung, Ausfertigung für Versicherte.',
      'Arbeitsunfähig seit 02.03.2026 bis einschließlich 06.03.2026.',
    ],
  ],
  ['Mietvertrag Musterweg 5', ['Mietvertrag über Wohnraum, drei Zimmer, Küche, Bad.']],
  ['Stromrechnung 2025', ['Jahresabrechnung Strom, Zählerstand 18.204 kWh.']],
  ['Zahnarztrechnung Januar', ['Rechnung über zahnärztliche Leistungen, professionelle Zahnreinigung.']],
  ['Grundsteuerbescheid 2026', ['Die Gemeinde Musterstadt setzt die Grundsteuer fest.']],
];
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

/** Gestelltes Modell: jeder Begriff ist eine Richtung. Prüft den Weg durch die App, nicht die Güte des echten Modells. */
function modellStellen() {
  const zahl = (window.__emb = { init: 0, texte: [] });
  const BEGRIFFE = [
    /krank|arbeitsunf|attest/gi,
    /gehalt|lohn|brutto/gi,
    /miet|wohn/gi,
    /strom|zähler/gi,
    /zahn/gi,
    /steuer/gi,
    /aufzug|rundschreiben/gi,
  ];
  const vek = (s) => {
    const v = new Float32Array(384);
    v[383] = 2.2;
    BEGRIFFE.forEach((b, i) => {
      const n = (s.match(b) || []).length;
      if (n) v[i] = 1 + Math.min(n - 1, 3) * 0.15;
    });
    let h = 7;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    v[20 + (h % 300)] = 0.35;
    const l = Math.hypot(...v);
    return v.map((x) => x / l);
  };
  window.SbkimEmbedding = {
    init: async () => void zahl.init++,
    isReady: () => true,
    embedQuery: async (s) => vek(s),
    embedQueryBatch: async (a) => a.map(vek),
    embedPassage: async (s) => vek(s),
    embedPassageBatch: async (a) => {
      zahl.texte.push(...a);
      return a.map(vek);
    },
  };
}
const bereit = (pg) =>
  pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.WFP?.Stapel, null, { timeout: 30000 });
async function seite({ w = 1280, h = 800, modell = true, weg = [] } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, locale: 'de-DE' });
  const netz = [];
  await c.route(/^https:\/\//, (r) => {
    netz.push(r.request().url());
    return r.abort();
  });
  if (modell) await c.addInitScript(modellStellen);
  const pg = await c.newPage();
  const fehler = [];
  pg.on('pageerror', (e) => fehler.push(String(e)));
  for (const x of weg)
    await pg.route(`**/${x}*`, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await pg.goto(URL_);
  await bereit(pg);
  return { c, pg, netz, fehler };
}
const einlesen = (pg, liste = UNTERLAGEN) =>
  pg.evaluate(async (liste) => {
    const { PDFDocument, StandardFonts } = window.PDFLib;
    const files = [];
    for (const [name, zeilen] of liste) {
      const pdf = await PDFDocument.create();
      const f = await pdf.embedFont(StandardFonts.Helvetica);
      const p = pdf.addPage([595, 842]);
      zeilen.forEach((z, i) => p.drawText(z, { x: 50, y: 760 - i * 24, size: 10, font: f }));
      files.push(new File([await pdf.save()], name + '.pdf', { type: 'application/pdf' }));
    }
    await window.__wfpdf.importDateien(files, null, { still: true });
  }, liste);
const suchen = async (pg, q) => {
  await pg.fill('#bibSuche', q);
  await pg.press('#bibSuche', 'Enter');
};
const namen = (pg) =>
  pg.evaluate(() =>
    [...document.querySelectorAll('#dokGitter > .dok')].map(
      (k) => window.__wfpdf.S.docs.find((d) => d.id === k.dataset.id)?.name,
    ),
  );
const eingeordnet = (pg) =>
  pg.waitForFunction(
    () => !window.__wfpdf.bedeutung.BED.einLauf && window.__wfpdf.bedeutung.offeneEinordnen().length === 0,
    null,
    { timeout: 60000 },
  );
const gerechnet = (pg, q) =>
  pg.waitForFunction((q) => window.__wfpdf.bedeutung.BED.ergebnis?.frage === q, q, { timeout: 20000 });
const foto = async (pg, name) => {
  if (!FOTOS) return;
  await pg.waitForTimeout(1200); // die Liste rollt weich an die Treffer
  await pg.screenshot({ path: `${FOTOS}/${name}.png` });
};

// ---------- 1. Aus und an, Handy und Tablet ----------
for (const [w, h] of [
  [360, 740],
  [1280, 800],
]) {
  const { c, pg, netz, fehler } = await seite({ w, h });
  await einlesen(pg);
  for (const q of [FRAGE, 'Krankschreibung', 'gelber Schein']) {
    await suchen(pg, q);
    const l = await namen(pg);
    soll(l[0] === AU, `${w}: aus, „${q}“ → ${l.join(' | ')}`);
  }
  await suchen(pg, FRAGE);
  const angebot = pg.locator('[data-bed-angebot-an]');
  soll(
    (await angebot.count()) === 1 && (await angebot.isVisible()),
    `${w}: Angebot „nach Bedeutung“, obwohl Wörter etwas fanden`,
  );
  soll(
    (await pg.evaluate(() => window.__emb.init)) === 0 && netz.length === 0,
    `${w}: ohne Tipp nichts geladen (${netz.length})`,
  );
  await foto(pg, `suche-aus-${w}`);
  await pg.evaluate(() => {
    window.__wfpdf.EINST.bedeutung = true;
    window.__wfpdf.einstSpeichern();
    return window.__wfpdf.bedeutung.bedeutungStarten();
  });
  await eingeordnet(pg);
  await suchen(pg, '');
  await suchen(pg, FRAGE);
  await gerechnet(pg, FRAGE);
  let l = await namen(pg);
  soll(l[0] === AU && l.includes(GEHALT) && new Set(l).size === l.length, `${w}: an → ${l.join(' | ')}`);
  await foto(pg, `suche-an-${w}`);
  // Allein über die Bedeutung: ohne Wortliste steht das Suchwort in keinem Dokument
  await pg.evaluate(() => {
    globalThis.__WFP_ALLTAG = null;
    window.__wfpdf.suche.TEXTE.clear();
  });
  await suchen(pg, 'Krankschreibungen');
  await gerechnet(pg, 'Krankschreibungen');
  l = await namen(pg);
  soll(l.slice(0, 2).includes(AU), `${w}: ohne Wortliste, nur Bedeutung → ${l.join(' | ')}`);
  // Neuladen: bleibt an (das Modell liegt im Vorrat), Neues wird still eingeordnet
  await pg.evaluate(async () => {
    const v = await caches.open('transformers-cache');
    // alle vier Dateien: seit 1.2.21 gilt ein halb gespeichertes Modell als „nicht auf dem Gerät“
    for (const d of ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'])
      await v.put(`https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/${d}`, new Response('x'));
  });
  await pg.reload();
  await bereit(pg);
  await einlesen(pg, [['Neuer Brief', ['Rundschreiben zum Aufzug.']]]);
  await eingeordnet(pg);
  // Texte, nicht Blöcke: seit 1.2.21 rechnet der Klon den ersten Abschnitt allein, um das Gerät zu messen
  soll(
    await pg.evaluate(
      () =>
        window.__wfpdf.EINST.bedeutung &&
        window.__wfpdf.S.docs.length === 7 &&
        window.__emb.texte.sort().join('|') === 'Neuer Brief|Rundschreiben zum Aufzug.',
    ),
    `${w}: nach dem Neuladen an, nur das Neue eingeordnet`,
  );
  soll((await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${w}: kein Querlaufen`);
  soll(fehler.length === 0, `${w}: keine Fehler ${fehler.join(' ')}`);
  await c.close();
}

// ---------- 2. Das stille Einordnen wartet ----------
async function pause(weg) {
  const { c, pg } = await seite({ weg });
  const frage = () => pg.evaluate(() => (window.WFPEinordnenPause ? window.WFPEinordnenPause() : null));
  await pg.waitForTimeout(1600);
  const ruhe = await frage();
  await pg.click('#bibSuche');
  await pg.keyboard.type('Auf');
  const tippen = await frage();
  await pg.waitForTimeout(1700);
  const danach = await frage();
  await pg.evaluate(() => {
    let z = document.getElementById('wppOcrZeile');
    if (!z) {
      z = document.createElement('div');
      z.id = 'wppOcrZeile';
      document.body.append(z);
    }
    z.hidden = false;
  });
  const ocr = await frage();
  await c.close();
  return { ruhe, tippen, danach, ocr };
}
const p = await pause([]);
soll(p.ruhe === false && p.danach === false, 'in Ruhe wird eingeordnet');
soll(p.tippen === true && p.ocr === true, 'beim Tippen und während der Texterkennung wartet es');
const ohne = await pause(['fb-wpp-anschluss.js']);
soll(ohne.tippen === null, 'Gegenprobe: ohne Anschluss fragt niemand');

// ---------- 2b. „HU / AU“ heißt Abgasuntersuchung, nicht Krankschreibung ----------
{
  const { c, pg } = await seite({});
  const tuev = 'Werkstatt März 2026';
  await einlesen(pg, [...UNTERLAGEN, [tuev, ['Prüfbericht HU / AU, Fahrzeug bestanden, Plakette zugeteilt.']]]);
  await suchen(pg, 'Krankschreibung');
  const krank = await namen(pg);
  await suchen(pg, 'TÜV');
  const auto = await namen(pg);
  soll(krank[0] === AU && !krank.includes(tuev), `TÜV-Bericht ist keine Krankschreibung: ${krank.join(' | ')}`);
  soll(auto.length === 1 && auto[0] === tuev, `„TÜV“ → ${auto.join(' | ')}`);
  await c.close();
}

// ---------- 3. Gegenprobe: ohne Wortliste steht die Bescheinigung beim einzelnen Wort nicht oben ----------
{
  const { c, pg } = await seite({ weg: ['assets/alltagswoerter.js'] });
  await einlesen(pg);
  await suchen(pg, 'Krankschreibung');
  const l = await namen(pg);
  soll(l[0] !== AU, `Gegenprobe ohne Wortliste: ${l.join(' | ')}`);
  await c.close();
}

// ---------- 4. 500 Dokumente ----------
{
  const { c, pg, fehler } = await seite({});
  await pg.evaluate(async () => {
    const D = window.WFP.DB;
    const t = 'Rundschreiben an alle Bewohner im Musterweg. Der Aufzug wird gewartet, bitte die Treppe benutzen.'.split(
      ' ',
    );
    for (let i = 0; i < 500; i++) {
      const id = 'd' + i;
      const j = new Date(Date.now() - i * 1000).toISOString();
      const s = Array.from({ length: 220 }, (_, k) => [
        t[k % t.length] + (k === 7 ? ' Nummer ' + i : ''),
        5 + (k % 9) * 10,
        5 + ((k / 9) | 0) * 3.5,
        8,
        2,
      ]);
      await D.put('texte', { id, seiten: [s] });
      await D.put('docs', {
        id,
        name: 'Schreiben ' + i,
        pages: [{ w: 595, h: 842 }],
        fields: [],
        createdAt: j,
        updatedAt: j,
        thumb: '',
      });
    }
    window.__wfpdf.EINST.bedeutung = true;
    window.__wfpdf.einstSpeichern();
    const v = await caches.open('transformers-cache');
    // alle vier Dateien: seit 1.2.21 gilt ein halb gespeichertes Modell als „nicht auf dem Gerät“
    for (const d of ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'])
      await v.put(`https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/${d}`, new Response('x'));
  });
  await einlesen(pg);
  await pg.addInitScript(() => {
    window.__lang = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lang.push(Math.round(e.duration)))).observe({
      type: 'longtask',
    });
  });
  await pg.reload();
  await bereit(pg);
  await pg.waitForFunction(() => window.__wfpdf.S.docs.length >= 506, null, { timeout: 30000 });
  const block = () => pg.evaluate(() => Math.max(0, ...window.__lang.splice(0)));
  await pg.waitForTimeout(1000);
  await block(); // Laden der Seite selbst zählt nicht
  await eingeordnet(pg);
  const still = await block();
  await suchen(pg, FRAGE);
  await gerechnet(pg, FRAGE);
  await pg.waitForTimeout(500);
  const wenige = await block();
  const oben = (await namen(pg))[0];
  await suchen(pg, 'Aufzug');
  await gerechnet(pg, 'Aufzug');
  await pg.waitForTimeout(500);
  const viele = await block();
  soll(oben === AU, `506 Dokumente: oben steht „${oben}“`);
  soll(
    Math.max(still, wenige, viele) < 200,
    `506 Dokumente, längster Block: Einordnen ${still}, Suche ${wenige}, 500 Treffer ${viele} ms`,
  );
  soll(fehler.length === 0, `506 Dokumente: keine Fehler ${fehler.join(' ')}`);
  await c.close();
}

await browser.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
