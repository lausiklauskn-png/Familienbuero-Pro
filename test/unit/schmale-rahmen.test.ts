import { describe, expect, it, vi } from 'vitest';
import { installSchmaleRahmenGuard } from '../../lib/onlyoffice/guards/schmale-rahmen';

/** Wie im Kern: Kante getroffen (0) oder innen (-1). */
const kern = (x: number, y: number, d: number, k: { X: number; Y: number; R: number; B: number }): number =>
  Math.min(Math.abs(y - k.Y), Math.abs(y - k.B), Math.abs(x - k.X), Math.abs(x - k.R)) < d ? 0 : -1;
const fenster = (pruefen: unknown): Window =>
  ({ editor: { WordControl: { m_oDrawingDocument: { checkCursorOnTrackRect: pruefen } } } }) as unknown as Window;
const griff = (w: Window): typeof kern =>
  (w as unknown as { editor: { WordControl: { m_oDrawingDocument: { checkCursorOnTrackRect: typeof kern } } } }).editor
    .WordControl.m_oDrawingDocument.checkCursorOnTrackRect;

describe('Schmale Textrahmen', () => {
  const zeile = { X: 0, Y: 0, R: 150, B: 5 };
  it('lässt in einer Zeile markieren, ihre Kante bleibt Griff', () => {
    // Gegenprobe: ohne Schutz ist die Mitte der Zeile Griff (2,6 mm = 10 Bildpunkte).
    expect(kern(60, 2.5, 2.6, zeile)).toBe(0);
    const w = fenster(kern);
    expect(installSchmaleRahmenGuard(w)).toBe(true);
    expect(griff(w)(60, 2.5, 2.6, zeile)).toBe(-1);
    expect(griff(w)(60, 0.3, 2.6, zeile)).toBe(0);
  });

  it('ändert hohe Rahmen nicht und setzt sich nur einmal ein', () => {
    const p = vi.fn(kern);
    const w = fenster(p);
    installSchmaleRahmenGuard(w);
    const einmal = griff(w);
    installSchmaleRahmenGuard(w);
    expect(griff(w)).toBe(einmal);
    griff(w)(1, 1, 2.6, { X: 0, Y: 0, R: 100, B: 60 });
    expect(p).toHaveBeenLastCalledWith(1, 1, 2.6, expect.anything());
  });

  it('wartet, solange der Editor noch nicht da ist', () => {
    expect(installSchmaleRahmenGuard({} as Window)).toBe(false);
  });
});
