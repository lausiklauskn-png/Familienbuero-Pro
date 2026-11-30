/**
 * Familienbüro Pro: „Modell lädt / erkennt … N s“ mit drei drehenden Punkten (wie `denkt()` in Mein Mixarium).
 * Die Zeit läuft im Element selbst weiter; nichts wird dafür neu gezeichnet.
 */
export const DENKT_CSS = [
  '.fb-denkt { display: flex; align-items: center; gap: 8px; font-size: 13px; line-height: 1.3; min-width: 0; }',
  '.fb-denkt span { font-variant-numeric: tabular-nums; }',
  '.fb-denkt .punkte { position: relative; flex: none; width: 18px; height: 18px; animation: fb-denkt-drehen 1.1s linear infinite; }',
  '.fb-denkt .punkte b { position: absolute; width: 5px; height: 5px; border-radius: 50%; background: currentColor; left: 6.5px; top: 0; }',
  '.fb-denkt .punkte b:nth-child(2) { transform: rotate(120deg); transform-origin: 2.5px 9px; opacity: .75; }',
  '.fb-denkt .punkte b:nth-child(3) { transform: rotate(240deg); transform-origin: 2.5px 9px; opacity: .5; }',
  '@keyframes fb-denkt-drehen { to { transform: rotate(360deg); } }',
  '@media (prefers-reduced-motion: reduce) { .fb-denkt .punkte { animation-duration: 3s; } }',
].join('\n');

/** Ein Anzeige-Platz. setzen('') räumt ihn; ein neuer Text mit gleicher Art läuft mit derselben Uhr weiter. */
export function denktPlatz(ort: HTMLElement): { setzen(text: string): void } {
  const doc = ort.ownerDocument;
  const win = doc.defaultView ?? window;
  let seit = 0;
  let uhr: number | undefined;
  let el: HTMLElement | null = null;
  let aktuell = '';
  const takt = (): void => {
    if (el) el.lastElementChild!.textContent = `${aktuell} ${Math.floor((Date.now() - seit) / 1000)} s`;
  };
  return {
    setzen(text: string) {
      if (!text) {
        if (uhr) win.clearInterval(uhr);
        uhr = undefined;
        el?.remove();
        el = null;
        aktuell = '';
        return;
      }
      if (!el) {
        el = doc.createElement('div');
        el.className = 'fb-denkt';
        el.setAttribute('role', 'status');
        el.innerHTML = '<i class="punkte" aria-hidden="true"><b></b><b></b><b></b></i><span></span>';
        ort.append(el);
        seit = Date.now();
      }
      aktuell = text;
      takt();
      if (!uhr) uhr = win.setInterval(takt, 500);
    },
  };
}
