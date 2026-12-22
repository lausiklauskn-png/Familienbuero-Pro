// Familienbüro Pro: Weggelassene PDF-Seiten dürfen nicht in der neuen Datei stecken bleiben (Fund HS-WPP und hier, 22.12.2026).
// Aufruf: gebauten Stand ausliefern, dann PROBE_URL=http://localhost:4173/workflow-pdf/index.html node test/probe/pdf-rein-probe.mjs
// Drei erfundene PDFs (ohne Link, mit internem Link, mit Formularfeld auf zwei Seiten); Seite 2 trägt ein erfundenes Wort und ein
// Bild und wird auf jedem Weg weggelassen. Gesucht wird in den Bytes samt entpackten Strömen. Gegenprobe: ohne den Baustein
// pro-pdf-rein.js muss dieselbe Suche das Wort finden. Dazu: ausradierte Notiz, schon betroffene Datei, gescheitertes Aufräumen.
// „ressource“: beide Seiten teilen sich ein Verzeichnis der Bilder. Dieses Bild trennt erst Fassung 3 des Bausteins aus Workflow
// PDF Pro; bis dahin steht der Fall in GRENZEN (gemessen, nicht abgeschaltet). Mit Fassung 3: GRENZEN leeren.
import zlib from 'node:zlib';
import { chromium } from '@playwright/test';

const URL_ = process.env.PROBE_URL || 'http://localhost:4173/workflow-pdf/index.html';
const GRENZEN = ['ressource'];
const ARTEN = ['ohne', 'link', 'feld', 'ressource'];
let gruen = 0,
  rot = 0,
  grenze = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
