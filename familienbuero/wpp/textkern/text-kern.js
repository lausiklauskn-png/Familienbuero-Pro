/* „Text ändern“ – Rechenkern (WPP-B4 für Klaus über HS-WPP, 22.12.2026). Ohne Oberfläche, läuft im Browser und in Node.
 *
 * Der alte Text wird nicht abgedeckt, sondern aus dem Seiteninhalt ENTFERNT: der Kern liest die Textoperatoren der Seite (auch in Form-
 * Objekten), kennt für jedes Zeichen Lage, Breite, Schrift und Farbe und ersetzt nur die geänderten Zeichen in ihrem Tj/TJ durch einen
 * gleich breiten Vorschub – was daneben steht, bleibt auf den Punkt genau, Grund, Linien und Bilder werden nicht berührt. Der neue Text
 * steht direkt hinter demselben Textblock (gleiche Lage, Neigung, Farb- und Zustandsoperatoren), wenn möglich in der eingebetteten Schrift
 * selbst (nur mit Zeichen, die im Dokument schon vorkommen – Teilschriften enthalten andere nicht), sonst in einer maßgleichen Ersatz-
 * schrift (Liberation, Carlito), eingebettet nur mit den benutzten Zeichen. Verwaiste Objekte (alter Seiteninhalt, frühere Fassungen in
 * derselben Datei) kommen vor dem Speichern heraus. Was der Kern nicht sicher liest, lehnt er mit Grund ab (Fehler mit .unsicher).
 */
