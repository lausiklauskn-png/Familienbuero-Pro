// Familienbüro Pro: Maske für „Mit KI übersetzen“ im PDF-Teil (Datenschutz-Fund der Privaten Akte, 23.12.2026). Bis 0.1.18 ging dort
// der Text im Klartext an den gewählten Anbieter. Der Kern (Workflow PDF ab 1.2.14) fragt dafür WFP.kiMaske; gesetzt wird sie in
// familienbuero/wfpdf/fb-wfpdf-bruecke.js, gerechnet wird hier mit demselben Tor wie im Co-Piloten (tor-dicht.ts).
//   Zwei Durchgänge, weil der Kern Absätze einzeln braucht, die Maske aber den Zusammenhang („Name:“, darunter der Name):
//   1. lernen: das ganze Dokument und die Texte dieses Auftrags am Stück; was die Maske verdeckt, ist ab da bekannt.
//   2. verdecken: jeder Absatz für sich, mit dem Gelernten.
// Im Zweifel gesperrt: dann geht nichts hinaus. „darf die KI sehen“ aus dem Co-Piloten gilt hier nicht.
import { istPersoenlich, zeilenAusStuecken } from '../../familienbuero/wpp-maske/pro-copilot-vorbereiten.mjs';
import { spracheOhneRegeln } from '../../familienbuero/wpp-maske/pro-copilot-fremd.mjs';
import type { MaskeTeile } from './bruecke';
import { angabenAusText } from './tabellen-angaben';
import { fremdeAngaben } from './fremd';
import { neuesGedaechtnis } from './netz';
import { PROFIL_ZU, ProfilZu } from './profil-lesen';
import { glaetten, istOrtsangabe, ortLesbar } from './tor-dicht';

export interface MaskeInfo {
  zweck?: string;
  /** Kennung des Originals. */
  dok?: string | null;
  von?: string;
  nach?: string;
  /** Bei Einträgen je Text, was er ist. */
  felder?: Array<{ label?: string; typ?: string; teil?: string }>;
}
export interface Verdeckt {
  texte: string[];
  sperre: string;
  zurueck: (antworten: string[]) => Promise<string[]>;
}
export interface Umgebung {
  maske: () => Promise<MaskeTeile | null>;
  profil: (m: MaskeTeile) => Promise<unknown | null>;
  /** Der ganze Text des Dokuments, je Seite; dazu die Einträge als „Beschriftung: Wert“. */
  dokText: (id: string) => Promise<string[]>;
  /** Fragt die Person; nur ein Ja sendet. */
  fragen: (satz: string) => Promise<boolean>;
}

export const SPERRE = {
  maske: 'Die Maske für Namen und Nummern ließ sich nicht laden. Es geht nichts hinaus.',
  leck: 'Ein Name oder eine Nummer ließ sich nicht sicher verdecken. Es geht nichts hinaus.',
  profil: PROFIL_ZU,
  felder: 'Die Einträge ließen sich nicht sicher zuordnen. Es geht nichts hinaus.',
  sprache: 'In dieser Sprache verdeckt die Maske Namen und Anschriften nicht sicher. Es geht nichts hinaus.',
} as const;
const FRAGE =
  'In dieser Sprache erkennt die Maske Namen und Anschriften nicht zuverlässig. Sie können lesbar an die KI gehen.\n\nTrotzdem senden?';
const STUECK = 12_000;

function stuecke(text: string): string[] {
  const aus: string[] = [];
  let jetzt = '';
  for (const z of text.split('\n')) {
    if (jetzt && jetzt.length + z.length > STUECK) {
      aus.push(jetzt);
      jetzt = '';
    }
    jetzt += z + '\n';
  }
  return jetzt.trim() ? [...aus, jetzt] : aus;
}
/** Steht eine gelernte Angabe (ganzer Name, lange Nummer) noch lesbar da? */
function lesbar(texte: string[], gelernt: string[]): boolean {
  const klein = texte
    .map((t) => glaetten(t).replace(/⟦[^⟦⟧\n]*⟧/g, '⟦⟧'))
    .join('\n')
    .toLocaleLowerCase('de');
  const wort = ` ${klein.replace(/[^\p{L}\p{N}⟦]+/gu, ' ')} `;
  const eng = klein.replace(/[^\p{L}\p{N}⟦]/gu, '');
  return gelernt.some((w) => {
    const k = glaetten(w).toLocaleLowerCase('de');
    if ((k.match(/\d/g) ?? []).length >= 7) return eng.includes(k.replace(/[^\p{L}\p{N}]/gu, ''));
    return /\p{L}\s+\p{L}/u.test(k) && wort.includes(` ${k.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `);
  });
}

/** Die gespeicherten Wörter eines Dokuments (`texte` im PDF-Teil) als Zeilen. */
export const seitenZeilen = (seiten: unknown): string[] =>
  Array.isArray(seiten) ? seiten.map((s) => zeilenAusStuecken(Array.isArray(s) ? s : [])) : [];

