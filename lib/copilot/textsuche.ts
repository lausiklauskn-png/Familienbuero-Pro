// Familienbüro Pro: Co-Pilot · Zählen und Suchen im gelesenen Dokument. Reine Rechnung auf dem Gerät: kein Netz, kein DOM,
// kein Editor (Probe test/unit/copilot-textsuche.test.ts). Die KI zählt nie selbst – sie bekommt die Zahl von hier.
import type { Schnitt } from '../kikern/lauf';
import type { SuchArt } from '../kikern/werkzeuge';

/** Ein Stück des Dokuments mit seinem Ort: „Absatz 3“, „B7“ oder „Folie 2“. */
export type Teil = { ort: string; text: string };
export type Treffer = { start: number; laenge: number; wort: string };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
const ZEICHEN = '[\\p{L}\\p{N}]';

/** Das Muster zu einem Suchwort. Groß und klein zählen gleich: „alle Wörter mit M“ meint auch „mit“ und „muss“.
 *  wort = nur das ganze Wort · wortanfang = jedes Wort, das so beginnt · text = jede Stelle, auch mitten im Wort. */
export function muster(suche: string, art: SuchArt): RegExp {
  const kern = esc(suche.trim());
  if (!kern) throw new Error('Das Suchwort ist leer.');
  if (art === 'wort') return new RegExp(`(?<!${ZEICHEN})${kern}(?!${ZEICHEN})`, 'giu');
  if (art === 'wortanfang') return new RegExp(`(?<!${ZEICHEN})${kern}${ZEICHEN}*`, 'giu');
  return new RegExp(kern, 'giu');
}

/** Alle Fundstellen in einem Text, von vorn nach hinten, ohne Überschneidung. */
export function treffer(text: string, suche: string, art: SuchArt): Treffer[] {
  const re = muster(suche, art),
    liste: Treffer[] = [];
  for (const m of text.matchAll(re)) {
    if (!m[0]) continue;
    liste.push({ start: m.index, laenge: m[0].length, wort: m[0] });
  }
  return liste;
}

/** Trifft die Suche nur den Anfang einer Nummer („DE89“ von einer IBAN), zählt als Schreibweise die ganze Nummer: ein Stück davon
 *  erkennt die Maske nicht. */
export function ganzeAngabe(text: string, start: number, laenge: number): string {
  let von = start,
    bis = start + laenge;
  if (!/\d/.test(text.slice(von, bis))) return text.slice(von, bis);
  for (let m; (m = /^[ \u00a0./-]?(?=[\dA-Z]*\d)[\dA-Z]+(?!\p{L})/u.exec(text.slice(bis, bis + 40)));)
    bis += m[0].length;
  for (let m; (m = /(?<![\p{L}\p{N}])[\dA-Z]*\d[\dA-Z]*[ \u00a0./-]?$/u.exec(text.slice(0, von).slice(-40)));)
    von -= m[0].length;
  return text.slice(von, bis);
}

export type Zaehlung = { gesamt: number; teile: number; woerter: Array<{ wort: string; zahl: number }> };
/** Zählt über alle Teile. `woerter` nennt, welche Schreibweisen gefunden wurden (häufigste zuerst). */
export function zaehlen(teile: Teil[], suche: string, art: SuchArt): Zaehlung {
  const je = new Map<string, { wort: string; zahl: number }>();
  let gesamt = 0,
    mit = 0;
  for (const t of teile) {
    const funde = treffer(t.text, suche, art);
    if (funde.length) mit++;
    gesamt += funde.length;
    for (const f of funde) {
      const wort = ganzeAngabe(t.text, f.start, f.laenge),
        k = wort.toLocaleLowerCase('de');
      const e = je.get(k);
      if (e) e.zahl++;
      else je.set(k, { wort, zahl: 1 });
    }
  }
  const woerter = [...je.values()].sort((a, b) => b.zahl - a.zahl || a.wort.localeCompare(b.wort, 'de'));
  return { gesamt, teile: mit, woerter };
}

