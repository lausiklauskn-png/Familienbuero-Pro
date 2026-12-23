// Familienbüro Pro: „Mit KI übersetzen“ im PDF-Teil geht verdeckt hinaus (Fund der Privaten Akte, 23.12.2026). Gebauter Stand, echte
// Oberfläche, echte Maske; die Anfrage an den Anbieter wird abgefangen und verlässt den Browser nicht. Alles erfunden.
//   PROBE_URL=http://localhost:4173/workflow-pdf/index.html [FOTOS=/pfad] node test/probe/ki-maske-probe.mjs
// Gegenproben: ohne den Anschluss geht der Name im Klartext hinaus; lädt die Maske nicht, geht gar nichts hinaus.
import { chromium } from '@playwright/test';

const URL_ = process.env.PROBE_URL || 'http://localhost:4173/workflow-pdf/index.html';
let gruen = 0;
let rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
const GEHEIM = /Mara|Testfeld|Lindenweg|3704|4711-0815|Mooskamp/;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});

async function lauf(art, { w = 1280, h = 800, anbieter = 'mistral' } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, locale: 'de-DE' });
  const pg = await c.newPage();
  const hinaus = [];
  await pg.route(/api\.(mistral|anthropic|openai)\./, async (r) => {
    const body = r.request().postData() || '';
    hinaus.push(body);
    const m = JSON.parse(body).messages;
    const inhalt = m[m.length - 1].content;
    // „Übersetzt“ wird nur ein Sachwort; die Platzhalter kommen heil zurück.
    const t = JSON.stringify({ t: JSON.parse(inhalt).t.map((x) => x.replace('Termin', 'Appointment')) });
    await r.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(
        anbieter === 'anthropic'
          ? { content: [{ type: 'text', text: t }], stop_reason: 'end_turn' }
          : { choices: [{ message: { content: t }, finish_reason: 'stop' }] },
      ),
    });
  });
  if (art === 'ohne Anschluss')
    await pg.route('**/fb-wfpdf-bruecke.js*', async (r) => {
      const a = await r.fetch();
      const t = await a.text();
      if (!t.includes('W.WFP.kiMaske = {') || !t.includes('W.WFP.kiMaskePflicht = true'))
        throw new Error('Anschluss nicht gefunden');
      const ohne = t.replace('W.WFP.kiMaske = {', 'W.__ohneMaske = {').replace('W.WFP.kiMaskePflicht = true;', '');
      await r.fulfill({ response: a, body: ohne });
    });
  if (art === 'Maske lädt nicht') await pg.route('**/fb-ki-maske.js*', (r) => r.fulfill({ status: 404, body: '' }));
  await pg.addInitScript(() => localStorage.setItem('fb_wpp_ocr_v1', 'aus'));
  await pg.goto(URL_);
  await pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.pdfjsLib, null, { timeout: 30000 });
  const id = await pg.evaluate(async (anbieter) => {
    const L = window.PDFLib;
    const d = await L.PDFDocument.create();
    const f = await d.embedFont(L.StandardFonts.Helvetica);
    const seite = (zeilen) => {
      const p = d.addPage([595, 842]);
      zeilen.forEach((z, i) => p.drawText(z, { x: 60, y: 760 - i * 44, size: 12, font: f }));
    };
    seite([
      'An Mara Testfeld, Lindenweg 12, 12345 Musterstadt',
      'Sehr geehrte Frau Testfeld,',
      'der Termin am Montag gilt weiter.',
      'Konto DE89 3704 0044 0532 0130 00',
      'Kundennummer: 4711-0815',
    ]);
    // Seite 2: der Name steht allein, ohne jedes Kennwort.
    seite(['Testfeld', 'Der Termin wird bestätigt.']);
    const E = window.__wfpdf.EINST;
    E.anbieter = anbieter;
    E.schluessel[anbieter] = 'probe-schluessel-erfunden';
    E.ueRueck = false;
    const datei = new File([await d.save()], 'Brief.pdf', { type: 'application/pdf' });
    return (await window.__wfpdf.importDateien([datei], null, { still: true }))[0].id;
  }, anbieter);
  await pg.waitForTimeout(800);
  await pg.evaluate((id) => void window.__wfpdf.dlg.uebersetzenDialog([id]), id);
  await pg.waitForSelector('#modals [data-weg="ki"]:not([disabled])');
  await pg.evaluate(() => {
    const r = document.querySelector('#modals [data-rueck]');
    if (r?.checked) r.click();
  });
  const knopf = await pg.textContent('#modals [data-weg="ki"]');
  if (process.env.FOTOS) await pg.screenshot({ path: `${process.env.FOTOS}/ki-maske-${art}-${w}x${h}.png` });
  await pg.click('#modals [data-weg="ki"]');
  await pg.waitForSelector('#modals [data-j]');
  const frage = await pg.textContent('#modals .dlg:last-child').catch(() => '');
  await pg.click('#modals [data-j]');
  // Fertig, wenn die Übersetzung in der Bibliothek liegt oder nichts mehr kommt.
  let neu = null;
  for (let i = 0; i < 60 && !neu; i++) {
    await pg.waitForTimeout(500);
    neu = await pg.evaluate(async (id) => {
      const d = (await window.WFP.DB.all('docs')).find((x) => x.uebersetzung?.quelle === id);
      if (!d) return null;
      const b = await window.WFP.DB.getFile(d.id);
      if (!b) return null;
      const pdf = await window.pdfjsLib.getDocument({ data: b.slice(0) }).promise;
      let t = '';
      for (let n = 1; n <= pdf.numPages; n++)
        t += (await (await pdf.getPage(n)).getTextContent()).items.map((x) => x.str).join(' ') + '\n';
      return t;
    }, id);
    if (art === 'Maske lädt nicht' && i > 11) break;
  }
  const seite = await pg.evaluate(() => document.body.innerText);
  await c.close();
  return { hinaus: hinaus.join('\n'), zahl: hinaus.length, knopf, frage, neu: neu || '', seite };
}

