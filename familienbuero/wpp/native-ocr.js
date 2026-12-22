/* Knopf „OCR“ in der Kopfleiste (HS5 für Klaus, 21.12.2026; Vorbild Familienbüro Pro 0.1.13).
 *
 * EIN runder Knopf, nur das Wort „OCR“ im Emblem, eine Neon-Lampe darin: grün = Texterkennung an, rot = aus. Ab Werk an,
 * gemerkt in localStorage „wpp_ocr_v1“. Breit steht er vorn in der Knopfgruppe der Kopfleiste, am Handy (≤ 600 px) in der
 * zweiten Zeile rechts – links neben der Lasche mit den Lampen des Knotens.
 *
 * Wirkung: gilt für das EINE geöffnete Dokument. Der Kern (upstream/, byte-gleich) liest beim Öffnen die Seiten ohne
 * Textebene selbst (scanTextLesen, nur für die Suche). Diese Hülle
 *   • AN: lässt ihn lesen – schneller als Hybrid (erst „Schnell“ = Tesseract, eine schlecht gelesene Seite einmal „Genau“ =
 *     PaddleOCR; nach 2 schlechten Seiten in Folge gleich „Genau“, jede 4. Seite wieder erst „Schnell“; Vorbild Familienakte
 *     2.28.130, Datei-Organizer 0.4.48) – und legt danach den erkannten Text als unsichtbare Textschicht in die gespeicherte
 *     PDF. Das Bild bleibt, wie es ist; Teilen und Ausgabe sind danach durchsuchbar, beim nächsten Öffnen liest nichts neu.
 *   • AUS: weist die Arbeitskraft des Kerns ab – es wird nichts gelesen (läuft gerade etwas, hält es nach der Seite an).
 *     Die Prüfung auf versteckte Anweisungen (Prüfkern, eigene Arbeitskraft) bleibt unberührt.
 *   • Tipp auf AN bei offenem Dokument mit ungelesenen Scan-Seiten: die Erkennung startet sofort (Dokument wird an
 *     derselben Stelle neu geöffnet). Kein Massenlauf, kein zusätzliches Fenster.
 * Fortschritt: eine schmale Zeile unter der Suche im Dokument „Texterkennung · Seite 2 von 4“ mit wandernden Punkten.
 */
