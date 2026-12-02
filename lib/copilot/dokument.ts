// Familienbüro Pro: Co-Pilot · der Anschluss an das offene Dokument im Editor.
// Lesen (Absätze, Zellen, Folien, Markierung) und die fünf Stellen, an denen ein bestätigter Vorschlag das Dokument ändert.
// Der Kern (public/sdkjs, public/web-apps) bleibt unberührt: gelesen und geschrieben wird über die Schnittstellen, die der
// Editor im eigenen Rahmen anbietet, und über die schon geprüften Bausteine des Assistenten der Vorlage (lib/agent-plugin).
// Geändert wird hier nur auf Aufruf von `anwenden` – und den ruft allein der Tipp der Person an der Karte.
// Am echten Editor gemessen (01.12.2026): Absätze aus Tabellen und Textrahmen (importierte PDF) sind dabei; mehrere
// Hervorhebungen sind ein Schritt für „Rückgängig“; eine Formel wie =SUMME(B2:B3) nimmt die Tabelle auf Deutsch an.
import { getEditorContext } from '../agent-plugin/editor-bridge';
import { addCommentTool, insertTextTool, replaceSelectionTool, setCellTool } from '../agent-plugin/tools';
import { addSlideTextTool, parseOfficeRange } from '../agent-plugin/office-tools';
import { readPresentationShapeText } from '../agent-plugin/slide-text-read';
import { getReadonlyMode } from '../onlyoffice/readonly';
import type { Vorschlag, VorschlagUrteil } from '../kikern/lauf';
import { treffer, type Teil } from './textsuche';

export type Programm = 'text' | 'tabelle' | 'folien';
export const PROGRAMM_NAME: Record<Programm, string> = {
  text: 'Schreibprogramm',
  tabelle: 'Tabelle',
  folien: 'Folienprogramm',
};

// ── was der Editor im Rahmen anbietet (nur das, was hier gebraucht und am echten Editor gesehen ist) ──────────────────────
type Bereich = { GetText(): string; SetHighlight(farbe: string): unknown; SetUnderline(an: boolean): unknown };
type Absatz = { GetText(): string; GetRange(von: number, bis: number): Bereich | null };
type WortBauer = { GetDocument(): { GetAllParagraphs(): Absatz[] } };
type Zelle = { getValueWithFormat(): string; getValueForEdit(): string; isFormula(): boolean };
type Blatt = {
  getName(): string;
  getRowsCount(): number;
  getColsCount(): number;
  getRange3(r1: number, c1: number, r2: number, c2: number): Zelle;
  selectionRange?: { getLast(): { r1: number; c1: number; r2: number; c2: number } };
};
type Logik = {
  Slides?: Array<{ cSld: { spTree: unknown[] } }>;
  CurPage?: number;
  StartAction(beschreibung: number): void;
  FinalizeAction(): void;
  Recalculate(): void;
  UpdateInterface?(): void;
  UpdateSelection?(): void;
  AddNewParagraph(): void;
};
type Api = {
  WordControl?: { m_oLogicDocument?: Logik };
  wb?: { getWorksheet(): { model: Blatt } };
  pluginMethod_GetSelectionType?(): string;
  pluginMethod_GetSelectedText?(o: { TabSymbol: string; Numbering: boolean }): string;
  pluginMethod_MoveCursorToEnd?(hauptteil: boolean): void;
  asc_getDocumentName?(): string;
  goToPage?(seite: number): void;
};
type RahmenFenster = Window & {
  AscBuilder?: { Word?: { Api?: WortBauer } };
  AscDFH?: { historydescription_Document_SetTextHighlight?: number };
};

/** Das Fenster des Editors (der Rahmen `frameEditor` der Editor-Seite) oder null, solange kein Dokument offen ist. */
function rahmen(): RahmenFenster | null {
  const f = document.querySelector<HTMLIFrameElement>('iframe[name="frameEditor"]');
  try {
    return (f?.contentWindow as RahmenFenster | null) ?? null;
  } catch {
    return null;
  }
}
const api = (): Api | null => (getEditorContext()?.api as unknown as Api | undefined) ?? null;

