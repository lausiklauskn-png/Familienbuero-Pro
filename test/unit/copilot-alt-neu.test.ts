// Familienbüro Pro: Netz für die Masken-Regeln (Empfehlung und Befunde HS-WPP, 23.12.2026). Dieselben Zufallstexte gehen einmal durch das
// ganze Tor der veröffentlichten Fassung 0.1.18 (eingefroren unter familienbuero/maske-netz/) und einmal durch das neue, dann noch einmal
// durch die ganze Brücke (Dokument offen und markiert, drei Nachrichten, „Kopieren und einfügen“): Kein Wort und keine Zahl darf
// neu lesbar sein, und der Rückweg stimmt Zeichen für Zeichen. Alles erfunden.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Pseudonymisierer } from '../../familienbuero/maske/lib/ki-auftrag.ts';
import type { MaskeProfil } from '../../familienbuero/maske/lib/maske.ts';
import { bruecke, type Bruecke, type MaskeTeile, type ProfilArt, type Umgebung } from '../../lib/copilot/bruecke';
import { maskeLaden } from '../../lib/copilot/maske-anschluss';
import { dichtesTor } from '../../lib/copilot/tor-dicht';
import type { Antwort, Tor } from '../../lib/kikern/lauf';
import { bruecke as alteBruecke } from './alt/bruecke-0.1.18';
import { dichtesTor as altesTor } from '../../familienbuero/maske-netz/0.1.18/tor-dicht';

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
const zeige = (...x: unknown[]) => process.stderr.write(`\n${x.join(' ')}\n`);
/** Was im verdeckten Text noch zu lesen ist: Wort oder Zahl → wie oft. */
function lesbar(text: string): Map<string, number> {
  const aus = new Map<string, number>();
  // Der feste Satz einer Sperre stammt von der App, nicht aus dem Dokument.
  text = text.replace(/<gesperrt[^>]*>ließ sich nicht sicher verdecken<\/gesperrt>/g, ' ');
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
    'Eheleute Kuendigung Brief Anschrift Adresse Wohnort Geburtsort Straße Mail Sehr geehrte An',
  ]
    .join(' ')
    .match(/[\p{L}\p{N}]+/gu),
);
/** Wörter und Zahlen, die `neu` zeigt und `alt` nicht (oder seltener). */
function mehrLesbar(alt: string, neu: string): string[] {
  const vorher = lesbar(alt),
    offen = alt.replace(/⟦[^⟦⟧]*⟧/g, ' ');
  // „KuendigungMaraMüller“ stand als ein Wort da, „Müller“ allein ist dann nicht neu zu lesen.
  const steckt = (w: string) => (/^\p{L}{4,}$/u.test(w) ? offen.split(w).length - 1 : 0);
  return [...lesbar(neu)]
    .filter(([w, k]) => !HARMLOS.has(w) && k > Math.max(vorher.get(w) ?? 0, steckt(w)))
    .map(([w]) => w);
}
/** Texte, in denen `neu` etwas zeigt, das `alt` verdeckt hat, oder deren Rückweg nicht stimmt. */
function neuLesbar(altBauen: () => Tor, neuBauen: () => Tor, l: string[], gesperrt: string[] = []): string[] {
  const aus: string[] = [];
  for (const t of l) {
    // Jeder Text ein eigenes Gespräch: das Netz merkt sich sonst, was in den vorigen stand.
    const alt = altBauen(),
      neu = neuBauen(),
      a = alt.verdecken(t, {}),
      n = neu.verdecken(t, {});
    // Hält eine Seite den Text ganz zurück, geht dort nichts hinaus.
    if (n.leck) {
      if (!a.leck) gesperrt.push(t);
      continue;
    }
    if (neu.zurueck(n.text, n.map).text !== t) aus.push(`Rückweg ← ${JSON.stringify(t)}`);
    const mehr = mehrLesbar(a.leck ? '' : a.text, n.text);
    if (mehr.length) aus.push(`${mehr.join(' ')} ← ${JSON.stringify(t)} → ${JSON.stringify(n.text)}`);
  }
  return aus;
}

