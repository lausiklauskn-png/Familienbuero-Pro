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
import { dichtesTor } from '../../lib/copilot/tor-dicht';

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
