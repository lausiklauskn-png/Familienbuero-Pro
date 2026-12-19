import type { OcrErgebnis } from './ocr';
import { seiteOhneText, stueckeAusOcr } from './ocr';
import {
  bildKaesten,
  kastenFarben,
  schriftArt,
  weitenSetzen,
  zeilenAus,
  type Bild,
  type Seite,
  type Stueck,
} from './modell';

export interface LeseWahl {
  /** Jede Seite als Bild mitgeben, Text und Bilder darin übermalt (für den seitengetreuen Import). */
  bilder?: boolean;
  /** Fortschritt: Seite `n` von `von`. */
  fortschritt?: (n: number, von: number) => void;
  /**
   * Familienbüro Pro: Seiten ohne Textschicht (Scans) mit der Texterkennung lesen. Das Ergebnis geht als Stücke in
   * denselben Weg wie eine eingebaute Textschicht; der Scan bleibt als Seitenbild dahinter (die Schrift übermalt).
   */
  ocr?: {
    erkennen: (leinwand: HTMLCanvasElement) => Promise<OcrErgebnis>;
    /** Seite `n` von `von` wird gerade erkannt. */
    fortschritt?: (n: number, von: number) => void;
  };
}

/** Eine Seite für die Texterkennung zeichnen (ohne seitengetreuen Import gibt es sonst keine Leinwand). */
async function seiteZeichnen(
  seite: {
    getViewport: (o: { scale: number }) => { width: number; height: number };
    render: (o: object) => { promise: Promise<unknown> };
  },
  massstab: number,
): Promise<HTMLCanvasElement> {
  const gross = seite.getViewport({ scale: massstab });
  const leinwand = document.createElement('canvas');
  leinwand.width = Math.ceil(gross.width);
  leinwand.height = Math.ceil(gross.height);
  const flaeche = leinwand.getContext('2d', { willReadFrequently: true });
  if (flaeche) {
    flaeche.fillStyle = '#fff';
    flaeche.fillRect(0, 0, leinwand.width, leinwand.height);
    await seite.render({ canvas: leinwand, canvasContext: flaeche, viewport: gross }).promise;
  }
  return leinwand;
}

/** Erkennen und als Stücke anhängen; scheitert die Erkennung, bleibt die Seite ein Bild. */
async function erkennenDazu(
  wahl: NonNullable<LeseWahl['ocr']>,
  leinwand: HTMLCanvasElement,
  massstab: number,
  stuecke: Stueck[],
): Promise<boolean> {
  try {
    const neu = stueckeAusOcr(await wahl.erkennen(leinwand), massstab);
    stuecke.push(...neu);
    return true;
  } catch (fehler) {
    console.warn('Texterkennung', fehler);
    return false;
  }
}

/** Ein Stück mit seinem Kasten im Seitenbild. */
function kasten(s: Stueck, massstab: number, breite: number, hoehe: number): [number, number, number, number] | null {
  const x = Math.max(0, Math.floor((s.x - 0.5) * massstab));
  const y = Math.max(0, Math.floor((s.oben - s.groesse * 0.12) * massstab));
  const b = Math.min(breite - x, Math.ceil((s.breite + 1) * massstab));
  const h = Math.min(hoehe - y, Math.ceil(s.groesse * 1.3 * massstab));
  return b > 0 && h > 0 ? [x, y, b, h] : null;
}

/**
 * Jedes Textstück im Seitenbild: Schriftfarbe lesen, dann den Text in der Farbe seines
 * Untergrunds übermalen (weiße Schrift auf rotem Balken hinterlässt einen roten Balken).
 */
function textAusBild(flaeche: CanvasRenderingContext2D, stuecke: Stueck[], massstab: number): void {
  const { width, height } = flaeche.canvas;
  const flecken: [number, number, number, number, string][] = [];
  for (const s of stuecke) {
    if (s.text.trim() === '') continue;
    const k = kasten(s, massstab, width, height);
    if (!k) continue;
    const { papier, schrift } = kastenFarben(flaeche.getImageData(k[0], k[1], k[2], k[3]).data);
    if (schrift && schrift !== '000000') s.farbe = schrift;
    flecken.push([...k, `rgb(${papier[0]},${papier[1]},${papier[2]})`]);
  }
  // Erst alle Farben lesen, dann malen: Nachbarstücke überlappen sich.
  for (const [x, y, b, h, farbe] of flecken) {
    flaeche.fillStyle = farbe;
    flaeche.fillRect(x, y, b, h);
  }
}

