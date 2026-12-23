/* PaddleOCR-Leser („Genau“) – Teil des gemeinsamen Lesekerns, Fassung 1.
 *
 * QUELLE IST WORKFLOW PDF PRO (native/lesekern/). Nur hier ändern, dann `node tools/native/lesekern-pins.mjs --schreiben`.
 * Klaus 09.12.2026: „Ja, PaddleOCR bauen lassen.“ Grundlage: Recherche-Sitzung O (Meine-Familienakte PR #343,
 * tools/ocr-vergleich/paddle.mjs): PaddleOCR mobil + Seiten putzen = 1,4 % Zeichenfehler, 74/74 Felder (Tesseract 9,8 %).
 *
 * Rechnung wie O's paddle.mjs, nur auf onnxruntime-web (WASM) statt onnxruntime-node und ohne Netz:
 *   1. Zeilen finden: PP-OCRv4 mobil (Zeilenfinder, DB-Netz) auf höchstens 1920 px lange Seite → Wahrscheinlichkeitskarte,
 *      Schwelle 0,3 leicht verbreitert, zusammenhängende Flächen (mind. 12 Punkte, Mittel ≥ 0,5), Hauptachse, unclip 1,6.
 *   2. Zeile lesen: gerade ausgeschnitten auf 48 px Höhe → latin PP-OCRv5 mobil (kennt ä ö ü ß € §) → CTC.
 *   3. Zeilen mit Sicherheit ≥ 0,5 und Buchstabe/Ziffer, nach Lage zu Reihen sortiert (oben → unten, links → rechts).
 * Ergebnis in der Form von Tesseract.js (blocks → paragraphs → lines mit text, confidence, bbox), damit die Apps
 * unverändert weiterlesen. Modelle und onnxruntime liegen neben dieser Datei (modelle/, onnxruntime/); Herkunft und
 * Prüfsummen in HERKUNFT.json. Die ganze Rechnung läuft im Worker (diese Datei selbst) – die Oberfläche hängt nicht.
 * Sprachen: nur lateinische Schrift (Deutsch, Englisch …). Kyrillisch liest weiter Tesseract.
 */
