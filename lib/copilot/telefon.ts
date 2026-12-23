// Familienbüro Pro: Co-Pilot · Telefonnummern ohne „Tel.“ davor (Fund HS-WPP, 22.12.2026). Die gepinnte Maske kennt „0171 2345678“ und
// „+49 171 2345678“; mit Klammern („+49 (0) 4321 987654“, „(04321) 987654“), mit „ / “ oder am Stück („01712345678“) blieben sie lesbar.
// Erst eine einfache Reihe aus Ziffern und Trennern, dann wird sie Gruppe für Gruppe angesehen: kein verschachteltes Muster.
// Davor darf fast alles stehen, auch ohne Leerzeichen: „melden,0431 …“, „Handy-0171 …“, „am 03.01.2027,0171 …“, „Nr. 4711/0171 …“ (Fund HS5,
// 23.12.2026: dahinter und am Satzende blieb die Nummer lesbar), „Lindenweg 12 (04321) …“, „Fon.0431 …“. Nur nicht mitten in einer Zahl
// („3.0…“, „1.012.345.678“), nicht in einem Datum („2026-03-10 0152…“) und nicht hinter einem Großbuchstaben (Kennzeichen, IBAN).
// Hängt etwas mit Ziffern oder Großbuchstaben davor („KD-0012…“, „10-0234 5678“), geht es mit: sonst bliebe der Anfang der Nummer lesbar.
// Ausgenommen sind Tausendergruppen („12 000 000“, „10,005 000 000“) und Zählungen („5 0 10 20“).
const REIHE =
  /(?<![\p{Lu}\p{N}]|\p{N}\.)(?<!\d{4}-(?=\d\d-\d\d(?!\d))|\d{4}-\d\d-(?=\d\d(?!\d))|(?<!\d)\d{1,2}-(?=\d{1,2}-\d{4}(?!\d)))(?<!\p{N}[ ,/-](?=0(?:0(?:0|\d?(?!\d))| (?!\d{1,3}(?: \d{1,3}){0,2} ?\/))))(?:\(?\+|\(?0)[\d ()/.\u2013-]{6,60}\d/gu;
const REIHE_ENG =
  /(?<![\p{L}\p{N}+-]|(?<!\p{L})[.,/])(?<!\p{N} (?=0(?:0(?:0|\d?(?!\d))| (?!\d{1,3}(?: \d{1,3}){0,2} ?\/))))(?:\(?\+|\(?0)[\d ()/.\u2013-]{6,60}\d/gu;
const DATUM = /(?<!\d)\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2})(?!\d)/;
const GANZES_DATUM = /^(?:\d{1,2}([.-])\d{1,2}\1\d{4}|\d{1,2}[./]\d{4})$/;
/** Was ohne Leerzeichen vor dem Strich hängt und zur Nummer gehören kann, kein Datum und kein Wort. */
const VORSPANN =
  /(?<![\p{L}\p{N}./-])(?!\d{1,2}[.-]\d{1,2}[.-]\d{2,4}-|\d{4}-\d\d-\d\d-)(?=[\p{Lu}\d./-]*-$)[\p{Lu}\d][\p{Lu}\d./-]{0,20}-$/u;
/** „01-12-2026“ und „01/2026“: Vorwahlen haben mindestens drei Ziffern. */
const DATUM_VORN = /^(?:\d{1,2}-\d{1,2}-|\d{1,2}\/)(?:19|20)\d{2}(?!\d)/;
/** Zwischen zwei Gruppen steht höchstens ein Zeichen mit einem Leerzeichen davor und dahinter. */
const TRENNER = /^(?: ?[/.\u2013-] ?| | ?\(| ?\) ?[/-]? ?| \((?=0)|)$/;

const ziffern = (t: string) => t.replace(/\D/g, '');

function istTelefon(t: string): boolean {
  const z = ziffern(t),
    land = /^\(?(?:\+|00)/.test(t);
  if (z.length < (land ? 9 : 8) || z.length > 15 || DATUM.test(t) || DATUM_VORN.test(t)) return false;
  if ((t.match(/\//g) || []).length > 1 || (t.match(/\(/g) || []).length > 2) return false;
  if ((t.match(/\(/g) || []).length !== (t.match(/\)/g) || []).length) return false;
  if (land) return true;
  if (/^\(0(?:\d{1,5}(?: \d{1,3})?|(?: \d{1,3}){1,3})\)/.test(t)) return true; // „(04321) 987654“, „(0 43 21) 98 76 54“
  if (/^0\d+$/.test(t)) return /^01[5-7]\d{8,9}$/.test(t); // am Stück nur Handynummern: sonst wäre es oft eine Kundennummer
  // „04321 / 98 76 54“, „0 43 21 / 98 76 54“, „043 21-9 87 65“, „030.12345678“
  if (t.startsWith('0 ')) return /[/(]/.test(t);
  return /^0\d{1,5}(?: \d{1,3})? ?[/\u2013-] ?\d/.test(t) || /^0\d{2,5}\.\d{3,}/.test(t) || /^0\d{2,5} \d/.test(t);
}

/** Alle Telefonnummern mit ihrer Lage. `eng`: nur wie bis 0.1.18, für den zweiten Blick in tor-dicht.ts. */
export function telefoneFinden(text: string, eng = false): Array<{ ab: number; bis: number }> {
  const aus: Array<{ ab: number; bis: number }> = [];
  for (const m of text.matchAll(eng ? REIHE_ENG : REIHE)) {
    // In Gruppen zerlegen; wo ein Trenner nicht passt oder eine neue Nummer beginnt, endet die alte.
    const gruppen = [...m[0].matchAll(/\+?\d+/g)].map((g) => ({ ab: g.index!, bis: g.index! + g[0].length, t: g[0] }));
    let start = 0;
    for (let i = 0; i < gruppen.length; i++) {
      const naechste = gruppen[i + 1],
        trenner = naechste ? m[0].slice(gruppen[i].bis, naechste.ab) : null,
        von = gruppen[start].ab - (m[0][gruppen[start].ab - 1] === '(' ? 1 : 0),
        bisher = ziffern(m[0].slice(von, gruppen[i].bis)).length;
      // Hinter einem Datum trennt jedes Zeichen („03.01.2027-0171 …“), sonst nicht der Strich: „04321 98765-012“ hat eine Durchwahl.
      const neu =
        naechste !== undefined &&
        (!eng && GANZES_DATUM.test(m[0].slice(gruppen[start].ab, gruppen[i].bis))
          ? /^(?:\+|0)/.test(naechste.t)
          : bisher >= 8 && /^(?: |, ?| ?\()/.test(trenner!) && /^(?:\+|00|0\d{2,})/.test(naechste.t));
      if (naechste && !neu && TRENNER.test(trenner!)) continue;
      // Vom Ende her kürzen, bis es eine Nummer ist („… 987654 12.03.2026“).
      for (let e = i; e >= start; e--) {
        const bis = gruppen[e].bis;
        let stueck = m[0].slice(von, bis),
          ab = von;
        // Die ganze Nummer steht in Klammern: „(+49 (0) 4321 987654)“. Die äußere gehört nicht dazu.
        if (stueck[0] === '(' && stueck.split('(').length > stueck.split(')').length) stueck = m[0].slice(++ab, bis);
        if (!istTelefon(stueck)) continue;
        const nach = text.slice(m.index! + bis, m.index! + bis + 2);
        // Mitten in einer längeren Zahl oder einem Betrag ist Schluss mit Raten.
        if (e === i && /^(?:\p{L}|\p{N}|[.,]\d)/u.test(nach)) continue;
        const vor = von || eng ? null : VORSPANN.exec(text.slice(Math.max(0, m.index! - 24), m.index! + ab));
        aus.push({ ab: m.index! + ab - (vor?.[0].length ?? 0), bis: m.index! + bis });
        break;
      }
      start = i + 1;
    }
  }
  return aus;
}

export function telefoneVerdecken(text: string, merke: (wert: string) => string, eng = false): string {
  let aus = '',
    ab = 0;
  for (const f of telefoneFinden(text, eng)) {
    aus += text.slice(ab, f.ab) + merke(text.slice(f.ab, f.bis));
    ab = f.bis;
  }
  return aus + text.slice(ab);
}
