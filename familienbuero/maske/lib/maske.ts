// Maske (Plan Pseudonymisieren, Stufe B; Klaus 14.11.2026 „Pseudo“-Knopf): die verbesserte Erkennung AUF Modul 25.
// Modul 25 (public/native/25_pseudonym.js) bleibt byte-1:1 aus Sage; was hier neu ist (deutsche Nummern mit Prüfziffer,
// Geburtsdatum, ICD-Code mit Gruppe, Marke gegen doppeltes Pseudonymisieren, Stellen dürfen bleiben), geht später als
// Modul 25 Gen. 3 nach Sage zurück. Reine Rechnung: KEIN Netz, kein DOM, kein Speicher – die Probe prüft das am Quelltext.

import { FAMILIEN_MUSTER, bekannteEinsetzen, type Pseudonymisierer } from "./ki-auftrag.ts";
import { istStopp, namenImText } from "./namensmuster.ts";

export const MARKE = "⟦PSEUDONYMISIERT v1⟧";
const TOKEN_G = /⟦[A-Z][A-Z0-9_]*-\d+⟧/g;

/** Schon pseudonymisiert? Marke am Anfang oder mindestens drei Platzhalter → nie ein zweites Mal verarbeiten. */
export function istPseudonymisiert(text: string): boolean {
  return text.trimStart().startsWith("⟦PSEUDONYMISIERT") || (text.match(TOKEN_G) || []).length >= 3;
}

// ── Prüfziffern (Verfahren öffentlich beschrieben: BZSt, GKV-Spitzenverband, DRV, BSI TR-03127) ─────────────────
const ziff = (s: string) => s.split("").map(Number);
const quer = (n: number) => String(n).split("").reduce((a, c) => a + Number(c), 0);
const buchstabeZahl = (c: string) => String(c.toUpperCase().charCodeAt(0) - 64).padStart(2, "0");

/** Steuer-Identifikationsnummer: 11 Ziffern, erste ≠ 0, ISO 7064 MOD 11,10. */
export function istSteuerId(roh: string): boolean {
  const s = roh.replace(/[\s/]/g, "");
  if (!/^[1-9]\d{10}$/.test(s)) return false;
  let produkt = 10;
  for (const d of ziff(s.slice(0, 10))) { let summe = (d + produkt) % 10; if (summe === 0) summe = 10; produkt = (summe * 2) % 11; }
  const pruef = (11 - produkt) % 10;
  return pruef === Number(s[10]);
}

/** Krankenversichertennummer: Buchstabe + 8 Ziffern + Prüfziffer (Gewichte 1-2, Quersumme, mod 10). */
export function istKvnr(roh: string): boolean {
  const s = roh.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]\d{9}$/.test(s)) return false;
  const kette = buchstabeZahl(s[0]) + s.slice(1, 9);
  const summe = ziff(kette).reduce((a, d, i) => a + quer(d * (i % 2 === 0 ? 1 : 2)), 0);
  return summe % 10 === Number(s[9]);
}

/** Rentenversicherungsnummer: 2 Ziffern Bereich, 6 Geburtsdatum, Buchstabe, 2 Ziffern, Prüfziffer. */
export function istRvnr(roh: string): boolean {
  const s = roh.replace(/\s/g, "").toUpperCase();
  const m = s.match(/^(\d{2})(\d{6})([A-Z])(\d{2})(\d)$/);
  if (!m) return false;
  const tag = Number(m[2].slice(0, 2)), monat = Number(m[2].slice(2, 4));
  if (tag < 1 || tag > 31 || monat < 1 || monat > 12) return false;
  const kette = m[1] + m[2] + buchstabeZahl(m[3]) + m[4];
  const gew = [2, 1, 2, 5, 7, 1, 2, 1, 2, 1, 2, 1];
  const summe = ziff(kette).reduce((a, d, i) => a + quer(d * gew[i]), 0);
  return summe % 10 === Number(m[5]);
}

/** Personalausweis/Pass (ab 2010): 9 Zeichen + Prüfziffer, Gewichte 7-3-1, Buchstaben A=10 … Z=35. */
export function istAusweisNr(roh: string): boolean {
  const s = roh.replace(/\s/g, "").toUpperCase();
  if (!/^[CFGHJKLMNPRTVWXYZ0-9]{9}\d$/.test(s) || !/\d/.test(s.slice(0, 9))) return false;
  const wert = (c: string) => /\d/.test(c) ? Number(c) : c.charCodeAt(0) - 55;
  const gew = [7, 3, 1];
  const summe = s.slice(0, 9).split("").reduce((a, c, i) => a + wert(c) * gew[i % 3], 0);
  return summe % 10 === Number(s[9]);
}

// ICD-10: Gruppe statt Code (Kapitel nach dem ersten Buchstaben, grob).
const ICD_GRUPPE: Record<string, string> = { A: "Infektion", B: "Infektion", C: "Neubildung", D: "Neubildung/Blut", E: "Stoffwechsel", F: "Psyche", G: "Nerven", H: "Auge/Ohr", I: "Kreislauf", J: "Atmung", K: "Verdauung", L: "Haut", M: "Muskel/Skelett", N: "Niere/Harnwege", O: "Schwangerschaft", P: "Neugeborene", Q: "Fehlbildung", R: "Symptom", S: "Verletzung", T: "Verletzung", Z: "Gesundheitsfaktor" };
export const icdGruppe = (code: string) => ICD_GRUPPE[code[0].toUpperCase()] || "Gesundheit";

export type Fund = { type: string; value: string };

