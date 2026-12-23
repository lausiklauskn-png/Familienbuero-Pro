// Copilot ✦ · Text für die Maske vorbereiten (WPP-B4, 22.12.2026). Reine Rechnung, kein Netz, kein DOM. WPP-eigen, vor dem gepinnten Maskenkern.
const R = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LEER = /[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, NICHTS = /[\u00ad\u200b-\u200f\u2060-\u2064\ufeff](?!\p{Script=Arabic})/gu;
/** Gleiche Zeichen gleich schreiben: zerlegte Umlaute, besondere Leerzeichen, unsichtbare Trenner. */
export const ebnen = (t) => String(t ?? '').normalize('NFC').replace(NICHTS, '').replace(LEER, ' ');
/** Namen in Dateinamen („Brief_Frau_Mara_Muster“, „Brief-Herr-Muster.pdf“): nur der Name wird ersetzt, der übrige Text bleibt Zeichen für Zeichen
 *  („KD_2026_15“ und „Kunden_Nr:“ dürfen sich nicht ändern). */
const DATEINAME = /(?<=(?:^|[^\p{L}])(?:Frau|Herrn?|Familie|Fam|Eheleute)[_-])\p{L}[\p{L}ß]+(?:[_-]\p{Lu}[\p{Ll}ß]+){0,2}/gu;
export const dateiNamen = (t, merke) => t.replace(DATEINAME, (m) => merke(m, 'NAME'));
/** Bekannte Namen auch zusammengeschrieben („BriefMaraMuster“, „MusterMara“, „mara.muster“ in Dateinamen). */
export function geklebteNamen(t, namen, merke) {
  for (const n of [...namen].sort((a, b) => b.length - a.length)) {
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
const LUECKE = '[ .,/\\n-]{0,3}';
/** Muster eines gespeicherten Werts: Datum in allen Schreibweisen, Nummern mit beliebiger Gliederung, Wörter mit beliebigem Zwischenraum. */
export function wertRe(wert) {
  const w = ebnen(wert).trim(), d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w) || (/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(w) || []).slice().reverse();
  const dat = d.length === 4 && (/^\d{4}$/.test(d[1]) ? [d[1], d[2], d[3]] : [d[0], d[1], d[2]]);
  if (dat) { const [j, m, t] = [dat[0], +dat[1], +dat[2]], T = `0?${t}`, M = `0?${m}`, J = `(?:${j}|${j.slice(2)})`; return new RegExp(`(?<!\\d)(?:${T}[ ]?[./-][ ]?${M}[ ]?[./-][ ]?${J}|${T}\\.?[ ]*${MONATE[m - 1] || 'x'}[ ]*${j}|${j}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')})(?!\\d)`, 'giu'); }
  const ziffern = (w.match(/\d/g) || []).length;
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
export const nurHierWeg = (t) => String(t).replace(/\uE010/g, '');
/** Werte aus „Meine Angaben“ überall verdecken. werte: [{ wert, art }]. */
export function werteVerdecken(t, werte, merke) { for (const x of werte.filter((y) => !istAllgemein(y.wert)).sort((a, b) => b.wert.length - a.wert.length)) { const re = wertRe(x.wert); if (re) t = t.replace(re, (m) => merke(m, x.art)); } return t; }
/** Sagt die Beschriftung oder die Feldart, dass hier etwas Persönliches steht? Dann geht der Wert nur ganz verdeckt hinaus. */
export const istPersoenlich = (label, typ = '') => /^(?:email|tel|kdnr)$/.test(typ) || /(?:name|vorname|nachname|antragsteller|versicherte|patient|kontoinhaber|inhaber|geb(?:oren|urt|\.)|geschlecht|familienstand|staatsangeh|konfession|religion|anschrift|adresse|stra(?:ß|ss)e|hausnr|hausnummer|wohn|plz|postleitzahl|(?<!\p{L})ort(?!\p{L})|iban|(?<!\p{L})bic(?!\p{L})|konto|bankverb|steuer|idnr|(?<!\p{L})id(?!\p{L})|sozialvers|rentenvers|krankenvers|versicherung|versicherten|kunden|mitglied|vertrag|aktenzeichen|(?<!\p{L})az(?!\p{L})|ausweis|pass|telefon|(?<!\p{L})tel(?!\p{L})|handy|mobil|(?<!\p{L})fax(?!\p{L})|e-?mail|name|фамилия|имя|адрес|телефон|рожд|الاسم|العنوان|الهاتف|الميلاد|address|birth|phone|street|city|surname)/iu.test(String(label || ''));
const luhn = (s) => { let n = 0; [...s.replace(/\D/g, '')].reverse().forEach((z, i) => { let d = +z; if (i % 2) { d *= 2; if (d > 9) d -= 9; } n += d; }); return n % 10 === 0; };
const G = '[ .\\n-]{0,2}', VOR = '(?<![\\p{L}\\p{N}])', NACH = '(?![\\p{L}\\p{N}]|[.,]\\d)';
const KVNR = new RegExp(`${VOR}[A-Za-z]${G}\\d{3}${G}\\d{3}${G}\\d{3}${NACH}`, 'gu'), KARTE = new RegExp(`(?<![\\p{L}\\p{N}]|\\d[.,/-])(?:\\d{4}${G}\\d{4}${G}\\d{4}${G}\\d{4}(?:${G}\\d{1,3})?|\\d{4}${G}\\d{6}${G}\\d{5})${NACH}`, 'gu');
/** Versicherten- und Kartennummern, die der Maskenkern nicht kennt (Leerzeichen, Punkt, Zeilenumbruch, Kleinbuchstabe; Karten nur mit Prüfziffer). */
export const nummernFinden = (t, merke) => t.replace(KVNR, (m) => merke(m, 'KVNR')).replace(KARTE, (m) => (luhn(m) ? merke(m, 'KARTE') : m));

const FIRMA = /(?<![\p{L}])(?:gmbh|ggmbh|mbh|ag|kg|kgaa|ohg|ug|eg|gbr|inc|ltd|llc|e\.\s?[vkg]\.?|&\s?co|kundenservice|jobcenter|finanzamt|amtsgericht|landgericht|sparkasse|krankenkasse|hausverwaltung|stadtverwaltung)(?![\p{L}])|^(?:stadt|gemeinde|landkreis|bezirksamt|universität|hochschule|ministerium|agentur|bundesagentur)\s/iu;
// Wortenden, die kein Nachname sind. „Sandbank“, „Neumarkt“, „Steinbau“, „Land“, „Post“ sind welche – die gelten nur mit Rechtsform.
const FIRMA_TEIL = /(?:kasse|kassen|volksbank|raiffeisenbank|commerzbank|postbank|landesbank|versicherung|versicherungen|verwaltung|stadtwerke|gemeindewerke|behörde|gericht|klinik|klinikum|krankenhaus|apotheke|kanzlei|verlag|verband|gesellschaft|genossenschaft|ministerium|kundenservice|stiftung|institut|universität|sozialamt|standesamt|bürgeramt|ordnungsamt|jugendamt|bauamt|landratsamt)$/iu;
/** Nur erkennbare Firmen und Behörden bleiben lesbar; nie, was einen bekannten Namen enthält. */
export function istFirma(name, personen = []) {
  const n = ebnen(name).trim(), klein = n.toLocaleLowerCase('de'); if (n.length < 3) return false;
  for (const p of personen) for (const w of ebnen(p).toLocaleLowerCase('de').split(/[\s,-]+/)) if (w.length >= 3 && new RegExp(`(?<![\\p{L}])${R(w)}(?![\\p{L}])`, 'u').test(klein)) return false;
  return FIRMA.test(n) || n.split(/[\s,·-]+/).some((w) => FIRMA_TEIL.test(w));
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