export function kiMaskeBauen(u: Umgebung): { verdecken: (texte: unknown[], info?: MaskeInfo) => Promise<Verdeckt> } {
  const erlaubt = new Set<string>();
  type Gelernt = { namen: Set<string>; orte: Set<string> };
  let gemerkt: { stand: string; werte: Gelernt | null } | null = null;
  const zu = (grund: keyof typeof SPERRE): Verdeckt => ({
    texte: [],
    sperre: SPERRE[grund],
    zurueck: async () => {
      throw new Error(SPERRE[grund]);
    },
  });
  return {
    async verdecken(roh, info = {}) {
      try {
        const ein = Array.from(roh, (t) => String(t ?? '')),
          dok = info.dok || '';
        const felder = info.felder?.length === ein.length ? info.felder : null;
        if (info.zweck === 'eintraege' && !felder) return zu('felder');
        if (spracheOhneRegeln(ein.join('\n')) && !erlaubt.has(dok)) {
          if (!(await u.fragen(FRAGE))) return zu('sprache');
          if (dok) erlaubt.add(dok);
        }
        const m = await u.maske();
        if (!m) return zu('maske');
        const sicht = m.profil.maske(await u.profil(m));

        // 1. Lernen, im Zusammenhang. Einträge bekommen ihre Beschriftung davor, sonst sähe man „Testfeld“ nichts an.
        const hier = felder ? ein.map((t, i) => (felder[i].label ? `${felder[i].label}: ${t}` : t)) : ein;
        const lernen = (ganz: string): Gelernt | null => {
          const neu = new Set<string>(),
            orte = new Set<string>();
          for (const s of stuecke(ganz)) {
            // Je Stück ein frisches Tor: Merken bringt beim Lernen nichts und kostet bei langen Dokumenten viel Zeit.
            const v = m.tor(sicht, []).verdecken(s, {});
            if (v.leck) return null;
            const verdeckt = Object.entries(v.map).flatMap(([k, w]) => {
              if (!istOrtsangabe(k, w)) return [w];
              orte.add(w);
              return [];
            });
            for (const w of [...verdeckt, ...angabenAusText(s, orte), ...fremdeAngaben(s).map((f) => f.wert)])
              for (const zeile of w.split('\n')) if (zeile.trim().length >= 3) neu.add(zeile.trim());
          }
          return { namen: neu, orte };
        };
        // Das ganze Dokument einmal, nicht für jede Seite neu; ändert sich Text oder Profil, wird neu gelernt.
        const ganzes = (dok ? await u.dokText(dok) : []).join('\n'),
          stand = JSON.stringify([sicht, ganzes]);
        if (gemerkt?.stand !== stand) gemerkt = { stand, werte: lernen(ganzes) };
        const eigenes = lernen(hier.join('\n'));
        if (!gemerkt.werte || !eigenes) return zu('leck');
        const gelernt = new Set([...gemerkt.werte.namen, ...eigenes.namen]),
          orte = [...new Set([...gemerkt.werte.orte, ...eigenes.orte])].filter((w) => !gelernt.has(w));

        // 2. Verdecken, Absatz für Absatz.
        const tor = m.tor({ ...sicht, personen: [...new Set([...sicht.personen, ...gelernt])], orte }, [], {
          profil: sicht,
          gedaechtnis: neuesGedaechtnis(),
        });
        const feste: Record<string, string> = {};
        let map: Record<string, string> = {};
        const aus: string[] = [];
        for (const [i, t] of ein.entries()) {
          const f = felder?.[i];
          if (f && f.teil !== 'label' && t.trim() && istPersoenlich(f.label ?? '', f.typ ?? '', t)) {
            const token = `⟦FELD-${Object.keys(feste).length + 1}⟧`;
            feste[token] = t;
            aus.push(token);
            continue;
          }
          const v = tor.verdecken(t, map);
          if (v.leck) return zu('leck');
          map = v.map;
          aus.push(v.text);
        }
        if (lesbar(aus, [...gelernt, ...sicht.personen, ...(sicht.feste ?? []).flatMap((x) => x.werte)]))
          return zu('leck');
        if (orte.some((w) => !(sicht.nieVerdecken ?? []).includes(w) && aus.some((t) => ortLesbar(glaetten(t), w))))
          return zu('leck');
        return {
          texte: aus,
          sperre: '',
          zurueck: async (antworten) =>
            Array.from(antworten, (a, i) => {
              const antwort = String(a ?? '');
              // Ein ganzer Eintrag, auch mit Satzzeichen, die die KI dazugeschrieben hat („⟦FELD-1⟧.“).
              const eintrag = /^[\s"'„“.,;:]*(⟦FELD-\d+⟧)[\s"'„“.,;:]*$/.exec(antwort)?.[1];
              if (eintrag && eintrag in feste) return feste[eintrag];
              const r = tor.zurueck(antwort, map, aus[i]);
              if (r.offen.length) throw new Error('Die Antwort enthält unbekannte Platzhalter.');
              return r.text;
            }),
        };
      } catch (e) {
        if (e instanceof ProfilZu) return zu('profil');
        // Die Meldung könnte Text enthalten: weder anzeigen noch protokollieren.
        return zu('maske');
      }
    },
  };
}