// ── Texterkennung: Leerzeichen um Umlaute (Klaus 29.11.2026, Gerätetest: „M ä rchenweg 9b“ ging im Klartext hinaus) ──
/** Zieht Leerzeichen zusammen, die die Texterkennung um Umlaute setzt (beidseitig – „Haus über“ bleibt): „M ä rchenweg“ → „Märchenweg“, „Ä rmelweg“ → „Ärmelweg“.
 *  Nur einzelne Umlaute zwischen Buchstaben bzw. ein großer Umlaut vor einem kleingeschriebenen Wortrest – als eigenes Wort
 *  kommen sie im Deutschen nicht vor. */
export function ocrUmlauteZusammen(text: string): string {
  return text
    .replace(/(?<=\p{L}) ([äöüß]) (?=\p{Ll})/gu, "$1")
    .replace(/(?<![\p{L}\p{N}])([ÄÖÜ]) (?=\p{Ll}{2})/gu, "$1");
}

// Straße mit Hausnummer, tolerant: Hausnummer mit oder ohne Leerzeichen („Ärmelweg14“), Buchstabe dahinter („4b“, „4 b“),
// mehrere Wörter („Alte Gasse 3“), Umlaut am Wortanfang (\b in JavaScript kennt kein „Ä“).
const STRASSE_RE = /(?<![\p{L}\p{N}])(?:\p{Lu}[\p{L}.-]*[ -])*\p{Lu}[\p{Ll}.-]*(?:straße|strasse|str\.|weg|allee|platz|gasse|ring|damm|ufer|chaussee)(?:\s?\d{1,4}(?:\s?[a-zA-Z](?![\p{L}]))?(?:\s?[-/]\s?\d{1,4}[a-zA-Z]?)?)(?![\p{L}\p{N}])/gu;

// ── Kfz-Kennzeichen (Klaus 29.11.2026: „Kennzeichen: XY AB 1234 XY C 1932“ ging im Klartext hinaus) ──
// Deutsche Form: Ort 1–3 Buchstaben, 1–2 Buchstaben, 1–4 Ziffern, optional E (Elektro) oder H (Oldtimer).
const KZ = "[A-ZÄÖÜ]{1,3}[ -]?[A-Z]{1,2}[ -]?[1-9]\\d{0,3}[EH]?";
const KZ_KONTEXT_RE = new RegExp(`(?:Kfz-Kennzeichen|Kfz-Kennz\\.|amtl(?:iches|\\.)?\\s*Kennz(?:eichen|\\.)|Kennzeichen|Kennz\\.|Kfz)\\s*:?\\s*((?:${KZ}(?:\\s*(?:,|;|/|und|\\+)?\\s*)?)+)`, "gu");
// Ohne Feldwort nur mit deutlichem Trenner: „HH-SW 3065“ oder „HH SW 3065“ (beide Lücken).
const KZ_FREI_RE = /(?<![\p{L}\p{N}§.,-])([A-ZÄÖÜ]{1,3}(?:-\s?[A-Z]{1,2}\s?|\s[A-Z]{1,2}\s)[1-9]\d{0,3}[EH]?)(?![\p{L}\p{N}]|[.,]\d)/gu;
// Abkürzungen, die wie ein Kennzeichen-Ort aussehen („§ 37 SGB V 12“, „KW 12“, „DIN EN 1234“, „EUR AB 12“).
const KZ_NICHT = new Set("SGB BGB HGB ZPO STGB ESTG AO UWG GG VVG KW NR DIN EN ISO PLZ TEL FAX EUR USD CHF GBP MWST UST ABS ART NO IBAN BIC DE AT CH ST SEITE TOP".split(" "));
function istKennzeichen(v: string): boolean {
  const ort = v.match(/^[A-ZÄÖÜ]{1,3}/)?.[0] || "";
  return !KZ_NICHT.has(ort) && /\d/.test(v);
}
export function kennzeichenFunde(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(KZ_KONTEXT_RE)) {
    for (const k of m[1].match(new RegExp(KZ, "gu")) || []) if (istKennzeichen(k)) out.push(k.trim());
  }
  for (const m of text.matchAll(KZ_FREI_RE)) if (istKennzeichen(m[1])) out.push(m[1].trim());
  return [...new Set(out)];
}

