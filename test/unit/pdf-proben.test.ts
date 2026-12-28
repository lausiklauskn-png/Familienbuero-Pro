// Familienbüro Pro: Der Läufer der PDF-Proben (bin/pdf-proben.mjs) darf kein Rot durchlassen, und die CI muss ihn aufrufen.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROBEN, urteil } from '../../bin/pdf-proben.mjs';

const wurzel = resolve(__dirname, '../..');
const lies = (p: string) => readFileSync(resolve(wurzel, p), 'utf8');

describe('PDF-Proben in der CI', () => {
  it('grün nur mit Code 0, mindestens einem Grün und keinem Rot', () => {
    expect(urteil(0, '\n12 grün, 0 rot').ok).toBe(true);
    expect(urteil(0, '44 grün, 0 rot, 6 bekannte Grenze').ok).toBe(true);
    // Rot nur im Text (Code 0), nichts geprüft, abgebrochen, mit Code 1, abgeschossen
    for (const [code, text] of [
      [0, '11 grün, 1 rot'],
      [0, '0 grün, 0 rot'],
      [0, 'Ende'],
      [1, '12 grün, 0 rot'],
      [null, '12 grün, 0 rot'],
    ] as Array<[number | null, string]>)
      expect(urteil(code, text).ok, `${code} ${text}`).toBe(false);
  });

  it('die CI baut wie veröffentlicht und lässt alle laufen', () => {
    const ci = lies('.github/workflows/ci.yml');
    expect(ci).toMatch(
      /pnpm run build && node bin\/einfacher-server\.mjs dist\n[\s\S]*run: node bin\/pdf-proben\.mjs\n/,
    );
    expect(PROBEN).toEqual([
      'pdf-rein',
      'wfpdf-datenverlust',
      'wpp-dokument',
      'wfpdf',
      'wfpdf-suche',
      'wfpdf-bedeutung',
      'wfpdf-ausfuellbar',
      'ki-maske',
      'recht',
    ]);
    for (const n of PROBEN) expect(existsSync(resolve(wurzel, `test/probe/${n}-probe.mjs`)), n).toBe(true);
  });

  it('jede Browser-Probe endet bei Rot mit Fehlercode', () => {
    for (const n of readdirSync(resolve(wurzel, 'test/probe')).filter((x) => x.endsWith('-probe.mjs')))
      expect(lies(`test/probe/${n}`), n).toMatch(/process\.exit(?:\(|Code = )rot \? 1 : 0\)?;/);
  });
});
