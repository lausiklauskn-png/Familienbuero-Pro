/* AUTOMATISCH ERZEUGT – nicht von Hand ändern. Quelle: lausiklauskn-png/Meine-Familienakte lib/stapel-kern/erkennung.ts @ 880a9dd8b6f328d18f922ad489e216815db91221
   (sha256 98e7a3966c3b71e178f2267cd3f97c12d6b3b196482a0051a569a4d7448825e5), nur Typen entfernt mit node:module stripTypeScriptTypes. Werkzeug: tools/stapel-kern-uebernehmen.mjs */
/**
 * Stapel trennen (Klaus 09.12.2026, Bausitzung L, Fassung 2.28.111): ein gescannter Stapel (ein PDF, mehrere Briefe) wird in Briefe geteilt.
 *
 *  1. **Trennblatt (sicher):** das ausgedruckte Blatt „TRENNBLATT – Familienakte“ trägt einen festen QR-Code (`FA-TRENNBLATT-1`).
 *     `trennblattImBild` findet die drei Ecken des QR-Codes in einem Graubild und vergleicht das Muster mit dem bekannten – ein
 *     anderer QR-Code (z. B. Überweisungs-Code auf einer Rechnung) zählt nicht. Ohne Netz, ohne fremde Bibliothek.
 *  2. **Vorschlag ohne Trennblatt:** `schnitteVorschlagen` wertet je Seite die Zeilen der Texterkennung aus („Seite x von n“,
 *     Anrede, Anschriftfeld, Datum oben, Betreff, Gruß am Ende der Vorseite, Briefkopf). Das Ergebnis ist nur ein VORSCHLAG.
 *
 * Kern ohne Importe und ohne Browser – Quelle auch für die Private Akte (dort nur byte-gleich übernehmen, nie in der Kopie ändern).
 */

export const TRENNBLATT_INHALT = "FA-TRENNBLATT-1";
/** QR-Code Version 2, Stufe Q, Inhalt `FA-TRENNBLATT-1` (erzeugt mit qrcode.js aus Workflow PDF, `tools/trennblatt-erzeugen.mjs`). */
export const TRENNBLATT_QR = [
  "#######...#.####..#######",
  "#.....#.#..###..#.#.....#",
  "#.###.#.#...#...#.#.###.#",
  "#.###.#...#...##..#.###.#",
  "#.###.#...##..#.#.#.###.#",
  "#.....#....###.##.#.....#",
  "#######.#.#.#.#.#.#######",
  ".........#.#...##........",
  ".###.##..#.###.##.....##.",
  "##...#....##.###..##..#..",
  "..###.#....###..#.#..#.#.",
  "#..#....###.#...#..#.###.",
  "..###.#..#..#.#####.....#",
  ".#.#.#..#.#...##.#.###.#.",
  ".#.#####..#.#.#....##.##.",
  "#......##.#....######....",
  "..##..#.######.#######...",
  "........####.##.#...#.#..",
  "#######..#.##...#.#.#####",
  "#.....#.#.##.#..#...##..#",
  "#.###.#..####.#.#####.###",
  "#.###.#.#..##.##.##.....#",
  "#.###.#.#..#.#.#...###.#.",
  "#.....#.#.#.#.####.####..",
  "#######..#........####.##",
];
const N = TRENNBLATT_QR.length;
/** Verglichen wird nur der Datenteil: Ecken mit Rand, Taktlinien und Ausrichtungsmuster hat jeder QR-Code dieser Größe. */
const istDatenfeld = (r        , c        ) => !((r < 9 && c < 9) || (r < 9 && c >= N - 8) || (r >= N - 8 && c < 9) || r === 6 || c === 6 || (r >= N - 9 && r <= N - 5 && c >= N - 9 && c <= N - 5));
/** Ab diesem Anteil gleicher Datenfelder ist es unser Trennblatt (Probe: echtes Blatt 1,0, fremder QR-Code ≈ 0,5). */
export const TRENNBLATT_SCHWELLE = 0.85;

                              
                                                            

