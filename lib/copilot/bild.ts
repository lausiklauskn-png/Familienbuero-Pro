// Familienbüro Pro: Co-Pilot · ein Bild für die Frage vorbereiten (Klaus 01.12.2026, F6 – wie in der Familienakte,
// dort `bildVorbereiten` in app/claude-chat.tsx): verkleinert auf höchstens 1568 px an der längsten Seite, auf weißem Grund
// neu gezeichnet und als JPEG gespeichert. Damit sind Aufnahmeort, Gerät und alles Übrige aus der Datei weg.
// Die Maske kann in einem Bild nichts verdecken: es geht unverdeckt hinaus, das Fenster sagt es vorher.
import { bildGueltig, type Bild } from '../kikern/lauf';

export const BILD_SEITE_MAX = 1568,
  BILD_GUETE = 0.85;
/** Was als Bild angenommen wird. Alles andere (auch SVG) nicht: es ließe sich nicht sicher neu zeichnen. */
export const BILD_ARTEN = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'];

/** Das Maß nach dem Verkleinern; kleiner als 1568 px bleibt, wie es ist. */
export function bildMass(breite: number, hoehe: number): { breite: number; hoehe: number } {
  const lang = Math.max(breite, hoehe);
  if (!(lang > 0)) throw new Error('Das Bild hat kein Maß.');
  const f = lang > BILD_SEITE_MAX ? BILD_SEITE_MAX / lang : 1;
  return { breite: Math.max(1, Math.round(breite * f)), hoehe: Math.max(1, Math.round(hoehe * f)) };
}

export async function bildVorbereiten(datei: Blob): Promise<Bild & { vorschau: string }> {
  if (!BILD_ARTEN.includes(datei.type)) throw new Error('Diese Art von Datei ist kein Bild, das mitgehen kann.');
  const quelle = await createImageBitmap(datei);
  try {
    const m = bildMass(quelle.width, quelle.height);
    const flaeche = document.createElement('canvas');
    flaeche.width = m.breite;
    flaeche.height = m.hoehe;
    const stift = flaeche.getContext('2d');
    if (!stift) throw new Error('Das Bild ließ sich auf diesem Gerät nicht vorbereiten.');
    stift.fillStyle = '#fff';
    stift.fillRect(0, 0, m.breite, m.hoehe);
    stift.drawImage(quelle, 0, 0, m.breite, m.hoehe);
    const url = flaeche.toDataURL('image/jpeg', BILD_GUETE);
    const bild: Bild = { typ: 'image/jpeg', daten: url.slice(url.indexOf(',') + 1) };
    if (!bildGueltig(bild)) throw new Error('Das Bild ist auch verkleinert zu groß.');
    return { ...bild, vorschau: url };
  } finally {
    quelle.close();
  }
}
