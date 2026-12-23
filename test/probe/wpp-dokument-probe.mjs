// Familienbüro Pro: Probe der Dokumentansicht aus Workflow PDF Pro im eingebetteten Klon (familienbuero/wpp/).
// Aufruf: gebauten Stand ausliefern (`node bin/einfacher-server.mjs dist`, Port 4173), dann
//   PROBE_URL=http://localhost:4173/workflow-pdf/index.html node test/probe/wpp-dokument-probe.mjs
// Prüft den Einbau im Familienbüro: Kopf und Leiste, Farben der App, Schlüssel unter „fb_“, Markieren/Radieren in der
// gespeicherten Datei, Seiten ordnen, Zusammenführen, Hybrid „Schnell → Genau“, kein Verlust beim Weitertippen und beim
// Wechsel. Je Teil eine Gegenprobe. FOTOS=<Ordner> legt Bilder ab. Alle Dokumente sind erfunden.
import { chromium } from '@playwright/test';
import { ohneRandlos } from '../../handy/ohne-randlos.mjs';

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
const fehler = [];
const foto = async (pg, name) => {
  if (process.env.FOTOS) await pg.screenshot({ path: `${process.env.FOTOS}/${name}.png` });
};

async function seite({ w = 1280, h = 800, alt = null, leer = [], speicher = {}, fenster = {}, kern = null } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 600, locale: 'de-DE' });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => fehler.push(String(e)));
  // Für Gegenproben: ein Stück des Kerns in der Messkopie wegnehmen; fehlt die Stelle, ist die Gegenprobe wertlos.
  if (kern)
    await pg.route('**/assets/app.js*', async (r) => {
      const a = await r.fetch();
      let t = await a.text();
      for (const [von, zu] of kern) {
        if (t.split(von).length !== 2) throw new Error(`Stelle im Kern nicht gefunden: ${von}`);
        t = t.replace(von, () => zu);
      }
      await r.fulfill({ response: a, body: t });
    });
  for (const datei of leer)
    await pg.route(`**/${datei}*`, (r) => {
      const css = datei.endsWith('.css');
      return r.fulfill({ status: 200, contentType: css ? 'text/css' : 'text/javascript', body: '' });
    });
  await pg.addInitScript(
    ({ alt, speicher, fenster }) => {
      if (alt) window.__dokAlt = alt;
      Object.assign(window, fenster);
      for (const [k, v] of Object.entries(speicher)) localStorage.setItem(k, v);
    },
    { alt, speicher, fenster },
  );
  await pg.goto(URL_);
  await pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.pdfjsLib, null, { timeout: 30000 });
  return { c, pg };
}

const anlegen = (pg, name, seiten) =>
  pg.evaluate(
    async ({ name, seiten }) => {
      const doc = await PDFLib.PDFDocument.create();
      const f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
      for (let s = 1; s <= seiten; s++) {
        const p = doc.addPage([595, 842]);
        p.drawText(`${name} Blatt ${s}`, { x: 60, y: 760, size: 18, font: f });
        for (let i = 0; i < 12; i++)
          p.drawText(`Erfundene Zeile ${i + 1} ohne echten Inhalt`, { x: 60, y: 700 - i * 30, size: 12, font: f });
      }
      const datei = new File([await doc.save()], `${name}.pdf`, { type: 'application/pdf' });
      return (await window.__wfpdf.importDateien([datei], null, { still: true }))[0].id;
    },
    { name, seiten },
  );
const oeffnen = async (pg, id) => {
  await pg.evaluate((id) => void window.__wfpdf.oeffneDok(id), id);
  await pg.waitForFunction(
    (id) => window.__wfpdf.S.doc?.id === id && document.querySelectorAll('#seiten > .seite canvas').length,
    id,
  );
  await pg.waitForTimeout(600);
};
/** Texte der Seiten und Anmerkungen in der GESPEICHERTEN Datei. */
const gespeichert = (pg, id) =>
  pg.evaluate(async (id) => {
    const b = await window.WFP.DB.getFile(id);
    const pdf = await window.pdfjsLib.getDocument({ data: b.slice(0) }).promise;
    const r = { blatt: '', marken: 0 };
    for (let n = 1; n <= pdf.numPages; n++) {
      const p = await pdf.getPage(n);
      const t = (await p.getTextContent()).items.map((i) => i.str).join(' ');
      r.blatt += (/Blatt (\d+)/.exec(t) || [])[1] || '?';
      r.marken += (await p.getAnnotations()).filter((a) => a.subtype === 'Highlight').length;
    }
    return r;
  }, id);
const kasten = (pg, sel) =>
  pg.evaluate((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height };
  }, sel);

