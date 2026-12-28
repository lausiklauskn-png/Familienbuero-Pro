// Familienbüro Pro: Co-Pilot · die Brücke zwischen Fenster, Kern, Maske und Dokument.
// Bauweise aus der Privaten Akte src/ki.ts @ 385d391 (dort für die Akte, hier für das eine offene Dokument).
// Alles, was von außen kommt, reicht die App als `Umgebung` herein: Speicher, Maske, Prüfliste, Bote, Dokument. Damit läuft
// die Probe ohne Editor, ohne Netz und ohne die Maske der Familienakte (test/unit/copilot-bruecke.test.ts).
// Zusicherungen dieser Datei:
//   · Ohne Maske oder ohne Prüfliste geht nichts aus dem Dokument hinaus – in keinem Schalter.
//   · Geändert wird nur in `bestaetigen` (der Tipp an der Karte), nie im Lauf.
//   · Der Schlüssel steht in keiner Meldung, keinem Protokoll und keiner Anzeige (nur seine letzten vier Zeichen).
//   · „darf die KI sehen“ gilt nur für den direkten Weg; „Kopieren und einfügen“ ruft die Maske ohne Freigaben.
import { ANBIETER, anbieterVon } from '../kikern/anbieter';
import {
  GRENZEN_VORGABE,
  eurGenau,
  eurText,
  grenzenLesen,
  tagVon,
  tagesStandLesen,
  tagesStandPlus,
  type Grenzen,
  type ModellId,
} from '../kikern/kosten';
import {
  auftragFahren,
  spur,
  texteAus,
  type Bild,
  type Bote,
  type Ende,
  type Sperre,
  type Tor,
  type Vorschlag,
  type VorschlagUrteil,
} from '../kikern/lauf';
import { auf, istPaket, schluesselEnde, zu } from '../kikern/schluessel';
import { WERKZEUG_TAFEL, werkzeugAn, werkzeugeAn, type WerkzeugName } from '../kikern/werkzeuge';
import { baueAusfuehrer, type Quelle } from './ausfuehrer';
import type { Programm } from './dokument';
import { fremdeAngaben } from './fremd';
import { spracheOhneRegeln } from '../../familienbuero/wpp-maske/pro-copilot-fremd.mjs';
import { GERAET, PROFIL, PROFIL_KOPIE, PROFIL_ZU, ProfilZu, kopienLesen, oeffnen, profilLesen } from './profil-lesen';
import { netzAngaben, neuesGedaechtnis, type Gedaechtnis, type Netz } from './netz';
import type { Teil } from './textsuche';
import { angabenAusTabelle, angabenAusText } from './tabellen-angaben';
import { begriffeVon, glaetten, istOrtsangabe, ortLesbar } from './tor-dicht';

// ── Was die Maske der Familienakte hereinbringt (lib/copilot/maske-anschluss.ts steckt sie ein) ───────────────────────────
export type MaskeProfilSicht = {
  personen: string[];
  stellen: string[];
  nieVerdecken?: string[];
  zusatz?: string[];
  feste?: Array<{ token: string; werte: string[] }>;
  /** Orte, die das Dokument durch eine Beschriftung verrät: verdeckt wird nur genau diese Wendung (tor-dicht.ts). */
  orte?: string[];
};
export type ProfilArt = 'ich' | 'familie' | 'kontakt' | 'stelle';
export type ProfilZeile = { id: string; art: ProfilArt; anzeige: string; schreibweisen: string[]; token: string };
/** Die Profile im Format der Familienakte (`familyprojekt-maske-profil`). Für die Brücke undurchsichtig. */
export type ProfilWerk<P = unknown> = {
  neu: () => Promise<P>;
  ausText: (text: string) => P;
  alsText: (p: P) => string;
  zeilen: (p: P) => ProfilZeile[];
  anlegen: (p: P, art: ProfilArt, anzeige: string, schreibweisen: string[]) => P;
  entfernen: (p: P, id: string) => P;
  /** Was die Maske aus den Profilen immer verdeckt (feste Platzhalter ⟦ICH-1⟧ …) und was lesbar bleibt. */
  maske: (p: P | null) => MaskeProfilSicht;
};
export type MaskeTeile = {
  /** Das Tor der Familienakte (`claudeTor`), Modul 25 schon geladen. */
  tor: (
    profil: MaskeProfilSicht,
    frei: string[],
    /** Was Fassung 0.1.18 gewusst hätte, und deren Gedächtnis in diesem Gespräch (netz.ts). */
    netz?: { profil: MaskeProfilSicht; gedaechtnis: Gedaechtnis },
  ) => Tor;
  /** Das eingefrorene Tor von 0.1.18 allein. */
  netz?: (profil: MaskeProfilSicht, frei: string[], gedaechtnis: Gedaechtnis) => Netz;
  /** `anweisungPruefer`: ohne Liste meldet er „UNGEPRUEFT“. */
  anweisung: (liste: unknown) => (text: string) => string[];
  /** `isSensitiveHealthText`. */
  gesundheit: (...texte: string[]) => boolean;
  profil: ProfilWerk;
};

type Lager = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type DokumentZugang = Quelle & {
  programm: () => Programm | null;
  istMarkiert: () => boolean;
  vorschlagPruefen: (v: Vorschlag) => VorschlagUrteil;
  anwenden: (v: Vorschlag, signal?: AbortSignal) => Promise<string>;
};
export type Umgebung = {
  /** Bleibt über Neustart (localStorage). */
  speicher: Lager;
  /** Bleibt, bis die App geschlossen wird (sessionStorage). */
  sitzung: Lager;
  /** In der Android- und der Windows-App gehört der Speicher allein dem Familienbüro: dort bleibt der Schlüssel.
   *  Im Browser teilt sich die App die Adresse mit anderen Apps: dort gilt er, bis die App geschlossen wird. */
  dauerhaft: boolean;
  maske: () => Promise<MaskeTeile | null>;
  pruefliste: () => Promise<unknown | null>;
  bote: (anbieter: string, schluessel: string) => Bote;
  dokument: DokumentZugang;
  jetzt?: () => Date;
};

