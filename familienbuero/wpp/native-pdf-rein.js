/* Schon betroffene Dateien bereinigen (Datenschutz-Befund WPP-B3, HS-WPP 22.12.2026). Neue Dateien schreibt pro-pdf-rein.js ohne Reste; was vorher
 * abgelegt wurde (bis 1.0.30 blieben gelöschte Seiten in der Datei), wird beim ersten Lesen geprüft: jeder Weg nach draußen –
 * Teilen, Herunterladen, Arbeitsstand, Sicherung, Zusammenführen – liest über WFP.DB.getFile und bekommt schon die saubere Fassung. Zurückgeschrieben
 * wird in der Dateifolge des Dokuments, und nur, wenn dort noch dieselben Bytes liegen. Unveränderte Originale und unterschriebene PDFs bleiben.
 *   Anschluss in einer anderen App: vorher window.WPPPdfRein = { zurueckschreiben, hinweis, melden } setzen oder später WPPPdfRein.einstellen({ … }):
 *     zurueckschreiben (ab Werk an): bereinigte Datei in der Dateifolge ablegen; aus oder ohne WPPDateiFolge wird nur gelesen, nie geschrieben
 *   Vermerk am Dokument: d.pdfRest = { grund, zeit } (dasselbe Feld wie im Kern ab 1.2.9, WFP.pdfRestMerken). Er bleibt, bis die Datei sauber neu
 *     geschrieben ist, reist mit Sicherung und Zurückholen, und vor Teilen, Herunterladen und Sichern wird gefragt (fragen) – nie, wenn der Kern selbst fragt.
 *     hinweis (ab Werk an): eigener Hinweis, einmal je Dokument und Grund, DE/EN/RU/AR · melden(grund, id): immer, id null, wenn unbekannt */