// ---------- 1. Kopf, Leiste, Farben, Lage ----------
async function ansicht(w, h) {
  const { c, pg } = await seite({ w, h });
  await foto(pg, `bibliothek-${w}x${h}`);
  const id = await anlegen(pg, 'Erfundener Bescheid', 3);
  await oeffnen(pg, id);
  await foto(pg, `dokument-${w}x${h}`);
  const m = await pg.evaluate(() => ({
    quer: document.documentElement.scrollWidth - innerWidth,
    textAendern: !!window.WPPText,
    kern: getComputedStyle(document.querySelector('#sc-ed > .ed-leiste')).display,
    kopf: document.getElementById('wppDokKopf').offsetHeight,
    luecke:
      document.getElementById('wppDokKopf').getBoundingClientRect().top -
      document.querySelector('header.kopf').getBoundingClientRect().bottom,
    gruppen: [...document.querySelectorAll('#wppWzLeiste [data-gruppe]')]
      .filter((b) => b.offsetWidth)
      .map((b) => b.dataset.gruppe),
    klein: [...document.querySelectorAll('#wppWzLeiste button, #wppDokKopf button')]
      .filter((b) => b.offsetWidth && Math.min(b.offsetWidth, b.offsetHeight) < 24)
      .map((b) => b.outerHTML.slice(0, 80)),
  }));
  const leiste = await kasten(pg, '#wppWzLeiste');
  const blatt = await kasten(pg, '#seiten > .seite');
  soll(m.quer <= 1, `${w}: kein Querlaufen (${m.quer})`);
  soll(m.kern === 'none' && m.kopf <= 56, `${w}: eine schmale Dokumentzeile (${m.kopf} px), alte Knopfreihe weg`);
  soll(m.luecke <= 4, `${w}: keine leere Zeile zwischen Kopf und Dokument (${Math.round(m.luecke)} px)`);
  // „Text ändern“ kommt mit den Bausteinen aus 1.0.33.
  const gruppen = ['ocr', ...(m.textAendern ? ['textaendern'] : []), 'markieren', 'ausfuellen', 'seiten', 'ausgabe'];
  soll(m.gruppen.join() === gruppen.join(), `${w}: Leiste ohne tote Knöpfe (${m.gruppen})`);
  soll(m.klein.length === 0, `${w}: kein Knopf unter 24 px ${m.klein.join(' ')}`);
  soll(blatt.r <= leiste.l, `${w}: die Leiste verdeckt die Seite nicht`);
  for (const g of ['markieren', 'ausfuellen', 'ausgabe']) {
    await pg.click(`#wppWzLeiste [data-gruppe="${g}"]`);
    await pg.waitForTimeout(300);
    const u = await kasten(pg, '#wppUnter');
    soll(u.l >= 0 && u.r <= w && u.b <= h, `${w}: Unterleiste „${g}“ ganz im Bild`);
    await foto(pg, `${g}-${w}x${h}`);
    await pg.keyboard.press('Escape');
  }
  await pg.click('#wppWzLeiste [data-gruppe="seiten"]');
  await pg.waitForTimeout(900);
  await foto(pg, `seiten-${w}x${h}`);
  await pg.keyboard.press('Escape');
  await pg.evaluate((id) => window.WPPDokument.zusammenMit([id]), id);
  await pg.waitForTimeout(900);
  await foto(pg, `zusammen-${w}x${h}`);
  const knopf = await pg.evaluate(() => {
    const b = [...document.querySelectorAll('#wppZusammen button')].find((x) => x.textContent.startsWith('Zusammenf'));
    const r = b.getBoundingClientRect();
    return r.height > 20 && r.bottom <= innerHeight;
  });
  soll(knopf, `${w}: „Zusammenführen“ im Container ganz im Bild`);
  await c.close();
}
async function farben() {
  // Farben folgen der Wahl der App; Gegenprobe: ohne das Stylesheet des Familienbüros bleibt das Rot von Workflow PDF Pro.
  const farbe = async (opt) => {
    const { c, pg } = await seite(opt);
    await oeffnen(pg, await anlegen(pg, 'Farbe', 2));
    await pg.click('#wppWzLeiste [data-gruppe="seiten"]');
    const f = await pg.evaluate(
      () => getComputedStyle(document.querySelector('#wppSeiten [data-seiten-ok]')).backgroundColor,
    );
    await foto(pg, opt.leer ? 'farbe-gegenprobe' : 'farbe-blau');
    await c.close();
    return f;
  };
  const speicher = { 'fb-farbe-wfpdf': 'blau' };
  const mit = await farbe({ speicher });
  const ohne = await farbe({ speicher, leer: ['fb-wfpdf-thema.css'] });
  soll(mit === 'rgb(47, 110, 168)', `Hauptknopf in der gewählten Farbe (${mit})`);
  soll(ohne === 'rgb(224, 35, 27)', `Gegenprobe: ohne Farben des Familienbüros fremdes Rot (${ohne})`);
}

