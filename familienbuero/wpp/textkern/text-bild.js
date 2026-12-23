/* „Text ändern“ – Bildteil für Scans (WPP-B4, 22.12.2026). Ohne Oberfläche, läuft im Browser und in Node.
 *
 * Auf einem Scan steckt der alte Text in den Bildpunkten. Ein Kasten darüber ließe ihn darunter liegen – darum werden die Punkte selbst
 * ersetzt: nur die Schriftpunkte der Zeile, durch das daneben gemessene Papier (auch farbig oder mit Verlauf, samt Körnung). Linien und
 * Nachbartext bleiben. JPEG wird dabei NICHT neu komprimiert: die Koeffizienten werden gelesen, nur die berührten Blöcke neu gerechnet
 * und alles verlustfrei wieder verpackt – der Rest des Bildes bleibt Bildpunkt für Bildpunkt gleich. Unkomprimierte und mit Flate
 * gepackte Bilder (Grau/RGB, 8 Bit; 1 Bit) ebenso. Was nicht geht (CMYK, JPEG 2000, Fax, JBIG2 …) gibt null zurück → Notweg.
 */
(function (W) {
  'use strict';
  const ZZ = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
  const COS = new Float64Array(64); for (let u = 0; u < 8; u++) for (let x = 0; x < 8; x++) COS[u * 8 + x] = Math.cos((2 * x + 1) * u * Math.PI / 16) * (u ? 0.5 : Math.SQRT1_2 / 2);

  /* ---------- JPEG: Koeffizienten lesen (Grundverfahren und progressiv) ---------- */
  function jpegLesen(b) {
    if (b[0] !== 0xff || b[1] !== 0xd8) return null;
    const J = { q: [], komp: [], kopf: [], adobe: -1 }, dc = [], ac = []; let i = 2, dri = 0, F = null; const u16 = (o) => b[o] << 8 | b[o + 1];
    const tafel = (z, w) => { const t = { max: new Int32Array(18).fill(-1), ab: new Int32Array(17), v: w }; let c = 0, k = 0; for (let l = 1; l <= 16; l++) { t.ab[l] = k - c; if (z[l - 1]) { c += z[l - 1]; k += z[l - 1]; t.max[l] = c - 1; } c <<= 1; } return t; };
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m === 0xff) { i++; continue; } if (m === 0xd9) break; if (m === 0 || m === 1 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      const l = u16(i + 2), s = i + 4, e = i + 2 + l;
      if (m === 0xdb) { let o = s; while (o < e) { const p = b[o] >> 4, id = b[o++] & 15, t = new Int32Array(64); for (let k = 0; k < 64; k++) { t[ZZ[k]] = p ? u16(o) : b[o]; o += p ? 2 : 1; } J.q[id] = { t, p }; } }
      else if (m === 0xc4) { let o = s; while (o < e) { const c = b[o] >> 4, id = b[o++] & 15, z = b.subarray(o, o + 16); let n = 0; for (const x of z) n += x; o += 16; (c ? ac : dc)[id] = tafel(z, b.subarray(o, o + n)); o += n; } }
      else if (m === 0xc0 || m === 0xc1 || m === 0xc2) {
        if (F || b[s] !== 8) return null; F = J; J.prog = m === 0xc2; J.h = u16(s + 1); J.b = u16(s + 3); const n = b[s + 5]; if (n !== 1 && n !== 3) return null;
        for (let k = 0; k < n; k++) { const o = s + 6 + k * 3; J.komp.push({ id: b[o], H: b[o + 1] >> 4, V: b[o + 1] & 15, tq: b[o + 2] }); }
        if (n === 1) J.komp[0].H = J.komp[0].V = 1;
        J.Hm = Math.max(...J.komp.map((c) => c.H)); J.Vm = Math.max(...J.komp.map((c) => c.V)); J.mx = Math.ceil(J.b / (8 * J.Hm)); J.my = Math.ceil(J.h / (8 * J.Vm));
        for (const c of J.komp) { c.bb = J.mx * c.H; c.bh = J.my * c.V; c.nb = Math.ceil(Math.ceil(J.b * c.H / J.Hm) / 8); c.nh = Math.ceil(Math.ceil(J.h * c.V / J.Vm) / 8); c.k = new Int16Array(c.bb * c.bh * 64); }
      } else if (m > 0xc2 && m < 0xd0 && m !== 0xc8 && m !== 0xcc) return null;
      else if (m === 0xdd) dri = u16(s);
      else if (m === 0xda) { if (!F) return null; i = scan(s, e); if (i < 0) return null; continue; }
      else { J.kopf.push(b.slice(i, e)); if (m === 0xee && b[s] === 65 && b[s + 1] === 100) J.adobe = b[s + 11]; }
      i = e;
    }
    return F ? J : null;
    function scan(s, e) {
      const n = b[s], ks = []; for (let k = 0; k < n; k++) { const c = J.komp.find((x) => x.id === b[s + 1 + k * 2]); if (!c) return -1; c.td = dc[b[s + 2 + k * 2] >> 4]; c.ta = ac[b[s + 2 + k * 2] & 15]; ks.push(c); }
      const ss = b[s + 1 + n * 2], se = J.prog ? b[s + 2 + n * 2] : 63, ah = b[s + 3 + n * 2] >> 4, al = b[s + 3 + n * 2] & 15; let o = e, akk = 0, anz = 0, eob = 0;
      const bit = () => { if (!anz) { akk = b[o++]; if (akk === undefined) { akk = 0; } if (akk === 0xff) { if (b[o] === 0) o++; else { o--; akk = 0; } } anz = 8; } anz--; return akk >> anz & 1; };
      const bits = (k) => { let v = 0; while (k--) v = v << 1 | bit(); return v; }, wert = (k) => { if (!k) return 0; const v = bits(k); return v < 1 << (k - 1) ? v - (1 << k) + 1 : v; };
      const sym = (t) => { let c = 0; for (let l = 1; l <= 16; l++) { c = c << 1 | bit(); if (t.max[l] >= 0 && c <= t.max[l] && c + t.ab[l] >= 0) return t.v[c + t.ab[l]]; } throw new Error('JPEG'); };
      const block = (c, p) => { const K = c.k;
        if (!J.prog) { c.pred += wert(sym(c.td)); K[p] = c.pred; for (let k = 1; k < 64;) { const rs = sym(c.ta), r = rs >> 4, z = rs & 15; if (!z) { if (r < 15) break; k += 16; continue; } k += r; K[p + ZZ[k]] = wert(z); k++; } return; }
        if (!ss) { if (!ah) { c.pred += wert(sym(c.td)); K[p] = c.pred << al; } else if (bit()) K[p] |= 1 << al; return; }
        if (!ah) { if (eob) { eob--; return; } for (let k = ss; k <= se;) { const rs = sym(c.ta), r = rs >> 4, z = rs & 15; if (!z) { if (r < 15) { eob = (1 << r) - 1 + (r ? bits(r) : 0); break; } k += 16; continue; } k += r; K[p + ZZ[k]] = wert(z) * (1 << al); k++; } return; }
        const p1 = 1 << al, m1 = -1 << al; let k = ss; const nach = (q) => { if (bit() && !(K[q] & p1)) K[q] += K[q] > 0 ? p1 : m1; };
        if (!eob) for (; k <= se; k++) { const rs = sym(c.ta); let r = rs >> 4, z = rs & 15, v = 0; if (!z) { if (r < 15) { eob = (1 << r) + (r ? bits(r) : 0); break; } } else v = bit() ? p1 : m1; for (; k <= se; k++) { const q = p + ZZ[k]; if (K[q]) nach(q); else { if (!r) { if (v) K[q] = v; break; } r--; } } }
        if (eob) { for (; k <= se; k++) { const q = p + ZZ[k]; if (K[q]) nach(q); } eob--; } };
      ks.forEach((c) => { c.pred = 0; }); const einzeln = n === 1, c0 = ks[0], ges = einzeln ? c0.nb * c0.nh : J.mx * J.my;
      for (let m = 0; m < ges; m++) {
        if (dri && m && m % dri === 0) { anz = 0; eob = 0; while (o < b.length - 1 && !(b[o] === 0xff && b[o + 1] >= 0xd0 && b[o + 1] <= 0xd7)) { if (b[o] === 0xff && b[o + 1] !== 0 && b[o + 1] !== 0xff) break; o++; } if (b[o + 1] >= 0xd0 && b[o + 1] <= 0xd7) o += 2; ks.forEach((c) => { c.pred = 0; }); }
        if (einzeln) block(c0, (Math.floor(m / c0.nb) * c0.bb + m % c0.nb) * 64);
        else { const x = m % J.mx, y = Math.floor(m / J.mx); for (const c of ks) for (let v = 0; v < c.V; v++) for (let h = 0; h < c.H; h++) block(c, ((y * c.V + v) * c.bb + x * c.H + h) * 64); }
      }
      while (o < b.length - 1 && !(b[o] === 0xff && b[o + 1] !== 0 && !(b[o + 1] >= 0xd0 && b[o + 1] <= 0xd7))) o++; return o;
    }
  }
  const STD = { // Anhang K: diese Tafeln kennen jedes Zeichen
    dc: [[[0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]], [[0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]]],
    ac: [['0002010303020403050504040000017d', '01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa'], ['00020102040403040705040400010277', '0001020311040521310612415107617113223281081442 91a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa']].map((p) => p.map((h) => h.replace(/\s/g, '').match(/../g).map((x) => parseInt(x, 16)))) };
  function jpegPacken(J) { // immer als Grundverfahren, ohne Neuquantisierung
    let aus = new Uint8Array(1 << 20), n = 0; const raum = (k) => { if (n + k > aus.length) { const x = new Uint8Array(aus.length * 2 + k); x.set(aus); aus = x; } }, by = (...x) => { raum(x.length); for (const v of x) aus[n++] = v & 255; }, folge = (a) => { raum(a.length); aus.set(a, n); n += a.length; };
    by(0xff, 0xd8); J.kopf.forEach(folge);
    J.q.forEach((q, id) => { by(0xff, 0xdb, 0, q.p ? 131 : 67, q.p << 4 | id); for (let k = 0; k < 64; k++) { const v = q.t[ZZ[k]]; if (q.p) by(v >> 8, v); else by(v); } });
    const N = J.komp.length; by(0xff, 0xc1 - (J.q.some((q) => q && q.p) ? 0 : 1), 0, 8 + N * 3, 8, J.h >> 8, J.h, J.b >> 8, J.b, N); J.komp.forEach((c) => by(c.id, c.H << 4 | c.V, c.tq));
    const codes = (z, w) => { const t = []; let c = 0, k = 0; for (let l = 1; l <= 16; l++) { for (let j = 0; j < z[l - 1]; j++) t[w[k++]] = [c++, l]; c <<= 1; } return t; }, T = [0, 1].map((k) => ({ dc: codes(...STD.dc[k]), ac: codes(...STD.ac[k]) }));
    [0, 1].slice(0, N > 1 ? 2 : 1).forEach((k) => { for (const [cl, [z, w]] of [[0, STD.dc[k]], [1, STD.ac[k]]]) { by(0xff, 0xc4, (19 + w.length) >> 8, 19 + w.length, cl << 4 | k); folge(Uint8Array.from(z)); folge(Uint8Array.from(w)); } });
    by(0xff, 0xda, 0, 6 + N * 2, N); J.komp.forEach((c, k) => by(c.id, k ? 0x11 : 0)); by(0, 63, 0);
    let akk = 0, anz = 0; const schreib = (v, l) => { akk = akk << l | v; anz += l; while (anz >= 8) { const x = akk >> (anz - 8) & 255; if (n + 2 > aus.length) raum(2); aus[n++] = x; if (x === 255) aus[n++] = 0; anz -= 8; } akk &= (1 << anz) - 1; };
    const gross = (v) => 32 - Math.clz32(Math.abs(v)), wert = (v, l) => { if (l) schreib(v < 0 ? v + (1 << l) - 1 : v, l); }; const pred = J.komp.map(() => 0);
    const block = (c, ci, p) => { const K = c.k, t = T[ci ? 1 : 0], d = K[p] - pred[ci]; pred[ci] = K[p]; let l = gross(d); schreib(...t.dc[l]); wert(d, l); let r = 0; for (let k = 1; k < 64; k++) { const v = K[p + ZZ[k]]; if (!v) { r++; continue; } while (r > 15) { schreib(...t.ac[0xf0]); r -= 16; } l = gross(v); schreib(...t.ac[r << 4 | l]); wert(v, l); r = 0; } if (r) schreib(...t.ac[0]); };
    for (let y = 0; y < J.my; y++) for (let x = 0; x < J.mx; x++) J.komp.forEach((c, ci) => { for (let v = 0; v < c.V; v++) for (let h = 0; h < c.H; h++) block(c, ci, ((y * c.V + v) * c.bb + x * c.H + h) * 64); });
    if (anz) schreib((1 << (8 - anz)) - 1, 8 - anz); by(0xff, 0xd9); return aus.slice(0, n);
  }
  const TMP = new Float64Array(64);
  function idct(K, p, q, aus) { for (let v = 0; v < 8; v++) for (let x = 0; x < 8; x++) { let s = 0; for (let u = 0; u < 8; u++) { const k = K[p + v * 8 + u]; if (k) s += k * q[v * 8 + u] * COS[u * 8 + x]; } TMP[v * 8 + x] = s; } for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { let s = 0; for (let v = 0; v < 8; v++) s += TMP[v * 8 + x] * COS[v * 8 + y]; aus[y * 8 + x] = s + 128; } }
  function fdct(ein, q, K, p) { for (let y = 0; y < 8; y++) for (let u = 0; u < 8; u++) { let s = 0; for (let x = 0; x < 8; x++) s += (ein[y * 8 + x] - 128) * COS[u * 8 + x]; TMP[y * 8 + u] = s; } for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) { let s = 0; for (let y = 0; y < 8; y++) s += TMP[y * 8 + u] * COS[v * 8 + y]; K[p + v * 8 + u] = Math.max(-1023, Math.min(1023, Math.round(s / q[v * 8 + u]))); } }

  /* ---------- Bild aus der PDF öffnen: lesen(x,y,b,h) → RGB, schreiben(…) nur berührte Punkte, fertig() → Bytes ---------- */
  function jpegBild(bytes) {
    let J; try { J = jpegLesen(bytes); } catch { return null; } if (!J) return null; const rgbDirekt = J.komp.length === 3 && (J.adobe === 0 || (J.adobe < 0 && J.komp[0].id === 82 && J.komp[1].id === 71)); const B = new Float64Array(64);
    const ebene = (c, x0, y0, x1, y1) => { const bx0 = x0 >> 3, by0 = y0 >> 3, bx1 = Math.min(c.bb, (x1 + 7) >> 3), by1 = Math.min(c.bh, (y1 + 7) >> 3), w = (bx1 - bx0) * 8, d = new Float32Array(w * (by1 - by0) * 8); for (let by = by0; by < by1; by++) for (let bx = bx0; bx < bx1; bx++) { idct(c.k, (by * c.bb + bx) * 64, J.q[c.tq].t, B); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) d[((by - by0) * 8 + y) * w + (bx - bx0) * 8 + x] = B[y * 8 + x]; } return { d, w, x0: bx0 * 8, y0: by0 * 8, bx0, by0, bx1, by1 }; };
    return { b: J.b, h: J.h, art: 'jpeg',
      lesen(x, y, b, h) { const E = J.komp.map((c) => ebene(c, Math.floor(x * c.H / J.Hm), Math.floor(y * c.V / J.Vm), Math.ceil((x + b) * c.H / J.Hm), Math.ceil((y + h) * c.V / J.Vm))), aus = new Float32Array(b * h * 3);
        for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) { const v = E.map((e, k) => { const c = J.komp[k]; return e.d[(Math.floor((y + j) * c.V / J.Vm) - e.y0) * e.w + Math.floor((x + i) * c.H / J.Hm) - e.x0]; }), o = (j * b + i) * 3; if (v.length === 1) aus[o] = aus[o + 1] = aus[o + 2] = v[0]; else if (rgbDirekt) { aus[o] = v[0]; aus[o + 1] = v[1]; aus[o + 2] = v[2]; } else { const cb = v[1] - 128, cr = v[2] - 128; aus[o] = v[0] + 1.402 * cr; aus[o + 1] = v[0] - 0.344136 * cb - 0.714136 * cr; aus[o + 2] = v[0] + 1.772 * cb; } } return aus; },
      schreiben(x, y, b, h, rgb, maske) { // maske: 1 = dieser Punkt ist neu
        J.komp.forEach((c, k) => { const fx = J.Hm / c.H, fy = J.Vm / c.V, e = ebene(c, Math.floor(x / fx), Math.floor(y / fy), Math.ceil((x + b) / fx), Math.ceil((y + h) / fy)), an = new Set();
          for (let cy = Math.floor(y / fy); cy < Math.ceil((y + h) / fy); cy++) for (let cx = Math.floor(x / fx); cx < Math.ceil((x + b) / fx); cx++) { let s = 0, n = 0, m = 0; for (let j = 0; j < fy; j++) for (let i = 0; i < fx; i++) { const px = cx * fx + i - x, py = cy * fy + j - y; if (px < 0 || py < 0 || px >= b || py >= h) continue; const o = py * b + px, R = rgb[o * 3], G = rgb[o * 3 + 1], A = rgb[o * 3 + 2]; m |= maske[o]; n++; s += J.komp.length === 1 || (!rgbDirekt && k === 0) ? 0.299 * R + 0.587 * G + 0.114 * A : rgbDirekt ? [R, G, A][k] : k === 1 ? 128 - 0.168736 * R - 0.331264 * G + 0.5 * A : 128 + 0.5 * R - 0.418688 * G - 0.081312 * A; } if (!m || !n || cy - e.y0 >= (e.by1 - e.by0) * 8 || cx - e.x0 >= e.w) continue; e.d[(cy - e.y0) * e.w + cx - e.x0] = s / n; an.add((cy >> 3) * c.bb + (cx >> 3)); }
          for (const p of an) { const bx = p % c.bb - e.bx0, by = Math.floor(p / c.bb) - e.by0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) B[j * 8 + i] = Math.max(0, Math.min(255, e.d[(by * 8 + j) * e.w + bx * 8 + i])); fdct(B, J.q[c.tq].t, c.k, p * 64); } }); },
      fertig: () => jpegPacken(J) };
  }
  function rohBild(d, b, h, N, bits, zeile) { const px = (x, y, k) => (bits === 8 ? d[y * zeile + x * N + k] : (d[y * zeile + (x >> 3)] >> (7 - (x & 7)) & 1) * 255);
    return { b, h, art: 'roh', lesen(x, y, w, l) { const a = new Float32Array(w * l * 3); for (let j = 0; j < l; j++) for (let i = 0; i < w; i++) for (let k = 0; k < 3; k++) a[(j * w + i) * 3 + k] = px(x + i, y + j, N === 1 ? 0 : k); return a; },
      schreiben(x, y, w, l, rgb, m) { for (let j = 0; j < l; j++) for (let i = 0; i < w; i++) { if (!m[j * w + i]) continue; const o = (j * w + i) * 3; if (bits === 8) for (let k = 0; k < N; k++) d[(y + j) * zeile + (x + i) * N + k] = N === 1 ? 0.299 * rgb[o] + 0.587 * rgb[o + 1] + 0.114 * rgb[o + 2] : rgb[o + k]; else { const p = (y + j) * zeile + ((x + i) >> 3), q = 128 >> ((x + i) & 7); if (rgb[o] > 127) d[p] |= q; else d[p] &= ~q; } } }, fertig: () => d }; }
  /** obj: PDFRawStream des Bildes. null = nicht verlustfrei änderbar. */
  function oeffnen(dok, obj) {
    const P = W.PDFLib, N = (s) => P.PDFName.of(s), d = obj.dict, nm = (o) => (o && o.asString ? o.asString().slice(1) : ''), z = (k, v) => { const x = d.lookup(N(k)); return x instanceof P.PDFNumber ? x.asNumber() : v; };
    if (d.has(N('SMask')) || d.has(N('Mask')) || d.has(N('Decode')) || nm(d.lookup(N('ImageMask')))) return null; if (String(d.lookup(N('ImageMask'))) === 'true') return null;
    let f = d.lookup(N('Filter')), inhalt = obj.contents;
    if (f instanceof P.PDFArray) { // Verpackung in Verpackung ([/ASCII85Decode /DCTDecode] …): die äußeren zuerst auspacken
      const n = f.size(); if (n > 1) { const aussen = dok.context.obj({}); aussen.set(N('Filter'), dok.context.obj(Array.from({ length: n - 1 }, (x, k) => f.lookup(k)))); if (d.has(N('DecodeParms'))) { const dp = d.lookup(N('DecodeParms')); if (dp instanceof P.PDFArray) for (let k = 0; k < n - 1; k++) if (dp.lookup(k) instanceof P.PDFDict) return null; } try { inhalt = P.decodePDFRawStream(P.PDFRawStream.of(aussen, obj.contents)).decode(); } catch { return null; } }
      f = f.lookup(n - 1); }
    f = nm(f);
    let cs = d.lookup(N('ColorSpace')), n = 0; if (cs instanceof P.PDFArray) { if (nm(cs.lookup(0)) === 'ICCBased') n = cs.lookup(1).dict.lookup(N('N')).asNumber(); else if (nm(cs.lookup(0)) === 'CalRGB') n = 3; else if (nm(cs.lookup(0)) === 'CalGray') n = 1; } else n = { DeviceRGB: 3, DeviceGray: 1, RGB: 3, G: 1 }[nm(cs)] || 0;
    const neu = (bytes, filter) => { const x = {}; d.entries().forEach(([k, w]) => { if (!['/Length', '/Filter', '/DecodeParms', '/DP'].includes(k.asString())) x[k.asString().slice(1)] = w; }); return filter ? dok.context.stream(bytes, Object.assign(x, { Filter: filter })) : dok.context.flateStream(bytes, x); };
    if (f === 'DCTDecode') { if (n !== 1 && n !== 3) return null; const B = jpegBild(inhalt); if (!B || (n === 1) !== (jpegKomp(inhalt) === 1)) return null; return Object.assign(B, { objekt: () => neu(B.fertig(), 'DCTDecode') }); }
    const b = z('Width', 0), h = z('Height', 0), bits = z('BitsPerComponent', 8); if (!b || !h || (n !== 1 && n !== 3) || !(bits === 8 || (bits === 1 && n === 1)) || !['', 'FlateDecode'].includes(f)) return null;
    const zeile = bits === 8 ? b * n : (b + 7) >> 3; let roh; try { roh = f ? P.decodePDFRawStream(inhalt === obj.contents ? obj : P.PDFRawStream.of(dok.context.obj({ Filter: 'FlateDecode' }), inhalt)).decode() : inhalt; } catch { return null; }
    let dp = d.lookup(N('DecodeParms')); if (dp instanceof P.PDFArray) dp = dp.lookup(0); const pr = dp && dp.lookup && dp.lookup(N('Predictor')) ? dp.lookup(N('Predictor')).asNumber() : 1;
    if (pr >= 10) roh = pngRueck(roh, zeile, h, bits === 8 ? n : 1); else if (pr !== 1) return null; if (!roh || roh.length < zeile * h) return null;
    const B = rohBild(Uint8Array.from(roh.subarray(0, zeile * h)), b, h, n, bits, zeile); return Object.assign(B, { objekt: () => neu(B.fertig()) });
  }
  function jpegKomp(b) { for (let i = 2; i < b.length - 9;) { if (b[i] !== 255) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc2) return b[i + 9]; i += 2 + (b[i + 2] << 8 | b[i + 3]); } return 0; }
  function pngRueck(r, zeile, h, bpp) { if (r.length < (zeile + 1) * h) return null; const a = new Uint8Array(zeile * h); for (let y = 0; y < h; y++) { const f = r[y * (zeile + 1)]; for (let x = 0; x < zeile; x++) { const v = r[y * (zeile + 1) + 1 + x], l = x >= bpp ? a[y * zeile + x - bpp] : 0, o = y ? a[(y - 1) * zeile + x] : 0, c = x >= bpp && y ? a[(y - 1) * zeile + x - bpp] : 0; let p = 0; if (f === 1) p = l; else if (f === 2) p = o; else if (f === 3) p = (l + o) >> 1; else if (f === 4) { const q = l + o - c, pa = Math.abs(q - l), pb = Math.abs(q - o), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? l : pb <= pc ? o : c; } a[y * zeile + x] = v + p; } } return a; }

  /* ---------- Schriftpunkte einer Zeile finden und durch Papier ersetzen ---------- */
  /** px: { b, h, d: RGB }, lage(x,y) → [p, q] (entlang der Zeile, quer dazu; Grundlinie q0, Schrifthöhe H, alles in Bildpunkten).
   *  Gibt { maske, farbe, tinte } zurück und schreibt das Papier in px.d. */
  function zeileLeeren(px, lage, p1, p2, q0, H, opt = {}) {
    const { b, h, d } = px, n = b * h, lum = new Float32Array(n); for (let i = 0; i < n; i++) lum[i] = 0.299 * d[i * 3] + 0.587 * d[i * 3 + 1] + 0.114 * d[i * 3 + 2];
    // Papier: Median je Kachel (1,6 Schrifthöhen), dazwischen weich – trägt Farbe, Verlauf und Schatten
    const K = Math.max(8, Math.round(H * 1.6)), gx = Math.max(1, Math.round(b / K)), gy = Math.max(1, Math.round(h / K)), gitter = new Float32Array((gx + 1) * (gy + 1) * 3), med = (a) => { a.sort(); return a[a.length >> 1] || 0; };
    for (let j = 0; j <= gy; j++) for (let i = 0; i <= gx; i++) { const mx = i * b / gx, my = j * h / gy, x0 = Math.max(0, Math.round(mx - K)), x1 = Math.min(b, Math.round(mx + K)), y0 = Math.max(0, Math.round(my - K)), y1 = Math.min(h, Math.round(my + K)), st = Math.max(1, Math.round(K / 14)), ls = []; for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) ls.push(y * b + x); const m = med(Float32Array.from(ls, (o) => lum[o])), nah = ls.filter((o) => Math.abs(lum[o] - m) < 14); for (let k = 0; k < 3; k++) gitter[(j * (gx + 1) + i) * 3 + k] = med(Float32Array.from(nah.length ? nah : ls, (o) => d[o * 3 + k])); }
    const papier = (x, y, k) => { const u = x / b * gx, v = y / h * gy, i = Math.min(gx - 1, Math.floor(u)), j = Math.min(gy - 1, Math.floor(v)), fx = u - i, fy = v - j, g = (a, c) => gitter[(c * (gx + 1) + a) * 3 + k]; return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy; };
    const diff = new Float32Array(n), roh = []; for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) { const o = y * b + x; let s = 0; for (let k = 0; k < 3; k++) s = Math.max(s, Math.abs(d[o * 3 + k] - papier(x, y, k))); diff[o] = s; if ((o & 7) === 0) roh.push(s); }
    const rausch = med(Float32Array.from(roh)), schwelle = Math.max(16, Math.min(60, rausch * 5 + 6)); const tinte = new Uint8Array(n); for (let i = 0; i < n; i++) tinte[i] = diff[i] > schwelle ? 1 : 0;
    /* In kleiner Schrift berühren sich die Füße der Buchstaben fast: ihre unterste Reihe sieht aus wie eine Linie und blieb als feiner Strich stehen
       (Befund HS-WPP 22.12.2026). Eine echte Linie ist überall dünn – oder sie läuft durch, wo weder darüber noch darunter Schrift steht (Wortlücke, Rand). */
    const istLinie = (sy, a, s, e, quer) => { const dick = Math.max(3, Math.round(H * 0.25)), hoch = Math.round(H * 0.7), an = (q, k) => q >= 0 && q < quer && tinte[sy ? k * b + q : q * b + k]; let bein = 0, leer = 0, frei = 0;
      for (let k = s; k < e; k++) { if (!an(a, k)) continue; let o = 0, u = 0; while (o <= hoch && an(a - o - 1, k)) o++; while (u <= hoch && an(a + u + 1, k)) u++; if (o + u + 1 > dick) bein++; let da = false; for (let q = o + 2; q <= hoch && !da; q++) da = !!an(a - q, k); for (let q = u + 2; q <= hoch && !da; q++) da = !!an(a + q, k); if (da || o + u + 1 > dick) leer = 0; else frei = Math.max(frei, ++leer); }
      return bein < (e - s) * 0.08 || frei >= Math.max(3, H * 0.22); };
    // Linien (lang und dünn, waagerecht oder senkrecht zum Text) gehören nicht zur Schrift
    const linie = new Uint8Array(n), lang = Math.round(H * 2.2); const lauf = (sx, sy, n1, n2) => { for (let a = 0; a < n1; a++) { let s = -1, luecke = 0; for (let c = 0; c <= n2; c++) { const o = c < n2 ? (sy ? c * b + a : a * b + c) : -1; if (o >= 0 && tinte[o]) { if (s < 0) s = c; luecke = 0; } else if (s >= 0 && (o < 0 || ++luecke > 1)) { if (c - luecke - s >= lang && istLinie(sy, a, s, c - luecke, n1)) for (let e = s; e < c; e++) linie[sy ? e * b + a : a * b + e] = 1; s = -1; luecke = 0; } } } }; lauf(1, 0, h, b); lauf(0, 1, b, h);
    { const l2 = linie.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < b - 1; x++) { const o = y * b + x; if (!linie[o]) continue; for (const e of [o - b, o + b, o - 1, o + 1]) if (tinte[e] && diff[e] < 90) l2[e] = 1; } linie.set(l2); }
    // zusammenhängende Schriftteile, die in der Zeile liegen
    const marke = new Int32Array(n), maske = new Uint8Array(n), stapel = []; let nr = 0; const kern = [];
    const drin = (x, y, r = 0) => { const [p, q] = lage(x, y); return p >= p1 - r && p <= p2 + r && q >= q0 - H * 0.32 - r && q <= q0 + H * 1.02 + r; };
    for (let s = 0; s < n; s++) { if (!tinte[s] || linie[s] || marke[s]) continue; nr++; stapel.push(s); marke[s] = nr; const teil = []; let inn = 0; while (stapel.length) { const o = stapel.pop(), x = o % b, y = (o - x) / b; teil.push(o); if (drin(x, y)) inn++; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= b || Y >= h) continue; const e = Y * b + X; if (tinte[e] && !linie[e] && !marke[e]) { marke[e] = nr; stapel.push(e); } } }
      if (inn >= teil.length * 0.6) for (const o of teil) { maske[o] = 1; kern.push(o); } else if (inn) for (const o of teil) { const x = o % b, y = (o - x) / b, [p, q] = lage(x, y); if (p >= p1 && p <= p2 && q > q0 - H * 0.05 && q < q0 + H * 0.78 && teil.length > H * H * 0.4) { maske[o] = 1; kern.push(o); } } }
    // Saum: weiche Kanten und JPEG-Schatten mitnehmen, aber nie Linien oder fremde Schrift
    const r = Math.max(1, Math.round(H * 0.09) + 1), saum = maske.slice(); for (const o of kern) { const x = o % b, y = (o - x) / b; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= b || Y >= h) continue; const e = Y * b + X; if (!linie[e] && !(tinte[e] && !maske[e])) saum[e] = 1; } }
    const stark = kern.slice().sort((a, c) => diff[c] - diff[a]).slice(0, Math.max(6, kern.length >> 2)), farbe = [0, 1, 2].map((k) => Math.max(0, Math.min(255, Math.round(med(Float32Array.from(stark, (o) => d[o * 3 + k]))))));
    const voll = med(Float32Array.from(stark, (o) => diff[o])), fest = new Uint8Array(n); for (const o of kern) if (diff[o] > voll * 0.5) fest[o] = 1; // kräftige Punkte: Form der Buchstaben ohne weiche Kanten, zum Messen
    const frei = []; for (let i = 0; i < n; i += 3) if (!tinte[i] && !saum[i] && diff[i] < schwelle * 0.6) frei.push(i); let zz = 12345; const zufall = () => (zz = (zz * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    if (!opt.nurMessen) for (let o = 0; o < n; o++) { if (!saum[o]) continue; const x = o % b, y = (o - x) / b, f = frei.length ? frei[Math.floor(zufall() * frei.length)] : -1, fx = f % b, fy = (f - fx) / b; for (let k = 0; k < 3; k++) d[o * 3 + k] = Math.max(0, Math.min(255, papier(x, y, k) + (f < 0 ? 0 : (d[f * 3 + k] - papier(fx, fy, k)) * (saum[f] ? 0 : 1)))); }
    return { maske: saum, kern: maske, fest, farbe, anzahl: kern.length, schwelle };
  }
  W.WFPTextBild = { FASSUNG: 1, jpegLesen, jpegPacken, jpegBild, oeffnen, zeileLeeren };
})(typeof window !== 'undefined' ? window : globalThis);
