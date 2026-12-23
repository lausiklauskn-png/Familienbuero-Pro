// Familienbüro Pro: Maske für „Mit KI übersetzen“ im PDF-Teil (Fund der Privaten Akte, 23.12.2026). Echte Maske, alles erfunden.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { MaskeTeile } from '../../lib/copilot/bruecke';
import { SPERRE, kiMaskeBauen, seitenZeilen, type Umgebung } from '../../lib/copilot/ki-maske';
import { maskeLaden } from '../../lib/copilot/maske-anschluss';

let echt: MaskeTeile;
beforeAll(async () => {
  const fenster: Record<string, unknown> = {};
  new Function(
    'window',
    'self',
    'globalThis',
    readFileSync(resolve(__dirname, '../../familienbuero/maske/native/25_pseudonym.js'), 'utf8'),
  )(fenster, fenster, fenster);
  echt = (await maskeLaden({ defaultView: { SbkimPseudonym: fenster.SbkimPseudonym } } as unknown as Document))!;
});
const bauen = (o: Partial<Umgebung> = {}) =>
  kiMaskeBauen({
    maske: async () => echt,
    profil: async () => null,
    dokText: async () => [],
    fragen: async () => false,
    ...o,
  });
const ABSAETZE = [
  'Sehr geehrte Frau Mara Testfeld,',
  'Ihr Konto DE89 3704 0044 0532 0130 00 gilt weiter.',
  'Mara Testfeld',
  'Der Termin bleibt bestehen.',
];
const GEHEIM = /Mara|Testfeld|3704|Lindenweg|4321/;

