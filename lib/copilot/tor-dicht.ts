// Familienbüro Pro: Co-Pilot · das Tor der Familienakte, auf jedem Weg dicht (Fund in Workflow PDF Pro, 22.12.2026).
// Die Maske (mit Pin, hier nie geändert) lässt einen Text ganz unverdeckt stehen, wenn sie ihn für schon verdeckt hält: Kopfzeile
// ⟦PSEUDONYMISIERT …⟧ oder drei Platzhalter ⟦WORT-n⟧. Beides kann in einem fremden Dokument oder in einer Frage stehen. Vor
// der Maske ist hier jeder Text Klartext, eigene Platzhalter kommen darin nicht vor – darum werden alle ⟦…⟧ zu ‹…›.
import { claudeTor } from '../../familienbuero/maske/lib/claude-tor.ts';
import { istPseudonymisiert, type MaskeProfil } from '../../familienbuero/maske/lib/maske.ts';
import type { Pseudonymisierer } from '../../familienbuero/maske/lib/ki-auftrag.ts';
import type { Tor } from '../kikern/lauf';

export const entschaerfen = (text: string) => text.replace(/⟦/g, '‹').replace(/⟧/g, '›');
/** Auf dem Gerät stehen fremde Platzhalter wieder so da wie im Dokument (sonst änderte ein Vorschlag ihre Klammern). */
const zurueckKlammern = (text: string) => text.replace(/‹([A-Z][A-Z0-9_]*-\d+|PSEUDONYMISIERT[^‹›\n]*)›/g, '⟦$1⟧');

export function dicht(tor: Tor, vorher: (text: string) => string = entschaerfen): Tor {
  return {
    ...tor,
    verdecken(text, map) {
      const t = vorher(text);
      // Zweite Sicherung: was die Maske auch dann noch für „schon verdeckt“ hält, geht nicht hinaus.
      if (istPseudonymisiert(t)) return { text: '', map, leck: 'Ein Teil des Textes' };
      return tor.verdecken(t, map);
    },
    zurueck(text, map) {
      const r = tor.zurueck(text, map);
      return { ...r, text: zurueckKlammern(r.text) };
    },
  };
}

export const dichtesTor = (p: Pseudonymisierer, profil: MaskeProfil, frei: string[]): Tor =>
  dicht(claudeTor(p, profil, frei));
