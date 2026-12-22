/* Familienbüro Pro: bereitet den Einstellungsdialog des Klons für die Liste mit Zustand vor (workflow-pdf/native/
   native-einstellungen.js aus Workflow PDF Pro). Zwei Dinge sind im Klon anders als dort:
   1. „Texterkennung“ kommt vom Lesekern-Anschluss des Klons. Er wird zum Kasten „wppTexterkennung“, den die Liste kennt;
      der Erklärsatz geht hinter ⓘ. Schalter, Kennungen und Wirkung bleiben die des Klons.
   2. Eine Ablage mit Tresor gibt es hier nicht. Der Satz „Speicher“ steht darum unter „Weiteres“ – sonst zeigte die Liste
      einen roten Pflicht-Schritt „Ablage?“, den hier niemand erledigen kann. */
(function () {
  'use strict';
  var L = window.WFPLesekern;
  var P = window.ProBedienung;
  if (!L || !P || typeof L.abschnittHtml !== 'function') return;
  var html = L.abschnittHtml;
  var binden = L.binden;
  L.abschnittHtml = function () {
    return '<div data-fb-lesekern>' + html() + '</div>';
  };
  L.binden = function (d) {
    binden(d);
    var alt = d.querySelector('[data-fb-lesekern]');
    if (alt) {
      var kasten = P.kasten('texterkennung', 'Texterkennung', {
        erklaerung: alt.querySelector('[data-lesekern-hinweis]'),
      });
      kasten.element.id = 'wppTexterkennung';
      var h3 = alt.querySelector('h3');
      if (h3) h3.remove();
      while (alt.firstChild) kasten.rumpf.appendChild(alt.firstChild);
      alt.replaceWith(kasten.element);
    }
    var speicher = d.querySelector('#stSpeicher');
    var impressum = d.querySelector('a[href*="impressum"]');
    if (speicher && impressum) {
      var weiteres = document.createElement('div');
      impressum.parentElement.before(weiteres);
      weiteres.append(speicher, impressum.parentElement);
    }
  };
})();