/** Otsu-Schwelle eines Graubilds (0–255). */
function schwelle(g      )         {
  const h = new Array(256).fill(0); const n = g.length;
  for (let i = 0; i < n; i += 3) h[g[i] | 0]++;
  const gesamt = h.reduce((a, b) => a + b, 0); let summe = 0; for (let i = 0; i < 256; i++) summe += i * h[i];
  let sB = 0, wB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += h[i]; if (!wB) continue; const wF = gesamt - wB; if (!wF) break;
    sB += i * h[i]; const mB = sB / wB, mF = (summe - sB) / wF, v = wB * wF * (mB - mF) ** 2;
    if (v > best) { best = v; t = i; }
  }
  return Math.min(200, Math.max(60, t));
}

/** Prüft fünf Läufe auf das Verhältnis 1:1:3:1:1 der QR-Ecken. */
function ecke(l          )         {
  const summe = l[0] + l[1] + l[2] + l[3] + l[4]; if (summe < 14) return 0;
  const u = summe / 7, t = u * 0.7;
  return Math.abs(l[0] - u) < t && Math.abs(l[1] - u) < t && Math.abs(l[2] - 3 * u) < 3 * t && Math.abs(l[3] - u) < t && Math.abs(l[4] - u) < t ? u : 0;
}

/** Senkrechte Gegenprobe durch (x, y): liefert die Mitte und die Feldgröße oder null. */
function senkrecht(dunkel                                   , x        , y        , h        , uH        )                                  {
  if (!dunkel(x, y)) return null;
  const max = Math.ceil(uH * 6);
  let o = y; while (o > 0 && dunkel(x, o - 1) && y - o < max) o--;
  let u2 = y; while (u2 < h - 1 && dunkel(x, u2 + 1) && u2 - y < max) u2++;
  const mitte = u2 - o + 1;
  const lauf = (start        , schritt        , soll         ) => { let p = start, n = 0; while (p >= 0 && p < h && dunkel(x, p) === soll && n < max) { p += schritt; n++; } return { p, n }; };
  const a = lauf(o - 1, -1, false), b = lauf(a.p, -1, true), c = lauf(u2 + 1, 1, false), d = lauf(c.p, 1, true);
  const u = ecke([b.n, a.n, mitte, c.n, d.n]);
  return u && Math.abs(u - uH) < uH * 0.6 ? { y: (o + u2) / 2, u } : null;
}

/** Findet die drei Ecken (Suchmuster) eines QR-Codes und vergleicht das Muster mit `TRENNBLATT_QR`.
 *  `grau`: ein Wert je Bildpunkt (0 = schwarz, 255 = weiß), Breite w, Höhe h. Drehung beliebig, Spiegelung nicht. */
