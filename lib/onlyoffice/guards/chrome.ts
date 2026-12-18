import { COMPACT_VIEWPORT_MAX_WIDTH } from '../viewport';
import { farbpaletteEinrichten } from '../farbpalette';
import { dateiMenueEinrichten } from '../datei-menue';
import { mikroEinrichten } from '../../sprache/editor-mikro';
import { ocrKnopfEinrichten } from '../ocr-knopf';

/**
 * 1. Strip the OnlyOffice chrome that has no place in a single-user local editor
 * -- the current-user / co-users widgets, which describe a collaboration
 * session this build cannot have -- and hide the right panel on phone-sized
 * viewports. There is no DocEditor config switch for either in this build.
 *
 * Product marks are hidden independently of legal attribution. About remains
 * reachable with the upstream copyright, version, license and source links.
 * NOTICE records the branding decision and the FSF's interpretation of AGPLv3.
 */
export function injectLocalChromeCss(doc: Document): void {
  farbpaletteEinrichten(doc);
  dateiMenueEinrichten(doc);
  mikroEinrichten(doc);
  ocrKnopfEinrichten(doc);
  if (!doc.getElementById('oo-local-chrome-css')) {
    const style = doc.createElement('style');
    style.id = 'oo-local-chrome-css';
    // The compact rule is a media query on purpose: it re-evaluates itself
    // on rotation and on every window resize, so the panel a phone cannot
    // afford stays gone no matter which orientation the document was
    // opened in. The JS side (syncCompactLayout) only handles what CSS
    // cannot: the thumbnails panel and the SDK's own canvas geometry.
    style.textContent = [
      '.btn-current-user, #tlb-box-users { display: none !important; }',
      '#header-logo, .brand-logo, .asc-about-office, #id-about-company-logo { display: none !important; }',
      '#id-about-licensor-logo .asc-about-version:not(#id-about-licensor-version-name) { display: none !important; }',
      // Familienbüro Pro: die Kopfleiste der hellen Standardansicht in den Farben der
      // Familienakte -- Schreiben dunkelblau, Tabellen petrol, Folien und PDF rot.
      // Nur diese eine Ansicht: die übrigen (weiß, dunkel) haben eigene, darauf
      // abgestimmte Schriftfarben.
      '.theme-classic-light { --toolbar-header-document: #0b3154 !important; --toolbar-header-spreadsheet: #087f7a !important; --toolbar-header-presentation: #8f252b !important; --toolbar-header-pdf: #8f252b !important; }',
      // Familienbüro Pro (Klaus 17.11.2026): im eingebauten PDF-Betrachter entfallen „Hand“ und
      // „Auswählen“ (Leiste und Fußzeile). Bearbeitet wird eine PDF in Workflow PDF.
      ...(/pdfeditor/.test(doc.location?.pathname ?? '')
        ? [
            '#slot-btn-hand-tool, #slot-btn-select-tool, #status-btn-hand-tool, #status-btn-select-tool { display: none !important; }',
          ]
        : []),
      // Familienbüro Pro (Klaus 17.11.2026, am Handy): die Reiterleiste (Datei, Startseite, ...) mit dem
      // Finger schieben statt über die kleinen Pfeile. Am schmalen Bildschirm weichen dafür der
      // Dateiname und die Beschriftung des Bearbeiten-Knopfs aus der Reiterzeile.
      '@media (pointer: coarse), (max-width: 760px) {',
      '  #toolbar .box-tabs .tabs > ul { overflow-x: auto !important; overflow-y: hidden !important; scrollbar-width: none; touch-action: pan-x; }',
      '  #toolbar .box-tabs .tabs > ul::-webkit-scrollbar { display: none; }',
      '  #toolbar .box-tabs .tabs .scroll { display: none !important; }',
      '}',
      '@media (max-width: 760px) {',
      '  #toolbar .box-tabs { display: flex !important; }',
      '  #toolbar .box-tabs .tabs { flex: 1 1 auto !important; width: auto !important; max-width: none !important; min-width: 0 !important; }',
      '  #toolbar .box-tabs .extra.right { flex: 0 0 auto !important; width: auto !important; }',
      '  #toolbar .box-tabs #box-doc-name, #toolbar .box-tabs #slot-btn-edit-mode .caption { display: none !important; }',
      '}',
      `@media (max-width: ${COMPACT_VIEWPORT_MAX_WIDTH}px), (pointer: coarse) and (max-height: ${COMPACT_VIEWPORT_MAX_WIDTH}px) {`,
      '  [data-layout-name="rightMenu"] { display: none !important; }',
      '}',
    ].join('\n');
    (doc.head || doc.documentElement).appendChild(style);

    // The vendor rewrites the title after every rename and modified-state
    // change. Preserve the filename and unsaved marker without its suffix.
    const neutralizeTitle = (): void => {
      const title = doc.title.replace(/\s+-\s+ONLYOFFICE$/i, '');
      const neutralTitle = /^ONLYOFFICE$/i.test(title) ? 'Document Editor' : title;
      if (neutralTitle !== doc.title) doc.title = neutralTitle;
    };
    neutralizeTitle();
    const titleElement = doc.querySelector('title');
    const Observer = doc.defaultView?.MutationObserver;
    if (titleElement && Observer) {
      new Observer(neutralizeTitle).observe(titleElement, { childList: true, characterData: true, subtree: true });
    }
  }
}
