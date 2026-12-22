/* PDFs ohne Reste schreiben (Datenschutz-Befund WPP-B3, HS-WPP 22.12.2026). Baustein, QUELLE IST DIESES REPO (Workflow PDF Pro); andere Apps übernehmen
 * die Datei byte-gleich (Prüfsumme: native/pro-pdf-rein-herkunft.json). Ohne DOM; im Browser window.WFPPdfRein, als CommonJS-Modul module.exports.
 *   Befund: pdf-lib schreibt beim Speichern ALLES, was im Speicher liegt, auch was niemand mehr benutzt. removePage nimmt eine Seite nur aus dem
 *   Verzeichnis – ihr Text und ihre Bilder blieben in der Datei, auch in der geteilten, und jede Seitenänderung machte sie größer.
 *   Und copyPages (Zusammenführen, Aufteilen) zieht über interne Links und Formularfelder ganze weggelassene Seiten unsichtbar mit; Lesezeichen und
 *   die Vorlese-Struktur hielten gelöschte Seiten samt Titel und Text fest (Fassung 2).
 *   reinigen(doc, pdfLib)   entfernt aus einem geladenen Dokument alles, was vom Verzeichnis aus nicht erreichbar ist. Vor doc.save() rufen.
 *   speichernUmhuellen(pdfLib)  legt das um PDFDocument.save: jeder, der darüber speichert, schreibt ohne Reste. Scheitert das
 *                           Aufräumen, wird trotzdem gespeichert (nie Arbeit verlieren) und API.beiFehler gerufen – die App warnt dann.
 *   bytes(b, pdfLib, { seiten, gepackt })  prüft eine schon gespeicherte Datei: { bytes, geaendert } – dieselben Bytes, wenn nichts zu tun ist. */
