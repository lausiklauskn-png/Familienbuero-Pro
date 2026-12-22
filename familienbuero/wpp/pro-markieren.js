/* Markieren und Radieren als echte PDF-Anmerkungen (Bausitzung WPP-B2, 21.12.2026; Klaus' Entwurf „Dokument mit Werkzeugen“).
 *
 * In keiner App von Klaus gab es das – darum neu, als eigener Baustein, damit andere Apps ihn später byte-gleich übernehmen können.
 * Quelle ist dieses Repo (native/pro-markieren.js + .css). Keine Abhängigkeit vom Kern; die App reicht hinein, was sie hat.
 *
 *   • Textmarker in 5 Farben (Gelb, Grün, Blau, Rosa, Orange) und Unterstreichen – über erkanntem Text: Wort-Rahmen aus der
 *     Textschicht oder der Texterkennung, Stücke der Form [text, x%, y%, w%, h%] (wie der Seitentext der Workflow-PDF-Bibliothek).
 *   • Gespeichert als /Highlight bzw. /Underline-Anmerkung mit QuadPoints, Farbe, eigenem Erscheinungsbild (Multiplizieren) und
 *     Kennung /NM „wpp-mark-…“ – andere PDF-Programme zeigen sie. Der Inhalt der Seite (Content-Stream) bleibt Byte für Byte.
 *   • Radieren: eine Markierung antippen → weg; „Rückgängig“ setzt genau dieselbe Anmerkung wieder ein.
 *   • Lage über die Matrix der Anzeige je Seite (pdf.js-Viewport bei Maßstab 1: [a b c d e f]) – gedrehte Seiten stimmen.
 *
 * Reine Rechnung (ohne DOM) oben, Oberfläche (Ziehen über Wörter, Antippen zum Radieren) unten.
 * Gegenprobe-Schalter (nur Proben): window.__markOhneAp (kein Erscheinungsbild), window.__markInhalt (verändert den Seiteninhalt),
 *   window.__markRadierenTot (Radieren entfernt nichts), window.__markRueckTot (Rückgängig setzt nichts zurück).
 *
 * Fassung 3 (Abnahme HS-WPP, 21.12.2026): jeder Schritt ist ein Auftrag und trägt die Kennung SEINES Dokuments. Eine Warteschlange
 *   arbeitet sie der Reihe nach ab; schnelle Striche gehen nicht verloren und sind sofort zu sehen. Vor dem Speichern wird geprüft, ob noch
 *   dasselbe Dokument mit demselben Stand offen ist. Rückgängig (Hinweis und Strg+Z) gilt nur für das Dokument, zu dem der Schritt gehört.
 * Fassung 4.1 (Eil-Fassung aus 3 mit „PDF ohne Reste“, 22.12.2026; Farbleiste, Notizzettel und schiefe Scans der Fassungen 4 bis 6 des
 *   Sammelstands fehlen, die Behebungen aus dessen 5 und 7 sind drin):
 *   kein Strich geht verloren. Ein Strich gehört vom Aufsetzen an zu seinem Dokument, samt Seiten und Bytes. Scheitert das Lesen des Seitentexts
 *   (die PDF wurde gerade ersetzt), wird es wiederholt statt „kein Text“ zu melden. Bricht das System den Finger ab, gilt der gezogene Strich.
 *   Wartende Schritte liegen, bis sie gespeichert sind, in o.notstand der App und werden nach einem Abbruch beim nächsten Start nachgetragen;
 *   was sich nicht speichern lässt, bleibt vorgemerkt und wird über o.geblieben genannt. Ein Zug ins Leere gilt bis zum Zeilenende.
 */