// ---------- 2. Markieren, Radieren, Seiten, Zusammenführen ----------
async function bearbeiten() {
  const { c, pg } = await seite();
  const id = await anlegen(pg, 'Akte-A', 3);
  await oeffnen(pg, id);
  const streichen = async (pg) => {
    const s = await kasten(pg, '#seiten > .seite canvas');
    const y = s.t + ((842 - 704) / 842) * s.h;
    await pg.mouse.move(s.l + s.w * 0.11, y);
    await pg.mouse.down();
    await pg.mouse.move(s.l + s.w * 0.45, y, { steps: 6 });
    await pg.mouse.up();
  };
  await streichen(pg);
  await pg.waitForTimeout(900);
  soll((await gespeichert(pg, id)).marken === 0, 'Gegenprobe: derselbe Strich ohne „Markieren“ ändert nichts');
  await pg.click('#wppWzLeiste [data-gruppe="markieren"]');
  await streichen(pg);
  await pg.waitForFunction(() => window.WPPDokument.marker.stand.markiert >= 1, null, { timeout: 15000 });
  soll((await gespeichert(pg, id)).marken === 1, 'Markieren: echte Anmerkung in der gespeicherten PDF');
  await pg.click('#wppUnter [data-werkzeug="radieren"]');
  const marke = await kasten(pg, '.pm-marke');
  await pg.mouse.click(marke.l + marke.w / 2, marke.t + marke.h / 2);
  await pg.waitForFunction(() => window.WPPDokument.marker.stand.radiert >= 1, null, { timeout: 15000 });
  soll((await gespeichert(pg, id)).marken === 0, 'Radieren: Anmerkung wieder weg');
  await pg.keyboard.press('Escape');

  await pg.click('#wppWzLeiste [data-gruppe="seiten"]');
  await pg.focus('#wppSeiten [data-seite-karte="2"]');
  await pg.keyboard.press('Alt+ArrowLeft');
  await pg.keyboard.press('Alt+ArrowLeft');
  // „Löschen“ war in 0.1.16 ausgeblendet; seit der Baustein „PDFs ohne Reste“ da ist, ist es wieder erreichbar.
  soll(
    (await pg.locator('#wppSeiten [data-seite-weg]:visible').count()) === 3,
    'Seitenraster: „Löschen“ je Seite wieder da',
  );
  await pg.click('#wppSeiten [data-seiten-ok]');
  await pg.waitForFunction(() => /Seiten übernommen/.test(document.getElementById('toast').textContent));
  soll((await gespeichert(pg, id)).blatt === '312', 'Seiten umgeordnet und gespeichert');
  await pg.click('#toast [data-rueckgaengig]');
  await pg.waitForFunction(() => /zurückgesetzt/.test(document.getElementById('toast').textContent));
  soll((await gespeichert(pg, id)).blatt === '123', 'Rückgängig stellt die Folge wieder her');

  const b = await anlegen(pg, 'Akte-B', 2);
  await pg.evaluate((ids) => window.WPPDokument.zusammenMit(ids), [id, b]);
  await pg.waitForTimeout(500);
  await pg.evaluate(() =>
    [...document.querySelectorAll('#wppZusammen button')].find((x) => x.textContent.startsWith('Zusammenf')).click(),
  );
  await pg.waitForFunction(() => window.__wppZusammenStand, null, { timeout: 20000 });
  const neu = await pg.evaluate(() => window.__wppZusammenStand.id);
  const lage = [neu, id, b].map((x) => gespeichert(pg, x));
  const [n, a1, b1] = await Promise.all(lage);
  soll(n.blatt === '12312', `Zusammenführen: neues Dokument aus beiden (${n.blatt})`);
  soll(a1.blatt === '123' && b1.blatt === '12', 'die Originale bleiben unverändert');

  // Einstellungen der Bausteine liegen unter dem Präfix des Familienbüros, sonst teilte der Klon sie mit Workflow PDF Pro
  // am selben Ursprung. Gegenprobe unten ohne Brücke.
  const schluessel = (pg) =>
    pg.evaluate(() => {
      window.WPPOcr.setzen(false);
      return Object.keys(localStorage).filter((k) => /wpp_/.test(k));
    });
  const mit = await schluessel(pg);
  soll(mit.length > 1 && mit.every((k) => k.startsWith('fb_wpp_')), `Schlüssel unter „fb_wpp_“ (${mit.join(', ')})`);
  await c.close();
  const g = await seite({ leer: ['fb-wfpdf-bruecke.js'] });
  const ohne = await schluessel(g.pg);
  soll(ohne.includes('wpp_ocr_v1'), `Gegenprobe: ohne Brücke fremder Schlüssel (${ohne.join(', ')})`);
  await g.c.close();
}

