// Familienbüro Pro: die Befunde der unabhängigen Prüfung von 0.1.19 (HS-WPP, 23.12.2026), je Punkt mit Gegenbeispiel. Echte Maske, alles
// erfunden. Das Netz über alle Regeln steht in copilot-alt-neu.test.ts.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Pseudonymisierer } from '../../familienbuero/maske/lib/ki-auftrag.ts';
import type { MaskeProfil } from '../../familienbuero/maske/lib/maske.ts';
import type { MaskeTeile } from '../../lib/copilot/bruecke';
import { SPERRE, kiMaskeBauen } from '../../lib/copilot/ki-maske';
import { GERAET, PROFIL, PROFIL_ZU, ProfilZu, profilLesen } from '../../lib/copilot/profil-lesen';
import { angabenAusText } from '../../lib/copilot/tabellen-angaben';
import { maskeLaden } from '../../lib/copilot/maske-anschluss';
import { neuesGedaechtnis } from '../../lib/copilot/netz';
import { dichtesTor, nummernEinsetzen } from '../../lib/copilot/tor-dicht';
import { werteVerdecken } from '../../familienbuero/wpp-maske/pro-copilot-vorbereiten.mjs';

let p: Pseudonymisierer;
beforeAll(() => {
  const f: Record<string, unknown> = {};
  const quelle = readFileSync('familienbuero/maske/native/25_pseudonym.js', 'utf8');
  new Function('window', 'self', 'globalThis', quelle)(f, f, f);
  p = f.SbkimPseudonym as Pseudonymisierer;
});
const tor = (werte: string[] = []) =>
  dichtesTor(
    p,
    {
      personen: [],
      stellen: [],
      nieVerdecken: [],
      feste: werte.length ? [{ token: '⟦ICH-1⟧', werte }] : [],
    } as unknown as MaskeProfil,
    [],
  );
/** Verdeckt, prüft den Rückweg Zeichen für Zeichen und gibt den Text, der hinausgeht. */
const hinaus = (klar: string, werte?: string[]) => {
  const t = tor(werte),
    r = t.verdecken(klar, {});
  expect(r.leck ?? null).toBeNull();
  expect(t.zurueck(r.text, r.map).text).toBe(klar);
  // In „Wer ist wer?“ steht nur, was wirklich im Text vorkommt.
  expect(Object.keys(r.map).filter((k) => !r.text.includes(k))).toEqual([]);
  return r.text;
};

describe('Beschriftungen', () => {
  it('1 · hinter „Prof.“ und „Dr.“ hört der Name nicht auf, und ein Titel allein ist keiner', () => {
    for (const t of [
      'Name: Prof. Ida Testfeld',
      'Arzt: Herr Prof. Ida Testfeld',
      'Kunde: Univ.-Prof. Ida Testfeld',
      'Name: Dipl. Ing. Ida Testfeld',
      'Name: Dr.\nSehr geehrte Frau Dr. Testfeld,',
    ])
      expect(hinaus(t), t).not.toMatch(/Ida|Testfeld/);
    expect(angabenAusText('Name: Dr.')).toEqual([]);
    // Ein Satz dahinter gehört nicht dazu.
    expect(hinaus('Name: Dr. Ida Osterloh. Frist bis Montag.')).toMatch(/\. Frist bis Montag\.$/);
  });
  it('2 · die nächste Beschriftung gehört nicht zum Wert davor', () => {
    for (const vorn of [
      'Telefon: 0431 987654',
      'E-Mail: info@example.org',
      'Kundennummer: 4711',
      'Vertragsnummer: A-4711',
    ])
      for (const l of ['Ansprechpartner', 'Mieter', 'Kontoinhaberin'])
        expect(hinaus(`${vorn} ${l}: Ida Osterloh`), `${vorn} ${l}`).not.toMatch(/Ida|Osterloh|987654|info@|4711/);
    expect(angabenAusText('Telefon: 0431 987654 Ansprechpartner: Ida Osterloh')).toEqual(
      expect.arrayContaining(['0431 987654', 'Ida Osterloh']),
    );
    // Mitten im Satz ist „Mutter:“ keine Beschriftung.
    const satz = 'Das sagte die Mutter: Das Kind kommt am Montag. Das Kind freut sich.';
    expect(hinaus(satz)).toBe(satz);
  });
  it('9 · „keine“, „siehe oben“ und „fehlt“ sind keine Angaben', () => {
    for (const t of [
      'Kinder: keine\nKeine Kinder, keine Tiere.',
      'Adresse: siehe oben\nSiehe oben im Brief.',
      'Straße: fehlt\nDie Straße fehlt noch.',
    ])
      expect(hinaus(t)).toBe(t);
    // Gegenbeispiel: ein Name, der wie ein gewöhnliches Wort beginnt.
    expect(hinaus('Name: Wie Langbehn')).not.toMatch(/Langbehn/);
  });
  it('der Name in der Zeile unter der Beschriftung', () => {
    expect(hinaus('Name:\nJorin Mooskamp')).toBe('Name:\n⟦NAME-1⟧');
  });
});

