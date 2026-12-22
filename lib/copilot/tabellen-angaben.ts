// Familienbüro Pro: Co-Pilot · persönliche Angaben, die nur die Beschriftung verrät (Durchsicht vom 22.12.2026).
// „Testfeld“ allein in einer Zelle erkennt keine Maske; dass darüber „Name“ steht (oder links daneben), sagt es. Gelesen wird nur auf dem
// Gerät: Kopfzeile über einer Spalte, Beschriftung links, und im Schreibprogramm Beschriftungen als eigene Absätze (Tabellenzellen).
// Reine Rechnung, kein Netz, kein DOM (Probe test/unit/tabellen-angaben.test.ts).
import { istFirma } from '../../familienbuero/wpp-maske/pro-copilot-vorbereiten.mjs';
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

const ZELLE = /^([A-Z]{1,3})(\d+)$/;
const spalte = (s: string) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

type Zelle = { r: number; c: number; text: string };
function ausZellen(orte: Zelle[]): string[] {
  const zelle = new Map<string, string>(),
    spalten = new Map<number, number[]>(),
    zeilen = new Map<number, number[]>();
  for (const { r, c, text } of orte) {
    zelle.set(`${r},${c}`, text);
    spalten.set(c, [...(spalten.get(c) || []), r]);
    zeilen.set(r, [...(zeilen.get(r) || []), c]);
  }
  const aus: string[] = [];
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
    if (rechts && passt(sorte, zelle.get(`${o.r},${rechts}`)!)) aus.push(putzen(zelle.get(`${o.r},${rechts}`)!));
    // Kopfzeile: alles darunter, bis zur nächsten Beschriftung. Steht direkt darunter eine, ist es ein Formular mit Beschriftung links.
    for (const r of (spalten.get(o.c) || []).filter((x) => x > o.r).sort((a, b) => a - b)) {
      const text = zelle.get(`${r},${o.c}`)!;
      if (sorteVon(text)) break;
      if (passt(sorte, text)) aus.push(putzen(text));
    }
  }
  return aus;
}

/** Schreibprogramm: jede Tabellenzelle ist ein eigener Absatz. Eine Reihe von Köpfen, danach die Werte in derselben Reihenfolge. */
function ausAbsaetzen(teile: Teil[]): string[] {
  const aus: string[] = [],
    t = teile.map((x) => x.text);
  for (let i = 0; i < t.length; i++) {
    if (!istKopf(t[i])) continue;
    let n = 1;
    while (i + n < t.length && istKopf(t[i + n])) n++;
    const sorten = t.slice(i, i + n).map(sorteVon);
    if (sorten.some(Boolean)) {
      for (let z = i + n; z < t.length && !istKopf(t[z]); z += n) {
        const reihe = sorten.map((s, k) => ({ s, w: t[z + k] ?? '' })).filter((x) => x.s);
        const gut = reihe.filter((x) => passt(x.s!, x.w));
        // Mehrere Köpfe: die Tabelle endet, wo die Reihe nicht mehr passt. Ein Kopf allein: nur der eine Wert danach.
        if (!gut.length || (z > i + n && gut.length < reihe.length)) break;
        aus.push(...gut.map((x) => putzen(x.w)));
        if (n === 1) break;
      }
    }
    i += n - 1;
  }
  return aus;
}

export const ANGABEN_MAX = 2000;
/** So viele Zellen einer Zeile zählen: jede wird mit jeder verglichen, 20 000 in einer Zeile hielten die App über eine Minute an. */
const ZELLEN_MAX = 300;
/** Werte aus Tabellen, die ihre Beschriftung als persönlich ausweist. Sie gelten danach überall: auch in der Frage und einzeln gelesen. */
export function angabenAusTabelle(teile: Teil[]): string[] {
  const zellen = teile.flatMap((t): Zelle[] => {
    const m = ZELLE.exec(t.ort);
    return m ? [{ r: Number(m[2]), c: spalte(m[1]), text: t.text }] : [];
  });
  return [...new Set(zellen.length ? ausZellen(zellen) : ausAbsaetzen(teile))].slice(0, ANGABEN_MAX);
}

/** Trennzeichen einer Tabelle, die als Text dasteht. Komma und Leerzeichen kommen auch in Sätzen vor: dort muss eine Zeile aus
 *  mindestens zwei Köpfen den Anfang machen. */
