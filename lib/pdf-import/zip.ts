/**
 * Familienbüro Pro: kleinster ZIP-Schreiber für die Word-Datei des PDF-Imports.
 * Unkomprimiert (Methode 0): ein paar Kilobyte XML brauchen kein Packen, und so
 * kommt der Import ohne weitere Bibliothek aus. Der Leser dazu (nachträgliche Texterkennung) entpackt selbst:
 * `DecompressionStream('deflate-raw')` gibt es in Android-WebViews erst ab Fassung 103.
 */
const TABELLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABELLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zipSpeichern(dateien: Record<string, string | Uint8Array>): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder();
  const teile: Uint8Array[] = [];
  const verzeichnis: Uint8Array[] = [];
  let stelle = 0;
  for (const [name, inhalt] of Object.entries(dateien)) {
    const daten = typeof inhalt === 'string' ? text.encode(inhalt) : inhalt;
    const nameBytes = text.encode(name);
    const crc = crc32(daten);
    const kopf = new DataView(new ArrayBuffer(30));
    kopf.setUint32(0, 0x04034b50, true);
    kopf.setUint16(4, 20, true);
    kopf.setUint16(6, 0x0800, true); // Namen in UTF-8
    kopf.setUint16(8, 0, true);
    kopf.setUint32(14, crc, true);
    kopf.setUint32(18, daten.length, true);
    kopf.setUint32(22, daten.length, true);
    kopf.setUint16(26, nameBytes.length, true);
    const eintrag = new DataView(new ArrayBuffer(46));
    eintrag.setUint32(0, 0x02014b50, true);
    eintrag.setUint16(4, 20, true);
    eintrag.setUint16(6, 20, true);
    eintrag.setUint16(8, 0x0800, true);
    eintrag.setUint32(16, crc, true);
    eintrag.setUint32(20, daten.length, true);
    eintrag.setUint32(24, daten.length, true);
    eintrag.setUint16(28, nameBytes.length, true);
    eintrag.setUint32(42, stelle, true);
    teile.push(new Uint8Array(kopf.buffer), nameBytes, daten);
    verzeichnis.push(new Uint8Array(eintrag.buffer), nameBytes);
    stelle += 30 + nameBytes.length + daten.length;
  }
  const verzeichnisLaenge = verzeichnis.reduce((n, t) => n + t.length, 0);
  const ende = new DataView(new ArrayBuffer(22));
  ende.setUint32(0, 0x06054b50, true);
  ende.setUint16(8, Object.keys(dateien).length, true);
  ende.setUint16(10, Object.keys(dateien).length, true);
  ende.setUint32(12, verzeichnisLaenge, true);
  ende.setUint32(16, stelle, true);
  const alles = [...teile, ...verzeichnis, new Uint8Array(ende.buffer)];
  const aus = new Uint8Array(alles.reduce((n, t) => n + t.length, 0));
  let p = 0;
  for (const t of alles) {
    aus.set(t, p);
    p += t.length;
  }
  return aus;
}

/** Codelängen → Zähler je Länge und Zeichen in kanonischer Folge (RFC 1951, 3.2.2). */
function baum(laengen: ArrayLike<number>): { zahl: Uint16Array; zeichen: Uint16Array } {
  const zahl = new Uint16Array(16);
  for (let i = 0; i < laengen.length; i++) zahl[laengen[i]]++;
  zahl[0] = 0;
  const ab = new Uint16Array(16);
  for (let i = 1; i < 16; i++) ab[i] = ab[i - 1] + zahl[i - 1];
  const zeichen = new Uint16Array(laengen.length);
  for (let i = 0; i < laengen.length; i++) if (laengen[i]) zeichen[ab[laengen[i]]++] = i;
  return { zahl, zeichen };
}

const LAENGE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
];
const LAENGE_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const WEITE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145,
  8193, 12289, 16385, 24577,
];
const REIHENFOLGE = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

const kaputt = (): never => {
  throw new Error('ZIP beschädigt');
};

