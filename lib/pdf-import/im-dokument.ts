/**
 * Familienbüro Pro: gescannte Seiten in einem schon importierten Dokument nachträglich lesen (Klaus, 22.12.2026: „dann direkt aus
 * dem Dokument heraus den Scan starten“) – ohne das Original und ohne neuen Import.
 *
 * Quelle ist das Seitenbild, das der seitengetreue Import hinter jede Seite legt („Seite1“, „Seite2“ …). Name und Lage
 * übersteht das Speichern im Editor. Geändert werden nur die ungelesenen Seiten: ihr Bild (die Schrift darin übermalt) und die
 * neuen Textrahmen. Alles andere im Dokument bleibt, wie es ist, auch was seit dem Import getippt wurde.
 */
import { rahmenAbsaetze } from './docx';
import type { Seite } from './modell';
import { OCR_LEER } from './ocr';
import { zipLesen, zipSpeichern } from './zip';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const BEZUG_BILD = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
const EMU = 12700;

interface Fundstelle {
  absatz: Element;
  /** Das Seitenbild: das Kind seines Laufs, das die Zeichnung (und ihre Ersatzdarstellung) enthält. */
  zeichnung: Element;
  bezug: string;
  breite: number;
  hoehe: number;
  /** Der Absatz ist schon ein Textrahmen (gelesene Seite, oder ein Scan mit etwas echtem Text). */
  rahmen: boolean;
}

const alle = (e: Element | Document, ns: string, name: string): Element[] => [...e.getElementsByTagNameNS(ns, name)];
const textVon = (e: Element): string =>
  alle(e, W, 't')
    .map((t) => t.textContent ?? '')
    .join('');

/** Die Seiten, deren Text noch nicht gelesen ist. */
function ungelesen(koerper: Element): Fundstelle[] {
  const seiten: (Fundstelle & { zeichen: number })[] = [];
  for (const kind of koerper.children) {
    const anker = alle(kind, WP, 'anchor').find((a) => {
      const name = alle(a, WP, 'docPr')[0]?.getAttribute('name') ?? '';
      return /^(?:1|true)$/.test(a.getAttribute('behindDoc') ?? '') && /^Seite\d+$/.test(name);
    });
    if (anker) {
      let zeichnung = anker;
      while (zeichnung.parentElement && zeichnung.parentElement.localName !== 'r') zeichnung = zeichnung.parentElement;
      const mass = alle(anker, WP, 'extent')[0];
      const bezug = alle(anker, A, 'blip')[0]?.getAttributeNS(R, 'embed');
      if (zeichnung.parentElement && mass && bezug)
        seiten.push({
          absatz: kind,
          zeichnung,
          bezug,
          breite: Number(mass.getAttribute('cx')) / EMU,
          hoehe: Number(mass.getAttribute('cy')) / EMU,
          rahmen: alle(kind, W, 'framePr').length > 0,
          zeichen: 0,
        });
    }
    const letzte = seiten.at(-1);
    if (letzte) letzte.zeichen += textVon(kind).trim().length;
  }
  // Ohne Rahmen am Bild wurde nie etwas gelesen, auch wenn jemand dort etwas dazugeschrieben hat.
  return seiten.filter((s) => s.breite > 0 && s.hoehe > 0 && (!s.rahmen || s.zeichen < OCR_LEER));
}

const lesen = (bytes: Uint8Array): Document =>
  new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'application/xml');

const TEXT = 'word/document.xml';
const BEZUEGE = 'word/_rels/document.xml.rels';

/** Hat diese Word-Datei Seiten aus einem Scan, die noch nicht gelesen sind? */
export function hatUngelesene(docx: Uint8Array): boolean {
  try {
    const text = zipLesen(docx)[TEXT];
    const koerper = text && alle(lesen(text), W, 'body')[0];
    return !!koerper && ungelesen(koerper).length > 0;
  } catch {
    return false; // geschützt oder kein ZIP: nichts, was hier gelesen werden könnte
  }
}

/** Folien mit einem Bild als Hintergrund und ohne ein Wort: ein Scan, den niemand gelesen hat. */
export function folienOhneText(pptx: Uint8Array): boolean {
  try {
    return Object.entries(zipLesen(pptx)).some(([name, inhalt]) => {
      if (!/^ppt\/slides\/slide\d+\.xml$/.test(name)) return false;
      const folie = lesen(inhalt);
      const grund = folie.getElementsByTagNameNS('*', 'bg')[0];
      return !!grund && alle(grund, A, 'blip').length > 0 && !alle(folie, A, 't').some((t) => t.textContent?.trim());
    });
  } catch {
    return false;
  }
}

export interface NachgelesenesDokument {
  /** Seiten mit Seitenbild, die noch keinen Text hatten. */
  offen: number;
  /** Davon jetzt mit Text. */
  gelesen: number;
  /** Seiten, bei denen das Bild fehlte oder die Erkennung scheiterte. */
  gescheitert: number;
  /** Das ergänzte Dokument; fehlt, wenn nichts dazukam. */
  bytes?: Uint8Array<ArrayBuffer>;
}

