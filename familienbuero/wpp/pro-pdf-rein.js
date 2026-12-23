/* PDFs ohne Reste schreiben (Datenschutz-Befund WPP-B3, HS-WPP 22.12.2026). Baustein, QUELLE IST DIESES REPO (Workflow PDF Pro); andere Apps übernehmen
 * die Datei byte-gleich (Prüfsumme: native/pro-pdf-rein-herkunft.json, Beschreibung docs/PDF-REIN.md). Reines Skript ohne DOM und ohne App-Bezug, läuft
 * in Seite, iframe und Worker (globalThis.WFPPdfRein) und als CommonJS-Modul.
 *   Befund: pdf-lib schreibt beim Speichern ALLES, was im Speicher liegt, auch was niemand mehr benutzt – gelöschte Seiten samt Text und Bild, Texte
 *   entfernter Notizen, alte Feldinhalte. Und copyPages (Zusammenführen, Aufteilen) zieht über Links, Formularfelder, Antworten auf Notizen und
 *   gemeinsame Ressourcen Teile weggelassener Seiten unsichtbar mit.
 *   Anschluss: Datei laden, fertig – vor ODER nach pdf-lib, auch doppelt. Danach schreibt jedes PDFDocument.save()/saveAsBase64() ohne Reste.
 *     Als Modul: speichernUmhuellen(pdfLib). Scheitert das Aufräumen, wird trotzdem gespeichert (nie Arbeit verlieren).
 *   WFPPdfRein.melden = function (grund, info) {}   beim SPEICHERN, je Grund einmal: 'rest' (Aufräumen gescheitert oder eine weggelassene Seite ist noch
 *     erreichbar) | 'gemeinsam' | 'verschluesselt'. info: { seiten, objekte, doc, fehler }. beiFehler(e) wird weiter gerufen (e.grund).
 *   reinigen(doc, pdfLib?) → bericht      ein geladenes Dokument aufräumen (macht save schon selbst)
 *   bytes(b, pdfLib?, { seiten, geaendert, herausgenommen, vorher }?) → { bytes, geaendert, grund, verdacht, bericht }
 *     (vorher: früher gemeldeter Grund, dann wird auch danach gesucht) prüft eine schon gespeicherte Datei und schreibt NIE irgendwohin; `b` bleibt unverändert, ohne Befund kommt dasselbe Objekt zurück.
 *   grundVon(bytes) → '' | grund | undefined   was save() zu genau diesen Bytes gemeldet hat; undefined = nicht hier gespeichert
 *     seiten: Seitenzahl, falls bekannt · geaendert: die App hat dieses Dokument verändert · herausgenommen: es besteht aus Seiten eines anderen.
 *     Neu geschrieben wird nur mit Beleg, dass etwas Inhaltliches zurückblieb: lose Seite, Notiz, Bild, Feldwert oder ein loser Strom mit Text, der nirgends
 *     mehr steht. Lose Technik (unbenutzte Schrift, leeres Erscheinungsbild, derselbe Text noch einmal) zählt nicht: Originale bleiben Byte für Byte.
 *     grund: '' | 'unterschrieben' | 'verschluesselt' | 'unlesbar' | 'gegenpruefung' | 'angehaengt' (fremde Datei mit
 *     angehängten Änderungen, darin noch frühere Seiten oder Inhalte) → NICHT bereinigt · 'gemeinsam' → bereinigt, aber in gemeinsamen
 *     Ressourcen kann noch ein Bild einer weggelassenen Seite liegen. Ist verdacht wahr, sagt die App es vor dem Weitergeben.
 *     Dateien, die nie eine unserer Apps geschrieben hat, bleiben Byte für Byte. Im Zweifel wird nichts weggenommen und das gesagt.  */