/** Welches Programm offen ist. Der PDF-Betrachter des Kerns zählt nicht: dort gibt es keinen Co-Piloten. */
export function programm(): Programm | null {
  const pfad = rahmen()?.location?.pathname || '';
  if (pfad.includes('/documenteditor/')) return 'text';
  if (pfad.includes('/spreadsheeteditor/')) return 'tabelle';
  if (pfad.includes('/presentationeditor/')) return 'folien';
  return null;
}
export const dokumentName = (): string => {
  try {
    return String(api()?.asc_getDocumentName?.() || '').trim();
  } catch {
    return '';
  }
};
export const nurLesen = (): boolean => getReadonlyMode();

const spalte = (c: number) => {
  let s = '';
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
const adresse = (r: number, c: number) => `${spalte(c)}${r + 1}`;
const ohneEnde = (t: string) => t.replace(/\r\n$/, '').replace(/\r\n?/g, '\n');

function absaetze(): Absatz[] {
  const bauer = rahmen()?.AscBuilder?.Word?.Api;
  if (!bauer) throw new Error('Das Schreibprogramm ist noch nicht bereit.');
  return bauer.GetDocument().GetAllParagraphs();
}
function blatt(): Blatt {
  const b = api()?.wb?.getWorksheet().model;
  if (!b) throw new Error('Die Tabelle ist noch nicht bereit.');
  return b;
}
const logik = (): Logik => {
  const l = api()?.WordControl?.m_oLogicDocument;
  if (!l) throw new Error('Der Editor ist noch nicht bereit.');
  return l;
};

/** Mehr Zellen liest die App nicht auf einmal; darüber sagt sie, was fehlt. */
export const ZELLEN_LESEN_MAX = 5000;
const zelleText = (z: Zelle) => {
  const wert = z.getValueWithFormat();
  return z.isFormula() ? `${wert} (Formel ${z.getValueForEdit()})` : wert;
};
function zellen(b: Blatt, r1: number, c1: number, r2: number, c2: number): { teile: Teil[]; abgeschnitten: boolean } {
  const teile: Teil[] = [];
  let gelesen = 0;
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      if (++gelesen > ZELLEN_LESEN_MAX) return { teile, abgeschnitten: true };
      const text = zelleText(b.getRange3(r, c, r, c));
      if (text !== '') teile.push({ ort: adresse(r, c), text });
    }
  }
  return { teile, abgeschnitten: false };
}

export type Gelesen = { programm: Programm; teile: Teil[]; hinweis?: string };
/** Das ganze offene Dokument als Teile mit Ort. Leere Absätze und leere Zellen zählen nicht. */
export function dokumentTeile(): Gelesen {
  const p = programm();
  if (!p) throw new Error('Es ist kein Dokument offen.');
  if (p === 'text') {
    let nr = 0;
    const teile: Teil[] = [];
    for (const a of absaetze()) {
      const text = ohneEnde(a.GetText());
      if (text.trim()) teile.push({ ort: `Absatz ${++nr}`, text });
    }
    return { programm: p, teile };
  }
  if (p === 'tabelle') {
    const b = blatt();
    const z = zellen(b, 0, 0, Math.max(0, b.getRowsCount() - 1), Math.max(0, b.getColsCount() - 1));
    return {
      programm: p,
      teile: z.teile,
      ...(z.abgeschnitten ? { hinweis: `nur die ersten ${ZELLEN_LESEN_MAX} Zellen des Blatts gelesen` } : {}),
    };
  }
  const teile: Teil[] = [];
  (logik().Slides || []).forEach((folie, i) => {
    const text = folie.cSld.spTree
      .map((form) => readPresentationShapeText(form as Parameters<typeof readPresentationShapeText>[0]))
      .filter(Boolean)
      .join('\n');
    if (text.trim()) teile.push({ ort: `Folie ${i + 1}`, text: ohneEnde(text) });
  });
  return { programm: p, teile };
}

