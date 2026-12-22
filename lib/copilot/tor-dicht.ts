// Familienbüro Pro: Co-Pilot · das Tor der Familienakte, auf jedem Weg dicht (Fund in Workflow PDF Pro, 22.12.2026).
// Die Maske (mit Pin, hier nie geändert) lässt einen Text ganz unverdeckt stehen, wenn sie ihn für schon verdeckt hält: Kopfzeile
// ⟦PSEUDONYMISIERT …⟧ oder drei Platzhalter ⟦WORT-n⟧. Beides kann in einem fremden Dokument oder in einer Frage stehen. Vor
// der Maske ist hier jeder Text Klartext, eigene Platzhalter kommen darin nicht vor – darum werden alle ⟦…⟧ zu ‹…›.
// Dazu die Vorbereitung aus Workflow PDF Pro (dreifach abgenommen, byte-gleich unter familienbuero/wpp-maske/): unsichtbare Trenner und
// besondere Leerzeichen, Namen in Dateinamen und zusammengeschrieben, Versicherten- und Kartennummern, eigene Nummern anders gegliedert.
import { claudeTor } from '../../familienbuero/maske/lib/claude-tor.ts';
import { istPseudonymisiert, type MaskeProfil } from '../../familienbuero/maske/lib/maske.ts';
import type { Pseudonymisierer } from '../../familienbuero/maske/lib/ki-auftrag.ts';
import {
  dateiNamen,
  ebnen,
  geklebteNamen,
  nummernFinden,
  werteVerdecken,
} from '../../familienbuero/wpp-maske/pro-copilot-vorbereiten.mjs';
import type { Tor } from '../kikern/lauf';

/** Alle Bindestriche und Minuszeichen gleich schreiben (Gedankenstrich nur zwischen Ziffern): sonst erkennt die Maske „DE89‑3704‑…“,
 *  „0151–234567“ oder „Muster‑Testfeld“ nicht. Dazu `ebnen` aus Workflow PDF Pro. */
export const glaetten = (text: string) =>
  ebnen(text)
    .replace(/[\u2010\u2011\u2012\u2212\ufe63\uff0d]/g, '-')
    .replace(/(?<=\d)\u2013(?=\d)/g, '-');
export const entschaerfen = (text: string) => glaetten(text).replace(/⟦/g, '‹').replace(/⟧/g, '›');
/** Auf dem Gerät stehen fremde Platzhalter wieder so da wie im Dokument (sonst änderte ein Vorschlag ihre Klammern). */
const zurueckKlammern = (text: string) => text.replace(/‹([A-Z][A-Z0-9_]*-\d+|PSEUDONYMISIERT[^‹›\n]*)›/g, '⟦$1⟧');

/** Ersetzt, was die gepinnte Maske nicht erkennt, schon vorher durch Platzhalter. Im Text stehen dafür nur Zeichen ⟦m1⟧: an drei
 *  fertigen Platzhaltern hielte die Maske ihn für „schon verdeckt“. */
function vorbereiten(text: string, map0: Record<string, string>, personen: string[]) {
  const map = { ...map0 },
    eigene: string[] = [];
  const merke = (wert: string, art: string) => {
    let token = Object.keys(map).find((k) => k.startsWith(`⟦${art}-`) && map[k] === wert);
    for (let n = 1; !token; n++) if (!(`⟦${art}-${n}⟧` in map)) map[(token = `⟦${art}-${n}⟧`)] = wert;
    eigene.push(token);
    return `⟦m${eigene.length}⟧`;
  };
  // Eigene Nummern (Telefon, Geburtstag …) in anderer Schreibweise; genau so geschrieben verdeckt sie die Maske selbst (⟦ICH-1⟧).
  const nummern = personen.filter((p) => (p.match(/\d/g) || []).length >= 4),
    genau = new Set(nummern.map(glaetten));
  let t = werteVerdecken(
    text,
    nummern.map((wert) => ({ wert, art: 'ANGABE' })),
    (m, art) => (genau.has(m) ? m : merke(m, art)),
  );
  t = dateiNamen(nummernFinden(t, merke), merke);
  // Zusammengeschrieben gesucht wird nur neben den frei stehenden ganzen Namen: sonst nähme „Muster-Testfeld“ der Maske den Nachnamen aus
  // „Mara Muster-Testfeld“ weg, und der Vorname bliebe lesbar.
  const namen = personen.filter((p) => !/\d/.test(p)).map(glaetten);
  const geklebt = (x: string) => geklebteNamen(x, namen, (m) => merke(m, 'PERSON'));
  if (namen.length) {
    const ganz = [...namen]
      .sort((a, b) => b.length - a.length)
      .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
    const re = new RegExp(`((?<![\\p{L}\\p{N}_-])(?:${ganz.join('|')})(?![\\p{L}\\p{N}_-]|\\.\\p{L}))`, 'gu');
    t = t
      .split(re)
      .map((x, k) => (k % 2 ? x : geklebt(x)))
      .join('');
  }
  const zurueck = (x: string, wie: (token: string) => string) =>
    x.replace(/⟦m(\d+)⟧/g, (m, n) => (eigene[Number(n) - 1] ? wie(eigene[Number(n) - 1]) : m));
  return { text: t, map, zurueck };
}

export function dicht(tor: Tor, vorher: (text: string) => string = entschaerfen, personen: string[] = []): Tor {
  return {
    ...tor,
    verdecken(text, map) {
      const t = vorher(text);
      // Zweite Sicherung: was die Maske auch dann noch für „schon verdeckt“ hält, geht nicht hinaus.
      if (istPseudonymisiert(t)) return { text: '', map, leck: 'Ein Teil des Textes' };
      const vor = vorbereiten(t, map, personen);
      const r = tor.verdecken(vor.text, vor.map);
      // Ein Wert der Maske kann ein eigenes Zeichen enthalten („Straße ⟦m1⟧“): auf dem Gerät steht dort wieder die Angabe.
      const werte = Object.fromEntries(
        Object.entries(r.map).map(([k, w]) => [k, vor.zurueck(w, (token) => vor.map[token] ?? token)]),
      );
      return { ...r, text: vor.zurueck(r.text, (token) => token), map: r.leck ? map : werte };
    },
    zurueck(text, map) {
      const r = tor.zurueck(text, map);
      return { ...r, text: zurueckKlammern(r.text) };
    },
  };
}

export const dichtesTor = (p: Pseudonymisierer, profil: MaskeProfil, frei: string[]): Tor =>
  dicht(
    claudeTor(p, profil, frei),
    entschaerfen,
    // Freigegebenes sucht auch die Vorbereitung nicht
    [...new Set([...profil.personen, ...(profil.feste || []).flatMap((x) => x.werte)])].filter(
      (n) => !frei.some((f) => glaetten(f).toLocaleLowerCase('de') === glaetten(n).toLocaleLowerCase('de')),
    ),
  );