(function (welt, fabrik) {
  if (typeof module === 'object' && module.exports) { module.exports = fabrik(welt); return; }
  var da = welt.WFPPdfRein, neu = fabrik(welt); if (da && da.FASSUNG >= neu.FASSUNG) return;   // doppelt geladen: die neuere Fassung gilt
  if (da) { neu.beiFehler = da.beiFehler; neu.melden = da.melden || null; ['beiFehler', 'melden', 'letzter'].forEach(function (k) { try { Object.defineProperty(da, k, { configurable: true, get: function () { return neu[k]; }, set: function (v) { neu[k] = v; } }); } catch (_) {} }); }   // wer die ältere hält, spricht mit der neuen
  welt.WFPPdfRein = neu; neu.einhaengen();
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this, function (welt) {
  'use strict';
  var FASSUNG = 9, EIGEN = /pdf-lib|wpp-mark-|Workfl|Familienakte|Familienb|Datei-Organizer|Private Akte|Private Brain|BookLedger/i, API;
  var bibliothek = function (L) { return L || welt.PDFLib; };

  /* Alles, was von den Wurzeln aus erreichbar ist (Verweise als Menge); tun(behaelter) sieht jedes Wörterbuch und jede Liste einmal */
  function erreichbar(ctx, L, wurzeln, tun, jedes) {
    var gesehen = new Set(), innen = new Set(), offen = wurzeln.slice(); while (offen.length) { var o = offen.pop(); if (!o) continue;
      if (o instanceof L.PDFRef) { if (!gesehen.has(o)) { gesehen.add(o); offen.push(ctx.lookup(o)); } continue; } if (jedes) jedes(o);
      if (L.PDFInvalidObject && o instanceof L.PDFInvalidObject) { if (!innen.has(o)) { innen.add(o); roheVerweise(o, L).forEach(function (x) { offen.push(x); }); } continue; }
      var behaelter = o instanceof L.PDFArray || o instanceof L.PDFDict ? o : o.dict instanceof L.PDFDict ? o.dict : null; if (!behaelter || innen.has(behaelter)) continue; innen.add(behaelter); if (tun) tun(behaelter);
      var liste = behaelter instanceof L.PDFArray ? behaelter.asArray() : behaelter.values();
      for (var i = 0; i < liste.length; i++) offen.push(liste[i]); }
    return gesehen;
  }
  /* Ein Objekt mit Syntaxfehler behält pdf-lib als rohe Bytes; seine Verweise („12 0 R“) stehen nur im Text. Lieber einer zu viel als eine gelöschte Schrift. */
  function roheVerweise(o, L) { var b = o.data || [], t = zeichen(b instanceof Uint8Array ? b : new Uint8Array(b)), l = [], m, re = /(\d+)\s+(\d+)\s+R(?![a-zA-Z])/g; while ((m = re.exec(t))) l.push(L.PDFRef.of(+m[1], +m[2])); return l; }
  function werkzeug(doc, L) {
    var ctx = doc.context, N = L.PDFName.of, holen = function (o) { return o instanceof L.PDFRef ? ctx.lookup(o) : o; }, dict = function (o) { o = holen(o); return o instanceof L.PDFDict ? o : o && o.dict instanceof L.PDFDict ? o.dict : null; };
    var feld = function (o, k) { o = dict(o); return o ? holen(o.get(N(k))) : undefined; }; return { ctx: ctx, N: N, holen: holen, dict: dict, feld: feld, art: function (o, k) { return String(feld(o, k)); } };
  }

  /* Eine Seite – auch ohne /Type, das manche Programme weglassen */
  function istSeite(w, L, o) { if (!(o instanceof L.PDFDict)) return false; var t = o.get(w.N('Type')); if (t) return String(w.holen(t)) === '/Page'; return !!o.get(w.N('MediaBox')) && !!o.get(w.N('Parent')) && !o.get(w.N('Kids')) && !o.get(w.N('Subtype')); }
  /* Die Seiten, wie sie im Seitenbaum stehen. Nicht doc.getPages(): pdf-lib merkt sich die Liste und nennt nach removePage die entfernte Seite weiter. */
  function seitenIm(doc, L) {
    var w = werkzeug(doc, L), l = [], gesehen = new Set(), offen = [doc.catalog.get(w.N('Pages'))]; while (offen.length) { var k = w.holen(offen.pop()); if (!(k instanceof L.PDFDict) || gesehen.has(k)) continue; gesehen.add(k); var kids = w.feld(k, 'Kids'); if (kids instanceof L.PDFArray && w.art(k, 'Type') !== '/Page') kids.asArray().slice().reverse().forEach(function (x) { offen.push(x); }); else l.push({ node: k }); }
    return l;
  }
  /* Verweise kappen, die weggelassene Seiten festhalten. „Weggelassen“ sind Seitenobjekte, die im Dokument liegen, aber nicht in seinem Seitenbaum.
     Ohne solche Seiten bleibt alles, wie es ist – auch Ziele, die schon vorher ins Nichts zeigten, und Felder ohne sichtbares Kästchen. Ausnahme:
     Antworten und Notizfenster zu Notizen, die auf keiner Seite (mehr) stehen, denn sie tragen deren Text. */
  function verweiseKappen(doc, L, bericht, streng) {
    var w = werkzeug(doc, L), ctx = w.ctx, N = w.N, holen = w.holen, feld = w.feld, art = w.art, D = L.PDFDict, A = L.PDFArray, R = L.PDFRef, kat = doc.catalog, seiten = seitenIm(doc, L), da = new Set(seiten.map(function (p) { return p.node; }));
    var fort = new Set(), tote = new Set(), entfernt = doc.__wfpEntfernt || new Set(), lose = new Set(); bericht.lose = lose;
    // Zeigt eine Anmerkung mit /P auf eine Seite außerhalb des Dokuments, ist das ein Fehler ihres Programms, keine gelöschte Seite: /P richtigstellen
    seiten.forEach(function (p) { var an = feld(p.node, 'Annots'); if (an instanceof A) an.asArray().forEach(function (x) { var d = holen(x), z = feld(d, 'P'); if (!(d instanceof D) || !istSeite(w, L, z) || da.has(z)) return; if (!entfernt.has(z) && !doc.__wfpKopiert) lose.add(z); d.delete(N('P')); }); });
    ctx.enumerateIndirectObjects().forEach(function (x) { if (istSeite(w, L, x[1]) && !da.has(x[1]) && !lose.has(x[1])) fort.add(x[1]); });
    var liste = function (o, k) { var l = feld(o, k); return l instanceof A ? l : null; }, fehlt = function (z) { z = holen(z); return z instanceof D && fort.has(z); };
    var wort = function (x) { x = holen(x); return x && x.decodeText ? x.decodeText() : x && x.asString ? x.asString() : null; };

    // 1. Anmerkungen: was auf einer Seite steht, was nur auf weggelassenen stand
    var anmerkungen = new Set(), je = seiten.map(function (p) { return liste(p.node, 'Annots'); }); je.forEach(function (an) { if (an) an.asArray().forEach(function (r) { var d = holen(r); if (d instanceof D) anmerkungen.add(d); }); });
    var fortAnm = new Set(); fort.forEach(function (p) { var an = liste(p, 'Annots'); if (an) an.asArray().forEach(function (r) { var d = holen(r); if (d instanceof D && !anmerkungen.has(d)) { fortAnm.add(d); tote.add(d); } }); });
    // Notizfenster ohne ihre Notiz (Radieren nimmt nur die Notiz), auch in Ketten
    for (var nochmal = true; nochmal;) { nochmal = false; je.forEach(function (an) { if (!an) return; for (var i = an.size() - 1; i >= 0; i--) { var d = holen(an.get(i)); if (!(d instanceof D) || art(d, 'Subtype') !== '/Popup') continue; var v = feld(d, 'Parent'); if (v instanceof D && !anmerkungen.has(v)) { an.remove(i); anmerkungen.delete(d); bericht.notizen++; nochmal = true; } } }); }
    anmerkungen.forEach(function (d) {
      var i = feld(d, 'IRT'), p = feld(d, 'Popup'); if (i instanceof D && !anmerkungen.has(i)) { d.delete(N('IRT')); d.delete(N('RT')); bericht.notizen++; }
      if (p instanceof D && !anmerkungen.has(p) && feld(p, 'Parent') !== d) { d.delete(N('Popup')); bericht.notizen++; }
    });
    // Felder, deren Eltern nicht im Verzeichnis der Felder stehen (Seite eingefügt oder verdoppelt, Seiten in ein neues Dokument kopiert): die Eltern
    // behalten nur, was auf einer Seite steht – Geschwister bringen die Werte anderer Seiten mit. Was im Verzeichnis steht, regelt Schritt 5.
    var form = feld(kat, 'AcroForm'), alleFelder = form instanceof D ? liste(form, 'Fields') : null, imVerzeichnis = new Set(), lebendig = new Set();
    for (var fo = alleFelder ? alleFelder.asArray().slice() : []; fo.length;) { var fd = holen(fo.pop()); if (!(fd instanceof D) || imVerzeichnis.has(fd)) continue; imVerzeichnis.add(fd); var fk = liste(fd, 'Kids'); if (fk) fk.asArray().forEach(function (x) { fo.push(x); }); }
    anmerkungen.forEach(function (d) { if (art(d, 'Subtype') === '/Widget') for (var o = d, k = 0; o instanceof D && !imVerzeichnis.has(o) && k < 50; k++) { lebendig.add(o); o = feld(o, 'Parent'); } });
    lebendig.forEach(function (d) { var k = liste(d, 'Kids'); if (k) for (var i = k.size() - 1; i >= 0; i--) { var o = holen(k.get(i)); if (o instanceof D && !lebendig.has(o)) { k.remove(i); tote.add(o); bericht.verweise++; } } });
    if (!fort.size && !streng) return;

    // 2. Ziele von Links und Lesezeichen
    var ziele = new Map(), baum = function (tun) { var offen = [feld(feld(kat, 'Names'), 'Dests')], gesehen = new Set(), alle = []; while (offen.length) { var k = holen(offen.pop()); if (!(k instanceof D) || gesehen.has(k)) continue; gesehen.add(k); alle.push(k); var kids = liste(k, 'Kids'); if (kids) kids.asArray().forEach(function (x) { offen.push(x); }); } alle.reverse().forEach(tun); };
    baum(function (k) { var n = liste(k, 'Names'); if (n) for (var i = 0; i + 1 < n.size(); i += 2) ziele.set(wort(n.get(i)), n.get(i + 1)); }); var alteListe = feld(kat, 'Dests'); if (alteListe instanceof D) alteListe.entries().forEach(function (e) { ziele.set(wort(e[0]), e[1]); });
    var insLeere = function (z) { for (var k = 0; k < 8; k++) { z = holen(z); if (z instanceof D) z = feld(z, 'D'); if (z instanceof A) return z.size() > 0 && fehlt(z.get(0)); var n = z ? wort(z) : null; if (n == null) return false; if (!ziele.has(n)) return !!streng; z = ziele.get(n); } return false; };   // streng: Seiten kamen ohne ihr Namensverzeichnis hierher, ein benanntes Ziel führt nirgends hin und verrät nur seinen Namen
    var aktionTot = function (a) { return a instanceof D && art(a, 'S') === '/GoTo' && !!a.get(N('D')) && insLeere(a.get(N('D'))); };
    var tot = function (d) { return !!d.get(N('Dest')) && insLeere(d.get(N('Dest'))) || aktionTot(feld(d, 'A')); };
    // Ein Lesezeichen verrät den Titel auch, wenn erst eine Folgeaktion (/Next) zur weggelassenen Seite führt
    var ketteTot = function (d) { if (tot(d)) return true; var offen = [feld(d, 'A')], gesehen = new Set(); while (offen.length) { var a = holen(offen.pop()); if (a instanceof A) { a.asArray().forEach(function (x) { offen.push(x); }); continue; } if (!(a instanceof D) || gesehen.has(a)) continue; gesehen.add(a); if (aktionTot(a)) return true; offen.push(a.get(N('Next'))); } return false; };
    je.forEach(function (an) { if (!an) return; for (var i = an.size() - 1; i >= 0; i--) { var d = holen(an.get(i)); if (d instanceof D && art(d, 'Subtype') === '/Link' && tot(d)) { an.remove(i); anmerkungen.delete(d); bericht.verweise++; } } });

    // 3. Lesezeichen: ein Eintrag auf eine fehlende Seite geht samt Titel, seine gültigen Unterpunkte rücken nach; ein Ordner ohne eigenes Ziel, der
    //    dadurch leer wird, geht auch. Ohne Selbstaufruf, weil manche Dateien zehntausende Ebenen haben.
    var gl = feld(kat, 'Outlines'), glRef = kat.get(N('Outlines')), besucht = new Set();
    var binden = function (d, r, l) { ['First', 'Last'].forEach(function (k) { d.delete(N(k)); }); if (!l.length) { d.delete(N('Count')); return; } d.set(N('First'), l[0]); d.set(N('Last'), l[l.length - 1]); var c = feld(d, 'Count'); if (c && c.asNumber) d.set(N('Count'), ctx.obj((c.asNumber() < 0 ? -1 : 1) * l.length)); l.forEach(function (x, i) { var e = holen(x); e.set(N('Parent'), r); if (i) e.set(N('Prev'), l[i - 1]); else e.delete(N('Prev')); if (i < l.length - 1) e.set(N('Next'), l[i + 1]); else e.delete(N('Next')); }); };
    if (gl instanceof D && glRef instanceof R) {
      var stapel = [{ d: gl, ref: glRef, r: gl.get(N('First')), l: [], neu: false }], weg = 0;
      while (stapel.length) { var f = stapel[stapel.length - 1], d = holen(f.r); if (d instanceof D && !besucht.has(d)) { besucht.add(d); var ich = { d: d, ref: f.r, r: d.get(N('First')), l: [], neu: false }; f.r = d.get(N('Next')); stapel.push(ich); continue; }
        stapel.pop(); var oben = stapel[stapel.length - 1]; if (!oben) { if (f.neu) { if (f.l.length) binden(gl, glRef, f.l); else kat.delete(N('Outlines')); } break; }
        if (ketteTot(f.d) || f.neu && !f.l.length && !f.d.get(N('Dest')) && !f.d.get(N('A'))) { weg++; tote.add(f.d); oben.neu = true; f.l.forEach(function (x) { oben.l.push(x); }); } else { if (f.neu) binden(f.d, f.ref, f.l); oben.l.push(f.ref); } }
      bericht.verweise += weg;
    }
    // 4. Benannte Ziele ins Leere samt Namen; /Limits (erster und letzter Name) neu
    baum(function (k) {
      var n = liste(k, 'Names'), kids = liste(k, 'Kids'), vorher = bericht.verweise; if (n) for (var i = n.size() - 2; i >= 0; i -= 2) if (insLeere(n.get(i + 1))) { n.remove(i + 1); n.remove(i); bericht.verweise++; }
      if (kids) for (var j = kids.size() - 1; j >= 0; j--) { var kk = holen(kids.get(j)), kn = liste(kk, 'Names'), k2 = liste(kk, 'Kids'); if (kk instanceof D && !(kn && kn.size()) && !(k2 && k2.size())) kids.remove(j); }
      if (k.get(N('Limits')) && fort.size) { var a = n && n.size() ? n.get(0) : kids && kids.size() ? liste(kids.get(0), 'Limits') && liste(kids.get(0), 'Limits').get(0) : null, b = n && n.size() ? n.get(n.size() - 2) : kids && kids.size() ? liste(kids.get(kids.size() - 1), 'Limits') && liste(kids.get(kids.size() - 1), 'Limits').get(1) : null; if (a && b) k.set(N('Limits'), ctx.obj([a, b])); else k.delete(N('Limits')); }
    });
    if (alteListe instanceof D) alteListe.entries().forEach(function (e) { if (insLeere(e[1])) { alteListe.delete(e[0]); bericht.verweise++; } });

    // 5. Formularfelder: weg nur, wenn das Feld Kästchen hat und ALLE auf weggelassenen Seiten stehen
    var namen = new Set(), feldTot = function (o) { return fortAnm.has(o) || !anmerkungen.has(o) && fehlt(o.get(N('P'))); }, gesehenF = new Set();
    var pruefen = function (l, vor) { for (var i = l.size() - 1; i >= 0; i--) { var o = holen(l.get(i)); if (!(o instanceof D) || gesehenF.has(o)) continue; gesehenF.add(o); var t = wort(o.get(N('T'))), voll = t == null ? vor : vor ? vor + '.' + t : t, kids = liste(o, 'Kids'), raus; if (kids && kids.size()) { pruefen(kids, voll); raus = !kids.size(); } else raus = (art(o, 'Subtype') === '/Widget' || !!o.get(N('Rect'))) && feldTot(o); if (raus) { l.remove(i); tote.add(o); if (voll && t != null) namen.add(voll); bericht.verweise++; } } };
    if (alleFelder) pruefen(alleFelder, '');
    if (form instanceof D && (fort.size || namen.size) && form.get(N('XFA'))) { form.delete(N('XFA')); bericht.verweise++; }   // XFA wiederholt alle Felder samt Werten

    // 6. Alles übrige Erreichbare: Startseite, Artikelketten, /P, /CO, SubmitForm /Fields, Hide /T …
    var struktur = false, t = ctx.trailerInfo, AKTION = ['/SubmitForm', '/ResetForm', '/Hide', '/ImportData'];
    erreichbar(ctx, L, [t.Root, t.Info], function (o) {
      if (o instanceof A) { for (var i = o.size() - 1; i >= 0; i--) { var x = o.get(i); if (fehlt(x)) { o.set(i, L.PDFNull); bericht.verweise++; } else if (tote.has(holen(x))) { o.remove(i); bericht.verweise++; } } return; }
      if (namen.size && AKTION.indexOf(art(o, 'S')) >= 0) ['Fields', 'T'].forEach(function (k) { var v = feld(o, k); if (v instanceof A) { for (var j = v.size() - 1; j >= 0; j--) if (namen.has(wort(v.get(j)))) v.remove(j); } else if (v && namen.has(wort(v))) o.delete(N(k)); });
      o.entries().forEach(function (e) { if (fehlt(e[1])) { if (e[0] === N('Pg')) struktur = true; o.delete(e[0]); bericht.verweise++; } else if (tote.has(holen(e[1]))) { if (e[0] === N('Obj')) struktur = true; o.delete(e[0]); bericht.verweise++; } });
    });
    // 7. Vorlese-Struktur: sie wiederholt den Text aller Seiten. Beschreibt sie eine weggelassene Seite (oder kam ohne ihr Verzeichnis mit), geht sie ganz
    if (struktur || !kat.get(N('StructTreeRoot'))) {
      if (struktur) ['StructTreeRoot', 'MarkInfo'].forEach(function (k) { kat.delete(N(k)); });
      erreichbar(ctx, L, [t.Root], function (o) { if (!(o instanceof D)) return; ['StructParent', 'StructParents'].forEach(function (k) { o.delete(N(k)); }); if (o.get(N('Title')) && o.get(N('Parent'))) o.delete(N('SE')); if (art(o, 'S') === '/GoTo') o.delete(N('SD')); });
    }
    if (fort.size) kat.delete(N('PageLabels'));   // Seitenbeschriftungen zählen nach alten Stellen und nennen Abschnitte; danach gilt 1, 2, 3 …
  }

  /* Gemeinsame Ressourcen: teilen sich Seiten ein /Resources, liegt das Bild der weggelassenen Seite noch darin. Es wird NICHT entfernt (zu leicht ginge
     etwas Sichtbares verloren), nur erkannt: Bilder, Formulare, Muster, Type3-Schriften, weiche Masken und Ebenen, die keine behaltene Seite benutzt.
     benutzt: je Verzeichnis und Fach die Namen, die der Inhalt mit dem passenden Befehl nennt (/Im1 Do, /F1 9 Tf, /P1 scn, /G1 gs, /OC /E1 BDC), durch
     Formulare, Muster, Type3-Zeichen und Masken hindurch. Etwas nicht lesbar → zählt als gefunden. bericht.gemeinsam > 0 → die App warnt. */
  var BEFEHLE = { XObject: /\/([^\x00-\x20()<>\[\]{}\/%]+)\s+Do(?![a-zA-Z])/g, Font: /\/([^\x00-\x20()<>\[\]{}\/%]+)\s+[-+.\d]+\s+Tf(?![a-zA-Z])/g, Pattern: /\/([^\x00-\x20()<>\[\]{}\/%]+)\s+(?:scn|SCN)(?![a-zA-Z])/g, ExtGState: /\/([^\x00-\x20()<>\[\]{}\/%]+)\s+gs(?![a-zA-Z])/g, Properties: /\/([^\x00-\x20()<>\[\]{}\/%]+)\s+(?:BDC|DP)(?![a-zA-Z])/g };
  function gemeinsamePruefen(doc, L, bericht) {
    var w = werkzeug(doc, L), N = w.N, feld = w.feld, holen = w.holen, D = L.PDFDict, A = L.PDFArray, benutzt = new Set(), offen = [], fertig = new Map(), verz = new Set(), innere = new Set();
    var strom = function (x) { x = holen(x); if (!x) return ''; if (typeof x.getUnencodedContents === 'function') return zeichen(x.getUnencodedContents()); if (!x.dict || !x.contents) throw 0; return zeichen(feld(x, 'Filter') ? L.decodePDFRawStream(x).decode() : x.contents); };
    var istStrom = function (o) { return !!o && !(o instanceof D) && o.dict instanceof D; }, ebene = function (o) { o = holen(o); if (!(o instanceof D) || benutzt.has(o)) return; benutzt.add(o); var g = feld(o, 'OCGs'); if (g instanceof A) g.asArray().forEach(ebene); else ebene(g); };
    // res: Kette der Verzeichnisse von innen nach außen; fehlt ein Name im eigenen, suchen manche Programme außen weiter
    var lesen = function (text, res) { if (res.length) offen.push([text, res]); }, zeichnen = function (o, res) {
      o = holen(o); var d = w.dict(o); if (!d) return; ebene(d.get(N('OC'))); var eig = feld(d, 'Resources'), r = eig instanceof D && res.indexOf(eig) < 0 ? (innere.add(eig), [eig].concat(res)) : res, bei = fertig.get(d), marke = function (l) { return l.length === r.length && l.every(function (x, i) { return x === r[i]; }); }; benutzt.add(d); if (bei && (bei.length > 40 || bei.some(marke))) return; if (!bei) fertig.set(d, bei = []); bei.push(r);
      if (w.art(d, 'Subtype') === '/Type3') { var cp = feld(d, 'CharProcs'); if (cp instanceof D) cp.values().forEach(function (v) { lesen(strom(v), r); }); return; }
      if (w.art(d, 'Subtype') === '/Image') { ['SMask', 'Mask'].forEach(function (k) { var m = w.dict(d.get(N(k))); if (m) benutzt.add(m); }); return; }
      if (istStrom(o)) lesen(strom(o), r);
      var gs = feld(d, 'ExtGState'); if (feld(d, 'PatternType') && gs instanceof D) maske(gs, r);
    }, maske = function (g, res) { benutzt.add(g); var m = feld(g, 'SMask'), f = m instanceof D && m.get(N('G')); if (f) zeichnen(f, res); var fo = feld(g, 'Font'); if (fo instanceof A && fo.size()) zeichnen(fo.get(0), res); };
    var leer = new Map(), dictVon = function (v, k) { var f = feld(v, k); return f instanceof D ? f : null; };
    var abarbeiten = function () { while (offen.length) { var x = offen.pop(); Object.keys(BEFEHLE).forEach(function (fach) { var re = BEFEHLE[fach], m; re.lastIndex = 0; while ((m = re.exec(x[0]))) { var z = null, d = null; for (var i = 0; i < x[1].length && !d; i++) { z = holen((dictVon(x[1][i], fach) || leer).get(N(m[1]))); d = w.dict(z); } if (!d) continue;
      if (fach === 'Properties') ebene(d); else if (fach === 'ExtGState') maske(d, x[1]); else zeichnen(z, x[1]); } }); } };
    seitenIm(doc, L).forEach(function (p) {
      var res = erbt(w, L, p.node, 'Resources'); if (res instanceof D) verz.add(res); benutzt.add(p.node);
      try { var c = holen(p.node.get(N('Contents'))), an = feld(p.node, 'Annots'); var kette = res instanceof D ? [res] : []; lesen((c instanceof A ? c.asArray() : [c]).map(strom).join('\n'), kette);
        if (an instanceof A) an.asArray().forEach(function (r) { var ap = feld(r, 'AP'); ebene(feld(r, 'OC')); if (ap instanceof D) ap.values().forEach(function (v) { v = holen(v); (v instanceof D ? v.values() : [v]).forEach(function (q) { zeichnen(q, kette); }); }); });
        abarbeiten();
      } catch (_) { offen.length = 0; bericht.gemeinsam++; }
    });
    var rest = function (o) { var d = w.dict(o); return !!d && !benutzt.has(d); };
    verz.forEach(function (res) {
      var xo = feld(res, 'XObject'); if (xo instanceof D) xo.values().forEach(function (v) { if (['/Image', '/Form'].indexOf(w.art(v, 'Subtype')) < 0) bericht.gemeinsam++; });   // weder Bild noch Formular: unklar, was es trägt
      ['XObject', 'Pattern', 'Properties'].forEach(function (k) { var f = feld(res, k); if (f instanceof D) f.values().forEach(function (v) { if (rest(v)) bericht.gemeinsam++; }); });
      var fo = feld(res, 'Font'), gs = feld(res, 'ExtGState'); if (fo instanceof D) fo.values().forEach(function (v) { if (rest(v) && w.art(v, 'Subtype') === '/Type3') bericht.gemeinsam++; }); if (gs instanceof D) gs.values().forEach(function (v) { if (rest(v) && feld(v, 'SMask') instanceof D) bericht.gemeinsam++; });
    });
    innere.forEach(function (res) { var f = verz.has(res) ? null : feld(res, 'XObject'); if (f instanceof D) f.values().forEach(function (v) { if (rest(v) && w.art(v, 'Subtype') === '/Image') bericht.gemeinsam++; }); });   // ein Formular mit demselben Verzeichnis
    // Ebenen nennt auch das Dokument selbst; ihr Name kann etwas über die weggelassene Seite verraten
    var oc = feld(feld(doc.catalog, 'OCProperties'), 'OCGs'); if (oc instanceof A) oc.asArray().forEach(function (v) { if (rest(v)) bericht.gemeinsam++; });
  }
  /* Bytes → Zeichen eins zu eins. TextDecoder('latin1') ist in Wahrheit windows-1252: aus 0x84 würde „ – und ein Name mit Umlaut fände sich nicht wieder */
  function zeichen(b) { var t = ''; for (var i = 0; i < b.length; i += 32768) t += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return t; }
  /* Der Text eines Inhaltsstroms: alle Zeichenketten hintereinander, ( … ) und < … >, Bytes eins zu eins */
  function textVon(t) {
    var aus = '', re = /\((?:\\[\s\S]|[^\\()])*\)|<([0-9A-Fa-f\s]+)>/g, m, ESC = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
    while ((m = re.exec(t))) aus += m[1] != null ? m[1].replace(/\s/g, '').replace(/[0-9A-Fa-f]{2}/g, function (h) { return String.fromCharCode(parseInt(h, 16)); }) : m[0].slice(1, -1).replace(/\\([0-7]{1,3}|[\s\S])/g, function (_, x) { return /[0-7]/.test(x) ? String.fromCharCode(parseInt(x, 8) & 255) : ESC[x] || x; });
    return aus.trim();
  }
  function stromText(w, L, o) { return zeichen(typeof o.getUnencodedContents === 'function' ? o.getUnencodedContents() : w.feld(o, 'Filter') ? L.decodePDFRawStream(o).decode() : o.contents); }
  /* Wie viele lose Objekte tragen Inhalt, der im Dokument sonst nirgends steht? lose: [Verweis, Objekt] */
  function loseInhalte(doc, L, lose, wurzeln) {
    var w = werkzeug(doc, L), N = w.N, nur = { Length: 1, Filter: 1, DecodeParms: 1, DL: 1 }, bekannt = null, n = 0, wort = function (x) { x = w.holen(x); return x && x.decodeText ? x.decodeText().trim() : ''; };
    var kennt = function (t) { if (!bekannt) { bekannt = []; erreichbar(w.ctx, L, wurzeln, function (o) { if (o instanceof L.PDFDict) ['V', 'Contents'].forEach(function (k) { var x = wort(o.get(N(k))); if (x) bekannt.push(x); }); }, function (o) {
      if (o instanceof L.PDFDict || !(o.dict instanceof L.PDFDict) || w.art(o, 'Subtype') === '/Image' || o.dict.get(N('Length1'))) return; try { var x = textVon(stromText(w, L, o)); if (x) bekannt.push(x); } catch (_) { /* nicht lesbar: kennt den Text nicht */ } }); }
      return bekannt.some(function (x) { return x.indexOf(t) >= 0; }); };
    lose.forEach(function (x) {
      var o = x[1], d = w.dict(o); if (!d || istSeite(w, L, d)) return;
      if (o instanceof L.PDFDict) { if (!traegtText(w, d)) return; var v = wort(d.get(N('V'))); if (w.art(d, 'Type') === '/Annot' && (d.get(N('Contents')) || d.get(N('RC'))) || !v || !kennt(v)) n++; return; }
      var art = w.art(d, 'Subtype'); if (art === '/Image') { n++; return; } if (art !== '/Form' && !d.keys().every(function (k) { return nur[k.decodeText()]; })) return;
      var t; try { t = stromText(w, L, o); } catch (_) { n++; return; } if (/begincmap|beginbf(?:char|range)/.test(t)) return;   // Zeichentabelle einer Schrift
      var text = textVon(t); if (text ? !kennt(text) : /(?:^|\s)(?:Do|ID)(?:\s|$)/.test(t) || t.length > 1000) n++;   // ohne Text: ein Bild oder eine größere Zeichnung (Unterschrift), kein leeres Feld
    });
    return n;
  }
  /* Eine lose Notiz mit Text oder ein loses Feld mit Wert */
  function traegtText(w, d) { var v = w.feld(d, 'V'); return !!v && (!!w.feld(d, 'FT') || !!v.decodeText && !!(w.feld(d, 'T') || w.feld(d, 'Parent'))) || w.art(d, 'Type') === '/Annot' && !!(w.feld(d, 'Contents') || w.feld(d, 'RC')); }
  function erbt(w, L, k, name) { for (var i = 0; k instanceof L.PDFDict && i < 60; i++) { var v = w.feld(k, name); if (v !== undefined) return v; k = w.feld(k, 'Parent'); } }

  function reinigen(doc, L, o) {
    L = bibliothek(L); var w = werkzeug(doc, L), ctx = w.ctx, t = ctx.trailerInfo, streng = !!(doc.__wfpKopiert || o && o.gruendlich && !w.feld(doc.catalog, 'Names') && !w.feld(doc.catalog, 'Dests') && !w.feld(doc.catalog, 'AcroForm')), bericht = { objekte: 0, seiten: 0, verweise: 0, notizen: 0, gemeinsam: 0, rest: 0, texte: 0 };
    // Schriften und Bilder, die pdf-lib beim Speichern noch einsetzt (z. B. die Formularschrift), sind schon geschrieben, aber noch nicht verwiesen
    var wurzeln = function () { return [t.Root, t.Info, t.Encrypt, t.ID].concat([].concat(doc.fonts || [], doc.images || [], doc.embeddedPages || []).map(function (x) { return x.ref; })); };
    // Verschlüsselt: Namen und Texte sind nicht lesbar, darum nur Unerreichbares entfernen und nichts deuten
    if (!doc.isEncrypted) verweiseKappen(doc, L, bericht, streng); var da = erreichbar(ctx, L, wurzeln()), ab = ctx.enumerateIndirectObjects().filter(function (x) { return !da.has(x[0]); });
    if (o && o.gruendlich) bericht.texte = loseInhalte(doc, L, ab, wurzeln());
    ab.forEach(function (x) { ctx.delete(x[0]); var art = x[1] && x[1].dict ? w.art(x[1], 'Type') : ''; if (art === '/XRef' || art === '/ObjStm' || x[1] === L.PDFNull) return; bericht.objekte++; if (istSeite(w, L, x[1])) bericht.seiten++; });
    if (bericht.seiten || bericht.verweise || doc.__wfpKopiert || o && (o.herausgenommen || o.vorher === 'gemeinsam')) gemeinsamePruefen(doc, L, bericht);
    // Hält etwas Unlesbares eine weggelassene Seite trotzdem fest, wird das gesagt statt verschwiegen
    var mein = new Set(seitenIm(doc, L).map(function (p) { return p.node; })); bericht.rest = ctx.enumerateIndirectObjects().filter(function (x) { return istSeite(w, L, x[1]) && !mein.has(x[1]); }).length; delete bericht.lose;
    return bericht;
  }

  var gemeldet = new WeakMap(), sauber = new WeakSet();   // selbst geschriebene Bytes: müssen nicht noch einmal geprüft werden
  function fehler(grund) { var e = new Error({ gemeinsam: 'In gemeinsamen Ressourcen können Bilder weggelassener Seiten liegen', verschluesselt: 'Verschlüsselt: Verweise auf weggelassene Seiten sind nicht lesbar' }[grund] || 'Eine weggelassene Seite ist noch erreichbar'); e.grund = grund; return e; }
  function melden(e, doc, r) {
    if (doc.__wfpStill) return; var g = e.grund || 'rest'; try { e.grund = g; } catch (_) {}
    try { if (API.melden) API.melden(g, { seiten: r ? r.seiten : 0, objekte: r ? r.objekte : 0, doc: doc, fehler: e }); } catch (x) { console.error('PDF aufräumen', x); }
    try { if (API.beiFehler) API.beiFehler(e); else if (!API.melden) console.error('PDF aufräumen', e); } catch (_) {}
  }
  function speichernUmhuellen(L) {
    L = bibliothek(L); var P = L && L.PDFDocument; if (!P || !P.prototype) return false; var jetzt = P.prototype.save; if (jetzt.__wfpRein >= FASSUNG) return true;
    var speichern = jetzt.__kern || jetzt, kopieren = P.prototype.copyPages.__kern || P.prototype.copyPages;   // eine ältere Fassung wird abgelöst, nie doppelt umhüllt
    P.prototype.save = async function (o) {
      var ok = false, ich = this, r = null; try {
        // Erscheinungsbilder geänderter Felder jetzt erneuern (macht save sonst erst danach): sonst bliebe das alte Bild mit dem alten Wert liegen
        var form = !(o && o.updateFieldAppearances === false) && this.formCache && this.formCache.getValue && this.formCache.getValue(); if (form) form.updateFieldAppearances();
        await this.flush(); r = API.letzter = reinigen(this, L);
        var gruende = [r.rest && 'rest', r.gemeinsam && 'gemeinsam', this.isEncrypted && (this.__wfpEntfernt || this.__wfpKopiert) && 'verschluesselt'].filter(Boolean); ok = !gruende.length; var grund0 = gruende[0]; gruende.forEach(function (g) { melden(fehler(g), ich, r); });
      } catch (e) { grund0 = 'rest'; melden(e instanceof Error ? e : new Error(String(e)), ich, r); }
      var b = await speichern.apply(this, arguments); if (b && typeof b === 'object') { if (ok) sauber.add(b); else gemeldet.set(b, grund0); } return b;
    };
    P.prototype.save.__wfpRein = FASSUNG; P.prototype.save.__kern = speichern;
    P.prototype.copyPages = function () { this.__wfpKopiert = true; return kopieren.apply(this, arguments); }; P.prototype.copyPages.__kern = kopieren;
    var entfernen = P.prototype.removePage.__kern || P.prototype.removePage; P.prototype.removePage = function (i) { try { var p = seitenIm(this, L)[i]; if (p) (this.__wfpEntfernt = this.__wfpEntfernt || new Set()).add(p.node); } catch (_) {} return entfernen.apply(this, arguments); }; P.prototype.removePage.__kern = entfernen;
    return true;
  }
  /* Einhängen, sobald pdf-lib da ist – auch wenn dieser Baustein zuerst geladen wird oder später ein zweites pdf-lib kommt. Bis dahin ist PDFLib
     undefined; lesen, setzen und umdefinieren gehen wie bei einer gewöhnlichen Eigenschaft. pdf-lib setzt zuerst ein leeres Objekt und füllt es im
     selben Skript, darum erst nach dessen Ende umhüllen. */
  function einhaengen() {
    var nehmen = function (v) { if (!v || speichernUmhuellen(v)) return; Promise.resolve().then(function () { speichernUmhuellen(v); }); setTimeout(function () { speichernUmhuellen(v); }, 0); };
    var alt = Object.getOwnPropertyDescriptor(welt, 'PDFLib'); if (alt && 'value' in alt) nehmen(alt.value); else if (alt && alt.get) nehmen(alt.get.call(welt)); if (alt && !alt.configurable) return;
    var wert = alt && alt.value, fremd = alt && (alt.get || alt.set);
    Object.defineProperty(welt, 'PDFLib', { configurable: true, enumerable: true, get: function () { return fremd ? alt.get && alt.get.call(welt) : wert; }, set: function (v) { if (fremd) { if (alt.set) alt.set.call(welt, v); } else wert = v; nehmen(v); } });
  }

  /* Anzeichen für Reste, nur an den Bytes, ohne zu entpacken: mehr Seitenobjekte als Seiten, Notiztexte, von uns geschrieben, gepacktes Verzeichnis */
  // Hier zählen nur ASCII-Marken, darum der schnelle Dekoder (60 MB)
  function anzeichen(b, seiten) {
    var dek = new TextDecoder('latin1'), n = 0, c = seiten || 0, r = { kennung: b.length > 15 && b[0] === 37 && b[9] === 37 && b[10] === 129 && b[11] === 129 && b[12] === 129 && b[13] === 129, /* so beginnt nur, was pdf-lib schreibt */ gepackt: false, notiz: false, eigen: false, angehaengt: false }, teil = 1 << 20, re = /\/Type\s*\/Page(?![a-zA-Z])/g, rc = /\/Count\s+(\d+)/g, m, hex = '007000640066002D006C00690062';
    for (var i = 0; i < b.length; i += teil) { var ab = i ? 64 : 0, t = dek.decode(b.subarray(i - ab, Math.min(b.length, i + teil))); re.lastIndex = rc.lastIndex = 0;
      while ((m = re.exec(t))) if (m.index + m[0].length > ab) n++; while (!seiten && (m = rc.exec(t))) c = Math.max(c, +m[1]);
      if (t.indexOf('/ObjStm') >= 0) r.gepackt = true; if (/\/Contents\s*[(<](?!<)/.test(t)) r.notiz = true; if (EIGEN.test(t) || t.indexOf(hex) >= 0) r.eigen = true; }
    /* Angehängte Änderungen eines anderen Programms: das letzte Verzeichnis nennt ein früheres (/Prev). pdf-lib schreibt immer genau eines. */
    var ende = dek.decode(b.subarray(Math.max(0, b.length - 2048))), k = ende.lastIndexOf('startxref'), ort = k >= 0 ? parseInt(ende.slice(k + 9).trim(), 10) : NaN;
    if (ort >= 0 && ort < b.length) { var kopf = dek.decode(b.subarray(ort, Math.min(b.length, ort + 4096))), schluss = /^\s*xref/.test(kopf) ? ende.slice(Math.max(0, ende.lastIndexOf('trailer'))) : kopf.split('stream')[0]; r.angehaengt = /\/Prev\s+\d/.test(schluss); }
    r.seiten = n > c; return r;
  }
  /* Fremde Datei mit angehängten Änderungen: stecken darin noch Seiten, Notizen, Feldwerte, Bilder oder Texte, die nicht mehr dazugehören? Zuerst
     das Lose im geladenen Dokument, dann überschriebene Fassungen desselben Objekts, die pdf-lib nicht mehr zeigt. Technisches (Verzeichnisse,
     Schriftdateien, Farbprofile, Hinweistabelle schneller Webansicht) zählt nicht. */
  function fruehereInhalte(b, doc, L) {
    var w = werkzeug(doc, L), N = w.N, t = doc.context.trailerInfo, da = erreichbar(doc.context, L, [t.Root, t.Info, t.ID]), nur = { Length: 1, Filter: 1, DecodeParms: 1, DL: 1 };
    var inhalt = function (o) { var d = w.dict(o); if (!d) return false; if (istSeite(w, L, d)) return true; if (!(o instanceof L.PDFDict)) return ['/Image', '/Form'].indexOf(w.art(d, 'Subtype')) >= 0 || d.keys().every(function (k) { return nur[k.decodeText()]; }); return traegtText(w, d); };
    if (doc.context.enumerateIndirectObjects().some(function (x) { return !da.has(x[0]) && inhalt(x[1]); })) return true;
    return ueberschrieben(b, L);
  }
  /* Steht eine Nummer mehrmals in der Datei, gilt die letzte Fassung; was vorher Inhalt trug und jetzt anders ist, steckt noch darin. Auch in
     Objektströmen (gepackt). Kein geladenes Dokument nötig, geht also auch bei verschlüsselten und unlesbaren Dateien. */
  function ueberschrieben(b, L) {
    var dek = new TextDecoder('latin1'), letzte = new Map(), teil = 1 << 20, WERT = /\/(?:Contents|RC|V)\s*(\((?:\\[\s\S]|[^\\)])*\)?|<[0-9A-Fa-f\s]*>)/;
    var neu = function (k, text, strom) { var vor = letzte.get(k), w = null; if (vor && (vor === true || text.indexOf(vor) < 0)) return true;
      if (strom) w = !/\/Type\s*\/(XRef|ObjStm|Metadata)|\/Length1|\/N\s+\d|\/S\s+\d/.test(text); else if (/\/Type\s*\/Annot|\/Subtype\s*\/Widget|\/FT\b/.test(text)) { var m = WERT.exec(text); w = m && m[1].length > 2 ? m[1] : null; } letzte.set(k, w); return false; };
    for (var i = 0; i < b.length; i += teil) { var s = dek.decode(b.subarray(i, Math.min(b.length, i + teil + 4096))), re = /(?:^|[\r\n ])(\d{1,8}) (\d{1,5}) obj\b/g, m;
      while ((m = re.exec(s)) && m.index < teil) { var c = s.slice(m.index, m.index + 4096).split(/endobj|stream/)[0], strom = s.slice(m.index + c.length, m.index + c.length + 6) === 'stream'; if (neu(m[1], c, strom)) return true;
        if (strom && /\/Type\s*\/ObjStm/.test(c) && !/\/DecodeParms/.test(c)) { var n = /\/N\s+(\d+)/.exec(c), f = /\/First\s+(\d+)/.exec(c), ab = i + m.index + c.length + 6, inh = null; if (b[ab] === 13) ab++; if (b[ab] === 10) ab++;
          var bis = ab; while (bis < b.length && !(b[bis] === 101 && dek.decode(b.subarray(bis, bis + 9)) === 'endstream')) bis++;
          try { inh = b.subarray(ab, bis); if (/\/FlateDecode/.test(c)) inh = L.decodePDFRawStream(L.PDFRawStream.of(L.PDFContext.create().obj({ Filter: 'FlateDecode' }), inh)).decode(); inh = dek.decode(inh); } catch (_) { inh = null; }   // verschlüsselt: nicht lesbar
          if (inh && n && f) { var z = inh.slice(0, +f[1]).trim().split(/\s+/); for (var q = 0; q < +n[1]; q++) { var von = +f[1] + +z[2 * q + 1], ende = q + 1 < +n[1] ? +f[1] + +z[2 * q + 3] : inh.length; if (neu(z[2 * q], inh.slice(von, ende), false)) return true; } } } } }
    return false;
  }
  /* Was zu sehen ist, darf sich nicht ändern. Je Seite ein Fingerabdruck von allem, was zum Zeichnen gehört: Maße, Inhalt, die GANZEN Ressourcen
     (Bilder, Schriften, Muster, Zustände, auch verschachtelt) und die Erscheinungsbilder der Anmerkungen – vorher gegen nachher. */
  function abdruck(doc, L) {
    var w = werkzeug(doc, L), gemerkt = new Map(), mische = function (h, t) { for (var i = 0; i < t.length; i++) h = Math.imul(h ^ (typeof t === 'string' ? t.charCodeAt(i) : t[i]), 16777619); return h; }, OHNE = { Parent: 1, P: 1, Length: 1, StructParent: 1, StructParents: 1 };
    var hash = function (o, tiefe) { o = w.holen(o); if (o === undefined) return 'fehlt'; if (o === L.PDFNull) return 'null'; if (tiefe > 200) return 'tief'; if (o instanceof L.PDFDict || o instanceof L.PDFArray || o.dict) { if (gemerkt.has(o)) return gemerkt.get(o); gemerkt.set(o, 'kreis'); var h = 2166136261, d = o instanceof L.PDFDict || o instanceof L.PDFArray ? o : o.dict; if (d instanceof L.PDFArray) d.asArray().forEach(function (x) { h = mische(h, '[' + hash(x, tiefe + 1)); }); else d.entries().forEach(function (e) { var k = e[0].decodeText(); if (!OHNE[k]) h = mische(h, '/' + k + '=' + hash(e[1], tiefe + 1)); }); if (d !== o) h = mische(h, o.contents || (o.getContents ? o.getContents() : [])); var erg = String(h >>> 0); gemerkt.set(o, erg); return erg; } if (!o.data) return String(o);
      if (gemerkt.has(o)) return gemerkt.get(o); gemerkt.set(o, 'kreis'); var roh = 'roh' + (mische(1, zeichen(o.data).trim()) >>> 0) + roheVerweise(o, L).map(function (x) { return hash(x, tiefe + 1); }).join(); gemerkt.set(o, roh); return roh; };   // mit allem, was das unlesbare Objekt nennt (Schriftdatei); Leerraum am Ende wächst beim Speichern
    return seitenIm(doc, L).map(function (p) {
      var an = w.feld(p.node, 'Annots'), l = an instanceof L.PDFArray ? an.asArray().map(w.dict).filter(function (d) { return d && ['/Link', '/Popup'].indexOf(w.art(d, 'Subtype')) < 0; }) : [];
      return ['MediaBox', 'CropBox', 'Rotate', 'Resources'].map(function (k) { return hash(erbt(w, L, p.node, k), 0); }).concat(hash(p.node.get(w.N('Contents')), 0), hash(p.node.get(w.N('UserUnit')), 0), l.map(function (d) { return ['Subtype', 'Rect', 'F', 'AS', 'AP', 'QuadPoints', 'C', 'V', 'Contents'].map(function (k) { return hash(d.get(w.N(k)), 0); }).join(); })).join('|');
    });
  }
  function gleichGeblieben(a, b) { return a.length === b.length && a.every(function (x, i) { return x === b[i]; }); }
  // Eine echte Unterschrift: Wörterbuch mit /ByteRange (nicht das Wort irgendwo in einem Anhang)
  function hatUnterschrift(doc, L) { var NB = L.PDFName.of('ByteRange'); return doc.context.enumerateIndirectObjects().some(function (x) { var d = x[1]; return d instanceof L.PDFDict && (d.get(NB) || d.values().some(function (v) { return v instanceof L.PDFDict && v.get(NB); })); }); }
  /* Fremde Datei mit angehängten Änderungen: nie anfassen, aber sagen, wenn Früheres darin steckt */
  async function angehaengtPruefen(b, L, r) {
    try { var doc = await L.PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false }); if (doc.isEncrypted) { r.grund = 'verschluesselt'; r.verdacht = fruehereInhalte(b, doc, L); return r; } if (fruehereInhalte(b, doc, L)) { r.verdacht = true; r.grund = hatUnterschrift(doc, L) ? 'unterschrieben' : 'angehaengt'; } } catch (_) { r.grund = 'unlesbar'; try { r.verdacht = ueberschrieben(b, L); } catch (__) { r.verdacht = true; } }
    return r;
  }
  async function bytes(b, L, o) {
    L = bibliothek(L); o = o || {}; var r = { bytes: b, geaendert: false, grund: '', verdacht: false }, nichts = function (g) { r.grund = g; return r; }; if (sauber.has(b) && !o.vorher) return r;
    var a = anzeichen(b, o.seiten), eigen = a.eigen || a.kennung || !!o.geaendert || !!o.vorher; if (a.angehaengt && !a.kennung) return angehaengtPruefen(b, L, r); if (!(a.seiten || a.notiz || a.gepackt || eigen)) return r; r.verdacht = !!(a.seiten || o.geaendert);
    var doc, vor, bericht, neu; try { doc = await L.PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false }); if (doc.isEncrypted) { r.verdacht = r.verdacht || a.kennung; return nichts('verschluesselt'); } vor = abdruck(doc, L); } catch (_) { r.verdacht = r.verdacht || a.kennung; return nichts('unlesbar'); }   // so beginnt nur, was wir gespeichert haben: dann kann eine gelöschte Seite darin stecken
    if (!eigen) try { eigen = EIGEN.test([doc.getProducer(), doc.getCreator()].join(' ')); } catch (_) { /* Angaben nicht lesbar: fremd */ }
    var w = werkzeug(doc, L), ich = new Set(seitenIm(doc, L).map(function (p) { return p.node; })), uebrig = doc.context.enumerateIndirectObjects().some(function (x) { return istSeite(w, L, x[1]) && !ich.has(x[1]); }); doc.__wfpStill = true;
    if (a.angehaengt) r.verdacht = uebrig || !!o.geaendert;   // angehängte Änderungen (Unterschrift) bringen eine zweite Fassung derselben Seite mit
    if (!eigen) { r.verdacht = false; return r; }   // nie von einer unserer Apps geschrieben: Byte für Byte lassen
    if (hatUnterschrift(doc, L)) { r.verdacht = r.verdacht || uebrig; return nichts('unterschrieben'); }
    try {
      bericht = reinigen(doc, L, { gruendlich: true, herausgenommen: o.herausgenommen, vorher: o.vorher }); r.bericht = bericht; r.verdacht = !!(bericht.objekte || bericht.verweise || bericht.notizen || bericht.rest || bericht.gemeinsam); if (!r.verdacht) return r;
      if (!(bericht.seiten || bericht.verweise || bericht.notizen || bericht.rest || bericht.gemeinsam || bericht.texte)) { r.verdacht = false; return r; }
      if (bericht.objekte || bericht.verweise || bericht.notizen || bericht.rest) {
        neu = await L.PDFDocument.prototype.save.call(doc, { useObjectStreams: false, updateFieldAppearances: false, addDefaultPage: false }); if (bericht.rest || !gleichGeblieben(vor, abdruck(await L.PDFDocument.load(neu, { ignoreEncryption: true, updateMetadata: false }), L))) return nichts('gegenpruefung'); r.bytes = neu; r.geaendert = true; if (bericht.gemeinsam) { sauber.delete(neu); gemeldet.set(neu, 'gemeinsam'); } }
    } catch (e) { return nichts('gegenpruefung'); }
    return bericht.gemeinsam ? nichts('gemeinsam') : r;
  }
  function grundVon(b) { return !b || typeof b !== 'object' ? undefined : sauber.has(b) ? '' : gemeldet.get(b); }
  function istSauber(b) { return !!b && typeof b === 'object' && sauber.has(b); }
  return API = { FASSUNG: FASSUNG, reinigen: reinigen, speichernUmhuellen: speichernUmhuellen, einhaengen: einhaengen, anzeichen: anzeichen, bytes: bytes, istSauber: istSauber, grundVon: grundVon, letzter: null, beiFehler: null, melden: null };
});