/** Was gerade markiert ist. In der Tabelle zählt eine einzelne leere Zelle nicht als Markierung. */
export function markierung(): { programm: Programm; teile: Teil[] } {
  const p = programm();
  if (!p) throw new Error('Es ist kein Dokument offen.');
  if (p === 'tabelle') {
    const b = blatt(),
      s = b.selectionRange?.getLast();
    if (!s) return { programm: p, teile: [] };
    return { programm: p, teile: zellen(b, s.r1, s.c1, s.r2, s.c2).teile };
  }
  const a = api();
  const art = a?.pluginMethod_GetSelectionType?.() || 'none';
  const text = ohneEnde(a?.pluginMethod_GetSelectedText?.({ TabSymbol: '\t', Numbering: false }) || '');
  return { programm: p, teile: art !== 'none' && text.trim() ? [{ ort: 'Markierung', text }] : [] };
}
export const istMarkiert = (): boolean => {
  try {
    return markierung().teile.length > 0;
  } catch {
    return false;
  }
};

/** Ein Bereich der Tabelle („A1:C20“ oder „B7“). */
export function bereich(wo: string): { teile: Teil[]; hinweis?: string } {
  if (programm() !== 'tabelle') throw new Error('Zellen gibt es nur in der Tabelle.');
  const g = parseOfficeRange(wo);
  const z = zellen(blatt(), g.r1, g.c1, g.r2, g.c2);
  return {
    teile: z.teile,
    ...(z.abgeschnitten ? { hinweis: `nur die ersten ${ZELLEN_LESEN_MAX} Zellen des Bereichs gelesen` } : {}),
  };
}

// ── Hervorheben: alle Fundstellen markieren oder unterstreichen ───────────────────────────────────────────────────────────
/** Mehr Stellen hebt die App nicht in einem Schritt hervor. */
export const HERVORHEBEN_MAX = 1000;
/** Die Positionen eines Absatzes zählen nicht immer wie seine Zeichen (eingefügter Text bringt unsichtbare Stellen mit).
 *  Darum wird jede Stelle vor dem Hervorheben am Text geprüft und nötigenfalls um wenige Positionen verschoben gesucht. */
const VERSATZ_MAX = 16;
function stelle(a: Absatz, start: number, wort: string): Bereich | null {
  for (let n = 0; n <= VERSATZ_MAX * 2; n++) {
    const d = n === 0 ? 0 : n % 2 ? (n + 1) / 2 : -n / 2;
    if (start + d < 0) continue;
    let b: Bereich | null = null;
    try {
      b = a.GetRange(start + d, start + d + wort.length);
    } catch {
      b = null;
    }
    if (b && b.GetText() === wort) return b;
  }
  return null;
}
type Hervorheben = Extract<Vorschlag, { art: 'hervorheben' }>;
function hervorhebenStellen(v: Hervorheben): Array<{ a: Absatz; start: number; wort: string }> {
  const liste: Array<{ a: Absatz; start: number; wort: string }> = [];
  const gesehen = new Set<Absatz>();
  for (const a of absaetze()) {
    // Ein Absatz in einem Textrahmen kann zweimal in der Liste stehen; er zählt einmal.
    if (gesehen.has(a)) continue;
    gesehen.add(a);
    // Die Positionen zählen im rohen Text des Absatzes (mit \r für den Zeilenwechsel), nicht im geglätteten.
    const roh = a.GetText().replace(/\r\n$/, '');
    for (const t of treffer(roh, v.suche, v.wie)) liste.push({ a, start: t.start, wort: t.wort });
  }
  return liste;
}
function hervorheben(v: Hervorheben): string {
  const stellen = hervorhebenStellen(v);
  if (!stellen.length) throw new Error('Dazu gibt es im Dokument keine Stelle mehr.');
  if (stellen.length > HERVORHEBEN_MAX)
    throw new Error(`Das sind mehr als ${HERVORHEBEN_MAX} Stellen. Bitte enger fassen.`);
  const l = logik();
  let getroffen = 0;
  // Ein Schritt für „Rückgängig“. Von hinten nach vorn: eine Änderung verschiebt die Positionen dahinter.
  l.StartAction(rahmen()?.AscDFH?.historydescription_Document_SetTextHighlight ?? 0);
  try {
    for (const s of stellen.reverse()) {
      const b = stelle(s.a, s.start, s.wort);
      if (!b) continue;
      if (v.hervorhebung === 'markieren') b.SetHighlight('yellow');
      else b.SetUnderline(true);
      getroffen++;
    }
    l.Recalculate();
    l.UpdateInterface?.();
    l.UpdateSelection?.();
  } finally {
    l.FinalizeAction();
  }
  if (!getroffen) throw new Error('Die Stellen ließen sich im Dokument nicht greifen. Es wurde nichts geändert.');
  const was = v.hervorhebung === 'markieren' ? 'markiert' : 'unterstrichen';
  return getroffen === stellen.length
    ? `${getroffen} ${getroffen === 1 ? 'Stelle' : 'Stellen'} ${was}.`
    : `${getroffen} von ${stellen.length} Stellen ${was}; die übrigen ließen sich nicht greifen.`;
}

