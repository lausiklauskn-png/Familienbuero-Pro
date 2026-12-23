// Familienbüro Pro: Weggelassene PDF-Seiten dürfen nicht in der neuen Datei stecken bleiben (Fund HS-WPP und hier, 22.12.2026).
// Aufruf: gebauten Stand ausliefern, dann PROBE_URL=http://localhost:4173/workflow-pdf/index.html node test/probe/pdf-rein-probe.mjs
// Drei erfundene PDFs (ohne Link, mit internem Link, mit Formularfeld auf zwei Seiten); Seite 2 trägt ein erfundenes Wort und ein
// Bild und wird auf jedem Weg weggelassen. Gesucht wird in den Bytes samt entpackten Strömen. Gegenprobe: ohne den Baustein
// pro-pdf-rein.js muss dieselbe Suche das Wort finden. Dazu: ausradierte Notiz, schon betroffene Datei, gescheitertes Aufräumen.
// „ressource“: beide Seiten teilen sich ein Verzeichnis der Bilder. Ein Bild darin, das keine behaltene Seite benutzt, lässt der Baustein
// bewusst liegen (im Zweifel nichts wegnehmen) und SAGT es: das Wort muss weg sein, und der Grund „gemeinsam“ muss am Ergebnis stehen.
// Dazu Pflicht aus der Freigabe von Fassung 7: unveränderte Originale bleiben Byte für Byte gleich (mit Gegenprobe), unterschriebene und
// verschlüsselte Dateien werden nie umgeschrieben, und was zurückbleibt, wird vor dem Weitergeben gefragt.
import zlib from 'node:zlib';
import { chromium } from '@playwright/test';

const URL_ = process.env.PROBE_URL || 'http://localhost:4173/workflow-pdf/index.html';
const ARTEN = ['ohne', 'link', 'feld', 'ressource'];
let gruen = 0,
  rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
