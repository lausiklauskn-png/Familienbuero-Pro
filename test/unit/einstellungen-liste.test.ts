import { beforeEach, describe, expect, it } from 'vitest';
import { abschnitt, listeAnbinden } from '../../lib/einstellungen-liste';
import { zustandVon } from '../../lib/arbeitsplatz/seite';
import type { Stand } from '../../lib/arbeitsplatz';

/** Familienbüro Pro: Einstellungen als eine Liste mit Zustand. */
const ort = (mehr = {}) => ({ anzeige: 'SD/Erfunden', erreichbar: true, aktiv: true, ...mehr });
const stand = (mehr: object): Stand =>
  ({
    art: 'android',
    arbeit: ort(),
    backup: ort(),
    altDateien: 0,
    gleicherDatentraeger: false,
    zuletzt: null,
    ...mehr,
  }) as unknown as Stand;

describe('Zustand „Arbeitsplatz und Backup“', () => {
  it('ist nur grün, wenn wirklich alles steht', () => {
    expect(zustandVon(stand({})).art).toBe('gut');
    // Gegenproben: jede einzelne Lücke nimmt das Grün weg.
    for (const luecke of [
      { arbeit: null },
      { arbeit: ort({ erreichbar: false }) },
      { arbeit: ort({ aktiv: false }) },
      { altDateien: 2 },
      { backup: null },
      { gleicherDatentraeger: true },
    ])
      expect(zustandVon(stand(luecke)).art, JSON.stringify(luecke)).toBe('offen');
    expect(zustandVon(stand({ backup: ort({ erreichbar: false }) })).art).toBe('neutral');
  });

  it('macht die freiwillige Wahl in der Web-App nicht zum roten Pflicht-Schritt', () => {
    expect(zustandVon(stand({ art: 'web', arbeit: null, backup: null })).art).toBe('neutral');
    expect(zustandVon(stand({ art: 'android', arbeit: null, backup: null })).art).toBe('offen');
  });
});

describe('Liste', () => {
  const offen = (): string[] =>
    [...document.querySelectorAll<HTMLElement>('.es-rumpf')].filter((e) => !e.hidden).map((e) => e.id);
  const klick = (s: string): void => document.querySelector<HTMLElement>(s)!.click();
  const zeichne = (el: HTMLElement): void => {
    const z = { text: 'x', art: 'neutral' as const };
    el.innerHTML = abschnitt('a', 'A', z, '<button id="info">i</button>', '1') + abschnitt('b', 'B', z, '', '2');
  };

  beforeEach(() => localStorage.clear());

  it('öffnet immer nur einen Abschnitt, merkt ihn und klappt beim zweiten Tipp zu', () => {
    const el = document.createElement('div');
    document.body.replaceChildren(el);
    listeAnbinden(el);
    zeichne(el);
    expect(offen()).toEqual([]);
    klick('[data-es="b"]');
    expect(offen()).toEqual(['es-b']);
    klick('#info');
    expect(offen()).toEqual(['es-a']);
    zeichne(el);
    expect(offen()).toEqual(['es-a']);
    klick('[data-es="a"]');
    expect(offen()).toEqual([]);
    zeichne(el);
    expect(offen()).toEqual([]);
  });

  it('schreibt Titel und Zustand als Text, nicht als HTML', () => {
    expect(abschnitt('a', '<b>', { text: '<i>', art: 'neutral' }, '', '')).toContain('&lt;b&gt;');
  });
});