export function trennblattImBild(grau      , w        , h        )                                         {
  const t = schwelle(grau);
  const dunkel = (x        , y        ) => grau[(y | 0) * w + (x | 0)] < t;
  const kandidaten          = [];
  for (let y = 0; y < h; y += 2) {
    const laeufe           = [], start           = []; let farbe = dunkel(0, y), n = 0;
    for (let x = 0; x < w; x++) { const d = dunkel(x, y); if (d === farbe) n++; else { laeufe.push(n); start.push(x - n); farbe = d; n = 1; } }
    laeufe.push(n); start.push(w - n);
    // erster Lauf hell oder dunkel: das Suchmuster beginnt mit dunkel
    const erstesDunkel = dunkel(0, y);
    for (let i = erstesDunkel ? 0 : 1; i + 4 < laeufe.length; i += 2) {
      const u = ecke(laeufe.slice(i, i + 5)); if (!u) continue;
      const cx = start[i + 2] + laeufe[i + 2] / 2;
      const s = senkrecht(dunkel, cx, y, h, u); if (!s) continue;
      const k = kandidaten.find((p) => Math.hypot(p.x - cx, p.y - s.y) < p.u * 3);
      if (k) { k.x = (k.x * k.n + cx) / (k.n + 1); k.y = (k.y * k.n + s.y) / (k.n + 1); k.u = (k.u * k.n + (u + s.u) / 2) / (k.n + 1); k.n++; }
      else kandidaten.push({ x: cx, y: s.y, u: (u + s.u) / 2, n: 1 });
    }
  }
  const ecken = kandidaten.filter((k) => k.n >= 2).sort((a, b) => b.n - a.n).slice(0, 12);
  let best = 0;
  for (let i = 0; i < ecken.length; i++) for (let j = 0; j < ecken.length; j++) for (let k = j + 1; k < ecken.length; k++) {
    if (i === j || i === k) continue;
    const A = ecken[i]; let B = ecken[j], C = ecken[k];
    const ab = Math.hypot(B.x - A.x, B.y - A.y), ac = Math.hypot(C.x - A.x, C.y - A.y), bc = Math.hypot(C.x - B.x, C.y - B.y);
    if (!ab || !ac || Math.abs(ab - ac) > 0.15 * ab || Math.abs(bc - Math.SQRT2 * ab) > 0.12 * bc) continue;
    const m = (ab + ac) / 2 / (N - 7), uMittel = (A.u + B.u + C.u) / 3;
    if (Math.abs(m - uMittel) > 0.45 * m) continue;
    let ux = (B.x - A.x) / (N - 7), uy = (B.y - A.y) / (N - 7), vx = (C.x - A.x) / (N - 7), vy = (C.y - A.y) / (N - 7);
    if (ux * vy - uy * vx < 0) { [B, C] = [C, B]; [ux, uy, vx, vy] = [vx, vy, ux, uy]; }
    let gleich = 0, felder = 0;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (!istDatenfeld(r, c)) continue; felder++;
      const px = A.x + (c - 3) * ux + (r - 3) * vx, py = A.y + (c - 3) * uy + (r - 3) * vy;
      let summe = 0, zahl = 0;
      for (const [dx, dy] of [[0, 0], [-0.25, 0], [0.25, 0], [0, -0.25], [0, 0.25]]) {
        const sx = Math.round(px + dx * (ux + vx)), sy = Math.round(py + dy * (uy + vy));
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue; summe += grau[sy * w + sx]; zahl++;
      }
      const d = zahl ? summe / zahl < t : false;
      if (d === (TRENNBLATT_QR[r][c] === "#")) gleich++;
    }
    best = Math.max(best, gleich / felder);
  }
  return { gefunden: best >= TRENNBLATT_SCHWELLE, treffer: Math.round(best * 1000) / 1000 };
}

/** Fast leere Seite (Rückseite, wenn der Scanner leere Seiten nicht überspringt): weniger als 0,15 % dunkle Punkte innerhalb des Rands. */
export function leerSeite(grau      , w        , h        )          {
  const rx = Math.round(w * 0.04), ry = Math.round(h * 0.04); let dunkel = 0, n = 0;
  for (let y = ry; y < h - ry; y += 2) for (let x = rx; x < w - rx; x += 2) { n++; if (grau[y * w + x] < 140) dunkel++; }
  return n > 0 && dunkel / n < 0.0015;
}

/** Anteil dunkler Punkte innerhalb des Rands (0 … 1) – für „fast leer“ (Rauschen, Lochrand, Knick). */
export function dunkelAnteil(grau      , w        , h        )         {
  const rx = Math.round(w * 0.06), ry = Math.round(h * 0.04); let dunkel = 0, n = 0;
  for (let y = ry; y < h - ry; y += 2) for (let x = rx; x < w - rx; x += 2) { n++; if (grau[y * w + x] < 140) dunkel++; }
  return n ? Math.round(dunkel / n * 100000) / 100000 : 0;
}
/** Abdruck einer Seite: 16×16 Felder, je Feld „dunkler als der Mittelwert“ – 64 Hex-Zeichen. Gleiches Bild = (fast) gleicher Abdruck. */
export function seitenAbdruck(grau      , w        , h        )         {
  const N = 16, m = new Float64Array(N * N);
  for (let fy = 0; fy < N; fy++) for (let fx = 0; fx < N; fx++) {
    const x0 = Math.floor(fx * w / N), x1 = Math.floor((fx + 1) * w / N), y0 = Math.floor(fy * h / N), y1 = Math.floor((fy + 1) * h / N);
    let s = 0, k = 0; for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) { s += grau[y * w + x]; k++; }
    m[fy * N + fx] = k ? s / k : 255;
  }
  const mittel = m.reduce((a, b) => a + b, 0) / m.length; let hex = "";
  for (let i = 0; i < m.length; i += 4) hex += ((m[i] < mittel ? 8 : 0) | (m[i + 1] < mittel ? 4 : 0) | (m[i + 2] < mittel ? 2 : 0) | (m[i + 3] < mittel ? 1 : 0)).toString(16);
  return hex;
}
/** Unterschiedliche Felder zweier Abdrücke (0 … 256). */
export function abdruckAbstand(a        , b        )         {
  let d = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { d += x & 1; x >>= 1; } }
  return d + Math.abs(a.length - b.length) * 4;
}

