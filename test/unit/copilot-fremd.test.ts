// Familienbüro Pro: Angaben in russischen und englischen Texten gehen verdeckt hinaus (für 0.1.19). Echte Maske, echter Baustein aus
// Workflow PDF Pro. Alle Namen, Anschriften und Nummern sind erfunden.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { MaskeTeile } from '../../lib/copilot/bruecke';
import * as fremd from '../../lib/copilot/fremd';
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

const BRIEFE: Record<string, { text: string; geheim: string[]; bleibt: string[] }> = {
  russisch: {
    text: [
      'Соколова Мария Ивановна',
      'ул. Садовая, д. 14, кв. 7',
      '190000 Санкт-Петербург',
      '',
      'Уважаемая Мария Ивановна!',
      'Просим вас оплатить счёт до конца месяца.',
      'Дата рождения: 03.04.1980',
      'Паспорт: 4012 345678',
      'Телефон: 8 912 345-67-89',
      'ИНН 781234567890',
      'С уважением, Петров Алексей',
    ].join('\n'),
    geheim: [
      'Соколова',
      'Мария Ивановна',
      'Садовая',
      '03.04.1980',
      '4012 345678',
      '345-67-89',
      '781234567890',
      'Петров',
    ],
    bleibt: ['оплатить счёт до конца месяца'],
  },
  englisch: {
    text: [
      'Olivia Sampleton',
      '221 Example Street',
      'Leeds LS1 4AB',
      '',
      'Dear Ms Sampleton,',
      'please pay the invoice by the end of the month.',
      'Date of birth: April 3, 1980',
      'Phone: +44 113 496 0123',
      'Kind regards,',
      'Henry Whitcombe',
    ].join('\n'),
    geheim: ['Olivia', 'Sampleton', '221 Example Street', 'April 3, 1980', '496 0123', 'Whitcombe'],
    bleibt: ['please pay the invoice by the end of the month'],
  },
};
const verdeckt = (text: string) => {
  const r = echt.tor(echt.profil.maske(null), []).verdecken(text, {});
  expect(r.leck ?? null).toBeNull();
  return r;
};

describe('Fremdsprachige Briefe', () => {
  it.each(Object.entries(BRIEFE))('%s: keine Angabe bleibt lesbar, der übrige Text schon', (_, b) => {
    const r = verdeckt(b.text);
    expect(b.geheim.filter((g) => r.text.includes(g))).toEqual([]);
    for (const x of b.bleibt) expect(r.text).toContain(x);
    // Zurückgeführt steht alles wieder so da wie im Brief.
    expect(Object.entries(r.map).reduce((t, [token, wert]) => t.split(token).join(wert), r.text)).toBe(b.text);
  });
  it('Gegenprobe: ohne den Baustein bleiben in beiden Briefen Angaben lesbar', () => {
    const aus = vi.spyOn(fremd, 'fremdeAngaben').mockReturnValue([]);
    try {
      for (const b of Object.values(BRIEFE)) {
        const r = verdeckt(b.text);
        expect(b.geheim.filter((g) => r.text.includes(g)).length).toBeGreaterThan(2);
      }
    } finally {
      aus.mockRestore();
    }
  });
  it('eine eigene Angabe aus dem Profil wird auch gebeugt verdeckt', async () => {
    const profil = echt.profil.anlegen(await echt.profil.neu(), 'ich', 'Мария Соколова', []);
    const r = echt.tor(echt.profil.maske(profil), []).verdecken('Передайте письмо Марии Соколовой до пятницы.', {});
    expect(r.text).not.toMatch(/Соколовой/);
  });
  it('ein deutscher Brief wird davon nicht zusätzlich verdeckt', () => {
    const text = 'Der Termin im Rathaus gilt weiter. Bitte bringen Sie den Ausweis und die Unterlagen mit.';
    expect(verdeckt(text).text).toBe(text);
  });
});