// ---------- 3. Kein Verlust beim Weitertippen (Tipp-Brücke) und beim Wechsel ----------
const TEXT = 'Mara Testfeld wohnt in der Musterstrasse 12';
/** Seit Kern 1.2.8 schützt er das Weitertippen auch selbst: beide Schutzwege aus, sonst zeigt die Gegenprobe nichts. */
const KERN_OHNE = [
  ['if (!neu && seitenAnpassen(seitenBreite())) {', 'if (false) {'],
  ['const dazu = vor && S.doc === vor && nachtragen(d, vor, stand);', 'const dazu = false;'],
  ['function tippZurueck(t) {', 'function tippZurueck(t) { return;'],
];
async function weitertippen(ohneSchutz, drehen = false) {
  const fenster = ohneSchutz ? { __ohneBruecke: true, __ohneWache: true, __nichtNachtragen: true } : {};
  const { c, pg } = await seite({ fenster, speicher: { fb_wpp_ocr_v1: 'aus' }, kern: ohneSchutz ? KERN_OHNE : null });
  const id = await anlegen(pg, 'Formular', 3);
  await oeffnen(pg, id);
  await pg.evaluate(async () => {
    const S = window.__wfpdf.S;
    const feld = { id: 'f1', label: 'Erfunden', type: 'text', geprueft: true, value: '', page: 0 };
    S.doc.fields = [Object.assign(feld, { x: 10, y: 20, w: 70, h: 4 })];
    await window.WFP.DB.put('docs', S.doc);
    await window.WPPDocNeuOeffnen(S.doc.id);
  });
  if (!(await pg.$('#seiten.ausfuellen'))) await pg.evaluate(() => document.getElementById('mAusfuellen').click());
  await pg.waitForSelector('#seiten.ausfuellen .feld input');
  await pg.waitForTimeout(400);
  await pg.click('#seiten .feld input');
  // Mit und ohne Schutz gleich: zwischen neuem Feld und Ende des Öffnens entsteht eine Lücke. Sie bleibt beim ersten Mal offen, bis die Probe
  // hineingetippt hat. Mit einer festen Zeit entschied das Tempo des Rechners, ob das Tippen die Lücke überhaupt trifft.
  await pg.evaluate(() => {
    const w = window.__wfpdf,
      kern = w.oeffneDok,
      weiter = new Promise((g) => (window.__lueckeZu = g));
    w.oeffneDok = async function (...a) {
      const r = await kern.apply(this, a);
      window.__lueckeOffen = true;
      await weiter;
      return r;
    };
  });
  // Während getippt wird, entstehen die Seiten mehrmals neu: Seiten ordnen und zurück, oder das Gerät wird gedreht bzw. der
  // Bildschirm geteilt (Befund aus der Familienakte: „Mara Te“ statt „Mara Testfeld“).
  const drehenLassen = async () => {
    for (const [w, h] of [
      [800, 1280],
      [600, 800],
      [1280, 800],
    ]) {
      await pg.setViewportSize({ width: w, height: h });
      await pg.waitForTimeout(450);
    }
  };
  const ordnen = drehen
    ? drehenLassen()
    : pg.evaluate(async (id) => {
        for (const plan of [
          [2, 1, 0],
          [2, 1, 0],
          [0, 1, 2],
        ]) {
          if (plan[0] === 0) await window.WPPDocNeuOeffnen(id);
          else
            await window.WPPDokument.seitenAnwenden(
              plan.map((quelle) => ({ quelle, dreh: 0 })),
              id,
            );
        }
      }, id);
  await pg.keyboard.type(TEXT.slice(0, 10), { delay: 45 });
  if (!drehen) {
    await pg.waitForFunction(() => window.__lueckeOffen, null, { timeout: 30000 });
    await pg.keyboard.type(TEXT.slice(10, 20), { delay: 45 });
    await pg.evaluate(() => window.__lueckeZu());
    await pg.keyboard.type(TEXT.slice(20), { delay: 45 });
  } else await pg.keyboard.type(TEXT.slice(10), { delay: 45 });
  await ordnen;
  await pg.waitForTimeout(1800);
  const r = await pg.evaluate(async (id) => (await window.WFP.DB.get('docs', id)).fields[0].value, id);
  await c.close();
  return r;
}
async function wechsel(alt) {
  const { c, pg } = await seite({ alt });
  const a = await anlegen(pg, 'Kurz-A', 3);
  const b = await anlegen(pg, 'Lang-B', 5);
  await oeffnen(pg, a);
  await pg.evaluate(async (id) => {
    const plan = [2, 0, 1].map((quelle) => ({ quelle, dreh: 0 }));
    await window.WPPDokument.seitenMitRueck(plan, id, 'Probe', 'Probe zurück');
    window.__rueck = document.querySelector('#toast [data-rueckgaengig]').onclick;
  }, a);
  await oeffnen(pg, b);
  await pg.evaluate(() => window.__rueck());
  await pg.waitForTimeout(1500);
  const r = await gespeichert(pg, b);
  await c.close();
  return r.blatt;
}
async function verlust() {
  const [getippt, verloren, b] = await Promise.all([weitertippen(false), weitertippen(true), wechsel(null)]);
  const [gedreht, gedrehtOhne] = await Promise.all([weitertippen(false, true), weitertippen(true, true)]);
  soll(gedreht === TEXT, `Drehen und geteilter Bildschirm beim Tippen: kein Zeichen fehlt (${gedreht})`);
  soll(gedrehtOhne !== TEXT, `Gegenprobe: ohne Schutz fehlt der Rest (${JSON.stringify(gedrehtOhne)})`);
  soll(getippt === TEXT, `Weitertippen, während die Seiten neu entstehen: kein Zeichen fehlt (${getippt})`);
  soll(verloren !== TEXT, `Gegenprobe: ohne Tipp-Brücke fehlen Zeichen (${JSON.stringify(verloren)})`);

  soll(b === '12345', '„Rückgängig“ von A lässt das inzwischen geöffnete B in Ruhe');
}

