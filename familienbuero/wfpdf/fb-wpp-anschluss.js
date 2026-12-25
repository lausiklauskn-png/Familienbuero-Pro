/* Familienbüro Pro: Anschluss der Bausteine aus Workflow PDF Pro (workflow-pdf/native/, bin/wpp-nachziehen.mjs) im Klon.
   Steht zwischen dem Lesekern des Klons (assets/lesekern/) und seinem Anschluss (assets/lesekern-anschluss.js).
   Der Knopf „OCR“ (native-ocr.js) liest erst „Schnell“ und eine schlecht gelesene Seite einmal „Genau“; dafür bestimmt er
   den Leser einer Seite über WFPLesekern.erzwungen. Der Anschluss des Klons kennt nur die Wahl in den Einstellungen –
   ohne diese Zeilen läse „Genau“ dieselbe Seite nur noch einmal mit „Schnell“. Umhüllt wird nichts doppelt: es bleibt der
   eine Anschluss des Klons, nur seine Frage nach dem Leser wird vorher hier beantwortet.

   Suche nach Bedeutung (Workflow PDF 1.2.18): neue Dokumente ordnet der Klon still ein und fragt vor jedem Block
   window.WFPEinordnenPause(); true = warten. Stapel, Prüfen, Einlesen und seine eigene Texterkennung kennt er selbst. Hier
   kommt dazu, was er nicht sieht: der Knopf „OCR“ des Bausteins (#wppOcrZeile) und eine Person, die in den letzten 1,5 s
   getippt, gewischt oder gezeichnet hat (gleiche Regel wie native-hintergrund.js in Workflow PDF Pro). */
(function () {
  'use strict';
  var RUHE = 1500;
  var zuletzt = -RUHE;
  ['pointerdown', 'pointermove', 'keydown', 'input', 'wheel', 'touchmove', 'scroll'].forEach(function (art) {
    window.addEventListener(
      art,
      function (e) {
        if (e.isTrusted && (art !== 'pointermove' || e.buttons)) zuletzt = performance.now();
      },
      { capture: true, passive: true },
    );
  });
  window.WFPEinordnenPause = function () {
    var zeile = document.getElementById('wppOcrZeile');
    return (!!zeile && !zeile.hidden) || performance.now() - zuletzt < RUHE;
  };
})();
(function () {
  'use strict';
  var kern = window.WFPSeitePutzen;
  if (!kern || typeof kern.fensterAnbinden !== 'function') return;
  var anbinden = kern.fensterAnbinden;
  kern.fensterAnbinden = function (welt, opt) {
    var wahl = opt && opt.leser;
    if (typeof wahl !== 'function') return anbinden(welt, opt);
    return anbinden(
      welt,
      Object.assign({}, opt, {
        leser: function () {
          var e = window.WFPLesekern && window.WFPLesekern.erzwungen;
          return e === 'paddle' || e === 'tesseract' ? e : wahl();
        },
      }),
    );
  };
})();
