/* Seiten putzen – gemeinsamer Lesekern aller Apps mit Texterkennung (Tesseract), Fassung 3.
 *
 * QUELLE IST WORKFLOW PDF PRO (native/lesekern/). Nur hier ändern, dann
 * `node tools/native/lesekern-pins.mjs --schreiben`; die anderen Apps ziehen die Datei
 * byte-gleich nach (Liste und Pfade: native/lesekern/HERKUNFT.json).
 *
 * Was es tut (nur VOR der Texterkennung, das gespeicherte Bild/PDF bleibt unverändert):
 *   1. Farbmuster/Wasserzeichen entfernen – je Bildpunkt der hellste Kanal.
 *   2. Papier/Hintergrund ausgleichen – Papierhelligkeit je 16-px-Kachel (Maximum,
 *      Maximum der Nachbarn, geglättet), herausgeteilt, Kontrast gestreckt.
 *   3. Schräglage geradeziehen – Projektionsprofil −4…+4°, gedreht ab 0,15°.
 *   4. Seitenaufteilung „automatisch“ (Tesseract PSM 3) beim Lesen.
 *   5. Leser wählbar: „Genau“ (PaddleOCR, paddle-leser.js, opt.paddle + opt.leser() === 'paddle', nur lateinische Schrift)
 *      oder „Schnell“ (Tesseract). Scheitert PaddleOCR, liest Tesseract dieselbe geputzte Seite. tesseract.js nimmt ohne
 *      Angabe PSM 6 (ein Block); so lasen alle Apps bisher. O's Messstand lief mit PSM 3.
 * Rechnung und Zahlen unverändert aus dem Messstand der Recherche-Sitzung O
 * (Meine-Familienakte, tools/ocr-vergleich/ocr-kern.mjs, Verfahren „L_heute_vor“).
 * Gemessen dort (PSM 3): Zeichenfehler 9,8 % → 8,9 %, schwere Scans 13,0 % → 11,3 %.
 * Nachgemessen in Workflow PDF Pro (tools/lesekern-messung): so wie die Apps heute lesen (PSM 6)
 * 19,3 % → mit Lesekern 8,9 % (Seite 1800 px), am Scanner-Weg (200 dpi) 20,3 % → 8,2 %.
 * Nicht übernommen, weil gemessen schlechter: Sauvola (schwarz/weiß), mehr dpi, PSM 6.
 *
 * Läuft im Browser (Canvas) und in Node (Leinwand über opt.leinwand, z. B. @napi-rs/canvas).
 * Kein DOM außer der Leinwand, kein Netz, keine Abhängigkeit. Für Massenstapel: Seite für Seite, die Rechnung
 * im Worker (diese Datei selbst), jedes Zwischenbild sofort freigegeben.
 */
