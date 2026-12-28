// Familienbüro Pro: Co-Pilot · persönliche Angaben, die nur die Beschriftung verrät (Durchsicht vom 22.12.2026).
// „Testfeld“ allein in einer Zelle erkennt keine Maske; dass darüber „Name“ steht (oder links daneben), sagt es. Gelesen wird nur auf dem
// Gerät: Kopfzeile über einer Spalte, Beschriftung links, und im Schreibprogramm Beschriftungen als eigene Absätze (Tabellenzellen).
// Reine Rechnung, kein Netz, kein DOM (Probe test/unit/tabellen-angaben.test.ts).
import {
  istFirma,
  namenAusBeschriftung,
  nameUnterFeld,
  nurTitel,
} from '../../familienbuero/wpp-maske/pro-copilot-vorbereiten.mjs';
import type { Teil } from './textsuche';

type Sorte = 'name' | 'zahl' | 'ort';
const NAME =
  /^(?:(?:voller |vollständiger )?(?:vor|nach|familien|geburts|ruf|zu)?namen?(?: ?(?:,|und|\/|&) ?(?:vor|nach|familien)?namen?)?|(?:name|vorname|nachname) (?:des|der|vom) .{2,40}|ansprechpartner(?:in)?|kontakt(?:person)?|(?:konto)?inhaber(?:in)?|(?:ver)?mieter(?:in)?|patient(?:in)?|versicherte[rn]?|mitglied(?:er)?|antragsteller(?:in)?|empfänger(?:in)?|absender(?:in)?|teilnehmer(?:in)?|schüler(?:in)?|mitarbeiter(?:in)?|kund(?:e|in)|kind(?:er)?|mutter|vater|ehe(?:mann|frau|partner(?:in)?)|person(?:en)?|betreuer(?:in)?|trainer(?:in)?|lehrer(?:in)?|arzt|ärztin|hausarzt|notfallkontakt|lehrkr(?:aft|äfte)|beschäftigte[rn]?|verantwortliche?[rn]?|(?:sach)?bearbeiter(?:in)?|bevollmächtigte[rn]?|erziehungsberechtigte[rn]?|gast|gäste|(?:first|last|full|given|family|middle)? ?names?|surname|contact(?: person)?|customer|patient|teacher|employee|member|student|tenant|owner|parent|child)$/iu;
const ZAHL =
  /^(?:geburtsdatum|geburtstag|geb\.?(?:-?datum)?|geb\. am|geboren(?: am)?|telefon(?:nummer|nr\.?)?|tel\.?|handy(?:nummer)?|mobil(?:nummer|telefon)?|fax|rufnummer|festnetz|e-?mail(?:-?adresse)?|mail|iban|bic|konto(?:nummer|verbindung|-?nr\.?)?|bankverbindung|steuer-?id(?:nr\.?)?|steuernummer|(?:renten|kranken|sozial)?-?versicherungs-?(?:nummer|nr\.?)|versicherten-?(?:nummer|nr\.?)|sv-?(?:nummer|nr\.?)|kvnr|(?:kunden|mitglieds|vertrags|personal|patienten|ausweis|pass)-?(?:nummer|nr\.?)|personalausweis|reisepass|kennzeichen|plz|postleitzahl|date of birth|birth ?(?:date|day)|dob|phone(?: number)?|mobile(?: number)?|cell|email(?: address)?|account(?: number)?|zip(?: code)?|postcode|passport(?: number)?|ssn)$/iu;
const ORT =
  /^(?:anschrift|(?:post|wohn|liefer|rechnungs)?adresse|stra(?:ß|ss)e(?: ?(?:,|und|\/|&) ?(?:nr\.?|hausnummer|hausnr\.?))?|wohnort|geburtsort|plz ?(?:,|und|\/|&)? ?(?:wohn)?ort|ort|(?:home |street |postal )?address|street|city|town|place of birth)$/iu;
