/* Eine Seite als Bild, so klein wie ohne Verlust möglich (1.2.12). „Als Bilder ausgeben“ legte jede Seite als JPEG ab: rund 0,9 MB je Textseite.
   · Seite ohne Farbe, nur Schrift und Linien auf Weiß: Graubild mit 16 Stufen, verlustfrei gepackt. Was nicht weiß ist, wird nie weiß (blasser Stempel).
   · Seite ohne Farbe, aber mit getönten Flächen oder Bildern: Graubild mit allen 256 Stufen, verlustfrei — oder JPEG, wenn das kleiner ist.
   · Farbe nur an einzelnen Stellen (Briefkopf, Stempel, Unterschrift): das Graubild mit 16 Stufen, darüber die farbigen Streifen als JPEG.
   · Seite mit viel Farbe: JPEG, etwas stärker gepackt als vorher.
   packen(canvas) → { art: 'grau4' | 'grau8' | 'gemischt' | 'jpeg', bytes, breite, hoehe, stuecke?, groesse } · zeichnen(pdfDoc, page, bild, w, h) legt es über die ganze Seite. */
(function () {
  'use strict';
  const WFP = window.WFP = window.WFP || {}, BLOCK = 16, JPEG = 0.75, FARBE_MAX = 0.35;
  const flate = async b => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const fertig = b => Object.assign(b, { groesse: (b.stuecke || []).reduce((s, x) => s + x.bytes.length, b.bytes.length) });
  const jpeg = async c => fertig({ art: 'jpeg', breite: c.width, hoehe: c.height, bytes: new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', JPEG))).arrayBuffer()) });
  /* → { grau, flaeche, bunt, streifen }. flaeche = Anteil der Blöcke, die kaum Weiß und viel Zwischenton tragen (Bild, Tönung): dort wären 16 Stufen
     ein Verlust. Schrift hat zwar Zwischentöne an den Kanten, aber immer Weiß daneben. bunt = irgendwo ist Farbe; streifen = die Bänder, in denen
     Farbe oder Fläche steht, [x, y, breite, hoehe] */
  function ansehen(d, w, h) {
    const grau = new Uint8Array(w * h), sp = Math.ceil(w / BLOCK), ze = Math.ceil(h / BLOCK), farbig = new Uint8Array(sp * ze); let bunt = false, flaeche = 0;
    for (let y = 0, i = 0, q = 0; y < h; y++) for (let x = 0; x < w; x++, i++, q += 4) {
      const r = d[q], g = d[q + 1], b = d[q + 2];
      if (r - g > 4 || g - r > 4 || r - b > 4 || b - r > 4 || g - b > 4 || b - g > 4) { farbig[(y >> 4) * sp + (x >> 4)] = 1; bunt = true; }
      grau[i] = r === g && g === b ? g : Math.round((r + g + b) / 3);
    }
    for (let v = 0; v < ze; v++) for (let u = 0; u < sp; u++) {
      let weiss = 0, mitte = 0, alle = 0;
      for (let y = v * BLOCK; y < Math.min(h, (v + 1) * BLOCK); y++) for (let x = u * BLOCK; x < Math.min(w, (u + 1) * BLOCK); x++) { const t = grau[y * w + x]; alle++; if (t === 255) weiss++; else if (t > 64) mitte++; }
      if (weiss < alle * 0.05 && mitte > alle * 0.6) { flaeche++; farbig[v * sp + u] = 1; }
    }
    const streifen = [];
    if (bunt) for (let v = 0, auf = null; v <= ze; v++) {
      let von = sp, bis = -1; if (v < ze) for (let u = 0; u < sp; u++) if (farbig[v * sp + u]) { von = Math.min(von, u); bis = u; }
      if (bis >= 0) { if (auf) { auf[0] = Math.min(auf[0], von); auf[1] = Math.max(auf[1], bis); } else auf = [von, bis, v]; }
      else if (auf) { const x = auf[0] * BLOCK, y = auf[2] * BLOCK; streifen.push([x, y, Math.min(w, (auf[1] + 1) * BLOCK) - x, Math.min(h, v * BLOCK) - y]); auf = null; }
    }
    return { grau, flaeche: flaeche / (sp * ze), bunt, streifen };
  }
  function stufen16(grau, w, h) {
    const zeile = Math.ceil(w / 2), aus = new Uint8Array(zeile * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = grau[y * w + x], s = v === 255 ? 15 : Math.min(14, Math.round(v / 17)); aus[y * zeile + (x >> 1)] |= x & 1 ? s : s << 4; }
    return aus;
  }
  async function packen(c) {
    const w = c.width, h = c.height;
    let a = null; if (typeof CompressionStream === 'function') a = ansehen(c.getContext('2d').getImageData(0, 0, w, h).data, w, h);
    if (!a || a.flaeche > 0.5) return jpeg(c);   // fast die ganze Seite ein Foto oder Scan: JPEG ist dort viel kleiner
    if (a.bunt) {
      if (a.streifen.length > 40 || a.streifen.reduce((n, [, , b, t]) => n + b * t, 0) > FARBE_MAX * w * h) return jpeg(c);
      const stuecke = [];
      for (const [x, y, b, t] of a.streifen) { const k = document.createElement('canvas'); k.width = b; k.height = t; k.getContext('2d').drawImage(c, x, y, b, t, 0, 0, b, t); stuecke.push({ x, y, b, t, bytes: (await jpeg(k)).bytes }); k.width = k.height = 0; }
      return fertig({ art: 'gemischt', breite: w, hoehe: h, stuecke, bytes: await flate(stufen16(a.grau, w, h)) });
    }
    if (!a.flaeche) return fertig({ art: 'grau4', breite: w, hoehe: h, bytes: await flate(stufen16(a.grau, w, h)) });
    const g = fertig({ art: 'grau8', breite: w, hoehe: h, bytes: await flate(a.grau) }), j = await jpeg(c);
    return g.bytes.length <= j.bytes.length ? g : j;
  }
  async function zeichnen(doc, page, b, w, h) {
    const L = window.PDFLib;
    if (b.art === 'jpeg') { page.drawImage(await doc.embedJpg(b.bytes), { x: 0, y: 0, width: w, height: h }); return; }
    const ref = doc.context.register(L.PDFRawStream.of(doc.context.obj({ Type: 'XObject', Subtype: 'Image', Width: b.breite, Height: b.hoehe, ColorSpace: 'DeviceGray', BitsPerComponent: b.art === 'grau8' ? 8 : 4, Filter: 'FlateDecode', Length: b.bytes.length }), b.bytes));
    page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(w, 0, 0, h, 0, 0), L.drawObject(page.node.newXObject('Seite', ref)), L.popGraphicsState());
    // Das Graubild trägt darunter dasselbe Bild in Grau: so bleibt an den Rändern der Streifen keine Fuge
    for (const s of b.stuecke || []) page.drawImage(await doc.embedJpg(s.bytes), { x: s.x / b.breite * w, y: h - (s.y + s.t) / b.hoehe * h, width: s.b / b.breite * w, height: s.t / b.hoehe * h });
  }
  WFP.Seitenbild = { packen, zeichnen, ansehen, stufen16 };
})();
