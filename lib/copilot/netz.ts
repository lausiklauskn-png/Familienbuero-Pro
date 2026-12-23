// Familienbüro Pro: Co-Pilot · das Netz unter der Maske (Vorschlag HS-WPP, 23.12.2026, Bauweise wie BookLedgerPro).
// Das ganze Tor der veröffentlichten Fassung 0.1.18 läuft eingefroren mit (familienbuero/maske-netz/0.1.18/), mit genau den Eingaben, die
// es dort bekommen hätte: Profil und alte Regeln, eigenes Gedächtnis je Gespräch, nichts aus den neuen Funden. Was es verdeckt, bleibt
// verdeckt; was es sperrt, bleibt gesperrt (tor-dicht.ts bildet die Vereinigung). Fällt es aus, geht nichts hinaus.
import { angabenAusTabelle, angabenAusText } from '../../familienbuero/maske-netz/0.1.18/tabellen-angaben';
import { dichtesTor as torVon0118 } from '../../familienbuero/maske-netz/0.1.18/tor-dicht';
import type { Pseudonymisierer } from '../../familienbuero/maske/lib/ki-auftrag.ts';
import type { MaskeProfil } from '../../familienbuero/maske/lib/maske.ts';
import type { Tor } from '../kikern/lauf';
import type { Teil } from './textsuche';

/** Die Platzhalter des Netzes. Lebt so lange wie das Gespräch, geht nie hinaus und wird nie angezeigt. */
export type Gedaechtnis = { map: Record<string, string> };
export const neuesGedaechtnis = (): Gedaechtnis => ({ map: {} });

export type Netz = (text: string) => { text: string; map: Record<string, string>; leck: string | null };

export function netzBauen(
  p: Pseudonymisierer,
  profil: MaskeProfil,
  frei: string[],
  gedaechtnis: Gedaechtnis = neuesGedaechtnis(),
): Netz {
  const tor: Tor = torVon0118(p, profil, frei);
  return (text) => {
    const r = tor.verdecken(text, gedaechtnis.map);
    if (r.leck) return { text: '', map: {}, leck: r.leck };
    gedaechtnis.map = r.map;
    return { text: r.text, map: r.map, leck: null };
  };
}
/** Was 0.1.18 aus den Tabellen des offenen Dokuments gelernt hat. */
export const netzAngaben = (teile: Teil[], ganz: string): string[] => [
  ...angabenAusTabelle(teile),
  ...angabenAusText(ganz),
];