/** Nummern und Angaben, die Modul 25 nicht kennt – nur mit stimmender Prüfziffer oder mit Feldwort davor. */
export function maskeFunde(text: string): Fund[] {
  const out: Fund[] = [];
  const nimm = (re: RegExp, type: string, pruef?: (v: string) => boolean, gruppe = 0) => {
    for (const m of text.matchAll(re)) { const v = (m[gruppe] || "").trim(); if (v && (!pruef || pruef(v))) out.push({ type, value: v }); }
  };
  nimm(/(?<![\d])[1-9]\d(?:[ /]?\d{3}){3}(?![\d])/g, "STEUERID", istSteuerId);
  nimm(/\b[A-Z]\d{9}\b/g, "KVNR", istKvnr);
  nimm(/\b\d{2}\s?\d{6}\s?[A-Z]\s?\d{3}\b/g, "RVNR", istRvnr);
  nimm(/(?:Ausweis|Personalausweis|Reisepass|Pass|Dokumentennummer)[^\n\dA-Z]{0,25}([CFGHJKLMNPRTVWXYZ0-9]{9}\d)\b/g, "AUSWEIS", istAusweisNr, 1);
  nimm(/\bDE\s?\d{3}\s?\d{3}\s?\d{3}\b/g, "USTID");
  nimm(/(?:geb\.|geboren(?: am)?|Geburtsdatum|Geb\.-Datum)\s*:?\s*(\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4})/gi, "GEBURTSDATUM", undefined, 1);
  // Telefonnummer nach Stichwort, auch am Satzende („Telefon 0170 1234567.“ – Lücke vom 14.11.2026, Modul 25 übersah sie vor dem Punkt).
  nimm(/(?:Telefon(?:nummer)?|Tel\.|Mobil(?:nummer)?|Handy(?:nummer)?|Fax|Rufnummer)\s*:?\s*(\+?\d[\d ()/-]{5,18}\d)/gi, "TELEFON", (v) => v.replace(/\D/g, "").length >= 7, 1);
  // Rufnummer ohne Stichwort direkt vor dem Satzende („Rückruf 0170 1234567.“ – Lücke vom 01.12.2026, gefunden an einer Mail:
  // Modul 25 übersieht sie vor dem Punkt). Nur was wie eine Rufnummer beginnt (0… oder +Ländervorwahl) und mindestens neun
  // Ziffern hat; nicht mitten in einer längeren Zahlengruppe (IBAN, Aktenzeichen).
  nimm(/(?<![\d,/-] ?)(?<![\d.])((?:\+\d{2}|0)[\d ()/-]{6,18}\d)(?=[.!?](?:\s|$))/g, "TELEFON", (v) => v.replace(/\D/g, "").length >= 9, 1);
  nimm(/(?:Kunden|Vertrags|Versicherungs|Mitglieds|Policen|Zähler|Personal|Akten|Steuer)[-\s]?(?:nummer|nr\.?|schein-?nr\.?)\s*:?\s*([A-Z0-9][A-Z0-9 ./-]{3,24}[A-Z0-9])/gi, "NUMMER", (v) => /\d/.test(v), 1);
  for (const v of kennzeichenFunde(text)) out.push({ type: "KENNZEICHEN", value: v });
  for (const re of [STRASSE_RE]) for (const m of text.matchAll(re)) { const v = m[0].trim(); if (/\d/.test(v)) out.push({ type: "ADRESSE", value: v }); }
  for (const m of text.matchAll(/(?:ICD(?:-10)?(?:-GM)?|Diagnosen?|Dg\.)\s*:?\s*((?:[A-TV-Z]\d{2}(?:\.\d{1,2})?[GVAZRLB]?\s*[,;]?\s*)+)/g)) {
    for (const c of m[1].match(/[A-TV-Z]\d{2}(?:\.\d{1,2})?[GVAZRLB]?/g) || []) out.push({ type: "ICD", value: c });
  }
  return out;
}

export type MaskeProfil = {
  personen: string[];     // immer verdecken (Personen der Akte, eigene Zusatzwörter)
  stellen: string[];      // dürfen stehen bleiben (Organisationen der Akte)
  nieVerdecken?: string[];
  zusatz?: string[];
  /** Feste Platzhalter aus den Profilen (Stufe C): alle Werte → derselbe Platzhalter, ohne Rücksicht auf Groß-/Kleinschreibung;
   *  Zurückführen setzt den ersten Wert (den Namen) ein. */
  feste?: Array<{ token: string; werte: string[] }>;
};

const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
/** Feste Platzhalter einsetzen (längster Wert zuerst, nur ganze Wörter). */
export function festeEinsetzen(text: string, feste: Array<{ token: string; werte: string[] }>, map: Record<string, string>): { text: string; map: Record<string, string> } {
  const paare = feste.flatMap((f) => f.werte.filter((w) => w.trim().length >= 2).map((w) => ({ token: f.token, wert: w.trim(), name: f.werte[0].trim() })))
    .sort((a, b) => b.wert.length - a.wert.length);
  let t = text; const m = { ...map };
  for (const { token, wert, name } of paare) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc(wert)}(?![\\p{L}\\p{N}])(?![^⟦⟧]*⟧)`, "giu");
    if (re.test(t)) { t = t.replace(re, token); m[token] = m[token] || name; }
  }
  return { text: t, map: m };
}

// Rollen- und Feldwörter, die vor einem Namen stehen und vom Namensmuster mitgenommen werden („Kontoinhaber Mara Testfeld“).
const KEIN_NAMENSTEIL = new Set(`kontoinhaber kontoinhaberin inhaber inhaberin versicherte versicherter versicherungsnehmer versicherungsnehmerin
antragsteller antragstellerin unterschrift name vorname nachname familienname geburtsname ehepartner ehepartnerin ehefrau ehemann
sohn tochter kind vater mutter eltern partner partnerin beteiligte beteiligter halter halterin fahrer fahrerin schuldner schuldnerin
gläubiger gläubigerin zahler zahlerin mitglied herrn frau familie eheleute
alle allen aller alles neue neuer neues weitere weiterer viele vielen einige beste bester liebe lieber werte wert werten
sonstige sonstiges gesamte gesamter erste erster zweite letzte letzter nächste nächster gute guter neu alt alte alter`.split(/\s+/).filter(Boolean));

/** Die einzelnen Wörter mehrteiliger Namen (ab 3 Buchstaben, großgeschrieben, keine Anrede, kein Feld- oder Firmenwort,
 *  nichts, was bleiben darf). */
// Endungen von Hauptwörtern („Werte“, „Rechnung“, „Gesundheit“) – solche Wörter sind als Namensteil zu riskant.
const HAUPTWORT_ENDE = /(?:ung|ungen|heit|keit|schaft|tion|ität|nis|tum|ment|ismus|werte|wert|ende|enden)$/i;

/** `text`: ein Wort, das im Text auch kleingeschrieben steht („alle“), ist kein Name – Modul 25 verdeckt ohne Rücksicht auf
 *  Groß-/Kleinschreibung, so würde aus „auf alle Sofas“ ein Platzhalter. */
export function namensTeile(namen: string[], nie: Set<string> = new Set(), nieWoerter: Set<string> = new Set(), text = ""): string[] {
  const out = new Set<string>();
  for (const name of namen) {
    const teile = name.replace(/⟦[^⟧]*⟧/g, " ").split(/[\s,]+/).filter(Boolean);
    if (teile.length < 2) continue;
    for (const teil of teile) {
      const w = teil.replace(/[.,;:]+$/, "");
      const k = w.toLowerCase();
      if (w.length < 3 || !/^\p{Lu}\p{Ll}/u.test(w) || istStopp(w) || KEIN_NAMENSTEIL.has(k) || HAUPTWORT_ENDE.test(w) || nie.has(k) || nieWoerter.has(k)) continue;
      if (text && new RegExp(`(?<![\\p{L}\\p{N}@._-])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}@._-])`, "u").test(text)) continue;
      if ([...nie].some((n) => n.split(/\s+/).includes(k))) continue;
      out.add(w);
    }
  }
  return [...out];
}

/** Für die Leck-Prüfung: die Nachnamen (letztes Wort) der verdeckten Namen als eigene Einträge – ein Nachname in einer lesbaren
 *  Firma („Testfeld Bau GmbH“ zu „Mara Testfeld“) ist ein Leck. */
export function mitNamensTeilen(map: Record<string, string>): Record<string, string> {
  const nach = namenAusMap(map).map((v) => v.trim().split(/\s+/)).filter((t) => t.length > 1).map((t) => t.join(" "));
  const teile = namensTeile(nach).filter((t) => nach.some((v) => v.endsWith(" " + t)));
  return { ...map, ...Object.fromEntries(teile.map((t, i) => [`⟦TEIL-${i + 1}⟧`, t])) };
}

/** Namen aus früheren Texten (Platzhalter NAME/PERSON), damit ihre Teile auch in diesem Text verdeckt werden. */
function namenAusMap(map: Record<string, string>): string[] {
  return Object.entries(map).filter(([tok]) => /^⟦(?:NAME|PERSON)-\d+⟧$/.test(tok)).map(([, w]) => w);
}

/** Steht ein verdeckter Wert noch im Text? Wie `findLeak` von Modul 25, aber nur als Wort (auch gebeugt: „Testfelds“, „Testfeld's“)
 *  und nicht in einem Platzhalter – ein Namensteil „Anna“ in „Annahme“ ist kein Leck (seit den Namensteilen, 29.11.2026). */
export function leckSuchen(text: string, map: Record<string, string>): string | null {
  for (const w of Object.values(map)) {
    if (typeof w !== "string" || !w.trim()) continue;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${w.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:s|es|n|['’]s)?(?![\\p{L}\\p{N}])(?![^⟦⟧]*⟧)`, "u");
    if (re.test(text)) return w;
  }
  return null;
}