(function () {
  'use strict';
  if (window.WPPOcr) return;
  var SCHLUESSEL = 'wpp_ocr_v1';
  // Hybrid (Familienakte stapel-werkzeug/kern: unsicherVerdichten, direktGenau) – dieselben Zahlen.
  var SCHLECHT_AB = 15, SCHLECHT_ANTEIL = 0.12, GENAU_AB = 2, PROBE_ALLE = 4;
  var LAMPE = { an: '#3f9b5a', aus: '#c62828' };
  var stand = { seiten: [], schnell: 0, genau: 0, nachgelesen: 0, direkt: 0, abgewiesen: 0, schichten: [] };

  var spr = function () { return String(document.documentElement.lang || 'de').slice(0, 2).toLowerCase(); };
  // RU/AR aus dem gemeinsamen Wörterbuch (native-texte.js); fehlt dort ein Satz, steht Englisch
  var L = function (de, en) { return window.WPPTexte ? window.WPPTexte.L(de, en) : spr() === 'de' ? de : en; };
  function an() { try { return localStorage.getItem(SCHLUESSEL) !== 'aus'; } catch (_) { return true; } }
  function setzen(wert) { try { localStorage.setItem(SCHLUESSEL, wert ? 'an' : 'aus'); } catch (_) {} }

  /* Datei ersetzen und den Seitentext in derselben Folge neu setzen, ohne dass das Fach „texte“ zwischendurch fehlt.
     DB.putFile (Kern, auch der Tresor) löscht „texte“ und die Vektoren, damit kein veralteter Text bleibt; wer den neuen Text schon hat,
     schreibt ihn hier gleich darüber: erst die Datei, dann den Text (überschreiben, nie löschen), dann die Vektoren weg (die Bedeutungssuche
     ordnet neu ein). Ohne Text (rec = null) bleibt es beim Weg des Kerns. Gegenprobe-Schalter window.__dateiAltLoeschen = alter Weg. */
  async function dateiMitText(DB, id, bytes, rec) {
    if (!rec || window.__dateiAltLoeschen) { await DB.putFile(id, bytes); if (rec) await DB.put('texte', rec); return; }
    await DB.put('files', { id: id, bytes: bytes });
    await DB.put('texte', rec);
    if (typeof DB.vektorenWeg === 'function') await DB.vektorenWeg(id);
  }
  window.WPPDateiMitText = dateiMitText;
  /* Je Dokument schreibt immer nur einer die Datei (Textschicht, Markieren, Seiten): Lesen, Rechnen und Ablegen laufen nacheinander.
     Sonst legte der langsamere eine Datei ab, die auf dem alten Stand beruht, und die Arbeit des anderen wäre weg. */
  var folgen = new Map();
  /* Dokument-Datensatz ändern, nur die eigenen Angaben (Kern 1.2.5, DB.aendern): Lesen, Ändern und Schreiben in einem Zug. Wer den ganzen
     Datensatz schriebe, nähme zurück, was inzwischen ein anderer gespeichert hat (Name, Ordner, Feldwert). fn(x) setzt nur Eigenes, mit
     eigenen Kopien (JSON), und läuft auch auf den Objekten im Speicher (offenes Dokument, Eintrag der Liste), sonst überschriebe deren
     nächstes Speichern es wieder. Ergebnis: der Datensatz, null = Dokument inzwischen gelöscht (wird nicht wieder angelegt). */
  window.WPPDocAendern = async function (id, fn) {
    var S = window.__wfpdf && window.__wfpdf.S, eintrag = function () { return ((S && S.docs) || []).find(function (x) { return x.id === id; }); };
    if (S && S.doc && S.doc.id === id) fn(S.doc);
    var e = eintrag(); if (e && e !== S.doc) fn(e);
    var r = await window.WFP.dbAendern(window.WFP.DB, 'docs', id, function (x) { fn(x); });
    var e2 = eintrag(); if (r && e2 && e2 !== e && e2 !== S.doc) fn(e2);   // die Liste wurde inzwischen neu geladen
    return r;
  };
  function feldEl(fid) { return Array.from(document.querySelectorAll('#seiten .feld')).filter(function (el) { return el.dataset.id === String(fid); }).map(function (el) { return el.querySelector('input,textarea'); })[0] || null; }
  /* Brücke beim Weitertippen (dritte Abnahme HS-WPP, 22.12.2026: „Mara Testfeld“ → „Mara Testfd“). Entstehen die Seiten neu, verschwindet das
     Eingabefeld für 60–230 ms, und echte Tasten gingen ins Leere. Darum übernimmt VOR dem Umbau ein unsichtbares Feld an derselben Stelle Wert,
     Schreibstelle und Fokus (die Tastatur bleibt offen); danach gehen Wert und Schreibstelle ins neue Feld, der Kern speichert über dessen
     input-Ereignis.
     Vor dem Umbau aufrufen, die gelieferte Funktion danach (auch nach Fehlern). Verschachtelt = dieselbe Brücke, das äußerste Ende zählt.
     • Tippt der Nutzer währenddessen in ein anderes Feld (oder Tab), wandert die Brücke mit; tippt er woanders hin, wird nur noch gespeichert.
     • Dokument inzwischen gewechselt oder zu: der Text geht in den Datensatz SEINES Dokuments.
     • Zusammensetzende Eingabe (Wortvorschläge): Text sofort übertragen, der Fokus erst nach compositionend oder 1,5 s Ruhe. */
  var bruecke = null, FELDER = '#seiten .feld input, #seiten .feld textarea';
  var istFeld = function (el) { return !!el && !!el.closest && !!el.closest('#seiten .feld') && 'value' in el; };
  var stelleVon = function (el) { try { return el.selectionStart == null ? null : [el.selectionStart, el.selectionEnd]; } catch (_) { return null; } };
  var stelleSetzen = function (el, st) { if (st) try { el.setSelectionRange(st[0], st[1]); } catch (_) {} };
  function brueckeAuf(id) {
    var B = { id: id, n: 1, el: null, fid: null, alt: null, werte: {}, komp: false, uhr: 0, nachlauf: false };
    var S = window.__wfpdf.S;
    B.merken = function () { if (!B.el || !B.fid) return; B.werte[B.fid].jetzt = B.el.value; if (!B.nachlauf && B.alt && B.alt.isConnected) B.alt.value = B.el.value; };
    B.auf = function (feld) { // Brücke für dieses Feld (neu oder gewandert)
      B.merken(); var fid = feld.closest('.feld').dataset.id, st = stelleVon(feld), w = B.werte[fid] = B.werte[fid] || { start: feld.value, jetzt: feld.value }, r = feld.getBoundingClientRect();
      B.fid = fid; B.alt = feld; if (window.__ohneBruecke) return;
      var el = document.createElement(feld.tagName === 'TEXTAREA' ? 'textarea' : 'input'); if (feld.type && el.tagName === 'INPUT') el.type = feld.type;
      ['inputmode', 'enterkeyhint', 'autocapitalize', 'autocomplete', 'autocorrect', 'spellcheck', 'lang', 'dir', 'aria-label'].forEach(function (a) { if (feld.hasAttribute(a)) el.setAttribute(a, feld.getAttribute(a)); });
      el.className = 'wpp-bruecke'; el.tabIndex = -1; el.dataset.keinUe = '';
      el.style.cssText = 'position:fixed;margin:0;padding:0;border:0;opacity:0;pointer-events:none;z-index:-1;font-size:16px;left:' + Math.max(0, Math.min(innerWidth - 40, r.left)) + 'px;top:' + Math.max(0, Math.min(innerHeight - 30, r.top)) + 'px;width:' + Math.max(40, Math.min(innerWidth, r.width)) + 'px;height:' + Math.max(16, Math.min(200, r.height)) + 'px';
      el.value = w.jetzt; var weg = B.el; B.el = el; B.komp = false; document.body.appendChild(el); el.focus({ preventScroll: true }); stelleSetzen(el, st); if (weg) weg.remove();
      // schreibt inzwischen jemand anders ins alte Feld (Diktat, Copilot), gilt dessen Stand
      feld.addEventListener('input', function () { if (bruecke === B && B.alt === feld && B.el === el && feld.value !== el.value) { el.value = feld.value; B.merken(); } });
      el.addEventListener('compositionstart', function () { B.komp = true; });
      el.addEventListener('compositionend', function () { B.komp = false; if (B.nachlauf) setTimeout(B.schluss, 0); });
      el.addEventListener('input', function () { B.merken(); if (B.nachlauf) { B.uebertragen(); B.ruhe(); } });
      el.addEventListener('keydown', function (e) { if (e.key !== 'Tab' || e.ctrlKey || e.altKey) return; var l = Array.from(document.querySelectorAll(FELDER)), k = l.findIndex(function (x) { return x.closest('.feld').dataset.id === B.fid; }), z = l[k + (e.shiftKey ? -1 : 1)]; if (k >= 0 && z) { e.preventDefault(); z.focus(); } });
    };
    // Ein Feld, das in dieser Zeit angetippt wird, verschwindet ebenso: die Brücke wandert dorthin (nach dem Tipp, dann steht die Schreibstelle)
    B.fokus = function (e) { var f = e.target; if (istFeld(f) && f !== B.alt && !B.nachlauf) setTimeout(function () { if (bruecke === B && !B.nachlauf && document.activeElement === f) B.auf(f); }, 0); };
    B.ruhe = function () { clearTimeout(B.uhr); B.uhr = setTimeout(B.schluss, 1500); };
    B.uebertragen = function () {
      var offen = !!S.doc && S.doc.id === id && document.getElementById('sc-ed').classList.contains('on'), rest = [];
      Object.keys(B.werte).forEach(function (fid) {
        var w = B.werte[fid]; if (w.jetzt === w.start) return; var i = offen ? feldEl(fid) : null;
        if (!i) { rest.push([fid, w.jetzt]); w.start = w.jetzt; return; }
        w.start = w.jetzt; i.value = w.jetzt; i.dispatchEvent(new Event('input', { bubbles: true }));
      });
      if (rest.length) window.WPPDocAendern(id, function (x) { rest.forEach(function (p) { var f = (x.fields || []).find(function (y) { return String(y.id) === p[0]; }); if (f) f.value = p[1]; }); x.updatedAt = new Date().toISOString(); }).catch(function (e) { console.error(e); });
    };
    B.schluss = function () {
      if (bruecke !== B) return; clearTimeout(B.uhr); bruecke = null; document.removeEventListener('focusin', B.fokus, true); B.merken();
      var da = B.el ? document.activeElement === B.el : document.activeElement === document.body || !document.activeElement, st = B.el ? stelleVon(B.el) : B.alt && stelleVon(B.alt); B.uebertragen();
      var i = da && B.fid && S.doc && S.doc.id === id && document.getElementById('sc-ed').classList.contains('on') ? feldEl(B.fid) : null;
      if (i) { i.focus({ preventScroll: true }); stelleSetzen(i, st); }
      if (B.el) B.el.remove();
    };
    document.addEventListener('focusin', B.fokus, true);
    if (istFeld(document.activeElement)) B.auf(document.activeElement);
    return B;
  }
  /* Wache für jedes Zeichnen in einem Zug (Zoom, Drehen des Geräts, der zweite Schritt des Kerns unter 50 %): verschwindet das Feld, in dem
     getippt wird, bekommt sein Nachfolger Fokus und Schreibstelle, noch bevor die nächste Taste ankommt. */
  var zuletzt = null;
  document.addEventListener('focusin', function (e) { zuletzt = istFeld(e.target) ? { el: e.target, fid: e.target.closest('.feld').dataset.id, id: window.__wfpdf.S.doc && window.__wfpdf.S.doc.id } : null; }, true);
  document.addEventListener('focusout', function (e) { setTimeout(function () { if (zuletzt && zuletzt.el === e.target && e.target.isConnected && document.activeElement !== e.target) zuletzt = null; }, 0); }, true);
  function wacheStellen() {
    var box = document.getElementById('seiten'); if (!box) return;
    new MutationObserver(function () {
      var z = zuletzt; if (!z || z.el.isConnected || bruecke || window.__ohneWache) return; var S = window.__wfpdf.S;
      if (!S.doc || S.doc.id !== z.id || (document.activeElement && document.activeElement !== document.body)) { zuletzt = null; return; }
      var i = feldEl(z.fid), st = stelleVon(z.el); if (i) { i.focus({ preventScroll: true }); stelleSetzen(i, st); } else zuletzt = null;
    }).observe(box, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wacheStellen); else wacheStellen();
  window.WPPCursorMerken = function (id) {
    var S = window.__wfpdf.S; if (!S.doc || S.doc.id !== id) return function () {};
    if (bruecke && bruecke.id !== id) bruecke.schluss();
    if (bruecke) { bruecke.n++; bruecke.nachlauf = false; clearTimeout(bruecke.uhr); } else bruecke = brueckeAuf(id);
    var B = bruecke, zu = false;
    return function () { if (zu) return; zu = true; if (--B.n > 0 || bruecke !== B) return; if (B.komp && document.activeElement === B.el) { B.nachlauf = true; B.merken(); B.uebertragen(); B.ruhe(); } else B.schluss(); };
  };
  /* Dasselbe Dokument an derselben Stelle neu öffnen, ohne Eintrag im Verlauf. Wer dabei weitertippt, schreibt noch in das alte Objekt: was
     zwischen dem Lesen und dem Neuzeichnen dazukam (die letzten Zeichen), wird nachgetragen (Befund Abnahme 21.12.2026: „Mara Te“ → „Mara“). */
  window.WPPDocNeuOeffnen = async function (id) {
    var w = window.__wfpdf, S = w.S, alt = S.doc && S.doc.id === id ? S.doc : null, push = history.pushState;
    if (location.hash === '#dok') history.pushState = function (s, t, u) { return history.replaceState(s, t, u); };
    var cursor = window.WPPCursorMerken(id);
    // Der Dokumentname im Kopf ebenso: der Kern setzt beim Zeichnen den gelesenen Namen ein, die letzten Zeichen kämen weg
    var nameEl = document.getElementById('edName'), getippt = null, nameStelle = null, nameTippt = function () { getippt = nameEl.value; nameStelle = stelleVon(nameEl); }; if (nameEl) nameEl.addEventListener('input', nameTippt);
    try {
    try { await w.oeffneDok(id); } finally { history.pushState = push; if (nameEl) nameEl.removeEventListener('input', nameTippt); }
    var neu = S.doc; if (!alt || !neu || neu === alt || neu.id !== id || window.__nichtNachtragen) return;
    var spaet = [], name = getippt != null && (getippt.trim() || 'Dokument') !== neu.name;
    if (name) { var ns = stelleVon(nameEl), imNamen = document.activeElement === nameEl; nameEl.value = getippt; if (imNamen) stelleSetzen(nameEl, nameStelle || ns); } // sofort, vor der nächsten Taste
    (alt.fields || []).forEach(function (f) { var n = (neu.fields || []).find(function (y) { return y.id === f.id; }); if (n && n.value !== f.value) spaet.push([n.id, f.value]); });
    if (!spaet.length && !name) return;
    await window.WPPDocAendern(id, function (x) { if (name) x.name = nameEl.value.trim() || 'Dokument'; spaet.forEach(function (p) { var n = (x.fields || []).find(function (y) { return y.id === p[0]; }); if (n) n.value = p[1]; }); });
    spaet.forEach(function (p) { var i = feldEl(p[0]); if (i && typeof p[1] === 'string') i.value = p[1]; });
    } finally { cursor(); }
  };
  window.WPPDateiFolge = function (id, tun) {
    if (window.__dateiOhneFolge) return Promise.resolve().then(tun);
    var p = (folgen.get(id) || Promise.resolve()).then(tun), q = p.catch(function () {});
    folgen.set(id, q); q.then(function () { if (folgen.get(id) === q) folgen.delete(id); });
    return p;
  };

  /* ---------- Fassung vor der Textschicht (HS-WPP für Klaus: „Text durchsuchbar: nein“ beim Weitergeben = Variante A) ----------
     Vor der ersten Textschicht bleibt die Datei als „‹id›~vorOcr“ liegen; der Vermerk trägt die Prüfsumme danach. Weitergeben ohne
     Textschicht gibt es nur, solange die Datei seitdem nicht geändert wurde (Markieren, Seiten …) – sonst ehrlich ausgegraut. */
  var VOR = '~vorOcr';
  async function sha(bytes) {
    var h = await crypto.subtle.digest('SHA-256', bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    return Array.from(new Uint8Array(h)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  }
  function loeschenMit(DB) {
    // Wer ein Dokument löscht, löscht auch seine Fassung vor der Textschicht (der Kern kennt sie nicht).
    if (!DB || !DB.del || DB.del.__wppVorOcr) return;
    var del = DB.del; DB.del = function (store, id) { var r = del.apply(DB, arguments); if (store === 'files' && id && String(id).indexOf('~') < 0) Promise.resolve(r).then(function () { return del.call(DB, 'files', id + VOR); }).catch(function () {}); return r; };
    DB.del.__wppVorOcr = true;
  }
  async function ohneTextschicht(doc, bytes) {
    var DB = window.WFP && window.WFP.DB, v = doc && doc.wppOcr;
    if (!v || !v.seiten || !v.seiten.length) return { grund: 'keine' };
    if (!v.vorOcr || !v.nachSha) return { grund: 'alt' };
    if (window.__vorOcrImmer !== true && await sha(bytes) !== v.nachSha) return { grund: 'geaendert' };
    var r = DB && await DB.get('files', doc.id + VOR).catch(function () { return null; });
    return r && r.bytes ? { bytes: r.bytes } : { grund: 'fehlt' };
  }

  /* ---------- Hybrid ---------- */
  function direktGenau(schlechtFolge, seitGenau) {
    if (window.__wppOcrHybridAlt) return false; // nur Gegenprobe: Hybrid ohne Anpassung
    return schlechtFolge >= GENAU_AB && (seitGenau + 1) % PROBE_ALLE !== 0;
  }
  /* Schlecht gelesen: mindestens 15 unsichere Wörter und mindestens 12 % aller Wörter (Schwelle des Lesekerns) –
     oder (eigene Ergänzung, gemessen: verrauschte, blasse Seiten las „Schnell“ als 0 Wörter) fast nichts gelesen,
     obwohl Schrift auf der Seite ist. Eine leere Seite kostet so kein „Genau“. */
  var FAST_NICHTS = 3, TINTE_MIN = 0.003;
  function schlecht(data, tinte) {
    var w = (data && data.woerter) || [], u = (data && data.unsicher) || [];
    if (u.length >= SCHLECHT_AB && u.length / Math.max(1, w.length) >= SCHLECHT_ANTEIL) return 'unsicher';
    if (w.length < FAST_NICHTS && typeof tinte === 'number' && tinte >= TINTE_MIN && !window.__wppOcrNurUnsicher) return 'leer gelesen';
    return false;
  }
  /* Anteil dunkler Bildpunkte (verkleinert auf 200 px Breite) – Seiten des Kerns sind auf Weiß gezeichnet. */
  function tinteAnteil(c) {
    try {
      if (!c || !c.width || !c.height || typeof c.getContext !== 'function') return null;
      var b = 200, h = Math.max(1, Math.round(c.height * b / c.width)), k = document.createElement('canvas'); k.width = b; k.height = h;
      var x = k.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, b, h); x.drawImage(c, 0, 0, b, h);
      var d = x.getImageData(0, 0, b, h).data, n = 0; for (var i = 0; i < d.length; i += 4) if (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 < 200) n++;
      k.width = k.height = 0; return n / (b * h);
    } catch (_) { return null; }
  }
  function paddleDa() { return !!(window.WFPPaddleLeser && typeof window.WFPPaddleLeser.lesen === 'function' && window.WFPLesekern && window.WFPLesekern.an()); }
  /* Ausdrücklich „Genau“ gewählt (Einstellungen → Texterkennung)? Dann liest jede Seite gleich „Genau“. */
  function nurGenau() { try { return localStorage.getItem('wfp_texterkennung_v1') === 'genau'; } catch (_) { return false; } }
  function mitLeser(leser, f) {
    var LK = window.WFPLesekern; if (LK) LK.erzwungen = leser;
    return Promise.resolve().then(f).then(function (r) { if (LK && LK.erzwungen === leser) LK.erzwungen = null; return r; },
      function (e) { if (LK && LK.erzwungen === leser) LK.erzwungen = null; throw e; });
  }
  function hybridHuelle(w, opt) {
    opt = opt || {};
    if (!w || w.__wppOcr) return w;
    var lesen = w.recognize.bind(w), ende = typeof w.terminate === 'function' ? w.terminate.bind(w) : null;
    var schlechtFolge = 0, seitGenau = 0;
    w.recognize = function () {
      var args = arguments;
      if (!an() && !opt.immer) return Promise.reject(new Error('Texterkennung aus (Knopf OCR)'));
      var nimm = function (leser) { return mitLeser(leser, function () { return lesen.apply(null, args); }); };
      var eintrag = { leser: 'tesseract' }; stand.seiten.push(eintrag);
      if (!paddleDa()) { stand.schnell++; return nimm('tesseract'); }
      if (nurGenau() || direktGenau(schlechtFolge, seitGenau)) {
        eintrag.leser = 'paddle'; eintrag.direkt = !nurGenau(); if (eintrag.direkt) { stand.direkt++; seitGenau++; }
        stand.genau++; zeileZusatz(L('genau', 'accurate'));
        return nimm('paddle').then(function (r) { eintrag.wirklich = r && r.data && r.data.leser; zeileZusatz(''); return r; });
      }
      stand.schnell++;
      var tinte = tinteAnteil(args[0]);
      return nimm('tesseract').then(function (r) {
        var bad = schlecht(r && r.data, tinte); eintrag.schlecht = bad;
        schlechtFolge = bad ? schlechtFolge + 1 : 0; seitGenau = 0;
        if (!bad || (!an() && !opt.immer)) return r;
        stand.nachgelesen++; stand.genau++; eintrag.nachgelesen = true; zeileZusatz(L('genauer nachlesen', 'reading accurately'));
        return nimm('paddle').then(function (r2) {
          zeileZusatz('');
          // Scheitert PaddleOCR, liest der Lesekern ersatzweise Tesseract – dann bleibt das erste Ergebnis.
          if (r2 && r2.data && r2.data.leser === 'paddle') { eintrag.leser = 'paddle'; return r2; }
          return r;
        }, function () { zeileZusatz(''); return r; });
      });
    };
    if (ende) w.terminate = function () {
      var a = arguments;
      var fertig = opt.nachher ? Promise.resolve().then(opt.nachher).catch(function (e) { console.warn('Textschicht', e); }) : Promise.resolve();
      return fertig.then(function () { return ende.apply(null, a); });
    };
    w.__wppOcr = true;
    return w;
  }

  /* ---------- Arbeitskraft des Kerns erkennen und umhüllen ---------- */
  function vomKern() { try { return /ocrWorkerHolen/.test(String(new Error().stack || '')); } catch (_) { return false; } }
  function lauf() { var s = window.__wfpdfScanText; return s ? { id: s.id, n: s.gelesen || 0 } : { id: null, n: 0 }; }
  function anbinden(T) {
    if (!T || T.__wppOcr || typeof T.createWorker !== 'function') return T;
    var erzeugen = T.createWorker;
    T.createWorker = function () {
      if (!vomKern()) return erzeugen.apply(T, arguments);
      if (!an()) { stand.abgewiesen++; return Promise.reject(new Error('Texterkennung aus (Knopf OCR)')); }
      var vorher = lauf(), offen = window.__wfpdf && window.__wfpdf.S && window.__wfpdf.S.doc ? window.__wfpdf.S.doc.id : null;
      return Promise.resolve(erzeugen.apply(T, arguments)).then(function (w) {
        return hybridHuelle(w, { nachher: function () {
          // Welche Datei las der Kern? __wfpdfScanText trägt die Kennung nach jeder fertigen Seite.
          var jetzt = lauf(); if (!jetzt.id) return null;
          var neu = jetzt.id !== vorher.id ? jetzt.n : jetzt.n - vorher.n;
          if (neu <= 0) return null;
          zeileZeigen(L('Textschicht wird eingefügt', 'Adding text layer'));
          return textschicht(jetzt.id || offen).then(function (e) { zeileZeigen(''); return e; }, function (e) { zeileZeigen(''); throw e; });
        } });
      });
    };
    try { Object.defineProperty(T, '__wppOcr', { value: true }); } catch (_) {}
    return T;
  }
  (function fenster() {
    var d = Object.getOwnPropertyDescriptor(window, 'Tesseract');
    if (d && d.get && d.set && d.configurable) {
      Object.defineProperty(window, 'Tesseract', { configurable: true, enumerable: true, get: d.get,
        set: function (neu) { d.set.call(window, neu); anbinden(d.get.call(window)); } });
      if (d.get.call(window)) anbinden(d.get.call(window));
      return;
    }
    if (window.Tesseract) { anbinden(window.Tesseract); return; }
    var T;
    try { Object.defineProperty(window, 'Tesseract', { configurable: true, enumerable: true, get: function () { return T; }, set: function (neu) { T = neu ? anbinden(neu) : neu; } }); } catch (_) {}
  })();

  /* ---------- Unsichtbare Textschicht ---------- */
  var OCR_LEER = 20; // wie der Kern: weniger Zeichen in der Textebene = gescannte Seite
  // Helvetica (WinAnsi) kann nur diese Zeichen; alles andere wird „?“ (nur in der unsichtbaren Schicht).
  var winAnsi = function (t) { return String(t).normalize('NFC').replace(/[^\x20-\x7e\u00a0-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/g, '?'); };
  /* Wörter des Kerns ([text, x %, y %, b %, h %] der angezeigten Seite, Maßstab 1) über die Matrix der Seite
     (doc.pages[i].t, wie der Export) zurück in PDF-Koordinaten; gedrehte Seiten bekommen gedrehten Text. */
  function wortLage(it, seite) {
    var t = seite.t, W = seite.w, H = seite.h;
    var det = t[0] * t[3] - t[1] * t[2]; if (!det) return null;
    var inv = function (vx, vy) { return [(t[3] * (vx - t[4]) - t[2] * (vy - t[5])) / det, (-t[1] * (vx - t[4]) + t[0] * (vy - t[5])) / det]; };
    var x0 = it[1] / 100 * W, y0 = it[2] / 100 * H, bw = it[3] / 100 * W, bh = it[4] / 100 * H;
    var p = inv(x0, y0 + bh * 0.8), q = inv(x0 + bw, y0 + bh * 0.8), o = inv(x0, y0);
    return { x: p[0], y: p[1], breite: Math.hypot(q[0] - p[0], q[1] - p[1]), hoehe: Math.hypot(o[0] - p[0], o[1] - p[1]) * 1.25, winkel: Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI };
  }
  function seitenTextZeichen(items) { return (items || []).reduce(function (n, a) { return n + String(a[0] || '').trim().length; }, 0); }
  function textschicht(id) { return id ? window.WPPDateiFolge(id, function () { return textschichtSchreiben(id); }) : Promise.resolve(null); }
  async function textschichtSchreiben(id) {
    var DB = window.WFP && window.WFP.DB, Lib = window.PDFLib;
    if (!DB || !Lib || !id) return null;
    var rec = await DB.get('texte', id).catch(function () { return null; });
    var d = await DB.get('docs', id).catch(function () { return null; });
    var bytes = await DB.getFile(id).catch(function () { return null; });
    if (!rec || !d || !bytes || !Array.isArray(rec.seiten) || !rec.ocr || !Array.isArray(rec.ocr.erkannt)) return null;
    var dok; try { dok = await Lib.PDFDocument.load(bytes, { ignoreEncryption: true }); } catch (e) { return null; }
    if (dok.isEncrypted) return null;
    var seiten = dok.getPages(), schrift = null, geschrieben = [], woerter = 0;
    // Schon eingefügte Seiten (gleiche Kennung, gleicher Text) nicht doppelt schreiben
    var schon = new Set(((d.wppOcr && d.wppOcr.seiten) || []));
    for (var k = 0; k < rec.ocr.erkannt.length; k++) {
      var i = rec.ocr.erkannt[k], items = rec.seiten[i], info = (d.pages || [])[i];
      if (schon.has(i) || !seiten[i] || !info || !info.t || !items || seitenTextZeichen(items) < 1) continue;
      schrift = schrift || await dok.embedFont(Lib.StandardFonts.Helvetica);
      for (var j = 0; j < items.length; j++) {
        var text = winAnsi(items[j][0]).trim(); if (!text) continue;
        var lage = wortLage(items[j], info); if (!lage || !(lage.breite > 0)) continue;
        var b1 = schrift.widthOfTextAtSize(text, 1) || 1;
        var groesse = Math.max(1, Math.min(lage.breite / b1, Math.max(2, lage.hoehe)));
        seiten[i].drawText(text, { x: lage.x, y: lage.y, size: groesse, font: schrift, opacity: 0, rotate: Lib.degrees(lage.winkel) });
        woerter++;
      }
      geschrieben.push(i);
    }
    if (!geschrieben.length) return { seiten: [], woerter: 0 };
    var neu = await dok.save();
    loeschenMit(DB);
    var vorDa = d.wppOcr ? !!d.wppOcr.vorOcr : true;
    if (!d.wppOcr && !window.__vorOcrNicht) await DB.put('files', { id: id + VOR, bytes: bytes });
    // Datei und Seitentext ohne Lücke ersetzen (dateiMitText): DB.putFile löschte das Fach „texte“ erst und es wurde danach neu geschrieben –
    // wer dazwischen las (Suche, Briefkopf, eine Probe), bekam keinen Seitentext (Befund test-stapel, 21.12.2026).
    await dateiMitText(DB, id, neu, rec);
    var vermerk = { seiten: [...schon].concat(geschrieben).sort(function (a, b) { return a - b; }), am: new Date().toISOString(), woerter: woerter, vorOcr: vorDa && !window.__vorOcrNicht, nachSha: await sha(neu) };
    var S = window.__wfpdf && window.__wfpdf.S;
    if (S && S.doc && S.doc.id === id) S.bytes = neu;
    await window.WPPDocAendern(id, function (x) { x.wppOcr = JSON.parse(JSON.stringify(vermerk)); });
    var e = { id: id, seiten: geschrieben, woerter: woerter };
    stand.schichten.push(e);
    return e;
  }

  /* ---------- Fortschrittszeile unter der Suche im Dokument ---------- */
  var zeile = null, zusatz = '', textJetzt = '';
  function zeileHolen() {
    if (zeile && zeile.isConnected) return zeile;
    var form = document.getElementById('edSuchForm'); if (!form) return null;
    zeile = document.createElement('div'); zeile.id = 'wppOcrZeile'; zeile.className = 'wpp-ocr-zeile'; zeile.setAttribute('role', 'status');
    zeile.dataset.keinUe = ''; zeile.hidden = true;
    zeile.innerHTML = '<span class="wpp-ocr-zeile-t"></span><span class="wpp-ocr-punkte" aria-hidden="true"><i></i><i></i><i></i></span>';
    form.after(zeile);
    return zeile;
  }
  function malen() {
    var z = zeileHolen(); if (!z) return;
    z.hidden = !textJetzt;
    z.querySelector('.wpp-ocr-zeile-t').textContent = textJetzt ? textJetzt + (zusatz ? ' · ' + zusatz : '') : '';
  }
  function zeileZeigen(t) { textJetzt = t || ''; malen(); }
  function zeileZusatz(t) { zusatz = t || ''; malen(); }
  // Der Kern schreibt seinen Stand in #edOcr („Text wird erkannt … Seite x von n“); die Zeile übernimmt ihn.
  function kernStand() {
    var el = document.getElementById('edOcr'); if (!el) return;
    if (el.hidden || !el.textContent) { if (!/Textschicht|text layer/.test(textJetzt)) zeileZeigen(''); return; }
    var m = /(\d+)\D+(\d+)\s*$/.exec(el.textContent);
    zeileZeigen(L('Texterkennung', 'Text recognition') + (m ? ' · ' + L('Seite ', 'page ') + m[1] + L(' von ', ' of ') + m[2] : ''));
  }

  /* ---------- Knopf ---------- */
  var knopf = null, slot = null, laeuft = false;
  var SCHMAL = '(max-width: 600px)';
  function beschriften() {
    if (!knopf) return;
    var ja = an(), tut = ja ? L('Texterkennung ausschalten', 'Turn text recognition off') : L('Texterkennung einschalten', 'Turn text recognition on');
    knopf.setAttribute('aria-pressed', String(ja));
    knopf.setAttribute('aria-label', tut);
    knopf.title = tut + ' – ' + (ja ? L('an: gescannte Seiten des geöffneten Dokuments bekommen eine Textschicht', 'on: scanned pages of the open document get a text layer') : L('aus: es wird nichts gelesen', 'off: nothing is read'));
  }
  function platzieren() {
    if (!slot) return;
    var schmal = window.matchMedia && window.matchMedia(SCHMAL).matches;
    var netz = document.getElementById('netzleiste'), rechts = document.querySelector('header.kopf .kopf-rechts');
    // Neue Bibliothek (native-bibliothek.js, Klaus' Entwurf 21.12.2026): der Knopf steht als Kachel in der Leiste (#wppOcrPlatz);
    // ist er dort gerade nicht, wartet er im verborgenen Kopf – die Kachel im Feld tippt ihn an.
    var platz = document.getElementById('wppOcrPlatz'), neu = !!document.getElementById('wppLeiste');
    var ziel = platz || (neu ? rechts : (schmal && netz ? netz : rechts));
    if (!ziel) return;
    slot.classList.toggle('wpp-ocr-zeile2', ziel === netz);
    document.body.classList.toggle('wpp-ocr-z2', ziel === netz);
    if (ziel.firstChild !== slot) ziel.insertBefore(slot, ziel.firstChild);
  }
  async function offeneScanSeiten() {
    var S = window.__wfpdf && window.__wfpdf.S, d = S && S.doc;
    if (!d || !document.getElementById('sc-ed') || !document.getElementById('sc-ed').classList.contains('on')) return null;
    var rec = await window.WFP.DB.get('texte', d.id).catch(function () { return null; });
    var n = (d.pages || []).length;
    if (!rec || !Array.isArray(rec.seiten) || rec.seiten.length !== n) return d; // noch nicht erfasst → der Kern entscheidet
    var erkannt = new Set((rec.ocr && rec.ocr.erkannt) || []);
    return rec.seiten.some(function (it, i) { return seitenTextZeichen(it) < OCR_LEER && !erkannt.has(i); }) ? d : null;
  }
  async function nachtraeglich() {
    if (laeuft) return; laeuft = true; knopf.setAttribute('aria-busy', 'true');
    try {
      var d = await offeneScanSeiten(); if (!d || !an()) return;
      // Dasselbe Dokument an derselben Stelle neu öffnen: der Kern liest dabei die Scan-Seiten (scanTextLesen).
      var roll = document.scrollingElement ? document.scrollingElement.scrollTop : 0;
      await window.WPPDocNeuOeffnen(d.id);
      if (document.scrollingElement) document.scrollingElement.scrollTop = roll;
      stand.nachtraeglich = (stand.nachtraeglich || 0) + 1;
    } finally { laeuft = false; knopf.removeAttribute('aria-busy'); }
  }
  function einsetzen() {
    if (!document.querySelector('header.kopf .kopf-rechts')) return;
    if (!slot) {
      slot = document.createElement('div'); slot.id = 'wppOcr'; slot.className = 'wpp-ocr';
      knopf = document.createElement('button'); knopf.type = 'button'; knopf.id = 'wppOcrKnopf'; knopf.className = 'wpp-ocr-knopf'; knopf.dataset.keinUe = '';
      knopf.innerHTML = '<span class="wpp-ocr-wort" aria-hidden="true">OCR</span><span class="wpp-ocr-lampe" aria-hidden="true"></span>';
      knopf.addEventListener('click', function () {
        var ja = !an(); setzen(ja); beschriften();   // sofort umschalten, dann im Hintergrund
        if (ja) void nachtraeglich();
      });
      slot.appendChild(knopf);
    }
    beschriften();
    platzieren();
  }
  var stil = document.createElement('style');
  stil.id = 'wppOcrStil';
  stil.textContent = [
    '.wpp-ocr{display:inline-flex;align-items:center;flex:none}',
    // Knopfmaß der App-Familie: 28 px hoch, 13 px, Gewicht 600. Rund (Pille), nur das Wort „OCR“, Lampe rechts im Emblem.
    // Rahmen neutral wie die Nachbarknöpfe (HS5 21.12.: ein roter Rahmen widerspräche „an“) – den Zustand zeigt NUR die Lampe.
    '.wpp-ocr-knopf{position:relative;display:inline-flex;align-items:center;gap:5px;height:28px;min-width:28px;padding:0 9px 0 9px;margin:0;border:2px solid var(--linie,#dfe2e8);border-radius:999px;background:var(--flaeche,#fff);color:var(--ink,#16181d);font:600 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;letter-spacing:.02em;cursor:pointer;box-shadow:inset 0 1px 0 #fff,0 1px 2px rgb(0 0 0/.12)}',
    '.wpp-ocr-knopf:hover{background:#fff}',
    '.wpp-ocr-knopf:focus-visible{outline:2px solid var(--blau,#1d4ed8);outline-offset:2px}',
    '.wpp-ocr-knopf:active{transform:scale(.95)}',
    '.wpp-ocr-wort{display:block;font-size:13px;font-weight:600}',
    '.wpp-ocr-lampe{--farbe:' + LAMPE.aus + ';--hell:#e48686;--tief:#811a1a;--schein:rgba(198,40,40,.7);display:block;width:11px;height:11px;flex:none;border-radius:50%;background:radial-gradient(circle at 40% 36%,#fff 0 12%,var(--hell) 32%,var(--farbe) 60%,var(--tief) 100%);box-shadow:0 0 0 1.5px #fff,0 0 0 2.2px rgba(0,0,0,.3),0 0 4px 2px var(--farbe),0 0 8px 3px var(--schein);transition:background .2s,box-shadow .2s}',
    '.wpp-ocr-knopf[aria-pressed="true"] .wpp-ocr-lampe{--farbe:' + LAMPE.an + ';--hell:#97c8a5;--tief:#29653b;--schein:rgba(63,155,90,.7)}',
    '.wpp-ocr-knopf[aria-busy="true"] .wpp-ocr-lampe{animation:wpp-ocr-puls 1s ease-in-out infinite}',
    '@keyframes wpp-ocr-puls{50%{opacity:.55}}',
    // Handy: zweite Zeile rechts, links neben der Lasche des Knotens (Kopf ist dort voll)
    '.netzleiste .wpp-ocr.wpp-ocr-zeile2{align-self:flex-start;margin-top:3px;margin-right:2px}',
    '.netzleiste .wpp-ocr.wpp-ocr-zeile2 .wpp-ocr-knopf{box-shadow:0 3px 8px rgb(0 0 0/.14)}',
    // … und die Zeile ist eine echte zweite Zeile: der Inhalt beginnt darunter (sonst lägen Knopf und Lasche über dem ersten Knopf).
    '@media (max-width:600px){body.wpp-ocr-z2 #app{padding-top:34px}}',
    '.wpp-ocr-zeile{display:flex;align-items:center;gap:6px;margin:2px 10px 4px;min-height:22px;font-size:13px;font-weight:600;color:var(--ink2,#555b66);overflow-wrap:anywhere}',
    '.wpp-ocr-zeile[hidden]{display:none}',
    '.wpp-ocr-punkte{display:inline-flex;gap:3px}',
    '.wpp-ocr-punkte i{width:5px;height:5px;border-radius:50%;background:var(--rot,#E0231B);animation:wpp-ocr-punkt 1.2s ease-in-out infinite}',
    '.wpp-ocr-punkte i:nth-child(2){animation-delay:.2s}.wpp-ocr-punkte i:nth-child(3){animation-delay:.4s}',
    '@keyframes wpp-ocr-punkt{0%,100%{transform:translateY(0);opacity:.35}40%{transform:translateY(-3px);opacity:1}}',
    // Der knappe Stand des Kerns neben der Suche weicht der Zeile
    '#edOcr{display:none!important}',
    '@media (prefers-reduced-motion:reduce){.wpp-ocr-lampe{transition:none}.wpp-ocr-knopf[aria-busy="true"] .wpp-ocr-lampe,.wpp-ocr-punkte i{animation:none}}'
  ].join('\n');
  document.head.append(stil);

  function los() {
    einsetzen();
    new MutationObserver(function () { einsetzen(); }).observe(document.body || document.documentElement, { childList: true, subtree: true });
    var mq = window.matchMedia && window.matchMedia(SCHMAL);
    if (mq && mq.addEventListener) mq.addEventListener('change', platzieren);
    var beob = function () { var el = document.getElementById('edOcr'); if (!el) return false; new MutationObserver(kernStand).observe(el, { attributes: true, childList: true, characterData: true, subtree: true }); return true; };
    if (!beob()) { var t = setInterval(function () { if (beob()) clearInterval(t); }, 300); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', los, { once: true }); else los();

  window.WPPOcr = { an: an, setzen: function (w) { setzen(w); beschriften(); }, stand: stand, schlecht: schlecht, tinteAnteil: tinteAnteil, direktGenau: direktGenau, hybridHuelle: hybridHuelle,
    textschicht: textschicht, ohneTextschicht: ohneTextschicht, sha: sha, wortLage: wortLage, nachtraeglich: nachtraeglich, LAMPE: LAMPE, GRENZEN: { SCHLECHT_AB: SCHLECHT_AB, SCHLECHT_ANTEIL: SCHLECHT_ANTEIL, GENAU_AB: GENAU_AB, PROBE_ALLE: PROBE_ALLE } };
})();