/** Aufschrift des Trennblatts in der Texterkennung (falls der QR-Code nicht lesbar ist). */
export function istTrennblattText(text        )          {
  const t = text.toUpperCase().replace(/\s+/g, " ");
  return /TRENN\s?BLATT/.test(t) && /FAMILIENAKTE|FA-TRENNBLATT/.test(t);
}

// ---------- Vorschlag ohne Trennblatt ----------

                                                                                                     
                                                                                                                                                           
                                                                                                                                             

/** Ein Wort korrigieren (`neu` = Ersatz) oder als richtig bestätigen (`neu` = null): Text und Lage der übrigen unsicheren Wörter werden nachgezogen. */
export function wortKorrigieren(z       , s        , l        , neu               )        {
  const rest = (z.unsicher || []).filter((u) => u.s !== s);
  if (neu === null || neu === z.text.slice(s, s + l)) return { ...z, unsicher: rest.length ? rest : undefined };
  const d = neu.length - l;
  const verschoben = rest.map((u) => u.s > s ? { s: u.s + d, l: u.l } : u);
  return { ...z, text: z.text.slice(0, s) + neu + z.text.slice(s + l), unsicher: verschoben.length ? verschoben : undefined };
}
/** Zahl der unsicheren Wörter auf allen Seiten. */
export const unsichereZahl = (seiten                                   ) => seiten.reduce((n, x) => n + (x.zeilen || []).reduce((m, z) => m + (z.unsicher?.length || 0), 0), 0);
                                                                                                                                                                        

// ---------- Seiten weglassen (Klaus 09.12.: „überflüssige Seiten gleich dort löschen“) ----------
                                                                                  
/** Fast leer: kaum Dunkles (Rauschen, Lochrand) und kein lesbarer Text. */
export const FAST_LEER = 0.006;
const DOPPELT_BIS = 6;
const BEILAGE = /\b(gutschein|rabatt|sonderangebot|angebot gilt|jetzt bestellen|newsletter|gewinnspiel|aktion(?:spreis)?|sparen sie|nur für kurze zeit|werbung|prospekt)\b/gi;
/** Vorschläge zum Weglassen: Trennblatt, leer, fast leer, doppelt eingezogen (gleiches Bild direkt hintereinander) – diese sind vorab
 *  grau markiert (mit Rückgängig). Beilage/Werbung nur als Hinweis (`beilage`), nie von selbst weg. */
export function wegVorschlagen(seiten         , vorschlag                         )                                                    {
  const weg = new Map                  (), beilage           = [];
  seiten.forEach((s, i) => {
    const text = (s.zeilen || []).map((z) => z.text).join(" ");
    const lesbar = text.replace(/[^\p{L}\p{N}]/gu, "").length;
    if (s.trennblatt) weg.set(i, "Trennblatt");
    else if (s.leer || vorschlag?.weg.has(i)) weg.set(i, "leer");
    else if (s.dunkel !== undefined && s.dunkel < FAST_LEER && lesbar < 15) weg.set(i, "fast leer");
    else if (i > 0 && s.abdruck && seiten[i - 1].abdruck && !weg.has(i - 1) && abdruckAbstand(s.abdruck, seiten[i - 1].abdruck ) <= DOPPELT_BIS
      && (!s.zeilen || !seiten[i - 1].zeilen || text === (seiten[i - 1].zeilen || []).map((z) => z.text).join(" "))) weg.set(i, "doppelt eingezogen");
    else if ((text.match(BEILAGE) || []).length >= 2) beilage.push(i);
  });
  return { weg, beilage };
}
                        
                                                                                                             
                                                       
  
                                                
                         
                                                 
                                    
                                                              
                   
                                                                     
                                 
                         
  