// ---------- 3b. Markieren: kein Strich geht verloren, auch nicht beim Wechseln oder Beenden (WPP 1.0.32) ----------
async function striche() {
  const ziehen = async (pg, anzahl) => {
    await pg.click('#wppWzLeiste [data-gruppe="markieren"]');
    const k = await pg.evaluate(() => {
      const r = document.querySelector('#seiten > .seite canvas').getBoundingClientRect();
      return { l: r.left, t: r.top, w: r.width, h: r.height };
    });
    for (let i = 0; i < anzahl; i++) {
      const y = k.t + ((842 - (704 - i * 30)) / 842) * k.h;
      await pg.mouse.move(k.l + k.w * 0.11, y);
      await pg.mouse.down();
      await pg.mouse.move(k.l + k.w * 0.4, y, { steps: 2 });
      await pg.mouse.up();
    }
  };
  const marken = (pg, id) =>
    pg.evaluate(async (id) => {
      const d = await window.pdfjsLib.getDocument({ data: (await window.WFP.DB.getFile(id)).slice(0) }).promise;
      return (await (await d.getPage(1)).getAnnotations()).filter((a) => a.subtype === 'Highlight').length;
    }, id);
  /** Wartet, bis die Datei so viele Markierungen trägt; `waitForFunction` wartete hier nicht (async). */
  const bis = async (pg, id, soll) => {
    let n = 0;
    for (let i = 0; i < 40 && (n = await marken(pg, id)) < soll; i++) await pg.waitForTimeout(400);
    return n;
  };
  const ANZAHL = 8;
  const lauf = async (art) => {
    const { c, pg } = await seite({ h: 1000, speicher: { fb_wpp_ocr_an: '0' } });
    const id = await anlegen(pg, 'Strich', 1);
    const zwei = await anlegen(pg, 'Anderes', 1);
    await oeffnen(pg, id);
    // Die Textlage der Seite kommt spät, oder ihr Lesen scheitert einmal.
    await pg.evaluate((art) => {
      if (art === 'schnell') return;
      const pdf = window.__wfpdf.S.pdf;
      const g = pdf.getPage.bind(pdf);
      let n = 0;
      pdf.getPage = async (i) => {
        if (art === 'fehler' && n++ < 1) throw new Error('Lesen gescheitert');
        if (art === 'wechsel') await new Promise((r) => setTimeout(r, 2500));
        return g(i);
      };
      const DB = window.WFP.DB;
      const get = DB.get;
      DB.get = async function (s, k) {
        const r = await get.call(DB, s, k);
        return s === 'texte' && r ? { ...r, seiten: [] } : r;
      };
    }, art);
    await ziehen(pg, ANZAHL);
    if (art === 'wechsel') await pg.evaluate((n) => void window.__wfpdf.oeffneDok(n), zwei);
    const n = await bis(pg, id, ANZAHL);
    await c.close();
    return n;
  };
  const [schnell, wechselt, gescheitert] = await Promise.all(['schnell', 'wechsel', 'fehler'].map(lauf));
  soll(schnell === ANZAHL, `schnell hintereinander markiert: ${schnell} von ${ANZAHL} Strichen in der Datei`);
  soll(wechselt === ANZAHL, `gleich ins andere Dokument gewechselt: ${wechselt} von ${ANZAHL}`);
  soll(gescheitert === ANZAHL, `Lesen der Seite scheitert einmal: ${gescheitert} von ${ANZAHL}`);

  /** Die App wird mitten im Markieren beendet und neu gestartet. */
  const beenden = async (ohneNotstand) => {
    const { c, pg } = await seite({ h: 1000, speicher: { fb_wpp_ocr_an: '0' } });
    if (ohneNotstand) {
      await c.addInitScript(() => {
        const auf = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function (n, ...r) {
          if (/Striche/.test(n)) throw new Error('gestellt');
          return auf.call(this, n, ...r);
        };
      });
      await pg.reload();
      await pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.pdfjsLib);
    }
    const id = await anlegen(pg, 'Abbruch', 1);
    await oeffnen(pg, id);
    // Das Speichern der Datei bleibt hängen, die Striche sind also nur angenommen.
    await pg.evaluate(() => {
      const DB = window.WFP.DB;
      window.WPPDateiMitText = DB.putFile = () => new Promise(() => {});
    });
    await ziehen(pg, 3);
    await pg.waitForTimeout(1200);
    const vorher = await marken(pg, id);
    const namen = await c.newPage();
    await namen.goto(new URL('../was-kann.html', URL_).href);
    const dbs = await namen.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
    await namen.close();
    await pg.close();
    const neu = await c.newPage();
    await neu.goto(URL_);
    await neu.waitForFunction(() => window.__wfpdf && window.PDFLib && window.pdfjsLib);
    const nachher = ohneNotstand ? (await neu.waitForTimeout(5000), await marken(neu, id)) : await bis(neu, id, 3);
    await c.close();
    return { vorher, nachher, dbs };
  };
  const [mit, ohne] = await Promise.all([beenden(false), beenden(true)]);
  soll(
    mit.vorher === 0 && mit.nachher === 3,
    `beendet vor dem Speichern: nach dem Neustart nachgetragen (${mit.vorher} → ${mit.nachher} von 3)`,
  );
  soll(ohne.nachher === 0, `Gegenprobe ohne den Merker: die Striche wären weg (${ohne.nachher})`);
  soll(
    mit.dbs.includes('FamilienbueroWPPStriche1') && !mit.dbs.includes('WPPStricheNotstand1'),
    `der Merker liegt in der eigenen Datenbank (${mit.dbs.filter((n) => /trich/.test(n))})`,
  );
}