describe('Maske für „Mit KI übersetzen“', () => {
  it('verdeckt jeden Absatz einzeln, auch einen Namen, der allein steht, und führt zurück', async () => {
    const r = await bauen().verdecken(ABSAETZE, { zweck: 'seite', von: 'de', nach: 'ru' });
    expect(r.sperre).toBe('');
    expect(r.texte).toHaveLength(4);
    expect(r.texte.join('\n')).not.toMatch(GEHEIM);
    expect(r.texte[3]).toBe(ABSAETZE[3]);
    expect(await r.zurueck(r.texte)).toEqual(ABSAETZE);
  });
  it('kennt den Namen aus dem übrigen Dokument; Gegenprobe ohne das Dokument', async () => {
    const seite = ['Testfeld kommt am Montag.'];
    const dokText = async () => ['Sehr geehrte Frau Mara Testfeld,\nLindenweg 12'];
    const mit = await bauen({ dokText }).verdecken(seite, { dok: 'd1' });
    expect(mit.texte[0]).not.toMatch(GEHEIM);
    expect((await bauen().verdecken(seite, { dok: 'd1' })).texte[0]).toContain('Testfeld');
  });
  it('lernt das ganze Dokument einmal, nicht für jede Seite; ein geänderter Text wird neu gelernt', async () => {
    let gelernt = 0,
      dok = ['Sehr geehrte Frau Mara Testfeld,\nLindenweg 12\n' + 'Der Termin bleibt bestehen.\n'.repeat(40)];
    const zaehlt: MaskeTeile = {
      ...echt,
      tor: (...a) => {
        const t = echt.tor(...a);
        return { ...t, verdecken: (x, m) => (x.length > 1000 && gelernt++, t.verdecken(x, m)) };
      },
    };
    const k = bauen({ maske: async () => zaehlt, dokText: async () => dok });
    for (let i = 0; i < 5; i++)
      expect((await k.verdecken([`Seite ${i}: Testfeld kommt.`], { dok: 'd1' })).texte[0]).not.toMatch(GEHEIM);
    expect(gelernt).toBe(1);
    dok = [dok[0] + 'Herr Jorin Mooskamp'];
    expect((await k.verdecken(['Mooskamp kommt.'], { dok: 'd1' })).texte[0]).not.toContain('Mooskamp');
    expect(gelernt).toBe(2);
  });
  it('Einträge: was die Beschriftung als persönlich ausweist, geht ganz verdeckt hinaus', async () => {
    const texte = ['Testfeld', '4321', 'zwei Wochen'];
    const felder = [
      { label: 'Nachname', typ: 'text', teil: 'wert' },
      { label: 'Kundennummer', typ: 'text', teil: 'wert' },
      { label: 'Dauer', typ: 'text', teil: 'wert' },
    ];
    const r = await bauen().verdecken(texte, { zweck: 'eintraege', felder });
    expect(r.texte.join('\n')).not.toMatch(GEHEIM);
    expect(r.texte[2]).toBe('zwei Wochen');
    expect(await r.zurueck(r.texte)).toEqual(texte);
    // Die KI setzt gern einen Punkt oder Anführungszeichen dazu; ein Satz um den Eintrag herum bleibt gesperrt.
    expect(await r.zurueck([`${r.texte[0]}.`, `„${r.texte[1]}“`, 'two weeks'])).toEqual([
      'Testfeld',
      '4321',
      'two weeks',
    ]);
    await expect(r.zurueck([`Das ist ${r.texte[0]}`, '', ''])).rejects.toThrow('unbekannte Platzhalter');
    // Ohne die Angabe, was ein Text ist, geht nichts hinaus.
    expect((await bauen().verdecken(texte, { zweck: 'eintraege' })).sperre).toBe(SPERRE.felder);
  });
  it('eigene Angaben aus dem Profil gelten auch hier', async () => {
    const p = echt.profil.anlegen(await echt.profil.neu(), 'ich', 'Erik Beispielmann', []);
    const r = await bauen({ profil: async () => p }).verdecken(['Beispielmann bringt es mit.']);
    expect(r.texte[0]).not.toContain('Beispielmann');
  });
  it('sperrt, wenn die Maske fehlt, scheitert oder etwas nicht verdecken kann; die Meldung verrät nichts', async () => {
    const wirft = vi.fn(() => {
      throw new Error('Mara Testfeld');
    });
    const leck = { verdecken: () => ({ text: 'Mara', map: {}, leck: 'Mara' }) };
    for (const [maske, satz] of [
      [null, SPERRE.maske],
      [{ ...echt, tor: wirft }, SPERRE.maske],
      [{ ...echt, tor: () => leck }, SPERRE.leck],
    ] as const) {
      const r = await bauen({ maske: async () => maske as unknown as MaskeTeile }).verdecken(ABSAETZE);
      expect(r).toMatchObject({ texte: [], sperre: satz });
      await expect(r.zurueck([])).rejects.toThrow(satz);
    }
  });
  it('fragt in einer Sprache ohne Regeln; ohne Ja geht nichts hinaus', async () => {
    const arabisch = ['السيدة فاطمة الزهراء تسكن في شارع النخيل رقم سبعة وتطلب موعدا جديدا'];
    expect((await bauen().verdecken(arabisch)).sperre).toBe(SPERRE.sprache);
    const fragen = vi.fn(async () => true);
    const m = bauen({ fragen });
    expect((await m.verdecken(arabisch, { dok: 'a' })).sperre).toBe('');
    await m.verdecken(arabisch, { dok: 'a' });
    expect(fragen).toHaveBeenCalledTimes(1);
  });
  it('unbekannte Platzhalter in der Antwort werden nicht übernommen', async () => {
    const r = await bauen().verdecken(ABSAETZE);
    await expect(r.zurueck(['⟦NAME-99⟧', '', '', ''])).rejects.toThrow('unbekannte Platzhalter');
  });
  it('liest die Wörter des PDF-Teils als Zeilen', () => {
    expect(
      seitenZeilen([
        [
          ['Frau', 10, 10, 5, 1.5],
          ['Testfeld', 16, 10, 9, 1.5],
          ['Lindenweg 12', 10, 13, 14, 1.5],
        ],
      ]),
    ).toEqual(['Frau Testfeld\nLindenweg 12']);
    expect(seitenZeilen(undefined)).toEqual([]);
  });
  it('im PDF-Teil steht die Maske vor dem Kern bereit und sperrt, wenn sie nicht lädt', () => {
    const bruecke = readFileSync(resolve(__dirname, '../../familienbuero/wfpdf/fb-wfpdf-bruecke.js'), 'utf8');
    expect(bruecke).toContain('W.WFP.kiMaske = {');
    expect(bruecke).toContain('W.WFP.kiMaskePflicht = true');
    // Die Brücke ist das erste Skript; fehlt sie, startet der PDF-Teil nicht.
    const index = readFileSync(resolve(__dirname, '../../familienbuero/workflow-pdf/index.html'), 'utf8');
    expect(index.indexOf('<script')).toBe(index.indexOf('<script src="../fb-wfpdf-bruecke.js'));
    expect(index).toMatch(/fb-wfpdf-bruecke\.js\?v=\d+" onerror="[^"]*window\.stop\(\)"/);
    const app = readFileSync(resolve(__dirname, '../../familienbuero/workflow-pdf/assets/app.js'), 'utf8');
    expect(app).toContain('WFP.kiMaske');
  });
});