/** Gewöhnliche Wörter in Köpfen und Listen: nie ein Name. */
const GEWOEHNLICH =
  /^(?:betrag|beitrag|summe|gesamt|preis|menge|anzahl|stück|einheit|datum|monat|jahr|tag|uhrzeit|zeit|von|bis|status|stand|art|typ|nr\.?|nummer|lfd\.? ?nr\.?|pos\.?|position|titel|thema|betreff|bemerkung(?:en)?|notiz(?:en)?|kommentar|hinweis|bezahlt|offen|ja|nein|miete|nebenkosten|kaution|strom|gas|wasser|heizung|versicherung|versicherungen|bank|firma|abteilung|beruf|rolle|funktion|klasse|gruppe|raum|zimmer|artikel|produkt|kategorie|bezeichnung|beschreibung|einnahmen|ausgaben|saldo|januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|unterschrift|geschlecht|familienstand|alter|männlich|weiblich|ledig|verheiratet)$/iu;
/** Eine Spalte „Name“ neben diesen Köpfen nennt Dinge, keine Personen. */
const WARE =
  /^(?:artikel(?:nummer|nr\.?)?|produkt|preis|einzelpreis|menge|stück|stückpreis|lager|bestand|größe|gewicht|gerät|material|zutat|einheit|tarif|seriennummer|price|quantity|qty|item|product)$/iu;

/** „Kinder: keine“, „Adresse: siehe oben“, „Straße: fehlt“: da steht, dass nichts dasteht. */
const NICHTS =
  /^(?:(?:siehe|s\.|wie|vgl\.?|laut|kein(?:e[rsnm]?)?|nicht|noch|ohne|wird|werden|liegt|bitte|steht|gleich|unter|see|same as|not)(?:[ :].*)?|fehlt|fehlen|unbekannt|entfällt|offen|folgt|leer|nein|ja|dito|unverändert|verschiedene?|diverse|alle|beide|mehrere|anbei|oben|unten|n\/a|none|unknown|missing|above|below|tba|tbd|eine?r?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|one|two|three|four|five)$/iu;

const putzen = (t: string) =>
  t
    .replace(/ \(Formel [\s\S]*\)$/, '')
    .replace(/\s+/g, ' ')
    .trim();
const kopf = (t: string) => putzen(t).replace(/\s*[:*]+$/, '');
const sorteVon = (t: string): Sorte | null => {
  const k = kopf(t);
  return NAME.test(k) ? 'name' : ZAHL.test(k) ? 'zahl' : ORT.test(k) ? 'ort' : null;
};
const istKopf = (t: string) => Boolean(sorteVon(t)) || GEWOEHNLICH.test(kopf(t)) || WARE.test(kopf(t));
/** Passt der Wert zur Beschriftung? Sonst stünde „Betrag“ neben „Name“ als Name da. */
function passt(sorte: Sorte, roh: string): boolean {
  const w = putzen(roh);
  if (w.length < 2 || w.length > 120 || istKopf(w)) return false;
  // „Name: Dr.“: ein Titel allein ist kein Name. Als einer gemerkt, nähme er der Maske in „Frau Dr. Testfeld“ den Halt.
  if (sorte === 'name' && nurTitel(w)) return false;
  // „Wie Lang“ kann ein Name sein, „wie oben“ und „Siehe oben“ nicht.
  if (sorte !== 'zahl' && NICHTS.test(w) && !/^\p{Lu}\S* \p{Lu}/u.test(w)) return false;
  if (sorte === 'zahl') return /\d{3}|@|\d\.\s?\d/.test(w);
  if (sorte === 'ort') return /\p{L}{2}/u.test(w);
  // Ein Satz unter „Kunde“ oder „Kinder“ ist kein Name: höchstens neun Wörter, alle groß (oder „von“, „de“ …); klein nur zu zweit.
  const worte = w.split(/[\s,]+/).filter(Boolean),
    gross = worte.every(
      (x) =>
        /^\p{Lu}/u.test(x) || /^(?:von|vom|van|der|den|dem|de|di|da|du|del|la|le|zu|zur|zum|und|bin|al|el)$/u.test(x),
    );
  return /\p{L}{2}/u.test(w) && !/[\d!?:;=€]|\p{Ll}{3}\.$/u.test(w) && worte.length <= (gross ? 9 : 2) && !istFirma(w);
}

