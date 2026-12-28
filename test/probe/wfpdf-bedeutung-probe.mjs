// Familienbüro Pro: Bedeutungssuche im eingebetteten Workflow PDF nach der gemeinsamen Bauregel (Sage docs/BAUREGEL_BEDEUTUNGSSUCHE.md § 7,
// Prüfablauf (a)–(f), ab Kern 1.2.21), am gebauten Stand und durch die Brücke. Der Kern prüft dasselbe ausführlicher (tests/suche-frist.mjs).
//   PROBE_URL=http://localhost:4173/workflow-pdf/index.html node test/probe/wfpdf-bedeutung-probe.mjs
// Es läuft das ECHTE Modul 03 mit seinem Rechenteil; gestellt ist nur die Bibliothek dahinter, die Fristen sind verkürzt. Alles erfunden.
// Am Ende je Fall eine Gegenprobe: ein Stück der ausgelieferten Dateien fehlt, dann muss genau dieser Fall rot werden (NUR=abc fährt nur diese Fälle).
import { chromium } from '@playwright/test';

const URL_ = process.env.PROBE_URL || 'http://localhost:4173/workflow-pdf/index.html';
const NUR = process.env.NUR || 'abcdefg';
const ONNX = 'https://huggingface.co/Xenova/multilingual-e5-small/resolve/main/onnx/model_quantized.onnx';
const FRISTEN = { eintrag: 700, mindest: 700, nachfrage: 200, frage: 1600, laden: 4000 };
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

/** Gestellte Rechenbibliothek: fragt vor jeder Rechnung bei der Probe nach (rechnen, werfen oder schweigen). */
// ordner: Liegt das Modell im Ordner der App, legt die Bibliothek keine Kopie von Hugging Face in den Zwischenspeicher (Modul 03 nähme sonst die, ab Kern 1.2.22).
const LIB = (hier, ordner) => `const W = { kuendigung: 1, beenden: 1, vertrag: 1, rechnung: 2, betrag: 2 }, D = 384;
const frag = async (o) => (await fetch('${hier}__lib', { method: 'POST', body: JSON.stringify(o) })).json();
const vek = (t) => { const v = new Float32Array(D); v[0] = 1; for (const w of t.toLowerCase().replace(/ü/g, 'ue').split(/[^a-z]+/)) if (W[w]) v[W[w]] = 1; const s = Math.hypot(...v); return v.map((x) => x / s); };
export const env = {};
export async function pipeline() {
  await frag({ laden: 1 });
  for (const d of ${ordner ? '[]' : "['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx']"})
    await (await caches.open('transformers-cache')).put('${ONNX}'.replace('onnx/model_quantized.onnx', d), new Response('x'));
  return async (ts) => {
    const l = Array.isArray(ts) ? ts : [ts], a = await frag({ texte: l });
    if (a === 'stumm') await new Promise(() => {});
    if (a === 'wirft') throw new Error('Rechenfehler (Probe)');
    const o = new Float32Array(D * l.length); l.forEach((t, i) => o.set(vek(t), i * D)); return { data: o };
  };
}`;

