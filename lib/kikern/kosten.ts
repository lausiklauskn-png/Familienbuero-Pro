// Familienbüro Pro: KI-Kern · Kosten. Übernommen aus der Privaten Akte src/kikern/kosten.ts @ 385d391 (siehe HERKUNFT.md), unverändert bis auf diesen Kopf.
// Was ein Auftrag gekostet hat, wird aus der Antwort der API gerechnet (usage) – nie vorab geschätzt.
// Reine Rechnung: kein Netz, kein DOM, keine Uhr aus der Umgebung (Probe test/unit/kikern.test.ts).
//
// Währung wie in KimHub (schicht/kosten.mjs): die Preise stehen in Dollar; ein Dollar wird wie ein Euro gerechnet.
// Das ist eher zu viel als zu wenig – die Grenze greift damit eher zu früh als zu spät. Kein erfundener Wechselkurs.
//
// Benannte Abweichung vom Plan („Token-Rechner aus KimHub mit Pin“): die Tabelle dort kennt die Modelle 5.5 nicht und
// rechnet das Lesen aus dem Zwischenspeicher für alle Modelle gleich. Darum hier eine eigene, kleine Tabelle mit Stand.

export const PREISE_STAND = '2026-11-03';
export const PREISE_QUELLE = 'Preisliste von Anthropic (eigene API), Dollar je Million Token';

export type Preis = {
  name: string;
  /** Dollar je Million Token: Eingabe, Ausgabe. */
  ein: number;
  aus: number;
  /** Faktor auf den Eingabepreis: aus dem Zwischenspeicher gelesen / in den Zwischenspeicher geschrieben (5 Minuten). */
  cacheLesen: number;
  cacheSchreiben: number;
  /** Zweite Preisstufe ab so vielen Eingabe-Token in einer Anfrage (nur Haiku 5.5). */
  langAb?: number;
  einLang?: number;
  ausLang?: number;
};

/** Modelle, die die App anbietet (waehlbar: true), und die, auf die Anthropic bei einer Ablehnung ausweichen darf. */
export const PREISE: Record<string, Preis & { waehlbar?: boolean; fallback?: boolean }> = {
  'claude-opus-5-5': {
    name: 'Opus 5.5',
    ein: 4,
    aus: 20,
    cacheLesen: 0.05,
    cacheSchreiben: 1.25,
    waehlbar: true,
    fallback: true,
  },
  'claude-sonnet-5-5': {
    name: 'Sonnet 5.5',
    ein: 2,
    aus: 10,
    cacheLesen: 0.05,
    cacheSchreiben: 1.25,
    waehlbar: true,
    fallback: true,
  },
  'claude-haiku-5-5': {
    name: 'Haiku 5.5',
    ein: 0.1,
    aus: 0.5,
    cacheLesen: 0.1,
    cacheSchreiben: 1.25,
    langAb: 100_000,
    einLang: 0.5,
    ausLang: 2.5,
    waehlbar: true,
  },
  'claude-opus-5': { name: 'Opus 5', ein: 5, aus: 25, cacheLesen: 0.1, cacheSchreiben: 1.25 },
  'claude-opus-4-8': { name: 'Opus 4.8', ein: 5, aus: 25, cacheLesen: 0.1, cacheSchreiben: 1.25 },
  'claude-sonnet-5': { name: 'Sonnet 5', ein: 2, aus: 10, cacheLesen: 0.1, cacheSchreiben: 1.25 },
};

export type ModellId = 'claude-opus-5-5' | 'claude-sonnet-5-5' | 'claude-haiku-5-5';
export const MODELL_VORGABE: ModellId = 'claude-opus-5-5';
export const MODELLE_WAEHLBAR = Object.keys(PREISE).filter((m) => PREISE[m].waehlbar) as ModellId[];
export const istModell = (m: unknown): m is ModellId =>
  typeof m === 'string' && MODELLE_WAEHLBAR.includes(m as ModellId);

/** Unbekanntes Modell: es wird nicht geraten, sondern mit dem teuersten bekannten Preis gerechnet und als unsicher gemeldet. */
const TEUERSTER: Preis = { name: 'unbekannt', ein: 5, aus: 25, cacheLesen: 1, cacheSchreiben: 1.25 };

export type Verbrauch = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};
export type Kosten = {
  usd: number;
  sicher: boolean;
  ein: number;
  aus: number;
  cacheLesen: number;
  cacheSchreiben: number;
  aufrufe: number;
};
export const KEINE_KOSTEN: Kosten = {
  usd: 0,
  sicher: true,
  ein: 0,
  aus: 0,
  cacheLesen: 0,
  cacheSchreiben: 0,
  aufrufe: 0,
};

const zahl = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

