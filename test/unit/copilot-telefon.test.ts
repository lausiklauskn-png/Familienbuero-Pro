// Familienbüro Pro: Telefonnummern ohne „Tel.“ davor gehen nie lesbar an die KI (Fund HS-WPP, 22.12.2026). Alle Nummern sind erfunden.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { claudeTor } from '../../familienbuero/maske/lib/claude-tor.ts';
import type { Pseudonymisierer } from '../../familienbuero/maske/lib/ki-auftrag.ts';
import type { MaskeProfil } from '../../familienbuero/maske/lib/maske.ts';
import { telefoneFinden } from '../../lib/copilot/telefon';
import { dichtesTor } from '../../lib/copilot/tor-dicht';
import type { Tor } from '../../lib/kikern/lauf';

const LEER = { personen: [], stellen: [], feste: [], nieVerdecken: [] } as unknown as MaskeProfil;
let p: Pseudonymisierer, tor: Tor;
beforeAll(() => {
  const f: Record<string, unknown> = {};
  new Function('window', 'self', 'globalThis', readFileSync('familienbuero/maske/native/25_pseudonym.js', 'utf8'))(
    f,
    f,
    f,
  );
  p = f.SbkimPseudonym as Pseudonymisierer;
  tor = dichtesTor(p, LEER, []);
});
const GENANNT = ['+49 (0) 4321 987654', '(04321) 987654', '0049 (0) 171 2345678'];
const FORMEN = [
  ...GENANNT,
  '+49 (0)171 2345678',
  '(0171) 2345678',
  '04321/987654',
  '04321 / 98 76 54',
  '04321 98 76 54',
  '04321-987654',
  '04321 – 987654',
  '0171 2345678',
  '0171/2345678',
  '+49 171 2345678',
  '+491712345678',
  '01712345678',
  '+49 4321 98 76-0',
  '(04321) 98 76-12',
  '0 43 21 / 98 76 54',
  '040 123456',
  '+41 44 123 45 67',
  '+43 (0)1 1234567',
  '(030) 1234 5678',
  '030.12345678',
  '043 21-9 87 65',
  '+49(4321)987654',
  '(+49) 171 2345678',
  '(04321)\u00a0987654',
  '+49 (0) 4321 \u2011 987654',
  '(0 43 21) 98 76 54',
];
const UMGEBUNG: Array<[string, string]> = [
  ['', ''],
  ['Bitte ', ' notieren.'],
  ['Erreichbar unter ', '.'],
  ['Frau Mara Testfeld, ', ', ab 12.03.2027'],
  ['Rückruf ', ' 12.03.2027 um 10 Uhr'],
  ['(', ')'],
  ['Büro ', ' 0172 3456789'],
  // Eine Zahl oder ein Kürzel direkt davor (Durchsicht 22.12.2026: schaltete die Erkennung ab)
  ['Lindenweg 12 ', ''],
  ['Zimmer 5 ', ' anrufen'],
  ['am 12.03.2027 ', ''],
  ['um 10:30 ', ' anrufen'],
  ['Fon.', ''],
  ['Nr.', ' bitte'],
  ['Name\tNummer\nMara Testfeld\t', '\n'],
];
const lesbar = (form: string, verdeckt: string) => {
  const e = verdeckt.replace(/⟦[^⟧]*⟧/g, ' ');
  return [form, ...(form.match(/\d+/g) || [])].filter((x) => x.length > 2 && e.includes(x));
};

