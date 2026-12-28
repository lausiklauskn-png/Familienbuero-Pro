/* Dokumentansicht nach Klaus' Entwurf (Bausitzung WPP-B2, 21.12.2026; Design-Leinwand „Tablet · Dokument mit Werkzeugen“ und
 * „Handy 360 · Dokument“, Stufen 5 und 6). Grundregel: nichts neu erfinden, was es in Klaus' Apps schon gibt.
 *
 *   • LESER wie der PDF-Leser der Familienakte (stapel-werkzeug/pdf-leser.tsx, hier ohne React): Kopf in einer Zeile mit
 *     Zoom − / + (0,25–3), „Breite“, „Seite [n] von N“ zum Springen, Suche im Dokument „2 von 3“ mit ▲▼/Enter (Treffer gelb –
 *     die Suche des Kerns), Doppeltipp und Spreizen zoomen, Seitenbilder links (Tablet). Gezeichnet werden weiter nur Seiten
 *     nahe der Sicht (das tut der Kern selbst, IntersectionObserver in zeichneSeiten).
 *   • Der Editor des Kerns bleibt ganz: „Mehr ▾“ im Kopf klappt seine Leiste auf (Felder bearbeiten/Ausfüllen, Felder erkennen,
 *     Zuschneiden, Speichern, Teilen, PDF ausgeben); Prüfbericht und Briefkopf stehen im Kopf, die OCR-Zeile darunter.
 *   • SCHWEBENDE WERKZEUGLEISTE wie die Seitenleiste der Private Akte (app.js leistePos/leisteLage, Vorbild Familienakte
 *     app/fliegend.tsx, Zieh-Schwelle 6 px): Griff ⠿ oben, ziehen heftet links/rechts an und unten (Tablet und Handy), „›“ klappt ein,
 *     Stelle je Gerätebreite gemerkt (wpp_werkzeugleiste_v1), Doppeltipp auf den Griff = zurück an den Platz ab Werk. Angeheftet rückt
 *     die Seite zur Seite – die Leiste verdeckt keinen Text. Werkzeuge rufen die vorhandenen Wege des Kerns auf.
 *   • Markieren und Radieren: Baustein native/pro-markieren.js (WFPMarkieren). Seiten drehen/löschen/umsortieren: gibt es weder im
 *     Kern noch in stapel.js für ein offenes Dokument → hier gebaut (Originalseiten, pdf-lib), Felder und Seitentext ziehen mit.
 * Kern (upstream/) byte-gleich. Gegenprobe-Schalter (nur Proben): window.__dokAlt = { … } (siehe tools/native/gegenprobe-dokument-neu.mjs).
 */