const SEITE_VON = /\b(?:Seite|Blatt|S\.)\s*(\d{1,2})\s*(?:von|\/|aus|of)\s*(\d{1,2})\b/i;
const SEITE_NR = /\bSeite\s*(\d{1,2})\b/i;
const MINUS_NR = /^[-–]\s*(\d{1,2})\s*[-–]$/;
const ANREDE = /\b(Sehr geehrte|Guten Tag|Liebe[rs]?\s|Hallo\s)/i;
const GRUSS = /(Mit freundlichen Gr|Freundliche Gr|Hochachtungsvoll|Viele Gr|Beste Gr|Mit besten Gr|Herzliche Gr|Freundlichen Gru)/i;
const PLZ_ORT = /\b\d{5}\s+[A-ZÄÖÜ][A-Za-zÄÖÜäöüß.-]{2,}/;
const DATUM = /\b(\d{1,2}\.\s?\d{1,2}\.\s?(19|20)?\d{2}|\d{1,2}\.\s?(Januar|Februar|März|Maerz|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\s+(19|20)\d{2})\b/i;
const BETREFF = /^(Betreff|Betr\.|Ihr Zeichen|Unser Zeichen|Ihre Nachricht|Kundennummer|Kunden-Nr|Rechnungsnummer|Rechnung Nr|Aktenzeichen|Az\.|Vertragsnummer|Versicherungsnummer|Mitgliedsnummer|Steuernummer)\b/i;
const kopfWorte = (zeilen         ) => [...new Set(zeilen.filter((z) => z.y < 14).flatMap((z) => z.text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9äöüß]+/)).filter((w) => w.length >= 4 && !/^\d+$/.test(w)))];

export function seiteMerkmale(zeilen         )           {
  const m           = { anrede: false, gruss: false, anschrift: false, datumOben: false, betreff: false, kopf: kopfWorte(zeilen) };
  for (const z of zeilen) {
    const t = z.text.trim();
    const sv = t.match(SEITE_VON);
    if (sv && !m.seiteVon) { const x = Number(sv[1]), n = Number(sv[2]); if (x >= 1 && n >= x && n <= 60) m.seiteVon = { x, n }; }
    if (!sv && m.seiteNr === undefined) { const s = t.match(SEITE_NR) || (z.y < 12 || z.y > 88 ? t.match(MINUS_NR) : null); if (s) m.seiteNr = Number(s[1]); }
    if (z.y < 65 && ANREDE.test(t)) m.anrede = true;
    if (GRUSS.test(t)) m.gruss = true;
    if (z.y >= 8 && z.y <= 45 && PLZ_ORT.test(t)) m.anschrift = true;
    if (z.y < 45 && DATUM.test(t)) m.datumOben = true;
    if (z.y < 60 && BETREFF.test(t)) m.betreff = true;
  }
  return m;
}

/** Ab dieser Punktzahl schlägt die Akte vor Seite i einen Schnitt vor. */
export const SCHNITT_AB = 4;

