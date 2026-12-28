/* Workfloh PDF — „Stapel prüfen“ (Klaus 09.12.2026 über die Hauptsitzung; Vorbild: Meine Familienakte, Bausitzung L).
 *
 * Reihenfolge (verbindlich, Klaus): PDF herein → Seiten putzen → Texterkennung → Stapel trennen → Vorschläge (Ort, Titel,
 * Datum, Absender, Termine) — ALLES BIS HIER im Hintergrund, Seite für Seite, Fortschritt sichtbar, man arbeitet weiter;
 * dann die Meldung „n Briefe bereit zum Prüfen“ → ERST DANN bestätigt der Mensch Schnitte und Einordnung → ablegen.
 * Gestartet wird per Tipp („Stapel prüfen“, Dateien wählen) oder beim Öffnen des Ordners „Eingang“ — keine Daueraufsicht.
 *
 * Rechnung: assets/stapel/erkennung.js und lesbar.js = Stapel-Kern der Familienakte, NUR per Werkzeug (Typen entfernt)
 * übernommen (tools/stapel-kern-uebernehmen.mjs, Pins in stapel-herkunft.json). Seiten putzen + PaddleOCR/Tesseract kommen
 * über den Lesekern (assets/lesekern-anschluss.js) — hier wird nur Tesseract geladen, der Lesekern hängt sich davor.
 * Masse: Seite für Seite, jede Leinwand sofort frei, jede gelesene Seite in IndexedDB (eigene Datenbank WorkflohPDFStapel1),
 * Abbrechen hält vor der nächsten Seite, Fortsetzen beginnt an der letzten Stelle (auch nach dem Neuladen).
 * Die Original-Datei bleibt unverändert; „Zurückholen“ an der Karte macht das Aufteilen rückgängig.
 * Workflow PDF hat keinen Kalender: erkannte Termine stehen sichtbar im Einordnen, im Ergebnis und an der Karte.
 * Pfade relativ zu dieser Datei (klon-freundlich: Familienakte, Private Akte, Workflow-PDF-Pro tragen den Ordner mit).
 */