// ---------- 4. Hybrid: eine schlecht gelesene Seite liest „Genau“ nach ----------
async function hybrid(leer) {
  const { c, pg } = await seite({ leer });
  const r = await pg.evaluate(async () => {
    const cv = document.createElement('canvas');
    cv.width = 1200;
    cv.height = 400;
    const x = cv.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, cv.width, cv.height);
    x.fillStyle = '#000';
    x.font = '56px Arial';
    x.fillText('Rechnung Nummer 4711', 80, 160);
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
    window.WFPLesekern.erzwungen = 'paddle';
    const e = await w.recognize(cv);
    window.WFPLesekern.erzwungen = null;
    const n = await w.recognize(cv);
    await w.terminate();
    return { genau: e.data.leser || 'tesseract', danach: n.data.leser || 'tesseract', text: e.data.text };
  });
  await c.close();
  return r;
}
async function genau() {
  const hy = await hybrid([]);
  soll(hy.genau === 'paddle' && /4711/.test(hy.text), `„Genau“ liest nach, wenn der Knopf es verlangt (${hy.genau})`);
  soll(hy.danach === 'tesseract', 'danach gilt wieder die Wahl der Einstellungen („Schnell“)');
  const hyOhne = await hybrid(['fb-wpp-anschluss.js']);
  soll(hyOhne.genau === 'tesseract', 'Gegenprobe: ohne Anschluss läse „Schnell“ dieselbe Seite nur noch einmal');
}

// ---------- 5. Weitergeben ohne Hülle von Workflow PDF Pro: ausfüllbar und mit arabischem Eintrag ----------
async function ausgabe() {
  const lauf = async (leer) => {
    const { c, pg } = await seite();
    for (const x of leer) await pg.route(`**/${x}*`, (r) => r.fulfill({ status: 404, body: '' }));
    const id = await anlegen(pg, 'Ausgabe', 1);
    await oeffnen(pg, id);
    const r = await pg.evaluate(async () => {
      const W = window.WPPDokument;
      const lage = { type: 'text', geprueft: true, page: 0, x: 10, w: 40, h: 4 };
      const S = window.__wfpdf.S;
      S.doc.fields = [{ id: 'n', label: 'Name', value: 'Mara Testfeld', y: 60, ...lage }];
      W.ausgabe.docId = S.doc.id;
      W.ausgabe.form = 'ausfuellbar';
      await W.weitergeben('teilen');
      const form = (await PDFLib.PDFDocument.load(W.letzteAusgabe().bytes)).getForm().getFields().length;
      S.doc.fields[0].value = 'مثال';
      W.ausgabe.form = 'fest';
      const vorher = W.letzteAusgabe();
      await W.weitergeben('teilen');
      return { form, arabisch: W.letzteAusgabe() !== vorher };
    });
    await c.close();
    return r;
  };
  const [mit, ohne] = await Promise.all([lauf([]), lauf(['NotoSansArabic-Regular.ttf'])]);
  soll(mit.form === 1, 'Ausgabe „Ausfüllbar“: echtes Formularfeld in der PDF');
  soll(mit.arabisch, 'Ausgabe mit arabischem Eintrag: die Schrift liegt am erwarteten Ort');
  soll(!ohne.arabisch, 'Gegenprobe: ohne die Schriftdatei keine Ausgabe mit arabischem Eintrag');
}