describe('Anschriften und Nummern', () => {
  it('3 und 4 · die Straße über „PLZ Ort“ bleibt verdeckt, auch wenn der Ort schon bekannt ist', () => {
    for (const strasse of ['Dorf 7', 'Kirchhörn 5', 'HAFENRING 7'])
      for (const t of [
        `Herrn Malte Wiese\n${strasse}\n26912 Tönning\nPlease reply to info@example.org by the end of the month.`,
        `Wohnort: Tönning\n${strasse}\n26912 Tönning`,
        `Geburtsort: Tönning\n${strasse}\n26912 Tönning`,
      ])
        expect(hinaus(t), t).not.toMatch(/Dorf|Kirchhörn|HAFENRING|26912|Tönning|Wiese/);
  });
  it('5 · eine Rufnummer hinter einem Datum mit Strichen', () => {
    for (const d of ['2026-03-10', '2026-03-05', '10-03-2026', '05-03-2026'])
      for (const n of ['015266137652', '0152 66137652', '(04321) 987654']) {
        const t = hinaus(`${d} ${n}`);
        expect(t.replace(/⟦[^⟧]*⟧/g, ''), t).not.toMatch(/0152|6137652|4321|987654/);
        expect(t, 'das Datum bleibt').toContain(d);
      }
  });
  it('„KD-0012345678“ und „10-0234 5678“ gehen ganz verdeckt hinaus, das Wort davor nicht', () => {
    expect(hinaus('KD-0012345678')).toMatch(/^⟦[A-Z]+-1⟧$/);
    expect(hinaus('Nr. 10-0234 5678 bitte')).toMatch(/^Nr\. ⟦[A-Z]+-1⟧ bitte$/);
    expect(hinaus('Handy-0171 9876543')).toMatch(/^Handy-⟦TELEFON-1⟧$/);
  });
});