/** Eine Seite mit eigenem Speicher. welt.st = Störung, welt.z = was geschah (gilt über Neuladen hinweg); ersatz = Gegenprobe. */
async function seite(st = {}, { ersatz = null, ordner = false } = {}) {
  const welt = { st, z: null, netz: [] };
  welt.neu = () => (welt.z = { laden: 0, passagen: [], stumm: 0 });
  welt.neu();
  const c = await browser.newContext({
    viewport: { width: 1100, height: 900 },
    locale: 'de-DE',
    serviceWorkers: 'block',
  });
  const hier = new URL('.', URL_).href;
  await c.route(/^https:\/\//, (r) => {
    const u = r.request().url();
    if (/xenova\/transformers/.test(u))
      return r.fulfill({
        contentType: 'text/javascript',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: LIB(hier, ordner),
      });
    welt.netz.push(u);
    return r.abort();
  });
  await c.route('**/__lib', (r) => {
    const a = JSON.parse(r.request().postData());
    let o = '';
    if (a.laden) welt.z.laden++;
    else {
      const frage = a.texte[0].startsWith('query: ');
      const s = welt.st;
      if (s.immerStumm || (frage && s.stummFrage) || (!frage && welt.z.passagen.length >= s.stummNach)) {
        delete s.stummFrage;
        delete s.stummNach;
        welt.z.stumm++;
        o = 'stumm';
      } else if (s.wirft) o = 'wirft';
      else if (!frage) welt.z.passagen.push(...a.texte.map((x) => x.replace('passage: ', '')));
    }
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
  });
  if (ordner)
    await c.route('**/modell-ordner/**', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
    );
  if (ersatz)
    await c.route(`**/workflow-pdf/${ersatz.datei}*`, async (r) => {
      const a = await r.fetch();
      const alt = await a.text();
      if (alt.split(ersatz.alt).length !== 2) throw new Error('toter Anker: ' + ersatz.alt);
      return r.fulfill({ response: a, body: alt.replace(ersatz.alt, () => ersatz.neu) });
    });
  await c.addInitScript(
    ([F, ordner]) => {
      if (ordner) window.SBKIM_MODEL_ROOT = ordner;
      const w = setInterval(() => {
        if (!window.WFP?.Bedeutung) return;
        clearInterval(w);
        Object.assign(window.WFP.Bedeutung.FRIST || {}, F);
      }, 1);
      window.__texte = [];
      document.addEventListener('DOMContentLoaded', () => {
        const l = document.getElementById('bedeutungLeiste');
        new MutationObserver(() => {
          const T = window.__texte;
          if (T.at(-1) !== l.textContent) T.push(l.textContent);
        }).observe(l, { childList: true, subtree: true, attributes: true });
      });
      // Anderes Modell (Fall e): Modul 03 nennt eine andere Prüfsumme
      const s = localStorage.getItem('probe_summe');
      if (!s) return;
      let m;
      Object.defineProperty(window, 'SbkimEmbedding', {
        configurable: true,
        get: () => m,
        set: (v) => {
          const g = v.getModelInfo;
          v.getModelInfo = () => Object.assign(g(), { checksum: s });
          m = v;
        },
      });
    },
    [FRISTEN, ordner ? new URL('modell-ordner/', hier).pathname : ''],
  );
  const pg = await c.newPage();
  welt.fehler = [];
  pg.on('pageerror', (e) => welt.fehler.push(String(e)));
  await pg.goto(URL_);
  await bereit(pg);
  return { c, pg, welt };
}
const bereit = (pg) =>
  pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.WFP?.DB, null, { timeout: 30000 });
const einlesen = (pg, name, zeile) =>
  pg.evaluate(
    async ([name, zeile]) => {
      const L = window.PDFLib;
      const d = await L.PDFDocument.create();
      const p = d.addPage([595, 842]);
      if (zeile) p.drawText(zeile, { x: 40, y: 800, size: 10, font: await d.embedFont(L.StandardFonts.Helvetica) });
      const [n] = await window.__wfpdf.importDateien([new File([await d.save()], name + '.pdf')], null, {
        still: true,
      });
      return n.id;
    },
    [name, zeile],
  );
const an = async (pg) => {
  await pg.click('#bedeutungLeiste [data-bed-an]');
  await pg.click('.dlg [data-bed-laden]');
};
const warten = (pg, fn, arg, timeout = 15000) =>
  pg.waitForFunction(fn, arg, { timeout }).then(
    () => true,
    () => false,
  );
const allesDrin = (pg) =>
  warten(pg, () => {
    const b = window.__wfpdf.bedeutung;
    return b.BED.zustand === 'bereit' && !b.BED.einLauf && !b.offeneEinordnen().length;
  });
const gescheitert = (pg) =>
  warten(pg, () => window.__wfpdf.bedeutung.BED.zustand === 'fehler' && !window.__wfpdf.bedeutung.BED.einLauf);