(function (W) {
  'use strict';
  const L = () => W.PDFLib; // pdf-lib des Kerns; in Node: globalThis.PDFLib vorher setzen
  const unsicher = (grund) => Object.assign(new Error('Text lässt sich hier nicht sicher ändern: ' + grund), { unsicher: grund });

  /** Zu lang: moeglich = { eng, klein } (Breite, Größe), wenn es bis 80 % enger und 75 % kleiner passt – dann die Person fragen; sonst null. */
  const zuLang = (eng, klein) => Object.assign(new Error('Der Text ist zu lang für diese Stelle.'), { zuLang: true, moeglich: klein >= 0.75 ? { eng, klein } : null });

  /* ---------- Matrizen (PDF: Zeilenvektor · Matrix) ---------- */
  const mal = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
  const punkt = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const EINS = [1, 0, 0, 1, 0, 0];

  /* ---------- Seiteninhalt in Operatoren zerlegen (mit Byte-Lage) ---------- */
  const WEISS = new Uint8Array(256), TRENN = new Uint8Array(256);
  for (const c of [0, 9, 10, 12, 13, 32]) WEISS[c] = 1; for (const c of '()<>[]{}/%') TRENN[c.charCodeAt(0)] = 1;
  function zerlegen(b) {
    const ops = []; let i = 0, args = [], start = -1; const n = b.length;
    const text = (s, e) => { let t = ''; for (let k = s; k < e; k++) t += String.fromCharCode(b[k]); return t; };
    const leer = () => { for (;;) { while (i < n && WEISS[b[i]]) i++; if (b[i] === 37) { while (i < n && b[i] !== 10 && b[i] !== 13) i++; } else return; } };
    const klammer = () => { // ( … )
      const s = i++, aus = []; let tief = 1;
      while (i < n) {
        let c = b[i++];
        if (c === 92) { c = b[i++];
          if (c === 110) aus.push(10); else if (c === 114) aus.push(13); else if (c === 116) aus.push(9); else if (c === 98) aus.push(8); else if (c === 102) aus.push(12);
          else if (c >= 48 && c <= 55) { let v = c - 48; for (let k = 0; k < 2 && b[i] >= 48 && b[i] <= 55; k++) v = v * 8 + b[i++] - 48; aus.push(v & 255); }
          else if (c === 13) { if (b[i] === 10) i++; } else if (c !== 10) aus.push(c); continue; }
        if (c === 40) tief++; else if (c === 41 && --tief === 0) break;
        aus.push(c);
      }
      return { t: 'str', v: Uint8Array.from(aus), s, e: i };
    };
    const hex = () => { const s = i++, z = []; while (i < n && b[i] !== 62) { const c = b[i++], v = c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1; if (v >= 0) z.push(v); } i++; if (z.length & 1) z.push(0); const aus = new Uint8Array(z.length / 2); for (let k = 0; k < aus.length; k++) aus[k] = z[2 * k] * 16 + z[2 * k + 1]; return { t: 'str', v: aus, s, e: i }; };
    const wert = () => {
      leer(); if (i >= n) return null; const s = i, c = b[i];
      if (c === 40) return klammer();
      if (c === 60) { if (b[i + 1] !== 60) return hex(); i += 2; const v = {}; for (;;) { leer(); if (i >= n) break; if (b[i] === 62) { i += 2; break; } const k = wert(), w = wert(); if (!k || !w) break; v[k.v] = w; } return { t: 'dict', v, s, e: i }; }
      if (c === 91) { i++; const v = []; for (;;) { leer(); if (i >= n) break; if (b[i] === 93) { i++; break; } const w = wert(); if (!w) break; v.push(w); } return { t: 'arr', v, s, e: i }; }
      if (c === 47) { i++; const a = i; while (i < n && !WEISS[b[i]] && !TRENN[b[i]]) i++; return { t: 'name', v: text(a, i).replace(/#([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))), roh: text(a, i), s, e: i }; }
      if (TRENN[c]) { i++; return { t: 'op', v: text(s, i), s, e: i }; }
      while (i < n && !WEISS[b[i]] && !TRENN[b[i]]) i++;
      const w = text(s, i); return /^[+-]*(\d+\.?\d*|\.\d+)/.test(w) ? { t: 'num', v: parseFloat(w.replace(/^[+-]*-/, '-').replace(/^\++/, '')) || 0, s, e: i } : w === 'true' || w === 'false' || w === 'null' ? { t: 'wort', v: w, s, e: i } : { t: 'op', v: w, s, e: i };
    };
    for (;;) {
      const w = wert(); if (!w) break; if (start < 0) start = w.s;
      if (w.t !== 'op') { args.push(w); continue; }
      if (w.v === 'BI') { // Inline-Bild: bis zum freistehenden EI überspringen
        let k = i; for (;;) { while (k < n - 1 && !(b[k] === 73 && b[k + 1] === 68 && WEISS[b[k - 1]])) k++; break; } k += 3;
        while (k < n && !(WEISS[b[k]] && b[k + 1] === 69 && b[k + 2] === 73 && (k + 3 >= n || WEISS[b[k + 3]]))) k++; i = Math.min(n, k + 3);
        ops.push({ op: 'BI', a: [], s: start, e: i });
      } else ops.push({ op: w.v, a: args, s: start, e: w.e });
      args = []; start = -1;
    }
    return ops;
  }

  /* ---------- Schriften ---------- */
  const CP1252 = [], MAC = []; { const d = new TextDecoder('windows-1252'), m = new TextDecoder('macintosh'); for (let i = 0; i < 256; i++) { CP1252[i] = i < 32 ? '' : d.decode(Uint8Array.of(i)); MAC[i] = i < 32 ? '' : m.decode(Uint8Array.of(i)); } }
  const STD = CP1252.map((c, i) => (i < 127 ? c : '')); Object.entries({ 39: '’', 96: '‘', 161: '¡', 162: '¢', 163: '£', 164: '⁄', 165: '¥', 166: 'ƒ', 167: '§', 168: '¤', 169: "'", 170: '“', 171: '«', 172: '‹', 173: '›', 174: 'fi', 175: 'fl', 177: '–', 178: '†', 179: '‡', 180: '·', 182: '¶', 183: '•', 184: '‚', 185: '„', 186: '”', 187: '»', 188: '…', 189: '‰', 191: '¿', 193: '`', 194: '´', 208: '—', 225: 'Æ', 227: 'ª', 232: 'Ł', 233: 'Ø', 234: 'Œ', 235: 'º', 241: 'æ', 245: 'ı', 248: 'ł', 249: 'ø', 250: 'œ', 251: 'ß' }).forEach(([k, v]) => { STD[k] = v; });
  const NAMEN = {}; 'space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore grave a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde'.split(' ').forEach((k, i) => { NAMEN[k] = String.fromCharCode(32 + i); });
  'exclamdown cent sterling currency yen brokenbar section dieresis copyright ordfeminine guillemotleft logicalnot softhyphen registered macron degree plusminus twosuperior threesuperior acute mu paragraph periodcentered cedilla onesuperior ordmasculine guillemotright onequarter onehalf threequarters questiondown Agrave Aacute Acircumflex Atilde Adieresis Aring AE Ccedilla Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis Eth Ntilde Ograve Oacute Ocircumflex Otilde Odieresis multiply Oslash Ugrave Uacute Ucircumflex Udieresis Yacute Thorn germandbls agrave aacute acircumflex atilde adieresis aring ae ccedilla egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis eth ntilde ograve oacute ocircumflex otilde odieresis divide oslash ugrave uacute ucircumflex udieresis yacute thorn ydieresis'.split(' ').forEach((k, i) => { NAMEN[k] = String.fromCharCode(161 + i); });
  Object.assign(NAMEN, { Euro: '€', quotesinglbase: '‚', florin: 'ƒ', quotedblbase: '„', ellipsis: '…', dagger: '†', daggerdbl: '‡', circumflex: 'ˆ', perthousand: '‰', Scaron: 'Š', guilsinglleft: '‹', OE: 'Œ', Zcaron: 'Ž', quoteleft: '‘', quoteright: '’', quotedblleft: '“', quotedblright: '”', bullet: '•', endash: '–', emdash: '—', tilde: '˜', trademark: '™', scaron: 'š', guilsinglright: '›', oe: 'œ', zcaron: 'ž', Ydieresis: 'Ÿ', nbspace: '\u00a0', fi: 'fi', fl: 'fl', ff: 'ff', ffi: 'ffi', ffl: 'ffl', dotlessi: 'ı', Lslash: 'Ł', lslash: 'ł', minus: '−', fraction: '⁄' });
  for (let i = 0; i < 32; i++) { NAMEN['afii' + (10017 + i + (i > 5 ? 1 : 0))] = String.fromCharCode(0x410 + i); NAMEN['afii' + (10065 + i + (i > 5 ? 1 : 0))] = String.fromCharCode(0x430 + i); } NAMEN.afii10023 = 'Ё'; NAMEN.afii10071 = 'ё'; NAMEN.afii61352 = '№';
  const zeichenName = (n) => { if (NAMEN[n]) return NAMEN[n]; let m = /^uni([0-9A-F]{4})/i.exec(n) || /^u([0-9A-F]{4,6})$/i.exec(n); if (m) return String.fromCodePoint(parseInt(m[1], 16)); const p = n.indexOf('.'); return p > 0 ? zeichenName(n.slice(0, p)) : ''; };
  const utf16 = (b) => { let t = ''; for (let i = 0; i + 1 < b.length; i += 2) t += String.fromCharCode(b[i] * 256 + b[i + 1]); return t; };
  const zahlAus = (b) => { let v = 0; for (const x of b) v = v * 256 + x; return v; };
  function cmapLesen(bytes) { // ToUnicode und eingebettete Kodierungen
    const c = { raum: [], uni: new Map(), cid: null }; const cids = [];
    for (const o of zerlegen(bytes)) { const a = o.a;
      if (o.op === 'endcodespacerange') for (let i = 0; i + 1 < a.length; i += 2) c.raum.push([a[i].v.length, zahlAus(a[i].v), zahlAus(a[i + 1].v)]);
      if (o.op === 'endbfchar') for (let i = 0; i + 1 < a.length; i += 2) if (a[i + 1].t === 'str') c.uni.set(zahlAus(a[i].v), utf16(a[i + 1].v));
      if (o.op === 'endbfrange') for (let i = 0; i + 2 < a.length; i += 3) { const v = zahlAus(a[i].v), z = zahlAus(a[i + 1].v), w = a[i + 2]; for (let k = v; k <= z && k - v < 65536; k++) { if (w.t === 'arr') { if (w.v[k - v]) c.uni.set(k, utf16(w.v[k - v].v)); } else { const t = utf16(w.v); c.uni.set(k, t.slice(0, -1) + String.fromCharCode(t.charCodeAt(t.length - 1) + k - v)); } } }
      if (o.op === 'endcidrange') for (let i = 0; i + 2 < a.length; i += 3) cids.push([zahlAus(a[i].v), zahlAus(a[i + 1].v), a[i + 2].v]);
      if (o.op === 'endcidchar') for (let i = 0; i + 1 < a.length; i += 2) cids.push([zahlAus(a[i].v), zahlAus(a[i].v), a[i + 1].v]);
      if (o.op === 'usecmap') c.fremd = true;
    }
    if (cids.length) c.cid = (code) => { for (const [v, z, n] of cids) if (code >= v && code <= z) return n + code - v; return 0; };
    return c;
  }
  const strom = (o) => { const P = L(); if (o instanceof P.PDFRawStream) return P.decodePDFRawStream(o).decode(); if (o && o.getUnencodedContents) return o.getUnencodedContents(); if (o && o.getContents) return o.getContents(); return new Uint8Array(0); };
  const nm = (o) => (o && o.asString ? o.asString().replace(/^\//, '').replace(/#([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))) : '');
  const N = (s) => L().PDFName.of(s);
  function familieAus(name, flags, extra) {
    const n = name.replace(/^[A-Z]{6}\+/, '').toLowerCase(), F = flags || 0;
    const familie = /mono|courier|consol|cousine/.test(n) ? 'mono' : /calibri|carlito/.test(n) ? 'calibri'
      : /sans|arial|helvet|arimo|roboto|verdana|inter|lato|montserrat|segoe|tahoma|gothic|grotesk|frutiger|univers|myriad|din\b|aptos/.test(n) ? 'sans'
      : /serif|times|tinos|georgia|garamond|book|minion|palatino|cambria|caladea|merriweather|lora|roman|charter|century|antiqua/.test(n) ? 'serif' : F & 1 ? 'mono' : F & 2 ? 'serif' : 'sans';
    return { familie, fett: /bold|black|heavy|semibold|demi|extrab|(^|[-,])bd/.test(n) || !!(F & 262144) || (extra && extra.gewicht >= 600), kursiv: /italic|oblique|kursiv|(^|[-,])it$/.test(n) || !!(F & 64) || (extra && Math.abs(extra.winkel || 0) > 3) };
  }
  function schriftLesen(ctx, dict) {
    const P = L(), sub = nm(dict.lookup(N('Subtype'))), basis = nm(dict.lookup(N('BaseFont'))) || nm(dict.lookup(N('Name'))) || 'Schrift';
    const f = { name: basis, art: sub, teil: /^[A-Z]{6}\+/.test(basis), gesehen: new Map() };
    const tu = dict.lookup(N('ToUnicode')), uni = tu instanceof P.PDFStream ? cmapLesen(strom(tu)) : null;
    let desc = dict.lookup(N('FontDescriptor')), kod;
    const zahl = (d, k, v) => { const x = d && d.lookup && d.lookup(N(k)); return x instanceof P.PDFNumber ? x.asNumber() : v; };
    if (sub === 'Type0') {
      const df = dict.lookup(N('DescendantFonts')), cid = df && df.lookup(0); if (!cid) throw unsicher('Schrift ohne Zeichensatz');
      desc = cid.lookup(N('FontDescriptor'));
      const enc = dict.lookup(N('Encoding')), en = nm(enc); let cm = null;
      if (en === 'Identity-H') { /* zwei Bytes */ } else if (enc instanceof P.PDFStream) { cm = cmapLesen(strom(enc)); if (cm.fremd || !cm.raum.length) throw unsicher('unbekannte Zeichenkodierung'); } else throw unsicher('Zeichenkodierung ' + (en || 'unbekannt'));
      const w = new Map(), arr = cid.lookup(N('W')), dw = zahl(cid, 'DW', 1000);
      if (arr) for (let i = 0; i < arr.size();) { const a = arr.lookup(i).asNumber(), z = arr.lookup(i + 1); if (z instanceof P.PDFArray) { for (let k = 0; k < z.size(); k++) w.set(a + k, z.lookup(k).asNumber()); i += 2; } else { const v = arr.lookup(i + 2).asNumber(); for (let k = a; k <= z.asNumber() && k - a < 65536; k++) w.set(k, v); i += 3; } }
      f.codes = (b) => { const aus = []; for (let i = 0; i < b.length;) { let l = 2; if (cm) { l = 0; for (let k = 1; k <= 4 && !l; k++) { const v = zahlAus(b.subarray(i, i + k)); if (cm.raum.some((r) => r[0] === k && v >= r[1] && v <= r[2])) l = k; } l = l || cm.raum[0][0]; } aus.push({ code: zahlAus(b.subarray(i, i + l)), o: i, l: Math.min(l, b.length - i) }); i += l; } return aus; };
      f.breite = (c) => { const id = cm && cm.cid ? cm.cid(c) : c; return (w.has(id) ? w.get(id) : dw) / 1000; };
      f.zeichen = (c) => (uni && uni.uni.has(c) ? uni.uni.get(c) : null); f.mehr = true;
    } else {
      const enc = dict.lookup(N('Encoding')), ff = desc && ['FontFile', 'FontFile2', 'FontFile3'].some((k) => desc.has(N(k))), std = basis.replace(/^[A-Z]{6}\+/, '');
      let bn = enc instanceof P.PDFDict ? nm(enc.lookup(N('BaseEncoding'))) : nm(enc); const symbol = (zahl(desc, 'Flags', 0) & 4) && !bn;
      kod = (bn === 'WinAnsiEncoding' ? CP1252 : bn === 'MacRomanEncoding' ? MAC : sub === 'TrueType' && !symbol ? CP1252 : STD).slice(); const sicherKod = !!bn || !symbol || (enc instanceof P.PDFDict);
      if (enc instanceof P.PDFDict) { const d = enc.lookup(N('Differences')); if (d) { let k = 0; for (let i = 0; i < d.size(); i++) { const x = d.lookup(i); if (x instanceof P.PDFNumber) k = x.asNumber(); else { kod[k++] = zeichenName(nm(x)); } } } }
      const fc = zahl(dict, 'FirstChar', 0), ws = dict.lookup(N('Widths')), mw = zahl(desc, 'MissingWidth', 0); let em = 1 / 1000;
      if (sub === 'Type3') { const fm = dict.lookup(N('FontMatrix')); em = fm ? Math.abs(fm.lookup(0).asNumber()) : 0.001; f.nurAlt = true; }
      let std14 = null; if (!ws) { const key = std14Name(std, familieAus(basis)); std14 = P.StandardFontEmbedder.for(key); }
      f.std14 = !!std14 && !ff; f.eingebettet = ff;
      f.codes = (b) => Array.from(b, (c, i) => ({ code: c, o: i, l: 1 }));
      f.breite = (c) => { if (std14) { const z = kod[c]; try { return z ? std14.widthOfTextAtSize(z, 1) : 0; } catch { return 0.5; } } const i = c - fc; return (i >= 0 && i < ws.size() && ws.lookup(i) instanceof P.PDFNumber ? ws.lookup(i).asNumber() : mw) * em; };
      f.zeichen = (c) => (uni && uni.uni.has(c) ? uni.uni.get(c) : sicherKod ? kod[c] || null : null);
      if (f.std14 && !/symbol|zapf/i.test(std)) for (let c = 32; c < 256; c++) if (kod[c] && kod[c].length === 1) f.gesehen.set(kod[c], c); // nicht eingebettet: jeder Leser hat alle Zeichen
    }
    f.gewicht = zahl(desc, 'FontWeight', 0);
    Object.assign(f, familieAus(basis, zahl(desc, 'Flags', 0), { gewicht: f.gewicht, winkel: zahl(desc, 'ItalicAngle', 0) }));
    return f;
  }
  function std14Name(n, a) { const s = a.familie === 'mono' ? ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'] : a.familie === 'serif' ? ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'] : ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique']; if (/^symbol/i.test(n)) return 'Symbol'; if (/^zapf/i.test(n)) return 'ZapfDingbats'; return s[(a.fett ? 1 : 0) + (a.kursiv ? 2 : 0)]; }

  /* ---------- Seite lesen ---------- */
  function seiteLesen(dok, i) {
    const P = L(), page = dok.getPage(i), node = page.node, ctx = dok.context;
    const inhalt = node.Contents(); let bytes = new Uint8Array(0);
    if (inhalt) { const teile = inhalt instanceof P.PDFArray ? Array.from({ length: inhalt.size() }, (x, k) => inhalt.lookup(k)) : [inhalt]; const roh = teile.filter(Boolean).map(strom); let n = 0; roh.forEach((r) => { n += r.length + 1; }); bytes = new Uint8Array(n); n = 0; for (const r of roh) { bytes.set(r, n); n += r.length; bytes[n++] = 10; } }
    const A = { dok, index: i, seite: page, laeufe: [], kanten: [], bilder: [], ebenen: [], schriften: new Map() };
    const res = node.Resources() || ctx.obj({});
    ebene(A, { bytes, res, art: 'seite', tief: 0 }, { ctm: EINS, farbe: {}, tc: 0, tw: 0, th: 1, tl: 0, ts: 0, tr: 0, alpha: 1, font: null, tfs: 0 });
    return A;
  }
  function ebene(A, E, z0) {
    const P = L(); E.ops = zerlegen(E.bytes); E.nr = A.ebenen.length; A.ebenen.push(E);
    const quelle = (o) => { let t = ''; for (let k = o.s; k < o.e; k++) t += String.fromCharCode(E.bytes[k]); return t; };
    const holen = (art, name) => { const d = E.res.lookup(N(art)); return d && d.lookup ? d.lookup(N(name)) : null; };
    const roh = (art, name) => { const d = E.res.lookup(N(art)); return d && d.get ? d.get(N(name)) : null; };
    let z = Object.assign({}, z0, { farbe: Object.assign({}, z0.farbe) }), tm = EINS, tlm = EINS, pfad = [], pos = null, letzteLaeufe = [], marken = []; const stapel = [];
    const zeig = (o, teile, k) => {
      if (!z.font) return; const f = z.font, lauf = { e: E, op: k, z: Object.assign({}, z, { farbe: Object.assign({}, z.farbe) }), glyphen: [], teile, marken: marken.filter(Boolean) };
      teile.forEach((t, ti) => {
        if (t.t === 'num') { tm = mal([1, 0, 0, 1, -t.v / 1000 * z.tfs * z.th, 0], tm); return; }
        if (t.t !== 'str') return;
        for (const c of f.codes(t.v)) {
          const w = f.breite(c.code), u = f.zeichen(c.code), adv = (w * z.tfs + z.tc + (c.l === 1 && c.code === 32 ? z.tw : 0)) * z.th;
          const trm = mal([z.tfs * z.th, 0, 0, z.tfs, 0, z.ts], mal(tm, z.ctm)), a = punkt(trm, 0, 0), b = punkt(trm, w, 0);
          lauf.glyphen.push({ lauf, ti, o: c.o, l: c.l, code: c.code, u, w, adv, tm, x: a[0], y: a[1], x2: b[0], y2: b[1], trm });
          if (u && u.length === 1 && u.trim()) f.gesehen.set(u, c.code); else if (u === ' ' || u === '\u00a0') f.gesehen.set(' ', c.code);
          tm = mal([1, 0, 0, 1, adv, 0], tm);
        }
      });
      A.laeufe.push(lauf); letzteLaeufe.push(lauf);
    };
    const kante = (x1, y1, x2, y2) => { const a = punkt(z.ctm, x1, y1), b = punkt(z.ctm, x2, y2); pfad.push([a[0], a[1], b[0], b[1]]); };
    const malen = () => { A.kanten.push(...pfad); pfad = []; pos = null; };
    E.ops.forEach((o, k) => { const a = o.a, v = (j) => (a[j] ? a[j].v : 0); switch (o.op) {
      case 'q': stapel.push(Object.assign({}, z, { farbe: Object.assign({}, z.farbe) })); break;
      case 'Q': if (stapel.length) z = stapel.pop(); break;
      case 'cm': z.ctm = mal(a.slice(0, 6).map((x) => x.v), z.ctm); break;
      case 'BT': tm = tlm = EINS; letzteLaeufe = []; break;
      case 'ET': letzteLaeufe.forEach((l) => { l.et = k; }); letzteLaeufe = []; break;
      case 'Tf': { z.tfs = v(1); const d = holen('Font', v(0)); z.fontName = v(0); if (d instanceof P.PDFDict) { if (!A.schriften.has(d)) A.schriften.set(d, schriftLesen(A.dok.context, d)); z.font = A.schriften.get(d); } else { z.font = null; } } break;
      case 'Tc': z.tc = v(0); break; case 'Tw': z.tw = v(0); break; case 'Tz': z.th = v(0) / 100; break; case 'TL': z.tl = v(0); break; case 'Ts': z.ts = v(0); break; case 'Tr': z.tr = v(0); break;
      case 'Td': tlm = tm = mal([1, 0, 0, 1, v(0), v(1)], tlm); break;
      case 'TD': z.tl = -v(1); tlm = tm = mal([1, 0, 0, 1, v(0), v(1)], tlm); break;
      case 'Tm': tlm = tm = a.slice(0, 6).map((x) => x.v); break;
      case 'T*': tlm = tm = mal([1, 0, 0, 1, 0, -z.tl], tlm); break;
      case "'": tlm = tm = mal([1, 0, 0, 1, 0, -z.tl], tlm); zeig(o, [a[0]], k); break;
      case '"': z.tw = v(0); z.tc = v(1); tlm = tm = mal([1, 0, 0, 1, 0, -z.tl], tlm); zeig(o, [a[2]], k); break;
      case 'Tj': if (a[0]) zeig(o, [a[0]], k); break;
      case 'TJ': if (a[0]) zeig(o, a[0].v, k); break;
      case 'g': case 'rg': case 'k': case 'cs': case 'sc': case 'scn': if (o.op !== 'sc' && o.op !== 'scn') z.farbe.fuell = quelle(o); else z.farbe.fuell = String(z.farbe.fuell || '').split('\n')[0] + '\n' + quelle(o); break;
      case 'G': case 'RG': case 'K': case 'CS': case 'SC': case 'SCN': if (o.op !== 'SC' && o.op !== 'SCN') z.farbe.strich = quelle(o); else z.farbe.strich = String(z.farbe.strich || '').split('\n')[0] + '\n' + quelle(o); break;
      case 'w': z.farbe.w = quelle(o); break;
      case 'gs': { const g = holen('ExtGState', v(0)), ca = g && g.lookup && g.lookup(N('ca')); if (ca) z.alpha = ca.asNumber(); const gf = g && g.lookup && g.lookup(N('Font')); if (gf) throw unsicher('Schrift über Grafikzustand'); z.farbe.gs = quelle(o); } break;
      case 'm': pos = [v(0), v(1)]; break;
      case 'l': if (pos) kante(pos[0], pos[1], v(0), v(1)); pos = [v(0), v(1)]; break;
      case 'c': pos = [v(4), v(5)]; break; case 'v': case 'y': pos = [v(2), v(3)]; break;
      case 're': { const [x, y, w, h] = [v(0), v(1), v(2), v(3)]; kante(x, y, x + w, y); kante(x + w, y, x + w, y + h); kante(x + w, y + h, x, y + h); kante(x, y + h, x, y); } break;
      case 'S': case 's': case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'b': case 'b*': malen(); break;
      case 'n': pfad = []; pos = null; break;
      case 'BMC': marken.push(null); break;
      case 'BDC': marken.push({ op: k, e: E }); break;
      case 'EMC': marken.pop(); break;
      case 'Do': { const x = holen('XObject', v(0)); if (!(x instanceof P.PDFStream)) break; const st = nm(x.dict.lookup(N('Subtype')));
        if (st === 'Image') { const m = z.ctm; A.bilder.push({ e: E, op: k, name: v(0), ref: roh('XObject', v(0)), obj: x, ctm: m, nr: A.laeufe.length }); }
        else if (st === 'Form') { if (E.tief > 8) break; const mx = x.dict.lookup(N('Matrix')), m = mx ? Array.from({ length: 6 }, (q, j) => mx.lookup(j).asNumber()) : EINS; const r = x.dict.lookup(N('Resources')) || E.res;
          ebene(A, { bytes: strom(x), res: r, art: 'form', tief: E.tief + 1, eltern: E, name: v(0), obj: x, op: k }, Object.assign({}, z, { ctm: mal(m, z.ctm) })); } } break;
    } });
  }

  /* ---------- Zeilen bilden ---------- */
  const sichtbar = (g) => g.lauf.z.tr !== 3 && g.lauf.z.tr !== 7 && g.lauf.z.alpha > 0.02;
  /* Senkrechte Linie (Tabellenrand) zwischen zwei Zeichen: dort endet die Zeile. */
  function strichDazwischen(A, s, g, ende) {
    return A.kanten.some((k) => { const a = [k[0] * s.ux + k[1] * s.uy, -k[0] * s.uy + k[1] * s.ux], b = [k[2] * s.ux + k[3] * s.uy, -k[2] * s.uy + k[3] * s.ux]; return Math.abs(a[0] - b[0]) < 1 && a[0] > ende - 0.5 && a[0] < g.p + 0.5 && Math.min(a[1], b[1]) < g.q + g.hoehe * 0.2 && Math.max(a[1], b[1]) > g.q + g.hoehe * 0.4; });
  }
  function zeilen(A, opt = {}) {
    const alle = []; for (const l of A.laeufe) for (const g of l.glyphen) if (opt.nurUnsichtbar ? !sichtbar(g) : opt.auchUnsichtbar || sichtbar(g)) alle.push(g);
    const stab = []; // Läufe gleicher Richtung und Grundlinie
    for (const g of alle) {
      const hoehe = Math.hypot(g.trm[2], g.trm[3]) || 1, lx = Math.hypot(g.trm[0], g.trm[1]) || 1, ux = g.trm[0] / lx, uy = g.trm[1] / lx;
      Object.assign(g, { hoehe, ux, uy, q: -g.x * uy + g.y * ux, p: g.x * ux + g.y * uy, p2: g.x2 * ux + g.y2 * uy });
      let r = stab.find((s) => Math.abs(s.ux - ux) < 0.02 && Math.abs(s.uy - uy) < 0.02 && Math.abs(s.q - g.q) < Math.min(s.hoehe, hoehe) * 0.18 && Math.max(s.hoehe, hoehe) / Math.min(s.hoehe, hoehe) < 1.6);
      if (!r) { r = { ux, uy, q: g.q, hoehe, g: [] }; stab.push(r); } r.g.push(g);
    }
    const aus = [];
    for (const s of stab) {
      s.g.sort((a, b) => a.p - b.p || a.p2 - b.p2); let akt = null, ende = -1e9;
      for (const g of s.g) {
        if (g.u === null && g.w === 0) continue;
        if (g.u !== null && !String(g.u).trim() && (!akt || g.p - ende > g.hoehe * 0.2)) continue; // Leerzeichen ohne Anschluss
        if (!akt || g.p - ende > g.hoehe * 1.4 || (g.p - ende > g.hoehe * 0.2 && strichDazwischen(A, s, g, ende))) { akt = { g: [], ux: s.ux, uy: s.uy }; aus.push(akt); ende = g.p; }
        akt.g.push(g); ende = Math.max(ende, g.p2);
      }
    }
    return aus.map((z) => {
      while (z.g.length && z.g[z.g.length - 1].u !== null && !String(z.g[z.g.length - 1].u).trim()) z.g.pop(); if (!z.g.length) return null;
      // Zeichenfolge mit erschlossenen Leerzeichen; doppelt gedruckte Zeichen (Fettdruck durch Versatz) zählen einmal
      const zeichen = []; let vor = null, unklar = 0;
      for (const g of z.g) {
        if (vor && g.u === vor.u && Math.abs(g.p - vor.p) < g.hoehe * 0.12) { (vor.doppelt = vor.doppelt || []).push(g); continue; }
        if (vor && g.p - vor.p2 > g.hoehe * 0.17 && String(vor.u).trim() && String(g.u).trim()) zeichen.push({ u: ' ', g: null });
        if (g.u === null || g.u === '' || /[\u0000-\u001f\ufffd\ue000-\uf8ff]/.test(g.u)) unklar++;
        zeichen.push({ u: g.u === '\u00a0' ? ' ' : g.u || '\ufffd', g }); vor = g;
      }
      const e = zeichen.filter((c) => c.g).map((c) => c.g), h = Math.max(...e.map((g) => g.hoehe)), p1 = Math.min(...e.map((g) => g.p)), p2 = Math.max(...e.map((g) => g.p2)), q = e[0].q;
      const pkt = (p, r) => [p * z.ux - r * z.uy, p * z.uy + r * z.ux];
      return { text: zeichen.map((c) => c.u).join(''), zeichen, ux: z.ux, uy: z.uy, q, p1, p2, hoehe: h, unklar, unsichtbar: !sichtbar(e[0]),
        ecken: [pkt(p1, q - h * 0.24), pkt(p2, q - h * 0.24), pkt(p2, q + h * 0.86), pkt(p1, q + h * 0.86)], anfang: pkt(p1, q), schrift: { name: e[0].lauf.z.font.name, familie: e[0].lauf.z.font.familie, fett: e[0].lauf.z.font.fett, kursiv: e[0].lauf.z.font.kursiv }, farbe: e[0].lauf.z.farbe.fuell || '0 g' };
    }).filter((z) => z && z.text.trim());
  }

  /* ---------- Ersatzschrift: nur die benutzten Zeichen, Nummern bleiben (keine Umnummerierung → keine verlorenen Buchstaben) ---------- */
  function ttfLesen(b) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), T = {}; const n = d.getUint16(4);
    for (let i = 0; i < n; i++) { const o = 12 + i * 16; T[String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3])] = { o: d.getUint32(o + 8), l: d.getUint32(o + 12) }; }
    const em = d.getUint16(T.head.o + 18), lang = d.getInt16(T.head.o + 50), ng = d.getUint16(T.maxp.o + 4), nh = d.getUint16(T.hhea.o + 34);
    const loca = (g) => (lang ? d.getUint32(T.loca.o + g * 4) : d.getUint16(T.loca.o + g * 2) * 2);
    const breite = (g) => d.getUint16(T.hmtx.o + Math.min(g, nh - 1) * 4) / em; let gid = null;
    const nt = d.getUint16(T.cmap.o + 2);
    for (let i = 0; i < nt; i++) { const o = T.cmap.o + d.getUint32(T.cmap.o + 4 + i * 8 + 4), fm = d.getUint16(o);
      if (fm === 4 && !gid) { const sc = d.getUint16(o + 6) / 2; gid = (u) => { for (let k = 0; k < sc; k++) { const e = d.getUint16(o + 14 + k * 2); if (u > e) continue; const s = d.getUint16(o + 16 + sc * 2 + k * 2); if (u < s) return 0; const dl = d.getInt16(o + 16 + sc * 4 + k * 2), roP = o + 16 + sc * 6 + k * 2, ro = d.getUint16(roP); if (!ro) return (u + dl) & 65535; const g = d.getUint16(roP + ro + (u - s) * 2); return g ? (g + dl) & 65535 : 0; } return 0; }; } }
    if (!gid) throw new Error('Ersatzschrift ohne Zeichentafel');
    const ps = (() => { const o = T.name.o, c = d.getUint16(o + 2), so = o + d.getUint16(o + 4); for (let i = 0; i < c; i++) { const r = o + 6 + i * 12; if (d.getUint16(r + 6) === 6 && d.getUint16(r) === 3) { let t = ''; for (let k = 0; k < d.getUint16(r + 8); k += 2) t += String.fromCharCode(d.getUint16(so + d.getUint16(r + 10) + k)); return t; } } return 'Ersatz'; })();
    const os = T['OS/2'].o;
    return { b, d, T, em, ng, nh, loca, breite, gid, ps, ascent: d.getInt16(T.hhea.o + 4) / em * 1000, descent: d.getInt16(T.hhea.o + 6) / em * 1000, cap: d.getInt16(os + 88) / em * 1000, bbox: [36, 38, 40, 42].map((k) => d.getInt16(T.head.o + k) / em * 1000), winkel: d.getInt32(T.post.o + 4) / 65536 };
  }
  function ttfTeil(F, gids) {
    const alle = new Set([0, ...gids]), d = F.d;
    for (const g of alle) { const a = F.loca(g), e = F.loca(g + 1); if (e <= a) continue; let o = F.T.glyf.o + a; if (d.getInt16(o) >= 0) continue; o += 10; for (;;) { const fl = d.getUint16(o); alle.add(d.getUint16(o + 2)); o += 4 + (fl & 1 ? 4 : 2) + (fl & 8 ? 2 : fl & 64 ? 4 : fl & 128 ? 8 : 0); if (!(fl & 32)) break; } }
    const loca = new Uint8Array((F.ng + 1) * 4), lv = new DataView(loca.buffer), st = []; let n = 0;
    for (let g = 0; g < F.ng; g++) { lv.setUint32(g * 4, n); if (alle.has(g)) { const a = F.loca(g), e = F.loca(g + 1); if (e > a) { st.push([n, F.b.subarray(F.T.glyf.o + a, F.T.glyf.o + e)]); n += (e - a + 3) & ~3; } } } lv.setUint32(F.ng * 4, n);
    const glyf = new Uint8Array(n); for (const [o, x] of st) glyf.set(x, o);
    const tab = { glyf, loca }; for (const k of ['cvt ', 'fpgm', 'head', 'hhea', 'hmtx', 'maxp', 'prep']) if (F.T[k]) tab[k] = F.b.slice(F.T[k].o, F.T[k].o + F.T[k].l);
    new DataView(tab.head.buffer).setInt16(50, 1); new DataView(tab.head.buffer).setUint32(8, 0);
    const namen = Object.keys(tab).sort(), kopf = 12 + namen.length * 16; let o = kopf; namen.forEach((k) => { o += (tab[k].length + 3) & ~3; });
    const aus = new Uint8Array(o), v = new DataView(aus.buffer); v.setUint32(0, 0x10000); v.setUint16(4, namen.length); const es = Math.floor(Math.log2(namen.length)); v.setUint16(6, 16 << es); v.setUint16(8, es); v.setUint16(10, namen.length * 16 - (16 << es)); o = kopf;
    const summe = (a, l) => { let s = 0; for (let i = 0; i < l; i += 4) s = (s + v.getUint32(a + i)) >>> 0; return s; };
    namen.forEach((k, i) => { aus.set(tab[k], o); const r = 12 + i * 16, l = (tab[k].length + 3) & ~3; for (let j = 0; j < 4; j++) aus[r + j] = k.charCodeAt(j); v.setUint32(r + 4, summe(o, l)); v.setUint32(r + 8, o); v.setUint32(r + 12, tab[k].length); if (k === 'head') tab.kopfLage = o; o += l; });
    v.setUint32(tab.kopfLage + 8, (0xB1B0AFBA - summe(0, aus.length)) >>> 0); return aus;
  }
  const hex4 = (v) => v.toString(16).padStart(4, '0');
  function schriftEinbetten(dok, F, zeichen, stil) {
    const P = L(), ctx = dok.context, paare = [...new Set(zeichen)].map((u) => [u, F.gid(u.codePointAt(0))]).filter((x) => x[1]).sort((a, b) => a[1] - b[1]);
    let tag = ''; let r = paare.reduce((h, x) => (h * 31 + x[1]) >>> 0, 7); for (let i = 0; i < 6; i++) { tag += String.fromCharCode(65 + r % 26); r = Math.floor(r / 26) + 17 * (i + 1); } const name = tag + '+' + F.ps;
    const datei = ctx.register(ctx.flateStream(ttfTeil(F, paare.map((x) => x[1])), {})); ctx.lookup(datei).dict.set(N('Length1'), P.PDFNumber.of(ttfTeil(F, paare.map((x) => x[1])).length));
    const desc = ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: name, Flags: 4 | (stil.familie === 'mono' ? 1 : 0) | (stil.familie === 'serif' ? 2 : 0) | (stil.kursiv ? 64 : 0), FontBBox: F.bbox.map(Math.round), ItalicAngle: F.winkel, Ascent: Math.round(F.ascent), Descent: Math.round(F.descent), CapHeight: Math.round(F.cap), StemV: stil.fett ? 140 : 80, FontFile2: datei }));
    const w = []; paare.forEach(([, g]) => { w.push(g, [Math.round(F.breite(g) * 1000 * 100) / 100]); });
    const cid = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: name, CIDSystemInfo: { Registry: P.PDFString.of('Adobe'), Ordering: P.PDFString.of('Identity'), Supplement: 0 }, FontDescriptor: desc, DW: 1000, W: w, CIDToGIDMap: 'Identity' }));
    const uz = paare.map(([u, g]) => `<${hex4(g)}> <${Array.from({ length: u.length }, (x, i) => hex4(u.charCodeAt(i))).join('')}>`), bl = []; for (let i = 0; i < uz.length; i += 100) bl.push(`${Math.min(100, uz.length - i)} beginbfchar\n${uz.slice(i, i + 100).join('\n')}\nendbfchar`);
    const tu = ctx.register(ctx.flateStream(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /WPP-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${bl.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`));
    return ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: name, Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: tu }));
  }

  /* ---------- Ändern ---------- */
  const zahl = (v) => { const t = (Math.round(v * 1e5) / 1e5).toString(); return /e/.test(t) ? '0' : t; };
  /** Wie weit darf die Zeile nach rechts (bzw. links) reichen, ohne Nachbartext, Linie oder Kastenrand zu berühren? */
  function grenzen(A, zeile, alle) {
    const { ux, uy, q, hoehe: h, p1, p2 } = zeile, pq = (x, y) => [x * ux + y * uy, -x * uy + y * ux]; let rechts = Infinity, links = -Infinity, randR = p2, randL = p1;
    const gleiche = alle.filter((z) => !(Math.abs(z.q - q) < 0.01 && Math.abs(z.p1 - p1) < 0.01) && Math.abs(z.ux - ux) < 0.02 && Math.abs(z.uy - uy) < 0.02);
    for (const z of gleiche) { randR = Math.max(randR, z.p2); randL = Math.min(randL, z.p1); if (Math.abs(z.q - q) < Math.max(h, z.hoehe) * 0.75) { if (z.p1 >= p2 - 0.5) rechts = Math.min(rechts, z.p1 - h * 0.35); if (z.p2 <= p1 + 0.5) links = Math.max(links, z.p2 + h * 0.35); } }
    for (const k of A.kanten) { const a = pq(k[0], k[1]), b = pq(k[2], k[3]); if (Math.abs(a[0] - b[0]) > 1) continue; const u = Math.min(a[1], b[1]), o = Math.max(a[1], b[1]); if (o < q || u > q + h * 0.6 || o - u < h * 0.3) continue; if (a[0] >= p2 - 0.5) rechts = Math.min(rechts, a[0] - 1.5); if (a[0] <= p1 + 0.5) links = Math.max(links, a[0] + 1.5); }
    const b = A.seite.getCropBox(), ec = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map((e) => pq(...e)[0]), s1 = Math.min(...ec), s2 = Math.max(...ec), rand = Math.max(14, Math.min(40, randL - s1));
    const re = gleiche.filter((z) => Math.abs(z.p2 - p2) < 0.8 && Math.abs(z.p1 - p1) > 3).length, li = gleiche.filter((z) => Math.abs(z.p1 - p1) < 0.8).length, mi = gleiche.filter((z) => Math.abs((z.p1 + z.p2) - (p1 + p2)) < 1.6 && Math.abs(z.p1 - p1) > 3).length;
    const seitenMitte = Math.abs((p1 + p2) / 2 - (s1 + s2) / 2) < 2 && p1 - s1 > (s2 - s1) * 0.2;
    const lage = li ? 'links' : re && p1 > (s1 + s2) / 2 ? 'rechts' : mi || seitenMitte ? 'mitte' : p2 >= randR - 0.8 && p1 > (s1 + s2) / 2 && gleiche.length ? 'rechts' : 'links';
    return { rechts: Math.min(rechts, Math.max(randR, s2 - rand)), links: Math.max(links, Math.min(randL, s1 + rand)), lage };
  }
  /* Änderungen am Seiteninhalt sammeln und zurückschreiben: Ebenen von innen nach außen, geteilte Objekte (Formulare, Ressourcen) als
     eigene Kopie für diese Seite. */
  function planNeu(A) {
    const ctx = A.dok.context, schnitte = new Map(), dazu = (e, s, z, text) => { if (!schnitte.has(e)) schnitte.set(e, []); schnitte.get(e).push({ s, z, text }); };
    const kopieRes = (e) => { if (e.resNeu) return e.res; const r = ctx.obj({}); e.res.entries().forEach(([k, w]) => r.set(k, w)); e.res = r; e.resNeu = true; return r; };
    const unterDict = (e, art) => { const r = kopieRes(e), a = r.lookup(N(art)); e.unter = e.unter || {}; if (e.unter[art]) return e.unter[art]; const n = ctx.obj({}); if (a && a.entries) a.entries().forEach(([k, w]) => n.set(k, w)); r.set(N(art), n); e.unter[art] = n; return n; };
    const schreiben = () => {
    for (const e of [...A.ebenen].reverse()) {
      const sch = schnitte.get(e); if (!sch) continue; sch.sort((a, b) => a.s - b.s || a.z - b.z); const st = []; let o = 0; const enc = (x) => Uint8Array.from(x, (c) => c.charCodeAt(0) & 255); for (const c of sch) { st.push(e.bytes.subarray(o, c.s), enc(c.text)); o = c.z; } st.push(e.bytes.subarray(o)); let n = 0; st.forEach((x) => { n += x.length; }); const b = new Uint8Array(n); n = 0; st.forEach((x) => { b.set(x, n); n += x.length; });
      const quelltext = new TextDecoder('latin1').decode(b), fd = e.res.lookup(N('Font')); // eigene, nicht mehr benutzte Ersatzschriften fallen heraus
      if (fd && fd.keys) { const tot = fd.keys().filter((k) => /^WPPT\d+$/.test(nm(k)) && !new RegExp('/' + nm(k) + '\\b').test(quelltext)); if (tot.length) { const u = unterDict(e, 'Font'); tot.forEach((k) => u.delete(k)); } }
      if (e.art === 'seite') { A.seite.node.set(N('Contents'), ctx.register(ctx.flateStream(b))); if (e.resNeu) A.seite.node.set(N('Resources'), e.res); }
      else { const d = {}; e.obj.dict.entries().forEach(([k, w]) => { if (!['/Length', '/Filter', '/DecodeParms'].includes(k.asString())) d[nm(k)] = w; }); const x = ctx.flateStream(b, d); if (e.resNeu) x.dict.set(N('Resources'), e.res);
        const name = 'WPPX' + e.nr + 'n' + (Object.keys(d).length); let frei = name, k = 0; const xd = unterDict(e.eltern, 'XObject'); while (xd.has(N(frei))) frei = name + '_' + (++k); xd.set(N(frei), ctx.register(x)); const op = e.eltern.ops[e.op]; dazu(e.eltern, op.a[0].s, op.a[0].e, '/' + frei); }
      if (e.eltern && e.resNeu) kopieRes(e.eltern);
    }
    };
    return { A, dazu, unterDict, schreiben };
  }
  /* Zeichen aus ihren Textoperatoren nehmen, gleich breiter Vorschub an ihrer Stelle. */
  function herausnehmen(plan, entf) {
    const dazu = plan.dazu;
    for (const lauf of new Set([...entf].map((g) => g.lauf))) {
      const o = lauf.e.ops[lauf.op], z = lauf.z, teile = []; let puffer = [], schub = 0; const strH = () => { if (puffer.length) { teile.push('<' + puffer.map((x) => x.toString(16).padStart(2, '0')).join('') + '>'); puffer = []; } }, schubRaus = () => { if (schub) { teile.push(zahl(schub)); schub = 0; } };
      lauf.teile.forEach((x, ti) => { if (x.t === 'num') { strH(); schub += x.v; return; } if (x.t !== 'str') return; for (const g of lauf.glyphen) { if (g.ti !== ti) continue; if (entf.has(g)) { strH(); schub += -g.adv * 1000 / (z.tfs * z.th); } else { schubRaus(); for (let k = 0; k < g.l; k++) puffer.push(x.v[g.o + k]); } } strH(); });
      strH(); schubRaus(); if (!isFinite(z.tfs * z.th) || !(z.tfs * z.th)) throw unsicher('Schriftgröße 0');
      const vorn = o.op === "'" ? 'T* ' : o.op === '"' ? `${zahl(o.a[0].v)} Tw ${zahl(o.a[1].v)} Tc T* ` : ''; dazu(lauf.e, o.s, o.e, vorn + '[' + teile.join(' ') + '] TJ');
      // Ersatztext für Vorleser (ActualText) enthielte den alten Wortlaut
      for (const m of lauf.marken) { const d = m.e.ops[m.op], a = d.a[1]; if (!a) continue; if (a.t === 'dict' && (a.v.ActualText || a.v.Alt || a.v.E)) { if (!m.weg) { m.weg = true; const teil = (k) => { const w = a.v[k]; if (w) dazu(m.e, w.s, w.e, '()'); }; teil('ActualText'); teil('Alt'); teil('E'); } } else if (a.t === 'name') { const pd = m.e.res.lookup(N('Properties')), pp = pd && pd.lookup && pd.lookup(N(a.v)); if (pp && pp.delete) ['ActualText', 'Alt', 'E'].forEach((k) => pp.delete(N(k))); } }
    }
  }
  /** Eine Zeile ändern. schriftBytes(stil) → Bytes der Ersatzschrift {familie, fett, kursiv}. */
  async function aendern(A, zeile, neu, schriftBytes, opt = {}) {
    const P = L(), dok = A.dok, ctx = dok.context; neu = String(neu).normalize('NFC').replace(/[\r\n\t]+/g, ' ').replace(/\s+$/, '');
    if (zeile.unklar) throw unsicher('Zeichen ohne lesbare Zuordnung');
    const alle = opt.alle || zeilen(A), gr = grenzen(A, zeile, alle), alt = zeile.zeichen;
    // unveränderter Anfang bleibt, wie er ist (nur linksbündig – sonst wandert der ganze Text)
    let v = 0, t = ''; if (gr.lage === 'links' && !opt.ganz) while (v < alt.length && neu.startsWith(t + alt[v].u)) { t += alt[v].u; v++; }
    while (v > 0 && !alt[v - 1].g) { v--; t = t.slice(0, -alt[v].u.length); }
    // opt.stil: von Hand gewählte Schrift für das Neue; bei gleichem Text für die ganze Zeile
    const nurStil = !!opt.stil && neu === alt.map((c) => c.u).join(''); if (nurStil) { v = 0; t = ''; }
    if (v === alt.length && t === neu) return { gleich: true };
    let nh = 0, th = ''; while (!nurStil && nh < alt.length - v && (neu.slice(t.length)).endsWith(alt[alt.length - 1 - nh].u + th)) { th = alt[alt.length - 1 - nh].u + th; nh++; }
    if (opt.stil && !nurStil) { while (v > 0 && alt[v - 1].u.trim()) { v--; t = t.slice(0, -alt[v].u.length); } while (nh > 0 && alt[alt.length - nh].u.trim()) { th = th.slice(alt[alt.length - nh].u.length); nh--; } } // ganze Wörter umstellen, nicht halbe
    const mitte = neu.slice(t.length, neu.length - th.length), weg = alt.slice(v).filter((c) => c.g).map((c) => c.g), gl = alt.filter((c) => c.g).map((c) => c.g);
    // Stil je neuem Zeichen: der Rest trägt seinen eigenen, die Mitte den des ersetzten (sonst des vorigen) Zeichens
    const stilG = (i) => { for (let k = i; k < alt.length; k++) if (alt[k].g) return alt[k].g; for (let k = Math.min(i, alt.length) - 1; k >= 0; k--) if (alt[k].g) return alt[k].g; };
    const mg = alt.length - nh > v ? stilG(v) : (v > 0 ? stilG(v - 1) : stilG(0)); const folge = []; for (const u of mitte) folge.push([u, mg, !!opt.stil]); for (let k = alt.length - nh; k < alt.length; k++) for (const u of alt[k].u) folge.push([u, alt[k].g || stilG(k)]);
    const abschnitte = []; for (const [u, g, st] of folge) { const l = g.lauf.z, key = [!!st, l.fontName, l.font.name, g.hoehe.toFixed(2), l.farbe.fuell, l.tr, l.ts].join('|'), a = abschnitte[abschnitte.length - 1]; if (a && (a.key === key || u === ' ')) a.text += u; else abschnitte.push({ key, g, text: u, eigen: !!st }); }
    const basis = weg[0] || gl[gl.length - 1], bz = basis.lauf.z; let tm0 = basis.tm; if (!weg.length) tm0 = mal([1, 0, 0, 1, basis.adv, 0], basis.tm);
    // Wortabstand der Zeile (Blocksatz), in Schrifthöhen
    const luecken = []; for (let k = 1; k < gl.length; k++) { const a = gl[k - 1], b = gl[k]; if (!String(a.u).trim() && k > 1) luecken.push((b.p - gl[k - 2].p2) / b.hoehe); else if (String(b.u).trim() && b.p - a.p2 > b.hoehe * 0.17) luecken.push((b.p - a.p2) / b.hoehe); }
    luecken.sort((a, b) => a - b); const leer = luecken.length ? Math.min(0.42, Math.max(0.2, luecken[luecken.length >> 1])) : 0;
    const ex = (Math.hypot(basis.trm[0], basis.trm[1]) / (bz.tfs * bz.th || 1)) || 1; // Textraum → Seite
    const info = { schrift: [], ersatz: false };
    const E = basis.lauf.e; const neueSchriften = [];
    for (const a of abschnitte) {
      const z = a.g.lauf.z, f = z.font, verh = a.g.hoehe / basis.hoehe; a.tfs = bz.tfs * verh; a.th = (Math.hypot(a.g.trm[0], a.g.trm[1]) / a.g.hoehe) * (basis.hoehe / Math.hypot(basis.trm[0], basis.trm[1])) * bz.th; if (!isFinite(a.th) || !a.th) a.th = bz.th;
      const da = !a.eigen && a.g.lauf.e === E && !f.nurAlt && [...a.text].every((u) => u === ' ' || f.gesehen.has(u)) && a.text.trim();
      if (da) { a.name = z.fontName; a.tc = z.tc * verh; a.code = (u) => f.gesehen.get(u); a.w = (u) => f.breite(f.gesehen.get(u)); a.hat = (u) => f.gesehen.has(u); a.n = f.mehr ? 4 : 2; info.schrift.push(f.name); }
      else {
        const stil = Object.assign({ familie: f.familie, fett: f.fett, kursiv: f.kursiv }, a.eigen ? opt.stil : null), gleichBreit = stil.familie === f.familie && !!stil.fett === !!f.fett, F = ttfLesen(await schriftBytes(stil)), fehlt = [...a.text].filter((u) => u !== ' ' && !F.gid(u.codePointAt(0)));
        if (fehlt.length) throw Object.assign(new Error('Zeichen fehlt in der Schrift: ' + [...new Set(fehlt)].join(' ')), { zeichen: [...new Set(fehlt)] });
        // Breite angleichen: so breit, wie der alte Text derselben Schrift gegenüber der Ersatzschrift lief
        let ist = 0, soll = 0; for (const g of gl) if (gleichBreit && g.lauf.z.font === f && g.u && g.u.trim() && [...g.u].every((u) => F.gid(u.codePointAt(0)))) { ist += (g.p2 - g.p) / g.hoehe / (a.th / bz.th || 1); for (const u of g.u) soll += F.breite(F.gid(u.codePointAt(0))); }
        const k = ist && soll ? Math.min(1.18, Math.max(0.82, ist / soll)) : 1; if (Math.abs(k - 1) > 0.01) a.th *= k;
        a.tc = 0; a.F = F; a.stil = stil; a.code = (u) => F.gid(u.codePointAt(0)); a.w = (u) => F.breite(F.gid(u.codePointAt(0))); a.hat = (u) => !!F.gid(u.codePointAt(0)); a.n = 4; info.schrift.push(F.ps); info.ersatz = true; neueSchriften.push(a);
      }
    }
    const breiteVon = (a) => { let w = 0; for (const u of a.text) { const lw = u === ' ' ? Math.max(leer || (a.hat(' ') ? a.w(' ') : 0.26), 0) : a.w(u); w += (lw * a.tfs + (u === ' ' ? 0 : a.tc)) * a.th; } return w; };
    const p0 = weg.length ? basis.p : basis.p2; let W0 = abschnitte.reduce((s, a) => s + breiteVon(a), 0) * ex, platz = gr.lage === 'links' ? gr.rechts - p0 : gr.lage === 'rechts' ? zeile.p2 - gr.links : 2 * Math.min((zeile.p1 + zeile.p2) / 2 - gr.links, gr.rechts - (zeile.p1 + zeile.p2) / 2);
    platz = Math.max(platz, (gr.lage === 'links' ? zeile.p2 - p0 : zeile.p2 - zeile.p1)); let eng = 1, klein = 1;
    // reicht der Platz nicht, wird die ganze Zeile gleichmäßig enger – nicht nur das neue Stück am Ende
    if (W0 > platz + 0.05 && v > 0 && !opt.ganz) return aendern(A, zeile, neu, schriftBytes, { ...opt, ganz: true });
    if (W0 > platz + 0.05 && W0 > 0) { const f = platz / W0; eng = Math.max(0.8, f); klein = f / eng; if (klein < 0.75 || (f < 0.97 && !opt.eng)) throw zuLang(eng, klein); abschnitte.forEach((a) => { a.th *= eng; a.tfs *= klein; a.tc *= klein; }); W0 = platz; }
    info.eng = eng; info.klein = klein; info.lage = gr.lage;
    if (gr.lage !== 'links' && weg.length) { const ziel = gr.lage === 'rechts' ? zeile.p2 - W0 : (zeile.p1 + zeile.p2) / 2 - W0 / 2; tm0 = mal([1, 0, 0, 1, (ziel - p0) / ex, 0], tm0); }

    /* 1) alte Zeichen herausnehmen – auch deckungsgleiche Doppel und unsichtbare Kopien (Texterkennung) an derselben Stelle */
    const alteTeile = alt.slice(v).map((c) => c.u).join('').trim(), entf = new Set(); weg.forEach((g) => { entf.add(g); (g.doppelt || []).forEach((x) => entf.add(x)); });
    if (weg.length) { const a = weg[0].p - 0.3, e = Math.max(...weg.map((g) => g.p2)) + 0.3; for (const l of A.laeufe) for (const g of l.glyphen) { if (entf.has(g)) continue; const m = [(g.x + g.x2) / 2, (g.y + g.y2) / 2], p = m[0] * zeile.ux + m[1] * zeile.uy, q = -m[0] * zeile.uy + m[1] * zeile.ux; if (p < a || p > e) continue; if (!sichtbar(g) ? Math.abs(q - zeile.q) < zeile.hoehe * 0.5 : Math.abs(q - zeile.q) < zeile.hoehe * 0.12 && weg.some((w) => w.u === g.u && Math.abs(w.p - (g.x * zeile.ux + g.y * zeile.uy)) < zeile.hoehe * 0.15)) entf.add(g); } }
    const plan = planNeu(A), dazu = plan.dazu; herausnehmen(plan, entf);

    /* 2) neuer Text direkt hinter demselben Textblock */
    if (folge.length) {
      if (basis.lauf.et == null) throw unsicher('Textblock ohne Ende');
      let s = '\nq\n', letzte = null; const teil = []; let fnr = 0; const vergeben = new Set(); const fd = E.res.lookup(N('Font')); if (fd && fd.keys) fd.keys().forEach((k) => vergeben.add(nm(k)));
      for (const a of neueSchriften) { do a.name = 'WPPT' + (++fnr); while (vergeben.has(a.name)); vergeben.add(a.name); a.ref = schriftEinbetten(dok, a.F, a.text + ' ', a.stil); }
      const farbe = (z) => [z.farbe.gs, z.farbe.fuell || '0 g', z.tr === 1 || z.tr === 2 ? z.farbe.strich || '0 G' : '', z.tr === 1 || z.tr === 2 ? z.farbe.w : ''].filter(Boolean).join('\n');
      teil.push('BT', tm0.map(zahl).join(' ') + ' Tm', '0 Tw');
      for (const a of abschnitte) { const z = a.g.lauf.z, fb = farbe(z); if (fb !== letzte) { teil.push(fb); letzte = fb; }
        teil.push(`/${a.name} ${zahl(a.tfs)} Tf ${zahl(a.tc)} Tc ${zahl(a.th * 100)} Tz ${zahl(z.ts)} Ts ${z.tr === 3 ? 0 : z.tr} Tr`); const tj = []; let h = ''; const raus = () => { if (h) { tj.push('<' + h + '>'); h = ''; } };
        for (const u of a.text) { if (u !== ' ') { h += a.code(u).toString(16).padStart(a.n, '0'); continue; } const soll = leer || (a.hat(' ') ? a.w(' ') : 0.26); if (a.hat(' ')) { h += a.code(' ').toString(16).padStart(a.n, '0'); raus(); const rest = a.w(' ') + a.tc / a.tfs - soll; if (Math.abs(rest) > 1e-4) tj.push(zahl(rest * 1000)); } else { raus(); tj.push(zahl(-soll * 1000)); } }
        raus(); teil.push('[' + tj.join(' ') + '] TJ'); }
      teil.push('ET'); s += teil.join('\n') + '\nQ\n'; const et = E.ops[basis.lauf.et]; dazu(E, et.e, et.e, s);
    }
    if (neueSchriften.length) { const d = plan.unterDict(E, 'Font'); neueSchriften.forEach((a) => d.set(N(a.name), a.ref)); }
    plan.schreiben();
    if (alteTeile.length >= 2) strukturSaeubern(dok, zeile.text);
    aufraeumen(dok); info.alt = zeile.text; info.neu = neu; info.p0 = p0; info.breite = W0; return info;
  }
  /* Von diesem Baustein eingesetzter Text (Schriftname in der Seite) */
  const eigen = (l) => /^WPPT\d+$/.test(String(l.z.fontName || l.fontName || ''));
  /** Weg für Scans: unsichtbaren Text im Bereich p1–p2 der Zeile entfernen, Bilder tauschen (Map Bild → neues Objekt) und den neuen Text
   *  sichtbar darüber schreiben. satz: { text, x, y, ux, uy, groesse, th, farbe:[r,g,b], stil }. zeile.eigenWeg [p1, p2]: dort auch früher eingesetzten Text herausnehmen */
  async function aufScan(A, zeile, bilder, satz, schriftBytes) {
    const dok = A.dok, ctx = dok.context, plan = planNeu(A), entf = new Set(), ew = zeile.eigenWeg;
    for (const l of A.laeufe) for (const g of l.glyphen) { if (sichtbar(g)) { // beim letzten Mal eingesetzte Wörter derselben Zeile, die jetzt geändert werden
        if (!ew || !eigen(l)) continue; const x = (g.x + g.x2) / 2, y = (g.y + g.y2) / 2, p = x * zeile.ux + y * zeile.uy, q = -x * zeile.uy + y * zeile.ux; if (p > ew[0] && p < ew[1] && Math.abs(q - zeile.q) < zeile.hoehe * 0.3) entf.add(g); continue; } const mx = (g.x + g.x2) / 2, my = (g.y + g.y2) / 2, hx = g.trm[2] * 0.3, hy = g.trm[3] * 0.3, p = (mx + hx) * zeile.ux + (my + hy) * zeile.uy, q = -(mx + hx) * zeile.uy + (my + hy) * zeile.ux; if (p > zeile.p1 - 0.5 && p < zeile.p2 + 0.5 && q > zeile.q - zeile.hoehe * 0.3 && q < zeile.q + zeile.hoehe * 1.0) entf.add(g); }
    herausnehmen(plan, entf);
    const S = A.ebenen[0]; let zusatz = '';
    if (satz.text) { const F = ttfLesen(await schriftBytes(satz.stil)), fehlt = [...satz.text].filter((u) => u !== ' ' && !F.gid(u.codePointAt(0))); if (fehlt.length) throw Object.assign(new Error('Zeichen fehlt in der Schrift: ' + [...new Set(fehlt)].join(' ')), { zeichen: [...new Set(fehlt)] });
      const ref = schriftEinbetten(dok, F, satz.text + ' ', satz.stil), fd = plan.unterDict(S, 'Font'); let k = 1; while (fd.has(N('WPPT' + k))) k++; fd.set(N('WPPT' + k), ref);
      const hex = [...satz.text].map((u) => hex4(F.gid(u.codePointAt(0)))).join(''); zusatz = `\nq\n${satz.farbe.map((c) => zahl(c / 255)).join(' ')} rg\nBT\n${satz.unsichtbar ? '3 Tr\n' : ''}${[satz.ux, satz.uy, -satz.uy, satz.ux, satz.x, satz.y].map(zahl).join(' ')} Tm\n/WPPT${k} ${zahl(satz.groesse)} Tf ${zahl((satz.th || 1) * 100)} Tz\n<${hex}> Tj\nET\nQ\n`; }
    plan.dazu(S, 0, 0, 'q\n'); plan.dazu(S, S.bytes.length, S.bytes.length, '\nQ\n' + zusatz);
    for (const [bild, obj] of bilder) { const xd = plan.unterDict(bild.e, 'XObject'); let k = 1; while (xd.has(N('WPPB' + k))) k++; xd.set(N('WPPB' + k), ctx.register(obj)); const a = bild.e.ops[bild.op].a[0]; plan.dazu(bild.e, a.s, a.e, '/WPPB' + k); }
    plan.schreiben(); if (zeile.text) strukturSaeubern(dok, zeile.text); aufraeumen(dok);
  }
  /** Notweg: Seiteninhalt ganz durch ein Bild ersetzen; der übrige Text ([{text,x,y,ux,uy,groesse,breite}]) kommt unsichtbar wieder darüber. */
  async function alsBild(dok, i, jpg, unsichtbar, satz, schriftBytes) {
    const P = L(), page = dok.getPage(i), ctx = dok.context, b = page.getCropBox(), bild = await dok.embedJpg(jpg); await bild.embed();
    const res = ctx.obj({}), xo = ctx.obj({}), fo = ctx.obj({}), gs = ctx.obj({}); xo.set(N('WPPB1'), bild.ref); gs.set(N('WPPU'), ctx.obj({ Type: 'ExtGState', ca: 0, CA: 0 }));
    let s = `q\n${[b.width, 0, 0, b.height, b.x, b.y].map(zahl).join(' ')} cm\n/WPPB1 Do\nQ\n`; const F = ttfLesen(await schriftBytes({ familie: 'sans' })), alle = unsichtbar.map((u) => u.text).join(' ');
    if (unsichtbar.length) { fo.set(N('WPPU1'), schriftEinbetten(dok, F, alle + ' ', { familie: 'sans' })); s += 'q\n/WPPU gs\nBT\n'; for (const u of unsichtbar) { const z = [...u.text].filter((c) => F.gid(c.codePointAt(0))); if (!z.length) continue; const w = z.reduce((n, c) => n + F.breite(F.gid(c.codePointAt(0))), 0) * u.groesse || 1; s += `${[u.ux, u.uy, -u.uy, u.ux, u.x, u.y].map(zahl).join(' ')} Tm /WPPU1 ${zahl(u.groesse)} Tf ${zahl(Math.max(10, Math.min(300, u.breite / w * 100)))} Tz <${z.map((c) => hex4(F.gid(c.codePointAt(0)))).join('')}> Tj\n`; } s += 'ET\nQ\n'; }
    if (satz && satz.text) { const G = ttfLesen(await schriftBytes(satz.stil)); fo.set(N('WPPT1'), schriftEinbetten(dok, G, satz.text + ' ', satz.stil)); s += `q\n${satz.farbe.map((c) => zahl(c / 255)).join(' ')} rg\nBT\n${[satz.ux, satz.uy, -satz.uy, satz.ux, satz.x, satz.y].map(zahl).join(' ')} Tm\n/WPPT1 ${zahl(satz.groesse)} Tf ${zahl((satz.th || 1) * 100)} Tz\n<${[...satz.text].map((u) => hex4(G.gid(u.codePointAt(0)))).join('')}> Tj\nET\nQ\n`; }
    res.set(N('XObject'), xo); res.set(N('Font'), fo); res.set(N('ExtGState'), gs); page.node.set(N('Resources'), res); page.node.set(N('Contents'), ctx.register(ctx.flateStream(s))); page.node.delete(N('StructParents')); aufraeumen(dok);
  }
  /* Vorlesetext in der Gliederung (Tagged PDF): Einträge, die den alten Wortlaut wiederholen, fallen weg. */
  function strukturSaeubern(dok, altText) {
    const P = L(), kurz = (t) => String(t).replace(/\s+/g, ''), a = kurz(altText);
    for (const [, o] of dok.context.enumerateIndirectObjects()) { const d = o instanceof P.PDFDict ? o : null; if (!d || !d.has(N('S')) || !(d.has(N('ActualText')) || d.has(N('Alt')))) continue; for (const k of ['ActualText', 'Alt']) { const w = d.lookup(N(k)); if (w && w.decodeText) { const t = kurz(w.decodeText()); if (t && (t.includes(a) || a.includes(t))) d.delete(N(k)); } } }
  }
  /* Objekte, die von nirgends mehr erreichbar sind (alter Seiteninhalt, frühere Fassungen), aus der Datei nehmen. */
  /* Der alte Wortlaut an anderen Stellen der Datei: Dateiangaben (Titel, XMP) und Lesezeichen. Geändert wird dort nur, wenn der Text auf KEINER
   * Seite mehr steht – dann wäre er ein heimlicher Rest. Anhänge, Notizen und Felder gehören der Person: nur ein Hinweis. → ['anhang', 'notiz'] */
  function nebenstellen(dok, altWort, neuWort) {
    const P = L(), ctx = dok.context, a = String(altWort || '').trim(), hin = new Set(); if (a.length < 4) return [];
    const grenze = (t) => new RegExp('(?<![\\p{L}\\p{N}])' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + '(?![\\p{L}\\p{N}])', 'gu'), re = grenze(a), hat = (t) => { re.lastIndex = 0; return re.test(t); };
    const lies = (o) => { o = o && ctx.lookup(o); return o instanceof P.PDFString || o instanceof P.PDFHexString ? o.decodeText() : null; }, stellen = [], info = ctx.trailerInfo.Info && ctx.lookup(ctx.trailerInfo.Info), wert = (d, k, tun) => { const t = lies(d.get(N(k))); if (t != null && hat(t)) tun(d, k, t); };
    if (info instanceof P.PDFDict) for (const k of info.keys()) wert(info, nm(k), (d, n, t) => stellen.push(() => d.set(N(n), P.PDFHexString.fromText(t.replace(re, neuWort)))));
    const wurzel = ctx.lookup(ctx.trailerInfo.Root), gesehen = new Set(), baum = (r) => { while (r && !gesehen.has(r)) { gesehen.add(r); const d = ctx.lookup(r); if (!(d instanceof P.PDFDict)) return; wert(d, 'Title', (q, n, t) => stellen.push(() => q.set(N(n), P.PDFHexString.fromText(t.replace(re, neuWort))))); if (d.get(N('First'))) baum(d.get(N('First'))); r = d.get(N('Next')); } }; if (wurzel.get(N('Outlines'))) baum(wurzel.get(N('Outlines')));
    const xmp = wurzel.get(N('Metadata')); if (xmp) { const o = ctx.lookup(xmp); try { const xml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), t = new TextDecoder().decode(strom(o)), rx = grenze(xml(a)); if (rx.test(t)) stellen.push(() => { const f = {}; o.dict.entries().forEach(([k, w]) => { if (!/^\/(Length|Filter|DecodeParms)$/.test(k.asString())) f[nm(k)] = w; }); ctx.assign(xmp, ctx.stream(new TextEncoder().encode(t.replace(grenze(xml(a)), xml(neuWort))), f)); }); } catch { /* unlesbar */ } }
    for (const [, o] of ctx.enumerateIndirectObjects()) { if (o instanceof P.PDFDict) { for (const k of ['Contents', 'V', 'DV']) { const t = lies(o.get(N(k))); if (t != null && hat(t)) hin.add('notiz'); } } else if (o instanceof P.PDFStream && nm(o.dict.get(N('Type'))) === 'EmbeddedFile') { try { if (hat(new TextDecoder().decode(strom(o)))) hin.add('anhang'); } catch { /* unlesbar */ } } }
    if (stellen.length) { let nochDa = false; for (let i = 0; i < dok.getPageCount() && !nochDa; i++) { try { nochDa = zeilen(seiteLesen(dok, i)).some((z) => hat(z.text)); } catch { nochDa = true; } } if (!nochDa) stellen.forEach((f) => f()); }
    return [...hin];
  }
  function aufraeumen(dok) {
    const P = L(), ctx = dok.context, da = new Set(), offen = []; const t = ctx.trailerInfo; ['Root', 'Info', 'Encrypt', 'ID'].forEach((k) => { if (t[k]) offen.push(t[k]); });
    while (offen.length) { const o = offen.pop(); if (!o) continue; if (o instanceof P.PDFRef) { if (da.has(o)) continue; da.add(o); offen.push(ctx.lookup(o)); } else if (o instanceof P.PDFDict) o.entries().forEach((e) => offen.push(e[1])); else if (o instanceof P.PDFArray) for (let i = 0; i < o.size(); i++) offen.push(o.get(i)); else if (o instanceof P.PDFStream) offen.push(o.dict); }
    let n = 0; for (const [ref] of ctx.enumerateIndirectObjects()) if (!da.has(ref)) { ctx.delete(ref); n++; } return n;
  }
  W.WFPTextKern = { FASSUNG: 1, zerlegen, seiteLesen, zeilen, eigen, aendern, aufScan, alsBild, grenzen, aufraeumen, ttfLesen, ttfTeil, schriftEinbetten, unsicher, zuLang, nebenstellen, familieAus, mal, punkt };
})(typeof window !== 'undefined' ? window : globalThis);