describe('Das Netz (Tor der Fassung 0.1.18)', () => {
  const leer = { personen: [], stellen: [], nieVerdecken: [], feste: [] } as unknown as MaskeProfil;
  const mitWissen = (personen: string[]) => ({ ...leer, personen }) as MaskeProfil;
  const FAELLE: Array<[string[], string, RegExp]> = [
    [['Husum'], 'Wohnort: Husum\nDorf 7\n25813 Husum', /Dorf/],
    [['Husum'], 'Oke Koch\nDorf 7\n25813 Husum', /Dorf/],
    [['Husum'], 'An Mara Testfeld, Dorf 7, 25813 Husum', /Dorf/],
    [['Husum'], 'Frau Tina Muster, Kirchhörn 5, 25813 Husum', /Kirchhörn/],
    [['25813 Husum'], 'Oke Koch\nDorf 7\n25813 Husum', /Dorf/],
  ];
  it('was das Dokument schon verraten hat, nimmt ihm nichts weg; Gegenprobe: bekommt auch das Netz dieses Wissen, wird es lesbar', () => {
    let offen = 0;
    for (const [wissen, text, geheim] of FAELLE) {
      const netz = { profil: leer, gedaechtnis: neuesGedaechtnis() };
      expect(dichtesTor(p, mitWissen(wissen), [], netz).verdecken(text, {}).text, text).not.toMatch(geheim);
      if (geheim.test(dichtesTor(p, mitWissen(wissen), []).verdecken(text, {}).text)) offen++;
    }
    expect(offen).toBe(FAELLE.length);
  });
  it('über mehrere Nachrichten hat es sein eigenes Gedächtnis', () => {
    for (const [eins, zwei, geheim] of [
      ['Wohnort: Husum', 'Oke Koch\nDorf 7\n25813 Husum', /Dorf|25813/],
      ['Dear Mr Sandmoor', 'Sandmoor zahlt.', /Sandmoor/],
    ] as const) {
      const t = tor(),
        a = t.verdecken(eins, {}),
        b = t.verdecken(zwei, a.map);
      expect(b.text, zwei).not.toMatch(geheim);
      expect(t.zurueck(b.text, b.map).text).toBe(zwei);
    }
  });
  it('fällt es aus, geht nichts hinaus', () => {
    // Die Maske scheitert beim zweiten Blick, der allein dem Netz gehört.
    const echt = p.pseudonymize.bind(p);
    let nr = 0;
    const spion = vi.spyOn(p, 'pseudonymize').mockImplementation((...a: Parameters<typeof echt>) => {
      if (++nr > 1) throw new Error('Mara Testfeld');
      return echt(...a);
    });
    try {
      const r = tor().verdecken('Der Termin gilt weiter.', {});
      expect(nr).toBeGreaterThan(1);
      expect([r.text, Boolean(r.leck)]).toEqual(['', true]);
      expect(r.leck).not.toContain('Testfeld');
    } finally {
      spion.mockRestore();
    }
  });
  it('es kommt in der App auch an: die Maske baut beide Tore', async () => {
    const m = (await maskeLaden({ defaultView: { SbkimPseudonym: p } } as unknown as Document))!;
    const r = m.netz!(leer, [], neuesGedaechtnis())('Herrn Malte Wiese\nDorf 7\n26912 Tönning');
    expect(r.text).toBe('Herrn ⟦NAME-1⟧\n⟦ADRESSE-1⟧\n⟦ORT-1⟧');
  });
});

describe('Nicht zu viel verdecken', () => {
  it('ein Wert endet vor dem Satz, dem Betrag und dem Datum', () => {
    for (const [klar, soll] of [
      ['Adresse: Siedlung 12 bitte zahlen Sie 91 Euro', 'Adresse: ⟦ADRESSE-1⟧ bitte zahlen Sie 91 Euro'],
      ['Wohnort: Husum, den 3. Mai 2026', 'Wohnort: ⟦ORT-1⟧, den 3. Mai 2026'],
      ['Ort: Husum, den 3. Mai 2026', 'Ort: Husum, den 3. Mai 2026'],
      ['Tel.: 11. August 2026', 'Tel.: 11. August 2026'],
      ['Person: Zwei', 'Person: Zwei'],
      ['Ort: Turnhalle\nZeit: 10 Uhr', 'Ort: Turnhalle\nZeit: 10 Uhr'],
      ['Name: Mag\nIch mag Kuchen.', 'Name: ⟦NAME-1⟧\nIch mag Kuchen.'],
    ])
      expect(hinaus(klar)).toBe(soll);
    // Gegenbeispiele: Tag und Verbindungswort gehören zur Straße, der Ort neben einem Namen ist einer.
    expect(hinaus('Adresse: Straße des 17. Juni 5')).toBe('Adresse: ⟦ADRESSE-1⟧');
    expect(hinaus('Name: Ida Osterloh\nOrt: Husum')).not.toMatch(/Husum|Osterloh/);
  });
  it('ein Name in fremder Schrift geht verdeckt hinaus', () => {
    expect(hinaus('Bitte 王小明 anrufen, das ist unser Nachbar im Haus.')).toBe(
      'Bitte ⟦NAME-1⟧ anrufen, das ist unser Nachbar im Haus.',
    );
  });
});