(function () {
  'use strict';
  const EIGEN = (document.currentScript && document.currentScript.src) || new URL('assets/stapel.js', document.baseURI).href;
  const pfad = rel => new URL(rel, EIGEN).href;
  let N = null;   // Nähte aus app.js
  const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nm = s => '<span data-kein-ue>' + h(s) + '</span>';
  let _kern = null, _lesbar = null;
  const kern = () => _kern || (_kern = import(pfad('stapel/erkennung.js')));
  const lesbar = () => _lesbar || (_lesbar = import(pfad('stapel/lesbar.js')));
  const EINGANG = 'Eingang';
  const UNSICHER_UNTER = 70;   // wie die Familienakte (app/wfpdf-kern.ts)
  const QR_BREITE = 1000, OCR_BREITE = 1800, BILD_BREITE = 150;
  const deutsch = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}.${m[2]}.${m[1]}` : '–'; };

  /* ---------------- Speicher: eigene Datenbank (die App-DB WorkflohPDF1 bleibt unberührt) ---------------- */
  const DBNAME = 'WorkflohPDFStapel1';
  let _db = null;
  function db() {
    if (_db) return _db;
    _db = new Promise(ok => {
      try {
        const r = indexedDB.open(DBNAME, 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('seiten'); r.result.createObjectStore('stapel'); };
        r.onsuccess = () => ok(r.result); r.onerror = () => ok(null);
      } catch (_) { ok(null); }
    });
    return _db;
  }
  async function tx(fach, art, fn) {
    const d = await db(); if (!d) return null;
    return new Promise(ok => { try { const t = d.transaction(fach, art); const r = fn(t.objectStore(fach)); t.oncomplete = () => ok(r && 'result' in r ? r.result : null); t.onerror = () => ok(null); } catch (_) { ok(null); } });
  }
  const lies = (fach, k) => tx(fach, 'readonly', f => f.get(k));
  const schreib = (fach, k, v) => tx(fach, 'readwrite', f => f.put(v, k));
  const weg = (fach, k) => tx(fach, 'readwrite', f => f.delete(k));
  async function gemerkteSeiten(id, n) {
    const d = await db(); if (!d) return [];
    return new Promise(ok => { try { const t = d.transaction('seiten', 'readonly'), f = t.objectStore('seiten'), out = []; for (let i = 0; i < n; i++) { const r = f.get(id + '#' + i); r.onsuccess = () => { out[i] = r.result || undefined; }; } t.oncomplete = () => ok(out); t.onerror = () => ok([]); } catch (_) { ok([]); } });
  }
  const seiteMerken = (id, i, s) => schreib('seiten', id + '#' + i, s);
  const seitenVergessen = id => tx('seiten', 'readwrite', f => f.delete(IDBKeyRange.bound(id + '#', id + '#￿')));

  /* ---------------- Lesen einer Seite ---------------- */
  async function zeichnen(seite, breite, grad) {
    const v1 = seite.getViewport({ scale: 1, rotation: grad || 0 }); const vp = seite.getViewport({ scale: breite / v1.width, rotation: grad || 0 });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await seite.render({ canvasContext: x, viewport: vp }).promise;
    return c;
  }
  function grau(c) {
    const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
    const g = new Uint8Array(c.width * c.height);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    return g;
  }
  function bildchen(c) {
    const k = document.createElement('canvas'); k.width = BILD_BREITE; k.height = Math.round(c.height * BILD_BREITE / c.width);
    k.getContext('2d').drawImage(c, 0, 0, k.width, k.height);
    const url = k.toDataURL('image/jpeg', 0.7); k.width = k.height = 0; return url;
  }
  /** Zeilen der Textebene (digitale PDFs), Lage in % (oben = 0) – wie lib/stapel-kern/index.ts textZeilen. */
  async function textZeilen(seite) {
    const t = await seite.getTextContent(); const v = seite.getViewport({ scale: 1 }); const hh = v.height, b = v.width;
    const reihen = new Map();
    for (const it of t.items) {
      const s = String(it.str || '').trim(); if (!s || !it.transform) continue;
      const gr = Math.abs(it.transform[3]) || 10;
      const y = Math.round((1 - (it.transform[5] + gr * 0.8) / hh) * 200) / 2;
      const x0 = it.transform[4], x1 = x0 + (it.width != null ? it.width : s.length * gr * 0.5);
      const r = reihen.get(y); if (r) { r.teile.push(s); r.x0 = Math.min(r.x0, x0); r.x1 = Math.max(r.x1, x1); r.gr = Math.max(r.gr, gr); } else reihen.set(y, { teile: [s], x0, x1, gr });
    }
    const pz = z => Math.round(z * 100) / 100;
    return [...reihen.entries()].sort((a, c) => a[0] - c[0]).map(([y, r]) => ({ text: r.teile.join(' '), y, x: pz(r.x0 / b * 100), w: pz((r.x1 - r.x0) / b * 100), h: pz(r.gr * 1.15 / hh * 100) }));
  }
  /* Texterkennung: EIN Tesseract je Lauf. Der Lesekern (assets/lesekern-anschluss.js) putzt jede Leinwand und liest mit
     PSM 3 – bei „Genau“ über PaddleOCR. Unsichere Wörter (Sicherheit < 70) werden mit Lage im Zeilentext gemerkt. */
  let _ocr = null;
  async function ocrHolen() {
    if (_ocr) return _ocr;
    _ocr = (async () => {
      if (!window.Tesseract) await new Promise((ok, nein) => { const s = document.createElement('script'); s.src = pfad('../vendor/tesseract/tesseract.min.js'); s.onload = ok; s.onerror = () => nein(new Error('Texterkennung (Tesseract) lädt nicht')); document.head.appendChild(s); });
      return window.Tesseract.createWorker('deu', 1, { workerPath: pfad('../vendor/tesseract/worker.min.js'), corePath: pfad('../vendor/tesseract/'), langPath: pfad('../vendor/tesseract/lang'), gzip: false, cacheMethod: 'none' });
    })();
    _ocr.catch(() => { _ocr = null; });
    return _ocr;
  }
  async function ocrBeenden() { const w = _ocr; _ocr = null; if (w) { try { (await w).terminate(); } catch (_) {} } }
  async function ocrZeilen(c) {
    const w = await ocrHolen();
    const r = await w.recognize(c, {}, { blocks: true, text: false });
    const out = [], grenze = window.__unsicherUnter != null ? window.__unsicherUnter : UNSICHER_UNTER;
    for (const bl of r.data.blocks || []) for (const pa of bl.paragraphs || []) for (const li of pa.lines || []) {
      const t = String(li.text || '').replace(/\s+/g, ' ').trim();
      if (!t || li.confidence < 30 || !/[\p{L}\p{N}]/u.test(t)) continue;
      const b = li.bbox, unsicher = []; let ab = 0;
      for (const wo of li.words || []) {
        const wt = String(wo.text || '').trim(); if (!wt) continue;
        const k = t.indexOf(wt, ab); if (k < 0) continue; ab = k + wt.length;
        if ((wo.confidence != null ? wo.confidence : 100) < grenze && /[\p{L}\p{N}]/u.test(wt)) unsicher.push({ s: k, l: wt.length });
      }
      const z = { text: t, x: b.x0 / c.width * 100, y: b.y0 / c.height * 100, w: (b.x1 - b.x0) / c.width * 100, h: (b.y1 - b.y0) / c.height * 100 };
      if (li.schrift && Math.abs(li.schrift.winkel) >= 0.05) z.e = li.schrift.ecken.flatMap(e => [r2(e[0] / c.width * 100), r2(e[1] / c.height * 100)]);   // schiefe Zeile: die Ecken der Schrift
      if (unsicher.length) z.unsicher = unsicher;
      out.push(z);
    }
    return out;
  }

  class Abgebrochen extends Error { constructor(seite) { super('Lesen angehalten'); this.name = 'StapelAbgebrochen'; this.seite = seite; } }
  const sig = d => d.id + '|' + ((d.pages && d.pages.length) || 0);

  /** Liest EINEN Stapel (ein Dokument der Bibliothek) Seite für Seite; gemerkte Seiten werden übernommen (Fortsetzen). */
  async function analysieren(d, o) {
    const K = await kern();
    const bytes = await N.DB.getFile(d.id); if (!bytes) throw new Error('Datei nicht gefunden');
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
    try {
      const n = pdf.numPages, seiten = [];
      const vorher = await gemerkteSeiten(d.id, n);
      let ocr = false;
      for (let i = 1; i <= n; i++) {
        if (o.abbrechen && o.abbrechen()) throw new Abgebrochen(i);
        const alt = vorher[i - 1];
        if (alt && alt.sig === sig(d)) { seiten.push(alt); if (alt.ocr) ocr = true; if (o.fortschritt) o.fortschritt(i, n, true); continue; }
        if (o.fortschritt) o.fortschritt(i, n, false);
        const s = await pdf.getPage(i); const c = await zeichnen(s, QR_BREITE); const g = grau(c);
        const qr = K.trennblattImBild(g, c.width, c.height);
        const seite = { sig: sig(d), bild: bildchen(c), trennblatt: qr.gefunden, leer: K.leerSeite(g, c.width, c.height), zeilen: null, qr: qr.treffer, dunkel: K.dunkelAnteil(g, c.width, c.height), abdruck: K.seitenAbdruck(g, c.width, c.height), verhaeltnis: c.height / c.width };
        c.width = c.height = 0;
        const text = await textZeilen(s).catch(() => []);
        if (text.map(z => z.text).join(' ').length > 40) seite.zeilen = text;
        else if (!seite.leer && !seite.trennblatt) {
          if (o.abbrechen && o.abbrechen()) throw new Abgebrochen(i);
          const gross = await zeichnen(s, OCR_BREITE);
          try { seite.zeilen = await ocrZeilen(gross); seite.ocr = true; ocr = true; } catch (_) { seite.zeilen = text.length ? text : null; }
          gross.width = gross.height = 0;
          if (seite.zeilen && K.istTrennblattText(seite.zeilen.map(z => z.text).join(' '))) seite.trennblatt = true;
        } else if (text.length) seite.zeilen = text;
        try { s.cleanup(); } catch (_) {}
        seiten.push(seite);
        await seiteMerken(d.id, i - 1, seite);
      }
      const v = K.schnitteVorschlagen(seiten);
      const wv = K.wegVorschlagen(seiten, v);
      const gelesen = ocr ? 'ocr' : seiten.some(x => x.trennblatt) && !seiten.some(x => x.zeilen && x.zeilen.length) ? 'nur-trennblatt' : 'text';
      return { id: d.id, sig: sig(d), name: d.name, n, seiten, schnitte: [...v.schnitte.entries()], gruende: [...v.gruende.entries()], mitTrennblatt: v.mitTrennblatt,
        weg: [...wv.weg.entries()], beilage: wv.beilage, gelesen };
    } finally { try { await pdf.destroy(); } catch (_) {} }
  }

  /* ---------------- Vorschläge je Brief: Titel, Datum, Absender, Ort (Ordner), Termine ---------------- */
  const MONATE = { januar: 1, februar: 2, 'märz': 3, maerz: 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };
  const FRIST = /\b(bis\s+(zum|spätestens)?|spätestens|frist|fristgerecht|termin|fällig|zahlbar|einzureichen|vorzulegen|zurückzusenden|widerspruch|einspruch|erscheinen|vorstellen|ablauf|gültig bis|läuft .* ab)\b/i;
  const DATUM_G = /\b(\d{1,2})\.\s?(\d{1,2})\.\s?((?:19|20)?\d{2})\b|\b(\d{1,2})\.\s?(Januar|Februar|März|Maerz|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\s+((?:19|20)\d{2})\b/gi;
  const iso = (j, m, t) => { j = Number(j); if (j < 100) j += 2000; const d = new Date(Date.UTC(j, m - 1, t)); return d.getUTCMonth() === m - 1 && d.getUTCDate() === Number(t) ? `${j}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}` : null; };
  /** Termine aus dem Text eines Briefs: ein Datum in einer Zeile mit Frist-/Termin-Wort; nie vor dem Briefdatum. */
  function termineFinden(zeilen, briefDatum) {
    const aus = [], gesehen = new Set();
    for (const z of zeilen) {
      if (!FRIST.test(z)) continue;
      for (const m of z.matchAll(DATUM_G)) {
        const d = m[1] ? iso(m[3], Number(m[2]), Number(m[1])) : iso(m[6], MONATE[m[5].toLowerCase()], Number(m[4]));
        if (!d || gesehen.has(d) || (briefDatum && d <= briefDatum)) continue;
        gesehen.add(d);
        const art = /zahlbar|fällig|betrag|überweis/i.test(z) ? 'Zahlung' : /termin|erscheinen|vorstellen|uhr/i.test(z) ? 'Termin' : 'Frist';
        aus.push({ datum: d, titel: art, zitat: z.trim().slice(0, 160), stand: 'erkannt' });
      }
    }
    return aus.sort((a, b) => a.datum.localeCompare(b.datum)).slice(0, 6);
  }
  const teilZeilen = (a, seiten) => seiten.flatMap(i => ((a.seiten[i] && a.seiten[i].zeilen) || []).map(z => z.text));
  function briefVorschlag(a, seiten) {
    const zeilen = teilZeilen(a, seiten);
    let k = null; try { k = window.WFP && WFP.Briefkopf ? WFP.Briefkopf.lesen(zeilen.slice(0, 400)) : null; } catch (_) { k = null; }
    const datum = k && k.datum ? k.datum.wert : null, absender = k && k.absender ? k.absender.wert : '';
    const betreff = k && k.betreff ? k.betreff.wert : '';
    const thema = k && k.thema ? k.thema.wert : '';
    const titel = (betreff || (absender ? 'Brief von ' + absender : a.name.replace(/\.pdf$/i, '') + (seiten[0] ? ' S. ' + (seiten[0] + 1) : ''))).slice(0, 120);
    return { titel, datum, absender, thema, ordner: thema || EINGANG, termine: termineFinden(zeilen, datum), briefkopf: k };
  }

  /* ---------------- Hintergrund: alles bis zu den Vorschlägen, ohne offenes Fenster ---------------- */
  const LAUF = { an: false, ids: [], i: 0, seite: 0, n: 0, stopp: false, text: '', fehler: '', briefe: 0, fertig: 0, angehalten: null, gelesen: 0, uebernommen: 0 };
  const HOERER = new Set();
  const melden = () => { HOERER.forEach(f => { try { f(); } catch (_) {} }); leiste(); };
  const ANALYSEN = new Map();   // id → Analyse (in dieser Sitzung)
  async function analyseHolen(id) {
    if (ANALYSEN.has(id)) return ANALYSEN.get(id);
    const st = await lies('stapel', id); if (!st || !st.fertig) return null;
    const d = N.S.docs.find(x => x.id === id); if (!d || st.sig !== sig(d)) return null;
    const seiten = await gemerkteSeiten(id, st.n); if (seiten.length < st.n || seiten.some(x => !x)) return null;
    const a = Object.assign({}, st.analyse, { seiten }); ANALYSEN.set(id, a); return a;
  }
  /** Stapel, die in Frage kommen: PDFs der Bibliothek, nicht selbst ein Teil, nicht schon aufgeteilt, keine Übersetzung. */
  const kandidat = d => d && !d.stapelVon && !d.stapelGeprueft && !(d.stapel && d.stapel.vollstaendig) && !d.uebersetzung && !d.teilVon && (d.pages || []).length > 0;
  async function vorbereitet(id) { const st = await lies('stapel', id); return !!(st && st.fertig); }
  /** Startet das Lesen (oder hängt an einen laufenden Lauf an). Nichts wird geschnitten oder abgelegt. */
  async function starten(ids) {
    const offen = [];
    for (const id of ids) if (!LAUF.ids.includes(id) && !(await vorbereitet(id))) offen.push(id);
    if (!offen.length) { melden(); return 0; }
    LAUF.ids.push(...offen); LAUF.angehalten = null; LAUF.fehler = '';
    await schreib('stapel', '__lauf', { ids: LAUF.ids.slice(LAUF.i) });
    if (!LAUF.an) lauf();
    melden();
    return offen.length;
  }
  async function lauf() {
    LAUF.an = true; LAUF.stopp = false; melden();
    try {
      while (LAUF.i < LAUF.ids.length) {
        const id = LAUF.ids[LAUF.i];
        const d = N.S.docs.find(x => x.id === id) || await N.DB.get('docs', id);
        if (!d) { LAUF.i++; continue; }
        LAUF.text = d.name;
        try {
          const a = await analysieren(d, { abbrechen: () => LAUF.stopp, fortschritt: (s, n, alt) => { LAUF.seite = s; LAUF.n = n; if (alt) LAUF.uebernommen++; else LAUF.gelesen++; melden(); } });
          ANALYSEN.set(id, a);
          const st = { id, sig: a.sig, n: a.n, fertig: true, am: new Date().toISOString(), analyse: Object.assign({}, a, { seiten: undefined }) };
          await schreib('stapel', id, st);
          const K = await kern();
          LAUF.briefe += K.teileAusSchnitten(a.n, a.schnitte.map(x => x[0]), a.weg.map(x => x[0])).length;
          LAUF.fertig++;
        } catch (e) {
          if (e && e.name === 'StapelAbgebrochen') { LAUF.angehalten = { datei: LAUF.i + 1, dateien: LAUF.ids.length, seite: e.seite }; break; }
          LAUF.fehler = '„' + d.name + '“: ' + ((e && e.message) || 'nicht lesbar');
        }
        LAUF.i++;
        await schreib('stapel', '__lauf', { ids: LAUF.ids.slice(LAUF.i) });
      }
    } finally {
      await ocrBeenden();
      LAUF.an = false; _bereitAm = 0;
      const fertig = !LAUF.angehalten;
      if (fertig) { LAUF.ids = []; LAUF.i = 0; await weg('stapel', '__lauf'); }
      melden();
      if (fertig) {
        const n = await bereiteBriefe();
        window.__wfpdfStapelBereit = { briefe: n, fehler: LAUF.fehler };
        if (n) N.toast(n + (n === 1 ? ' Brief bereit zum Prüfen' : ' Briefe bereit zum Prüfen'), { text: 'Prüfen', tun: () => oeffnen(true) });
      }
    }
  }
  function abbrechen() { if (LAUF.an) { LAUF.stopp = true; melden(); } }
  async function fortsetzen() {
    const l = await lies('stapel', '__lauf'); const ids = (l && l.ids) || LAUF.ids.slice(LAUF.i);
    LAUF.ids = []; LAUF.i = 0; LAUF.angehalten = null;
    return starten(ids.filter(id => N.S.docs.some(d => d.id === id)));
  }
  /** Briefe, die vorbereitet sind und noch geprüft werden müssen. */
  async function bereiteStapel() {
    const out = [];
    for (const d of N.S.docs) { if (!kandidat(d)) continue; const st = await lies('stapel', d.id); if (st && st.fertig && st.sig === sig(d)) out.push({ d, st }); }
    return out.sort((x, y) => x.d.name.localeCompare(y.d.name, 'de', { numeric: true }));   // feste Reihenfolge: nach Namen
  }
  async function bereiteBriefe() {
    const K = await kern(); let n = 0;
    for (const { st } of await bereiteStapel()) { const a = st.analyse; n += K.teileAusSchnitten(a.n, a.schnitte.map(x => x[0]), a.weg.map(x => x[0])).length - Object.keys(st.abgelegt || {}).length; }
    return Math.max(0, n);
  }

  /* ---------------- Leiste in der Bibliothek ---------------- */
  let _bereitZahl = 0, _bereitLaeuft = false, _angehaltenGemerkt = null, _bereitAm = 0;
  function leiste() {
    const l = document.getElementById('stapelLeiste'); if (!l || !N) return;
    // „bereit“ neu zählen höchstens alle 1,5 s (beim Lesen meldet jede Seite)
    if (!_bereitLaeuft && Date.now() - _bereitAm > 1500) { _bereitLaeuft = true; _bereitAm = Date.now(); Promise.all([bereiteBriefe(), lies('stapel', '__lauf')]).then(([n, la]) => { _bereitLaeuft = false; const g = (!LAUF.an && la && la.ids && la.ids.length) ? la.ids.length : null; if (n !== _bereitZahl || g !== _angehaltenGemerkt) { _bereitZahl = n; _angehaltenGemerkt = g; leiste(); } }).catch(() => { _bereitLaeuft = false; }); }
    let html = '';
    if (LAUF.an) {
      html = `<div class="stapel-lauf" role="status" data-stapel-lauf><span class="pruef-dreh" aria-hidden="true"></span><span data-stapel-stand>${LAUF.stopp ? 'Hält nach dieser Seite an …' : `Seite ${LAUF.seite} von ${LAUF.n}, Datei ${Math.min(LAUF.i + 1, LAUF.ids.length)} von ${LAUF.ids.length}`}</span> <span class="hinweis" data-kein-ue>${h(LAUF.text)}</span></div>`
        + `<progress max="${Math.max(1, LAUF.n)}" value="${LAUF.seite}" data-stapel-balken></progress>`
        + (LAUF.stopp ? '' : '<button class="knopf klein" type="button" data-stapel-abbrechen>■ Abbrechen</button>');
    } else {
      html = '<button class="knopf klein" type="button" data-stapel-oeffnen>✂️ Stapel prüfen</button>';
      if (_bereitZahl) html += ` <button class="knopf klein rot" type="button" data-stapel-pruefen>${_bereitZahl} ${_bereitZahl === 1 ? 'Brief' : 'Briefe'} bereit zum Prüfen</button>`;
      if (LAUF.angehalten || _angehaltenGemerkt) html += ` <span class="hinweis" data-stapel-angehalten>Angehalten${LAUF.angehalten ? ` bei Datei ${LAUF.angehalten.datei} von ${LAUF.angehalten.dateien}` : ''} – gelesene Seiten sind gemerkt.</span> <button class="knopf klein" type="button" data-stapel-fortsetzen>▶ Fortsetzen</button>`;
      if (LAUF.fehler) html += ` <span class="hinweis warn" data-stapel-fehler>${h(LAUF.fehler)}</span>`;
    }
    if (l._html !== html) { l._html = html; l.innerHTML = html; }
    l.hidden = false;
    const q = s => l.querySelector(s);
    if (q('[data-stapel-abbrechen]')) q('[data-stapel-abbrechen]').onclick = abbrechen;
    if (q('[data-stapel-oeffnen]')) q('[data-stapel-oeffnen]').onclick = () => oeffnen(false);
    if (q('[data-stapel-pruefen]')) q('[data-stapel-pruefen]').onclick = () => oeffnen(true);
    if (q('[data-stapel-fortsetzen]')) q('[data-stapel-fortsetzen]').onclick = () => fortsetzen();
  }
  /** Tipp auf den Ordner „Eingang“: seine PDFs werden im Hintergrund vorbereitet (einmal; keine Daueraufsicht). */
  async function ordnerGeoeffnet(folderId) {
    if (!N) return;
    const o = N.S.ordner.find(x => x.id === folderId); if (!o || o.name !== EINGANG) return;
    const ids = N.S.docs.filter(d => d.folderId === folderId && kandidat(d)).map(d => d.id);
    const n = await starten(ids);
    if (n) N.toast(`${EINGANG}: ${n} ${n === 1 ? 'PDF wird' : 'PDFs werden'} im Hintergrund vorbereitet – du kannst weiterarbeiten.`);
  }
  /** Karten: „aufgeteilt · Zurückholen“ und erkannte Termine. */
  function karten(g) {
    if (!N) return;
    const els = [...g.querySelectorAll('.dok')], ids = new Set(els.map(el => el.dataset.id)), docs = new Map(); for (const x of N.S.docs) if (ids.has(x.id)) docs.set(x.id, x);   // die Liste einmal, nicht je Karte
    els.forEach(el => {
      const d = docs.get(el.dataset.id); if (!d || el.querySelector('[data-stapel-karte]')) return;
      let html = '';
      if (d.stapel && d.stapel.teile) html += `<div class="stapel-karte-zeile" data-stapel-karte="aufgeteilt">✂️ In ${d.stapel.teile.length} ${d.stapel.teile.length === 1 ? 'Brief' : 'Briefe'} aufgeteilt · <button class="knopf klein" type="button" data-stapel-zurueck>↩ Zurückholen</button></div>`;
      if (d.termine && d.termine.length) html += `<div class="stapel-karte-zeile" data-stapel-karte="termine">📅 ${d.termine.map(t => h(t.titel) + ' ' + deutsch(t.datum)).join(' · ')}</div>`;
      if (!html) return;
      const ort = el.querySelector('.dok-akt') || el.lastElementChild; const box = document.createElement('div'); box.innerHTML = html;
      while (box.firstChild) el.insertBefore(box.firstChild, ort);
      const z = el.querySelector('[data-stapel-zurueck]'); if (z) z.onclick = e => { e.stopPropagation(); zurueckholen(d.id); };
    });
  }
  /** „Zurückholen“: die abgelegten Briefe eines Stapels löschen, das Original gilt wieder als nicht aufgeteilt. */
  async function zurueckholen(id) {
    const d = N.S.docs.find(x => x.id === id); if (!d || !d.stapel) return;
    const teile = (d.stapel.teile || []).filter(t => N.S.docs.some(x => x.id === t));
    if (!await N.frage('Aufteilen zurückholen?', `<p>Die ${teile.length} ${teile.length === 1 ? 'Brief-Datei' : 'Brief-Dateien'} aus „${nm(d.name)}“ werden gelöscht. Das Original bleibt, wie es ist, und kann neu geprüft werden.</p>`, 'Zurückholen')) return;
    for (const t of teile) { await N.DB.del('docs', t); await N.DB.del('files', t); }
    await WFP.dokSetzen(N.S, N.DB, id, x => { delete x.stapel; });
    const st = await lies('stapel', id); if (st) { st.abgelegt = {}; await schreib('stapel', id, st); }
    ANALYSEN.delete(id);
    window.__wfpdfStapelZurueck = { id, geloescht: teile.length };
    _bereitAm = 0; N.toast('↩ Zurückgeholt – ' + teile.length + (teile.length === 1 ? ' Brief gelöscht' : ' Briefe gelöscht')); await N.ladeBibliothek();
  }

  /* ---------------- Zerlegen (pdf-lib) und lesbare Kopie ---------------- */
  async function zerlegen(bytes, seiten, drehung) {
    const P = window.PDFLib.PDFDocument; const quelle = await P.load(bytes, { ignoreEncryption: true });
    const ziel = await P.create(); ziel.setProducer('Workfloh PDF'); ziel.setCreator('Workfloh PDF · Stapel getrennt');
    const kopien = await ziel.copyPages(quelle, seiten);
    kopien.forEach((s, j) => { const g = (((drehung || {})[seiten[j]] || 0) % 360 + 360) % 360; if (g) s.setRotation(window.PDFLib.degrees((s.getRotation().angle + g) % 360)); ziel.addPage(s); });
    return ziel.save();
  }
  const KOPIE_KEY = 'wfpdf_lesbare_kopie_v1';
  const KOPIE_HINWEIS = 'Diese Kopien sind gewöhnliche PDF-Dateien. Jeder mit Zugriff auf den Ordner kann sie lesen. Wähle nur eigenen Speicher (z. B. SD-Karte, SSD, USB-Stick), keine fremde Cloud.';
  function kopieWahl() { try { return Object.assign({ an: false, uhrzeit: false, ordner: null }, JSON.parse(localStorage.getItem(KOPIE_KEY) || '{}')); } catch (_) { return { an: false, uhrzeit: false, ordner: null }; } }
  function kopieWahlSetzen(w) { try { localStorage.setItem(KOPIE_KEY, JSON.stringify(w)); } catch (_) {} }
  let _ordnerHandle = null;
  async function kopieOrdnerWaehlen() {
    if (!window.showDirectoryPicker) return null;
    const hnd = await window.showDirectoryPicker({ id: 'wfpdf-lesbare-kopie', mode: 'readwrite' });
    _ordnerHandle = hnd; await schreib('stapel', '__kopieOrdner', hnd).catch(() => {});
    const w = Object.assign(kopieWahl(), { ordner: hnd.name }); kopieWahlSetzen(w); return w;
  }
  async function kopieOrdnerOeffnen() {
    let hnd = _ordnerHandle || await lies('stapel', '__kopieOrdner'); if (!hnd) return null;
    try { if (hnd.queryPermission && await hnd.queryPermission({ mode: 'readwrite' }) !== 'granted' && await hnd.requestPermission({ mode: 'readwrite' }) !== 'granted') return null; } catch (_) { return null; }
    _ordnerHandle = hnd; return hnd;
  }
  /** Je Brief eine normale, durchsuchbare PDF (Name aus der Einordnung, Metadaten, unsichtbare Textschicht aus der Erkennung). */
  async function kopienSchreiben(briefe) {
    const L = await lesbar(); const namen = [], fehler = [], dateien = [];
    const ordner = window.showDirectoryPicker ? await kopieOrdnerOeffnen() : null;
    const belegt = new Set();
    if (ordner) { try { for await (const [name] of ordner.entries()) belegt.add(name); } catch (_) {} }
    for (const b of briefe) {
      try {
        let bytes = await L.lesbareKopie(b.bytes, b.angaben, b.zeilen, window.PDFLib);
        const p = await window.PDFLib.PDFDocument.load(bytes); p.setProducer('Workfloh PDF'); p.setCreator('Workfloh PDF · lesbare Kopie'); bytes = await p.save({ useObjectStreams: false });
        // Die Kopie ist zum Weitergeben da: lässt sie sich nicht aufräumen, wird sie nicht geschrieben
        if (WFP.PdfRein && (b.rest || WFP.PdfRein.grundVon(b.bytes) || WFP.PdfRein.grundVon(bytes))) throw new Error('sie ließ sich nicht aufräumen, gelöschte Seiten könnten noch darin stecken – nicht geschrieben');
        const name = L.eindeutigerName(b.name, belegt); belegt.add(name);
        if (ordner) { const fh = await ordner.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(bytes); await w.close(); }
        dateien.push({ name, bytes }); namen.push(name);
      } catch (e) { fehler.push('Lesbare Kopie „' + b.name + '“: ' + ((e && e.message) || 'nicht gespeichert')); }
    }
    // Ohne Ordnerwahl (Android-Chrome kann keinen Ordner wählen): alle Kopien als EINE ZIP-Datei herunterladen
    if (!ordner && dateien.length && window.WFP && WFP.Zip) N.laden('Lesbare-Kopien.zip', WFP.Zip.zip(dateien), 'application/zip');
    window.__wfpdfKopien = dateien;   // für die Probe
    return { ordner: ordner ? ordner.name : 'Lesbare-Kopien.zip', namen, fehler };
  }

  /* ---------------- Das Fenster „Stapel prüfen“ ---------------- */
  const SCHRITTE = ['Wählen', 'Trennen', 'Einordnen', 'Ablegen'];
  const HILFE = 'Stapel prüfen: 1 Wählen – ein PDF vom Scanner (auch mehrere) oder einen ganzen Ordner; sie kommen in den Ordner „Eingang“. Lesen, Seiten putzen, Texterkennung, Trennen und Vorschläge laufen danach von selbst im Hintergrund, Seite für Seite – du kannst weiterarbeiten. Ist alles bereit, kommt die Meldung „n Briefe bereit zum Prüfen“. 2 Trennen – mit Trennblatt sicher (durchgezogene Linie), sonst Vorschlag (gestrichelt, bitte prüfen); ein Tipp zwischen zwei Seiten setzt oder entfernt einen Schnitt. Seiten weglassen mit dem Mülleimer, Rückgängig daneben. Gelb markierte Wörter hat die Texterkennung nicht sicher gelesen: tippen, ändern und ✓. 3 Einordnen – je Brief Titel, Ordner, Datum, Absender und erkannte Termine; „Stimmt“ je Brief. 4 Ablegen – nur bestätigte Briefe kommen in die Bibliothek. Die Original-Datei bleibt unverändert; „Zurückholen“ an ihrer Karte macht das Aufteilen rückgängig. Nichts geht ins Netz.';

  async function oeffnen(zumPruefen) {
    if (!N) return;
    const K = await kern();
    const Z = { schritt: 0, plaene: [], k: 0, karten: [], ergebnis: null, arbeit: '', zu: null, box: null };
    if (zumPruefen) { const b = await bereiteStapel(); if (b.length) { Z.plaene = await plaeneBauen(b.map(x => x.d.id)); Z.schritt = Z.plaene.length ? 1 : 0; } }
    const hoer = () => { if (Z.schritt === 0 && Z.box && document.body.contains(Z.box)) malen(Z, K); };
    N.dialog('<div class="stapel-dlg" data-stapel-pruefen></div>', (box, zu) => { Z.box = box.querySelector('.stapel-dlg'); Z.zu = () => { HOERER.delete(hoer); leserZu(Z); zu(); }; malen(Z, K); });
    HOERER.add(hoer);
  }
  async function plaeneBauen(ids) {
    const out = [];
    for (const id of ids) {
      const d = N.S.docs.find(x => x.id === id); const a = await analyseHolen(id); if (!d || !a) continue;
      const st = await lies('stapel', id);
      out.push({ d, a, schnitte: new Map(a.schnitte), weg: new Map(a.weg), drehung: {}, abgelegt: (st && st.abgelegt) || {} });
    }
    return out;
  }
  function kopf(Z) {
    return `<div class="stapel-kopf"><h2>Stapel prüfen <button class="knopf klein" type="button" data-stapel-hilfe title="Stapel prüfen erklären" aria-label="Stapel prüfen erklären">ℹ️</button></h2><button class="knopf klein" type="button" data-stapel-zu aria-label="Fenster schließen">✕</button></div>`
      + `<p class="hinweis stapel-hilfe" data-stapel-hilfetext hidden>${h(HILFE)}</p>`
      + `<ol class="stapel-schritte">${SCHRITTE.map((s, i) => `<li class="${i === Z.schritt ? 'jetzt' : i < Z.schritt ? 'fertig' : ''}"${i === Z.schritt ? ' aria-current="step"' : ''}><b>${i < Z.schritt ? '✓' : i + 1}</b> ${s}</li>`).join('')}</ol>`;
  }
  function malen(Z, K) {
    const b = Z.box; if (!b) return;
    if (Z.schritt !== 1) leserZu(Z);
    if (Z.schritt === 0) return schrittWaehlen(Z, K);
    if (Z.schritt === 1) return schrittTrennen(Z, K);
    if (Z.schritt === 2) return schrittEinordnen(Z, K);
    return schrittAblegen(Z, K);
  }
  function kopfBinden(Z) {
    const b = Z.box;
    b.querySelector('[data-stapel-zu]').onclick = () => { if (!Z.arbeit) Z.zu(); };
    b.querySelector('[data-stapel-hilfe]').onclick = () => { const t = b.querySelector('[data-stapel-hilfetext]'); t.hidden = !t.hidden; };
  }

  // ----- 1 Wählen
  async function schrittWaehlen(Z, K) {
    const b = Z.box;
    const eing = N.S.ordner.find(o => o.name === EINGANG);
    const liste = N.S.docs.filter(kandidat).filter(d => eing ? d.folderId === eing.id : false);
    const status = {};
    for (const d of liste) status[d.id] = LAUF.ids.slice(LAUF.i).includes(d.id) ? 'liest' : (await vorbereitet(d.id)) ? 'bereit' : 'offen';
    const bereit = (await bereiteStapel()).length;
    if (Z.schritt !== 0 || !document.body.contains(b)) return;
    b.innerHTML = kopf(Z) + `<section data-stapel-schritt="waehlen">
      <input type="file" accept="application/pdf,.pdf" multiple hidden data-stapel-datei>
      <input type="file" webkitdirectory multiple hidden data-stapel-ordner>
      <div class="zeile stapel-wahl">
        <button class="knopf" type="button" data-stapel-pdf-waehlen>📄 PDF wählen …</button>
        <button class="knopf" type="button" data-stapel-ordner-waehlen>📂 Ordner wählen …</button>
        <button class="knopf" type="button" data-trennblatt-drucken>🖨 Trennblatt drucken</button>
      </div>
      <p class="hinweis">Gewählte PDFs kommen in den Ordner „${EINGANG}“ und werden gleich im Hintergrund vorbereitet – du kannst weiterarbeiten.</p>
      ${LAUF.an ? `<p class="stapel-stand" role="status" data-stapel-im-hintergrund><span class="pruef-dreh" aria-hidden="true"></span> Im Hintergrund: Seite ${LAUF.seite} von ${LAUF.n}, Datei ${Math.min(LAUF.i + 1, LAUF.ids.length)} von ${LAUF.ids.length} – die Meldung kommt, wenn alles bereit ist.</p>` : ''}
      ${liste.length ? `<h3 class="stapel-zwischen">Im Ordner „${EINGANG}“</h3><ul class="stapel-liste">${liste.map(d => `<li><label><input type="checkbox" data-stapel-eingang="${d.id}"${status[d.id] === 'offen' ? ' checked' : ' disabled'}> ${nm(d.name)} <span class="hinweis" data-stapel-status="${status[d.id]}">${status[d.id] === 'bereit' ? '· bereit' : status[d.id] === 'liest' ? '· wird gelesen' : '· noch nicht gelesen'}</span></label></li>`).join('')}</ul>` : ''}
      <div class="zeile">
        <button class="knopf" type="button" data-stapel-hintergrund${liste.some(d => status[d.id] === 'offen') ? '' : ' disabled'}>Im Hintergrund vorbereiten</button>
        <button class="knopf rot" type="button" data-stapel-weiter${bereit ? '' : ' disabled'}>Prüfen (${bereit}) ▶</button>
      </div></section>`;
    kopfBinden(Z);
    const q = s => b.querySelector(s);
    const rein = async files => {
      const pdfs = Array.from(files || []).filter(f => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
      if (!pdfs.length) { N.toast('Keine PDF-Datei gefunden.'); return; }
      const neu = await N.importDateien(pdfs, EINGANG, { still: true });
      const n = await starten((neu || []).filter(kandidat).map(d => d.id));
      N.toast(`${n} ${n === 1 ? 'PDF wird' : 'PDFs werden'} im Hintergrund vorbereitet – du kannst weiterarbeiten.`);
      Z.zu();
    };
    q('[data-stapel-datei]').onchange = e => { const f = Array.from(e.target.files || []); e.target.value = ''; rein(f); };
    q('[data-stapel-ordner]').onchange = e => { const f = Array.from(e.target.files || []); e.target.value = ''; rein(f); };
    q('[data-stapel-pdf-waehlen]').onclick = () => q('[data-stapel-datei]').click();
    q('[data-stapel-ordner-waehlen]').onclick = () => q('[data-stapel-ordner]').click();
    q('[data-trennblatt-drucken]').onclick = () => trennblattDrucken();
    q('[data-stapel-hintergrund]').onclick = async () => { const ids = [...b.querySelectorAll('[data-stapel-eingang]:checked')].map(x => x.dataset.stapelEingang); const n = await starten(ids); N.toast(`${n} ${n === 1 ? 'PDF wird' : 'PDFs werden'} im Hintergrund vorbereitet – du kannst weiterarbeiten.`); Z.zu(); };
    q('[data-stapel-weiter]').onclick = async () => { const bs = await bereiteStapel(); Z.plaene = await plaeneBauen(bs.map(x => x.d.id)); if (!Z.plaene.length) return; Z.k = 0; Z.schritt = 1; malen(Z, K); };
  }
  async function trennblattDrucken() {
    const bytes = new Uint8Array(await (await fetch(pfad('stapel/trennblatt.pdf'))).arrayBuffer());
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const w = window.open(url, '_blank'); if (!w) N.laden('Trennblatt-Workflow-PDF.pdf', bytes, 'application/pdf');
    window.__wfpdfTrennblatt = { bytes: bytes.length };
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  }

  // ----- 2 Trennen: Scrollband wie ein PDF-Leser
  const teileVon = (K, p) => K.teileAusSchnitten(p.a.n, [...p.schnitte.keys()], [...p.weg.keys()]);
  function leserZu(Z) { if (Z.io) { Z.io.disconnect(); Z.io = null; } if (Z.pdf) { const p = Z.pdf; Z.pdf = null; p.then(x => x.destroy()).catch(() => {}); } Z.pdfId = null; }
  function gedreht(r, grad) { const d = ((grad % 360) + 360) % 360; if (d === 90) return { x: 100 - r.y - r.h, y: r.x, w: r.h, h: r.w }; if (d === 180) return { x: 100 - r.x - r.w, y: 100 - r.y - r.h, w: r.w, h: r.h }; if (d === 270) return { x: r.y, y: 100 - r.x - r.w, w: r.h, h: r.w }; return r; }
  // Schiefe Zeile: der Ausschnitt entlang der Schrift; lageCss legt ihn gedreht auf das Seitenbild
  const drehPunkt = (p, d) => d === 90 ? [100 - p[1], p[0]] : d === 180 ? [100 - p[0], 100 - p[1]] : d === 270 ? [p[1], 100 - p[0]] : p;
  function lageCss(z, s, l, grad, verh) {
    const r = gedreht(rahmen(z, s, l), grad); if (!z.e) return `left:${r.x}%;top:${r.y}%;width:${r.w}%;height:${r.h}%`;
    const n = Math.max(1, z.text.length), e = z.e, auf = (a, b, k) => [e[a] + (e[b] - e[a]) * k, e[a + 1] + (e[b + 1] - e[a + 1]) * k], d = ((grad % 360) + 360) % 360, v = verh || 1.414;
    const g = window.WFP.Suche.lageSchief([auf(0, 2, s / n), auf(0, 2, (s + l) / n), auf(6, 4, (s + l) / n), auf(6, 4, s / n)].flatMap(p => drehPunkt(p, d)), d % 180 ? 1 / v : v);
    return `left:${r2(g.x)}%;top:${r2(g.y)}%;width:${r2(g.w)}%;height:${r2(g.h)}%;transform:rotate(${r2(g.winkel)}deg)`;
  }
  // Für die lesbare Kopie (sie setzt den Text waagerecht): die wahre Höhe der Schrift, in der Mitte der schiefen Zeile
  const geradeZeile = z => { if (!z.e) return z; const h = (z.e[7] - z.e[1] + z.e[5] - z.e[3]) / 2, m = (z.e[1] + z.e[3] + z.e[5] + z.e[7]) / 4; return Object.assign({}, z, { y: m - h / 2, h }); };
  function rahmen(z, s, l) { const x = z.x != null ? z.x : 4, w = z.w != null ? z.w : 92, hh = z.h != null ? z.h : 2.4, n = Math.max(1, z.text.length); return { x: x + w * s / n, y: z.y, w: Math.max(1.2, w * l / n), h: hh }; }
  const unsichereWoerter = a => a.seiten.flatMap((x, seite) => (x.zeilen || []).flatMap((z, zeile) => (z.unsicher || []).map(u => ({ seite, zeile, s: u.s, l: u.l }))));
  function schrittTrennen(Z, K) {
    const b = Z.box, p = Z.plaene[Z.k]; if (!p) { Z.schritt = 0; return malen(Z, K); }
    const a = p.a, n = a.n;
    b.innerHTML = kopf(Z) + `<section data-stapel-schritt="trennen">
      <p class="hinweis">${Z.plaene.length > 1 ? `Stapel ${Z.k + 1} von ${Z.plaene.length}: ` : ''}${nm(p.d.name)}</p>
      <p class="stapel-art" data-stapel-art data-stapel-briefe></p>
      <div class="pl-kopf" role="toolbar" aria-label="Seiten">
        <input type="search" placeholder="Suchen" aria-label="Wort suchen" data-leser-suche><button class="knopf klein" type="button" data-leser-treffer hidden></button>
        <label class="pl-seitenfeld">Seite <input inputmode="numeric" size="3" data-leser-seite value="1"> von ${n}</label>
        <select data-leser-marke aria-label="Springen zu"></select>
        <button class="knopf klein" type="button" data-leser-kleiner aria-label="Kleiner">−</button><button class="knopf klein" type="button" data-leser-groesser aria-label="Größer">+</button>
      </div>
      <div class="pl-zusatz" data-stapel-leser-kopf></div>
      <div class="pl-zusatz pl-pruefen" data-leser-unsicher-zeile hidden></div>
      <div class="pl-band" data-leser-band>${a.seiten.map((s, i) => `<div class="pl-platz"><div data-vor="${i}"></div><section class="pl-seite" data-leser-seite-nr="${i}" style="aspect-ratio:${1 / (s.verhaeltnis || 1.414)}"><img class="pl-vorbild" src="${s.bild}" alt=""><canvas aria-hidden="true"></canvas><div class="pl-lagen" data-lagen="${i}"></div><span class="pl-nr" aria-hidden="true">${i + 1}</span><div class="pl-knoepfe" data-knoepfe="${i}"></div></section></div>`).join('')}</div>
      <p class="stapel-stand" role="status" data-stapel-arbeit hidden></p>
      <div class="zeile stapel-knoepfe">
        <button class="knopf" type="button" data-stapel-zurueck-schritt>◀ Zurück</button>
        ${Z.plaene.length - Z.k > 1 ? `<button class="knopf" type="button" data-stapel-rest>Alle übrigen übernehmen (${Z.plaene.length - Z.k - 1})</button>` : ''}
        <button class="knopf rot" type="button" data-stapel-weiter>${Z.k + 1 < Z.plaene.length ? 'Trennung stimmt – nächster Stapel' : 'Trennung stimmt – weiter zum Einordnen'} ▶</button>
      </div></section>`;
    kopfBinden(Z);
    const q = s => b.querySelector(s), band = q('[data-leser-band]');
    let zoom = 1, wort = '', aktiv = 0, offen = null, jetzt = 0;
    const seitenEl = [...b.querySelectorAll('.pl-seite')];
    const breite = () => Math.min(900, band.clientWidth - 16) * zoom;
    const groesseSetzen = () => seitenEl.forEach(el => { el.style.width = Math.round(breite()) + 'px'; });
    // Zeichnen nur nahe der Sicht (flüssig bei 100+ Seiten)
    if (Z.pdfId !== p.d.id) { leserZu(Z); Z.pdfId = p.d.id; Z.pdf = N.DB.getFile(p.d.id).then(by => pdfjsLib.getDocument({ data: by.slice(0) }).promise); }
    const gezeichnet = new Map();
    const zeichne = async i => {
      const el = seitenEl[i], c = el.querySelector('canvas'), grad = p.drehung[i] || 0, bp = Math.min(1600, Math.round(breite() * Math.min(2, window.devicePixelRatio || 1)));
      if (gezeichnet.get(i) === bp + '|' + grad) return; gezeichnet.set(i, bp + '|' + grad);
      try { const pdf = await Z.pdf; const s = await pdf.getPage(i + 1); const neu = await zeichnen(s, bp, grad); c.width = neu.width; c.height = neu.height; c.getContext('2d').drawImage(neu, 0, 0); neu.width = neu.height = 0; c.classList.add('fertig'); } catch (_) { gezeichnet.delete(i); }
    };
    Z.io = new IntersectionObserver(es => { for (const e of es) { const i = +e.target.dataset.leserSeiteNr; if (e.isIntersecting) zeichne(i); else { const c = e.target.querySelector('canvas'); c.width = c.height = 0; c.classList.remove('fertig'); gezeichnet.delete(i); } } }, { root: band, rootMargin: '150% 0px' });
    seitenEl.forEach(el => Z.io.observe(el));
    const zuSeite = (i, versatz) => { const el = seitenEl[Math.max(0, Math.min(n - 1, i))]; if (el) band.scrollTop = Math.max(0, el.offsetTop - 8 + (versatz || 0)); };
    band.onscroll = () => { const oben = band.scrollTop + band.clientHeight * 0.3; let i = 0; for (let k2 = 0; k2 < n; k2++) { if (seitenEl[k2].offsetTop <= oben) i = k2; else break; } if (i !== jetzt) { jetzt = i; const f = q('[data-leser-seite]'); if (document.activeElement !== f) f.value = i + 1; kopfMalen(); } };
    const treffer = () => { const w = wort.trim().toLocaleLowerCase('de'); if (w.length < 2) return []; const out = []; a.seiten.forEach((s, i) => (s.zeilen || []).forEach((z, j) => { const t = z.text.toLocaleLowerCase('de'); let k2 = t.indexOf(w); while (k2 >= 0) { out.push({ seite: i, zeile: j, s: k2, l: w.length }); k2 = t.indexOf(w, k2 + w.length); } })); return out; };
    const malSeiten = () => {
      const teile = teileVon(K, p), teilVon = new Map(); teile.forEach((t, j) => t.forEach(s => teilVon.set(s, j)));
      const tr = treffer();
      for (let i = 0; i < n; i++) {
        const art = p.schnitte.get(i), t = teilVon.get(i), anfang = t !== undefined && teile[t][0] === i;
        const bk = anfang ? `<span class="stapel-briefkopf"><b data-stapel-brief="${t + 1}">Brief ${t + 1}</b>${kopfText(p, teile[t])}</span>` : '';
        const vor = b.querySelector(`[data-vor="${i}"]`);
        vor.className = 'stapel-spalt' + (i === 0 ? ' erster' : '') + (art ? ' an ' + art : '');
        vor.innerHTML = i === 0 ? bk : `<button class="stapel-schnitt" type="button" aria-pressed="${!!art}" data-schnitt="${i}" data-schnitt-art="${art || 'aus'}" title="${art ? 'Tippen: Schnitt entfernen' : 'Tippen: hier trennen'}" aria-label="${art ? `Schnitt vor Seite ${i + 1} entfernen` : `Vor Seite ${i + 1} trennen`}">✂️ ${art ? (bk || '<span class="stapel-briefkopf">Schnitt</span>') : '<span class="stapel-spalt-text">hier trennen</span>'}</button>`
          + (art === 'vorschlag' ? ` <span class="hinweis" data-stapel-grund title="Warum hier getrennt?">Vorschlag: ${h((new Map(a.gruende).get(i) || ['Briefanfang erkannt']).join(', '))}</span>` : '') + (art === 'sicher' ? ' <span class="stapel-spalt-art">Trennblatt</span>' : '') + (!art ? bk : '');
        const el = seitenEl[i]; el.classList.toggle('weg', p.weg.has(i)); el.classList.toggle('teil-1', t !== undefined && t % 2 === 1);
        const grad = p.drehung[i] || 0; const sv = a.seiten[i].verhaeltnis || 1.414; el.style.aspectRatio = String(grad % 180 ? sv : 1 / sv);
        el.querySelector('.pl-vorbild').style.transform = grad ? `rotate(${grad}deg)` : '';
        const wg = p.weg.get(i);
        b.querySelector(`[data-knoepfe="${i}"]`).innerHTML = `<button class="knopf klein" type="button" data-leser-drehen="${i}" title="Um 90° drehen" aria-label="Seite ${i + 1} drehen">↻</button>`
          + (wg ? `<span class="stapel-weg" data-stapel-weg>${wg === 'von dir' ? 'weggelassen' : 'weggelassen · ' + h(wg)}</span><button class="knopf klein" type="button" data-seite-zurueck="${i}">↩ Rückgängig</button>`
            : `${(a.beilage || []).includes(i) ? '<span class="stapel-beilage" data-stapel-beilage>Beilage/Werbung?</span>' : ''}<button class="knopf klein" type="button" data-seite-weglassen="${i}" title="Seite weglassen" aria-label="Seite ${i + 1} weglassen">🗑</button>`);
        // Lagen: Treffer der Suche (gelb) und unsichere Wörter (gelb unterstrichen, tippbar)
        const lagen = []; const s = a.seiten[i];
        tr.forEach((x, k2) => { if (x.seite !== i) return; const z = s.zeilen[x.zeile]; lagen.push(`<mark class="pl-treffer${k2 === aktiv ? ' aktiv' : ''}" style="${lageCss(z, x.s, x.l, grad, s.verhaeltnis)}" data-leser-markierung="${k2 === aktiv ? 'aktiv' : 'treffer'}"></mark>`); });
        (s.zeilen || []).forEach((z, j) => (z.unsicher || []).forEach(u => { const ist = offen && offen.seite === i && offen.zeile === j && offen.s === u.s; lagen.push(`<button type="button" class="pl-unsicher${ist ? ' offen' : ''}" style="${lageCss(z, u.s, u.l, grad, s.verhaeltnis)}" data-leser-unsicher="${i}-${j}-${u.s}" aria-label="Unsicher erkannt: ${h(z.text.slice(u.s, u.s + u.l))} – prüfen"></button>`); }));
        if (offen && offen.seite === i) { const z = s.zeilen[offen.zeile]; if (z) { const r = gedreht(rahmen(z, offen.s, offen.l), grad); lagen.push(`<form class="pl-wortfeld" style="left:${Math.min(r.x, 60)}%;top:${Math.min(r.y + r.h + 0.5, 90)}%" data-leser-wortfeld><input value="${h(z.text.slice(offen.s, offen.s + offen.l))}" aria-label="Erkanntes Wort" data-leser-wort data-kein-ue><button type="submit" class="knopf klein" aria-label="Stimmt" title="Stimmt (mit Änderung übernehmen)" data-leser-wort-stimmt>✓</button><button type="button" class="knopf klein" aria-label="Schließen" data-leser-wort-zu>×</button></form>`); } }
        b.querySelector(`[data-lagen="${i}"]`).innerHTML = lagen.join('');
      }
      const f = b.querySelector('[data-leser-wort]'); if (f) { f.focus(); f.select(); }
      // Springen zu einem Brief
      q('[data-leser-marke]').innerHTML = '<option value="">Springen …</option>' + teile.map((t, j) => `<option value="${t[0]}">Brief ${j + 1}${kopfText(p, t) ? ' ' + kopfText(p, t) : ''}</option>`).join('');
      q('[data-leser-marke]').hidden = teile.length < 2;
      const art = q('[data-stapel-art]'); art.dataset.stapelArt = a.mitTrennblatt ? 'sicher' : 'vorschlag'; art.dataset.stapelBriefe = teile.length;
      art.textContent = `${n} Seiten · ${teile.length} ${teile.length === 1 ? 'Brief' : 'Briefe'} · ${a.mitTrennblatt ? 'Trennblatt erkannt' : teile.length > 1 ? 'Vorschlag – bitte prüfen' : 'kein Briefanfang erkannt'}`;
      const tb = q('[data-leser-treffer]'); tb.hidden = wort.trim().length < 2; tb.dataset.leserTreffer = tr.length; tb.textContent = tr.length ? `${aktiv + 1} von ${tr.length}` : '0 Treffer';
      const uw = unsichereWoerter(a), uz = q('[data-leser-unsicher-zeile]'); uz.hidden = !uw.length;
      uz.innerHTML = uw.length ? `<span data-leser-unsicher-zahl="${uw.length}">${uw.length} ${uw.length === 1 ? 'unsicheres Wort' : 'unsichere Wörter'}</span> <button class="knopf klein" type="button" data-leser-unsicher-naechstes>nächstes</button> <button class="knopf klein" type="button" data-leser-alle-richtig>Alle als richtig</button>` : '';
      kopfMalen();
      binden();
    };
    const kopfMalen = () => {
      const teile = teileVon(K, p); let bj = 0; for (let j = jetzt; j >= 0; j--) { const t = teile.findIndex(x => x.includes(j)); if (t >= 0) { bj = t; break; } }
      const uns = [...p.schnitte.entries()].filter(x => x[1] === 'vorschlag').map(x => x[0]).sort((x, y) => x - y);
      q('[data-stapel-leser-kopf]').innerHTML = `<b>Brief ${Math.min(bj + 1, teile.length)} von ${teile.length}</b>`
        + (uns.length ? ` · <span data-stapel-unsicher-zahl="${uns.length}">${uns.length} unsicher</span> <button class="knopf klein" type="button" data-stapel-naechste-unsicher>nächste unsichere</button>` : '')
        + (p.weg.size ? ` · <span data-stapel-weg-zahl="${p.weg.size}">${p.weg.size} ${p.weg.size === 1 ? 'Seite' : 'Seiten'} weggelassen</span>` : '');
      const nu = q('[data-stapel-naechste-unsicher]'); if (nu) nu.onclick = () => { const z = uns.find(i => i > jetzt); const ziel = z !== undefined ? z : uns[0]; if (ziel !== undefined) { zuSeite(ziel, -60); jetzt = ziel; } };
    };
    const wortFertig = async neu => {
      const o = offen; offen = null; if (!o) return malSeiten();
      const x = a.seiten[o.seite], z = x.zeilen[o.zeile];
      x.zeilen = x.zeilen.map((alt, j) => j === o.zeile ? K.wortKorrigieren(alt, o.s, o.l, neu) : alt);
      await seiteMerken(p.d.id, o.seite, x);
      window.__wfpdfStapelKorrektur = { seite: o.seite, zeile: o.zeile, vorher: z.text, nachher: x.zeilen[o.zeile].text };
      malSeiten();
    };
    const binden = () => {
      b.querySelectorAll('[data-schnitt]').forEach(x => x.onclick = () => { const i = +x.dataset.schnitt; if (p.schnitte.has(i)) p.schnitte.delete(i); else p.schnitte.set(i, 'hand'); malSeiten(); });
      b.querySelectorAll('[data-seite-weglassen]').forEach(x => x.onclick = () => { p.weg.set(+x.dataset.seiteWeglassen, 'von dir'); malSeiten(); });
      b.querySelectorAll('[data-seite-zurueck]').forEach(x => x.onclick = () => { p.weg.delete(+x.dataset.seiteZurueck); malSeiten(); });
      b.querySelectorAll('[data-leser-drehen]').forEach(x => x.onclick = () => { const i = +x.dataset.leserDrehen; p.drehung[i] = ((p.drehung[i] || 0) + 90) % 360; gezeichnet.delete(i); malSeiten(); zeichne(i); });
      b.querySelectorAll('[data-leser-unsicher]').forEach(x => x.onclick = () => { const [s2, z2, w2] = x.dataset.leserUnsicher.split('-').map(Number); const u = a.seiten[s2].zeilen[z2].unsicher.find(y => y.s === w2); offen = { seite: s2, zeile: z2, s: w2, l: u.l }; malSeiten(); });
      const wf = b.querySelector('[data-leser-wortfeld]');
      if (wf) { wf.onsubmit = e => { e.preventDefault(); const z = a.seiten[offen.seite].zeilen[offen.zeile]; const alt = z.text.slice(offen.s, offen.s + offen.l); const v = wf.querySelector('[data-leser-wort]').value.trim(); wortFertig(v && v !== alt ? v : null); }; wf.querySelector('[data-leser-wort-zu]').onclick = () => { offen = null; malSeiten(); }; }
      const nx = b.querySelector('[data-leser-unsicher-naechstes]');
      if (nx) nx.onclick = () => { const uw = unsichereWoerter(a); if (!uw.length) return; const k2 = offen ? uw.findIndex(w => w.seite === offen.seite && w.zeile === offen.zeile && w.s === offen.s) : -1; const w = k2 >= 0 ? uw[(k2 + 1) % uw.length] : (uw.find(x => x.seite >= jetzt) || uw[0]); offen = w; const z = a.seiten[w.seite].zeilen[w.zeile]; zuSeite(w.seite, seitenEl[w.seite].clientHeight * z.y / 100 - band.clientHeight * 0.3); malSeiten(); };
      const ar = b.querySelector('[data-leser-alle-richtig]');
      if (ar) ar.onclick = async () => { offen = null; for (const [i, x] of a.seiten.entries()) { if (!(x.zeilen || []).some(z => z.unsicher && z.unsicher.length)) continue; x.zeilen = x.zeilen.map(z => z.unsicher ? Object.assign({}, z, { unsicher: undefined }) : z); await seiteMerken(p.d.id, i, x); } malSeiten(); };
    };
    q('[data-leser-suche]').oninput = e => { wort = e.target.value; aktiv = 0; malSeiten(); const t = treffer()[0]; if (t) zuSeite(t.seite, seitenEl[t.seite].clientHeight * a.seiten[t.seite].zeilen[t.zeile].y / 100 - band.clientHeight * 0.3); };
    q('[data-leser-suche]').onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); const tr = treffer(); if (!tr.length) return; aktiv = (aktiv + (e.shiftKey ? -1 : 1) + tr.length) % tr.length; malSeiten(); const t = tr[aktiv]; zuSeite(t.seite, seitenEl[t.seite].clientHeight * a.seiten[t.seite].zeilen[t.zeile].y / 100 - band.clientHeight * 0.3); };
    q('[data-leser-treffer]').onclick = () => q('[data-leser-suche]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    q('[data-leser-seite]').onkeydown = e => { if (e.key === 'Enter') { const k2 = Number(e.target.value); if (k2 >= 1) zuSeite(k2 - 1); e.target.blur(); } };
    q('[data-leser-marke]').onchange = e => { if (e.target.value !== '') zuSeite(Number(e.target.value)); e.target.value = ''; };
    q('[data-leser-kleiner]').onclick = () => { zoom = Math.max(0.4, zoom / 1.25); groesseSetzen(); gezeichnet.clear(); };
    q('[data-leser-groesser]').onclick = () => { zoom = Math.min(3, zoom * 1.25); groesseSetzen(); gezeichnet.clear(); };
    q('[data-stapel-zurueck-schritt]').onclick = () => { if (Z.arbeit) return; if (Z.k > 0) Z.k--; else Z.schritt = 0; malen(Z, K); };
    q('[data-stapel-weiter]').onclick = () => { if (Z.arbeit) return; p.geprueft = true; if (Z.k + 1 < Z.plaene.length) { Z.k++; malen(Z, K); band.scrollTop = 0; return; } kartenBauen(Z, K); Z.schritt = 2; malen(Z, K); };
    const rest = q('[data-stapel-rest]'); if (rest) rest.onclick = () => { for (let j = Z.k; j < Z.plaene.length; j++) Z.plaene[j].geprueft = true; kartenBauen(Z, K); Z.schritt = 2; malen(Z, K); };
    groesseSetzen(); malSeiten();
  }
  function kopfText(p, seiten) {
    const v = vorschlagCache(p, seiten);
    return [v.absender, v.datum ? deutsch(v.datum) : ''].filter(Boolean).map(x => ' · ' + h(x)).join('');
  }
  function vorschlagCache(p, seiten) {
    p._vc = p._vc || new Map(); const key = seiten.join(',') + '|' + teilZeilen(p.a, seiten).join('\n').length;
    if (!p._vc.has(key)) p._vc.set(key, briefVorschlag(p.a, seiten));
    return p._vc.get(key);
  }

  // ----- 3 Einordnen
  function kartenBauen(Z, K) {
    Z.karten = [];
    for (const p of Z.plaene) {
      const teile = teileVon(K, p);
      teile.forEach((seiten, j) => {
        const key = seiten.join(',');
        if (p.abgelegt[key]) return;   // schon in einer früheren Runde abgelegt
        const v = vorschlagCache(p, seiten);
        Z.karten.push({ p, seiten, key, nr: j + 1, anzahl: teile.length, titel: v.titel, datum: v.datum || '', absender: v.absender || '', ordner: v.ordner, thema: v.thema, briefkopf: v.briefkopf,
          termine: v.termine.map(t => Object.assign({ an: true }, t)), stimmt: false, dateiname: null });
      });
    }
  }
  const unsicher = c => !c.p.a.mitTrennblatt || !c.datum || !String(c.absender || '').trim() || !c.thema;
  async function schrittEinordnen(Z, K) {
    const b = Z.box, L = await lesbar(), kw = kopieWahl();
    const kopieName = c => c.dateiname != null ? c.dateiname : L.lesbarName({ datum: c.datum, absender: c.absender, titel: c.titel, scan: new Date(c.p.d.createdAt || Date.now()), uhrzeit: kw.uhrzeit });
    const ordnerNamen = [...new Set([EINGANG].concat(N.S.ordner.filter(o => o.bereich !== 'uebersetzung').map(o => o.name)).concat(Z.karten.map(c => c.ordner)))];
    const best = Z.karten.filter(c => c.stimmt);
    const sicht = Z.nurUnsicher ? Z.karten.filter(unsicher) : Z.karten;
    b.innerHTML = kopf(Z) + `<section data-stapel-schritt="einordnen">
      <div class="zeile stapel-einordnen-kopf"><span data-stapel-zahl>${Z.karten.length} ${Z.karten.length === 1 ? 'Brief' : 'Briefe'} · ${best.length} bestätigt</span>
        <label><input type="checkbox" data-stapel-nur-unsicher${Z.nurUnsicher ? ' checked' : ''}> nur unsichere (${Z.karten.filter(unsicher).length})</label>
        <button class="knopf klein" type="button" data-stapel-alle-stimmen>Alle bestätigen</button></div>
      <div class="stapel-karten">${sicht.map(c => { const i = Z.karten.indexOf(c); return `<article class="stapel-karte${c.stimmt ? ' stimmt' : ''}" data-stapel-karte-nr="${i + 1}">
        <header><b>Brief ${i + 1}</b> <span class="hinweis">${nm(c.p.d.name)} · Seite ${c.seiten.map(s => s + 1).join(', ')}</span></header>
        <div class="stapel-felder">
          <label>Titel <input value="${h(c.titel)}" data-feld="titel" data-i="${i}" data-kein-ue></label>
          <label>Ordner <select data-feld="ordner" data-i="${i}" data-kein-ue>${ordnerNamen.map(o => `<option value="${h(o)}"${o === c.ordner ? ' selected' : ''}>${h(o)}${N.S.ordner.some(x => x.name === o) ? '' : ' (neu)'}</option>`).join('')}</select></label>
          <label>Datum <input type="date" value="${h(c.datum)}" data-feld="datum" data-i="${i}"></label>
          <label>Absender <input value="${h(c.absender)}" data-feld="absender" data-i="${i}" data-kein-ue></label>
          ${kw.an ? `<label>Kopie <input value="${h(kopieName(c))}" data-feld="dateiname" data-i="${i}" title="Name der lesbaren Kopie" data-kein-ue></label>` : ''}
        </div>
        <div class="stapel-termine" data-stapel-termine="${c.termine.length}">${c.termine.length ? c.termine.map((t, k2) => `<div class="stapel-termin" data-stapel-termin="${t.datum}"><label><input type="checkbox" data-termin="${i}-${k2}"${t.an ? ' checked' : ''}> ${h(t.titel)} ${deutsch(t.datum)}</label> <q class="stapel-zitat" data-kein-ue>${h(t.zitat)}</q></div>`).join('') + '<p class="hinweis">Workflow PDF hat keinen Kalender: angehakte Termine stehen danach an der Karte des Briefs.</p>' : '<span class="hinweis">Kein Termin erkannt.</span>'}</div>
        <footer><button class="knopf klein${c.stimmt ? ' rot' : ''}" type="button" aria-pressed="${c.stimmt}" data-brief-stimmt="${i + 1}">${c.stimmt ? '✓ Stimmt' : 'Stimmt'}</button></footer>
      </article>`; }).join('')}</div>
      <div class="stapel-kopie" data-stapel-kopie-zeile>
        <label><input type="checkbox" data-stapel-kopie${kw.an ? ' checked' : ''}> Zusätzlich als lesbare Kopie speichern</label>
        ${kw.an ? `${window.showDirectoryPicker ? `<span class="hinweis" data-stapel-kopie-ordnername>${kw.ordner ? '„' + nm(kw.ordner) + '“' : 'kein Ordner gewählt'}</span> <button class="knopf klein" type="button" data-stapel-kopie-ordner>${kw.ordner ? 'anderen Ordner …' : 'Ordner wählen …'}</button>` : '<span class="hinweis">Die Kopien werden als eine ZIP-Datei heruntergeladen.</span>'}
          <label><input type="checkbox" data-stapel-kopie-uhrzeit${kw.uhrzeit ? ' checked' : ''}> Uhrzeit anhängen</label>` : ''}
        <p class="hinweis" data-stapel-kopie-hinweis>Je Brief zusätzlich eine normale, durchsuchbare PDF, Name z. B. 2026-11-12_DRK_Gutachten.pdf. ${KOPIE_HINWEIS}</p>
      </div>
      <div class="zeile stapel-knoepfe">
        <button class="knopf" type="button" data-stapel-zurueck-schritt>◀ Zurück</button>
        <button class="knopf rot" type="button" data-stapel-ablegen${!best.length || (kw.an && window.showDirectoryPicker && !kw.ordner) ? ' disabled' : ''}>Ablegen (${best.length}) ▶</button>
      </div></section>`;
    kopfBinden(Z);
    const neuMalen = () => schrittEinordnen(Z, K);
    b.querySelectorAll('[data-feld]').forEach(x => { const c = Z.karten[+x.dataset.i]; x.onchange = () => { if (x.dataset.feld === 'dateiname') c.dateiname = L.nameSaeubern(x.value); else { c[x.dataset.feld] = x.value; c.stimmt = false; } neuMalen(); }; });
    b.querySelectorAll('[data-termin]').forEach(x => x.onchange = () => { const [i, k2] = x.dataset.termin.split('-').map(Number); Z.karten[i].termine[k2].an = x.checked; });
    b.querySelectorAll('[data-brief-stimmt]').forEach(x => x.onclick = () => { const c = Z.karten[+x.dataset.briefStimmt - 1]; c.stimmt = !c.stimmt; neuMalen(); });
    b.querySelector('[data-stapel-alle-stimmen]').onclick = () => { Z.karten.forEach(c => { c.stimmt = true; }); neuMalen(); };
    b.querySelector('[data-stapel-nur-unsicher]').onchange = e => { Z.nurUnsicher = e.target.checked; neuMalen(); };
    b.querySelector('[data-stapel-kopie]').onchange = e => { kopieWahlSetzen(Object.assign(kopieWahl(), { an: e.target.checked })); neuMalen(); };
    const ku = b.querySelector('[data-stapel-kopie-uhrzeit]'); if (ku) ku.onchange = e => { kopieWahlSetzen(Object.assign(kopieWahl(), { uhrzeit: e.target.checked })); neuMalen(); };
    const ko = b.querySelector('[data-stapel-kopie-ordner]'); if (ko) ko.onclick = async () => { try { await kopieOrdnerWaehlen(); } catch (e) { if (!e || e.name !== 'AbortError') N.toast((e && e.message) || 'Ordner nicht gewählt.'); } neuMalen(); };
    b.querySelector('[data-stapel-zurueck-schritt]').onclick = () => { Z.schritt = 1; Z.k = Z.plaene.length - 1; malen(Z, K); };
    b.querySelector('[data-stapel-ablegen]').onclick = () => ablegenLos(Z, K, kopieName);
  }

  // ----- 4 Ablegen: nur bestätigte Briefe; das Original bleibt
  async function ablegenLos(Z, K, kopieName) {
    const best = Z.karten.filter(c => c.stimmt); if (!best.length) return;
    const kw = kopieWahl();
    if (kw.an && window.showDirectoryPicker) await kopieOrdnerOeffnen();   // Erlaubnis noch im Tipp erbitten
    Z.schritt = 3; Z.arbeit = 'Briefe werden abgelegt …'; Z.fertig = 0; Z.gesamt = best.length; malen(Z, K);
    const erg = { docs: [], fehler: [], termine: 0, kopien: null };
    const ordnerId = async name => { let o = N.S.ordner.find(x => x.name === name); if (!o) { o = { id: N.uid(), name, createdAt: new Date().toISOString() }; await N.DB.put('folders', o); N.S.ordner.push(o); } return o.id; };
    const vorrat = [];
    try {
      for (const p of Z.plaene) {
        const meine = best.filter(c => c.p === p); if (!meine.length) continue;
        const bytes = await N.DB.getFile(p.d.id);
        const teile = teileVon(K, p);
        const ganz = teile.length === 1 && teile[0].length === p.a.n && !Object.values(p.drehung).some(g => g % 360);
        for (const c of meine) {
          const folderId = await ordnerId(c.ordner || EINGANG);
          const termine = c.termine.filter(t => t.an).map(t => ({ datum: t.datum, titel: t.titel, zitat: t.zitat }));
          const bk = Object.assign({}, c.briefkopf || {}, { v: 1, hand: true, am: new Date().toISOString(), datum: c.datum ? { wert: c.datum, fund: 'Stapel prüfen' } : null, absender: c.absender ? { wert: c.absender, fund: 'Stapel prüfen' } : null, betreff: c.titel ? { wert: c.titel, fund: 'Stapel prüfen' } : null });
          let d;
          if (ganz) {   // ein einziger Brief: das Dokument selbst wird eingeordnet, nichts kopiert
            const zeit = new Date().toISOString();
            d = await WFP.dokSetzen(N.S, N.DB, p.d.id, x => { Object.assign(x, { name: c.titel || x.name, folderId, briefkopf: bk, termine, stapelGeprueft: zeit, updatedAt: zeit }); });
            if (!d) throw new Error('Ein Dokument des Stapels ist nicht mehr da.');
          } else {
            const teilBytes = await zerlegen(bytes, c.seiten, p.drehung);
            d = await N.neuesDok(c.titel || p.d.name, teilBytes, 'stapel', folderId, null, false, async dd => { dd.briefkopf = bk; dd.termine = termine; dd.stapelVon = { id: p.d.id, seiten: c.seiten }; });
            // Text der Erkennung (mit Korrekturen) für die Suche – Lage wie der Seitentext der Bibliothek
            if (c.seiten.some(s => p.a.seiten[s].ocr)) await N.textAblegen(d.id, c.seiten.map(s => (p.a.seiten[s].zeilen || []).map(z => [z.text, r2(z.x || 0), r2(z.y), r2(z.w || 50), r2(z.h || 2), ...(z.e ? [z.e] : [])])));
          }
          p.abgelegt[c.key] = d.id; erg.docs.push(d); erg.termine += termine.length;
          if (kw.an) vorrat.push({ rest: WFP.PdfRein && WFP.PdfRein.bleibt(d), bytes: ganz ? bytes : await N.DB.getFile(d.id), name: L_name(kopieName(c)), zeilen: c.seiten.map(s => p.a.seiten[s].ocr ? (p.a.seiten[s].zeilen || []).map(geradeZeile) : null),
            angaben: { titel: c.titel, absender: c.absender, datum: c.datum || null, bereich: c.ordner, stichwoerter: termine.map(t => 'Termin ' + deutsch(t.datum)), scan: new Date(p.d.createdAt || Date.now()) } });
          Z.fertig++; malen(Z, K);
        }
        // am Stapel merken: welche Briefe abgelegt sind; das Original trägt die Teile (für „Zurückholen“)
        const st = await lies('stapel', p.d.id); if (st) { st.abgelegt = p.abgelegt; await schreib('stapel', p.d.id, st); }
        const alleAb = teile.every(t => p.abgelegt[t.join(',')]);
        if (!ganz) { const stapel = { teile: Object.values(p.abgelegt), am: new Date().toISOString(), vollstaendig: alleAb }; await WFP.dokSetzen(N.S, N.DB, p.d.id, x => { x.stapel = stapel; }); }
        if (alleAb) { await seitenVergessen(p.d.id); ANALYSEN.delete(p.d.id); if (ganz) await weg('stapel', p.d.id); }
      }
      if (kw.an && vorrat.length) { Z.arbeit = 'Lesbare Kopien werden gespeichert …'; malen(Z, K); erg.kopien = await kopienSchreiben(vorrat); erg.fehler.push(...erg.kopien.fehler); }
    } catch (e) { erg.fehler.push((e && e.message) || 'Ablegen nicht möglich.'); }
    Z.arbeit = ''; Z.ergebnis = erg;
    window.__wfpdfStapelAbgelegt = { docs: erg.docs.map(d => ({ id: d.id, name: d.name, folderId: d.folderId, seiten: d.pages.length, termine: d.termine || [] })), kopien: erg.kopien && erg.kopien.namen, fehler: erg.fehler };
    _bereitAm = 0; await N.ladeBibliothek(); malen(Z, K);
  }
  const L_name = n => /\.pdf$/i.test(n) ? n : n + '.pdf';
  const r2 = v => Math.round(v * 100) / 100;
  function schrittAblegen(Z) {
    const b = Z.box, e = Z.ergebnis;
    b.innerHTML = kopf(Z) + `<section data-stapel-schritt="ablegen">
      ${Z.arbeit ? `<p class="stapel-stand" role="status"><span class="pruef-dreh" aria-hidden="true"></span> ${h(Z.arbeit)} ${Z.fertig} von ${Z.gesamt}</p>` : ''}
      ${e ? `<p class="stapel-ergebnis" data-stapel-ergebnis>${e.docs.length} ${e.docs.length === 1 ? 'Brief' : 'Briefe'} abgelegt${e.termine ? `, ${e.termine} ${e.termine === 1 ? 'Termin' : 'Termine'} erkannt (stehen an der Karte)` : ''}.</p>
        <ul class="stapel-liste">${e.docs.map(d => `<li><button class="knopf klein" type="button" data-stapel-zum-dokument="${d.id}">${nm(d.name)} ›</button>${(d.termine || []).length ? ' <span class="hinweis">📅 ' + d.termine.map(t => h(t.titel) + ' ' + deutsch(t.datum)).join(' · ') + '</span>' : ''}</li>`).join('')}</ul>
        ${e.kopien ? `<p class="hinweis" data-stapel-kopien="${e.kopien.namen.length}">${e.kopien.namen.length} lesbare ${e.kopien.namen.length === 1 ? 'Kopie' : 'Kopien'} in „${nm(e.kopien.ordner)}“${e.kopien.namen.length ? ': ' + nm(e.kopien.namen.slice(0, 3).join(', ') + (e.kopien.namen.length > 3 ? ' …' : '')) : ''}</p>` : ''}
        ${e.fehler.map(f => `<p class="hinweis warn">${h(f)}</p>`).join('')}
        ${Z.karten.length > e.docs.length ? '<p class="hinweis">Nicht bestätigte Briefe bleiben vorbereitet – „Stapel prüfen“ zeigt sie wieder.</p>' : ''}
        <div class="zeile"><button class="knopf rot" type="button" data-stapel-fertig>Fertig</button></div>` : ''}</section>`;
    kopfBinden(Z);
    b.querySelectorAll('[data-stapel-zum-dokument]').forEach(x => x.onclick = () => { Z.zu(); N.oeffneDok(x.dataset.stapelZumDokument); });
    const f = b.querySelector('[data-stapel-fertig]'); if (f) f.onclick = () => Z.zu();
  }

  /* ---------------- Aussehen (eigener Block: der Ordner wird in Klone mitgetragen) ---------------- */
  const CSS = `