// ---------- 6. Einstellungen als eine Liste mit Zustand ----------
async function einstellungen() {
  const liste = (pg) =>
    pg.$$eval('.wpp-es', (l) =>
      l
        .filter((e) => e.offsetHeight)
        .map((e) => ({
          k: e.dataset.wppEs,
          hoch: e.querySelector('.wpp-es-zeile').offsetHeight,
          zustand: e.querySelector('.wpp-es-zustand').textContent,
          art: e.dataset.wppZustand,
        })),
    );
  const auf = async (pg) => {
    await pg.click('#btnEinst');
    await pg.waitForSelector('.wpp-es-liste');
    await pg.waitForTimeout(700);
  };
  for (const [w, h] of [
    [360, 740],
    [1280, 800],
  ]) {
    const { c, pg } = await seite({ w, h });
    await auf(pg);
    const l = await liste(pg);
    await foto(pg, `einstellungen-${w}x${h}`);
    soll(
      l.map((x) => x.k).join() === 'sicherung,texterk,ki,sprache,erkennung,weiteres' && l.every((x) => x.hoch === 36),
      `${w}: eine Liste, Zeilen 36 px (${l.map((x) => x.k)})`,
    );
    soll(!l.some((x) => x.art === 'offen'), `${w}: kein roter Schritt, den hier niemand erledigen kann`);
    soll(l.find((x) => x.k === 'texterk').zustand === 'Schnell', `${w}: Zustand „Schnell“`);
    await pg.click('#wppEs-texterk');
    await pg.check('[data-ocr-wahl][value="genau"]');
    await pg.waitForTimeout(400);
    await foto(pg, `einstellungen-auf-${w}x${h}`);
    soll(
      (await liste(pg)).find((x) => x.k === 'texterk').zustand === 'Genau',
      `${w}: Zustand folgt der Wahl („Genau“)`,
    );
    await pg.click('#wppEs-erkennung');
    soll((await pg.locator('.wpp-es-rumpf:visible').count()) === 1, `${w}: immer nur ein Abschnitt offen`);
    await pg.uncheck('#stLin');
    await pg.click('.wpp-es-fuss [data-ok]');
    await auf(pg);
    soll(!(await pg.isChecked('#stLin')), `${w}: „Speichern“ des Klons wirkt weiter`);
    soll(await pg.isVisible('#stLin'), `${w}: der zuletzt offene Abschnitt ist gemerkt`);
    await c.close();
  }
  const { c, pg } = await seite({ leer: ['fb-wpp-einstellungen.js'] });
  await auf(pg);
  const ohne = (await liste(pg)).find((x) => x.k === 'ablage');
  soll(ohne?.art === 'offen', `Gegenprobe: ohne Anschluss roter Schritt „${ohne?.zustand}“`);
  await c.close();
}

// Android mit Drei-Tasten-Leiste (hoch unten, quer rechts, je 48 px). In der App hält FensterRaender den
// Inhalt frei: die Seite ist um die Leisten kleiner und verlangt kein „viewport-fit=cover“. Gegenprobe: dieselbe Seite randlos. Gezählt: Knöpfe, deren Mitte darunter liegt.
async function tasten() {
  const unterDenTasten = async (w, h, app) => {
    const rand = w < h ? { top: 24, bottom: 48, right: 0 } : { top: 24, bottom: 0, right: 48 };
    // Leiste so tief, wie man sie ziehen kann: seit 1.0.33 öffnen Untermenüs in der Leiste, am Platz ab Werk läge nichts unter den Tasten.
    const tief = { seite: 'r', oben: 92, stufe: 'schmal' };
    const { c, pg } = await seite({
      w,
      h,
      speicher: { fb_wpp_werkzeugleiste_v1: JSON.stringify({ breit: tief, schmal: tief }) },
    });
    const cdp = await c.newCDPSession(pg);
    if (app) {
      await pg.addInitScript(() => (window.Capacitor = { isNativePlatform: () => true, Plugins: {} }));
      // Wie im Android-Paket: derselbe Schritt, der dort über den gebauten Stand läuft.
      await pg.route(/workflow-pdf\/index\.html/, async (r) => {
        const a = await r.fetch();
        await r.fulfill({ response: a, body: ohneRandlos(await a.text()) });
      });
      await pg.reload();
      await pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.pdfjsLib);
    }
    // Seit Kern 1.2.13 weicht der PDF-Teil im Browser selbst aus. Für die Gegenprobe aus, wie in einer Hülle, die sagt „ich halte die Ränder frei“.
    if (!app) await pg.evaluate(() => (document.documentElement.dataset.sicher = 'aussen'));
    const randlos = await pg.evaluate(() => document.querySelector('meta[name=viewport]').content.includes('cover'));
    if (randlos) await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { ...rand, left: 0 } });
    else await pg.setViewportSize({ width: w - rand.right, height: h - rand.top - rand.bottom });
    const id = await anlegen(pg, 'Erfundener Bescheid', 3);
    await oeffnen(pg, id);
    const drunter = new Set();
    for (const n of ['', 'Markieren', 'Ausfüllen', 'Seiten', 'Ausgabe']) {
      if (n)
        await pg.evaluate(
          (n) => [...document.querySelectorAll('.wpp-wzleiste button')].find((x) => x.textContent.includes(n)).click(),
          n,
        );
      await pg.waitForTimeout(500);
      const l = await pg.evaluate(
        ({ unten, rechts }) =>
          [...document.querySelectorAll('button, input, select')]
            .filter((e) => {
              const r = e.getBoundingClientRect(),
                x = r.x + r.width / 2,
                y = r.y + r.height / 2,
                da = r.width && x > 0 && y > 0 && document.elementFromPoint(x, y);
              return da && e.contains(da) && (y > unten || x > rechts);
            })
            .map((e) => (e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 24)),
        // Ohne randlose Darstellung endet die Seite selbst vor den Tasten.
        randlos
          ? { unten: h - rand.bottom, rechts: w - rand.right }
          : { unten: h - rand.top - rand.bottom, rechts: w - rand.right },
      );
      l.forEach((x) => drunter.add(x));
      if (app && n === 'Markieren') await foto(pg, `tasten-${w}x${h}`);
    }
    await c.close();
    return { randlos, drunter: [...drunter] };
  };
  for (const [w, h] of [
    [360, 740],
    [740, 360],
  ]) {
    const [app, web] = await Promise.all([unterDenTasten(w, h, true), unterDenTasten(w, h, false)]);
    soll(
      !app.randlos && !app.drunter.length,
      `${w}×${h} Android-App: kein Knopf unter den Tasten ${app.drunter.join(', ')}`,
    );
    soll(
      web.randlos && web.drunter.length > 0,
      `${w}×${h} Gegenprobe randlos: ${web.drunter.length} Knöpfe lägen darunter`,
    );
  }
}

