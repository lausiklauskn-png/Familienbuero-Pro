// Familienbüro Pro: Netz für die Masken-Regeln (Empfehlung und Befunde HS-WPP, 23.12.2026). Dieselben Zufallstexte gehen einmal durch das
// ganze Tor der veröffentlichten Fassung 0.1.18 (eingefroren unter test/unit/alt/) und einmal durch das neue: Kein Wort und keine Zahl darf
// neu lesbar sein, und der Rückweg stimmt Zeichen für Zeichen. Alles erfunden.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Pseudonymisierer } from '../../familienbuero/maske/lib/ki-auftrag.ts';
import type { MaskeProfil } from '../../familienbuero/maske/lib/maske.ts';
import { dichtesTor } from '../../lib/copilot/tor-dicht';
import type { Tor } from '../../lib/kikern/lauf';
import { dichtesTor as altesTor } from './alt/copilot-0.1.18/tor-dicht';

const PROFILE: Record<string, Pick<MaskeProfil, 'feste'>> = {
  ohne: { feste: [] },
  'mit Angaben': {
    feste: [{ token: '⟦ICH-1⟧', werte: ['Mara Müller-Lüdtke', '0171 2345678', '03.05.1980'] }],
  } as Pick<MaskeProfil, 'feste'>,
  'Name wie ein Titel': {
    feste: [
      { token: '⟦ICH-1⟧', werte: ['Eva Mag'] },
      { token: '⟦FAMILIE-1⟧', werte: ['Jan Ing'] },
    ],
  } as Pick<MaskeProfil, 'feste'>,
};

const VOR = 'Mara Jorin Ida Erik Malte Wiebke Tammo Levke Hauke Birte'.split(' ');
const NACH = 'Testfeld Mooskamp Osterloh Sandmoor Wiese Beispielmann Müller-Lüdtke Husum Tönning Brink'.split(' ');
const ORT = [
  '26912 Tönning',
  '25813 Husum',
  '12345 Musterstadt',
  '24321 Klein Beispiel',
  '26912 Bad Tönning',
  '25813 Husum-Dorf',
];
const WEG = [
  'Dorf 7',
  'Kirchhörn 5',
  'HAFENRING 7',
  'Lindenweg 12',
  'Lange Straße 7',
  'Am Alten Markt 7',
  'Karl-von-Ossietzky-Straße 5',
  'Osterende 3 b',
  'Alter Markt 3',
  'Schloßberg 3',
];
const TITEL = ['', '', '', 'Dr. ', 'Prof. ', 'Prof. Dr. ', 'Dr. med. ', 'Univ.-Prof. ', 'Dipl.-Ing. ', 'Mag. '];
const ANREDE = ['Frau ', 'Herrn ', 'Herr ', 'Familie ', ''];
const LABEL = 'Name Ansprechpartner Mieter Kunde Arzt Kontoinhaber Patient Vermieter Nachname Empfänger'.split(' ');
const ZLABEL = ['Telefon', 'Tel.', 'Kundennummer', 'Vertragsnummer', 'Mobil', 'Mitgliedsnummer'];
const NUMMER = [
  '0431 987654',
  '0171 9876543',
  '(04321) 98 76 54',
  '4711-0815',
  '015266137652',
  'KD-0012345678',
  '10-0234 5678',
  'KD 4711',
  '+49 171 2345678',
];
const DATUM = ['2026-03-10', '10.03.2026', '3. Mai 1980', '03.05.1980', '10-03-2026', '2026-03-05', '05/2026'];
const SATZ = [
  'Der Termin gilt weiter.',
  'die Miete beträgt 612,40 €',
  'Seite 3 von 7',
  'Frist bis 15.01.2027',
  'Stadtwerke Beispielstadt GmbH',
  'Stellplatz 20,00 EUR',
  'Kinder: keine',
  'Adresse: siehe oben',
  'Straße: fehlt',
  'Status: offen',
  'Datum: 12.10.2026',
  'Betreff: Kündigung',
  'Brief_Frau_Mara_Testfeld.docx',
  'KuendigungMaraMüller.pdf',
  'DE89 3704 0044 0532 0130 00',
  'DE89370400440532013000',
  'Versichertennummer A123456780',
  'Karte 4111 1111 1111 1111',
  'Steuer-ID 12 345 678 901',
  'geboren am 12.03.1975',
  'mara.testfeld@example.org',
  'info@example.org',
  'Name;Straße;Geburtsdatum\nIda Mooskamp;Kornmarkt 7;01.02.1990\n',
];
const TRENNER = [' ', ' ', ', ', '\n', '\n', '\n\n', ' – ', '; ', ' (', ') ', '\t', '\u00a0', '. '];