export const OHNE_MASKE = 'Die Maske ist in dieser Fassung noch nicht eingebaut. So geht nichts hinaus.';
export const SPRACHE_FRAGE =
  'In dieser Sprache erkennt die Maske Namen und Anschriften nicht zuverlässig. Sie können lesbar an die KI gehen. Trotzdem senden?';
const SPRACHE_NEIN = 'In dieser Sprache verdeckt die Maske Namen und Anschriften nicht sicher. Es ging nichts hinaus.';
const NICHT_OFFEN = 'Der gespeicherte Schlüssel ließ sich nicht öffnen. Bitte neu eintragen.';
const EINST = 'fb-ki-einst-v1',
  MODUS = 'fb-ki-modus-v1',
  TAG = 'fb-ki-tag-v1',
  FREI = 'fb-ki-frei-v1',
  SCHLUESSEL = 'fb-ki-schluessel-v1';
/** Ein Wert als ganzes Wort, auch über einen Zeilenumbruch und gebeugt („Testfelds“). */
const ganzesWort = (wert: string, gebeugt = true) =>
  new RegExp(
    `(?<![\\p{L}\\p{N}])${wert
      .split(/\s+/)
      .map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('\\s+')}${gebeugt ? "(?:['’]?s|es|n)?" : ''}(?![\\p{L}\\p{N}])`,
    'u',
  );
export const FREI_MAX = 200;
const NAMEN_STUECK = 20_000;
const NEU_ANGEFANGEN = 'Die Maske verdeckt jetzt mehr. Die KI kennt das Gespräch davor darum nicht mehr.';
/** Die Prüfliste sieht den rohen Text UND die Fassung ohne unsichtbare Trenner: hinaus geht mit Maske die zweite. */
const beideFassungen = (pruefen: (text: string) => string[]) => (text: string) => [
  ...new Set([...pruefen(text), ...pruefen(glaetten(text))]),
];

export type Einstellungen = {
  anbieter: string;
  modell: string;
  grenzen: Grenzen;
  euOk: boolean;
  knopfAus: boolean;
  werkzeuge: Record<string, boolean>;
};
export type Karte = {
  nr: string;
  art: Vorschlag['art'];
  kopf: string;
  zeilen: Array<[string, string]>;
  knopf: string;
  stand: 'offen' | 'erledigt' | 'verworfen';
  /** Der Satz nach dem Tipp („4 Stellen markiert.“). */
  erledigt?: string;
};
export type GesehenEintrag = {
  id: string;
  zeit: number;
  frage: string;
  modus: 'maske' | 'offen';
  modell: string;
  ende: Ende;
  eur: number;
  bilder: number;
  geaendert: string[];
  schritte: Array<{ werkzeug: string; eingabe: string; hinaus: string }>;
};
export type FrageWahl = {
  signal?: AbortSignal;
  bilder?: Bild[];
  /** Die Person hat das offene Dokument für diese Frage abgewählt (✕ an der Zeile „Offen: …“). */
  ohneDokument?: boolean;
  weiter?: (grund: 'auftrag' | 'tag', bisherEur: number) => Promise<boolean>;
  /** Gesundheit: darf dieses Dokument für diesen Auftrag gelesen werden? */
  freigabe?: (titel: string) => Promise<boolean>;
  /** Eine Sprache, für die die Maske keine Regeln hat: nur ein Ja sendet. Gefragt wird einmal je Gespräch und Dokument. */
  sprache?: (frage: string) => Promise<boolean>;
  aufSchritt?: (schritt: { werkzeug: string }) => void;
};
export type FrageErgebnis = {
  ende: Ende;
  antwort: string;
  meldung?: string;
  hinweise: string[];
  gelesen: string[];
  gesperrt: Sperre[];
  karten: Karte[];
  eur: number;
  eurText: string;
  bilder: number;
};

const STELLE_KNOPF = {
  markierung_ersetzen: 'Markierung ersetzen',
  an_schreibmarke: 'An der Schreibmarke einfügen',
  ans_ende: 'Ans Ende setzen',
} as const;
const STELLE_ZEILE = {
  markierung_ersetzen: 'die Markierung',
  an_schreibmarke: 'an der Schreibmarke',
  ans_ende: 'am Ende des Dokuments',
} as const;
const SUCH_NAME = { wort: 'ganzes Wort', wortanfang: 'Wortanfang', text: 'jede Stelle' } as const;
export const ZELLEN_ZEIGEN = 12;
/** Aus einem Vorschlag wird die Karte. Was hier steht, sieht nur die Person. */
export function karteVon(v: Vorschlag): Karte {
  const basis = { nr: v.nr, art: v.art, stand: 'offen' as const };
  if (v.art === 'text')
    return {
      ...basis,
      kopf: 'Textvorschlag',
      zeilen: [
        ['Stelle', STELLE_ZEILE[v.stelle]],
        ['Neu', v.text],
      ],
      knopf: STELLE_KNOPF[v.stelle],
    };
  if (v.art === 'zellen') {
    const zeilen = v.zellen.slice(0, ZELLEN_ZEIGEN).map((z): [string, string] => [z.zelle, z.eintrag]);
    if (v.zellen.length > ZELLEN_ZEIGEN) zeilen.push(['…', `und ${v.zellen.length - ZELLEN_ZEIGEN} weitere Zellen`]);
    return { ...basis, kopf: 'Vorschlag für die Tabelle', zeilen, knopf: 'Eintragen' };
  }
  if (v.art === 'hervorheben') {
    const markieren = v.hervorhebung === 'markieren';
    return {
      ...basis,
      kopf: markieren ? 'Markieren' : 'Unterstreichen',
      zeilen: [
        ['Suche', `„${v.suche}“ (${SUCH_NAME[v.wie]})`],
        ['Stellen', String(v.stellen ?? '?')],
      ],
      knopf: markieren ? 'Gelb markieren' : 'Unterstreichen',
    };
  }
  if (v.art === 'kommentar')
    return {
      ...basis,
      kopf: 'Kommentar',
      zeilen: [
        ['Stelle', 'die Markierung'],
        ['Text', v.text],
      ],
      knopf: 'Kommentar anlegen',
    };
  return { ...basis, kopf: `Textfeld · Folie ${v.folie}`, zeilen: [['Text', v.text]], knopf: 'Einfügen' };
}