(function () {
  'use strict';
  if (window.WFPMarkieren) return;
  var FASSUNG = 4.1, PROGRAMM = 'Workflow PDF Pro'; // 4: ein entferntes Zeichen geht samt Notiztext aus der Datei; 4.1: dazu kein verlorener Strich (22.12.2026)
  var FARBEN = [
    { name: 'Gelb', css: '#ffe066', rgb: [1, 0.878, 0.4] },
    { name: 'Grün', css: '#8ce99a', rgb: [0.549, 0.914, 0.604] },
    { name: 'Blau', css: '#74c0fc', rgb: [0.455, 0.753, 0.988] },
    { name: 'Rosa', css: '#f783ac', rgb: [0.969, 0.514, 0.675] },
    { name: 'Orange', css: '#ffa94d', rgb: [1, 0.663, 0.302] }
  ];
  var r2 = function (v) { return Math.round(v * 100) / 100; };

  /* ---------- Rechnung ---------- */
  /* Stücke → Wörter: ein Stück der Textschicht ist oft eine ganze Zeile; die Wörter bekommen ihren Anteil nach Zeichen
     (wie trefferRahmen im PDF-Leser der Familienakte). */
  function woerter(stuecke) {
    var out = [];
    (stuecke || []).forEach(function (s) {
      if (!s || typeof s[0] !== 'string') return;
      var t = s[0], x = +s[1], y = +s[2], w = +s[3], h = +s[4], n = Math.max(1, t.length);
      if (!(w > 0 && h > 0)) return;
      var re = /\S+/g, m;
      while ((m = re.exec(t))) out.push({ text: m[0], x: x + w * m.index / n, y: y, w: Math.max(0.3, w * m[0].length / n), h: h });
    });
    return out;
  }
  function schneidet(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
  /* Auswahl wie in einem Lesegerät: vom Wort am Anfang des Zugs bis zum Wort am Ende, in Lesereihenfolge; gezeichnet je Zeile ein Rahmen. */
  function zeilen(ws) {
    var sortiert = ws.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; }), z = [];
    sortiert.forEach(function (w) {
      var letzte = z[z.length - 1];
      if (letzte && Math.abs((letzte.y + letzte.h / 2) - (w.y + w.h / 2)) < Math.max(letzte.h, w.h) * 0.5) letzte.ws.push(w);
      else z.push({ y: w.y, h: w.h, ws: [w] });
    });
    z.forEach(function (l) { l.ws.sort(function (a, b) { return a.x - b.x; }); });
    return z;
  }
  function naechstes(ws, p) {
    var best = null, bd = Infinity;
    ws.forEach(function (w, i) { var dx = Math.max(w.x - p.x, 0, p.x - (w.x + w.w)), dy = Math.max(w.y - p.y, 0, p.y - (w.y + w.h)), d = dx * dx + dy * dy * 4; if (d < bd) { bd = d; best = i; } });
    return bd < 9 ? best : null; // höchstens ~3 % daneben
  }
  /* Ein Punkt im Leeren (mehr als ~3 % neben dem nächsten Wort), wie in einem Lesegerät: neben einer Zeile ihr Anfang oder Ende, in einer
     Lücke das zuletzt überstrichene Wort; darunter das Ende der Zeile darüber, darüber der Anfang der Zeile darunter. Nie eine Zeile, die
     der Zug nicht erreicht hat. */
  function imLeeren(z, p, andere) {
    var mitte = function (l) { return l.y + l.h / 2; }, l = null;
    z.forEach(function (x) { if (Math.abs(mitte(x) - p.y) <= x.h * 0.9 && (!l || Math.abs(mitte(x) - p.y) < Math.abs(mitte(l) - p.y))) l = x; });
    if (!l) {
      var drunter = z.filter(function (x) { return mitte(x) > p.y; }), drueber = z.filter(function (x) { return mitte(x) <= p.y; });
      if (p.y > andere.y ? drueber.length : !drunter.length) { l = drueber[drueber.length - 1]; return l.ws[l.ws.length - 1]; }
      return drunter[0].ws[0];
    }
    var links = l.ws.filter(function (w) { return w.x + w.w / 2 <= p.x; }), rechts = l.ws.filter(function (w) { return w.x + w.w / 2 > p.x; });
    if (!links.length) return rechts[0]; if (!rechts.length) return links[links.length - 1];
    var vorwaerts = Math.abs(andere.y - p.y) > l.h * 0.9 ? andere.y < p.y : andere.x < p.x; // der Zug kommt von vorn: das Wort vor der Lücke
    return vorwaerts ? links[links.length - 1] : rechts[0];
  }
  /* Streift ein Zug, der im Leeren beginnt und endet, überhaupt Text? */
  function streift(ws, a, b) {
    for (var i = 0; i <= 100; i++) { var x = a.x + (b.x - a.x) * i / 100, y = a.y + (b.y - a.y) * i / 100; if (ws.some(function (w) { return x >= w.x && x <= w.x + w.w && y >= w.y - w.h * 0.3 && y <= w.y + w.h * 1.3; })) return true; }
    return false;
  }
  function auswahl(ws, von, bis) {
    if (!ws.length) return [];
    var z = zeilen(ws), folge = []; z.forEach(function (l) { l.ws.forEach(function (w) { folge.push(w); }); });
    var a = naechstes(folge, von), b = naechstes(folge, bis || von);
    if (a == null && b == null && !(bis && streift(ws, von, bis))) return [];
    if (window.__markNurErstesWort) { if (a == null) a = b; if (b == null) b = a; if (a == null) return []; } // nur Gegenprobe: alter Stand
    if (a == null) a = folge.indexOf(imLeeren(z, von, bis || von)); if (b == null) b = folge.indexOf(imLeeren(z, bis || von, von));
    var lo = Math.min(a, b), hi = Math.max(a, b), gewaehlt = folge.slice(lo, hi + 1);
    return zeilen(gewaehlt).map(function (l) {
      var x0 = Math.min.apply(null, l.ws.map(function (w) { return w.x; })), x1 = Math.max.apply(null, l.ws.map(function (w) { return w.x + w.w; }));
      var y0 = Math.min.apply(null, l.ws.map(function (w) { return w.y; })), y1 = Math.max.apply(null, l.ws.map(function (w) { return w.y + w.h; }));
      return { x: r2(x0), y: r2(y0), w: r2(x1 - x0), h: r2(y1 - y0), text: l.ws.map(function (w) { return w.text; }).join(' ') };
    });
  }
  /* Anzeige (Prozent) ↔ PDF-Raum über die Viewport-Matrix t der Seite bei Maßstab 1 (Breite w, Höhe h der Anzeige). */
  function zuPdf(t, X, Y) { var a = t[0], b = t[1], c = t[2], d = t[3], e = t[4], f = t[5], det = a * d - b * c; return [(d * (X - e) - c * (Y - f)) / det, (-b * (X - e) + a * (Y - f)) / det]; }
  function zuAnzeige(t, x, y) { return [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]]; }
  function quad(seite, r) {
    var X = r.x / 100 * seite.w, Y = r.y / 100 * seite.h, W = r.w / 100 * seite.w, H = r.h / 100 * seite.h;
    var ol = zuPdf(seite.t, X, Y), or = zuPdf(seite.t, X + W, Y), ul = zuPdf(seite.t, X, Y + H), ur = zuPdf(seite.t, X + W, Y + H);
    return ol.concat(or, ul, ur); // QuadPoints: oben links, oben rechts, unten links, unten rechts (wie Acrobat)
  }
  function quadZuRahmen(seite, q) {
    var xs = [], ys = [];
    for (var i = 0; i < 8; i += 2) { var p = zuAnzeige(seite.t, q[i], q[i + 1]); xs.push(p[0]); ys.push(p[1]); }
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    return { x: r2(x0 / seite.w * 100), y: r2(y0 / seite.h * 100), w: r2((x1 - x0) / seite.w * 100), h: r2((y1 - y0) / seite.h * 100) };
  }
  function farbeVon(rgb) {
    if (!rgb || rgb.length < 3) return FARBEN[0];
    var best = FARBEN[0], bd = Infinity;
    FARBEN.forEach(function (f) { var d = 0; for (var i = 0; i < 3; i++) d += Math.pow(f.rgb[i] - rgb[i], 2); if (d < bd) { bd = d; best = f; } });
    return best;
  }
  var neueKennung = function () { return 'wpp-mark-' + (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)); };
  var zahl = function (v) { return (Math.round(v * 1000) / 1000).toString(); };

  /* Erscheinungsbild: Highlight = gefüllte Vierecke (Multiplizieren, damit die Schrift lesbar bleibt), Underline = Linie unten. */
  function erscheinung(art, quads, rgb) {
    var s = '/GS0 gs ' + rgb.map(zahl).join(' ') + (art === 'Highlight' ? ' rg\n' : ' RG\n');
    for (var i = 0; i < quads.length; i += 8) {
      var q = quads.slice(i, i + 8);
      if (art === 'Highlight') s += zahl(q[0]) + ' ' + zahl(q[1]) + ' m ' + zahl(q[2]) + ' ' + zahl(q[3]) + ' l ' + zahl(q[6]) + ' ' + zahl(q[7]) + ' l ' + zahl(q[4]) + ' ' + zahl(q[5]) + ' l h f\n';
      else {
        var dx = q[0] - q[4], dy = q[1] - q[5], hoehe = Math.hypot(dx, dy) || 10, d = Math.max(0.6, hoehe * 0.07), k = art === 'StrikeOut' ? 0.5 : 0.08;
        if (art === 'Squiggly') { var n = 12, sx = (q[6] - q[4]) / n, sy = (q[7] - q[5]) / n; s += zahl(d) + ' w ' + zahl(q[4] + dx * 0.05) + ' ' + zahl(q[5] + dy * 0.05) + ' m '; for (var z = 1; z <= n; z++) { var hub = z % 2 ? 0.12 : 0.02; s += zahl(q[4] + sx * z + dx * hub) + ' ' + zahl(q[5] + sy * z + dy * hub) + ' l '; } s += 'S\n'; continue; }
        var ax = q[4] + dx * k, ay = q[5] + dy * k, bx = q[6] + dx * k, by = q[7] + dy * k;
        s += zahl(d) + ' w ' + zahl(ax) + ' ' + zahl(ay) + ' m ' + zahl(bx) + ' ' + zahl(by) + ' l S\n';
      }
    }
    return s;
  }
  function huelle(quads) {
    var xs = [], ys = []; for (var i = 0; i < quads.length; i += 2) { xs.push(quads[i]); ys.push(quads[i + 1]); }
    return [Math.min.apply(null, xs) - 1, Math.min.apply(null, ys) - 1, Math.max.apply(null, xs) + 1, Math.max.apply(null, ys) + 1];
  }
  function pdfDatum(d) { var p = function (n) { return String(n).padStart(2, '0'); }; return 'D:' + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + 'Z'; }

  var ARTEN = ['Highlight', 'Underline', 'StrikeOut', 'Squiggly'];
  /* Fügt eine Anmerkung ein. m = { seite, art: 'Highlight'|'Underline'|'StrikeOut'|'Squiggly', farbe: Name, rahmen: [{x,y,w,h} in %], notiz?, titel?, id? },
     seiten = [{w,h,t}] der Anzeige. */
  async function einfuegen(bytes, seiten, m) { return mehrereEinfuegen(bytes, seiten, [m]).then(function (r) { return { bytes: r.bytes, id: r.ids[0] }; }); }
  async function mehrereEinfuegen(bytes, seiten, liste) {
    var L = window.PDFLib, doc = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }), ctx = doc.context, ids = [];
    liste.forEach(function (m) {
      var page = doc.getPage(m.seite), info = seiten[m.seite];
      var f = FARBEN.find(function (x) { return x.name === m.farbe; }) || FARBEN[0], id = m.id || neueKennung(); ids.push(id);
      var dict;
      if (m.art === 'Text') dict = notizDict(L, ctx, page, info, m, f, id);
      else {
        var art = ARTEN.indexOf(m.art) >= 0 ? m.art : 'Highlight';
        var quads = []; m.rahmen.forEach(function (r) { quads = quads.concat(quad(info, r)); });
        var rect = huelle(quads);
        dict = { Type: 'Annot', Subtype: art, Rect: rect, QuadPoints: quads, C: f.rgb, F: 4, NM: L.PDFString.of(id), T: L.PDFString.of(m.titel || PROGRAMM), M: L.PDFString.of(pdfDatum(new Date())),
          Contents: L.PDFHexString.fromText(m.notiz != null ? m.notiz : m.rahmen.map(function (r) { return r.text || ''; }).join(' ').slice(0, 500)), P: page.ref };
        if (art === 'Highlight') dict.CA = 1;
        if (!window.__markOhneAp) {
          var gs = ctx.obj({ Type: 'ExtGState', BM: art === 'Highlight' ? 'Multiply' : 'Normal', CA: 1, ca: 1 });
          dict.AP = { N: ctx.register(ctx.stream(erscheinung(art, quads, f.rgb), { Type: 'XObject', Subtype: 'Form', BBox: rect, Resources: { ExtGState: { GS0: gs } } })) };
        }
        if (m.notizGesetzt) dict.WPPNotiz = L.PDFBool.True;
      }
      page.node.addAnnot(ctx.register(ctx.obj(dict)));
      if (window.__markInhalt) page.drawRectangle({ x: 1, y: 1, width: 4, height: 4 }); // nur Gegenprobe
    });
    return { bytes: await doc.save({ useObjectStreams: false }), ids: ids };
  }
  /* Notiz (Klaus: am RAND der Seite, nicht über Text, mit kurzem Strich zur Stelle): /Text-Anmerkung, Symbol am linken bzw. rechten Rand,
     die Stelle steht als /WPPAnker [x% y%] darin (andere Programme zeigen das Notiz-Symbol am Rand und den Text). */
  var NOTIZ_PT = 16;
  function notizLage(info, anker, woerter) {
    var links = anker.x < 50, br = NOTIZ_PT / info.w * 100, hh = NOTIZ_PT / info.h * 100;
    var textL = 100, textR = 0; (woerter || []).forEach(function (w) { if (Math.abs(w.y - anker.y) < 15) { textL = Math.min(textL, w.x); textR = Math.max(textR, w.x + w.w); } });
    var x = links ? Math.max(0.5, Math.min(2, textL - br - 1)) : Math.min(100 - br - 0.5, Math.max(98 - br, textR + 1));
    if (window.__markNotizMitte) x = anker.x; // nur Gegenprobe: Notiz über dem Text
    return { x: x, y: Math.max(0, Math.min(100 - hh, anker.y - hh / 2)), w: br, h: hh, links: links };
  }
  function notizDict(L, ctx, page, info, m, f, id) {
    var r = m.rahmen && m.rahmen[0] || notizLage(info, m.anker, m.woerter), X = r.x / 100 * info.w, Y = r.y / 100 * info.h;
    var a = zuPdf(info.t, X, Y), b = zuPdf(info.t, X + r.w / 100 * info.w, Y + r.h / 100 * info.h);
    var rect = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
    var dict = { Type: 'Annot', Subtype: 'Text', Rect: rect, Name: 'Comment', C: f.rgb, F: 4 | 8 | 16, NM: L.PDFString.of(id), T: L.PDFString.of(m.titel || PROGRAMM),
      M: L.PDFString.of(pdfDatum(new Date())), Contents: L.PDFHexString.fromText(m.notiz || ''), P: page.ref, Open: false };
    if (m.anker) dict.WPPAnker = [Math.round(m.anker.x * 100) / 100, Math.round(m.anker.y * 100) / 100];
    if (!window.__markOhneAp) {
      var w = rect[2] - rect[0], h = rect[3] - rect[1], c = f.rgb.map(zahl).join(' ');
      var ap = c + ' rg 0.2 0.2 0.2 RG 0.8 w 0.5 0.5 ' + zahl(w - 1) + ' ' + zahl(h - 1) + ' re B 0.2 0.2 0.2 rg ' + [0.3, 0.5, 0.7].map(function (k) { return zahl(w * 0.2) + ' ' + zahl(h * k) + ' ' + zahl(w * 0.6) + ' 0.8 re f'; }).join(' ');
      dict.AP = { N: ctx.register(ctx.stream(ap, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, w, h] })) };
    }
    return dict;
  }
  function nmVon(L, d) { var v = d.lookup(L.PDFName.of('NM')); try { return v ? v.decodeText() : ''; } catch (_) { return ''; } }
  function textVon(L, d, k) { var v = d.lookup(L.PDFName.of(k)); try { return v ? v.decodeText() : ''; } catch (_) { return ''; } }
  function zahlen(arr) { var out = []; if (!arr || typeof arr.size !== 'function') return out; for (var i = 0; i < arr.size(); i++) { var n = arr.lookup(i); out.push(n && typeof n.asNumber === 'function' ? n.asNumber() : NaN); } return out; }
  var MARKEN = ARTEN.concat(['Text']);
  function subtyp(L, d) { var st = d.lookup(L.PDFName.of('Subtype')); return st && st.asString ? st.asString().replace('/', '') : ''; }
  /* Alle Text-Markierungen und Notizen lesen – eigene und fremde (Highlight, Underline, StrikeOut, Squiggly, Text). Ohne /NM bekommen sie eine
     Kennung aus Seite und Stelle; geändert bekommen sie eine eigene. */
  async function lesen(bytes, seiten) {
    var L = window.PDFLib, doc = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }), out = [];
    doc.getPages().forEach(function (page, s) {
      var annots = page.node.Annots(); if (!annots || !seiten[s]) return;
      for (var i = 0; i < annots.size(); i++) {
        var d = annots.lookup(i); if (!d || typeof d.lookup !== 'function') continue;
        var st = subtyp(L, d); if (MARKEN.indexOf(st) < 0) continue;
        var q = zahlen(d.lookup(L.PDFName.of('QuadPoints'))), rahmen = [];
        if (st !== 'Text' && q.length >= 8 && q.every(isFinite)) for (var k = 0; k + 7 < q.length; k += 8) rahmen.push(quadZuRahmen(seiten[s], q.slice(k, k + 8)));
        else { var r = zahlen(d.lookup(L.PDFName.of('Rect'))); if (r.length === 4) rahmen.push(quadZuRahmen(seiten[s], [r[0], r[3], r[2], r[3], r[0], r[1], r[2], r[1]])); }
        var anker = zahlen(d.lookup(L.PDFName.of('WPPAnker')));
        out.push({ id: nmVon(L, d) || ('p' + s + '-' + i), seite: s, art: st, farbe: farbeVon(zahlen(d.lookup(L.PDFName.of('C')))).name, rahmen: rahmen,
          notiz: textVon(L, d, 'Contents'), titel: textVon(L, d, 'T'), notizGesetzt: st === 'Text' || !!d.lookup(L.PDFName.of('WPPNotiz')), anker: anker.length === 2 ? { x: anker[0], y: anker[1] } : null });
      }
    });
    return out;
  }
  /* Entfernt Anmerkungen mit diesen Kennungen (eine Datei, ein Speichern). Liefert die Bytes und die entfernten (für „Rückgängig“). */
  async function entfernen(bytes, seiten, id) { var r = await mehrereEntfernen(bytes, seiten, [id]); return { bytes: r.bytes, entfernt: r.entfernt[0] || null }; }
  async function mehrereEntfernen(bytes, seiten, ids) {
    var vorher = await lesen(bytes, seiten), weg = vorher.filter(function (x) { return ids.indexOf(x.id) >= 0; });
    if (window.__markRadierenTot || !weg.length) return { bytes: bytes, entfernt: [] }; // Schalter nur Gegenprobe
    var L = window.PDFLib, doc = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }), toteRefs = [];
    doc.getPages().forEach(function (page, s) {
      var annots = page.node.Annots(); if (!annots) return;
      for (var i = annots.size() - 1; i >= 0; i--) {
        var d = annots.lookup(i); if (!d || typeof d.lookup !== 'function' || MARKEN.indexOf(subtyp(L, d)) < 0) continue;
        if (ids.indexOf(nmVon(L, d) || ('p' + s + '-' + i)) >= 0) { toteRefs.push(annots.get(i), d.get(L.PDFName.of('Popup'))); annots.remove(i); }
      }
    });
    // Auch das Objekt selbst muss weg: pdf-lib schriebe es samt Notiztext weiter in die Datei. Mit ihm sein Notizfenster; Antworten bleiben eigene Notizen.
    var weg0 = new Set(toteRefs.filter(function (x) { return x instanceof L.PDFRef; }));
    doc.getPages().forEach(function (page) { var an = page.node.Annots(); if (!an) return; for (var i = an.size() - 1; i >= 0; i--) { if (weg0.has(an.get(i))) { an.remove(i); continue; } var d = an.lookup(i); if (d && typeof d.get === 'function' && weg0.has(d.get(L.PDFName.of('IRT')))) { d.delete(L.PDFName.of('IRT')); d.delete(L.PDFName.of('RT')); } } });
    weg0.forEach(function (x) { doc.context.delete(x); });
    return { bytes: await doc.save({ useObjectStreams: false }), entfernt: weg };
  }
  /* Ändern = alte Anmerkung weg, dieselbe mit neuer Farbe/Art/Notiz wieder ein (gleiche Kennung bei eigenen; fremde bekommen eine eigene). */
  async function aendern(bytes, seiten, id, neu) {
    var r = await mehrereEntfernen(bytes, seiten, [id]), alt = r.entfernt[0]; if (!alt) return { bytes: bytes, alt: null };
    var m = Object.assign({}, alt, neu); if (/^p\d+-\d+$/.test(m.id)) m.id = null;
    if (neu.notiz != null && m.art !== 'Text') m.notizGesetzt = true;
    var e = await einfuegen(r.bytes, seiten, m);
    return { bytes: e.bytes, alt: alt, id: e.id };
  }
  /* Abdruck je Seite: Inhalt (Content-Streams) und Bilder. Anmerkungen zählen nicht, eine neue Textschicht kommt nur dazu – eine andere Seite an
     derselben Stelle (umsortiert, gelöscht) fällt auf, auch wenn sie gleich groß ist. */
  function kurz(b) { var h = 2166136261, n = b.length, schritt = n > 65536 ? Math.ceil(n / 65536) : 1; for (var i = 0; i < n; i += schritt) h = Math.imul(h ^ b[i], 16777619); return n + ':' + (h >>> 0); }
  async function abdruck(bytes) {
    var L = window.PDFLib, doc = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    return doc.getPages().map(function (page) {
      var out = [], nimm = function (x) { if (x && x.contents && x.contents.length) out.push(kurz(x.contents)); };
      try { var c = page.node.lookup(L.PDFName.of('Contents')); if (c && typeof c.size === 'function' && !c.contents) for (var i = 0; i < c.size(); i++) nimm(c.lookup(i)); else nimm(c); } catch (_) {}
      try { var r = page.node.Resources(), x = r && r.lookup(L.PDFName.of('XObject')); if (x && x.keys) x.keys().forEach(function (k) { nimm(x.lookup(k)); }); } catch (_) {}
      return out;
    });
  }
  function kategorie(m) { return m.art === 'Text' ? 'Notizen' : m.art === 'Highlight' ? m.farbe : 'Unterstrichen'; }
  var KATEGORIEN = FARBEN.map(function (f) { return f.name; }).concat(['Unterstrichen', 'Notizen']);

  /* ---------- Oberfläche ----------
     binden({ seitenElemente, seitenInfo, bytes, stuecke, speichern, meldung, neuZeichnen?, seitenWurzel?: '#seiten', zuSeite?(i, yProzent),
       kennung?() = Kennung des offenen Dokuments oder null, geschlossen?: { lesen(k) → { bytes, seiten } | null, schreiben(k, bytes), folge?(k, tun) = nacheinander } = ein Dokument, das nicht offen ist,
       speichern(bytes, was, ausgangsBytes) darf mit einem Fehler abweisen, wenn ausgangsBytes nicht mehr zum offenen Dokument gehören })
     Modi: 'markieren' (ziehen über Wörter) · 'radieren' (antippen = weg) · 'kopieren' (ziehen = Text in die Zwischenablage) · 'notiz' (antippen =
     Notiz am Rand) · null: eine Markierung oder Notiz antippen öffnet ihre kleine Leiste (Farbe, Art, Notiz, Entfernen – mit Rückgängig). */
  /* Fehler mit einem Satz für die Person; alles andere steht nur in der Konsole */
  var UNLESBAR = 'Der Text der Seite ließ sich gerade nicht lesen.';
  function satz(text, dazu) { return Object.assign(new Error(text), { satz: true }, dazu); }
  function binden(o) {
    var S = { modus: null, farbe: 'Gelb', unter: false, marken: [], markenK: null, schlange: [], laufend: [], laeuft: false, schritte: [], verborgen: new Set(), geblieben: new Map() };
    var stueckCache = new Map(), stueckK = null, textZeilen = new Map(); // textZeilen: Seite → Wörter, sobald geladen (für den Strich der Notiz)
    /* Kennung des offenen Dokuments; null = keins offen. Reicht die App nichts hinein, gilt das offene Dokument des Workflow-PDF-Kerns. */
    function kennung() {
      if (o.kennung) return o.kennung();
      var k = window.__wfpdf && window.__wfpdf.S; return k ? (k.doc ? k.doc.id : null) : 'eins';
    }
    /* Stand der Seiten: Zahl, Größe und Drehung. Passt er nicht mehr, läge eine Markierung an der falschen Stelle. */
    function seitenStand(seiten, wo) { return (seiten || []).filter(function (_, i) { return !wo || wo.indexOf(i) >= 0; }).map(function (p) { return [p.w, p.h].concat(p.t || []).map(r2).join(','); }).join('|'); }
    var abdruecke = new WeakMap(); // Bytes → Abdruck; eigene Schritte ändern nur Anmerkungen und erben ihn
    function abdruckVon(b) { if (!abdruecke.has(b)) abdruecke.set(b, abdruck(b).catch(function () { abdruecke.delete(b); return null; })); return abdruecke.get(b); }
    async function seitePasst(a, bytes, seiten) {
      if (!a.wo.length || window.__markOhnePruefung) return true;
      if (seitenStand(seiten, a.wo) !== seitenStand(a.seiten, a.wo)) return false;
      if (window.__markOhneAbdruck) return true; // nur Gegenprobe
      var alt = await a.druck, neu = await abdruckVon(bytes); if (a.nachtrag && !alt) return true; // Abdruck kam nicht mehr in den Notstand: Zahl, Größe und Drehung stimmen
      if (!alt || !neu) return !!neu === !!alt;
      return a.wo.every(function (i) { return neu[i] && (alt[i] || []).every(function (x) { return neu[i].indexOf(x) >= 0; }); });
    }
    async function marken() {
      for (var n = 0; n < 5; n++) {
        var k = kennung(); if (k == null) { S.marken = []; S.markenK = null; return; } // zurück in der Bibliothek: nichts zu lesen
        var b = o.bytes(), liste;
        try { liste = await lesen(b, o.seitenInfo()); } catch (e) { if (kennung() !== k) continue; console.warn('Markierungen lesen', e); liste = []; }
        if (kennung() !== k || o.bytes() !== b) continue; // inzwischen anderes Dokument oder neuer Stand: neu lesen
        S.marken = liste; S.markenK = k; zeichnen(); return;
      }
    }
    function lage(el) { var l = el.querySelector(':scope > .pm-lage'); if (!l) { l = document.createElement('div'); l.className = 'pm-lage'; el.appendChild(l);
        // Eigene Tippfläche IN der Schicht: Gesten der App (Doppeltipp = Zoom) nehmen Ziele innerhalb der Schicht aus, die Schicht selbst nicht –
        // zwei schnelle Striche zoomten sonst die Seite, und der dritte traf die falsche Zeile (Abnahme).
        if (!window.__markOhneFlaeche) { var f = document.createElement('div'); f.className = 'pm-flaeche'; l.appendChild(f); } }
      return l; }
    var filterAn = function () { return S.verborgen.size > 0 && !window.__markFilterAus; };
    function zeichnen() {
      var els = o.seitenElemente(), k = kennung(), da = S.markenK === k ? S.marken : [];
      var auftraege = S.laufend.concat(S.schlange).filter(function (a) { return a.k === k; }), geht = new Set();
      auftraege.forEach(function (a) { (a.weg || []).forEach(function (id) { geht.add(id); }); });
      document.documentElement.dataset.pmFilter = filterAn() ? 'an' : '';
      els.forEach(function (el) {
        var i = +el.dataset.i, l = lage(el); l.dataset.modus = S.modus || '';
        l.querySelectorAll(':scope > :not(.pm-flaeche)').forEach(function (x) { x.remove(); }); // die Tippfläche bleibt: an ihr hängt der Finger
        da.filter(function (m) { return m.seite === i && !S.verborgen.has(kategorie(m)); }).forEach(function (m) {
          if (m.art === 'Text') {
            var r = m.rahmen[0]; if (!r) return;
            var n = document.createElement('button'); n.type = 'button'; n.className = 'pm-notiz'; n.dataset.markId = m.id; n.dataset.farbe = m.farbe;
            n.setAttribute('aria-label', 'Notiz: ' + (m.notiz || 'leer')); n.title = m.notiz || 'Notiz';
            n.style.cssText = 'left:' + r.x + '%;top:' + r.y + '%;width:' + Math.max(r.w, 2) + '%;height:' + Math.max(r.h, 1.4) + '%';
            if (geht.has(m.id)) n.dataset.geht = '';
            if (m.anker) l.appendChild(strich(i, r, m.anker));
            l.appendChild(n); return;
          }
          m.rahmen.forEach(function (r) {
            var b = document.createElement('button'); b.type = 'button'; b.className = 'pm-marke'; b.dataset.markId = m.id; b.dataset.art = m.art; b.dataset.farbe = m.farbe;
            b.setAttribute('aria-label', (m.art === 'Highlight' ? 'Markierung ' + m.farbe : 'Unterstreichung') + (S.modus === 'radieren' ? ' entfernen' : ' bearbeiten'));
            b.tabIndex = S.modus === 'radieren' || !S.modus ? 0 : -1;
            b.style.cssText = 'left:' + r.x + '%;top:' + r.y + '%;width:' + r.w + '%;height:' + r.h + '%';
            if (geht.has(m.id)) b.dataset.geht = '';
            l.appendChild(b);
          });
        });
        // Striche, die noch in der Warteschlange stehen: sofort zu sehen
        auftraege.forEach(function (a) { if (a.offen && a.offen.seite === i && !window.__markOffenUnsichtbar) a.offen.rahmen.forEach(function (r) { l.appendChild(balken(r, a.offen.art, a.offen.farbe, true)); }); });
      });
      vorschau();
    }
    function balken(r, art, farbe, offen) {
      var v = document.createElement('i'); v.className = 'pm-vorschau'; v.dataset.art = art; v.dataset.farbe = farbe; if (offen) v.dataset.offen = '';
      v.style.cssText = 'left:' + r.x + '%;top:' + r.y + '%;width:' + r.w + '%;height:' + r.h + '%'; return v;
    }
    /* Notiz → Stelle: kurzer Strich NUR im Rand (vom Symbol bis vor den Text), dazu ein Punkt unter dem Wort. Nie durch den Text –
       dort sah er aus wie eine Durchstreichung (Abnahme). */
    function strich(i, r, anker) {
      var ws = textZeilen.get(i), y = r.y + r.h / 2, links = r.x + r.w / 2 < anker.x, x0 = links ? r.x + r.w : r.x, x1 = links ? x0 + 2 : x0 - 2, py = anker.y;
      if (!ws) stuecke(i).then(function () { if (textZeilen.has(i)) zeichnen(); }, function () {});
      else {
        ws.forEach(function (w) { if (w.y < y + 0.2 && w.y + w.h > y - 0.2) { if (links && w.x + w.w > x0) x1 = Math.min(x1, w.x - 0.4); if (!links && w.x < x0) x1 = Math.max(x1, w.x + w.w + 0.4); } });
        x1 = links ? Math.max(x0, x1) : Math.min(x0, x1);
        var wort = ws.find(function (w) { return anker.x >= w.x && anker.x <= w.x + w.w && anker.y >= w.y && anker.y <= w.y + w.h; }); if (wort) py = wort.y + wort.h;
      }
      if (window.__markStrichDurch) { x1 = anker.x; py = anker.y; } // nur Gegenprobe
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'pm-notiz-strich'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
      svg.innerHTML = '<line x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '" vector-effect="non-scaling-stroke"/><line class="pm-notiz-punkt" x1="' + anker.x + '" y1="' + py + '" x2="' + anker.x + '" y2="' + py + '" vector-effect="non-scaling-stroke"/>';
      return svg;
    }
    /* Seitentext holen; ein Fehler (PDF gerade ersetzt) ist nicht „kein Text“: noch einmal, zuletzt der Text von eben – Markieren ändert ihn nicht */
    var textAlt = new Map();
    async function stueckeHolen(i, k) {
      if (window.__markTextEinmal) try { return await o.stuecke(i, k) || []; } catch (_) { return []; } // nur Gegenprobe: alter Stand
      for (var n = 0; n < 6; n++) {
        try { var s = await o.stuecke(i, k) || []; if (s.length) textAlt.set(k + '#' + i, s); return s; } catch (e) { if (n === 5) { console.warn('Seitentext lesen', e); if (textAlt.has(k + '#' + i)) break; throw satz(UNLESBAR); } }
        await new Promise(function (r) { setTimeout(r, 40 * (n + 1)); });
      }
      return textAlt.get(k + '#' + i) || [];
    }
    async function stuecke(i) {
      var k = kennung(); if (k !== stueckK) { stueckCache.clear(); textZeilen.clear(); stueckK = k; }
      if (!stueckCache.has(i)) stueckCache.set(i, stueckeHolen(i, k).then(function (s) { if (stueckK === k) textZeilen.set(i, woerter(s)); return s; }));
      var p = stueckCache.get(i); p.catch(function () { if (stueckCache.get(i) === p) stueckCache.delete(i); }); // ein Lesefehler ist kein „kein Text“ und bleibt nicht gemerkt
      return p;
    }
    // Speichern zeichnet die Seiten neu: ein laufender Strich findet sein neues Seitenelement wieder
    function seiteVon(i) { return o.seitenElemente().find(function (el) { return +el.dataset.i === i; }) || null; }
    function punkt(el, e) { var r = el.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 100, y: (e.clientY - r.top) / r.height * 100 }; }
    var zug = null, zugEnde = [], endeKette = Promise.resolve();
    function zugWeg() { zug = null; vorschauWeg(); zugEnde.splice(0).forEach(function (f) { f(); }); }
    function vorschauWeg() { o.seitenElemente().forEach(function (el) { el.querySelectorAll('.pm-vorschau:not([data-offen])').forEach(function (x) { x.remove(); }); }); }
    function los(e) {
      if (zug && zug.id != null && zug.id !== e.pointerId) { zugWeg(); return; } // zweiter Finger = Spreizen, kein Strich
      var mk = e.target.closest && e.target.closest('.pm-marke, .pm-notiz');
      if (mk && (!S.modus || S.modus === 'radieren' || (S.modus === 'notiz' && mk.classList.contains('pm-notiz')))) {
        e.preventDefault(); e.stopPropagation();
        if (S.modus === 'radieren') radieren(mk.dataset.markId); else bearbeiten(mk.dataset.markId, mk);
        return;
      }
      if (!S.modus || S.modus === 'radieren') return;
      var l = e.target.closest && e.target.closest('.pm-lage');
      // Liegt gerade ein Hinweis („Markiert · Rückgängig“) über der Zeile, gilt der Strich trotzdem dem Blatt darunter (nur sein Knopf nicht)
      if (!l && e.target.closest && e.target.closest('[role="status"]') && !e.target.closest('button, a')) { var unten = document.elementsFromPoint(e.clientX, e.clientY).find(function (x) { return x.closest('.pm-lage'); }); l = unten && unten.closest('.pm-lage'); }
      if (!l) return;
      var el = l.parentElement, i = +el.dataset.i;
      e.preventDefault();
      var k = kennung(); if (k == null) return;
      if (S.modus === 'notiz') { var pt = punkt(el, e); stuecke(i).catch(function () { return []; }).then(function (st) { if (kennung() === k) notizNeu(i, pt, woerter(st)); }); return; }
      try { (l.querySelector(':scope > .pm-flaeche') || l).setPointerCapture(e.pointerId); } catch (_) {}
      var z = zug = { id: e.pointerId, i: i, k: k, modus: S.modus, art: S.unter ? 'Underline' : 'Highlight', farbe: S.farbe, von: punkt(el, e), bis: punkt(el, e), ws: null, seiten: o.seitenInfo(), bytes: o.bytes(), x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY };
      if (z.modus === 'markieren') abdruckVon(z.bytes); // früh rechnen: beim Ende der App liegt er dann schon im Notstand
      z.wsP = stuecke(i).then(function (s) { z.ws = woerter(s); vorschau(); return z.ws; }).catch(function (x) { z.fehler = x; });
    }
    function vorschau() {
      vorschauWeg(); if (!zug || !zug.ws || zug.k !== kennung()) return;
      var el = seiteVon(zug.i); if (!el) return; var l = lage(el);
      auswahl(zug.ws, zug.von, zug.bis).forEach(function (r) { l.appendChild(balken(r, zug.modus === 'kopieren' ? 'Kopieren' : zug.art, zug.farbe)); });
    }
    function zieh(e) { if (!zug || zug.id !== e.pointerId) return; var el = seiteVon(zug.i); if (el) { var pb = punkt(el, e); if (isFinite(pb.x) && isFinite(pb.y)) zug.bis = pb; } zug.lx = e.clientX; zug.ly = e.clientY; vorschau(); }
    function ende(e) {
      if (!zug || zug.id !== e.pointerId) return;
      var z = zug, fertig = async function () {
        // Der Text lädt noch: der Zug selbst liegt schon im Notstand (Anfang und Ende), auch wenn die App jetzt endet oder das Lesen scheitert
        var zm = z.modus === 'markieren' ? neueMarke(z.i, null, z.art, z.farbe) : null, zw = zm && { k: z.k, seiten: z.seiten, druck: abdruckVon(z.bytes), wo: [z.i] }, zugOp = zm && { zug: { m: zm, von: z.von, bis: z.bis } };
        if (zm && !z.ws) { zw.op = zugOp; merken(zw); }
        await z.wsP; if (window.__markWechselVerliert && kennung() !== z.k) return; // (Schalter nur Gegenprobe) der Strich gehört zu z.k, auch wenn inzwischen ein anderes offen ist
        if (!z.ws) { // Lesen gescheitert: der Strich bleibt vorgemerkt, die App sagt es
          if (!zm) { o.meldung('⚠️ ' + (z.fehler && z.fehler.message)); return; }
          var nochmal = {}; for (var q in zw) nochmal[q] = zw[q]; return void auftrag(Object.assign(nochmal, { op: zugOp, erledigt: false, bau: opBau(zugOp, z.k) }));
        }
        var ohne = function () { if (zw && zw.nr) vergessen([zw]); };
        if (!z.ws.length) { ohne(); o.meldung('Auf dieser Seite ist noch kein Text erkannt. Erst „OCR“ einschalten, dann markieren.'); return; }
        var rahmen = auswahl(z.ws, z.von, z.bis); if (!rahmen.length) { ohne(); return; }
        if (z.modus === 'kopieren') { kopieren(rahmen.map(function (r) { return r.text; }).join('\n')); return; }
        ablegen(Object.assign(zm, { rahmen: rahmen }), zw); // nicht darauf warten: der nächste Strich darf sofort kommen
      };
      endeKette = endeKette.then(fertig).catch(function (x) { console.error(x); }).then(function () { if (zug === z) zugWeg(); });
      z.id = null; // Finger ist weg; die Vorschau bleibt, bis der Auftrag in der Schlange steht
    }
    /* Text kopieren (Klaus: „zwei Blätter“): Zwischenablage, sonst ein verstecktes Feld; kurze Bestätigung. */
    function kopieren(text) {
      S.stand.kopiert = text; window.__pmKopiert = text;
      var fertig = function () { o.meldung('Text kopiert (' + text.length + ' Zeichen).'); };
      if (window.__markKopierenTot) return; // nur Gegenprobe
      try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(fertig, function () { alt(); }); return; } } catch (_) {}
      alt();
      function alt() { var t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0;left:-9999px'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (_) {} t.remove(); fertig(); }
    }
    /* ---------- Warteschlange ----------
       auftrag({ k?, wo: [Seiten, die passen müssen], bau(bytes, seiten) → { bytes?, wert?, … }, nach?(ergebnis), offen?: Strich zum Anzeigen, weg?: [Kennungen] })
       Aufträge desselben Dokuments, die schon warten, werden zusammen gerechnet und EINMAL gespeichert. */
    function auftrag(a) {
      if (a.k == null) a.k = kennung(); if (a.k == null) return Promise.resolve();
      if (window.__markOhneSchlange && (S.laeuft || S.schlange.length)) return Promise.resolve(); // nur Gegenprobe: alter Stand
      if (!a.seiten) a.seiten = kennung() === a.k ? o.seitenInfo() : [];
      a.wo = a.wo || []; a.druck = a.druck || abdruckVon(o.bytes());
      merken(a);
      return new Promise(function (r) { a.fertig = r; S.schlange.push(a); zeichnen(); laufen(); });
    }
    /* Notstand: jeder angenommene Schritt liegt sofort in o.notstand der App (merken(eintrag) → Schlüssel, druck(schlüssel, abdruck), weg(schlüssel[]),
       lesen() → [{ nr, k, op, wo, seiten, druck }]) und verschwindet, wenn er gespeichert ist. Scheitert er, bleibt er und die App erfährt es über
       o.geblieben([{ nr, k, seiten, grund, passt }]) (ohne diesen Anschluss: über meldung). op beschreibt ihn ohne Funktionen. Nachtragen ist
       wiederholbar: was schon in der Datei steht, wird nicht doppelt eingesetzt. */
    /* Er liegt unverschlüsselt im App-Speicher, darum nur der Schritt selbst: Lage, Art, Farbe, Kennung und ein selbst geschriebener Notiztext. Kein
       Seitentext, auch nicht die markierten Wörter – die liest textDazu beim Nachtragen wieder aus dem Dokument. */
    function nurSeiten(l, wo, tun) { return (l || []).map(function (p, i) { return p && wo.indexOf(i) >= 0 ? tun(p) : null; }); }
    function markeSchlank(m, nurFinden) {
      var x = {}; ['id', 'neu', 'seite', 'art', 'farbe', 'anker'].concat(nurFinden ? [] : ['titel', 'notizGesetzt']).forEach(function (k) { if (m[k] != null) x[k] = m[k]; });
      if (m.rahmen) x.rahmen = m.rahmen.map(function (r) { r = Object.assign({}, r); delete r.text; return r; });
      // /Contents einer eigenen Markierung ohne Notiz sind die markierten Wörter; bei fremden steht dort, was jemand geschrieben hat
      if (!nurFinden && m.notiz != null && (m.art === 'Text' || m.notizGesetzt || m.titel !== programm())) x.notiz = m.notiz;
      return x;
    }
    function opSchlank(op) {
      var x = Object.assign({}, op); if (op.rein) x.rein = op.rein.map(function (m) { return markeSchlank(m); }); if (op.weg) x.weg = op.weg.map(function (m) { return markeSchlank(m, true); });
      if (op.aendern) x.aendern = Object.assign({}, op.aendern, { m: markeSchlank(op.aendern.m, true) }); return x;
    }
    async function textDazu(e) {
      for (var m of e.op && e.op.rein || []) if (m.art !== 'Text' && m.notiz == null && m.rahmen) try {
        var ws = woerter(await o.stuecke(m.seite, e.k));
        m.rahmen.forEach(function (r) { r.text = ws.filter(function (w) { return imRahmen(r, w.x + w.w / 2, w.y + w.h / 2); }).map(function (w) { return w.text; }).join(' '); });
      } catch (_) {} // ohne Text bleibt die Markierung trotzdem
      return e;
    }
    function imRahmen(r, x, y) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
    function merken(a) {
      if (!o.notstand || !a.op || a.nr || window.__markOhneNotstand) return;
      a.nr = Promise.resolve().then(function () { return o.notstand.merken(window.__markNotstandVoll ? { k: a.k, op: a.op, wo: a.wo, seiten: a.seiten } : { k: a.k, op: opSchlank(a.op), wo: a.wo, seiten: nurSeiten(a.seiten, a.wo, function (p) { return { w: p.w, h: p.h, t: p.t }; }) }); }).catch(function (e) { console.warn('Notstand der Markierungen', e); return null; });
      Promise.all([a.nr, a.druck]).then(function (x) { if (x[0] != null && x[1] && !a.erledigt) return o.notstand.druck(x[0], nurSeiten(x[1], a.wo, function (d) { return d; })); }).catch(function () {});
    }
    async function vergessen(batch) {
      batch.forEach(function (a) { a.erledigt = true; });
      if (!o.notstand) return; var nr = (await Promise.all(batch.map(function (a) { return a.nr; }))).filter(function (x) { return x != null; }); nr.forEach(function (n) { S.geblieben.delete(n); });
      if (nr.length) await o.notstand.weg(nr).catch(function () { return new Promise(function (r) { setTimeout(r, 300); }).then(function () { return o.notstand.weg(nr); }); }).catch(function (e) { console.warn('Notstand der Markierungen', e); });
    }
    function opBau(op, k) {
      return async function (b, s) {
        if (op.zug) {
          var zg = op.zug, ra = auswahl(woerter(await o.stuecke(zg.m.seite, k).catch(function (e) { console.warn('Seitentext lesen', e); throw satz(UNLESBAR); })), zg.von, zg.bis);
          if (!ra.length) throw satz('An dieser Stelle ist kein Text erkannt.'); return wieder(b, s, [Object.assign({}, zg.m, { rahmen: ra })]);
        }
        if (op.aendern) { var x = op.aendern, da = finden(await lesen(b, s), x.m); return da ? { bytes: (await aendern(b, s, da.id, Object.assign({}, x.neu, { id: x.neuId }))).bytes } : {}; }
        if (op.alles) { var ids = (await lesen(b, s)).filter(function (m) { return op.alles === true || kategorie(m) === op.alles; }).map(function (m) { return m.id; }); return ids.length ? mehrereEntfernen(b, s, ids) : {}; }
        var w = op.weg ? (await weg(b, s, op.weg)).bytes : null, r = op.rein ? (await wieder(w || b, s, op.rein)).bytes : null; return { bytes: r || w };
      };
    }
    /* → { eingetragen: Zahl, abgelehnt: [{ nr, k, seiten, grund, passt }] }. Was nicht ging, bleibt im Notstand (passt: false = die Seiten sind andere,
       sonst nur gerade nicht möglich); den Satz dazu sagt die App. Nur Schritte gelöschter Dokumente gehen ohne Wort mit. */
    async function nachtragen() { return o.notstand ? einspielen(await o.notstand.lesen()) : { eingetragen: 0, abgelehnt: [] }; }
    async function einspielen(l) {
      var auf = l.slice().sort(function (a, b) { return a.nr - b.nr; }).map(function (e) { return { k: e.k, op: e.op, wo: e.wo, seiten: e.seiten, druck: Promise.resolve(e.druck || null), nr: Promise.resolve(e.nr), nachtrag: true, bau: async function (b, s) { await textDazu(e); return opBau(e.op, e.k)(b, s); } }; });
      await Promise.all(auf.map(auftrag));
      return { eingetragen: auf.filter(function (a) { return a.gespeichert; }).length, abgelehnt: auf.map(function (a) { return a.geblieben; }).filter(Boolean) };
    }
    /* Abgelehnte Schritte noch einmal versuchen (→ wie nachtragen) oder nach Bestätigung verwerfen */
    async function nochmal(nrn) { var l = nrn.map(function (n) { return S.geblieben.get(n); }).filter(Boolean); for (var e of l) e.druck = await e.druck; return einspielen(l); }
    function verwerfen(nrn) { nrn.forEach(function (n) { S.geblieben.delete(n); }); return o.notstand ? o.notstand.weg(nrn) : Promise.resolve(); }
    /* Vor dem Sperren, Wechseln der Ablage und im Hintergrund: offener Notiztext wird ein Schritt, dann alles speichern */
    function sichern() { if (blatt && blatt.zwischen) blatt.zwischen(); return ruhe(); }
    /* Wartet, bis alle angenommenen Striche gespeichert sind (Seiten ordnen: sonst fehlten sie dem „Rückgängig“) */
    async function ruhe() { for (;;) { await endeKette; await ohneZug(); var l = S.schlange.concat(S.laufend || []); if (!l.length && !S.laeuft) return; await new Promise(function (r) { setTimeout(r, 20); }); } }
    function ohneZug() { return zug && zug.id != null ? new Promise(function (r) { zugEnde.push(r); }) : Promise.resolve(); }
    async function laufen() {
      if (S.laeuft) return; S.laeuft = true;
      try {
        while (S.schlange.length) {
          await Promise.resolve();
          if (S.schlange[0].k === kennung()) await ohneZug(); // nicht mitten in einem Strich neu zeichnen
          var k = S.schlange[0].k, n = 1; while (n < S.schlange.length && n < 20 && S.schlange[n].k === k) n++;
          S.laufend = S.schlange.splice(0, n);
          var erg; try { erg = await rechnen(k, S.laufend); } catch (e) { if (!e.weg) console.error(e); erg = S.laufend.map(function () { return { fehler: e }; }); }
          var batch = S.laufend, bleibt = [];
          // Nie still verwerfen: ein gescheiterter Schritt bleibt im Notstand, bis er gespeichert oder verworfen ist (Dokument gelöscht: geht mit)
          for (var x = 0; x < batch.length; x++) {
            var f = erg[x].fehler; if (f && !f.satz) console.warn('Markieren', f); var nr = f && !f.weg && !window.__markFehlerVergisst ? await batch[x].nr : null; if (nr == null) continue;
            batch[x].geblieben = { nr: nr, k: k, seiten: batch[x].wo, grund: f.grund ? f.grund : f.satz ? f.message : 'Das Speichern ging gerade nicht.', passt: f.passt !== false }; bleibt.push(batch[x]);
            S.geblieben.set(nr, { nr: nr, k: k, op: batch[x].op, wo: batch[x].wo, seiten: batch[x].seiten, druck: batch[x].druck });
          }
          await vergessen(batch.filter(function (a) { return bleibt.indexOf(a) < 0; })); // sofort, vor dem Neulesen
          var selbst = bleibt.filter(function (a) { return !a.nachtrag; }); if (selbst.length && o.geblieben) o.geblieben(selbst.map(function (a) { return a.geblieben; }));
          if (kennung() === k) await marken();
          S.laufend = []; zeichnen();
          var gesagt = new Set();
          batch.forEach(function (a, i) {
            var e = erg[i], satz = e.fehler && String(e.fehler.message || e.fehler);
            if (e.fehler) { if (!gesagt.has(satz) && !a.nachtrag && !(a.geblieben && o.geblieben)) o.meldung('⚠️ ' + (kennung() === k ? '' : 'Vorheriges Dokument: ') + satz); gesagt.add(satz); }
            else if (a.nach) try { a.nach(e, i === batch.length - 1 && !S.schlange.length && kennung() === k); } catch (x) { console.error(x); }
            a.gespeichert = !e.fehler && !!e.bytes; a.fertig(e.fehler ? undefined : e.wert);
          });
        }
      } finally { S.laeuft = false; }
    }
    var geschlossen = o.geschlossen || {
      // immer der zuletzt GESPEICHERTE Stand samt Seiten; null = gelöscht
      lesen: async function (k) { var d = await window.WFP.DB.get('docs', k), b = d && await window.WFP.DB.getFile(k); return b ? { bytes: b, seiten: d.pages } : null; },
      schreiben: async function (k, bytes) {
        var DB = window.WFP.DB, rec = await DB.get('texte', k).catch(function () { return null; });
        if (window.WPPDateiMitText) await window.WPPDateiMitText(DB, k, bytes, rec); else { await DB.putFile(k, bytes); if (rec) await DB.put('texte', rec); }
        var wann = new Date().toISOString(); if (kennung() !== k) await window.WPPDocAendern(k, function (x) { x.updatedAt = wann; });
      },
      // je Dokument schreibt nur einer zur Zeit (native-ocr.js); darin nie o.speichern aufrufen
      folge: function (k, tun) { return window.WPPDateiFolge ? window.WPPDateiFolge(k, tun) : tun(); }
    };
    function gleich(a, b) { if (!a || !b || a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }
    /* Rechnet die Aufträge auf dem Stand IHRES Dokuments. Ist inzwischen ein anderes offen, geht das Ergebnis in die Datei des eigenen,
       nie in das offene. Hat sich der Stand während des Rechnens geändert (Texterkennung, Seiten), wird auf dem neuen neu gerechnet. */
    async function rechnen(k, liste) {
      var abgelehnt = 0;
      for (var versuch = 0; versuch < 8; versuch++) {
        var offen = window.__markOhnePruefung || kennung() === k, zu = offen ? null : await geschlossen.lesen(k), quelle = offen ? o.bytes() : zu && zu.bytes;
        if (!quelle) throw satz('Das Dokument ist nicht mehr da – nichts geschrieben.', { weg: true });
        var by = quelle, erg = [], seiten = offen ? o.seitenInfo() : zu.seiten;
        for (var i = 0; i < liste.length; i++) {
          var a = liste[i];
          try {
            if (!(await seitePasst(a, quelle, seiten))) throw satz('Die Seiten wurden inzwischen geändert – nichts geschrieben.', { passt: false });
            var e = await a.bau(by, seiten); if (e.bytes) by = e.bytes; erg.push(e);
          } catch (x) { erg.push({ fehler: x }); }
        }
        if (by === quelle) return erg;
        if (abdruecke.has(quelle)) abdruecke.set(by, abdruecke.get(quelle));
        if (!window.__markOhnePruefung && ((kennung() === k) !== offen || (offen && o.bytes() !== quelle))) continue;
        if (offen) {
          // Drittes Argument = die Ausgangs-Bytes: gehören sie nicht mehr zum offenen Dokument, weist die App ab (Abmachung mit WPP-B2).
          // Dann nichts verwerfen, sondern neu rechnen – für das inzwischen geschlossene Dokument in dessen eigene Datei.
          try { await o.speichern(by, 'markierungen', quelle); }
          catch (e) {
            // Abgelehnt, auch im selben Dokument (die Texterkennung hat gerade ihre Textschicht geschrieben): kurz warten, auf dem neuen Stand neu
            // rechnen, höchstens dreimal. Nicht auf o.bytes() verlassen – der gespeicherte Stand kann dem offenen kurz voraus sein.
            if (window.__markAbweisungFehler) throw e;
            if (++abgelehnt > 3) { console.warn('Markieren: Speichern abgelehnt', e); throw satz(liste.length > 1 ? liste.length + ' Änderungen ließen sich nicht speichern – bitte noch einmal.' : 'Die Änderung ließ sich nicht speichern – bitte noch einmal.', { grund: 'Das Speichern ging gerade nicht.' }); }
            await new Promise(function (r) { setTimeout(r, 120 * abgelehnt); }); continue;
          }
        }
        else {
          // Nachlesen, vergleichen und schreiben am Stück: sonst legte eine laufende Textschicht (Texterkennung) danach ihre Datei vom alten Stand ab und der Strich wäre weg.
          var geschrieben = await (geschlossen.folge || function (_, tun) { return tun(); })(k, async function () {
            var stand = await geschlossen.lesen(k); if (!stand || !gleich(stand.bytes, quelle) || kennung() === k) return false;
            await geschlossen.schreiben(k, by); return true;
          });
          if (!geschrieben) continue; // währenddessen gespeichert, gelöscht oder wieder geöffnet: von vorn
          var jetzt = kennung() === k ? o.bytes() : null; if (jetzt && !gleich(jetzt, by)) try { await o.speichern(by, 'markierungen', jetzt); } catch (e) { console.warn('Markieren: schon in der Datei, offener Stand folgt beim nächsten Öffnen', e); } }
        return erg;
      }
      throw satz('Das Dokument wird gerade anderweitig geändert – bitte noch einmal.');
    }

    /* ---------- Rückgängig: jeder Schritt kennt sein Dokument und dessen Seiten ---------- */
    function schritt(a, tun) { var s = { k: a.k, wo: a.wo, seiten: a.seiten, druck: a.druck, tun: tun, erledigt: false }; S.schritte.push(s); if (S.schritte.length > 50) S.schritte.shift(); return s; }
    async function zurueck(s) {
      if (!s || s.erledigt || window.__markRueckTot) return;
      if (!window.__markOhnePruefung) {
        if (kennung() !== s.k) { o.meldung('„Rückgängig“ gehört zu einem anderen Dokument – hier wurde nichts geändert.'); return; }
        s.erledigt = true; var passt = await seitePasst(s, o.bytes(), o.seitenInfo()); s.erledigt = false; // doppelter Tipp zählt einmal
        if (kennung() !== s.k) return;
        if (!passt) { o.meldung('Die Seiten wurden inzwischen geändert – „Rückgängig“ passt nicht mehr, nichts geändert.'); return; }
      }
      s.erledigt = true; S.schritte = S.schritte.filter(function (x) { return x !== s; });
      return s.tun({ wo: s.wo, seiten: s.seiten, druck: s.druck });
    }
    function letzter() { var k = kennung(); for (var i = S.schritte.length - 1; i >= 0; i--) if (k != null && S.schritte[i].k === k && !S.schritte[i].erledigt) return S.schritte[i]; return null; }
    function rueckgaengig() { return zurueck(letzter()); }
    var melden = function (text, s) { o.meldung(text, function () { return zurueck(s); }); };
    var fremd = function (id) { return /^p\d+-\d+$/.test(id); };
    var eigeneId = function (m) { return Object.assign({}, m, { id: fremd(m.id) ? neueKennung() : m.id }); };
    /* Fremde Markierungen ohne /NM heißen nach ihrer Stelle in der Liste, und die rutscht nach, sobald davor eine entfernt wurde:
       darum vor jedem Schritt an Seite, Art und Lage wiederfinden. */
    function finden(liste, m) {
      if (!fremd(m.id) || window.__markStelleBlind) return liste.find(function (x) { return x.id === m.id; });
      return liste.find(function (x) { return m.neu && x.id === m.neu; }) || liste.find(function (x) { return fremd(x.id) && x.seite === m.seite && x.art === m.art && x.farbe === m.farbe && JSON.stringify(x.rahmen) === JSON.stringify(m.rahmen); });
    }
    async function weg(bytes, seiten, marken) {
      var da = await lesen(bytes, seiten), ids = marken.map(function (m) { return finden(da, m); }).filter(Boolean).map(function (x) { return x.id; });
      return ids.length ? mehrereEntfernen(bytes, seiten, ids) : { bytes: null, entfernt: [] };
    }
    async function wieder(bytes, seiten, marken) {
      var da = await lesen(bytes, seiten), fehlt = marken.filter(function (m) { return !da.some(function (x) { return x.id === m.id; }); });
      return fehlt.length ? mehrereEinfuegen(bytes, seiten, fehlt) : { bytes: null };
    }

    function programm() { return PROGRAMM; }
    function neueMarke(i, rahmen, art, farbe) { return { id: neueKennung(), seite: i, art: art || (S.unter ? 'Underline' : 'Highlight'), farbe: farbe || S.farbe, rahmen: rahmen }; }
    function markieren(i, rahmen, art, farbe) { return ablegen(neueMarke(i, rahmen, art, farbe)); }
    // her = { k, seiten, druck }: zu welchem Dokument der Schritt gehört; ohne = das offene
    function vonHier(her) { return her ? { k: her.k, seiten: her.seiten, druck: her.druck, nr: her.nr } : {}; }
    function ablegen(m, her) {
      var i = m.seite;
      return auftrag(Object.assign(vonHier(her), { offen: m, wo: [i], op: { rein: [m] }, bau: async function (b, s) { return { bytes: (await einfuegen(b, s, m)).bytes, wert: m.id }; },
        nach: function (e, zeigen) {
          S.stand.markiert++;
          var st = schritt(this, function (h) { return auftrag(Object.assign({ weg: [m.id], op: { weg: [m] }, bau: function (b, s) { return weg(b, s, [m]); } }, h)); });
          if (zeigen) melden('Markiert', st);
        } }));
    }
    function markeVon(id) { return S.markenK === kennung() ? S.marken.find(function (m) { return m.id === id; }) : null; }
    function radieren(id) { var m = markeVon(id); return m ? radierenM(m) : Promise.resolve(); }
    function radierenM(m, her) {
      var id = m.id, k = her ? her.k : S.markenK;
      if (S.laufend.concat(S.schlange).some(function (a) { return a.k === k && a.weg && a.weg.indexOf(id) >= 0; })) return Promise.resolve(); // schon angetippt
      return auftrag(Object.assign(vonHier(her), { weg: [id], wo: [m.seite], op: { weg: [m] }, bau: function (b, s) { return weg(b, s, [m]); }, nach: function (e, zeigen) { if (e.entfernt.length) { S.stand.radiert++; entferntMelden(this, e.entfernt, 'Markierung entfernt.', zeigen); } } }));
    }
    function entferntMelden(a, entfernt, text, zeigen) {
      var zurueckIn = entfernt.map(eigeneId), st = schritt(Object.assign({}, a, { wo: zurueckIn.map(function (m) { return m.seite; }) }), function (h) { return auftrag(Object.assign({ op: { rein: zurueckIn }, bau: function (b, s) { return wieder(b, s, zurueckIn); } }, h)); });
      if (zeigen) melden(text, st);
    }
    /* Ändern mit Rückgängig: Rückgängig nimmt die geänderte weg und setzt die alte wieder ein. */
    function aendernUI(id, neu, vonBlatt) {
      if (window.__markAendernTot) return Promise.resolve(); // nur Gegenprobe
      var m = vonBlatt ? vonBlatt.m : markeVon(id); if (!m) return Promise.resolve();
      var neuId = !fremd(m.id) ? m.id : window.__markFremdEinmal ? neueKennung() : (m.neu = m.neu || neueKennung()); // m.neu: so heißt sie nach diesem Schritt; der nächste (noch vor dem Speichern) findet sie daran wieder
      return auftrag({ k: vonBlatt && vonBlatt.k, seiten: vonBlatt && vonBlatt.seiten, druck: vonBlatt && vonBlatt.druck, wo: [m.seite], op: { aendern: { m: m, neu: neu, neuId: neuId } },
        bau: async function (b, s) {
          var da = finden(await lesen(b, s), m); if (!da) return {};
          var r = await aendern(b, s, da.id, Object.assign({}, neu, { id: neuId })); return { bytes: r.bytes, alt: r.alt, wert: neuId };
        },
        nach: function (e, zeigen) {
          if (!e.alt) return; S.stand.geaendert++;
          var alt = eigeneId(e.alt), st = schritt(this, function (h) {
            return auftrag(Object.assign({ op: { weg: [{ id: neuId }], rein: [alt] }, bau: async function (b, s) { var w = await weg(b, s, [{ id: neuId }]); if (!w.bytes) return {}; return { bytes: (await mehrereEinfuegen(w.bytes, s, [alt])).bytes }; } }, h));
          });
          if (zeigen) melden('Markierung geändert.', st);
        } });
    }
    function notizNeu(i, anker, ws) {
      var m = { id: neueKennung(), seite: i, art: 'Text', farbe: S.farbe, anker: anker, rahmen: [notizLage(o.seitenInfo()[i], anker, ws)], notiz: '' };
      return auftrag({ wo: [i], op: { rein: [m] }, bau: async function (b, s) { return { bytes: (await einfuegen(b, s, m)).bytes, wert: m.id }; },
        nach: function (e, zeigen) {
          S.stand.notizen++; schritt(this, function (h) { return auftrag(Object.assign({ weg: [m.id], op: { weg: [m] }, bau: function (b, s) { return weg(b, s, [m]); } }, h)); });
          if (zeigen) bearbeiten(m.id, document.querySelector('.pm-notiz[data-mark-id="' + m.id + '"]'), true);
        } });
    }
    /* Kleine Leiste an einer Markierung oder Notiz (Farbe, Art, Notiz, Entfernen). Am Handy als Blatt über dem Dokument, nie über der Zeile. */
    var blatt = null;
    function blattZu() { if (blatt) { blatt.remove(); blatt = null; } }
    function bearbeiten(id, an, neu) {
      if (blatt) blatt.schliessen(); var m = markeVon(id); if (!m) return;
      var her = { m: m, k: kennung(), seiten: o.seitenInfo(), druck: abdruckVon(o.bytes()) }; // das Blatt gehört zu diesem Dokument, auch wenn beim Schließen schon ein anderes offen ist
      blatt = document.createElement('div'); blatt.className = 'pm-blatt'; blatt.id = 'pmBlatt'; blatt.setAttribute('role', 'dialog'); blatt.setAttribute('aria-label', m.art === 'Text' ? 'Notiz' : 'Markierung'); blatt.dataset.markId = id;
      var farbe = FARBEN.map(function (f) { return '<button type="button" class="pm-farbe" data-pm-farbe="' + f.name + '" aria-label="' + f.name + '" title="' + f.name + '" aria-pressed="' + (f.name === m.farbe) + '" style="background:' + f.css + '"></button>'; }).join('');
      var art = m.art === 'Text' ? '' : '<button type="button" class="pm-k" data-pm-art aria-label="' + (m.art === 'Highlight' ? 'Als Unterstreichung' : 'Als Markierung') + '" title="' + (m.art === 'Highlight' ? 'Als Unterstreichung' : 'Als Markierung') + '">' + (m.art === 'Highlight' ? 'U̲' : '▮') + '</button>';
      blatt.innerHTML = '<div class="pm-blatt-zeile">' + farbe + art + '<button type="button" class="pm-k pm-weg" data-pm-weg aria-label="Entfernen" title="Entfernen">🗑</button><button type="button" class="pm-k" data-pm-zu aria-label="Schließen" title="Schließen">×</button></div>' +
        '<textarea class="pm-notiztext" data-pm-notiz rows="' + (m.art === 'Text' ? 3 : 2) + '" placeholder="' + (m.art === 'Text' ? 'Notiz' : 'Notiz zur Markierung') + '" aria-label="Notiz">' + esc(m.notizGesetzt ? m.notiz : '') + '</textarea>';
      document.body.appendChild(blatt);
      var r = an ? an.getBoundingClientRect() : { left: 20, top: 100, bottom: 120, width: 0 }, bw = blatt.offsetWidth, bh = blatt.offsetHeight;
      if (innerWidth <= 600) { var unten = r.top > innerHeight / 2; blatt.classList.add('pm-blatt-handy'); blatt.style.top = unten ? '8px' : (innerHeight - bh - 8) + 'px'; }
      else { blatt.style.left = Math.max(4, Math.min(innerWidth - bw - 4, r.left)) + 'px'; blatt.style.top = (r.bottom + bh + 8 < innerHeight ? r.bottom + 6 : Math.max(4, r.top - bh - 6)) + 'px'; }
      var q = function (s) { return blatt.querySelector(s); }, tx = q('[data-pm-notiz]'), notizVorher = tx.value;
      blatt.querySelectorAll('[data-pm-farbe]').forEach(function (b) { b.onclick = function () { var f = b.dataset.pmFarbe; blattZu(); aendernUI(id, tx.value !== notizVorher ? { farbe: f, notiz: tx.value } : { farbe: f }, her); /* ohne neue Notiz bleibt die alte stehen */ }; });
      if (q('[data-pm-art]')) q('[data-pm-art]').onclick = function () { blattZu(); aendernUI(id, { art: m.art === 'Highlight' ? 'Underline' : 'Highlight' }, her); };
      q('[data-pm-weg]').onclick = function () { blattZu(); radierenM(her.m, her); };
      var schliessen = function () { var v = tx.value; blattZu(); if (v !== notizVorher) aendernUI(id, { notiz: v }, her); };
      q('[data-pm-zu]').onclick = schliessen;
      tx.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && m.art !== 'Text') { e.preventDefault(); schliessen(); } if (e.key === 'Escape') { e.stopPropagation(); schliessen(); } });
      blatt.schliessen = schliessen; blatt.k = her.k;
      blatt.zwischen = function () { if (tx.value !== notizVorher) { notizVorher = tx.value; aendernUI(id, { notiz: notizVorher }, her); } };
      if (neu || m.art === 'Text') tx.focus({ preventScroll: true });
    }
    // Tipp daneben schließt das Blatt (und speichert die Notiz)
    document.addEventListener('pointerdown', function (e) { if (blatt && !e.target.closest('#pmBlatt') && !(e.target.closest && e.target.closest('.pm-marke, .pm-notiz'))) blatt.schliessen(); }, true);
    /* Filter je Farbe (nur Anzeige): ausgeblendete Kategorien zeichnet die Seite nicht – solange etwas ausgeblendet ist, zeichnet pdf.js die
       Seiten ohne Anmerkungen und diese Schicht die sichtbaren selbst. Das PDF bleibt unverändert. */
    var gepatcht = false;
    function patchen() {
      if (gepatcht || !window.pdfjsLib) return; var s0 = o.seitenElemente()[0]; if (!s0 || !o.pdf) return;
      o.pdf().getPage(1).then(function (pg) {
        if (gepatcht) return; gepatcht = true;
        var proto = Object.getPrototypeOf(pg), orig = proto.render, wurzel = o.seitenWurzel || '#seiten';
        proto.render = function (p) {
          try { if (filterAn() && p && p.canvasContext && p.canvasContext.canvas && p.canvasContext.canvas.closest && p.canvasContext.canvas.closest(wurzel)) p = Object.assign({}, p, { annotationMode: window.pdfjsLib.AnnotationMode.DISABLE }); } catch (_) {}
          return orig.call(this, p);
        };
      });
    }
    function filterSetzen(kat, zeigen) { if (zeigen) S.verborgen.delete(kat); else S.verborgen.add(kat); patchen(); zeichnen(); if (o.neuZeichnen) o.neuZeichnen(); }
    function zaehlen() { var z = {}; KATEGORIEN.forEach(function (k) { z[k] = 0; }); S.marken.forEach(function (m) { z[kategorie(m)]++; }); return z; }
    function springen(kat, richtung) {
      var liste = S.marken.filter(function (m) { return kategorie(m) === kat; }).sort(function (a, b) { return a.seite - b.seite || a.rahmen[0].y - b.rahmen[0].y; }); if (!liste.length) return null;
      S.sprung[kat] = ((S.sprung[kat] == null ? -1 : S.sprung[kat]) + (richtung || 1) + liste.length) % liste.length;
      var m = liste[S.sprung[kat]]; if (o.zuSeite) o.zuSeite(m.seite, m.rahmen[0].y); return m;
    }
    function loeschenWo(pruef, alle, kat) {
      return auftrag({ op: { alles: alle ? true : kat }, bau: async function (b, s) { var ids = (await lesen(b, s)).filter(pruef).map(function (m) { return m.id; }); return ids.length ? mehrereEntfernen(b, s, ids) : { entfernt: [] }; },
        nach: function (e, zeigen) { var n = e.entfernt.length; if (n) entferntMelden(this, e.entfernt, n === 1 ? '1 Markierung entfernt.' : (alle ? 'Alle ' : '') + n + ' Markierungen entfernt.', zeigen); } });
    }
    S.sprung = {};
    document.addEventListener('pointerdown', los, true);
    // Der Finger gehört dem Strich: ohne das merkt sich Chromium einen Schwung und schluckt den ersten Tipp danach – etwa auf „Rückgängig“
    if (!window.__markSchwung) ['touchstart', 'touchmove'].forEach(function (n) { document.addEventListener(n, function (e) { if (zug && zug.id != null && e.cancelable) e.preventDefault(); }, { capture: true, passive: false }); });
    document.addEventListener('pointermove', zieh, true);
    document.addEventListener('pointerup', ende, true);
    document.addEventListener('pointercancel', function (e) {
      if (!zug || zug.id !== e.pointerId) return;
      // Das System nimmt den Finger weg (App in den Hintergrund, Benachrichtigung): ein schon gezogener, sichtbarer Strich gilt
      if (Math.hypot(zug.lx - zug.x, zug.ly - zug.y) >= 8 && !window.__markAbbruchVerwirft) ende({ pointerId: e.pointerId, clientX: zug.lx, clientY: zug.ly }); else zugWeg();
    }, true);
    // Strg+Z = letzter Schritt in diesem Dokument; in Textfeldern bleibt es beim Rückgängig des Feldes
    document.addEventListener('keydown', function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || String(e.key).toLowerCase() !== 'z' || window.__markOhneTaste) return;
      var z = e.target; if (z && z.closest && z.closest('textarea, select, [contenteditable=""], [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="button"])')) return;
      var s = letzter(); if (!s) return; e.preventDefault(); zurueck(s);
    });
    // Zeichnet die App ihre Seiten neu, kommt die Schicht im selben Takt zurück – sonst träfe ein schneller Strich ins Leere
    var wurzelEl = document.querySelector(o.seitenWurzel || '#seiten');
    if (wurzelEl && !window.__markOhneBeobachter) new MutationObserver(function () { if (blatt && blatt.k !== kennung()) blatt.schliessen(); if (kennung() != null) zeichnen(); }).observe(wurzelEl, { childList: true });
    window.addEventListener('popstate', function () { if (blatt) blatt.schliessen(); });
    S.stand = { markiert: 0, radiert: 0, geaendert: 0, notizen: 0, kopiert: null };
    return {
      modus: function (m) { S.modus = m || null; if (blatt) blatt.schliessen(); document.documentElement.dataset.pmModus = S.modus || ''; zeichnen(); },
      farbe: function (f) { if (f) S.farbe = f; return S.farbe; },
      unterstreichen: function (j) { if (typeof j === 'boolean') S.unter = j; return S.unter; },
      neu: function () { stueckCache.clear(); textZeilen.clear(); return marken(); },
      zeichnen: zeichnen, markieren: markieren, radieren: radieren, rueckgaengig: rueckgaengig, aendern: aendernUI, bearbeiten: bearbeiten,
      ruhe: ruhe, sichern: sichern, nachtragen: nachtragen, nochmal: nochmal, verwerfen: verwerfen, filter: filterSetzen, verborgen: function () { return Array.from(S.verborgen); }, zaehlen: zaehlen, springen: springen, KATEGORIEN: KATEGORIEN, kategorie: kategorie,
      farbeLoeschen: function (kat) { return loeschenWo(function (m) { return kategorie(m) === kat; }, false, kat); },
      alleLoeschen: function () { return loeschenWo(function () { return true; }, true); },
      kopieren: kopieren, get marken() { return S.marken; }, get aktiv() { return S.modus; }, stand: S.stand
    };
  }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  window.WFPMarkieren = Object.freeze({ FASSUNG: FASSUNG, FARBEN: FARBEN, ARTEN: ARTEN, KATEGORIEN: KATEGORIEN, woerter: woerter, auswahl: auswahl, quad: quad, quadZuRahmen: quadZuRahmen, einfuegen: einfuegen, mehrereEinfuegen: mehrereEinfuegen, lesen: lesen, entfernen: entfernen, mehrereEntfernen: mehrereEntfernen, aendern: aendern, kategorie: kategorie, binden: binden });
})();