const ART_NAME: Record<SuchArt, string> = {
  wort: 'als ganzes Wort',
  wortanfang: 'als Wortanfang',
  text: 'als Textstelle',
};
export const WOERTER_ZEIGEN = 20;
/** Das Ergebnis des Zählens als Text für die KI (geht durch Schleuse und Maske wie jedes Stück). */
export function zaehlungText(z: Zaehlung, suche: string, art: SuchArt): string {
  const kopf = `„${suche}“ ${ART_NAME[art]}: ${z.gesamt} ${z.gesamt === 1 ? 'Stelle' : 'Stellen'}`;
  if (!z.gesamt) return `${kopf}.`;
  const zeilen = [`${kopf} an ${z.teile} ${z.teile === 1 ? 'Ort' : 'Orten'}.`];
  if (z.woerter.length > 1 || z.woerter[0]?.wort.toLocaleLowerCase('de') !== suche.trim().toLocaleLowerCase('de')) {
    zeilen.push(
      `Gefunden: ${z.woerter
        .slice(0, WOERTER_ZEIGEN)
        .map((w) => `${w.wort} (${w.zahl})`)
        .join(
          ', ',
        )}${z.woerter.length > WOERTER_ZEIGEN ? ` und ${z.woerter.length - WOERTER_ZEIGEN} weitere Schreibweisen` : ''}`,
    );
  }
  return zeilen.join('\n');
}

export type Fundstelle = { ort: string; ausschnitt: string; schnitt?: Schnitt };
export const FUNDSTELLEN_MAX = 12,
  /** Umgebung je Seite, wenn die Zeile sehr lang ist. Davon fallen nach dem Verdecken 400 Zeichen Rand wieder weg (`nachSchnitt`). */
  UMGEBUNG = 650,
  ZEILE_GANZ = 650;
/** Wo der Ausschnitt um eine Fundstelle beginnt und endet. Liegt der Anfang der Zeile nah genug, beginnt er dort (und nie
 *  mitten in ihr): Regeln der Maske greifen am Zeilenanfang („An Mara Testfeld, …“ – Fund 2/3 der Familienakte). Ein
 *  Ausschnitt, der „… Mara Testfeld“ begänne, nähme der Regel ihr „An“. */
export function ausschnittGrenzen(text: string, start: number, laenge: number): { von: number; bis: number } {
  const zeileAnfang = text.lastIndexOf('\n', start - 1) + 1;
  const zeileEnde = (() => {
    const e = text.indexOf('\n', start + laenge);
    return e < 0 ? text.length : e;
  })();
  const von = start - zeileAnfang <= ZEILE_GANZ ? zeileAnfang : Math.max(zeileAnfang, start - UMGEBUNG);
  const bis = zeileEnde - (start + laenge) <= ZEILE_GANZ ? zeileEnde : Math.min(zeileEnde, start + laenge + UMGEBUNG);
  return { von, bis };
}
/** Die ersten Fundstellen mit etwas Umgebung. Der Ausschnitt behält seine Zeilen (die Maske liest am Zeilenanfang). */
export function fundstellen(
  teile: Teil[],
  suche: string,
  art: SuchArt,
  max = FUNDSTELLEN_MAX,
): { stellen: Fundstelle[]; gesamt: number } {
  const stellen: Fundstelle[] = [];
  let gesamt = 0;
  for (const t of teile) {
    for (const f of treffer(t.text, suche, art)) {
      gesamt++;
      if (stellen.length >= max) continue;
      const { von, bis } = ausschnittGrenzen(t.text, f.start, f.laenge);
      const schnitt = {
        vorne: von > 0 && t.text[von - 1] !== '\n',
        hinten: bis < t.text.length && t.text[bis] !== '\n',
      };
      const roh = t.text.slice(von, bis);
      stellen.push(
        schnitt.vorne || schnitt.hinten
          ? { ort: t.ort, ausschnitt: roh, schnitt }
          : { ort: t.ort, ausschnitt: roh.trim() },
      );
    }
  }
  return { stellen, gesamt };
}

/** Kürzt eine Liste von Teilen auf höchstens `max` Zeichen, immer an einer Teil-Grenze. Nichts wird still abgeschnitten:
 *  `fehlen` sagt, wie viele Teile nicht mehr dabei sind. */
export function kuerzen(teile: Teil[], max: number): { teile: Teil[]; fehlen: number } {
  const aus: Teil[] = [];
  let zeichen = 0;
  for (const t of teile) {
    const n = t.ort.length + t.text.length + 3;
    if (aus.length && zeichen + n > max) break;
    aus.push(t);
    zeichen += n;
  }
  return { teile: aus, fehlen: teile.length - aus.length };
}

/** Teile als Text: der Ort auf einer eigenen Zeile, darunter der Text mit seinen Zeilen. Nie „Ort: Text“ in einer Zeile –
 *  sonst stünde vor „An Mara Testfeld“ der Ort, und die Regel der Maske für die Empfängerzeile griffe nicht. */
export const teileText = (teile: Teil[]) => teile.map((t) => `[${t.ort}]\n${t.text}`).join('\n');