/** „Wohnort: Essen“, „Anschrift: Am Markt“ (HS-WPP, 23.12.2026): ein Ort ist kein Name. Als einer gemerkt, verdeckte er auch „das Essen“ und „der
 *  Markt“. Wer `orte` mitgibt, bekommt Orte dort hinein statt in die Liste. Hinter „Anschrift“ steht manchmal zuerst der Name: dort zählt nur
 *  eine Wendung wie „Am Markt“ als Ort. */
const ORTSWORT = /^(?:wohnort|geburtsort|ort|plz ?(?:,|und|\/|&)? ?(?:wohn)?ort|city|town|place of birth)$/iu;
const ORTSWENDUNG =
  /^(?:Am|An de[rmn]|Im|In de[rn]|Auf de[rmn]|Zum|Zur|Beim|Bei de[rmn]|Unterm?|Vorm|Hinterm)(?: \p{Lu}[\p{L}-]*){1,3}$/u;
const istOrt = (beschriftung: string, wert: string) =>
  !/[\d,;@]/.test(wert) && (ORTSWORT.test(kopf(beschriftung)) || ORTSWENDUNG.test(wert));
export type Orte = Set<string>;

const ZELLE = /^([A-Z]{1,3})(\d+)$/;
const spalte = (s: string) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

type Zelle = { r: number; c: number; text: string };
function ausZellen(orte: Zelle[], sammeln?: Orte): string[] {
  const zelle = new Map<string, string>(),
    spalten = new Map<number, number[]>(),
    zeilen = new Map<number, number[]>();
  for (const { r, c, text } of orte) {
    zelle.set(`${r},${c}`, text);
    spalten.set(c, [...(spalten.get(c) || []), r]);
    zeilen.set(r, [...(zeilen.get(r) || []), c]);
  }
  const aus: string[] = [];
  const merke = (beschriftung: string, sorte: Sorte, wert: string) => {
    if (sammeln && sorte === 'ort' && istOrt(beschriftung, wert)) sammeln.add(wert);
    else aus.push(wert);
  };
  for (const o of orte) {
    const sorte = sorteVon(o.text);
    if (!sorte) continue;
    const reihe = (zeilen.get(o.r) || []).filter((c) => c !== o.c).map((c) => zelle.get(`${o.r},${c}`)!);
    if (sorte === 'name' && reihe.some((x) => WARE.test(kopf(x))) && !reihe.some(sorteVon)) continue;
    if (
      /^ort$/iu.test(kopf(o.text)) &&
      ![...reihe, zelle.get(`${o.r - 1},${o.c}`) || ''].some(
        (x) => sorteVon(x) && !/^(?:kontakt|ansprech)/iu.test(kopf(x)),
      )
    )
      continue;
    // Beschriftung links: der nächste Wert in derselben Zeile (verbundene Zellen lassen Lücken).
    const rechts = (zeilen.get(o.r) || []).filter((c) => c > o.c && c <= o.c + 4).sort((a, b) => a - b)[0];
    if (rechts && passt(sorte, zelle.get(`${o.r},${rechts}`)!))
      merke(o.text, sorte, putzen(zelle.get(`${o.r},${rechts}`)!));
    // Kopfzeile: alles darunter, bis zur nächsten Beschriftung. Steht direkt darunter eine, ist es ein Formular mit Beschriftung links.
    for (const r of (spalten.get(o.c) || []).filter((x) => x > o.r).sort((a, b) => a - b)) {
      const text = zelle.get(`${r},${o.c}`)!;
      if (sorteVon(text)) break;
      if (passt(sorte, text)) merke(o.text, sorte, putzen(text));
    }
  }
  return aus;
}