/** „Deflate“ entpacken (RFC 1951); `groesse` = Länge des Inhalts laut Verzeichnis. */
export function entpacken(ein: Uint8Array, groesse: number): Uint8Array<ArrayBuffer> {
  const aus = new Uint8Array(groesse);
  let o = 0;
  let p = 0;
  let puffer = 0;
  let da = 0;
  const bits = (n: number): number => {
    while (da < n) {
      if (p >= ein.length) kaputt();
      puffer |= ein[p++] << da;
      da += 8;
    }
    const wert = puffer & ((1 << n) - 1);
    puffer >>>= n;
    da -= n;
    return wert;
  };
  const lesen = (b: ReturnType<typeof baum>): number => {
    let code = 0;
    let erste = 0;
    let stelle = 0;
    for (let l = 1; l < 16; l++) {
      code |= bits(1);
      const n = b.zahl[l];
      if (code - erste < n) return b.zeichen[stelle + code - erste];
      stelle += n;
      erste = (erste + n) << 1;
      code <<= 1;
    }
    return kaputt();
  };
  for (let letzter = 0; !letzter;) {
    letzter = bits(1);
    const art = bits(2);
    if (art === 0) {
      puffer = 0;
      da = 0;
      const n = ein[p] | (ein[p + 1] << 8);
      p += 4;
      if (p + n > ein.length || o + n > groesse) kaputt();
      aus.set(ein.subarray(p, p + n), o);
      p += n;
      o += n;
      continue;
    }
    let zeichen: ReturnType<typeof baum>;
    let weiten: ReturnType<typeof baum>;
    if (art === 1) {
      const l = new Uint8Array(288).fill(8, 0, 144).fill(9, 144, 256).fill(7, 256, 280).fill(8, 280);
      zeichen = baum(l);
      weiten = baum(new Uint8Array(30).fill(5));
    } else if (art === 2) {
      const n = bits(5) + 257;
      const w = bits(5) + 1;
      const c = bits(4) + 4;
      const kurz = new Uint8Array(19);
      for (let i = 0; i < c; i++) kurz[REIHENFOLGE[i]] = bits(3);
      const kb = baum(kurz);
      const l = new Uint8Array(n + w);
      for (let i = 0; i < n + w;) {
        const z = lesen(kb);
        if (z < 16) l[i++] = z;
        else {
          if (z === 16 && i === 0) kaputt();
          const wert = z === 16 ? l[i - 1] : 0;
          const mal = z === 16 ? 3 + bits(2) : z === 17 ? 3 + bits(3) : 11 + bits(7);
          if (i + mal > n + w) kaputt();
          l.fill(wert, i, (i += mal));
        }
      }
      zeichen = baum(l.subarray(0, n));
      weiten = baum(l.subarray(n));
    } else return kaputt();
    for (;;) {
      const z = lesen(zeichen);
      if (z === 256) break;
      if (z < 256) {
        if (o >= groesse) kaputt();
        aus[o++] = z;
        continue;
      }
      if (z > 285) kaputt();
      const n = LAENGE[z - 257] + bits(LAENGE_BITS[z - 257]);
      const w = lesen(weiten);
      if (w > 29) kaputt();
      const weit = WEITE[w] + bits(w < 2 ? 0 : (w >> 1) - 1);
      if (weit > o || o + n > groesse) kaputt();
      for (let i = 0; i < n; i++, o++) aus[o] = aus[o - weit];
    }
  }
  if (o !== groesse) kaputt();
  return aus;
}

/** Alle Dateien eines ZIP (Word-Datei), jede gegen ihre Prüfsumme geprüft; wirft bei einem beschädigten oder verschlüsselten Paket. */
export function zipLesen(bytes: Uint8Array): Record<string, Uint8Array> {
  const sicht = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let ende = bytes.length - 22;
  while (ende >= 0 && sicht.getUint32(ende, true) !== 0x06054b50) ende--;
  if (ende < 0) kaputt();
  const dateien: Record<string, Uint8Array> = {};
  let p = sicht.getUint32(ende + 16, true);
  for (let i = sicht.getUint16(ende + 10, true); i > 0; i--) {
    if (sicht.getUint32(p, true) !== 0x02014b50 || sicht.getUint16(p + 8, true) & 1) kaputt();
    const art = sicht.getUint16(p + 10, true);
    const gepackt = sicht.getUint32(p + 20, true);
    const groesse = sicht.getUint32(p + 24, true);
    const nameLaenge = sicht.getUint16(p + 28, true);
    const kopf = sicht.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLaenge));
    const ab = kopf + 30 + sicht.getUint16(kopf + 26, true) + sicht.getUint16(kopf + 28, true);
    const roh = bytes.subarray(ab, ab + gepackt);
    if (roh.length !== gepackt || (art !== 0 && art !== 8) || groesse > 500_000_000) kaputt();
    const inhalt = art === 8 ? entpacken(roh, groesse) : roh.slice();
    if (crc32(inhalt) !== sicht.getUint32(p + 16, true)) kaputt();
    if (!name.endsWith('/')) dateien[name] = inhalt;
    p += 46 + nameLaenge + sicht.getUint16(p + 30, true) + sicht.getUint16(p + 32, true);
  }
  return dateien;
}