/** `unsicher`: seit der engen Maske immer leer (es wird nichts mehr „im Zweifel“ verdeckt); `moeglich`: großgeschriebene Wortpaare,
 *  die ein Name sein könnten und lesbar geblieben sind. */
export type MaskeErgebnis = { text: string; map: Record<string, string>; funde: Fund[]; leck: string | null; unsicher: string[]; moeglich: string[]; schonPseudonymisiert: boolean };

// ── Enge Maske (Klaus 01.12.2026, Gerätetest „Direkt mit Claude“: in der Liste der Bereiche stand „⟦NAME-1⟧ / Befund“) ──
// Verdeckt wird nur, was zu einer Person gehört. Ein Name gilt als Name, wenn die Akte oder das Profil ihn kennt, wenn eine Anrede
// oder ein Feldwort davor steht (Namensmuster „anrede“/„kontext“), wenn ein Titel davor steht („Dr. Lena Vogel“) oder wenn er unter
// einer Grußformel steht. Zwei großgeschriebene Wörter allein („Arzt Befund“, „Nebenkosten Reparatur“) sind kein Name mehr, und eine
// Firma mit Rechtsform bleibt lesbar – außer es steckt ein so erkannter Name darin (dann wird nur der Name verdeckt).
const N_WORT = "\\p{Lu}\\p{Ll}+(?:[-']\\p{Lu}?\\p{Ll}+)*";
const TITEL_NAME_RE = new RegExp(`(?<![\\p{L}\\p{N}])(?:Dr|Prof)\\.(?:[ \\t]*(?:Dr|Prof|med|dent|jur|rer|nat|phil|h\\.\\s?c|Ing|habil)\\.)*[ \\t]+(${N_WORT}(?:[ \\t]+${N_WORT}){0,2})`, "gu");
const GRUSS_NAME_RE = new RegExp(`(?:Gr(?:ü|ue)(?:ß|ss)en?|Gru(?:ß|ss)|Hochachtungsvoll|gez\\.|i\\.\\s?A\\.|i\\.\\s?V\\.)[,!.]?\\s+(${N_WORT}(?:[ \\t]+${N_WORT}){1,2})[ \\t]*(?=\\n|$)`, "gu");
/** Empfängerzeile eines Briefs: am Zeilenanfang „An“, „z. Hd.“ oder „Empfänger:“ und danach zwei oder drei Namenswörter bis zum
 *  Komma oder Zeilenende („An Mara Testfeld, Lindenweg 12“). Firmen und Stellen fallen weg (FIRMA_IN_ZEILE). */
const ADRESS_NAME_RE = new RegExp(`(?:^|\n)[ \t]*(?:An|z\\.\\s?Hd\\.?|Empf(?:ä|ae)nger(?:in)?:)[ \t]+(${N_WORT}(?:[ \t]+${N_WORT}){1,2})[ \t]*(?=,|\n|$)`, "gu");
const FIRMA_IN_ZEILE = /\b(?:GmbH|AG|KG|OHG|UG|e\.\s?V|mbH|Stadtwerke|Verwaltung|Versicherung|Kasse|Bank|Amt|Gericht|Beh(?:ö|oe)rde|Praxis|Klinik|Schule|Verein|Gemeinde|Stadt)\b/u;
/** Namen an Stellen, an denen nur ein Name stehen kann: nach einem Titel, unter einer Grußformel, in der Empfängerzeile. */
export function namenNachStelle(text: string): string[] {
  const out: string[] = [];
  for (const re of [TITEL_NAME_RE, GRUSS_NAME_RE, ADRESS_NAME_RE]) for (const m of text.matchAll(re)) {
    if (re === ADRESS_NAME_RE && FIRMA_IN_ZEILE.test(m[1])) continue;
    const w = (m[1] || "").trim();
    if (w && !w.split(/\s+/).some((x) => istStopp(x))) out.push(w);
  }
  return [...new Set(out)];
}