(function (welt, fabrik) {
  if (typeof module === 'object' && module.exports) module.exports = fabrik(); else welt.WFPPdfRein = fabrik();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var FASSUNG = 2, API, alt = function (k) { return typeof window !== 'undefined' && !!(window.__reinAlt && window.__reinAlt[k]); }; // Schalter nur für die Gegenprobe

  /* Alles, was von den Wurzeln aus erreichbar ist (Verweise als Menge) */
  function erreichbar(ctx, L, wurzeln, tun) {
    var gesehen = new Set(), innen = new Set(), offen = wurzeln.slice(); while (offen.length) { var o = offen.pop(); if (!o) continue;
      if (o instanceof L.PDFRef) { if (!gesehen.has(o)) { gesehen.add(o); offen.push(ctx.lookup(o)); } continue; }
      var behaelter = o instanceof L.PDFArray || o instanceof L.PDFDict ? o : o.dict instanceof L.PDFDict ? o.dict : null; if (!behaelter || innen.has(behaelter)) continue; innen.add(behaelter); if (tun) tun(behaelter);
      var liste = behaelter instanceof L.PDFArray ? behaelter.asArray() : behaelter.values();
      for (var i = 0; i < liste.length; i++) offen.push(liste[i]); }
    return gesehen;
  }
  /* Verweise auf Seiten kappen, die nicht (mehr) im Dokument sind: Links, Lesezeichen (samt Titel), benannte Ziele, Startseite, Formularfelder */
  function verweiseKappen(doc, L, bericht) {
    var ctx = doc.context, N = L.PDFName.of, D = L.PDFDict, A = L.PDFArray, R = L.PDFRef, NICHTS = L.PDFNull, kat = doc.catalog, seiten = doc.getPages(), da = new Set(seiten.map(function (p) { return p.ref; }));
    var holen = function (o) { return o instanceof R ? ctx.lookup(o) : o; }, feld = function (o, k) { return o instanceof D ? holen(o.get(N(k))) : undefined; }, art = function (o, k) { return String(feld(o, k)); };
    var fehlt = function (r) { return r instanceof R && !da.has(r) && holen(r) instanceof D && art(holen(r), 'Type') === '/Page'; };
    var wort = function (x) { x = holen(x); return x && x.decodeText ? x.decodeText() : x && x.asString ? x.asString() : null; };
    // Benannte Ziele: Namensbaum (PDF 1.2) und die alte Liste im Verzeichnis
    var ziele = null, zieleLesen = function () {
      ziele = new Map(); var gesehen = new Set(), baum = function (k) { k = holen(k); if (!(k instanceof D) || gesehen.has(k)) return; gesehen.add(k); var n = feld(k, 'Names'), kids = feld(k, 'Kids'); if (n instanceof A) for (var i = 0; i + 1 < n.size(); i += 2) ziele.set(wort(n.get(i)), n.get(i + 1)); if (kids instanceof A) kids.asArray().forEach(baum); };
      baum(feld(feld(kat, 'Names'), 'Dests')); var liste = feld(kat, 'Dests'); if (liste instanceof D) liste.entries().forEach(function (e) { ziele.set(wort(e[0]), e[1]); });
    };
    var insLeere = function (z) { z = holen(z); if (z instanceof D) z = feld(z, 'D'); if (z instanceof A) return z.size() > 0 && (fehlt(z.get(0)) || holen(z.get(0)) === NICHTS); var w = z ? wort(z) : null; if (w == null) return false; if (!ziele) zieleLesen(); return ziele.has(w) && !(typeof holen(ziele.get(w)) === 'string') && insLeere(ziele.get(w)); };
    var tot = function (d) { var a = feld(d, 'A'); return insLeere(d.get(N('Dest'))) || a instanceof D && art(a, 'S') === '/GoTo' && insLeere(a.get(N('D'))); };

    var lebendig = new Set(), wurzeln = new Set();   // Formularfelder, die auf einer Seite liegen, mit ihren Eltern
    seiten.forEach(function (p) {
      var an = p.node.Annots(); if (!an) return;
      for (var i = an.size() - 1; i >= 0; i--) { var r = an.get(i), d = holen(r); if (!(d instanceof D)) continue;
        if (art(d, 'Subtype') === '/Link' && tot(d)) { an.remove(i); bericht.verweise++; }
        else if (art(d, 'Subtype') === '/Widget') for (var o = r, k = 0; k < 50; k++) { lebendig.add(holen(o)); var v = holen(o).get(N('Parent')); if (!(holen(v) instanceof D)) { wurzeln.add(o); break; } o = v; } }
    });
    // Lesezeichen: ein Eintrag ohne Seite geht samt Titel; seine noch gültigen Unterpunkte rücken an seine Stelle
    var gl = feld(kat, 'Outlines'), glRef = kat.get(N('Outlines')), besucht = new Set(), weg = 0;
    var binden = function (d, r, l) { ['First', 'Last'].forEach(function (k) { d.delete(N(k)); }); if (!l.length) { d.delete(N('Count')); return; } d.set(N('First'), l[0]); d.set(N('Last'), l[l.length - 1]); var c = feld(d, 'Count'); if (c && c.asNumber) d.set(N('Count'), ctx.obj((c.asNumber() < 0 ? -1 : 1) * l.length)); l.forEach(function (x, i) { var e = holen(x); e.set(N('Parent'), r); if (i) e.set(N('Prev'), l[i - 1]); else e.delete(N('Prev')); if (i < l.length - 1) e.set(N('Next'), l[i + 1]); else e.delete(N('Next')); }); };
    var kette = function (vater) { var l = [], r = vater.get(N('First')); while (holen(r) instanceof D && !besucht.has(holen(r))) { var d = holen(r), vorher = weg; besucht.add(d); var unter = kette(d), weiter = d.get(N('Next')); if (tot(d)) { weg++; l = l.concat(unter); } else { if (weg > vorher) binden(d, r, unter); l.push(r); } r = weiter; } return l; };
    if (gl instanceof D && glRef instanceof R) { var erste = kette(gl); if (weg) { bericht.verweise += weg; if (erste.length) binden(gl, glRef, erste); else kat.delete(N('Outlines')); } }
    // Eltern der Felder behalten nur Kinder, die auf Seiten liegen – sonst kämen die Werte der anderen Seiten mit
    lebendig.forEach(function (d) { var k = feld(d, 'Kids'); if (k instanceof A) for (var i = k.size() - 1; i >= 0; i--) if (!lebendig.has(holen(k.get(i)))) { k.remove(i); bericht.verweise++; } });
    // Alles übrige Erreichbare
    var t = ctx.trailerInfo; erreichbar(ctx, L, [t.Root, t.Info], function (o) {
      if (o instanceof A) { for (var i = 0; i < o.size(); i++) if (fehlt(o.get(i))) { o.set(i, NICHTS); bericht.verweise++; } }
      else o.entries().forEach(function (e) { if (fehlt(e[1])) { o.delete(e[0]); bericht.verweise++; } });
    });
    if (!bericht.verweise) return;
    // Benannte Ziele ins Leere: auch der Name kann etwas verraten
    var saeubern = function (k, tiefe) { k = holen(k); if (!(k instanceof D) || tiefe > 20) return; var n = feld(k, 'Names'), kids = feld(k, 'Kids'); if (n instanceof A) for (var i = n.size() - 2; i >= 0; i -= 2) if (insLeere(n.get(i + 1))) { n.remove(i + 1); n.remove(i); } if (kids instanceof A) kids.asArray().forEach(function (x) { saeubern(x, tiefe + 1); }); };
    saeubern(feld(feld(kat, 'Names'), 'Dests'), 0); var alteListe = feld(kat, 'Dests'); if (alteListe instanceof D) alteListe.entries().forEach(function (e) { if (insLeere(e[1])) alteListe.delete(e[0]); });
    ['StructTreeRoot', 'MarkInfo'].forEach(function (k) { kat.delete(N(k)); });   // Vorlese-Struktur: trägt den Text der Seiten noch einmal
    var f = feld(feld(kat, 'AcroForm'), 'Fields'); if (f instanceof A) { while (f.size()) f.remove(f.size() - 1); wurzeln.forEach(function (r) { f.push(r); }); }
  }
  function reinigen(doc, L) {
    var ctx = doc.context, t = ctx.trailerInfo, istSeite = function (o) { return o instanceof L.PDFDict && String(o.lookup(L.PDFName.of('Type'))) === '/Page'; }, bericht = { objekte: 0, seiten: 0, verweise: 0, notizen: 0 };
    if (!alt('nurWaisen')) verweiseKappen(doc, L, bericht);
    // Schriften und Bilder, die pdf-lib beim Speichern noch einsetzt (z. B. die Formularschrift), sind schon geschrieben, aber noch nicht verwiesen
    var da = erreichbar(ctx, L, [t.Root, t.Info, t.Encrypt].concat([].concat(doc.fonts || [], doc.images || [], doc.embeddedPages || []).map(function (x) { return x.ref; })));
    ctx.enumerateIndirectObjects().forEach(function (x) { if (da.has(x[0])) return; if (istSeite(x[1])) bericht.seiten++; else if (x[1] instanceof L.PDFDict && x[1].get(L.PDFName.of('Rect')) && x[1].get(L.PDFName.of('Contents'))) bericht.notizen++; ctx.delete(x[0]); bericht.objekte++; });
    return bericht;
  }

  function melden(e) { try { if (API.beiFehler) API.beiFehler(e); else console.error('PDF aufräumen', e); } catch (_) {} }
  function speichernUmhuellen(L) {
    var P = L && L.PDFDocument; if (!P) return false; if (P.prototype.__wfpRein) return true; P.prototype.__wfpRein = true; var speichern = P.prototype.save;
    P.prototype.save = async function () { if (!alt('aus')) try { await this.flush(); if (alt('wirft')) throw new Error('Probe'); API.letzter = reinigen(this, L); } catch (e) { melden(e); } return speichern.apply(this, arguments); };
    return true;
  }

  /* Könnte in dieser Datei etwas übrig sein? Nur die Bytes ansehen, nichts entpacken: mehr Seitenobjekte als Seiten oder Notiztexte. Gepackte Verzeichnisse (ObjStm)
     sagen es nicht – dann entscheidet der Aufrufer (gepackt). Unterschriebene PDFs bleiben unberührt, sonst wäre die Unterschrift hin;
     ebenso fremde Dateien mit angehängten Änderungen (mehrere startxref – pdf-lib schreibt immer genau eines). */
  function verdacht(b, seiten) {
    var dek = new TextDecoder('latin1'), n = 0, c = seiten || 0, gepackt = false, notiz = false, enden = 0, teil = 1 << 20, re = /\/Type\s*\/Page(?![a-zA-Z])/g, rc = /\/Count\s+(\d+)/g, m;
    for (var i = 0; i < b.length; i += teil) { var ab = i ? 64 : 0, t = dek.decode(b.subarray(i - ab, Math.min(b.length, i + teil))); re.lastIndex = rc.lastIndex = 0;
      while ((m = re.exec(t))) if (m.index + m[0].length > ab) n++; while (!seiten && (m = rc.exec(t))) c = Math.max(c, +m[1]);
      if (t.indexOf('/ByteRange') >= 0) return { unterschrieben: true }; if (t.indexOf('/ObjStm') >= 0) gepackt = true; if (/\/Contents\s*[(<](?!<)/.test(t)) notiz = true; for (var e = t.indexOf('startxref'); e >= 0; e = t.indexOf('startxref', e + 9)) if (e + 9 > ab) enden++; }
    return { ja: enden < 2 && (n > c || notiz), gepackt: enden < 2 && gepackt };
  }
  async function bytes(b, L, o) {
    o = o || {}; var gleich = { bytes: b, geaendert: false }, v = verdacht(b, o.seiten); if (alt('alteBleiben') || v.unterschrieben || !(v.ja || v.gepackt && o.gepackt)) return gleich;
    var doc; try { doc = await L.PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false }); } catch (_) { return gleich; } if (doc.isEncrypted) return gleich;
    var r = reinigen(doc, L); if (!r.seiten && !r.verweise && !r.notizen) return gleich;
    return { bytes: await doc.save({ useObjectStreams: false, updateFieldAppearances: false }), geaendert: true, bericht: r };
  }
  return API = { FASSUNG: FASSUNG, reinigen: reinigen, speichernUmhuellen: speichernUmhuellen, verdacht: verdacht, bytes: bytes, letzter: null, beiFehler: null };
});