const TRENNER: Array<{ da: RegExp; teilen: (zeile: string, spalten: number) => string[]; streng: boolean }> = [
  { da: /\t/, teilen: (z) => z.split('\t'), streng: false },
  { da: /;/, teilen: (z) => z.split(';'), streng: false },
  { da: /\|/, teilen: (z) => z.replace(/^\s*\||\|\s*$/g, '').split('|'), streng: false },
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
/**
 * „Name: Mara Testfeld“ als gewöhnliche Zeile, auch mehrere hintereinander („Name: …, Telefon: …“). Eine Beschriftung reicht vom letzten
 * Trennzeichen bis zum Doppelpunkt, ihr Wert bis zur nächsten Beschriftung. Kein Suchmuster über die ganze Zeile: die Zeit wächst nur mit ihrer Länge.
 */
function ausBeschriftung(zeile: string): string[] {
  const aus: string[] = [];
  for (const stueck of zeile.split(/[;|\t]/)) {
    const teile = stueck.split(':');
    for (let i = 0; i + 1 < teile.length; i++) {
      const vorn = teile[i].slice(-80),
        sorte = sorteVon(vorn.slice(vorn.lastIndexOf(',') + 1).replace(/^[\s"'*_•·–-]+|[\s"'*_]+$/g, ''));
      if (!sorte) continue;
      let wert = teile[i + 1].slice(0, 200);
      // Dahinter folgt noch eine Beschriftung: ihr Wort gehört nicht mehr zum Wert.
      if (i + 2 < teile.length && wert.includes(',')) wert = wert.slice(0, wert.lastIndexOf(','));
      // Am Satzende ist Schluss („Kornmarkt 7. Frist bis …“), nicht an Abkürzungen („St. James“) oder einem Tag („Straße des 17. Juni“).
      wert = wert.split(
        /(?<=\d\p{L}?|\p{L}{4})\.\s+(?!(?:Jan|Feb|Mär|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez))(?=\p{Lu})/u,
      )[0];
      wert = putzen(wert).replace(/^[\s"'*_]+|[\s"'*_.]+$/g, '');
      if (passt(sorte, wert)) aus.push(wert);
      else if (sorte === 'name') {
        // „Name: Mara Testfeld wohnt in …“: die großgeschriebenen Wörter am Anfang.
        const name = /^\p{Lu}[\p{L}'’-]{1,30}(?: \p{Lu}[\p{L}'’-]{1,30}){1,3}(?![\p{L}])/u.exec(wert)?.[0];
        if (name && passt(sorte, name)) aus.push(name);
      }
      // „Mara Testfeld, Musterstadt“: jeder Teil für sich, sonst bliebe der Name allein an anderer Stelle lesbar.
      if (wert.includes(',')) for (const w of wert.split(',')) if (passt(sorte, w)) aus.push(putzen(w));
    }
  }
  return aus;
}

/** Dasselbe für Tabellen, die als Text dastehen: Semikolon, Tab, senkrechte Striche (auch Markdown), Komma, mehrere Leerzeichen. */
export function angabenAusText(text: string): string[] {
  const aus = new Set<string>(),
    // Leerzeichen jeder Art gleich, Ortszeilen der App („[Absatz 3]“) zählen nicht.
    zeilen = text
      .replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, ' ')
      .split(/\r?\n/)
      .filter((z) => !/^\[[^\]|;\t]{1,40}\]$/.test(z));
  for (const z of zeilen) for (const w of ausBeschriftung(z)) aus.add(w);
  for (const { da, teilen, streng } of TRENNER) {
    let block: Zelle[] = [],
      spalten = 0,
      sorten: Sorte[] = [];
    const schluss = () => {
      if (block.length) for (const w of ausZellen(block)) aus.add(w);
      block = [];
      spalten = 0;
      sorten = [];
    };
    zeilen.forEach((zeile, r) => {
      // Trennzeile einer Markdown-Tabelle oder eine Leerzeile mitten darin.
      if (/^[\s|:+=-]*$/.test(zeile)) return;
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
      if (zellen.length < 2) return schluss();
      if (streng && zellen.filter(istKopf).length >= 2 && zellen.some(sorteVon)) schluss();
      else if (streng && !spalten) return;
      const neu = zellen.map(sorteVon).filter((x): x is Sorte => Boolean(x));
      if (neu.length) sorten = [...new Set([...sorten, ...neu])];
      // Eine Zelle fehlt oder ist zu viel: welche, sagt die Zeile nicht. Dann gilt jede Zelle, die zu irgendeinem Kopf passt.
      else if (spalten > 2 && zellen.length !== spalten)
        for (const x of zellen) if (sorten.some((k) => passt(k, x))) aus.add(putzen(x));
      spalten ||= zellen.length;
      zellen.forEach((x, c) => {
        if (x) block.push({ r: r + 1, c: c + 1, text: x });
      });
    });
    schluss();
  }
  return [...aus].slice(0, ANGABEN_MAX);
}
