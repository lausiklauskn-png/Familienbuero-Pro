/**
 * Familienbüro Pro: Einstellungen als EINE Liste mit Zustand (sprache.html, Zahnrad der Startseite). Bedienung aus Workflow
 * PDF Pro übernommen (native-einstellungen.js, Freigabe Klaus 22.12.2026), Aussehen vom Familienbüro.
 * Jede Zeile: Titel · kurzer Zustand · Pfeil · ⓘ. Ein Tipp klappt auf, immer nur ein Abschnitt ist offen, gemerkt in
 * `fb-einst-offen`. Zustand: rot „…?“ = offener Schritt, grün ✓ = erledigt, grau = Wahl/Angabe – nie grün für Unerledigtes.
 */
const MERK = 'fb-einst-offen';

export type Art = 'offen' | 'gut' | 'neutral';
export interface Zustand {
  text: string;
  art: Art;
}

const esc = (t: string): string =>
  t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function offenerAbschnitt(): string {
  try {
    return localStorage.getItem(MERK) || '';
  } catch {
    return '';
  }
}

/** Klappt `id` auf und alle anderen zu ('' = alles zu). Der Inhalt bleibt im Dokument, nichts wird neu gezeichnet. */
export function abschnittOeffnen(id: string, wurzel: ParentNode = document): void {
  try {
    if (id) localStorage.setItem(MERK, id);
    else localStorage.removeItem(MERK);
  } catch {
    /* nur Komfort */
  }
  for (const s of wurzel.querySelectorAll<HTMLElement>('.es[data-abschnitt]')) {
    const an = s.dataset.abschnitt === id;
    s.toggleAttribute('data-offen', an);
    s.querySelector('.es-tipp')!.setAttribute('aria-expanded', String(an));
    s.querySelector<HTMLElement>('.es-rumpf')!.hidden = !an;
  }
}

/** Eine Zeile der Liste samt Inhalt. `info` = fertiger ⓘ-Knopf (oder leer). */
export function abschnitt(id: string, titel: string, z: Zustand, info: string, inhalt: string): string {
  const an = offenerAbschnitt() === id;
  return `<section class="es" data-abschnitt="${id}"${an ? ' data-offen' : ''}><h2 class="es-zeile"><button type="button" class="es-tipp" data-es="${id}" aria-expanded="${an}" aria-controls="es-${id}"><span class="es-titel">${esc(titel)}</span><span class="es-zustand" data-zustand="${z.art}">${esc(z.text)}</span><span class="es-pfeil" aria-hidden="true">›</span></button><span class="es-info">${info}</span></h2><div class="es-rumpf" id="es-${id}"${an ? '' : ' hidden'}>${inhalt}</div></section>`;
}

/** Einmal je Seite: Tipp auf eine Zeile klappt auf oder zu; ein ⓘ in der Zeile öffnet seinen Abschnitt mit. */
export function listeAnbinden(wurzel: Document | HTMLElement = document): void {
  wurzel.addEventListener(
    'click',
    (e) => {
      const ziel = e.target as HTMLElement;
      const tipp = ziel.closest<HTMLElement>('[data-es]');
      const id = tipp?.dataset.es ?? ziel.closest('.es-info button')?.closest<HTMLElement>('.es')?.dataset.abschnitt;
      if (!id) return;
      if (tipp) abschnittOeffnen(offenerAbschnitt() === id ? '' : id, wurzel);
      else if (offenerAbschnitt() !== id) abschnittOeffnen(id, wurzel);
    },
    true,
  );
}