for (const o of [{}, { w: 360, h: 740 }, { anbieter: 'anthropic' }]) {
  const r = await lauf('mit Maske', o);
  const wie = `${o.w ?? 1280}, ${o.anbieter ?? 'mistral'}`;
  soll(r.zahl > 0 && !GEHEIM.test(r.hinaus), `${wie}: ${r.zahl} Anfragen, nichts Persönliches im Klartext`);
  if (GEHEIM.test(r.hinaus)) console.log(r.hinaus.slice(0, 1500));
  soll(/⟦/.test(r.hinaus) && /gilt weiter/.test(r.hinaus), `${wie}: Platzhalter gehen hinaus, der übrige Text bleibt`);
  soll(/verdeckt/.test(r.knopf) && !/ohne Maske/.test(r.knopf), `${wie}: der Knopf sagt „verdeckt“`);
  soll(
    /Appointment/.test(r.neu) && /Testfeld/.test(r.neu) && !/⟦/.test(r.neu),
    `${wie}: in der fertigen Übersetzung stehen die Namen wieder, kein Platzhalter`,
  );
}
const ohne = await lauf('ohne Anschluss');
soll(/Mara Testfeld/.test(ohne.hinaus), 'Gegenprobe ohne Anschluss: der Name geht im Klartext hinaus');
const zu = await lauf('Maske lädt nicht');
soll(zu.zahl === 0 && !zu.neu, `Maske lädt nicht: gesperrt, keine Anfrage (${zu.zahl})`);
{
  const pg = await browser.newPage();
  await pg.route('**/fb-wfpdf-bruecke.js*', (r) => r.fulfill({ status: 404, body: '' }));
  await pg.goto(URL_, { waitUntil: 'commit' });
  await pg.waitForTimeout(3000);
  const z = await pg.evaluate(() => ({ text: document.documentElement.textContent, laeuft: !!window.__wfpdf }));
  soll(!z.laeuft && /nicht vollständig geladen/.test(z.text), `Brücke fehlt: der PDF-Teil startet nicht („${z.text}“)`);
  await pg.close();
}
// „Mit KI erkennen“ schickte ganze Seiten als Bild, das lässt sich nicht verdecken: im Familienbüro aus (WFP.wegeAus). Weder Knopf noch
// Programmweg, und der Datenschutz nennt ihn nicht. Gegenprobe ohne die Zeile in der Brücke: Knopf und Anfrage sind da.
for (const aus of [true, false]) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
  const pg = await c.newPage();
  let zahl = 0;
  await pg.route(/api\.(mistral|anthropic|openai)\./, async (r) => {
    zahl++;
    const inhalt = '{"text":"","felder":[],"keinFeld":[],"zusaetzlich":[]}';
    await r.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ choices: [{ message: { content: inhalt }, finish_reason: 'stop' }] }),
    });
  });
  if (!aus)
    await pg.route('**/fb-wfpdf-bruecke.js*', async (r) => {
      const a = await r.fetch();
      await r.fulfill({ response: a, body: (await a.text()).replace(/W\.WFP\.wegeAus = \[[^\]]*\];/, '') });
    });
  await pg.addInitScript(() => localStorage.setItem('fb_wpp_ocr_v1', 'aus'));
  await pg.goto(URL_);
  await pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.pdfjsLib, null, { timeout: 30000 });
  const r = await pg.evaluate(async () => {
    const d = await window.PDFLib.PDFDocument.create();
    d.addPage([595, 842]).drawText('Name: ____________', { x: 60, y: 700, size: 14 });
    const E = window.__wfpdf.EINST;
    E.anbieter = 'mistral';
    E.schluessel.mistral = 'probe-schluessel-erfunden';
    const datei = new File([await d.save()], 'Formular.pdf', { type: 'application/pdf' });
    const id = (await window.__wfpdf.importDateien([datei], null, { still: true }))[0].id;
    void window.__wfpdf.dlg.erkennenDialog([id]);
    await new Promise((g) => setTimeout(g, 800));
    return { knopf: !!document.querySelector('#modals [data-ki]'), dialog: !!document.querySelector('#modals .dlg') };
  });
  if (r.knopf) {
    await pg.click('#modals [data-ki]');
    await pg.waitForSelector('#modals [data-j]', { timeout: 5000 });
    await pg.click('#modals [data-j]');
    await pg.waitForTimeout(3500);
  }
  if (aus)
    soll(r.dialog && !r.knopf && zahl === 0, `Erkennen: kein Weg über die KI (Knopf ${r.knopf}, ${zahl} Anfragen)`);
  else soll(r.knopf && zahl > 0, `Gegenprobe ohne wegeAus: Knopf und Anfrage sind da (${zahl})`);
  if (aus) {
    await pg.goto(new URL('impressum.html', URL_).href);
    const t = await pg.evaluate(() => document.body.innerText);
    soll(
      /durch Platzhalter/.test(t) && !/KI-Felderkennung|Klartext/.test(t),
      'Datenschutz: nennt die Maske, nicht das Erkennen mit KI',
    );
    if (process.env.FOTOS) {
      await pg.evaluate(() =>
        [...document.querySelectorAll('h3')].find((x) => /4a/.test(x.textContent)).scrollIntoView(),
      );
      for (const [w, h] of [
        [1280, 800],
        [360, 740],
      ]) {
        await pg.setViewportSize({ width: w, height: h });
        await pg.waitForTimeout(200);
        await pg.screenshot({ path: `${process.env.FOTOS}/datenschutz-${w}x${h}.png` });
      }
    }
  }
  await c.close();
}
await browser.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
