// Familienbüro Pro: Straßen mit eigenem Straßenwort gehen nie lesbar an die KI (Leck, 22.12.2026). Personen sind erfunden, die Straßennamen
// gewöhnlich. Formen und Umgebungen aus Datei-Organizer #234 und Familienakte #471.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { claudeTor } from '../../familienbuero/maske/lib/claude-tor.ts';
import type { Pseudonymisierer } from '../../familienbuero/maske/lib/ki-auftrag.ts';
import type { MaskeProfil } from '../../familienbuero/maske/lib/maske.ts';
import { strassenFinden } from '../../lib/copilot/strassen';
import { dichtesTor } from '../../lib/copilot/tor-dicht';
import type { Tor } from '../../lib/kikern/lauf';

const LEER = { personen: [], stellen: [], feste: [], nieVerdecken: [] } as unknown as MaskeProfil;
let p: Pseudonymisierer, tor: Tor, nurMaske: Tor;
beforeAll(() => {
  const f: Record<string, unknown> = {};
  new Function('window', 'self', 'globalThis', readFileSync('familienbuero/maske/native/25_pseudonym.js', 'utf8'))(
    f,
    f,
    f,
  );
  p = f.SbkimPseudonym as Pseudonymisierer;
  tor = dichtesTor(p, LEER, []);
  nurMaske = claudeTor(p, LEER, []) as Tor;
});
/** Jeder Text ein eigenes Gespräch: das Netz merkt sich sonst Namen aus dem Text davor. */
const zu = (t: string, m: Tor = dichtesTor(p, LEER, [])) => m.verdecken(t, {}).text;

// Von HS5 genannt; dann die übrigen Formen beider Vorlagen.
const GENANNT = [
  'Karl-von-Ossietzky-Straße 5',
  'Lange Straße 7',
  'Neuer Weg 2',
  'Platz der Republik 1',
  'Kornmarkt 7',
  'Lerchenstieg 14',
  'Karl-Marx-Str. 5',
];
const FORMEN = [
  ...GENANNT,
  'Mara-Testfeld-Weg 7',
  'KARL-MARX-STRASSE 5',
  'Heinrich-Heine-Ring 12',
  'Berliner Allee 10 a',
  'Berliner Platz 3-5',
  'Lange Gasse 1',
  'Am Alten Markt 9',
  'In der Au 14b',
  'Straße der Freundschaft 12',
  'Straße des 17. Juni 135a',
  'Karl-Marx-Straße5',
  'Karl-Marx-\nStraße 5',
  'Karl von Ossietzky Straße 5',
  'Karl Marx Straße 5',
  'Von-der-Heydt-Straße 12',
  'Hans-und-Sophie-Scholl-Platz 3',
  'Lange Str. 12',
  'Hans Sachs Weg 3',
  'Allee der Kosmonauten 21',
  'St.-Johannes-Straße 4',
  'Dr.-Kurt-Beispiel-Ring 8',
  'Dr.-Lea-Probe-Allee 14 b',
  'Lise-Meitner-Allee 2 b',
  'Käthe-Kollwitz-Str.12',
  'Rosenpfad 2',
  'Lindenhof 3',
  'Willy-Brandt-Promenade 9',
  'Stadtgraben 5',
  'Straße der Einheit 4-6',
  'Bürgermeister-Probe-Straße 5/7',
  'Am Karl-Marx-Platz 3',
  'Hinter-dem-Dorf-Weg 5',
  'Karl\u2011Marx\u2011Straße 5',
  'Lange\u00a0Straße 7',
  'Lange Straße Nr. 7',
  'Hauptstr 7',
  'Alter Markt 5',
  'Ernst-Reuter-Haus 4',
];
const UMGEBUNG: Array<[string, string]> = [
  ['', ''],
  ['Sie wohnt ', ' bis morgen.'],
  ['Er wohnt in der ', '.'],
  ['Sie wohnt ', ', 24103 Kiel, seit Mai.'],
  ['Sie wohnt ', ' 24103 Kiel'],
  ['Sie wohnt ', ', D-24103 Kiel'],
  ['Sie wohnt ', ' | 24103 KIEL'],
  ['Herrn\nOle Brinkholm\n', '\n24103 Kiel\n\nSehr geehrter Herr Brinkholm,'],
  ['Anschrift: ', ', 24103 Kiel. Frist bis 12.03.2027'],
  ['An Frau Mara Testfeld, ', ''],
  ['Name\tStraße\nMara Testfeld\t', '\n'],
  ['(', ')'],
  ['„', '“'],
];
/** Wörter der Straße, die im verdeckten Text noch lesbar sind. */
const lesbar = (form: string, verdeckt: string) => {
  const e = verdeckt.replace(/⟦[^⟧]*⟧/g, ' ');
  return form
    .split(/[^\p{L}]+/u)
    .filter((x) => x.length > 3 && !/^(?:stra(?:ß|ss)e|platz|allee|hinter)$/i.test(x) && e.includes(x));
};

