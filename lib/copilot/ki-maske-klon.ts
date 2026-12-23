// Familienbüro Pro: Einstieg für den PDF-Teil (dist/fb-ki-maske.js, geladen aus fb-wfpdf-bruecke.js). Alles Weitere in ki-maske.ts.
import { kiMaskeBauen, seitenZeilen } from './ki-maske';
import { maskeLaden } from './maske-anschluss';
import { profilLesen } from './profil-lesen';

interface Klon {
  WFP?: { DB?: { get(fach: string, id: string): Promise<Record<string, unknown> | undefined> } };
}
const db = () => (window as unknown as Klon).WFP?.DB;

export const { verdecken } = kiMaskeBauen({
  maske: () => maskeLaden(document),
  profil: (m) => profilLesen(localStorage, m),
  async dokText(id) {
    const text = await db()?.get('texte', id);
    const dok = await db()?.get('docs', id);
    const felder = Array.isArray(dok?.fields) ? (dok.fields as Array<{ label?: unknown; value?: unknown }>) : [];
    return [
      ...seitenZeilen(text?.seiten),
      ...felder.flatMap((f) =>
        typeof f.value === 'string' && f.value.trim() ? [`${f.label || 'Feld'}: ${f.value}`] : [],
      ),
    ];
  },
  fragen: async (satz) => window.confirm(satz),
});