// „Text ändern“ (Bausteine ab 1.0.33): eine Zeile antippen und umschreiben. Der alte Text ist aus der abgelegten Datei weg, das Original
// liegt unter dem Namen des Familienbüros. Gegenprobe: scheitert der Kern, wird nichts abgelegt.
async function textAendern() {
  for (const [w, h, ohneKern] of [
    [1280, 800],
    [360, 740],
    [1280, 800, true],
  ]) {
    const { c, pg } = await seite({ w, h, speicher: { fb_wpp_ocr_v1: 'aus' } });
    if (!(await pg.evaluate(() => !!window.WPPText))) {
      await c.close();
      return;
    }
    if (ohneKern) await pg.evaluate(() => (window.WFPTextAendern.aendern = () => Promise.reject(new Error('Probe'))));
    const id = await anlegen(pg, 'Erfundener Bescheid', 2);
    await oeffnen(pg, id);
    await pg.click('#wppWzLeiste [data-gruppe="textaendern"]');
    await pg.waitForSelector('.wpp-ta-z', { timeout: 15000 });
    await pg.waitForTimeout(800);
    const ort = () =>
      pg.evaluate(() => {
        const e = [...document.querySelectorAll('.wpp-ta-z')].find((x) =>
          x.getAttribute('aria-label').endsWith('Erfundene Zeile 3 ohne echten Inhalt'),
        );
        e.scrollIntoView({ block: 'center' });
        const r = e.getBoundingClientRect();
        return [r.left + Math.min(r.width / 2, 40), r.top + r.height / 2];
      });
    await ort();
    await pg.waitForTimeout(600);
    await pg.mouse.click(...(await ort()));
    await pg.waitForSelector('.wpp-ta-feld', { timeout: 10000 });
    await pg.locator('.wpp-ta-feld').fill('Berichtigte Zeile 3 ohne echten Inhalt');
    if (!ohneKern) await foto(pg, `text-aendern-${w}x${h}`);
    await pg.click('[data-ta-ok]');
    // Fertig, wenn weder gerechnet noch abgelegt wird; das dauert, wenn alle Teile gleichzeitig laufen.
    // Scheitert der Kern, fragt oder meldet die App; die Eingabe bleibt offen.
    if (ohneKern) await pg.waitForTimeout(4000);
    else
      await pg.waitForFunction(() => !document.querySelector('.wpp-ta-pille') && !window.WPPText.laeuft, null, {
        timeout: 60000,
      });
    await pg.waitForTimeout(1500);
    const r = await pg.evaluate(async (id) => {
      const b = await window.WFP.DB.getFile(id);
      const pdf = await window.pdfjsLib.getDocument({ data: b.slice(0) }).promise;
      const t = (await (await pdf.getPage(1)).getTextContent()).items.map((i) => i.str).join(' ');
      return {
        neu: t.includes('Berichtigte Zeile 3'),
        alt: t.includes('Erfundene Zeile 3 '),
        nachbar: t.includes('Erfundene Zeile 4 '),
        original: !!(await window.WFP.DB.get('files', `${id}~vorText`)),
      };
    }, id);
    if (ohneKern) {
      await foto(pg, 'text-aendern-gescheitert');
      soll(!r.neu && r.alt, `Gegenprobe Text ändern: scheitert der Kern, bleibt die Datei, wie sie war`);
    } else
      soll(
        r.neu && !r.alt && r.nachbar && r.original,
        `${w}: Text ändern – neue Zeile in der Datei, alte weg, Nachbarzeile und Original da (${JSON.stringify(r)})`,
      );
    await c.close();
  }
}

// Die Teile hängen nicht voneinander ab (je eigener Browser-Speicher) und laufen gleichzeitig.
const teile = {
  a360: () => ansicht(360, 740),
  a1280: () => ansicht(1280, 800),
  farben,
  bearbeiten,
  verlust,
  striche,
  genau,
  ausgabe,
  einstellungen,
  tasten,
  textAendern,
};
const nur = process.env.NUR_TEIL?.split(',');
await Promise.all(
  Object.entries(teile).map(async ([name, teil]) => {
    if (nur && !nur.includes(name)) return;
    await teil().catch((e) => soll(false, `${name}: ${String(e).split('\n')[0]}`));
  }),
);
soll(fehler.length === 0, `keine Seitenfehler${fehler.length ? ': ' + fehler.join(' | ') : ''}`);
await browser.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