describe('Straßen, die die Maske nicht kennt', () => {
  it('in keiner Form und Umgebung lesbar', () => {
    const offen: string[] = [];
    for (const f of FORMEN)
      for (const [v, h] of UMGEBUNG) {
        const r = zu(v + f + h);
        if (lesbar(f, r).length) offen.push(JSON.stringify(v + f + h) + ' → ' + JSON.stringify(r));
      }
    expect(offen).toEqual([]);
  });

  it('Gegenprobe: die Maske allein lässt jede genannte Form lesbar', () => {
    for (const f of GENANNT) expect(lesbar(f, zu(`Sie wohnt ${f} bis morgen.`, nurMaske)), f).not.toEqual([]);
  });

  it('der Rückweg gibt den Text genau wieder, auch mit bekanntem Namen in der Straße', () => {
    const mitName = dichtesTor(p, { ...LEER, personen: ['Mara Testfeld'] } as MaskeProfil, []);
    for (const t of [tor, mitName])
      for (const f of FORMEN)
        for (const [v, h] of UMGEBUNG) {
          const klar = v + f + h,
            r = t.verdecken(klar, {});
          expect(r.leck).toBeFalsy();
          expect(t.zurueck(r.text, r.map).text).toBe(klar);
          expect(Object.values(r.map).join(' '), klar).not.toMatch(/⟦/);
        }
    expect(mitName.verdecken('Sie wohnt Mara-Testfeld-Weg 7.', {}).text).toBe('Sie wohnt ⟦ADRESSE-1⟧.');
  });

  it('die Straße gilt danach auch ohne Hausnummer, im selben und im nächsten Text', () => {
    const r = tor.verdecken('Sie wohnt Karl-Marx-Straße 5. Die Karl-Marx-Straße ist gesperrt.', {});
    expect(r.text).not.toMatch(/Marx/);
    const n = tor.verdecken('Ist die Karl-Marx-Straße frei? Und die Karl-Marx-Straße 5?', r.map);
    expect(n.text).not.toMatch(/Marx/);
    // Derselbe Wert behält seinen Platzhalter.
    expect(n.text).toContain(r.text.match(/⟦ADRESSE-\d+⟧/)![0]);
  });

  it('vor Postleitzahl und Ort ist jedes große Wort mit Nummer die Straße', () => {
    for (const t of ['Schloßberg 3, 24103 Kiel', 'Mara Testfeld\nObere Heide 3\n24103 Kiel'])
      expect(zu(t)).not.toMatch(/Schloßberg|Heide|Kiel/);
    expect(zu('Rechnung 3, 24103 Kiel')).toContain('Rechnung 3');
  });

  it('was keine Anschrift ist, bleibt Zeichen für Zeichen lesbar', () => {
    for (const t of [
      'Der Weg 5 ist lang.',
      'Auf Platz 3 gelandet.',
      'Sie sitzen auf Platz 3 in Reihe 5.',
      'Platz 3 im Rennen.',
      'Der Ring 3 passt.',
      'Tabelle Straße 3 und Weg 4.',
      'Alte Straße 12 m breit.',
      'Der Anstieg 5 ist steil.',
      'Treffen am Bahnhof 5 Minuten vorher.',
      'Karl-Marx-Straße ist gesperrt.',
      'Zahlungs-Weg 3 ist offen.',
      'Arbeits-Platz 3 frei, Dienst-Weg 4 km.',
      'Parkplatz 20,00 EUR',
      'Es kostet 12 Euro.',
      'Im Mai 12 Stück geliefert.',
      'In der Anlage 3 steht mehr, siehe Tabelle 4 und Seite 5.',
      'Zur Rechnung 12 fehlt der Beleg.',
      'Im Raum 7, zum Termin 3, im Kapitel 2.',
      'Am 5. Januar 7 Stück geliefert.',
      'Am Abend 3 Gäste, beim Einkauf 12 Eier, im Durchschnitt 5.',
      'Zum Beispiel 5 Äpfel, im Lager 7 Kartons.',
      'Im Jahr 2026 stieg der Preis auf 12 Euro.',
    ])
      expect(zu(t), t).toBe(t);
    expect(zu('Anschrift: Karl-Marx-Straße 5, 24103 Kiel. Frist bis 12.03.2027, Betrag 40,00 EUR')).toContain(
      '. Frist bis 12.03.2027, Betrag 40,00 EUR',
    );
  });

  it('Freigegebenes bleibt lesbar', () => {
    const frei = dichtesTor(p, LEER, ['Berliner Platz 3']);
    expect(zu('Treffpunkt Berliner Platz 3 um 10 Uhr.', frei)).toContain('Berliner Platz 3');
    expect(zu('Treffpunkt Berliner Platz 3 um 10 Uhr.')).not.toContain('Berliner');
  });

  it('lange Bindestrich-Ketten halten das ganze Tor nicht auf und kommen richtig zurück', () => {
    const laender = 'Baden-Württemberg Rheinland-Pfalz Nordrhein-Westfalen Sachsen-Anhalt Schleswig-Holstein ';
    for (const t of [
      `Liste ${Array(150).fill('Ab').join('-')} Ende`,
      `Liste ${Array(5000).fill('Ab').join('-')} Ende`,
      `Liste ${Array(5000).fill('Ab').join('\u2011')} Ende`,
      `Reise durch ${laender.repeat(40)}im Mai`,
      `${'Karl-'.repeat(60)}Straße 5 und mehr`,
      `${'Ab.-'.repeat(60)}Weg 5`,
      `${'Lange '.repeat(3000)}Straße 5`,
      Array(400).fill(Array(12).fill('Ab').join('-')).join('\n'),
      `${'-Straße'.repeat(60)} 5`,
      `${'Ab - '.repeat(60)}Weg 5`,
    ]) {
      const ab = performance.now(),
        r = (tor = dichtesTor(p, LEER, [])).verdecken(t, {}),
        dauer = performance.now() - ab;
      expect(dauer, `${t.slice(0, 40)}: ${dauer.toFixed(0)} ms`).toBeLessThan(2000);
      expect(r.leck).toBeFalsy();
      expect(tor.zurueck(r.text, r.map).text === t, t.slice(0, 40)).toBe(true);
    }
    expect(zu('Baden-Württemberg und Rheinland-Pfalz')).toBe('Baden-Württemberg und Rheinland-Pfalz');
  });

  it('Gegenprobe: die Maske allein braucht je zwei Striche rund die vierfache Zeit', () => {
    const zeit = (n: number) => {
      const t = Array(n + 1)
          .fill('Ab')
          .join('-'),
        ab = performance.now();
      nurMaske.verdecken(t, {});
      return performance.now() - ab;
    };
    zeit(12);
    expect(zeit(21)).toBeGreaterThan(8 * zeit(15));
  });

  it('lange Ketten halten die Straßensuche nicht auf', () => {
    for (const [n, t] of Object.entries({
      nummern: 'Alte 5 '.repeat(8000),
      striche: `${'Karl-'.repeat(10000)}Straße 5`,
      woerter: `${'Alte Straße '.repeat(5000)}5`,
      kleine: `${'Platz der '.repeat(5000)}5`,
      ziffern: `Weg ${'5'.repeat(50000)}`,
      buchstaben: `${'a'.repeat(50000)}weg 5`,
      strassen: Array.from({ length: 2000 }, (_, i) => `Karl-Marx-Straße ${i}`).join(' '),
    })) {
      const ab = performance.now();
      strassenFinden(t);
      expect(performance.now() - ab, n).toBeLessThan(1000);
    }
  });
});