describe('Telefonnummern ohne Stichwort', () => {
  it('in keiner Form und Umgebung lesbar, und der Rückweg ist zeichengenau', () => {
    const offen: string[] = [];
    for (const f of FORMEN)
      for (const [v, h] of UMGEBUNG) {
        const klar = v + f + h,
          r = (tor = dichtesTor(p, LEER, [])).verdecken(klar, {});
        if (r.leck || lesbar(f, r.text).length || (h.includes('0172') && /0172|345/.test(r.text)))
          offen.push(`${JSON.stringify(klar)} → ${JSON.stringify(r.text)}`);
        expect(tor.zurueck(r.text, r.map).text).toBe(klar);
      }
    expect(offen).toEqual([]);
  });
  it('Gegenprobe: die Maske allein lässt die genannten Formen lesbar', () => {
    for (const f of GENANNT)
      expect(lesbar(f, claudeTor(p, LEER, []).verdecken(`Bitte ${f} notieren.`, {}).text), f).not.toEqual([]);
  });
  it('direkt hinter Komma, Strich, Datum oder Nummer, auch am Satzende (Fund HS5, 23.12.2026)', () => {
    const vor = [
      'Anna, ',
      'Bitte melden,',
      '- ',
      '-',
      '–',
      '/',
      'Handy-',
      'Handy',
      'am 03.01.2027 ',
      'am 03.01.2027,',
      '03.01.2027-',
      'Nr. 4711 ',
      'Nr. 4711,',
      'Nr. 4711/',
      '4711-',
      '...',
    ];
    const nach = ['', '.', '. Danke.', '.\n', ', danke', '- danke', '!', '. 12 Euro', '. 03.01.2027', '-', '/'];
    const offen: string[] = [];
    for (const f of ['0171 9876543', '0431 2345678', '04321 987654', '04321-98765-012', ...FORMEN])
      for (const v of vor)
        for (const h of nach) {
          const klar = v + f + h,
            r = (tor = dichtesTor(p, LEER, [])).verdecken(klar, {});
          if (r.leck || lesbar(f, r.text).length) offen.push(`${JSON.stringify(klar)} → ${JSON.stringify(r.text)}`);
          expect(tor.zurueck(r.text, r.map).text).toBe(klar);
        }
    expect(offen).toEqual([]);
  });
  it('Gegenprobe: die Maske allein lässt sie dort lesbar', () => {
    for (const [klar, f] of [
      ['Anna, 0171 9876543. Danke.', '0171 9876543'],
      ['- 04321 987654.', '04321 987654'],
      ['am 03.01.2027 0171 9876543.', '0171 9876543'],
      ['Bitte melden,0431 2345678.', '0431 2345678'],
    ])
      expect(lesbar(f, claudeTor(p, LEER, []).verdecken(klar, {}).text), klar).not.toEqual([]);
  });
  it('Datum, Betrag, Kundennummer und Zählung bleiben Zeichen für Zeichen lesbar', () => {
    for (const t of [
      'Frist 12.03.2027 und 01.02.2026.',
      'am 01.02.2026 – 03.04.2026',
      'Vorgang 2026/12345',
      'Kunde 0123456789',
      'Seite (3) 12345',
      'Im Jahr (2026) kamen 12 Stück',
      'Stand 0,45 von 1234567',
      'Uhrzeit 08:30 bis 09:45',
      'Punkte 0 10 20 30 40 50',
      'Maße 0.75 x 1234.50',
      'Frist 01-12-2026.',
      'Zeitraum 01/2026 02/2026',
      'Monate 01/2026 02/2026 03/2026',
      'Werte 5 0 10 20 30 40 50',
      'Version 3.0.12345678',
      'Betrag 1.012.345,00',
    ])
      expect(dichtesTor(p, LEER, []).verdecken(t, {}).text, t).toBe(t);
  });
  // Die gepinnte Maske hält „000 000“ selbst für eine Nummer (kommt richtig zurück); diese Erkennung lässt Beträge in Ruhe.
  it('Beträge mit Tausendergruppen sind hier keine Nummer', () => {
    for (const t of [
      '12 000 000 Euro',
      '10 005 000 000 Euro',
      '7 000 000',
      '10,005 000 000',
      '1.012.345.678',
      'RE-2027-01234',
    ])
      expect(telefoneFinden(t), t).toEqual([]);
  });
  it('lange Zahlenreihen halten nichts auf', () => {
    for (const t of [
      '0'.repeat(60000),
      '0 '.repeat(30000),
      '(0'.repeat(20000),
      '04321 987654 '.repeat(4000),
      '+4'.repeat(20000),
    ]) {
      const ab = performance.now();
      telefoneFinden(t);
      expect(performance.now() - ab, t.slice(0, 20)).toBeLessThan(1000);
    }
  });
});