/** Punkte für „vor Seite i beginnt ein neuer Brief“ samt Gründen. */
export function schnittPunkte(vorher                 , jetzt          , briefAnfang                 )                                        {
  let p = 0; const g           = [];
  const add = (n        , grund        ) => { p += n; g.push(`${n > 0 ? "+" : ""}${n} ${grund}`); };
  if (jetzt.seiteVon) { if (jetzt.seiteVon.x === 1) add(6, "Seite 1 von n"); else add(-8, `Seite ${jetzt.seiteVon.x} von ${jetzt.seiteVon.n}`); }
  else if (jetzt.seiteNr !== undefined) { if (jetzt.seiteNr === 1) add(2, "Seite 1"); else add(-4, `Seite ${jetzt.seiteNr}`); }
  if (vorher?.seiteVon && vorher.seiteVon.x < vorher.seiteVon.n) add(-6, "Vorseite: es folgen weitere Seiten");
  if (vorher?.seiteVon && vorher.seiteVon.x === vorher.seiteVon.n) add(2, "Vorseite war die letzte Seite");
  if (jetzt.anrede) add(3, "Anrede");
  if (jetzt.anschrift) add(2, "Anschriftfeld");
  if (jetzt.datumOben) add(1, "Datum oben");
  if (jetzt.betreff) add(1, "Betreff/Zeichen");
  if (vorher?.gruss) add(2, "Gruß auf der Vorseite");
  if (briefAnfang && jetzt.kopf.length >= 2 && briefAnfang.kopf.length >= 2) {
    const a = new Set(briefAnfang.kopf), gleich = jetzt.kopf.filter((w) => a.has(w)).length / Math.min(a.size, jetzt.kopf.length);
    if (gleich < 0.2 && (jetzt.anrede || jetzt.anschrift)) add(1, "anderer Briefkopf");
  }
  return { punkte: p, gruende: g };
}

/** Schnitte für einen Stapel. Mit Trennblatt: nur dort (sicher), Trennblatt und leere Nachbarseiten fallen weg.
 *  Ohne: Vorschläge aus den Merkmalen der Texterkennung; leere Seiten gehören zur Vorseite. */
export function schnitteVorschlagen(seiten         )            {
  const schnitte = new Map                    (), weg = new Set        (), gruende = new Map                  ();
  const n = seiten.length;
  const trenn = seiten.map((s, i) => s.trennblatt ? i : -1).filter((i) => i >= 0);
  if (trenn.length) {
    for (const t of trenn) {
      weg.add(t);
      // leere Rückseite des Trennblatts (Scanner ohne „leere Seiten überspringen“) fällt mit weg
      for (let j = t + 1; j < n && seiten[j].leer && !seiten[j].trennblatt; j++) weg.add(j);
    }
    for (let i = 1; i < n; i++) {
      if (weg.has(i)) continue;
      let j = i - 1; while (j >= 0 && weg.has(j) && !seiten[j].trennblatt) j--;
      if (j >= 0 && seiten[j].trennblatt) { schnitte.set(i, "sicher"); gruende.set(i, ["Trennblatt"]); }
    }
    return { schnitte, weg, gruende, mitTrennblatt: true };
  }
  const merk = seiten.map((s) => s.zeilen && !s.leer ? seiteMerkmale(s.zeilen) : null);
  let anfang                  = merk[0];
  let letzte                  = merk[0];
  for (let i = 1; i < n; i++) {
    const m = merk[i]; if (!m) continue; // leere oder ungelesene Seite: gehört zum laufenden Brief
    const { punkte, gruende: g } = schnittPunkte(letzte, m, anfang);
    if (punkte >= SCHNITT_AB) { schnitte.set(i, "vorschlag"); gruende.set(i, g); anfang = m; }
    letzte = m;
  }
  return { schnitte, weg, gruende, mitTrennblatt: false };
}

/** Teile (Seitennummern 0-basiert) aus Schnitten und weggelassenen Seiten; leere Teile fallen weg. */
export function teileAusSchnitten(n        , schnitte                  , weg                   = [])             {
  const s = new Set(schnitte), w = new Set(weg), teile             = [];
  let aktuell           = [];
  for (let i = 0; i < n; i++) {
    if (i > 0 && s.has(i) && aktuell.length) { teile.push(aktuell); aktuell = []; }
    if (!w.has(i)) aktuell.push(i);
  }
  if (aktuell.length) teile.push(aktuell);
  return teile;
}

/** Name eines Teils: „<Name ohne .pdf> – Brief 2 von 3.pdf“. */
export function teilName(name        , nr        , anzahl        )         {
  const basis = name.replace(/\.pdf$/i, "").trim() || "Stapel";
  return `${basis} – Brief ${nr} von ${anzahl}.pdf`;
}