// ── Derselbe Vergleich durch die ganze Brücke ──
const PASST: Record<string, [ProfilArt, string, string[]][]> = {
  ohne: [],
  'mit Angaben': [['ich', 'Mara Müller-Lüdtke', ['0171 2345678', '03.05.1980']]],
  'Name wie ein Titel': [
    ['ich', 'Eva Mag', []],
    ['familie', 'Jan Ing', []],
  ],
};
type Bauen = (u: Umgebung) => Pick<Bruecke, 'schluessel' | 'einst' | 'profil' | 'gespraech' | 'kopie'>;
/** Was in jeder Anfrage neu hinausgeht (letzte Nachricht), danach der kopierte Auftrag. */
async function gesendet(bauen: Bauen, teile: MaskeTeile, profil: string, dok: string, fragen: string[]) {
  const m = new Map<string, string>(),
    speicher = {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  const hinaus: string[] = [];
  let folge: unknown[][] = [];
  const texteIn = (x: unknown): string[] =>
    typeof x === 'string'
      ? [x]
      : Array.isArray(x)
        ? x.flatMap(texteIn)
        : x && typeof x === 'object'
          ? texteIn((x as { text?: unknown; content?: unknown }).text ?? (x as { content?: unknown }).content)
          : [];
  const zeilen = dok.split('\n').map((text, i) => ({ ort: `Absatz ${i + 1}`, text }));
  const b = bauen({
    speicher,
    sitzung: speicher,
    dauerhaft: true,
    maske: async () => teile,
    pruefliste: async () => ({ pruefeMail: () => ({ stellen: [] }) }),
    bote: () => ({
      async sende(bitte) {
        hinaus.push(texteIn(bitte.messages.at(-1)).join('\n'));
        const content = folge.shift() ?? [{ type: 'text', text: 'Fertig.' }];
        return {
          id: 'm',
          type: 'message',
          role: 'assistant',
          model: 'probe',
          content,
          stop_reason: content.some((c) => (c as { type: string }).type === 'tool_use') ? 'tool_use' : 'end_turn',
          usage: { input_tokens: 1, output_tokens: 1 },
        } as unknown as Antwort;
      },
    }),
    dokument: {
      programm: () => 'text',
      dokumentName: () => 'Brief.docx',
      istMarkiert: () => true,
      dokumentTeile: () => ({ programm: 'text', teile: zeilen }),
      markierung: () => ({ programm: 'text', teile: [{ ort: 'Markierung', text: dok }] }),
      bereich: () => ({ teile: [] }),
      vorschlagPruefen: () => ({ ok: true }),
      anwenden: async () => '',
    },
  } as Umgebung);
  await b.schluessel.speichern('sk-ant-api03-' + 'erfunden'.repeat(12));
  b.einst.schreiben({ euOk: true, grenzen: { jeAuftragEur: 5, jeTagEur: 1000 } });
  for (const x of PASST[profil]) expect(await b.profil.anlegen(...x)).toEqual({ ok: true });
  const g = b.gespraech(),
    aus: string[] = [];
  for (const [i, frage] of fragen.entries()) {
    folge = i === 1 ? [[{ type: 'tool_use', id: 'r1', name: 'dokument_lesen', input: {} }]] : [];
    const vorher = hinaus.length;
    await g.fragen(frage, { sprache: async () => true, freigabe: async () => true });
    // Je Frage gleich viele Stücke, auch wenn eine Seite gesperrt hat.
    for (let k = 0; k < (i === 1 ? 2 : 1); k++) aus.push(hinaus[vorher + k] ?? '');
  }
  const k = await (b.kopie.auftrag as Bruecke['kopie']['auftrag'])('Bitte prüfen.', true, true, () => true);
  return [...aus, k.ok ? k.text.replace(/^Hinweis: [^\n]*\n\n/, '') : ''];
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
    const ordner = resolve('familienbuero/maske-netz/0.1.18');
    const alle = readdirSync(ordner)
      .sort()
      .map((n) => readFileSync(resolve(ordner, n), 'utf8'))
      .join('');
    expect(createHash('sha256').update(alle).digest('hex')).toBe(
      'a2978beac20cb1640888b2e6293bf066e7010523e0091dd059ff6d7744861766',
    );
  });
  it.each(Object.keys(PROFILE))(
    'nichts ist neu lesbar (Profil: %s)',
    (profil) => {
      const zahl = Number(process.env.ZAHL || 1500);
      const gesperrt: string[] = [];
      const l = neuLesbar(
        () => tor(altesTor, profil),
        () => tor(dichtesTor, profil),
        texte(zahl, Number(process.env.SAAT || 23)),
        gesperrt,
      );
      if (process.env.ZAHL)
        zeige(
          profil,
          l.length,
          `neu gesperrt: ${gesperrt.length}`,
          '\n' +
            l
              .sort((a, b) => a.length - b.length)
              .slice(0, 6)
              .join('\n'),
        );
      expect(l.slice(0, 5)).toEqual([]);
      // Neu gesperrt höchstens 1 von 500 dieser dichten Texte.
      expect(gesperrt.length).toBeLessThanOrEqual(zahl / 500);
    },
    600000,
  );
  it('Gegenprobe: das Netz findet eine fehlende Regel', () => {
    const ohneStrassen = () => {
      const echt = tor(dichtesTor, 'ohne');
      const verdecken: Tor['verdecken'] = (t, map) => {
        const r = echt.verdecken(t, map);
        return { ...r, text: r.text.replace(/⟦ADRESSE-\d+⟧/g, (m) => r.map[m] ?? m) };
      };
      return { ...echt, verdecken };
    };
    expect(neuLesbar(() => tor(altesTor, 'ohne'), ohneStrassen, texte(300)).length).toBeGreaterThan(20);
  }, 60000);
  it.each(Object.keys(PROFILE))(
    'auch durch die ganze Brücke, über drei Nachrichten (Profil: %s)',
    async (profil) => {
      const zahl = Number(process.env.ZAHL || 400) / 4,
        l = texte(zahl * 4, Number(process.env.SAAT || 23) + 1);
      const neu = (await maskeLaden({ defaultView: { SbkimPseudonym: p } } as unknown as Document))!,
        alt = { ...neu, tor: (x: unknown, frei: string[]) => altesTor(p, x as MaskeProfil, frei) } as MaskeTeile;
      const aus: string[] = [];
      let gesehen = 0;
      for (let i = 0; i < zahl; i++) {
        const [dok, ...fragen] = l.slice(i * 4, i * 4 + 4);
        const a = await gesendet(alteBruecke as unknown as Bauen, alt, profil, dok, fragen),
          n = await gesendet(bruecke, neu, profil, dok, fragen);
        n.forEach((text, k) => {
          if (text) gesehen++;
          const mehr = mehrLesbar(a[k], text);
          if (mehr.length)
            aus.push(`${k}: ${mehr.join(' ')} ← ${JSON.stringify([dok, ...fragen])} → ${JSON.stringify(text)}`);
        });
      }
      if (process.env.ZAHL)
        zeige(
          'BRUECKE',
          profil,
          aus.length,
          'von',
          gesehen,
          '\n' +
            aus
              .sort((x, y) => x.length - y.length)
              .slice(0, 4)
              .join('\n'),
        );
      expect(gesehen).toBeGreaterThan(zahl * 3);
      expect(aus.slice(0, 5)).toEqual([]);
    },
    900000,
  );
});