/**
 * `seiteLesen` bekommt das Seitenbild und die Größe der Seite in Punkt und liefert die gelesene Seite (`zeilen` und das Bild mit übermalter
 * Schrift), `null`, wenn die Erkennung scheiterte.
 */
export async function dokumentNachlesen(
  docx: Uint8Array,
  seiteLesen: (bild: Uint8Array, breite: number, hoehe: number) => Promise<Seite | null>,
  fortschritt?: (n: number, von: number) => void,
): Promise<NachgelesenesDokument> {
  const nichts: NachgelesenesDokument = { offen: 0, gelesen: 0, gescheitert: 0 };
  const dateien = zipLesen(docx);
  if (!dateien[TEXT] || !dateien[BEZUEGE] || !dateien['[Content_Types].xml']) return nichts;
  const xml = lesen(dateien[TEXT]);
  const bezuege = lesen(dateien[BEZUEGE]);
  const koerper = alle(xml, W, 'body')[0];
  if (!koerper) return nichts;
  const seiten = ungelesen(koerper);
  const ergebnis: NachgelesenesDokument = { ...nichts, offen: seiten.length };
  const zielVon = (id: string): string | undefined => {
    const b = [...bezuege.documentElement.children].find((e) => e.getAttribute('Id') === id);
    const ziel = b?.getAttribute('TargetMode') === 'External' ? null : b?.getAttribute('Target');
    return ziel ? (ziel.startsWith('/') ? ziel.slice(1) : `word/${ziel}`) : undefined;
  };
  for (const [i, s] of seiten.entries()) {
    fortschritt?.(i + 1, seiten.length);
    const bild = dateien[zielVon(s.bezug) ?? ''];
    const seite = bild ? await seiteLesen(bild, s.breite, s.hoehe).catch(() => null) : null;
    if (!seite?.bild) {
      ergebnis.gescheitert++;
      continue;
    }
    if (!seite.zeilen.length) continue; // leeres Blatt oder Foto: nichts zu lesen, alles bleibt
    // Ein neues Bild daneben, nicht überschreiben: dasselbe Bild kann anderswo noch einmal stehen.
    let n = 1;
    while (dateien[`word/media/gelesen${n}.jpg`]) n++;
    dateien[`word/media/gelesen${n}.jpg`] = seite.bild;
    const id = `rIdGelesen${n}`;
    const bezug = bezuege.createElementNS(bezuege.documentElement.namespaceURI, 'Relationship');
    bezug.setAttribute('Id', id);
    bezug.setAttribute('Type', BEZUG_BILD);
    bezug.setAttribute('Target', `media/gelesen${n}.jpg`);
    bezuege.documentElement.appendChild(bezug);
    for (const e of [s.zeichnung, ...s.zeichnung.querySelectorAll('*')])
      for (const [ns, name] of [
        [R, 'embed'],
        [R, 'id'],
      ])
        if (e.getAttributeNS(ns, name) === s.bezug) e.setAttributeNS(ns, `r:${name}`, id);

    const neu = [
      ...new DOMParser().parseFromString(`<x xmlns:w="${W}">${rahmenAbsaetze(seite)}</x>`, 'application/xml')
        .documentElement.children,
    ].map((e) => xml.importNode(e, true));
    if (s.rahmen) s.absatz.after(...neu);
    else {
      // Das Seitenbild hängt am ersten Textrahmen (siehe docx.ts): ein eigener Absatz am Seitenanfang wird verdrängt.
      // Nur das Bild zieht um: der Editor schreibt, was jemand an dieser Stelle tippt, in denselben Lauf.
      s.absatz.before(...neu);
      const lauf = xml.createElementNS(W, 'w:r');
      const schrift = alle(neu[0], W, 'r')[0]?.firstElementChild;
      if (schrift) lauf.append(schrift.cloneNode(true)); // sonst schriebe man am Zeilenanfang in der Grundschrift weiter
      lauf.append(s.zeichnung);
      neu[0].firstElementChild?.after(lauf);
      const nochWas = ['drawing', 'pict', 'sectPr', 'br', 'tab', 'object', 'fldChar'].some(
        (n) => alle(s.absatz, W, n).length,
      );
      if (!nochWas && !textVon(s.absatz).trim()) s.absatz.remove();
    }
    ergebnis.gelesen++;
  }
  if (!ergebnis.gelesen) return ergebnis;
  const arten = lesen(dateien['[Content_Types].xml']);
  if (![...arten.documentElement.children].some((e) => e.getAttribute('Extension')?.toLowerCase() === 'jpg')) {
    const art = arten.createElementNS(arten.documentElement.namespaceURI, 'Default');
    art.setAttribute('Extension', 'jpg');
    art.setAttribute('ContentType', 'image/jpeg');
    arten.documentElement.prepend(art);
  }
  const alsText = (d: Document): Uint8Array =>
    new TextEncoder().encode(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        new XMLSerializer().serializeToString(d.documentElement),
    );
  dateien['[Content_Types].xml'] = alsText(arten);
  dateien[TEXT] = alsText(xml);
  dateien[BEZUEGE] = alsText(bezuege);
  return { ...ergebnis, bytes: zipSpeichern(dateien) };
}
