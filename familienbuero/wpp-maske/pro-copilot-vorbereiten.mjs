// Vertrag von merke(klar, art, wert?) – für jede App, die diesen Baustein anschließt:
//   klar  der Text, wie er an der Stelle steht. Er darf schon eigene Zeichen ⟦m1⟧ enthalten.
//   art   'NAME', 'ADRESSE', 'ORT', 'NUMMER', 'TELEFON', 'GEBURTSDATUM' … – der Anfang des Platzhalters.
//   wert  (darf fehlen, dann gilt klar) der KLARTEXT, unter dem die Zuordnung ihn ablegt, z. B. „Berit Osterloh“ für „Berit_Osterloh“. Er kann die
//         Zeichen U+E010 („nur hier“) tragen. ⚠ wert ist NIE der Platzhalter und darf nie in den Text: wer ihn einsetzt, schickt den Namen hinaus.
//   Rückgabe: was an die Stelle kommt, also ein Zeichen oder ein Platzhalter; klar selbst nur, wenn die Person den Wert freigegeben hat.
//   Wer den dritten Parameter nicht kennt, lässt ihn weg: merke = (klar, art) => platzhalter(klar, art) – dann passt nur der Rückweg „mit Leerzeichen“ nicht.
// Copilot ✦ · Text für die Maske vorbereiten (WPP-B4, 22.12.2026). Reine Rechnung, kein Netz, kein DOM. WPP-eigen, vor dem gepinnten Maskenkern.
const R = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LEER = /[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, NICHTS = /[\u00ad\u200b-\u200f\u2060-\u2064\ufeff](?!\p{Script=Arabic})/gu, INTERN = /[\ue000\ue001\ue010-\ue013]/g;   // INTERN: Zeichen, die nur die Maske setzt
/** Gleiche Zeichen gleich schreiben: zerlegte Umlaute, besondere Leerzeichen, unsichtbare Trenner. */
export const ebnen = (t) => String(t ?? '').normalize('NFC').replace(NICHTS, '').replace(INTERN, '').replace(LEER, ' ').normalize('NFC');   // noch einmal: zwischen „u“ und seinem Punkt stand vielleicht ein entferntes Zeichen
/** Namen in Dateinamen („Brief_Frau_Mara_Muster“, „Brief-Herr-Muster.pdf“): nur der Name wird ersetzt, der übrige Text bleibt Zeichen für Zeichen
 *  („KD_2026_15“ und „Kunden_Nr:“ dürfen sich nicht ändern). */
const DATEINAME = /(?<=(?:^|[^\p{L}])(?:Frau|Herrn?|Familie|Fam|Eheleute)[_-])\p{L}[\p{L}ß]+(?:[_-]\p{Lu}[\p{Ll}ß]+){0,2}/gu;
// Gemerkt wird die Fassung mit Leerzeichen: so steht der Name im Brief („Mara Muster“), und so erkennt ihn der ganze Text.
export const dateiNamen = (t, merke) => t.replace(DATEINAME, (m, ab, ganz) => merke(m, 'NAME', m.split(ganz[ab - 1]).join(' ')));
/** Bekannte Namen auch zusammengeschrieben („BriefMaraMuster“, „MusterMara“, „mara.muster“ in Dateinamen). */
export function geklebteNamen(t, namen, merke) {
  for (const n of namen.filter((x) => x.length <= LANG).sort((a, b) => b.length - a.length)) {
    const w = n.split(/[\s-]+/).filter((x) => x.length >= 2);
    if (w.length > 1 && w.join('').length >= 7) for (const f of [w, [...w].reverse()]) t = t.replace(new RegExp(f.map(R).join('[._-]?') + '(?![\\p{L}\\p{N}._-]*[@⟧])', 'giu'), (m) => merke(m, n));
    const nach = w[w.length - 1]; if (!nach || nach.length < 4) continue;
    // Nachname an Kleinbuchstaben, Ziffern oder einem einzelnen Großbuchstaben („ScanMuster“, „2026Muster“, „Muster2026“, „MMuster“)
    const N = R(nach[0].toLocaleUpperCase('de') + nach.slice(1));
    t = t.replace(new RegExp(`(?<=\\p{Ll}|\\d|(?<!\\p{L})\\p{Lu})${N}(?!\\p{Ll})|(?<!\\p{L})${N}(?=\\d)`, 'gu'), (m) => merke(m, nach));
  }
  return t;
}
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONAT_KURZ = ['Jan', 'Feb', '(?:Mär|Mrz)', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sept?', 'Okt', 'Nov', 'Dez'], zwei = (n) => String(n).padStart(2, '0');
export const LUECKE = '[^\\p{L}\\p{N}⟦⟧\uE000-\uF8FF]{0,3}';   // auch „(0)“, „·“, „|“: die eigene Nummer in anderer Gliederung
/* Sehr lange Werte (ein Schlüssel, ein eingefügter Absatz): ein Muster daraus sprengt den Stapel des Browsers („Invalid regular expression … Stack
   overflow“, ab etwa 5000 Zeichen), und dann ginge gar nichts mehr hinaus. Ab LANG wird ohne Muster gesucht: nur Buchstaben und Ziffern
   vergleichen, was dazwischen steht, ist gleich. Das Ergebnis benimmt sich in replace() wie ein Muster und ruft je Stück von höchstens 200 Zeichen:
   auch die gepinnte Maske baut aus jedem verdeckten Wert ein Muster. */
export const inStuecken = (s, fn) => { const l = []; let a = ''; for (const c of s) { if (a.length + c.length > 200) { l.push(a); a = ''; } a += c; } if (a) l.push(a); return l.map(fn).join(''); };
export const LANG = 300; const ZIFF = /[\p{L}\p{N}]/u;
const nurZeichen = (s) => { const z = [], von = [], bis = []; let i = 0; for (const c of s) { if (ZIFF.test(c)) for (const k of c.toLowerCase()) { z.push(k); von.push(i); bis.push(i + c.length); } i += c.length; } return { z: z.join('\u0001') + '\u0001', von, bis }; };
export function langesMuster(w) {
  const n = nurZeichen(w).z;
  const muster = { test: (text) => String(text).replace(muster, () => '') !== String(text), [Symbol.replace](text, fn) {
    const t = String(text), h = nurZeichen(t); let aus = '', ab = 0, p = -1;
    const stelle = []; { let q = 0; for (let k = 0; k < h.von.length; k++) { stelle[q] = k; q = h.z.indexOf('\u0001', q) + 1; } }
    while (n.length > 1 && (p = h.z.indexOf(n, p + 1)) >= 0) {
      const a = stelle[p]; if (a === undefined) continue; const e = stelle[p + n.length], von = h.von[a], bis = h.bis[(e === undefined ? h.von.length : e) - 1];
      if (von < ab || /[\p{L}\p{N}]$/u.test(t.slice(Math.max(0, von - 2), von)) || /^[\p{L}\p{N}]/u.test(t.slice(bis, bis + 2)) || /[⟦⟧]/.test(t.slice(von, bis))) continue;
      aus += t.slice(ab, von) + (typeof fn === 'function' ? inStuecken(t.slice(von, bis), (x) => fn(x)) : fn); ab = bis; p += n.length - 1; }
    return aus + t.slice(ab);
  } };
  return muster;
}
/* Ein Wort ohne Zwischenraum von mehr als 600 Zeichen (Schlüssel, eingebettete Datei) nützt Claude nichts und bremst jede Suche mit Mustern (40000
   Zeichen: 40 s): es wird ganz verdeckt. Schriften ohne Wortzwischenräume ausgenommen. */
const RIESENWORT = /[^\s⟦⟧\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]{600,}/gu;
export const riesenWorte = (t, merke) => t.replace(RIESENWORT, (m) => inStuecken(m, (x) => merke(x, 'ANGABE')));
/** Muster eines gespeicherten Werts: Datum in allen Schreibweisen, Nummern mit beliebiger Gliederung, Wörter mit beliebigem Zwischenraum. */
export function wertRe(wert) {
  const w = ebnen(wert).trim(), d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w) || (/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(w) || []).slice().reverse();
  const dat = d.length === 4 && (/^\d{4}$/.test(d[1]) ? [d[1], d[2], d[3]] : [d[0], d[1], d[2]]);
  if (dat) { const [j, m, t] = [dat[0], +dat[1], +dat[2]], T = `0?${t}`, M = `0?${m}`, J = `(?:${j}|${j.slice(2)})`; return new RegExp(`(?<!\\d)(?:${T}[ ]?[./-][ ]?${M}[ ]?[./-][ ]?${J}|${T}\\.?[ ]*(?:${MONATE[m - 1] || 'x'}|${MONAT_KURZ[m - 1] || 'x'})\\.?[ ]*${j}|${zwei(t)}${zwei(m)}${j}|${j}${zwei(m)}${zwei(t)}|${j}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')})(?!\\d)`, 'giu'); }
  if (w.length > LANG) return langesMuster(w);
  const ziffern = (w.match(/\d/g) || []).length;
  if (/^\d{5}$/.test(w)) return new RegExp(`(?<![\\p{L}\\p{N}]|\\d[.,])${w}(?![\\p{L}\\p{N}]|[.,]\\d)`, 'gu');   // PLZ: nie zerlegt
  if (ziffern >= 4 && !/\p{L}{4,}/u.test(w)) return new RegExp(`(?<![\\p{L}\\p{N}])${[...w.replace(/[^\p{L}\p{N}+]/gu, '')].map(R).join(LUECKE)}(?![\\p{L}\\p{N}])`, 'giu');
  if (w.replace(/[^\p{L}\p{N}]/gu, '').length < 3) return null;   // zu kurz für den Fließtext; in Feldern gilt der ganze Wert
  return new RegExp(`(?<![\\p{L}\\p{N}])${w.split(/[\s,]+/).map(R).join('[\\s,]+')}(?![\\p{L}\\p{N}])`, 'giu');
}
/** Zu gewöhnlich, um ihn überall im Text zu suchen („3“, „2026“, „ledig“, „nein“): verdeckt nur dort, wo er als Feldwert steht –
 *  sonst wäre „Seite 3“ überall verdeckt. */
const ALLGEMEIN = /^(?:ja|nein|keine?|deutsch|deutschland|männlich|weiblich|divers|verheiratet|geschieden|verwitwet|katholisch|evangelisch|vollzeit|teilzeit)$/iu;
export const istAllgemein = (w) => { const k = String(w).replace(/[^\p{L}\p{N}]/gu, ''); return /^\d*$/.test(k) ? k.length <= 4 : k.length <= 3 || /^\p{Ll}+$/u.test(String(w).trim()) || ALLGEMEIN.test(String(w).trim()); };
const NUR_HIER = '\uE010';
/** Wert für die Zuordnung: ein gewöhnlicher bekommt ein Zeichen, damit ihn niemand sonst im Text sucht; nurHierWeg nimmt es auf dem Rückweg ab. */
export const nurHier = (w) => (istAllgemein(w) ? NUR_HIER + w + NUR_HIER : w);
/** Ein Name aus zwei Buchstaben gilt nur an seiner Stelle: „Li“ steckt für die Suche mit Beugung auch in „Lies“. */
export const nameWert = (w) => (/^\p{L}{1,2}$/u.test(String(w).trim()) ? NUR_HIER + w + NUR_HIER : w);
export const nurHierWeg = (t) => String(t).replace(/\uE010/g, '');
/** Werte aus „Meine Angaben“ überall verdecken. werte: [{ wert, art }]. */
/** Was trotz „Meine Angaben“ lesbar bleibt: der eigene Ort im Namen einer Behörde oder Firma („Finanzamt Musterstadt“), ein Betrag, der wie die eigene
 *  PLZ aussieht („54321 Euro“). → Wortgruppen, die der Aufrufer schützt. */
export function werteLesbar(t, werte) {
  const aus = new Set();
  for (const x of werte) { if (x.art !== 'ORT' || x.wert.length > LANG) continue; const w = ebnen(x.wert).trim();
    if (/^\d{5}$/.test(w)) for (const m of t.matchAll(new RegExp(`(?<![\\p{L}\\p{N}.,])${w}(?:[ ]?(?:€|EUR|Euro|Cent|kWh|km|Stück|Punkte)(?!\\p{L}))`, 'gu'))) aus.add(m[0]);
    else if (w.length >= 3) for (const m of t.matchAll(new RegExp(`(\\p{Lu}[\\p{L}-]+)[ ]${w.split(/\s+/).map(R).join('[ ]')}(?!\\p{L})`, 'gu'))) if (istFirma(m[1]) || /^(?:Stadt|Gemeinde|Landkreis|Kreis|Bezirksamt|Stadtwerke|Universität|Hochschule|Rathaus|Bürgerbüro|Polizei)$/.test(m[1])) aus.add(m[0]); }
  return [...aus];
}
/* „1.234,56 EUR“ ist ein Betrag, auch wenn unter „Meine Angaben“ das Telefon 123456 (ohne Vorwahl) steht. Nur mit Cent, nur in üblicher
   Schreibweise und nie hinter einem Wort, das eine Nummer ankündigt. */
const BETRAG_GANZ = /(?<![\p{L}\p{N}.,/-]|\d )(?:\d{1,3}(?:[. ]\d{3})+|\d{1,6}),\d{2}(?![\p{L}\p{N}]|[.,/-]\d| \d)/gu;
const NR_WORT = /(?:(?<!\p{L})(?:tel|telefon|telefax|fon|fax|mobil|handy|ruf|rückruf|phone|id|pin|code|kunde|vertrag)|(?:nr|nummer|konto|kennung|zeichen))\.?[ ]?:?[ ]?$/iu;
function istBetrag(ab, m, t) { const von = Math.max(0, ab - 12), stueck = t.slice(von, ab + m.length + 6); for (const b of stueck.matchAll(BETRAG_GANZ)) { const s = von + b.index; if (s <= ab && s + b[0].length >= ab + m.length && !(von && !b.index)) return !NR_WORT.test(t.slice(Math.max(0, s - 24), s)); } return false; }
export function werteVerdecken(t, werte, merke) { for (const x of werte.filter((y) => !istAllgemein(y.wert)).sort((a, b) => b.wert.length - a.wert.length)) { const re = wertRe(x.wert); if (re) t = t.replace(re, (...a) => (x.art === 'TELEFON' && istBetrag(a.at(-1) && typeof a.at(-1) === 'object' ? a.at(-3) : a.at(-2), a[0], t) ? a[0] : merke(a[0], x.art))); } return t; }
/* Wörter, die eine Person bezeichnen – als Beschriftung („Vermieter“, „Kind 1“) oder nach „Name des/der …“. */
const PERSON_WORT = '(?:antragsteller|mieter|vermieter|untermieter|ansprechpartner|unterzeichner|unterzeichnende|kontoinhaber|karteninhaber|inhaber|versicherte|patient|kind|kinde|kinder|ehegatt|ehefrau|ehemann|ehepartner|lebenspartner|partner|mutter|vater|eltern|sohn|tochter|person|kunde|kundin|käufer|verkäufer|halter|fahrer|eigentümer|bevollmächtigt|betreuer|erziehungsberechtigt|sorgeberechtigt|zahler|zahlungspflichtig|empfänger|absender|mitglied|schüler|teilnehmer|arbeitnehmer|beschäftigt|erblasser|zeuge|bewohner|auftraggeber|besteller|gast|anmelder|geschädigt|schuldner|gläubiger|begünstigt|beschenkt|vertreter)';
const PERSON_RE = new RegExp(`(?<!\\p{L})${PERSON_WORT}(?:in|innen|en|er|e|n|s|es)?(?:[/*:-]?in(?:nen)?)?(?!\\p{L})`, 'iu');
const PERSOENLICH = /(?:(?<!\p{L})(?:vor|nach|zu|familien|geburts|ehe|ruf|benutzer|anmelde)?-?namen?(?!\p{L})|unterschrift|geb(?:oren|urts|\.)|geschlecht|familienstand|staatsangeh|konfession|religion|anschrift|adresse|stra(?:ß|ss)e|haus-?(?:nr|nummer)|wohn(?:ort|haft|sitz)|plz|postleitzahl|(?<!\p{L})ort(?!\p{L})|iban|(?<!\p{L})bic(?!\p{L})|konto(?!stand|auszug|art|führ)|bankverb|steuer-?\s?(?:id|nr|nummer|ident)|idnr|(?<!\p{L})id(?!\p{L})|(?:sozial|renten|kranken|pflege)-?vers|versich\p{L}*-?\s?(?:nr|nummer|schein)|kunden-?\s?(?:nr|nummer|konto|kennung)|kd\.?-?\s?nr|mitglieds?-?\s?(?:nr|nummer)|vertrags?-?\s?(?:nr|nummer|konto)|aktenzeichen|(?<!\p{L})az(?!\p{L})|ausweis|(?<!\p{L})(?:reise)?pass(?:nummer|-?nr\.?)?(?!\p{L})|telefon|(?<!\p{L})tel(?!\p{L})|handy|mobil(?:nummer|-?nr|telefon)?(?!\p{L})|(?<!\p{L})fax(?!\p{L})|e-?mail|фамилия|имя|адрес|телефон|рожд|الاسم|العنوان|الهاتف|الميلاد|(?<!\p{L})(?:sur|first|last|full)?name(?!\p{L})|address|birth|phone|(?<!\p{L})(?:street|city)(?!\p{L}))/iu;
const VON_WEM = /(?<!\p{L})(?:name|namen|ort|ortes|anschrift|adresse|telefon|telefonnummer|bezeichnung)\s+(?:des|der|dem|den|vom|von|einer|eines|für)\s+(?:die\s+|das\s+|den\s+|der\s+)?(\p{L}+(?:[-/]\p{L}+)?)/iu;
/** Sagt die Beschriftung oder die Feldart, dass hier etwas Persönliches steht? Dann geht der Wert nur ganz verdeckt hinaus. „Name des Produkts“ und
 *  „Ort der Veranstaltung“ sagen es nicht, „Name des Kindes“ schon. Ein altes Datum ohne Beschriftung gilt als Geburtsdatum. */
export function istPersoenlich(label, typ = '', wert = '', heute = new Date()) {
  const l = ebnen(label || '').trim(); if (/^(?:email|tel|kdnr)$/.test(typ)) return true;
  if (!l || /^(?:feld|text|textfeld|datum|datumsfeld|field)?[\s_-]*\d*$/iu.test(l)) { const d = /^(?:(\d{1,2})[./-]\s?(\d{1,2})[./-]\s?(\d{4}|\d{2})|(\d{4})-\d{2}-\d{2})$/.exec(ebnen(wert).trim()); if (!d) return false; let j = Number(d[4] || d[3]); if (j < 100) j += j > heute.getFullYear() % 100 ? 1900 : 2000; return heute.getFullYear() - j > 1; }
  const v = VON_WEM.exec(l); if (v && !PERSON_RE.test(v[1])) return false;
  return PERSOENLICH.test(l) || PERSON_RE.test(l);
}
const luhn = (s) => { let n = 0; [...s.replace(/\D/g, '')].reverse().forEach((z, i) => { let d = +z; if (i % 2) { d *= 2; if (d > 9) d -= 9; } n += d; }); return n % 10 === 0; };
const G = '[ .\\n-]{0,2}', VOR = '(?<![\\p{L}\\p{N}])', NACH = '(?![\\p{L}\\p{N}]|[.,]\\d)';
const KVNR = new RegExp(`${VOR}[A-Za-z]${G}\\d{3}${G}\\d{3}${G}\\d{3}${NACH}`, 'gu'), KARTE = new RegExp(`(?<![\\p{L}\\p{N}]|\\d[.,/-])(?:\\d{4}${G}\\d{4}${G}\\d{4}${G}\\d{4}(?:${G}\\d{1,3})?|\\d{4}${G}\\d{6}${G}\\d{5})${NACH}`, 'gu');
/** Versicherten- und Kartennummern, die der Maskenkern nicht kennt (Leerzeichen, Punkt, Zeilenumbruch, Kleinbuchstabe; Karten nur mit Prüfziffer). */
export const nummernFinden = (t, merke) => t.replace(KVNR, (m) => merke(m, 'KVNR')).replace(KARTE, (m) => (luhn(m) ? merke(m, 'KARTE') : m));

const FIRMA = /(?<![\p{L}])(?:gmbh|ggmbh|mbh|ag|kg|kgaa|ohg|ug|gbr|inc|ltd|llc|e\.\s?[vkg]\.?|&\s?co|kundenservice|jobcenter|finanzamt|amtsgericht|landgericht|sparkasse|krankenkasse|hausverwaltung|stadtverwaltung)(?![\p{L}])|^(?:stadt|gemeinde|landkreis|bezirksamt|universität|hochschule|ministerium|agentur|bundesagentur)\s/iu;
// Wortenden, die kein Nachname sind. „Sandbank“, „Neumarkt“, „Steinbau“, „Land“, „Post“ sind welche – die gelten nur mit Rechtsform.
const FIRMA_TEIL = /(?:kasse|kassen|volksbank|raiffeisenbank|commerzbank|postbank|landesbank|versicherung|versicherungen|verwaltung|stadtwerke|gemeindewerke|behörde|gericht|klinik|klinikum|krankenhaus|apotheke|kanzlei|verlag|verband|gesellschaft|genossenschaft|ministerium|kundenservice|stiftung|institut|universität|sozialamt|standesamt|bürgeramt|ordnungsamt|jugendamt|bauamt|landratsamt)$/iu;
/** Nur erkennbare Firmen und Behörden bleiben lesbar; nie, was einen bekannten Namen enthält. */
export function istFirma(name, personen = []) {
  const n = ebnen(name).trim(), klein = n.toLocaleLowerCase('de'); if (n.length < 3) return false;
  for (const p of personen) for (const w of ebnen(p).toLocaleLowerCase('de').split(/[\s,-]+/)) if (w.length >= 3 && new RegExp(`(?<![\\p{L}])${R(w)}(?![\\p{L}])`, 'u').test(klein)) return false;
  return FIRMA.test(n) || /(?<!\p{L})eG(?!\p{L})/u.test(n) || n.split(/[\s,·-]+/).some((w) => FIRMA_TEIL.test(w));
}

const RAND = 400;
/** Vor der Maske grob schneiden (Rechenzeit), an einer Lücke und mit Rand: was am Schnitt halb steht, fällt danach weg. → { text, hinten } */
export function vorSchnitt(text, max) { const t = String(text), grenze = max + 4000; if (t.length <= grenze) return { text: t, hinten: false }; const i = t.slice(0, grenze).search(/\s\S*$/); return { text: t.slice(0, i > max ? i : grenze), hinten: true }; }
/** Nach der Maske schneiden, nie in einem Platzhalter; vorne/hinten: dort war schon vor der Maske geschnitten. */
export function nachSchnitt(text, { max = 0, vorne = false, hinten = false } = {}) {
  let a = vorne ? Math.min(RAND, text.length) : 0, e = hinten ? Math.max(a, text.length - RAND) : text.length, kurz = vorne || hinten;
  if (max && e - a > max) { e = a + max; kurz = true; }
  if (!kurz) return text;
  const auf = text.lastIndexOf('⟦', a - 1), zu = text.lastIndexOf('⟧', a - 1); if (a && auf > zu) a = text.indexOf('⟧', a) + 1 || text.length;
  const auf2 = text.lastIndexOf('⟦', e - 1), zu2 = text.lastIndexOf('⟧', e - 1); if (e < text.length && auf2 > zu2) e = auf2;
  return text.slice(a, Math.max(a, e));
}

// ── Suchform und Original (1.0.32) ───────────────────────────────────────────────────────────────────────────────────────────
/* Gesucht wird in einer gleich langen Fassung: besondere Bindestriche und Minuszeichen als „-“, Vollbreite- und arabische Ziffern als 0–9, besondere
 * Zeilenwechsel als „\n“. Hinaus und in die Zuordnung geht das Original – sonst schriebe ein Vorschlag „Müller-Lüdtke“ anders zurück, als es da steht. */
export function suchform(t) {
  return String(t ?? '').replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
    .replace(/[\u2028\u2029\u0085\u000b\u000c]/g, '\n').replace(/[\u2010\u2011\u2012\u2043\ufe58\ufe63]/g, '-')
    // Halbgeviert-, Geviertstrich und Minus nur mitten im Wort oder zwischen Ziffern („0431 – 123456“); „A – B“ und „−20,00“ bleiben
    .replace(/[\u2013\u2014\u2015\u2212]/g, (c, i, g) => { const v = g[i - 1] || '', n = g[i + 1] || ''; return (/[\p{L}\p{N}.]/u.test(v) && /[\p{L}\p{N}\n]/u.test(n)) || (/\d ?$/.test(g.slice(Math.max(0, i - 2), i)) && /^ ?\d/.test(g.slice(i + 1, i + 3))) ? '-' : c; });
}
/** rechne(suchtext, zuordnung) → { text, map, leck } läuft auf der Suchform; danach stehen im Rest des Textes und in neuen Platzhaltern wieder die Originalzeichen. */
export function mitOriginal(e, map0, rechne) {
  const alt = map0 || {}, s = suchform(e), r = rechne(s, Object.fromEntries(Object.entries(alt).map(([k, w]) => [k, typeof w === 'string' ? suchform(w) : w]))), map = { ...r.map, ...alt };
  if (r.leck || (s === e && !s.includes('\t'))) return { ...r, map };
  const neu = (x, w) => { const art = x.slice(1, x.lastIndexOf('-')); const da = Object.keys(map).find((k) => k.startsWith(`⟦${art}-`) && map[k] === w); if (da) return da; let n = 1; while (Object.hasOwn(map, `⟦${art}-${n}⟧`)) n++; map[`⟦${art}-${n}⟧`] = w; return `⟦${art}-${n}⟧`; }, gesetzt = new Set(Object.keys(alt));
  const flach = s.replace(/\t/g, ' '), teile = r.text.split(/(⟦[A-Z][A-Z0-9_]*-\d+⟧)/), aus = []; let pos = 0;
  for (let i = 0; i < teile.length; i++) {
    const x = teile[i]; if (!x) continue;
    if (i % 2 === 0 || flach.startsWith(x, pos)) { if (flach.slice(pos, pos + x.length) !== x.replace(/\t/g, ' ')) return { ...r, map }; aus.push(e.slice(pos, pos + x.length)); pos += x.length; continue; }
    const w = nurHierWeg(r.map[x] ?? '').replace(/\t/g, ' '), nach = (teile[i + 1] || '').replace(/\t/g, ' '); let ende;
    if (w && flach.startsWith(w, pos) && (!nach || flach.startsWith(nach, pos + w.length))) ende = pos + w.length;
    else if (nach) ende = flach.indexOf(nach, pos + 1); else if (i >= teile.length - 2) ende = flach.length; else return { ...r, map };
    if (ende <= pos) return { ...r, map };   // nicht zuzuordnen: die Suchform geht hinaus, verdeckt ist sie
    // Original merken; steht derselbe Wert in zwei Schreibweisen da („Müller-Haus“, „Müller‑Haus“), bekommt jede ihren Platzhalter – sonst schriebe der Rückweg eine um
    let tok = x; if (flach.slice(pos, ende) === w) { const o = String(r.map[x]).startsWith(NUR_HIER) ? NUR_HIER + e.slice(pos, ende) + NUR_HIER : e.slice(pos, ende); if (!gesetzt.has(x)) { map[x] = o; gesetzt.add(x); } else if (map[x] !== o) tok = neu(x, o); }
    aus.push(tok); pos = ende;
  }
  return pos === flach.length ? { ...r, map, text: aus.join('') } : { ...r, map };
}

// ── Was der Maskenkern nicht kennt (gemessen 22.12.2026) ─────────────────────────────────────────────────────────────────────
const iban97 = (x) => { const s = x.replace(/[^\p{L}\p{N}]/gu, '').toUpperCase(), z = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55)); let r = 0; for (const c of z) r = (r * 10 + Number(c)) % 97; return r === 1; };
/** E-Mail als Ganzes (vor den Namen darin), IBAN in Kleinbuchstaben, Telefon mit Punkten. */
export function kontaktFinden(t, merke) {
  return t.replace(/(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}(?![\p{L}\p{N}])/gu, (m) => merke(m, 'MAIL'))
    .replace(/(?<![\p{L}\p{N}])[A-Za-z]{2}\d{2}(?:(?:[ .-]|[ \t]*\n[ \t]*)?[\dA-Za-z]{4}){2,7}(?:(?:[ .-]|[ \t]*\n[ \t]*)?[\dA-Za-z]{1,4})?(?![\p{L}\p{N}])/gu, (m) => (/^de\d{2}(?:[\s.-]*\d{4}){4}[\s.-]*\d{2}$/i.test(m) || iban97(m) ? merke(m, 'IBAN') : m))
    // Umbruch mitten in der Nummer („Tel. 04321/“, „987654“); nur wenn vor dem Umbruch erst die Vorwahl steht
    .replace(/((?<!\p{L})(?:Tele(?:fon|fax)|Tel|Fon|Mobil|Handy|Fax|Ruf|Phone)(?:-?(?:Nr|nummer))?\.?[ ]*:?[ ]*)((?:\+\d{2}[ ]?)?\(?\d{2,5}\)?[ ]?[/-]?[ ]*\n[ ]*\d(?:[ -]?\d){3,9})(?![\p{L}\p{N}]|[.,/-]\d|[ ]+\p{L})/giu, (m, w, z) => w + merke(z, 'TELEFON'))
    .replace(/((?<!\p{L})(?:Tele(?:fon|fax)|Tel|Fon|Mobil|Handy|Fax|Ruf|Phone)(?:-?(?:Nr|nummer))?\.?[ ]*:?[ ]*)((?:\+|\(?0)[\d ().\/-]{5,22}\d)(?![\p{L}\p{N}])/giu, (m, w, z) => ((z.match(/\d/g) || []).length >= 6 ? w + merke(z, 'TELEFON') : m))
    .replace(/(?<![\p{L}\p{N}.,/-])(?<!(?:Version|Ver|Artikel|Art|Modell|Typ|Teil|Bestell|Serien|Rechnung|Charge|Fassung|Nr|Nummer|Code|Zeichnung)[-. :]{0,3}(?:(?:Nr|Nummer)\.?:?[ ]?)?)0\d{2,4}[./]\d{5,9}(?![\p{L}\p{N}]|[.,]\d)/giu, (m) => merke(m, 'TELEFON'))
    .replace(/((?<!\p{L})(?:Telefon|Tel|Mobil|Handy|Fax)_)(0\d{2,5}_\d{4,9})(?!\d)/gu, (m, a, z) => a + merke(z, 'TELEFON'))   // im Dateinamen
    // Zugang und ausländische Kennnummern, auch allein im deutschen Text
    .replace(/((?<!\p{L})(?:Passwor(?:t|d)|Kennwort|Passcode|Zugangscode|Password)[ \t]*[:=][ \t]*)([^\s⟦⟧]{3,80})/giu, (m, w, z) => w + merke(z, 'SCHLUESSEL'))
    .replace(/((?<!\p{L})(?:PIN|PUK|TAN)(?:-?(?:Nr\.?|Nummer|Code))?[ \t]*:?[ \t]*)(\d{4,8})(?![\d.,/-])/gu, (m, w, z) => w + merke(z, 'SCHLUESSEL'))
    .replace(/((?<!\p{L})(?:PESEL|NIP|REGON|T\.?[ ]?C\.?[ ]*(?:Kimlik)?(?:[ ]*(?:No|Nr|Numarası))?|Kimlik(?:[ ]*(?:No|Numarası))?|ИНН|СНИЛС|SSN|NINO|BSN)\.?[ \t]*:?[ \t]*)(\d[\d -]{7,14}\d)(?!\d)/giu, (m, w, z) => w + merke(z, 'NUMMER'))
    // Versicherungsnummer der Rente mit Leerzeichen („12 010280 T 123“); „Absender: Muster Mara“ ohne Anrede
    .replace(/(?<![\p{L}\p{N}])\d{2}[ .-]?\d{6}[ .-]?[A-Z][ .-]?\d{3}(?![\p{L}\p{N}])/gu, (m) => merke(m, 'NUMMER'))
    .replace(/^([ ]*(?:Absender|Von|Empfänger|An|Ansprechpartner(?:in)?|Bearbeiter(?:in)?|Sachbearbeiter(?:in)?|Kontakt|Unterzeichner(?:in)?|Zeuge|Zeugin)[ ]*:[ ]*)((?:Herrn?[ ]|Frau[ ])?)(\p{Lu}[\p{L}'’-]+,?(?:[ ]\p{Lu}[\p{L}'’.-]*){1,3})(?=[ ]*(?:$|[,;·|]))/gmu, (m, a, b, n) => (istFirma(n) || BRANCHE.test(n) || n.split(/[ ,]+/).some((w) => SACHE.test(w)) ? m : a + b + merke(n, 'NAME')));
}
/** Bekannte ganze Namen zuerst, auch „Nachname, Vorname“ und mit kurzem Vornamen („Li Muster“) – sonst bliebe vom Paar ein Teil stehen. */
export function ganzeNamen(t, namen, merke) {
  for (const n of namen) if (n.length > LANG) t = t.replace(langesMuster(n), (x) => merke(x, 'PERSON', x));
  namen = namen.filter((n) => n.length <= LANG);
  for (const n of [...namen].sort((a, b) => b.length - a.length)) { const w = n.split(/\s+/).filter(Boolean); if (w.length < 2 || w.join('').length < 5) continue;
    const m = w.map((x) => x.split('-').map(R).join('-\\s*')), vorn = m.slice(0, -1).join('\\s+'), letzt = m[m.length - 1];
    t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${vorn}\\s+${letzt}|${letzt}\\s*,?\\s+${vorn})(?=(?:['’]?s)?(?![\\p{L}\\p{N}]))`, 'giu'), (x) => merke(x, 'PERSON', x.toLocaleLowerCase('de') === n.toLocaleLowerCase('de') ? n : x)); }
  return t;
}
/** „Stellplatz 20,00 EUR“, „Catering 12.10.2026“: das Wort endet wie eine Straße, dahinter steht aber ein Betrag, Datum oder eine Uhrzeit. → schützen */
const STRASSEN_ENDE = '(?:platz|ring|weg|hof|berg|gasse|stieg|damm|ufer|park|markt|feld|tor|wall|graben|allee|straße)';
export const keineAnschrift = (t, personen = []) => { const nie = new Set(personen.flatMap((n) => suchform(ebnen(n)).toLocaleLowerCase('de').split(/[\s,-]+/)));
  return [...new Set([...t.matchAll(new RegExp(`(?<![\\p{L}\\p{N}-])(\\p{Lu}[\\p{L}-]*${STRASSEN_ENDE}|\\p{Lu}${STRASSEN_ENDE.slice(3, -1).split('|').map((x) => x.slice(1)).join('|\\p{Lu}')})[ ]+(?:\\d{1,3}(?:\\.\\d{3})*(?:,\\d{2}(?!\\d)(?:[ ]?(?:€|EUR|Euro)(?!\\p{L}))?|[ ]?(?:€|EUR|Euro)(?!\\p{L}))|\\d{1,2}\\.\\d{1,2}\\.(?:\\d{4}|\\d{2})?(?!\\d)|\\d{1,2}:\\d{2}(?!\\d))`, 'gu'))].filter((m) => m[1] && !nie.has(m[1].toLocaleLowerCase('de'))).map((m) => m[0]))]; };

/** Wörter, nach denen ein Name ein Betrieb ist, auch ohne Rechtsform („Nordlicht Energie“, „Café Sonne“). */
const BRANCHE = /(?<!\p{L})(?:energie|energien|elektro|sanitär|heizungsbau|bau|hoch-? ?und tiefbau|immobilien|autohaus|autovermietung|werkstatt|garage|restaurant|gaststätte|gasthof|hotel|pension|café|cafe|bistro|pizzeria|bäckerei|metzgerei|fleischerei|konditorei|friseur|salon|studio|kosmetik|optik|akustik|apotheke|drogerie|buchhandlung|blumen|gärtnerei|baumarkt|möbel|küchen|reisen|reisebüro|touristik|spedition|logistik|transporte|umzüge|taxi|fahrschule|musikschule|tanzschule|sportverein|fitness|medien|druckerei|software|systeme|consulting|beratung|vertrieb|handel|großhandel|versand|shop|markt|telekom|mobilfunk|netz|werke|mobilität|solar|technik|service|dienste?|gruppe|holding|partner|& ?söhne|und söhne|gebrüder|international|deutschland)(?!\p{L})|(?:haus|werke|markt|handel|verlag|dienst|service|technik|zentrum|center|schule|heim|klinik|praxis)$/iu;
// ── Anschriftfeld ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const KEIN_NAME = /^(?:Rechnung|Bescheid|Mahnung|Angebot|Vertrag|Antrag|Betreff|Datum|Seite|Anlage|Anschrift|Adresse|Absender|Empfänger|Lieferung|Sehr|Mit|Ihre?|Unser|Der|Die|Das|Neue|Alte|Rechnungsanschrift|Lieferanschrift|Postanschrift|Hausanschrift|Filiale|Standort|Büro|Haus|Im|Am|An|In|Zum|Zur|Herrn?|Frau|Familie|Eheleute)$/u;
/* Namen am Anschriftfeld, auch ohne Herr/Frau: ein bis vier großgeschriebene Wörter über Straße und PLZ/Ort oder davor in derselben Zeile; dazu die
 * c/o-Person und ein zweiter Name darüber. Was nach einer Firma oder Behörde heißt (istFirma), bleibt lesbar. Ziffern im Wort sind Verleser („Testfe1d“). */
const AW = "(?:\\p{Lu}[\\p{Ll}ß01|]+(?:[-'’]\\p{Lu}?[\\p{Ll}ß01|]+)*|\\p{Lu}\\.|\\p{Lu}{2,}(?:-\\p{Lu}{2,})*)", ANREDE = '(?:(?:Herrn?|Frau|Familie|Fam\\.|Eheleute|An)[ \\t]+)*(?:(?:Dr|Prof|Dipl)\\.[ \\t-]*(?:Ing\\.|med\\.|jur\\.)?[ \\t]*)*', PART = '(?:von|van|de|zu|der|den|und|u\\.|&)';
const ANSCHRIFT_NAME = new RegExp(`^(${ANREDE}(?:c[/.]o\\.?:?[ \\t]*|z\\.[ \\t]?Hd\\.[ \\t]*|bei[ \\t]+)?${ANREDE})(${AW}(?:,?[ \\t]+(?:${PART}[ \\t]+)*${AW}){0,4})[ \\t]*,?[ \\t]*$`, 'u');
const KEIN_ANSCHRIFTNAME = /^(?:Einschreiben|Persönlich|Vertraulich|Lieferadresse|Rechnungsadresse|Kontakt|Kunde|Kundin|Mieter|Vermieter|Eigentümer|Versicherter?|Patient(?:in)?|Wohnhaft|Name|Vorname|Nachname|Straße|Ort|PLZ|Telefon|Unterschrift|Hinweis|Objekt|Wohnung|Baustelle|Treffpunkt|Zählerstand|Abteilung|Zentrale|Hauptsitz|Postfach|Ladung|Einladung|Kündigung|Erinnerung|Gutschrift|Quittung|Lieferschein|Mietvertrag|Kaufvertrag|Termin|Ihr|Unsere?|Bei|Nach|Von|Vom|Für|Bitte|Wir|Sie|Es|Und|Oder|Auch|Adressat|Zustelladresse)$/iu;
const STRASSE_Z = "(?:⟦[^⟦⟧\\n]{1,24}⟧|\\p{Lu}[\\p{L}ß.'-]*(?:[ -][\\p{L}ß.'-]+){0,4}[ \\t]+[\\dOIl]{1,4}[ \\t]?[a-zA-Z]?(?:[ \\t]?[-/][ \\t]?\\d{1,4}[a-zA-Z]?)?)", PLZ_Z = '(?:(?:D-)?(?=[\\dOIl]*\\d)[\\dOIl]{5}(?!\\d)|⟦[^⟦⟧\\n]{1,24}⟧)';
const Z_STRASSE = new RegExp(`^${STRASSE_Z}[ \\t]*,?[ \\t]*$`, 'u'), Z_PLZ = new RegExp(`^${PLZ_Z}(?:[ \\t]+(?:\\p{Lu}|⟦)|[ \\t]*$)`, 'u'), Z_BEIDES = new RegExp(`^${STRASSE_Z}[ \\t]*[·•|,–—-][ \\t]*${PLZ_Z}`, 'u');
const EINZEILIG = new RegExp(`(?<![\\p{L}\\p{N}⟧\uE013_-])((?:c[/.]o[ \\t]*)?)(${AW}(?:[ \\t]+(?:${PART}[ \\t]+)*${AW}){0,3})(?=([ \\t]*[·•|,–—][ \\t]*|[ \\t]+-[ \\t]+)(?:(?:c[/.]o[ \\t]*)?${AW}(?:[ \\t]+${AW}){0,3}(?:[ \\t]*[·•|,–—][ \\t]*|[ \\t]+-[ \\t]+)){0,2}${STRASSE_Z}[ \\t]*[·•|,–—-]?[ \\t]*${PLZ_Z}(?!\\p{L}))`, 'gu');
/** Führende Anrede- und Formularwörter ab, Rest ist der Name; '' = keiner. */
function anschriftName(n, fest) {
  const w = n.split(/[ \t]+/); while (w.length && (KEIN_NAME.test(w[0]) || KEIN_ANSCHRIFTNAME.test(w[0]))) w.shift();
  const x = w.join(' '); if (!/\p{L}{3}/u.test(x) || w.some((y) => KEIN_NAME.test(y) || KEIN_ANSCHRIFTNAME.test(y)) || istFirma(x) || FIRMA_EIGEN.test(x) || BRANCHE.test(x) || UEBERSCHRIFT.test(x) || fest.some((f) => f.includes(x.toLocaleLowerCase('de')))) return '';
  return x;
}
const UEBERSCHRIFT = /(?:adresse|anschrift|zeiten|standorte?|filialen?|niederlassung|geschäftsstelle|sitz|stelle|eingang|empfang|parkplatz|anfahrt|kontakt|information(?:en)?|angaben|daten|ung|heit|keit|tion|schein|brief|vertrag)$/iu;
const FIRMA_EIGEN = /(?<!\p{L})(?:firma|praxis|schule|verein|team|service|center|zentrum|postfach|abteilung|energie|versicherung|stadtwerke|bank|verwaltung|amt|kasse)(?!\p{L})/iu;
export function namenAmAnschriftfeld(text0, merker, fest, istAnschrift) {
  // schon verdeckte Teile zählen nur als Straße oder PLZ/Ort, wenn sie das sind; die anderen stehen solange zwischen zwei Zeichen, die ebnen()
  // vorher aus jedem Text nimmt – sonst machte der Rückweg hier aus einem fremden „⟪NAME-1⟫“ einen echten Platzhalter
  const text = text0.replace(/⟦([^⟦⟧\n]*)⟧/g, (m, n) => (istAnschrift(m) ? m : `\uE012${n}\uE013`)), z = text.split('\n'), tun = (i) => { const m = ANSCHRIFT_NAME.exec(z[i].trim()); if (!m) return false; const n = anschriftName(m[2], fest); if (n) z[i] = z[i].replace(n, () => merker(n.replace(/,$/, ''), 'NAME')); return true; };
  for (let i = 1; i < z.length; i++) {
    const hier = z[i].trim(); let k = i + 1; while (k < z.length && k < i + 3 && !z[k].trim()) k++;
    if (!(Z_BEIDES.test(hier) || (/^⟦[^⟦⟧]*⟧$/.test(hier) && istAnschrift(hier) === 'ganz') || (Z_STRASSE.test(hier) && k < z.length && Z_PLZ.test(z[k].trim())))) continue;
    // bis zu vier Zeilen darüber (Name, c/o, zweiter Name, Zusatz); eine einzelne Leerzeile (Texterkennung) darf dazwischen liegen
    for (let j = i - 1, n = 0, leer = 0; j >= 0 && n < 4; j--) { const q = z[j].trim(); if (!q) { if (++leer > 1) break; continue; } n++; if (/[⟦\uE012]/.test(q)) continue; if (n > 1 && !/[ \t]/.test(q)) continue; if (!tun(j) && n > 1) break; }
  }
  return z.join('\n').replace(EINZEILIG, (m, co, n) => { const x = anschriftName(n, fest); return x ? co + n.replace(x, () => merker(x, 'NAME')) : m; }).replace(/\uE012([^\uE012\uE013\n]*)\uE013/g, '⟦$1⟧');
}

// ── Tabellen: unter einer Kopfzeile spaltenweise ─────────────────────────────────────────────────────────────────────────────
const PERSON_ART = '(?:mieters?|vermieters?|kindes|kind|patienten|kunden|versicherten|antragstellers?|kontoinhabers?|inhabers?|teilnehmers?|mitglieds|schülers?|fahrers?|eigentümers?|mitarbeiters?|person|eltern|mutter|vaters?)';
const KOEPFE = [
  ['sicher', new RegExp(`^(?:(?:vor|nach|zu|familien|geburts|ruf)namen?|vor- ?(?:und|u\\.|&) ?(?:nach|zu)namen?|(?:first|last|family|given|middle|full) ?name|surname|name (?:des|der|vom|von) (?:\\p{L}+ )?${PERSON_ART})$`, 'iu')],
  ['name', /^(?:name|namen|(?:unter|ver)?mieter(?:\/?in)?|patient(?:\/?in)?|kunde|kundin|kontakt(?:person)?|notfallkontakt|ansprechpartner(?:\/?in)?|(?:sach)?bearbeiter(?:\/?in)?|antragsteller(?:\/?in)?|versicherte[rn]?|mitglied|teilnehmer(?:\/?in)?|schüler(?:\/?in)?|kind|mitarbeiter(?:\/?in)?|fahrer(?:\/?in)?|(?:konto)?inhaber(?:\/?in)?|eigentümer(?:\/?in)?|empfänger(?:\/?in)?|absender(?:\/?in)?|contact|customer)$/iu],
  ['geb', /^(?:geburtsdatum|geburtstag|geboren(?: am)?|geb\.?(?:[- ]?(?:datum|dat\.?|am|tag))?|date of birth|birth ?da(?:te|y)|dob)$/iu],
  ['wohn', /^(?:wohnort|geburtsort|anschrift|adresse|stra(?:ß|ss)e(?:[ ,/]*(?:und )?(?:haus)?(?:nr\.?|nummer))?|address|street)$/iu], ['ort', /^(?:ort|plz|postleitzahl|plz ?[/,] ?(?:wohn)?ort|city|zip(?: code)?)$/iu],
  ['tel', /^(?:tele(?:fon|fax)(?:nummer|-?nr\.?)?|tel\.?|handy(?:nummer|-?nr\.?)?|mobil(?:nummer|-?nr\.?|telefon)?|fax|e-?mail(?:-?adresse)?|phone(?: number)?|mobile)$/iu],
  ['nr', /^(?:(?:kunden|versicherten|versicherungs|mitglieds|patienten|personal|vertrags|sozialversicherungs|renten(?:versicherungs)?|kranken(?:versicherten|kassen)?|ausweis|konto|steuer|kd|vers)\.?-? ?(?:nummer|nr\.?|id)|iban|konto|steuer-?id|aktenzeichen|kvnr)$/iu],
  ['ware', /^(?:menge|(?:einzel|gesamt|stück)?preis|artikel(?:nummer|-?nr\.?)?|stück(?:zahl)?|anzahl|einheit|bezeichnung|produkt|marke|größe|gewicht|farbe|ware)$/iu],
  ['sonst', /^(?:verbrauch|kosten|einheiten|zählerstand|zähler|raum|grund|thema|inhalt|stand|frist|pos\.?|position|nr\.?|lfd\.? ?nr\.?|datum|date|betrag|amount|summe|gesamt|saldo|zeitraum|beginn|ende|von|bis|uhrzeit|zeit|status|bemerkung(?:en)?|notiz|abteilung|funktion|rolle|wohnung|zimmer|raum|etage|miete|nebenkosten|kaution|leistung|art|typ|jahr|monat|tag|termin|unterschrift|beruf|alter|klasse|gruppe|ware|kategorie|konto(?:stand)|fällig(?: am)?)$/iu],
];
const SACHE = /^(?:catering|musik|technik|deko(?:ration)?|blumen|getränke|essen|fotograf(?:ie)?|transport|strom|wasser|gas|internet|heizung|hausmeister|garten|garage|keller|küche|bad|material|werkzeug|kuchen|torte|service|personal|energie|sonstiges|diverse[sr]?|summe|gesamt|total|zentrale|notruf|empfang|verwaltung|buchhaltung|vertrieb|einkauf|sommerfest|büro|lager|aula|turnhalle|bühne)$|(?:ung|heit|keit|schaft|tion|tät|kosten|gebühr|gebühren|miete|steuer|service|technik|material|raum|halle|saal|abend|feier|fest|papier|karte|gerät|dienst|haus|reise|kurs|ware|waren|wasser|strom|energie|geld|zeit|zeiten|zahlung|reinigung|versand)$/iu;
const zelleRein = (z) => z.trim().replace(/^["'„“”*]+|["'„“”*]+$/g, '').replace(/\s*\([^)]*\)\s*$/, '').replace(/["'„“”]+$/, '').replace(/[:*]+$/, '').trim();
const kopfArt = (z) => { const k = zelleRein(z); if (!k || /\d/.test(k)) return ''; const a = KOEPFE.find(([, re]) => re.test(k)); return a ? a[0] : '?'; };
/** Zellen mit Lage; weich: Leerzeichen als Trenner. */
function zellen(z, tr) {
  const aus = []; let a = 0; const re = tr === '\t' ? /\t/g : tr === '2' ? / {2,}/g : tr === '1' ? / +/g : tr === ',' ? /,(?!(?<=\d,)\d{2}(?!\d)(?!,\d{2}(?!\d)))/g : tr === ';' ? /;/g : /\|/g;
  for (const m of z.matchAll(re)) { aus.push([a, m.index]); a = m.index + m[0].length; } aus.push([a, z.length]);
  let l = aus.map(([x, y]) => { const t = z.slice(x, y), v = t.length - t.trimStart().length; return { a: x + v, t: t.trim() }; });
  if (tr === '|' || tr === '2' || tr === '1') { if (l.length && !l[0].t) l = l.slice(1); if (l.length && !l[l.length - 1].t) l = l.slice(0, -1); }
  return l;
}
/** Beschriftung einer Nummer („Steuer-ID“, „IdNr.“, „Kundennummer“, „IBAN“) ist nie ein Name, auch nicht in der Zeile unter „Vermieterin Mieterin“. Als Platzhalter
 *  weg, erkennt danach keine Regel mehr die Nummer dahinter. → [Name davor, Zwischenraum, Beschriftung] oder null. */
const NUMMER_WORT = /^([^\n]*?)(^|[\s,;|]+)((?:(?:\p{L}[\p{L}.-]*)?(?:nummer|nr|kennzeichen|zeichen)|(?:\p{L}[\p{L}.]*-)?id(?:-?nr)?|(?:steuer|ust|umsatzsteuer|wirtschafts)-?id(?:-?nr)?|iban|bic|swift|bankverbindung|konto|telefon|tel|telefax|fax|mobil|handy|e-?mail)[.:]*)$/iu;
export const nummerWort = (x) => { const t = String(x), kurz = t.replace(/\s+(?:[A-Z]|DE|AT|CH)$/, ''), m = NUMMER_WORT.exec(kurz); return m && (kurz === t || !m[1]) && !(m[1] && /^(?:Swift|Bic)$/.test(m[3])) ? [m[1], m[2], m[3]] : null; };   // „Taylor Swift“ ist ein Name   // „USt-IdNr. DE“, „Versichertennummer A“: der Anfang der Nummer klebt mit daran
const istNameZelle = (t) => { const w = t.replace(/,/g, ' ').split(/\s+/).filter(Boolean); return w.length > 0 && w.length <= 5 && w.every((x) => /^(?:\p{Lu}[\p{L}'’.-]*|von|van|de|der|den|zu|und|&)$/u.test(x)) && /^\p{Lu}/u.test(w[0]); };
/** bleibt: sammelt, was der Maskenkern hier fälschlich für einen Namen hielte (Kopfzeile, „Turnhalle“ unter „Ort“, „Catering“ unter „Name“). */
const istKopf = (l) => { const a = l.map(kopfArt); return !a.includes('') && a.some((y) => /^(?:sicher|name|geb|wohn|tel|nr)$/.test(y)); };
export function tabellenVerdecken(text, merke, bleibt = []) {
  const z = text.split('\n');
  for (let i = 0; i + 1 < z.length; i++) {
    const kopf = z[i]; if (/\d/.test(kopf) || kopf.trim().length < 6 || !/\p{L}/u.test(kopf)) continue;
    let k = i + 1; while (k < z.length && (/^[\s|:+=-]+$/.test(z[k]) && z[k].trim())) k++; if (k >= z.length || !z[k].trim()) continue;
    let tr = '', arten = null;
    for (const x of ['\t', '|', ';', '2', ',', '1']) {
      let l = zellen(kopf, x); if (x === '1' && l.length >= 2) l = koepfeOhneTrenner(kopf) || l; if (l.length < 2) continue; const a = l.map((c) => kopfArt(c.t)), weich = x === ',' || x === '1';
      if (a.includes('') || (weich ? a.includes('?') : a.includes('?') && zellen(z[k], x).length !== l.length) || !a.some((y) => /^(?:sicher|name|geb|wohn|tel|nr)$/.test(y))) continue;
      tr = x; arten = a; break;
    }
    if (!arten) continue;
    const kontext = arten.some((x) => /^(?:sicher|geb|wohn|nr)$/.test(x)), ware = arten.includes('ware') && !kontext; if (!arten.includes('?')) bleibt.push(kopf.trim()); if (ware) continue;
    for (; k < z.length; k++) {
      if (!z[k].trim()) { if (tr !== '1' && tr !== ',' && k + 1 < z.length && zellen(z[k + 1], tr).length === arten.length) continue; break; }   // eine Leerzeile mitten in der Tabelle
      if (/^[\s|:+=-]+$/.test(z[k])) continue;
      let l = zellen(z[k], tr); if (tr !== '1' && l.length < 2) break;
      if (tr === ',' && l.length === arten.length + 1 && /^\d{2}(?!\d)/.test(l[l.length - 1].t)) l = [...l.slice(0, -2), { a: l[l.length - 2].a, t: z[k].slice(l[l.length - 2].a).trim() }];
      const weg = [], dazu = (a, t, art) => { if (t && !t.includes('⟦')) weg.push([a, t, art]); };
      if (l.length === arten.length) l.forEach((c, n) => {
        const v = /^["'„“”]*/.exec(c.t)[0].length, t = c.t.slice(v).replace(/["'„“”]+$/, ''), a = c.a + v, x = arten[n], ziffern = (t.match(/\d/g) || []).length; if (!t || t.includes('⟦')) return;
        if (x === 'geb') dazu(a, t, 'GEBURTSDATUM'); else if (x === 'nr') { if (ziffern >= 2) dazu(a, t, 'NUMMER'); } else if (x === 'tel') { if (ziffern >= 4 || t.includes('@')) dazu(a, t, t.includes('@') ? 'MAIL' : 'TELEFON'); }
        else if (x === 'wohn' || (x === 'ort' && kontext)) { if (/[\p{L}\d]/u.test(t)) dazu(a, t, 'ADRESSE'); }
        else if (x === 'sicher') { if (/\p{L}/u.test(t) && t.split(/\s+/).length <= 5) dazu(a, t, 'NAME'); }
        else if (x === 'name') { if ((tr === '1' || tr === '2') && n && /^\d/.test(t) && /\d$/.test(l[n - 1].t)) return;   // „04321 987654“: eine Nummer, nicht zwei Spalten
          if (ziffern >= 6 || t.includes('@')) dazu(a, t, t.includes('@') ? 'MAIL' : 'TELEFON'); else if (istNameZelle(t) && !istFirma(t) && !t.split(/\s+/).some((y) => SACHE.test(y))) dazu(a, t, 'NAME'); else if (SACHE.test(t)) bleibt.push(t); }
        else if (x === 'ort' && !/\s/.test(t) && SACHE.test(t)) bleibt.push(t);
      });
      else if (tr === '1' || tr === '2') {   // mehr Wörter als Spalten („Lena Maria Kowalzik 03.04.1980 1.890,00“): Wörter vor der ersten Zahl und das Datum
        if (tr === '1' && !/\d/.test(z[k])) break; const m = /^\s*(\p{Lu}[^\d⟦]*?)\s+(?=\d)/u.exec(z[k]), h = /(\p{Lu}[\p{L}'’-]*(?:\s+\p{Lu}[\p{L}'’-]*){1,3})\s+(?=\d)/u.exec(z[k]); if (m && istNameZelle(m[1]) && arten.some((x) => x === 'sicher' || x === 'name') && !istFirma(m[1])) dazu(z[k].indexOf(m[1]), m[1], 'NAME'); else if (h && arten.includes('sicher') && !istFirma(h[1])) dazu(z[k].indexOf(h[1]), h[1], 'NAME');
        if (arten.includes('geb')) { const d = /\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}-\d{2}-\d{2}/.exec(z[k]); if (d) dazu(d.index, d[0], 'GEBURTSDATUM'); }
        if (arten.includes('nr')) for (const d of z[k].matchAll(/(?<![\d.,/-])[A-Z]{0,3}\d{5,}(?![\d.,/-])/g)) dazu(d.index, d[0], 'NUMMER');
      } else for (const c of l) { if (istNameZelle(c.t) && c.t.split(/\s+/).length >= 2 && !istFirma(c.t)) dazu(c.a, c.t, 'NAME'); else if (arten.includes('geb') && /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(c.t)) dazu(c.a, c.t, 'GEBURTSDATUM'); }
      for (const [a, t, art] of weg.sort((p, q) => q[0] - p[0])) z[k] = z[k].slice(0, a) + merke(t, art, art === 'NAME' ? nameWert(t) : nurHier(t)) + z[k].slice(a + t.length);
    }
    i = k - 1;
  }
  return z.join('\n');
}
/** Kopfzeile nur mit einfachen Leerzeichen, Überschriften auch aus mehreren Wörtern („First name Last name Date of birth“). */
function koepfeOhneTrenner(z) { const w = [...z.matchAll(/\S+/g)], aus = []; for (let i = 0; i < w.length;) { let n = Math.min(5, w.length - i); for (; n > 1; n--) { const t = z.slice(w[i].index, w[i + n - 1].index + w[i + n - 1][0].length), a = kopfArt(t); if (a && a !== '?') break; } aus.push({ a: w[i].index, t: z.slice(w[i].index, w[i + n - 1].index + w[i + n - 1][0].length) }); i += n; } return aus; }

// ── Beschriftung und Name in einer Zeile („Full name: …“, „Versicherte Person: …“; Befund Familienbüro, 22.12.2026) ───────────────
const IN = '(?:[/:*]?\\(?-?in(?:nen)?\\)?)?';
const LABEL_SICHER = '(?:nach)?name, ?vorname|vorname, ?(?:nach)?name|(?:full|first|last|family|given|middle|maiden|customer|patient|insured|client|member|employee|contact|account|tenant|applicant)(?:[’\']s)? ?names?|vor- ?(?:und|u\\.|&|/) ?(?:nach|zu|familien)?namen?|(?:nach|zu|vor|familien|geburts|kunden|mieter|patienten|empfänger|absender)namen?|name (?:des|der|vom|von) (?:\\p{L}+ )?' + PERSON_ART + '|surname|namen?';
const LABEL_PERSON = `besteller${IN}|verfasser${IN}|(?:betroffene|verstorbene|vertretene|zu betreuende)(?:r|n)?(?: person)?|(?:zustellung|versand|ausgabe) an|(?:mit)?versicherte(?:r|n|/r|\\(r\\))?(?: person)?|(?:konto|karten|wohnungs|vertrags|firmen)?inhaber${IN}|ansprech(?:partner${IN}|person)|kontaktperson|notfallkontakt|(?:rechnungs|zahlungs|leistungs|waren|brief|mit)?empfänger${IN}|absender${IN}|kunde|kundin|kund:in|(?:unter|haupt|ver|mit)?mieter${IN}|patient${IN}|auftrag(?:geber|nehmer)${IN}|(?:sach)?bearbeiter${IN}|(?:fahrzeug)?halter${IN}|fahrer${IN}|arbeitnehmer${IN}|(?:erziehungs|sorge)berechtigte(?:r|n|/r)?|betreuer${IN}|betreute(?:r|n)?|bevollmächtigte(?:r|n|/r)?|ehe(?:partner${IN}|gatt(?:e|in)|frau|mann)|lebenspartner${IN}|(?:groß|schwieger|pflege)?(?:eltern|mutter|vater)|kind(?:er)?|sohn|tochter|bruder|schwester|geschwister|eheleute|familie|(?:ver)?käufer${IN}|eigentümer${IN}|antragsteller${IN}|unterzeichner${IN}|zeug(?:e|in)|teilnehmer${IN}|schüler${IN}|mitarbeiter${IN}|(?:ge(?:samt|setz))?lich(?:e|er|en)? vertreter${IN}|kläger${IN}|beklagte(?:r|n|/r)?|beschuldigte(?:r|n|/r)?|angeklagte(?:r|n)?|geschädigte(?:r|n)?|schuldner${IN}|gläubiger${IN}|erblasser${IN}|erb(?:e|in|en)|(?:ver)?pächter${IN}|mitglied|bewohner${IN}|pflegebedürftige(?:r|n)?(?: person)?|begünstigte(?:r|n|/r)?|auszubildende(?:r|n|/r)?|ausbilder${IN}|praktikant${IN}|vollmachtgeber${IN}|bürg(?:e|in)|(?:rechnung|lieferung|zahlung|brief|kopie|versand) an|(?:bearbeitet|erstellt|geprüft|genehmigt|unterschrieben|ausgestellt|betreut|vertreten) (?:von|durch)|unterschrift|gez\\.?`
  + '|insured(?: person)?|policy ?holder|account ?holder|card ?holder|beneficiary|contact(?: person)?|tenant|landlord|employee|payee|payer|applicant|claimant|client|customer|recipient|sender|signed(?: by)?|guardian|spouse|parents?|mother|father|child(?:ren)?|son|daughter|next of kin|driver|buyer|seller|patient';
const LABEL_WORT = '(?:von|vom|van|vander|de|del|della|der|den|di|da|dos|zu|zur|ten|ter|bin|al|el|la|le)', NW = "\\p{Lu}[\\p{L}'’.-]*", LABEL_UND = '(?:und|u\\.|&|\\+|and|sowie)', LABEL_NAME = `${NW}(?:(?:[ ]${LABEL_WORT}){0,2}(?:,[ ]?|[ ](?:${LABEL_UND}[ ])?)${NW}){0,7}`;   // zwei Leerzeichen trennen Spalten, nicht Namen
const LABEL_RE = new RegExp(`(^|[\\t|;,]|[ ]{2,}|[.!?][ ]|(?<=[^\\p{L}\\n][ ]))((?:${LABEL_SICHER})|(?:${LABEL_PERSON}))((?:[ \\t]*[:=]|[ \\t]*\\|)[ \\t]*(?:\\n[ \\t]*)?|\\t[ \\t]*|[ ]{2,}|[ ])(${LABEL_NAME})(?=([^\\n]?))`, 'gimu');
// Mitten in der Zeile nach einem Wort („… Kind : Sandkuhl“): nur mit Doppelpunkt oder Strich
const LABEL_MITTEN = new RegExp(`((?<=[\\p{L}⟧][ \\t]))((?:${LABEL_SICHER})|(?:${LABEL_PERSON}))([ ]*[:|\\t][ ]*|[ ])(${LABEL_NAME})(?=([^\\n]?))`, 'gimu');
const LABEL_ALLES = new RegExp(`^(?:${LABEL_SICHER}|${LABEL_PERSON})$`, 'iu');
/** Wie replace, nur geht die Suche gleich hinter dem Verdeckten weiter: „Kind: ADAC, Mieter: Wolf“ – die zweite Beschriftung steckt im Fund der ersten. */
function durchgehen(text, re, fn) {
  let aus = '', pos = 0, m; const r = new RegExp(re.source, re.flags); while ((m = r.exec(text))) { const e = fn(...m, m.index, text);
    if (typeof e === 'string') { r.lastIndex = Math.max(m.index + 1, m.index + m[1].length + m[2].length + m[3].length); continue; } aus += text.slice(pos, m.index) + e.neu; pos = r.lastIndex = e.bis; }
  return aus + text.slice(pos);
}
/** merke(klar, art, wert) → Zeichen. Firmen, Behörden, Sachen und Formularwörter bleiben lesbar. */
export function namenAusBeschriftung(text, merke) {
  const kein = (w) => KEIN_NAME.test(w) || KEIN_ANSCHRIFTNAME.test(w) || SACHE.test(w) || LABEL_ALLES.test(w) || LABEL_NICHT.test(w);
  // Von hinten nach vorn in Zeilen: eine lange Zeile mit vielen Zellen bleibt ein Durchlauf
  const einsetzen = (m, vor, label, trenn, roh, nach, ab, ganz) => {
    if (!/^\p{Lu}/u.test(roh)) return m;                                            // das i-Flag gilt den Beschriftungen, nicht dem Namen
    const w = []; for (const t of roh.split(/(,?[ ]+|,)/)) w.push(t); while (w.length && !/^\p{Lu}/u.test(w[w.length - 1])) w.pop();
    // Leeres Formular („Vorname:“ und darunter „Geburtsdatum:“): was selbst vor einem Doppelpunkt steht, ist die nächste Beschriftung
    if (/^[ \t]*:/.test(ganz.slice(ab + m.length, ab + m.length + 40))) { w.pop(); while (w.length && !/^\p{Lu}/u.test(w[w.length - 1])) w.pop(); if (!w.length || (/\n/.test(trenn) && !roh.includes(','))) return m; }
    let n = w.join(''); const knapp = /^[ ]$/.test(trenn), worte = () => n.split(/[ ,]+/).filter((x) => /^\p{Lu}/u.test(x));
    // Name endet vor dem ersten Wort, das keiner ist („Jorin Mooskamp Datum“), oder vor einer weiteren Beschriftung („Jorin Mooskamp, Ort“)
    for (;;) { const l = n.split(/(,?[ ]+|,)/), i = l.findIndex((x, k) => k % 2 === 0 && x && !LABEL_KLEIN.test(x) && !LABEL_U.test(x) && (kein(x.replace(/[.]$/, '')) || !/^\p{Lu}/u.test(x) || (k > 1 && /,/.test(l[k - 1]) && istFirma(x)))); if (i < 0) break; n = l.slice(0, i).join('').replace(/[ ,]+$/, ''); if (!n) return m; }
    n = n.replace(LABEL_ENDE, ''); const zahl = worte().length; if (!zahl || istFirma(n) || FIRMA_EIGEN.test(n) || BRANCHE.test(n)) return m;
    const danach = ganz.slice(ab + m.length - 0, ab + m.length + 1), rest = n.length < roh.length; if (zahl === 1 && !knapp && !LABEL_FEST.test(label) && !((/[:=]/.test(trenn) || (/^[ ]*\|[ ]*$/.test(trenn) && /^[ ]*(?:$|[\n\t,;]|[ ]{2})/.test(ganz.slice(ab + vor.length + label.length + trenn.length + n.length, ab + m.length + 9))) || (/^[ ]*\t[ ]*$/.test(trenn) && /[:⟦]/.test(/[^\n]*$/.exec(ganz.slice(Math.max(0, ab - 300), ab))[0])) || (/^[ ]*\|[ ]*$|^[ ]*\t[ ]*$|^[ ]{2,}$/.test(trenn) && (/[^\n]*$/.exec(ganz.slice(Math.max(0, ab - 300), ab + vor.length))[0] + /^[^\n]*/.exec(ganz.slice(ab + vor.length + label.length + trenn.length, ab + m.length + 300))[0]).search(/^[ ]{2,3}$/.test(trenn) ? /[|]|[ ]{4}/ : /[\t|]|[ ]{4}/) < 0) || (/[\t|]|[ ]{2}/.test(trenn) && /^[ ]?(?:,|\()[ ]?\p{Lu}|^[ ]{2,3}\p{Lu}|^[ ]*\n\p{Lu}[\p{L}'’-]+[ \t]*(?:\n|$)/u.test(ganz.slice(ab + m.length, ab + m.length + 40)))) && LABEL_PERSONEN.test(label) && !LABEL_EINZELN.test(n) && !/^\p{Lu}{2,5}$/u.test(n) && (!/^[ ]?[\p{L}\d]/u.test(ganz.slice(ab + vor.length + label.length + trenn.length + n.length)) || NEUER_TEIL.test(ganz.slice(ab + vor.length + label.length + trenn.length + n.length, ab + m.length + 60))))) return m; if (zahl === 1 && ((/^\p{Lu}{2,5}$/u.test(n) && !/^[\p{Lu}, ]{4,}$/u.test(label) && !/^(?:vor|nach|zu|familien|geburts)name$/i.test(label)) || /^[ ]\d/.test(ganz.slice(ab + vor.length + label.length + trenn.length + n.length)))) return m; if (zahl === 1 && knapp && (LABEL_EINZELN.test(n) || !(LABEL_PERSONEN.test(label) || (/^(?:name|nachname|vorname|vor- und nachname)$/i.test(label) && /^[ ]*(?:[,;\n\t]|$)/.test(ganz.slice(ab + m.length, ab + m.length + 40))) || (LABEL_FEST.test(label) && /^(?:[ ]{2,}\S|[ ]*\t|[ ]*\n\p{Lu}[\p{L}'’-]+[ ]*(?:[\n\t,;]|$)|[ ]?\([ ]?\p{Lu}|[ ],)/u.test(ganz.slice(ab + m.length, ab + m.length + 40)))))) return m;
    if (knapp && ((rest && !/^(?:Herrn?|Frau|An|Familie|Eheleute|Dr\.?|Prof\.?)$/i.test((/^[ ,]*([^ :,]+)/.exec(roh.slice(n.length)) || [])[1] || '') && !((n.includes(',') || /^[ ]*,/.test(roh.slice(n.length))) && kein((/^[ ,]*([^ :,.]+)/.exec(roh.slice(n.length)) || [])[1] || '-')) && !LABEL_ALLES.test((/^[ ,]*([^ :,]+)/.exec(roh.slice(n.length)) || [])[1] || '')) || (!rest && danach && !/[\n\t,;|]/.test(danach) && !(LABEL_PERSONEN.test(label) || LABEL_FEST.test(label) ? /^(?:[ ]{2,}|[ ]?\([ ]?\p{Lu}|[ ],)/u : /^(?!)/).test(ganz.slice(ab + m.length, ab + m.length + 6))) || !/^(?:|[ \t]*)$/.test(vor))) return m;   // ohne Doppelpunkt nur, wenn die Zeile genau so aussieht
    // „Tilda und Jorin Mooskamp“: jeder Name für sich, das „und“ bleibt lesbar
    return { neu: `${vor}${label}${trenn}${n.split(LABEL_TEILEN).map((x, k) => (k % 2 ? x : merke(x, 'NAME', nameWert(x)))).join('')}`, bis: ab + vor.length + label.length + trenn.length + n.length };
  };
  return durchgehen(durchgehen(text, LABEL_RE, einsetzen), LABEL_MITTEN, einsetzen).replace(LABEL_KLEINNAME, (m, vor, label, trenn, n) => (n.split(' ').filter((x) => !LABEL_U.test(x)).some((x) => LABEL_ALLTAG.test(x) || LABEL_ENDUNG.test(x) || kein(x)) || istFirma(n) || BRANCHE.test(n) ? m : `${vor}${label}${trenn}${n.split(LABEL_TEILEN).map((x, k) => (k % 2 ? x : merke(x, 'NAME', nameWert(x)))).join('')}`));
}
const LABEL_EINZELN = /^(?:haftung|beide|einzelheiten|erwachsene[rn]?|kinder|krank|gesund|staat|erde|natur|rückseite|vorderseite|oben|unten|hier|geld|platz|zuschlag|freibetrag|tag|teil|haus|gottes|sprache|schutz|partei|parteien)$/iu, LABEL_PERSONEN = /^(?:arbeitnehmer(?:in)?|mitarbeiter(?:in)?|teilnehmer(?:in)?|schüler(?:in)?|halter(?:in)?|kinder|eltern|versicherte[rn]?|versicherte person|kunde|kundin|antragsteller(?:in)?|ansprechpartner(?:in)?|kontoinhaber(?:in)?|beklagte[rn]?|gläubiger(?:in)?|pächter(?:in)?|rechnung an|lieferung an|bearbeitet von|erstellt von|kind|sohn|tochter|bruder|schwester|mutter|vater|familie|absender(?:in)?|empfänger(?:in)?|mieter(?:in)?|fahrer(?:in)?|patient(?:in)?|zeug(?:e|in)|mitglied|bewohner(?:in)?|kläger(?:in)?|schuldner(?:in)?|erb(?:e|in)|unterzeichner(?:in)?|child|son|daughter|mother|father|patient|tenant)$/iu;
const LABEL_FEST = new RegExp(`^(?:${LABEL_SICHER})$`, 'iu'), LABEL_U = new RegExp(`^${LABEL_UND}$`, 'u'), LABEL_TEILEN = new RegExp(`([ ]+${LABEL_UND}[ ]+)`, 'u'), LABEL_ENDE = new RegExp(`(?:[ ,]+(?:${LABEL_UND}|${LABEL_WORT}))+$`, 'u');
// Klein geschrieben („Kunde: jorin mooskamp“): nur mit Doppelpunkt und nur, wenn genau zwei oder drei Wörter die Zeile füllen, keines davon ein Alltagswort
const LABEL_KLEINNAME = new RegExp(`(^|[\t|;])((?:${LABEL_SICHER})|(?:${LABEL_PERSON}))([ \t]*[:=][ \t]*)(\\p{L}[\\p{L}'’-]{2,}(?: (?:${LABEL_UND} )?\\p{L}[\\p{L}'’-]{2,}){1,3})(?=[ \t]*(?:$|[\n\t|;]))`, 'gimu');
const LABEL_ALLTAG = /^(?:der|die|das|den|dem|des|ein|eine[rnms]?|und|oder|nicht|noch|nur|auch|mit|ohne|für|von|vom|zum|zur|bei|nach|vor|auf|aus|über|unter|bis|seit|wie|als|wenn|dass|ist|sind|war|hat|haben|wird|werden|kann|muss|soll|bitte|siehe|oben|unten|hier|dort|alle|jede[rns]?|kein[er]?|neue[rns]?|alte[rns]?|erste[rns]?|zweite[rns]?|selbst|zahlt|ruft|meldet|kommt|wünscht|möchte|gesucht|geändert|bekannt|unbekannt|erforderlich|fehlt|folgt|offen|privat|gesetzlich|wohnhaft|verstorben|volljährig|minderjährig|the|and|for|with|not|see|above|below|please|new|old|same|none|unknown|required|missing|page|deutlich|leserlich|ausfüllen|eintragen|ankreuzen|unterschreiben|wechselt|vorhanden|anwesend|abwesend|ganze[rns]?|eigene[rns]?|zwei|drei|vier|fünf|sechs|heute|gestern|morgen|immer|krank|gesund|beide[rn]?|parteien|getrennt|gemeinsam|ledig|verheiratet|geschieden|verwitwet|allein|zuhause|weiblich|männlich|divers|erledigt|bezahlt|angerufen|informiert|persönlich|telefonisch|schriftlich)$/iu, LABEL_ENDUNG = /^\p{Ll}*(?:end|lich|isch|bar|los|iert|eien|ungen|tätig)$/u;
const LABEL_KLEIN = new RegExp(`^${LABEL_WORT}$`, 'u');
const LABEL_NICHT = /^(?:\p{L}+nr|person|menge|preis|einzelpreis|gesamtpreis|anzahl|einheit|artikel|position|verbrauch|bezeichnung|beschreibung|bemerkung(?:en)?|status|typ|art|größe|farbe|titel|thema|klasse|gruppe|abteilung|funktion|rolle|beruf|geschlecht|alter|kosten|wert|zahlbar|fällig|termin|mietbeginn|konto|karte|kasse|betrag|agentur|bundesagentur|gema|adac|dr|prof|dipl|steuer(?:-.+)?|iban|bic|tel|telefon|mobil|handy|fax|e-?mail|geb|geburtsdatum|geburtsort|\p{L}+(?:nummer|datum)|\p{L}+-(?:id|nr|nummer)|vor-?|nach-|zu-|familien-|geburts-|frist|fristen|edelstahl|aluminium|kunststoff|holz|metall|siehe|wie|unbekannt|keine?r?|ja|nein|privat|intern|extern|neu|alt|offen|bitte|folgt|diverse|team|support|service|info|hotline|online|monat|datum|ort|stempel|kopie|original|january|february|march|april|may|june|july|august|september|october|november|december|see|none|n\/a|unknown|page|date|the|your|our|department|office)$/iu;

// ── Anrede und Name, was der gepinnte Kern nicht kennt (Abnahme 22.12.2026): Adelswort gleich hinter der Anrede, alles GROSS, Zeilenumbruch ──────
// Titel, normal und GROSS („Dr.“, „PROF. DR. MED.“, „DIPL.-ING.“, „PD DR.“). Allein ist ein Titel nie ein Fund.
const T_WORT = ['PD', 'Priv', 'Doz', 'Dr', 'Prof', 'Mag', 'Dipl', 'Ing', 'med', 'dent', 'vet', 'jur', 'rer', 'nat', 'pol', 'oec', 'phil', 'habil', 'theol', 'agr', 'sc', 'hum', 'iur', 'mult'].flatMap((x) => [...new Set([x, x.toUpperCase()])]).join('|');
const T_KETTE = `(?=PD|D[rR]|P[rR][oO][fF]|M[aA][gG]|D[iI][pP][lL]|P[rR][iI][vV]|I[nN][gG])(?:(?:(?:PD|Dr|DR)(?=[ ]\\p{Lu})|(?:Dipl|DIPL|Priv|PRIV|Dr|DR)\\.?-\\p{L}{2,8}\\.?|[hH]\\.[ ]?[cC]\\.|(?:${T_WORT})\\.)[ ]{0,2}){1,6}`;
/** Allein ein Titel oder eine Anrede: nur „Herr/Herrn/Frau/Familie/Eheleute“, „Dr“, „Prof“, „Dipl“, „PD“. „Phil“, „Pol“, „Ing“, „Mag“ allein sind Namen;
 *  als Titel zählen solche Zusätze nur mit Punkt in einer Kette („Dr. phil.“, „Dipl.-Ing.“), am Ende des Fundes ohne Punkt nur klein („Dr. med“). */
const T_ANREDE = '(?:Herrn?|HERRN?|Frau|FRAU|Familie|FAMILIE|Eheleute|EHELEUTE)', T_KOPF = '(?:Dr|DR|Prof|PROF|Dipl|DIPL|PD)';
const NUR_TITEL = new RegExp(`^(?:${T_ANREDE}(?:[ ]+|$))*(?:${T_KOPF}(?:[ .-]+|$)(?:(?:${T_KOPF}|(?:${T_WORT}|h|c|H|C)\\.)(?:[ .-]+|$))*(?:(?<=[ .-])(?:med|dent|vet|jur|iur|rer|nat|pol|oec|phil|habil|theol|agr|sc|hum|mult|h\\.[ ]?c)|(?<=(?:Dipl|DIPL|Dr|DR)\\.?-)(?:Ing|ING))?)?$`, 'u');
export const nurTitel = (x) => { const w = String(x).trim(); return w.length > 0 && w.length < 80 && NUR_TITEL.test(w); };
export const titelWort = (x) => new RegExp(`^(?:${T_WORT})$`, 'iu').test(x);
/** Steht der Fund als Teil einer Titelkette da? („PHIL“ in „DR. PHIL. KOCH“, „Mag“ in „Mag. ⟦…⟧“) vor/nach: der Text davor und dahinter. */
const KETTE_ENDE = new RegExp(`(?<![\\p{L}\\p{N}])(?:${T_ANREDE}[ ]+)?${T_KETTE}$`, 'u');
export function titelStelle(vor, wert, nach) {
  if (nurTitel(wert)) return true;
  const w = wert.replace(new RegExp(`^(?:${T_ANREDE}[ ]+)+`, 'u'), ''); if (/^(?:Mag|MAG)$/.test(w)) return /^\.[ ]?(?:⟦|\p{Lu}\.[ ]?\p{Lu})/u.test(nach);
  if (!w || !nach.startsWith('.') || (/^[\p{Lu} .-]+$/u.test(w) && !/^\.[ ]*[\p{L}⟦-]/u.test(nach))) return false;   // „HERR DR. PHIL.“ am Satzende: im Zweifel ein Name
  const m = KETTE_ENDE.exec(`${vor.slice(-60)}${w}.`); if (!m) return false; const k = m[0].replace(new RegExp(`^${T_ANREDE}[ ]+`, 'u'), '').trim();
  return !/^ING/i.test(k) && k.length >= w.length + 1 && (/[ .-]/.test(w) || k.length > w.length + 1);
}
const A_TITEL = '(?:(?:Dr|Prof|Dipl|Mag|Ing|med|jur|rer|nat|phil|h|c)\\.[ \\t]*(?:-[ ]?Ing\\.[ ]*)?)*', A_ADEL = '(?:von|vom|van|de|del|della|den|der|dem|di|da|dos|du|zu|zur|zum|ten|ter|la|le|al|el|bin)', A_WORT = "\\p{Lu}[\\p{Ll}ß]+(?:[-'’]\\p{Lu}?[\\p{Ll}ß]+)*";
const ANREDE_ADEL = new RegExp(`((?<!\\p{L})(?:Herrn?|Frau|Fräulein|Familie|Eheleute|Hr\\.|Fr\\.)[ \\t]+${A_TITEL})((?:${A_WORT}[ ]){0,2}(?:${A_ADEL}[ ]){1,3}${A_WORT})(?!\\p{L})`, 'gu');
const ANREDE_GROSS = new RegExp(`((?<!\\p{L})(?:HERRN?|FRAU|FRÄULEIN|FAMILIE|EHELEUTE)[ \\t]+(?:${T_KETTE})?)((?:(?:VON|VAN|DE|DER|DEN|ZU)[ ])*\\p{Lu}[\\p{Lu}'’-]+(?:[ ](?:(?:VON|VAN|DE|DER|DEN|ZU)[ ])*\\p{Lu}[\\p{Lu}'’-]+){0,3})(?!\\p{L})`, 'gu');
const ANREDE_UMBRUCH = new RegExp(`((?<!\\p{L})(?:Herrn?|Frau|Familie|Eheleute)[ \\t]+${A_TITEL})(${A_WORT}(?:[ ]${A_WORT}){0,2})([ \\t]*\\n[ \\t]*)(${A_WORT})(?![\\p{L}:]|[ ]*:)`, 'gu');
const SILBE = new RegExp(`((?<!\\p{L})(?:Herrn?|Frau|Familie|Eheleute)[ \\t]+${A_TITEL}(?:${A_WORT}[ ])?)(\\p{Lu}\\p{Ll}+-[ \\t]*\\n[ \\t]*\\p{Ll}{2,})(?!\\p{L})`, 'gu');
const GROSS_ENDE = /^(?:UND|ODER|IST|SIND|HAT|HABEN|WIRD|WERDEN|WAR|ZAHLT|ZAHLEN|BITTE|AM|IM|IN|AN|AUF|MIT|FÜR|VOM|ZUM|ZUR|BIS|DIE|DAS|EIN|EINE|NICHT|WOHNT|GEBOREN|GEB|TEL|IHR|IHRE|IHREN|SIE|WIR|DATUM|SEITE|RECHNUNG|MAHNUNG|BESCHEID|ANTRAG|VERTRAG|BETREFF)$/u;
export function anredeNamen(text, merker) {
  return text.replace(SILBE, (m, a, n) => a + merker(n, 'NAME'))
    .replace(ANREDE_ADEL, (m, a, n) => a + merker(n, 'NAME'))
    .replace(ANREDE_GROSS, (m, a, n, ab, ganz) => { if (titelStelle(a, n, ganz.slice(ab + m.length, ab + m.length + 9))) return m; const w = n.split(' '), i = w.findIndex((x) => GROSS_ENDE.test(x)), v = (i < 0 ? w : w.slice(0, i)).join(' '); return v ? a + merker(v, 'NAME', undefined, /^(?:PROF|DIPL)$/.test(v) && ganz[ab + m.length] !== '.') + n.slice(v.length) : m; })   // „FRAU PROF zahlt“: ohne Punkt und ohne Namen dahinter ist es der Name
    .replace(ANREDE_UMBRUCH, (m, a, n, leer, x) => (n.includes(' ') || KEIN_NAME.test(x) || KEIN_ANSCHRIFTNAME.test(x) || UMBRUCH_NIE.test(x) || LABEL_NICHT.test(x) || istFirma(x) || SACHE.test(x) ? m : a + merker(n, 'NAME') + leer + merker(x, 'NAME')))
    .replace(new RegExp(`((?<!\\p{L})(?:(?:HERRN?|FRAU|Herrn?|Frau|Familie|Eheleute)[ ]{1,3}(?:${T_KETTE})?|${T_KETTE})(?:(?:von|van|de|der|den|zu|VON|VAN|DE|DER|DEN|ZU)[ ]){0,2})((?:\\p{Lu}\\.[ ]?){0,2}\\p{Lu}[\\p{L}'’-]{2,}(?:[ ]{1,2}(?:(?:VON|VAN|DE|DER|DEN|ZU)[ ]){0,2}\\p{Lu}[\\p{Lu}'’-]{2,})?)(?![\\p{L}.])`, 'gu'), (m, a, n) => { const w = n.split(/[ ]+/).filter((x) => !x.endsWith('.') && !/^(?:VON|VAN|DE|DER|DEN|ZU)$/.test(x)), gross = w.some((x) => /^[\p{Lu}'’-]+$/u.test(x)); if (!(gross || /\p{Lu}\./u.test(n) || /^(?:HERR|FRAU)/.test(a) || /[ ](?:von|van|de|der|den|zu)[ ]$/.test(a) || /(?:^|[ ])(?:PD|DR|Dr|Mag\.|Dr\.?-Ing\.|(?:DR|PROF|DIPL)\..*)[ ]*$/.test(a))) return m;
      const nie = (x) => GROSS_ENDE.test(x) || KEIN_NAME.test(x) || UMBRUCH_NIE.test(x) || SACHE.test(x) || istFirma(x); if (nie(w[0])) return m; if (w[1] && nie(w[1])) { const kurz = n.slice(0, n.lastIndexOf(w[1])).trimEnd(); return a + merker(kurz, 'NAME') + n.slice(kurz.length); } return a + merker(n, 'NAME', undefined, /^(?:PROF|DIPL)$/.test(n)); })
    .replace(NAME_GEBOREN, (m, n) => { const w = n.split(' '), nie = (x) => KEIN_NAME.test(x) || KEIN_ANSCHRIFTNAME.test(x) || SACHE.test(x) || UMBRUCH_NIE.test(x) || /^(?:Frau|Herrn?|Familie|Eheleute|Kind|Sohn|Tochter)$/.test(x); let i = 0; while (i < w.length && nie(w[i])) i++;
      const v = w.slice(i).join(' '); return !v || w.slice(i).some(nie) || istFirma(v) ? m : n.slice(0, n.length - v.length) + merker(v, 'NAME'); })
    .replace(/(?<![\p{L}\p{N}-])\p{Lu}\p{Ll}{2,}(?:stieg|steig|steg|kamp|redder|twiete|brook|koppel|horst|pfad)[ ]\d{1,4}(?:[ ]?[a-z](?!\p{L}))?(?![\p{L}\p{N}]|[.,]\d|[ ]?(?:€|EUR|Euro|%))/gu, (m) => merker(m, 'ADRESSE'))
    .replace(/(?<=^|\n)([ \t]*)((?:D-)?\d{5}[ ]+)(\p{Lu}[\p{Lu}-]{2,}(?:[ ]\p{Lu}[\p{Lu}-]+){0,2})(?=[ \t]*(?:\n|$))/gu, (m, v, plz, ort) => (/^(?:EUR|EURO|USD|CHF|KWH|KW|KG|STK|STÜCK|KM|CENT|PUNKTE)$/u.test(ort) ? m : v + merker(plz + ort, 'ORT')));
}
// „Berit Osterloh, geboren 03.04.1980“ ohne Anrede
const NAME_GEBOREN = new RegExp(`(?<![\\p{L}\\p{N}-])(${A_WORT}(?:[ ]${A_WORT}){1,2})(?=,?[ ]\\(?(?:geb\\.|geboren|\\*)[ ]?(?:am[ ])?\\d)`, 'gu');
const UMBRUCH_NIE = /^(?:Sie|Ihr|Ihre|Ihren|Ihrem|Ihrer|Wir|Ich|Es|Er|Bitte|Am|Im|In|An|Auf|Mit|Für|Von|Vom|Zum|Zur|Bei|Nach|Wenn|Da|Hier|Hiermit|Diese[rs]?|Dieses|Guten|Hallo|Liebe[r]?|Danke|Vielen|Straße|Telefon|Tel|Geburtsdatum|Kundennummer|Vertragsnummer|Aktenzeichen|Az|Zahlung|Miete|Strom|Euro|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag|Herrn?|Frau|Familie)$/u;

/** Feste Ausdrücke, die der gepinnte Kern für einen Namen hielte („Kind Krank“, „Mitgliedsnummer:“ im leeren Formular). */
// ── Anschrift als Ganzes (Nachabnahme 1.0.33): Straße mit PLZ und Ort, in einer Zeile oder untereinander, auch GROSS und plattdeutsch ──────────────
const beides = (l) => `(?:${l.split('|').flatMap((x) => [x, x.toUpperCase()]).join('|')})`;
const AN_VOR = beides('Am|An|Im|In|Zum|Zur|Auf|Aus|Bei|Beim|Vor|Vorm|Hinter|Hinterm|Hintern|Unter|Unterm|Über|Überm|Neben|Nebenm|Op|Opn|Achter|Achtern|Achterm|Ünner|Bi|Bim|Bin|Ut|To|Tom|Tor|Up'), AN_ART = beides("de|den|der|dem|das|dat|die|'t|’t|’n|em");
const AN_NUMMER = '\\d{1,4}(?:[ ]?[A-Za-z](?!\\p{L}))?(?:[ ]?[-/–][ ]?\\d{1,4}[A-Za-z]?)?(?!\\d|[.,]\\d)', AN_WORT = "\\p{Lu}[\\p{L}'’]+(?:-[\\p{L}'’]+)*";
// „Alter Markt 3“, „Großer Kamp 5“: das Eigenschaftswort gehört zur Straße
const AN_EIGEN = `(?:${beides('Alt|Neu|Groß|Gross|Klein|Lang|Kurz|Hoh|Breit|Schmal|Ober|Unter|Vorder|Hinter|Inner|Äußer|Schön|Grün|Weiß|Schwarz|Rot|Kalt|Warm|Tief|Krumm|Heilig|Bunt|Spitz|Gelb|Frei')}(?:e[rns]?|E[RNS]?)|${beides('Zwei|Drei|Vier|Fünf|Sechs|Sieben|Acht|Neun|Zehn|Zwölf')}|(?<=(?:^|\\n|[,;][ ])[ \\t]{0,8})\\p{Lu}\\p{L}+(?:e|er|en|es|E|ER|EN|ES))`;
const AN_STRASSE = `(?:${beides('Straße|Strasse|Allee|Platz|Weg|Ring|Ufer|Park|Damm|Gasse|Chaussee')}[ ]${beides('der|des|dem|am|zum|zur|an der')}[ ](?:\\d{1,2}\\.[ ])?)?(?:${AN_VOR}(?:[ ]${AN_ART})?[ ](?:\\p{Lu}\\p{L}+(?:en|er|em|n|EN|ER|EM|N)[ ])?|${AN_EIGEN}[ ]|(?:\\p{Lu}\\p{L}+(?:e|er|en|E|ER|EN)[ ])(?=(?:Stra(?:ß|ss)e|Weg|Allee|Reihe|Gasse|Twiete|STRASSE|WEG|ALLEE|REIHE|GASSE|TWIETE)[ ]))?${AN_WORT}\\.?[ ]{1,2}${AN_NUMMER}`;
const AN_ORT = `(?:D-)?\\d{5}[ ]+(?:(?:St\\.|ST\\.|Sankt|SANKT|Bad|BAD|Klein|KLEIN|Groß|GROSS|GROß|Alt|ALT|Neu|NEU|Markt|MARKT|Hohen|HOHEN)[ ]?)?${AN_WORT}(?:[ ](?:(?:[vaibVAIB]\\.[ ]?(?:[dD]\\.[ ]?)?|(?:am|an|im|in|ob|vor|bei|auf|AM|AN|IM|IN|OB|VOR|BEI|AUF)[ ](?:(?:der|den|dem|DER|DEN|DEM)[ ])?)\\p{Lu}[\\p{L}-]+))?(?:[ ]\\([\\p{L}. ]{2,16}\\))?`;
const AN_GANZ = new RegExp(`(?<![\\p{L}\\p{N}-])(${AN_STRASSE})([ ]{0,8}[,;]?[ \\t]{0,8}\\n?[ \\t]{0,8})(${AN_ORT})(?![\\p{L}\\p{N}])`, 'gu'), AN_ORT_ALLEIN = new RegExp(`(?<![\\p{L}\\p{N}-])(?=(?:D-)?\\d{5}[ ]+(?:St\\.|ST\\.|Sankt|SANKT|Bad|BAD)[ ]|(?:D-)?\\d{5}[ ]+${AN_WORT}[ ](?:[vaibVAIB]\\.|\\())(${AN_ORT})(?![\\p{L}\\p{N}])`, 'gu');
const AN_KEIN = /(?:^|[ ])(?:Seite|Nr|Nummer|Pos|Position|Tag|Woche|Monat|Jahr|Quartal|Band|Teil|Kapitel|Anlage|Absatz|Zeile|Punkt|Raum|Zimmer|Zeitraum|Stand|Datum|Tel|Telefon|Fax|Mobil|EUR|Euro|Summe|Betrag|Miete|Preis|Menge|Rechnung|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\.?[ ]+\d/iu;
/** merker(klar, art) → Zeichen */
export function anschriftGanz(text, merker) {
  return text.replace(AN_GANZ, (m, s, leer, o) => (AN_KEIN.test(s) ? m : merker(s, 'ADRESSE') + leer + merker(o, 'ORT'))).replace(AN_ORT_ALLEIN, (m, o) => merker(o, 'ORT'));
}
/** Der Name unmittelbar vor einer schon verdeckten Straße („HERRN OKE KOCH⏎⟦…⟧“, „Mooskamp , Jorin, ⟦…⟧“). istAdresse(Zeichen) */
export function namenVorAnschrift(text, istAdresse, merke) {
  const teil = `(?:(?<!k\\.[ ]?)\\p{Lu}\\.[ ]?)?${W_NAME}`, re = new RegExp(`(?<![\\p{L}\\p{N}'’-])(${teil}(?:[ ]{1,2}(?:(?:${A_ADEL}|VON|VAN|DE|DER|DEN|ZU)[ ]){0,2}${teil}){0,3}(?:[ ]?,[ ]?${W_NAME}|[ ]?\\([ ]?${W_NAME}[ ]?\\)(?:[ ]${W_NAME})?)?)([ ]{0,8}[,;]?[ \\t]{0,8}\\n?[ \\t]{0,8})(⟦m\\d+⟧)`, 'gu');
  const nie = (x) => nieName(x[0] + x.slice(1).toLowerCase()) || /^(?:An|Herrn?|Frau|Familie|Eheleute|Hd|Dr|Prof|Euro?|Geehrte[rs]?|Sehr|Firma)$|(?:adresse|anschrift|sitz|wohnort|standort|treffpunkt|stelle|eingang|büro|lager|parkplatz|praxis|schule|kirche|halle|museum|hotel|bahnhof|rathaus|krankenhaus)$/i.test(x);
  return text.replace(re, (m, n, leer, z, ab, ganz) => { if (!istAdresse(z)) return m; let i = 0, letztes = ''; for (const w of n.matchAll(/[\p{L}'’]+(?:-[\p{L}'’]+)*/gu)) if (!new RegExp(`^${A_ADEL}$`, 'iu').test(w[0]) && nie(w[0])) { i = w.index + w[0].length; letztes = w[0]; }
    let rest = n.slice(i); if (letztes && istFirma(letztes)) { const k = rest.search(/[,;(]/); if (k < 0) return m; rest = rest.slice(k); }   // „Stadtwerke Musterstadt⏎⟦…⟧“ ist die Firma, „Stadtwerke Musterstadt, Tannhagen ⟦…⟧“ nicht
    const v = rest.replace(/^[ .,()]+/, ''); if (!v || !/\p{Lu}[\p{L}'’]{2,}/u.test(v) || istFirma(v) || BRANCHE.test(v) || FIRMA_EIGEN.test(v)) return m; return n.slice(0, n.length - v.length) + merke(v, 'NAME') + leer + z; });
}
/** Rund um eine schon verdeckte Straße: Ort darunter, Rest des Namens darüber. merke(klar, art). */
export function umAnschrift(text, merke, klar = () => '') {
  const A = '⟦ADRESSE-\\d+⟧', nie = (x) => /^(?:EUR|USD|CHF|KWH|AG|KG|SE|UG|OHG)$/i.test(x) || nieName(x[0] + x.slice(1).toLowerCase());
  const kette = `(?:\\p{Lu}\\.[ ])?${W_NAME}(?:[ ]{1,2}(?:${A_ADEL}[ ]){0,2}${W_NAME}){0,2}(?:[ ]?,[ ]?${W_NAME})?`;
  return text.replace(new RegExp(`((?:⟦[A-Z][A-Z0-9_]*-\\d+⟧|\\d)[ \\t]+)(${kette})(?=[ \\t]*\\n[ \\t]*(?:⟦(?:NAME|PERSON)-\\d+⟧[ \\t]*\\n[ \\t]*)?${A})`, 'gu'), (m, a, n) => (n.split(/[ ,]+/).some(nie) ? m : a + merke(n, 'NAME')))
    .replace(new RegExp(`(${A}[ \\t]*\\n[ \\t]*)((?:D-)?\\d{5}[ ]\\p{Lu}[\\p{L}-]{2,})`, 'gu'), (m, a, o) => a + merke(o, 'ORT'))
    .replace(new RegExp(`(⟦(?:NAME|PERSON)-\\d+⟧[ ]{1,3})(${W_NAME})(?=[ \\t]*\\n[ \\t]*${A})`, 'gu'), (m, a, n) => (nie(n) ? m : a + merke(n, 'NAME')))
    .replace(new RegExp(`((?:^|\\n|\\t|[,;][ ]|(?<![ ])[ ]{2,}|⟧[ ]|(?<!\\p{L})(?:An|AN|Herrn?|HERRN?|Frau|FRAU|Familie|FAMILIE|Eheleute|EHELEUTE)[ ]))(${W_NAME})(?=(?:[ \\t]*\\n[ \\t]*|[ ]{0,2},?[ ]{0,2})⟦(?:NAME|PERSON)-\\d+⟧(?:-⟦(?:NAME|PERSON)-\\d+⟧)?[ ]{0,8}[,;]?[ \\t]{0,8}\\n?[ \\t]{0,8}${A})`, 'gu'), (m, a, n) => (nie(n) ? m : a + merke(n, 'NAME')))
    .split('\n').map((z) => (z.includes('⟦') ? z.replace(ROLLE_VOR_NAME, (m, a, n) => (!/^\p{Lu}/u.test(n) || nie(n) || LABEL_ALLES.test(n) || /^(?:Herrn?|Frau|Familie|Eheleute|Brief|Post|An)$/i.test(n) ? m : a + merke(n, 'NAME'))) : z)).join('\n')
    .replace(new RegExp(`(?<![\\p{L}\\p{N}])(${W_NAME})(?=[ ](?:${A_ADEL}|VON|VAN|DE|DER|ZU)[ ]⟦(?:NAME|PERSON)-)`, 'gu'), (m, n) => (nie(n) || /^(?:Herrn?|Frau|Familie|Eheleute|Brief|Post)$/i.test(n) ? m : merke(n, 'NAME')))
    .replace(new RegExp(`(?<![\\p{L}\\p{N}])(${W_NAME})(?=-⟦(?:NAME|PERSON)-)`, 'gu'), (m, n) => (nie(n) ? m : merke(n, 'NAME')))
    .replace(/(⟦(?:ORT|NAME)-\d+⟧[ ]?:[ ]?)(\d{1,2}\.[ ]?\d{1,2}\.[ ]?(?:19|20)\d{2})(?!\d)/g, (m, a, z) => (/geburt|(?<!\p{L})geb/iu.test(klar(/⟦[^⟧]+⟧/.exec(a)[0]) || '') ? a + merke(z, 'GEBURTSDATUM') : m))   // „Geburtsdatum“ steckt mit im Fund davor
    // „Herr Peter und Ute Post“
    .replace(new RegExp(`((?<!\\p{L})(?:Herrn?|Frau|Familie|Eheleute)[ ]⟦(?:NAME|PERSON)-\\d+⟧[ ](?:und|u\\.|&)[ ](?:Herrn?[ ]|Frau[ ])?)(${W_NAME}(?:[ ]${W_NAME})?)(?![\\p{L}\\p{N}])`, 'gu'), (m, a, n) => { const w = n.split(' '); return nie(w[0]) || LABEL_ALLES.test(w[0]) ? m : w[1] && nie(w[1]) && !TITEL_WORT.test(w[1]) ? a + merke(w[0], 'NAME') + ' ' + w[1] : a + merke(n, 'NAME'); })
    .replace(/(⟦TELEFON-\d+⟧[ \t]*)(\d{4,12})(?![\d.,])/g, (m, a, z) => a + merke(z, 'TELEFON'))
    .replace(/(⟦(?:ORT|NAME)-\d+⟧[ ]?:[ ]?)(\d[\d ]{4,}\d)(?![\d.,])/g, (m, a, z) => a + merke(z, 'NUMMER'));
}
/** Name in der letzten Spalte einer Zeile, darunter Straße und PLZ („Mieter: …⇥Tilda Sandkuhl“): vor dem Zusammenlegen der Tabulatoren. */
export function spalteUeberAnschrift(text, merke) {
  return text.replace(new RegExp(`((?:^|\\n|\\t|[,;][ ])[ ]*|(?<![ \\t\\n])[ ]{2,})((?:\\p{Lu}\\.[ ])?${W_NAME}(?:[ ]{1,2}(?:${A_ADEL}[ ]){0,2}${W_NAME}){0,2}(?:[ ]?,[ ]?${W_NAME}|[ ]?\\(${W_NAME}\\)(?:[ ]${W_NAME})?)?)(?=[ \\t]*\\n[ \\t]*\\p{Lu}[\\p{L} .-]{3,40}[ ]\\d{1,4}[ ]?[a-z]?[ \\t]*\\n[ \\t]*(?:D-)?\\d{5}[ ])`, 'gu'), (m, a, n) => ((/^(?:|[ \n]*)$/.test(a) && !/[(,]/.test(n)) || n.split(/[ ,()]+/).some((x) => KEIN_NAME.test(x) || KEIN_ANSCHRIFTNAME.test(x) || SACHE.test(x) || LABEL_ALLES.test(x) || LABEL_NICHT.test(x)) || istFirma(n) || BRANCHE.test(n) || FIRMA_EIGEN.test(n) ? m : a + merke(n, 'NAME')));
}
/** Der Name geht weiter: hinter einem schon verdeckten Namen steht noch ein Stück von ihm („Jorin⏎Mooskamp“, „Jorin  MOOSKAMP“, „Mooskamp , Jorin“, „Jorin (Tjark)
 *  Mooskamp“, „Anna-Lena von Kruthoff“). klar(Zeichen) → verdeckter Name oder null. Hinter einem ganzen Namen gilt nur Adelswort und Klammer. */
const W_NAME = "\\p{Lu}[\\p{L}'’]+(?:-\\p{Lu}[\\p{L}'’]+)*", WEITER = new RegExp(`(⟦[A-Za-z][A-Z0-9_]*-?\\d+⟧)(?:([ ]{1,3}(?:${A_ADEL}[ ]){1,3})(${W_NAME})|([ ]?\\([ ]?)(${W_NAME})([ ]?\\))(?:([ ]{1,3})(${W_NAME}))?|(-|[ ]{0,2},[ ]{0,2}|[ ]{1,3}|[ ]*\\n[ ]*)(${W_NAME}))(?![\\p{L}\\p{N}]|[ ]?[:=@]|-\\p{L})`, 'gu');
const ROLLE_VOR_NAME = new RegExp(`([\\t,;:|][ ]{0,3}|(?<!\\p{L})(?:${LABEL_PERSON})[ ]{1,3})(${W_NAME})(?=[ ]{1,3}⟦(?:NAME|PERSON)-\\d+⟧)`, 'giu');   // nur Zeilen mit einem Fund ansehen: das Muster ist lang
const nieName = (x) => x.split('-').some((y) => KEIN_NAME.test(y) || KEIN_ANSCHRIFTNAME.test(y) || SACHE.test(y) || LABEL_ALLES.test(y) || LABEL_NICHT.test(y) || LABEL_EINZELN.test(y) || UMBRUCH_NIE.test(y) || LABEL_ALLTAG.test(y) || GROSS_ENDE.test(y)) || istFirma(x) || BRANCHE.test(x) || FIRMA_EIGEN.test(x) || TITEL_WORT.test(x) || /^\p{Lu}{2,3}$/u.test(x);
/** Die Namenswörter aus einem Fund des Kerns („Osterloh⇥Kind“ → Osterloh). */
export const namensWorte = (x) => (x.replace(/⟦[^⟧]*⟧/g, ' ').match(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}'’]{2,}(?:-\p{Lu}[\p{L}'’]+)*(?![\p{L}\p{N}]|[ ]?[:=])/gu) || []).filter((y) => !nieName(y) && !/^\p{Lu}{2,5}$/u.test(y));
const NEUER_TEIL = new RegExp(`^[ ]+(?:(?:Herrn?|Frau|Familie|Eheleute|An|Dr\\.|Prof\\.|z\\.)[ ]|(?:${LABEL_SICHER}|${LABEL_PERSON})(?!\\p{L}))`, 'iu');   // dahinter beginnt etwas Neues
export function namenWeiter(text, klar, merke) {
  const kein = nieName, n = (x) => merke(x, 'NAME', nurHier(x));   // nur hier: es könnte auch eine Sache sein, dann sperrte sie die nächsten Stücke
  for (let k = 0; k < 2; k++) { const neu = text.replace(WEITER, (m, z, adel, a1, kl, a2, zu, l2, a3, tr, a4, ab, ganz) => { const w = klar(z); if (!w || /\d/.test(w)) return m; const einzeln = !/[ ,\n]/.test(w.trim().replace(/^(?:Herrn?|Frau|Dr\.|Prof\.)[ ]+/i, ''));
      if (a1) return kein(a1) ? m : z + adel + n(a1);
      if (a2) return kein(a2) || (!einzeln && !a3) ? m : z + kl + n(a2) + zu + (a3 ? l2 + (kein(a3) ? a3 : n(a3)) : '');
      if (tr === '-') return z + tr + n(a4); if (!einzeln || kein(a4)) return m; const rest = /^[^\n\t]*/.exec(ganz.slice(ab + m.length, ab + m.length + 200))[0]; if (/^[ ]?\d|^[ ](?:AG|GmbH|KG|OHG|eG|SE|e\.|für)(?!\p{L})/u.test(rest)) return m;
      if (/\n/.test(tr) && !/^[ ]*$|^[ ]{2,}|^[ ]*[,;|⟦]|^[ ]*(?:geb|\*)/.test(rest) && !NEUER_TEIL.test(rest)) return m;                        // eine neue Zeile gehört nur dazu, wenn sie allein aus dem Wort besteht
      if (/,/.test(tr) && !/^[ ]*$|^[ ]{2,}|^[ ]*[,;|.)]|^[ ]*(?:geb|\*)/.test(rest) && !NEUER_TEIL.test(rest) && !(/^[ ]/.test(tr) && /^[ ]\p{Ll}/u.test(rest))) return m;
      return z + tr + n(a4); }); if (neu === text) break; text = neu; }
  return text;
}
export const festeAusdruecke = (t) => t.match(/(?<![\p{L}⟧])(?:(?:Kind|Vater) (?:Krank|Staat|Freibetrag|Zuschlag)|(?:Bundesa|A)gentur für Arbeit|Versicherte[rn]? Person)(?![\p{L}-])|(?<=^|\n)(?:\p{Lu}\p{Ll}+(?:nummer|datum)|(?:Vor|Nach|Zu|Familien|Geburts)name|(?:Geburts|Wohn)ort)(?=[ \t]*:)/gu) || [];
/** „Name:“ und darunter Vor- und Nachname, jeder in seiner Zeile. */
export function nameUnterFeld(text, merke) {
  const z = text.split('\n'), feld = /^(?:Vor- und (?:Nach|Zu)name|(?:Nachn|N)ame, ?Vorname|Vorname, ?(?:Nachn|N)ame|Name|Vorname|Nachname|Familienname|Antragsteller(?:\/?in)?|Versicherte[rn]?|Patient(?:\/?in)?|(?:Ver)?Mieter(?:\/?in)?|Kontoinhaber(?:\/?in)?|Ansprechpartner(?:\/?in)?)[ \t]*(:?)[ \t]*$/iu;
  for (let i = 0; i + 1 < z.length; i++) { const f = feld.exec(z[i].trim()); if (!f) continue; let n = 0;
    for (let k = i + 1; k < z.length && n < 3; k++) { const t = z[k].trim(); if (!t) { if (n) break; continue; } if (/[:⟦]/.test(t) || kopfArt(t) !== '?' || !istNameZelle(t) || t.split(/\s+/).length > 4 || istFirma(t) || (!f[1] && SACHE.test(t))) break; z[k] = z[k].replace(t, () => merke(t, 'NAME', nameWert(t))); n += t.split(/\s+/).length > 1 ? 3 : 1; } }
  return z.join('\n');
}

// ── Dateinamen ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
const TITEL_WORT = /^(?:tel|telefon|mobil|handy|fax|frau|herrn?|familie|scan|scans|bild|foto|datei|dokument|dokumente|unterlagen?|seiten?|brief|briefe|post|rechnung|rechnungen|mahnung|bescheid|antrag|formular|vertrag|mietvertrag|kaufvertrag|arbeitsvertrag|kündigung|widerspruch|angebot|auftrag|quittung|beleg|belege|gutschrift|lieferschein|kontoauszug|konto|auszug|police|zeugnis|lebenslauf|bewerbung|anlage|anlagen|anhang|entwurf|kopie|original|final|fertig|neu|alt|version|fassung|muster|vorlage|liste|protokoll|bericht|notiz|notizen|stapel|eingang|ausgang|januar|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember|jan|feb|mrz|apr|jun|jul|aug|sep|sept|okt|nov|dez|quartal|jahr|monat|strom|gas|wasser|heizung|miete|nebenkosten|steuer|steuererklärung|kfz|auto|haus|wohnung|garten|schule|kita|arzt|zahnarzt|kranken|kasse|krankenkasse|bank|finanzamt|amt|gericht|und|oder|der|die|das|den|dem|von|vom|für|fuer|mit|ohne|zum|zur|ausgefüllt|unterschrieben|leer|teil|nummer|nr|pdf|jpg|jpeg|png|docx?|xlsx?|txt|zip|tif|tiff|vorgang|akte|info|kopien|img|dsc|screenshot|whatsapp|eins|zwei|drei|vier|fünf|kunden?|firma|musterhof|test|probe|demo|an|aus|bei|im|in|am|zur|nach|über|ausfüllen|markierungen|leer|gescannt|scannen|stempel|deckblatt|zahlung|überweisung|erinnerung|information|übersicht|abschluss|ablesung|zählerstand|haus|hausverwaltung|vermieter|mieter|behörde|gemeinde|stadt|landkreis|post|paket|urlaub|reise|ticket|tickets|foto|fotos|plan|pläne|umzug|kaution|garantie|gewährleistung|reparatur|wartung|inspektion|tüv|führerschein|ausweis|reisepass|geburtsurkunde|heiratsurkunde|rezept|befund|arztbrief|überweisungsschein|attest|impfung|medikamente|rente|rentenbescheid|gehalt|lohn|gehaltsabrechnung|nicht|noch|offen|bezahlt|erledigt|wichtig|privat|kindergeld|elterngeld|unterhalt)$|(?:rechnung|bescheid|vertrag|antrag|schein|brief|schreiben|kosten|gebühr|gebühren|steuer|abrechnung|versicherung|bescheinigung|mitteilung|erklärung|bestätigung|vollmacht|formular|liste|plan|ung|heit|keit|tion|auszug|nachweis|zeugnis|akte|unterlagen)$/iu;
/** Titelzeilen und Namen bekannter Dokumente im Text (Lage, Übersicht, Umfang). */
export function titelImText(t, namen, merke) {
  const sauber = (x) => titelVerdecken(dateiNamen(x, merke), merke), datei = (x) => /_|\.\p{L}{3,4}$/u.test(x);
  for (const n of [...new Set(namen)].filter(datei).sort((a, b) => b.length - a.length)) if (t.includes(n)) t = t.split(n).join(sauber(n));
  // Titel ohne Dateiform („Rechnung Kowalzik“): nur dort, wo er als Titel steht – im Text könnte dieselbe Wortgruppe etwas anderes sein
  const titel = new Set(namen.filter((x) => !datei(x)));
  t = t.replace(/^(Titel: )(.+)$/gmu, (z, a, n) => (titel.has(n) ? a + sauber(n) : z)).replace(/(Dokument „)([^“\n]+)(“)/gu, (z, a, n, e) => (titel.has(n) ? a + sauber(n) + e : z));
  // Dateinamen im Fließtext: mit Endung, oder mit „_“ hinter einem üblichen Titelwort („Rechnung_Kowalzik“)
  return t.replace(/(?<![\p{L}\p{N}_.\/@-])[\p{L}\p{N}_.⟦⟧-]+\.(?:pdf|jpe?g|png|docx?|xlsx?|tiff?)(?!\p{L})|(?<![\p{L}\p{N}_])\p{L}+_[\p{L}\p{N}_⟦⟧-]+/giu, (x) => (/\.\p{L}{3,4}$/u.test(x) || TITEL_WORT.test(x.split('_')[0]) ? sauber(x) : x));
}
/** Name eines Dokuments, der wie ein Dateiname aussieht („Rechnung_Kowalzik.pdf“): ein Wort, das kein übliches ist, könnte ein Name sein – es geht
 *  verdeckt hinaus, aber nur an dieser Stelle (es kann auch eine Sache sein). */
export function titelVerdecken(name, merke) {
  return name.split(/(⟦[^⟦⟧]*⟧)/).map((x, i) => (i % 2 ? x : x.replace(/\p{L}[\p{L}'’]*/gu, (w) => (w.length < 3 || TITEL_WORT.test(w) || SACHE.test(w) || PERSON_RE.test(w) || istFirma(w) || BRANCHE.test(w) || /^(?:\p{Ll}{1,4}|[A-ZÄÖÜ]{2,4})$/u.test(w) || w.split(/(?<=\p{Ll})(?=\p{Lu})/u).every((y) => TITEL_WORT.test(y)) ? w : merke(w, 'WORT', NUR_HIER + w + NUR_HIER))))).join('');
}

// ── Seitentext aus Wortstücken ───────────────────────────────────────────────────────────────────────────────────────────────
/** Stücke [text, x %, y %, breite %, höhe %] → Zeilen. Ein deutlicher Abstand (mehr als eine Schrifthöhe) wird zum Tabulator: nur so sieht die Maske (und
 *  Claude) Spalten. Unter einer Tabellen-Kopfzeile behalten leere Zellen ihren Platz – sonst rutschte der Rest in die falsche Spalte. */
export function zeilenAusStuecken(items, hochkant = 1.414) {
  const st = (Array.isArray(items) ? items : []).filter((i) => Array.isArray(i) && typeof i[0] === 'string').map((i) => ({ t: i[0], x: +i[1] || 0, y: +i[2] || 0, b: +i[3] || 0, h: +i[4] || 1 })).sort((a, b) => a.y - b.y || a.x - b.x);
  const zeilen = []; for (const s of st) { const z = zeilen[zeilen.length - 1]; if (z && Math.abs(z.y - s.y) < Math.max(0.6, s.h * 0.45)) z.teile.push(s); else zeilen.push({ y: s.y, h: s.h, teile: [s] }); }
  let kopf = null; const aus = [];
  for (const z of zeilen) {
    const l = []; for (const s of z.teile.sort((a, b) => a.x - b.x)) { const t = s.t.replace(/\t| {3,}/g, '\t').replace(/[^\S\t]+/g, ' ').trim(); if (!t) continue; const v = l[l.length - 1]; if (v && s.x - v.e <= Math.max(0.6, s.h * hochkant * 1.1)) { v.t += ' ' + t; v.e = Math.max(v.e, s.x + s.b); } else l.push({ t, a: s.x, e: s.x + s.b }); }
    if (!l.length) continue;
    if (l.length >= 2 && !l.some((c) => c.t.includes('\t')) && istKopf(l.map((c) => c.t))) { kopf = { l, y: z.y, h: z.h }; aus.push(l.map((c) => c.t).join('\t')); continue; }
    if (kopf && z.y - kopf.y < kopf.h * 4 && l.length <= kopf.l.length && (l.length >= 2 || kopf.l.some((k) => Math.abs(k.a - l[0].a) < 1.5))) {
      const zelle = kopf.l.map(() => ''); let ab = 0;
      for (const c of l) { let best = -1, wert = 1e9; for (let n = ab; n < kopf.l.length; n++) { const k = kopf.l[n], d = Math.min(Math.abs(k.a - c.a), Math.abs(k.e - c.e), Math.abs((k.a + k.e - c.a - c.e) / 2)); if (d < wert) { wert = d; best = n; } } if (best < 0) best = kopf.l.length - 1; zelle[best] += (zelle[best] ? ' ' : '') + c.t; ab = Math.min(best + 1, kopf.l.length - 1); }
      kopf.y = z.y; aus.push(zelle.join('\t')); continue;
    }
    kopf = null; aus.push(l.map((c) => c.t).join('\t'));
  }
  return aus.join('\n');
}
/** Straßen, die der Maskenkern ohne PLZ nicht kennt: „Karl-Marx-Straße 5“, „Berliner Straße 4a“, „Straße des 17. Juni 5“. Kein Betrag, Datum, keine Uhrzeit oder Einheit dahinter. */
const STR_WORT = '(?:straße|strasse|str\\.|weg|allee|platz|gasse|ring|damm|ufer|chaussee|markt|stieg|steig|hof|berg|graben|wall|park)', HAUSNR = '(?!(?:19|20)\\d\\d(?!\\d))(?:Nr\\.?[ ]?)?\\d{1,4}(?:[ ]?[a-z](?![\\p{L}]))?(?:[ ]?[-/][ ]?\\d{1,4}[a-z]?)?(?![\\p{L}\\p{N}]|[.,:]\\d|\\.?[ ]?(?:€|(?:EUR|Euro|Uhr|km|m|qm|m²|Tage?n?|Wochen?|Monate?n?|Jahre?n?|Stunden?|Minuten?|Punkte?|Stück|Personen|Prozent|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)(?!\\p{L})|%))';
const STRASSE_VOR = new RegExp(`(?<![\\p{L}\\p{N}-])(?:(?=\\p{Lu})(?:[\\p{L}]+\\.?-){1,8}${STR_WORT}|(?:[\\p{L}]+\\.?-){2,8}(?:haus|heim|stift)|(?:(?:am|im|zum|zur|an der|an den|in der|in den|auf dem|auf der)[ ])?(?=\\p{Lu})\\p{L}{3,}(?:e|er|en|es)[ ](?=\\p{Lu})(?:straße|strasse|str\\.|weg|allee|platz|gasse|ring|damm|ufer|chaussee|markt|wall|graben|tor|steig|stieg|steg|kai|bleichen|burstah)|(?=\\p{Lu})(?:straße|strasse|platz|allee|weg)[ ](?:des|der|vom)[ ](?:\\d{1,2}\\.[ ])?(?=\\p{Lu})\\p{L}+(?:[ -](?=\\p{Lu})\\p{L}+){0,2})[ ]?${HAUSNR}`, 'giu');
export const strassenVorab = (t, merke) => t.replace(STRASSE_VOR, (m) => merke(m, 'ADRESSE'));
/** Lange Bindestrich-Ketten („Ab-Ab-Ab-…“): der Straßen-Ausdruck des gepinnten Kerns rechnet daran exponentiell. Ab zwölf Strichen geht die Kette als Ganzes verdeckt hinaus. */
export const kettenVerdecken = (t, merke) => t.replace(/\p{Lu}[\p{L}.-]*(?: \p{Lu}[\p{L}.-]*)*/gu, (m) => ((m.match(/-/g) || []).length >= 12 ? merke(m, 'WORT', NUR_HIER + m + NUR_HIER) : m));
// für pro-copilot-namen.mjs
export { A_ADEL, GROSS_ENDE, LABEL_ALLES, LABEL_ENDUNG, LABEL_PERSON, LABEL_SICHER, nieName, T_KETTE, W_NAME };
