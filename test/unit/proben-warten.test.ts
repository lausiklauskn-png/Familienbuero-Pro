// Familienbüro Pro: `waitForFunction` mit einer async-Funktion wartet nicht (ein Promise gilt sofort als wahr; Funde Familienbüro 10.12.2026
// und Private Akte 22.12.2026). So eine Probe ist grün, ohne etwas geprüft zu haben. Statt dessen in einer Schleife mit `evaluate` warten.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const WURZEL = resolve(__dirname, '../..');

/** Zeilen, in denen `waitForFunction` eine Funktion bekommt, die ein Promise zurückgibt. */
export function wartetNicht(text: string): number[] {
  const zeilen: number[] = [];
  for (const m of text.matchAll(/waitForFunction\(/g)) {
    let i = m.index! + m[0].length;
    const ab = i;
    for (let tiefe = 1; tiefe && i < text.length; i++) tiefe += Number(text[i] === '(') - Number(text[i] === ')');
    const aufruf = text.slice(ab, i - 1);
    if (
      /^\s*async\b/.test(aufruf) ||
      /\bawait\b|\.then\(|\bPromise\b|getRegistrations\(|\bcaches\.|\bfetch\(|\bDB\.\w+\(/.test(aufruf)
    )
      zeilen.push(text.slice(0, m.index).split('\n').length);
  }
  return zeilen;
}

describe('Proben warten wirklich', () => {
  it('keine Probe übergibt waitForFunction eine async-Funktion', () => {
    const funde: string[] = [];
    let aufrufe = 0;
    for (const ordner of ['test/probe', 'test/e2e', 'handy', 'windows/pruefung'])
      for (const n of readdirSync(join(WURZEL, ordner), { recursive: true }) as string[]) {
        if (!/\.(?:mjs|cjs|js|ts)$/.test(n) || n.includes('node_modules')) continue;
        const text = readFileSync(join(WURZEL, ordner, n), 'utf8');
        aufrufe += text.split('waitForFunction(').length - 1;
        for (const z of wartetNicht(text)) funde.push(`${ordner}/${n}:${z}`);
      }
    expect(aufrufe).toBeGreaterThan(50);
    expect(funde).toEqual([]);
  });
  it('Gegenprobe: die Suche findet jede Form', () => {
    for (const x of [
      'await p.waitForFunction(async () => (await DB.get(1)).da);',
      'await p.waitForFunction(\n  async (id) => {\n    return id;\n  }, id)',
      'await p.waitForFunction(() => fetch("/x").then((r) => r.ok));',
      'await p.waitForFunction(() => navigator.serviceWorker.getRegistrations())',
    ])
      expect(wartetNicht(x), x).toEqual([1]);
    expect(wartetNicht('await p.waitForFunction(() => window.fertig);\nconst x = async () => 1;')).toEqual([]);
  });
});
