// Familienbüro Pro: Co-Pilot · die EINE Stelle, an der die Maske der Familienakte eingesteckt wird.
// Die Maske kommt byte-gleich aus der Familienakte (Pin und Nachziehen-Werkzeug `bin/maske-nachziehen.mjs`), mit der App
// ausgeliefert: sie läuft ohne die Familienakte. Geholt wird sie erst von `main` der Familienakte (dort PR #279: enge Maske
// F1, Funde 1–4). Solange sie fehlt, gibt diese Datei `null` zurück – und die Brücke lässt dann nichts hinaus.
import type { MaskeTeile } from './bruecke';

/** Noch nicht eingebaut. */
export async function maskeLaden(): Promise<MaskeTeile | null> {
  return null;
}