describe('Nummern ohne das große Suchmuster', () => {
  const NUMMERN = [
    '0431 987654',
    '+49 171 2345678',
    '4711-0815',
    'DE89 3704 0044 0532 0130 00',
    'KD-0012345678',
    '12 345 678 901',
  ];
  it('findet alles, was der Baustein findet', () => {
    let x = 7;
    const z = (n: number) => (x = (x * 48271) % 2147483647) % n;
    const FUELL = ['', ' ', '-', ' / ', '.', '   ', '    ', '\n', '\u00a0', ' (0) ', 'x', '⟦m1⟧'];
    let treffer = 0;
    for (let i = 0; i < 1500; i++) {
      const wert = NUMMERN[z(NUMMERN.length)];
      const anders = [...wert.replace(/[^\p{L}\p{N}+]/gu, '')]
        .map((c) => c + (z(4) ? '' : FUELL[z(FUELL.length)]))
        .join('');
      const text =
        ['Bitte ', 'x', '7', 'Tel. ', '('][z(5)] + anders + ['', ' ab morgen', 'a', '5', '. ', ')'][z(6)] + ' ' + wert;
      const lauf = (f: typeof werteVerdecken) => {
        const gefunden: string[] = [];
        f(text, [{ wert, art: 'NUMMER' }], (w) => (gefunden.push(w), '⟦m9⟧'));
        return gefunden;
      };
      const soll = lauf(werteVerdecken);
      treffer += soll.length;
      // Nie weniger. Mehr nur bei einem „+“, vor dem Rest zu weit abgerückt: der Baustein lässt die Nummer dann ganz stehen.
      const ist = lauf(nummernEinsetzen as typeof werteVerdecken),
        mehr = ist.filter((x) => !soll.includes(x));
      expect(
        ist.filter((x) => !mehr.includes(x)),
        JSON.stringify([wert, text]),
      ).toEqual(soll);
      if (mehr.length) expect([wert[0], mehr.length], JSON.stringify([mehr, text])).toEqual(['+', 1]);
    }
    expect(treffer).toBeGreaterThan(1500);
  }, 60000);
});

describe('Der Nachname hinter einem bekannten Vornamen', () => {
  it('„von der Heide“ geht mit verdeckt hinaus, eine Sache hinter „von“ nicht', () => {
    for (const t of ['Ida von der Heide kommt.', 'Ida van Dyk kommt.', 'Ida zu Holstein-Beispiel kommt.'])
      expect(hinaus(t, ['Ida']), t).toMatch(/^⟦ICH-1⟧ ⟦NAME-1⟧ kommt\.$/);
    expect(hinaus('Frau Ida\nvon der Heide')).not.toMatch(/Ida|Heide/);
    for (const [t, soll] of [
      ['Ida von der Krankenkasse', '⟦ICH-1⟧ von der Krankenkasse'],
      ['Post an Ida vom Montag', 'Post an ⟦ICH-1⟧ vom Montag'],
      ['Ida von der Stadt Husum', '⟦ICH-1⟧ von der Stadt Husum'],
    ])
      expect(hinaus(t, ['Ida'])).toBe(soll);
  });
  it('Sätze mit „ – “ und „ / “ sind keine Tabelle', () => {
    const t =
      'Der Termin – wie besprochen – gilt weiter.\nMontag / Dienstag passt.\nPreis · Menge · Einheit\nSchrauben · 12 · Stück';
    expect(hinaus(t)).toBe(t);
  });
});

describe('Eine Anrede ist kein Name', () => {
  it('„Herr“ wird nicht gemerkt: sonst wäre der nächste Text mit „Herr“ gesperrt', () => {
    const t = tor(),
      a = t.verdecken('Sehr geehrter Herr Levke Osterloh,\n\nHerr Erik Brink. 0171 9876543\nOrt: Tönning', {});
    expect(a.leck ?? null).toBeNull();
    expect(a.text).not.toMatch(/Levke|Osterloh|Erik|Brink/);
    expect(Object.values(a.map)).not.toContain('Herr');
    const b = t.verdecken('Patient: Frau Prof. Jorin Mooskamp, daneben Herr Erik Wiese', a.map);
    expect(b.leck ?? null).toBeNull();
    expect(b.text).not.toMatch(/Jorin|Mooskamp|Erik|Wiese/);
  });
  it('mit Anrede gelernt, gilt der Name auch ohne sie', () => {
    const t = dichtesTor(
      p,
      { personen: ['Mr Sandmoor'], stellen: [], nieVerdecken: [], feste: [] } as unknown as MaskeProfil,
      [],
    );
    expect(t.verdecken('Sandmoor zahlt.', {}).text).toBe('⟦NAME-1⟧ zahlt.');
  });
});

