// Familienbüro Pro: Co-Pilot · Straßen, die die gepinnte Maske nicht erkennt (Leck, gefunden in Private Akte, Datei-Organizer und
// Familienakte, 22.12.2026). Sie kennt nur Straßen, deren Straßenwort klein angehängt ist („Fliederweg 17“). „Karl-von-Ossietzky-Straße 5“,
// „Lange Straße 7“, „Platz der Republik 1“, „Kornmarkt 7“ und „Am Alten Markt 7“ blieben lesbar.
// Vorlagen: Datei-Organizer #234 (`strassenWerte`), Familienakte #471 @ 41ac79c (`STRASSE_SATZ_RE`, `KEINE_STRASSE`).
// Gelesen wird Wort für Wort von der Hausnummer nach vorn, höchstens sechs Wörter weit. Kein Muster über mehrere Wörter: das hielte bei
// langen Ketten an.
const STRASSENWORT =
  /^(?:straße|strasse|str\.?|weg|allee|platz|gasse|ring|damm|ufer|chaussee|stieg|steig|pfad|promenade|wall|graben|stiege|twiete|markt|hof|kai|kamp)$/i;
const STRASSENENDE =
  /^(?:straße|strasse|str\.?|weg|allee|platz|gasse|ring|damm|ufer|chaussee|stieg|steig|pfad|promenade|wall|graben|stiege|twiete|markt|hof|brücke|tor|berg|park|kai|zeile|siedlung|kamp|hang|höhe|garten|passage|winkel|feld|wiese|grund|tal|blick)$/i;
const HAUSNUMMER = /^(\d{1,4}[a-z]?(?:[-/]\d{1,4}[a-z]?)?)([,.;:)\]!?"“‘’]*)$/i;
const ZAEHLT_ETWAS =
  /^(?:%|€|euro|eur|uhr|prozent|tage?n?|wochen?|monate?n?|jahre?n?|stück|mal|km|m|cm|kg|meter|grad|minuten?|stunden?|sekunden?|personen|punkte|plätze)(?!\p{L})/iu;