(function (welt, fabrik) {
  var api = fabrik();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else welt.WFPSeitePutzen = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var FASSUNG = 3;
  // Zahlen aus dem Messstand (nicht verstellen ohne neue Messung)
  var P = Object.freeze({
    kachel: 16,          // Kachelgröße der Papierschätzung
    nachbarn: 2,         // 5×5 Kacheln: Maximum, dann Mittel
    papierMin: 40,       // nie durch dunkleres „Papier“ teilen
    schwarzAnteil: 0.003, // dunkelste 0,3 % → schwarz
    weissAb: 235,        // heller als 92 % des Papiers → weiß
    schwarzBis: 215,     // Fassung 2: fast leere Seite (Schrift < 0,3 %) – die „dunkelsten 0,3 %“ wären Papier und das Papier würde schwarz;
                         // darum nie über weissAb − spreizMin. Bei normalen Seiten liegt die Grenze weit darunter (Rechnung wie O).
    spreizMin: 20,
    tinte: 110,          // Punkte für das Projektionsprofil
    spalte: 4,           // jede 4. Spalte
    winkelMax: 4, schrittGrob: 0.1, schrittFein: 0.02,
    drehenAb: 0.15,      // kleinere Schräglage bleibt
    psm: '3',            // Seitenaufteilung automatisch (tesseract.js-Vorgabe wäre '6')
    // „Unsichere Wörter“: Sicherheit (0–1) unter dieser Schwelle; je Leser gemessen an O's 16 Briefen
    // (tools/lesekern-messung/browser-messen.mjs, beste Schwelle nach F1): Tesseract (Wort-Konfidenz) 0,63 → 71 % der falschen
    // Wörter gefunden, 37 % Fehlalarm; PaddleOCR (schwächstes Zeichen des Worts) 0,52 → 55 % der echten Verleser, 60 % Fehlalarm
    // (nur 11 Verleser in 1616 Wörtern – kleine Stichprobe).
    unsicher: Object.freeze({ paddle: 0.52, tesseract: 0.63 })
  });

  /* 1. Grau; farbe=true: hellster Kanal (farbige Muster sind in mindestens einem Kanal hell, schwarze Schrift in keinem). */
  function grauAus(img, farbe) {
    var w = img.width, h = img.height, d = img.data, g = new Uint8ClampedArray(w * h);
    for (var i = 0, j = 0; j < g.length; i += 4, j++) {
      g[j] = farbe ? Math.max(d[i], d[i + 1], d[i + 2]) : 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    }
    return { g: g, w: w, h: h };
  }

  /* 2. Papier ausgleichen und Kontrast strecken. */
  function hintergrund(gr) {
    var g = gr.g, w = gr.w, h = gr.h, k = P.kachel, nw = Math.ceil(w / k), nh = Math.ceil(h / k), m = new Float32Array(nw * nh), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var mi = ((y / k) | 0) * nw + ((x / k) | 0), v = g[y * w + x]; if (v > m[mi]) m[mi] = v; }
    function fil(a, max) {
      var b = new Float32Array(a.length), r = P.nachbarn;
      for (var yy0 = 0; yy0 < nh; yy0++) for (var xx0 = 0; xx0 < nw; xx0++) {
        var s = 0, n = 0;
        for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
          var yy = yy0 + dy, xx = xx0 + dx;
          if (yy < 0 || yy >= nh || xx < 0 || xx >= nw) continue;
          var wert = a[yy * nw + xx];
          if (max) s = Math.max(s, wert); else { s += wert; n++; }
        }
        b[yy0 * nw + xx0] = max ? s : s / n;
      }
      return b;
    }
    var bg = fil(fil(m, true), false);
    var out = new Uint8ClampedArray(w * h), hist = new Uint32Array(256);
    for (y = 0; y < h; y++) {
      var fy = Math.min(nh - 1.001, Math.max(0, y / k - 0.5)), y0 = fy | 0, ty = fy - y0;
      for (x = 0; x < w; x++) {
        var fx = Math.min(nw - 1.001, Math.max(0, x / k - 0.5)), x0 = fx | 0, tx = fx - x0, i = y0 * nw + x0;
        var b = (bg[i] * (1 - tx) + bg[i + 1] * tx) * (1 - ty) + (bg[i + nw] * (1 - tx) + bg[i + nw + 1] * tx) * ty;
        var o = Math.min(255, (g[y * w + x] / Math.max(P.papierMin, b)) * 255); out[y * w + x] = o; hist[o | 0]++;
      }
    }
    var n2 = 0, lo = 0, grenze = w * h * P.schwarzAnteil;
    while (lo < P.schwarzBis && (n2 += hist[lo]) < grenze) lo++;
    var s2 = 255 / Math.max(P.spreizMin, P.weissAb - lo);
    for (var j = 0; j < out.length; j++) out[j] = (out[j] - lo) * s2;
    return { g: out, w: w, h: h };
  }

  /* 3. Schräglage schätzen (Grad). Projektionsprofil: Winkel mit den „schärfsten“ Zeilensummen. */
  function winkelSchaetzen(gr) {
    var g = gr.g, w = gr.w, h = gr.h, pkt = [];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x += P.spalte) if (g[y * w + x] < P.tinte) pkt.push(x, y);
    function guete(grad) {
      var a = grad * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), off = w * Math.abs(s) + 5, bins = new Float64Array(Math.ceil(h + 2 * off) + 10);
      for (var i = 0; i < pkt.length; i += 2) bins[(pkt[i + 1] * c - pkt[i] * s + off) | 0]++;
      var q = 0; for (var k = 0; k < bins.length; k++) q += bins[k] * bins[k]; return q;
    }
    var best = 0, bq = -1, a;
    for (a = -P.winkelMax; a <= P.winkelMax + 0.001; a += P.schrittGrob) { var q = guete(a); if (q > bq) { bq = q; best = a; } }
    var grob = best;
    for (a = grob - P.schrittGrob; a <= grob + P.schrittGrob; a += P.schrittFein) { var q2 = guete(a); if (q2 > bq) { bq = q2; best = a; } }
    return best;
  }

  function leinwandVon(opt) {
    if (opt && typeof opt.leinwand === 'function') return opt.leinwand;
    if (typeof OffscreenCanvas !== 'undefined' && !(typeof document !== 'undefined')) return function (w, h) { return new OffscreenCanvas(w, h); };
    return function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  }
  function alsLeinwand(gr, neu) {
    var c = neu(gr.w, gr.h), x = c.getContext('2d'), img = x.createImageData(gr.w, gr.h), d = img.data, g = gr.g;
    for (var i = 0, j = 0; j < g.length; i += 4, j++) { d[i] = d[i + 1] = d[i + 2] = g[j]; d[i + 3] = 255; }
    x.putImageData(img, 0, 0); return c;
  }
  function drehen(c, grad, neu) {
    var o = neu(c.width, c.height), x = o.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.imageSmoothingQuality = 'high';
    x.translate(o.width / 2, o.height / 2); x.rotate(grad * Math.PI / 180); x.translate(-o.width / 2, -o.height / 2); x.drawImage(c, 0, 0); return o;
  }
  function skalieren(c, f, neu) {
    if (Math.abs(f - 1) < 0.01) return c;
    var o = neu(Math.round(c.width * f), Math.round(c.height * f)), x = o.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); return o;
  }

  var jetzt = function () { return (typeof performance !== 'undefined' ? performance : Date).now(); };
  /* Zwischenbild sofort freigeben (Massenstapel: 100+ Seiten am Stück). Nie die Quelle. */
  function freigeben(c, quelle) {
    if (!c || c === quelle) return;
    try { c.width = 0; c.height = 0; } catch (_) {}
  }
  function schalter(opt) { return { farbe: opt.farbe !== false, hintergrund: opt.hintergrund !== false, gerade: opt.gerade !== false }; }
  /* Die eigentliche Rechnung, nur auf Zahlen (läuft im Hauptfaden ODER im Worker): RGBA → Grau, Papier, Winkel. */
  function rechnen(px, w, h, f) {
    var gr = grauAus({ data: px, width: w, height: h }, f.farbe);
    if (f.hintergrund) gr = hintergrund(gr);
    return { g: gr.g, winkel: f.gerade ? winkelSchaetzen(gr) : 0 };
  }
  /* Bildpunkte der Seite holen (Zwischenbild beim Skalieren gleich wieder frei). */
  function pixelHolen(quelle, opt, neu) {
    var c = opt.breite ? skalieren(quelle, opt.breite / quelle.width, neu) : quelle;
    var img = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    freigeben(c, quelle);
    return img;
  }
  function fertigstellen(g, w, h, winkel, f, neu) {
    var c = alsLeinwand({ g: g, w: w, h: h }, neu), gedreht = false;
    if (f.gerade && Math.abs(winkel) >= P.drehenAb) { var d = drehen(c, -winkel, neu); freigeben(c); c = d; gedreht = true; }
    return { leinwand: c, winkel: winkel, gedreht: gedreht };
  }

  /* Seite putzen. quelle: Leinwand (Canvas) der Seite – wird NIE verändert.
     opt: { leinwand(w,h), breite (Pixelbreite vorher, nur Familienakte-Weg), farbe/hintergrund/gerade (Vorgabe true) }
     Gibt { leinwand, winkel (geschätzt, Grad), gedreht (bool), ms } zurück. Die Leinwand gehört dem Aufrufer
     (nach dem Lesen mit freigeben() wegwerfen). */
  function putzen(quelle, opt) {
    opt = opt || {};
    var t0 = jetzt(), neu = leinwandVon(opt), f = schalter(opt);
    var img = pixelHolen(quelle, opt, neu), r = rechnen(img.data, img.width, img.height, f);
    var e = fertigstellen(r.g, img.width, img.height, r.winkel, f, neu);
    e.ms = jetzt() - t0; e.msHaupt = e.ms; e.imHintergrund = false;
    return e;
  }

  /* Dieselbe Rechnung im Worker, damit die Oberfläche bei 100+ Seiten nicht hängt. Der Worker ist DIESE Datei
     (kein Blob, passt zu „worker-src 'self'“). Im Hauptfaden bleiben nur Bildpunkte holen und das Ergebnis
     zeichnen. Geht der Worker nicht (kein Worker, Datei nicht erreichbar, Fehler), wird direkt gerechnet. */
  /* Worker über eine Blob-Adresse starten, die diese Datei nachlädt: ein Blob-Worker übernimmt die Isolation (COOP/COEP) der Seite.
     Ein Worker direkt aus der Datei wird von einer isolierten Seite blockiert, wenn die Datei selbst keine COEP-Kopfzeile trägt
     (Android-App: Isolation.java setzt sie nur für HTML; gefunden im Emulator der CI, im Browser nachgestellt). */
  function workerStarten(url) {
    try {
      var code = 'self.__lesekernUrl=' + JSON.stringify(url) + ';importScripts(self.__lesekernUrl);';
      return new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    } catch (_) { return new Worker(url); }
  }
  var eigeneUrl = null;
  try { if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) eigeneUrl = document.currentScript.src; } catch (_) {}
  var arbeiter = null, arbeiterKaputt = false, offen = {}, naechste = 1;
  function arbeiterWeg() {
    arbeiterKaputt = true;
    try { arbeiter && arbeiter.terminate(); } catch (_) {}
    arbeiter = null;
    var o = offen; offen = {};
    Object.keys(o).forEach(function (k) { o[k].nein(new Error('Worker')); });
  }
  function arbeiterHolen(url) {
    if (arbeiterKaputt || !url || typeof Worker === 'undefined') return null;
    if (arbeiter) return arbeiter;
    try { arbeiter = workerStarten(url); } catch (_) { arbeiterKaputt = true; return null; }
    arbeiter.onmessage = function (e) {
      var m = e.data; if (!m || m.seitePutzen !== FASSUNG || !offen[m.id]) return;
      var o = offen[m.id]; delete offen[m.id];
      m.fehler ? o.nein(new Error(m.fehler)) : o.ok(m);
    };
    arbeiter.onerror = function (e) { try { e.preventDefault(); } catch (_) {} arbeiterWeg(); };
    return arbeiter;
  }
  function putzenImHintergrund(quelle, opt) {
    opt = opt || {};
    var a = arbeiterHolen(opt.arbeiterUrl || eigeneUrl);
    if (!a) return Promise.resolve().then(function () { return putzen(quelle, opt); });
    var t0 = jetzt(), neu = leinwandVon(opt), f = schalter(opt);
    var img = pixelHolen(quelle, opt, neu), w = img.width, h = img.height, haupt = jetzt() - t0;
    return new Promise(function (ok, nein) {
      var id = naechste++; offen[id] = { ok: ok, nein: nein };
      a.postMessage({ seitePutzen: FASSUNG, id: id, px: img.data.buffer, w: w, h: h, f: f }, [img.data.buffer]);
      img = null;
    }).then(function (m) {
      var t1 = jetzt(), e = fertigstellen(new Uint8ClampedArray(m.g), w, h, m.winkel, f, neu);
      e.msHaupt = haupt + (jetzt() - t1); e.ms = jetzt() - t0; e.imHintergrund = true;
      return e;
    }, function () { return putzen(quelle, opt); });
  }
  // Im Worker: auf Aufträge hören (nur wenn diese Datei als Worker läuft).
  if (typeof document === 'undefined' && typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
    self.addEventListener('message', function (e) {
      var m = e.data; if (!m || m.seitePutzen !== FASSUNG) return;
      try {
        var r = rechnen(new Uint8ClampedArray(m.px), m.w, m.h, m.f);
        self.postMessage({ seitePutzen: FASSUNG, id: m.id, g: r.g.buffer, winkel: r.winkel }, [r.g.buffer]);
      } catch (err) { self.postMessage({ seitePutzen: FASSUNG, id: m.id, fehler: String((err && err.message) || err) }); }
    });
  }

  /* Schrift einer Zeile oder eines Worts (Fassung 3, Befund Familienbüro): bbox ist achsenparallel; auf einer schiefen Seite wächst ihre
     Höhe mit der Länge der Zeile. Darum zusätzlich schrift = { winkel, hoehe, breite, ecken }:
       winkel  Grad, positiv = fällt nach rechts ab (im Uhrzeigersinn, wie canvas.rotate)
       hoehe   quer zur Schrift, breite  entlang der Schrift (Bildpunkte)
       ecken   [[x, y] oben links, oben rechts, unten rechts, unten links] aus Sicht der Schrift
     Lage immer auf der ungeputzten Seite. Leser, die ihre Zeilen schon gedreht kennen (PaddleOCR), bringen schrift selbst mit. */
  function schriftAus(b) { return { winkel: 0, hoehe: b.y1 - b.y0, breite: b.x1 - b.x0, ecken: [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]] }; }
  function schriftAn(o) { if (o && !o.schrift && o.bbox && typeof o.bbox.x0 === 'number') o.schrift = schriftAus(o.bbox); }
  function schriftKopie(s) { return s && { winkel: s.winkel, hoehe: s.hoehe, breite: s.breite, ecken: s.ecken.map(function (e) { return [e[0], e[1]]; }) }; }

  /* Ergebnis der Texterkennung auf die ungeputzte Seite zurückrechnen: die Drehung um die Mitte
     wird für jeden Kasten (bbox, als umschließendes Rechteck) und jede Grundlinie (baseline) aufgehoben,
     damit Markierungen, Deckflächen und Textebene auf dem ORIGINAL stimmen. Ändert data an Ort und Stelle. */
  function zurueckrechnen(data, winkel, w, h) {
    if (!data || !winkel) return data;
    var a = winkel * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), cx = w / 2, cy = h / 2;
    function pkt(x, y) { var dx = x - cx, dy = y - cy; return [cx + dx * cs - dy * sn, cy + dx * sn + dy * cs]; }
    var gesehen = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
    function kasten(b) {
      var e = [pkt(b.x0, b.y0), pkt(b.x1, b.y0), pkt(b.x0, b.y1), pkt(b.x1, b.y1)];
      b.x0 = Math.min(e[0][0], e[1][0], e[2][0], e[3][0]); b.x1 = Math.max(e[0][0], e[1][0], e[2][0], e[3][0]);
      b.y0 = Math.min(e[0][1], e[1][1], e[2][1], e[3][1]); b.y1 = Math.max(e[0][1], e[1][1], e[2][1], e[3][1]);
    }
    function linie(l) { var p0 = pkt(l.x0, l.y0), p1 = pkt(l.x1, l.y1); l.x0 = p0[0]; l.y0 = p0[1]; l.x1 = p1[0]; l.y1 = p1[1]; }
    function gehe(o, art) {
      if (!o || typeof o !== 'object') return;
      if (gesehen) { if (gesehen.has(o)) return; gesehen.add(o); }
      if (art === 'lines' || art === 'words') schriftAn(o); // vor dem Drehen: hier ist der Kasten noch die wahre Höhe
      if (o.schrift) { o.schrift = schriftKopie(o.schrift); o.schrift.winkel += winkel; o.schrift.ecken = o.schrift.ecken.map(function (e) { return pkt(e[0], e[1]); }); }
      if (o.bbox && typeof o.bbox.x0 === 'number') kasten(o.bbox);
      if (o.baseline && typeof o.baseline.x0 === 'number') linie(o.baseline);
      ['blocks', 'paragraphs', 'lines', 'words', 'symbols'].forEach(function (k) { if (Array.isArray(o[k])) o[k].forEach(function (x) { gehe(x, k); }); });
    }
    gehe(data);
    return data;
  }

  /* Eine Tesseract.js-Arbeitskraft (worker) so umhüllen, dass recognize() geputzt liest.
     Nur Leinwände (Canvas/OffscreenCanvas) werden geputzt; Bytes, Bilder und Adressen gehen unverändert durch.
     opt.an(): true = putzen (z. B. für Proben ausschaltbar); opt.melde({ms, winkel, gedreht}). */
  function istLeinwand(q) {
    return !!q && typeof q.getContext === 'function' && q.width > 0 && q.height > 0;
  }
  /* Wortebene für alle Leser: data.woerter = [{ text, sicher (0–1), bbox {x0,y0,x1,y1} auf der Seite, zeile }],
     data.unsicher = die Wörter unter der Schwelle des Lesers, data.unsicherSchwelle, data.leser.
     Fassung 3: jede Zeile, jedes Wort und jeder Eintrag in data.woerter trägt schrift (siehe schriftAus), data.winkel = Schräglage der Seite. */
  function woerterAus(data, leser) {
    if (!data) return data;
    var woerter = [], z = 0;
    (data.blocks || []).forEach(function (b) { (b.paragraphs || []).forEach(function (p) { (p.lines || []).forEach(function (l) {
      schriftAn(l);
      (l.words || []).forEach(function (w) { schriftAn(w); var t = String(w.text || '').trim(); if (t && w.bbox) woerter.push({ text: t, sicher: Math.max(0, Math.min(1, (w.confidence || 0) / 100)), bbox: { x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }, zeile: z, schrift: schriftKopie(w.schrift) }); });
      z++; }); }); });
    var schwelle = P.unsicher[leser] != null ? P.unsicher[leser] : P.unsicher.tesseract;
    if (typeof data.winkel !== 'number') data.winkel = 0;
    data.woerter = woerter; data.unsicherSchwelle = schwelle; data.leser = leser;
    data.unsicher = woerter.filter(function (w) { return w.sicher < schwelle; });
    return data;
  }
  /* Lateinische Schrift kann PaddleOCR (latin-Modell); alles andere (z. B. rus) liest Tesseract. */
  var LATEIN = { deu: 1, eng: 1, fra: 1, ita: 1, spa: 1, por: 1, nld: 1, dan: 1, swe: 1, nor: 1, fin: 1, pol: 1, ces: 1, slk: 1, slv: 1, hrv: 1, hun: 1, ron: 1, tur: 1, cat: 1, lat: 1 };
  function lateinisch(sprachen) {
    var l = Array.isArray(sprachen) ? sprachen : String(sprachen || 'eng').split('+');
    return l.length > 0 && l.every(function (x) { return LATEIN[String(x).trim()]; });
  }
  function paddleFuer(opt) {
    var api = opt.paddle && (typeof opt.paddle === 'function' ? opt.paddle() : opt.paddle);
    if (!api || typeof api.lesen !== 'function') return null;
    if (!(opt.leser && opt.leser() === 'paddle')) return null;
    return lateinisch(opt.sprachen) ? api : null;
  }
  function umhuellen(worker, opt) {
    opt = opt || {};
    if (!worker || worker.__seitePutzen) return worker;
    var lesen = worker.recognize.bind(worker);
    var setzen = typeof worker.setParameters === 'function' ? worker.setParameters.bind(worker) : null;
    var eigenePsm = false, psmJetzt = null; // null = Vorgabe von tesseract.js
    if (setzen) worker.setParameters = function (p) {
      if (p && Object.prototype.hasOwnProperty.call(p, 'tessedit_pageseg_mode')) eigenePsm = true; // Aufrufer bestimmt selbst
      return setzen.apply(null, arguments);
    };
    function psm(soll) { // Seitenaufteilung nur setzen, wenn der Aufrufer sie nicht selbst gesetzt hat
      if (!setzen || eigenePsm || psmJetzt === soll) return Promise.resolve();
      return setzen({ tessedit_pageseg_mode: soll }).then(function () { psmJetzt = soll; });
    }
    worker.recognize = function (quelle) {
      var args = Array.prototype.slice.call(arguments);
      if (opt.an && !opt.an()) return psm(psmJetzt === null ? null : '6').then(function () { return lesen.apply(null, args); });
      if (!istLeinwand(quelle)) return psm(P.psm).then(function () { return lesen.apply(null, args); }).then(function (e) { if (e) woerterAus(e.data, 'tesseract'); return e; });
      var weg = opt.imHintergrund === false ? Promise.resolve().then(function () { return putzen(quelle, opt); }) : putzenImHintergrund(quelle, opt);
      return weg.then(function (r) {
        var paddle = paddleFuer(opt), meldung = { ms: r.ms, msHaupt: r.msHaupt, imHintergrund: r.imHintergrund, winkel: r.winkel, gedreht: r.gedreht, leser: paddle ? 'paddle' : 'tesseract' };
        var tess = function () { return psm(P.psm).then(function () { return lesen.apply(null, [r.leinwand].concat(args.slice(1))); }); };
        // „Genau“: PaddleOCR liest die geputzte Seite; geht es nicht (Modell fehlt, zu langsam, Fehler), liest Tesseract wie bisher.
        var gelesen = paddle ? paddle.lesen(r.leinwand, { frist: opt.paddleFrist }).then(function (e) { meldung.msLesen = paddle.letzte && paddle.letzte() ? paddle.letzte().ms : null; return e; }, function (err) {
          meldung.leser = 'tesseract'; meldung.ersatz = String((err && err.message) || err); return tess(); }) : tess();
        return gelesen.then(function (erg) {
          if (opt.melde) { try { opt.melde(meldung); } catch (_) {} }
          return erg;
        }).then(function (erg) {
          freigeben(r.leinwand, quelle); // Seite für Seite: geputztes Bild sofort weg
          if (r.gedreht && erg && erg.data) zurueckrechnen(erg.data, r.winkel, quelle.width, quelle.height);
          if (erg && erg.data) erg.data.winkel = r.gedreht ? r.winkel : 0;
          if (erg) woerterAus(erg.data, meldung.leser);
          return erg;
        }, function (err) { freigeben(r.leinwand, quelle); throw err; });
      }, function () { return psm(P.psm).then(function () { return lesen.apply(null, args); }); }); // Putzen scheitert → ungeputzt lesen
    };
    worker.__seitePutzen = FASSUNG;
    return worker;
  }

  /* Tesseract.createWorker umhüllen (jede neue Arbeitskraft liest geputzt).
     opt.auslassen(): true = diese Arbeitskraft NICHT umhüllen (z. B. ein Prüfkern, der unverändert bleiben muss). */
  function tesseractAnbinden(T, opt) {
    opt = opt || {};
    if (!T || T.__seitePutzen || typeof T.createWorker !== 'function') return T;
    var erzeugen = T.createWorker;
    var neu = function () {
      var ohne = false;
      try { ohne = !!(opt.auslassen && opt.auslassen()); } catch (_) {}
      var eigen = {}; for (var k in opt) eigen[k] = opt[k]; eigen.sprachen = arguments[0];
      return Promise.resolve(erzeugen.apply(T, arguments)).then(function (w) { return ohne ? w : umhuellen(w, eigen); });
    };
    try { T.createWorker = neu; } catch (_) { return T; }
    try { Object.defineProperty(T, '__seitePutzen', { value: FASSUNG }); } catch (_) {}
    return T;
  }

  /* Für Apps, die Tesseract erst bei Bedarf per <script> laden (tesseract.min.js setzt self.Tesseract):
     die Zuweisung abfangen und sofort anbinden. Ist Tesseract schon da, gleich anbinden. EIN Aufruf je App. */
  function fensterAnbinden(welt, opt) {
    var T = welt.Tesseract;
    if (T) { tesseractAnbinden(T, opt); return true; }
    try {
      Object.defineProperty(welt, 'Tesseract', {
        configurable: true, enumerable: true,
        get: function () { return T; },
        set: function (neu) { T = neu ? tesseractAnbinden(neu, opt) : neu; }
      });
      return true;
    } catch (_) { return false; }
  }

  return { FASSUNG: FASSUNG, PARAMETER: P, putzen: putzen, putzenImHintergrund: putzenImHintergrund, freigeben: freigeben, zurueckrechnen: zurueckrechnen, umhuellen: umhuellen,
    tesseractAnbinden: tesseractAnbinden, fensterAnbinden: fensterAnbinden, woerterAus: woerterAus, grauAus: grauAus, hintergrund: hintergrund, winkelSchaetzen: winkelSchaetzen };
});