(function (welt, fabrik) {
  var api = fabrik(welt);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else welt.WFPPaddleLeser = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, function (welt) {
  'use strict';
  var FASSUNG = 1;
  var DATEIEN = { zeilen: 'modelle/paddle-det-v4-mobil.onnx', lesen: 'modelle/paddle-latin-v5-mobil-rec.onnx', zeichen: 'modelle/paddle-latin-dict.txt', ort: 'onnxruntime/ort.wasm.min.js', ortOrdner: 'onnxruntime/', ortMjs: 'ort-wasm-simd-threaded.mjs', ortWasm: 'ort-wasm-simd-threaded.wasm' };
  var P = Object.freeze({ langeSeite: 1920, schwelle: 0.3, flaecheMin: 12, kastenMin: 0.5, achseMax: 0.35, unclip: 1.6, zeilenHoehe: 48, breiteMax: 3200, sicherMin: 0.5, reiheUeberlapp: 0.4 });
  var jetzt = function () { return (typeof performance !== 'undefined' ? performance : Date).now(); };
  /* Mehrere Rechenfäden möglich? Dieselbe Prüfung wie onnxruntime selbst: SharedArrayBuffer vorhanden und verschickbar
     (nicht nur crossOriginIsolated – manche WebViews erlauben es auch so). */
  function mehrfaden() {
    if (typeof SharedArrayBuffer === 'undefined' || typeof MessageChannel === 'undefined') return false;
    try { new MessageChannel().port1.postMessage(new SharedArrayBuffer(1)); return true; } catch (_) { return false; }
  }

  /* ================= im Worker ================= */
  var imWorker = typeof document === 'undefined' && typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope;
  if (imWorker) {
    var basis = String(self.__lesekernUrl || self.location.href).replace(/[?#].*$/, '').replace(/[^/]*$/, '');
    var bereit = null, ZEICHEN = null, sDet = null, sRec = null;
    /* Windows (WebView2): Worker, die ein Worker startet, erreichen die Dateien der App nicht – onnxruntime wartete dann ohne Ende auf seine
       Rechenfäden (gemessen 22.12.2026, seit kein Service Worker mehr einspringt). Die Fäden bekommen ihre Datei darum als Blob mit;
       das Laden der .mjs selbst bleibt der direkte Weg (die CSP dort erlaubt Blob-Worker, aber keine Blob-Skripte). */
    var innereAlsBlob = function (text) {
      var Urspruenglich = self.Worker, blob = null, ziel = basis + DATEIEN.ortOrdner + DATEIEN.ortMjs;
      self.Worker = function (u, o) { if (String(u) === ziel) u = blob || (blob = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }))); return new Urspruenglich(u, o); };
    };
    var laden = function () {
      if (bereit) return bereit;
      bereit = (function () {
        importScripts(basis + DATEIEN.ort);
        var ort = self.ort;
        ort.env.wasm.numThreads = mehrfaden() ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
        var holen = function (u, art) { return fetch(basis + u).then(function (r) { if (!r.ok) throw new Error(u + ': ' + r.status); return r[art](); }); };
        var opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
        // Mehrere Rechenfäden: onnxruntime startet sie als Worker aus seiner .mjs. Ohne eigene COEP-Kopfzeile (Android-App) würde die
        // isolierte Seite sie blockieren – darum die .mjs als Blob (erbt die Isolation). Ein Faden: normaler Weg (Windows-CSP ohne blob:).
        // Nur wenn die .mjs selbst keine COEP-Kopfzeile trägt (Android: Isolation.java setzt sie nur für HTML). Trägt sie eine
        // (Windows: Tauri setzt sie für alle Antworten), bleibt der direkte Weg – dort erlaubt die CSP keine Blob-Skripte.
        var pfade = ort.env.wasm.numThreads > 1 && self.crossOriginIsolated
          ? fetch(basis + DATEIEN.ortOrdner + DATEIEN.ortMjs).then(function (r) {
              if (!r.ok) throw new Error(DATEIEN.ortMjs + ': ' + r.status);
              var eigene = r.headers.get('cross-origin-embedder-policy');
              return r.text().then(function (t) { if (eigene) { innereAlsBlob(t); return basis + DATEIEN.ortOrdner; } return { mjs: URL.createObjectURL(new Blob([t], { type: 'text/javascript' })), wasm: basis + DATEIEN.ortOrdner + DATEIEN.ortWasm }; });
            })
          : Promise.resolve(basis + DATEIEN.ortOrdner);
        return pfade.then(function (w) { ort.env.wasm.wasmPaths = w; return Promise.all([holen(DATEIEN.zeilen, 'arrayBuffer'), holen(DATEIEN.lesen, 'arrayBuffer'), holen(DATEIEN.zeichen, 'text')]); }).then(function (x) {
          var z = x[2].split('\n').map(function (s) { return s.replace(/\r$/, ''); });
          ZEICHEN = [''].concat(z.filter(function (s, i, a) { return i < a.length - 1 || s; }), [' ']);
          return Promise.all([ort.InferenceSession.create(new Uint8Array(x[0]), opt), ort.InferenceSession.create(new Uint8Array(x[1]), opt)]);
        }).then(function (s) { sDet = s[0]; sRec = s[1]; return { threads: ort.env.wasm.numThreads }; });
      })();
      bereit.catch(function () { bereit = null; });
      return bereit;
    };
    var normieren = function (d, n) { var x = new Float32Array(3 * n); for (var i = 0; i < n; i++) for (var ch = 0; ch < 3; ch++) x[ch * n + i] = (d[i * 4 + ch] / 255 - 0.5) / 0.5; return x; };
    var zeilenFinden = function (c) {
      var ort = self.ort, f = Math.min(1, P.langeSeite / Math.max(c.width, c.height));
      var w = Math.max(32, Math.round(c.width * f / 32) * 32), h = Math.max(32, Math.round(c.height * f / 32) * 32);
      var k = new OffscreenCanvas(w, h), kx = k.getContext('2d'); kx.imageSmoothingQuality = 'high'; kx.drawImage(c, 0, 0, w, h);
      var n = w * h, x = normieren(kx.getImageData(0, 0, w, h).data, n); k.width = k.height = 0;
      return sDet.run({ [sDet.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, h, w]) }).then(function (aus) {
        var p = aus[sDet.outputNames[0]].data, b = new Uint8Array(n), S = P.schwelle, y, xx, i;
        for (y = 0; y < h; y++) for (xx = 0; xx < w; xx++) { i = y * w + xx; if (p[i] > S || (xx + 1 < w && p[i + 1] > S) || (y + 1 < h && p[i + w] > S) || (xx + 1 < w && y + 1 < h && p[i + w + 1] > S)) b[i] = 1; }
        var marke = new Int32Array(n), stapel = new Int32Array(n), kasten = [], nr = 0;
        for (var i0 = 0; i0 < n; i0++) {
          if (!b[i0] || marke[i0]) continue;
          nr++; var sp = 0, cnt = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, ps = 0, pts = [];
          stapel[sp++] = i0; marke[i0] = nr;
          while (sp) {
            var ii = stapel[--sp], yy = (ii / w) | 0, x2 = ii - yy * w; cnt++; sx += x2; sy += yy; sxx += x2 * x2; syy += yy * yy; sxy += x2 * yy; ps += p[ii]; pts.push(x2, yy);
            var nb = [ii - 1, ii + 1, ii - w, ii + w];
            for (var q0 = 0; q0 < 4; q0++) { var j = nb[q0]; if (j < 0 || j >= n || !b[j] || marke[j]) continue; if ((j === ii - 1 && x2 === 0) || (j === ii + 1 && x2 === w - 1)) continue; marke[j] = nr; stapel[sp++] = j; }
          }
          if (cnt < P.flaecheMin || ps / cnt < P.kastenMin) continue;
          var mx = sx / cnt, my = sy / cnt, cxx = sxx / cnt - mx * mx, cyy = syy / cnt - my * my, cxy = sxy / cnt - mx * my;
          var a = 0.5 * Math.atan2(2 * cxy, cxx - cyy); if (Math.abs(a) > P.achseMax) a = 0;
          var ca = Math.cos(a), sa = Math.sin(a), u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
          for (var q = 0; q < pts.length; q += 2) { var dx = pts[q] - mx, dy = pts[q + 1] - my, u = dx * ca + dy * sa, v = -dx * sa + dy * ca; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
          var L = u1 - u0 + 1, H = v1 - v0 + 1; if (Math.min(L, H) < 3) continue;
          var dist = (L * H * P.unclip) / (2 * (L + H)); L += 2 * dist; H += 2 * dist;
          var cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
          kasten.push({ cx: mx + cu * ca - cv * sa, cy: my + cu * sa + cv * ca, L: L, H: H, a: a });
        }
        var fx = c.width / w, fy = c.height / h;
        return kasten.map(function (k2) { return { cx: k2.cx * fx, cy: k2.cy * fy, L: k2.L * fx, H: k2.H * fy, a: k2.a }; });
      });
    };
    var zeileLesen = function (c, k, z) {
      var ort = self.ort, H = P.zeilenHoehe, W = Math.max(16, Math.min(P.breiteMax, Math.round(k.L / k.H * H)));
      z.width = W; z.height = H; var zx = z.getContext('2d');
      zx.setTransform(1, 0, 0, 1, 0, 0); zx.fillStyle = '#fff'; zx.fillRect(0, 0, W, H); zx.imageSmoothingQuality = 'high';
      zx.setTransform(W / k.L, 0, 0, H / k.H, W / 2, H / 2); zx.rotate(-k.a); zx.translate(-k.cx, -k.cy); zx.drawImage(c, 0, 0);
      var x = normieren(zx.getImageData(0, 0, W, H).data, W * H);
      return sRec.run({ [sRec.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, H, W]) }).then(function (r) {
        var aus = r[sRec.outputNames[0]], T = aus.dims[1], C = aus.dims[2], p = aus.data, text = '', letzte = -1, sumc = 0, nc = 0, zeichen = [];
        for (var t = 0; t < T; t++) { var best = 0, bv = -1; for (var j = 0; j < C; j++) { var v = p[t * C + j]; if (v > bv) { bv = v; best = j; } }
          if (best !== 0 && best !== letzte) { var ch = ZEICHEN[best] != null ? ZEICHEN[best] : ''; text += ch; sumc += bv; nc++; zeichen.push([ch, t, bv]); } letzte = best; }
        // Wörter: Zeichen zwischen Leerzeichen; Sicherheit = schwächstes Zeichen (trennt Verleser besser als das Mittel, gemessen), Lage = Anteil der Zeilenbreite
        var woerter = [], w = null;
        zeichen.forEach(function (z) {
          if (z[0] === ' ' || !z[0]) { w = null; return; }
          if (!w) { w = { text: '', s: 0, n: 0, m: 1, a: z[1], b: z[1] }; woerter.push(w); }
          w.text += z[0]; w.s += z[2]; w.n++; w.m = Math.min(w.m, z[2]); w.b = z[1];
        });
        return { text: text.trim(), sicher: nc ? sumc / nc : 0, woerter: woerter.map(function (x) { return { text: x.text, sicher: x.m, mittel: x.s / x.n, von: x.a / T, bis: (x.b + 1) / T }; }) };
      });
    };
    var seiteLesen = function (m) {
      var t0 = jetzt(), c = new OffscreenCanvas(m.w, m.h);
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.px), m.w, m.h), 0, 0);
      return laden().then(function (info) {
        var t1 = jetzt();
        return zeilenFinden(c).then(function (kaesten) {
          var t2 = jetzt(), z = new OffscreenCanvas(16, P.zeilenHoehe), zeilen = [], kette = Promise.resolve();
          kaesten.forEach(function (k) { kette = kette.then(function () { return zeileLesen(c, k, z).then(function (r) { if (r.text && r.sicher >= P.sicherMin && /[\p{L}\p{N}]/u.test(r.text)) zeilen.push({ text: r.text, sicher: r.sicher, woerter: r.woerter, k: k }); }); }); });
          return kette.then(function () {
            c.width = c.height = 0; z.width = z.height = 0;
            return { zeilen: zeilen, ms: { laden: t1 - t0, zeilen: t2 - t1, lesen: jetzt() - t2 }, kaesten: kaesten.length, threads: info.threads };
          });
        });
      });
    };
    self.addEventListener('message', function (e) {
      var m = e.data; if (!m || m.paddleLeser !== FASSUNG) return;
      (m.art === 'laden' ? laden() : seiteLesen(m)).then(function (r) { self.postMessage({ paddleLeser: FASSUNG, id: m.id, ok: r }); },
        function (err) { self.postMessage({ paddleLeser: FASSUNG, id: m.id, fehler: String((err && err.message) || err) }); });
    });
    return { FASSUNG: FASSUNG };
  }

  /* ================= im Hauptfaden ================= */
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
  var arbeiter = null, offen = {}, naechste = 1, letzte = null;
  function beenden(grund) {
    try { arbeiter && arbeiter.terminate(); } catch (_) {}
    arbeiter = null;
    var o = offen; offen = {};
    Object.keys(o).forEach(function (k) { o[k].nein(new Error(grund || 'PaddleOCR beendet')); });
  }
  function auftrag(nachricht, frist, transfer) {
    if (!arbeiter) {
      if (!eigeneUrl || typeof Worker === 'undefined') return Promise.reject(new Error('PaddleOCR: kein Worker'));
      arbeiter = workerStarten(eigeneUrl);
      arbeiter.onmessage = function (e) { var m = e.data; if (!m || m.paddleLeser !== FASSUNG || !offen[m.id]) return; var o = offen[m.id]; delete offen[m.id]; clearTimeout(o.uhr); m.fehler ? o.nein(new Error(m.fehler)) : o.ok(m.ok); };
      arbeiter.onerror = function (e) { try { e.preventDefault(); } catch (_) {} beenden('PaddleOCR: Worker-Fehler'); };
    }
    return new Promise(function (ok, nein) {
      var id = naechste++;
      offen[id] = { ok: ok, nein: nein, uhr: setTimeout(function () { beenden('PaddleOCR: Zeit abgelaufen (' + Math.round(frist / 1000) + ' s)'); }, frist) };
      nachricht.paddleLeser = FASSUNG; nachricht.id = id;
      arbeiter.postMessage(nachricht, transfer || []);
    });
  }
  /* schrift = { winkel, hoehe, breite, ecken } wie in seite-putzen.js (Fassung 3): Punkte, die der Schrift folgen, im gedrehten Rahmen umschlossen */
  function schriftUm(punkte, a) {
    var ca = Math.cos(a), sa = Math.sin(a), u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    punkte.forEach(function (p) { var u = p[0] * ca + p[1] * sa, v = -p[0] * sa + p[1] * ca; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); });
    return { winkel: a * 180 / Math.PI, hoehe: v1 - v0, breite: u1 - u0, ecken: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(function (e) { return [e[0] * ca - e[1] * sa, e[0] * sa + e[1] * ca]; }) };
  }
  function eckenVon(k, u0, u1, a) { var ca = Math.cos(a), sa = Math.sin(a); return [[u0, -k.H / 2], [u1, -k.H / 2], [u1, k.H / 2], [u0, k.H / 2]].map(function (e) { return [k.cx + e[0] * ca - e[1] * sa, k.cy + e[0] * sa + e[1] * ca]; }); }
  /* Winkel der Schrift je Teil. Bei kurzen Stücken schwankt der Winkel des Zeilenfinders um gut 1° (gemessen: „Zeile 5 Betrag“ 2,8° statt 1,5°);
     sie bekommen den Winkel der langen Zeilen der Seite, außer sie stehen wirklich anders (Stempel, mehr als 3°). Nur für schrift – Lesen und bbox
     rechnen weiter mit k.a. */
  function schriftWinkel(zeilen) {
    var lang = zeilen.filter(function (z) { return z.k.L >= z.k.H * 10; }).sort(function (a, b) { return a.k.a - b.k.a; }), halb = lang.reduce(function (n, z) { return n + z.k.L; }, 0) / 2, seite = null;
    lang.some(function (z) { halb -= z.k.L; seite = z.k.a; return halb <= 0; }); // Median, nach Länge gewichtet
    return function (k) { return seite == null || k.L >= k.H * 10 || Math.abs(k.a - seite) > 3 * Math.PI / 180 ? k.a : seite; };
  }
  /* Winkel der ganzen Reihe: Gerade durch die Mitte des ersten und letzten Teils, wenn sie weit genug auseinander liegen */
  function reihenWinkel(teile, winkel) {
    var a = teile[0].k, b = teile[teile.length - 1].k; if (b.cx - a.cx > Math.max(a.H, b.H) * 10) return Math.atan2(b.cy - a.cy, b.cx - a.cx);
    return winkel(teile.reduce(function (m, t) { return t.k.L > m.k.L ? t : m; }).k);
  }
  /* Zeilen (Lage im Bild) → Form von Tesseract.js: Reihen nach Lage, je Reihe eine Zeile. */
  function alsTesseract(zeilen) {
    zeilen.sort(function (a, b) { return a.k.cy - b.k.cy; });
    var winkel = schriftWinkel(zeilen);
    var reihen = [];
    zeilen.forEach(function (z) {
      var r = null; for (var i = 0; i < reihen.length; i++) if (Math.abs(reihen[i].cy - z.k.cy) < Math.min(reihen[i].h, z.k.H) * P.reiheUeberlapp) { r = reihen[i]; break; }
      if (r) r.teile.push(z); else reihen.push({ cy: z.k.cy, h: z.k.H, teile: [z] });
    });
    reihen.sort(function (a, b) { return a.cy - b.cy; });
    var lines = reihen.map(function (r) {
      r.teile.sort(function (a, b) { return (a.k.cx - a.k.L / 2) - (b.k.cx - b.k.L / 2); });
      var bb = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, s = 0;
      r.teile.forEach(function (t) {
        var k = t.k, ca = Math.abs(Math.cos(k.a)), sa = Math.abs(Math.sin(k.a)), hw = (k.L * ca + k.H * sa) / 2, hh = (k.L * sa + k.H * ca) / 2;
        bb.x0 = Math.min(bb.x0, k.cx - hw); bb.x1 = Math.max(bb.x1, k.cx + hw); bb.y0 = Math.min(bb.y0, k.cy - hh); bb.y1 = Math.max(bb.y1, k.cy + hh); s += t.sicher;
      });
      // Wörter: Lage aus dem Zeitschritt der Zeichen entlang der (gedrehten) Zeile, Sicherheit aus den Erkennungswerten
      var words = [];
      r.teile.forEach(function (t) {
        var k = t.k, ca = Math.cos(k.a), sa = Math.sin(k.a);
        (t.woerter || []).forEach(function (w) {
          var u0 = -k.L / 2 + w.von * k.L, u1 = -k.L / 2 + w.bis * k.L, b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
          [[u0, -k.H / 2], [u1, -k.H / 2], [u0, k.H / 2], [u1, k.H / 2]].forEach(function (e) {
            var x = k.cx + e[0] * ca - e[1] * sa, y = k.cy + e[0] * sa + e[1] * ca;
            b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y);
          });
          words.push({ text: w.text, confidence: Math.round(w.sicher * 1000) / 10, bbox: b, schrift: schriftUm(eckenVon(k, u0, u1, winkel(k)), winkel(k)) });
        });
      });
      return { text: r.teile.map(function (t) { return t.text; }).join(' '), confidence: Math.round(s / r.teile.length * 1000) / 10, bbox: bb, words: words, schrift: schriftUm([].concat.apply([], r.teile.map(function (t) { return eckenVon(t.k, -t.k.L / 2, t.k.L / 2, winkel(t.k)); })), reihenWinkel(r.teile, winkel)) };
    });
    var umfang = function (ls) { var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; ls.forEach(function (l) { b.x0 = Math.min(b.x0, l.bbox.x0); b.y0 = Math.min(b.y0, l.bbox.y0); b.x1 = Math.max(b.x1, l.bbox.x1); b.y1 = Math.max(b.y1, l.bbox.y1); }); return ls.length ? b : { x0: 0, y0: 0, x1: 0, y1: 0 }; };
    var text = lines.map(function (l) { return l.text; }).join('\n');
    return { text: text ? text + '\n' : '', blocks: lines.length ? [{ text: text, bbox: umfang(lines), paragraphs: [{ text: text, bbox: umfang(lines), lines: lines }] }] : [], leser: 'paddle' };
  }
  /* Eine Seite lesen. quelle: Leinwand (Canvas). Ergebnis: { data } wie Tesseract.js recognize. */
  function lesen(quelle, opt) {
    opt = opt || {};
    var t0 = jetzt(), w = quelle.width, h = quelle.height, img = quelle.getContext('2d').getImageData(0, 0, w, h), haupt = jetzt() - t0;
    return auftrag({ art: 'lesen', px: img.data.buffer, w: w, h: h }, opt.frist || 120000, [img.data.buffer]).then(function (r) {
      letzte = { ms: jetzt() - t0, msHaupt: haupt, teile: r.ms, kaesten: r.kaesten, threads: r.threads };
      return { data: alsTesseract(r.zeilen) };
    });
  }
  function vorbereiten(opt) { return auftrag({ art: 'laden' }, (opt && opt.frist) || 120000); }
  return { FASSUNG: FASSUNG, DATEIEN: DATEIEN, PARAMETER: P, lesen: lesen, vorbereiten: vorbereiten, beenden: beenden, alsTesseract: alsTesseract,
    url: function () { return eigeneUrl; }, mehrfaden: mehrfaden, letzte: function () { return letzte; } };
});