/** Die Stelle eines Bildes im Hintergrund leeren, in der Farbe des Papiers darum. */
function bildAusBild(flaeche: CanvasRenderingContext2D, k: Bild, massstab: number): void {
  const { width, height } = flaeche.canvas;
  const x = Math.max(0, Math.floor(k.x * massstab - 1));
  const y = Math.max(0, Math.floor(k.oben * massstab - 1));
  const b = Math.min(width - x, Math.ceil(k.breite * massstab + 2));
  const h = Math.min(height - y, Math.ceil(k.hoehe * massstab + 2));
  if (b <= 0 || h <= 0) return;
  // Ein schmaler Streifen über dem Bild zeigt das Papier.
  const streifen = y >= 4 ? flaeche.getImageData(x, y - 4, b, 3).data : new Uint8ClampedArray([255, 255, 255, 255]);
  const { papier } = kastenFarben(streifen);
  flaeche.fillStyle = `rgb(${papier[0]},${papier[1]},${papier[2]})`;
  flaeche.fillRect(x, y, b, h);
}

/** Die Bilder der Seite ausschneiden (vor dem Übermalen) und ihre Stelle im Hintergrund leeren. */
async function bilderHolen(leinwand: HTMLCanvasElement, kaesten: Bild[], massstab: number): Promise<Bild[]> {
  const bilder: Bild[] = [];
  for (const k of kaesten) {
    const stueck = document.createElement('canvas');
    stueck.width = Math.max(1, Math.round(k.breite * massstab));
    stueck.height = Math.max(1, Math.round(k.hoehe * massstab));
    stueck
      .getContext('2d')
      ?.drawImage(
        leinwand,
        k.x * massstab,
        k.oben * massstab,
        stueck.width,
        stueck.height,
        0,
        0,
        stueck.width,
        stueck.height,
      );
    const daten = await alsJpeg(stueck);
    if (daten) bilder.push({ ...k, daten });
  }
  return bilder;
}

const alsJpeg = (leinwand: HTMLCanvasElement): Promise<Uint8Array<ArrayBuffer> | undefined> =>
  new Promise((resolve) => {
    leinwand.toBlob(
      (blob) => {
        if (!blob) resolve(undefined);
        else void blob.arrayBuffer().then((puffer) => resolve(new Uint8Array(puffer)));
      },
      'image/jpeg',
      0.82,
    );
  });

