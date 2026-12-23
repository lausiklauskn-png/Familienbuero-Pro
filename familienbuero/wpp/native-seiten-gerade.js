/* Eingelesene Scan-Seiten nachträglich gerade ziehen (HS-WPP nach Klaus' Frage, 22.12.2026, Bausitzung WPP-B3, 1.0.32). Nur Rechnung;
 * Knöpfe, Speichern und „Rückgängig“ gehören dem Seitenraster in native-dokument.js (Plan-Angabe `fein`, Grad im Uhrzeigersinn).
 *   Die Seite wird NICHT neu gerastert: ihr Inhalt bekommt eine kleine Drehung um die Seitenmitte davor. Das Bild bleibt Bit für Bit, die
 *   unsichtbare Textebene dreht mit. Markierungen, Unterstreichungen und Notizen drehen mit, Felder rücken an ihre neue Stelle. */
(function () {
  'use strict';
  if (window.WPPSeitenGerade) return;
  var alt = function (k) { return !!(window.__geradeAlt && window.__geradeAlt[k]); };
  var mal = function (a, b) { return [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]]; }; // erst a, dann b
  var pkt = function (m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; };
  function rahmen(m, r) { var p = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]].map(function (q) { return pkt(m, q[0], q[1]); }), x = p.map(function (q) { return q[0]; }), y = p.map(function (q) { return q[1]; }); return [Math.min.apply(null, x), Math.min.apply(null, y), Math.max.apply(null, x), Math.max.apply(null, y)]; }
  /* Drehung um (cx, cy) im Uhrzeigersinn, in PDF-Koordinaten (y nach oben) */
  function drehung(grad, cx, cy) { var a = -grad * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [c, s, -s, c, cx - cx * c + cy * s, cy - cx * s - cy * c]; }

  /* Ist die Seite ein Scan? Gerasterte Bilder decken zusammen den größten Teil der Seite (unsichtbarer Text stört nicht). */
  async function istScan(p) {
    var O = window.pdfjsLib.OPS, l = await p.getOperatorList(), v = p.view, F = Math.abs((v[2] - v[0]) * (v[3] - v[1])), m = [1, 0, 0, 1, 0, 0], stapel = [], summe = 0;
    l.fnArray.forEach(function (f, i) {
      var a = l.argsArray[i];
      if (f === O.save) stapel.push(m); else if (f === O.restore) m = stapel.pop() || [1, 0, 0, 1, 0, 0]; else if (f === O.transform) m = mal(a, m);
      else if (f === O.paintFormXObjectBegin) { stapel.push(m); if (a && a[0]) m = mal(a[0], m); } else if (f === O.paintFormXObjectEnd) m = stapel.pop() || [1, 0, 0, 1, 0, 0];
      else if (f === O.paintImageXObject || f === O.paintInlineImageXObject || f === O.paintJpegXObject || f === O.paintImageMaskXObject) { var r = rahmen(m, [0, 0, 1, 1]), b = Math.min(v[2], r[2]) - Math.max(v[0], r[0]), h = Math.min(v[3], r[3]) - Math.max(v[1], r[1]); if (b > 0 && h > 0) summe += b * h; }
    });
    return summe / F > 0.6;
  }
  /* Seite i des offenen PDFs messen → { stand: 'schief' | 'gerade' | 'unklar' | 'ohne' | 'keinScan' | 'formular', fein: Korrektur in Grad, papier: [r, g, b] 0–1 } */
  async function messen(pdf, i) {
    var p = await pdf.getPage(i + 1); if (!alt('auchDigitale') && !await istScan(p)) return { stand: 'keinScan', fein: 0 };
    if ((await p.getAnnotations()).some(function (a) { return a.subtype === 'Widget'; })) return { stand: 'formular', fein: 0 }; // echte Formularfelder in der Datei: nicht anfassen
    var G = window.WPPScanGerade, v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: G.BREIT / Math.min(v1.width, v1.height) }), c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
    var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: x, viewport: v, annotationMode: 0 }).promise;
    var img = x.getImageData(0, 0, c.width, c.height); c.width = c.height = 0; var r = G.schaetzen(img); try { p.cleanup(); } catch (_) {}
    return { stand: r.stand, fein: -r.grad, papier: G.papier(img).map(function (n) { return n / 255; }) };
  }

  /* Seite in der PDF drehen (pdf-lib). grad im Uhrzeigersinn, wie man die Seite sieht. */
  function seite(p, grad, papier) {
    if (!grad) return; var L = window.PDFLib, ctx = p.doc.context, b = p.getCropBox(), m = drehung(grad, b.x + b.width / 2, b.y + b.height / 2), z = function (n) { return (Math.round(n * 1e6) / 1e6).toString(); };
    var grund = (papier || [1, 1, 1]).map(z).join(' ') + ' rg ' + [b.x, b.y, b.width, b.height].map(z).join(' ') + ' re f';   // die Zwickel am Rand bekommen den Papierton
    p.node.normalize(); p.node.wrapContentStreams(ctx.register(ctx.stream('q ' + grund + ' Q q ' + m.map(z).join(' ') + ' cm\n')), ctx.register(ctx.stream('\nQ')));
    var liste = p.node.Annots(); if (!liste || alt('ohneAnmerkungen')) return; var N = L.PDFName.of, zahlen = function (a) { return a ? a.asArray().map(function (x) { return x.asNumber(); }) : null; }, fertig = new Set();
    for (var i = 0; i < liste.size(); i++) {
      var a = liste.lookup(i); if (!(a instanceof L.PDFDict)) continue; var rect = zahlen(a.lookupMaybe(N('Rect'), L.PDFArray)); if (!rect) continue;
      rect = [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])]; var neu = rahmen(m, rect);
      ['QuadPoints', 'Vertices', 'L', 'CL'].forEach(function (k) { var q = zahlen(a.lookupMaybe(N(k), L.PDFArray)); if (!q) return; for (var j = 0; j + 1 < q.length; j += 2) { var n = pkt(m, q[j], q[j + 1]); q[j] = n[0]; q[j + 1] = n[1]; } a.set(N(k), ctx.obj(q)); });
      var ink = a.lookupMaybe(N('InkList'), L.PDFArray); if (ink) a.set(N('InkList'), ctx.obj(ink.asArray().map(function (_, k) { var q = zahlen(ink.lookup(k, L.PDFArray)); for (var j = 0; j + 1 < q.length; j += 2) { var n = pkt(m, q[j], q[j + 1]); q[j] = n[0]; q[j + 1] = n[1]; } return q; })));
      var an = zahlen(a.lookupMaybe(N('WPPAnker'), L.PDFArray)); if (an) { var d = punkt(an[0], an[1], grad, p); a.set(N('WPPAnker'), ctx.obj(d)); }
      // Erscheinungsbild: seine Matrix dreht mit, das Rect wird der neue Umriss (PDF 12.5.5). Ein Notizzettel bleibt aufrecht und rückt nur mit.
      var text = String(a.lookup(N('Subtype'))) === '/Text', ap = a.lookupMaybe(N('AP'), L.PDFDict), f = ap && ap.lookup(N('N'));
      if (text) { var w = rect[2] - rect[0], h = rect[3] - rect[1], mi = pkt(m, (rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2); neu = [mi[0] - w / 2, mi[1] - h / 2, mi[0] + w / 2, mi[1] + h / 2]; }
      else (f instanceof L.PDFDict ? f.values().map(function (r) { return ctx.lookup(r); }) : [f]).forEach(function (st) {
        if (!st || !st.dict || fertig.has(st)) return; fertig.add(st); var B = zahlen(st.dict.lookupMaybe(N('BBox'), L.PDFArray)); if (!B) return; var M = zahlen(st.dict.lookupMaybe(N('Matrix'), L.PDFArray)) || [1, 0, 0, 1, 0, 0], T = rahmen(M, B);
        var sx = T[2] > T[0] ? (rect[2] - rect[0]) / (T[2] - T[0]) : 1, sy = T[3] > T[1] ? (rect[3] - rect[1]) / (T[3] - T[1]) : 1, voll = mal(mal(M, [sx, 0, 0, sy, rect[0] - T[0] * sx, rect[1] - T[1] * sy]), m); st.dict.set(N('Matrix'), ctx.obj(voll)); neu = rahmen(voll, B);
      });
      a.set(N('Rect'), ctx.obj(neu));
    }
  }
  /* Lage in % der angezeigten Seite: Punkt bzw. Kasten (die Mitte rückt mit, Größe und Ausrichtung bleiben – so liegt ein Feld wieder auf seiner Linie) */
  function drehPunkt(x, y, grad, W, H) { var a = grad * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), dx = (x - 50) / 100 * W, dy = (y - 50) / 100 * H; return [50 + (dx * c - dy * s) / W * 100, 50 + (dx * s + dy * c) / H * 100]; }
  function punkt(x, y, grad, p) { var b = p.getCropBox(), quer = p.getRotation().angle % 180 !== 0; return drehPunkt(x, y, grad, quer ? b.height : b.width, quer ? b.width : b.height); }
  function kasten(r, grad, W, H) { var m = drehPunkt(r.x + r.w / 2, r.y + r.h / 2, grad, W, H); return { x: m[0] - r.w / 2, y: m[1] - r.h / 2, w: r.w, h: r.h }; }
  /* Textstück [text, x, y, b, h, ecken?] in % der Seite: trägt es die vier Ecken der schrägen Schrift (Lesekern 3), drehen sie mit und der Kasten wird
     aus ihnen neu; liegt die Schrift danach gerade, fallen sie weg. Ältere Stücke haben nur den geraden Kasten: die Mitte rückt mit. */
  function stueck(it, grad, W, H) {
    var e = it[5]; if (!Array.isArray(e) || e.length !== 8) { var r = kasten({ x: it[1], y: it[2], w: it[3], h: it[4] }, grad, W, H); return [it[0], r.x, r.y, r.w, r.h].concat(it.slice(5)); }
    var n = [], i; for (i = 0; i < 8; i += 2) { var q = drehPunkt(e[i], e[i + 1], grad, W, H); n.push(q[0], q[1]); }
    var xs = [n[0], n[2], n[4], n[6]], ys = [n[1], n[3], n[5], n[7]], x = Math.min.apply(null, xs), y = Math.min.apply(null, ys), b = Math.max.apply(null, xs) - x, h = Math.max.apply(null, ys) - y;
    var rest = Math.atan2((n[3] - n[1]) * H, (n[2] - n[0]) * W) * 180 / Math.PI; return [it[0], x, y, b, h].concat(Math.abs(rest) < 0.15 ? [] : [n], it.slice(6));
  }
  window.WPPSeitenGerade = { messen: messen, istScan: istScan, seite: seite, kasten: kasten, stueck: stueck };
})();