/** Pseudonymisiert einen Text (ein Klick „Pseudo“). Daten und Beträge bleiben stehen (Sortieren, Fristen), Firmen mit
 *  großer Rechtsform und Stellen aus der Akte bleiben, alles Persönliche wird ⟦TYP-n⟧. Schon Pseudonymisiertes bleibt
 *  byte-gleich. `map` setzt Platzhalter aus früheren Texten fort. */
export function maskieren(p: Pseudonymisierer, text: string, profil: MaskeProfil, map: Record<string, string> = {}): MaskeErgebnis {
  if (istPseudonymisiert(text)) return { text, map, funde: [], leck: null, unsicher: [], moeglich: [], schonPseudonymisiert: true };
  const nie = new Set([...(profil.nieVerdecken || []), ...profil.stellen].map((w) => w.trim().toLowerCase()).filter(Boolean));
  // Teil einer „darf bleiben“-Wendung („Frau Sonnig“ → auch „Sonnig“ allein, wie das Namensmuster es findet).
  const nieWoerter = new Set([...nie].filter((n) => n.includes(" ")).flatMap((n) => n.split(/\s+/)).filter((x) => x.length >= 3));
  text = ocrUmlauteZusammen(text);
  const fest = festeEinsetzen(text, profil.feste || [], map);
  text = fest.text; map = fest.map;
  const muster = namenImText(text);
  const unsicher: string[] = [], moeglich: string[] = [];
  const namen: Array<{ value: string; type: string }> = [];
  const sicher: string[] = []; // Namen mit Anrede oder Feldwort („Herrn …“, „z. Hd. …“) – nur deren Teile werden einzeln verdeckt
  for (const t of muster) {
    const w = t.wert.trim();
    if (w.length < 3 || /^⟦/.test(w) || nie.has(w.toLowerCase()) || w.split(/\s+/).some((x) => nie.has(x.toLowerCase())) || nieWoerter.has(w.toLowerCase())) continue;
    // Enge Maske: Firmen bleiben lesbar, zwei großgeschriebene Wörter allein sind kein Name (nur noch als „möglich“ gemeldet).
    if (t.grund === "firma") continue;
    if (t.grund === "zweiWoerter") { moeglich.push(w); continue; }
    sicher.push(w);
    namen.push({ value: w, type: "NAME" });
  }
  for (const w of namenNachStelle(text)) {
    if (w.length < 3 || nie.has(w.toLowerCase()) || w.split(/\s+/).some((x) => nie.has(x.toLowerCase())) || nieWoerter.has(w.toLowerCase())) continue;
    sicher.push(w);
    namen.push({ value: w, type: "NAME" });
  }
  for (const n of [...profil.personen, ...(profil.zusatz || [])]) {
    const w = n.trim();
    if (w.length >= 3 && !nie.has(w.toLowerCase())) { namen.push({ value: w, type: "PERSON" }); sicher.push(w); }
    // Nachname allein (letztes Wort ab 4 Zeichen) gehört zur Person aus der Akte.
    const teile = w.split(/\s+/);
    if (teile.length > 1 && teile[teile.length - 1].length >= 4) namen.push({ value: teile[teile.length - 1], type: "PERSON" });
  }
  // Namensteile einzeln (Klaus 29.11.2026, Gerätetest: „Herrn Klaus ⟦NAME-11⟧“ – der Vorname stand allein noch da):
  // jedes Wort eines verdeckten Namens aus mehreren Teilen wird überall im Text verdeckt, auch wo es allein steht. Nur Namen, die
  // sicher Namen sind: mit Anrede/Feldwort, aus dem Profil, oder ein früher verdeckter Name, der hier ganz wieder vorkommt. Bloße
  // „zwei großgeschriebene Wörter“ („Zahnarzt Termin“) nicht – sonst würde „Zahnarzt“ überall verdeckt (Probe der Privaten Akte).
  const ausMap = namenAusMap(map).filter((v) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(v)}(?![\\p{L}\\p{N}])`, "u").test(text));
  for (const teil of namensTeile([...sicher, ...ausMap], nie, nieWoerter, text)) {
    namen.push({ value: teil, type: "NAME" });
  }
  const funde = maskeFunde(text);
  const werte = [...funde, ...namen].sort((a, b) => b.value.length - a.value.length);
  // Werte früherer Texte gleich ersetzen (nur ganze Wörter) – außer was inzwischen bleiben darf.
  const vorher = bekannteEinsetzen(text, map, (wert) => nie.has(wert.trim().toLowerCase()));
  const r = p.pseudonymize(vorher, {
    values: werte, map,
    types: ["SCHLUESSEL", "MAIL", "IBAN", "RECHNUNG", "TELEFON"],
    customPatterns: FAMILIEN_MUSTER,
  });
  const ganz = { ...map, ...r.map };
  // ICD: Platzhalter bekommt die Gruppe dazu, damit eine KI nach Gesundheitsbereich sortieren kann.
  const mitGruppe = r.text.replace(/⟦ICD-\d+⟧(?! \[)/g, (tok) => `${tok} [${icdGruppe(ganz[tok] || "Z")}]`);
  const fertig = `${MARKE}\n${mitGruppe}`;
  return { text: fertig, map: ganz, funde: r.findings.map((f) => ({ type: f.type, value: f.value })), leck: leckSuchen(fertig, ganz), unsicher, moeglich: [...new Set(moeglich)].filter((w) => fertig.includes(w)), schonPseudonymisiert: false };
}

/** Zurückführen: Platzhalter einer KI-Antwort wieder durch die echten Angaben ersetzen (nur auf dem Gerät). */
export function zurueckfuehren(p: Pseudonymisierer, antwort: string, map: Record<string, string>): { text: string; offen: string[] } {
  const ohne = antwort.replace(/^⟦PSEUDONYMISIERT[^⟧]*⟧\n?/, "");
  const text = p.rehydrate(ohne, map);
  return { text, offen: [...new Set(text.match(TOKEN_G) || [])] };
}

/** Profil aus der Akte: Personen werden verdeckt, Organisationen (Stellen) dürfen bleiben. */
/** Die Einträge der Akte nennen ihre Art `recordType`; ältere Aufrufer geben `type`. Beide gelten (01.12.2026: mit `type` allein
 *  fand das Profil keine einzige Person der Akte – die breite Maske hatte das überdeckt, die enge nicht mehr). */
export function profilAusAkte(records: Array<{ type?: string; recordType?: string; data?: Record<string, unknown> }>): MaskeProfil {
  const personen: string[] = [], stellen: string[] = [];
  for (const roh of records) {
    const r = { type: roh.type || roh.recordType, data: roh.data };
    const d = r.data || {};
    const s = (k: string) => (typeof d[k] === "string" ? (d[k] as string).trim() : "");
    if (r.type === "person") { for (const k of ["displayName", "street", "email", "phone"]) if (s(k).length >= 3) personen.push(s(k)); }
    else if (r.type === "organisation") { if (s("name").length >= 3) stellen.push(s("name")); }
    else if (s("contractNumber").length >= 3) personen.push(s("contractNumber"));
  }
  return { personen: [...new Set(personen)], stellen: [...new Set(stellen)] };
}

export function runMaskeSelfTests(p: Pseudonymisierer) {
  const tests: Array<{ label: string; passed: boolean; summary: string }> = [];
  const t = (label: string, passed: boolean, summary: string) => tests.push({ label, passed, summary });
  {
    const pa = profilAusAkte([{ recordType: "person", data: { displayName: "Ilva Sandmoor" } }, { recordType: "organisation", data: { name: "Hausverwaltung Pustelblume" } }, { type: "person", data: { displayName: "Tore Wiek" } }]);
    const m = maskieren(p, "Was muss Ilva Sandmoor an die Hausverwaltung Pustelblume zahlen?", pa);
    const e = maskieren(p, "Stadtwerke Beispielstadt GmbH\nAn Ole Fennbrink, Birkenstraße 3\nAn Stadtwerke Nordheim GmbH\nBitte zahlen.", { personen: [], stellen: [] });
    t("Enge Maske: Name in der Empfängerzeile („An …,“) wird verdeckt, eine Firma dort nicht", !/Ole|Fennbrink/.test(e.text) && /Stadtwerke Nordheim GmbH/.test(e.text), e.text);
    const ad = maskieren(p, "Er wohnt Lindenweg 12 in Kiel. Frau Ilva Sandmoor wohnt Am Mühlenweg 3b, Kiel.", { personen: [], stellen: [] });
    t("Adresse: nur Straße und Nummer, Satzanfang und Leerzeichen bleiben", /Er wohnt ⟦ADRESSE-\d+⟧ in Kiel\./.test(ad.text) && /wohnt ⟦ADRESSE-\d+⟧, Kiel/.test(ad.text) && !/Lindenweg|Mühlenweg/.test(ad.text), ad.text);
    t("Enge Maske: das Profil kennt die Personen der Akte (Einträge mit recordType)", pa.personen.includes("Ilva Sandmoor") && pa.personen.includes("Tore Wiek") && pa.stellen.includes("Hausverwaltung Pustelblume") && !/Ilva|Sandmoor/.test(m.text), `${pa.personen.join("|")} · ${m.text}`);
  }
  // Erfundene Nummern mit stimmender Prüfziffer (hier berechnet), dazu je eine mit falscher Prüfziffer.
  const mitPruef = (basis: string, test: (v: string) => boolean) => { for (let d = 0; d < 10; d++) if (test(basis + d)) return basis + d; return ""; };
  const stid = mitPruef("4715820369", istSteuerId);
  const kvnr = mitPruef("T52817364", istKvnr);
  const rvnr = mitPruef("12030481M00", istRvnr);
  const ausw = mitPruef("L01X00T47", istAusweisNr);
  t("Prüfziffern", Boolean(stid && kvnr && rvnr && ausw) && !istSteuerId(stid.slice(0, 10) + ((Number(stid[10]) + 1) % 10)) && !istKvnr(kvnr.slice(0, 9) + ((Number(kvnr[9]) + 1) % 10)), `${stid} ${kvnr} ${rvnr} ${ausw}`);
  const brief = `Sehr geehrte Frau Mara Testfeld,\nLindenweg 12, 12345 Musterstadt, geb. 03.04.1981\nSteuer-ID ${stid}, KVNR ${kvnr}, RV-Nr. ${rvnr}, Personalausweis ${ausw}\nKundennummer: KD-2024-118833, IBAN DE89 3704 0044 0532 0130 00, Tel. 0170 1234567\nDiagnose: I10.9, E11.9\nIhr Vertrag bei der Schirmchen Versicherung GmbH endet am 31.12.2026, offen 412,50 €. Gruß Ole Brink`;
  const profil: MaskeProfil = { personen: ["Mara Testfeld"], stellen: ["Wolkenpost"] };
  const r = maskieren(p, brief, profil);
  const draussen = ["Mara", "Testfeld", "Lindenweg 12", "12345 Musterstadt", "03.04.1981", stid, kvnr, rvnr, ausw, "KD-2024-118833", "DE89", "0170 1234567", "I10.9", "E11.9", "Ole Brink"];
  const offen = draussen.filter((x) => r.text.includes(x));
  t("Verdeckt", offen.length === 0 && r.leck === null, offen.length ? `noch im Klartext: ${offen.join(", ")}` : `${r.funde.length} Stellen verdeckt`);
  t("Bleibt stehen", r.text.includes("Schirmchen Versicherung GmbH") && r.text.includes("31.12.2026") && r.text.includes("412,50 €"), "Firma mit Rechtsform, Frist und Betrag bleiben (Sortieren)");
  t("ICD mit Gruppe", /⟦ICD-\d+⟧ \[Kreislauf\]/.test(r.text) && /⟦ICD-\d+⟧ \[Stoffwechsel\]/.test(r.text), "Code verdeckt, Gruppe lesbar");
  t("Marke", r.text.startsWith(MARKE) && istPseudonymisiert(r.text), "Kopfzeile ⟦PSEUDONYMISIERT v1⟧");
  const zweimal = maskieren(p, r.text, profil, r.map);
  t("Nie doppelt", zweimal.schonPseudonymisiert && zweimal.text === r.text, "zweiter Durchlauf ändert kein Zeichen");
  const tokName = Object.keys(r.map).find((k) => r.map[k] === "Mara Testfeld") || "";
  const zur = zurueckfuehren(p, `${MARKE}\nLiebe ${tokName}, Ihre Steuer-ID ist bekannt. ⟦NAME-99⟧`, r.map);
  t("Zurückführen", zur.text.startsWith("Liebe Mara Testfeld,") && zur.offen.join() === "⟦NAME-99⟧", zur.text);
  const stelle = maskieren(p, "Schreiben der Wolkenpost an Herrn Brandt.", profil);
  t("Stelle aus der Akte bleibt", stelle.text.includes("Wolkenpost") && !stelle.text.includes("Brandt"), stelle.text);
  const klein = maskieren(p, "Rechnung von Heike Sommer e.K., Inhaberin Heike Sommer.", { personen: [], stellen: [] });
  t("Kleinunternehmen verdeckt", !klein.text.includes("Sommer"), klein.text);
  const satz = maskieren(p, "Bei Fragen erreichen Sie uns unter Telefon 0170 1234567. Fax: 030 / 123 456 78.", { personen: [], stellen: [] });
  t("Telefon am Satzende", !satz.text.includes("1234567") && !satz.text.includes("123 456 78") && satz.leck === null, satz.text);
  const ruf = maskieren(p, "Passt der 10.12.? Rückruf 0170 1234567. Oder +49 30 1234567! IBAN DE89 3704 0044 0532 0130 00. Am 01.01.2027. Rechnung 2026-0045678.", { personen: [], stellen: [] });
  t("Rufnummer ohne Stichwort am Satzende", !ruf.text.includes("1234567") && ruf.text.includes("10.12.") && ruf.text.includes("01.01.2027") && !ruf.text.includes("0532 0130") && (ruf.text.match(/⟦TELEFON-/g) || []).length === 2 && ruf.leck === null, ruf.text);
  // Ein gelernter Name gilt nur als ganzes Wort (Klaus 28.11.2026: „Stadtwerke ⟦NAME-2⟧stadt“).
  const gelernt = maskieren(p, "Stadtwerke Beispielstadt, Frau Beispiel ruft an.", { personen: [], stellen: ["Stadtwerke Beispielstadt"] }, { "⟦NAME-2⟧": "Beispiel" });
  t("Gelernter Name nur als ganzes Wort", gelernt.text.includes("Stadtwerke Beispielstadt") && gelernt.text.includes("Frau ⟦NAME-2⟧"), gelernt.text);
  // Gerätetest 29.11.2026 (erfundene Werte): Vorname allein, Straße aus der Texterkennung, Kfz-Kennzeichen.
  const ocr = "Stadtwerke Beispielstadt GmbH\nHerrn\nMara Testfeld\nÄ rmelweg 4b\n12345 Musterstadt\nKontoinhaber Mara Testfeld\nAuch Ä rmelweg14 und B ä renstraße 7 a.\nKennzeichen: XY AB 1234 XY C 1932, dazu XY-AB 77E.\nMit freundlichen Grüßen\nMara Testfeld\nMara ruft am 03.11.2026 an, offen 412,50 €.";
  const g = maskieren(p, ocr, { personen: [], stellen: [] });
  const noch = ["Mara", "Testfeld", "rmelweg", "Ärmelweg", "Bärenstraße", "XY AB 1234", "XY C 1932", "XY-AB 77E"].filter((x) => g.text.includes(x));
  t("Vorname allein, Straße aus der Texterkennung, Kennzeichen", noch.length === 0 && g.leck === null && /⟦KENNZEICHEN-\d+⟧/.test(g.text), noch.length ? `noch im Klartext: ${noch.join(", ")}` : g.text.replace(/\n/g, " / "));
  t("Firma, Datum, Betrag bleiben", g.text.includes("Stadtwerke Beispielstadt GmbH") && g.text.includes("03.11.2026") && g.text.includes("412,50 €"), "Firma mit Rechtsform, Datum, Betrag");
  // Nachname aus einem früheren Text gelernt: der Vorname davor wurde nicht mehr erkannt („Herrn Klaus ⟦NAME-11⟧“).
  const frueher = maskieren(p, "Herrn Mara Testfeld\nGruß Mara", { personen: [], stellen: [] }, { "⟦NAME-11⟧": "Testfeld" });
  t("Vorname vor gelerntem Nachnamen", !frueher.text.includes("Mara") && frueher.text.includes("⟦NAME-11⟧"), frueher.text.replace(/\n/g, " / "));
  const nicht = maskieren(p, "Nach § 37 SGB V 12 Wochen, KW 12, DIN EN 1234, Kfz-Steuer 2026. Die Haus über Nacht. Frau Sonnig grüßt.", { personen: [], stellen: [], nieVerdecken: ["Frau Sonnig"] });
  t("Keine Fehlalarme", !/KENNZEICHEN|ADRESSE/.test(nicht.text) && nicht.text.includes("Haus über") && nicht.text.includes("Sonnig"), nicht.text);
  const gemein = maskieren(p, "Laborwerte vom 23.10.2026. Alle Werte im Referenzbereich, Rabatt auf alle Sofas. Post an mara.testfeld@example.org, Frau Mara Testfeld.", { personen: [], stellen: [] });
  t("Allerweltswort wird kein Namensteil", gemein.text.includes("auf alle Sofas") && !gemein.text.includes("Testfeld") && !Object.values(gemein.map).some((v) => /^(?:alle|Alle|Werte)$/.test(v)), gemein.text);
  const unsichText = "Ihr Versicherungsschein Hausrat am 03.12.2026. Anbei Ihren Versicherungsschein, Frau Lea Testfeld.";
  const unsich = maskieren(p, unsichText, { personen: [], stellen: [] });
  const unsich2 = maskieren(p, unsichText, { personen: [], stellen: [] }, unsich.map); // zweiter Durchgang mit gemerkter Zuordnung
  t("Unsichere Zwei-Wort-Namen werden nicht zerlegt", [unsich, unsich2].every((r) => r.text.includes("Ihren Versicherungsschein,") && !r.text.includes("Testfeld")), unsich2.text);
  t("Leck: nur als Wort, auch gebeugt", leckSuchen("Die Annahme liegt vor.", { "⟦NAME-1⟧": "Anna" }) === null && leckSuchen("Brief an Mara Testfelds Bank", { "⟦NAME-1⟧": "Mara Testfeld" }) === "Mara Testfeld" && leckSuchen("Gruß Anna", { "⟦NAME-1⟧": "Anna" }) === "Anna", "„Annahme“ ist kein Leck, „Testfelds“ schon");
  // Enge Maske (Klaus 01.12.2026): nur Angaben zu Personen; Bereiche, Titel, Betreff, Firmen und Behörden bleiben lesbar.
  const engText = "Bereiche: Arzt Befund / Nebenkosten Reparatur · Energie Versorgung\nTitel: Nebenkostenabrechnung Hausverwaltung 2025\nAbsender: Hausverwaltung Beispiel GmbH, Finanzamt Musterstadt\nBetreff: Termin Belegeinsicht Dezember\nMieterin: Mara Testfeld, Lindenweg 12, 12345 Musterstadt\nNachzahlung 184,20 € bis 15.12.2026, Rückruf 0170 1234567.";
  const eng = maskieren(p, engText, { personen: ["Mara Testfeld"], stellen: [] });
  const engBleibt = ["Arzt Befund", "Nebenkosten Reparatur", "Energie Versorgung", "Nebenkostenabrechnung Hausverwaltung 2025", "Hausverwaltung Beispiel GmbH", "Finanzamt Musterstadt", "Termin Belegeinsicht Dezember", "184,20 €", "15.12.2026"].filter((x) => !eng.text.includes(x));
  const engWeg = ["Mara", "Testfeld", "Lindenweg 12", "0170 1234567"].filter((x) => eng.text.includes(x));
  t("Enge Maske: Bereiche, Titel, Betreff, Firma, Behörde bleiben lesbar", engBleibt.length === 0, engBleibt.length ? `verdeckt: ${engBleibt.join(", ")}` : "neun Angaben lesbar");
  t("Enge Maske: Person, Anschrift, Telefon bleiben verdeckt", engWeg.length === 0 && eng.leck === null, engWeg.length ? `noch im Klartext: ${engWeg.join(", ")}` : eng.text.replace(/\n/g, " / "));
  const imTitel = maskieren(p, "Titel: Abrechnung Mara Testfeld 2025 · Testfeld Bau GmbH", { personen: ["Mara Testfeld"], stellen: [] });
  t("Enge Maske: im Titel und in einer Firma wird nur der bekannte Name verdeckt", !/Mara|Testfeld/.test(imTitel.text) && /Titel: Abrechnung ⟦[A-Z]+-\d+⟧ 2025/.test(imTitel.text) && imTitel.text.includes("Bau GmbH"), imTitel.text);
  const stelleName = maskieren(p, "Befund von Dr. med. Lena Vogel, Praxis am Markt.\nViele Grüße\nOle Brink\n\nGruß Tom Kiesel", { personen: [], stellen: [] });
  t("Enge Maske: Name nach Titel und unter der Grußformel wird verdeckt", !/Lena|Vogel|Ole|Brink|Tom|Kiesel/.test(stelleName.text) && stelleName.text.includes("Praxis am Markt"), stelleName.text.replace(/\n/g, " / "));
  const fremd = maskieren(p, "Gespräch mit Jonas Kiefer am 03.11.2026 wegen der Heizung.", { personen: [], stellen: [] });
  t("Enge Maske: fremder Name ohne Anrede bleibt lesbar und wird als „möglich“ gemeldet (benannte Grenze)", fremd.text.includes("Jonas Kiefer") && fremd.moeglich.includes("Jonas Kiefer") && fremd.unsicher.length === 0, `möglich: ${fremd.moeglich.join(", ")}`);
  t("Umlaute der Texterkennung", ocrUmlauteZusammen("M ä rchenweg14, Ä rmelweg 4b, Haus über") === "Märchenweg14, Ärmelweg 4b, Haus über", ocrUmlauteZusammen("M ä rchenweg14, Ä rmelweg 4b"));
  return tests;
}
