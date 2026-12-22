/* Familienbüro Pro: Anschluss der Bausteine aus Workflow PDF Pro (workflow-pdf/native/, bin/wpp-nachziehen.mjs) im Klon.
   Steht zwischen dem Lesekern des Klons (assets/lesekern/) und seinem Anschluss (assets/lesekern-anschluss.js).
   Der Knopf „OCR“ (native-ocr.js) liest erst „Schnell“ und eine schlecht gelesene Seite einmal „Genau“; dafür bestimmt er
   den Leser einer Seite über WFPLesekern.erzwungen. Der Anschluss des Klons kennt nur die Wahl in den Einstellungen –
   ohne diese Zeilen läse „Genau“ dieselbe Seite nur noch einmal mit „Schnell“. Umhüllt wird nichts doppelt: es bleibt der
   eine Anschluss des Klons, nur seine Frage nach dem Leser wird vorher hier beantwortet. */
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