describe('Titel und Währung', () => {
  it('6 · wer „Mag“ heißt, macht „Mag.“ vor anderen Namen nicht zum Namen', () => {
    for (const [ich, titel] of [
      ['Eva Mag', 'Mag.'],
      ['Jan Ing', 'Ing.'],
    ])
      expect(hinaus(`Sehr geehrte Frau ${titel} Testfeld,`, [ich]), ich).not.toMatch(/Testfeld/);
    expect(hinaus('Eva Mag kommt am Montag.', ['Eva Mag'])).not.toMatch(/Eva|Mag\b/);
  });
  it('10 · „EUR“ ist in englischen Texten kein Name', () => {
    const t = hinaus(
      'Dear Ms Sampleton, please pay the total of EUR 20.00 by the end of the month. The amount in EUR is due. Kind regards, Henry Whitcombe',
    );
    expect(t.match(/EUR/g)).toHaveLength(2);
    expect(t).not.toMatch(/Sampleton|Whitcombe/);
  });
});

describe('„Meine Angaben“ nicht lesbar (Punkt 8)', () => {
  const speicher = (inhalt: Record<string, string | undefined>) => ({ getItem: (k: string) => inhalt[k] ?? null });
  it('nichts gespeichert ist etwas anderes als nicht lesbar', async () => {
    const m = {} as MaskeTeile;
    expect(await profilLesen(speicher({}), m)).toBeNull();
    expect(await profilLesen(speicher({ [PROFIL]: 'null' }), m)).toBeNull();
    for (const s of [{ [PROFIL]: '{kaputt' }, { [PROFIL]: '{"fremd":1}', [GERAET]: `"${'a'.repeat(64)}"` }])
      await expect(profilLesen(speicher(s), m)).rejects.toThrow(PROFIL_ZU);
  });
  it('im PDF-Teil ist dann gesperrt', async () => {
    const torSpion = vi.fn();
    const maske = { profil: { maske: vi.fn() }, tor: torSpion } as unknown as MaskeTeile;
    const r = await kiMaskeBauen({
      maske: async () => maske,
      profil: async () => {
        throw new ProfilZu();
      },
      dokText: async () => [],
      fragen: async () => true,
    }).verdecken(['Guten Tag']);
    expect(r).toMatchObject({ texte: [], sperre: SPERRE.profil });
    expect(torSpion).not.toHaveBeenCalled();
  });
});