function texte(zahl: number, saat = 23): string[] {
  let x = saat;
  const z = (n: number) => {
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
  const aus = <T>(l: T[]): T => l[z(l.length)];
  const name = () => `${aus(TITEL)}${z(3) ? `${aus(VOR)} ` : ''}${aus(NACH)}`;
  const nummer = () => `${aus(ZLABEL)}: ${aus(NUMMER)}`;
  const BAU: Array<() => string> = [
    () => `${aus(ANREDE)}${name()}`,
    () => `${aus(LABEL)}: ${aus(ANREDE)}${name()}`,
    () => `${aus(LABEL)}:\n${aus(VOR)} ${aus(NACH)}`,
    () => `Sehr geehrte ${aus(['Frau', 'Damen und Herren', 'Familie'])} ${name()},`,
    () => `Sehr geehrter Herr ${name()},`,
    () => `${aus(ANREDE)}${aus(VOR)} ${aus(NACH)}\n${aus(WEG)}\n${aus(ORT)}`,
    () => `An ${aus(VOR)} ${aus(NACH)}, ${aus(WEG)}, ${aus(ORT)}`,
    () => `${aus(['Wohnort', 'Ort', 'Geburtsort'])}: ${aus(['Husum', 'Tönning', 'Bad Tönning'])}`,
    () => `${aus(['Anschrift', 'Adresse', 'Straße'])}: ${aus(WEG)}`,
    () => `${nummer()} ${aus(LABEL)}: ${name()}`,
    () => `E-Mail: ${aus(['info@example.org', 'mara.testfeld@example.org'])} ${aus(LABEL)}: ${name()}`,
    nummer,
    () => aus(NUMMER),
    () => `${aus(DATUM)} ${aus(NUMMER)}`,
    () => aus(WEG),
    () => `Eheleute ${aus(VOR)} und ${aus(VOR)} ${aus(NACH)}`,
    () => aus(DATUM),
    () => aus(SATZ),
    () => aus(SATZ),
  ];
  return Array.from({ length: zahl }, () => {
    let text = '';
    for (let k = 1 + z(8); k; k--) text += aus(BAU)() + aus(TRENNER);
    return text;
  });
}
/** Was im verdeckten Text noch zu lesen ist: Wort oder Zahl → wie oft. */
function lesbar(text: string): Map<string, number> {
  const aus = new Map<string, number>();
  for (const w of text.replace(/⟦[^⟦⟧]*⟧/g, ' ').match(/[\p{L}\p{N}]+/gu) ?? []) aus.set(w, (aus.get(w) ?? 0) + 1);
  return aus;
}
/** Beschriftungen, Anreden, Titel und Sachwörter verraten niemanden: Sie dürfen stehen bleiben, wenn der Name daneben verdeckt ist. */
const HARMLOS = new Set(
  [
    ...LABEL,
    ...ZLABEL,
    ...TITEL,
    ...ANREDE,
    ...SATZ.filter((x) => !/Mara|Mooskamp|\d{3}|@/.test(x)),
    'Kuendigung Brief Anschrift Adresse Wohnort Geburtsort Straße Mail Sehr geehrte An',
  ]
    .join(' ')
    .match(/[\p{L}\p{N}]+/gu),
);
/** Texte, in denen `neu` etwas zeigt, das `alt` verdeckt hat, oder deren Rückweg nicht stimmt. */
function neuLesbar(alt: Tor, neu: Tor, l: string[]): string[] {
  const aus: string[] = [];
  for (const t of l) {
    const a = alt.verdecken(t, {}),
      n = neu.verdecken(t, {});
    // Hält eine Seite den Text ganz zurück, geht dort nichts hinaus.
    if (n.leck) continue;
    if (neu.zurueck(n.text, n.map).text !== t) aus.push(`Rückweg ← ${JSON.stringify(t)}`);
    const vorher = lesbar(a.leck ? '' : a.text);
    // „KuendigungMaraMüller“ stand als ein Wort da, „Müller“ allein ist dann nicht neu zu lesen.
    const steckt = (w: string) =>
      /^\p{L}{4,}$/u.test(w) ? (a.leck ? '' : a.text.replace(/⟦[^⟦⟧]*⟧/g, ' ')).split(w).length - 1 : 0;
    const mehr = [...lesbar(n.text)]
      .filter(([w, k]) => !HARMLOS.has(w) && k > Math.max(vorher.get(w) ?? 0, steckt(w)))
      .map(([w]) => w);
    if (mehr.length) aus.push(`${mehr.join(' ')} ← ${JSON.stringify(t)} → ${JSON.stringify(n.text)}`);
  }
  return aus;
}

describe('Neue Masken-Regeln gegen die Fassung 0.1.18', () => {
  let p: Pseudonymisierer;
  const tor = (bauen: typeof dichtesTor, profil: string) =>
    bauen(p, { personen: [], stellen: [], nieVerdecken: [], ...PROFILE[profil] } as unknown as MaskeProfil, []);
  beforeAll(() => {
    const f: Record<string, unknown> = {};
    new Function('window', 'self', 'globalThis', readFileSync('familienbuero/maske/native/25_pseudonym.js', 'utf8'))(
      f,
      f,
      f,
    );
    p = f.SbkimPseudonym as Pseudonymisierer;
  });
  it('die alten Regeln sind genau die der Fassung 0.1.18', () => {
    const ordner = resolve(__dirname, 'alt/copilot-0.1.18');
    const alle = readdirSync(ordner)
      .sort()
      .map((n) => readFileSync(resolve(ordner, n), 'utf8'))
      .join('');
    expect(createHash('sha256').update(alle).digest('hex')).toBe(
      '864763675237c01c1287563fbd3961819e5ff908696eff3e7ffb777f2381393b',
    );
    const b = readFileSync(resolve(__dirname, 'alt/pro-copilot-vorbereiten-1.0.32.mjs'));
    expect(createHash('sha256').update(b).digest('hex')).toBe(
      'dfd06277a57ceef25d19a970ccf2d1954ef46d577bed9786c869e663d685fbb0',
    );
  });
  it.each(Object.keys(PROFILE))(
    'nichts ist neu lesbar (Profil: %s)',
    (profil) => {
      const zahl = Number(process.env.ZAHL || 1500);
      const l = neuLesbar(tor(altesTor, profil), tor(dichtesTor, profil), texte(zahl, Number(process.env.SAAT || 23)));
      if (process.env.ZAHL)
        console.log(
          profil,
          l.length,
          '\n' +
            l
              .sort((a, b) => a.length - b.length)
              .slice(0, 25)
              .join('\n'),
        );
      expect(l.slice(0, 5)).toEqual([]);
    },
    600000,
  );
  it('Gegenprobe: das Netz findet eine fehlende Regel', () => {
    const ohneStrassen = { ...tor(dichtesTor, 'ohne') };
    const echt = ohneStrassen.verdecken;
    ohneStrassen.verdecken = (t, map) => {
      const r = echt(t, map);
      return { ...r, text: r.text.replace(/⟦ADRESSE-\d+⟧/g, (m) => r.map[m] ?? m) };
    };
    expect(neuLesbar(tor(altesTor, 'ohne'), ohneStrassen, texte(300)).length).toBeGreaterThan(20);
  }, 60000);
});
