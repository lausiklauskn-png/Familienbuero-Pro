// Familienbüro Pro: KI-Kern · Werkzeuge: was die KI bei der App anfragen darf. Die App führt sie aus, nicht die KI.
// Bauweise aus der Privaten Akte src/kikern/werkzeuge.ts @ 385d391 (siehe HERKUNFT.md); die Liste ist die des Familienbüros
// (Klaus 01.12.2026: lesen, zählen, Inhalt suchen – auch in einer importierten PDF –, markieren, unterstreichen).
// Eine Liste, eine Stelle: was hier nicht steht, kann die KI nicht aufrufen. LESEND führt der Lauf aus. VORSCHLAG führt er
// NICHT aus: daraus wird eine Karte, und erst der Tipp des Nutzers an der Karte ändert das Dokument.
// Kein Werkzeug löscht, speichert oder sendet.
import type Anthropic from '@anthropic-ai/sdk';

export type LeseName = 'dokument_lesen' | 'markierung_lesen' | 'bereich_lesen' | 'zaehlen' | 'suchen';
export type VorschlagName =
  | 'text_vorschlagen'
  | 'zellen_vorschlagen'
  | 'hervorheben_vorschlagen'
  | 'kommentar_vorschlagen'
  | 'folientext_vorschlagen';
export type WerkzeugName = LeseName | VorschlagName;

/** Wie ein Suchwort gemeint ist: ganzes Wort, Wortanfang („alle Wörter mit M“) oder jede Stelle im Text. */
export const SUCH_ARTEN = ['wort', 'wortanfang', 'text'] as const;
export type SuchArt = (typeof SUCH_ARTEN)[number];
/** Wohin ein Textvorschlag gehört. Jede Stelle ist eine einzige: die Markierung, die Schreibmarke oder das Ende. */
export const TEXT_STELLEN = ['markierung_ersetzen', 'an_schreibmarke', 'ans_ende'] as const;
export type TextStelle = (typeof TEXT_STELLEN)[number];
export const HERVORHEBUNGEN = ['markieren', 'unterstreichen'] as const;
export type Hervorhebung = (typeof HERVORHEBUNGEN)[number];

const schema = (properties: Record<string, unknown>, required: string[]) => ({
  type: 'object' as const,
  properties,
  required,
  additionalProperties: false,
});
const suchFelder = {
  suche: {
    type: 'string',
    description: 'Das Wort, der Wortanfang oder die Textstelle, zum Beispiel „Heizkosten“ oder „M“.',
  },
  art: {
    type: 'string',
    enum: [...SUCH_ARTEN],
    description:
      'wort: nur das ganze Wort. wortanfang: jedes Wort, das so beginnt (für „alle Wörter mit M“). text: jede Stelle, auch mitten im Wort.',
  },
};