const leiste = (pg) => pg.evaluate(() => document.getElementById('bedeutungLeiste').textContent);
const gesehen = (pg, muster) => pg.evaluate((m) => window.__texte.some((t) => new RegExp(m).test(t)), muster);
const neuLaden = async (pg, welt) => {
  welt.neu();
  await pg.reload();
  await bereit(pg);
};
// Nach der Suchfrist steht zuerst „dauert“ da, das Ergebnis kommt danach; auchDauert = schon das zählt
const suchen = async (pg, q, auchDauert = false) => {
  const t0 = Date.now();
  await pg.fill('#bibSuche', q);
  await pg
    .waitForSelector(
      '#dokGitter [data-bedeutung], #dokGitter [data-bed-fehler]' +
        (auchDauert ? ', #dokGitter [data-bed-dauert]' : ''),
      { timeout: 12000 },
    )
    .catch(() => {});
  const namen = await pg.evaluate(() =>
    [...document.querySelectorAll('#dokGitter .dok[data-bedeutung] .dok-name')].map((e) => e.textContent),
  );
  return { namen, ms: Date.now() - t0 };
};
const zwei = async (pg) => {
  const a = await einlesen(pg, 'Brief', 'Wir beenden den Vertrag.');
  await einlesen(pg, 'Rechnung', 'Rechnung ueber den Betrag');
  return a;
};

