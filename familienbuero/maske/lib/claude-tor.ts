// Anschluss des Claude-Kerns an die Maske und die Prüfliste dieser Akte (Stufe K1).
// Dieselbe Maske wie im Pseudo-Fenster und in „Mit KI arbeiten“ (lib/ki-weg.ts): Namen, Anschriften, Nummern werden Platzhalter,
// Stellen der Akte bleiben lesbar; der Rückweg läuft über die Rückweg-Prüfung aus PseudoDoc. Kein Netzweg, kein DOM.
import { maskieren, zurueckfuehren, type MaskeProfil } from "./maske.ts";
import type { Pseudonymisierer } from "./ki-auftrag.ts";
import { firmenSchuetzen } from "./sortierkern/ki-sortieren.ts";
import { rueckwegPruefen } from "./pseudokern/rueckweg.ts";
/** Form der Maske, wie der Kern sie erwartet (gleich wie `Tor` in claudekern/lauf.ts). Steht hier selbst, damit eine andere App
 *  diese Datei mit Pin übernehmen kann, ohne den Kern der Familienakte mitzunehmen (Brief Familienbüro, 01.12.2026). */
export type Tor = {
  verdecken: (text: string, map: Record<string, string>) => { text: string; map: Record<string, string>; leck: string | null };
  zurueck: (text: string, map: Record<string, string>) => { text: string; offen: string[] };
  pruefen: (antwort: string, klar: string, map: Record<string, string>, gesendet: string) => string[];
};

const ohneMarke = (t: string) => t.replace(/^⟦PSEUDONYMISIERT[^⟧]*⟧\n?/, "");

const kern = (t: string) => t.toLocaleLowerCase("de").replace(/\s+/g, " ").trim();
/** „Darf Claude sehen“ (Klaus 01.12.2026): die freigegebenen Angaben und – bei Namen aus mehreren Wörtern – ihre einzelnen Wörter. */
export function freigabeSatz(frei: string[]): Set<string> {
  const satz = new Set<string>();
  for (const f of frei) { const k = kern(f); if (k.length < 2) continue; satz.add(k); if (/^[\p{L}' -]+$/u.test(k)) for (const w of k.split(" ")) if (w.length >= 3) satz.add(w); }
  return satz;
}
export const istFreigegeben = (wert: string, satz: Set<string>) => satz.has(kern(wert));

/** `frei`: Angaben, die die Person für „Direkt mit Claude“ freigegeben hat. Sie gehen lesbar hinaus; ihr Platzhalter bleibt in der
 *  Zuordnung, damit ältere Antworten weiter zurückgeführt werden. Alles andere verdeckt die Maske wie überall. */
export function claudeTor(p: Pseudonymisierer, profil: MaskeProfil, frei: string[] = []): Tor {
  const satz = freigabeSatz(frei);
  const firmen = [...new Set(profil.stellen)];
  const fs = firmenSchuetzen(firmen);
  const p2: MaskeProfil = { ...profil, nieVerdecken: [...(profil.nieVerdecken || []), ...firmen] };
  return {
    verdecken(text, map) {
      const r = maskieren(p, fs.schuetzen(text), p2, map);
      let t = fs.zurueck(ohneMarke(r.text));
      if (satz.size) for (const [tok, wert] of Object.entries(r.map)) if (typeof wert === "string" && istFreigegeben(wert, satz)) t = t.split(tok).join(wert);
      return { text: t, map: r.map, leck: r.leck };
    },
    zurueck(text, map) { const r = zurueckfuehren(p, text, map); return { text: ohneMarke(r.text), offen: r.offen }; },
    pruefen(antwort, klar, map, gesendet) {
      return rueckwegPruefen(antwort, klar, map, gesendet).filter((x) => x.stufe !== "ok" && x.kennung !== "PLATZHALTER-UEBRIG" && x.kennung !== "PLATZHALTER-FEHLT").map((x) => x.satz);
    },
  };
}

/** Kennungen der Prüfliste (pruefer-mail.js, byte-gleich im Klon von Workflow PDF), bei denen ein Text nicht an eine KI geht.
 *  Dieselbe Liste wie in Private Brain Pro (modules/ki-reinigung.js). */
export const SPERRT = ["KI-ANWEISUNG", "UNSICHTBARE-ZEICHEN", "VERSTECKTER-TEXT"];
export type Pruefliste = { pruefeMail: (roh: string) => { stellen?: Array<{ kennung: string }> } };

/** Text mit der Prüfliste prüfen. Ohne Liste oder bei einem Fehler: „UNGEPRUEFT“ – dann geht der Text nicht hinaus. */
export function anweisungPruefer(liste: Pruefliste | null | undefined): (text: string) => string[] {
  return (text) => {
    if (!liste || typeof liste.pruefeMail !== "function") return ["UNGEPRUEFT"];
    try { return [...new Set((liste.pruefeMail(`\n${text}`).stellen || []).map((s) => s.kennung).filter((k) => SPERRT.includes(k)))]; }
    catch { return ["UNGEPRUEFT"]; }
  };
}