(function () {
  'use strict';
  if (window.WPPDokument) return;
  var $ = function (id) { return document.getElementById(id); };
  var alt = function (k) { return !!(window.__dokAlt && window.__dokAlt[k]); };
  var K = function () { return window.__wfpdf; };
  var S = function () { return K() && K().S; };
  /* Text in der Sprache der App, für Teile mit data-kein-ue (Wörterbuch: native-texte.js und der Kern) */
  /* Name der App in den PDFs (Zusammenführen: Producer/Creator, Anmerkungen: Verfasser) – nur hier; window.WPP_PROGRAMM setzt einen anderen. */
  var PROGRAMM = function () { return window.WPP_PROGRAMM || 'Workflow PDF Pro'; };
  var T = function (s) { return window.WFP && WFP.Sprache ? WFP.Sprache.T(s) : s; };
  var ZMIN = 0.25, ZMAX = 3, SCHWELLE = 6, LEISTE_KEY = 'wpp_werkzeugleiste_v1';
  var schmal = function () { return window.innerWidth <= 600; };
  var klasse = function () { return schmal() ? 'schmal' : 'breit'; };
  /* Der Kopf nimmt die schmale Form schon bis 900 px (geteilter Bildschirm): Suche als Lupe, Seite als Pille. Leiste und Container bleiben bei 600. */
  var kopfKlasse = function () { return window.innerWidth <= (alt('kopfNur600') ? 600 : 900) ? 'schmal' : 'breit'; };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function svg(d, farbe, gr) { return '<svg width="' + (gr || 20) + '" height="' + (gr || 20) + '" viewBox="0 0 24 24" fill="none" stroke="' + (farbe || 'currentColor') + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-kein-strich><path d="' + d + '"></path></svg>'; }
  var P = {
    teilenAndroid: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4', ablage: 'M12 3v10M8 9l4 4 4-4M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
    bearbeiten: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
    weiterleiten: 'M14 5l7 7-7 7M21 12H9a6 6 0 0 0-6 6v1',
    zurueck: 'M15 6l-6 6 6 6', lupe: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3', runter: 'M6 9l6 6 6-6', hoch: 'M6 15l6-6 6 6',
    ocr: 'M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M8 9h8M8 12h8M8 15h5', markieren: 'M4 20h6M14 4l6 6-9 9H5v-6z', radieren: 'M7 20h13M4 14l8-8 7 7-6 6H9z',
    textaendern: 'M4 6V4h12v2M10 4v13M7 17h5M15.5 19.5l5-5a1.4 1.4 0 0 0-2-2l-5 5-.5 2.5z', text: 'M5 6V4h14v2M12 4v16M9 20h6', ausfuellen: 'M4 5h16v14H4zM8 10h8M8 14h5', unterschrift: 'M3 17c3 0 4-8 6-8s0 8 3 8 3-4 5-4 2 2 4 2M3 21h18',
    seiten: 'M7 3h8l4 4v10H7zM5 7v14h10M11 10a3 3 0 1 1 3 3', teilen: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8', weiter: 'M14 5l7 7-7 7M21 12H9a6 6 0 0 0-6 6',
    drucken: 'M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z', pdf: 'M12 3v12M7 10l5 5 5-5M5 21h14', mehr: 'M5 12h.01M12 12h.01M19 12h.01',
    speichern: 'M5 3h11l3 3v15H5zM8 3v6h8V3M8 21v-7h8v7', felder: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16 14v6M13 17h6', erkennen: 'M12 3v3M12 18v3M3 12h3M18 12h3M7 7h10v10H7z',
    schnitt: 'M6 3v15h15M3 6h15v15', uebersetzen: 'M4 5h8M8 3v2M6 5c0 4 3 7 6 8M10 5c-1 4-4 7-6 8M13 21l4-9 4 9M14.5 18h5', anhaengen: 'M12 5v14M5 12h14',
    ki: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z', unterstreichen: 'M6 4v7a6 6 0 0 0 12 0V4M5 20h14', kopieren: 'M8 8h11v13H8zM5 16V3h11', notiz: 'M5 3h14v12l-6 6H5zM13 21v-6h6M12 7v6M9 10h6', filter: 'M3 5h18l-7 8v6l-4 2v-8z',
    gerade: 'M3 12h18M5 7l14-3M5 20l14-3', drehen: 'M20 11a8 8 0 1 0-3 6.3M20 4v7h-7', zusammen: 'M4 4h7v9H4zM13 11h7v9h-7zM11 8h4a2 2 0 0 1 2 2v1M13 16H9a2 2 0 0 1-2-2v-1', links: 'M15 6l-6 6 6 6', rechts: 'M9 6l6 6-6 6', weg: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3'
  };

  /* ---------- Kopf ---------- */
  var kopf = null, minis = null;
  function kopfBauen() {
    var ed = $('sc-ed'); if (!ed || kopf) return;
    kopf = document.createElement('div'); kopf.id = 'wppDokKopf'; kopf.className = 'wpp-dok-kopf';
    kopf.innerHTML =
      '<button type="button" class="wpp-rund" data-dok-zurueck aria-label="Zurück zur Bibliothek">' + svg(P.zurueck, null, 16) + '</button>' +
      /* Pfad als Brotkrumen (Klaus über HS-WPP): Bibliothek / Ordner / Titel – der Titel ist das Namensfeld des Kerns (antippen = umbenennen) */
      '<div class="wpp-dok-titel"><nav class="wpp-dok-pfad" aria-label="Pfad"><button type="button" class="wpp-dok-krume" data-dok-pfad-bib>Bibliothek</button><span class="wpp-dok-sep" aria-hidden="true">/</span>' +
      '<button type="button" class="wpp-dok-krume" data-dok-pfad-ordner hidden></button><span class="wpp-dok-sep" data-dok-pfad-sep hidden aria-hidden="true">/</span><span class="wpp-dok-name"></span></nav>' +
      '<span class="wpp-dok-zeile2"><span class="wpp-dok-unter" data-dok-unter></span><span class="wpp-dok-speicher" data-dok-speicher data-kein-ue></span></span></div>' +
      '<button type="button" class="wpp-dok-zustand" data-dok-zustand aria-expanded="false" aria-label="Zustand: Prüfbericht und Briefkopf zeigen"><i class="wpp-zp" aria-hidden="true"></i><span aria-hidden="true">˅</span></button>' +
      '<span class="wpp-dok-chips" data-dok-chips></span><span class="wpp-dok-luecke"></span>' +
      '<div class="wpp-dok-zoom" role="group" aria-label="Zoom"><button type="button" class="wpp-k28" data-dok-kleiner aria-label="Kleiner">−</button><span class="wpp-dok-prozent" data-dok-prozent>100 %</span><button type="button" class="wpp-k28" data-dok-groesser aria-label="Größer">+</button><button type="button" class="wpp-pille28" data-dok-breite title="An die Breite anpassen">Breite</button></div>' +
      '<label class="wpp-dok-seite" data-dok-seitenfeld><span class="wpp-dok-wort">Seite</span> <input inputmode="numeric" data-dok-seite aria-label="Zu Seite springen" value="1"> <span class="wpp-dok-wort">von</span> <span data-dok-n>1</span></label>' +
      '<span class="wpp-dok-such-platz"></span>' +
      '<button type="button" class="wpp-rund wpp-nur-schmal" data-dok-such-auf aria-label="Im Dokument suchen" aria-expanded="false">' + svg(P.lupe, null, 16) + '</button>' +
      /* rechts NUR Symbole (Klaus): Speichern · Teilen · PDF ausgeben – mit aria-label/title; die Leiste des Kerns ist nie mehr zu sehen */
      '<span class="wpp-dok-symbole" role="group" aria-label="Speichern und ausgeben">' +
      '<button type="button" class="wpp-rund" data-dok-speichern aria-label="Speichern" title="Speichern">' + svg(P.speichern, null, 16) + '</button>' +
      '<button type="button" class="wpp-rund" data-dok-teilen aria-label="Teilen" title="Teilen">' + svg(P.teilenAndroid, null, 16) + '</button>' +
      '<button type="button" class="wpp-rund" data-dok-pdf aria-label="PDF ausgeben" title="PDF ausgeben">' + svg(P.ablage, null, 16) + '</button></span>' +
      '<button type="button" class="wpp-rund wpp-appkopf" data-dok-appkopf aria-label="App-Leiste zeigen" title="App-Leiste zeigen" aria-expanded="false">' + svg(P.runter, null, 16) + '</button>';
    ed.insertBefore(kopf, ed.firstChild);
    // Knoten des Kerns hineinholen (gleiche Kennungen, gleiche Handler): Name, Prüfbericht, Briefkopf, Suche.
    var name = $('edName'); if (name) kopf.querySelector('.wpp-dok-name').appendChild(name);
    // Handy: der Zustand (Prüfbericht, Briefkopf) ist keine eigene Zeile – ein Punkt im Kopf, ein Tipp klappt die Leiste darüber auf.
    if (alt('zustandZeile')) kopf.classList.add('wpp-alt-zeile');
    kopf.querySelector('[data-dok-zustand]').onclick = function () { var auf = !kopf.classList.contains('wpp-zustand-auf'); kopf.classList.toggle('wpp-zustand-auf', auf); this.setAttribute('aria-expanded', String(auf)); };
    var chips = kopf.querySelector('.wpp-dok-chips'); ['edPruefung', 'edBrief'].forEach(function (id) { if ($(id)) chips.appendChild($(id)); });
    new MutationObserver(zustandZeigen).observe(chips, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-pruefung'] });
    var form = $('edSuchForm');
    if (form) {
      kopf.querySelector('.wpp-dok-such-platz').appendChild(form);
      var zahl = document.createElement('button'); zahl.type = 'button'; zahl.className = 'wpp-dok-treffer'; zahl.id = 'wppDokTreffer'; zahl.title = 'Nächster Treffer'; zahl.hidden = true;
      zahl.addEventListener('click', function () { var w = $('edSuchWeiter'); if (w) w.click(); });
      $('edSuche').after(zahl);
      var z = $('edSuchZahl'); if (z) new MutationObserver(trefferZeigen).observe(z, { childList: true, characterData: true, subtree: true });
    }
    kopf.querySelector('[data-dok-appkopf]').onclick = function () { appKopf(true); };
    kopf.querySelector('[data-dok-zurueck]').onclick = function () { $('edZurueck').click(); };
    kopf.querySelector('[data-dok-kleiner]').onclick = function () { zoomSetzen(aktZoom() / 1.25); };
    kopf.querySelector('[data-dok-groesser]').onclick = function () { zoomSetzen(aktZoom() * 1.25); };
    kopf.querySelector('[data-dok-breite]').onclick = function () { zoomSetzen(breiteZoom()); };
    var feld = kopf.querySelector('[data-dok-seite]');
    feld.addEventListener('focus', function () { feld.select(); });
    feld.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var k = parseInt(feld.value, 10); if (k >= 1) zuSeite(k - 1); feld.blur(); } });
    feld.addEventListener('blur', function () { feld.value = String(jetzt + 1); });
    kopf.querySelector('[data-dok-speichern]').onclick = function () { if (!alt('symboleTot')) klick('edSpeichern'); };
    kopf.querySelector('[data-dok-teilen]').onclick = function () { if (!alt('symboleTot')) teilenImKopf(this); };
    kopf.querySelector('[data-dok-pdf]').onclick = function () { if (!alt('symboleTot')) klick('edExport'); };
    kopf.querySelector('[data-dok-pfad-bib]').onclick = function () { $('edZurueck').click(); };
    kopf.querySelector('[data-dok-pfad-ordner]').onclick = function () { var s = S(); if (s && s.doc && s.doc.folderId) s.aktOrdner = s.doc.folderId; $('edZurueck').click(); };
    if (alt('kernLeiste')) ed.classList.add('wpp-mehr-auf'); // nur Gegenprobe: alte Knopfreihe des Kerns sichtbar
    kopf.querySelector('[data-dok-such-auf]').onclick = function () {
      var auf = !kopf.classList.contains('wpp-such-auf'); kopf.classList.toggle('wpp-such-auf', auf); this.setAttribute('aria-expanded', String(auf));
      if (auf) { var i = $('edSuche'); if (i) i.focus(); } spaeter(lageMessen);
    };
    minis = document.createElement('nav'); minis.id = 'wppDokMinis'; minis.className = 'wpp-dok-minis'; minis.setAttribute('aria-label', 'Seitenbilder');
    ed.appendChild(minis);
    ed.querySelector('.ed-flaeche').addEventListener('scroll', beimRollen, { passive: true });
    gesten(ed.querySelector('.ed-flaeche'));
    new ResizeObserver(lageMessen).observe(ed);
    // OCR-Zeile der Hülle (native-ocr.js setzt sie hinter die Suche) gehört unter den Kopf
    new MutationObserver(function () { var z = $('wppOcrZeile'), t = kopf.querySelector('.wpp-dok-titel'); if (!z) return; if (alt('ocrZeile')) { if (z.parentElement !== ed) kopf.after(z); } else if (z.parentElement !== t) t.appendChild(z); }).observe(ed, { childList: true, subtree: true });
    anordnen();
  }
  /* Sehr niedriges Fenster (Handy quer, geteilter Bildschirm; HS-WPP 22.12.2026): beim Lesen klappt der App-Kopf weg, der Dokumentkopf wird eine
     schmale Zeile, die Werkzeugleiste zeigt nur Symbole. „˅“ rechts holt den App-Kopf zurück (über dem Dokumentkopf, nichts rutscht); ein Tipp
     ins Dokument klappt ihn wieder weg. Solange jemand tippt, bleibt die Form, wie sie ist – die Bildschirmtastatur macht das Fenster nur
     vorübergehend niedrig, und ein springender Kopf nähme dem Feld die Stelle. */
  var NIEDRIG = 420;
  function niedrigPruefen() {
    var h = document.documentElement, ed = $('sc-ed'), a = document.activeElement, offen = !!ed && ed.classList.contains('on');
    if (offen && a && a.matches && a.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]), textarea, [contenteditable="true"]') && !alt('niedrigBeimTippen')) return;
    var an = offen && window.innerHeight < NIEDRIG && !alt('nieNiedrig'); if (h.classList.contains('wpp-niedrig') === an) return;
    h.classList.toggle('wpp-niedrig', an); if (!an) appKopf(false); leisteBauen(); spaeter(lageMessen);
  }
  function appKopf(auf) { document.documentElement.classList.toggle('wpp-appkopf-auf', auf); var b = kopf && kopf.querySelector('[data-dok-appkopf]'); if (b) b.setAttribute('aria-expanded', String(auf)); }
  document.addEventListener('focusout', function () { setTimeout(niedrigPruefen, 60); });
  document.addEventListener('pointerdown', function (e) { if (document.documentElement.classList.contains('wpp-appkopf-auf') && e.target.closest('#sc-ed, #wppWzLeiste')) appKopf(false); }, true);
  /* Handy: Seitenfeld und Zoom stehen in der zweiten Zeile des Titels (Entwurf „Seite 1 von 2 · 100 %“). */
  var angeordnet = null;
  function anordnen() {
    if (!kopf) return;
    var k = kopfKlasse(); if (angeordnet === k) return; angeordnet = k;
    var feld = document.querySelector('[data-dok-seitenfeld]'), zoom = kopf.querySelector('.wpp-dok-zoom'), unter = kopf.querySelector('[data-dok-unter]');
    /* Handy (Klaus über HS-WPP): „Seite x/N“ nur als kurze Pille beim Blättern (~1,2 s), Tipp darauf springt; unter dem Namen nur „N Seiten · 100 %“. */
    if (k === 'schmal' && !alt('seiteImmer')) { unter.textContent = ''; var p = document.createElement('span'); p.className = 'wpp-dok-pz'; p.dataset.dokPz = ''; unter.appendChild(p); pille().appendChild(feld); }
    else if (k === 'schmal') { unter.textContent = ''; unter.appendChild(feld); var p2 = document.createElement('span'); p2.className = 'wpp-dok-pz'; p2.dataset.dokPz = ''; unter.appendChild(p2); }
    else { var pz = unter.querySelector('[data-dok-pz]'); if (pz) pz.remove(); zoom.after(feld); var pl = $('wppDokPille'); if (pl) pl.remove(); }
    titelZeigen();
  }
  var pilleUhr = 0;
  function pille() {
    var pl = $('wppDokPille'); if (pl) return pl;
    pl = document.createElement('div'); pl.id = 'wppDokPille'; pl.className = 'wpp-dok-pille';
    var ed = $('sc-ed'); (ed || document.body).appendChild(pl);
    pl.addEventListener('focusin', function () { clearTimeout(pilleUhr); pl.classList.add('an'); });
    pl.addEventListener('focusout', function () { pilleZeigen(); });
    pl.addEventListener('click', function (e) { var f = pl.querySelector('[data-dok-seite]'); if (f && e.target !== f) { f.focus(); f.select(); } });
    return pl;
  }
  function pilleZeigen() {
    var pl = $('wppDokPille'); if (!pl || kopfKlasse() !== 'schmal') return;
    var fl = $('edFlaeche'); if (fl) pl.style.top = Math.round(fl.getBoundingClientRect().top + 8) + 'px';
    pl.classList.add('an'); clearTimeout(pilleUhr);
    pilleUhr = setTimeout(function () { if (!pl.contains(document.activeElement)) pl.classList.remove('an'); }, alt('pilleBleibt') ? 1e9 : 1200);
  }
  function titelZeigen() {
    var s = S(), d = s && s.doc; if (!kopf || !d) return;
    var n = d.pages.length; document.querySelector('[data-dok-n]').textContent = n;
    var ordner = (s.ordner || []).find(function (o) { return o.id === d.folderId; });
    var ok = kopf.querySelector('[data-dok-pfad-ordner]'), sep = kopf.querySelector('[data-dok-pfad-sep]');
    ok.hidden = sep.hidden = !ordner; ok.textContent = ordner ? ordner.name : ''; ok.title = ordner ? 'Zum Ordner „' + ordner.name + '“' : '';
    if (kopfKlasse() === 'breit') {
      // Unterzeile klein: Briefdatum · Absender (wenn erkannt), sonst nur die Seitenzahl
      var k = d.briefkopf || {}, tag = k.datum && k.datum.wert ? new Date(k.datum.wert) : null;
      var bz = [tag && !isNaN(tag) ? tag.toLocaleDateString({ en: 'en-GB', ru: 'ru-RU', ar: 'ar' }[document.documentElement.lang] || 'de-DE') : '', k.absender && k.absender.wert ? k.absender.wert : ''];
      kopf.querySelector('[data-dok-unter]').textContent = bz.concat([T(n + (n === 1 ? ' Seite' : ' Seiten'))]).filter(Boolean).join(' · ');
      kopf.querySelector('[data-dok-unter]').dataset.keinUe = '';
    }
    zoomZeigen();
  }
  /* Speichern im Tresor (native-vault.js, wpp:speichern): nur eine kleine Schrift neben „5 Seiten · 100 %“, auf festem Platz – nichts rückt und
     nichts wird verdeckt (Klaus 22.12.2026: der gelbe Balken lag auf der Farbleiste). */
  var SPEICHER = { laeuft: ['speichert …', 'saving …', 'сохранение …', 'يُحفظ …'], fertig: ['gespeichert ✓', 'saved ✓', 'сохранено ✓', 'حُفظ ✓'], fehler: ['nicht gespeichert', 'not saved', 'не сохранено', 'لم يُحفظ'] };
  function speicherZeigen() {
    var b = kopf && kopf.querySelector('[data-dok-speicher]'), st = window.WPPSpeicherStand || ''; if (!b) return;
    var w = SPEICHER[st]; b.dataset.stand = st; var wort = w ? w[Math.max(0, ['de', 'en', 'ru', 'ar'].indexOf(document.documentElement.lang))] : '';
    b.textContent = wort; b.title = wort; if (wort && b.scrollWidth > b.clientWidth) { b.textContent = { laeuft: '…', fertig: '✓', fehler: '⚠' }[st]; b.setAttribute('aria-label', wort); } else b.removeAttribute('aria-label');
  }
  window.addEventListener('wpp:speichern', speicherZeigen);
  function zustandZeigen() {
    if (!kopf) return; var b = kopf.querySelector('[data-dok-zustand]'), m = kopf.querySelector('#edPruefung [data-pruefung]');
    var st = m ? m.dataset.pruefung : ''; if (st !== 'warnung' && kopf.querySelector('#edPruefung [data-pdf-rest]')) st = 'rest'; var sichtbar = Array.from(kopf.querySelectorAll('[data-dok-chips] > *')).some(function (x) { return !x.hidden; });
    b.dataset.zustand = st || 'leer'; b.hidden = !sichtbar;
    var wort = { laeuft: 'wird geprüft', warnung: 'Verdächtiger Inhalt', rest: 'nicht aufgeräumt', sauber: 'geprüft', herkunft: 'geprüft, mit Herkunft', offen: 'noch nicht geprüft', ungeprueft: 'nicht ganz geprüft' }[st] || '';
    b.setAttribute('aria-label', 'Zustand' + (wort ? ' (' + wort + ')' : '') + ': Prüfbericht und Briefkopf ' + (kopf.classList.contains('wpp-zustand-auf') ? 'zuklappen' : 'zeigen'));
  }
  /* „Feld setzen“ (Fuß des Kerns) nur, wenn man in der Leiste „Ausfüllen“ oder „Felder setzen“ gewählt hat – oder gerade ein Feld
     setzt oder eines gewählt ist (dann stehen dort seine Eigenschaften). Sonst gehört die Höhe dem Dokument (Klaus über HS-WPP). */
  var felderAn = false, feldGrund = '||', platzSatz = '';
  document.addEventListener('pointerdown', function () { var s = S(), t = $('toast'); if (s && s.platzieren && t && t.classList.contains('an')) platzSatz = t.textContent; }, true);
  function felderZeigen() {
    if (gast) return;   // Scan-Ansicht: der Editor dahinter bleibt, wie er ist
    var ed = $('sc-ed'), s = S(); if (!ed) return;
    var vorher = ed.classList.contains('wpp-felder-an');
    // „Tippe auf die Stelle im Dokument …“ gilt nur, solange gesetzt wird: ist das Feld da (oder abgebrochen), geht der Hinweis
    if (platzSatz && s && !s.platzieren) { var tt = $('toast'); if (tt && tt.textContent === platzSatz && !alt('platzHinweisBleibt')) tt.classList.remove('an'); platzSatz = ''; }
    // Die Zeile „Feld setzen“ des Kerns nur bei „Felder setzen“, beim Setzen oder mit gewähltem Feld; beim Ausfüllen nur für einen QR-Inhalt
    var gew = s && s.sel && s.doc ? s.doc.fields.find(function (f) { return f.id === s.sel; }) : null;
    var fuellen = s && s.modus === 'ausfuellen';
    /* Unten steht höchstens der Feld-Editor (Klaus' Gerätetest 1.0.30: mit der Unterleiste zusammen der halbe Bildschirm); die Werkzeuge stehen
       seit 1.0.33 in der Leiste und bleiben. Markieren ODER Feld, was zuletzt gewählt wurde, gilt: ein neu gewähltes Feld oder „Feld setzen“
       beendet das Markieren; wird markiert, ist der Editor weg. */
    var grund = s && s.doc ? [felderAn && !fuellen ? 1 : '', s.platzieren || '', gew && (!fuellen || gew.type === 'qr') ? gew.id : ''].join('|') : '||', neu = grund !== feldGrund && grund.split('|').some(function (x, i) { return x && x !== feldGrund.split('|')[i]; });
    feldGrund = grund;
    if (unter && marker && marker.aktiv && !alt('beideLeisten')) { if (neu) { marker.modus(null); unterMalen(); tabMalen(); } else if (grund !== '||') { ed.classList.remove('wpp-felder-an'); if (vorher) { zfLage(); spaeter(leisteLage); } return; } }
    ed.classList.toggle('wpp-feld-allein', !!gew && !felderAn && !(s && s.platzieren) && !alt('feldZeileDazu'));
    ed.classList.toggle('wpp-felder-an', alt('feldZeileImmer') || !!((felderAn && !fuellen) || (s && s.platzieren) || (gew && (!fuellen || gew.type === 'qr'))));
    if (vorher !== ed.classList.contains('wpp-felder-an')) { zfLage(); spaeter(leisteLage); }
  }
  function trefferZeigen() {
    var s = S(), z = $('edSuchZahl'), b = $('wppDokTreffer'); if (!b || !z || !s) return;
    var t = z.textContent.trim();
    if (!t) { b.hidden = true; return; }
    b.hidden = false;
    b.textContent = s.funde && s.funde.length && /\d+ \/ \d+/.test(t) && !alt('trefferAlt') ? (Math.max(0, s.fundIdx) + 1) + ' von ' + s.funde.length : t;
    b.dataset.dokTreffer = s.funde ? s.funde.length : 0;
  }

  /* ---------- Zoom ---------- */
  function aktZoom() { var s = S(); return s ? s.zoom || 1 : 1; }
  function zoomZeigen() {
    if (!kopf) return; var t = Math.round(aktZoom() * 100) + ' %';
    kopf.querySelector('[data-dok-prozent]').textContent = t; var pz = kopf.querySelector('[data-dok-pz]');
    if (pz) { var s = S(), n = s && s.doc ? s.doc.pages.length : 0; pz.textContent = $('wppDokPille') ? T(n + (n === 1 ? ' Seite' : ' Seiten')) + ' · ' + t : ' · ' + t; }
  }
  /* „Breite“: die Seite füllt die freie Fläche (der Kern begrenzt die Grundbreite auf 920 px). */
  function breiteZoom() { var fl = $('edFlaeche'); var w = Math.max(100, fl.clientWidth - 24); return clamp(w / Math.min(w, 920), ZMIN, ZMAX); }
  function lageMerken() {
    var fl = $('edFlaeche'), el = document.querySelector('#seiten > .seite[data-i="' + jetzt + '"]'); if (!fl || !el) return null;
    var r = el.getBoundingClientRect(), f = fl.getBoundingClientRect();
    return { i: jetzt, anteil: (f.top - r.top) / Math.max(1, r.height), links: fl.scrollLeft / Math.max(1, fl.scrollWidth) };
  }
  function lageHolen(l) {
    if (!l) return; var fl = $('edFlaeche'), el = document.querySelector('#seiten > .seite[data-i="' + l.i + '"]'); if (!el) return;
    var r = el.getBoundingClientRect(), f = fl.getBoundingClientRect();
    fl.scrollTop += (r.top - f.top) + l.anteil * r.height; fl.scrollLeft = l.links * fl.scrollWidth;
  }
  /* Der Kern begrenzt seinen eigenen Zoom auf 0,5–3 (zoom()). Darüber hinaus nimmt er jede Größe beim Neuzeichnen nach einer
     Breitenänderung – darum: ab 0,5 über seinen Knopf „Kleiner“, darunter über sein resize-Zeichnen. */
  var zoomUhr = null;
  function zoomSetzen(v, ohneLage) {
    var s = S(); if (!s || !s.doc) return;
    v = clamp(Math.round(v * 1000) / 1000, alt('zoomMin05') ? 0.5 : ZMIN, ZMAX);
    var l = ohneLage ? null : lageMerken();
    if (v >= 0.5) { s.zoom = v * 1.2; $('zMinus').click(); s.zoom = v; lageHolen(l); zoomZeigen(); return Promise.resolve(); }
    s.zoom = v; window.dispatchEvent(new Event('resize'));
    clearTimeout(zoomUhr);
    return new Promise(function (r) { zoomUhr = setTimeout(function () { lageHolen(l); zoomZeigen(); r(); }, 320); });
  }
  /* Seiten neu zeichnen (nach Markieren/Radieren), ohne die Stelle zu verlieren. */
  function neuZeichnen() {
    var s = S(); if (!s || !s.doc) return Promise.resolve();
    var z = aktZoom(), l = lageMerken(), cursor = alt('zeichnenOhneCursor') ? function () {} : window.WPPCursorMerken(s.doc.id);
    if (z >= 0.5) { s.zoom = z * 1.2; $('zMinus').click(); s.zoom = z; cursor(); lageHolen(l); return Promise.resolve(); }
    s.zoom = 0.6; $('zMinus').click(); cursor(); return zoomSetzen(z, true).then(function () { cursor(); lageHolen(l); });
  }
  /* Doppeltipp auf eine Textzeile: Text ändern (pro-text-aendern.js, Klaus über HS-WPP 1.0.33). Daneben wie im PDF-Leser: vergrößert auf das
     Doppelte der Breite, ein zweiter Doppeltipp zurück auf „Breite“. e = Stelle des Tipps; ohne (Finger lagen auseinander) nur Zoom. */
  function doppel(e) {
    var W = window.WPPText, s = S(); if (!e || !W || !W.doppelTipp || felderAn || !s || s.platzieren || (marker && marker.aktiv) || alt('doppelNurZoom')) { doppelZoom(); return; }
    W.doppelTipp(e.clientX, e.clientY).then(function (ja) { if (!ja) doppelZoom(); }, function (f) { console.warn('Doppeltipp', f); doppelZoom(); });
  }
  function doppelZoom() { var z = aktZoom(), b = breiteZoom(); zoomSetzen(z > b * 1.3 ? b : Math.min(ZMAX, b * 2)); }
  function gesten(fl) {
    /* Ein Finger meldet einen Doppeltipp zweimal: mit dem zweiten pointerup und gleich darauf als dblclick. Kam das zweite, nachdem das erste fertig
       war, zoomte es wieder zurück – der Doppeltipp tat nichts (rot in der CI, #159). Darum gilt er genau einmal. */
    var fingerDoppel = -1e9;
    var finger = new Map(), spreiz = null, tipp = 0, tippWo = null, steuer = 'button,input,select,textarea,a,label,.feld,.wpp-ta-lage,.pm-lage[data-modus] *';
    var abstand = function () { var p = Array.from(finger.values()); return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
    fl.addEventListener('dblclick', function (e) { if (e.target.closest(steuer) || (S() && S().platzieren)) return; if (e.timeStamp - fingerDoppel < 700) return; doppel(e); });
    fl.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'touch') return; finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (finger.size === 2 && !alt('ohneSpreizen')) spreiz = { d: abstand(), z: aktZoom(), f: 1 };
    }, true);
    fl.addEventListener('pointermove', function (e) {
      if (!finger.has(e.pointerId)) return; finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (spreiz && spreiz.d > 0) { spreiz.f = clamp(spreiz.z * abstand() / spreiz.d, ZMIN, ZMAX) / spreiz.z; $('seiten').style.transform = 'scale(' + spreiz.f + ')'; $('seiten').style.transformOrigin = '50% 0'; }
    }, true);
    var los = function (e) {
      if (!finger.has(e.pointerId)) return; finger.delete(e.pointerId);
      if (spreiz && finger.size < 2) { var z = spreiz.z * spreiz.f; spreiz = null; $('seiten').style.transform = ''; zoomSetzen(z); finger.clear(); tipp = 0; return; }
      if (e.type === 'pointerup' && !finger.size && !e.target.closest(steuer) && !(S() && S().platzieren)) { var t = Date.now(); if (t - tipp < 320) { tipp = 0; fingerDoppel = e.timeStamp; doppel(Math.hypot(e.clientX - tippWo[0], e.clientY - tippWo[1]) <= 28 ? e : null); } else { tipp = t; tippWo = [e.clientX, e.clientY]; } }
    };
    fl.addEventListener('pointerup', los, true); fl.addEventListener('pointercancel', los, true);
  }

  /* ---------- Seiten: aktuelle Seite, Springen, Seitenbilder ---------- */
  var jetzt = 0, rechne = 0;
  function beimRollen() {
    if (rechne) return;
    rechne = requestAnimationFrame(function () {
      rechne = 0; var fl = $('edFlaeche'); if (!fl) return;
      var oben = fl.getBoundingClientRect().top + fl.clientHeight * 0.3, i = 0;
      document.querySelectorAll('#seiten > .seite').forEach(function (el) { if (el.getBoundingClientRect().top <= oben) i = +el.dataset.i; });
      if (i !== jetzt) { jetzt = i; seiteZeigen(); }
      pilleZeigen();
    });
  }
  function seiteZeigen() {
    if (!kopf) return; var f = document.querySelector('[data-dok-seite]'); if (document.activeElement !== f) f.value = String(jetzt + 1);
    if (minis) minis.querySelectorAll('[data-dok-mini]').forEach(function (b) { var an = +b.dataset.dokMini === jetzt; b.classList.toggle('jetzt', an); if (an) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  function zuSeite(i) {
    var s = S(); if (!s || !s.doc) return; i = clamp(i, 0, s.doc.pages.length - 1);
    var fl = $('edFlaeche'), el = document.querySelector('#seiten > .seite[data-i="' + i + '"]'); if (!el) return;
    fl.scrollTop += el.getBoundingClientRect().top - fl.getBoundingClientRect().top - (alt('springenFalsch') ? -200 : 8);
    jetzt = i; seiteZeigen();
  }
  var miniBeob = null, miniSchluessel = '';
  function minisBauen() {
    var s = S(); if (!minis || !s || !s.doc || !s.pdf) return;
    var key = s.doc.id + ':' + s.doc.pages.length + ':' + (s.bytes ? s.bytes.length : 0);
    if (key === miniSchluessel) return; miniSchluessel = key;
    if (miniBeob) miniBeob.disconnect();
    minis.innerHTML = s.doc.pages.map(function (p, i) {
      return '<button type="button" data-dok-mini="' + i + '" data-zf-id="' + i + '" aria-label="Seite ' + (i + 1) + '" title="Antippen: zur Seite · Ziehen: an eine neue Stelle (Finger: am Griff lange drücken)"><span class="wpp-mini-griff" data-mini-griff aria-hidden="true">⠿</span><canvas width="68" height="' + Math.round(68 * p.h / p.w) + '"></canvas><small>' + (i + 1) + '</small></button>';
    }).join('');
    var pdf = s.pdf;
    miniBeob = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting || e.target.dataset.gezeichnet) return; e.target.dataset.gezeichnet = '1';
        var i = +e.target.dataset.dokMini, c = e.target.querySelector('canvas');
        // inzwischen neu geöffnet oder die Datei ersetzt: getPage eines geschlossenen PDFs wirft sofort, nicht erst im Promise
        Promise.resolve().then(function () { return pdf.getPage(i + 1); }).then(function (p) {
          var v1 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: 136 / v1.width }); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          return p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        }).catch(function () { delete e.target.dataset.gezeichnet; });
      });
    }, { root: minis, rootMargin: '200px 0px' });
    minis.setAttribute('data-zf-ziel', 'minis');
    minis.querySelectorAll('[data-dok-mini]').forEach(function (b) {
      miniBeob.observe(b);
      b.onclick = function () { if (window.WFPZiehen && WFPZiehen.ziehtGerade()) return; zuSeite(+b.dataset.dokMini); };
      // Seiten von Hand umsortieren (Klaus über HS-WPP): Seitenbild ziehen – Maus überall, Finger am Griff lange drücken
      b.addEventListener('pointerdown', function (e) {
        if (!window.WFPZiehen || alt('ohneZiehen') || (e.pointerType === 'touch' && !e.target.closest('[data-mini-griff]'))) return;
        var von = +b.dataset.dokMini, dokId = S().doc.id;
        WFPZiehen.anfangen(e, 'Seite ' + (von + 1), function (ziel, unter, x, y) {
          if (ziel && ziel.dataset.zfZiel === 'container') { zfAblegen({ art: 'seite', qKey: dokId, seite: von }, WFPZiehen.zielVor(unter, y)); return; }
          if (!ziel || ziel.dataset.zfZiel !== 'minis') return;
          var vor = WFPZiehen.zielVor(unter, y, x, false), n = S().doc.pages.length, folge = [];
          for (var k = 0; k < n; k++) folge.push(k);
          folge.splice(von, 1); var at = vor == null ? folge.length : folge.indexOf(+vor); folge.splice(at < 0 ? folge.length : at, 0, von);
          if (S().doc && S().doc.id === dokId) umordnen(folge, dokId);
        });
      });
    });
    seiteZeigen();
  }
  /* Maße: Seitenbilder links (nur breit, ab 900 px Arbeitsfläche), Platz der angehefteten Leiste. */
  function lageMessen() {
    var ed = $('sc-ed'), fl = $('edFlaeche'); if (!ed || !fl || !ed.classList.contains('on')) return;
    anordnen();
    var miniAn = ed.clientWidth >= 900 && !alt('ohneMinis');
    ed.classList.toggle('wpp-minis-an', miniAn);
    if (minis) { minis.style.top = fl.offsetTop + 'px'; minis.style.height = fl.offsetHeight + 'px'; }
    leisteLage(); zfLage();
  }

  /* ---------- Schwebende Werkzeugleiste ---------- */
  /* Gast (1.0.31, Scan-Ansicht in native-scan-ansicht.js): dieselbe Leiste – Ziehen, Einklappen, drei Ränder, gemerkte Lage – über einer
     anderen Fläche mit anderen Gruppen. gast = { el, flaeche, gruppen:[{id,d,c}], worte:{id:[[wort,beschr]×4 Sprachen]}, tipp(id),
     unter(id) → Element|null, zustand(id) → {an?,aus?} }. Ohne Gast ist alles wie vorher. */
  var gast = null;
  function wirt() { return gast ? gast.el : $('sc-ed'); }
  function wirtFlaeche() { return gast ? gast.flaeche : $('edFlaeche'); }
  function gastSeite(seite, b) { if (gast) ['l', 'r'].forEach(function (x) { gast.el.style.setProperty('--wpp-unter-' + x, x === seite ? b + 'px' : '0px'); }); }
  function leisteGast(g) { unterZu(); menueZu(); gast = g || null; leisteBauen(); if (leiste) { leiste.classList.toggle('gast', !!gast); leisteZeichnen(); } if (!gast) spaeter(lageMessen); }
  var WERKZEUGE = [
    { id: 'ocr', wort: 'OCR', d: P.ocr, c: '#15803d', titel: 'Texterkennung ein- oder ausschalten' },
    { id: 'markieren', wort: 'Markieren', kurz: 'Marker', d: P.markieren, c: '#d4a000', bg: '#fff8d6', titel: 'Text farbig markieren' },
    { id: 'radieren', wort: 'Radieren', d: P.radieren, c: '#c62828', titel: 'Markierung antippen, um sie zu entfernen' },
    { id: 'text', wort: 'Text', d: P.text, c: '#1d4ed8', titel: 'Textfeld einfügen' },
    { id: 'ausfuellen', wort: 'Ausfüllen', d: P.ausfuellen, c: '#1d4ed8', titel: 'Felder ausfüllen' },
    { id: 'unterschrift', wort: 'Unterschrift', d: P.unterschrift, c: '#6d28d9', titel: 'Unterschriftsfeld setzen' },
    { id: 'seiten', wort: 'Seiten', d: P.seiten, c: '#555b66', titel: 'Seiten drehen, löschen, umsortieren' },
    { id: 'zusammen', wort: 'Zusammenführen', d: P.zusammen, c: '#7c3aed', titel: 'Seiten zu neuem PDF' },
    { id: 'teilen', wort: 'Teilen', d: P.teilen, c: '#0f766e', titel: 'Teilen mit …' },
    { id: 'weiterleiten', wort: 'Weiterleiten', d: P.weiter, c: '#0f766e', titel: 'An eine andere App weitergeben' },
    { id: 'drucken', wort: 'Drucken', d: P.drucken, c: '#555b66', titel: 'Ansehen und drucken' },
    { id: 'pdf', wort: 'PDF ausgeben', d: P.pdf, c: '#E0231B', titel: 'PDF ausgeben' }
  ];
  var MEHR = [
    { id: 'speichern', wort: 'Speichern', d: P.speichern, c: '#555b66' },
    { id: 'felder', wort: 'Felder setzen', d: P.felder, c: '#1d4ed8' },
    { id: 'erkennen', wort: 'Felder erkennen', d: P.erkennen, c: '#1d4ed8' },
    { id: 'zuschneiden', wort: 'Zuschneiden', d: P.schnitt, c: '#555b66' },
    { id: 'uebersetzen', wort: 'Übersetzen', d: P.uebersetzen, c: '#0f766e' },
    { id: 'anhaengen', wort: 'Seite anhängen', d: P.anhaengen, c: '#555b66' }
  ];
  /* 7 Gruppen (Klaus' Ja über HS-WPP, Vorbild klickbare Vorschau „Workflow PDF Pro 1.0.30“; „Text ändern“ direkt unter OCR seit 1.0.33): OCR · Text ändern · Markieren · Ausfüllen · Seiten · Ausgabe · KI ✦.
     Tipp auf eine Gruppe mit Unterwerkzeugen öffnet direkt daneben eine kleine Unterleiste (28-px-Knöpfe, am Handy nur Symbole). */
  var GRUPPEN = [
    { id: 'ocr', d: P.ocr, c: '#15803d' },
    { id: 'textaendern', d: P.textaendern, c: '#1d4ed8' },
    { id: 'markieren', d: P.markieren, c: '#d4a000', bg: '#fff8d6', unter: ['radieren', 'kopieren', 'notiz', 'filter', 'text'] },
    { id: 'ausfuellen', d: P.ausfuellen, c: '#1d4ed8', unter: ['bearbeiten', 'ausfuellen', 'felder', 'erkennen', 'unterschrift', 'text'] },
    { id: 'seiten', d: P.seiten, c: '#555b66' },
    { id: 'ausgabe', d: P.teilen, c: '#0f766e', unter: ['teilen', 'weiterleiten', 'drucken', 'pdf', 'mehr'] },
    { id: 'ki', d: P.ki, c: '#e8870b' }
  ];
  var HANDY = [];
  /* Wort und kurze Beschreibung (≤ 30 Zeichen) je Werkzeug in DE/EN/RU/AR (Klaus über HS-WPP: Stufe „breit“ mit Beschreibung).
     Die Leiste trägt data-kein-ue: sprache.js des Kerns übersetzt sie nicht halb, die Hülle wählt selbst nach <html lang>. */
  var WORT = {
    ocr: [['OCR', 'Text erkennen, durchsuchbar'], ['OCR', 'Recognise text, searchable'], ['OCR', 'Распознать текст, поиск'], ['OCR', 'التعرّف على النص للبحث']],
    markieren: [['Markieren', 'Text farbig hervorheben'], ['Highlight', 'Highlight text in colour', 'Marker'], ['Выделить', 'Выделить текст цветом', 'Маркер'], ['تمييز', 'تمييز النص بالألوان', 'قلم']],
    radieren: [['Radieren', 'Markierung antippen = weg'], ['Erase', 'Tap a highlight to remove'], ['Стереть', 'Нажать выделение – удалить'], ['مسح', 'انقر على التمييز لحذفه']],
    textaendern: [['Text ändern', 'Zeile antippen und schreiben'], ['Edit text', 'Tap a line and type'], ['Изменить текст', 'Нажать строку и писать'], ['تعديل النص', 'انقر على سطر واكتب']],
    text: [['Text', 'Textfeld einfügen'], ['Text', 'Insert a text field'], ['Текст', 'Вставить текстовое поле'], ['نص', 'إدراج حقل نص']],
    ausfuellen: [['Ausfüllen', 'Felder, Unterschrift'], ['Fill in', 'Fill in the form fields'], ['Заполнить', 'Заполнить поля формы'], ['تعبئة', 'تعبئة حقول النموذج']],
    unterschrift: [['Unterschrift', 'Unterschriftsfeld setzen'], ['Signature', 'Place a signature field'], ['Подпись', 'Поле для подписи'], ['توقيع', 'وضع حقل توقيع']],
    seiten: [['Seiten', 'drehen, löschen, ordnen'], ['Pages', 'Rotate, delete, reorder'], ['Страницы', 'Поворот, удаление, порядок'], ['الصفحات', 'تدوير وحذف وترتيب']],
    zusammen: [['Zusammenführen', 'Seiten zu neuem PDF', 'Zusammen'], ['Merge', 'Pages into a new PDF', 'Merge'], ['Объединить', 'Страницы в новый PDF', 'Объед.'], ['دمج', 'صفحات في PDF جديد', 'دمج']],
    teilen: [['Teilen', 'an andere Apps senden'], ['Share', 'Send to other apps'], ['Поделиться', 'Отправить в приложения'], ['مشاركة', 'إرسال إلى تطبيقات أخرى']],
    weiterleiten: [['Weiterleiten', 'an Pro-Apps weitergeben'], ['Forward', 'Pass on to Pro apps'], ['Переслать', 'Передать в Pro-приложения'], ['إعادة توجيه', 'تمرير إلى تطبيقات Pro']],
    drucken: [['Drucken', 'ansehen und drucken'], ['Print', 'View and print'], ['Печать', 'Просмотр и печать'], ['طباعة', 'عرض وطباعة']],
    pdf: [['PDF speichern', 'als PDF speichern'], ['Save PDF', 'Save as PDF'], ['Сохранить PDF', 'Сохранить как PDF'], ['حفظ PDF', 'حفظ بصيغة PDF']],
    kopieren: [['Text kopieren', 'Text in die Zwischenablage'], ['Copy text', 'Copy text to clipboard'], ['Копировать', 'Текст в буфер обмена'], ['نسخ النص', 'نسخ إلى الحافظة']],
    notiz: [['Notiz', 'Notiz am Rand'], ['Note', 'Note in the margin'], ['Заметка', 'Заметка на полях'], ['ملاحظة', 'ملاحظة في الهامش']],
    filter: [['Filter', 'Farben zeigen, springen, löschen'], ['Filter', 'Show colours, jump, delete'], ['Фильтр', 'Цвета: показ, переход, удал.'], ['تصفية', 'إظهار الألوان والانتقال والحذف']],
    unterstreichen: [['Unterstreichen', ''], ['Underline', ''], ['Подчеркнуть', ''], ['تسطير', '']],
    ausgabe: [['Ausgabe', 'teilen, drucken, speichern'], ['Output', 'Share, print, save'], ['Вывод', 'Поделиться, печать, сохр.'], ['إخراج', 'مشاركة وطباعة وحفظ']],
    ki: [['KI ✦', 'Copilot fragen'], ['AI ✦', 'Ask the copilot'], ['ИИ ✦', 'Спросить копилота'], ['ذكاء ✦', 'اسأل المساعد']],
    mehr: [['Mehr', 'weitere Werkzeuge'], ['More', 'More tools'], ['Ещё', 'Другие инструменты'], ['المزيد', 'أدوات أخرى']],
    speichern: [['Speichern', ''], ['Save', ''], ['Сохранить', ''], ['حفظ', '']],
    bearbeiten: [['Felder bearbeiten', 'Felder verschieben, ändern'], ['Edit fields', 'Move and change fields'], ['Правка полей', 'Двигать, менять поля'], ['تحرير الحقول', 'نقل الحقول وتغييرها']],
    felder: [['Felder setzen', ''], ['Place fields', ''], ['Расставить поля', ''], ['وضع الحقول', '']],
    erkennen: [['Felder erkennen', ''], ['Detect fields', ''], ['Найти поля', ''], ['اكتشاف الحقول', '']],
    zuschneiden: [['Zuschneiden', ''], ['Crop', ''], ['Обрезать', ''], ['قص', '']],
    uebersetzen: [['Übersetzen', ''], ['Translate', ''], ['Перевести', ''], ['ترجمة', '']],
    anhaengen: [['Seite anhängen', ''], ['Add page', ''], ['Добавить страницу', ''], ['إضافة صفحة', '']]
  };
  /* Kurzes Wort in der schmalen Leiste (54 px); der volle Name steht in aria-label und title. \u00ad = hier darf getrennt werden. */
  var KURZ = {
    textaendern: ['Text än\u00addern', 'Edit text', 'Изме\u00adнить текст', 'تعديل النص'],
    unterstreichen: ['Strich', 'Line', 'Черта', 'خط'], kopieren: ['Kopieren', 'Copy', 'Копия', 'نسخ'], bearbeiten: ['Ändern', 'Edit', 'Правка', 'تحرير'], ausfuellen: ['Ein\u00adtragen', 'Enter', 'Ввод', 'إدخال'],
    felder: ['Feld', 'Field', 'Поле', 'حقل'], erkennen: ['Erkennen', 'Detect', 'Найти', 'اكتشاف'], unterschrift: ['Unter\u00adschrift', 'Sign', 'Подпись', 'توقيع'], teilen: ['Teilen', 'Share', 'Отпра\u00adвить', 'مشاركة'],
    weiterleiten: ['Weiter\u00adleiten', 'Forward', 'Пере\u00adслать', 'تمرير'], pdf: ['PDF', 'PDF', 'PDF', 'PDF']
  };
  /* Das Werkzeug heißt anders als seine Gruppe „Ausfüllen“ (HS-WPP 22.12.2026: sonst weiß man nicht, wo man ist). */
  var EINTRAGEN = [['Eintragen', 'Felder antippen und ausfüllen'], ['Enter', 'Tap fields and fill them in'], ['Ввод', 'Нажать поле и заполнить'], ['إدخال', 'انقر على الحقول واملأها']];
  function werkwort(id) { return id === 'ausfuellen' ? EINTRAGEN[spr()] : [wort(id), beschr(id)]; }
  function kurzwort(id) { return KURZ[id] ? KURZ[id][spr()] : wort(id); }
  var SATZ = {
    zurueck: ['Zurück zu den Gruppen', 'Back to the groups', 'Назад к группам', 'رجوع إلى المجموعات'],
    zuklappen: ['Werkzeugleiste einklappen', 'Collapse toolbar', 'Свернуть панель', 'طي شريط الأدوات'],
    aufklappen: ['Werkzeugleiste aufklappen', 'Expand toolbar', 'Развернуть панель', 'توسيع شريط الأدوات'],
    breiter: ['Werkzeuge mit Beschreibung zeigen', 'Show tools with descriptions', 'Показать описания', 'إظهار الأدوات مع الوصف'],
    schmaler: ['Beschreibungen ausblenden', 'Hide descriptions', 'Скрыть описания', 'إخفاء الأوصاف'],
    griff: ['Werkzeugleiste verschieben (ziehen; Doppeltipp: zurück an den Platz ab Werk)', 'Move toolbar (drag; double-tap: back to default)', 'Переместить панель (тянуть; двойное касание: на место)', 'نقل شريط الأدوات (اسحب؛ نقرتان: إلى المكان الافتراضي)'],
    werkzeuge: ['Werkzeuge', 'Tools', 'Инструменты', 'الأدوات']
  };
  var spr = function () { var l = String(document.documentElement.lang || 'de').slice(0, 2); return { de: 0, en: 1, ru: 2, ar: 3 }[l] != null ? { de: 0, en: 1, ru: 2, ar: 3 }[l] : 1; };
  function wortVon(id) { return (gast && gast.worte && gast.worte[id]) || WORT[id] || []; }
  function wort(id, kurz) { var w = wortVon(id)[spr()] || wortVon(id)[0] || [id, '']; return kurz && w[2] ? w[2] : w[0]; }
  function beschr(id) { var w = wortVon(id)[spr()] || []; return w[1] || ''; }
  function satz(k) { return SATZ[k][spr()]; }
  var WERK_AB = { breit: { seite: 'r', oben: null, stufe: 'schmal' }, schmal: { seite: 'r', oben: null, stufe: 'schmal' } };
  /* Stufe: 'zu' (nur Griff) · 'schmal' (Symbol + Wort) · 'breit' (Symbol + Wort + eine kurze Beschreibung). Ältere Stände (zu: true) lesen sich weiter. */
  var pos = (function () { try { var p = JSON.parse(localStorage.getItem(LEISTE_KEY) || 'null'); if (p && p.breit && p.schmal) { ['breit', 'schmal'].forEach(function (k) { if (!p[k].stufe) p[k].stufe = p[k].zu ? 'zu' : 'schmal'; delete p[k].zu; }); return p; } } catch (_) {} return JSON.parse(JSON.stringify(WERK_AB)); })();
  function stufe() { var st = posJetzt().stufe; if (st === 'breit' && document.documentElement.classList.contains('wpp-niedrig')) return 'schmal'; return st === 'zu' || st === 'breit' ? st : 'schmal'; }
  function stufeSetzen(st) { posJetzt().stufe = st; posMerken(); leisteZeichnen(); }
  function posJetzt() { return pos[klasse()]; }
  function posMerken() { if (alt('nichtMerken')) return; try { localStorage.setItem(LEISTE_KEY, JSON.stringify(pos)); } catch (_) {} }
  var leiste = null, leisteKlasse = null;
  function knopf(w, kurzname, mitText) {
    var wo = wort(w.id, (kurzname || wort(w.id).length > 13) && !mitText), be = beschr(w.id);
    return '<button type="button" class="wpp-werkzeug" data-werkzeug="' + w.id + '" title="' + esc(be ? wort(w.id) + ' – ' + be : wort(w.id)) + '"' + (be ? ' aria-description="' + esc(be) + '"' : '') + (wo !== wort(w.id) ? ' aria-label="' + esc(wort(w.id)) + '"' : '') + ' style="--wz-bg:' + (alt('immerGelb') && w.bg || 'transparent') + '">' +
      svg(w.d, w.c, kurzname && !mitText ? 18 : 20) + '<span class="wpp-wz-text"><span class="wpp-wz-wort">' + esc(wo) + '</span>' + (mitText && be ? '<small class="wpp-wz-beschr" data-wz-beschr>' + esc(be) + '</small>' : '') + '</span>' + (w.id === 'ocr' ? '<i class="wpp-wz-lampe" aria-hidden="true"></i>' : '') + '</button>';
  }
  function leisteBauen() {
    var k = klasse(), key = k + ':' + spr() + (document.documentElement.classList.contains('wpp-niedrig') ? ':n' : ''); if (leiste && leisteKlasse === key) return; leisteKlasse = key;
    if (!leiste) { leiste = document.createElement('aside'); leiste.id = 'wppWzLeiste'; leiste.className = 'wpp-wzleiste'; leiste.dataset.keinUe = ''; document.body.appendChild(leiste); leisteZiehen(); }
    leisteZeichnen();
  }
  function leisteZeichnen() {
    var k = klasse(), st = stufe(), breit = st === 'breit' && !alt('ohneBreit');
    var liste = gast ? gast.gruppen : GRUPPEN;
    leiste.dataset.klasse = k; leiste.dataset.stufe = st; leiste.dir = spr() === 3 ? 'rtl' : 'ltr';
    // Kopf: Griff ⠿ (ziehen: Seite und Höhe) + offenes Dreieck zum Einklappen (Klaus: ◁/▷ nur Umriss, ersetzt › und »).
    // Eingeklappt bleibt nur ein schmaler Tab am Rand (wie der Griff der Seitenleiste der Private Akte, 18 × 76) mit dem Dreieck.
    if (unter && leiste.contains(unter)) unter.remove(); // kommt unten in unterEinsetzen wieder hinein
    leiste.innerHTML = '<div class="wpp-leiste-kopf"><button type="button" class="wpp-leiste-griff" data-leiste-griff aria-label="' + esc(satz('griff')) + '" title="' + esc(satz('griff')) + '"><svg width="28" height="10" viewBox="0 0 28 10" aria-hidden="true" data-kein-strich><g fill="#9aa0aa"><circle cx="8" cy="3" r="1.6"/><circle cx="14" cy="3" r="1.6"/><circle cx="20" cy="3" r="1.6"/><circle cx="8" cy="8" r="1.6"/><circle cx="14" cy="8" r="1.6"/><circle cx="20" cy="8" r="1.6"/></g></svg></button>' +
      '<button type="button" class="wpp-leiste-klapp" data-leiste-klapp></button></div>' +
      '<div class="wpp-leiste-werkzeuge" role="toolbar" aria-label="' + esc(satz('werkzeuge')) + '">' + liste.map(function (w) { return knopf(w, k === 'schmal', breit).replace('data-werkzeug=', 'data-gruppe=').replace('<button ', '<button aria-expanded="false" '); }).join('') + '</div>' +
      '<div class="wpp-leiste-fuss"><button type="button" class="wpp-leiste-breiter" data-leiste-breiter><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" data-kein-strich><path d="M4 6h16M4 12h10M4 18h13"/></svg></button></div>';
    leiste.querySelectorAll('[data-gruppe]').forEach(function (b) { b.addEventListener('click', function () {
      var id = b.dataset.gruppe;
      // Handy: „breit“ ist ein Blatt über dem Dokument – es schließt beim Tipp auf eine Gruppe
      if (klasse() === 'schmal' && stufe() === 'breit') { posJetzt().stufe = 'schmal'; posMerken(); leisteZeichnen(); }
      gruppe(id);
    }); });
    // Aufklappen bringt die Stufe von vorher zurück (schmal oder breit)
    leiste.querySelector('[data-leiste-klapp]').addEventListener('click', function () { var p = posJetzt(); if (stufe() === 'zu') stufeSetzen(p.vorZu === 'breit' && !alt('aufklappenSchmal') ? 'breit' : 'schmal'); else { p.vorZu = stufe(); stufeSetzen('zu'); } });
    leiste.querySelector('[data-leiste-breiter]').addEventListener('click', function () { stufeSetzen(stufe() === 'breit' ? 'schmal' : 'breit'); });
    unterEinsetzen(); werkzeugeZeigen(); leisteLage();
  }
  function werkzeugeZeigen() {
    if (!leiste) return;
    if (gast) { leiste.querySelectorAll('[data-gruppe]').forEach(function (b) { var z = (gast.zustand && gast.zustand(b.dataset.gruppe)) || {}; if (z.an == null) b.removeAttribute('aria-pressed'); else b.setAttribute('aria-pressed', String(!!z.an)); if (z.aus) { b.setAttribute('aria-disabled', 'true'); b.title = z.aus; } else b.removeAttribute('aria-disabled'); }); return; }
    var m = marker && marker.aktiv;
    var setz = function (id, an) { var b = leiste.querySelector('[data-gruppe="' + id + '"]'); if (b) b.setAttribute('aria-pressed', String(!!an)); };
    setz('markieren', !!m); setz('textaendern', !!(window.WPPText && window.WPPText.an)); setz('seiten', !!$('wppSeiten'));
    var o = leiste.querySelector('[data-gruppe="ocr"]');
    if (o) { var an = !(window.WPPOcr && !window.WPPOcr.an()); o.dataset.an = an ? 'ja' : 'nein'; o.setAttribute('aria-pressed', String(an)); o.setAttribute('aria-label', T(an ? 'Texterkennung ausschalten' : 'Texterkennung einschalten')); }
    var s = S(); setz('ausfuellen', felderAn || (s && s.modus === 'ausfuellen'));
    unterMalen(); tabMalen(); felderZeigen();
  }
  /* Eingeklappt bleibt das gewählte Werkzeug aktiv – der Tab zeigt sein Zeichen (Klaus über HS-WPP, 1.0.33). */
  function gewaehlt() {
    var s = S(); if (gast || !s || !s.doc) return null; var m = marker && marker.aktiv;
    if (m === 'markieren') { var f = window.WFPMarkieren.FARBEN.find(function (x) { return x.name === marker.farbe(); }); return marker.unterstreichen() ? { id: 'unterstreichen', d: P.unterstreichen, c: '#1d4ed8' } : { id: 'markieren', d: P.markieren, c: '#16181d', bg: f && f.css }; }
    if (window.WPPText && window.WPPText.an) return { id: 'textaendern', d: P.textaendern, c: '#1d4ed8' };
    if (m) return { id: m, d: P[m], c: m === 'radieren' ? '#c62828' : '#16181d' };
    var id = s.platzieren === 'unterschrift' ? 'unterschrift' : s.platzieren === 'text' ? 'text' : s.platzieren || felderAn ? 'felder' : s.modus === 'ausfuellen' ? 'ausfuellen' : null;
    return id ? { id: id, d: P[id], c: '#1d4ed8' } : null;
  }
  function tabMalen() {
    var k = leiste && leiste.querySelector('[data-leiste-klapp]'); if (!k) return; var z = k.querySelector('.wpp-tab-zeichen'); if (z) z.remove();
    var w = stufe() === 'zu' && !alt('tabOhneWerkzeug') ? gewaehlt() : null, t = satz(stufe() === 'zu' ? 'aufklappen' : 'zuklappen') + (w ? ' – ' + werkwort(w.id)[0] : ''); k.setAttribute('aria-label', t); k.title = t;
    if (w) k.insertAdjacentHTML('beforeend', '<span class="wpp-tab-zeichen" data-tab-werkzeug="' + w.id + '"' + (w.bg ? ' style="background:' + w.bg + '"' : '') + '>' + svg(w.d, w.c, 14) + '</span>');
  }
  function leisteLage() {
    var ed = wirt(); if (!leiste || !ed) return;
    var offen = (gast || ed.classList.contains('on')) && !alt('leisteWeg');
    leiste.hidden = !offen; document.body.classList.toggle('wpp-dok-on', offen);
    if (!offen) { ed.style.removeProperty('--wpp-pl-r'); ed.style.removeProperty('--wpp-pl-l'); ed.style.removeProperty('--wpp-pl-u'); if (!gast) unterPlatz(0); return; }
    var p = posJetzt(), fl = wirtFlaeche(), fr = fl.getBoundingClientRect(), u = p.seite === 'u' && (klasse() === 'breit' || !alt('ohneUntenSchmal'));
    leiste.classList.toggle('links', p.seite === 'l'); leiste.classList.toggle('rechts', p.seite === 'r' || (p.seite === 'u' && !u)); var st = stufe(); if (u && st === 'breit' && alt('untenOhneBreit')) st = 'schmal'; var zu = st === 'zu', blatt = st === 'breit' && klasse() === 'schmal';
    leiste.classList.toggle('zu', zu); leiste.classList.toggle('breit', st === 'breit'); leiste.classList.toggle('blatt', blatt); leiste.classList.toggle('unten', u && !blatt); // Handy unten + breit: das Blatt steht hochkant über dem unteren Rand
    leiste.dataset.leiste = (u ? 'u' : p.seite === 'l' ? 'l' : 'r') + (zu ? '-zu' : st === 'breit' ? '-breit' : '');
    var klapp = leiste.querySelector('[data-leiste-klapp]'), breiter = leiste.querySelector('[data-leiste-breiter]'), links = p.seite === 'l';
    // Offenes Dreieck: zu → zeigt in den Bildschirm (aufklappen), offen → zum Rand (einklappen); links gespiegelt. Unten: nach unten/oben.
    var nachLinks = u ? null : (zu ? !links : links), d3 = u ? (zu ? 'M6 15l6-6 6 6z' : 'M6 9l6 6 6-6z') : nachLinks ? 'M15 5l-8 7 8 7z' : 'M9 5l8 7-8 7z';
    if (klapp) { klapp.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true" data-kein-strich><path d="' + d3 + '"/></svg>'; klapp.dataset.richtung = u ? (zu ? 'hoch' : 'runter') : nachLinks ? 'links' : 'rechts';
      klapp.setAttribute('aria-expanded', String(!zu)); tabMalen(); }
    if (breiter) { breiter.hidden = zu || (u && alt('untenOhneBreit')); breiter.setAttribute('aria-label', satz(st === 'breit' ? 'schmaler' : 'breiter')); breiter.title = satz(st === 'breit' ? 'schmaler' : 'breiter'); breiter.setAttribute('aria-pressed', String(st === 'breit')); }
    unterEinsetzen();
    var mini = ed.classList.contains('wpp-minis-an') ? minis.offsetWidth : 0;
    leiste.style.left = leiste.style.right = leiste.style.top = leiste.style.bottom = ''; leiste.style.transform = '';
    var rand = zu ? 0 : schmal() ? 4 : 8;
    leiste.style.maxHeight = '';
    if (u) {
      /* Unten (Klaus: alle drei Ränder, auch am Handy): waagerecht, über der Systemleiste (safe-area), am Handy über dem Container. */
      var drunter = 0; if (!gast && zfEl && !zfEl.hidden && klasse() === 'schmal' && !alt('untenUnterContainer')) drunter = Math.max(0, innerHeight - zfEl.getBoundingClientRect().top);
      leiste.style.bottom = alt('ohneSafeArea') ? (rand + drunter) + 'px' : 'calc(' + (rand + drunter) + 'px + var(--sicher-unten, 0px))';
      var lw = leiste.offsetWidth, mitte = clamp(p.oben == null ? 50 : p.oben, 8, 92) / 100 * innerWidth;
      leiste.style.left = Math.round(clamp(mitte - lw / 2, 4, Math.max(4, innerWidth - lw - 4))) + 'px';
    } else {
      /* Höhe: ab Werk oben bündig 8 px unter dem Dokumentkopf; sonst die gemerkte Höhe (8–92 %). Nie über Container (Handy unten),
         „Feld setzen“-Zeile oder Tastatur: was unten belegt ist, schiebt die Leiste nach oben; reicht es nicht, rollt sie (max. freier Platz). */
      var vv = window.visualViewport, sichtUnten = Math.min(vv ? vv.offsetTop + vv.height : innerHeight, innerHeight - (parseFloat(getComputedStyle(leiste).scrollPaddingBottom) || 0)), unten = sichtUnten;
      var fuss = gast ? null : $('edFuss'); if (fuss && getComputedStyle(fuss).display !== 'none' && fuss.offsetHeight) unten = Math.min(unten, fuss.getBoundingClientRect().top);
      if (!gast && zfEl && !zfEl.hidden && klasse() === 'schmal' && !alt('leisteUeberContainer')) unten = Math.min(unten, zfEl.getBoundingClientRect().top);
      unten -= 6;
      var hoehe = leiste.offsetHeight, ganzOben = fr.top + (zu ? 8 : 8);
      var oben = p.oben == null ? ganzOben : clamp(p.oben, 8, 92) / 100 * innerHeight;
      oben = Math.max(ganzOben, Math.min(oben, unten - hoehe));
      leiste.style.top = Math.round(oben) + 'px';
      if (p.seite === 'l') leiste.style.left = (fr.left - (parseFloat(getComputedStyle(fl).marginLeft) || 0) + mini + rand) + 'px'; else leiste.style.right = rand + 'px';
      leiste.style.maxHeight = Math.max(76, Math.round(unten - oben)) + 'px'; raum = { oben: ganzOben, unten: unten };
    }
    // Angeheftet rückt die Seite zur Seite: die Leiste verdeckt keinen Text (Klaus' Regel für alle Leisten).
    var b = (blatt ? schmalBreite() : leiste.offsetWidth) + (zu ? 2 : rand * 2) + (spalte() && !alt('unterVerdeckt') ? unter.offsetWidth + 4 : 0), h = (blatt ? Math.round(schmalBreite() * 0.8) : leiste.offsetHeight) + rand * 2, frei = alt('ueberdeckt');
    ed.style.setProperty('--wpp-pl-r', !frei && !u && p.seite !== 'l' ? b + 'px' : '0px');
    ed.style.setProperty('--wpp-pl-l', !frei && !u && p.seite === 'l' ? b + 'px' : '0px');
    ed.style.setProperty('--wpp-raster-l', !u && p.seite === 'l' ? (b + mini) + 'px' : '0px'); // links steht die Leiste hinter den Seitenbildern
    ed.style.setProperty('--wpp-pl-u', !frei && u ? 'calc(' + h + 'px + var(--sicher-unten, 0px))' : '0px');
    var bw = Math.round(fl.clientWidth); if (bw !== lageMessen.breite) { lageMessen.breite = bw; window.dispatchEvent(new Event('resize')); }
    if (unter) { if (zu && (gast || alt('einklappenBeendet'))) { unterZu(); if (marker && marker.aktiv && !gast) markModus(null); } else unterLage(); } else if (!gast) unterPlatz(0);
  }
  var raum = { oben: 0, unten: 0 }; // freier Platz neben dem Dokument, für die zweite Spalte
  /* Die Werkzeuge einer Gruppe gehören zur Leiste (Klaus über HS-WPP, 1.0.33): am Handy stehen sie IN ihr an Stelle der Gruppen, am Tablet
     als zweite schmale Spalte daneben (unten angedockt: als Reihe darüber). Der Scanner behält seine Tafel mit Reglern (gast). */
  function drin() { return !!unter && !gast && klasse() === 'schmal'; }
  function spalte() { return !!unter && !gast && !unter.hidden && !drin() && !leiste.classList.contains('unten'); }
  function unterEinsetzen() {
    var in1 = drin(), zu = stufe() === 'zu'; leiste.classList.toggle('drin', in1 && !zu); if (!unter || gast) return;
    unter.hidden = zu; unter.classList.toggle('drin', in1); unter.dataset.klasse = klasse(); unter.classList.toggle('spalte', !in1 && !leiste.classList.contains('unten') && !alt('spalteBreit')); unter.classList.toggle('reihe', leiste.classList.contains('unten'));
    if (in1) { if (unter.parentElement !== leiste) { unter.style.cssText = ''; leiste.insertBefore(unter, leiste.querySelector('.wpp-leiste-fuss')); } } else if (unter.parentElement !== document.body) document.body.appendChild(unter);
    var g = leiste.querySelector('[data-gruppe="' + offeneGruppe + '"]'); if (g) g.setAttribute('aria-expanded', 'true');
  }
  function schmalBreite() { return Math.round(3.75 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16)); }
  /* Ziehen am Griff: Schwelle 6 px (fliegend.tsx), angeheftet wird beim Loslassen – links/rechts nach der Hälfte, unten im untersten
     Siebtel (nur breit). Wie leistePos der Private Akte: Höhe in Prozent. Doppeltipp auf den Griff = Platz ab Werk. */
  function leisteZiehen() {
    var zug = null, letzterTipp = 0;
    leiste.addEventListener('pointerdown', function (e) {
      var g = e.target.closest('[data-leiste-griff]'); if (!g || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault(); zug = { id: e.pointerId, x: e.clientX, y: e.clientY, weit: false, r: leiste.getBoundingClientRect() };
      try { g.setPointerCapture(e.pointerId); } catch (_) {}
    });
    leiste.addEventListener('pointermove', function (e) {
      if (!zug || zug.id !== e.pointerId) return;
      var dx = e.clientX - zug.x, dy = e.clientY - zug.y; if (!zug.weit && Math.hypot(dx, dy) < SCHWELLE) return;
      zug.weit = true; leiste.classList.add('zieht');
      leiste.style.right = leiste.style.bottom = ''; leiste.style.transform = '';
      leiste.style.left = clamp(zug.r.left + dx, 0, innerWidth - zug.r.width) + 'px'; leiste.style.top = clamp(zug.r.top + dy, 0, innerHeight - 40) + 'px';
      if (unter && !drin() && !alt('spalteBleibt')) unterLage(); // die zweite Spalte geht mit
    });
    var ende = function (e) {
      if (!zug || zug.id !== e.pointerId) return; var z = zug; zug = null; leiste.classList.remove('zieht');
      if (!z.weit) {
        var t = Date.now(); if (t - letzterTipp < 360) { pos[klasse()] = JSON.parse(JSON.stringify(WERK_AB[klasse()])); posMerken(); letzterTipp = 0; leisteLage(); return; }
        letzterTipp = t; leisteLage(); return;
      }
      var p = posJetzt();
      if (e.clientY > innerHeight * 0.86 && !alt('ohneUnten') && (klasse() === 'breit' || !alt('ohneUntenSchmal'))) { p.seite = 'u'; p.oben = Math.round(clamp(e.clientX / innerWidth * 100, 8, 92)); }
      else { p.seite = e.clientX < innerWidth / 2 ? 'l' : 'r'; if (alt('immerRechts')) p.seite = 'r'; p.oben = alt('hoeheNichtMerken') ? null : Math.round(clamp((z.r.top + (e.clientY - z.y)) / innerHeight * 100, 8, 92)); }
      posMerken(); leisteLage();
    };
    leiste.addEventListener('pointerup', ende); leiste.addEventListener('pointercancel', ende);
    leiste.addEventListener('dblclick', function (e) { if (e.target.closest('[data-leiste-griff]')) { pos[klasse()] = JSON.parse(JSON.stringify(WERK_AB[klasse()])); posMerken(); leisteLage(); } });
  }

  /* ---------- Werkzeuge: vorhandene Wege des Kerns aufrufen ---------- */
  function klick(id) { var b = $(id); if (b) b.click(); return !!b; }
  function bearbeiten() { var s = S(); if (s && s.modus !== 'bearbeiten') klick('mBearbeiten'); }
  async function werkzeug(id, b) {
    var s = S(); if (!s || !s.doc) return; if (!alt('wechselSpaet')) wechselPruefen();
    if (['markieren', 'radieren', 'mehr', 'kopieren', 'notiz', 'filter'].indexOf(id) < 0 && marker && marker.aktiv) markModus(null);
    if (id === 'markieren' || id === 'radieren') felderAn = false;
    if (id !== 'textaendern' && window.WPPText && window.WPPText.an) window.WPPText.setzen(false);
    switch (id) {
      case 'ocr': if (!klick('wppOcrKnopf') && window.WPPOcr) window.WPPOcr.setzen(!window.WPPOcr.an()); break;
      case 'markieren': markModus(marker && marker.aktiv === 'markieren' ? null : 'markieren'); break;
      case 'radieren': markModus(marker && marker.aktiv === 'radieren' ? null : 'radieren'); break;
      case 'kopieren': markModus(marker && marker.aktiv === 'kopieren' ? null : 'kopieren'); if (marker.aktiv === 'kopieren') meldung('Über den Text ziehen – er wird kopiert.'); break;
      case 'notiz': markModus(marker && marker.aktiv === 'notiz' ? null : 'notiz'); if (marker.aktiv === 'notiz') meldung('Auf die Stelle tippen – die Notiz kommt an den Rand.'); break;
      case 'filter': filterZeigen(); return;
      case 'textaendern': felderAn = false; window.WPPText.umschalten(); break; // Zeile antippen und schreiben (pro-text-aendern.js)
      case 'text': bearbeiten(); K().dlg.platzierenStart('text'); break;
      case 'ausfuellen': felderAn = false; ausfuellenWahl = 'ausfuellen'; if (s.modus !== 'ausfuellen') klick('mAusfuellen'); break; // schon an: bleibt an (es ist vorgewählt), zurück führt „Ändern“
      case 'unterschrift': bearbeiten(); K().dlg.platzierenStart('unterschrift'); break;
      case 'seiten': seitenDialog(); break;
      case 'zusammen': zusammenUmschalten(); break;
      case 'teilen': weitergeben('teilen'); break;
      // Weiterleiten: derselbe Weg wie Teilen (feste PDF) – in der App bietet das Teilen zuerst die Pro-Apps an (native-files.js → WFPProVerbund.offer).
      case 'weiterleiten': if (alt('weiterleitenTot')) break; weitergeben('weiterleiten'); break;
      case 'drucken': if (alt('druckenTot')) break; klick('edExport'); setTimeout(function () { var d = document.querySelector('#modals [data-m="druck"]'); if (d) d.click(); }, 30); break;
      case 'pdf': klick('edExport'); break;
      case 'mehr': mehrMenue(b); return;
      case 'speichern': klick('edSpeichern'); break;
      case 'felder': if (felderAn && s.modus === 'bearbeiten') felderAn = false; else { klick('mBearbeiten'); felderAn = true; } break;
      // Felder bearbeiten (Modus des Kerns): Felder antippen, verschieben, ändern – die Feld-Zeile erscheint erst mit einem gewählten Feld
      case 'bearbeiten': klick('mBearbeiten'); felderAn = false; ausfuellenWahl = 'bearbeiten'; break;
      case 'erkennen': klick('edErkennen'); break;
      case 'zuschneiden': klick('edZuschneiden'); break;
      case 'uebersetzen': K().dlg.uebersetzenDialog([s.doc.id]); break;
      case 'anhaengen': scannerAnhang(); K().dlg.seiteDialog(); break;
    }
    werkzeugeZeigen();
  }
  /* ---------- Gruppen und Unterleiste ---------- */
  var unter = null, offeneGruppe = null, ausfuellenWahl = 'ausfuellen';
  function unterZu() { var fz = $('wppFilter'); if (fz) fz.remove(); if (unter) { unter.remove(); unter = null; if (leiste) { leiste.classList.remove('drin'); spaeter(leisteLage); } } unterPlatz(0); if (leiste) leiste.querySelectorAll('[data-gruppe]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); }); if (offeneGruppe) spaeter(felderZeigen); offeneGruppe = null; }
  function gruppe(id) {
    if (gast) {
      var warG = offeneGruppe === id; unterZu(); if (warG) { werkzeugeZeigen(); return; }
      if (gast.tipp) gast.tipp(id); var inhalt = gast.unter && gast.unter(id); if (!inhalt) { werkzeugeZeigen(); return; }
      offeneGruppe = id; var gk = leiste.querySelector('[data-gruppe="' + id + '"]'); if (gk) gk.setAttribute('aria-expanded', 'true');
      unter = document.createElement('div'); unter.id = 'wppUnter'; unter.className = 'wpp-unter gast'; unter.setAttribute('role', 'toolbar'); unter.setAttribute('aria-label', wort(id));
      unter.dataset.keinUe = ''; unter.dataset.gruppe = id; unter.dataset.klasse = klasse(); unter.dir = spr() === 3 ? 'rtl' : 'ltr';
      unter.appendChild(inhalt); document.body.appendChild(unter); unterLage(); werkzeugeZeigen();
      // wächst die Tafel später (Größe der Datei, Hinweise, schmaleres Fenster), rückt sie nach – sonst lägen ihre letzten Knöpfe unter dem Rand
      (function (tafel) { var ro = new ResizeObserver(function () { if (unter !== tafel) { ro.disconnect(); return; } if (tafel.offsetHeight !== unterHoch) requestAnimationFrame(unterLage); }); ro.observe(tafel); })(unter);
      return;
    }
    var s = S(); if (!s || !s.doc) return; if (!alt('wechselSpaet')) wechselPruefen();
    var war = offeneGruppe === id; menueZu();
    if (marker && marker.aktiv && id !== 'markieren') markModus(null);
    if (window.WPPText && window.WPPText.an && id !== 'textaendern') window.WPPText.setzen(false);
    unterZu();
    if (war) { if (id === 'markieren' && marker && marker.aktiv) markModus(null); werkzeugeZeigen(); return; }
    if (id === 'ocr' || id === 'textaendern') { werkzeug(id); return; }
    if (id === 'seiten') { var ra = $('wppSeiten'); if (ra) { if (!alt('rasterNurFertig')) ra.fertig(); } else werkzeug('seiten'); return; }
    // wie Scan-Ansicht und Bibliothek; im Rahmen einer anderen App gibt es keinen Copilot (pro-copilot.js)
    if (id === 'ki') { if (alt('kiTot')) return; if (window.WPPCopilot) window.WPPCopilot.auf({}); else meldung('Der Copilot ist hier nicht verfügbar.'); return; }
    if (id === 'markieren') { felderAn = false; markModus(alt('markierenAus') ? null : 'markieren'); }
    /* „Ausfüllen“ beginnt mit „Eintragen“ (oder „Ändern“, wenn das zuletzt gewählt war): im Modus „Ändern“ verschöbe ein Tipp mit Ziehen das Feld.
       Ohne Felder, beim Setzen oder mit gewähltem Feld bleibt alles, wie es ist. */
    if (id === 'ausfuellen' && s.modus === 'bearbeiten' && ausfuellenWahl !== 'bearbeiten' && (s.doc.fields || []).length && !s.sel && !s.platzieren && !felderAn && !(window.WPPText && window.WPPText.an) && !alt('aendernVorgewaehlt')) klick('mAusfuellen');
    unterZeigen(id);
  }
  function unterKnopf(id, an, extra) {
    var wo = werkwort(id)[0], be = werkwort(id)[1];
    return '<button type="button" class="wpp-uk" data-werkzeug="' + id + '" aria-label="' + esc(wo) + '" title="' + esc(be ? wo + ' – ' + be : wo) + '"' + (an != null ? ' aria-pressed="' + !!an + '"' : '') + (extra || '') + '>' + svg(P[id] || P.mehr, null, 18) + '<span>' + esc(kurzwort(id)) + '</span></button>';
  }
  function unterZeigen(id) {
    var g = GRUPPEN.find(function (x) { return x.id === id; }); if (!g || !g.unter) return;
    offeneGruppe = id; var gb = leiste.querySelector('[data-gruppe="' + id + '"]'); if (gb) gb.setAttribute('aria-expanded', 'true');
    unter = document.createElement('div'); unter.id = 'wppUnter'; unter.className = 'wpp-unter'; unter.setAttribute('role', 'toolbar'); unter.setAttribute('aria-label', wort(id));
    unter.dataset.keinUe = ''; unter.dataset.gruppe = id; unter.dataset.klasse = klasse(); unter.dir = spr() === 3 ? 'rtl' : 'ltr';
    var h = '<button type="button" class="wpp-unter-zurueck" data-unter-zurueck aria-label="' + esc(satz('zurueck')) + ' – ' + esc(wort(id)) + '" title="' + esc(satz('zurueck')) + '">' + svg(P.zurueck, null, 14) + '<span>' + esc(wort(id, true)).replace(/^(Mar|Aus|Запол)(kieren|füllen|нить)$/, '$1\u00ad$2') + '</span></button>';
    if (id === 'markieren') {
      h += '<span class="wpp-unter-farben">' + window.WFPMarkieren.FARBEN.map(function (f) { return '<button type="button" class="wpp-farbe" data-farbe="' + f.name + '" aria-label="' + esc(T(f.name)) + '" title="' + esc(T(f.name)) + '" style="background:' + f.css + '"></button>'; }).join('') + '</span>';
      h += unterKnopf('unterstreichen', false, ' data-unterstreichen');
    }
    h += g.unter.map(function (u) { return unterKnopf(u, ['radieren', 'kopieren', 'notiz', 'filter'].indexOf(u) >= 0 ? false : null); }).join('');
    if (id === 'ausgabe') h += ausgabeZeileHtml();
    unter.innerHTML = h; unterEinsetzen(); unter.addEventListener('scroll', weiter, { passive: true });
    unter.querySelector('[data-unter-zurueck]').addEventListener('click', function () { gruppe(id); var g2 = leiste.querySelector('[data-gruppe="' + id + '"]'); if (g2) g2.focus({ preventScroll: true }); });
    if (id === 'ausgabe') ausgabeZeileBinden(unter);
    unter.querySelectorAll('[data-werkzeug]').forEach(function (b) { b.addEventListener('click', function () {
      var w = b.dataset.werkzeug; if (w === 'unterstreichen') return;
      werkzeug(w, b);
      // „Ausgabe“ öffnet einen Dialog und ist damit fertig; „Markieren“ und „Ausfüllen“ bleiben zum Weiterarbeiten offen
      if (id === 'ausgabe' && w !== 'mehr') unterZu(); else unterMalen();
    }); });
    if (id === 'markieren') {
      unter.querySelectorAll('[data-farbe]').forEach(function (b) { b.onclick = function () { marker.farbe(b.dataset.farbe); marker.unterstreichen(false); if (marker.aktiv !== 'markieren') markModus('markieren'); unterMalen(); }; });
      unter.querySelector('[data-unterstreichen]').onclick = function () { marker.unterstreichen(!marker.unterstreichen()); if (marker.aktiv !== 'markieren') markModus('markieren'); unterMalen(); };
    }
    unterMalen(); felderZeigen(); leisteLage(); if (drin()) unter.querySelector('[data-unter-zurueck]').focus({ preventScroll: true }); // erst den Editor ausblenden, dann die Lage rechnen – sonst rutschte die Leiste nach
  }
  function unterMalen() {
    if (!unter) return;
    unter.querySelectorAll('[data-farbe]').forEach(function (b) { b.setAttribute('aria-pressed', String(!!marker && marker.aktiv === 'markieren' && !marker.unterstreichen() && b.dataset.farbe === marker.farbe())); });
    var u = unter.querySelector('[data-unterstreichen]'); if (u) u.setAttribute('aria-pressed', String(!!marker && marker.aktiv === 'markieren' && marker.unterstreichen()));
    if (offeneGruppe === 'ausfuellen') { var g = gewaehlt(), s = S(); unter.querySelectorAll('[data-werkzeug]').forEach(function (b) { if (b.dataset.werkzeug !== 'erkennen') b.setAttribute('aria-pressed', String(b.dataset.werkzeug === (g ? g.id : s && s.modus === 'bearbeiten' ? 'bearbeiten' : ''))); }); }
    ['radieren', 'kopieren', 'notiz'].forEach(function (w) { var r = unter.querySelector('[data-werkzeug="' + w + '"]'); if (r) r.setAttribute('aria-pressed', String(!!marker && marker.aktiv === w)); });
    var fz = unter.querySelector('[data-werkzeug="filter"]'); if (fz) fz.setAttribute('aria-pressed', String(!!$('wppFilter')));
  }
  /* Am Handy steht sie in der Leiste (nichts zu rechnen), am Tablet als Spalte auf der Dokumentseite, unten angedockt als Reihe darüber. Tafel des Scanners: wie bisher. */
  var unterHoch = 0; // die Höhe, mit der die Lage zuletzt gerechnet wurde
  function unterLage() { if (gast) unterLageRechnen(); else { werkzeugLage(); weiter(); } if (unter) unterHoch = unter.offsetHeight; }
  /* Weicher Rand dort, wo es in den Werkzeugen weitergeht (HS-WPP: „Unt…“ sah abgeschnitten aus) */
  function weiter() {
    if (!unter || gast) return; var q = unter.classList.contains('reihe'), da = q ? unter.scrollWidth - unter.clientWidth - Math.abs(unter.scrollLeft) : unter.scrollHeight - unter.clientHeight - unter.scrollTop;
    unter.dataset.weiter = da > 4 && !alt('ohneWeicherRand') ? q ? 'quer' : 'hoch' : '';
  }
  function werkzeugLage() {
    if (!unter || !leiste) return; unterPlatz(0); if (unter.hidden || drin()) return;
    var L = leiste.getBoundingClientRect(), unten = leiste.classList.contains('unten'), st = unter.style; st.maxHeight = st.maxWidth = '';
    if (unten) {
      var fr = wirtFlaeche().getBoundingClientRect(), voll = !alt('unterVerdeckt'); st.maxWidth = Math.round(fr.width - 8) + 'px'; var uw = unter.offsetWidth, uh = unter.offsetHeight;
      st.left = Math.round(clamp(L.left + L.width / 2 - uw / 2, fr.left + 4, Math.max(fr.left + 4, fr.right - uw - 4))) + 'px'; st.top = Math.round(L.top - uh - 4) + 'px'; unterPlatz(voll ? uh + 4 : 0); return;
    }
    st.left = Math.round(posJetzt().seite === 'l' ? L.right + 4 : L.left - unter.offsetWidth - 4) + 'px';
    var h = unter.offsetHeight, o = leiste.classList.contains('zieht') ? L.top : Math.max(raum.oben, Math.min(L.top, raum.unten - h));
    st.top = Math.round(o) + 'px'; st.maxHeight = Math.max(76, Math.round((leiste.classList.contains('zieht') ? innerHeight : raum.unten) - o)) + 'px';
  }
  function unterLageRechnen() {
    if (!unter || !leiste) return;
    var gb = leiste.querySelector('[data-gruppe="' + offeneGruppe + '"]'); if (!gb) return;
    var L = leiste.getBoundingClientRect(), r = gb.getBoundingClientRect(), p = posJetzt(), uw = unter.offsetWidth, uh = unter.offsetHeight;
    // höchstens ~26 rem breit (bricht in zwei Reihen um) – sie soll möglichst wenig vom Dokument verdecken
    unter.style.maxWidth = Math.max(120, Math.min(26 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16), (leiste.classList.contains('unten') ? innerWidth - 4 : p.seite === 'l' ? innerWidth - L.right : L.left) - 12)) + 'px'; uw = unter.offsetWidth; uh = unter.offsetHeight;
    var unten = leiste.classList.contains('unten'), fl = wirtFlaeche(), fr = fl.getBoundingClientRect();
    unter.dataset.klasse = klasse() === 'schmal' ? 'schmal' : 'breit';
    if (!unten && unterUnten()) {
      /* Neben der Leiste läge sie auf den ersten Zeilen, die man dann nicht markieren kann.
         Darum an den unteren Rand (über Container, „Feld setzen“ und Tastatur), und das Dokument endet darüber. */
      var vv = window.visualViewport, boden = vv ? vv.offsetTop + vv.height : innerHeight;
      // Handy-Tasten: --sicher-unten (native.css) als Pixel über scroll-padding gelesen; bei offener Tastatur zählt nur der höhere Rand
      var frei = boden; boden = Math.min(boden, innerHeight - (parseFloat(getComputedStyle(unter).scrollPaddingBottom) || 0)); frei -= boden;
      unter.style.maxWidth = Math.round(fr.width - 8) + 'px'; uw = unter.offsetWidth; uh = unter.offsetHeight;
      unter.style.left = Math.round(fr.left + (fr.width - uw) / 2) + 'px'; unter.style.top = Math.round(boden - uh - 4) + 'px';
      unterPlatz(uh + 8 + Math.round(frei)); return;
    }
    if (unten) {
      var rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, x0 = fr.left, x1 = fr.right;
      unter.style.maxWidth = Math.round(Math.min(48 * rem, x1 - x0 - 8)) + 'px'; uw = unter.offsetWidth; uh = unter.offsetHeight;
      unter.style.left = clamp(r.left + r.width / 2 - uw / 2, x0 + 4, Math.max(x0 + 4, x1 - uw - 4)) + 'px'; unter.style.top = (L.top - uh - 6) + 'px';
      unterPlatz(uh + 6); return;
    }
    unterPlatz(0); uw = unter.offsetWidth; uh = unter.offsetHeight;
    unter.style.top = clamp(r.top + r.height / 2 - uh / 2, 4, innerHeight - uh - 4) + 'px';
    unter.style.left = (p.seite === 'l' ? L.right + 6 : L.left - uw - 6) + 'px';
    gastSeite(p.seite === 'l' ? 'l' : 'r', uw + 6);   // die Fläche des Gasts rückt zur Seite: das Bild bleibt ganz zu sehen
  }
  // Tafel des Scanners im schmalen Fenster: unter dem Bild
  function unterUnten() { if (innerHeight <= 460) return false; // niedriges Fenster: die Tafel steht neben dem Bild, nicht darunter
    return kopfKlasse() === 'schmal'; }
  function unterPlatz(h) { gastSeite('', 0); var ed = wirt(); if (ed) ed.style.setProperty('--wpp-unter-u', h + 'px');
    // Hinweise („Markierung entfernt · Rückgängig“) stehen über der unten angedockten Leiste und ihren Werkzeugen, nicht auf den Knöpfen
    var t = $('toast'), reihe = unter && !unter.hidden && (gast ? h : !drin() && leiste.classList.contains('unten')), oben = reihe ? unter.getBoundingClientRect().top : !gast && leiste && !leiste.hidden && leiste.classList.contains('unten') ? leiste.getBoundingClientRect().top : null;
    if (t) t.style.bottom = oben != null && !alt('hinweisAufLeiste') ? Math.round(innerHeight - oben + 8) + 'px' : ''; }
  var menue = null;
  function menueZu() { if (menue) { menue.remove(); menue = null; var m = document.querySelector('#wppUnter [data-werkzeug="mehr"]'); if (m) m.setAttribute('aria-expanded', 'false'); } }
  function mehrMenue(b) {
    if (menue) { menueZu(); return; }
    var liste = MEHR.concat([{ id: 'zusammen', d: P.zusammen, c: '#7c3aed' }]);
    menue = document.createElement('div'); menue.id = 'wppLeisteMehr'; menue.className = 'wpp-leiste-mehr'; menue.setAttribute('role', 'menu');
    menue.dataset.keinUe = ''; menue.dir = spr() === 3 ? 'rtl' : 'ltr';
    menue.innerHTML = liste.map(function (w) { var be = beschr(w.id); return '<button type="button" role="menuitem" data-werkzeug="' + w.id + '"' + (be ? ' title="' + esc(be) + '" aria-description="' + esc(be) + '"' : '') + '>' + svg(w.d, w.c, 18) + '<span>' + esc(wort(w.id)) + '</span></button>'; }).join('');
    document.body.appendChild(menue); b.setAttribute('aria-expanded', 'true');
    var r = b.getBoundingClientRect(), mw = menue.offsetWidth, mh = menue.offsetHeight;
    var links = posJetzt().seite === 'l' ? r.right + 6 : r.left - mw - 6; if (leiste.classList.contains('unten')) links = r.left;
    menue.style.left = clamp(links, 4, innerWidth - mw - 4) + 'px'; menue.style.top = clamp(leiste.classList.contains('unten') ? r.top - mh - 6 : r.top, 4, innerHeight - mh - 4) + 'px';
    menue.querySelectorAll('[data-werkzeug]').forEach(function (x) { x.addEventListener('click', function () { var id = x.dataset.werkzeug; menueZu(); werkzeug(id, x); }); });
  }
  document.addEventListener('pointerdown', function (e) { if (menue && !e.target.closest('#wppLeisteMehr, [data-werkzeug="mehr"]')) menueZu(); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { menueZu(); unterZu(); if (marker && marker.aktiv) markModus(null); werkzeugeZeigen(); } });

  /* ---------- Markieren / Radieren ---------- */
  var marker = null, farbKasten = null;
  /* id = Dokument (ohne: das offene). Ist dessen PDF gerade ersetzt oder zu, kommt der Text aus der gespeicherten Datei – ein Strich darf daran nicht scheitern. */
  function stueckeVon(i, id) {
    var DB = window.WFP.DB, k = id || S().doc.id;
    var ausDatei = async function () { var b = await DB.getFile(k); if (!b) throw new Error('Datei fehlt'); var p = await window.pdfjsLib.getDocument({ data: b.slice(0) }).promise; try { return await seitenStuecke(p, i); } finally { try { p.destroy(); } catch (_) {} } };
    var ausPdf = function () { var s = S(), pdf = s && s.doc && s.doc.id === k ? s.pdf : null; return pdf ? seitenStuecke(pdf, i).then(function (st) { var t = S(); if (t.doc && t.doc.id === k && t.pdf !== pdf && !st.length) return ausDatei(); return st; }, ausDatei) : ausDatei(); };
    return DB.get('texte', k).then(function (rec) {
      var da = rec && Array.isArray(rec.seiten) && rec.seiten[i] && rec.seiten[i].length ? rec.seiten[i] : null;
      // Der Kern hebt zu PDF-Text keinen Winkel auf (z. B. ein in Pro erkannter, schiefer Scan aus einem anderen Gerät): dann aus der Textschicht
      if (da && (da.some(function (it) { return it[5]; }) || (rec.ocr && (rec.ocr.erkannt || []).indexOf(i) >= 0))) return da;
      if (da) return ausPdf().then(function (st) { return st.some(function (it) { return it[5]; }) ? st : da; }, function () { return da; });
      // sonst die Textschicht der PDF – dieselbe Rechnung wie seitenText im Kern
      return ausPdf();
    });
  }
  /* Notstand der Markierungen (pro-markieren.js, Fassung 7): angenommene, noch nicht gespeicherte Schritte in einer kleinen Browser-Datenbank, je
     Ablage und Sitzung, bis der Schritt in der Datei steht. Mit Tresor verschlüsselt (Text der Markierung, Notizen: derselbe Schlüssel wie im Zwischenplatz,
     vault-zwischen.js), ohne Tresor wie alles andere im App-Speicher. Nicht mehr zu entschlüsselnde Schritte werden genannt und gehen erst mit „Verwerfen“.
     Eine zweite, noch laufende Sitzung (zweites Fenster) behält ihre eigenen: sie hält eine Sperre (navigator.locks). */
  var stricheNotstand = (function () {
    if (!window.indexedDB) return null;
    // Name einstellbar (window.WPPSpeicherNamen.striche vor dem Laden): Apps am selben Ursprung (github.io) teilen sich sonst diese Datenbank
    var NAME = (window.WPPSpeicherNamen || {}).striche || 'WPPStricheNotstand1', sitzung = Date.now().toString(36) + Math.random().toString(36).slice(2), auf = null, L = navigator.locks;
    // Solange die Ablage zu ist oder neu verbunden wird, meldet sie keine Kennung: dann gilt die zuletzt offene, sonst fände das Nachtragen nichts
    var zuletzt = '', zu = function () { var v = window.WFPNativeVault; return !!v && (v.gate.blocked || v.gate.fault); };
    var ablage = function () { if (zu()) return zuletzt; var v = window.WFPNativeVault, a = v && v.aktiv && v.aktiv(); return (zuletzt = a ? a.id : ''); };
    var oeffnen = function () { return auf || (auf = new Promise(function (ja, nein) { var r = indexedDB.open(NAME, 1); r.onupgradeneeded = function () { r.result.createObjectStore('schritte', { keyPath: 'nr', autoIncrement: true }); };
      r.onsuccess = function () { var db = r.result; db.onversionchange = db.onclose = function () { try { db.close(); } catch (_) {} auf = null; }; ja(db); }; r.onerror = function () { auf = null; nein(r.error); }; })); };
    var tx = async function (art, tun) { var db = await oeffnen(); return new Promise(function (ja, nein) { var t = db.transaction('schritte', art), aus; tun(t.objectStore('schritte'), function (w) { aus = w; }); t.oncomplete = function () { ja(aus); }; t.onerror = t.onabort = function () { nein(t.error); }; }); };
    var siegel = function () { var v = window.WFPNativeVault; return v && v.siegel ? v.siegel() : null; };
    /* Tresor zu (gesperrt, Entsperren gescheitert): nie lesbar ablegen. Der Schritt bleibt im Speicher (negative Nummer), die Person erfährt es, und
       sobald DIESELBE Ablage wieder offen ist, wird er versiegelt nachgelegt (Abnahme 22.12.2026, Fund 3) */
    var speicher = new Map(), echt = new Map(), vnr = 0, wache = false;
    // Schritte dieser Sitzung im Speicher (für ersetzen) und je Eintrag eine Reihenfolge: der spätere Entwurf gilt
    var inhalt = new Map(), reihe = new Map(), wartet = new Map();
    // Eintrag mit neuem Inhalt; versiegelt bleibt nichts Lesbares von einem älteren, offenen (1.0.32) stehen
    var versiegelt = function (da, x, e) { if (!x.geheim) return Object.assign(da, { op: e.op }); var n = { nr: da.nr, ablage: da.ablage, sitzung: da.sitzung, k: da.k, geheim: x.geheim }; if (da.geheimDruck) n.geheimDruck = da.geheimDruck; return n; };
    var sagen = function () { var v = window.WFPNativeVault; if (v && v.nurImSpeicher) v.nurImSpeicher(speicher.size + wartet.size); };
    var istZu = function () { var g = siegel(); return !!g && !!g.zu; };
    /* Von 1.0.32 lesbar abgelegt: Schritt und Abdruck der Seiten zusammen versiegelt, in EINEM Schreibvorgang. Nacheinander fehlte nach einem Absturz
       dazwischen der Abdruck und damit der Schutz „Seiten wurden inzwischen geändert“ (Nachprüfung 22.12.2026, A) */
    async function offenVersiegeln(e) {
      try { await sicher(e.druck ? { k: e.k, op: e.op, wo: e.wo, seiten: e.seiten, druck: e.druck } : { k: e.k, op: e.op, wo: e.wo, seiten: e.seiten }, function (x) { return tx('readwrite', function (s) { var r = s.get(e.nr); r.onsuccess = function () { if (r.result) s.put(versiegelt(r.result, x, e)); }; }); }); } catch (x) { console.warn('Notstand der Markierungen', x); }
    }
    async function nachlegen(api) {
      if (wache) return; wache = true;
      try { while (speicher.size || wartet.size) {
        await new Promise(function (r) { setTimeout(r, 300); }); if (istZu()) continue;
        for (var paar of Array.from(speicher)) { var n = paar[0], e = paar[1]; if (e.ablage !== ablage() || istZu() || !speicher.has(n)) continue;
          try { var war = e.schritt, r = await api.merken(war); if (r < 0) continue; if (!speicher.has(n)) { await api.weg([r]); continue; } echt.set(n, r); speicher.delete(n); if (e.schritt !== war) await api.ersetzen(r, { op: e.schritt.op }); if (e.druck) await api.druck(r, e.druck); sagen(); } catch (x) { console.warn('Notstand der Markierungen', x); } }
        for (var p2 of Array.from(wartet)) { var w = p2[1]; if (w.ablage !== ablage() || istZu() || wartet.get(p2[0]) !== w) continue;
          wartet.delete(p2[0]); try { if (w.op) await api.ersetzen(p2[0], { op: w.op }); if (w.druck) await api.druck(p2[0], w.druck); } catch (x) { if (!wartet.has(p2[0])) wartet.set(p2[0], w); console.warn('Notstand der Markierungen', x); } sagen(); }
      } } finally { wache = false; }
    }
    // Ablage zu, der Eintrag liegt aber schon versiegelt da: das Neue wartet hier und zählt im Hinweis mit (Nachprüfung 22.12.2026, B)
    function warten(api, nr, neu) { wartet.set(nr, Object.assign({}, wartet.get(nr), neu, { ablage: ablage() })); sagen(); void nachlegen(api); return Promise.resolve(); }
    var sicher = function (wert, ablegen) { var g = siegel(); if (g && g.zu) return Promise.reject(new Error('VAULT_LOCKED')); return g ? g.merken(wert, function (geheim) { return ablegen({ geheim: geheim }); }) : ablegen(wert); };
    if (L) L.request('wpp-striche-' + sitzung, function () { return new Promise(function () {}); }).catch(function () {});
    return {
      merken: function (e) { if (istZu()) { var n = -(++vnr); speicher.set(n, { schritt: e, ablage: ablage() }); sagen(); void nachlegen(this); return Promise.resolve(n); } return sicher(e, function (x) { return tx('readwrite', function (s, aus) { var r = s.add(Object.assign({ ablage: ablage(), sitzung: sitzung, k: e.k }, x)); r.onsuccess = function () { inhalt.set(r.result, e); aus(r.result); }; }); }); },
      /* Nur op eines vorhandenen Eintrags neu (Notiz beim Tippen, pro-markieren.js Fassung 8): ganz neu versiegelt; ist er schon weg, bleibt er weg.
         Ist die Ablage zu, wartet der neue Stand im Speicher und wird nach dem Öffnen versiegelt nachgelegt – nie Klartext */
      ersetzen: function (nr, neu) {
        if (speicher.has(nr)) { var h = speicher.get(nr); h.schritt = Object.assign({}, h.schritt, { op: neu.op }); return Promise.resolve(); }
        nr = echt.get(nr) || nr; var e = inhalt.get(nr); if (!e) return Promise.resolve(); e = Object.assign({}, e, { op: neu.op }); inhalt.set(nr, e);
        var api = this; if (istZu()) return warten(api, nr, { op: e.op });
        var p = (reihe.get(nr) || Promise.resolve()).then(function () { if (inhalt.get(nr) !== e) return; if (istZu()) return warten(api, nr, { op: e.op }); return sicher(e, function (x) { return tx('readwrite', function (s) { var r = s.get(nr); r.onsuccess = function () { if (r.result) s.put(versiegelt(r.result, x, e)); }; }); }); });
        reihe.set(nr, p.catch(function () {})); return p;
      },
      druck: function (nr, d) { if (speicher.has(nr)) { speicher.get(nr).druck = d; return Promise.resolve(); } nr = echt.get(nr) || nr; if (nr < 0) return Promise.resolve(); if (istZu()) return inhalt.has(nr) ? warten(this, nr, { druck: d }) : Promise.resolve(); return sicher({ druck: d }, function (x) { return tx('readwrite', function (s) { var r = s.get(nr); r.onsuccess = function () { if (r.result) s.put(Object.assign(r.result, x.geheim ? { geheimDruck: x.geheim } : x)); }; }); }); },
      zahl: async function () { var hier = ablage(); return (await tx('readonly', function (s, aus) { var r = s.getAll(); r.onsuccess = function () { aus(r.result); }; })).filter(function (e) { return e.ablage === hier && e.geheim; }).length; },
      /* Alles, was zu dieser Ablage noch vorgemerkt ist, auch lesbar Abgelegtes: solange zieht sie nicht um (native-vault.js) */
      wartend: async function () { var hier = ablage(); return (await tx('readonly', function (s, aus) { var r = s.getAll(); r.onsuccess = function () { aus(r.result); }; })).filter(function (e) { return e.ablage === hier; }).length; },
      weg: function (nr) { var weniger = nr.filter(function (n) { return speicher.delete(n); }).length; nr = nr.map(function (n) { return echt.get(n) || n; }); weniger += nr.filter(function (n) { return wartet.delete(n); }).length; if (weniger) sagen(); nr = nr.filter(function (n) { return n > 0; }); nr.forEach(function (n) { inhalt.delete(n); reihe.delete(n); }); return tx('readwrite', function (s) { nr.forEach(function (n) { s.delete(n); }); }); },
      // Dokument gelöscht: seine Schritte gleich mit
      wegVon: function (k) { speicher.forEach(function (e, n) { if (e.schritt.k === k) speicher.delete(n); }); inhalt.forEach(function (e, n) { if (e.k === k) { inhalt.delete(n); reihe.delete(n); wartet.delete(n); } }); sagen(); return tx('readwrite', function (s) { s.openCursor().onsuccess = function (e) { var c = e.target.result; if (!c) return; if (c.value.k === k) c.delete(); c.continue(); }; }); },
      lesen: async function () {
        var l = await tx('readonly', function (s, aus) { var r = s.getAll(); r.onsuccess = function () { aus(r.result); }; }), da = new Set();
        if (L && L.query) (await L.query()).held.forEach(function (x) { da.add(x.name); });
        while (zu()) await new Promise(function (r) { setTimeout(r, 200); }); var hier = ablage();
        l = l.filter(function (e) { return e.ablage === hier && e.sitzung !== sitzung && !da.has('wpp-striche-' + e.sitzung); });
        var g = siegel(), aus = []; this.unlesbar = [];
        for (var e of l) {
          if (!e.geheim) { aus.push(e); if (g) await offenVersiegeln(e); continue; }   // von 1.0.32: lesbar abgelegt, ab jetzt versiegelt
          try { aus.push(Object.assign({ nr: e.nr }, await g.auf(e.geheim), e.geheimDruck ? await g.auf(e.geheimDruck) : null)); } catch (x) { if (schluesselSpaeter(x)) throw x; console.warn('Markierung nicht mehr lesbar', x); this.unlesbar.push({ nr: e.nr, k: e.k, seiten: [], grund: 'Der Schlüssel dafür ist nicht mehr da.', passt: false, unlesbar: true }); }
        }
        aus.forEach(function (e) { inhalt.set(e.nr, { k: e.k, op: e.op, wo: e.wo, seiten: e.seiten, druck: e.druck }); });
        return aus;
      }
    };
  })();
  // Das Gerät gibt den Schlüssel gerade nicht heraus: nichts gilt als verloren, das Nachtragen wartet
  function schluesselSpaeter(x) { return String(x && (x.code || x.message) || x).indexOf('VAULT_ZWISCHEN_SPAETER') >= 0; }
  function stricheMitLoeschen() {
    var DB = window.WFP && window.WFP.DB; if (DB && DB.del && window.WPPOcr && window.WPPOcr.loeschenMit) window.WPPOcr.loeschenMit(DB); if (!DB || !DB.del || DB.del.__wppStriche || !stricheNotstand) return;
    var del = DB.del; DB.del = async function (fach, id) { var r = await del.apply(DB, arguments); if (fach === 'docs' && id) await stricheNotstand.wegVon(id).catch(function (e) { console.warn('Notstand der Markierungen', e); }); return r; };
    for (var x in del) DB.del[x] = del[x]; DB.del.__wppStriche = true;
  }
  /* Nach dem Start, sobald die Ablage offen ist: was beim letzten Mal nicht mehr gespeichert wurde */
  async function stricheNachtragen() {
    if (!marker || !marker.nachtragen) return;
    // Erst wenn alle Skripte liefen: native-vault.js kommt nach diesem. Sonst fragte es manchmal noch die Browser-Datenbank, fand „keine Ablage“ und trug nichts nach
    if (document.readyState !== 'complete') await new Promise(function (r) { window.addEventListener('load', r, { once: true }); });
    // Eine gesperrte oder nicht erreichbare Ablage weist das Lesen ab oder lässt es warten: erst wenn sie offen ist, stimmt auch ihre Kennung (ohne eigene Ablage: leer)
    for (;;) { try { await window.WFP.DB.get('docs', 'bereit'); var v = window.WFPNativeVault; if (!v || (!v.gate.blocked && !v.gate.fault)) break; } catch (_) {} await new Promise(function (r) { setTimeout(r, 1500); }); }
    // pdf-lib kommt nach dem Start: ohne sie schlug das Nachtragen fehl und der Strich war weg (Befund Probe V4)
    while (!window.PDFLib || !window.pdfjsLib) await new Promise(function (r) { setTimeout(r, 200); });
    stricheMitLoeschen();
    for (;;) try { var r = await marker.nachtragen(); r.abgelehnt = r.abgelehnt.concat(stricheNotstand && stricheNotstand.unlesbar || []); return nachgetragen(r); }
      catch (e) { console.warn('Markierungen nachtragen', e); if (!schluesselSpaeter(e)) return; await new Promise(function (x) { setTimeout(x, 5000); }); }
  }
  function nachgetragen(r) { if (r.eingetragen) meldung('Noch nicht gespeicherte Markierungen wurden nachgetragen.'); if (r.abgelehnt.length) return gebliebenZeigen(r.abgelehnt); }
  /* Eine Markierung geht nie still verloren (HS-WPP, 22.12.2026): was sich nicht speichern ließ, bleibt vorgemerkt; hier steht, in welchem Dokument und
     auf welcher Seite. Weg ist es erst nach „Verwerfen“; „Später“ schließt nur, beim nächsten Start kommt es wieder. */
  var geblieben = new Map();
  async function gebliebenZeigen(liste) {
    liste.forEach(function (x) { geblieben.set(x.nr, x); });
    var zeilen = new Map(); for (var x of Array.from(geblieben.values())) {
      var d = await window.WFP.DB.get('docs', x.k).catch(function () { return null; }), z = '„' + (d && d.name || '?') + '“' + (x.seiten.length ? ' · ' + T('Seite') + ' ' + x.seiten.map(function (i) { return i + 1; }).filter(function (n, i, l) { return l.indexOf(n) === i; }).join(', ') : '');
      zeilen.set(z + x.grund, [z, x.grund, (zeilen.get(z + x.grund) || [0, 0, 0])[2] + 1]);
    }
    var f = $('wppGeblieben'); if (f) f.remove(); if (!geblieben.size) return;
    f = document.createElement('div'); f.id = 'wppGeblieben'; f.className = 'wpp-geblieben'; f.setAttribute('role', 'alertdialog'); f.setAttribute('aria-label', T('Nicht gespeicherte Markierungen')); f.dataset.keinUe = '';
    f.innerHTML = '<b>' + esc(T('Nicht gespeicherte Markierungen')) + '</b><ul>' + Array.from(zeilen.values()).map(function (z) { return '<li><strong>' + esc(z[0]) + (z[2] > 1 ? ' (' + z[2] + ')' : '') + '</strong><span>' + esc(T(z[1])) + '</span></li>'; }).join('') + '</ul><p>' + esc(T('Sie bleiben vorgemerkt, bis du sie verwirfst.')) + '</p>' +
      '<div><button type="button" class="wpp-pille28 wpp-rand" data-gb-nochmal>' + esc(T('Noch einmal versuchen')) + '</button><button type="button" class="wpp-pille28 wpp-rand" data-gb-weg>' + esc(T('Verwerfen')) + '</button><button type="button" class="wpp-pille28 wpp-rand" data-gb-spaeter>' + esc(T('Später')) + '</button></div>';
    document.body.appendChild(f);
    // Was sich nicht mehr entschlüsseln lässt, kann man nur verwerfen; beim nochmaligen Versuch bleibt es stehen
    var unlesbar = Array.from(geblieben.values()).filter(function (x) { return x.unlesbar; }); if (unlesbar.length === geblieben.size) f.querySelector('[data-gb-nochmal]').style.display = 'none';
    var nr = function () { var l = Array.from(geblieben.keys()); geblieben.clear(); f.remove(); return l; };
    f.querySelector('[data-gb-nochmal]').onclick = function () { marker.nochmal(nr()).then(function (r) { r.abgelehnt = r.abgelehnt.concat(unlesbar); return nachgetragen(r); }).catch(function (e) { console.warn('Markierungen nachtragen', e); }); };
    f.querySelector('[data-gb-weg]').onclick = function () { marker.verwerfen(nr()).catch(function (e) { console.warn('Markierungen verwerfen', e); }); };
    f.querySelector('[data-gb-spaeter]').onclick = function () { f.remove(); };
  }
  // Vor dem Sperren oder Wechseln der Ablage (native-vault.js) und im Hintergrund: erst die Striche und den offenen Notiztext
  window.WPPStricheSichern = function () { return marker && marker.sichern ? marker.sichern() : Promise.resolve(); };
  window.WPPStricheNotstand = stricheNotstand;   // für die Proben (test-tresor-schneller Z)
  window.WPPStricheWarten = function () { return stricheNotstand ? stricheNotstand.wartend() : Promise.resolve(0); };
  window.WPPStricheOffen = function () { return stricheNotstand ? stricheNotstand.zahl() : Promise.resolve(0); };
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') window.WPPStricheSichern().catch(function () {}); });
  window.addEventListener('pagehide', function () { window.WPPStricheSichern().catch(function () {}); });
  function seitenStuecke(pdf, i) {
    return pdf.getPage(i + 1).then(function (p) {
      var vp = p.getViewport({ scale: 1 }); return p.getTextContent().then(function (tc) {
        var r2 = function (v) { return Math.round(v * 100) / 100; };
        return tc.items.filter(function (t) { return t.str && t.str.trim(); }).map(function (t) {
          var tr = window.pdfjsLib.Util.transform(vp.transform, t.transform), fh = Math.hypot(tr[2], tr[3]) || Math.abs(t.height) || 8;
          var it = [t.str, r2(tr[4] / vp.width * 100), r2((tr[5] - fh) / vp.height * 100), r2(Math.max(0.3, t.width * vp.scale / vp.width * 100)), r2(fh * 1.2 / vp.height * 100)];
          var a = Math.atan2(tr[1], tr[0]), b = t.width * vp.scale, c = Math.cos(a), s = Math.sin(a), auf = function (u, v) { return [r2((tr[4] + u * c - v * s) / vp.width * 100), r2((tr[5] + u * s + v * c) / vp.height * 100)]; };
          if (Math.abs(a) > 0.0008 && Math.abs(a) < 0.7) it.push(auf(0, -fh).concat(auf(b, -fh), auf(b, fh * 0.2), auf(0, fh * 0.2))); // schiefe Zeile: Ecken der Schrift
          return it;
        });
      });
    });
  }
  /* Suchtreffer auf schiefen Zeilen: der Kern zeichnet den achsenparallelen Kasten; liegt dort Schrift mit Ecken, folgt der Rahmen ihr. */
  var fundStuecke = { k: null, seiten: new Map() };
  function fundRichten(el) {
    var s = S(), se = el.closest('.seite'), m = s && s.doc && (s.funde || []).find(function (x) { return x.id === el.dataset.fund; }), M = window.WFPMarkieren;
    if (!m || !se || m.art === 'feld' || !M || alt('fundGerade')) return;
    var schluessel = s.doc.id + ':' + (s.bytes && s.bytes.length); if (fundStuecke.k !== schluessel) fundStuecke = { k: schluessel, seiten: new Map() };
    if (!fundStuecke.seiten.has(m.page)) fundStuecke.seiten.set(m.page, stueckeVon(m.page).catch(function () { return []; }));
    fundStuecke.seiten.get(m.page).then(function (st) {
      if (!el.isConnected || !st.some(function (it) { return it[5]; })) return;
      var in1 = function (a, b) { return a.x >= b.x - 0.03 && a.y >= b.y - 0.03 && a.x + a.w <= b.x + b.w + 0.03 && a.y + a.h <= b.y + b.h + 0.03; }, k = function (it) { return { x: it[1], y: it[2], w: it[3], h: it[4] }; };
      var da = st.filter(function (it) { return it[5] && in1(k(it), m); }); if (!da.length) return;
      var info = s.doc.pages[m.page], v = info.h / info.w, akt = el.classList.contains('akt'); el.style.cssText += ';' + M.lageCss(M.umschliessen(M.woerter(da), v), v, 0.4, 0.3); el.classList.toggle('akt', akt);
    });
  }
  function fundeBeobachten() { new MutationObserver(function (l) { l.forEach(function (x) { x.addedNodes.forEach(function (n) { if (n.nodeType !== 1) return; if (n.classList.contains('fund')) fundRichten(n); else n.querySelectorAll && n.querySelectorAll('.fund').forEach(fundRichten); }); }); }).observe($('seiten'), { childList: true, subtree: true }); }
  /* Neue Bytes dauerhaft ablegen: Datei ersetzen (der Speicher wirft dabei den Seitentext weg – gleich wieder einsetzen, wie
     native-ocr.js), S.bytes und die offene PDF nachziehen, Seiten an derselben Stelle neu zeichnen. */
  function gleicheBytes(a, b) {
    if (a === b) return true; if (!a || !b) return false; a = new Uint8Array(a.buffer || a, a.byteOffset || 0, a.byteLength); b = new Uint8Array(b.buffer || b, b.byteOffset || 0, b.byteLength);
    if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true;
  }
  /* Kritisch (Abnahme HS-WPP/B3, 21.12.2026): das Ablegen dauert, und in der Zeit kann das Dokument wechseln. Darum steht `d` am Anfang fest;
     geschrieben wird nur unter d.id, und S.bytes/S.pdf ändern sich nur, solange genau dieses Dokument offen ist (nach JEDEM await geprüft).
     quelle = die Bytes, aus denen `bytes` entstanden: passen sie nicht zum offenen oder zum gespeicherten Stand, wird nichts abgelegt. */
  async function bytesAblegen(bytes, was, quelle, recNeu) { // recNeu: geänderter Seitentext (Fach „texte“), sonst bleibt der vorhandene
    var s = S(), d = s.doc, DB = window.WFP.DB, basis = quelle || s.bytes, offen = function () { return !!s.doc && (s.doc.id === d.id || alt('ablegenOhnePruefung')); };
    if (!d || basis !== s.bytes) throw new Error(GEWECHSELT);
    return window.WPPDateiFolge(d.id, async function () {
      // Der Prüfwert reicht, wenn er bekannt ist (Tresor); sonst die ganze Datei lesen und vergleichen
      if (!(DB.istStand && await DB.istStand(d.id, basis)) && !gleicheBytes(await DB.getFile(d.id), basis)) throw new Error(GEWECHSELT);
      var rec = null; try { rec = await DB.get('texte', d.id); } catch (_) {}
      await window.WPPDateiMitText(DB, d.id, bytes, recNeu ? Object.assign({}, rec || {}, { id: d.id, v: recNeu.v || 1, seiten: recNeu.seiten }) : rec);
      if (offen()) s.bytes = bytes;
      var wann = new Date().toISOString(); await window.WPPDocAendern(offen() ? s.doc.id : d.id, function (x) { x.updatedAt = wann; });
      if (!offen()) return;
      var neu = await window.pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
      if (!offen()) { try { neu.destroy(); } catch (_) {} return; }
      var altPdf = s.pdf; s.pdf = neu; try { altPdf && altPdf.destroy(); } catch (_) {}
      miniSchluessel = ''; await neuZeichnen(); minisBauen();
    });
  }
  /* Eine Notiz oder Markierung, die entfernt oder geändert wird, soll auch nicht in den aufgehobenen Fassungen weiterleben (HS-WPP, 22.12.2026).
     „‹id›~vorText“ (Original vor „Text ändern“) verliert dieselbe Anmerkung, „Rückgängig“ legt sie auch dort zurück. „‹id›~vorOcr“ gilt nach
     jeder Änderung ohnehin nicht mehr (Prüfsumme) und geht weg. Ein neuer Strich allein kostet hier nichts. Klappt es nicht: Fassung weg. */
  var kopieWeg = new Map();
  function kopienNachziehen(id, vorher, nachher, ops) {
    var weg = ops.some(function (x) { return !x || x.weg || x.alles || x.aendern; }), M = window.WFPMarkieren, DB = window.WFP.DB;
    if (!weg && !kopieWeg.has(id)) return Promise.resolve();
    return window.WPPDateiFolge(id, async function () {
      await window.WPPLuecken(id); var d = await DB.get('docs', id); if (!d) return;
      if (weg && d.wppOcr && d.wppOcr.vorOcr) { await DB.del('files', id + '~vorOcr'); await window.WPPDocAendern(id, function (x) { if (x.wppOcr) x.wppOcr = Object.assign({}, x.wppOcr, { vorOcr: false }); }); }
      var v = await DB.get('files', id + '~vorText'); if (!v || !v.bytes) return;
      try {
        var wert = function (m) { return JSON.stringify([m.seite, m.art, m.farbe, m.notiz || '', m.rahmen]); }, ohne = function (a, b) { var s = new Set(b.map(wert)); return a.filter(function (m) { return !s.has(wert(m)); }); };
        var b0 = new Uint8Array(v.bytes), a = await M.lesen(vorher, d.pages), b = await M.lesen(nachher, d.pages), fort = new Set(ohne(a, b).map(wert)), neu = ohne(b, a), merk = kopieWeg.get(id) || [];
        var ids = (await M.lesen(b0, d.pages)).filter(function (m) { return fort.has(wert(m)); }).map(function (m) { return m.id; }), by = b0;
        if (ids.length) { var r = await M.mehrereEntfernen(by, d.pages, ids); by = r.bytes; merk = merk.concat(r.entfernt); }
        var selbe = function (x) { return function (m) { return m.seite === x.seite && (m.id === x.id || JSON.stringify(m.rahmen) === JSON.stringify(x.rahmen)); }; };
        var rein = neu.filter(function (x) { return merk.some(selbe(x)); }); if (rein.length) { by = (await M.mehrereEinfuegen(by, d.pages, rein)).bytes; rein.forEach(function (x) { var i = merk.findIndex(selbe(x)); if (i >= 0) merk.splice(i, 1); }); }
        if (merk.length) kopieWeg.set(id, merk); else kopieWeg.delete(id);
        if (by !== b0) await DB.put('files', Object.assign({}, v, { bytes: by }));
      } catch (e) { console.error('Aufgehobene Fassung', e); await DB.del('files', id + '~vorText'); await window.WPPDocAendern(id, function (x) { delete x.wppText; }); }
    });
  }
  /* Stand des offenen Dokuments: Kennung, Datei (jede Änderung am PDF setzt neue Bytes) und Felder. `updatedAt` taugt nicht: Prüfung und
     Einordnen im Hintergrund schreiben es, ohne dass sich etwas geändert hat. */
  function standJetzt() { var s = S(), d = s && s.doc; return d ? { id: d.id, bytes: s.bytes, felder: JSON.stringify(d.fields || []) } : null; }
  function standPasst(st) { var j = standJetzt(); return !!st && !!j && j.id === st.id && j.bytes === st.bytes && j.felder === st.felder; }
  var GEWECHSELT = 'Das Dokument wurde inzwischen gewechselt oder geändert.';
  /* Meldungen über den Hinweis des Kerns (toast mit Aktion): so steht nie ein zweiter Hinweis darüber (Klaus über HS-WPP).
     „Rückgängig“ gilt nur für das Dokument UND den Stand, zu dem die Meldung gehört (Befund Abnahme 21.12.2026: es ordnete die Seiten
     des inzwischen geöffneten Dokuments um und warf dessen übrige Seiten weg). Gilt für alle Aufrufer, auch pro-markieren.js. */
  function meldung(text, rueck) {
    var k = K(); if (!k || !k.dlg || !k.dlg.toast) return;
    var st = rueck ? standJetzt() : null;
    k.dlg.toast(text, rueck ? { text: 'Rückgängig', tun: function () { if (!alt('rueckOhneStand') && !standPasst(st)) { meldung(GEWECHSELT); return; } rueck(); } } : undefined);
    var t = $('toast'), b = t && t.querySelector('button'); if (b && rueck) b.dataset.rueckgaengig = '';
  }
  /* Ein Hinweis mit „Rückgängig“ verschwindet beim Dokumentwechsel, beim Zurück und beim Schließen des Seitenrasters. */
  function rueckWeg() { var t = $('toast'), b = t && t.querySelector('[data-rueckgaengig]'); if (b && !alt('hinweisBleibt')) { t.classList.remove('an'); b.remove(); } }
  function markBinden() {
    if (marker || !window.WFPMarkieren) return;
    marker = window.WFPMarkieren.binden({ programm: PROGRAMM,
      seitenElemente: function () { return Array.from(document.querySelectorAll('#seiten > .seite')); },
      seitenInfo: function () { return S().doc.pages; },
      bytes: function () { return S().bytes; }, kennung: function () { var s = S(); return s && s.doc ? s.doc.id : null; },
      stuecke: stueckeVon, notstand: stricheNotstand, geblieben: gebliebenZeigen, speichern: bytesAblegen, abgelegt: kopienNachziehen, meldung: meldung, wahlGeaendert: function () { unterMalen(); },
      pdf: function () { return S().pdf; }, seitenWurzel: '#seiten', neuZeichnen: function () { return neuZeichnen(); },
      zuSeite: function (i, y) { zuSeite(i); var fl = $('edFlaeche'), el = document.querySelector('#seiten > .seite[data-i="' + i + '"]'); if (el && y != null) fl.scrollTop += el.offsetHeight * y / 100 - fl.clientHeight * 0.3; }
    });
  }
  function markModus(m) {
    markBinden(); if (!marker) return;
    marker.modus(m); werkzeugeZeigen();
    unterMalen();
    if (m === 'radieren') meldung('Markierung antippen – sie wird entfernt.');
  }
  /* Filter je Farbe (Klaus über HS-WPP): Haken = zeigen/ausblenden (nur Anzeige), Zähler, Springen ▲▼, Papierkorb je Farbe, „Alle löschen“ –
     Löschen mit Rückgängig. Gilt auch für Markierungen aus anderen Programmen. */
  var FILTER_WORT = { Unterstrichen: 'Unterstrichen', Notizen: 'Notizen' };
  function filterZeigen() {
    var f = $('wppFilter'); if (f) { f.remove(); unterMalen(); return; }
    if (!marker) return;
    f = document.createElement('div'); f.id = 'wppFilter'; f.className = 'wpp-filter'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-label', T('Markierungen filtern')); f.dataset.keinUe = '';
    document.body.appendChild(f);
    var malen = function () {
      var z = marker.zaehlen(), aus = marker.verborgen(), farbe = function (k) { var x = window.WFPMarkieren.FARBEN.find(function (q) { return q.name === k; }); return x ? x.css : k === 'Notizen' ? '#fff' : '#fff'; };
      f.innerHTML = '<div class="wpp-filter-kopf"><b>' + esc(T('Markierungen')) + '</b><button type="button" class="wpp-k22" data-filter-zu aria-label="' + esc(T('Schließen')) + '" title="' + esc(T('Schließen')) + '">×</button></div>' +
        marker.KATEGORIEN.map(function (k) {
          var muster = k === 'Unterstrichen' ? '<i class="wpp-f-muster wpp-f-unter"></i>' : k === 'Notizen' ? '<i class="wpp-f-muster wpp-f-notiz">' + window.WFPMarkieren.zettelSvg('#ffe066') + '</i>' : '<i class="wpp-f-muster" style="background:' + farbe(k) + '"></i>';
          return '<div class="wpp-filter-zeile" data-filter-kat="' + k + '"><label><input type="checkbox" data-filter-zeigen' + (aus.indexOf(k) < 0 ? ' checked' : '') + '>' + muster + '<span>' + esc(T(FILTER_WORT[k] || k)) + '</span><small data-filter-n>(' + z[k] + ')</small></label>' +
            '<button type="button" class="wpp-k28 wpp-rand" data-filter-hoch aria-label="' + esc(T(k + ': vorige')) + '" title="' + esc(T('Vorige')) + '"' + (z[k] ? '' : ' disabled') + '>▲</button><button type="button" class="wpp-k28 wpp-rand" data-filter-runter aria-label="' + esc(T(k + ': nächste')) + '" title="' + esc(T('Nächste')) + '"' + (z[k] ? '' : ' disabled') + '>▼</button>' +
            '<button type="button" class="wpp-k28 wpp-rand" data-filter-weg aria-label="' + esc(T('Alle ' + k + ' löschen')) + '" title="' + esc(T('Alle dieser Art löschen')) + '"' + (z[k] ? '' : ' disabled') + '>' + svg(P.weg, '#9a1b1b', 16) + '</button></div>';
        }).join('') + '<button type="button" class="wpp-pille28 wpp-rand wpp-filter-alle" data-filter-alle' + (marker.marken.length ? '' : ' disabled') + '>' + esc(T('Alle Markierungen löschen')) + '</button>';
      f.querySelector('[data-filter-zu]').onclick = function () { f.remove(); unterMalen(); };
      f.querySelectorAll('[data-filter-kat]').forEach(function (zeile) {
        var k = zeile.dataset.filterKat;
        zeile.querySelector('[data-filter-zeigen]').onchange = function () { marker.filter(k, this.checked); };
        zeile.querySelector('[data-filter-hoch]').onclick = function () { marker.springen(k, -1); };
        zeile.querySelector('[data-filter-runter]').onclick = function () { marker.springen(k, 1); };
        zeile.querySelector('[data-filter-weg]').onclick = function () { marker.farbeLoeschen(k).then(malen); };
      });
      f.querySelector('[data-filter-alle]').onclick = function () { marker.alleLoeschen().then(malen); };
      // auf der Dokumentseite neben Leiste und zweiter Spalte, unten angedockt darüber; schmaler, wenn dort weniger Platz ist
      var u = $('wppUnter'), L = leiste.getBoundingClientRect(), r = u && !u.hidden ? u.getBoundingClientRect() : L, li = Math.min(L.left, r.left), re = Math.max(L.right, r.right), un = leiste.classList.contains('unten'), l = posJetzt().seite === 'l';
      f.style.width = un ? '' : Math.min(f.offsetWidth || 304, (l ? innerWidth - re : li) - 10) + 'px';
      f.style.top = (un ? Math.max(4, Math.min(L.top, r.top) - f.offsetHeight - 6) : clamp(r.top, 4, Math.max(4, innerHeight - f.offsetHeight - 4))) + 'px';
      f.style.left = (un ? clamp(L.left, 4, innerWidth - f.offsetWidth - 4) : l ? re + 6 : Math.max(4, li - f.offsetWidth - 6)) + 'px';
    };
    malen(); f.malen = malen; unterMalen();
  }

  /* ---------- Seiten drehen, löschen, umsortieren (Originalseiten, pdf-lib) ---------- */
  // Ecken der Schrift mitdrehen (um 180°: oben links wird unten rechts); quer liegende Schrift braucht sie nicht
  function eckenGedreht(f, grad) { return grad % 360 ? [4, 5, 6, 7, 0, 1, 2, 3].map(function (k) { return Math.round((100 - f[k]) * 100) / 100; }) : f; }
  function gedreht(r, grad) { // wie gedreht() im PDF-Leser der Familienakte, Rahmen in %
    var d = ((grad % 360) + 360) % 360;
    if (d === 90) return { x: 100 - r.y - r.h, y: r.x, w: r.h, h: r.w };
    if (d === 180) return { x: 100 - r.x - r.w, y: 100 - r.y - r.h, w: r.w, h: r.h };
    if (d === 270) return { x: r.y, y: 100 - r.x - r.w, w: r.h, h: r.w };
    return { x: r.x, y: r.y, w: r.w, h: r.h };
  }
  /* Verlangt IMMER die Kennung des Dokuments, zu dem der Plan gehört; passt sie nicht zum offenen, passiert nichts. Nie zwei Läufe zugleich
     (der zweite Plan zählte noch die alten Seiten). */
  var seitenArbeit = false;
  async function seitenSperre(id, tun) {
    var s = S();
    if (!alt('ohneKennung') && (!id || !s || !s.doc || s.doc.id !== id)) throw new Error(GEWECHSELT);
    if (seitenArbeit) throw new Error('Die Seiten werden gerade übernommen.');
    var d = s.doc; seitenArbeit = true;
    try { return await window.WPPDateiFolge(d.id, function () { if (s.doc !== d && !alt('ohneKennung')) throw new Error(GEWECHSELT); return tun(s, d); }); } finally { seitenArbeit = false; }
  }
  function seitenAnwenden(plan, id) { return seitenMitStand(plan, id); }
  /* Seiten ändern und den Stand davor liefern: { vor, danach } für „Rückgängig“. Erst sind alle angenommenen Striche gespeichert, dann wird der
     Stand IN der Dateifolge festgehalten – vorher fehlte ihm der letzte Strich, und „Rückgängig“ nahm ihn mit weg (Befund Abnahme 21.12.2026). */
  async function seitenMitStand(plan, id) {
    if (marker && marker.ruhe && S().doc && S().doc.id === id && !alt('standVorDerFolge')) await marker.ruhe();
    return seitenSperre(id, async function (s, d) {
      var vor = await standSichern(); await seitenRechnen(plan, s, d);
      return { vor: vor, danach: s.doc && s.doc.id === id ? standJetzt() : null };
    });
  }
  /* Vollständiger Stand vor einer Seitenänderung: Datei, Seiten, Felder, Vorschaubild, Seitentext – bis zum Dokumentwechsel im Speicher. */
  var letzterStand = null;
  /* Was hereinkam, bewahrt die App als „‹id›~original“ auf: das Foto (bis zur Prüfung) oder die ganze Datei aus dem Eingang (native-durable-import.js).
     Ein Foto gehört zu EINER Seite; d.originalSeite sagt, wo sie nach dem Umordnen steht. Jede andere Datei trägt alle Seiten: sie geht, sobald eine
     Seite gelöscht wird. */
  function originalGeht(d, neuVon) {
    if (d.quelle !== 'foto') return d.pages.some(function (_, k) { return neuVon[k] === undefined; });
    var os = neuVon[d.originalSeite || 0]; if (os === undefined) return true; d.originalSeite = os; return false;
  }
  async function standSichern() {
    var s = S(), d = s.doc, b = s.bytes, rec = null, k = function (x) { return x == null ? x : JSON.parse(JSON.stringify(x)); };
    var st = { id: d.id, bytes: b, pages: k(d.pages), fields: k(d.fields), thumb: d.thumb, wppOcr: k(d.wppOcr), pdfRest: window.WPPPdfRein ? window.WPPPdfRein.restVon(d.id) : '' };
    if (d.wppOcr && d.wppOcr.vorOcr) try { var vo = await window.WFP.DB.get('files', d.id + '~vorOcr'); st.vorOcr = vo && vo.bytes; } catch (_) {}
    try { st.original = await window.WFP.DB.get('files', d.id + '~original'); st.originalSeite = d.originalSeite; } catch (_) {}
    try { st.vorText = await window.WFP.DB.get('files', d.id + '~vorText'); st.wppText = k(d.wppText); } catch (_) {}
    try { rec = await window.WFP.DB.get('texte', d.id); } catch (_) {} st.rec = k(rec); return st;
  }
  function standZurueck(st) {
    // Was nach dem Tipp auf „Rückgängig“ getippt wird, bleibt: der alte Stand gilt für alles andere (Befund: der erste Buchstabe fehlte)
    var beimTipp = {}; ((S().doc && S().doc.fields) || []).forEach(function (f) { beimTipp[f.id] = JSON.stringify(f.value); });
    return seitenSperre(st.id, async function (s, d) {
      var DB = window.WFP.DB, k = function (x) { return JSON.parse(JSON.stringify(x)); };
      await window.WPPDateiMitText(DB, d.id, st.bytes, st.rec); letzterStand = null; if (window.WPPPdfRein && window.WPPPdfRein.restVon(d.id) !== st.pdfRest) await window.WPPPdfRein.vermerken(d.id, st.pdfRest); if (st.wppOcr) d.wppOcr = k(st.wppOcr); if (st.vorOcr) await DB.put('files', { id: d.id + '~vorOcr', bytes: st.vorOcr });
      if (st.vorText) { await DB.put('files', st.vorText); d.wppText = k(st.wppText || {}); }
      if ('originalSeite' in st) d.originalSeite = st.originalSeite; if (st.original && !d.pruefung) await DB.put('files', st.original); // inzwischen geprüft: dann hat der Kern es ohnehin weggeräumt
      await seitenAblegen(s, d, k(st.pages), function (da) { return k(st.fields).map(function (n) { // dieselben Objekte behalten: die Eingabefelder schreiben in sie
        var f = da.find(function (y) { return y.id === n.id; }); if (!f) return n; var getippt = JSON.stringify(f.value) !== beimTipp[f.id] && !alt('rueckOhneGetipptes') ? { value: f.value } : null; Object.keys(f).forEach(function (q) { delete f[q]; }); return Object.assign(f, n, getippt); }); }, st.thumb);
    });
  }
  /* Seiten ändern und „Rückgängig“ anbieten: der Hinweis (7 s) und danach der Knopf im Seitenraster setzen genau den Stand davor zurück. */
  /* „Seiten übernommen.“ und der Hinweis vor dem Weitergeben in EINER Meldung: nacheinander nähme einer dem anderen „Rückgängig“ weg */
  function gesammelt(tun) { var P = window.WPPPdfRein; if (!P || alt('restGetrennt')) return tun(); P.still++; return Promise.resolve().then(tun).finally(function () { P.still--; }); }
  function mitRest(text, id) { var P = window.WPPPdfRein, g = P && !alt('restGetrennt') ? P.restVon(id) : ''; return g ? text + ' ' + P.satz(g, id) : text; }
  function seitenMitRueck(plan, id, text, zurueckText) { return gesammelt(function () { return seitenMitRueck0(plan, id, text, zurueckText); }); }
  async function seitenMitRueck0(plan, id, text, zurueckText) {
    var s = S(); if (!s.doc || s.doc.id !== id) throw new Error(GEWECHSELT);
    var vorher = alt('standVorDerFolge') ? await standSichern() : null, st = await seitenMitStand(plan, id);
    if (!st.danach || !S().doc || S().doc.id !== id) return;
    letzterStand = { vor: vorher || st.vor, danach: st.danach, text: zurueckText };
    meldung(mitRest(text, id), alt('ohneRueckFertig') && zurueckText === 'Seiten zurückgesetzt.' ? undefined : seitenRueck);
  }
  function seitenRueck() {
    var l = letzterStand; if (!l || alt('rueckOrdnenTot')) return Promise.resolve();
    if (!standPasst(l.danach)) { meldung(GEWECHSELT); return Promise.resolve(); }
    return standZurueck(l.vor).then(function () { meldung(l.text); }, function (e) { console.error(e); meldung('⚠️ ' + (e.message || e)); });
  }
  /* umlegen(felder) rechnet Seite und Lage der Felder um – erst hier, unmittelbar beim Schreiben, auf dem Stand von JETZT: vorher wurden die
     Felder vor dem langen Rechnen kopiert, und was inzwischen getippt war, fehlte. Geschrieben werden nur Seiten, Felder, Vorschaubild und
     der Vermerk der Textschicht. */
  async function seitenAblegen(s, d, pages, umlegen, thumb, neueSeiten) {
    var k = function (x) { return JSON.parse(JSON.stringify(x)); }, wann = new Date().toISOString();
    if (K().suche && K().suche.TEXTE) K().suche.TEXTE.delete(d.id);
    var offen = s.doc && s.doc.id === d.id ? s.doc : null, ocr = d.wppOcr, fotoSeite = d.originalSeite, textAm = d.wppText;
    // ab hier sind die Eingabefelder auf der Seite veraltet (neue Feld-Objekte, dann neue Seiten): Getipptes nimmt die Brücke auf
    var cursor = window.WPPCursorMerken(d.id); try {
    if (offen) offen.fields = umlegen(offen.fields || []);
    var r = await window.WPPDocAendern(d.id, function (x) {
      if (x !== offen) x.fields = offen ? k(offen.fields) : umlegen(x.fields || []);
      x.pages = k(pages); x.thumb = thumb; x.updatedAt = wann; if (ocr) x.wppOcr = k(ocr); if (textAm) x.wppText = k(textAm); else delete x.wppText; if (fotoSeite === undefined) delete x.originalSeite; else x.originalSeite = fotoSeite;
      // Seiten von anderswo hat die Prüfung nicht gesehen (Kern 1.2.17: befundUeberholt)
      if (neueSeiten && x.pruefung && !alt('befundBleibt')) x.pruefung = Object.assign({}, x.pruefung, { ueberholt: true });
    });
    if (!r) throw new Error('Das Dokument gibt es nicht mehr.');
    miniSchluessel = ''; window.__wppSeitenStand = { seiten: pages.length, zeit: Date.now() };
    if (!s.doc || s.doc.id !== d.id) return; // inzwischen gewechselt: abgelegt ist es, das andere Dokument bleibt offen
    // Neu öffnen wie native-ocr.js: ohne neuen Eintrag im Verlauf
    await window.WPPDocNeuOeffnen(d.id);
    miniSchluessel = '';
    } finally { cursor(); }
  }
  async function seitenRechnen(plan, s, d, basis, teile) { // basis: Datei von d, wenn es nicht (mehr) offen ist; teile: { qKey: Bytes } neuer Seiten, die in keinem Dokument liegen
    var DB = window.WFP.DB, L = window.PDFLib, thumb = d.thumb;
    var doc = await L.PDFDocument.load(basis || s.bytes, { ignoreEncryption: true, updateMetadata: false });
    var eigen = function (p) { return !p.qKey || p.qKey === d.id; };
    // Seiten anderer PDFs („+ PDF“ im Seitenraster): Originalseiten aus deren Datei, Seitentext aus deren Fach „texte“
    var fremd = new Map();
    for (var f0 = 0; f0 < plan.length; f0++) { var q0 = plan[f0]; if (eigen(q0) || fremd.has(q0.qKey)) continue;
      if (teile && teile[q0.qKey]) { // die Textebene geht als Seitentext mit
        var tp = await window.pdfjsLib.getDocument({ data: teile[q0.qKey].slice(0) }).promise, ts = []; for (var t0 = 0; t0 < tp.numPages; t0++) ts.push(await seitenStuecke(tp, t0)); try { tp.destroy(); } catch (_) {}
        fremd.set(q0.qKey, { pdf: await L.PDFDocument.load(teile[q0.qKey], { ignoreEncryption: true, updateMetadata: false }), rec: { seiten: ts }, d: {} }); continue; }
      var fb = await DB.getFile(q0.qKey), frec = null; try { frec = await DB.get('texte', q0.qKey); } catch (_) {}
      fremd.set(q0.qKey, { pdf: await L.PDFDocument.load(fb, { ignoreEncryption: true, updateMetadata: false }), rec: frec, d: (s.docs || []).find(function (x) { return x.id === q0.qKey; }) || await DB.get('docs', q0.qKey) }); }
    /* Eigene Seiten bleiben dieselben Objekte und werden nur neu eingehängt: Links, Lesezeichen und Formularfelder zeigen weiter richtig (copyPages legte
       Doppel an, alle Verweise gingen dann ins Leere). Was eine Seite von ihrem Ast im Seitenbaum erbt, bekommt sie vorher selbst. */
    var kopien = [], eigene = doc.getPages(), genommen = new Set();
    eigene.forEach(function (p) { ['Resources', 'MediaBox', 'CropBox', 'Rotate'].forEach(function (k) { var n = L.PDFName.of(k), v = p.node.getInheritableAttribute(n); if (v && !p.node.get(n)) p.node.set(n, v); }); });
    for (var c0 = 0; c0 < plan.length; c0++) { var pc = plan[c0], da0 = eigen(pc) && !genommen.has(pc.quelle); if (da0) genommen.add(pc.quelle); kopien.push(da0 ? eigene[pc.quelle] : (await doc.copyPages(eigen(pc) ? doc : fremd.get(pc.qKey).pdf, [pc.quelle]))[0]); }
    for (var k = doc.getPageCount() - 1; k >= 0; k--) doc.removePage(k);
    kopien.forEach(function (p, k) { if (plan[k].dreh) p.setRotation(L.degrees(((p.getRotation().angle + plan[k].dreh) % 360 + 360) % 360)); doc.addPage(p); if (plan[k].fein) window.WPPSeitenGerade.seite(p, plan[k].fein, plan[k].papier); });
    var bytes = await doc.save({ useObjectStreams: false });
    var pdf = await window.pdfjsLib.getDocument({ data: bytes.slice(0) }).promise, info = [];
    for (var n = 1; n <= pdf.numPages; n++) { var pg = await pdf.getPage(n), vp = pg.getViewport({ scale: 1 }); info.push({ w: vp.width, h: vp.height, t: vp.transform.slice(), rot: pg.rotate || 0 }); }
    var neuVon = {}; plan.forEach(function (p, k) { if (eigen(p)) neuVon[p.quelle] = k; });
    var pages = info.map(function (pi, k) { var pk = plan[k], a = (eigen(pk) ? d.pages[pk.quelle] : ((fremd.get(pk.qKey).d || {}).pages || [])[pk.quelle]) || {}; return Object.assign({}, pi, a.text !== undefined ? { text: a.text } : {}); });
    var umlegen = function (felder) { return felder.filter(function (f) { return neuVon[f.page] !== undefined; }).map(function (f) { // dieselben Objekte behalten: die Eingabefelder schreiben in sie
      var p = plan[neuVon[f.page]], r = p.dreh && !alt('felderNichtDrehen') ? gedreht(f, p.dreh) : f; if (p.fein && !alt('felderNichtDrehen')) r = window.WPPSeitenGerade.kasten(r, p.fein, info[neuVon[f.page]].w, info[neuVon[f.page]].h); return Object.assign(f, { page: neuVon[f.page], x: r.x, y: r.y, w: r.w, h: r.h });
    }); };
    var rec = null; try { rec = await DB.get('texte', d.id); } catch (_) {}
    if (!rec && fremd.size && !teile) rec = { id: d.id, v: 1, seiten: [] };
    if (rec && rec.ocr && Array.isArray(rec.ocr.erkannt)) { var erk = []; plan.forEach(function (p, k) { var r0 = eigen(p) ? rec : fremd.get(p.qKey).rec; if (r0 && r0.ocr && (r0.ocr.erkannt || []).indexOf(p.quelle) >= 0) erk.push(k); }); rec.ocr = Object.assign({}, rec.ocr, { erkannt: erk }); }
    if (rec && Array.isArray(rec.seiten)) rec.seiten = plan.map(function (p, k) { var qs = eigen(p) ? rec.seiten : ((fremd.get(p.qKey).rec || {}).seiten || []); return (qs[p.quelle] || []).map(function (it) { if (!p.dreh && !p.fein) return it; var r = { x: it[1], y: it[2], w: it[3], h: it[4] }; if (p.dreh) r = gedreht(r, p.dreh); var neu = [it[0], r.x, r.y, r.w, r.h].concat(it[5] && p.dreh % 180 === 0 ? [p.dreh ? eckenGedreht(it[5], p.dreh) : it[5]] : []); return p.fein ? window.WPPSeitenGerade.stueck(neu, p.fein, info[k].w, info[k].h) : neu; }); });
    // Vermerk der Textschicht zieht mit: seine Seitennummern sagen, welche Seiten sie schon tragen
    if (d.wppOcr && Array.isArray(d.wppOcr.seiten) && !alt('ocrVermerkBleibt')) d.wppOcr = Object.assign({}, d.wppOcr, { seiten: plan.map(function (p, k) { return eigen(p) && d.wppOcr.seiten.indexOf(p.quelle) >= 0 ? k : -1; }).filter(function (k) { return k >= 0; }) });
    // Die aufgehobene Fassung vor der Textschicht trüge gelöschte Seiten weiter (auch in die Sicherung). Gelöscht wird erst, wenn die neue Datei liegt.
    var vorOcrWeg = false;
    if (d.wppOcr && d.wppOcr.vorOcr && d.pages.some(function (_, k) { return neuVon[k] === undefined; })) { d.wppOcr = Object.assign({}, d.wppOcr, { vorOcr: false }); vorOcrWeg = true; }
    var originalWeg = originalGeht(d, neuVon);
    // Ebenso das Original vor „Text ändern“; auch umgeordnet, gedreht oder gerade gezogen passt es nicht mehr („Rückgängig“ legt es zurück). Nur angehängt: bleibt.
    var vorTextWeg = !d.pages.every(function (_, k) { return plan[k] && eigen(plan[k]) && plan[k].quelle === k && !plan[k].dreh && !plan[k].fein; });
    if (vorTextWeg) delete d.wppText;
    // Vorschaubild der Bibliothek wie im Kern (260 px, JPEG 0,7)
    try { var p1 = await pdf.getPage(1), v1 = p1.getViewport({ scale: 1 }), vpt = p1.getViewport({ scale: 260 / v1.width }), c = document.createElement('canvas'); c.width = Math.round(vpt.width); c.height = Math.round(vpt.height); var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await p1.render({ canvasContext: x, viewport: vpt }).promise; thumb = c.toDataURL('image/jpeg', 0.7); } catch (_) {}
    try { pdf.destroy(); } catch (_) {}
    await window.WPPDateiMitText(DB, d.id, bytes, rec); if (originalWeg) try { await DB.del('files', d.id + '~original'); } catch (e) { console.error(e); }
    if (vorOcrWeg) try { await DB.del('files', d.id + '~vorOcr'); } catch (e) { console.error(e); }
    if (vorTextWeg) try { if (await DB.get('files', d.id + '~vorText')) await DB.del('files', d.id + '~vorText'); } catch (e) { console.error(e); }
    if (fremd.size) try { var PR = window.__wfpdf.eingang.PRUEF; PR.angehaengt.set(d.id, (PR.angehaengt.get(d.id) || 0) + 1); PR.erneuert.delete(d.id); } catch (_) {} // eine gerade laufende Prüfung kennt sie auch nicht
    await seitenAblegen(s, d, pages, umlegen, thumb, fremd.size > 0);
  }
  /* ---------- Seite anhängen (Datei, Foto, Scan) ----------
     Der Kern (seitenAnhaengen) rechnet mit mehreren await und schreibt dann unter dem GERADE offenen Dokument: wer in der Zeit wechselte,
     verlor das andere Dokument (nachgestellt 21.12.2026, Probe ZC). Darum fängt die Hülle beide Wege vorher ab; die Kennung steht fest,
     sobald die Datei gewählt bzw. der Scanner geöffnet ist. Ist das Dokument inzwischen zu, bekommt es die Seiten trotzdem. */
  function anhaengen(id, teile) { return gesammelt(function () { return anhaengen0(id, teile); }); }
  async function anhaengen0(id, teile) {
    if (!id || !teile.length) return; var s = S(), DB = window.WFP.DB, plan = [], quellen = {}, n = 0, alt0 = 0, vor = null;
    meldung(teile.length === 1 ? 'Seite wird angehängt …' : 'Seiten werden angehängt …');
    for (var i = 0; i < teile.length; i++) { quellen['neu:' + i] = teile[i]; var z = (await window.PDFLib.PDFDocument.load(teile[i], { ignoreEncryption: true })).getPageCount(); for (var k = 0; k < z; k++, n++) plan.push({ qKey: 'neu:' + i, quelle: k, dreh: 0 }); }
    await window.WPPDateiFolge(id, async function () {
      await window.WPPLuecken(id); var offen = s.doc && s.doc.id === id, d = offen ? s.doc : await DB.get('docs', id), basis = offen ? s.bytes : await DB.getFile(id);
      if (!d || !basis) throw new Error('Das Dokument gibt es nicht mehr.');
      if (!d.pages || !d.pages.length) throw new Error('Die Seiten dieses Dokuments lassen sich nicht lesen.');   // sonst fielen sie beim Anhängen weg
      if (offen) vor = await standSichern();
      alt0 = d.pages.length; await seitenRechnen(d.pages.map(function (_, j) { return { quelle: j, dreh: 0 }; }).concat(plan), s, d, basis, quellen);
    });
    var wort0 = n === 1 ? '1 Seite angehängt' : n + ' Seiten angehängt';
    if (s.doc && s.doc.id === id && vor) { letzterStand = { vor: vor, danach: standJetzt(), text: 'Anhängen zurückgenommen.' }; zuSeite(alt0); meldung(mitRest(wort0 + '.', id), seitenRueck); }
    else { var dn = await DB.get('docs', id); meldung(wort0 + ' an „' + (dn ? dn.name : '') + '“.'); }
  }
  function anhaengenSicher(id, holen) { return Promise.resolve().then(holen).then(function (t) { return anhaengen(id, t); }).catch(function (e) { console.error(e); meldung('⚠️ Anhängen fehlgeschlagen: ' + (e.message || e)); }); }
  /* Foto wie bildNormalisieren im Kern: lange Kante ≤ 2400 px, Blatt suchen und auf A4 gerade ziehen */
  async function bildZuPdf(file) {
    var url = null, bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (_) {
      url = URL.createObjectURL(file); bmp = await new Promise(function (gut, weg) { var i = new Image(); i.onload = function () { gut(i); }; i.onerror = function () { weg(new Error('Bild lässt sich nicht lesen')); }; i.src = url; }).finally(function () { setTimeout(function () { URL.revokeObjectURL(url); }, 1000); }); }
    var w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight, f = Math.min(1, 2400 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    var BL = window.WFP.Blatt, seite = null; if (BL) { var fund = BL.finden(c); c = fund.sicher ? BL.entzerren(c, fund.ecken, fund.quer) : BL.aufA4(c); seite = c.width > c.height ? [BL.A4.h, BL.A4.w] : [BL.A4.w, BL.A4.h]; }
    var blob = await new Promise(function (gut) { c.toBlob(gut, 'image/jpeg', 0.88); });
    return window.WFP.Export.bilderZuPdf([{ bytes: new Uint8Array(await blob.arrayBuffer()), seite: seite }]);
  }
  document.addEventListener('change', function (e) {
    var el = e.target, s = S(); if (!el || el.id !== 'inAnhang' || alt('anhaengenKern')) return;
    e.stopImmediatePropagation(); var id = s && s.doc && s.doc.id, dateien = Array.from(el.files || []); el.value = ''; if (!id || !dateien.length) return;
    anhaengenSicher(id, async function () {
      var teile = [], schlecht = [];
      for (var i = 0; i < dateien.length; i++) { var f = dateien[i];
        try { if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) { var b = new Uint8Array(await f.arrayBuffer()); await window.PDFLib.PDFDocument.load(b, { ignoreEncryption: true }); teile.push(b); } else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(f.name)) teile.push(await bildZuPdf(f)); else schlecht.push(f.name); }
        catch (x) { console.error(x); schlecht.push(f.name); } }
      if (schlecht.length) meldung('⚠️ Nicht lesbar: ' + schlecht.join(', '));
      return teile;
    });
  }, true);
  /* Foto/Scan zum Anhängen: der Kern öffnet den Scanner mit „Seiten anhängen“; sein `fertig` geht über denselben Weg */
  function scannerAnhang() {
    var sc = window.WFP && window.WFP.Scanner; if (!sc || sc.__wppAnhang || typeof sc.oeffnen !== 'function') return;
    var oeffnen = sc.oeffnen; sc.oeffnen = function (opt) {
      var s = S(), id = s && s.doc && s.doc.id;
      if (opt && opt.fertigText === 'Seiten anhängen' && id && !alt('anhaengenKern')) opt = Object.assign({}, opt, { fertig: function (bytes) { return anhaengenSicher(id, function () { return [new Uint8Array(bytes)]; }); } });
      return oeffnen.call(this, opt);
    }; sc.__wppAnhang = true;
  }
  window.addEventListener('load', scannerAnhang);
  /* Neue Reihenfolge sofort übernehmen, mit „Rückgängig“ (genau der Stand davor). folge[k] = bisherige Seite an Stelle k. */
  async function umordnen(folge, id) {
    if (folge.every(function (q, k) { return q === k; })) return;
    try { await seitenMitRueck(folge.map(function (q) { return { quelle: q, dreh: 0 }; }), id, 'Seiten neu geordnet.', 'Reihenfolge zurückgesetzt.'); } catch (e) { console.error(e); meldung('⚠️ ' + (e.message || e)); }
  }
  /* Seitenraster (Gruppe „Seiten“, Vorbild klickbare Vorschau): alle Seiten als Karten über der Arbeitsfläche. Gedrückt halten + ziehen
     (Maus sofort, Finger 0,45 s) ordnet um, Einfügemarke zeigt den Platz; je Karte Drehen und Papierkorb (mit Rückgängig); Tastatur: Karte
     wählen, Alt+Pfeil. Oben „+ PDF“ (Seiten eines anderen PDFs anhängen), „Als neues PDF“ (= Zusammenführen, Original bleibt), „Fertig“.
     Am Handy ersetzt das den eigenen Container; am Tablet bleibt er (Knopf „Container“). */
  function seitenDialog() {
    var s = S(); if (!s || !s.doc || $('wppSeiten')) return;
    unterZu();
    var d = s.doc, plan = d.pages.map(function (_, i) { return { qKey: d.id, quelle: i, dreh: 0, weg: false, name: d.name }; });
    var m = document.createElement('div'); m.id = 'wppSeiten'; m.className = 'wpp-raster'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Seiten');
    $('sc-ed').appendChild(m); werkzeugeZeigen();
    var bilder = {}, pdfs = {};
    var bildHolen = function (p) {
      var k = p.qKey + '#' + p.quelle; if (bilder[k] !== undefined) return; bilder[k] = null;
      var pdfP = p.qKey === d.id ? Promise.resolve(s.pdf) : (pdfs[p.qKey] = pdfs[p.qKey] || window.WFP.DB.getFile(p.qKey).then(function (b) { return window.pdfjsLib.getDocument({ data: b.slice(0) }).promise; }));
      pdfP.then(function (pdf) { return pdf.getPage(p.quelle + 1); }).then(function (pg) { var v1 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 180 / v1.width }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); return pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { bilder[k] = c; var z = m.querySelector('canvas[data-bild="' + k + '"]'); if (z) { z.width = c.width; z.height = c.height; z.getContext('2d').drawImage(c, 0, 0); } }); }).catch(function () {});
    };
    var schluessel = function (p) { return p.qKey + '#' + p.quelle; };
    /* Gerade ziehen: misst die Zeilen je Scan-Seite (native-seiten-gerade.js) und merkt die kleine Drehung im Plan; geschrieben wird erst mit
       „Fertig“, auf demselben Weg wie Drehen und Umordnen (mit „Rückgängig“). Noch ein Tipp auf dieselbe Seite nimmt es zurück. */
    var gerade = { laeuft: false, text: '' }, gradText = function (g) { return (g > 0 ? '+' : '−') + Math.abs(g).toFixed(1).replace('.', ',') + '°'; };
    var geradeZiehen = async function (liste, einzeln) {
      if (gerade.laeuft || !window.WPPSeitenGerade) return; if (einzeln && liste[0].fein) { delete liste[0].fein; gerade.text = ''; malen(schluessel(liste[0])); return; }
      gerade.laeuft = true; var z = { schief: 0, gerade: 0, unklar: 0, ohne: 0, keinScan: 0, formular: 0 };
      try {
        for (var i = 0; i < liste.length; i++) { if (!m.isConnected || s.doc !== d) return; gerade.text = T('Seite ' + (i + 1) + ' von ' + liste.length + ' wird gemessen …'); stand(); var e = await window.WPPSeitenGerade.messen(s.pdf, liste[i].quelle); z[e.stand]++; if (e.fein) { liste[i].fein = Math.round(e.fein * 100) / 100; liste[i].papier = e.papier; } }
        gerade.text = [z.schief + ' gerade gezogen'].concat([['gerade', ' schon gerade'], ['unklar', ' unsicher'], ['ohne', ' ohne Zeilen'], ['keinScan', ' kein Scan'], ['formular', ' mit Formularfeldern']].filter(function (x) { return z[x[0]]; }).map(function (x) { return z[x[0]] + x[1]; })).map(T).join(' · ');
      } catch (x) { console.error(x); gerade.text = '⚠️ ' + (x.message || x); } finally { gerade.laeuft = false; }
      if (m.isConnected) malen(einzeln ? schluessel(liste[0]) : null);
    };
    var stand = function () {
      var weg = plan.filter(function (p) { return p.weg && p.qKey === d.id; }).length, felder = d.fields.filter(function (f) { return plan.some(function (p) { return p.weg && p.qKey === d.id && p.quelle === f.page; }); }).length, z = m.querySelector('[data-seiten-stand]');
      z.dataset.keinUe = ''; z.style.color = weg ? '' : '#555b66'; z.textContent = [weg ? T(weg + (weg === 1 ? ' Seite wird gelöscht' : ' Seiten werden gelöscht') + (felder ? ', mit ' + felder + (felder === 1 ? ' Feld' : ' Feldern') : '') + '.') : '', gerade.text].filter(Boolean).join(' ');
    };
    var malen = function (fokus) {
      var sicht = plan.filter(function (p) { return !p.weg; }), g0 = m.querySelector('[data-seiten-gitter]'), roll0 = g0 ? g0.scrollTop : 0;
      m.innerHTML = '<div class="wpp-raster-kopf"><b>Seiten · ' + sicht.length + '</b>' +
        '<button type="button" class="wpp-pille28 wpp-rand" data-seiten-pdf title="Seiten eines anderen PDFs anhängen">+ PDF</button>' +
        '<button type="button" class="wpp-pille28 wpp-rand" data-seiten-neu title="Diese Seiten als neues PDF in der Bibliothek ablegen – das Original bleibt">Als neues PDF</button>' +
        '<button type="button" class="wpp-pille28 wpp-rand" data-seiten-zuschneiden title="Zuschneiden, gerade ziehen, Seitengröße wählen (Weg des Kerns)">Zuschneiden</button>' +
        '<button type="button" class="wpp-pille28 wpp-rand" data-seiten-gerade title="Schräge Scan-Seiten gerade ziehen – mit Rückgängig"' + (gerade.laeuft ? ' disabled' : '') + '>Gerade ziehen</button>' +
        (klasse() === 'breit' ? '<button type="button" class="wpp-pille28 wpp-rand" data-werkzeug="zusammen" title="Zusammenführen-Container neben dem Leser">Container</button>' : '') +
        (letzterStand && standPasst(letzterStand.danach) ? '<button type="button" class="wpp-pille28 wpp-rand" data-seiten-rueck title="Die letzte Änderung an den Seiten zurücknehmen">Rückgängig</button>' : '') +
        '<span class="wpp-dok-luecke"></span><button type="button" class="wpp-k28 wpp-rand" data-seiten-ab aria-label="Abbrechen" title="Abbrechen">×</button>' +
        '<button type="button" class="wpp-pille28 wpp-haupt" data-seiten-ok>Fertig</button></div>' +
        '<p class="wpp-seiten-stand" data-seiten-stand role="status"></p><div class="wpp-raster-gitter" data-seiten-gitter data-zf-ziel="gitter" aria-label="Seiten – gedrückt halten und ziehen zum Umsortieren">' +
        sicht.map(function (p, k) {
          var key = schluessel(p), fremdName = p.qKey !== d.id ? p.name + ' · ' : '';
          return '<div class="wpp-seite-karte' + (p.qKey !== d.id ? ' neu' : '') + '" data-seite-karte="' + esc(p.qKey === d.id ? p.quelle : key) + '" data-zf-id="' + esc(key) + '" tabindex="0" title="' + esc(fremdName + 'Seite ' + (p.quelle + 1)) + ' – ' + esc(T('Doppeltippen öffnet die Seite')) + '" aria-label="' + (k + 1) + ': ' + esc(fremdName + 'Seite ' + (p.quelle + 1)) + (p.dreh ? ', ' + p.dreh + '°' : '') + (p.fein ? ', ' + gradText(p.fein) : '') + '">' +
            '<div class="wpp-seite-bild"><canvas data-bild="' + esc(key) + '" style="transform:rotate(' + (p.dreh + (p.fein || 0)) + 'deg)"></canvas>' +
            '<span class="wpp-seite-knoepfe"><button type="button" class="wpp-k28 wpp-rand" data-seite-drehen aria-label="Seite ' + (k + 1) + ' um 90° drehen" title="Drehen">' + svg(P.drehen, null, 16) + '</button>' +
            (p.qKey === d.id ? '<button type="button" class="wpp-k28 wpp-rand" data-seite-gerade aria-pressed="' + !!p.fein + '" aria-label="Seite ' + (k + 1) + ' gerade ziehen" title="Gerade ziehen">' + svg(P.gerade, null, 16) + '</button>' : '') +
            '<button type="button" class="wpp-k28 wpp-rand" data-seite-weg aria-label="Seite ' + (k + 1) + ' löschen" title="Löschen">' + svg(P.weg, null, 16) + '</button></span></div>' +
            '<small><b>' + (k + 1) + '</b> ' + esc(fremdName) + (window.WPPTexte ? WPPTexte.seiteKurz(p.quelle + 1) : 'S. ' + (p.quelle + 1)) + (p.dreh ? ' · ' + p.dreh + '°' : '') + (p.fein ? ' · ' + gradText(p.fein) : '') + '</small></div>';
        }).join('') + '</div>';
      m.querySelectorAll('[data-seite-karte]').forEach(function (karte) {
        var key = karte.dataset.zfId, p = plan.find(function (x) { return schluessel(x) === key; });
        bildHolen(p); var c = karte.querySelector('canvas'), b = bilder[key]; if (b) { c.width = b.width; c.height = b.height; c.getContext('2d').drawImage(b, 0, 0); }
        karte.querySelector('[data-seite-drehen]').onclick = function (e) { e.stopPropagation(); p.dreh = (p.dreh + 90) % 360; malen(key); };
        var gk = karte.querySelector('[data-seite-gerade]'); if (gk) gk.onclick = function (e) { e.stopPropagation(); void geradeZiehen([p], true); };
        karte.querySelector('[data-seite-weg]').onclick = function (e) {
          e.stopPropagation(); if (plan.filter(function (x) { return !x.weg; }).length <= 1) return; p.weg = true; malen();
          meldung('Seite gelöscht.', function () { if (m.isConnected) { p.weg = false; malen(key); } });
        };
        karte.addEventListener('keydown', function (e) {
          if (!e.altKey || ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].indexOf(e.key) < 0) return; e.preventDefault();
          var sicht = plan.filter(function (x) { return !x.weg; }), i = sicht.indexOf(p), j = i + (e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1); if (j < 0 || j >= sicht.length) return;
          var a = plan.indexOf(p), bIdx = plan.indexOf(sicht[j]); plan[a] = sicht[j]; plan[bIdx] = p; malen(key);
        });
        karte.addEventListener('pointerdown', function (e) {
          if (!window.WFPZiehen || alt('ohneZiehen') || e.target.closest('button')) return;
          WFPZiehen.anfangen(e, 'Seite ' + (p.quelle + 1), function (ziel, unter, x, y) {
            if (!ziel || ziel.dataset.zfZiel !== 'gitter') return;
            var vor = WFPZiehen.zielVor(unter, y, x, true); plan.splice(plan.indexOf(p), 1);
            var at = vor == null ? plan.length : plan.findIndex(function (x) { return schluessel(x) === vor; }); plan.splice(at < 0 ? plan.length : at, 0, p); malen(key);
          }, { quer: true });
        });
      });
      stand();
      if (roll0) m.querySelector('[data-seiten-gitter]').scrollTop = roll0; // nach Ziehen, Drehen, Löschen an derselben Stelle bleiben
      m.querySelector('[data-seiten-ab]').onclick = zu;
      var rk = m.querySelector('[data-seiten-rueck]'); if (rk) rk.onclick = function () { zu(); seitenRueck(); };
      var z = m.querySelector('[data-werkzeug="zusammen"]'); if (z) z.onclick = function () { zu(); werkzeug('zusammen'); };
      m.querySelector('[data-seiten-zuschneiden]').onclick = function () { zu(); werkzeug('zuschneiden'); };
      m.querySelector('[data-seiten-gerade]').onclick = function () { void geradeZiehen(plan.filter(function (p) { return !p.weg && p.qKey === d.id && !p.fein; })); };
      m.querySelector('[data-seiten-pdf]').onclick = function () { zfBibliothek(function (id) { var dd = (s.docs || []).find(function (x) { return x.id === id; }); if (!dd) return; dd.pages.forEach(function (_, i) { if (!plan.some(function (x) { return x.qKey === id && x.quelle === i; })) plan.push({ qKey: id, quelle: i, dreh: 0, weg: false, name: dd.name }); }); malen(); }); };
      m.querySelector('[data-seiten-neu]').onclick = function () {
        var liste = plan.filter(function (p) { return !p.weg; }).map(function (p) { return { id: schluessel(p), qKey: p.qKey, seite: p.quelle, name: p.name, drehung: p.dreh }; });
        zfZusammenfuehren(liste).then(function (ok) { if (ok) { zu(); } });
      };
      m.querySelector('[data-seiten-ok]').onclick = function () { fertig(); };
      if (fokus) { var f = m.querySelector('[data-zf-id="' + fokus + '"]'); if (f) f.focus(); }
    };
    // Schließen nimmt auch den Hinweis „Seite gelöscht · Rückgängig“ mit; nach „Fertig“ steht dort schon „Seiten übernommen · Rückgängig“ (bleibt)
    var zu = function (fertig) { m.remove(); if (fertig !== true) rueckWeg(); werkzeugeZeigen(); };
    /* Zurück zur Einzelansicht: „Fertig“, zweiter Tipp auf „Seiten“, Zurück-Geste oder Doppeltipp auf eine Seite (springt dorthin) – alle
       übernehmen, was geändert wurde (mit „Rückgängig“); nur × und Esc verwerfen. */
    var laeuft = false;
    var fertig = async function (ziel) {
      if (laeuft || gerade.laeuft) return; var behalten = plan.filter(function (p) { return !p.weg; }), nach = ziel ? behalten.indexOf(ziel) : -1; if (!behalten.length) return;
      if (behalten.length === d.pages.length && behalten.every(function (p, k) { return p.qKey === d.id && p.quelle === k && !p.dreh && !p.fein; })) { zu(); if (nach >= 0) zuSeite(nach); return; }
      var b = m.querySelector('[data-seiten-ok]'); laeuft = true; b.disabled = true; b.textContent = 'Wird übernommen …';
      try { await seitenMitRueck(behalten, d.id, 'Seiten übernommen.', 'Seiten zurückgesetzt.'); zu(true); if (nach >= 0 && S().doc && S().doc.id === d.id) zuSeite(nach); }
      catch (e) { console.error(e); b = m.querySelector('[data-seiten-ok]'); b.disabled = false; b.textContent = 'Fertig'; m.querySelector('[data-seiten-stand]').textContent = '⚠️ ' + (e.message || e); }
      laeuft = false;
    };
    m.schliessen = zu; m.fertig = function () { return fertig(); };
    var tippK = '', tippZ = 0;
    m.addEventListener('click', function (e) {
      var karte = e.target.closest('[data-seite-karte]'); if (!karte || e.target.closest('button') || alt('rasterNurFertig')) { tippK = ''; return; }
      var t = Date.now(), k = karte.dataset.zfId; if (k === tippK && t - tippZ < 450) { tippK = ''; fertig(plan.find(function (p) { return schluessel(p) === k; })); } else { tippK = k; tippZ = t; }
    });
    m.addEventListener('keydown', function (e) { var karte = e.key === 'Enter' && e.target.matches('[data-seite-karte]') && e.target; if (karte) { e.preventDefault(); fertig(plan.find(function (p) { return schluessel(p) === karte.dataset.zfId; })); } });
    m.addEventListener('keydown', function (e) { if (e.key === 'Escape') zu(); });
    malen();
    var erster = m.querySelector('[data-seiten-ok]'); if (erster) erster.focus();
  }
  /* ---------- Zusammenführen-Container (Baustein native/pro-zusammen.js, Vorbild Familienakte stapel-werkzeug/zusammen-container) ----------
     Rechts neben dem Leser (zwischen Seite und Werkzeugleiste), am Handy ein einklappbares Unterteil. Seiten des offenen Dokuments
     (Seitenbild ziehen, ⠿ an der Seite ziehen oder ＋) und ganze PDFs aus der Bibliothek hinein; „Zusammenführen“ legt ein NEUES
     Dokument an (Originalseiten mit pdf-lib, Seitentext und erkannter Text der Seiten gehen mit), die Originale bleiben unverändert.
     Die Liste wird gemerkt (wpp_zusammen_v1) und überlebt das Wechseln des Dokuments. */
  var ZF_KEY = 'wpp_zusammen_v1';
  var zf = (function () { try { var z = JSON.parse(localStorage.getItem(ZF_KEY) || 'null'); if (z && Array.isArray(z.liste)) return { offen: !!z.offen, zu: !!z.zu, liste: z.liste, arbeit: false, ergebnis: null, ergebnisId: null }; } catch (_) {} return { offen: false, zu: false, liste: [], arbeit: false, ergebnis: null, ergebnisId: null }; })();
  var zfEl = null, zfBilder = new Map(), zfPdfs = new Map();
  function zfMerken() { try { localStorage.setItem(ZF_KEY, JSON.stringify({ offen: zf.offen, zu: zf.zu, liste: zf.liste })); } catch (_) {} }
  function zfName(id) { var s = S(), d = s && ((s.doc && s.doc.id === id && s.doc) || (s.docs || []).find(function (x) { return x.id === id; })); return d ? d.name : 'Dokument'; }
  function zfSeiten(id) { var s = S(), d = s && ((s.doc && s.doc.id === id && s.doc) || (s.docs || []).find(function (x) { return x.id === id; })); return d && d.pages ? d.pages.length : 0; }
  function zusammenUmschalten(auf) {
    zf.offen = typeof auf === 'boolean' ? auf : !zf.offen; if (zf.offen) zf.zu = false; zfMerken(); zfZeichnen();
  }
  function zfAblegen(zug, vorId) {
    if (alt('zfAblegenTot')) return;
    var W = window.WFPZusammen;
    if (zug.art === 'eintrag') zf.liste = W.zfVerschieben(zf.liste, zug.id, vorId);
    else if (zug.art === 'seite') zf.liste = W.zfDazu(zf.liste, [{ qKey: zug.qKey, seite: zug.seite, name: zfName(zug.qKey) }], vorId);
    else { var n = zfSeiten(zug.qKey), neu = []; for (var i = 0; i < n; i++) neu.push({ qKey: zug.qKey, seite: i, name: zfName(zug.qKey) }); zf.liste = W.zfDazu(zf.liste, neu, vorId); }
    zf.ergebnis = null; zfMerken(); zfZeichnen();
  }
  function zfPdf(qKey) {
    var s = S(); if (s.doc && s.doc.id === qKey && s.pdf) return Promise.resolve(s.pdf);
    if (!zfPdfs.has(qKey)) zfPdfs.set(qKey, window.WFP.DB.getFile(qKey).then(function (b) { return window.pdfjsLib.getDocument({ data: b.slice(0) }).promise; }));
    return zfPdfs.get(qKey);
  }
  function zfBild(e) {
    var k = e.qKey + '#' + e.seite; if (zfBilder.has(k)) return zfBilder.get(k) || undefined;
    zfBilder.set(k, '');
    zfPdf(e.qKey).then(function (pdf) { return pdf.getPage(e.seite + 1); }).then(function (p) {
      var v1 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: 60 / v1.width }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      return p.render({ canvasContext: x, viewport: vp }).promise.then(function () { zfBilder.set(k, c.toDataURL('image/jpeg', 0.7)); zfZeichnen(); });
    }).catch(function () {});
    return undefined;
  }
  function zfAnsehen(e) {
    var s = S(); if (s.doc && s.doc.id === e.qKey) { zuSeite(e.seite); return; }
    var m = document.createElement('div'); m.className = 'wpp-modal'; m.id = 'wppZfAnsicht'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Seite ansehen');
    m.innerHTML = '<div class="wpp-modal-k"><h2>' + esc(e.name) + ' · Seite ' + (e.seite + 1) + '</h2><canvas class="wpp-zf-gross"></canvas><div class="wpp-modal-fuss"><button type="button" class="wpp-pille32" data-zf-ansicht-zu>Schließen</button></div></div>';
    document.body.appendChild(m); m.querySelector('[data-zf-ansicht-zu]').onclick = function () { m.remove(); }; m.querySelector('[data-zf-ansicht-zu]').focus();
    zfPdf(e.qKey).then(function (pdf) { return pdf.getPage(e.seite + 1); }).then(function (p) { var c = m.querySelector('canvas'), v1 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: Math.min(2, 900 / v1.width) }); c.width = vp.width; c.height = vp.height; return p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; }).catch(function () {});
  }
  function zfBibliothek(waehlen, fertig) {
    waehlen = waehlen || function (id) { zfAblegen({ art: 'pdf', qKey: id }, null); };
    var s = S(); if ($('wppZfWahl')) return;
    var docs = (s.docs || []).filter(function (d) { return d.pages && d.pages.length; });
    var m = document.createElement('div'); m.className = 'wpp-modal'; m.id = 'wppZfWahl'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'PDF aus der Bibliothek');
    m.innerHTML = '<div class="wpp-modal-k"><h2>PDF aus der Bibliothek</h2><input type="search" class="wpp-zf-suche" data-zf-wahl-suche placeholder="Name suchen" aria-label="Name suchen"><ul class="wpp-zf-wahl" data-zf-wahl></ul><div class="wpp-modal-fuss"><button type="button" class="wpp-pille32" data-zf-wahl-zu>Schließen</button></div></div>';
    document.body.appendChild(m);
    var malen = function () {
      var q = m.querySelector('[data-zf-wahl-suche]').value.trim().toLowerCase();
      m.querySelector('[data-zf-wahl]').innerHTML = docs.filter(function (d) { return !q || d.name.toLowerCase().indexOf(q) >= 0; }).map(function (d) {
        return '<li><span class="zf-name">' + esc(d.name) + '</span><small>' + d.pages.length + (d.pages.length === 1 ? ' Seite' : ' Seiten') + '</small><button type="button" class="zf-klein" data-zf-wahl-dok="' + esc(d.id) + '">＋ ganz</button></li>'; }).join('') || '<li>Nichts gefunden.</li>';
      m.querySelectorAll('[data-zf-wahl-dok]').forEach(function (b) { b.onclick = function () { waehlen(b.dataset.zfWahlDok); b.textContent = '✓ drin'; b.disabled = true; }; });
    };
    m.querySelector('[data-zf-wahl-suche]').oninput = malen; var zu = function () { m.remove(); if (fertig) fertig(); };
    m.querySelector('[data-zf-wahl-zu]').onclick = zu;
    m.addEventListener('keydown', function (e) { if (e.key === 'Escape') zu(); });
    malen(); m.querySelector('[data-zf-wahl-suche]').focus();
  }
  function zfZusammenfuehren(vonRaster) { return gesammelt(function () { return zfZusammenfuehren0(vonRaster); }); }
  async function zfZusammenfuehren0(vonRaster) {
    var liste0 = Array.isArray(vonRaster) ? vonRaster : null;
    if (!liste0 && (!zf.liste.length || zf.arbeit)) return false;
    var ok = false;
    if (!liste0) { zf.arbeit = true; zfZeichnen(); }
    try {
      var s = S(), DB = window.WFP.DB, quellen = {}, texte = {}, quellListe = liste0 || zf.liste, keys = Array.from(new Set(quellListe.map(function (e) { return e.qKey; })));
      for (var i = 0; i < keys.length; i++) {
        var q = keys[i]; quellen[q] = s.doc && s.doc.id === q && s.bytes ? s.bytes : await DB.getFile(q);
        try { texte[q] = await DB.get('texte', q); } catch (_) { texte[q] = null; }
      }
      var liste = quellListe.slice(), bytes = await window.WFPZusammen.seitenZusammenfuegen(quellen, liste, window.PDFLib, PROGRAMM());
      var name = 'Zusammengeführt – ' + liste[0].name + (keys.length > 1 ? ' + ' + (keys.length - 1) : '');
      var ordner = s.doc && (s.ordner || []).find(function (o) { return o.id === s.doc.folderId; });
      var neu = await K().importDateien([new File([bytes], name + '.pdf', { type: 'application/pdf' })], ordner ? ordner.name : null, { still: true });
      var d = neu && neu[0]; if (!d) throw new Error('Das neue Dokument wurde nicht angelegt.');
      // Seitentext und erkannten Text der Quellseiten mitnehmen (Scans ohne Textschicht werden so nicht neu gelesen)
      if (!alt('zfOhneText')) {
        var rec = null; try { rec = await DB.get('texte', d.id); } catch (_) {}
        var seiten = liste.map(function (e, k) { var t = texte[e.qKey]; return t && Array.isArray(t.seiten) && t.seiten[e.seite] && t.seiten[e.seite].length ? t.seiten[e.seite] : (rec && rec.seiten && rec.seiten[k]) || []; });
        var erkannt = []; liste.forEach(function (e, k) { var t = texte[e.qKey]; if (t && t.ocr && (t.ocr.erkannt || []).indexOf(e.seite) >= 0) erkannt.push(k); });
        await DB.put('texte', Object.assign({}, rec || { id: d.id, v: 1 }, { id: d.id, seiten: seiten }, erkannt.length ? { ocr: Object.assign({}, rec && rec.ocr, { erkannt: erkannt }) } : {}));
        if (K().suche && K().suche.TEXTE) K().suche.TEXTE.delete(d.id);
      }
      if (!liste0) { zf.liste = []; zf.ergebnis = name; zf.ergebnisId = d.id; zfMerken(); }
      window.__wppZusammenStand = { id: d.id, seiten: liste.length };
      // Der Import liest die Datei neu ein; was das Speichern zu ihr gemeldet hat, geht hier an das neue Dokument
      var rg = window.WFPPdfRein && window.WFPPdfRein.grundVon(bytes); if (rg && window.WPPPdfRein) await window.WPPPdfRein.vermerken(d.id, rg);
      meldung(mitRest('„' + name + '“ liegt in der Bibliothek – das Original bleibt unverändert.', d.id)); ok = true;
    } catch (e) { console.error(e); meldung('⚠️ ' + (e.message || e)); }
    finally { if (!liste0) { zf.arbeit = false; zfZeichnen(); } }
    return ok;
  }
  function zfZeichnen() {
    var ed = $('sc-ed'); if (!ed || !window.WFPZusammen) return;
    var s = S(), auf = zf.offen && ed.classList.contains('on') && s && s.doc;
    if (!auf) { if (zfEl) zfEl.hidden = true; ed.style.setProperty('--wpp-zf-r', '0px'); ed.style.setProperty('--wpp-zf-u', '0px'); seitenGriffe(); werkzeugeZeigen(); var fl = $('edFlaeche'); if (fl && ed.classList.contains('on')) { var bw = Math.round(fl.clientWidth); if (bw !== lageMessen.breite) { lageMessen.breite = bw; window.dispatchEvent(new Event('resize')); } } return; }
    if (!zfEl) { zfEl = document.createElement('aside'); zfEl.id = 'wppZusammen'; ed.appendChild(zfEl); }
    zfEl.hidden = false; zfEl.dataset.klasse = klasse();
    window.WFPZusammen.zeichnen(zfEl, {
      eintraege: zf.liste, bild: zfBild,
      onAblegen: zfAblegen, onVerschieben: function (id, vor) { zfAblegen({ art: 'eintrag', id: id }, vor); },
      onEntfernen: function (id) { if (alt('zfEntfernenTot')) return; zf.liste = window.WFPZusammen.zfEntfernen(zf.liste, id); zfMerken(); zfZeichnen(); },
      onAnsehen: zfAnsehen, onZusammenfuehren: function () { zfZusammenfuehren(); }, onSchliessen: function () { zusammenUmschalten(false); },
      onTeilen: function () { if (zf.ergebnisId) teilenFragen([zf.ergebnisId], document.activeElement); }, onOeffnen: function () { if (zf.ergebnisId) K().oeffneDok(zf.ergebnisId); },
      onPdfWaehlen: function () { zfBibliothek(); }, arbeit: zf.arbeit, ergebnis: zf.ergebnis,
      zu: zf.zu && klasse() === 'schmal', onKlappen: klasse() === 'schmal' ? function () { zf.zu = !zf.zu; zfMerken(); zfZeichnen(); } : null
    });
    seitenGriffe(); werkzeugeZeigen(); zfLage();
  }
  /* Platz: breit rechts zwischen Seite und Leiste, schmal unten über dem Fuß. Die Seite rückt (nichts liegt über dem Text). */
  function zfLage() {
    var ed = $('sc-ed'), fl = $('edFlaeche'); if (!zfEl || zfEl.hidden || !fl) return;
    var fuss = $('edFuss'), fh = fuss && getComputedStyle(fuss).display !== 'none' ? fuss.offsetHeight : 0;
    if (klasse() === 'schmal') {
      var h = zf.zu ? Math.round(2.75 * 16) : Math.round(Math.min(ed.clientHeight * 0.45, 330));
      zfEl.style.cssText = 'left:0;right:var(--wpp-pl-r,0px);bottom:' + fh + 'px;height:' + h + 'px;top:auto;width:auto';
      ed.style.setProperty('--wpp-zf-r', '0px'); ed.style.setProperty('--wpp-zf-u', alt('zfUeberdeckt') ? '0px' : h + 'px');
      spaeter(leisteLage);
    } else {
      var b = Math.round(Math.min(300, ed.clientWidth * 0.3)), r = parseFloat(getComputedStyle(ed).getPropertyValue('--wpp-pl-r')) || 0;
      zfEl.style.cssText = 'top:' + fl.offsetTop + 'px;height:' + (fl.offsetHeight + (parseFloat(getComputedStyle(ed).getPropertyValue('--wpp-unter-u')) || 0)) + 'px;right:' + r + 'px;width:' + b + 'px;left:auto;bottom:auto';
      ed.style.setProperty('--wpp-zf-u', '0px'); ed.style.setProperty('--wpp-zf-r', alt('zfUeberdeckt') ? '0px' : (b + 8) + 'px');
    }
    var bw = Math.round(fl.clientWidth); if (bw !== lageMessen.breite) { lageMessen.breite = bw; window.dispatchEvent(new Event('resize')); }
  }
  /* An jeder Seite (solange der Container offen ist): ⠿ ziehen oder ＋ tippen legt die Seite in den Container. */
  function seitenGriffe() {
    var an = zf.offen && $('sc-ed').classList.contains('on');
    document.querySelectorAll('#seiten > .seite').forEach(function (el) {
      var g = el.querySelector(':scope > .wpp-zf-seite');
      if (!an) { if (g) g.remove(); return; }
      if (g) return;
      var i = +el.dataset.i; g = document.createElement('span'); g.className = 'wpp-zf-seite';
      g.innerHTML = '<span class="zf-griff" data-zf-seite-griff="' + i + '" title="In den Container ziehen (Finger: lange drücken)">⠿</span><button type="button" class="zf-klein" data-zf-seite-dazu="' + i + '" aria-label="Seite ' + (i + 1) + ' in den Container">＋</button>';
      g.querySelector('[data-zf-seite-dazu]').onclick = function () { zfAblegen({ art: 'seite', qKey: S().doc.id, seite: i }, null); };
      g.querySelector('[data-zf-seite-griff]').addEventListener('pointerdown', function (e) { if (!window.WFPZiehen) return; e.stopPropagation(); WFPZiehen.anfangen(e, 'Seite ' + (i + 1), function (ziel, unter, x, y) { if (ziel && ziel.dataset.zfZiel === 'container') zfAblegen({ art: 'seite', qKey: S().doc.id, seite: i }, WFPZiehen.zielVor(unter, y)); }); });
      el.appendChild(g);
    });
  }
  /* Aus „Stapel prüfen“: die abgelegten Briefe ganz in den Container, den ersten öffnen. */
  async function zusammenMit(ids) {
    ids = (ids || []).filter(Boolean); if (!ids.length) return;
    ids.forEach(function (id) { zfAblegen({ art: 'pdf', qKey: id }, null); });
    zf.offen = true; zf.zu = false; zfMerken();
    var s = S(); if (!(s.doc && ids.indexOf(s.doc.id) >= 0)) await K().oeffneDok(ids[0]);
    zfZeichnen();
  }

  /* ---------- Anschluss: Editor geöffnet / Seiten neu gezeichnet ---------- */
  var spaeter = function (f) { requestAnimationFrame(function () { requestAnimationFrame(f); }); };
  var letzteId = null;
  /* Dokument gewechselt oder Editor verlassen: nichts vom alten Dokument bleibt bedienbar (Hinweis, Seitenraster, gehaltener Stand). */
  function altesWeg() { rueckWeg(); letzterStand = null; var r = $('wppSeiten'); if (r && !alt('rasterBleibt')) { if (r.schliessen) r.schliessen(); else r.remove(); } }
  /* Beim Dokumentwechsel sofort aufräumen, nicht erst zwei Bilder später: Wer gleich auf „Ausfüllen“ tippt, dem ging die Leiste sonst auf und
     sofort wieder zu (Emulator, API 36, 22.12.2026). */
  function wechselPruefen() {
    var s = S(); if (!s || !s.doc) return;
    if (s.doc.id !== letzteId) { altesWeg(); if (!alt('unterleisteBleibt')) { menueZu(); unterZu(); } letzteId = s.doc.id; void window.WPPLuecken(letzteId); jetzt = 0; miniSchluessel = ''; felderAn = false; if (kopf) { kopf.classList.remove('wpp-zustand-auf'); kopf.classList.remove('wpp-such-auf'); } if (marker) { markModus(null); } }
  }
  /* Beim Öffnen Platz nehmen, BEVOR der Kern zum ersten Mal zeichnet (native-fenster.js ruft hier direkt davor). Vorher kam die Leiste zwei Bilder später,
     die Seiten wurden nach 250 ms schmaler neu gezeichnet, und ein Tipp in ein Feld ging in diesem Augenblick daneben: kein Cursor, keine Tastatur. */
  function platzVorab() {
    var ed = $('sc-ed'); if (gast || !leiste || !ed || !ed.classList.contains('on') || ed.style.getPropertyValue('--wpp-pl-r')) return;
    niedrigPruefen(); lageMessen();
  }
  function nachZeichnen() {
    var s = S(); if (!s || !s.doc) return;
    wechselPruefen();
    niedrigPruefen(); titelZeigen(); zustandZeigen(); zfZeichnen(); seiteZeigen(); minisBauen(); werkzeugeZeigen(); lageMessen();
    if (marker) marker.neu().then(function () { var fz = $('wppFilter'); if (fz && fz.malen) fz.malen(); });
  }
  function start() {
    if (!$('sc-ed') || !$('seiten')) return;
    kopfBauen(); leisteBauen(); markBinden(); exportAnschliessen(); fundeBeobachten(); stricheMitLoeschen(); stricheNachtragen();
    new MutationObserver(function () { if (!alt('wechselSpaet')) wechselPruefen(); spaeter(nachZeichnen); }).observe($('seiten'), { childList: true });
    new MutationObserver(function () { if ($('sc-ed').classList.contains('on')) { if (!alt('wechselSpaet')) wechselPruefen(); spaeter(nachZeichnen); } else { altesWeg(); if (marker && marker.aktiv) markModus(null); felderAn = false; felderZeigen(); menueZu(); unterZu(); niedrigPruefen(); leisteLage(); zfZeichnen(); } }).observe($('sc-ed'), { attributes: true, attributeFilter: ['class'] });
    /* Zurück-Geste im Seitenraster: zurück zur Einzelansicht, nicht in die Bibliothek. Dieser Zuhörer steht vor dem des Kerns; der Eintrag
       „Dokument“ im Verlauf wird gleich wieder angelegt. */
    window.addEventListener('popstate', function (e) {
      var ra = $('wppSeiten'); if (!ra || location.hash === '#dok' || !$('sc-ed').classList.contains('on') || alt('rasterNurFertig')) return;
      e.stopImmediatePropagation(); history.pushState({ ed: 1 }, '', '#dok'); ra.fertig();
    }, true);
    window.addEventListener('resize', function () { niedrigPruefen(); leisteBauen(); angeordnet === kopfKlasse() || anordnen(); if (gast && unter) leisteLage(); /* Tafel des Scanners im selben Bild an ihren Platz: rechnet das Gerät gerade, läge sie sonst lange auf der Seitenleiste */ spaeter(lageMessen); });
    document.addEventListener('wpp:ocr', werkzeugeZeigen);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { spaeter(leisteLage); });
    new MutationObserver(function () { leisteBauen(); titelZeigen(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    // OCR-Knopf der Kopfleiste und Moduswechsel des Kerns: nach jedem Tipp den Zustand der Werkzeuge nachziehen
    document.addEventListener('click', function () { setTimeout(werkzeugeZeigen, 0); }, true);
    document.addEventListener('pointerup', function () { setTimeout(felderZeigen, 0); }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  /* ---------- Weitergeben: Fest · Ausfüllbar · Text durchsuchbar (HS-WPP für Klaus, Variante A) ----------
     „Fest“ mit Textschicht = Weg des Kerns (edTeilen). Sonst baut die Hülle die Datei mit dem Exporter des Kerns (WFP.Export.exportieren),
     ergänzt ein echtes leeres Unterschriftsfeld (/Sig – der Exporter lässt leere Unterschriften weg) und teilt über navigator.share –
     in der App bietet das zuerst die Pro-Apps an; die Herkunft (welches Dokument) geht über __wfpdf.ausgabeHerkunft mit. */
  var ausgabe = { form: 'fest', text: true, docId: null }, herkunft = new WeakMap(), letzteAusgabe = null;
  var GRUND = {
    keine: 'Der Text gehört zum PDF selbst – es gibt keine eigene Textschicht zum Weglassen.',
    alt: 'Älteres Dokument: die Fassung ohne Textschicht wurde nicht aufgehoben.',
    geaendert: 'Seit der Texterkennung geändert (z. B. markiert oder Seiten gedreht) – ohne Textschicht nicht mehr möglich.',
    fehlt: 'Die Fassung ohne Textschicht fehlt (z. B. nach dem Zurückholen einer Sicherung).',
    felder: 'Dieses Dokument hat keine Felder zum Ausfüllen.'
  };
  function ausgabeZeileHtml() {
    var s = S(), d = s && s.doc; if (d && ausgabe.docId !== d.id) ausgabe = { form: 'fest', text: true, docId: d.id };
    return '<div class="wpp-ausgabe-wahl" role="group" aria-label="' + esc(T('So weitergeben')) + '" data-ausgabe-wahl>' +
      '<span class="wpp-aw-segment" role="radiogroup" aria-label="' + esc(T('Form')) + '"><button type="button" class="wpp-aw" role="radio" data-ausgabe-form="fest">' + esc(T('Fest')) + '</button><button type="button" class="wpp-aw" role="radio" data-ausgabe-form="ausfuellbar">' + esc(T('Ausfüllbar')).replace('Ausfüllbar', 'Ausfüll\u00adbar') + '</button></span>' +
      '<label class="wpp-aw-text"><input type="checkbox" data-ausgabe-text> ' + esc(T('Text durchsuchbar')).replace('durchsuchbar', 'durch\u00adsuchbar') + '</label>' +
      '<button type="button" class="wpp-aw-info" data-ausgabe-info aria-label="' + esc(T('Erklärung')) + '" title="' + esc(T('Fest: Einträge stehen fest auf der Seite. Ausfüllbar: echte Formularfelder (auch ein leeres Unterschriftsfeld), die andere weiter ausfüllen können. Text durchsuchbar: die unsichtbare Textschicht der Texterkennung geht mit.')) + '">ⓘ</button></div>';
  }
  function ausgabeZeileMalen(z) {
    if (!z) return; z.querySelectorAll('[data-ausgabe-form]').forEach(function (b) { var an = b.dataset.ausgabeForm === ausgabe.form; b.setAttribute('aria-pressed', String(an)); b.setAttribute('aria-checked', String(an)); });
    var c = z.querySelector('[data-ausgabe-text]'); if (c) c.checked = ausgabe.text;
  }
  async function ausgabeZeileBinden(u) {
    var z = u.querySelector('[data-ausgabe-wahl]'); if (!z) return;
    z.querySelectorAll('[data-ausgabe-form]').forEach(function (b) { b.onclick = function () { if (b.disabled) return; ausgabe.form = b.dataset.ausgabeForm; ausgabeZeileMalen(z); }; });
    var c = z.querySelector('[data-ausgabe-text]'); c.onchange = function () { ausgabe.text = c.checked; ausgabeZeileMalen(z); };
    z.querySelector('[data-ausgabe-info]').onclick = function () { meldung(this.title); };
    ausgabeZeileMalen(z);
    var s = S(), d = s && s.doc; if (!d) return;
    var af = z.querySelector('[data-ausgabe-form="ausfuellbar"]');
    if (!(d.fields || []).length && !alt('ausfuellbarImmer')) { af.disabled = true; af.title = T(GRUND.felder); if (ausgabe.form === 'ausfuellbar') ausgabe.form = 'fest'; }
    var o = window.WPPOcr && window.WPPOcr.ohneTextschicht ? await window.WPPOcr.ohneTextschicht(d, s.bytes) : { grund: 'keine' };
    if (!o.bytes && !alt('textImmerFrei')) { c.disabled = true; ausgabe.text = true; var l = c.closest('label'); l.title = T(GRUND[o.grund] || ''); l.dataset.grund = o.grund; l.classList.add('aus'); }
    ausgabeZeileMalen(z);
  }
  function herkunftAnschliessen() {
    var k = K(); if (!k || !k.ausgabeHerkunft || k.ausgabeHerkunft.__wpp || alt('ohneHerkunft')) return;
    var orig = k.ausgabeHerkunft;
    k.ausgabeHerkunft = function (file) { var a = orig(file); return a && a.length ? a : (herkunft.get(file) || []).slice(); };
    k.ausgabeHerkunft.__wpp = true;
  }
  /* Echtes leeres Unterschriftsfeld (/FT /Sig) an der Stelle jedes unausgefüllten Unterschrift-Felds, mit sichtbarem Rahmen. */
  /* Feld und Widget zusammenlegen, wenn ein Feld genau ein Widget hat (PDF 1.7, 12.7.3.1 „merged“). pdf-lib legt beide getrennt an;
     pdf.js 3.x schreibt beim Speichern den Wert dann ins Widget, andere Programme lesen ihn am Feld – zusammengelegt lesen alle dasselbe. */
  function feldWidgetZusammen(pdf) {
    if (alt('getrennt')) return;
    var L = window.PDFLib, N = L.PDFName.of, ctx = pdf.context, form = pdf.getForm(), felder = form.acroForm.getAllFields();
    var tausch = new Map();
    felder.forEach(function (paar) {
      var f = paar[0], ref = paar[1], kids = f.dict.lookup(N('Kids')); if (!kids || kids.size() !== 1) return;
      var wRef = kids.get(0), w = ctx.lookup(wRef); if (!w || !w.get || String(w.get(N('Subtype'))) !== '/Widget') return;
      w.entries().forEach(function (e) { var k = String(e[0]); if (k !== '/Parent' && k !== '/V' && k !== '/T' && k !== '/FT' && k !== '/Ff' && k !== '/DA') f.dict.set(e[0], e[1]); });
      f.dict.delete(N('Kids')); tausch.set(String(wRef), ref);
    });
    if (!tausch.size) return;
    pdf.getPages().forEach(function (pg) {
      var annots = pg.node.Annots(); if (!annots) return;
      for (var i = 0; i < annots.size(); i++) { var r = annots.get(i), neu = tausch.get(String(r)); if (neu) annots.set(i, neu); }
    });
    tausch.forEach(function (_, wRef) { var m = /^(\d+) (\d+) R$/.exec(wRef); if (m) ctx.delete(L.PDFRef.of(+m[1], +m[2])); });
  }
  async function sigFelder(bytes, d, maße) {
    var L = window.PDFLib, pdf = await L.PDFDocument.load(bytes, { ignoreEncryption: true }), form = pdf.getForm(), ctx = pdf.context, seiten = pdf.getPages(), lage = maße || d.pages;
    feldWidgetZusammen(pdf);
    var leer = alt('ohneSig') ? [] : (d.fields || []).filter(function (f) { return f.type === 'unterschrift' && !f.value; });
    var namen = new Set(form.getFields().map(function (x) { return x.getName(); }));
    leer.forEach(function (f) {
      var info = lage[f.page], page = seiten[f.page]; if (!info || !page) return;
      var inv = window.WFP.Export.invert(info.t), W = info.w, H = info.h;
      var u = f.x / 100 * W, v = f.y / 100 * H, bw = f.w / 100 * W, bh = f.h / 100 * H;
      var ecken = [inv(u, v), inv(u + bw, v), inv(u, v + bh), inv(u + bw, v + bh)];
      var xs = ecken.map(function (e) { return e[0]; }), ys = ecken.map(function (e) { return e[1]; });
      var x1 = Math.min.apply(null, xs), y1 = Math.min.apply(null, ys), x2 = Math.max.apply(null, xs), y2 = Math.max.apply(null, ys), w = x2 - x1, h = y2 - y1;
      var basis = String(f.label || 'Unterschrift').replace(/[.\[\]]/g, ' ').trim() || 'Unterschrift', name = basis, n = 2; while (namen.has(name)) name = basis + '_' + (n++); namen.add(name);
      var ap = ctx.register(ctx.stream('q 0.97 0.98 1 rg 0 0 ' + w.toFixed(2) + ' ' + h.toFixed(2) + ' re f 0.45 0.58 0.9 RG 0.6 w 0.3 0.3 ' + (w - 0.6).toFixed(2) + ' ' + (h - 0.6).toFixed(2) + ' re S Q',
        { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, w, h] }));
      var widget = ctx.register(ctx.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: L.PDFString.of(name), TU: L.PDFString.of(f.label || 'Unterschrift'), Rect: [x1, y1, x2, y2], F: 4, P: page.ref, AP: { N: ap } }));
      page.node.addAnnot(widget); form.acroForm.addField(widget);
    });
    return pdf.save({ updateFieldAppearances: false });
  }
  /* Der Exporter des Kerns lässt leere Unterschriften weg und meldete trotzdem Erfolg (Klaus' Liste, 22.12.2026). Darum hier, an der einen Stelle,
     durch die JEDE Ausgabe geht: „PDF ausgeben“ (Ausfüllbar, Leere Vorlage), Ordner als ZIP oder Teilen, Weitergeben, „Als Bilder ausgeben“.
     In der leeren Vorlage bleibt auch ein schon unterschriebenes Feld ein leeres Unterschriftsfeld. */
  var sigLage = null;
  function exportAnschliessen() {
    var E = window.WFP && window.WFP.Export; if (!E || !E.exportieren || E.exportieren.__wppSig || alt('sigNurTeilen')) return;
    var kern = E.exportieren;
    E.exportieren = async function (d, bytes, modus) {
      var r = await kern.apply(this, arguments); if ((modus !== 'ausfuellbar' && modus !== 'vorlage') || !(d.fields || []).length) return r;
      try { r.bytes = await sigFelder(r.bytes, modus === 'vorlage' ? Object.assign({}, d, { fields: d.fields.map(function (f) { return f.type === 'unterschrift' ? Object.assign({}, f, { value: '' }) : f; }) }) : d, sigLage); }
      catch (e) { console.error('Unterschriftsfeld', e); if (d.fields.some(function (f) { return f.type === 'unterschrift' && (!f.value || modus === 'vorlage'); })) r.hinweise = (r.hinweise || []).concat('Das leere Unterschriftsfeld ließ sich nicht einsetzen.'); }
      return r;
    };
    E.exportieren.__wppSig = true;
  }
  /* Schrift für Einträge außerhalb der PDF-Standardschrift (HS-WPP: die App ist auch russisch/arabisch):
     kyrillisch/griechisch → Noto Sans des Kerns (WFP.Uebersetzung.schriftLaden, lädt auch fontkit), arabisch → Noto Sans Arabic der Hülle
     (native/schriften, OFL). Der Exporter des Kerns nimmt EINE zusätzliche Schrift: Arabisch hat Vorrang (benannte Grenze: ein Dokument mit
     kyrillischen UND arabischen Einträgen). fontkit formt die arabischen Buchstaben beim Zeichnen (pdf-lib nutzt font.layout). */
  var ARABISCH = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/, arabSchrift = null;
  function schriftBedarf(d) {
    var werte = (d.fields || []).filter(function (f) { return typeof f.value === 'string' && f.value; }).map(function (f) { return f.value; });
    if (werte.some(function (v) { return ARABISCH.test(v); })) return 'arabisch';
    if (werte.some(function (v) { return /[^\u0000-\u024F\u2000-\u206F€]/.test(v); })) return 'unicode';
    return null;
  }
  async function schriftFuer(bedarf) {
    if (!bedarf || alt('ohneSchrift')) return null;
    var U = window.WFP && window.WFP.Uebersetzung, noto = null;
    try { noto = await U.schriftLaden('vendor/'); } catch (e) { console.warn('Schrift', e); }
    if (bedarf !== 'arabisch') return noto;
    if (!arabSchrift) { var r = await fetch('native/schriften/NotoSansArabic-Regular.ttf'); if (!r.ok) throw new Error('Arabische Schrift lädt nicht (' + r.status + ')'); arabSchrift = new Uint8Array(await r.arrayBuffer()); }
    return arabSchrift;
  }
  /* „Als Bilder ausgeben“: gebaut vom Kern, Seiten neu als Bild (nachweislich saubere bleiben). Danach stehen gedrehte Seiten aufrecht,
     darum Maße und Lage der Unterschriftsfelder neu aus der fertigen Datei. Arabisch kann der Kern nicht schreiben: dort das schon ausgefüllte PDF zu Bildern. */
  async function alsBilder(d, bytes, fertig, bedarf, form) {
    var W = window.WFP;
    if (bedarf === 'arabisch' && form === 'fest') return (await W.ausgabeAlsBilder(Object.assign({}, d, { fields: [] }), fertig, 'original')).bytes;
    // Gedrehte Seiten stehen danach aufrecht; der Kern gibt dem Exporter die neuen Maße mit, die Unterschriftsfelder sitzen damit richtig
    sigLage = alt('sigAlteLage') ? d.pages : null;
    try { return (await W.ausgabeAlsBilder(d, bytes, form === 'ausfuellbar' ? 'ausfuellbar' : 'fest')).bytes; } finally { sigLage = null; }
  }
  /* Vor dem Ausgeben: fehlende Seitenangaben holen (Kern 1.2.20 lässt solche Dokumente gelten). Ohne sie ließe der Exporter jeden Eintrag weg. Die Liste der
     Bibliothek kann dabei neu geladen worden sein, darum danach neu nehmen; steht es nur im Datensatz, gilt der. */
  async function mitSeiten(d) {
    if (d.pages && d.pages.length) return d;
    await window.WPPLuecken(d.id); d = docsZu([d.id])[0] || d;
    if (!d.pages || !d.pages.length) { var x = await window.WFP.DB.get('docs', d.id); d.pages = x && Array.isArray(x.pages) ? x.pages : []; }
    if (!d.pages.length) throw new Error('Die Seiten von „' + (d.name || '') + '“ ließen sich nicht lesen.');
    return d;
  }
  /* Was in der Ausgabe fehlt oder anders ist, steht VOR dem Teilen da wie im Kern: danach überdeckte es die Meldung der App. liste = [{ name, hinweise }] → true = weiter */
  var ohneRestSatz = function (l) { return (l || []).filter(function (x) { return !(window.WFP.PdfRein && x.includes(window.WFP.PdfRein.WARNUNG)); }); };   // dafür gibt es die eigene Frage
  function hinweisFrage(liste) {
    liste = liste.filter(function (e) { return e.hinweise.length; }); if (!liste.length) return Promise.resolve(true);
    return new Promise(function (fertig) {
      var g = document.createElement('div'), vorher = document.activeElement; g.className = 'dlg-grund wpp-ausgabe-hinweise';
      g.innerHTML = '<div class="dlg" role="dialog" aria-modal="true"><h2>Vor dem Weitergeben</h2>' + liste.map(function (e) { return (e.name ? '<p data-kein-ue><b>' + esc(e.name) + '</b></p>' : '') + e.hinweise.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join(''); }).join('') +
        '<div class="zeile"><button type="button" class="knopf" data-n>Abbrechen</button><button type="button" class="knopf" data-ja>Trotzdem weitergeben</button></div></div>';
      var zu = function (ja) { g.remove(); document.removeEventListener('keydown', taste, true); if (vorher && vorher.isConnected && vorher.focus) vorher.focus({ preventScroll: true }); fertig(ja); }, taste = function (e) { if (e.key === 'Escape') { e.stopPropagation(); zu(false); } };
      g.querySelector('[data-n]').onclick = function () { zu(false); }; g.querySelector('[data-ja]').onclick = function () { zu(true); }; g.addEventListener('click', function (e) { if (e.target === g) zu(false); }); document.addEventListener('keydown', taste, true);
      ($('modals') || document.body).append(g); g.querySelector('[data-n]').focus();
    });
  }
  /* Baut die Datei eines Dokuments (→ { bytes, hinweise }): ausfüllbar oder fest. ohne = ohne den verdeckten Originaltext (Seiten werden dort zu Bildern, Weg des Kerns) */
  async function dateiBauen(d, bytes, form, ohne) {
    var W = window.WFP, bedarf = schriftBedarf(d), werte = (d.fields || []).some(function (f) { return f.value != null && f.value !== '' && f.value !== false; });
    if (form === 'ausfuellbar' && ohne && W.ausgabeOhneOriginal) {
      if (bedarf === 'arabisch') throw new Error('Ohne den verdeckten Text geht es mit arabischen Einträgen nicht.');
      return W.ausgabeOhneOriginal(d, bytes, 'ausfuellbar');
    }
    var opt = { schrift: await schriftFuer(bedarf), unicodeFelder: false }, fk = window.fontkit, create = fk && fk.create;
    /* Arabisch: Noto zerlegt Buchstaben mit Punkten über „ccmp“ in Grundform + Punkte und setzt die Punkte per GPOS – pdf-lib zeichnet ohne
       GPOS, die Punkte stünden daneben. Ohne „ccmp“ bleiben die fertigen Buchstaben mit Punkten (Formung init/medi/fina bleibt). */
    if (bedarf === 'arabisch' && create && !alt('mitCcmp')) fk.create = function () { var f = create.apply(fk, arguments), lay = f.layout; f.layout = function (t, feat) { var m = Array.isArray(feat) ? feat.reduce(function (o, k) { o[k] = true; return o; }, {}) : Object.assign({}, feat || {}); m.ccmp = false; return lay.call(f, t, m); }; return f; };
    try {
      if (form === 'ausfuellbar' && !alt('ausfuellbarFest')) { var r = await W.Export.exportieren(d, bytes, 'ausfuellbar', opt); if (!W.Export.exportieren.__wppSig) r.bytes = await sigFelder(r.bytes, d); return r; }
      return werte ? await W.Export.exportieren(d, bytes, 'fest', opt) : { bytes: bytes, hinweise: [] };
    } finally { if (create) fk.create = create; }
  }
  /* Teilen mit einem frischen Tipp; hat das Bauen ihn verbraucht (Browser), teilt ein neuer die fertigen Dateien. → true = geteilt oder abgegeben */
  async function dateienTeilen(files, titel, spaeter) {
    var teilbar = false; try { teilbar = !!(navigator.canShare && navigator.canShare({ files: files })); } catch (_) {}
    if (!teilbar) { files.forEach(function (file) { var a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); }); return true; }
    var teilen = function () { return navigator.share({ files: files, title: titel }); };
    try { await teilen(); return true; } catch (e) { if (!e || e.name !== 'NotAllowedError') throw e; K().dlg.toast(spaeter, { text: 'Jetzt teilen', tun: function () { teilen().catch(function () {}); } }); return false; }
  }
  var dateiName = function (d) { return String(d.name || 'Dokument').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '_'); };
  var verdeckt = function (d) { return window.WFP.verdeckterText ? window.WFP.verdeckterText(d, 'ausfuellbar') : ''; };
  function weitergebenFehler(e) { if (e && (e.name === 'AbortError' || e.wppGemeldet)) return; console.error(e); meldung('⚠️ Weitergeben fehlgeschlagen: ' + (e.message || e)); }
  async function weitergeben(wie, wahl) {
    var s = S(), d = s && s.doc; if (!d || !s.bytes) return;
    herkunftAnschliessen();
    if (ausgabe.docId !== d.id) ausgabe = { form: 'fest', text: true, docId: d.id };
    // Die Wahl im Kopf gilt für diesen Tipp; „Text durchsuchbar“ gehört zur Zeile in der Werkzeugleiste
    var form = wahl ? wahl.form : ausgabe.form, mitText = wahl ? true : ausgabe.text, bedarf = schriftBedarf(d);
    // Der Kern kann kyrillisch (Noto Sans), aber nicht arabisch – arabische Einträge gehen immer über die Hülle
    if (form === 'fest' && mitText && bedarf !== 'arabisch' && !alt('immerHuelle')) { klick('edTeilen'); return; }
    try {
      var bytes = s.bytes; d = await mitSeiten(d);
      if (!mitText) { var o = await window.WPPOcr.ohneTextschicht(d, bytes); if (!o.bytes) { meldung(GRUND[o.grund] || 'Ohne Textschicht nicht möglich.'); return; } bytes = o.bytes; }
      var v = form === 'ausfuellbar' ? verdeckt(d) : '', ohne = !!v && (wahl && wahl.ohne != null ? wahl.ohne : d.verdecktWahl === 'ohne');
      var gebaut = await dateiBauen(d, bytes, form, ohne), r = gebaut.bytes, name = dateiName(d) + '.pdf', rein = window.WPPPdfRein, bilder = false;
      if (rein && !alt('ohneRestFrage')) {
        var frage = await rein.frageAusgabe([{ id: d.id, doc: d, name: d.name, bytes: r === bytes ? bytes : r, m: 'original', neu: r !== bytes }]); if (!frage) return;
        if (frage === 'bilder') { r = await alsBilder(d, bytes, r, bedarf, form); bilder = true; if (rein.verdaechtig([{ id: null, bytes: r, neu: true }]).length) throw new Error('Auch als Bilder ließ sich das PDF nicht aufräumen.'); }
      }
      if (!await hinweisFrage([{ hinweise: ohneRestSatz(gebaut.hinweise) }])) return;
      var file = new File([r], name, { type: 'application/pdf' }); herkunft.set(file, [d.id]);
      letzteAusgabe = { wie: wie, form: form, text: mitText, name: name, bytes: r };
      if (await dateienTeilen([file], dateiName(d), bilder ? 'Fertig als Bilder.' : 'Fertig.') && v && !ohne) meldung(window.WFP.verdecktSatz(v));
    } catch (e) { weitergebenFehler(e); }
  }
  /* ---------- Teilen fragt bei Dokumenten mit Feldern: „Fest · Ausfüllbar“ (Klaus: „ausfüllbar weitergeleitet geht nicht“, 22.12.2026) ----------
     Im Kopf, an der Karte und bei gewählten Karten. Vorher ging still „Fest“ hinaus. Ohne Felder keine Frage. */
  var formWahl = null;
  function formWahlZu() { if (!formWahl) return; var f = formWahl; formWahl = null; f.el.remove(); document.removeEventListener('pointerdown', f.daneben, true); document.removeEventListener('keydown', f.taste, true); window.removeEventListener('resize', formWahlZu); if (f.anker && f.anker.isConnected && f.anker.focus) f.anker.focus({ preventScroll: true }); }
  function formFragen(anker, docs, fertig) {
    var war = formWahl && formWahl.anker === anker; formWahlZu(); if (war) return; // zweiter Tipp schließt
    var arten = docs.map(verdeckt).filter(Boolean), el = document.createElement('div'), n = docs.filter(function (d) { return (d.fields || []).length; }).length;
    el.id = 'wppFormWahl'; el.className = 'wpp-form-wahl'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', T('So weitergeben')); el.dataset.keinUe = ''; el.dir = spr() === 3 ? 'rtl' : 'ltr';
    var kn = function (form, w, satz) { return '<button type="button" data-form="' + form + '"><b>' + esc(T(w)) + '</b><span>' + esc(T(satz)) + '</span></button>'; };
    el.innerHTML = kn('fest', 'Fest', 'Einträge stehen fest auf der Seite.') + kn('ausfuellbar', 'Ausfüllbar', 'Andere können die Felder weiter ausfüllen.') +
      (docs.length > 1 && n < docs.length ? '<small>' + esc(T('Dokumente ohne Felder gehen unverändert mit.')) + '</small>' : '') +
      (arten.length ? '<label><input type="checkbox" data-ohne' + (docs.every(function (d) { return !verdeckt(d) || d.verdecktWahl === 'ohne'; }) ? ' checked' : '') + '> ' + esc(T('Ausfüllbar ohne den verdeckten Text')) + '</label><small>' + esc(T(window.WFP.verdecktSatz(arten[0]))) + '</small>' : '');
    document.body.appendChild(el);
    // Ein verborgener Knopf (Karten-Menü schon zu) hat keine Lage: dann an der Karte
    var ort = anker && anker.getClientRects && !anker.getClientRects().length && anker.closest ? anker.closest('.dok') : anker, a = ort && ort.getBoundingClientRect ? ort.getBoundingClientRect() : { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2 }, w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = clamp(a.right - w, 8, Math.max(8, innerWidth - w - 8)) + 'px'; el.style.top = clamp(a.bottom + 6 + h <= innerHeight - 8 ? a.bottom + 6 : a.top - h - 6, 8, Math.max(8, innerHeight - h - 8)) + 'px';
    var f = formWahl = { el: el, anker: anker, daneben: function (e) { if (!el.contains(e.target) && !(anker && anker.contains && anker.contains(e.target))) formWahlZu(); }, taste: function (e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); formWahlZu(); } } };
    document.addEventListener('pointerdown', f.daneben, true); document.addEventListener('keydown', f.taste, true); window.addEventListener('resize', formWahlZu);
    // Ohne await davor: das Teilen braucht genau diesen Tipp
    el.querySelectorAll('[data-form]').forEach(function (b) { b.onclick = function () { var c = el.querySelector('[data-ohne]'), wahl = { form: b.dataset.form, ohne: c ? c.checked : null }; formWahlZu();
      if (c && wahl.form === 'ausfuellbar' && window.WFP.verdecktMerken) window.WFP.verdecktMerken(docs.filter(verdeckt).map(function (d) { return d.id; }), wahl.ohne ? 'ohne' : 'mit'); fertig(wahl); }; });
    el.querySelector('[data-form]').focus({ preventScroll: true });
  }
  function teilenImKopf(anker) { var d = S() && S().doc; if (!d) return; if (!(d.fields || []).length || alt('kopfOhneFrage')) { weitergeben('teilen'); return; } formFragen(anker, [d], function (wahl) { weitergeben('teilen', wahl); }); }
  function docsZu(ids) { var s = S(), l = s && s.docs || []; return ids.map(function (id) { return s.doc && s.doc.id === id ? s.doc : l.find(function (d) { return d.id === id; }); }).filter(Boolean); }
  /* true = gefragt; false = nichts zu fragen, der Weg des Kerns gilt */
  function formNoetig(ids) { return !alt('bibOhneFrage') && docsZu(ids).some(function (d) { return (d.fields || []).length; }); }
  function teilenFragen(ids, anker) { if (!formNoetig(ids)) { K().dlg.teilenDocs(ids); return; } formFragen(anker, docsZu(ids), function (wahl) { if (wahl.form === 'fest') K().dlg.teilenDocs(ids); else ausfuellbarTeilen(ids, wahl.ohne); }); }
  async function ausfuellbarTeilen(ids, ohneWahl) {
    herkunftAnschliessen();
    try {
      var s = S(), liste = [], fehlt = [], namen = new Set(), rein = window.WPPPdfRein, satz = '';
      for (var d of docsZu(ids)) {
        var bytes = s.doc === d ? s.bytes : await window.WFP.DB.getFile(d.id); if (!bytes) { fehlt.push('„' + d.name + '“'); continue; }
        if ((d.fields || []).length) d = await mitSeiten(d);
        var v = verdeckt(d), ohne = !!v && (ohneWahl != null ? ohneWahl : d.verdecktWahl === 'ohne'), felder = !!(d.fields || []).length, gebaut = felder ? await dateiBauen(d, bytes, 'ausfuellbar', ohne) : { bytes: bytes, hinweise: [] }, r = gebaut.bytes;
        if (v && !ohne) satz = window.WFP.verdecktSatz(v);
        var name = dateiName(d), basis = name, k = 2; while (namen.has(name.toLowerCase())) name = basis + ' (' + (k++) + ')'; namen.add(name.toLowerCase());
        liste.push({ id: d.id, doc: d, name: d.name, datei: name + '.pdf', roh: bytes, bytes: r, felder: felder, hinweise: ohneRestSatz(gebaut.hinweise), m: 'original', neu: r !== bytes });
      }
      if (!liste.length) { meldung('⚠️ ' + (fehlt.length ? fehlt.join(', ') + ' hat keine Datei mehr.' : 'Nichts zu teilen.')); return; }
      if (rein && !alt('ohneRestFrage')) {
        var frage = await rein.frageAusgabe(liste); if (!frage) return;
        if (frage === 'bilder') for (var e of rein.verdaechtig(liste)) { e.bytes = e.felder ? await alsBilder(e.doc, e.roh, e.bytes, schriftBedarf(e.doc), 'ausfuellbar') : (await window.WFP.ausgabeAlsBilder(e.doc, e.roh, 'original')).bytes; if (rein.verdaechtig([{ id: null, bytes: e.bytes, neu: true }]).length) throw new Error('Auch als Bilder ließ sich das PDF nicht aufräumen.'); }
      }
      if (!await hinweisFrage(liste.map(function (e) { return { name: liste.length > 1 ? e.name : '', hinweise: e.hinweise }; }).concat(fehlt.length ? [{ name: '', hinweise: ['⚠️ ' + fehlt.join(', ') + ' hat keine Datei mehr – übersprungen.'] }] : []))) return;
      var files = liste.map(function (e) { var f = new File([e.bytes], e.datei, { type: 'application/pdf' }); herkunft.set(f, [e.id]); return f; });
      letzteAusgabe = { wie: 'bibliothek', form: 'ausfuellbar', text: true, name: liste[0].datei, bytes: liste[0].bytes, dateien: liste.map(function (e) { return { id: e.id, name: e.datei, bytes: e.bytes }; }) };
      var ok = await dateienTeilen(files, files.length === 1 ? files[0].name.replace(/\.pdf$/, '') : files.length + ' PDFs', 'Fertig.');
      if (ok && satz) meldung(satz);
    } catch (e) { weitergebenFehler(e); }
  }
  // Teilen an der Karte und bei gewählten Karten gehört dem Kern: vor ihm fragen, „Fest“ geht danach seinen Weg
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('#dokGitter .dok [data-teilen], [data-wahl-teilen]'); if (!b || b.disabled) return;
    var ids = b.hasAttribute('data-wahl-teilen') ? wahlIds() : [b.closest('.dok').dataset.id]; if (!formNoetig(ids)) return;
    e.preventDefault(); e.stopImmediatePropagation(); teilenFragen(ids, b);
  }, true);

  /* ---------- Zusammenführen aus der Bibliothek (Klaus über HS-WPP): Kachel im Feld und Karten in den Container ziehen ----------
     Die Karten zieht der Kern selbst (langer Druck / Mauszug, sammelt weitere Karten ein, Ziel sind die Ordner-Pillen). Solange er
     zieht (body.zieht), steht unten eine Ablage „Zusammenführen“; wer dort loslässt, legt alle gezogenen Karten in den Container. */
  function wahlIds() { var k = K(), w = k && k.dlg && k.dlg.WAHL; return w ? Array.from(w) : []; }
  function wahlBeenden() { var k = K(); try { if (k && k.dlg && k.dlg.wahlEnde) k.dlg.wahlEnde(); } catch (_) {} }
  function zfInhalt() { return Array.from(new Set(zf.liste.map(function (e) { return e.qKey; }))); }
  function zusammenWaehlen() {
    if (alt('kachelTot')) return;
    var ids = wahlIds();
    if (ids.length) { wahlBeenden(); zusammenMit(ids); return; }
    var ed = $('sc-ed'); if (ed && ed.classList.contains('on') && S().doc) { zusammenUmschalten(true); return; }
    if (zf.liste.length) { zusammenMit(zfInhalt()); return; }
    var gewaehlt = [];
    zfBibliothek(function (id) { gewaehlt.push(id); }, function () { if (gewaehlt.length) zusammenMit(gewaehlt); });
  }
  var ablage = null;
  function ablageZeigen(an) {
    var bib = $('sc-bib'); an = an && !!(bib && bib.classList.contains('on')) && !alt('ablageWeg');
    if (!an) { if (ablage) ablage.hidden = true; return; }
    if (!ablage) {
      ablage = document.createElement('div'); ablage.id = 'wppZfAblage'; ablage.className = 'wpp-zf-ablage'; ablage.dataset.keinUe = ''; ablage.setAttribute('aria-hidden', 'true');
      document.body.appendChild(ablage);
    }
    var n = zfInhalt().length;
    ablage.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h7v7H4zM13 13h7v7h-7zM11 7h4a2 2 0 012 2v4"/></svg><span>' + esc(T('Hier loslassen: Zusammenführen')) + '</span>' + (n ? '<small>' + esc(T(n + ' im Container')) + '</small>' : '');
    ablage.hidden = false; ablage.removeAttribute('data-ueber');
  }
  function ueberAblage(x, y) { if (!ablage || ablage.hidden) return false; var r = ablage.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
  new MutationObserver(function () { ablageZeigen(document.body.classList.contains('zieht')); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('pointermove', function (e) { if (ablage && !ablage.hidden) ablage.toggleAttribute('data-ueber', ueberAblage(e.clientX, e.clientY)); }, true);
  window.addEventListener('pointerup', function (e) {
    if (!ueberAblage(e.clientX, e.clientY)) return;
    var ids = wahlIds(); if (!ids.length) return;
    ids.forEach(function (id) { if (zfInhalt().indexOf(id) < 0) zfAblegen({ art: 'pdf', qKey: id }, null); });
    zf.offen = true; zfMerken();
    setTimeout(function () {
      wahlBeenden();
      var k = K(); if (k && k.dlg && k.dlg.toast) k.dlg.toast(ids.length + (ids.length === 1 ? ' Dokument' : ' Dokumente') + ' im Container (' + zfInhalt().length + ')', { text: 'Öffnen', tun: function () { zusammenMit(zfInhalt()); } });
    }, 0);
  }, true);

  window.WPPDokument = { platzVorab: platzVorab, leisteGast: leisteGast, leisteNeu: function () { werkzeugeZeigen(); leisteLage(); }, unterZu: unterZu, leisteOffen: function () { return offeneGruppe; }, zusammenMit: zusammenMit, zusammenWaehlen: zusammenWaehlen, weitergeben: weitergeben, sigFelder: sigFelder, letzteAusgabe: function () { return letzteAusgabe; }, get ausgabe() { return ausgabe; }, zusammenUmschalten: zusammenUmschalten, get zusammen() { return zf; }, zoomSetzen: zoomSetzen, aktZoom: aktZoom, breiteZoom: breiteZoom, seitenStuecke: seitenStuecke, zuSeite: zuSeite, seitenAnwenden: seitenAnwenden, seitenMitRueck: seitenMitRueck, anhaengen: anhaengen, bytesAblegen: bytesAblegen, meldung: meldung, markierenAus: function () { markModus(null); unterZu(); }, werkzeugeZeigen: werkzeugeZeigen, seitenDialog: seitenDialog, werkzeug: werkzeug,
    get jetzt() { return jetzt; }, get marker() { return marker; }, pos: function () { return JSON.parse(JSON.stringify(pos)); }, lageMessen: lageMessen, gedreht: gedreht };
})();