describe('Nicht zu viel verdecken, zweiter Teil (HS-WPP, 23.12.2026, für 0.1.21)', () => {
  // Blocker vom 28.12.2026: 0.1.21 ließ hier zuerst Namen lesbar, die 0.1.20 verdeckte. Im Zweifel wird verdeckt.
  it('1 · Tabellen mit „ – “, „ - “ und „ / “: nach einer Leerzeile bleiben Namen verdeckt', () => {
    for (const s of [' – ', ' - ', ' / ']) {
      const t = (...z: string[][]) => z.map((x) => x.join(s)).join('\n');
      const faelle: Array<[string, RegExp]> = [
        [
          t(['Name', 'Klasse'], ['Mara Testfeld', '3a'], [], ['Ida Osterloh', '3b'], ['Jan Kruthoff', '3b']),
          /Mara|Testfeld|Ida|Osterloh|Jan|Kruthoff/,
        ],
        [
          t(['Name', 'Ort'], ['Mara Testfeld', 'Husum'], [], ['Ida Osterloh', 'Kiel'], ['Jan Kruthoff', 'Kiel']),
          /Mara|Testfeld|Ida|Osterloh|Jan|Kruthoff/,
        ],
        [
          t(['Name', 'Beitrag'], ['Testfeld', '12,00'], [], ['Sandmoor', '15,00'], ['Kruthoff', '15,00']),
          /Testfeld|Sandmoor|Kruthoff/,
        ],
        [
          t(['Name', 'Telefon', 'Klasse'], ['Mara Testfeld', '0431 987654', '3a'], [], ['Ida Osterloh', 'kein', '3b']),
          /Mara|Testfeld|0431|Ida|Osterloh/,
        ],
        // Eine Zeile ohne Namen dazwischen beendet die Tabelle nicht; zwei Leerzeilen auch nicht; eine Zelle zu wenig oder zu viel.
        [
          t(
            ['Name', 'Klasse'],
            ['Mara Testfeld', '3a'],
            [],
            ['offen', '3b'],
            ['Ida Osterloh', '3b'],
            [],
            [],
            ['Jan Kruthoff', '3c'],
          ),
          /Mara|Testfeld|Ida|Osterloh|Jan|Kruthoff/,
        ],
        [
          t(['Name', 'Telefon', 'Klasse'], ['Mara Testfeld', '0431 987654', '3a'], [], ['Ida Osterloh', '3b']),
          /Mara|Testfeld|0431|Ida|Osterloh/,
        ],
        [
          t(['Name', 'Telefon', 'Wohnort'], ['Mara Testfeld', '0431 987654', 'Husum'], [], ['-', '-', 'Tönning']),
          /Mara|Testfeld|0431|Husum|Tönning/,
        ],
      ];
      for (const [klar, nie] of faelle) expect(hinaus(klar), klar).not.toMatch(nie);
    }
  });
  it('1 · Nachnamen, die wie eine Floskel anfangen, bleiben nach einer Leerzeile verdeckt (Bitter, Danker)', () => {
    const namen = 'Bitter,Bitterling,Danker,Dankert,Herzlich,Herzlicher,Mitter,Mittag,Achtunger,Hinweiser,Danke'.split(
      ',',
    );
    for (const s of [' – ', ' - ', ' / ', ' — ', ' · ', ' | ', '; ', '\t'])
      for (const n of namen)
        for (const klar of [
          `Name${s}Klasse\nMara Testfeld${s}3b\n\n${n}${s}3b`,
          `Klasse${s}Name\n3b${s}Mara Testfeld\n\n3b${s}${n}`,
          `Name${s}Telefon${s}Klasse\nMara Testfeld${s}0431 987654${s}3b\n\n${n}${s}-${s}3b`,
          // Zwei Wörter, und eine Zelle zu wenig: hier hilft nur die Wortgrenze.
          ...(/^(?:Danke|Herzlich)$/.test(n)
            ? []
            : [
                `Name${s}Klasse\nMara Testfeld${s}3b\n\n${n}, Mara${s}3b`,
                `Name${s}Telefon${s}Klasse\nMara Testfeld${s}0431 987654${s}3b\n\n${n}${s}3b`,
              ]),
        ])
          expect(hinaus(klar), klar).not.toMatch(new RegExp(`Mara|Testfeld|0431|${n}`));
    // Eine Floskel aus mehreren Wörtern bleibt lesbar.
    const satz = 'Vielen Dank – Ihr Team\nLiebe Grüße – bis Montag';
    expect(hinaus(`Name – Klasse\nMara Testfeld – 3b\n\n${satz}`)).toContain(satz);
  });
  it('1 · Orte in Tabellen: „kein“ am Ende der Zeile davor ist kein Artikel; klein geschriebene Namen', () => {
    expect(
      hinaus(
        'Wohnort · Name · Telefon\nKiel · Jorin Mooskamp · kein\nHusum · Tammo Sandmoor · 0171 2345678\nHusum · Mara Kruthoff · -',
      ),
    ).not.toMatch(/Kiel|Husum/);
    expect(hinaus('Name - Wohnort\nMara Testfeld - Kiel\n\nole von Beispiel - Am Markt')).not.toMatch(/Kiel|Am Markt/);
    // Eine einzelne Zeile dazwischen beendet die Tabelle nicht.
    for (const q of ['  ', ' – ', '; ', '\t', ' | '])
      expect(
        hinaus(`Name${q}Klasse\nMara Testfeld${q}3a\nStand im Mai\nIda Osterloh${q}3b\nJan Kruthoff${q}3b`),
      ).not.toMatch(/Mara|Testfeld|Ida|Osterloh|Jan|Kruthoff/);
  });
  it('1 · Zufallsreihe: in Tabellen mit Leerzeilen bleibt kein Name und keine Nummer lesbar', () => {
    let x = Number(process.env.SAAT || 7);
    const z = (n: number) => {
        x = (x + 0x6d2b79f5) | 0;
        let t = Math.imul(x ^ (x >>> 15), 1 | x);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) % n;
      },
      aus = <T>(l: T[]): T => l[z(l.length)];
    const vor = ['Mara', 'Jorin', 'Ida', 'Tammo', 'Wiebke', 'Levke'],
      nach = ['Testfeld', 'Osterloh', 'Sandmoor', 'Kruthoff', 'Mooskamp', 'Beispielmann'];
    const spalten: Array<[string, () => string]> = [
      ['Telefon', () => aus(['0431 987654', '0171 2345678', 'kein', '-', ''])],
      ['Klasse', () => aus(['3a', '4b', '-'])],
      ['Beitrag', () => aus(['12,00', '15,50 €'])],
      ['Wohnort', () => aus(['Musterhausen', 'Beispielhausen', '-'])],
      ['Status', () => aus(['bezahlt', 'offen'])],
    ];
    const lesbar: string[] = [];
    for (let k = 0; k < Number(process.env.ZAHL || 600); k++) {
      const s = aus([' – ', ' - ', ' / ', ' — ', ' · ', ' | ', '; ']),
        dabei = [spalten[z(5)], spalten[z(5)]].filter((q, n, l) => l.indexOf(q) === n).slice(0, 1 + z(2)),
        ort = z(dabei.length + 1),
        reihe = (name: string, rest: string[]) => [...rest.slice(0, ort), name, ...rest.slice(ort)].join(s);
      const zeilen = [
        reihe(
          aus(['Name', 'Mitglied', 'Schüler']),
          dabei.map((q) => q[0]),
        ),
      ];
      for (let n = 2 + z(5); n; n--) {
        if (z(3) === 0) zeilen.push('');
        if (z(8) === 0)
          zeilen.push(
            reihe(
              'offen',
              dabei.map((q) => q[1]()),
            ),
          );
        zeilen.push(
          reihe(
            z(4) ? `${aus(vor)} ${aus(nach)}` : aus(nach),
            dabei.map((q) => q[1]()),
          ),
        );
      }
      // Leere Zellen am Ende: mit und ohne Leerzeichen dahinter, je nachdem, woher der Text kommt.
      const klar = zeilen.map((q) => (z(2) ? q : q.trimEnd())).join('\n'),
        r = hinaus(klar);
      if (new RegExp([...vor, ...nach, '0431', '0171'].join('|')).test(r)) lesbar.push(klar + '\n→\n' + r);
    }
    expect(lesbar.slice(0, 2), `${lesbar.length} mit Lesbarem`).toEqual([]);
  }, 120000);
  it('1 · ein Satz mit „ – “ oder „ / “ nach der Tabelle bleibt lesbar, wenn nichts darin wie ein Name aussieht', () => {
    for (const s of [' – ', ' / ']) {
      const kopf = ['Name', 'Telefon', 'Wohnort'].join(s),
        satz = `Bitte beachten${s}Vielen Dank${s}Alles Gute\nWir feiern im Mai${s}mit viel Kuchen${s}am Samstag`;
      const r = hinaus(`${kopf}\n${['Mara Testfeld', '0171 2345678', 'Husum'].join(s)}\n\n${satz}`);
      expect(r).toContain(satz);
      expect(r).not.toMatch(/Mara|Testfeld|0171|Husum/);
      // Eine Lücke mitten in der Liste, und eine Leerzeile hinter jeder Zeile.
      for (const luecke of [
        [kopf, ['Mara Testfeld', '0171 2345678', 'Husum'].join(s), '', ['Ole Sandmoor', '0431 987654', 'Kiel'].join(s)],
        [kopf, '', ['Mara Testfeld', '-', 'Husum'].join(s), '', ['Ole Sandmoor', '-', 'Kiel'].join(s)],
      ])
        expect(hinaus(luecke.join('\n')), luecke.join('\n')).not.toMatch(/Mara|Testfeld|Sandmoor|Husum|Kiel/);
    }
  });
  it('2 · ein Ort gilt nur genau so geschrieben und nicht hinter einem Artikel', () => {
    const r = hinaus(
      'Name: Mara Testfeld\nWohnort: Essen\n\nDas Essen beginnt um 12 Uhr. Wir essen gemeinsam. Nach dem Essen fährt sie nach Essen zurück.',
    );
    expect(r).toContain(
      'Das Essen beginnt um 12 Uhr. Wir essen gemeinsam. Nach dem Essen fährt sie nach ⟦ORT-1⟧ zurück.',
    );
    const m = hinaus(
      'Name: Mara Testfeld\nAnschrift: Am Markt\n\nDer Markt öffnet um acht. Der Stand Am Markt bleibt.',
    );
    expect(m).toContain('Der Markt öffnet um acht.');
    expect(m).toContain('Anschrift: ⟦ORT-1⟧');
    expect(m).not.toContain('Am Markt');
    // Hinter „Anschrift“ kann zuerst der Name stehen: er bleibt ein Name, auch allein.
    expect(hinaus('Anschrift: Mara Testfeld, Husum\nFrau Testfeld kommt.')).not.toMatch(/Mara|Testfeld/);
    // Heißt jemand wie der Ort, gilt der Name.
    expect(hinaus('Name: Ida Halle\nWohnort: Halle\nDie Halle zahlt.')).not.toMatch(/Halle/);
  });
  it('2 · auch über zwei Texte: der Ort bleibt verdeckt, „das Essen“ lesbar', () => {
    const t = tor(),
      a = t.verdecken('Name: Mara Testfeld, Wohnort: Essen', {}),
      b = t.verdecken('Sie zieht aus Essen weg. Das Essen war gut.', a.map);
    expect(b.leck ?? null).toBeNull();
    expect(b.text).toBe('Sie zieht aus ⟦ORT-1⟧ weg. Das Essen war gut.');
    expect(t.zurueck(b.text, b.map).text).toBe('Sie zieht aus Essen weg. Das Essen war gut.');
  });
  it('3 · „Koch vom Verein“, „von Tisch 5“: kein Name; „von der Heide“ schon', () => {
    expect(hinaus('Frau Koch vom Verein bringt Suppe.')).toBe('Frau ⟦NAME-1⟧ vom Verein bringt Suppe.');
    expect(hinaus('Mara zu Protokoll: gut. Mara von Tisch 5 zahlt.', ['Mara'])).toMatch(
      /^⟦ICH-1⟧ zu Protokoll: gut\. ⟦ICH-1⟧ von Tisch 5 zahlt\.$/,
    );
    expect(hinaus('Mara von der Heide kommt.', ['Mara'])).not.toMatch(/Heide|Mara/);
    expect(hinaus('Mara von Kruthoff kommt.', ['Mara'])).not.toMatch(/Kruthoff|Mara/);
  });
  it('4 · Tempo: Zahlen in einem Durchgang, lange Namensketten ohne Quadrat', () => {
    const zeilen = Array.from({ length: 600 }, (_, i) => `Mara Test${i % 26}feld;0431 ${100000 + i * 37}`);
    const werte = zeilen.map((z) => ({ wert: z.split(';')[1], art: 'TELEFON' })),
      text = zeilen.join('\n'),
      map: string[] = [];
    const ab = performance.now(),
      r = nummernEinsetzen(text, werte, (w) => `⟦m${map.push(w)}⟧`);
    expect(performance.now() - ab).toBeLessThan(1500);
    expect(map).toHaveLength(600);
    expect(r).not.toMatch(/0431/);
    // Der Tab, der eine Kette teilt, bleibt nirgends stehen.
    const kette = Array.from({ length: 200 }, (_, i) => ['Mara', 'Ole', 'Ida'][i % 3]).join(' ') + ' Ende.';
    expect(hinaus(`${kette} Frau Testfeld wohnt Lindenweg 12.`)).not.toMatch(/\t|Testfeld|Lindenweg/);
  });
});
