/* Familienbüro Pro für Windows: kein Offline-Worker in der App (22.12.2026). Vorlage: BookLedgerPro windows/bridge/ohne-worker.js @ 5ec6581.
   Läuft als Erstes in jeder Seite des Hauptfensters, auch in einer Seite, die ein Worker aus einer älteren Fassung noch aus seinem Vorrat
   liefert. Bis 0.1.16 meldete der Editor einen an, wenn die Seite langsam lud; nach dem Update zeigte er dann alte Dateien.
   Ein vorhandener Worker wird abgemeldet und die Seite EINMAL neu geladen, dann kommt sie direkt aus dem Programm. Dokumente und
   Einstellungen (IndexedDB, localStorage) und geladene Sprachmodelle fasst dieses Skript nicht an, nur den alten Vorrat (document-editor-…).
   Fehlt im PDF-Teil trotzdem die Brücke, läuft er nicht still weiter: ohne sie schriebe er in eine fremde Datenbank.
   Nur für die Windows-App: public/sw.js, public/sw-register.js und lib/offline-worker-control.ts räumen zusätzlich auf (auch unter Android). */
(() => {
  'use strict';
  if (window !== window.top || location.hostname !== 'tauri.localhost') return;
  const deutsch = /^de\b/i.test(navigator.language);
  const wachen = () => {
    if (location.pathname !== '/workflow-pdf/index.html' && location.pathname !== '/workflow-pdf/') return;
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        if (window.FB_BRUECKE) return;
        const d = document.createElement('div');
        d.setAttribute('role', 'alertdialog');
        d.setAttribute('aria-modal', 'true');
        d.setAttribute('data-ohne-huelle', '');
        d.style.cssText =
          'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;background:#fdf4f2;color:#172033;font:17px/1.45 system-ui,sans-serif;text-align:center';
        const satz = (text, stil) => {
          const p = document.createElement('p');
          p.textContent = text;
          p.style.cssText = 'margin:0;max-width:34rem;' + stil;
          return p;
        };
        const knopf = document.createElement('button');
        knopf.type = 'button';
        knopf.textContent = deutsch ? 'Neu laden' : 'Reload';
        knopf.style.cssText =
          'font:inherit;padding:8px 18px;border:0;border-radius:6px;background:#b3261e;color:#fff;cursor:pointer';
        knopf.addEventListener('click', () => location.reload());
        d.append(
          satz(
            deutsch
              ? 'Der PDF-Teil ist nicht vollständig gestartet. Bitte das Programm beenden und neu starten.'
              : 'The PDF part did not start completely. Please close the program and start it again.',
            'font-weight:600',
          ),
          satz(deutsch ? 'Deine Dokumente sind nicht betroffen.' : 'Your documents are not affected.', ''),
          knopf,
        );
        document.body.inert = true;
        document.documentElement.append(d);
        knopf.focus();
      },
      { once: true },
    );
  };
  const sw = navigator.serviceWorker;
  if (!sw) return wachen();
  try {
    ServiceWorkerContainer.prototype.register = () =>
      Promise.reject(new Error('In der Windows-App gibt es keinen Offline-Worker'));
  } catch {
    /* dann bleibt public/sw.js, das hier nichts übernimmt */
  }
  const abmelden = async () => {
    await Promise.all((await sw.getRegistrations()).map((r) => r.unregister().catch(() => false)));
    for (const name of await caches.keys()) if (name.startsWith('document-editor-')) await caches.delete(name);
  };
  // Der Editor-Kern meldet aus seinem Rahmen einen leeren Worker an, der nichts abfängt. Für ihn lohnt kein Neuladen.
  const unserer = sw.controller && /\/sw\.js(\?|$)/.test(sw.controller.scriptURL);
  const ZAEHLER = 'fb_ohne_worker';
  let n = 9;
  try {
    n = Number(sessionStorage.getItem(ZAEHLER)) || 0;
    if (unserer) sessionStorage.setItem(ZAEHLER, String(n + 1));
  } catch {
    /* ohne Zähler nicht neu laden: nie eine Schleife */
  }
  if (!unserer || n >= 3) {
    abmelden().catch(() => {});
    return wachen();
  }
  window.stop(); // die Seite aus dem alten Vorrat läuft gar nicht erst an
  const neu = () => location.reload();
  Promise.race([abmelden(), new Promise((r) => setTimeout(r, 4000))]).then(neu, neu);
})();