// ── Vorschläge: prüfen (ändert nichts) und anwenden (nur nach dem Tipp an der Karte) ──────────────────────────────────────
const nein = (grund: string): VorschlagUrteil => ({ ok: false, grund });
const NUR: Record<Vorschlag['art'], Programm[]> = {
  text: ['text', 'folien'],
  zellen: ['tabelle'],
  hervorheben: ['text'],
  kommentar: ['text'],
  folientext: ['folien'],
};
const NUR_SATZ: Record<Vorschlag['art'], string> = {
  text: 'Das geht im Schreibprogramm und im Folienprogramm.',
  zellen: 'Das geht nur in der Tabelle.',
  hervorheben: 'Das geht nur im Schreibprogramm.',
  kommentar: 'Das geht nur im Schreibprogramm.',
  folientext: 'Das geht nur im Folienprogramm.',
};

/** Geht der Vorschlag in diesem Augenblick überhaupt? Ändert nichts am Dokument. Die Sätze tragen keinen Inhalt daraus. */
export function vorschlagPruefen(v: Vorschlag): VorschlagUrteil {
  const p = programm();
  if (!p) return nein('Es ist kein Dokument offen.');
  if (nurLesen()) return nein('Das Dokument ist nur zum Lesen geöffnet.');
  if (!NUR[v.art].includes(p)) return nein(NUR_SATZ[v.art]);
  try {
    if (v.art === 'text') {
      if (p === 'folien' && v.stelle !== 'markierung_ersetzen')
        return nein(
          'Im Folienprogramm geht nur das Ersetzen eines markierten Textes. Für ein neues Textfeld gibt es folientext_vorschlagen.',
        );
      if (v.stelle === 'markierung_ersetzen' && !istMarkiert())
        return nein(
          'Es ist nichts markiert. Die Person kann die Stelle markieren, oder der Text kommt an die Schreibmarke oder ans Ende.',
        );
      if (v.stelle === 'an_schreibmarke' && istMarkiert())
        return nein(
          'Es ist etwas markiert. Einfügen an der Schreibmarke würde die Markierung ersetzen; dafür gibt es markierung_ersetzen.',
        );
    }
    if (v.art === 'kommentar' && !istMarkiert())
      return nein('Es ist nichts markiert. Ein Kommentar hängt an der markierten Stelle.');
    if (v.art === 'hervorheben') {
      const stellen = hervorhebenStellen(v).length;
      if (!stellen) return nein('Dazu gibt es im Dokument keine Stelle.');
      if (stellen > HERVORHEBEN_MAX) return nein(`Das sind mehr als ${HERVORHEBEN_MAX} Stellen. Bitte enger fassen.`);
      return { ok: true, vorschlag: { ...v, stellen } };
    }
    if (v.art === 'folientext') {
      const zahl = (logik().Slides || []).length;
      if (v.folie > zahl) return nein(`Diese Folie gibt es nicht. Es gibt ${zahl} ${zahl === 1 ? 'Folie' : 'Folien'}.`);
    }
  } catch (e) {
    return nein(e instanceof Error ? e.message : 'Der Editor ist noch nicht bereit.');
  }
  return { ok: true };
}