const NAMENSTEIL = /^\p{Lu}[\p{L}.'’-]*$/u;
const KLEINTEIL = /^(?:von|van|vom|zu|zum|zur|de|der|den|dem|des|am|an|im|in|auf|bei|beim|nach|unter|und)$/i;
const VOR_KEIN_NAME =
  /^(?:der|die|das|den|dem|des|ein|eine|einen|einem|einer|kein|keine|keinen|auf|in|im|am|an|um|zu|zum|zur|von|vom|bei|beim|mit|für|und|oder|nach|dieser|diese|diesen|diesem|jeder|jede|jeden|ihr|ihre|ihren|unser|unsere|mein|meine|sein|seine|welche|welcher|erster|erste|zweiter|dritter|letzter|nächster|herr|herrn|frau|familie|straße|strasse|anschrift|adresse|wohnhaft|tabelle|spalte|zeile|seite|punkt|reihe|nummer|abschnitt)$/i;
const ANGEHAENGT = /^\p{Lu}\p{L}{2,}(?:str|stieg|pfad|promenade|wall|graben|twiete|stiege|kamp|winkel|hof|markt)$/iu;
const NUR_EIN_WORT =
  /(?:^(?:an|ab|auf|um|ein|aus|zu|über|wieder|kosten|preis|temperatur)stieg|bahnhof|friedhof|innenhof|hinterhof|schulhof|pausenhof|gerichtshof|bauhof|betriebshof|supermarkt|baumarkt|arbeitsmarkt|aktienmarkt|flohmarkt|wochenmarkt|weihnachtsmarkt|getränkemarkt|verbrauchermarkt|fachmarkt|elektromarkt|gartenmarkt|erdwall|schutzwall|lehrpfad|dateipfad|blickwinkel|neigungswinkel|kurswinkel)$/iu;
/** „Zahlungs-Weg 3“, „Dienst-Weg 4“, „Park-Platz 12“ sind keine Anschriften. */
const SACHWORT =
  /(?:^(?:park|sitz|arbeits|steh|stell|lager|spiel|sport)|(?:ungs|eits|ions|täts|dienst|schul|rechts))-\p{L}+$/iu;
/** „Am Alten Markt 7“: das Vorwort, davor beginnt die Straße. */
const VORWORT = /^(?:am|im|zum|zur|beim|unterm|überm)$/i;
const VORWORT_ZWEI = /^(?:an|in|auf|hinter|unter|vor|bei) (?:der|den|dem)$/i;
/** Zählt nach „Im …“, „In der …“, „Zur …“ etwas anderes als Häuser. */
const KEINE_STRASSE = new Set(
  'anlage anlagen tabelle abbildung abb zeile spalte seite fassung klasse gruppe stufe woche kalenderwoche regel summe höhe jahr jahre monat monate tag tage quartal ziffer nummer nr punkt abschnitt absatz paragraf paragraph kapitel phase runde version folge etage stock reihe rang platz band heft ausgabe artikel position pos teil schritt fall alter umfang wert betrag jänner januar februar märz april mai juni juli august september oktober november dezember montag dienstag mittwoch donnerstag freitag samstag sonntag minute minuten stunde stunden prozent euro raum zimmer gleis halle bereich haus wohnung rechnung vertrag brief schreiben bescheid paket termin kurs saal bus linie zug tisch nächsten letzten ersten frage antwort aufgabe übung folie blatt zelle feld bild datei dokument bahnhof frühjahr sommer herbst winter abend morgen mittag nachmittag vormittag anfang ende beispiel einkauf lager ordner falle durchschnitt schnitt mittel test werk system programm zeitraum semester preis gesamt ergebnis angebot auftrag spiel training urlaub paragrafen'.split(
    ' ',
  ),
);
const SACHENDE =
  /(?:nummer|datum|zeichen|seite|jahr|tag|woche|monat|rechnung|vertrag|klasse|gruppe|stufe|anlage|tabelle|raum|zimmer|ung|heit|keit|schaft)$/i;
const TAG = /^\d{1,2}\.$/;
/** Postleitzahl und Ort, schon verdeckt oder noch nicht, in derselben oder der nächsten Zeile. */
const ORT_DAHINTER = /^[ \t]*[,|·]?[ \t]*\n?[ \t]*(?:⟦ORT-\d+⟧|(?:D-)?\d{5}[ \t]+\p{Lu})/u;
/** Ein Platzhalter ⟦…⟧ mitten in der Straße („⟦m1⟧-Weg“): ein bekannter Name steckt darin. */
const PLATZHALTER = /⟦[^⟦⟧]*⟧/g;

type Wort = { t: string; ab: number; bis: number; neueZeile: boolean };

export type Strasse = { ab: number; bis: number; name: string };

/** Alle Straßen mit Hausnummer; `name` ist die Straße ohne die Nummer. */
export function strassenFinden(text: string): Strasse[] {
  if (!/\d/.test(text)) return [];
  const w: Wort[] = [];
  let vorher = 0;
  for (const m of text.matchAll(/\S+/g)) {
    const ab = m.index!,
      neueZeile = text.slice(vorher, ab).includes('\n');
    vorher = ab + m[0].length;
    // „Straße5“, „Str.12“ zählen wie mit Leerzeichen.
    const geklebt = m[0].length < 90 ? /^(\D{3,80})(\d{1,4}[a-z]?[,.;:)!?"“]*)$/i.exec(m[0]) : null;
    if (geklebt && /(?:straße|strasse|str\.|weg|allee|platz|gasse|ring|damm|ufer)$/i.test(geklebt[1])) {
      const mitte = ab + geklebt[1].length;
      w.push({ t: geklebt[1], ab, bis: mitte, neueZeile }, { t: geklebt[2], ab: mitte, bis: vorher, neueZeile: false });
    } else w.push({ t: m[0], ab, bis: vorher, neueZeile });
  }
  const offen = (t: string) => t.replace(/^[("„‚'“[]+/, '');
  /** Gehört Wort i ohne Unterbrechung zu Wort i + 1? Gleiche Zeile und Spalte, oder Trennstrich am Zeilenende. */
  const haengt = (i: number) =>
    i >= 0 && !/^[([]/.test(w[i + 1].t) && (w[i + 1].neueZeile ? w[i].t.endsWith('-') : w[i + 1].ab - w[i].bis < 3);
  const aus: Strasse[] = [];
  for (let i = 1; i < w.length; i++) {
    const nr = w[i].t.length < 24 && !w[i].neueZeile ? HAUSNUMMER.exec(w[i].t) : null;
    if (!nr || w[i].ab - w[i - 1].bis > 2) continue;
    let bis = w[i].ab + nr[1].length;
    const naechstes = w[i + 1];
    if (!nr[2] && naechstes && !naechstes.neueZeile) {
      if (ZAEHLT_ETWAS.test(naechstes.t)) continue;
      // „3 von 4“, „3 bis 5“
      if (/^(?:von|bis)$/i.test(naechstes.t) && /^\d+[,.;:)]*$/.test(w[i + 2]?.t ?? '')) continue;
      if (/^[a-z][,.;:)]*$/i.test(naechstes.t)) bis = naechstes.ab + 1;
      else if (/^[-/]$/.test(naechstes.t) && w[i + 2] && /^\d{1,4}[a-z]?[,.;:)]*$/i.test(w[i + 2].t))
        bis = w[i + 2].ab + /^\d+[a-z]?/i.exec(w[i + 2].t)![0].length;
    }
    // „Lange Straße Nr. 7“
    const nrWort = /^(?:nr\.?|hausnr\.?|hausnummer)$/i.test(w[i - 1].t) && i > 1 && haengt(i - 2);
    const j = nrWort ? i - 2 : i - 1,
      // Sehr lange Wörter sind keine Straßen; angesehen wird höchstens ihr Ende.
      letztes = offen(w[j].t.length > 160 ? w[j].t.slice(-160) : w[j].t),
      strich = letztes.lastIndexOf('-');
    let start = -1;
    // „Ernst-Reuter-Haus 4“ zählt erst ab zwei Strichen, „Reihen-Haus 4“ nicht.
    const ende = letztes.slice(strich + 1),
      hausname = /^haus$/i.test(ende) && letztes.indexOf('-') < strich;
    if (strich > 0 && (hausname || STRASSENENDE.test(ende))) {
      const davor = letztes.slice(0, strich);
      if ((/\p{L}{2}/u.test(davor) || davor.includes('⟧')) && !SACHWORT.test(letztes)) start = j;
    } else if (ANGEHAENGT.test(letztes) && !NUR_EIN_WORT.test(letztes)) start = j;
    else if (STRASSENWORT.test(letztes)) {
      // „Lange Straße“, „Karl von Ossietzky Straße“, „Karl-Marx-⏎Straße“: höchstens vier Wörter davor
      for (let k = j - 1; k >= 0 && k >= j - 4 && haengt(k); k--) {
        const t = offen(w[k].t);
        if (t.length > 60) break;
        const ganz = !t.endsWith('.') || /^\p{Lu}\p{L}{0,3}\.$/u.test(t);
        if (NAMENSTEIL.test(t) && !VOR_KEIN_NAME.test(t) && ganz) start = k;
        else if (!KLEINTEIL.test(t) || start < 0) break;
        if (t !== w[k].t) break;
      }
    }
    const kurz = parseInt(nr[1], 10) < 1000,
      wortDa = !nrWort && NAMENSTEIL.test(letztes) && letztes.length < 60;
    if (start < 0 && kurz && wortDa)
      // „Straße des 17. Juni“, „Platz der Einheit“, „Allee am Alten Hafen“: bis zum Straßenwort nur Namensteile
      for (let k = j; k >= 0 && k >= j - 6 && haengt(k); k--) {
        const t = offen(w[k].t);
        if (k < j - 1 && STRASSENWORT.test(t)) {
          if (/^\p{Lu}/u.test(t) && KLEINTEIL.test(w[k + 1].t)) start = k;
          break;
        }
        if (t.length > 60 || (!NAMENSTEIL.test(t) && !KLEINTEIL.test(t) && !TAG.test(t))) break;
      }
    if (start < 0 && kurz && wortDa && letztes.length > 1 && !letztes.endsWith('.'))
      // „Am Alten Markt 7“, „In der Au 14b“: Vorwort und höchstens drei Namensteile
      for (let k = j; k >= 0 && k >= j - 3 && haengt(k); k--) {
        const t = offen(w[k].t),
          zwei = k > 0 && haengt(k - 1) ? `${offen(w[k - 1].t)} ${t}` : '';
        if (k < j && VORWORT.test(t)) {
          start = k;
          break;
        }
        if (k < j && VORWORT_ZWEI.test(zwei)) {
          start = k - 1;
          break;
        }
        if (t.length > 60 || !NAMENSTEIL.test(t) || KEINE_STRASSE.has(t.toLocaleLowerCase('de')) || SACHENDE.test(t))
          break;
      }
    if (start < 0 && wortDa && ORT_DAHINTER.test(text.slice(bis, bis + 40)))
      // „Schloßberg 3, 24103 Kiel“: der Ort dahinter macht jedes große Wort zur Straße
      for (let k = j; k >= 0 && k >= j - 2 && haengt(k); k--) {
        const t = offen(w[k].t);
        if (
          t.length > 60 ||
          !NAMENSTEIL.test(t) ||
          VOR_KEIN_NAME.test(t) ||
          KEINE_STRASSE.has(t.toLocaleLowerCase('de'))
        )
          break;
        start = k;
      }
    if (start < 0) continue;
    const ab = w[start].ab + (w[start].t.length - offen(w[start].t).length);
    aus.push({ ab, bis, name: text.slice(ab, w[j].bis) });
  }
  return aus;
}

const R = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Ersetzt sie im schon verdeckten Text. `merke` liefert den Platzhalter zu einem Wert, `bekannt` nennt die Anschriften aus früheren
 * Texten: ihre Straße gilt auch ohne Hausnummer. `bleibt` sagt, was freigegeben ist.
 */
export function strassenVerdecken(
  text: string,
  merke: (wert: string) => string,
  bekannt: string[] = [],
  bleibt: (wert: string) => boolean = () => false,
): string {
  // „Treffpunkt Berliner Platz 3“: freigegeben sein kann auch nur das Ende.
  const frei = (wert: string) => {
    const teile = wert.split(/\s+/);
    return teile.some((_, i) => bleibt(teile.slice(i).join(' ')));
  };
  const funde = strassenFinden(text),
    namen = new Set<string>();
  let aus = '',
    ab = 0;
  for (const f of funde) {
    if (f.ab < ab) continue;
    const wert = text.slice(f.ab, f.bis);
    if (frei(wert) || frei(f.name)) continue;
    aus += text.slice(ab, f.ab) + merke(wert);
    ab = f.bis;
    namen.add(f.name);
  }
  aus += text.slice(ab);
  for (const b of bekannt) {
    const f = strassenFinden(b)[0];
    if (f && f.ab === 0 && !frei(b) && !frei(f.name)) namen.add(f.name);
  }
  const suche = [...namen]
    .filter((n) => !/[⟦⟧]/.test(n) && aus.includes(n))
    .sort((a, b) => b.length - a.length)
    .map(R);
  if (!suche.length) return aus;
  // Nie in einem Platzhalter: der Text zerfällt vorher an ihnen.
  const re = new RegExp(`(?<![\\p{L}\\p{N}-])(?:${suche.join('|')})(?![\\p{L}\\p{N}-])`, 'gu');
  let bisher = '',
    q = 0;
  for (const m of aus.matchAll(PLATZHALTER)) {
    bisher += aus.slice(q, m.index).replace(re, (x) => merke(x)) + m[0];
    q = m.index! + m[0].length;
  }
  return bisher + aus.slice(q).replace(re, (x) => merke(x));
}