/** Jeder Fall meldet [Ergebnis, Satz]; die Gegenprobe erwartet mindestens ein falsches Ergebnis. */
const FAELLE = {
  async a(sag, opt) {
    const { c, pg, welt } = await seite({ wirft: true }, opt);
    await zwei(pg);
    await an(pg);
    const f = await gescheitert(pg);
    const t = await leiste(pg);
    sag(
      f &&
        /2 von 2 Dokumenten konnten nicht eingeordnet werden/.test(t) &&
        !(await gesehen(pg, '[1-9]\\d* Dokumente eingeordnet')),
      `(a) wirft immer: Zahl statt „bereit“ → ${t}`,
    );
    welt.st = {};
    await pg.click('#bedeutungLeiste [data-bed-nochmal]', { timeout: 4000 }).catch(() => {});
    sag(await allesDrin(pg), '(a) „Erneut versuchen“ holt alles nach');
    await c.close();
  },
  async b(sag, opt) {
    const { c, pg, welt } = await seite({ stummNach: 2 }, opt);
    await zwei(pg);
    await an(pg);
    const ok = await allesDrin(pg);
    sag(
      ok && welt.z.stumm === 1 && welt.z.laden === 2 && welt.z.passagen.length === 4,
      `(b) hängt mittendrin: ein Neustart, nichts doppelt → ${JSON.stringify([welt.z.stumm, welt.z.laden, welt.z.passagen.length])}`,
    );
    sag(await gesehen(pg, 'vom Gerät neu geladen'), '(b) die Leiste sagt den Neustart');
    await c.close();
    const o = await seite({}, { ...opt, ordner: true });
    await zwei(o.pg);
    o.welt.st = { immerStumm: true };
    await an(o.pg);
    await gescheitert(o.pg);
    sag(
      (await o.pg.locator('.dlg').count()) === 0 && !o.welt.netz.some((u) => /\.onnx/.test(u)),
      '(b) hängt es weiter: nichts wird ungefragt geladen',
    );
    await o.pg.click('#bedeutungLeiste [data-bed-nochmal]', { timeout: 4000 }).catch(() => {});
    const t = await o.pg
      .locator('.dlg')
      .innerText({ timeout: 4000 })
      .catch(() => '');
    sag(
      /Neu aus dem Netz laden/.test(t),
      `(b) Modell aus dem Ordner: „Erneut versuchen“ fragt vorher → ${t.slice(0, 120)}`,
    );
    await o.c.close();
  },
  async c(sag, opt) {
    const { c, pg, welt } = await seite({}, opt);
    const brief = await zwei(pg);
    await an(pg);
    await allesDrin(pg);
    const orte = await pg.evaluate(async (id) => {
      const inhalt = JSON.stringify(await window.WFP.Sicherung.inhaltBauen(window.WFP.DB));
      return {
        da: !!(await window.WFP.DB.get('vektoren', id)),
        brief: inhalt.includes('"Brief"'),
        vektor: /vektor|"sig"/i.test(inhalt + JSON.stringify(await window.WFP.DB.all('docs'))),
      };
    }, brief);
    sag(
      orte.da && orte.brief && !orte.vektor,
      `(c) Vektoren gespeichert, nicht in der Sicherung → ${JSON.stringify(orte)}`,
    );
    await neuLaden(pg, welt);
    const ok = await allesDrin(pg);
    await pg.waitForTimeout(600);
    const t = await leiste(pg);
    sag(
      ok && !welt.z.passagen.length && !welt.z.laden && /2 Dokumente eingeordnet/.test(t),
      `(c) Neustart: 0 gerechnet, ${welt.z.laden}-mal geladen → ${t}`,
    );
    sag(welt.fehler.length === 0, `(c) keine Skriptfehler ${welt.fehler.join(' ')}`);
    await c.close();
  },
  async d(sag, opt) {
    const { c, pg, welt } = await seite({}, opt);
    const brief = await zwei(pg);
    const leer = await einlesen(pg, 'Leeres Blatt', '');
    await an(pg);
    await allesDrin(pg);
    welt.neu();
    await pg.evaluate(async (id) => {
      await window.WFP.dokSetzen(window.__wfpdf.S, window.WFP.DB, id, (d) => {
        d.name = 'Leeres Blatt zwei';
        d.updatedAt = '2099-01-01T00:00:00.000Z';
      });
      window.__wfpdf.bedeutung.nachordnen();
    }, leer);
    await allesDrin(pg);
    sag(
      welt.z.passagen.join() === 'Leeres Blatt zwei',
      `(d) geändert: genau 1 gerechnet → ${welt.z.passagen.join(' | ')}`,
    );
    await pg.evaluate((id) => window.WFP.DB.del('docs', id), brief);
    await neuLaden(pg, welt);
    await allesDrin(pg);
    const weg = () =>
      warten(
        pg,
        async (id) =>
          (window.__rest = (await window.WFP.DB.keys('vektoren')).filter((k) => String(k).startsWith(id)).length) ||
          true,
        brief,
      );
    await weg();
    await pg.waitForTimeout(500);
    await weg();
    sag(
      !welt.z.passagen.length && (await pg.evaluate(() => window.__rest)) === 0,
      '(d) gelöscht: nichts gerechnet, seine Vektoren sind weg',
    );
    await c.close();
  },
  async e(sag, opt) {
    const { c, pg, welt } = await seite({}, opt);
    await zwei(pg);
    await an(pg);
    await allesDrin(pg);
    const alle = welt.z.passagen.length;
    await pg.evaluate(() => localStorage.setItem('probe_summe', 'abcdef0123456789'));
    await neuLaden(pg, welt);
    await warten(pg, () => window.__texte.some((t) => /Neues Sprachmodell/.test(t)), null, 8000);
    await allesDrin(pg);
    sag(
      welt.z.passagen.length === alle && (await gesehen(pg, 'Alle Dokumente werden einmal neu eingeordnet')),
      `(e) anderes Modell: alle ${alle} Abschnitte neu, mit Meldung → ${welt.z.passagen.length}`,
    );
    await neuLaden(pg, welt);
    await allesDrin(pg);
    sag(!welt.z.passagen.length, '(e) nur einmal');
    await c.close();
  },
  async f(sag, opt) {
    const { c, pg, welt } = await seite({}, opt);
    await zwei(pg);
    await an(pg);
    await allesDrin(pg);
    welt.st = { stummFrage: true };
    const s = await suchen(pg, 'Kündigung');
    sag(s.namen[0] === 'Brief', `(f) verstummt bei der Suche: Treffer nach dem Neustart → ${s.namen.join(' | ')}`);
    welt.st = { immerStumm: true };
    await pg.fill('#bibSuche', '');
    await pg.waitForTimeout(200);
    const { ms } = await suchen(pg, 'Garantie', true);
    const satz = await pg.locator('#dokGitter [data-bed-fehler], #dokGitter [data-bed-dauert]').count();
    sag(satz > 0 && ms < FRISTEN.frage + 1500, `(f) bleibt es stumm: Meldung nach ${ms} ms`);
    await c.close();
  },
  // Nur hier: der Klon ordnet still ein und wartet, solange jemand tippt; das darf die Fristen nicht auslösen
  async g(sag, opt) {
    const { c, pg, welt } = await seite({}, opt);
    await zwei(pg);
    await an(pg);
    await allesDrin(pg);
    welt.neu();
    await pg.click('#bibSuche');
    await einlesen(pg, 'Drittes', 'Garantie');
    for (let i = 0; i < 12; i++) {
      await pg.keyboard.press('Shift');
      await pg.waitForTimeout(200);
    }
    const waehrend = welt.z.passagen.length;
    const ok = await allesDrin(pg);
    sag(
      waehrend === 0 &&
        ok &&
        welt.z.stumm === 0 &&
        welt.z.passagen.length > 0 &&
        !(await gesehen(pg, 'antwortet nicht')),
      `(g) beim Tippen wartet das Einordnen, danach geht es ohne Fehlmeldung weiter → ${waehrend}, ${welt.z.passagen.length}`,
    );
    await c.close();
  },
};

