// Familienbüro Pro: Co-Pilot · die lesenden Werkzeuge des Kerns auf dem offenen Dokument.
// Reine Schicht zwischen Kern und Editor: woher der Text kommt, reicht die App als `Quelle` herein (im Betrieb
// lib/copilot/dokument.ts, in der Probe gestellt). Kein Netz, kein DOM (Probe test/unit/copilot-ausfuehrer.test.ts).
// Gesundheit (Klaus 01.12.2026): sieht das Dokument nach Gesundheit aus, geht nichts daraus hinaus, bis die Person es für
// diesen einen Auftrag freigibt. Wer ohne Sperre arbeiten will, schaltet auf „offen“ – die Frage kommt auch dann.
import type { Ausfuehrer, Stueck, WerkzeugErgebnis } from '../kikern/lauf';
import type { Programm } from './dokument';
import { fundstellen, kuerzen, teileText, zaehlen, zaehlungText, type Teil } from './textsuche';

export type Quelle = {
  dokumentName: () => string;
  dokumentTeile: () => { programm: Programm; teile: Teil[]; hinweis?: string };
  markierung: () => { programm: Programm; teile: Teil[] };
  bereich: (wo: string) => { teile: Teil[]; hinweis?: string };
};

/** So viele Zeichen des Dokuments gehen höchstens in einem Stück hinaus; der Rest ist über „suchen“ erreichbar. */
export const LESE_ZEICHEN = 40_000;
export const GESUNDHEIT_GRUND = 'Gesundheit: gesperrt, bis die Person es für diesen Auftrag freigibt';
const WAS: Record<Programm, [string, string]> = {
  text: ['Absatz', 'Absätze'],
  tabelle: ['Zelle', 'Zellen'],
  folien: ['Folie', 'Folien'],
};

export type AusfuehrerLage = {
  quelle: Quelle;
  /** Sieht das nach Gesundheit aus? Kommt mit der Maske aus der Familienakte; fehlt sie, gibt es keine Sperre dieser Art
   *  (ohne Maske geht ohnehin nichts hinaus). */
  gesundheit?: (...texte: string[]) => boolean;
  /** Fragt die Person, ob dieses Dokument für diesen Auftrag gelesen werden darf. Gefragt wird höchstens einmal je Auftrag
   *  (ein Ausführer gilt für einen Auftrag); ohne Frage oder ohne Antwort: nein. */
  gesundheitFragen?: (titel: string) => Promise<boolean>;
};

export function baueAusfuehrer(o: AusfuehrerLage): Ausfuehrer {
  const titel = () => o.quelle.dokumentName() || 'Dokument ohne Namen';
  let antwort: Promise<boolean> | null = null;
  const darf = () =>
    (antwort ||= (async () => {
      try {
        return Boolean(await o.gesundheitFragen?.(titel()));
      } catch {
        return false;
      }
    })());
  /** Ein Stück geht nur weiter, wenn weder der Name des Dokuments noch der Text nach Gesundheit aussieht – oder die Person
   *  es für diesen Auftrag freigegeben hat. Geprüft wird der ganze Text des Stücks, nicht nur sein Anfang. */
  const pruefen = async (stuecke: Stueck[]): Promise<WerkzeugErgebnis> => {
    const heikel = o.gesundheit ? stuecke.filter((s) => o.gesundheit!(o.quelle.dokumentName(), s.titel, s.text)) : [];
    if (!heikel.length || (await darf())) return { stuecke, gesperrt: [] };
    return {
      stuecke: stuecke.filter((s) => !heikel.includes(s)),
      gesperrt: heikel.map((s) => ({ kennung: s.kennung, titel: s.titel, grund: GESUNDHEIT_GRUND })),
    };
  };

  return {
    async dokument_lesen() {
      const g = o.quelle.dokumentTeile();
      if (!g.teile.length) return { stuecke: [], gesperrt: [], leer: 'Das Dokument ist leer.' };
      const k = kuerzen(g.teile, LESE_ZEICHEN);
      const [eins, viele] = WAS[g.programm];
      const hinweise = [
        g.hinweis,
        k.fehlen
          ? `gekürzt: ${k.teile.length} von ${g.teile.length} ${viele} gelesen, ${k.fehlen} ${k.fehlen === 1 ? eins : viele} fehlen – mit suchen erreichbar`
          : '',
      ].filter(Boolean);
      return pruefen([
        {
          kennung: 'DOK',
          art: 'dokument',
          titel: titel(),
          text: teileText(k.teile),
          ...(hinweise.length ? { hinweis: hinweise.join('; ') } : {}),
        },
      ]);
    },
    async markierung_lesen() {
      const m = o.quelle.markierung();
      if (!m.teile.length) return { stuecke: [], gesperrt: [], leer: 'Es ist nichts markiert.' };
      const k = kuerzen(m.teile, LESE_ZEICHEN);
      return pruefen([
        {
          kennung: 'MARK',
          art: 'markierung',
          titel: 'Markierung',
          text: m.programm === 'tabelle' ? teileText(k.teile) : k.teile.map((t) => t.text).join('\n'),
          ...(k.fehlen ? { hinweis: `gekürzt: ${k.fehlen} ${WAS[m.programm][1]} der Markierung fehlen` } : {}),
        },
      ]);
    },
    async bereich_lesen({ bereich }) {
      const b = o.quelle.bereich(bereich);
      if (!b.teile.length) return { stuecke: [], gesperrt: [], leer: `Im Bereich ${bereich} steht nichts.` };
      const k = kuerzen(b.teile, LESE_ZEICHEN);
      const hinweise = [b.hinweis, k.fehlen ? `gekürzt: ${k.fehlen} Zellen fehlen` : ''].filter(Boolean);
      return pruefen([
        {
          kennung: `B:${bereich}`,
          art: 'bereich',
          titel: `Bereich ${bereich}`,
          text: teileText(k.teile),
          ...(hinweise.length ? { hinweis: hinweise.join('; ') } : {}),
        },
      ]);
    },
    async zaehlen({ suche, art }) {
      const g = o.quelle.dokumentTeile();
      const z = zaehlen(g.teile, suche, art);
      return pruefen([
        {
          kennung: 'ZAHL',
          art: 'zaehlung',
          titel: 'Zählung',
          text: zaehlungText(z, suche, art),
          ...(g.hinweis ? { hinweis: g.hinweis } : {}),
        },
      ]);
    },
    async suchen({ suche, art }) {
      const g = o.quelle.dokumentTeile();
      const f = fundstellen(g.teile, suche, art);
      if (!f.gesamt) return { stuecke: [], gesperrt: [], leer: `„${suche}“ kommt im Dokument nicht vor.` };
      const stuecke: Stueck[] = f.stellen.map((s, i) => ({
        kennung: `F${i + 1}`,
        art: 'fundstelle',
        titel: s.ort,
        text: s.ausschnitt,
        ...(s.schnitt ? { schnitt: s.schnitt } : {}),
      }));
      if (f.gesamt > f.stellen.length)
        stuecke[stuecke.length - 1].hinweis = `${f.stellen.length} von ${f.gesamt} Fundstellen gezeigt`;
      return pruefen(stuecke);
    },
  };
}
