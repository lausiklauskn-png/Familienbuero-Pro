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
 */
(function () {
  'use strict';
  if (window.WFPMarkieren) return;
  var FASSUNG = 3;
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
  function auswahl(ws, von, bis) {
    if (!ws.length) return [];
    var z = zeilen(ws), folge = []; z.forEach(function (l) { l.ws.forEach(function (w) { folge.push(w); }); });
    var a = naechstes(folge, von), b = naechstes(folge, bis || von);
    if (a == null && b == null) return [];
    if (a == null) a = b; if (b == null) b = a;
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
        dict = { Type: 'Annot', Subtype: art, Rect: rect, QuadPoints: quads, C: f.rgb, F: 4, NM: L.PDFString.of(id), T: L.PDFString.of(m.titel || 'Workflow PDF Pro'), M: L.PDFString.of(pdfDatum(new Date())),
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
    var dict = { Type: 'Annot', Subtype: 'Text', Rect: rect, Name: 'Comment', C: f.rgb, F: 4 | 8 | 16, NM: L.PDFString.of(id), T: L.PDFString.of(m.titel || 'Workflow PDF Pro'),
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
    var L = window.PDFLib, doc = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    doc.getPages().forEach(function (page, s) {
      var annots = page.node.Annots(); if (!annots) return;
      for (var i = annots.size() - 1; i >= 0; i--) {
        var d = annots.lookup(i); if (!d || typeof d.lookup !== 'function' || MARKEN.indexOf(subtyp(L, d)) < 0) continue;
        if (ids.indexOf(nmVon(L, d) || ('p' + s + '-' + i)) >= 0) annots.remove(i);
      }
    });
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
  function binden(o) {
    var S = { modus: null, farbe: 'Gelb', unter: false, marken: [], markenK: null, schlange: [], laufend: [], laeuft: false, schritte: [], verborgen: new Set() };
    var stueckCache = new Map(), stueckK = null, textZeilen = new Map(); // textZeilen: Seite → Wörter, sobald geladen (für den Strich der Notiz)
    /* Kennung des offenen Dokuments; null = keins offen. Reicht die App nichts hinein, gilt das offene Dokument des Workflow-PDF-Kerns. */
    function kennung() {
      if (o.kennung) return o.kennung();
      var k = window.__wfpdf && window.__wfpdf.S; return k ? (k.doc ? k.doc.id : null) : 'eins';
    }
    /* Stand der Seiten: Zahl, Größe und Drehung. Passt er nicht mehr, läge eine Markierung an der falschen Stelle. */
    function seitenStand(seiten, wo) { return (seiten || []).filter(function (_, i) { return !wo || wo.indexOf(i) >= 0; }).map(function (p) { return [p.w, p.h].concat(p.t || []).map(r2).join(','); }).join('|'); }
    var abdruecke = new WeakMap(); // Bytes → Abdruck; eigene Schritte ändern nur Anmerkungen und erben ihn
    function abdruckVon(b) { if (!abdruecke.has(b)) abdruecke.set(b, abdruck(b).catch(function () { return null; })); return abdruecke.get(b); }
    async function seitePasst(a, bytes, seiten) {
      if (!a.wo.length || window.__markOhnePruefung) return true;
      if (seitenStand(seiten, a.wo) !== seitenStand(a.seiten, a.wo)) return false;
      if (window.__markOhneAbdruck) return true; // nur Gegenprobe
      var alt = await a.druck, neu = await abdruckVon(bytes); if (!alt || !neu) return !!neu === !!alt;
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
      if (!ws) stuecke(i).then(function () { if (textZeilen.has(i)) zeichnen(); });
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
    async function stuecke(i) {
      var k = kennung(); if (k !== stueckK) { stueckCache.clear(); textZeilen.clear(); stueckK = k; }
      if (!stueckCache.has(i)) stueckCache.set(i, Promise.resolve().then(function () { return o.stuecke(i); }).then(function (s) { s = s || []; if (stueckK === k) textZeilen.set(i, woerter(s)); return s; }, function () { return []; }));
      return stueckCache.get(i);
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
      if (S.modus === 'notiz') { var pt = punkt(el, e); stuecke(i).then(function (st) { if (kennung() === k) notizNeu(i, pt, woerter(st)); }); return; }
      try { (l.querySelector(':scope > .pm-flaeche') || l).setPointerCapture(e.pointerId); } catch (_) {}
      var z = zug = { id: e.pointerId, i: i, k: k, modus: S.modus, art: S.unter ? 'Underline' : 'Highlight', farbe: S.farbe, von: punkt(el, e), bis: punkt(el, e), ws: null };
      z.wsP = stuecke(i).then(function (s) { z.ws = woerter(s); vorschau(); return z.ws; });
    }
    function vorschau() {
      vorschauWeg(); if (!zug || !zug.ws || zug.k !== kennung()) return;
      var el = seiteVon(zug.i); if (!el) return; var l = lage(el);
      auswahl(zug.ws, zug.von, zug.bis).forEach(function (r) { l.appendChild(balken(r, zug.modus === 'kopieren' ? 'Kopieren' : zug.art, zug.farbe)); });
    }
    function zieh(e) { if (!zug || zug.id !== e.pointerId) return; var el = seiteVon(zug.i); if (el) zug.bis = punkt(el, e); vorschau(); }
    function ende(e) {
      if (!zug || zug.id !== e.pointerId) return;
      var z = zug, fertig = async function () {
        await z.wsP; if (kennung() !== z.k) return;
        if (!z.ws.length) { o.meldung('Auf dieser Seite ist noch kein Text erkannt. Erst „OCR“ einschalten, dann markieren.'); return; }
        var rahmen = auswahl(z.ws, z.von, z.bis); if (!rahmen.length) return;
        if (z.modus === 'kopieren') { kopieren(rahmen.map(function (r) { return r.text; }).join('\n')); return; }
        markieren(z.i, rahmen, z.art, z.farbe); // nicht darauf warten: der nächste Strich darf sofort kommen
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
      if (!a.seiten) a.seiten = o.seitenInfo();
      a.wo = a.wo || []; a.druck = a.druck || abdruckVon(o.bytes());
      return new Promise(function (r) { a.fertig = r; S.schlange.push(a); zeichnen(); laufen(); });
    }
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
          var erg; try { erg = await rechnen(k, S.laufend); } catch (e) { console.error(e); erg = S.laufend.map(function () { return { fehler: e }; }); }
          if (kennung() === k) await marken();
          var batch = S.laufend; S.laufend = []; zeichnen();
          var gesagt = new Set();
          batch.forEach(function (a, i) {
            var e = erg[i], satz = e.fehler && String(e.fehler.message || e.fehler);
            if (e.fehler) { if (!gesagt.has(satz)) o.meldung('⚠️ ' + (kennung() === k ? '' : 'Vorheriges Dokument: ') + satz); gesagt.add(satz); }
            else if (a.nach) try { a.nach(e, i === batch.length - 1 && !S.schlange.length && kennung() === k); } catch (x) { console.error(x); }
            a.fertig(e.fehler ? undefined : e.wert);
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
        if (!quelle) throw new Error('Das Dokument ist nicht mehr da – nichts geschrieben.');
        var by = quelle, erg = [], seiten = offen ? o.seitenInfo() : zu.seiten;
        for (var i = 0; i < liste.length; i++) {
          var a = liste[i];
          try {
            if (!(await seitePasst(a, quelle, seiten))) throw new Error('Die Seiten wurden inzwischen geändert – nichts geschrieben.');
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
            if (++abgelehnt > 3) { console.warn('Markieren: Speichern abgelehnt', e); throw new Error(liste.length > 1 ? liste.length + ' Änderungen ließen sich nicht speichern – bitte noch einmal.' : 'Die Änderung ließ sich nicht speichern – bitte noch einmal.'); }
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
      throw new Error('Das Dokument wird gerade anderweitig geändert – bitte noch einmal.');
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
      return liste.find(function (x) { return fremd(x.id) && x.seite === m.seite && x.art === m.art && x.farbe === m.farbe && JSON.stringify(x.rahmen) === JSON.stringify(m.rahmen); });
    }
    async function weg(bytes, seiten, marken) {
      var da = await lesen(bytes, seiten), ids = marken.map(function (m) { return finden(da, m); }).filter(Boolean).map(function (x) { return x.id; });
      return ids.length ? mehrereEntfernen(bytes, seiten, ids) : { bytes: null, entfernt: [] };
    }
    async function wieder(bytes, seiten, marken) {
      var da = await lesen(bytes, seiten), fehlt = marken.filter(function (m) { return !da.some(function (x) { return x.id === m.id; }); });
      return fehlt.length ? mehrereEinfuegen(bytes, seiten, fehlt) : { bytes: null };
    }

    function markieren(i, rahmen, art, farbe) {
      var m = { id: neueKennung(), seite: i, art: art || (S.unter ? 'Underline' : 'Highlight'), farbe: farbe || S.farbe, rahmen: rahmen };
      return auftrag({ offen: m, wo: [i], bau: async function (b, s) { return { bytes: (await einfuegen(b, s, m)).bytes, wert: m.id }; },
        nach: function (e, zeigen) {
          S.stand.markiert++;
          var st = schritt(this, function (h) { return auftrag(Object.assign({ weg: [m.id], bau: function (b, s) { return weg(b, s, [m]); } }, h)); });
          if (zeigen) melden('Markiert', st);
        } });
    }
    function markeVon(id) { return S.markenK === kennung() ? S.marken.find(function (m) { return m.id === id; }) : null; }
    function radieren(id) {
      var m = markeVon(id); if (!m) return Promise.resolve();
      if (S.laufend.concat(S.schlange).some(function (a) { return a.k === S.markenK && a.weg && a.weg.indexOf(id) >= 0; })) return Promise.resolve(); // schon angetippt
      return auftrag({ weg: [id], wo: [m.seite], bau: function (b, s) { return weg(b, s, [m]); }, nach: function (e, zeigen) { if (e.entfernt.length) { S.stand.radiert++; entferntMelden(this, e.entfernt, 'Markierung entfernt.', zeigen); } } });
    }
    function entferntMelden(a, entfernt, text, zeigen) {
      var zurueckIn = entfernt.map(eigeneId), st = schritt(Object.assign({}, a, { wo: zurueckIn.map(function (m) { return m.seite; }) }), function (h) { return auftrag(Object.assign({ bau: function (b, s) { return wieder(b, s, zurueckIn); } }, h)); });
      if (zeigen) melden(text, st);
    }
    /* Ändern mit Rückgängig: Rückgängig nimmt die geänderte weg und setzt die alte wieder ein. */
    function aendernUI(id, neu, vonBlatt) {
      if (window.__markAendernTot) return Promise.resolve(); // nur Gegenprobe
      var m = vonBlatt ? vonBlatt.m : markeVon(id); if (!m) return Promise.resolve();
      var neuId = fremd(m.id) ? neueKennung() : m.id;
      return auftrag({ k: vonBlatt && vonBlatt.k, seiten: vonBlatt && vonBlatt.seiten, druck: vonBlatt && vonBlatt.druck, wo: [m.seite],
        bau: async function (b, s) {
          var da = finden(await lesen(b, s), m); if (!da) return {};
          var r = await aendern(b, s, da.id, Object.assign({}, neu, { id: neuId })); return { bytes: r.bytes, alt: r.alt, wert: neuId };
        },
        nach: function (e, zeigen) {
          if (!e.alt) return; S.stand.geaendert++;
          var alt = eigeneId(e.alt), st = schritt(this, function (h) {
            return auftrag(Object.assign({ bau: async function (b, s) { var w = await weg(b, s, [{ id: neuId }]); if (!w.bytes) return {}; return { bytes: (await mehrereEinfuegen(w.bytes, s, [alt])).bytes }; } }, h));
          });
          if (zeigen) melden('Markierung geändert.', st);
        } });
    }
    function notizNeu(i, anker, ws) {
      var m = { id: neueKennung(), seite: i, art: 'Text', farbe: S.farbe, anker: anker, woerter: ws, notiz: '' };
      return auftrag({ wo: [i], bau: async function (b, s) { return { bytes: (await einfuegen(b, s, m)).bytes, wert: m.id }; },
        nach: function (e, zeigen) {
          S.stand.notizen++; schritt(this, function (h) { return auftrag(Object.assign({ weg: [m.id], bau: function (b, s) { return weg(b, s, [m]); } }, h)); });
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
      q('[data-pm-weg]').onclick = function () { blattZu(); radieren(id); };
      var schliessen = function () { var v = tx.value; blattZu(); if (v !== notizVorher) aendernUI(id, { notiz: v }, her); };
      q('[data-pm-zu]').onclick = schliessen;
      tx.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && m.art !== 'Text') { e.preventDefault(); schliessen(); } if (e.key === 'Escape') { e.stopPropagation(); schliessen(); } });
      blatt.schliessen = schliessen; blatt.k = her.k;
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
    function loeschenWo(pruef, alle) {
      return auftrag({ bau: async function (b, s) { var ids = (await lesen(b, s)).filter(pruef).map(function (m) { return m.id; }); return ids.length ? mehrereEntfernen(b, s, ids) : { entfernt: [] }; },
        nach: function (e, zeigen) { var n = e.entfernt.length; if (n) entferntMelden(this, e.entfernt, n === 1 ? '1 Markierung entfernt.' : (alle ? 'Alle ' : '') + n + ' Markierungen entfernt.', zeigen); } });
    }
    S.sprung = {};
    document.addEventListener('pointerdown', los, true);
    // Der Finger gehört dem Strich: ohne das merkt sich Chromium einen Schwung und schluckt den ersten Tipp danach – etwa auf „Rückgängig“
    if (!window.__markSchwung) ['touchstart', 'touchmove'].forEach(function (n) { document.addEventListener(n, function (e) { if (zug && zug.id != null && e.cancelable) e.preventDefault(); }, { capture: true, passive: false }); });
    document.addEventListener('pointermove', zieh, true);
    document.addEventListener('pointerup', ende, true);
    document.addEventListener('pointercancel', function (e) { if (zug && zug.id === e.pointerId) zugWeg(); }, true);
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
      ruhe: ruhe, filter: filterSetzen, verborgen: function () { return Array.from(S.verborgen); }, zaehlen: zaehlen, springen: springen, KATEGORIEN: KATEGORIEN, kategorie: kategorie,
      farbeLoeschen: function (kat) { return loeschenWo(function (m) { return kategorie(m) === kat; }); },
      alleLoeschen: function () { return loeschenWo(function () { return true; }, true); },
      kopieren: kopieren, get marken() { return S.marken; }, get aktiv() { return S.modus; }, stand: S.stand
    };
  }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  window.WFPMarkieren = Object.freeze({ FASSUNG: FASSUNG, FARBEN: FARBEN, ARTEN: ARTEN, KATEGORIEN: KATEGORIEN, woerter: woerter, auswahl: auswahl, quad: quad, quadZuRahmen: quadZuRahmen, einfuegen: einfuegen, mehrereEinfuegen: mehrereEinfuegen, lesen: lesen, entfernen: entfernen, mehrereEntfernen: mehrereEntfernen, aendern: aendern, kategorie: kategorie, binden: binden });
})();
