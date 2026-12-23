/* Seiten von selbst gerade ziehen (Klaus' Frage zum Serienscan, HS-WPP 22.12.2026, Bausitzung WPP-B3, 1.0.32). Nur Rechnung, keine Oberfläche.
 *   Der Kern entzerrt jede Seite an den Blattecken. Findet er keinen Rand (Blatt füllt das Bild, Einzugscanner) oder ist schon schief gedruckt,
 *   bleiben die Zeilen schräg. schaetzen() misst die Rest-Schräglage der Zeilen mit dem gemeinsamen Lesekern (WFPSeitePutzen.winkelSchaetzen) und
 *   glaubt ihr nur, wenn Teile der Seite für sich dasselbe sagen. ecken() dreht nicht das fertige Bild, sondern das Zielviereck: Entzerren und
 *   Geradeziehen sind EIN Rechengang, nichts wird zweimal weich. raender() füllt, was dabei von außerhalb des Blatts käme, mit dem Papierton.
 *   Winkel überall in Grad, + = Zeilen fallen nach rechts ab (wie im Lesekern). */
(function () {
  'use strict';
  if (window.WPPScanGerade) return;
  var AB = 0.15, BIS = 4, BREIT = 1000, EINIG = 0.4, SCHARF = 1.25, WENIG = 0.0006;
  function hom(M, x, y) { var n = M[6] * x + M[7] * y + M[8]; return [(M[0] * x + M[1] * y + M[2]) / n, (M[3] * x + M[4] * y + M[5]) / n]; }
  /* Das Viereck in der Quelle, das der um `grad` gerade gezogenen Seite (W × H) entspricht */
  function ecken(e, W, H, grad) {
    if (!grad) return e; var M = window.WFP.ScanBild.homographie([[0, 0], [W, 0], [W, H], [0, H]], e), a = grad * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return [[0, 0], [W, 0], [W, H], [0, H]].map(function (p) { var x = p[0] - W / 2, y = p[1] - H / 2; return hom(M, x * c - y * s + W / 2, x * s + y * c + H / 2); });
  }
  /* Papierton: der hellere Teil der Seite (75. Perzentil je Kanal), damit ein dunkler Tisch oder ein Bild ihn nicht verzieht */
  function papier(img) {
    var d = img.data, h = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)], n = 0, schritt = Math.max(1, Math.floor(d.length / 4 / 40000)) * 4;
    for (var i = 0; i < d.length; i += schritt) { h[0][d[i]]++; h[1][d[i + 1]]++; h[2][d[i + 2]]++; n++; }
    return h.map(function (x) { var s = 0, v = 255; while (v > 0 && (s += x[v]) < n * 0.25) v--; return v; });
  }
  function raender(img, grad) {
    if (!grad) return img; var W = img.width, H = img.height, d = img.data, a = grad * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), t = papier(img), r = Math.max(1, Math.round(W / 400));
    for (var y = 0; y < H; y++) { var dy = y + 0.5 - H / 2;
      // je Zeile von links und von rechts bis zur Blattkante – die Mitte wird nie angefasst
      for (var seite = 0; seite < 2; seite++) for (var k = 0; k < W; k++) { var x = seite ? W - 1 - k : k, dx = x + 0.5 - W / 2, u = dx * c - dy * s + W / 2, v = dx * s + dy * c + H / 2;
        if (u >= r && u <= W - r && v >= r && v <= H - r) break; var q = (y * W + x) * 4; d[q] = t[0]; d[q + 1] = t[1]; d[q + 2] = t[2]; } }
    return img;
  }
  function graden(gr, x0, y0, w, h) { var g = new Uint8ClampedArray(w * h); for (var y = 0; y < h; y++) g.set(gr.g.subarray((y0 + y) * gr.w + x0, (y0 + y) * gr.w + x0 + w), y * w); return { g: g, w: w, h: h }; }
  function liegend(gr) { var g = new Uint8ClampedArray(gr.w * gr.h), W = gr.h; for (var y = 0; y < gr.h; y++) for (var x = 0; x < gr.w; x++) g[x * W + (W - 1 - y)] = gr.g[y * gr.w + x]; return { g: g, w: gr.h, h: gr.w }; }
  var tinte = function (gr) { var n = 0, t = window.WFPSeitePutzen.PARAMETER.tinte; for (var i = 0; i < gr.g.length; i++) if (gr.g[i] < t) n++; return n / gr.g.length; };
  /* Schärfe der Zeilensummen je Winkel (wie im Lesekern); deutlich() vergleicht mit denselben Punkten bei ±2,5° (1 = kein Unterschied, keine Zeilen) */
  function gueteVon(gr) {
    var pkt = [], t = window.WFPSeitePutzen.PARAMETER.tinte, x, y; for (y = 0; y < gr.h; y++) for (x = 0; x < gr.w; x += 4) if (gr.g[y * gr.w + x] < t) pkt.push(x, y);
    return function (w) { var a = w * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), off = gr.w * Math.abs(s) + 5, b = new Float64Array(Math.ceil(gr.h + 2 * off) + 10), q = 0; for (var i = 0; i < pkt.length; i += 2) b[(pkt[i + 1] * c - pkt[i] * s + off) | 0]++; for (i = 0; i < b.length; i++) q += b[i] * b[i]; return q; };
  }
  function deutlich(gr, grad) { var g = gueteVon(gr); return g(grad) / Math.max(1, (g(grad - 2.5) + g(grad + 2.5)) / 2); }
  /* Zeilen, die schräger liegen als der Lesekern sucht (über 4° bis 15°)? Dann nicht raten, aber darauf hinweisen. */
  function steil(gr) { var g = gueteVon(gr), q = {}, w; for (w = -17.5; w <= 17.5; w += 0.25) q[w] = g(w); for (w = -15; w <= 15; w += 0.25) if (Math.abs(w) > BIS && q[w] > SCHARF * (q[w - 2.5] + q[w + 2.5]) / 2) return true; return false; }
  /* img: die entzerrte Seite (RGBA, etwa BREIT Punkte breit). → { grad, stand }: 'gerade' (nichts zu tun) · 'schief' (sicher gemessen) ·
     'unklar' (es sieht nach schiefen Zeilen aus, aber nicht eindeutig) · 'ohne' (leer, Foto, Zeichnung: nichts, woran man messen könnte) */
  function schaetzen(img) {
    var SP = window.WFPSeitePutzen; if (!SP) return { grad: 0, stand: 'ohne' };
    var gr = SP.hintergrund(SP.grauAus(img, true)), rx = Math.round(gr.w * 0.04), ry = Math.round(gr.h * 0.03); gr = graden(gr, rx, ry, gr.w - 2 * rx, gr.h - 2 * ry); // Blattkante und Tischrest zählen nicht
    var t = tinte(gr); if (t < WENIG) return { grad: 0, stand: 'ohne', tinte: t };
    var beide = [gr, liegend(gr)].map(function (g) { var w = SP.winkelSchaetzen(g); return { g: g, w: w, d: deutlich(g, w) }; }), b = beide[0].d >= beide[1].d ? beide[0] : beide[1]; // liegende Seite (wird später gedreht): Zeilen laufen senkrecht, der Winkel ist derselbe
    var g = b.g, teile = [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5], [0, 0, 0.5, 1], [0.5, 0, 0.5, 1]].map(function (q) { var k = graden(g, Math.floor(q[0] * g.w), Math.floor(q[1] * g.h), Math.floor(q[2] * g.w), Math.floor(q[3] * g.h)); if (tinte(k) < WENIG) return null; var w = SP.winkelSchaetzen(k); return deutlich(k, w) < SCHARF ? null : w; }).filter(function (w) { return w != null; });
    var einig = teile.filter(function (w) { return Math.abs(w - b.w) <= EINIG; }).length, r = { grad: Math.round(b.w * 100) / 100, deutlich: b.d, teile: teile, einig: einig, tinte: t };
    if (b.d < SCHARF) { r.stand = steil(beide[0].g) || steil(beide[1].g) ? 'unklar' : 'ohne'; r.grad = 0; return r; }
    var sicher = einig >= 2 && einig >= teile.length - 1 && Math.abs(b.w) < BIS - 0.05;
    if (Math.abs(b.w) < AB) { r.stand = 'gerade'; r.grad = 0; } else if (sicher) r.stand = 'schief'; else { r.stand = 'unklar'; r.grad = 0; }
    return r;
  }
  window.WPPScanGerade = { AB: AB, BIS: BIS, BREIT: BREIT, ecken: ecken, raender: raender, papier: papier, schaetzen: schaetzen };
})();
