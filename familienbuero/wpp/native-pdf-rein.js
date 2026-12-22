/* Schon betroffene Dateien bereinigen (Datenschutz-Befund WPP-B3, HS-WPP 22.12.2026). Neue Dateien schreibt pro-pdf-rein.js ohne Reste; was vorher
 * abgelegt wurde (bis 1.0.30 blieben gelöschte Seiten in der Datei), wird beim ersten Lesen geprüft: jeder Weg nach draußen –
 * Teilen, Herunterladen, Arbeitsstand, Sicherung, Zusammenführen – liest über WFP.DB.getFile und bekommt schon die saubere Fassung. Zurückgeschrieben
 * wird in der Dateifolge des Dokuments, und nur, wenn dort noch dieselben Bytes liegen. Unveränderte Originale und unterschriebene PDFs bleiben. */
(function () {
  'use strict';
  var KEY = 'wpp_rein_v1', merk = null;
  function lesen() { if (merk) return merk; try { merk = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) { merk = {}; } return merk; }
  function zeichen(b) { var h = 2166136261, n = b.length, schritt = Math.max(1, Math.floor(n / 4096)); for (var i = 0; i < n; i += schritt) h = Math.imul(h ^ b[i], 16777619); return n + ':' + (h >>> 0).toString(36); }
  function merken(id, z) { var m = lesen(); m[id] = z; var k = Object.keys(m); if (k.length > 5000) delete m[k[0]]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (_) {} }
  /* Aufräumen gescheitert: gespeichert ist trotzdem alles, aber beim Weitergeben könnte noch etwas darin stecken – das wird gesagt */
  var WARNUNG = ['Diese PDF ließ sich nicht aufräumen. Gelöschte Seiten könnten noch darin stecken – bitte nicht weitergeben.', 'This PDF could not be cleaned. Deleted pages may still be inside – please do not share it.', 'Не удалось очистить этот PDF. В нём могли остаться удалённые страницы – не передавайте его.', 'تعذّر تنظيف ملف PDF هذا. قد تكون الصفحات المحذوفة لا تزال بداخله – يُرجى عدم مشاركته.'];
  function warnen(e) { console.error('PDF aufräumen', e); var k = window.__wfpdf; if (k && k.dlg && k.dlg.toast) setTimeout(function () { k.dlg.toast('⚠️ ' + WARNUNG[Math.max(0, ['de', 'en', 'ru', 'ar'].indexOf(String(document.documentElement.lang || 'de').slice(0, 2)))]); }, 0); }
  function anbinden() {
    if (!window.WFPPdfRein) return; window.WFPPdfRein.beiFehler = warnen; window.WFPPdfRein.speichernUmhuellen(window.PDFLib); var W = window.WFP, DB = W && W.DB; if (!DB || DB.__wppRein) return; DB.__wppRein = true; var kern = DB.getFile;
    DB.getFile = async function (id) {
      var b = await kern.call(DB, id); if (!b || !b.length || b[0] !== 37 || String(id).indexOf('~') >= 0) return b;
      var roh = b instanceof Uint8Array ? b : new Uint8Array(b), z = zeichen(roh); if (lesen()[id] === z) return b;
      try {
        var d = await DB.get('docs', id), unser = !!(d && (d.wppOcr || d.teilVon || d.stapelVon || d.wppZusammen)), r = await window.WFPPdfRein.bytes(roh, window.PDFLib, { gepackt: unser, seiten: d && d.pages && d.pages.length });
        if (!r.geaendert) { merken(id, z); return b; }
        var neu = r.bytes; void window.WPPDateiFolge(id, async function () { var jetzt = await kern.call(DB, id); if (!jetzt || zeichen(new Uint8Array(jetzt)) !== z) return; await DB.put('files', { id: id, bytes: neu }); merken(id, zeichen(neu)); }).catch(function (e) { console.error('PDF bereinigen', e); });
        return neu;
      } catch (e) { warnen(e); return b; }
    };
  }
  document.addEventListener('DOMContentLoaded', anbinden);
})();
