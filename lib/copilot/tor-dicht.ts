// Familienbüro Pro: Co-Pilot · das Tor der Familienakte, auf jedem Weg dicht (Fund in Workflow PDF Pro, 22.12.2026).
// Die Maske (mit Pin, hier nie geändert) lässt einen Text ganz unverdeckt stehen, wenn sie ihn für schon verdeckt hält: Kopfzeile
// ⟦PSEUDONYMISIERT …⟧ oder drei Platzhalter ⟦WORT-n⟧. Beides kann in einem fremden Dokument oder in einer Frage stehen. Vor
// der Maske ist hier jeder Text Klartext, eigene Platzhalter kommen darin nicht vor – darum werden alle ⟦…⟧ zu ‹…›.
// Dazu die Vorbereitung aus Workflow PDF Pro (dreifach abgenommen, byte-gleich unter familienbuero/wpp-maske/): unsichtbare Trenner und
// besondere Leerzeichen, Namen in Dateinamen und zusammengeschrieben, Versicherten- und Kartennummern, eigene Nummern anders gegliedert.
// Dazu eigene Regeln (Durchsicht vom 22.12.2026):
//   · Jede Angabe und jede Schreibweise bekommt ihren EIGENEN Platzhalter. Der feste (⟦ICH-1⟧) steht nur für den Namen selbst; sonst käme
//     statt der Telefonnummer der Name zurück.
//   · Verglichen wird am geglätteten Text (Striche, Leerzeichen, Zeilentrenner), zurück kommt die Schreibweise des Dokuments.
//   · Von der KI leicht veränderte Platzhalter ([NAME-1], ⟦name_1⟧) werden erkannt, alle übrigen gemeldet.
import { claudeTor, freigabeSatz, istFreigegeben } from '../../familienbuero/maske/lib/claude-tor.ts';
import { icdGruppe, istPseudonymisiert, namensTeile, type MaskeProfil } from '../../familienbuero/maske/lib/maske.ts';
import { istStopp } from '../../familienbuero/maske/lib/namensmuster.ts';
import type { Pseudonymisierer } from '../../familienbuero/maske/lib/ki-auftrag.ts';
import {
  dateiNamen,
  ebnen,
  geklebteNamen,
  nummernFinden,
  nieName,
  nurTitel,
  titelWort,
  werteVerdecken,
} from '../../familienbuero/wpp-maske/pro-copilot-vorbereiten.mjs';
import type { Tor } from '../kikern/lauf';
import { fremdeAngaben } from './fremd';
import { strassenVerdecken } from './strassen';
import { netzBauen, type Gedaechtnis, type Netz } from './netz';
import { angabenAusText, type Orte } from './tabellen-angaben';
import { telefoneVerdecken } from './telefon';

const BESONDERES_LEER = /([\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000])/;
/** Ohne unsichtbare Trenner, Umlaute zusammengesetzt, Zeilentrenner als Zeilenumbruch. Striche und besondere Leerzeichen bleiben. */
const sichtbar = (text: string) =>
  text
    .split(BESONDERES_LEER)
    .map((x, i) => (i % 2 ? x : ebnen(x)))
    .join('')
    .replace(/[\u2028\u2029\u0085]/g, '\n');
/** Zeichen für Zeichen (gleiche Länge): alle Striche „-“, alle Leerzeichen gleich. Der Gedankenstrich nur zwischen Buchstaben oder Ziffern. */
const gleichLang = (text: string) =>
  text
    .replace(new RegExp(BESONDERES_LEER, 'g'), ' ')
    .replace(/[\u2010\u2011\u2012\u2212\ufe58\ufe63\uff0d]/g, '-')
    .replace(/(?<=[\p{L}\p{N}])[\u2013\u2014](?=[\p{L}\p{N}])|(?<=\d ?)[\u2013\u2014](?= ?\d)/gu, '-');
export const glaetten = (text: string) => gleichLang(sichtbar(text));
const ohneKlammern = (text: string) => text.replace(/⟦/g, '‹').replace(/⟧/g, '›');
export const entschaerfen = (text: string) => ohneKlammern(glaetten(text));
/** Auf dem Gerät stehen fremde Platzhalter wieder so da wie im Dokument (sonst änderte ein Vorschlag ihre Klammern). */
const zurueckKlammern = (text: string) => text.replace(/‹([A-Z][A-Z0-9_]*-\d+|PSEUDONYMISIERT[^‹›\n]*)›/g, '⟦$1⟧');

/** Etwas, das immer verdeckt wird. `token`: der feste Platzhalter, nur für den Namen eines Eintrags. */
export type Begriff = {
  wert: string;
  art: string;
  token?: string;
  /** Teil eines Namens: wird nicht noch einmal zusammengeschrieben gesucht (`false`: ein Nachname, der schon). */
  teil?: boolean;
  /** Ein Ort: verdeckt wird nur genau diese Wendung, so geschrieben („Essen“, nicht „essen“ und nicht „das Essen“). */
  ort?: boolean;
};
/** Das Profil der Maske, dazu Orte, die der Text durch eine Beschriftung verrät („Wohnort: Essen“). */
export type ProfilMitOrten = MaskeProfil & { orte?: string[] };
/** Ein einzelnes Wort hinter einem Artikel ist kein Ort: „das Essen“, „die Halle“, „beim Essen“. Nur in derselben Zeile: in einer Tabelle endet
 *  die Zeile davor mit „kein“, und „Husum“ bliebe lesbar. */
const ARTIKEL_DAVOR =
  /(?:^|[^\p{L}])(?:der|die|das|dem|den|des|ein(?:e[rmns]?)?|kein(?:e[rmns]?)?|(?:mein|dein|sein|ihr|unser|euer|eur)(?:e[rmns]?)?|jede[rmns]?|diese[rmns]?|alle[rmns]?|beim|vom|zum|zur|am|im|ans|ins) $/iu;