/** Reihenfolge und Wortlaut sind fest: die Liste steht am Anfang jeder Anfrage und muss im Gespräch gleich bleiben. */
export const WERKZEUGE: Anthropic.Beta.BetaTool[] = [
  // ── lesen ──
  {
    name: 'dokument_lesen',
    description:
      'Gibt den Text des Dokuments zurück, das im Familienbüro gerade offen ist: im Schreibprogramm die Absätze mit ihrer Nummer, in der Tabelle die gefüllten Zellen des offenen Blatts mit ihrer Adresse, im Folienprogramm den Text je Folie. Auch eine importierte PDF ist so lesbar, soweit sie Text trägt (ein Scan ist ein Bild und liefert keinen Text). Rufe es auf, wenn du den Inhalt brauchst. Ist das Dokument sehr lang, kommt der Anfang mit dem Hinweis, wie viel fehlt; dann hilft suchen weiter.',
    strict: true,
    eager_input_streaming: true,
    input_schema: schema({}, []),
  },
  {
    name: 'markierung_lesen',
    description:
      'Gibt zurück, was die Person im offenen Dokument gerade markiert hat: den markierten Text oder die markierten Zellen mit ihrer Adresse. Rufe es auf, wenn die Person „das hier“, „den markierten Absatz“ oder „die Auswahl“ meint. Ist nichts markiert, steht das im Ergebnis.',
    strict: true,
    eager_input_streaming: true,
    input_schema: schema({}, []),
  },
  {
    name: 'bereich_lesen',
    description:
      'Nur in der Tabelle: gibt die Zellen eines Bereichs des offenen Blatts zurück, je mit Adresse, Wert und Formel. Rufe es auf, wenn du bestimmte Zellen brauchst, zum Beispiel vor einer Summe.',
    strict: true,
    eager_input_streaming: true,
    input_schema: schema(
      { bereich: { type: 'string', description: 'Bereich wie „A1:C20“ oder eine einzelne Zelle wie „B7“.' } },
      ['bereich'],
    ),
  },
  {
    name: 'zaehlen',
    description:
      'Zählt im offenen Dokument, wie oft ein Wort, ein Wortanfang oder eine Textstelle vorkommt. Die App zählt selbst und genau; zähle nie von Hand im gelesenen Text. Rufe es auf, wenn die Person fragt, wie oft etwas vorkommt.',
    strict: true,
    eager_input_streaming: true,
    input_schema: schema(suchFelder, ['suche', 'art']),
  },
  {
    name: 'suchen',
    description:
      'Sucht im offenen Dokument nach einem Wort, einem Wortanfang oder einer Textstelle und gibt die Fundstellen mit etwas Umgebung zurück (Absatz, Zelle oder Folie). Auch der Text einer importierten PDF wird so durchsucht. Rufe es auf, wenn die Person etwas im Dokument sucht oder das Dokument zu lang zum Lesen ist. Wenige treffende Wörter finden mehr als ein ganzer Satz.',
    strict: true,
    eager_input_streaming: true,
    input_schema: schema(suchFelder, ['suche', 'art']),
  },
  // ── vorschlagen ──
  {
    name: 'text_vorschlagen',
    description:
      'Schlägt der Person einen Text für das offene Dokument vor (Schreibprogramm). Die App zeigt ihn als Karte; eingefügt wird erst, wenn die Person an der Karte tippt. Stelle: markierung_ersetzen (der markierte Text wird ersetzt – nur wenn etwas markiert ist), an_schreibmarke (an der Stelle der Schreibmarke) oder ans_ende. Schreibe den Text vollständig aus, so wie er im Dokument stehen soll, ohne Vorrede.',
    strict: true,
    eager_input_streaming: true,
    input_schema: schema(
      {
        stelle: { type: 'string', enum: [...TEXT_STELLEN], description: 'Wohin der Text gehört.' },
        text: { type: 'string', description: 'Der ganze Text, wie er im Dokument stehen soll.' },
      },
      ['stelle', 'text'],
    ),
  },
  {
    name: 'zellen_vorschlagen',
    description:
      'Nur in der Tabelle: schlägt Einträge für einzelne Zellen des offenen Blatts vor (Wert oder Formel). Die App zeigt sie als Karte; eingetragen wird erst, wenn die Person an der Karte tippt. Formeln beginnen mit „=“ und nutzen die deutschen Namen der Funktionen (SUMME, MITTELWERT, WENN) mit Semikolon zwischen den Angaben.',
    strict: true,
    eager_input_streaming: true,
    input_schema: schema(
      {
        zellen: {
          type: 'array',
          description: 'Die Zellen, höchstens 50.',
          items: schema(
            {
              zelle: { type: 'string', description: 'Adresse wie „B7“.' },
              eintrag: { type: 'string', description: 'Wert oder Formel, zum Beispiel „=SUMME(B2:B6)“.' },
            },
            ['zelle', 'eintrag'],
          ),
        },
      },
      ['zellen'],
    ),
  },
  {
    name: 'hervorheben_vorschlagen',
    description:
      'Schlägt vor, im offenen Dokument (Schreibprogramm) alle Fundstellen eines Wortes, Wortanfangs oder einer Textstelle farbig zu markieren oder zu unterstreichen. Die App zählt die Stellen und zeigt eine Karte; hervorgehoben wird erst, wenn die Person an der Karte tippt. Der Text selbst ändert sich nicht.',
    strict: true,
    eager_input_streaming: true,
    input_schema: schema(
      {
        ...suchFelder,
        wie: {
          type: 'string',
          enum: [...HERVORHEBUNGEN],
          description: 'markieren: gelb hinterlegen. unterstreichen: Linie darunter.',
        },
      },
      ['suche', 'art', 'wie'],
    ),
  },
  {
    name: 'kommentar_vorschlagen',
    description:
      'Schlägt einen Kommentar am Rand des offenen Dokuments vor (Schreibprogramm). Die App zeigt ihn als Karte; angelegt wird er erst, wenn die Person an der Karte tippt, an der Stelle, die gerade markiert ist. Der Text des Dokuments ändert sich nicht.',
    strict: true,
    eager_input_streaming: true,
    input_schema: schema({ text: { type: 'string', description: 'Der Text des Kommentars.' } }, ['text']),
  },
  {
    name: 'folientext_vorschlagen',
    description:
      'Nur im Folienprogramm: schlägt ein Textfeld für eine Folie vor. Die App zeigt es als Karte; eingefügt wird erst, wenn die Person an der Karte tippt.',
    strict: true,
    eager_input_streaming: true,
    input_schema: schema(
      {
        folie: { type: 'integer', description: 'Nummer der Folie, die erste ist 1.' },
        text: { type: 'string', description: 'Der Text des Textfelds.' },
      },
      ['folie', 'text'],
    ),
  },
];

