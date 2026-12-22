/* PDFs ohne Reste schreiben (Datenschutz-Befund WPP-B3, HS-WPP 22.12.2026). Baustein, QUELLE IST DIESES REPO (Workflow PDF Pro); andere Apps übernehmen
 * die Datei byte-gleich (Prüfsumme: native/pro-pdf-rein-herkunft.json). Ohne DOM; im Browser window.WFPPdfRein, als CommonJS-Modul module.exports.
 *   Befund: pdf-lib schreibt beim Speichern ALLES, was im Speicher liegt, auch was niemand mehr benutzt. removePage nimmt eine Seite nur aus dem
 *   Verzeichnis – ihr Text und ihre Bilder blieben in der Datei, auch in der geteilten, und jede Seitenänderung machte sie größer.
 *   reinigen(doc, pdfLib)   entfernt aus einem geladenen Dokument alles, was vom Verzeichnis aus nicht erreichbar ist. Vor doc.save() rufen.
 *   speichernUmhuellen(pdfLib)  legt das um PDFDocument.save: jeder, der darüber speichert, schreibt ohne Reste. Scheitert das
 *                           Aufräumen, wird trotzdem gespeichert (nie Arbeit verlieren) und API.beiFehler gerufen – die App warnt dann.
 *   bytes(b, pdfLib, { seiten, gepackt })  prüft eine schon gespeicherte Datei: { bytes, geaendert } – dieselben Bytes, wenn nichts zu tun ist. */
(function (welt, fabrik) {
  if (typeof module === 'object' && module.exports) module.exports = fabrik(); else welt.WFPPdfRein = fabrik();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var FASSUNG = 1, API, alt = function (k) { return typeof window !== 'undefined' && !!(window.__reinAlt && window.__reinAlt[k]); }; // Schalter nur für die Gegenprobe

  /* Alles, was von den Wurzeln aus erreichbar ist (Verweise als Menge) */
  function erreichbar(ctx, L, wurzeln) {
    var gesehen = new Set(), innen = new Set(), offen = wurzeln.slice(); while (offen.length) { var o = offen.pop(); if (!o) continue;
      if (o instanceof L.PDFRef) { if (!gesehen.has(o)) { gesehen.add(o); offen.push(ctx.lookup(o)); } continue; }
      var liste = o instanceof L.PDFArray ? o.asArray() : o instanceof L.PDFDict ? o.values() : o.dict instanceof L.PDFDict ? o.dict.values() : null; if (!liste || innen.has(o)) continue; innen.add(o);
      for (var i = 0; i < liste.length; i++) offen.push(liste[i]); }
    return gesehen;
  }
  function reinigen(doc, L) {
    var ctx = doc.context, t = ctx.trailerInfo, istSeite = function (o) { return o instanceof L.PDFDict && String(o.lookup(L.PDFName.of('Type'))) === '/Page'; }, bericht = { objekte: 0, seiten: 0 };
    // Schriften und Bilder, die pdf-lib beim Speichern noch einsetzt (z. B. die Formularschrift), sind schon geschrieben, aber noch nicht verwiesen
    var da = erreichbar(ctx, L, [t.Root, t.Info, t.Encrypt].concat([].concat(doc.fonts || [], doc.images || [], doc.embeddedPages || []).map(function (x) { return x.ref; })));
    ctx.enumerateIndirectObjects().forEach(function (x) { if (da.has(x[0])) return; if (istSeite(x[1])) bericht.seiten++; ctx.delete(x[0]); bericht.objekte++; });
    return bericht;
  }

  function melden(e) { try { if (API.beiFehler) API.beiFehler(e); else console.error('PDF aufräumen', e); } catch (_) {} }
  function speichernUmhuellen(L) {
    var P = L && L.PDFDocument; if (!P) return false; if (P.prototype.__wfpRein) return true; P.prototype.__wfpRein = true; var speichern = P.prototype.save;
    P.prototype.save = async function () { if (!alt('aus')) try { await this.flush(); if (alt('wirft')) throw new Error('Probe'); API.letzter = reinigen(this, L); } catch (e) { melden(e); } return speichern.apply(this, arguments); };
    return true;
  }

  /* Könnte in dieser Datei etwas übrig sein? Nur die Bytes ansehen, nichts entpacken: mehr Seitenobjekte als Seiten. Gepackte Verzeichnisse (ObjStm)
     sagen es nicht – dann entscheidet der Aufrufer (gepackt). Unterschriebene PDFs bleiben unberührt, sonst wäre die Unterschrift hin. */
  function verdacht(b, seiten) {
    var dek = new TextDecoder('latin1'), n = 0, c = seiten || 0, gepackt = false, teil = 1 << 20, re = /\/Type\s*\/Page(?![a-zA-Z])/g, rc = /\/Count\s+(\d+)/g, m;
    for (var i = 0; i < b.length; i += teil) { var ab = i ? 64 : 0, t = dek.decode(b.subarray(i - ab, Math.min(b.length, i + teil))); re.lastIndex = rc.lastIndex = 0;
      while ((m = re.exec(t))) if (m.index + m[0].length > ab) n++; while (!seiten && (m = rc.exec(t))) c = Math.max(c, +m[1]);
      if (t.indexOf('/ByteRange') >= 0) return { unterschrieben: true }; if (t.indexOf('/ObjStm') >= 0) gepackt = true; }
    return { ja: n > c, gepackt: gepackt };
  }
  async function bytes(b, L, o) {
    o = o || {}; var gleich = { bytes: b, geaendert: false }, v = verdacht(b, o.seiten); if (alt('alteBleiben') || v.unterschrieben || !(v.ja || v.gepackt && o.gepackt)) return gleich;
    var doc; try { doc = await L.PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false }); } catch (_) { return gleich; } if (doc.isEncrypted) return gleich;
    var r = reinigen(doc, L); if (!r.seiten) return gleich;
    return { bytes: await doc.save({ useObjectStreams: false, updateFieldAppearances: false }), geaendert: true, bericht: r };
  }
  return API = { FASSUNG: FASSUNG, reinigen: reinigen, speichernUmhuellen: speichernUmhuellen, verdacht: verdacht, bytes: bytes, letzter: null, beiFehler: null };
});