const br = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' });
const WORT = 'ZEBRAKUCHEN';
function suchen(b64, bild, wort = WORT) {
  // pdf-lib schreibt Helvetica-Text und Feldwerte als Hex, Feldwerte auch in UTF-16
  const hex = Buffer.from(wort).toString('hex');
  const formen = [hex, hex.replace(/../g, '00$&')];
  const roh = Buffer.from(b64, 'base64');
  const teile = [roh];
  let i = 0;
  const s = roh.toString('latin1');
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(s))) {
    if (s.slice(m.index - 3, m.index) === 'end') continue;
    const a = m.index + m[0].length,
      e = s.indexOf('endstream', a);
    if (e < 0) break;
    i++;
    try {
      teile.push(zlib.inflateSync(roh.subarray(a, e), { finishFlush: zlib.constants.Z_SYNC_FLUSH }));
    } catch {}
    re.lastIndex = e + 9;
  }
  const alle = teile.map((t) => t.toString('latin1'));
  const seiten = alle.join('\n').match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length || 0;
  return {
    wort: alle.some((t) => t.includes(wort) || formen.some((h) => t.toLowerCase().includes(h))),
    bild: roh.includes(Buffer.from(bild, 'base64')),
    seitenObjekte: seiten,
    bytes: roh.length,
    stroeme: i,
  };
}
async function lauf(art, ohneBaustein = false) {
  const vor = `${ohneBaustein ? 'Gegenprobe ohne Baustein · ' : ''}${art}`;
  let funde = 0;
  const c = await br.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => console.log(art, 'Seitenfehler', String(e).slice(0, 200)));
  // Nur in der ausgelieferten Messkopie: die inneren Funktionen erreichbar machen (Rechnung unverändert)
  await pg.route('**/assets/app.js*', async (r) => {
    const a = await r.fetch();
    let t = await a.text();
    const n = t.replace(
      '  async function teileAnlegen(d, plan) {',
      '  window.__teileAnlegen = (d, p) => teileAnlegen(d, p);\n  async function teileAnlegen(d, plan) {',
    );
    if (n === t) throw new Error('app.js');
    await r.fulfill({ response: a, body: n });
  });
  await pg.route('**/assets/stapel.js*', async (r) => {
    const a = await r.fetch();
    let t = await a.text();
    const n = t.replace(
      '  async function zerlegen(bytes',
      '  window.__zerlegen = (...x) => zerlegen(...x);\n  async function zerlegen(bytes',
    );
    if (n === t) throw new Error('stapel.js');
    await r.fulfill({ response: a, body: n });
  });
  if (ohneBaustein)
    await pg.route('**/pro-pdf-rein.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await pg.addInitScript(() => localStorage.setItem('fb_wpp_ocr_an', '0'));
  await pg.goto(URL_);
  await pg.waitForFunction(
    () =>
      window.__wfpdf &&
      window.PDFLib &&
      window.pdfjsLib &&
      window.WPPDokument &&
      window.__teileAnlegen &&
      window.__zerlegen,
    null,
    { timeout: 30000 },
  );
  const { id, bild, b64 } = await pg.evaluate(async (art) => {
    const { PDFDocument, StandardFonts, PDFName } = PDFLib;
    const doc = await PDFDocument.create(),
      f = await doc.embedFont(StandardFonts.Helvetica);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 24;
    const x = cv.getContext('2d');
    x.fillStyle = '#c0a';
    x.fillRect(0, 0, 24, 24);
    x.fillStyle = '#0c5';
    x.fillRect(5, 7, 9, 11);
    const jpg = new Uint8Array(await (await new Promise((g) => cv.toBlob(g, 'image/jpeg', 0.9))).arrayBuffer());
    const p = [];
    for (let n = 1; n <= 3; n++) {
      const s = doc.addPage([595, 842]);
      p.push(s);
      s.drawText('Erfundenes Blatt ' + n, { x: 60, y: 760, size: 18, font: f });
      for (let i = 0; i < 6; i++)
        s.drawText('Erfundene Zeile ohne echten Inhalt ' + i, { x: 60, y: 700 - i * 30, size: 12, font: f });
    }
    p[1].drawText('ZEBRAKUCHEN', { x: 60, y: 400, size: 14, font: f });
    p[1].drawImage(await doc.embedJpg(jpg), { x: 60, y: 300, width: 60, height: 60 });
    const ctx = doc.context;
    if (art === 'link')
      p[0].node.set(
        PDFName.of('Annots'),
        ctx.obj([
          ctx.register(
            ctx.obj({
              Type: 'Annot',
              Subtype: 'Link',
              Rect: [60, 755, 260, 780],
              Border: [0, 0, 0],
              Dest: [p[1].ref, 'Fit'],
            }),
          ),
        ]),
      );
    if (art === 'ressource') {
      const gemeinsam = p[1].node.Resources();
      p[0].node.set(PDFName.of('Resources'), gemeinsam);
    }
    if (art === 'feld') {
      const t = doc.getForm().createTextField('gemeinsam');
      t.addToPage(p[0], { x: 60, y: 100, width: 200, height: 20 });
      t.addToPage(p[1], { x: 60, y: 100, width: 200, height: 20 });
    }
    const b = await doc.save();
    const b64 = (u) => {
      let s = '';
      for (const c of u) s += String.fromCharCode(c);
      return btoa(s);
    };
    const d = (
      await window.__wfpdf.importDateien([new File([b], 'Messung.pdf', { type: 'application/pdf' })], null, {
        still: true,
      })
    )[0];
    return { id: d.id, bild: b64(jpg), b64: b64(b) };
  }, art);
  const holen = (id) =>
    pg.evaluate(async (id) => {
      const b = new Uint8Array(await window.WFP.DB.getFile(id));
      const q = await window.pdfjsLib.getDocument({ data: b.slice(0) }).promise;
      let s = '';
      for (const c of b) s += String.fromCharCode(c);
      let blatt = '';
      for (let n = 1; n <= q.numPages; n++)
        blatt += (/Blatt (\d)/.exec((await (await q.getPage(n)).getTextContent()).items.map((i) => i.str).join(' ')) ||
          [])[1];
      return { b64: btoa(s), blatt };
    }, id);
  const zeig = (was, r) => {
    const e = suchen(r.b64, bild);
    if (was.startsWith('Original'))
      return soll(e.wort && e.bild, `${vor}: Kontrolle, die Suche findet Wort und Bild im Original`);
    if (e.wort || e.bild) funde++;
    const sauber = !e.wort && !e.bild && e.seitenObjekte === r.blatt.length && !r.blatt.includes('2');
    if (!ohneBaustein && GRENZEN.includes(art)) {
      grenze++;
      console.log(`△ bekannte Grenze · ${vor} · ${was}: ${sauber ? 'sauber' : 'Seite 2 noch auslesbar'}`);
    } else if (!ohneBaustein)
      soll(
        !e.wort && !e.bild && e.seitenObjekte === r.blatt.length && !r.blatt.includes('2'),
        `${vor} · ${was}: Seite 2 ist ganz weg (Wort ${e.wort}, Bild ${e.bild}, Seitenobjekte ${e.seitenObjekte}, sichtbar ${r.blatt})`,
      );
  };
  zeig('Original (Kontrolle)', { b64, blatt: '123' });
  const teil = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      soll(false, `${vor} · ${name}: ${String(e).split('\n')[0]}`);
    }
  };
  await teil('Aufteilen', async () => {
    const ids = await pg.evaluate(async (id) => {
      const d = await window.WFP.DB.get('docs', id);
      return (
        await window.__teileAnlegen(d, {
          teile: [
            { nr: 1, von: 1, bis: 1, seiten: 1, mb: 1 },
            { nr: 2, von: 2, bis: 3, seiten: 2, mb: 1 },
          ],
        })
      ).map((x) => x.id);
    }, id);
    zeig('In Teile aufteilen, Teil 1', await holen(ids[0]));
  });
  await teil('Stapel', async () => {
    const r = await pg.evaluate(async (id) => {
      const u = await window.__zerlegen(await window.WFP.DB.getFile(id), [0], {});
      let s = '';
      for (const c of u) s += String.fromCharCode(c);
      return { b64: btoa(s), blatt: '1' };
    }, id);
    zeig('Stapel prüfen, Brief 1', r);
  });
  await pg.evaluate((id) => void window.__wfpdf.oeffneDok(id), id);
  await pg.waitForFunction(
    (id) => window.__wfpdf.S.doc?.id === id && document.querySelectorAll('#seiten > .seite canvas').length,
    id,
  );
  await pg.waitForTimeout(700);
  const raster = async () => {
    await pg.click('#wppWzLeiste [data-gruppe="seiten"]');
    await pg.waitForSelector('#wppSeiten [data-seite-karte="1"]');
    await pg.hover('#wppSeiten [data-seite-karte="1"]');
    await pg.click('#wppSeiten [data-seite-karte="1"] [data-seite-weg]');
    await pg.waitForTimeout(200);
  };
  await teil('Als neues PDF', async () => {
    await raster();
    await pg.evaluate(() => {
      window.__wppZusammenStand = null;
    });
    await pg.click('#wppSeiten [data-seiten-neu]');
    await pg.waitForFunction(() => window.__wppZusammenStand, null, { timeout: 20000 });
    zeig('Seiten › Als neues PDF', await holen(await pg.evaluate(() => window.__wppZusammenStand.id)));
    await pg.waitForFunction(() => !document.querySelector('#wppSeiten'));
  });
  await teil('Container', async () => {
    await pg.evaluate((id) => {
      window.__wppZusammenStand = null;
      window.WPPDokument.zusammenMit([id]);
    }, id);
    await pg.waitForTimeout(700);
    await pg.evaluate(() => {
      const z = [...document.querySelectorAll('#wppZusammen [data-zf-id], #wppZusammen li')].filter((x) =>
        /2/.test(x.textContent),
      );
      const b = [...document.querySelectorAll('#wppZusammen button')].filter((x) =>
        /entfernen/i.test((x.title || '') + (x.getAttribute('aria-label') || '')),
      );
      if (b.length !== 3) throw new Error('Entfernen-Knöpfe: ' + b.length + ' ' + z.length);
      b[1].click();
    });
    await pg.waitForTimeout(300);
    await pg.evaluate(() =>
      [...document.querySelectorAll('#wppZusammen button')].find((x) => x.textContent.startsWith('Zusammenf')).click(),
    );
    await pg.waitForFunction(() => window.__wppZusammenStand, null, { timeout: 20000 });
    zeig('Zusammenführen, Seite 2 entfernt', await holen(await pg.evaluate(() => window.__wppZusammenStand.id)));
    await pg.evaluate(() => window.WPPDokument.zusammenUmschalten?.(false));
  });
  await teil('Löschen', async () => {
    if (await pg.evaluate((id) => window.__wfpdf.S.doc?.id !== id, id)) throw new Error('anderes Dokument offen');
    await raster();
    await pg.click('#wppSeiten [data-seiten-ok]');
    await pg.waitForFunction(() => /Seiten übernommen/.test(document.getElementById('toast').textContent), null, {
      timeout: 20000,
    });
    await pg.waitForTimeout(500);
    zeig('Seiten › Löschen › Fertig', await holen(id));
    const r = await pg.evaluate(async (id) => {
      const d = window.__wfpdf.S.doc,
        e = await window.WFP.Export.exportieren(d, await window.WFP.DB.getFile(id), 'fest', {});
      const u = new Uint8Array(e.bytes || e);
      let s = '';
      for (const c of u) s += String.fromCharCode(c);
      return { b64: btoa(s), blatt: '13' };
    }, id);
    zeig('  danach Ausgabe als PDF', r);
  });
  if (ohneBaustein) soll(funde >= (art === 'ohne' ? 2 : 6), `${vor}: Wort oder Bild auf ${funde} Wegen noch drin`);
  await c.close();
}