.stapel-leiste{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin:0 0 10px}
.stapel-leiste .stapel-lauf{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.stapel-leiste progress{flex:1 1 120px;max-width:260px}
.dlg:has(.stapel-dlg){max-width:min(1100px,100%);width:100%}
.stapel-kopf{display:flex;justify-content:space-between;align-items:center;gap:8px}.stapel-kopf h2{margin:0;font-size:1.15rem}
.stapel-schritte{display:flex;gap:6px 14px;flex-wrap:wrap;list-style:none;padding:0;margin:8px 0 10px;font-size:.88rem;color:var(--ink2)}
.stapel-schritte b{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;border:1px solid var(--linie);font-size:.75rem}
.stapel-schritte .jetzt{color:var(--ink);font-weight:700}.stapel-schritte .jetzt b{background:var(--rot);color:#fff;border-color:var(--rot)}.stapel-schritte .fertig b{background:var(--blau-h)}
.stapel-liste{list-style:none;padding:0;margin:4px 0;display:grid;gap:4px}.stapel-zwischen{font-size:.95rem;margin:10px 0 2px}
.stapel-art{font-weight:600;margin:4px 0}.stapel-art[data-stapel-art=sicher]{color:#166534}
.pl-kopf{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0}.pl-kopf input[type=search]{flex:1 1 140px;min-width:100px;padding:6px 8px;border:1px solid var(--linie);border-radius:8px}
.pl-kopf input[data-leser-seite]{width:3.2em;padding:4px;border:1px solid var(--linie);border-radius:6px;text-align:center}
.pl-zusatz{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;font-size:.9rem;margin:2px 0}.pl-pruefen{background:#fff8d6;border-radius:8px;padding:4px 8px}
.pl-band{position:relative;height:min(64vh,900px);overflow:auto;background:var(--grund);border-radius:10px;padding:8px;overscroll-behavior:contain}
.pl-platz{display:flex;flex-direction:column;align-items:center}
.pl-seite{position:relative;width:100%;max-width:100%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.2);margin:2px 0}
.pl-seite canvas,.pl-seite .pl-vorbild{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}.pl-seite canvas:not(.fertig){opacity:0}
.pl-seite.weg{opacity:.38}.pl-seite.teil-1{box-shadow:0 0 0 3px #c7d2fe}
.pl-lagen{position:absolute;inset:0}.pl-nr{position:absolute;left:6px;bottom:4px;font-size:.75rem;color:#666;background:rgba(255,255,255,.85);border-radius:4px;padding:0 4px}
.pl-knoepfe{position:absolute;right:6px;top:6px;display:flex;gap:4px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
.pl-treffer{position:absolute;background:rgba(255,220,0,.4);border:1px solid #d4a800}.pl-treffer.aktiv{background:rgba(255,160,0,.55)}
.pl-unsicher{position:absolute;background:rgba(255,230,0,.28);border:0;border-bottom:3px solid #e0b000;padding:0;cursor:pointer}.pl-unsicher.offen{outline:2px solid var(--rot)}
.pl-wortfeld{position:absolute;z-index:3;display:flex;gap:4px;background:#fff;border:1px solid var(--linie);border-radius:8px;padding:4px;box-shadow:0 4px 14px rgba(0,0,0,.2)}.pl-wortfeld input{width:10em;padding:4px}
.stapel-spalt{width:100%;display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-height:30px;margin:4px 0;border-top:2px solid transparent}
.stapel-spalt.an.sicher{border-top:3px solid var(--rot)}.stapel-spalt.an.vorschlag,.stapel-spalt.an.hand{border-top:3px dashed var(--rot)}
.stapel-schnitt{border:1px dashed var(--linie);background:transparent;border-radius:8px;padding:2px 8px;font-size:.85rem;color:var(--ink2)}.stapel-spalt.an .stapel-schnitt{border-color:var(--rot);color:var(--ink)}
.stapel-briefkopf{font-size:.88rem}.stapel-spalt-art{font-size:.8rem;color:#166534;font-weight:700}
.stapel-weg{font-size:.8rem;background:#fff;border-radius:6px;padding:1px 6px}.stapel-beilage{font-size:.8rem;background:#fff3c4;border-radius:6px;padding:1px 6px}
.stapel-karten{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:10px;margin:8px 0}
.stapel-karte{border:1px solid var(--linie);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:6px}.stapel-karte.stimmt{border-color:#16a34a;box-shadow:0 0 0 2px #bbf7d0}
.stapel-felder{display:grid;gap:4px}.stapel-felder label{display:grid;grid-template-columns:5.5em 1fr;align-items:center;gap:6px;font-size:.88rem}.stapel-felder input,.stapel-felder select{min-width:0;padding:5px;border:1px solid var(--linie);border-radius:6px}
.stapel-termin{font-size:.86rem}.stapel-zitat{display:block;color:var(--ink2);font-size:.8rem;margin-left:1.6em}
.stapel-kopie{border-top:1px solid var(--linie);padding-top:8px;margin-top:6px}
.stapel-karte-zeile{font-size:.8rem;padding:4px 8px;border-top:1px solid var(--linie);display:flex;align-items:center;gap:6px;flex-wrap:wrap}
@media (max-width:600px){.pl-band{height:58vh}.stapel-felder label{grid-template-columns:1fr}}
`;
  function init(naehte) {
    N = naehte;
    if (!document.getElementById('stapel-stil')) { const s = document.createElement('style'); s.id = 'stapel-stil'; s.textContent = CSS; document.head.appendChild(s); }
    leiste();
  }
  window.WFP = window.WFP || {};
  window.WFP.Stapel = { init, leiste, karten, ordnerGeoeffnet, oeffnen, starten, abbrechen, fortsetzen, zurueckholen, termineFinden, LAUF, EINGANG, kern, analyseHolen };
})();