/** Familienbüro Pro: die Textstücke einer PDF mit ihrer Lage lesen (PDF.js im eigenen Worker). */
export async function pdfLesen(bytes: Uint8Array, wahl: LeseWahl = {}): Promise<Seite[]> {
  const pdfjs = await import('pdfjs-dist');
  const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  const port = new Worker(workerUrl, { type: 'module' });
  // PDF.js v5's generated declaration infers null for the documented Worker port.
  const worker = new pdfjs.PDFWorker({ port: port as never });
  const aufgabe = pdfjs.getDocument({
    data: bytes,
    worker,
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
    useWorkerFetch: false,
  });
  try {
    const pdf = await aufgabe.promise;
    const seiten: Seite[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      wahl.fortschritt?.(n, pdf.numPages);
      const seite = await pdf.getPage(n);
      const blick = seite.getViewport({ scale: 1 });
      const inhalt = await seite.getTextContent({ includeMarkedContent: false });
      const stuecke: Stueck[] = [];
      const schriften = new Map<Stueck, string>();
      for (const teil of inhalt.items) {
        if (!('str' in teil) || teil.str === '') continue;
        const [a, b, , , e, f] = teil.transform as number[];
        const groesse = Math.hypot(a, b) || teil.height || 11;
        const familie = (inhalt.styles[teil.fontName]?.fontFamily ?? '').toLowerCase();
        const stueck: Stueck = {
          text: teil.str,
          x: e,
          // PDF zählt von unten; die Grundlinie liegt rund 0,8 Schrifthöhen unter der Oberkante.
          oben: blick.height - f - groesse * 0.8,
          breite: teil.width,
          groesse,
          schrift: familie.includes('mono') ? 'mono' : familie.includes('sans') ? 'sans' : 'serif',
        };
        stuecke.push(stueck);
        schriften.set(stueck, teil.fontName);
      }
      const ohneText = seiteOhneText(stuecke);
      const ocr = ohneText ? wahl.ocr : undefined;
      let erkannt = false;
      if (ocr) ocr.fortschritt?.(n, pdf.numPages);
      let bild: Uint8Array<ArrayBuffer> | undefined;
      let bilder: Bild[] | undefined;
      if (wahl.bilder === true) {
        // Rund 150 dpi, bei vielen Seiten und großen Blättern weniger.
        const massstab = Math.min(pdf.numPages > 20 ? 1.5 : 2, Math.sqrt(4_500_000 / (blick.width * blick.height)));
        const gross = seite.getViewport({ scale: massstab });
        const leinwand = document.createElement('canvas');
        leinwand.width = Math.ceil(gross.width);
        leinwand.height = Math.ceil(gross.height);
        const flaeche = leinwand.getContext('2d', { willReadFrequently: true });
        if (flaeche) {
          flaeche.fillStyle = '#fff';
          flaeche.fillRect(0, 0, leinwand.width, leinwand.height);
          await seite.render({ canvas: leinwand, canvasContext: flaeche, viewport: gross }).promise;
          // Scan: auf der frisch gezeichneten Seite lesen, bevor etwas übermalt wird.
          if (ocr) erkannt = await erkennenDazu(ocr, leinwand, massstab, stuecke);
          // Nach dem Zeichnen kennt die Seite ihre Schriften beim Namen: Schnitt und Art.
          for (const [stueck, name] of schriften) {
            try {
              const schrift = seite.commonObjs.get(name) as { name?: string } | undefined;
              if (schrift?.name) Object.assign(stueck, schriftArt(schrift.name));
            } catch {
              // Schrift nicht geladen: die allgemeine Angabe bleibt.
            }
          }
          const liste = await seite.getOperatorList();
          const OPS = pdfjs.OPS;
          const kaesten = bildKaesten(
            liste.fnArray,
            liste.argsArray,
            {
              save: OPS.save,
              restore: OPS.restore,
              transform: OPS.transform,
              formAnfang: OPS.paintFormXObjectBegin,
              formEnde: OPS.paintFormXObjectEnd,
              bilder: [OPS.paintImageXObject, OPS.paintInlineImageXObject],
            },
            { breite: blick.width, hoehe: blick.height },
          );
          // Eine erkannte Scan-Seite ist als Ganzes ein Bild: es bleibt Hintergrund (sonst läge der Scan als
          // bewegliches Bild über dem erkannten Text), nur die Schrift darin wird übermalt.
          bilder = erkannt ? [] : await bilderHolen(leinwand, kaesten, massstab);
          for (const k of bilder) bildAusBild(flaeche, k, massstab);
          textAusBild(flaeche, stuecke, massstab);
          bild = await alsJpeg(leinwand);
        }
        leinwand.width = 0;
        leinwand.height = 0;
      } else if (ocr) {
        // Fließtext: keine Seitenbilder, nur für die Erkennung zeichnen (rund 144 dpi).
        const leinwand = await seiteZeichnen(seite as never, 2);
        erkannt = await erkennenDazu(ocr, leinwand, 2, stuecke);
        leinwand.width = 0;
        leinwand.height = 0;
      }
      const zeilen = zeilenAus(stuecke);
      if (wahl.bilder === true) weitenSetzen(zeilen);
      seiten.push({
        breite: blick.width,
        hoehe: blick.height,
        zeilen,
        bild,
        bilder,
        ...(ohneText ? { ohneText: true, erkannt } : {}),
      });
      seite.cleanup();
    }
    return seiten;
  } finally {
    void aufgabe.destroy().catch(() => undefined);
    port.terminate();
  }
}