/** Werkzeuge, die nur lesen. Nur diese führt der Lauf aus. */
export const LESEND: ReadonlySet<string> = new Set<LeseName>([
  'dokument_lesen',
  'markierung_lesen',
  'bereich_lesen',
  'zaehlen',
  'suchen',
]);
/** Werkzeuge, aus denen eine Karte wird. Der Lauf führt sie nicht aus. */
export const VORSCHLAG: ReadonlySet<string> = new Set<VorschlagName>([
  'text_vorschlagen',
  'zellen_vorschlagen',
  'hervorheben_vorschlagen',
  'kommentar_vorschlagen',
  'folientext_vorschlagen',
]);
export const istLesend = (name: string): name is LeseName => LESEND.has(name);
export const istVorschlag = (name: string): name is VorschlagName => VORSCHLAG.has(name);
export const istWerkzeug = (name: string): name is WerkzeugName => WERKZEUGE.some((w) => w.name === name);

/* ══ Werkzeugliste zum Abhaken (Klaus 01.12.2026, F12) ═══════════════════════════════════════════════════════════════════════
 * Der Werkzeugkasten gehört der App, nicht einer KI: nur Angehaktes geht an die KI, den Aufruf eines ausgeschalteten
 * Werkzeugs weist der Lauf ab. Ein Werkzeug, das hier keinen Eintrag hat (jedes künftige), ist aus, bis es jemand anhakt. */
export const WERKZEUG_TAFEL: readonly { name: WerkzeugName; titel: string; abWerk: boolean }[] = [
  { name: 'dokument_lesen', titel: 'Dokument lesen', abWerk: true },
  { name: 'markierung_lesen', titel: 'Markierung lesen', abWerk: true },
  { name: 'bereich_lesen', titel: 'Zellen lesen', abWerk: true },
  { name: 'zaehlen', titel: 'Zählen, wie oft etwas vorkommt', abWerk: true },
  { name: 'suchen', titel: 'Im Dokument suchen', abWerk: true },
  { name: 'text_vorschlagen', titel: 'Text vorschlagen', abWerk: true },
  { name: 'zellen_vorschlagen', titel: 'Zellen vorschlagen', abWerk: true },
  { name: 'hervorheben_vorschlagen', titel: 'Markieren und unterstreichen', abWerk: false },
  { name: 'kommentar_vorschlagen', titel: 'Kommentar vorschlagen', abWerk: false },
  { name: 'folientext_vorschlagen', titel: 'Folientext vorschlagen', abWerk: false },
];
/** Ist das Werkzeug an? Die Wahl der Person gilt; ohne Wahl der Stand ab Werk; ohne Eintrag in der Tafel: aus. */
export function werkzeugAn(name: string, wahl: Record<string, unknown> | null | undefined): boolean {
  const w = wahl && typeof wahl[name] === 'boolean' ? (wahl[name] as boolean) : undefined;
  return w === undefined ? WERKZEUG_TAFEL.find((x) => x.name === name)?.abWerk === true : w;
}
export const werkzeugeAn = (wahl: Record<string, unknown> | null | undefined) =>
  WERKZEUGE.filter((w) => werkzeugAn(w.name, wahl));

export type Eingabe = {
  dokument_lesen: Record<string, never>;
  markierung_lesen: Record<string, never>;
  bereich_lesen: { bereich: string };
  zaehlen: { suche: string; art: SuchArt };
  suchen: { suche: string; art: SuchArt };
  text_vorschlagen: { stelle: TextStelle; text: string };
  zellen_vorschlagen: { zellen: Array<{ zelle: string; eintrag: string }> };
  hervorheben_vorschlagen: { suche: string; art: SuchArt; wie: Hervorhebung };
  kommentar_vorschlagen: { text: string };
  folientext_vorschlagen: { folie: number; text: string };
};

export const SUCHE_MAX = 200,
  TEXT_MAX = 20_000,
  KOMMENTAR_MAX = 2000,
  FOLIENTEXT_MAX = 4000,
  EINTRAG_MAX = 2000,
  ZELLEN_MAX = 50,
  FOLIE_MAX = 2000;