const APP = 'assets/app.js';
const GEGEN = [
  ['a', { datei: APP, alt: "console.warn('Einordnen', e); modellTot(e);", neu: "console.warn('Einordnen', e);" }],
  ['b', { datei: APP, alt: "if (BED.zustand === 'aus' || versuch++) throw e;", neu: 'throw e;' }],
  [
    'b',
    {
      datei: APP,
      alt: "if (BED.modellTot && (!da || ausOrdner || BED.fehlerArt === 'fehlt')) {",
      neu: 'if (BED.modellTot && !da) {',
    },
  ],
  ['c', { datei: APP, alt: 'const laden = neu || einordnen || netzAn();', neu: 'const laden = true;' }],
  [
    'd',
    {
      datei: APP,
      alt: 'if (!da.has(id)) { koepfe.delete(id); DB.vektorenWeg(id)',
      neu: 'if (false) { koepfe.delete(id); DB.vektorenWeg(id)',
    },
  ],
  ['e', { datei: APP, alt: '{ BED.neuesModell = true; continue; }', neu: '{}' }],
  ['f', { datei: APP, alt: 'BED.ergebnis = { frage: q, dauert: true };', neu: '' }],
];

const lauf = [...NUR].filter((n) => FAELLE[n]);
await Promise.all(
  lauf.map((n) => FAELLE[n](soll, {}).catch((e) => soll(false, `(${n}) bricht ab: ${String(e).slice(0, 300)}`))),
);
for (let i = 0; i < GEGEN.length; i += 4)
  await Promise.all(
    GEGEN.slice(i, i + 4)
      .filter(([n]) => lauf.includes(n))
      .map(async ([n, ersatz]) => {
        const falsch = [];
        try {
          await FAELLE[n]((ok, name) => void (ok || falsch.push(name)), { ersatz });
        } catch (e) {
          falsch.push('ABBRUCH ' + String(e).slice(0, 200));
        }
        soll(
          falsch.length > 0 && !falsch.some((x) => /ABBRUCH/.test(x)),
          `Gegenprobe (${n}) „${ersatz.alt.slice(0, 50)}…“ fehlt → ${falsch[0] || 'nicht bemerkt'}`,
        );
      }),
  );
await browser.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
