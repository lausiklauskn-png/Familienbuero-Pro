/**
 * Familienbüro Pro: Mikrofon in der Kopfleiste des Editors (Text, Tabelle, Folien; Klaus 30.11.2026: „Briefe schreiben
 * im Word-Dokument oder in Excel oder in PowerPoint“). Gesetzt wie der Farbknopf (farbpalette.ts): in die rechte
 * Knopfgruppe der Kopfleiste, ohne Eingriff in den Kern. Der erkannte Text kommt an die Stelle des Cursors -- über
 * `editor.pluginMethod_InputText` im Editor-Rahmen, also wie getippt (Tabelle: in die gewählte Zelle; Folien: in das
 * gewählte Textfeld). Geht das nicht, kommt der Text in die Zwischenablage, und das steht da.
 *
 * Knopf „DE“ daneben: Sprache des Diktats (gemerkt). Welche Erkennung gilt (Google oder Whisper auf dem Gerät),
 * steht in den Einstellungen der Startseite (sprache.html).
 */
import { DENKT_CSS, denktPlatz } from './denkt';
import { diktatMoeglich, diktieren, type Phase } from './diktat';
import { DIKTAT_SPRACHEN, L, diktatSprache, diktatSpracheSichern } from './erkennung';

interface EditorApi {
  pluginMethod_InputText?: (text: string) => void;
}
interface EditorFenster {
  editor?: EditorApi;
  /** Tabelle: dort gibt es kein `window.editor`, nur `Asc.editor` (wie lib/agent-plugin/editor-bridge.ts). */
  Asc?: { editor?: EditorApi };
}

/** Text an der Cursorstelle des Editors einfügen. true = eingefügt. */
export function einfuegen(frameWin: Window, text: string): boolean {
  const w = frameWin as unknown as EditorFenster;
  const api = w.editor ?? w.Asc?.editor;
  if (!api || typeof api.pluginMethod_InputText !== 'function') return false;
  try {
    api.pluginMethod_InputText(text);
    return true;
  } catch {
    return false;
  }
}

const MIKRO_SVG =
  '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 10v2a6 6 0 0 0 12 0v-2M12 18v3M8 21h8"/></svg>';
const STOPP_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';

function css(): string {
  return [
    '#fb-mikro { display: inline-flex; align-items: center; gap: 2px; margin: 0 4px; }',
    '#fb-mikro button { display: inline-flex; align-items: center; justify-content: center; height: 24px; min-width: 24px; padding: 0 4px; border: 0; border-radius: 6px; background: transparent; color: inherit; cursor: pointer; font-family: inherit; font-size: 11px; font-weight: 600; line-height: 1; }',
    '#fb-mikro button:hover { background: var(--highlight-header-button-hover, rgba(255,255,255,.3)); }',
    '#fb-mikro button:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }',
    '#fb-mikro-knopf[aria-pressed="true"] { background: #b3261e !important; color: #fff !important; }',
    '#fb-mikro-sprache { gap: 3px; white-space: nowrap; }',
    '#fb-mikro-sprache .fb-kugel { font-size: 13px; }',
    '@media (max-width: 480px) { #fb-mikro-sprache .fb-wort { display: none; } }',
    '#fb-mikro-wahl, #fb-mikro-stand { position: fixed; z-index: 10000; border-radius: 10px; background: #fff; color: #16324f; box-shadow: 0 8px 28px rgba(15,40,70,.22), 0 0 0 1px rgba(15,40,70,.08); }',
    '#fb-mikro-wahl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 8px; }',
    '#fb-mikro-wahl[hidden], #fb-mikro-stand[hidden] { display: none; }',
    '#fb-mikro-wahl button { padding: 6px 10px; border: 0; border-radius: 6px; background: transparent; color: inherit; text-align: left; cursor: pointer; font-family: inherit; font-size: 13px; line-height: 1.2; }',
    '#fb-mikro-wahl button[aria-pressed="true"] { background: #dcebf8; font-weight: 600; }',
    '#fb-mikro-wahl .fb-haken { display: inline-block; width: 1.2em; }',
    '#fb-mikro-stand { padding: 8px 12px; font-size: 13px; max-width: min(320px, calc(100vw - 16px)); }',
    DENKT_CSS,
  ].join('\n');
}