(function () {
  'use strict';
  var KEY = 'wpp_rein_v9', merk = null, gewarnt = {};
  function lesen() { if (merk) return merk; try { merk = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) { merk = {}; } return merk; }
  function zeichen(b) { var h = 2166136261, n = b.length, schritt = Math.max(1, Math.floor(n / 4096)); for (var i = 0; i < n; i += schritt) h = Math.imul(h ^ b[i], 16777619); return n + ':' + (h >>> 0).toString(36); }
  function merken(id, z) { var m = lesen(); m[id] = z; var k = Object.keys(m); if (k.length > 5000) delete m[k[0]]; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (_) {} }
  /* Aufräumen gescheitert: gespeichert ist trotzdem alles, aber beim Weitergeben könnte noch etwas darin stecken – das wird gesagt */
  var WARNUNG = ['Diese PDF ließ sich nicht aufräumen. Gelöschte Seiten könnten noch darin stecken – bitte nicht weitergeben.', 'This PDF could not be cleaned. Deleted pages may still be inside – please do not share it.', 'Не удалось очистить этот PDF. В нём могли остаться удалённые страницы – не передавайте его.', 'تعذّر تنظيف ملف PDF هذا. قد تكون الصفحات المحذوفة لا تزال بداخله – يُرجى عدم مشاركته.'];
  var GEMEINSAM = ['Achtung beim Weitergeben: Ein Bild einer gelöschten Seite kann noch in dieser PDF stecken.', 'Careful when sharing: an image from a deleted page may still be inside this PDF.', 'Осторожно при передаче: в этом PDF могло остаться изображение с удалённой страницы.', 'انتبه عند المشاركة: قد تبقى صورة من صفحة محذوفة داخل ملف PDF هذا.'];
  var ANGEHAENGT = ['Achtung beim Weitergeben: In dieser PDF stecken noch frühere Fassungen aus einem anderen Programm.', 'Careful when sharing: this PDF still contains earlier versions from another program.', 'Осторожно при передаче: в этом PDF остались прежние версии из другой программы.', 'انتبه عند المشاركة: لا يزال ملف PDF هذا يحتوي على نسخ سابقة من برنامج آخر.'];
  function sprache() { return Math.max(0, ['de', 'en', 'ru', 'ar'].indexOf(String(document.documentElement.lang || 'de').slice(0, 2))); }
  /* Jeder Grund geht an melden; der Hinweis kommt einmal je Dokument und Grund */
  function sagen(grund, id, fehler, ohneVermerk, beimLesen) {
    if (fehler) console.error('PDF aufräumen', fehler); try { if (API.melden) API.melden(grund, id || null); } catch (e) { console.error('PDF aufräumen', e); }
    if (id && !ohneVermerk) void vermerken(id, grund); if (API.still || beimLesen && kernFragt()) return;   // dort steht die Marke des Kerns, und vor dem Weitergeben fragt er
    var s = (id || '') + '|' + grund; if (!API.hinweis || gewarnt[s]) return; gewarnt[s] = true;
    // Steht gerade ein Hinweis mit Knopf da („Rückgängig“), erst danach: nie zwei Hinweise übereinander. satz() nimmt ihn in die andere Meldung mit.
    var zeigen = function (n) { if (gewarnt[s] === 'gesagt') return; var t = document.getElementById && document.getElementById('toast'); if (n < 40 && t && t.classList.contains('an') && t.querySelector('button')) { setTimeout(function () { zeigen(n + 1); }, 300); return; } var k = window.__wfpdf; if (k && k.dlg && k.dlg.toast) k.dlg.toast('⚠️ ' + text(grund)); };
    setTimeout(function () { zeigen(0); }, 0);
  }
  function text(grund) { return (grund === 'gemeinsam' ? GEMEINSAM : grund === 'angehaengt' ? ANGEHAENGT : WARNUNG)[sprache()]; }

  /* ---------- Vermerk am Dokument ---------- */
  var rest = new Map();   // Kennung → Grund, sofort; am Dokument folgt es gleich danach
  function dokument(id) { var S = window.__wfpdf && window.__wfpdf.S; return S && (S.doc && S.doc.id === id ? S.doc : (S.docs || []).concat(S.kaputt || []).find(function (x) { return x.id === id; })) || null; }
  function restVon(id) { var d = dokument(id); return rest.has(id) ? rest.get(id) : d && d.pdfRest && d.pdfRest.grund || ''; }
  function name(id) { var n = (dokument(id) || {}).name, St = window.WFP && window.WFP.Stand; return (St ? St.alsText(n) : n) || id; }
  function kernFragt() { return !!(window.WFP && typeof window.WFP.pdfRestMerken === 'function'); }
  async function vermerken(id, grund) {
    var d = dokument(id), war = d && d.pdfRest && d.pdfRest.grund || ''; if (rest.get(id) === grund && war === grund) return; rest.set(id, grund); if (!API.zurueckschreiben) return;
    try {
      if (kernFragt()) { await window.WFP.pdfRestMerken(id, grund); return; }
      if (window.WPPDocAendern) await window.WPPDocAendern(id, function (x) { if (!grund) delete x.pdfRest; else if (!x.pdfRest || x.pdfRest.grund !== grund) x.pdfRest = { grund: grund, zeit: new Date().toISOString() }; });
    } catch (e) { console.error('PDF-Vermerk', e); }
  }
  /* Nach jedem Schreiben: Was das Speichern gemeldet hat, kommt an das Dokument; ein alter Vermerk geht nur, wenn die neue Datei nachweislich sauber ist */
  async function nachSchreiben(id, bytes) {
    try { if (String(id).indexOf('~') >= 0 || !bytes || !bytes.length) return; var g = window.WFPPdfRein.grundVon(bytes); if (g === undefined) return; if (g) { await vermerken(id, g); return; }
    var d = dokument(id) || await window.WFP.DB.get('docs', id), war = rest.get(id) || d && d.pdfRest && d.pdfRest.grund; if (!war) return;
    var r = await window.WFPPdfRein.bytes(bytes, window.PDFLib, { geaendert: true, vorher: war }); await vermerken(id, r.grund && r.verdacht ? r.grund : ''); } catch (e) { console.error('PDF-Vermerk', e); }
  }
  /* Frage vor dem Weitergeben: true = weiter. Der Tipp auf „Trotzdem weitergeben“ ist zugleich der frische Tipp, den das Teilen braucht. */
  var F = { titel: ['Wirklich weitergeben?', 'Really share?', 'Действительно передать?', 'هل تريد المشاركة فعلاً؟'], ja: ['Trotzdem weitergeben', 'Share anyway', 'Всё равно передать', 'المشاركة رغم ذلك'], nein: ['Abbrechen', 'Cancel', 'Отмена', 'إلغاء'], sichern: ['Trotzdem sichern', 'Back up anyway', 'Всё равно сохранить копию', 'النسخ الاحتياطي رغم ذلك'], titelS: ['Trotzdem sichern?', 'Back up anyway?', 'Всё равно сохранить копию?', 'هل تريد النسخ الاحتياطي رغم ذلك؟'] };
  var erlaubt = new Map(), offeneFrage = null;
  function betroffen(ids) { return ids.filter(function (id, i) { var g = restVon(id); return g && ids.indexOf(id) === i && !(erlaubt.get(id + g) > Date.now()); }); }
  function fragen(ids, zweck) {
    var l = betroffen(ids); if (!l.length) return Promise.resolve(true); if (offeneFrage) return Promise.resolve(false); var i = sprache();
    return new Promise(function (fertig) {
      var g = document.createElement('div'), d = document.createElement('div'), el = function (art, t, k) { var x = document.createElement(art); x.textContent = t; if (k) x.className = k; return x; }; g.className = 'dlg-grund wpp-rest-frage'; d.className = 'dlg'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.dataset.keinUe = ''; offeneFrage = g;
      var zu = function (ja) { g.remove(); document.removeEventListener('keydown', taste, true); offeneFrage = null; if (ja) l.forEach(function (id) { erlaubt.set(id + restVon(id), Date.now() + 120000); }); fertig(ja); }, taste = function (e) { if (e.key === 'Escape') { e.stopPropagation(); zu(false); } };
      d.append(el('h2', F[zweck === 'sichern' ? 'titelS' : 'titel'][i])); var gruende = new Map(); l.forEach(function (id) { var t = text(restVon(id)); gruende.set(t, (gruende.get(t) || []).concat([name(id)])); });
      gruende.forEach(function (namen, t) { if (ids.length > 1) d.append(el('b', namen.slice(0, 5).join(', ') + (namen.length > 5 ? ' … (+' + (namen.length - 5) + ')' : ''))); d.append(el('p', '⚠️ ' + t)); });
      var z = el('div', '', 'zeile'), n = el('button', F.nein[i], 'knopf'), j = el('button', F[zweck === 'sichern' ? 'sichern' : 'ja'][i], 'knopf'); n.dataset.n = ''; j.dataset.restJa = ''; n.type = j.type = 'button'; n.onclick = function () { zu(false); }; j.onclick = function () { zu(true); }; z.append(n, j); d.append(z); g.append(d);
      g.addEventListener('click', function (e) { if (e.target === g) zu(false); }); document.addEventListener('keydown', taste, true); (document.getElementById('modals') || document.body).append(g); n.focus();
    });
  }
  /* Eine Ausgabe, die die Hülle selbst baut (Weitergeben, lesbare Kopien): liste = [{ id, name, bytes, m, neu, doc }].
     neu = frisch geschrieben: „angehaengt“ und „unterschrieben“ stecken nur in der alten Datei; dafür zählt, was das Schreiben selbst gemeldet hat.
     → Einträge, in denen noch etwas stecken kann */
  function verdaechtig(liste) {
    return liste.filter(function (e) { var g = restVon(e.id); if (e.neu && (g === 'angehaengt' || g === 'unterschrieben')) g = ''; return !!(g || e.neu && window.WFPPdfRein && window.WFPPdfRein.grundVon(e.bytes)); });
  }
  /* → true (weiter), false (abbrechen) oder 'bilder'. Ab Kern 1.2.9 ist es das Fenster des Kerns, mit Größe und „Als Bilder ausgeben“; sonst das eigene ohne diese Wahl */
  function frageAusgabe(liste) {
    var l = verdaechtig(liste), W = window.WFP; if (!l.length) return Promise.resolve(true);
    if (!kernFragt() || typeof W.pdfRestFrage !== 'function' || !W.PdfRein) return fragen(l.map(function (e) { return e.id; }));
    return W.pdfRestFrage(l.map(function (e) { return (liste.length > 1 ? '„' + (e.name || (dokument(e.id) || {}).name || '') + '“: ' : '') + W.PdfRein.WARNUNG; }), l.map(function (e) { return { doc: e.doc || dokument(e.id), bytes: e.bytes, m: e.m || 'original' }; }).filter(function (e) { return e.doc && e.bytes; }));
  }
  /* Teilen: jede Datei kennt ihre Dokumente (ausgabeHerkunft). Herunterladen: die Knöpfe, die eine Datei hinausgeben. */
  function wacheTeilen() {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || navigator.share.__wppRest) return; var kern = navigator.share;
    var neu = async function (daten) {
      if (!kernFragt()) { var k = window.__wfpdf, ids = []; (daten && daten.files || []).forEach(function (f) { ids = ids.concat(k && k.ausgabeHerkunft ? k.ausgabeHerkunft(f) : []); }); if (!await fragen(ids)) throw new DOMException('Abgebrochen', 'AbortError'); }
      return kern.call(navigator, daten); }; neu.__wppRest = true;
    try { Object.defineProperty(navigator, 'share', { configurable: true, value: neu }); } catch (_) {}
  }
  function wacheKnopf(e) {
    var b = e.target && e.target.closest && e.target.closest('#modals .dlg [data-dl], #modals .dlg button.wahl[data-m], #modals .dlg [data-weg]'); if (!b || b.disabled || kernFragt() || !API.zurueckschreiben) return;
    if (b.dataset.restFrei) { delete b.dataset.restFrei; return; } var k = window.__wfpdf, S = k && k.S, ids; if (!S) return;
    if (b.dataset.weg !== undefined) { if (b.dataset.weg === 'teilen') return; ids = (S.docs || []).filter(function (x) { return x.folderId === S.aktOrdner; }).map(function (x) { return x.id; }); }
    else if (S.doc && document.getElementById('sc-ed') && document.getElementById('sc-ed').classList.contains('on')) ids = [S.doc.id]; else ids = (window.__wfpdfTeilen && window.__wfpdfTeilen.ids) || [];
    var ungelesen = ids.filter(function (id) { return !lesen()[id]; }); if (!ungelesen.length && !betroffen(ids).length) return;
    e.preventDefault(); e.stopImmediatePropagation();
    (async function () { for (var i = 0; i < ungelesen.length; i++) await window.WFP.DB.getFile(ungelesen[i]).catch(function () {}); if (await fragen(ids) && b.isConnected) { b.dataset.restFrei = '1'; b.click(); } })();
  }
  function offen() { var k = window.__wfpdf; return k && k.S && k.S.doc ? k.S.doc.id : null; }
  /* Aus welchem Dokument entstand dieses? „gemeinsam“ sieht man einer neu gespeicherten Datei nicht mehr an, darum erbt sie den Grund der Quelle und
     wird mit ihm im Blick geprüft (Übersetzung, Teil, ausgefüllte Kopie) */
  function geerbt(d) { if (!d || d.pdfRest) return ''; var q = [d.uebersetzung, d.teilVon, d.ausgefuellt].map(function (x) { return x && x.quelle; }).filter(Boolean), g = ''; q.some(function (id) { return g = restVon(id); }); return g; }
  function pruefen(d, roh) { return window.WFPPdfRein.bytes(roh, window.PDFLib, { geaendert: !!(d && (d.wppOcr || d.teilVon || d.stapelVon)), herausgenommen: !!(d && (d.teilVon || d.stapelVon)), seiten: d && d.pages && d.pages.length, vorher: d && d.pdfRest && d.pdfRest.grund || geerbt(d) || undefined }); }
  /* Für die Sicherung: sie liest im Tor der Ablage, nicht über DB.getFile. Gibt nur Kopien zurück, schreibt nichts. */
  var API = window.WPPPdfRein = Object.assign({ zurueckschreiben: true, hinweis: true, melden: null, still: 0 }, window.WPPPdfRein, { einstellen: function (o) { return Object.assign(API, o); }, restVon: restVon, vermerken: vermerken, fragen: fragen, verdaechtig: verdaechtig, frageAusgabe: frageAusgabe, wacheTeilen: wacheTeilen, kernFragt: kernFragt,
    /* Der Satz zu einem Grund für eine andere Meldung („Seiten übernommen. …“); der eigene Hinweis entfällt dann */
    satz: function (grund, id) { if (!grund) return ''; gewarnt[(id || '') + '|' + grund] = 'gesagt'; return '⚠️ ' + text(grund); },
    /* → { bytes, grund, bereinigt }; grund auch der schon am Dokument vermerkte */
    ausgabe: async function (d, b, leise) { var war = d && d.pdfRest && d.pdfRest.grund || ''; if (!b || b[0] !== 37 || !window.PDFLib) return { bytes: b, grund: war, bereinigt: false }; try { var r = await pruefen(d, b), g = r.grund && r.verdacht ? r.grund : ''; if (g && !leise) sagen(g, d && d.id, null, false, true); return { bytes: r.bytes, grund: g || war, bereinigt: r.geaendert }; } catch (e) { if (!leise) sagen('unlesbar', d && d.id, e, false, true); return { bytes: b, grund: 'unlesbar', bereinigt: false }; } },
    fuerAusgabe: async function (d, b) { return (await API.ausgabe(d, b)).bytes; },
    /* Die aufgehobene Fassung vor der Texterkennung: hat sie mehr Seiten als das Dokument, trägt sie gelöschte und bleibt draußen */
    mehrSeiten: async function (d, b) { if (!b || b[0] !== 37) return false; try { return (await window.PDFLib.PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false })).getPageCount() > d.pages.length; } catch (_) { return false; } },
    vorOcrPasst: async function (d, b) { try { return (await window.PDFLib.PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false })).getPageCount() === d.pages.length; } catch (_) { return false; } } });
  function anbinden() {
    if (!window.WFPPdfRein) return; window.WFPPdfRein.melden = function (g, i) { sagen(g, offen(), i.fehler, true); }; /* den Vermerk setzt nachSchreiben: geschrieben wird vielleicht in ein anderes Dokument */ window.WFPPdfRein.speichernUmhuellen(); var W = window.WFP, DB = W && W.DB; if (!DB || DB.__wppRein) return; DB.__wppRein = true; wacheTeilen(); document.addEventListener('click', wacheKnopf, true); var kern = DB.getFile;
    var gleich = function (a, b) { if (!a || !b || a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }, als = function (b) { return b instanceof Uint8Array ? b : new Uint8Array(b); };
    var erbeGesehen = new Set(), neuLesen = async function (id) {
      var b = await kern.call(DB, id); if (!b || !b.length || b[0] !== 37 || String(id).indexOf('~') >= 0) return b;
      var roh = als(b), z = zeichen(roh), m = String(lesen()[id] || ''), erbt0 = geerbt(dokument(id)) && !erbeGesehen.has(id + z);
      // Eben selbst sauber gespeichert heißt bei einem Abkömmling nicht viel: „gemeinsam“ sieht das Speichern nicht mehr. Einmal mit dem Grund der Quelle prüfen
      if (erbt0) erbeGesehen.add(id + z); if (m === z && !erbt0) return b; if (m.indexOf(z + '|') === 0) { sagen(m.slice(z.length + 1), id, null, false, true); return b; }   // schon geprüft, der Grund gilt weiter
      try {
        var d = await DB.get('docs', id), r = await pruefen(d, roh);
        var bleibt = r.grund && r.verdacht ? '|' + r.grund : ''; if (bleibt) sagen(r.grund, id, null, false, true);
        var frei = !r.grund && d && d.pdfRest ? function () { return vermerken(id, ''); } : null;   // mit dem alten Grund im Blick geprüft und nichts gefunden
        if (!r.geaendert) { merken(id, z + bleibt); if (frei) void frei(); return b; } if (!API.zurueckschreiben || typeof window.WPPDateiFolge !== 'function') return r.bytes;
        var neu = r.bytes, seiteWeg = r.bericht && r.bericht.seiten > 0;
        void window.WPPDateiFolge(id, async function () {
          var jetzt = await kern.call(DB, id); if (!gleich(jetzt && als(jetzt), roh)) return; await DB.put('files', { id: id, bytes: neu }); merken(id, zeichen(neu) + bleibt); if (frei) await frei();
          if (seiteWeg && d && d.quelle !== 'foto') await DB.del('files', id + '~original');   // die Datei aus dem Eingang trägt die gelöschte Seite noch
          // Die aufgehobene Fassung vor der Texterkennung trägt die gelöschten Seiten noch – und ginge in die Sicherung
          if (seiteWeg && d && d.wppOcr && d.wppOcr.vorOcr && window.WPPDocAendern) { await DB.del('files', id + '~vorOcr'); await window.WPPDocAendern(id, function (x) { if (x.wppOcr) x.wppOcr = Object.assign({}, x.wppOcr, { vorOcr: false }); }); }
          // Ebenso das Original vor „Text ändern“: aufräumen, geht das nicht, weg damit
          var vt = await DB.get('files', id + '~vorText'); if (vt && vt.bytes) try { var rv = await pruefen(Object.assign({}, d, { wppOcr: (d && d.wppOcr) || {} }), als(vt.bytes)); if (rv.geaendert) await DB.put('files', Object.assign({}, vt, { bytes: rv.bytes })); } catch (_) { await DB.del('files', id + '~vorText'); }
        }).catch(function (e) { console.error('PDF bereinigen', e); });
        return neu;
      } catch (e) { sagen('unlesbar', id, e, false, true); return b; }
    };
    // Was die App gerade selbst sauber gespeichert hat, nicht beim nächsten Lesen noch einmal prüfen (große Dateien: 1–2 s je Änderung)
    var mitText = API.zurueckschreiben && window.WPPDateiMitText; if (mitText) window.WPPDateiMitText = async function (db, id, bytes) { var e = await mitText.apply(this, arguments); if (window.WFPPdfRein.istSauber(bytes)) merken(id, zeichen(bytes)); await nachSchreiben(id, bytes); return e; };
    if (DB.putFile) { var ablegen = DB.putFile; DB.putFile = async function (id, bytes) { var e = await ablegen.apply(DB, arguments); if (window.WFPPdfRein.istSauber(bytes)) merken(id, zeichen(bytes)); await nachSchreiben(id, bytes); return e; }; }
    neuLesen.__kern = kern; DB.getFile = neuLesen;
  }
  document.addEventListener('DOMContentLoaded', anbinden);
})();