const br = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});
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
  const grundVon = (id) => pg.evaluate((id) => window.WPPPdfRein?.restVon(id) || '', id);
  const zeig = (was, r, grund) => {
    const e = suchen(r.b64, bild);
    if (was.startsWith('Original'))
      return soll(e.wort && e.bild, `${vor}: Kontrolle, die Suche findet Wort und Bild im Original`);
    if (e.wort || e.bild) funde++;
    if (!ohneBaustein && art === 'ressource') {
      soll(
        !e.wort &&
          e.seitenObjekte === r.blatt.length &&
          !r.blatt.includes('2') &&
          (!e.bild || grund === undefined || grund === 'gemeinsam'),
        `${vor} · ${was}: Text weg${e.bild ? `, Bild bleibt mit Hinweis (${grund ?? 'aus dem Dokument darüber'})` : ', Bild weg'}`,
      );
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
    zeig('In Teile aufteilen, Teil 1', await holen(ids[0]), await grundVon(ids[0]));
  });
  await teil('Stapel', async () => {
    const r = await pg.evaluate(async (id) => {
      const u = await window.__zerlegen(await window.WFP.DB.getFile(id), [0], {});
      let s = '';
      for (const c of u) s += String.fromCharCode(c);
      return { b64: btoa(s), blatt: '1', grund: window.WFPPdfRein?.grundVon(u) };
    }, id);
    zeig('Stapel prüfen, Brief 1', r, r.grund || '');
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
    const nid = await pg.evaluate(() => window.__wppZusammenStand.id);
    zeig('Seiten › Als neues PDF', await holen(nid), await grundVon(nid));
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
    const nid = await pg.evaluate(() => window.__wppZusammenStand.id);
    zeig('Zusammenführen, Seite 2 entfernt', await holen(nid), await grundVon(nid));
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
    zeig('Seiten › Löschen › Fertig', await holen(id), await grundVon(id));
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
    // Seit WPP 1.0.32 löscht das Radieren die Notiz selbst. Hier nur vom Blatt genommen, wie es andere Stellen tun: das räumt nur der Baustein auf.
    const vomBlatt = await PDFLib.PDFDocument.load(mit.bytes);
    vomBlatt.getPages().forEach((s) => s.node.delete(PDFLib.PDFName.of('Annots')));
    r.notizLose = notiz(await vomBlatt.save({ useObjectStreams: false }));
    // 2 Datei, die ein früherer Stand schon mit Rest abgelegt hat: beim Lesen sauber, danach auch in der Ablage
    const frueher = (d, o) =>
      (PDFLib.PDFDocument.prototype.save.__kern || PDFLib.PDFDocument.prototype.save).call(d, o);
    const alt = await datei('Alt');
    const ab = await PDFLib.PDFDocument.load(await DB.getFile(alt));
    ab.removePage(1);
    await DB.put('files', { id: alt, bytes: await frueher(ab, { useObjectStreams: false }) });
    const da = await DB.get('docs', alt);
    da.pages.splice(1, 1);
    await DB.put('docs', da);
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
    const w = await PDFLib.PDFDocument.load(b);
    if (window.WFPPdfRein)
      w.flush = async function () {
        delete w.flush; // nur das Aufräumen scheitert, das Speichern danach nicht
        throw new Error('gestellt');
      };
    const neu = await w.save();
    await new Promise((g) => setTimeout(g, 1500));
    r.trotzdem = (await PDFLib.PDFDocument.load(neu)).getPageCount();
    r.warnung = /nicht weitergeben/.test(document.getElementById('toast').textContent);
    return r;
  });
  const wert = (k) => suchen(e.wert[k], '', 'ZEBRAWERT').wort;
  soll(e.felder === 1 && wert('original'), `${vor}Kontrolle: der erfundene Feldwert steht im eingelesenen Formular`);
  if (ohneBaustein) {
    soll(['vorlage', 'fest', 'ausfuellbar'].some(wert), `${vor}alter Feldwert steht noch in der Ausgabe`);
    soll(e.notizVorher && e.notizLose, `${vor}vom Blatt genommene Notiz steht noch in der Datei`);
    soll(e.altSicherung === 3, `${vor}Sicherung trägt den Rest weiter`);
    soll(
      e.altVorher === 3 && e.altGelesen === 3,
      `${vor}betroffene Datei bleibt betroffen (${e.altGelesen} Seitenobjekte)`,
    );
  } else {
    soll(e.notizVorher && !e.notizNachher, 'ausradierte Notiz ist aus der Datei weg');
    soll(!e.notizLose, 'vom Blatt genommene Notiz ist aus der Datei weg');
    soll(
      e.altVorher === 3 && e.altGelesen === 2 && e.altAblage === 2,
      `schon betroffene Datei: beim Lesen und danach in der Ablage sauber (${e.altVorher} → ${e.altGelesen}/${e.altAblage})`,
    );
    for (const k of ['vorlage', 'fest', 'ausfuellbar']) soll(!wert(k), `alter Feldwert ist weg: Ausgabe „${k}“`);
    soll(
      e.altSicherung === 2,
      `Sicherung nimmt den gereinigten Stand (${e.altVorher} → ${e.altSicherung} Seitenobjekte)`,
    );
    soll(e.trotzdem === 3 && e.warnung, 'Aufräumen scheitert: trotzdem gespeichert, mit Warnung');
  }
  await c.close();
}
/** Pflicht aus der Freigabe: was nie geändert wurde, unterschrieben oder verschlüsselt ist, bleibt Byte für Byte; Reste werden gesagt. */
async function schutz(w = 1280, h = 800) {
  const c = await br.newContext({ viewport: { width: w, height: h }, locale: 'de-DE' });
  const pg = await c.newPage();
  await pg.addInitScript(() => localStorage.setItem('fb_wpp_ocr_an', '0'));
  await pg.goto(URL_);
  await pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.WPPPdfRein?.restVon, null, {
    timeout: 30000,
  });
  const e = await pg.evaluate(async () => {
    const L = PDFLib,
      N = L.PDFName.of,
      DB = window.WFP.DB;
    const frueher = (d) => L.PDFDocument.prototype.save.__kern.call(d, { useObjectStreams: false });
    const blatt = async (seiten, tun) => {
      const d = await L.PDFDocument.create(),
        f = await d.embedFont(L.StandardFonts.Helvetica);
      for (let n = 1; n <= seiten; n++)
        d.addPage([595, 842]).drawText(`Erfundenes Blatt ${n}`, { x: 60, y: 700, size: 12, font: f });
      tun?.(d);
      return d;
    };
    const lesen = async (id) => (await DB.get('files', id)).bytes;
    const gleich = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    const import1 = async (bytes, name) =>
      (
        await window.__wfpdf.importDateien([new File([bytes], name, { type: 'application/pdf' })], null, {
          still: true,
        })
      )[0].id;
    /** Liest wie die App, wartet das Zurückschreiben ab und vergleicht mit dem, was hereinkam. */
    const bleibt = async (id, soll) => {
      const gelesen = new Uint8Array(await DB.getFile(id));
      await new Promise((g) => setTimeout(g, 700));
      return gleich(gelesen, soll) && gleich(new Uint8Array(await lesen(id)), soll);
    };
    const r = {};
    // A fremde Datei
    const fremd = await frueher(
      await blatt(2, (d) => {
        d.setProducer('Fremdes Programm');
        d.setCreator('Fremd');
        d.context.register(d.context.stream('lose, aber fremd'));
      }),
    );
    fremd.set([226, 227, 207, 211], 10);
    r.fremd = await bleibt(await import1(fremd, 'Fremd.pdf'), fremd);
    // B von einer unserer Apps geschrieben, mit losem Objekt, seit dem Einlesen nie geändert
    const eigen = await frueher(await blatt(2, (d) => d.context.register(d.context.stream('lose, harmlos'))));
    const eid = await import1(eigen, 'Eigen.pdf');
    r.eigen = await bleibt(eid, eigen);
    // Gegenproben: ohne die Angabe „unberuehrt“ würde dieselbe Datei umgeschrieben, und nach einer Änderung wird sie es
    // Als Beleg zählt eine lose Seite; ab Fassung 9 genügt ein loser Strom ohne Inhalt nicht mehr.
    const mitRest = async (n) => {
      const d = await L.PDFDocument.load(await frueher(await blatt(n)));
      d.removePage(1);
      return frueher(d);
    };
    r.eigenOhne = (await window.WFPPdfRein.bytes(await mitRest(3), L, { seiten: 2 })).geaendert;
    const ed = await DB.get('docs', eid);
    ed.updatedAt = new Date(Date.parse(ed.createdAt) + 60000).toISOString();
    await DB.put('docs', ed);
    const andere = await import1(await mitRest(3), 'G.pdf');
    const ad = await DB.get('docs', andere);
    ad.updatedAt = new Date(Date.parse(ad.createdAt) + 60000).toISOString();
    await DB.put('docs', ad);
    r.geaendertUmgeschrieben = !(await bleibt(andere, new Uint8Array(await lesen(andere))));
    // C unterschrieben und verschlüsselt, je mit einer gelöschten Seite darin (Altfall)
    const toasts = [];
    const dlg = window.__wfpdf.dlg,
      toast0 = dlg.toast;
    dlg.toast = function (t) {
      toasts.push(String(t));
      return toast0.apply(this, arguments);
    };
    const altfall = async (name, tun) => {
      const d = await L.PDFDocument.load(await frueher(await blatt(3)));
      d.removePage(1);
      tun(d);
      const bytes = await frueher(d);
      const id = await import1(await frueher(await blatt(2)), name);
      const x = await DB.get('docs', id);
      x.updatedAt = new Date(Date.parse(x.createdAt) + 60000).toISOString();
      await DB.put('docs', x);
      await DB.put('files', { id, bytes });
      const gelassen = await bleibt(id, bytes);
      await DB.getFile(id);
      await new Promise((g) => setTimeout(g, 300));
      return { id, gelassen, grund: window.WPPPdfRein.restVon(id) };
    };
    r.sig = await altfall('Unterschrieben.pdf', (d) => {
      const X = d.context;
      d.catalog.set(N('Perms'), X.register(X.obj({ Type: 'Sig', ByteRange: [0, 1, 2, 3] })));
    });
    r.krypt = await altfall('Verschluesselt.pdf', (d) => {
      d.context.trailerInfo.Encrypt = d.context.register(d.context.obj({ Filter: 'Standard', V: 1, R: 2, P: -4 }));
    });
    r.hinweise = toasts.filter((t) => t.includes('nicht weitergeben')).length;
    // Ab Fassung 9 meldet beim Lesen nicht mehr der Baustein, sondern der Kern: Marke am Dokument, Frage vor dem Weitergeben.
    r.fassung = window.WFPPdfRein.FASSUNG;
    r.marken = 0;
    for (const x of [r.sig, r.krypt]) if ((await DB.get('docs', x.id)).pdfRest?.grund === x.grund) r.marken++;
    // D angehängte Änderung eines fremden Programms: die frühere Fassung der Seite steckt noch darin
    const teile = [];
    let text = '%PDF-1.4\n';
    const obj = (n, inhalt) => {
      teile[n] = text.length;
      text += `${n} 0 obj\n${inhalt}\nendobj\n`;
    };
    const strom = (t) => `<< /Length ${t.length} >>\nstream\n${t}\nendstream`;
    const verzeichnis = (von, bis, extra) => {
      const ort = text.length;
      text += `xref\n${von} ${bis - von + 1}\n`;
      for (let n = von; n <= bis; n++)
        text += n ? `${String(teile[n]).padStart(10, '0')} 00000 n \n` : '0000000000 65535 f \n';
      text += `trailer\n<< /Size 6 /Root 1 0 R ${extra}>>\nstartxref\n${ort}\n%%EOF\n`;
      return ort;
    };
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(
      3,
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 4 0 R /Resources << /Font << /F 5 0 R >> >> >>',
    );
    obj(4, strom('BT /F 12 Tf 20 200 Td (ZEBRAKUCHEN) Tj ET'));
    obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    const eins = verzeichnis(0, 5, '');
    obj(4, strom('BT /F 12 Tf 20 200 Td (Neu) Tj ET'));
    verzeichnis(4, 4, `/Prev ${eins} `);
    const ang = Uint8Array.from(text, (z) => z.charCodeAt(0));
    const aid = await import1(ang, 'Angehaengt.pdf');
    r.ang = { gelassen: await bleibt(aid, ang), grund: window.WPPPdfRein.restVon(aid), id: aid };
    // E Syntaxfehler im Schriftverzeichnis: Schrift, Text und Bild der behaltenen Seite überleben Löschen und Aufräumen
    const sd = await blatt(2, (d) => {
      const X = d.context,
        datei = X.register(X.stream('ZEBRASCHRIFTDATEI')),
        beschr = X.register(X.obj({ Type: 'FontDescriptor', FontName: 'Zebra', Descent: -210, FontFile2: datei })),
        schrift = X.register(X.obj({ Type: 'Font', Subtype: 'TrueType', BaseFont: 'Zebra', FontDescriptor: beschr }));
      const res = d.getPage(0).node.Resources();
      (res.lookup(N('Font')) ?? res.set(N('Font'), X.obj({}))).set(N('Zebra'), schrift);
    });
    const kaputt = Uint8Array.from(
      Array.from(await frueher(sd), (z) => String.fromCharCode(z))
        .join('')
        .replace('/Descent -210', '/Descent --21'),
      (z) => z.charCodeAt(0),
    );
    const kd = await L.PDFDocument.load(kaputt);
    kd.removePage(1);
    const nach = new TextDecoder('latin1').decode(await kd.save({ useObjectStreams: false }));
    r.syntax = nach.includes('--21') && nach.includes('ZEBRASCHRIFTDATEI');
    // F vor dem Weitergeben wird gefragt; „Abbrechen“ heißt nein
    const frage = window.WPPPdfRein.fragen([r.sig.id]);
    await new Promise((g) => setTimeout(g, 100));
    r.frageText = document.querySelector('.wpp-rest-frage')?.textContent || '';
    r.frage = () => frage;
    window.__frage = frage;
    delete r.frage;
    return r;
  });
  soll(e.fremd, 'fremde Datei bleibt Byte für Byte gleich, gelesen und in der Ablage');
  soll(e.eigen, 'seit dem Einlesen nie geänderte eigene Datei bleibt Byte für Byte gleich');
  soll(e.eigenOhne, 'Gegenprobe: ohne die Angabe „unberührt“ würde eine Datei mit Rest umgeschrieben');
  soll(e.geaendertUmgeschrieben, 'Gegenprobe: eine später geänderte Datei wird aufgeräumt');
  soll(
    e.sig.gelassen && e.sig.grund === 'unterschrieben',
    `unterschriebene Datei mit Rest: unverändert, vermerkt (${e.sig.grund})`,
  );
  soll(
    e.krypt.gelassen && e.krypt.grund === 'verschluesselt',
    `verschlüsselte Datei mit Rest: unverändert, vermerkt (${e.krypt.grund})`,
  );
  soll(
    e.marken === 2 && e.hinweise === (e.fassung >= 9 ? 0 : 2),
    `je Datei ein dauerhafter Vermerk (${e.marken}), Hinweis beim Lesen je Datei höchstens einmal (${e.hinweise}, Fassung ${e.fassung})`,
  );
  soll(
    e.ang.gelassen && e.ang.grund === 'angehaengt',
    `angehängte frühere Fassung: unverändert, vermerkt (${e.ang.grund})`,
  );
  soll(e.syntax, 'Syntaxfehler im Schriftverzeichnis: die Schriftdatei bleibt beim Löschen einer Seite');
  soll(
    /Wirklich weitergeben\?/.test(e.frageText) && e.frageText.includes('Trotzdem weitergeben'),
    'vor dem Weitergeben wird gefragt',
  );
  const lage = await pg.evaluate(() => {
    const r = document.querySelector('.wpp-rest-frage .dlg').getBoundingClientRect();
    return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
  });
  soll(lage, `die Frage passt ganz ins Fenster (${w}×${h})`);
  if (process.env.FOTOS) await pg.screenshot({ path: `${process.env.FOTOS}/rest-frage-${w}x${h}.png` });
  await pg.click('.wpp-rest-frage [data-n]');
  soll((await pg.evaluate(() => window.__frage)) === false, '„Abbrechen“ gibt nichts weiter');
  await c.close();
}
/** Kern (seit 1.2.9) und Baustein können beide vor dem Weitergeben fragen: auf jedem Weg genau einmal (Hinweis HS-WPP, 22.12.2026). */
async function einmalFragen(teilbar, art, doppelt = false) {
  let zweimal = 0;
  const c = await br.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE', acceptDownloads: true });
  const pg = await c.newPage();
  await pg.addInitScript((teilbar) => {
    localStorage.setItem('fb_wpp_ocr_an', '0');
    window.__hinaus = 0;
    window.__dateien = [];
    const N = Navigator.prototype;
    Object.defineProperty(N, 'canShare', { configurable: true, value: teilbar ? () => true : undefined });
    Object.defineProperty(N, 'share', {
      configurable: true,
      value: teilbar ? async (d) => (window.__dateien.push(...d.files), void window.__hinaus++) : undefined,
    });
    const klick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download) return klick.call(this);
      window.__dateien.push(fetch(this.href).then((r) => r.blob()));
      window.__hinaus++;
    };
  }, teilbar);
  await pg.goto(URL_);
  await pg.waitForFunction(
    () => window.__wfpdf && window.PDFLib && window.WPPPdfRein?.restVon && window.WPPDokument,
    null,
    {
      timeout: 30000,
    },
  );
  const id = await pg.evaluate(async (art) => {
    const L = PDFLib,
      N = L.PDFName.of,
      DB = window.WFP.DB;
    const frueher = (d) => L.PDFDocument.prototype.save.__kern.call(d, { useObjectStreams: false });
    const d = await L.PDFDocument.create(),
      f = await d.embedFont(L.StandardFonts.Helvetica);
    for (let n = 1; n <= 3; n++)
      d.addPage([595, 842]).drawText(n === 2 && art !== 'gemeinsam' ? 'ZEBRAKUCHEN' : `Erfundenes Blatt ${n}`, {
        x: 60,
        y: 700,
        size: 12,
        font: f,
      });
    // „gemeinsam“: ein Bild der gelöschten Seite steht im Verzeichnis, das alle Seiten teilen (4 × 3 Punkte, die Bytes sind das Wort).
    if (art === 'gemeinsam') {
      const X = d.context,
        bild = X.register(
          X.stream('ZEBRAKUCHEN!', {
            Type: 'XObject',
            Subtype: 'Image',
            Width: 4,
            Height: 3,
            ColorSpace: 'DeviceGray',
            BitsPerComponent: 8,
          }),
        );
      await d.flush();
      const alle = d.getPage(0).node.Resources();
      alle.set(N('XObject'), X.obj({ Zebra: bild }));
      d.getPages().forEach((s) => s.node.set(N('Resources'), alle));
      d.getPage(1).pushOperators(L.PDFOperator.of('q'), L.PDFOperator.of('Do', [N('Zebra')]), L.PDFOperator.of('Q'));
    }
    // „unterschrieben“: die gelöschte Seite steckt wirklich noch darin.
    const e = await L.PDFDocument.load(await frueher(d));
    const roh = await frueher(e);
    e.removePage(1);
    if (art !== 'gemeinsam')
      e.catalog.set(N('Perms'), e.context.register(e.context.obj({ Type: 'Sig', ByteRange: [0, 1, 2, 3] })));
    const bytes = await frueher(e);
    const id = (
      await window.__wfpdf.importDateien([new File([roh], 'Unterschrieben.pdf', { type: 'application/pdf' })], null, {
        still: true,
      })
    )[0].id;
    await window.WFP.dokSetzen(window.__wfpdf.S, DB, id, (x) => {
      x.pages.splice(1, 1);
      x.fields = [
        {
          id: 'n',
          label: 'Name',
          value: 'Mara Testfeld',
          type: 'text',
          geprueft: true,
          page: 0,
          x: 10,
          y: 60,
          w: 40,
          h: 4,
        },
      ];
      x.updatedAt = new Date(Date.parse(x.createdAt) + 60000).toISOString();
    });
    if (art === 'unterschrieben') await window.WFP.dokSetzen(window.__wfpdf.S, DB, id, (x) => void (x.fields = []));
    await DB.put('files', { id, bytes });
    await DB.getFile(id);
    await new Promise((g) => setTimeout(g, 600));
    return id;
  }, art);
  const wege = {
    'Teilen aus der Bibliothek': () => window.__wfpdf.dlg.teilenDocs([window.__id]),
    'Dialog „PDF ausgeben“': async () => {
      window.__wfpdf.dlg.exportDialog();
      await new Promise((g) => setTimeout(g, 200));
      document.querySelector('#modals [data-m="fest"]').click();
    },
    'Leiste › Ausgabe › Teilen': () => {
      window.WPPDokument.ausgabe.docId = window.__id;
      window.WPPDokument.ausgabe.form = 'fest';
      return window.WPPDokument.weitergeben('teilen');
    },
    'Leiste › Ausgabe › ausfüllbar': () => {
      window.WPPDokument.ausgabe.docId = window.__id;
      window.WPPDokument.ausgabe.form = 'ausfuellbar';
      return window.WPPDokument.weitergeben('teilen');
    },
  };
  await pg.evaluate((id) => {
    window.__id = id;
    return window.__wfpdf.oeffneDok(id);
  }, id);
  await pg.waitForFunction((id) => window.__wfpdf.S.doc?.id === id && document.querySelector('#seiten canvas'), id);
  // Gegenprobe: weiß der Baustein nichts vom Kern, fragt er zusätzlich.
  if (doppelt) await pg.evaluate(() => delete window.WFP.pdfRestMerken);
  for (const [weg, tun] of Object.entries(wege)) {
    await pg.evaluate(() => {
      document.querySelectorAll('#modals > *, .wpp-rest-frage').forEach((x) => x.remove());
      window.__hinaus = 0;
      window.__dateien = [];
    });
    // nicht abwarten: der Weg endet erst, wenn die Frage beantwortet ist
    void pg.evaluate(tun).catch(() => {});
    const fragen = [];
    for (let i = 0; i < 40; i++) {
      await pg.waitForTimeout(250);
      if (await pg.evaluate(() => window.__hinaus > 0)) break;
      // Gezählt wird jedes Fenster, das vor den Resten warnt; beantwortet wird es mit „Trotzdem …“ oder „Herunterladen“.
      const f = await pg.evaluate(() => {
        const g = [...document.querySelectorAll('#modals .dlg, .wpp-rest-frage .dlg')]
          .filter((x) => x.offsetParent)
          .pop();
        if (!g) return null;
        const warnt = /nicht weitergeben|Achtung beim Weitergeben/.test(g.textContent) && !g.dataset.gezaehlt;
        if (warnt) g.dataset.gezaehlt = '1';
        const knoepfe = [...g.querySelectorAll('button')];
        (
          knoepfe.find((b) => b.textContent.trim().startsWith('Trotzdem')) ||
          knoepfe.find((b) => b.matches('[data-dl]'))
        )?.click();
        return warnt ? g.querySelector('h2')?.textContent || 'Frage' : null;
      });
      if (f) fragen.push(f);
    }
    if (doppelt) {
      if (fragen.length > 1) zweimal++;
      continue;
    }
    const { hinaus, b64 } = await pg.evaluate(async () => {
      const f = window.__dateien.length ? await window.__dateien[0] : null;
      const b = f ? new Uint8Array(await f.arrayBuffer()) : new Uint8Array();
      return { hinaus: window.__hinaus, b64: btoa(Array.from(b, (z) => String.fromCharCode(z)).join('')) };
    });
    const rest = suchen(b64, 'AAAA').wort;
    // Neu gebaut trägt die Ausgabe eines unterschriebenen PDFs die gelöschte Seite nicht mehr: dann braucht es keine Frage.
    const noetig = rest;
    soll(
      hinaus > 0 && (noetig ? fragen.length === 1 : fragen.length <= 1),
      `${teilbar ? 'teilbar' : 'nur Herunterladen'} · ${art} · ${weg}: ${noetig ? 'Rest darin, genau eine Frage' : 'Ausgabe sauber, höchstens eine Frage'} (${fragen.length}: ${fragen.join(' | ')})`,
    );
  }
  if (doppelt)
    soll(zweimal > 0, `Gegenprobe: ohne die Absprache mit dem Kern wird doppelt gefragt (${zweimal} von 4 Wegen)`);
  await c.close();
}
/**
 * Zwei Fassungen des Bausteins auf einer Seite (Fund K1, 23.12.2026): Hält der Anschluss des Kerns die ältere fest, erfährt er nicht, dass das
 * Aufräumen beim Speichern scheiterte, und vor dem Teilen fragt niemand. Im Klon steht darum die Fassung aus Workflow PDF Pro ZUERST; das Skript
 * des Kerns weicht ihr dann. `kern`: die Fassung im Kern künstlich älter; `verkehrt`: erst Kern und Anschluss, dann die neuere (Gegenprobe).
 * Dort vermerkt den Rest noch der Anschluss des Bausteins (native-pdf-rein.js), der Kern selbst ist taub und warnt vor sauberen Dateien.
 */
