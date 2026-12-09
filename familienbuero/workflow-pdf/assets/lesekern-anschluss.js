/* „Seiten putzen“ und „Genau“ (PaddleOCR) vor jeder Texterkennung von Workflow PDF (Klaus 09.12.2026 über die
 * Hauptsitzung: „Ja, Seite putzen bauen lassen.“ · „Ja, PaddleOCR bauen lassen.“).
 *
 * Der gemeinsame Lesekern liegt BYTE-GLEICH in assets/lesekern/ (Quelle: Workflow-PDF-Pro native/lesekern/,
 * Pins in assets/lesekern/HERKUNFT.json und lesekern-herkunft.json, Probe tests/herkunft.mjs). Nie dort ändern.
 * Vorlage dieses Anschlusses: Workflow-PDF-Pro native/native-lesekern.js.
 *
 * Wie es greift: scanner.js, uebersetzung.js, stapel.js und der Prüfkern laden Tesseract erst bei Bedarf und setzen
 * dabei window.Tesseract. fensterAnbinden fängt diese Zuweisung ab — jede Leinwand wird vor dem Lesen geputzt
 * (Farbmuster, Papier, Schräglage) und mit Seitenaufteilung „automatisch“ (PSM 3 statt PSM 6) gelesen; die Kästen
 * werden auf die ungeputzte Seite zurückgerechnet. Das gespeicherte Bild/PDF bleibt unverändert.
 * Ausgenommen: der Prüfkern (pruefer-anhang.js) — er sucht versteckte, auch blasse Anweisungen.
 *
 * „Genau“ (PaddleOCR) ab Werk nur, wenn die Seite isoliert ist (crossOriginIsolated: mehrere Rechenfäden).
 * GitHub Pages setzt keine eigenen Kopfzeilen (COOP/COEP) → hier ein Faden → ab Werk „Schnell“ (Tesseract).
 * Wählbar in ⚙️ Einstellungen → „Texterkennung“. Kyrillisch liest immer Tesseract.
 * Aus nur für Proben/Gegenproben: localStorage „wfp_seite_putzen_v1“ = „aus“.
 */
(function () {
  'use strict';
  var Kern = window.WFPSeitePutzen;
  if (!Kern) return;
  var SCHLUESSEL = 'wfp_seite_putzen_v1', LESER = 'wfp_texterkennung_v1';
  var mehr = window.WFPPaddleLeser && window.WFPPaddleLeser.mehrfaden ? window.WFPPaddleLeser.mehrfaden() : !!self.crossOriginIsolated;
  // Regel der Hauptsitzung: „Genau“ ab Werk nur, wenn isoliert (mehrere Fäden). Auf GitHub Pages nie.
  var VORGABE = mehr && !!self.crossOriginIsolated && (navigator.hardwareConcurrency || 1) >= 2 ? 'genau' : 'schnell';
  function wahl() { try { var w = localStorage.getItem(LESER); return w === 'schnell' || w === 'genau' ? w : VORGABE; } catch (_) { return VORGABE; } }
  var stand = { fassung: Kern.FASSUNG, geputzt: 0, ausgelassen: 0, letzte: null };
  function an() { try { return localStorage.getItem(SCHLUESSEL) !== 'aus'; } catch (_) { return true; } }
  function vomPruefkern() { try { return /pruefer-anhang\.js/.test(String(new Error().stack || '')); } catch (_) { return false; } }
  Kern.fensterAnbinden(window, {
    an: an,
    leser: function () { return wahl() === 'genau' ? 'paddle' : 'tesseract'; },
    paddle: function () { return window.WFPPaddleLeser || null; },
    auslassen: function () { var j = vomPruefkern(); if (j) stand.ausgelassen++; return j; },
    melde: function (m) { stand.geputzt++; stand.letzte = m; if (m.leser === 'paddle') stand.paddle = (stand.paddle || 0) + 1; if (m.ersatz) { stand.ersatz = (stand.ersatz || 0) + 1; stand.ersatzGrund = m.ersatz; } }
  });

  /* Einstellungen: Abschnitt „Texterkennung“ (wie WFPNetz: abschnittHtml() + binden(d)). Wirkt sofort. */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function abschnittHtml() {
    var w = wahl();
    return '<h3 style="margin:14px 0 0;font-size:1rem">Texterkennung</h3>'
      + '<div class="lesekern-wahl" role="radiogroup" aria-label="Texterkennung" data-lesekern>'
      + [['genau', 'Genau (PaddleOCR)'], ['schnell', 'Schnell (Tesseract)']].map(function (o) {
        return '<label style="font-weight:400"><input type="radio" name="wfpOcr" value="' + o[0] + '"' + (w === o[0] ? ' checked' : '') + ' data-ocr-wahl> ' + esc(o[1]) + (o[0] === VORGABE ? ' <span class="hinweis">· ab Werk</span>' : '') + '</label>';
      }).join(' ') + '</div>'
      + '<p class="hinweis" data-lesekern-hinweis>Auf dem Gerät, ohne Netz. Vorher werden die Seiten geputzt (Farbmuster weg, Papier ausgeglichen, gerade gezogen); dein gespeichertes Bild bleibt unverändert. Genau liest deutlich besser, braucht aber länger und mehr Speicher' + (mehr ? '' : ' — in diesem Browser mit nur einem Rechenfaden') + '. Kyrillisch liest immer Tesseract.</p>'
      + '<p class="hinweis" data-lesekern-lizenz>Lizenzen: PaddleOCR-Modelle (Apache-2.0), ONNX Runtime Web (MIT), Tesseract (Apache-2.0) – in assets/lesekern/ und vendor/tesseract/.</p>';
  }
  function binden(d) {
    d.querySelectorAll('[data-ocr-wahl]').forEach(function (r) { r.onchange = function () { if (r.checked) waehlen(r.value); }; });
  }
  function waehlen(w) { try { localStorage.setItem(LESER, w === 'genau' ? 'genau' : 'schnell'); } catch (_) {} }
  window.WFPLesekern = { stand: stand, an: an, wahl: wahl, vorgabe: VORGABE, mehrfaden: mehr, waehlen: waehlen, abschnittHtml: abschnittHtml, binden: binden };
})();