describe('Sehr lange Angaben und Listen', () => {
  const mit = (werte: string[]) =>
    dichtesTor(p, { ...LEER, feste: [{ token: '⟦ICH-1⟧', werte }] } as unknown as MaskeProfil, []);
  const NACH = ['Distel', 'Möwen', 'Sand', 'Heide', 'Birken', 'Lerchen', 'Rohr', 'Wiesen', 'Moor', 'Erlen'];
  const ENDE = ['kamp', 'schreck', 'moor', 'mann', 'brink', 'feldt', 'weber', 'stein', 'horst', 'loh'];
  const VOR = ['Mara', 'Jorin', 'Ole', 'Wiebke', 'Tammo', 'Levke', 'Fenja', 'Hauke', 'Birte', 'Enno'];
  const leute = Array.from(
    { length: 1000 },
    (_, i) => `${VOR[i % 10]} ${NACH[((i / 10) | 0) % 10]}${ENDE[(i / 100) | 0]}`,
  );

  it('eine Angabe mit vielen tausend Zeichen verdeckt, statt zu scheitern', () => {
    for (const lang of [
      leute.join('\n'),
      `Notiz: ${leute.join(', ')}`,
      'Mara Testfeld '.repeat(1200),
      `Kennwort${'Geheim'.repeat(3000)}`,
    ]) {
      const t = mit(['Mara Testfeld', lang]);
      const klar = `Bitte an Mara Testfeld und an ${lang.slice(0, 200)} schicken.`,
        r = t.verdecken(klar, {});
      expect(r.leck, lang.slice(0, 20)).toBeNull();
      expect(r.text).not.toMatch(/Testfeld/);
      expect(t.zurueck(r.text, r.map).text).toBe(klar);
    }
    const r = mit(['Mara Testfeld', leute.join('\n')]).verdecken(`Heute: ${leute.slice(300, 320).join(' und ')}.`, {});
    for (const n of leute.slice(300, 320)) for (const w of n.split(' ')) expect(r.text).not.toContain(w);
  });

  it('kurze Teile einer sehr langen Angabe bleiben verdeckt', () => {
    const t = mit(['Mara Testfeld', `${leute.slice(0, 40).join(', ')}, Bo, Li, A7, 77, Jo, ${leute[41]}`]),
      klar = 'Heute kommen Bo und Li, Raum A7, Platz 77, dazu Jo.',
      r = t.verdecken(klar, {});
    expect(r.leck).toBeNull();
    expect(r.text).not.toMatch(/\b(?:Bo|Li|Jo|A7|77)\b/);
    expect(t.zurueck(r.text, r.map).text).toBe(klar);
  });

  it('tausend bekannte Namen im selben Text: alle verdeckt, zeichengenau zurück, und die Zeit wächst nicht ins Uferlose', () => {
    const lauf = (n: number) => {
      const namen = leute.slice(0, n),
        t = dichtesTor(p, { ...LEER, personen: namen } as unknown as MaskeProfil, []),
        klar = namen.join(' kommt.\n'),
        ab = performance.now(),
        r = t.verdecken(klar, {});
      return { t, klar, r, zeit: performance.now() - ab };
    };
    // Gemessen wird das Wachstum auf demselben Rechner, nicht Sekunden: auf dem ausgelasteten CI-Rechner dauerte derselbe Lauf 7 s statt 1 s.
    // Vierfache Menge: quadratisch 16, kubisch 64. Kleine und große Läufe abwechselnd und aufsummiert, damit eine Störung beide trifft
    // (gemessen 15,1 bis 16,2, auch unter dreifacher Überlast); einzelne kleine Läufe von 20 ms streuten bis 51.
    lauf(250);
    lauf(1000);
    let klein = 0,
      gross = 0;
    for (let runde = 0; runde < 5; runde++) {
      for (let i = 0; i < 8; i++) klein += lauf(250).zeit / 8;
      gross += lauf(1000).zeit;
    }
    expect(gross / klein).toBeLessThan(32);
    const { t, klar, r } = lauf(1000);
    expect(r.leck).toBeNull();
    expect(leute.filter((n) => r.text.includes(n.split(' ')[1]))).toEqual([]);
    expect(t.zurueck(r.text, r.map).text).toBe(klar);
  }, 60_000);
});