/** Führt einen bestätigten Vorschlag aus – die einzige Stelle, an der der Co-Pilot das Dokument ändert. Gibt den Satz
 *  zurück, der danach an der Karte steht. Wirft mit einem Satz für die Person, wenn es nicht (mehr) geht. */
/** Die Bausteine der Vorlage melden auf Englisch; die Karte spricht Deutsch (Klaus 02.12.2026, Bild: „The change could not be
 *  verified …“ unter einem deutschen Fenster). */
const DEUTSCH: Array<[RegExp, string]> = [
  [
    /could not be verified/i,
    'Das ließ sich nicht sicher einfügen. Bitte im Dokument nachsehen; „Rückgängig“ im Editor nimmt es zurück, falls etwas hineingekommen ist.',
  ],
  [/expired/i, 'Das Dokument hat sich inzwischen geändert. Bitte den Auftrag noch einmal stellen.'],
  [/still loading/i, 'Der Editor lädt noch. Bitte gleich noch einmal tippen.'],
  [/read-only/i, 'Das Dokument ist nur zum Lesen geöffnet.'],
  [/timed out/i, 'Der Editor hat nicht rechtzeitig geantwortet. Bitte im Dokument nachsehen und noch einmal tippen.'],
  [/paste API is unavailable|requires a Word document/i, 'Das geht in diesem Editor gerade nicht.'],
  [/No text selection/i, 'Es ist nichts markiert.'],
];
export function aufDeutsch(e: unknown): Error {
  const m = e instanceof Error ? e.message : String(e);
  const t = DEUTSCH.find(([r]) => r.test(m));
  return t ? new Error(t[1]) : e instanceof Error ? e : new Error(m);
}

export async function anwenden(v: Vorschlag, signal?: AbortSignal): Promise<string> {
  try {
    return await anwendenRoh(v, signal);
  } catch (e) {
    throw aufDeutsch(e);
  }
}

async function anwendenRoh(v: Vorschlag, signal?: AbortSignal): Promise<string> {
  const urteil = vorschlagPruefen(v);
  if (!urteil.ok) throw new Error(urteil.grund);
  if (v.art === 'text') {
    if (v.stelle === 'markierung_ersetzen') {
      await replaceSelectionTool.execute({ text: v.text }, signal);
      return 'Markierung ersetzt.';
    }
    if (v.stelle === 'ans_ende') {
      const a = api();
      if (!a?.pluginMethod_MoveCursorToEnd) throw new Error('Das Ende des Dokuments ließ sich nicht ansteuern.');
      a.pluginMethod_MoveCursorToEnd(true);
      logik().AddNewParagraph();
    }
    await insertTextTool.execute({ text: v.text }, signal);
    return v.stelle === 'ans_ende' ? 'Ans Ende gesetzt.' : 'Eingefügt.';
  }
  if (v.art === 'zellen') {
    for (const z of v.zellen) await setCellTool.execute({ cell: z.zelle, value: z.eintrag }, signal);
    return `${v.zellen.length} ${v.zellen.length === 1 ? 'Zelle' : 'Zellen'} eingetragen.`;
  }
  if (v.art === 'hervorheben') return hervorheben(v);
  if (v.art === 'kommentar') {
    await addCommentTool.execute({ text: v.text, author: 'Co-Pilot' }, signal);
    return 'Kommentar angelegt.';
  }
  const a = api();
  if (!a?.goToPage) throw new Error('Die Folie ließ sich nicht ansteuern.');
  a.goToPage(v.folie - 1);
  await addSlideTextTool.execute({ text: v.text }, signal);
  return `Textfeld auf Folie ${v.folie} eingefügt.`;
}