/** Schreibprogramm: jede Tabellenzelle ist ein eigener Absatz. Eine Reihe von Köpfen, danach die Werte in derselben Reihenfolge. */
function ausAbsaetzen(teile: Teil[], sammeln?: Orte): string[] {
  const aus: string[] = [],
    t = teile.map((x) => x.text);
  for (let i = 0; i < t.length; i++) {
    if (!istKopf(t[i])) continue;
    let n = 1;
    while (i + n < t.length && istKopf(t[i + n])) n++;
    const sorten = t.slice(i, i + n).map(sorteVon);
    if (sorten.some(Boolean)) {
      for (let z = i + n; z < t.length && !istKopf(t[z]); z += n) {
        const reihe = sorten.map((s, k) => ({ s, w: t[z + k] ?? '', kopf: t[i + k] })).filter((x) => x.s);
        const gut = reihe.filter((x) => passt(x.s!, x.w));
        // Mehrere Köpfe: die Tabelle endet, wo die Reihe nicht mehr passt. Ein Kopf allein: nur der eine Wert danach.
        if (!gut.length || (z > i + n && gut.length < reihe.length)) break;
        for (const x of gut)
          if (sammeln && x.s === 'ort' && istOrt(x.kopf, putzen(x.w))) sammeln.add(putzen(x.w));
          else aus.push(putzen(x.w));
        if (n === 1) break;
      }
    }
    i += n - 1;
  }
  return aus;
}