const ortHier = (text: string, ab: number, wert: string) =>
  /\s/.test(wert.trim()) || !ARTIKEL_DAVOR.test(text.slice(Math.max(0, ab - 12), ab));
/** Steht dieser Ort lesbar im Text? Nur so geschrieben, als ganzes Wort und nicht hinter einem Artikel. */
export function ortLesbar(text: string, wert: string): boolean {
  for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${formel(wert)}(?![\\p{L}\\p{N}])(?![^⟦⟧]*⟧)`, 'gu')))
    if (ortHier(text, m.index!, m[0])) return true;
  return false;
}
/** Ein Platzhalter für einen Ort ohne Zahl. */
export const istOrtsangabe = (token: string, wert: string) => token.startsWith('⟦ORT-') && !/\d/.test(wert);
/** Eine Anrede ist kein Teil des Namens. Gälte „Herr“ aus „Herr Levke Osterloh“ als einer, wäre ab da jeder Text mit „Herr“ gesperrt. */
const ANREDE = /^(?:(?:Sehr geehrter? |Lieber? )?(?:Herrn?|Frau|Familie|Eheleute|Mr\.?|Mrs\.?|Ms\.?)\s+)+(?=\S)/i;
const NUR_ANREDE = /^(?:Herrn?|Frau|Familie|Eheleute|Mr\.?|Mrs\.?|Ms\.?)$/i;
const KEIN_VORNAME = new Set('Am An Im In Zu Da De Di Du Le La El Dr Hr Fr Ob So Wo Er Es Ab Um'.split(' '));
const ziffern = (w: string) => (w.match(/\d/g) || []).length;
function artVon(wert: string, sonst: string) {
  const w = glaetten(wert).trim();
  if (w.includes('@')) return 'MAIL';
  if (!/\d/.test(w)) return sonst;
  if (/^[A-Z]{2}\d{2} ?[A-Z0-9]{4}/.test(w)) return 'IBAN';
  if (/^(?:\d{1,2}\. ?\d{1,2}\. ?\d{2,4}|\d{4}-\d{2}-\d{2})$/.test(w)) return 'GEBURTSDATUM';
  if (/^(?:\+|0)[\d ()/-]{6,}$/.test(w)) return 'TELEFON';
  if (/\p{L}{3}.*\d/u.test(w)) return 'ADRESSE';
  return 'NUMMER';
}
/** Länger als eine Anschrift samt Name; ab hier wird eine Angabe zerlegt. */
const LANGE_ANGABE = 300;
/** Alles, was aus Profil und Dokument bekannt ist, als einzelne Begriffe. Freigegebenes fehlt. */
export function begriffeVon(profil: ProfilMitOrten, frei: string[]): Begriff[] {
  const satz = freigabeSatz(frei.map(glaetten).flatMap((f) => [f, f.replace(/-/g, ' ')])),
    nie = new Set([...(profil.nieVerdecken || []), ...profil.stellen].map((x) => x.trim().toLocaleLowerCase('de')));
  const aus = new Map<string, Begriff>();
  const dazu = (b: Begriff) => {
    if (b.wert.length > LANGE_ANGABE) {
      // Ein ganzer Absatz als Angabe: jede Zeile, jeder Satzteil für sich. Am Stück scheiterte das Suchmuster (ab etwa 10 000 Zeichen).
      for (const teil of b.wert.split(/[\n,;]+/))
        for (const wert of teil.match(
          new RegExp(`\\S(?:[^]{0,${LANGE_ANGABE - 2}}\\S)?(?!\\S)|\\S{1,${LANGE_ANGABE}}`, 'g'),
        ) || [])
          // Kurze Teile nur, wenn sie ein Name, ein Kürzel oder eine Nummer sein können („Bo“, „A7“, „77“).
          if (wert.trim().length >= 4 || /^[\p{Lu}\p{N}]./u.test(wert.trim()))
            dazu({ wert, art: artVon(wert, b.art), teil: b.teil });
      return;
    }
    const wert = glaetten(b.wert).trim(),
      k = wert.toLocaleLowerCase('de');
    if (NUR_ANREDE.test(wert)) return;
    if (wert.length >= 2 && !aus.has(k) && !nie.has(k) && !istFreigegeben(wert, satz)) aus.set(k, { ...b, wert });
  };
  const nachname = (w: string) => {
    const l = w.trim().split(/\s+/).at(-1)!;
    if (/\s/.test(w.trim()) && l.length >= 4) dazu({ wert: l, art: 'NAME', teil: false });
  };
  const teile = (name: string) => {
    // Kurze Vornamen („Li“, „Jo“) kennt die Maske nicht als Namensteil; hier gelten sie, genau so geschrieben.
    const worte = name.trim().split(/\s+/);
    if (worte.length > 1)
      for (const w of worte)
        if (/^\p{Lu}\p{Ll}$/u.test(w) && !istStopp(w) && !KEIN_VORNAME.has(w))
          dazu({ wert: w, art: 'NAME', teil: true });
    for (const n of [name, name.replace(/-/g, ' ')])
      for (const w of namensTeile([n], nie)) dazu({ wert: w, art: 'NAME', teil: true });
  };
  for (const f of profil.feste || []) {
    const stelle = f.token.startsWith('⟦STELLE-');
    f.werte.forEach((w, i) =>
      dazu({ wert: w, art: artVon(w, stelle ? 'FIRMA' : 'NAME'), ...(i ? {} : { token: f.token }) }),
    );
  }
  for (const w of profil.personen) dazu({ wert: w, art: artVon(w, 'NAME') });
  // Namensteile erst nach allen ganzen Angaben: steht ein Teil selbst als Angabe da, gilt die.
  for (const f of profil.feste || [])
    if (!f.token.startsWith('⟦STELLE-')) f.werte.filter((w) => !/\d|@/.test(w)).forEach(teile);
  for (const roh of profil.personen.filter((x) => !/\d|@/.test(x))) {
    const w = roh.trim().replace(ANREDE, '');
    if (w !== roh.trim()) dazu({ wert: w, art: 'NAME' });
    nachname(w);
    teile(w);
  }
  // Zuletzt: ist derselbe Wert auch ein Name, gilt der Name.
  for (const wert of profil.orte || []) dazu({ wert, art: 'ORT', ort: true });
  return [...aus.values()];
}

/** Nachnamen, die klein geschrieben gewöhnliche Wörter sind („ein klein wenig“): die bleiben dann stehen. */
const AUCH_EIN_WORT = new Set(
  'mag will may klein groß gross lang kurz schwarz weiß weiss braun roth rot grün blau jung alt neu stark frei reich ernst kühn fromm frisch kalt gut schön lieb recht mark rose wolf'.split(
    ' ',
  ),
);
const R = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const formel = (wert: string) =>
  wert
    .split(/(\s+|-)/)
    .map((x) => (/^\s+$/.test(x) ? '\\s+' : x === '-' ? '\\s?-\\s?' : R(x)))
    .join('');
const schluessel = (wert: string) =>
  wert
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('de');
/** Die längsten zuerst, in Stücken: eine Mitgliederliste mit tausenden Namen sprengte sonst das Suchmuster. */
function oder(l: Begriff[]): string[] {
  const stuecke: string[][] = [[]];
  let laenge = 0;
  for (const b of [...l].sort((x, y) => y.wert.length - x.wert.length)) {
    const f = formel(b.wert);
    if (laenge + f.length > 4000) {
      stuecke.push([]);
      laenge = 0;
    }
    stuecke.at(-1)!.push(f);
    laenge += f.length + 1;
  }
  return stuecke.map((x) => x.join('|')).filter(Boolean);
}

/** Buchstaben und Ziffern eines Textes am Stück, dazu zu jedem Zeichen seine Stelle. */
function engeForm(text: string): { eng: string; wo: number[] } {
  let eng = '';
  const wo: number[] = [];
  for (const m of text.matchAll(/[\p{L}\p{N}]/gu))
    for (const c of m[0].toLocaleLowerCase('de')) {
      eng += c;
      for (let k = 0; k < c.length; k++) wo.push(m.index!);
    }
  return { eng, wo };
}
/** Zwischen zwei Zeichen einer Nummer stehen höchstens drei andere, nie ein Platzhalter (`LUECKE` im Baustein). */
const LUECKE = /^[^\p{L}\p{N}⟦⟧\uE000-\uF8FF]{0,3}$/u;
const ALNUM = /[\p{L}\p{N}]/u;
/** Wie `werteVerdecken` (Workflow PDF Pro), Nummern aber ohne dessen Suchmuster: es zu übersetzen kostete je Nummer rund 170 ms, bei einem
 *  Dokument mit hundert Rufnummern stand die App. Gleiche Regel, verglichen in copilot-befunde.test.ts. */
export function nummernEinsetzen(text: string, werte: Begriff[], merke: (wert: string, art: string) => string): string {
  let t = text,
    f: ReturnType<typeof engeForm> | null = null,
    /** Schon gefundene Stellen in `t`; eingesetzt werden sie alle auf einmal. Für jede Nummer den ganzen Text neu einzulesen, dauerte bei
     *  einer Mitgliederliste mit tausend Zeilen Sekunden. */
    funde: Array<{ ab: number; bis: number; neu: string }> = [],
    belegt = new Uint8Array(0);
  const einsetzen = () => {
    if (funde.length) {
      let aus = '',
        ab = 0;
      for (const s of funde.sort((x, y) => x.ab - y.ab)) {
        aus += t.slice(ab, s.ab) + s.neu;
        ab = s.bis;
      }
      t = aus + t.slice(ab);
      funde = [];
    }
    f = null;
  };
  /** Ein Buchstabe oder eine Ziffer, die noch im Text steht; an einer gefundenen Stelle steht ein Platzhalter. */
  const alnum = (i: number) => !belegt[i] && ALNUM.test(t[i] ?? '');
  for (const b of [...werte].sort((x, y) => y.wert.length - x.wert.length)) {
    const w = b.wert.trim(),
      eng = engeForm(w).eng;
    // Datum, Postleitzahl, Anschrift und sehr lange Angaben: dort ist das Muster des Bausteins klein oder ein anderes.
    if (
      !/^\p{Lu}{0,3}[ -]?[+(]*[\d\p{Lu}][\d\p{Lu} ()+./-]*$/u.test(w) ||
      /^\d{5}$/.test(w) ||
      /\p{L}{4}/u.test(w) ||
      /^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/.test(w) ||
      b.art === 'GEBURTSDATUM' ||
      w.length > 60 ||
      ziffern(w) < 5
    ) {
      einsetzen();
      t = werteVerdecken(t, [b], merke);
      continue;
    }
    if (!f) {
      f = engeForm(t);
      belegt = new Uint8Array(t.length + 1);
    }
    const stellen: Array<{ ab: number; bis: number }> = [];
    for (let i = f.eng.indexOf(eng); i >= 0; i = f.eng.indexOf(eng, i + 1)) {
      const wo = f.wo.slice(i, i + eng.length);
      let ab = wo[0];
      const bis = wo.at(-1)! + 1;
      if (ab < (stellen.at(-1)?.bis ?? 0) || wo.some((x) => belegt[x])) continue;
      if (!wo.every((x, k) => !k || LUECKE.test(t.slice(wo[k - 1] + 1, x)))) continue;
      if (w.startsWith('+')) {
        const plus = t.slice(Math.max(0, ab - 4), ab).lastIndexOf('+'),
          vorn = Math.max(0, ab - 4) + plus;
        if (plus >= 0 && !belegt.subarray(vorn, ab).some(Boolean) && LUECKE.test(t.slice(vorn + 1, ab))) ab = vorn;
      }
      if (alnum(ab - 1) || alnum(bis)) continue;
      if (b.art === 'TELEFON' && BETRAG_DAHINTER.test(t.slice(bis, bis + 12)) && !/^[+0(]/.test(w)) continue;
      stellen.push({ ab, bis });
    }
    for (const s of stellen) {
      funde.push({ ...s, neu: merke(t.slice(s.ab, s.bis), b.art) });
      belegt.fill(1, s.ab, s.bis);
    }
  }
  einsetzen();
  return t;
}
const BETRAG_DAHINTER = /^(?:,\d{2})?[ ]?(?:€|EUR|Euro)(?!\p{L})/u;
const IBAN = /(?<![\p{L}\p{N}])[A-Z]{2}\d{2}(?:[ -]?\d{4}){4}(?:[ -]?\d{1,2})?(?![\p{L}\p{N}])/gu;
/** „Stellplatz 20,00 EUR“, „Catering 12.10.2026“: Wörter mit der Endung einer Straße, dahinter Betrag oder Datum statt Hausnummer. */
const KEINE_HAUSNUMMER =
  /(?<=\p{L}(?:straße|strasse|str\.|weg|allee|platz|gasse|ring|damm|ufer|chaussee)\s?)(?:\d{1,3}(?:\.?\d{3})*,\d{2}(?!\d)|\d{1,2}\. ?\d{1,2}\. ?\d{2,4}(?!\d)|\d{1,4} ?(?:€|EUR\b|Euro\b|%))/gu;
/** Der Platzhalter einer Sorte zu einem Wert: der schon vergebene, sonst der nächste freie. Mit Verzeichnis: bei tausend Angaben die ganze
 *  Zuordnung für jede Stelle durchzusehen, dauerte Sekunden. Ändert jemand anders die Werte in `map`, braucht es ein neues Verzeichnis. */
function zuordnung(map: Record<string, string>) {
  const da = new Map<string, string>(),
    zahl = new Map<string, number>();
  const merken = (token: string, wert: string) => {
    const k = `${token.slice(1, token.lastIndexOf('-'))}\n${wert}`;
    if (!da.has(k)) da.set(k, token);
  };
  for (const [token, wert] of Object.entries(map)) merken(token, wert);
  const finde = (art: string, wert: string): string => {
    let token = da.get(`${art}\n${wert}`);
    if (token && map[token] === wert) return token;
    let n = zahl.get(art) ?? 1;
    while (`⟦${art}-${n}⟧` in map) n++;
    zahl.set(art, n + 1);
    map[(token = `⟦${art}-${n}⟧`)] = wert;
    da.set(`${art}\n${wert}`, token);
    return token;
  };
  finde.setzen = (token: string, wert: string) => {
    map[token] = wert;
    merken(token, wert);
  };
  return finde;
}
/** Ersetzt, was bekannt ist und was die gepinnte Maske nicht erkennt, schon vorher durch Platzhalter. Im Text stehen dafür nur Zeichen
 *  ⟦m1⟧: an drei fertigen Platzhaltern hielte die Maske ihn für „schon verdeckt“. */
function vorbereiten(text: string, map0: Record<string, string>, begriffe: Begriff[]) {
  const map = { ...map0 },
    eigene: string[] = [];
  const finde = zuordnung(map);
  const merke = (wert: string, art: string, fest?: string) => {
    let token = fest && /^⟦[^⟦⟧\n]+⟧$/.test(fest) && (map[fest] ?? wert) === wert ? fest : undefined;
    if (token) finde.setzen(token, wert);
    token ??= finde(art, wert);
    eigene.push(token);
    return `⟦m${eigene.length}⟧`;
  };
  /** Ein Zeichen, hinter dem kein Platzhalter steht, sondern der Text selbst: die Maske soll ihn nicht deuten. */
  const stehenLassen = (wert: string) => `⟦m${eigene.push(wert)}⟧`;
  // Kontonummern zuerst und ganz: sonst nähme ihnen eine früher gemerkte kürzere Zahl ein Stück weg, und der Rest bliebe lesbar.
  const ganz = text.replace(IBAN, (m) => merke(m, 'IBAN'));
  const nurZeichen = (x: string) => x.replace(/[^\p{L}\p{N}]/gu, '').toLocaleLowerCase('de'),
    alleZeichen = nurZeichen(ganz);
  // Ein Datum steht auch als „3. Mai 1980“ da: dann verrät es nur das Jahr.
  const zahlDa = (b: Begriff) =>
    alleZeichen.includes(
      b.art === 'GEBURTSDATUM' ? (b.wert.match(/\d{2}(?!\d)/g) || ['']).at(-1)! : nurZeichen(b.wert),
    );
  // Eigene Nummern und Daten in jeder Gliederung (Telefon, Geburtstag …), jede Schreibweise mit eigenem Platzhalter.
  let t = nummernEinsetzen(
    ganz,
    begriffe.filter((b) => ziffern(b.wert) >= 4 && zahlDa(b)),
    (m, art) => merke(m, art),
  );
  // Erst danach, was keine Hausnummer ist: ein bekanntes Geburtsdatum hinter einer Straße ist schon verdeckt, ein angekündigtes hier.
  t = t.replace(KEINE_HAUSNUMMER, (m, ort: number) =>
    /\d\. ?\d/.test(m) && /geb(?:\.|oren|urts)[^\n]*$/i.test(t.slice(Math.max(0, ort - 80), ort))
      ? merke(m, 'GEBURTSDATUM')
      : stehenLassen(m),
  );
  t = telefoneVerdecken(t, (m) => merke(m, 'TELEFON'));
  // Nur Wert und Art weiterreichen: ab Workflow PDF Pro 1.0.33 kommt als Drittes die Schreibweise mit Leerzeichen. Als fester Platzhalter
  // verstanden, stünde der Name selbst im gesendeten Text.
  const nurWertUndArt = (wert: string, art: string) => merke(wert, art);
  t = dateiNamen(nummernFinden(t, nurWertUndArt), nurWertUndArt);
  // Steht eine Angabe zweimal da, gilt die erste: die aus dem Profil trägt den festen Platzhalter.
  const je = new Map([...begriffe].reverse().map((b) => [schluessel(b.wert), b]));
  /** Nur suchen, was überhaupt vorkommt: eine Mitgliederliste bringt schnell tausend Begriffe mit. */
  const kommtVor = (x: string) => {
    const klein = x.toLocaleLowerCase('de');
    return (wert: string) => klein.includes(wert.toLocaleLowerCase('de').split(/[\s-]+/)[0]);
  };
  const ersetzen = (x: string, alle: Begriff[], vorn: string, hinten: string, da = kommtVor(x)) => {
    const liste = alle.filter((b) => da(b.wert));
    for (const muster of oder(liste))
      x = x.replace(
        new RegExp(`${vorn}(${muster})((?:['’]?s|es|n)?)${hinten}(?![^⟦⟧]*⟧)`, 'giu'),
        (m: string, wert: string, endung: string, ab: number, ganz: string) => {
          const b = je.get(schluessel(wert)),
            klein = /^\p{Ll}/u.test(wert);
          if (b?.ort && (endung || wert.replace(/\s+/g, ' ') !== b.wert || !ortHier(ganz, ab, wert))) return m;
          if (b && b.wert.length < 3 && wert !== b.wert) return m;
          if (!b || (klein && (endung || AUCH_EIN_WORT.has(schluessel(wert)))) || (endung && !/\p{L}$/u.test(wert)))
            return m;
          return merke(m, b.art, b.token && !endung && wert === b.wert ? b.token : undefined);
        },
      );
    return x;
  };
  // Reihenfolge: erst die ganzen Namen, frei stehend; dann zusammengeschrieben oder in Dateinamen; zuletzt Nachnamen und Teile
  // allein. Andersherum nähme der Nachname dem ganzen Namen das Ende weg, und der Vorname bliebe lesbar.
  const ganze = begriffe.filter((b) => /\s/.test(b.wert));
  t = ersetzen(t, ganze, '(?<![\\p{L}\\p{N}_-])', '(?![\\p{L}\\p{N}_-]|\\.\\p{L})');
  const klein = t.toLocaleLowerCase('de');
  const namen = begriffe
    .filter(
      (b) =>
        !b.teil &&
        !b.ort &&
        !/\d|@/.test(b.wert) &&
        klein.includes(
          b.wert
            .toLocaleLowerCase('de')
            .split(/[\s-]+/)
            .at(-1)!,
        ),
    )
    .map((b) => b.wert);
  t = geklebteNamen(t, namen, (m) => merke(m, 'NAME'));
  t = ersetzen(t, begriffe, '(?<![\\p{L}\\p{N}])', '(?![\\p{L}\\p{N}])');
  // Lange Bindestrich-Ketten („Ab-Ab-Ab-…“): das Straßen-Muster der gepinnten Maske verdoppelt mit jedem Strich seine Zeit, ab etwa 30
  // stünde die App (Fund HS-WPP, 22.12.2026). Ab zwölf Strichen, auch über Leerzeichen hinweg, geht die Kette ganz verdeckt hinaus.
  t = t.replace(/\p{Lu}[\p{L}.-]*(?: \p{Lu}[\p{L}.-]*)*/gu, (m) => (m.split('-').length > 12 ? merke(m, 'WORT') : m));
  const zurueck = (x: string, wie: (token: string) => string) =>
    x.replace(/⟦m(\d+)⟧/g, (m, n) => (eigene[Number(n) - 1] ? wie(eigene[Number(n) - 1]) : m));
  return { text: t, map, zurueck };
}

/** Hunderte großgeschriebene Wörter hintereinander (eine Namensliste ohne Komma): das Straßen-Muster der gepinnten Maske fängt bei jedem Wort
 *  von vorn an, die Zeit wächst mit dem Quadrat. Alle 40 Wörter steht darum ein Tab statt des Leerzeichens: Namen gehen darüber hinweg,
 *  Straßen nicht. Danach stehen wieder Leerzeichen da. Nur in Texten ohne eigene Tabs. */
const KETTE = /(?:\p{Lu}[\p{L}.'’-]*[ ]){41,}/gu;
function kettenTeilen(text: string): { text: string; zurueck: (t: string) => string } {
  if (text.includes('\t')) return { text, zurueck: (t) => t };
  const neu = text.replace(KETTE, (m) => {
    let n = 0;
    return m.replace(/ /g, (l) => (++n % 40 ? l : '\t'));
  });
  return neu === text ? { text, zurueck: (t) => t } : { text: neu, zurueck: (t) => t.replace(/\t/g, ' ') };
}

/** Eine leicht veränderte Form eines Platzhalters. In unseren Klammern ⟦…⟧ gilt jede Schreibweise (fremde gehen als ‹…› hinaus).
 *  Sonst nur in Großbuchstaben mit Strich: [NAME-1], \[NAME-1\], ⟦NAME-1 ohne Ende, NAME-1 ohne Klammern. „[Name 1]“ ist ein
 *  übliches Feld in einem Musterbrief und bleibt immer stehen. */
const VERAENDERT =
  /⟦[\s*_]*([A-Za-z][A-Za-z0-9_]*?)[\s_\u2010-\u2014\u2212-]*(\d+)[\s*_]*⟧|(?<![\p{L}\p{N}_⟦‹-])(?:⟦|\\?\[{1,2})?([A-Z][A-Z0-9_]*)[\u2010-\u2014\u2212-](\d+)(?![\p{L}\p{N}_›-])(?:⟧|\\?\]{1,2})?/gu;
/** Alles im gesendeten Text, was außerhalb unserer Klammern wie ein Platzhalter aussehen könnte. */
const FELD = /([A-Za-z][A-Za-z0-9_]*?)[\s_\u2010-\u2014\u2212-]*(\d+)/g;
const alsToken = (art: string, n: string) => `⟦${art.toUpperCase()}-${Number(n)}⟧`;
/** Bringt sie wieder in ihre Form. Nur bekannte, und keine ohne unsere Klammern, die schon im gesendeten Text stand: die gehört
 *  zum Dokument. */
function geradebiegen(text: string, map: Record<string, string>, gesendet = '') {
  const fremd = new Set([...gesendet.replace(/⟦[^⟦⟧\n]*⟧/g, ' ').matchAll(FELD)].map((m) => alsToken(m[1], m[2])));
  return text.replace(VERAENDERT, (m, a: string, n: string, a2: string, n2: string) => {
    const token = a ? alsToken(a, n) : alsToken(a2, n2);
    return token in map && (a || !fremd.has(token)) ? token : m;
  });
}
/** Was nach dem Zurückführen noch von einem Platzhalter übrig ist, auch ein halber. */
const REST = /⟦[^⟦⟧\n]{0,60}⟧|⟦[^\s⟦⟧]{0,40}|⟧/g;

/** Die Sorte eines Platzhalters. Die festen (⟦ICH-1⟧) stehen nur für den Namen selbst; alles andere bekommt einen gewöhnlichen. */
const sorteVon = (token: string) =>
  token
    .slice(1, token.lastIndexOf('-'))
    .replace(/^(?:ICH|FAMILIE|KONTAKT)$/, 'NAME')
    .replace(/^STELLE$/, 'FIRMA');

/** Erkannt wird am geglätteten Text `glattText`, gelten soll die Schreibweise des Dokuments `echt` (Zeichen für Zeichen gleich lang, nur
 *  Striche und Leerzeichen sind anders). Der verdeckte Text wird Stück für Stück daran entlanggeführt: was lesbar bleibt, geht
 *  unverändert hinaus, und jeder Platzhalter merkt sich genau die Zeichen seiner Stelle. Steht dieselbe Nummer zweimal verschieden
 *  geschrieben da, bekommt jede Schreibweise ihren eigenen Platzhalter. */
function schreibweisen(
  verdeckt: string,
  glattText: string,
  echt: string,
  glatt: Record<string, string>,
  vorherMap: Record<string, string>,
): { text: string; map: Record<string, string> } {
  const map = { ...glatt, ...vorherMap };
  if (echt.length !== glattText.length) return { text: verdeckt, map };
  const gesetzt = new Set(Object.keys(vorherMap));
  let ab = 0;
  const text = verdeckt
    .split(/(⟦[^⟦⟧\n]*⟧)/)
    .map((x, k) => {
      if (!x) return x;
      if (k % 2) {
        const wert = glatt[x];
        if (wert === undefined || !glattText.startsWith(wert, ab)) return x;
        const hier = ohneKlammern(echt.slice(ab, (ab += wert.length)));
        if (!gesetzt.has(x)) {
          gesetzt.add(x);
          map[x] = hier;
        }
        if (map[x] === hier) return x;
        const art = sorteVon(x);
        let token = Object.keys(map).find((t) => t.startsWith(`⟦${art}-`) && map[t] === hier);
        for (let n = 1; !token; n++) if (!(`⟦${art}-${n}⟧` in map)) token = `⟦${art}-${n}⟧`;
        map[token] = hier;
        gesetzt.add(token);
        return token;
      }
      const i = glattText.startsWith(x, ab) ? ab : glattText.indexOf(x, ab);
      if (i < 0) return x;
      ab = i + x.length;
      return ohneKlammern(echt.slice(i, ab));
    })
    .join('');
  return { text, map };
}

/** Wo im geglätteten Text etwas verdeckt ist. `null`: der verdeckte Text ließ sich nicht daran entlangführen. */
type Stelle = { ab: number; bis: number; token: string };
function stellen(verdeckt: string, glattText: string, glatt: Record<string, string>): Stelle[] | null {
  const aus: Stelle[] = [];
  let ab = 0;
  for (const [k, x] of verdeckt.split(/(⟦[^⟦⟧\n]*⟧)/).entries()) {
    const wert = k % 2 ? glatt[x] : x;
    if (wert === undefined || !glattText.startsWith(wert, ab)) return null;
    if (k % 2) aus.push({ ab, bis: ab + wert.length, token: x });
    ab += wert.length;
  }
  return ab === glattText.length ? aus : null;
}
/** Verdeckt bleibt, was einer der beiden Blicke verdeckt. Überschneiden sie sich, geht die ganze Stelle unter einem Platzhalter hinaus. */
function vereinen(
  text: string,
  erste: Stelle[],
  zweite: Stelle[],
  glatt: Record<string, string>,
  neu: (art: string, wert: string) => string,
): string {
  const alle = [
    ...erste.map((s) => ({ ...s, fest: true })),
    ...zweite.filter((s) => !nurTitel(text.slice(s.ab, s.bis))).map((s) => ({ ...s, fest: false })),
  ].sort((a, b) => a.ab - b.ab || b.bis - a.bis || Number(b.fest) - Number(a.fest));
  const aus: typeof alle = [];
  for (const s of alle) {
    const l = aus.at(-1);
    if (!l || s.ab >= l.bis) aus.push({ ...s });
    else if (s.bis > l.bis || (s.fest && !l.fest && s.ab === l.ab && s.bis === l.bis)) {
      // Der Name der Sorte kommt von der längeren Stelle.
      const token = s.bis - s.ab > l.bis - l.ab || s.bis === l.bis ? s.token : l.token;
      aus[aus.length - 1] = { ab: l.ab, bis: Math.max(l.bis, s.bis), token, fest: s.fest && s.bis === l.bis };
    }
  }
  let fertig = '',
    ab = 0;
  for (const s of aus) {
    const wert = text.slice(s.ab, s.bis);
    const token = s.fest && glatt[s.token] === wert ? s.token : neu(sorteVon(s.token), wert);
    fertig += text.slice(ab, s.ab) + token;
    ab = s.bis;
  }
  return fertig + text.slice(ab);
}

/** „⟦NAME-1⟧ von der Heide“: ist nur der Vorname bekannt, gehört der Nachname dahinter mit verdeckt. */
const NAME_WEITER =
  /(⟦(?:NAME|PERSON|ICH|FAMILIE|KONTAKT)-\d+⟧[ \t]*[ \n])((?:von|vom|van|zu|de|del|della|di|da|du|ten|ter)(?: (?:der|den|dem|zu|la|und zu))? \p{Lu}[\p{L}'’]+(?:-\p{Lu}[\p{L}'’]+)*)(?![\p{L}\p{N}⟧])/gu;
/** Dahinter steht eine Sache, kein Name („von der Stadt“, „vom Montag“). */
const KEIN_ADEL =
  / (?:Stadt|Gemeinde|Bank|Firma|Kasse|Schule|Kita|Behörde|Polizei|Post|Praxis|Klinik|Arbeit|Seite|Hause|Beginn|Anfang|Ende|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Ostern|Weihnachten|Pfingsten|\p{L}*(?:kasse|versicherung|verwaltung|gesellschaft|werke?|amt|verein|ung|heit|keit|tion|GmbH|AG))$/u;

/** „Koch vom Verein“, „Osterloh zu Protokoll“, „Mara von Tisch 5“ (HS-WPP, 23.12.2026): das Wort dahinter ist ein gewöhnliches, oder es ist gezählt. */
const keinAdel = (rest: string, danach: string) =>
  KEIN_ADEL.test(rest) ||
  nieName(rest.split(' ').at(-1)!) ||
  /^[ ]?(?:Nr\.?[ ])?\d{1,3}(?![\d.]*\d{2}|\p{L})/u.test(danach);

export function dicht(
  tor: Tor,
  vorher: (text: string) => string = entschaerfen,
  begriffe: Begriff[] = [],
  ausText?: (text: string) => Begriff[],
  bleibt?: (wert: string) => boolean,
  netz?: Netz,
): Tor {
  /** Ein Blick der Maske auf den Text, mit dem, was vorher schon bekannt ist. */
  function blick(t: string, map0: Record<string, string>, bekannt: Begriff[]) {
    const vor = vorbereiten(t, map0, bekannt);
    // Die gepinnte Maske sucht jeden schon bekannten Wert mehrmals im ganzen Text, bei tausend Zeilen sekundenlang. Was darin gar nicht (mehr)
    // vorkommt, kann sie nicht finden: sie bekommt nur den Platzhalter, damit er vergeben bleibt, und der Wert kommt danach zurück. Ebenso ein
    // Ort: sie verdeckte sonst auch „das Essen“.
    const knapp = Object.fromEntries(
      Object.entries(vor.map).map(([k, w]) => [k, vor.text.includes(w.trim()) && !istOrtsangabe(k, w) ? w : '']),
    );
    const kette = kettenTeilen(vor.text);
    const roh = tor.verdecken(kette.text, knapp);
    const r = {
      ...roh,
      text: kette.zurueck(roh.text),
      map: Object.fromEntries(
        Object.entries(roh.map).map(([k, w]) => [k, w === '' ? (vor.map[k] ?? w) : kette.zurueck(w)]),
      ),
    };
    // Die Maske schreibt hinter eine Diagnose ihre Gruppe („[Psyche]“). Das verrät Gesundheitliches und stünde am Ende im Dokument.
    const ohneGruppe = r.text.replace(/(⟦ICD-\d+⟧) \[([^\]\n]*)\]/g, (m, token: string, gruppe: string) => {
      const code = r.map[token] ?? '';
      return code && icdGruppe(code) === gruppe && !t.includes(`${code} [${gruppe}]`) ? token : m;
    });
    // Straßen, die sie nicht kennt („Lange Straße 7“). Erst hier: eine Marke davor nähme ihr den Halt für „PLZ Ort“ dahinter.
    const karte = { ...r.map };
    let finde = zuordnung(karte);
    const neu = (art: string, wert: string) => finde(art, wert);
    const mitStrassen = strassenVerdecken(
      ohneGruppe,
      (wert) =>
        // Ein bekannter Name kann darin stecken („⟦m1⟧-Weg 7“): gemerkt wird die ganze Angabe.
        neu(
          'ADRESSE',
          vor.zurueck(wert, (token) => vor.map[token] ?? token).replace(/⟦[^⟦⟧]*⟧/g, (token) => karte[token] ?? token),
        ),
      Object.entries(map0).flatMap(([k, w]) => (k.startsWith('⟦ADRESSE-') ? [w] : [])),
      bleibt,
    );
    // Glatte Werte aller Platzhalter. Ein Wert der Maske kann ein eigenes Zeichen enthalten („Straße ⟦m1⟧“): dort steht wieder die Angabe.
    for (const [k, w] of Object.entries(karte)) karte[k] = vor.zurueck(w, (token) => vor.map[token] ?? token);
    finde = zuordnung(karte);
    const text = vor
      .zurueck(mitStrassen, (token) => token)
      .replace(NAME_WEITER, (m, davor: string, rest: string, ab: number, ganz: string) =>
        keinAdel(rest, ganz.slice(ab + m.length)) ? m : davor + neu('NAME', rest),
      );
    return { r, karte, neu, text };
  }
  return {
    ...tor,
    klartext: ohneKlammern,
    verdecken(text, map) {
      const t = vorher(text);
      // Zweite Sicherung: was die Maske auch dann noch für „schon verdeckt“ hält, geht nicht hinaus.
      if (istPseudonymisiert(t)) return { text: '', map, leck: 'Ein Teil des Textes' };
      const map0 = Object.fromEntries(Object.entries(map).map(([k, w]) => [k, glaetten(w)]));
      // Ein Ort aus einer früheren Nachricht gilt weiter, mit seinen eigenen Regeln.
      const orte = Object.entries(map0).flatMap(([k, w]): Begriff[] =>
        istOrtsangabe(k, w) ? [{ wert: w, art: 'ORT', ort: true }] : [],
      );
      const b = blick(t, map0, [...begriffe, ...(ausText?.(t) ?? []), ...orte]);
      if (b.r.leck) return { ...b.r, map };
      let verdeckt = b.text;
      if (netz) {
        // Das Netz rechnet mit dem Text, wie er ist, und kennt keinen der neuen Funde (Befund HS-WPP, 23.12.2026): was vorab verdeckt ist,
        // nähme der Maske den Halt für das daneben („Dorf 7“ über „26912 Tönning“). So geht nie weniger verdeckt hinaus als mit 0.1.18.
        const n = netz(text);
        if (n.leck) return { text: '', map, leck: n.leck };
        const erste = stellen(b.text, t, b.karte),
          zweite = stellen(n.text, ohneKlammern(sichtbar(text)), n.map);
        if (!erste || !zweite) return { text: '', map, leck: 'Ein Teil des Textes' };
        verdeckt = vereinen(t, erste, zweite, b.karte, b.neu);
      }
      const fertig = schreibweisen(verdeckt, t, sichtbar(text), b.karte, map);
      // Was die Vereinigung nicht mehr braucht, gehört nicht in „Wer ist wer?“.
      for (const k of Object.keys(fertig.map)) if (!(k in map) && !fertig.text.includes(k)) delete fertig.map[k];
      return { ...b.r, ...fertig };
    },
    zurueck(text, map, gesendet) {
      const r = tor.zurueck(geradebiegen(text, map, gesendet), map);
      return { text: zurueckKlammern(r.text), offen: [...new Set(r.text.match(REST) || [])] };
    },
    pruefen(antwort, klar, map, gesendet) {
      const gerade = geradebiegen(antwort, map, gesendet),
        rest = [...new Set(gerade.match(REST) || [])].filter((x) => !/^⟦[A-Z][A-Z0-9_]*-\d+⟧$/.test(x));
      return [
        ...tor.pruefen(gerade, klar, map, gesendet),
        ...(rest.length
          ? [`Diese Platzhalter gab es im Auftrag nicht: ${rest.slice(0, 5).join(', ')}. Bitte von Hand ersetzen.`]
          : []),
      ];
    },
  };
}

/** Die Maske der Familienakte, vorbereitet und dicht. Bekannte Namen und Angaben setzt das Tor selbst ein (je Angabe einen eigenen Platzhalter);
 *  die Maske findet, was der Text sonst verrät. */
export function dichtesTor(
  p: Pseudonymisierer,
  profil: ProfilMitOrten,
  frei: string[],
  /** Was 0.1.18 gewusst hätte, und sein Gedächtnis in diesem Gespräch. Ohne Angabe: dasselbe Profil, leeres Gedächtnis. */
  netz?: { profil: MaskeProfil; gedaechtnis: Gedaechtnis },
): Tor {
  const tor = stumm(() => dichtBauen(p, profil, frei, netz));
  return {
    ...tor,
    verdecken(text, map) {
      try {
        return tor.verdecken(text, map);
      } catch {
        return { text: '', map, leck: 'Ein Teil des Textes' };
      }
    },
    zurueck: (text, map, gesendet) => stumm(() => tor.zurueck(text, map, gesendet)),
    pruefen: (antwort, klar, map, gesendet) => stumm(() => tor.pruefen(antwort, klar, map, gesendet)),
  };
}
const GELD = /^(?:EUR|USD|GBP|CHF|PLN|CZK|SEK|NOK|DKK|RUB|UAH|TRY|JPY|Euro|VAT|IBAN|BIC)$/i;
/** Scheitert die Maske, kann ihre Fehlermeldung den Text oder eine gespeicherte Angabe enthalten (Fund HS-WPP, 22.12.2026: ab etwa 10 000
 *  Zeichen je Angabe). Sie wird weder angezeigt noch protokolliert noch weitergereicht; hinaus geht dann nichts. */
export const MASKE_SCHEITERT = 'Die Maske ist an diesem Text gescheitert. Es geht nichts hinaus.';
function stumm<T>(tun: () => T): T {
  try {
    return tun();
  } catch {
    throw new Error(MASKE_SCHEITERT);
  }
}

function dichtBauen(
  p: Pseudonymisierer,
  profil: ProfilMitOrten,
  frei: string[],
  netz?: { profil: MaskeProfil; gedaechtnis: Gedaechtnis },
): Tor {
  const satz = freigabeSatz(frei.map(glaetten)),
    nie = new Set((profil.nieVerdecken || []).map((x) => glaetten(x).trim().toLocaleLowerCase('de')));
  const bekannt = begriffeVon(profil, frei);
  return dicht(
    claudeTor(p, { ...profil, feste: [], personen: [] } as MaskeProfil, frei),
    entschaerfen,
    bekannt,
    (text) => {
      // Eine Tabelle als Text (Semikolon, Tab, Striche …): was ihre Köpfe als persönlich ausweisen.
      const orte: Orte = new Set(),
        personen = angabenAusText(text, orte);
      const aus =
        personen.length || orte.size ? begriffeVon({ ...profil, feste: [], personen, orte: [...orte] }, frei) : [];
      const fremde = fremdeAngaben(
        text,
        bekannt.filter((b) => !b.teil && (b.art === 'NAME' || b.art === 'TELEFON')),
      ).filter(
        (f) =>
          !NUR_ANREDE.test(f.wert) &&
          !istFreigegeben(f.wert, satz) &&
          !nie.has(f.wert.toLocaleLowerCase('de')) &&
          // „EUR 20“ ist kein Name, und „Mag.“ vor einem Namen ein Titel, auch wenn jemand „Eva Mag“ heißt.
          !(f.art === 'NAME' && (GELD.test(f.wert) || (titelWort(f.wert) && text.includes(`${f.wert}.`)))),
      );
      return [...aus, ...fremde];
    },
    (wert) => istFreigegeben(wert, satz) || nie.has(wert.trim().toLocaleLowerCase('de')),
    netzBauen(p, netz?.profil ?? profil, frei, netz?.gedaechtnis),
  );
}