const PROGRAMM_LAGE: Record<Programm, string> = {
  text: 'Schreibprogramm',
  tabelle: 'Tabelle',
  folien: 'Folienprogramm',
};
const WOCHENTAG = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];

/** Nur Sätze, die für die Person geschrieben sind. Die Meldung eines Programmfehlers kann Text aus dem Dokument oder eine Angabe tragen. */
export const fehlerSatz = (e: unknown) =>
  e instanceof Error &&
  !/^(?:Syntax|Range|Type|Reference|Eval|URI|Internal)Error$/.test(e.name) &&
  e.message.length <= 300
    ? e.message
    : 'Das hat nicht geklappt. Bitte noch einmal versuchen.';

export function bruecke(u: Umgebung) {
  const jetzt = () => u.jetzt?.() ?? new Date();
  const lesen = (k: string, wo: Lager = u.speicher): unknown => {
    try {
      return JSON.parse(wo.getItem(k) || 'null');
    } catch {
      return null;
    }
  };
  const schreiben = (k: string, w: unknown, wo: Lager = u.speicher) => {
    try {
      wo.setItem(k, JSON.stringify(w));
      return true;
    } catch {
      return false;
    }
  };

  // ── Einstellungen, Schalter, Tagessumme ──
  function einstLesen(): Einstellungen {
    const r = (lesen(EINST) || {}) as Partial<Einstellungen>,
      a = anbieterVon(String(r.anbieter || ''));
    const wz = (r.werkzeuge && typeof r.werkzeuge === 'object' ? r.werkzeuge : {}) as Record<string, unknown>;
    return {
      anbieter: a.id,
      modell: a.modelle.some((m) => m.id === r.modell) ? String(r.modell) : a.vorgabe,
      grenzen: r.grenzen ? grenzenLesen(r.grenzen) : { ...GRENZEN_VORGABE },
      euOk: r.euOk === true,
      knopfAus: r.knopfAus === true,
      werkzeuge: Object.fromEntries(Object.entries(wz).filter(([, v]) => typeof v === 'boolean')) as Record<
        string,
        boolean
      >,
    };
  }
  const einstSchreiben = (teil: Partial<Einstellungen>) => {
    const e = { ...einstLesen(), ...teil };
    schreiben(EINST, { ...e, grenzen: grenzenLesen(e.grenzen) });
    return einstLesen();
  };
  /** Die Wahl „durch die Maske“ / „offen“ bleibt, bis man sie umstellt. Ohne gemerkte Wahl gilt die Maske. */
  const modusLesen = (): 'maske' | 'offen' => (lesen(MODUS) === 'offen' ? 'offen' : 'maske');
  const tagLesen = () => tagesStandLesen(lesen(TAG), tagVon(jetzt()));

  // ── „darf die KI sehen“: Angaben, die die Maske dauerhaft stehen lässt. Nur auf dem Gerät, nur für den direkten Weg. ──
  const gleich = (a: string, b: string) =>
    a.replace(/\s+/g, ' ').trim().toLocaleLowerCase('de') === b.replace(/\s+/g, ' ').trim().toLocaleLowerCase('de');
  const freiLesen = (): string[] => {
    const l = lesen(FREI);
    return Array.isArray(l)
      ? l.filter((x): x is string => typeof x === 'string' && x.trim().length >= 2).slice(0, FREI_MAX)
      : [];
  };
  function freiSetzen(wert: string, an: boolean) {
    const l = freiLesen().filter((x) => !gleich(x, wert));
    if (an && wert.trim().length >= 2) l.push(wert.trim());
    schreiben(FREI, l.slice(-FREI_MAX));
    return freiLesen();
  }

  // ── Schlüssel: je Anbieter, AES-GCM mit einem Geheimnis dieses Geräts. Im Browser nur bis zum Schließen der App. ──
  function geheimnis(anlegen: boolean): string | null {
    const v = lesen(GERAET);
    if (typeof v === 'string' && /^[0-9a-f]{64}$/.test(v)) return v;
    if (!anlegen || !globalThis.crypto?.getRandomValues) return null;
    const hex = Array.from(globalThis.crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, '0'),
    ).join('');
    return schreiben(GERAET, hex) ? hex : null;
  }
  const lager = () => (u.dauerhaft ? u.speicher : u.sitzung);
  async function schluesselHolen(anbieter: string): Promise<{ wert: string | null; fehler?: string }> {
    const alle = (lesen(SCHLUESSEL, lager()) || {}) as Record<string, unknown>,
      paket = alle[anbieter];
    if (!istPaket(paket)) return { wert: null };
    const hex = geheimnis(false);
    if (!hex) return { wert: null, fehler: NICHT_OFFEN };
    try {
      return { wert: await auf(hex, `schluessel-${anbieter}`, paket) };
    } catch {
      return { wert: null, fehler: NICHT_OFFEN };
    }
  }
  const schluessel = {
    /** Für die Anzeige: ob einer da ist und seine letzten vier Zeichen – nie der Schlüssel selbst. */
    async stand(anbieter = einstLesen().anbieter) {
      const s = await schluesselHolen(anbieter);
      return {
        da: Boolean(s.wert),
        ende: s.wert ? schluesselEnde(s.wert) : '',
        dauerhaft: u.dauerhaft,
        ...(s.fehler ? { fehler: s.fehler } : {}),
      };
    },
    async speichern(
      roh: string,
      anbieter = einstLesen().anbieter,
    ): Promise<{ ok: true } | { ok: false; grund: string }> {
      const f = anbieterVon(anbieter).schluesselForm(roh);
      if (!f.ok) return f;
      const hex = geheimnis(true);
      if (!hex) return { ok: false, grund: 'Auf diesem Gerät lässt sich der Schlüssel nicht sicher ablegen.' };
      try {
        const alle = (lesen(SCHLUESSEL, lager()) || {}) as Record<string, unknown>;
        alle[anbieter] = await zu(hex, 'geraet', `schluessel-${anbieter}`, f.wert);
        return schreiben(SCHLUESSEL, alle, lager())
          ? { ok: true }
          : { ok: false, grund: 'Der Schlüssel ließ sich nicht ablegen (Speicher voll oder gesperrt).' };
      } catch {
        return { ok: false, grund: 'Der Schlüssel ließ sich nicht verschließen.' };
      }
    },
    loeschen(anbieter = einstLesen().anbieter) {
      for (const wo of [u.speicher, u.sitzung]) {
        const alle = (lesen(SCHLUESSEL, wo) || {}) as Record<string, unknown>;
        if (anbieter in alle) {
          delete alle[anbieter];
          schreiben(SCHLUESSEL, alle, wo);
        }
      }
    },
  };

  // ── Profil „Meine Angaben“ im Format der Familienakte, verschlossen mit dem Geheimnis dieses Geräts ──
  async function profilHolen(m: MaskeTeile): Promise<unknown | null> {
    return profilLesen(u.speicher, m);
  }
  async function profilSichern(m: MaskeTeile, p: unknown): Promise<boolean> {
    const hex = geheimnis(true);
    if (!hex) return false;
    return schreiben(PROFIL, await zu(hex, 'geraet', 'profil', m.profil.alsText(p)));
  }
  /** Die erste beiseitegelegte Fassung, die sich (wieder) öffnen lässt. */
  async function kopieFinden(m: MaskeTeile): Promise<{ roh: string; zeilen: ProfilZeile[] } | null> {
    for (const roh of kopienLesen(u.speicher))
      try {
        const p = await oeffnen(u.speicher, m, roh);
        if (p) return { roh, zeilen: m.profil.zeilen(p) };
      } catch {
        // Bleibt liegen, bis sie sich öffnen lässt.
      }
    return null;
  }
  const profil = {
    /** Die Einträge und was davon freigegeben ist. `da: false`, solange die Maske fehlt. */
    async lesen(): Promise<{
      da: boolean;
      /** Gespeichert, aber nicht zu öffnen. */
      zu?: boolean;
      /** Beiseitegelegte Angaben lassen sich wieder öffnen. */
      kopie?: boolean;
      /** Es liegen beiseitegelegte Angaben da, lesbar oder nicht. */
      alteKopien?: number;
      zeilen: Array<ProfilZeile & { frei: boolean }>;
      frei: string[];
    }> {
      const m = await u.maske(),
        frei = freiLesen();
      if (!m) return { da: false, zeilen: [], frei };
      let p: unknown;
      try {
        p = await profilHolen(m);
      } catch {
        return { da: true, zu: true, alteKopien: kopienLesen(u.speicher).length, zeilen: [], frei };
      }
      const zeilen = p ? m.profil.zeilen(p) : [];
      return {
        da: true,
        kopie: Boolean(await kopieFinden(m)),
        alteKopien: kopienLesen(u.speicher).length,
        zeilen: zeilen.map((z) => ({ ...z, frei: frei.some((f) => gleich(f, z.anzeige)) })),
        frei,
      };
    },
    async anlegen(
      art: ProfilArt,
      anzeige: string,
      schreibweisen: string[],
    ): Promise<{ ok: true } | { ok: false; grund: string }> {
      const name = anzeige.replace(/\s+/g, ' ').trim();
      if (name.length < 2) return { ok: false, grund: 'Bitte einen Namen eintragen.' };
      const m = await u.maske();
      if (!m) return { ok: false, grund: OHNE_MASKE };
      let p: unknown;
      try {
        p = (await profilHolen(m)) ?? (await m.profil.neu());
      } catch (e) {
        // Nie still überschreiben, was sich nur gerade nicht öffnen lässt.
        return { ok: false, grund: e instanceof ProfilZu ? PROFIL_ZU : 'Das Profil ließ sich nicht ablegen.' };
      }
      const weitere = [
        ...new Set(schreibweisen.map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.length >= 3)),
      ];
      return (await profilSichern(m, m.profil.anlegen(p, art, name, weitere)))
        ? { ok: true }
        : { ok: false, grund: 'Das Profil ließ sich nicht ablegen.' };
    },
    /** Nicht lesbare Angaben beiseitelegen und leer anfangen; nur nach einem Ja der Person. Gelöscht wird nichts: erst wenn die Kopie
     *  liegt, wird der Platz frei. */
    neuAnfangen(): boolean {
      const roh = u.speicher.getItem(PROFIL);
      if (roh === null || roh === 'null') return true;
      const kopien = kopienLesen(u.speicher);
      if (!kopien.includes(roh) && !schreiben(PROFIL_KOPIE, [roh, ...kopien])) return false;
      return kopienLesen(u.speicher).includes(roh) && schreiben(PROFIL, null);
    },
    /** Alle beiseitegelegten Angaben endgültig löschen; nur nach einem Ja der Person. */
    kopienLoeschen(): boolean {
      try {
        u.speicher.removeItem(PROFIL_KOPIE);
      } catch {
        return false;
      }
      return !kopienLesen(u.speicher).length;
    },
    /** Beiseitegelegte Angaben zurückholen: sie kommen zu den jetzigen dazu, Gleiches nicht doppelt. */
    async zurueckholen(): Promise<{ ok: true } | { ok: false; grund: string }> {
      const m = await u.maske();
      if (!m) return { ok: false, grund: OHNE_MASKE };
      try {
        const alt = await kopieFinden(m);
        if (!alt) return { ok: false, grund: PROFIL_ZU };
        let p = (await profilHolen(m)) ?? (await m.profil.neu());
        for (const z of alt.zeilen) {
          const da = m.profil
            .zeilen(p)
            .some(
              (x) =>
                x.art === z.art &&
                gleich(x.anzeige, z.anzeige) &&
                z.schreibweisen.every((s) => x.schreibweisen.some((y) => gleich(s, y))),
            );
          if (!da) p = m.profil.anlegen(p, z.art, z.anzeige, z.schreibweisen);
        }
        if (!(await profilSichern(m, p))) return { ok: false, grund: 'Das Profil ließ sich nicht ablegen.' };
        schreiben(
          PROFIL_KOPIE,
          kopienLesen(u.speicher).filter((x) => x !== alt.roh),
        );
        return { ok: true };
      } catch (e) {
        return { ok: false, grund: e instanceof ProfilZu ? PROFIL_ZU : 'Das Profil ließ sich nicht ablegen.' };
      }
    },
    async entfernen(id: string): Promise<boolean> {
      const m = await u.maske();
      if (!m) return false;
      const p = await profilHolen(m);
      return p ? profilSichern(m, m.profil.entfernen(p, id)) : false;
    },
  };
  /** Hat die Maske für die Sprache des Dokuments oder des Textes keine Regeln? */
  function fremdeSprache(text: string, ohneDokument: boolean): boolean {
    let ganz = '';
    try {
      if (!ohneDokument)
        ganz = u.dokument
          .dokumentTeile()
          .teile.map((t) => t.text)
          .join('\n');
    } catch {
      // Ohne lesbares Dokument zählt nur der Text.
    }
    return Boolean(spracheOhneRegeln(text) || spracheOhneRegeln(ganz));
  }
  /** Das Tor für einen Auftrag. `mitFrei: false` für den Kopierweg (Freigaben gelten nur direkt). */
  async function torBauen(
    mitFrei: boolean,
    gedaechtnis = neuesGedaechtnis(),
  ): Promise<{ tor: Tor; teile: MaskeTeile; sicht: MaskeProfilSicht } | null> {
    const m = await u.maske();
    if (!m) return null;
    const sicht = m.profil.maske(await profilHolen(m));
    const { teile, ganz } = dokumentText();
    const gefunden = new Set<string>();
    const neu = [
      ...namenImDokument(teile, m.tor(sicht, []).verdecken, true, gefunden),
      ...sicher(() => [
        ...angabenAusTabelle(teile, gefunden),
        ...angabenAusText(ganz, gefunden),
        ...fremdeAngaben(ganz).map((f) => f.wert),
      ]),
    ];
    const personen = [...new Set([...sicht.personen, ...neu])],
      orte = [...gefunden].filter((w) => !personen.includes(w));
    // Das Netz lernt aus dem Dokument nur, was 0.1.18 daraus gelernt hätte.
    const lernt = m.netz?.(sicht, [], neuesGedaechtnis());
    const netzPersonen = lernt
      ? [...namenImDokument(teile, (t) => lernt(t)), ...sicher(() => netzAngaben(teile, ganz))]
      : [];
    const netz = {
      profil: { ...sicht, personen: [...new Set([...sicht.personen, ...netzPersonen])] },
      gedaechtnis,
    };
    return {
      tor: m.tor({ ...sicht, personen, orte }, mitFrei ? freiLesen() : [], netz),
      teile: m,
      sicht: { ...sicht, personen, orte },
    };
  }
  /** Namen, die erst das offene Dokument verrät („Frau …“, Empfängerzeile): sie gelten auch für die Frage, den Dokumentnamen
   *  und Meldungen, wo sie ohne Anrede stehen. Gerechnet wird nur auf dem Gerät; hinaus geht davon nichts. */
  function namenImDokument(
    teile: Teil[],
    verdecken: (text: string, map: Record<string, string>) => { map: Record<string, string> },
    /** Auch Anschriften und Geburtstage: beim Vorlesen steht „[Absatz 3]“ zwischen Straße und Ort, ein Suchtreffer kommt ganz ohne seine
     *  Nachbarzeilen (Fund der Privaten Akte, 23.12.2026). Nicht für das Netz, das lernte nur Namen. */
    alles = false,
    orte?: Set<string>,
  ): string[] {
    return sicher(() => {
      // In Stücken: die Rechenzeit der Maske wächst sonst mit dem Quadrat der Länge (330.000 Zeichen: 7 s am Stück).
      let map: Record<string, string> = {},
        stueck = '';
      const rechnen = () => {
        // Hält die Maske ein Stück zurück, bleibt das schon Gelernte.
        if (stueck) map = { ...map, ...verdecken(stueck, map).map };
        stueck = '';
      };
      // Zellen je Wert einmal. Absätze alle: fehlte die zweite „25813 Husum“, bliebe die Straße darüber lesbar.
      const zellen = teile.length > 0 && /^[A-Z]{1,3}\d+$/.test(teile[0].ort),
        texte = teile.map((t) => t.text);
      for (const z of alles && !zellen ? texte : new Set(texte)) {
        if (stueck.length + z.length > NAMEN_STUECK) rechnen();
        stueck += `${z}\n`;
      }
      rechnen();
      return Object.entries(map)
        .filter(
          ([token, wert]) =>
            (alles ? /^⟦(?:NAME|PERSON|ADRESSE|ORT|GEBURTSDATUM)-\d+⟧$/ : /^⟦(?:NAME|PERSON)-\d+⟧$/).test(token) &&
            !wert.includes('⟦') &&
            !(orte && istOrtsangabe(token, wert) && orte.add(wert)),
        )
        .map(([, wert]) => wert);
    });
  }
  function dokumentText(): { teile: Teil[]; ganz: string } {
    try {
      const { teile } = u.dokument.dokumentTeile();
      return { teile, ganz: teile.map((t) => t.text).join('\n') };
    } catch {
      return { teile: [], ganz: '' };
    }
  }
  const sicher = (tun: () => string[]): string[] => {
    try {
      return tun();
    } catch {
      return [];
    }
  };

  // ── Ein Gespräch: Verlauf, Zuordnung der Platzhalter, Karten und Protokoll leben nur, solange die Seite offen ist ──
  function gespraech() {
    let verlauf: Parameters<typeof auftragFahren>[0]['verlauf'] = [],
      map: Record<string, string> = {},
      vorschlagZahl = 0,
      verlaufOffen = false,
      laeuft = false;
    const spracheErlaubt = new Set<string>();
    const gedaechtnis = neuesGedaechtnis();
    const bereit = new Map<string, { karte: Karte; vorschlag: Vorschlag; auftrag: string }>();
    const protokoll: GesehenEintrag[] = [];
    /** Steht im alten Verlauf etwas lesbar, das jetzt verdeckt gehört (Freigabe zurückgenommen, Angabe später eingetragen, Name erst jetzt
     *  verraten)? Dann ginge es mit jeder Frage noch einmal hinaus. */
    const verlaufVerraet = (sicht: MaskeProfilSicht, bekannt: Record<string, string>) => {
      const frei = freiLesen(),
        lesbar = [...sicht.stellen, ...(sicht.nieVerdecken || []), ...frei].map((x) =>
          glaetten(x).toLocaleLowerCase('de'),
        );
      const altText = glaetten(texteAus(verlauf).join('\n')),
        alt = altText.toLocaleLowerCase('de');
      const geheim = [
        ...sicht.personen,
        ...(sicht.feste || []).flatMap((x) => x.werte),
        ...Object.entries(bekannt).flatMap(([k, w]) => (istOrtsangabe(k, w) ? [] : [w])),
      ];
      const orte = [
        ...(sicht.orte || []),
        ...Object.entries(bekannt).flatMap(([k, w]) => (istOrtsangabe(k, w) ? [w] : [])),
      ];
      if (orte.some((w) => !lesbar.some((x) => x.includes(w.toLocaleLowerCase('de'))) && ortLesbar(altText, w)))
        return true;
      // Auch Teile eines Namens: stand vorher nur „Sandmoor“ da und die Frage nennt jetzt „Kira Sandmoor“, ist derselbe Mensch gemeint.
      const teile = begriffeVon(
        { personen: geheim, stellen: [...sicht.stellen, ...(sicht.nieVerdecken || [])] },
        frei,
      ).filter((b) => b.art === 'NAME' && b.teil !== undefined);
      if (teile.some((b) => ganzesWort(b.wert, b.wert.length > 2).test(altText))) return true;
      return geheim.some((w) => {
        const k = glaetten(w).trim().toLocaleLowerCase('de');
        if (k.length < 3 || lesbar.some((x) => x.includes(k))) return false;
        return ganzesWort(k).test(alt);
      });
    };
    const nachtragen = (auftrag: string, was: string) => protokoll.find((x) => x.id === auftrag)?.geaendert.push(was);

    return {
      get laeuft() {
        return laeuft;
      },
      /** Ein Auftrag: eine Frage, bis die Antwort da ist. Wirft nicht; jedes Ende steht im Ergebnis. */
      async fragen(frage: string, w: FrageWahl = {}): Promise<FrageErgebnis> {
        const e = einstLesen(),
          modus = modusLesen(),
          heute = tagVon(jetzt());
        const fehler = (meldung: string): FrageErgebnis => ({
          ende: 'fehler',
          antwort: '',
          meldung,
          hinweise: [],
          gelesen: [],
          gesperrt: [],
          karten: [],
          eur: 0,
          eurText: eurGenau(0),
          bilder: 0,
        });
        if (laeuft) return fehler('Ein Auftrag läuft noch.');
        const s = await schluesselHolen(e.anbieter);
        if (!s.wert) return fehler(s.fehler || 'Es ist noch kein Schlüssel eingetragen.');
        if (!anbieterVon(e.anbieter).eu && !e.euOk)
          return fehler('Der Anbieter ist noch nicht bestätigt (Einstellungen).');
        const programm = u.dokument.programm();
        if (!programm) return fehler('Es ist kein Dokument offen.');
        laeuft = true;
        try {
          const t = await torBauen(true, gedaechtnis);
          if (!t) return fehler(OHNE_MASKE);
          const { tor, teile, sicht } = t;
          const dok = w.ohneDokument ? '' : u.dokument.dokumentName();
          if (modus === 'maske' && !spracheErlaubt.has(dok) && fremdeSprache(frage, Boolean(w.ohneDokument))) {
            if (!(await w.sprache?.(SPRACHE_FRAGE))) return fehler(SPRACHE_NEIN);
            spracheErlaubt.add(dok);
          }
          // Der Name des Dokuments kann ein Name sein: mit Maske geht er nur verdeckt in die Lage – und gar nicht, wenn danach
          // noch etwas im Klartext stünde oder er nach Gesundheit aussieht.
          const name = w.ohneDokument ? '' : u.dokument.dokumentName();
          let nameHinaus = '';
          if (name && !teile.gesundheit(name)) {
            if (modus === 'maske') {
              const v = tor.verdecken(name, map);
              if (!v.leck) {
                nameHinaus = v.text;
                map = v.map;
              }
            } else nameHinaus = Object.keys(map).length && tor.klartext ? tor.klartext(name) : name;
          }
          // Klartext aus „offen“ geht nach dem Umschalten auf die Maske nicht noch einmal mit: die KI beginnt neu.
          // Was erst diese Frage als Name verrät, zählt schon mit: sonst ginge der alte Verlauf noch einmal lesbar mit.
          const bekannt = modus === 'maske' ? tor.verdecken(frage, map).map : map;
          const neuAnfang = modus === 'maske' && verlauf.length > 0 && (verlaufOffen || verlaufVerraet(sicht, bekannt));
          if (neuAnfang) {
            verlauf = [];
            verlaufOffen = false;
          }
          const aus = WERKZEUG_TAFEL.filter((x) => !werkzeugAn(x.name, e.werkzeuge)).map((x) => x.name);
          const lage = [
            `Datum heute: ${heute} (${WOCHENTAG[jetzt().getDay()]})`,
            `geöffnet: ${PROGRAMM_LAGE[programm]}`,
            w.ohneDokument
              ? 'die Person hat das offene Dokument für diese Frage abgewählt'
              : `Dokument: ${nameHinaus || 'ohne Namen'}`,
            w.ohneDokument ? '' : `markiert: ${u.dokument.istMarkiert() ? 'ja' : 'nein'}`,
            aus.length ? `ausgeschaltete Werkzeuge: ${aus.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join(' · ');
          const abgewaehlt = async () => ({
            stuecke: [],
            gesperrt: [],
            leer: 'Die Person hat das offene Dokument für diese Frage abgewählt.',
          });
          const ausfuehrer = w.ohneDokument
            ? {
                dokument_lesen: abgewaehlt,
                markierung_lesen: abgewaehlt,
                bereich_lesen: abgewaehlt,
                zaehlen: abgewaehlt,
                suchen: abgewaehlt,
              }
            : baueAusfuehrer({
                quelle: u.dokument,
                gesundheit: teile.gesundheit,
                ...(w.freigabe ? { gesundheitFragen: w.freigabe } : {}),
              });
          const tag = tagLesen();
          const id = `K${jetzt().getTime().toString(36).toUpperCase()}`;
          const r = await auftragFahren({
            bote: u.bote(e.anbieter, s.wert),
            modell: e.modell as ModellId,
            modus,
            verlauf,
            map,
            frage,
            lage,
            ausfuehrer,
            tor,
            // Ohne Prüfliste meldet der Prüfer „UNGEPRUEFT“: dann geht nichts aus dem Dokument hinaus.
            anweisung: beideFassungen(teile.anweisung(await u.pruefliste())),
            zuschnitt: { werkzeuge: werkzeugeAn(e.werkzeuge) },
            grenzeAuftragEur: e.grenzen.jeAuftragEur,
            tagRestEur: Math.max(0, e.grenzen.jeTagEur - tag.eur),
            ...(w.weiter ? { weiter: w.weiter } : {}),
            aufSchritt: (x) => w.aufSchritt?.({ werkzeug: x.werkzeug }),
            ...(w.signal ? { signal: w.signal } : {}),
            ...(w.bilder?.length ? { bilder: w.bilder } : {}),
            vorschlagPruefen: w.ohneDokument
              ? () => ({ ok: false, grund: 'Die Person hat das offene Dokument für diese Frage abgewählt.' })
              : u.dokument.vorschlagPruefen,
            vorschlagZahl,
            id,
            jetzt: () => jetzt().getTime(),
          });
          verlauf = r.verlauf;
          if (modus === 'offen' && r.ende === 'fertig') verlaufOffen = true;
          map = r.map;
          vorschlagZahl += r.vorschlaege.length;
          const karten = r.vorschlaege.map((v) => {
            const karte = karteVon(v);
            bereit.set(v.nr, { karte, vorschlag: v, auftrag: id });
            return karte;
          });
          schreiben(TAG, tagesStandPlus(tag, r.protokoll.eur));
          protokoll.unshift({
            id,
            zeit: jetzt().getTime(),
            frage,
            modus,
            modell: e.modell,
            ende: r.ende,
            eur: r.protokoll.eur,
            bilder: r.protokoll.bilder || 0,
            geaendert: [],
            schritte: r.protokoll.schritte.map((x) => ({ werkzeug: x.werkzeug, eingabe: x.eingabe, hinaus: x.hinaus })),
          });
          if (protokoll.length > 30) protokoll.length = 30;
          const sp = spur(r.protokoll.schritte);
          return {
            ende: r.ende,
            antwort: r.antwort,
            ...(r.meldung ? { meldung: r.meldung } : {}),
            hinweise: neuAnfang ? [NEU_ANGEFANGEN, ...r.hinweise] : r.hinweise,
            gelesen: sp.gelesen,
            gesperrt: sp.gesperrt,
            karten,
            eur: r.protokoll.eur,
            eurText: eurGenau(r.protokoll.eur),
            bilder: r.protokoll.bilder || 0,
          };
        } catch (err) {
          return fehler(fehlerSatz(err));
        } finally {
          laeuft = false;
        }
      },
      /** Die EINE Stelle, an der sich das Dokument ändert – gerufen vom Tipp auf den Knopf der Karte. */
      async bestaetigen(
        nr: string,
        signal?: AbortSignal,
      ): Promise<{ ok: true; karte: Karte } | { ok: false; grund: string }> {
        const b = bereit.get(nr);
        if (!b || b.karte.stand !== 'offen') return { ok: false, grund: 'Diesen Vorschlag gibt es nicht mehr.' };
        try {
          b.karte.erledigt = await u.dokument.anwenden(b.vorschlag, signal);
          b.karte.stand = 'erledigt';
          nachtragen(b.auftrag, `${nr} bestätigt`);
          return { ok: true, karte: b.karte };
        } catch (e) {
          return { ok: false, grund: e instanceof Error ? e.message : String(e) };
        }
      },
      verwerfen(nr: string) {
        const b = bereit.get(nr);
        if (b && b.karte.stand === 'offen') {
          b.karte.stand = 'verworfen';
          nachtragen(b.auftrag, `${nr} verworfen`);
        }
        return b?.karte || null;
      },
      karte: (nr: string) => bereit.get(nr)?.karte || null,
      /** „Wer ist wer?“ – die Zuordnung dieses Gesprächs. Geht nie hinaus. */
      werIstWer() {
        const frei = freiLesen();
        return Object.entries(map)
          .sort(([a], [b]) => a.localeCompare(b, 'de', { numeric: true }))
          .map(([token, wert]) => ({ token, wert, frei: frei.some((f) => gleich(f, wert)) }));
      },
      /** „Was hat die KI gesehen?“ – genau der Text, der hinausging, je Auftrag (nur solange die Seite offen ist). */
      gesehen: () => protokoll,
      /** Was hinter einem Platzhalter steht – nur für die Anzeige auf dem Gerät (Tipp auf Gelb). */
      hinter: (token: string) => map[token] || '',
      leer: () => verlauf.length === 0,
    };
  }

  // ── „Kopieren und einfügen“: für jede KI, ohne Netz und ohne Schlüssel. Derselbe Weg durch die Maske, ohne Freigaben. ──
  let kopieMap: Record<string, string> = {},
    kopieGesendet = '';
  const kopie = {
    async auftrag(
      text: string,
      mitMaske: boolean,
      mitMarkierung = true,
      sprache?: (frage: string) => boolean | Promise<boolean>,
    ): Promise<{ ok: true; text: string } | { ok: false; grund: string }> {
      let klar = text.trim();
      if (!klar) return { ok: false, grund: 'Der Auftrag ist leer.' };
      if (mitMarkierung) {
        let markiert = '';
        try {
          const m = u.dokument.markierung();
          markiert = m.teile.map((t) => (m.programm === 'tabelle' ? `[${t.ort}]\n${t.text}` : t.text)).join('\n');
        } catch {
          markiert = '';
        }
        if (markiert.trim()) klar += `\n\nMarkierter Text:\n${markiert}`;
      }
      if (!mitMaske) {
        kopieMap = {};
        kopieGesendet = klar;
        return { ok: true, text: klar };
      }
      if (fremdeSprache(klar, true) && !(await sprache?.(SPRACHE_FRAGE)))
        return { ok: false, grund: SPRACHE_NEIN.replace('Es ging nichts hinaus', 'Es wurde nichts kopiert') };
      let t: Awaited<ReturnType<typeof torBauen>>;
      try {
        t = await torBauen(false);
      } catch (e) {
        return { ok: false, grund: fehlerSatz(e) };
      }
      if (!t) return { ok: false, grund: OHNE_MASKE.replace('geht nichts hinaus', 'wird nichts kopiert') };
      const v = t.tor.verdecken(klar, {});
      if (v.leck) return { ok: false, grund: `„${v.leck}“ ließ sich nicht verdecken. So wird nichts kopiert.` };
      kopieMap = v.map;
      kopieGesendet = v.text;
      const kopf = Object.keys(v.map).length
        ? 'Hinweis: Namen und Nummern sind durch Platzhalter wie ⟦NAME-1⟧ ersetzt. Schreibe sie genau so wieder hin und erfinde keine neuen.\n\n'
        : '';
      return { ok: true, text: kopf + v.text };
    },
    async zurueck(antwort: string): Promise<{ text: string; hinweise: string[] }> {
      if (!Object.keys(kopieMap).length) return { text: antwort, hinweise: [] };
      const t = await torBauen(false);
      if (!t) return { text: antwort, hinweise: ['Die Maske ließ sich nicht laden.'] };
      const r = t.tor.zurueck(antwort, kopieMap, kopieGesendet);
      return { text: r.text, hinweise: t.tor.pruefen(antwort, r.text, kopieMap, kopieGesendet) };
    },
    /** Was hinter einem Platzhalter des kopierten Auftrags steht (nur für die Anzeige auf dem Gerät). */
    hinter: (token: string) => kopieMap[token] || '',
  };

  return {
    anbieter: ANBIETER.map((a) => ({
      id: a.id,
      name: a.name,
      firma: a.firma,
      eu: a.eu,
      schluesselSeite: a.schluesselSeite,
      modelle: a.modelle,
      vorgabe: a.vorgabe,
    })),
    einst: { lesen: einstLesen, schreiben: einstSchreiben },
    /** Werkzeugliste zum Abhaken (F12): was an ist, und der Schalter je Werkzeug. */
    werkzeuge: {
      liste: () => {
        const w = einstLesen().werkzeuge;
        return WERKZEUG_TAFEL.map((x) => ({ name: x.name, titel: x.titel, an: werkzeugAn(x.name, w) }));
      },
      setzen(name: string, an: boolean) {
        if (WERKZEUG_TAFEL.some((x) => x.name === (name as WerkzeugName)))
          einstSchreiben({ werkzeuge: { ...einstLesen().werkzeuge, [name]: an === true } });
      },
    },
    modus: {
      lesen: modusLesen,
      schreiben: (m: 'maske' | 'offen') => {
        schreiben(MODUS, m === 'offen' ? 'offen' : 'maske');
      },
    },
    schluessel,
    tag: () => tagLesen(),
    euro: (eur: number) => eurGenau(eur),
    euroGrenze: (eur: number) => eurText(eur),
    frei: { lesen: freiLesen, setzen: freiSetzen },
    profil,
    gespraech,
    kopie,
    /** Ist die Maske eingebaut? Das Fenster sagt es, bevor jemand eine Frage schreibt. */
    maskeDa: async () => Boolean(await u.maske()),
    programm: () => u.dokument.programm(),
    dokumentName: () => u.dokument.dokumentName(),
  };
}
export type Bruecke = ReturnType<typeof bruecke>;
export type Gespraech = ReturnType<Bruecke['gespraech']>;
