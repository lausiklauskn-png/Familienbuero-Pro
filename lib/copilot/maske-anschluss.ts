// Familienbüro Pro: Co-Pilot · die EINE Stelle, an der die Maske der Familienakte eingesteckt wird.
// Die Maske liegt byte-gleich unter familienbuero/maske/ (Pin familienbuero/maske.herkunft.json, nur über
// `node bin/maske-nachziehen.mjs`), wird mit der App ausgeliefert und läuft ohne die Familienakte. Hier steht nur der Anschluss:
// Modul 25 (Sage) laden, das Tor der Familienakte (`claudeTor`, umhüllt von tor-dicht.ts) bauen, Profile im Format der Familienakte, Gesundheitsprüfung.
// Lädt Modul 25 nicht, gibt es keine Maske – und die Brücke lässt dann nichts hinaus.
import modul25Adresse from '../../familienbuero/maske/native/25_pseudonym.js?url';
import { anweisungPruefer, type Pruefliste } from '../../familienbuero/maske/lib/claude-tor.ts';
import { isSensitiveHealthText } from '../../familienbuero/maske/lib/family-privacy.ts';
import type { Pseudonymisierer } from '../../familienbuero/maske/lib/ki-auftrag.ts';
import type { MaskeProfil } from '../../familienbuero/maske/lib/maske.ts';
import {
  eintragAnlegen,
  eintragEntfernen,
  maskeAusProfilen,
  neueProfile,
  platzhalter,
  profilAlsText,
  profilAusText,
  type MaskeProfile,
} from '../../familienbuero/maske/lib/maske-profil.ts';
import type { MaskeTeile, ProfilWerk } from './bruecke';
import { netzBauen } from './netz';
import { dichtesTor } from './tor-dicht';

/** Name dieser App in fremden Profilen (`APP_NAMEN` der Familienakte kennt ihn). */
export const SCHREIBER = 'familienbuero';

let geladen: Promise<Pseudonymisierer | null> | null = null;
function modul25(doc: Document = document): Promise<Pseudonymisierer | null> {
  const w = doc.defaultView as (Window & { SbkimPseudonym?: Pseudonymisierer }) | null;
  if (w?.SbkimPseudonym) return Promise.resolve(w.SbkimPseudonym);
  geladen ||= new Promise((ok) => {
    const s = doc.createElement('script');
    s.src = modul25Adresse;
    s.onload = () => ok(w?.SbkimPseudonym ?? null);
    s.onerror = () => {
      geladen = null;
      ok(null);
    };
    doc.head.appendChild(s);
  });
  return geladen;
}

/** Profile im Format der Familienakte (`familyprojekt-maske-profil`), ohne Akte: Einträge „selbst“, weitere Angaben als
 *  Schreibweisen (Antwort der Familienakte vom 01.12.2026, Frage 5). */
export const profilWerk: ProfilWerk<MaskeProfile> = {
  neu: () => neueProfile(SCHREIBER),
  ausText: profilAusText,
  alsText: profilAlsText,
  zeilen: (p) =>
    p.eintraege.map((e) => ({
      id: e.id,
      art: e.art,
      anzeige: e.anzeige,
      schreibweisen: e.schreibweisen,
      token: platzhalter(e),
    })),
  anlegen: (p, art, anzeige, schreibweisen) =>
    eintragAnlegen(p, art, anzeige, { schreibweisen: schreibweisen.slice(0, 50) }),
  entfernen: eintragEntfernen,
  maske: (p) => maskeAusProfilen(p, [], { personen: [], stellen: [] }),
};

/** Die Maske der Familienakte, oder null, wenn Modul 25 nicht lädt. */
export async function maskeLaden(doc: Document = document): Promise<MaskeTeile | null> {
  const p = await modul25(doc);
  if (!p) return null;
  return {
    tor: (profil, frei, netz) =>
      dichtesTor(
        p,
        profil as MaskeProfil,
        frei,
        netz && { profil: netz.profil as MaskeProfil, gedaechtnis: netz.gedaechtnis },
      ),
    netz: (profil, frei, gedaechtnis) => netzBauen(p, profil as MaskeProfil, frei, gedaechtnis),
    anweisung: (liste) => anweisungPruefer(liste as Pruefliste | null),
    gesundheit: (...texte) => isSensitiveHealthText(...texte),
    profil: profilWerk as ProfilWerk,
  };
}