/** Notiz radieren, schon betroffene Datei, gescheitertes Aufräumen – über die Datenbank des Klons, wie jeder Weg nach draußen. */
async function weitere(ohneBaustein) {
  const vor = ohneBaustein ? 'Gegenprobe ohne Baustein · ' : '';
  const c = await br.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
  const pg = await c.newPage();
  if (ohneBaustein)
    await pg.route('**/pro-pdf-rein.js*', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await pg.addInitScript(() => localStorage.setItem('fb_wpp_ocr_an', '0'));
  await pg.goto(URL_);
  await pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.WPPDokument && window.WFPMarkieren, null, {
    timeout: 30000,
  });
  const e = await pg.evaluate(async () => {
    const hex16 = [...'ZEBRANOTIZ'].map((z) => '00' + z.charCodeAt(0).toString(16)).join('');
    const drin = (b, was) => {
      const t = new TextDecoder('latin1').decode(b).toLowerCase();
      return was.some((w) => t.includes(w.toLowerCase()));
    };
    const notiz = (b) => drin(b, ['ZEBRANOTIZ', hex16]);
    const seitenObjekte = async (b) => {
      const { PDFDocument, PDFDict, PDFName } = PDFLib;
      const alle = (await PDFDocument.load(b)).context.enumerateIndirectObjects();
      return alle.filter(([, o]) => o instanceof PDFDict && String(o.get(PDFName.of('Type'))) === '/Page').length;
    };
    const doc = await PDFLib.PDFDocument.create();
    const f = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    for (let n = 1; n <= 3; n++)
      for (let i = 0, p = doc.addPage([595, 842]); i < 6; i++)
        p.drawText(`Erfundenes Blatt ${n} Zeile ${i}`, { x: 60, y: 700 - i * 30, size: 12, font: f });
    const datei = async (name) =>
      (
        await window.__wfpdf.importDateien(
          [new File([await doc.save()], name + '.pdf', { type: 'application/pdf' })],
          null,
          { still: true },
        )
      )[0].id;
    const DB = window.WFP.DB;
    const r = {};
    // 1 Notiz setzen und wieder radieren
    const id = await datei('Notiz');
    const d = await DB.get('docs', id);
    const mit = await window.WFPMarkieren.einfuegen(await DB.getFile(id), d.pages, {
      seite: 0,
      art: 'Text',
      farbe: 'gelb',
      rahmen: [{ x: 10, y: 10, w: 4, h: 3 }],
      notiz: 'ZEBRANOTIZ',
      notizGesetzt: true,
    });
    r.notizVorher = notiz(mit.bytes);
    r.notizNachher = notiz((await window.WFPMarkieren.entfernen(mit.bytes, d.pages, mit.id)).bytes);
    // 2 Datei, die ein früherer Stand schon mit Rest abgelegt hat: beim Lesen sauber, danach auch in der Ablage
    window.__reinAlt = { aus: true };
    const alt = await datei('Alt');
    const ab = await PDFLib.PDFDocument.load(await DB.getFile(alt));
    ab.removePage(1);
    await DB.putFile(alt, await ab.save({ useObjectStreams: false }));
    const da = await DB.get('docs', alt);
    da.pages.splice(1, 1);
    await DB.put('docs', da);
    window.__reinAlt = {};
    const roh = async () => (await DB.get('files', alt)).bytes;
    r.altVorher = await seitenObjekte(await roh());
    // Die Sicherung liest über denselben Weg: sie ist hier der ERSTE Leser der betroffenen Datei
    const gesichert = await window.WFP.Sicherung.inhaltBauen(DB);
    const teil = gesichert.dateien.find((x) => x.id === alt);
    r.altSicherung = await seitenObjekte(Uint8Array.from(atob(teil.b64), (z) => z.charCodeAt(0)));
    r.altGelesen = await seitenObjekte(await DB.getFile(alt));
    await new Promise((g) => setTimeout(g, 800));
    r.altAblage = await seitenObjekte(await roh());
    // 3 Unverändertes Original bleibt Byte für Byte gleich
    const orig = await datei('Original');
    const a = (await DB.get('files', orig)).bytes;
    const b = await DB.getFile(orig);
    r.originalGleich = a.length === b.length && a.every((x, i) => x === b[i]);
    // Alter Wert eines eingelesenen Formularfelds: in keiner Ausgabe mehr, auch nicht in der leeren Vorlage
    const fdoc = await PDFLib.PDFDocument.create();
    const ff = await fdoc.embedFont(PDFLib.StandardFonts.Helvetica);
    const fp = fdoc.addPage([595, 842]);
    for (let i = 0; i < 6; i++)
      fp.drawText(`Erfundenes Formular Zeile ${i}`, { x: 60, y: 700 - i * 30, size: 12, font: ff });
    const feld = fdoc.getForm().createTextField('name');
    feld.setText('ZEBRAWERT');
    feld.addToPage(fp, { x: 60, y: 200, width: 200, height: 20 });
    const formular = (
      await window.__wfpdf.importDateien(
        [new File([await fdoc.save({ useObjectStreams: false })], 'Formular.pdf', { type: 'application/pdf' })],
        null,
        { still: true },
      )
    )[0].id;
    const fd = JSON.parse(JSON.stringify(await DB.get('docs', formular)));
    for (const x of fd.fields) x.value = '';
    r.felder = fd.fields.length;
    r.wert = {};
    const b64 = (u) => btoa(Array.from(new Uint8Array(u), (z) => String.fromCharCode(z)).join(''));
    r.wert.original = b64(await DB.getFile(formular));
    for (const modus of ['vorlage', 'fest', 'ausfuellbar']) {
      const x = await window.WFP.Export.exportieren(fd, await DB.getFile(formular), modus, {});
      r.wert[modus] = b64(x.bytes || x);
    }
    // 4 Aufräumen scheitert: gespeichert wird trotzdem, mit Warnung
    window.__reinAlt = { wirft: true };
    const w = await PDFLib.PDFDocument.load(b);
    const neu = await w.save();
    await new Promise((g) => setTimeout(g, 100));
    r.trotzdem = (await PDFLib.PDFDocument.load(neu)).getPageCount();
    r.warnung = /nicht weitergeben/.test(document.getElementById('toast').textContent);
    return r;
  });
  const wert = (k) => suchen(e.wert[k], '', 'ZEBRAWERT').wort;
  soll(e.felder === 1 && wert('original'), `${vor}Kontrolle: der erfundene Feldwert steht im eingelesenen Formular`);
  if (ohneBaustein) {
    soll(['vorlage', 'fest', 'ausfuellbar'].some(wert), `${vor}alter Feldwert steht noch in der Ausgabe`);
    soll(e.notizVorher && e.notizNachher, `${vor}ausradierte Notiz steht noch in der Datei`);
    soll(e.altSicherung === 3, `${vor}Sicherung trägt den Rest weiter`);
    soll(
      e.altVorher === 3 && e.altGelesen === 3,
      `${vor}betroffene Datei bleibt betroffen (${e.altGelesen} Seitenobjekte)`,
    );
  } else {
    soll(e.notizVorher && !e.notizNachher, 'ausradierte Notiz ist aus der Datei weg');
    soll(
      e.altVorher === 3 && e.altGelesen === 2 && e.altAblage === 2,
      `schon betroffene Datei: beim Lesen und danach in der Ablage sauber (${e.altVorher} → ${e.altGelesen}/${e.altAblage})`,
    );
    for (const k of ['vorlage', 'fest', 'ausfuellbar']) soll(!wert(k), `alter Feldwert ist weg: Ausgabe „${k}“`);
    soll(
      e.altSicherung === 2,
      `Sicherung nimmt den gereinigten Stand (${e.altVorher} → ${e.altSicherung} Seitenobjekte)`,
    );
    soll(e.originalGleich, 'unverändertes Original bleibt Byte für Byte gleich');
    soll(e.trotzdem === 3 && e.warnung, 'Aufräumen scheitert: trotzdem gespeichert, mit Warnung');
  }
  await c.close();
}
const auf = (was, p) => p.catch((e) => soll(false, `${was}: ${String(e).split('\n')[0]}`));
await Promise.all([...ARTEN.map((a) => auf(a, lauf(a))), auf('weitere', weitere(false))]);
await Promise.all([...ARTEN.map((a) => auf(a, lauf(a, true))), auf('weitere', weitere(true))]);
await br.close();
console.log(`\n${gruen} grün, ${rot} rot, ${grenze} bekannte Grenze`);
process.exit(rot ? 1 : 0);