async function zweiFassungen(kern, verkehrt = false, haelt = false) {
  const c = await br.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
  const pg = await c.newPage();
  if (kern)
    await pg.route('**/assets/pro-pdf-rein.js*', async (r) => {
      const a = await r.fetch();
      const t = await a.text();
      if (!/FASSUNG = \d+,/.test(t)) throw new Error('Fassung im Kern nicht gefunden');
      await r.fulfill({ response: a, body: t.replace(/FASSUNG = \d+,/, `FASSUNG = ${kern},`) });
    });
  if (verkehrt)
    await pg.route(/workflow-pdf\/index\.html/, async (r) => {
      const a = await r.fetch();
      const t = await a.text();
      const neu = t.match(/<script defer src="native\/pro-pdf-rein\.js[^>]*><\/script>\n/)?.[0];
      const anschluss = t.match(/<script defer src="assets\/pdf-rein-anschluss\.js[^>]*><\/script>\n/)?.[0];
      if (!neu || !anschluss) throw new Error('Skripte im Klon nicht gefunden');
      await r.fulfill({ response: a, body: t.replace(neu, '').replace(anschluss, anschluss + neu) });
    });
  // Wie der Kern bis 1.2.14: der Anschluss bleibt bei der Fassung, die er zuerst gesehen hat.
  if (haelt)
    await pg.route('**/assets/pdf-rein-anschluss.js*', async (r) => {
      const a = await r.fetch();
      const t = await a.text();
      const alt = t.replace(/const rein = \(\) => \{.*\};/, 'const rein = () => R;');
      if (alt === t) throw new Error('Anschluss des Kerns sieht anders aus');
      await r.fulfill({ response: a, body: alt });
    });
  await pg.addInitScript(() => {
    localStorage.setItem('fb_wpp_ocr_an', '0');
    window.__hinaus = 0;
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(Navigator.prototype, 'share', {
      configurable: true,
      value: async () => void window.__hinaus++,
    });
  });
  await pg.goto(URL_);
  await pg.waitForFunction(() => window.__wfpdf && window.PDFLib && window.WPPPdfRein?.restVon, null, {
    timeout: 30000,
  });
  const r = await pg.evaluate(async () => {
    const L = PDFLib,
      DB = window.WFP.DB;
    const d = await L.PDFDocument.create();
    for (let n = 1; n <= 3; n++)
      d.addPage([595, 842]).drawText(n === 2 ? 'ZEBRAKUCHEN' : `Erfundenes Blatt ${n}`, { x: 60, y: 700, size: 12 });
    // Ein beschädigtes Objekt verweist auf die zweite Seite. pdf-lib kann es nicht lesen, der Baustein nimmt es nicht weg: nach dem
    // Löschen steckt die Seite wirklich noch in der Datei, auch nach jedem weiteren Aufräumen.
    const roh = `<< /Fest ${d.getPage(1).ref.objectNumber} 0 R /Kaputt --1 >>`;
    const kaputt = d.context.register(L.PDFInvalidObject.of(Uint8Array.from(roh, (z) => z.charCodeAt(0))));
    d.catalog.set(L.PDFName.of('Erfunden'), kaputt);
    const datei = new File([await d.save()], 'Erfunden.pdf', { type: 'application/pdf' });
    const id = (await window.__wfpdf.importDateien([datei], null, { still: true }))[0].id;
    // Seite löschen, speichern, vermerken: der Weg des Kerns.
    const w = await L.PDFDocument.load(await DB.getFile(id));
    w.removePage(1);
    const neu = await w.save();
    await DB.putFile(id, neu);
    await window.WFP.dokSetzen(window.__wfpdf.S, DB, id, (x) => {
      x.pages.splice(1, 1);
      window.WFP.PdfRein.vermerken(x, neu);
    });
    const kern = (await DB.get('docs', id)).pdfRest?.grund || '';
    const sauber = await L.PDFDocument.create();
    sauber.addPage([595, 842]);
    // Gegenrichtung: sauber Gespeichertes gilt auch dem Kern als sauber (sonst warnte er immer).
    const gut = await window.WFP.PdfRein.bauen(async () => ({ bytes: await sauber.save(), hinweise: [] }));
    return { id, vermerk: kern, kern: window.WFP.PdfRein.grundVon(neu), falsch: gut.hinweise.length };
  });
  void pg.evaluate((id) => window.__wfpdf.dlg.teilenDocs([id]), r.id).catch(() => {});
  let frage = false;
  for (let i = 0; i < 20 && !frage; i++) {
    await pg.waitForTimeout(250);
    const z = await pg.evaluate(() => ({
      hinaus: window.__hinaus,
      frage: [...document.querySelectorAll('#modals .dlg, .wpp-rest-frage .dlg')].some(
        (x) => x.offsetParent && /nicht weitergeben|Achtung beim Weitergeben/.test(x.textContent),
      ),
    }));
    frage = z.frage;
    if (z.hinaus) break;
  }
  const hinaus = await pg.evaluate(() => window.__hinaus);
  const wie = `Kern hört „${r.kern}“, Vermerk „${r.vermerk}“, Frage ${frage ? 'ja' : 'nein'}, geteilt ${hinaus}, falsche Warnungen ${r.falsch}`;
  if (haelt) soll(!r.kern && r.falsch > 0, `Gegenprobe: der Kern hält die ältere Fassung fest → ${wie}`);
  else
    soll(
      r.kern === 'rest' && r.vermerk === 'rest' && frage && !hinaus && !r.falsch,
      `Aufräumen gescheitert, vor dem Teilen wird gefragt (${kern ? `Kern mit älterer Fassung${verkehrt ? ', die neuere kommt danach' : ''}` : 'wie ausgeliefert'}): ${wie}`,
    );
  await c.close();
}
const auf = (was, p) => p.catch((e) => soll(false, `${was}: ${String(e).split('\n')[0]}`));
await Promise.all([
  ...ARTEN.map((a) => auf(a, lauf(a))),
  auf('weitere', weitere(false)),
  auf('schutz', schutz()),
  auf('schutz Handy', schutz(360, 740)),
  auf('einmal teilbar', einmalFragen(true, 'unterschrieben')),
  auf('einmal', einmalFragen(false, 'unterschrieben')),
  auf('einmal gemeinsam teilbar', einmalFragen(true, 'gemeinsam')),
  auf('einmal gemeinsam', einmalFragen(false, 'gemeinsam')),
  auf('zwei Fassungen', zweiFassungen()),
  auf('zwei Fassungen, Kern älter', zweiFassungen(6)),
  auf('zwei Fassungen, umgekehrt', zweiFassungen(6, true)),
  auf('zwei Fassungen, Gegenprobe', zweiFassungen(6, true, true)),
  auf('einmal Gegenprobe', einmalFragen(true, 'gemeinsam', true)),
]);
await Promise.all([...ARTEN.map((a) => auf(a, lauf(a, true))), auf('weitere', weitere(true))]);
await br.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