const FEHLER: Record<string, [string, string]> = {
  'not-allowed': [
    'Kein Zugriff aufs Mikrofon. Bitte in den Einstellungen des Geräts erlauben.',
    'No microphone access. Please allow it in the device settings.',
  ],
  'audio-capture': ['Kein Mikrofon gefunden.', 'No microphone found.'],
  'nicht-da': ['Spracheingabe gibt es hier nicht.', 'Speech input is not available here.'],
  network: [
    'Google ist nicht erreichbar. Netz prüfen oder „Auf dem Gerät“ wählen.',
    'Google is not reachable. Check the network or choose “On the device”.',
  ],
};

/** Setzt Mikrofon und Sprachknopf in die Kopfleiste (einmal je Editor-Rahmen, nach jedem Neuaufbau nachgesetzt). */
export function mikroEinsetzen(doc: Document, parent: Window = window): boolean {
  const win = doc.defaultView;
  if (!win || doc.getElementById('fb-mikro')) return false;
  const gruppen = doc.querySelectorAll('#box-right-btn-group .hedset');
  const ziel = gruppen[gruppen.length - 1];
  if (!ziel) return false;
  if (!diktatMoeglich(parent)) return false;
  doc.getElementById('fb-mikro-wahl')?.remove();
  doc.getElementById('fb-mikro-stand')?.remove();

  const slot = doc.createElement('div');
  slot.id = 'fb-mikro';
  const knopf = doc.createElement('button');
  knopf.id = 'fb-mikro-knopf';
  knopf.type = 'button';
  knopf.innerHTML = MIKRO_SVG;
  knopf.setAttribute('aria-pressed', 'false');
  const sprachKnopf = doc.createElement('button');
  sprachKnopf.id = 'fb-mikro-sprache';
  sprachKnopf.type = 'button';
  sprachKnopf.setAttribute('aria-haspopup', 'true');
  slot.append(knopf, sprachKnopf);

  const wahl = doc.createElement('div');
  wahl.id = 'fb-mikro-wahl';
  wahl.hidden = true;
  wahl.setAttribute('role', 'group');
  wahl.setAttribute('aria-label', L('Sprache des Diktats', 'Dictation language'));
  const stand = doc.createElement('div');
  stand.id = 'fb-mikro-stand';
  stand.hidden = true;
  stand.setAttribute('role', 'status');
  const denkt = denktPlatz(stand);

  const beschriften = (an: boolean): void => {
    const s = diktatSprache();
    knopf.innerHTML = an ? STOPP_SVG : MIKRO_SVG;
    knopf.setAttribute('aria-pressed', String(an));
    knopf.title = an ? L('Diktat beenden', 'Stop dictation') : L('Diktieren', 'Dictate');
    knopf.setAttribute('aria-label', knopf.title);
    // Regel Klaus 10.12.2026: auf dem Knopf steht, was ein Tipp tut – hier: die Sprache wählen (mehr als zwei
    // Sprachen → „🌐 Sprache“ mit Liste, die aktive mit Haken), nicht die gerade gewählte Sprache.
    sprachKnopf.innerHTML = '';
    const kugel = doc.createElement('span');
    kugel.className = 'fb-kugel';
    kugel.setAttribute('aria-hidden', 'true');
    kugel.textContent = '🌐';
    const wort = doc.createElement('span');
    wort.className = 'fb-wort';
    wort.textContent = L('Sprache', 'Language');
    sprachKnopf.append(kugel, wort);
    sprachKnopf.title =
      L('Sprache des Diktats wählen', 'Choose dictation language') +
      ' (' +
      L('jetzt', 'now') +
      ': ' +
      (DIKTAT_SPRACHEN.find(([c]) => c === s)?.[2] ?? s) +
      ')';
    sprachKnopf.setAttribute('aria-label', sprachKnopf.title);
  };
  const legen = (el: HTMLElement, unter: HTMLElement): void => {
    const r = unter.getBoundingClientRect();
    el.style.top = `${Math.round(r.bottom + 8)}px`;
    const breite = el.offsetWidth || 220;
    el.style.left = `${Math.round(Math.max(8, Math.min(r.right - breite, win.innerWidth - breite - 8)))}px`;
  };
  let meldeUhr: number | undefined;
  const melden = (satz: string): void => {
    denkt.setzen('');
    win.clearTimeout(meldeUhr);
    stand.textContent = satz;
    stand.hidden = false;
    legen(stand, knopf);
    meldeUhr = win.setTimeout(() => {
      stand.hidden = true;
    }, 5000);
  };
  const phaseZeigen = (p: Phase): void => {
    win.clearTimeout(meldeUhr);
    const t =
      p === 'laedt'
        ? L('Modell lädt …', 'Model is loading …')
        : p === 'erkennt'
          ? L('Modell erkennt …', 'Model is recognising …')
          : p === 'hoert'
            ? L('Hört zu …', 'Listening …')
            : '';
    if (!t) {
      denkt.setzen('');
      stand.hidden = true;
      return;
    }
    if (stand.hidden || !stand.querySelector('.fb-denkt')) stand.textContent = '';
    stand.hidden = false;
    denkt.setzen(t);
    legen(stand, knopf);
  };

  let laeuft: { stopp(): void } | null = null;
  let anfang = true;
  knopf.addEventListener('click', async (ereignis) => {
    ereignis.stopPropagation();
    wahl.hidden = true;
    if (laeuft) {
      laeuft.stopp();
      return;
    }
    anfang = true;
    beschriften(true);
    laeuft = { stopp() {} };
    const sitzung = await diktieren(
      diktatSprache(),
      {
        beiText: (t) => {
          const stueck = anfang ? t : ' ' + t;
          anfang = false;
          if (!einfuegen(win, stueck)) {
            void parent.navigator.clipboard?.writeText(t).catch(() => undefined);
            melden(
              L(
                'Konnte nicht einfügen. Der Text liegt in der Zwischenablage.',
                'Could not insert. The text is on the clipboard.',
              ),
            );
          }
        },
        beiPhase: phaseZeigen,
        beiEnde: (fehler) => {
          laeuft = null;
          beschriften(false);
          denkt.setzen('');
          if (fehler) melden(L(...(FEHLER[fehler] ?? ['Spracheingabe hat nicht geklappt.', 'Speech input failed.'])));
          else stand.hidden = true;
        },
      },
      parent,
    );
    if (laeuft) laeuft = sitzung;
  });

  for (const [code, kurz, name] of DIKTAT_SPRACHEN) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.dataset.sprache = code;
    const haken = doc.createElement('span');
    haken.className = 'fb-haken';
    haken.setAttribute('aria-hidden', 'true');
    b.append(haken, `${kurz} · ${name}`);
    b.addEventListener('click', () => {
      diktatSpracheSichern(code);
      wahl.hidden = true;
      beschriften(!!laeuft);
    });
    wahl.append(b);
  }
  sprachKnopf.addEventListener('click', (ereignis) => {
    ereignis.stopPropagation();
    if (!wahl.hidden) {
      wahl.hidden = true;
      return;
    }
    const s = diktatSprache();
    wahl.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const aktiv = b.dataset.sprache === s;
      b.setAttribute('aria-pressed', String(aktiv));
      b.querySelector('.fb-haken')!.textContent = aktiv ? '✓' : '';
    });
    wahl.hidden = false;
    legen(wahl, sprachKnopf);
  });
  doc.addEventListener('click', (ereignis) => {
    if (!wahl.hidden && !wahl.contains(ereignis.target as Node)) wahl.hidden = true;
  });
  doc.addEventListener('keydown', (ereignis) => {
    if (ereignis.key === 'Escape') wahl.hidden = true;
  });

  beschriften(false);
  ziel.insertBefore(slot, ziel.firstChild);
  doc.body.append(wahl, stand);
  return true;
}

/** Einmal je Editor-Rahmen: Stil und Knopf; der Editor baut seine Kopfleiste nach und nach, darum nachsetzen. */
export function mikroEinrichten(doc: Document, parent: Window = window): void {
  const win = doc.defaultView;
  if (!win || !doc.body || doc.getElementById('fb-mikro-css')) return;
  // Nur Text, Tabelle, Folien: im PDF-Betrachter tippt der Kern keinen Text.
  if (!/(document|spreadsheet|presentation)editor/.test(doc.location?.pathname ?? '')) return;
  if (!diktatMoeglich(parent)) return; // weder Google noch ein Modell: kein Knopf, der nichts tut
  const style = doc.createElement('style');
  style.id = 'fb-mikro-css';
  style.textContent = css();
  (doc.head || doc.documentElement).appendChild(style);
  mikroEinsetzen(doc, parent);
  const Observer = win.MutationObserver;
  if (Observer) {
    let geplant = false;
    new Observer(() => {
      if (geplant || doc.getElementById('fb-mikro')) return;
      geplant = true;
      win.setTimeout(() => {
        geplant = false;
        mikroEinsetzen(doc, parent);
      }, 200);
    }).observe(doc.body, { childList: true, subtree: true });
  }
}
