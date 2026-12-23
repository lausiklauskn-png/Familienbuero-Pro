// Familienbüro Pro: Netz beim Nachzug der Masken-Regeln (Empfehlung HS-WPP, 23.12.2026). Dieselben Zufallstexte gehen einmal mit den alten
// Regeln (Stand 0.1.18, test/unit/alt/) und einmal mit den neuen durch das ganze Tor: Kein Wort darf neu lesbar sein. Alles erfunden.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { MaskeTeile } from '../../lib/copilot/bruecke';
import type { Tor } from '../../lib/kikern/lauf';

const VORBEREITEN = '../../familienbuero/wpp-maske/pro-copilot-vorbereiten.mjs';
const FREMD = '../../lib/copilot/fremd';
const NAME = 'Mara Müller-Lüdtke';

async function torMit(art: 'alt' | 'neu', profil: boolean, kaputt = false): Promise<Tor> {
  vi.resetModules();
  vi.doUnmock(VORBEREITEN);
  vi.doUnmock(FREMD);
  if (art === 'alt') {
    const pfad: string = './alt/pro-copilot-vorbereiten-1.0.32.mjs';
    const alt = await import(/* @vite-ignore */ pfad);
    vi.doMock(VORBEREITEN, () => ({ ...alt }));
    vi.doMock(FREMD, () => ({ fremdeAngaben: () => [] }));
  } else if (kaputt) {
    const neu = await vi.importActual<object>(VORBEREITEN);
    vi.doMock(VORBEREITEN, () => ({ ...neu, dateiNamen: (t: string) => t }));
  }
  const { maskeLaden } = await import('../../lib/copilot/maske-anschluss');
  const fenster: Record<string, unknown> = {};
  new Function(
    'window',
    'self',
    'globalThis',
    readFileSync(resolve(__dirname, '../../familienbuero/maske/native/25_pseudonym.js'), 'utf8'),
  )(fenster, fenster, fenster);
  const m = (await maskeLaden({
    defaultView: { SbkimPseudonym: fenster.SbkimPseudonym },
  } as unknown as Document)) as MaskeTeile;
  const p = profil ? m.profil.anlegen(await m.profil.neu(), 'ich', NAME, ['0171 2345678', '03.05.1980']) : null;
  return m.tor(m.profil.maske(p), []);
}

const STUECKE = [
  NAME,
  'Frau Müller-Lüdtke',
  'Herr Sandmoor',
  'Sehr geehrte Frau Testfeld,',
  'An Erik Beispielmann, Lindenweg 12',
  'Eheleute Jorin und Ida Mooskamp',
  'Name: Jorin Mooskamp',
  'Dr. Ida Sandmoor',
  'Brief_Frau_Mara_Testfeld.docx',
  'Brief-Herr-Sandmoor.pdf',
  'KuendigungMaraMüller.pdf',
  '0171 2345678',
  '0171/23 45 678',
  '(04321) 98 76 54',
  'Tel. 04321/987654',
  'DE89 3704 0044 0532 0130 00',
  'DE89370400440532013000',
  '03.05.1980',
  '3. Mai 1980',
  'geboren am 12.03.1975',
  'Lange Straße 7',
  'Karl-von-Ossietzky-Straße 5',
  'Am Alten Markt 7, 12345 Musterstadt',
  'mara.testfeld@example.org',
  'Versichertennummer A123456780',
  'Karte 4111 1111 1111 1111',
  'Kundennummer 4711-0815',
  'Steuer-ID 12 345 678 901',
  'Stadtwerke Beispielstadt GmbH',
  'Stellplatz 20,00 EUR',
  'Catering 12.10.2026',
  'die Miete beträgt 612,40 €',
  'Seite 3 von 7',
  'Frist bis 15.01.2027',
  'Name;Straße;Geburtsdatum\nIda Mooskamp;Kornmarkt 7;01.02.1990\n',
];
const TRENNER = [' ', ', ', '\n', '\n\n', ' – ', '; ', ' (', ') ', '\t', '\u00a0', '. '];
function texte(zahl: number): string[] {
  let x = 23;
  const z = (n: number) => (x = (x * 1103515245 + 12345) % 2147483648) % n;
  return Array.from({ length: zahl }, () => {
    let text = '';
    for (let k = 1 + z(8); k; k--) text += STUECKE[z(STUECKE.length)] + TRENNER[z(TRENNER.length)];
    return text;
  });
}
/** Was im verdeckten Text noch zu lesen ist: Wort oder Zahl → wie oft. */
function lesbar(text: string): Map<string, number> {
  const aus = new Map<string, number>();
  for (const w of text.replace(/⟦[^⟦⟧]*⟧/g, ' ').match(/[\p{L}\p{N}]+/gu) ?? []) aus.set(w, (aus.get(w) ?? 0) + 1);
  return aus;
}
/** Sachwörter in den Dateinamen oben, die stehen bleiben dürfen, wenn der Name daneben verdeckt ist. */
const SACHWORT = new Set(['Kuendigung', 'Brief']);
/** Texte, in denen `neu` etwas zeigt, das `alt` verdeckt hat. */
function neuLesbar(alt: Tor, neu: Tor, l: string[]): string[] {
  const aus: string[] = [];
  for (const t of l) {
    const a = alt.verdecken(t, {}),
      n = neu.verdecken(t, {});
    // Hält eine Seite den Text ganz zurück, geht dort nichts hinaus.
    if (n.leck) continue;
    const vorher = lesbar(a.leck ? '' : a.text);
    const mehr = [...lesbar(n.text)].filter(([w, k]) => !SACHWORT.has(w) && k > (vorher.get(w) ?? 0)).map(([w]) => w);
    if (mehr.length) aus.push(`${mehr.join(' ')} ← ${JSON.stringify(t)} → ${JSON.stringify(n.text)}`);
  }
  return aus;
}

describe('Neue Masken-Regeln gegen die alten', () => {
  const tore: Record<string, Tor> = {};
  beforeAll(async () => {
    for (const p of [true, false]) {
      tore[`alt ${p}`] = await torMit('alt', p);
      tore[`neu ${p}`] = await torMit('neu', p);
    }
    tore.kaputt = await torMit('neu', false, true);
  }, 60000);
  afterAll(() => vi.resetModules());
  it('die alten Regeln sind genau die der Fassung 0.1.18', () => {
    const b = readFileSync(resolve(__dirname, 'alt/pro-copilot-vorbereiten-1.0.32.mjs'));
    expect(createHash('sha256').update(b).digest('hex')).toBe(
      'dfd06277a57ceef25d19a970ccf2d1954ef46d577bed9786c869e663d685fbb0',
    );
  });
  it.each([true, false])(
    'nichts ist neu lesbar (Profil: %s)',
    (p) => {
      expect(neuLesbar(tore[`alt ${p}`], tore[`neu ${p}`], texte(6000)).slice(0, 5)).toEqual([]);
    },
    120000,
  );
  it('Gegenprobe: fehlt den neuen Regeln eine, fällt es auf', () => {
    expect(neuLesbar(tore['alt false'], tore.kaputt, texte(300)).length).toBeGreaterThan(3);
  }, 60000);
});
