/**
 * 20. Familienbüro Pro: in einem schmalen Textrahmen mit der Maus markieren (Klaus 22.12.2026, gescannten Text korrigieren).
 * Der Kern nimmt 10 Bildpunkte beiderseits jeder Kante eines Textrahmens als Griff zum Verschieben und Ziehen. Ein
 * importierter PDF-Text besteht aus Rahmen von einer Zeile Höhe (rund 20 Bildpunkte): die ganze Zeile war Griff.
 * Doppelklick markierte kein Wort, und wer über den Text zog, verschob die Zeile. Jetzt ist der Griff höchstens ein
 * Fünftel so breit, wie der Rahmen hoch (oder schmal) ist; an der Kante lässt sich der Rahmen weiter fassen, hohe Rahmen
 * bleiben, wie sie waren.
 */
interface Kasten {
  X: number;
  Y: number;
  R: number;
  B: number;
}
type Pruefung = (x: number, y: number, griff: number, kasten: Kasten) => number;

export function installSchmaleRahmenGuard(win: Window): boolean {
  const w = win as unknown as {
    editor?: { WordControl?: { m_oDrawingDocument?: { checkCursorOnTrackRect?: Pruefung; __fbSchmal?: boolean } } };
  };
  const d = w.editor?.WordControl?.m_oDrawingDocument;
  if (!d || typeof d.checkCursorOnTrackRect !== 'function') return false;
  if (!d.__fbSchmal) {
    const original = d.checkCursorOnTrackRect;
    d.checkCursorOnTrackRect = function (x, y, griff, kasten) {
      const seite = Math.min(kasten.B - kasten.Y, kasten.R - kasten.X);
      return original.call(this, x, y, Math.min(griff, Math.max(0, seite) / 5), kasten);
    };
    d.__fbSchmal = true;
  }
  return true;
}