const ZELLE = /^[A-Z]{1,3}[1-9]\d{0,6}$/;
const BEREICH = /^[A-Z]{1,3}[1-9]\d{0,6}(:[A-Z]{1,3}[1-9]\d{0,6})?$/;
export const istZelle = (s: string) => ZELLE.test(s),
  istBereich = (s: string) => BEREICH.test(s);

/** Prüft die Eingabe eines Werkzeug-Aufrufs gegen das Schema. Mit „eager_input_streaming“ prüft der Server sie nicht mehr;
 *  eine abgeschnittene oder fremde Eingabe darf kein Werkzeug auslösen. */
export function eingabePruefen<N extends WerkzeugName>(
  name: N,
  roh: unknown,
): { ok: true; wert: Eingabe[N] } | { ok: false } {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return { ok: false };
  const o = roh as Record<string, unknown>,
    felder = Object.keys(o);
  const nur = (...erlaubt: string[]) => felder.length === erlaubt.length && erlaubt.every((f) => f in o);
  const str = (f: string) => (typeof o[f] === 'string' ? (o[f] as string) : null);
  const gut = (wert: unknown) => ({ ok: true as const, wert: wert as Eingabe[N] });
  const nein = { ok: false as const };
  // Ein Suchwort bleibt, wie es kam (kein trim: „M“ und „ M“ sind verschieden), darf aber nicht leer oder mehrzeilig sein.
  const suche = () => {
    const s = str('suche'),
      art = str('art');
    if (!s || !s.trim() || s.length > SUCHE_MAX || /[\n\r]/.test(s)) return null;
    if (!art || !(SUCH_ARTEN as readonly string[]).includes(art)) return null;
    return { suche: s.trim(), art: art as SuchArt };
  };

  if (name === 'dokument_lesen' || name === 'markierung_lesen') return nur() ? gut({}) : nein;
  if (name === 'bereich_lesen') {
    const bereich = str('bereich')?.trim().toUpperCase().replace(/\$/g, '');
    if (!nur('bereich') || !bereich || !BEREICH.test(bereich)) return nein;
    return gut({ bereich });
  }
  if (name === 'zaehlen' || name === 'suchen') {
    const s = suche();
    if (!nur('suche', 'art') || !s) return nein;
    return gut(s);
  }
  if (name === 'text_vorschlagen') {
    const stelle = str('stelle'),
      text = str('text');
    if (!nur('stelle', 'text') || !stelle || !(TEXT_STELLEN as readonly string[]).includes(stelle)) return nein;
    if (!text || !text.trim() || text.length > TEXT_MAX) return nein;
    return gut({ stelle, text });
  }
  if (name === 'zellen_vorschlagen') {
    if (!nur('zellen') || !Array.isArray(o.zellen)) return nein;
    const liste = o.zellen as unknown[];
    if (liste.length < 1 || liste.length > ZELLEN_MAX) return nein;
    const zellen: Array<{ zelle: string; eintrag: string }> = [];
    for (const z of liste) {
      if (!z || typeof z !== 'object' || Array.isArray(z)) return nein;
      const e = z as Record<string, unknown>;
      if (Object.keys(e).length !== 2 || typeof e.zelle !== 'string' || typeof e.eintrag !== 'string') return nein;
      const zelle = e.zelle.trim().toUpperCase().replace(/\$/g, '');
      if (!ZELLE.test(zelle) || e.eintrag.length > EINTRAG_MAX || /[\n\r]/.test(e.eintrag)) return nein;
      zellen.push({ zelle, eintrag: e.eintrag });
    }
    // Zwei Einträge für dieselbe Zelle: nicht entscheidbar, welcher gilt.
    if (new Set(zellen.map((z) => z.zelle)).size !== zellen.length) return nein;
    return gut({ zellen });
  }
  if (name === 'hervorheben_vorschlagen') {
    const s = suche(),
      wie = str('wie');
    if (!nur('suche', 'art', 'wie') || !s || !wie || !(HERVORHEBUNGEN as readonly string[]).includes(wie)) return nein;
    return gut({ ...s, wie });
  }
  if (name === 'kommentar_vorschlagen') {
    const text = str('text')?.trim();
    if (!nur('text') || !text || text.length > KOMMENTAR_MAX) return nein;
    return gut({ text });
  }
  if (name === 'folientext_vorschlagen') {
    const text = str('text');
    const folie = typeof o.folie === 'number' && Number.isInteger(o.folie) ? o.folie : null;
    if (!nur('folie', 'text') || folie === null || folie < 1 || folie > FOLIE_MAX) return nein;
    if (!text || !text.trim() || text.length > FOLIENTEXT_MAX) return nein;
    return gut({ folie, text });
  }
  return nein;
}