/** Kosten eines Verbrauchs auf einem Modell. `sicher: false`, wenn das Modell nicht in der Tabelle steht. */
export function kostenVon(modell: string | null | undefined, v: Verbrauch): Kosten {
  const bekannt = modell ? PREISE[modell] : undefined;
  const p = bekannt || TEUERSTER;
  const ein = zahl(v.input_tokens),
    aus = zahl(v.output_tokens),
    lesen = zahl(v.cache_read_input_tokens),
    schreiben = zahl(v.cache_creation_input_tokens);
  const lang = p.langAb !== undefined && ein + lesen + schreiben > p.langAb;
  const pe = lang && p.einLang !== undefined ? p.einLang : p.ein,
    pa = lang && p.ausLang !== undefined ? p.ausLang : p.aus;
  const usd = ((ein + lesen * p.cacheLesen + schreiben * p.cacheSchreiben) * pe + aus * pa) / 1_000_000;
  return { usd, sicher: Boolean(bekannt), ein, aus, cacheLesen: lesen, cacheSchreiben: schreiben, aufrufe: 1 };
}

export const kostenPlus = (a: Kosten, b: Kosten): Kosten => ({
  usd: a.usd + b.usd,
  sicher: a.sicher && b.sicher,
  ein: a.ein + b.ein,
  aus: a.aus + b.aus,
  cacheLesen: a.cacheLesen + b.cacheLesen,
  cacheSchreiben: a.cacheSchreiben + b.cacheSchreiben,
  aufrufe: a.aufrufe + b.aufrufe,
});

type Durchgang = Verbrauch & { type?: string; model?: string | null };
/** Kosten einer Antwort der API. Ist Anthropic auf ein anderes Modell ausgewichen, zählt jeder Durchgang mit seinem Modell
 *  (usage.iterations); sonst der Verbrauch der Antwort auf ihrem Modell. */
export function kostenAusAntwort(antwort: {
  model?: string | null;
  usage?: (Verbrauch & { iterations?: Durchgang[] | null }) | null;
}): Kosten {
  const u = antwort.usage || {};
  const d = Array.isArray(u.iterations) ? u.iterations : [];
  if (d.some((x) => x?.type === 'fallback_message')) {
    return d.reduce((summe, x) => kostenPlus(summe, { ...kostenVon(x.model || antwort.model, x), aufrufe: 0 }), {
      ...KEINE_KOSTEN,
      aufrufe: 1,
    });
  }
  return kostenVon(antwort.model, u);
}

/** Dollar → Euro für Anzeige und Grenzen: 1 zu 1 (siehe Kopf). */
export const eurVon = (usd: number) => usd;
export const eurText = (eur: number) =>
  `${(Math.max(0, Math.ceil(eur * 100 - 1e-9)) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
/** Für die Liste der Aufträge und die Tagessumme: unter 10 Cent mit drei Stellen (0,003 €), damit die einzelnen Beträge zur
 *  Summe passen (Klaus 01.12.2026, Gerätetest der Familienakte). Nicht aufgerundet; die Grenzen zeigt weiter eurText. */
export const eurGenau = (eur: number) => {
  const e = Math.max(0, Number.isFinite(eur) ? eur : 0),
    n = e < 0.1 ? 3 : 2;
  return `${e.toLocaleString('de-DE', { minimumFractionDigits: n, maximumFractionDigits: n })} €`;
};

// ── Grenzen (Klaus 01.12.2026, F3 und F9: je Auftrag und je Tag, in den Einstellungen änderbar) ──────────────────────
export type Grenzen = { jeAuftragEur: number; jeTagEur: number };
export const GRENZEN_VORGABE: Grenzen = { jeAuftragEur: 0.5, jeTagEur: 5 };
export const GRENZE_MIN = 0.05,
  GRENZE_MAX = 100;

/** Liest gespeicherte Grenzen; alles Unbrauchbare fällt auf die Vorgabe (nie auf „keine Grenze“). */
export function grenzenLesen(roh: unknown): Grenzen {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Partial<Grenzen>;
  const eine = (v: unknown, vorgabe: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= GRENZE_MIN && v <= GRENZE_MAX
      ? Math.round(v * 100) / 100
      : vorgabe;
  return {
    jeAuftragEur: eine(r.jeAuftragEur, GRENZEN_VORGABE.jeAuftragEur),
    jeTagEur: eine(r.jeTagEur, GRENZEN_VORGABE.jeTagEur),
  };
}

/** Tagessumme: nur Beträge, kein Inhalt. Ein neuer Tag beginnt bei null. */
export type TagesStand = { tag: string; eur: number; auftraege: number };
export const tagVon = (jetzt: Date) =>
  `${jetzt.getFullYear()}-${String(jetzt.getMonth() + 1).padStart(2, '0')}-${String(jetzt.getDate()).padStart(2, '0')}`;
export function tagesStandLesen(roh: unknown, heute: string): TagesStand {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Partial<TagesStand>;
  if (r.tag !== heute) return { tag: heute, eur: 0, auftraege: 0 };
  return { tag: heute, eur: zahl(r.eur), auftraege: Math.floor(zahl(r.auftraege)) };
}
export const tagesStandPlus = (s: TagesStand, eur: number): TagesStand => ({
  tag: s.tag,
  eur: s.eur + zahl(eur),
  auftraege: s.auftraege + 1,
});
