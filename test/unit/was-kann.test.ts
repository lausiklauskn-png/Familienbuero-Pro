// Familienbüro Pro: Seite „Was kann das Familienbüro?“ und das Wackel-Knöpfchen der Startseite (Klaus 01.12.2026).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const lies = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

describe('Was kann das Familienbüro?', () => {
  const seite = lies('familienbuero/was-kann.html');

  it('ist von der Startseite aus über das Wackel-Knöpfchen erreichbar und kommt in den Bau', () => {
    const start = lies('familienbuero/start.html');
    expect(start).toContain('id="was-kann" href="./was-kann.html"');
    expect(start).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.was-kann\s*{\s*animation: none/);
    expect(lies('bin/build.sh')).toContain('cp "familienbuero/was-kann.html" "$DIST_DIR/was-kann.html"');
  });

  it('läuft ohne Netz: keine Schriften, Skripte oder Bilder von fremden Adressen', () => {
    expect(seite).not.toMatch(/(src|href)=["']https?:/);
    expect(seite).not.toContain('fonts.googleapis.com');
  });

  it('hat die drei Kästchen und die vier Äste', () => {
    for (const t of ['Ohne KI', 'KI mit Maske', 'KI offen']) expect(seite).toContain(`>${t}</h3>`);
    for (const t of [
      '1 · Ohne KI',
      '2 · Mit KI, durch die Maske',
      '3 · Mit KI, offen',
      '4 · Zusammen mit anderen Apps',
    ])
      expect(seite).toContain(t);
    expect(seite).toContain('Wo sie läuft');
  });

  it('nennt als nächste Fassung genau die eingetragene nächste Fassung', () => {
    const fassung = (JSON.parse(lies('familienbuero/fassung.json')) as { fassung: string }).fassung;
    const genannt = new Set([...seite.matchAll(/ab (\d+\.\d+\.\d+)/g)].map((m) => m[1]));
    expect([...genannt]).toEqual([fassung]);
  });
});
