/* „Text ändern“ – Umgebung für Browser und WebView: Leinwand, pdf.js und die mitgelieferten Schriften (kein Netz, nur Dateien der App).
 * WFPTextUmgebung.browser({ schriften: 'pfad/zu/schriften/', pdfjs? }) → U für WFPTextAendern. Andere Umgebungen (Worker, Node) geben dieselben
 * Funktionen selbst; ohne `zeichnen` prüft der Baustein nur den Text, Scans und der Notweg brauchen sie. */
(function (W) {
  'use strict';
  function browser({ schriften, pdfjs = () => W.pdfjsLib }) {
    const geladen = new Map(), gesichter = new Map(), datei = (st) => W.WFPTextAendern.schriftDatei(st);
    function schrift(st) { const n = datei(st); if (!geladen.has(n)) { const p = fetch(new URL(n + '.ttf', schriften).href).then((r) => { if (!r.ok) throw new Error('Schrift ' + n); return r.arrayBuffer(); }).then((b) => new Uint8Array(b)); p.catch(() => geladen.delete(n)); geladen.set(n, p); } return geladen.get(n); }
    async function gesicht(st) { const n = datei(st), f = 'WPPT ' + n; if (!gesichter.has(n)) gesichter.set(n, schrift(st).then((b) => new FontFace(f, b).load()).then((x) => { document.fonts.add(x); return f; })); return gesichter.get(n); }
    const leinwand = (b, h) => { const c = document.createElement('canvas'); c.width = b; c.height = h; return c; };
    const jpeg = async (c, q) => new Uint8Array(await (await new Promise((f) => c.toBlob(f, 'image/jpeg', q))).arrayBuffer());
    /** Seite i (ab 0) in der Größe `mass`; mass 0 = nur den Text lesen. → { d (RGBA), b, h, c (Leinwand), items, vp (scale 1) } */
    async function zeichnen(bytes, i, mass) {
      const pdf = await pdfjs().getDocument({ data: bytes.slice(0) }).promise;
      try { const p = await pdf.getPage(i + 1), items = (await p.getTextContent()).items, eins = p.getViewport({ scale: 1 }); if (!mass) return { items, vp: eins };
        const vp = p.getViewport({ scale: mass }), c = leinwand(Math.round(vp.width), Math.round(vp.height)), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: x, viewport: vp }).promise;
        return { d: x.getImageData(0, 0, c.width, c.height).data, b: c.width, h: c.height, c, items, vp: eins }; } finally { pdf.destroy(); }
    }
    return { schrift, gesicht, leinwand, jpeg, zeichnen };
  }
  W.WFPTextUmgebung = { browser };
})(typeof window !== 'undefined' ? window : globalThis);