/** Floskeln, die in einem Satz mit Gedankenstrichen stehen, nie ein Name. Nur als ganzes Wort: Bitter, Danker und Hinweiser heißen Leute. */
const FLOSKEL =
  /^(?:bitte|danke|vielen dank|besten dank|herzlich|liebe grüße|viele grüße|beste grüße|alles gute|mit|achtung|hinweise?)(?![\p{L}'’-])/iu;
/** Sieht die Zeile nach einer Leerzeile noch wie eine Zeile dieser Tabelle aus? Ein Name unter „Name“, eine Nummer unter „Telefon“, oder ein Ort,
 *  wenn unter „Name“ kein Satz steht. Hat sie mehr oder weniger Zellen als der Kopf, sagt niemand, wohin sie gehören: dann gilt jede für jede Spalte. */
function wieEineZeile(zellen: string[], koepfe: Array<Sorte | null>): boolean {
  const gleich = zellen.length === koepfe.length,
    unter = (sorte: Sorte) =>
      gleich ? zellen.filter((_, c) => koepfe[c] === sorte) : koepfe.includes(sorte) ? zellen : [],
    // Ein Wort allein („Herzlich – 3b“) kann ein Nachname sein: Passt die Zahl der Zellen zum Kopf, gilt es im Zweifel als Name.
    floskel = (x: string) => FLOSKEL.test(x) && !(gleich && !x.includes(' ')),
    da = (sorte: Sorte) => unter(sorte).some((x) => passt(sorte, x) && !floskel(putzen(x)));
  if (da('name') || da('zahl')) return true;
  // „ole von Beispiel – Am Markt“: kein sicherer Name, aber auch kein Satz.
  return da('ort') && unter('name').every((x) => !gleich || NICHTS.test(putzen(x)) || x.split(/\s+/).length <= 3);
}

export const ANGABEN_MAX = 2000;
/** So viele Zellen einer Zeile zählen: jede wird mit jeder verglichen, 20 000 in einer Zeile hielten die App über eine Minute an. */
const ZELLEN_MAX = 300;
/** Werte aus Tabellen, die ihre Beschriftung als persönlich ausweist. Sie gelten danach überall: auch in der Frage und einzeln gelesen. */
export function angabenAusTabelle(teile: Teil[], orte?: Orte): string[] {
  const zellen = teile.flatMap((t): Zelle[] => {
    const m = ZELLE.exec(t.ort);
    return m ? [{ r: Number(m[2]), c: spalte(m[1]), text: t.text }] : [];
  });
  return [...new Set(zellen.length ? ausZellen(zellen, orte) : ausAbsaetzen(teile, orte))].slice(0, ANGABEN_MAX);
}

/** „Mara Testfeld –“: ein Trennzeichen am Zeilenende trennt noch eine leere Zelle ab. */
const mitEnde = (z: string) => (/ [·•∙–—/-]$/.test(z) ? `${z} ` : z);
/** Trennzeichen einer Tabelle, die als Text dasteht. Komma und Leerzeichen kommen auch in Sätzen vor: dort muss eine Zeile aus
 *  mindestens zwei Köpfen den Anfang machen. */
const TRENNER: Array<{
  da: RegExp;
  teilen: (zeile: string, spalten: number) => string[];
  streng: boolean;
  satz?: boolean;
}> = [
  { da: /\t/, teilen: (z) => z.split('\t'), streng: false },
  { da: /;/, teilen: (z) => z.split(';'), streng: false },
  {
    da: /\|/,
    streng: false,
    // Striche am Rand gehören zu Markdown. In „Mara Testfeld | “ ist die letzte Zelle aber nur leer: es zählt, was zum Kopf passt.
    teilen: (z, n) => {
      const innen = z.replace(/^\s*\||\|\s*$/g, '').split('|');
      const arten = [innen, z.replace(/^\s*\|/, '').split('|'), z.replace(/\|\s*$/, '').split('|'), z.split('|')];
      return arten.find((l) => l.length === n) ?? innen;
    },
  },
  // „Name · Geburtsdatum · Ort“, „Name – …“, „Name / …“ (Fund der Privaten Akte, 23.12.2026): nur mit Leerzeichen daneben. Am Zeilenende ist
  // die letzte Zelle leer („Mara Testfeld –“).
  { da: / [·•∙](?: |$)/, teilen: (z) => mitEnde(z).split(/ [·•∙] /), streng: true },
  { da: / [–—-](?: |$)/, teilen: (z) => mitEnde(z).split(/ [–—-] /), streng: true, satz: true },
  { da: / \/(?: |$)/, teilen: (z) => mitEnde(z).split(/ \/ /), streng: true, satz: true },
  { da: /\S {2,}\S/, teilen: (z) => z.trim().split(/ {2,}/), streng: true },
  {
    da: /,/,
    streng: true,
    // „612,40 €“ ist eine Zelle, wenn die Zeile sonst mehr Zellen hätte als der Kopf.
    teilen: (z, n) => {
      const alle = z.split(',');
      return n && alle.length > n ? z.split(/(?<!\d),|,(?!\d{2}(?!\d))/) : alle;
    },
  },
];
const ohneRand = (t: string) => t.replace(/^[\s"'*_•·–-]+|[\s"'*_]+$/g, '');
/** Die Beschriftung am Ende eines Stücks (vor seinem Doppelpunkt) und was davor steht: hinter dem letzten Komma, sonst die letzten Wörter
 *  („0431 987654 Ansprechpartner“). Mitten im Satz („… sagte die Mutter:“) zählt ein Wort nicht als Beschriftung. */
function amEnde(stueck: string): { sorte: Sorte | null; davor: string; text: string } | null {
  const komma = stueck.lastIndexOf(','),
    nachKomma = ohneRand(stueck.slice(-80).slice(stueck.slice(-80).lastIndexOf(',') + 1));
  if (istKopf(nachKomma))
    return { sorte: sorteVon(nachKomma), davor: komma < 0 ? '' : stueck.slice(0, komma), text: nachKomma };
  const worte = [...stueck.slice(-80).matchAll(/\S+/g)],
    ab0 = Math.max(0, stueck.length - 80);
  for (let k = Math.max(1, worte.length - 4); k < worte.length; k++) {
    const ab = ab0 + worte[k].index!,
      text = ohneRand(stueck.slice(ab));
    if (/^(?:\p{Lu}|geb|e-)/u.test(text) && istKopf(text) && !/^[\p{Ll}-]+$/u.test(worte[k - 1][0]))
      return { sorte: sorteVon(text), davor: stueck.slice(0, ab), text };
  }
  return null;
}
const EIN_DATUM =
  /^\d{1,2}\. ?(?:\d{1,2}\. ?(?:\d{2,4})?|(?:Jan|Feb|Mär|Mrz|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)\p{L}*\.?(?: \d{2,4})?)(?!\d)/iu;
/** Anschrift oder Ort am Anfang des Werts: „Siedlung 12 bitte zahlen Sie …“ und „Husum, den 3. Mai 2026“ enden vor dem Satz, dem Betrag oder
 *  dem Datum. Klein geschrieben gehören nur Verbindungswörter und Hausnummern-Buchstaben dazu. */
function nurOrt(wert: string): string {
  const w = wert.split(/\s+/);
  let n = 0;
  for (; n < w.length; n++) {
    const x = w[n].replace(/[,;.]+$/, '');
    if (EIN_DATUM.test(w.slice(n).join(' ')) && !/^(?:des|der|vom)$/i.test(w[n - 1] ?? '')) break;
    if (/^(?:€|EUR|Euro)$/i.test(w[n + 1] ?? '') || /^\d+[.,]\d{2}$/.test(x)) break;
    if (
      /^\p{Ll}/u.test(x) &&
      !/^(?:[a-z]|am|an|auf|bei|beim|da|de|del|den|der|des|di|im|in|la|le|ob|of|op|the|und|unter|van|von|vor|zu|zum|zur)$/.test(
        x,
      ) &&
      !(n === 0 && w.length <= 3)
    )
      break;
  }
  // „Husum, den“: das Verbindungswort am Ende gehört zum Rest.
  while (n && n < w.length && /^\p{Ll}{2,}[,.]?$/u.test(w[n - 1])) n--;
  return w
    .slice(0, n)
    .join(' ')
    .replace(/[,;]+$/, '');
}
/** Eine Nummer, ein Datum oder eine E-Mail am Anfang des Werts; der Satz dahinter gehört nicht dazu. */
function nurZahl(wert: string, vorn: string): string {
  // „Tel.: 11. August 2026“: ein Datum ist nur hinter „geboren“ eine Angabe.
  if (EIN_DATUM.test(wert) && !/geb|birth|dob/i.test(vorn)) return '';
  const mail = /\S+@\S+/.exec(wert)?.[0];
  if (mail) return mail.replace(/[,;.)]+$/, '');
  const w = wert.split(/\s+/);
  let n = 0;
  while (n < w.length && (/\d/.test(w[n]) || /^(?:[/()+–-]+|\p{Lu}{1,4}|\p{Lu}\p{Ll}{2,8}\.?)$/u.test(w[n]))) n++;
  while (n && !/\d/.test(w[n - 1])) n--;
  return n ? w.slice(0, n).join(' ') : wert;
}
const NUR_ORT = /^(?:ort|city|town)$/iu;
function persoenlichDaneben(zeile: string, nr: number, zeilen: string[]): boolean {
  return [zeile, zeilen[nr - 1] ?? '', zeilen[nr + 1] ?? ''].some((z) =>
    z
      .slice(0, 400)
      .split(':')
      .slice(0, -1)
      .some((x) => {
        const e = amEnde(x);
        return Boolean(e?.sorte) && !NUR_ORT.test(e!.text) && !/^(?:kontakt|ansprech)/iu.test(e!.text);
      }),
  );
}
/** Satzende („Kornmarkt 7. Frist bis …“), nicht Abkürzung („St. James“), Tag („Straße des 17. Juni“) oder Titel („Prof. Ida …“, „Dipl. …“). */
const SATZENDE =
  /(?<=\d\p{L}?|\p{L}{4})(?<!(?<!\p{L})(?:Prof|Dipl|Priv|Habil|Univ|Theol|Phil))\.\s+(?!(?:Jan|Feb|Mär|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez))(?=\p{Lu})/iu;
/**
 * „Name: Mara Testfeld“ als gewöhnliche Zeile, auch mehrere hintereinander („Name: …, Telefon: …“, „Telefon: 0431 … Mieter: …“). Eine
 * Beschriftung reicht bis zum Doppelpunkt, ihr Wert bis zur nächsten Beschriftung. Kein Suchmuster über die ganze Zeile: die Zeit wächst nur
 * mit ihrer Länge.
 */
function ausBeschriftung(zeile: string, nr: number, zeilen: string[], orte?: Orte): string[] {
  const aus: string[] = [];
  for (const stueck of zeile.split(/[;|\t]/)) {
    const teile = stueck.split(':'),
      enden = teile.map(amEnde);
    for (let i = 0; i + 1 < teile.length; i++) {
      const sorte = enden[i]?.sorte;
      if (!sorte) continue;
      const vorn = enden[i]!.text;
      // „Ort: Turnhalle“ ist erst dann ein Wohnort, wenn daneben noch etwas Persönliches steht (wie in Tabellen).
      if (NUR_ORT.test(vorn) && !persoenlichDaneben(zeile, nr, zeilen)) continue;
      const werte = [teile[i + 1]];
      // Dahinter folgt noch eine Beschriftung: ihr Wort gehört nicht mehr zum Wert. Ist sie unbekannt, gilt beides.
      if (i + 2 < teile.length) {
        const naechste = enden[i + 1];
        if (naechste) werte[0] = naechste.davor;
        else if (werte[0].slice(0, 200).includes(',')) werte[0] = werte[0].slice(0, werte[0].lastIndexOf(','));
        else werte.push(werte[0].replace(/\s*\S+\s*$/, ''));
      }
      for (const roh of werte) {
        let wert = roh.slice(0, 200).split(SATZENDE)[0];
        wert = putzen(wert).replace(/^[\s"'*_]+|[\s"'*_.]+$/g, '');
        if (sorte === 'zahl') wert = nurZahl(wert, vorn);
        if (sorte === 'ort') wert = nurOrt(wert);
        if (passt(sorte, wert) && orte && sorte === 'ort' && istOrt(vorn, wert)) orte.add(wert);
        else if (passt(sorte, wert)) aus.push(wert);
        else if (sorte === 'name') {
          // „Name: Mara Testfeld wohnt in …“: die großgeschriebenen Wörter am Anfang.
          const name = /^\p{Lu}[\p{L}'’-]{1,30}(?: \p{Lu}[\p{L}'’-]{1,30}){1,3}(?![\p{L}])/u.exec(wert)?.[0];
          if (name && passt(sorte, name)) aus.push(name);
        }
        // „Mara Testfeld, Musterstadt“: jeder Teil für sich, sonst bliebe der Name allein an anderer Stelle lesbar.
        if (wert.includes(',')) for (const w of wert.split(',')) if (passt(sorte, w)) aus.push(putzen(w));
      }
    }
  }
  return aus;
}
/** Namen hinter und unter einer Beschriftung nach den Regeln aus Workflow PDF Pro (byte-gleich): „Name:“ und der Name in der nächsten Zeile. */
function namenNachPro(zeilen: string[]): string[] {
  const aus: string[] = [];
  const merke = (wert: string) => {
    aus.push(wert);
    return `⟦m${aus.length}⟧`;
  };
  // In Stücken mit einer Zeile Überlappung: ihre Zeit wächst mit der Länge des Textes.
  for (let ab = 0; ab < zeilen.length; ab += 199)
    namenAusBeschriftung(nameUnterFeld(zeilen.slice(ab, ab + 203).join('\n'), merke), merke);
  return aus.filter((w) => !w.includes('⟦') && !nurTitel(w));
}

/** Leerzeichen jeder Art gleich; Ortszeilen der App („[Absatz 3]“) zählen nicht. */
const zeilenVon = (text: string) =>
  text
    .replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, ' ')
    .split(/\r?\n/)
    .filter((z) => !/^\[[^\]|;\t]{1,40}\]$/.test(z));
/** Alles, was ein Text durch Beschriftungen verrät: in Zeilen und in Tabellen. */
export const angabenAusText = (text: string, orte?: Orte): string[] =>
  [...new Set([...angabenAusZeilen(text, orte), ...angabenAusTextTabelle(text, orte)])].slice(0, ANGABEN_MAX);
export function angabenAusZeilen(text: string, orte?: Orte): string[] {
  const zeilen = zeilenVon(text);
  return [
    ...new Set([...zeilen.flatMap((z, nr) => ausBeschriftung(z, nr, zeilen, orte)), ...namenNachPro(zeilen)]),
  ].slice(0, ANGABEN_MAX);
}
/** Tabellen, die als Text dastehen: Semikolon, Tab, senkrechte Striche (auch Markdown), Komma, mehrere Leerzeichen. */
export function angabenAusTextTabelle(text: string, orte?: Orte): string[] {
  const aus = new Set<string>(),
    zeilen = zeilenVon(text);
  for (const { da, teilen, streng, satz } of TRENNER) {
    let block: Zelle[] = [],
      spalten = 0,
      sorten: Sorte[] = [],
      /** Je Spalte, was ihr Kopf sagt. */
      koepfe: Array<Sorte | null> = [],
      /** Zeile der Köpfe; steht gleich hinter ihnen eine Leerzeile, dann wohl hinter jeder Zeile (`luftig`). */
      kopfzeile = -1,
      luftig = false,
      leer = false,
      /** Eine einzelne Zeile ohne Zellen stand dazwischen („Stand Mai“). */
      pause = false;
    const schluss = () => {
      if (block.length) for (const w of ausZellen(block, orte)) aus.add(w);
      block = [];
      spalten = 0;
      sorten = [];
      koepfe = [];
      kopfzeile = -1;
      luftig = false;
      leer = false;
      pause = false;
    };
    zeilen.forEach((zeile, r) => {
      // Trennzeile einer Markdown-Tabelle oder eine Leerzeile mitten darin.
      if (/^[\s|:+=-]*$/.test(zeile)) {
        if (spalten && !zeile.trim()) {
          if (r === kopfzeile + 1) luftig = true;
          else if (!luftig || !zeilen[r - 1]?.trim()) leer = true;
        }
        return;
      }
      const zellen = da.test(zeile)
        ? teilen(zeile, spalten)
            .slice(0, ZELLEN_MAX)
            .map((x) =>
              x
                .trim()
                .replace(/^(["'*_]+)([\s\S]*)\1$/, '$2')
                .trim(),
            )
        : [];
      if (zellen.length < 2) {
        // Kommas stehen in jedem Satz: dort ist die Tabelle zu Ende.
        if (!spalten || pause || da.source === ',') return schluss();
        pause = true;
        return;
      }
      if (streng && zellen.filter(istKopf).length >= 2 && zellen.some(sorteVon)) schluss();
      else if (streng && !spalten) return;
      // „ – “ und „ / “ stehen auch in gewöhnlichen Sätzen. Nach einer Leerzeile zählt eine Zeile deshalb nur, wenn sie wie eine Zeile der
      // Tabelle aussieht, im Zweifel ja: sonst gingen Namen im Klartext hinaus (HS-WPP, 28.12.2026). Eine Zeile, die nicht so aussieht, beendet
      // die Tabelle nicht, dahinter kann sie weitergehen.
      else if (((leer && satz) || pause) && !wieEineZeile(zellen, koepfe)) {
        if (!pause) return;
        schluss();
        if (streng) return;
      }
      leer = pause = false;
      const neu = zellen.map(sorteVon).filter((x): x is Sorte => Boolean(x));
      if (neu.length) sorten = [...new Set([...sorten, ...neu])];
      // Eine Zelle fehlt oder ist zu viel: welche, sagt die Zeile nicht. Dann gilt jede Zelle, die zu irgendeinem Kopf passt.
      else if (spalten > 2 && zellen.length !== spalten)
        for (const x of zellen) if (sorten.some((k) => passt(k, x))) aus.add(putzen(x));
      if (!spalten) {
        kopfzeile = r;
        koepfe = zellen.map(sorteVon);
      }
      spalten ||= zellen.length;
      zellen.forEach((x, c) => {
        if (x) block.push({ r: r + 1, c: c + 1, text: x });
      });
    });
    schluss();
  }
  return [...aus].slice(0, ANGABEN_MAX);
}
