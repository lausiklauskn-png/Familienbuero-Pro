/* Workfloh PDF — Prüfung beim Einlesen (Klaus 2026-10-01).
   „Wie können wir verhindern, dass ähnliche Schadtexte … beim Importieren von PDF-Dateien
   und Lesen über KI und Übersetzen … Schon wenn ich ein Foto mache, kann das ja passieren.
   Oder Importdatei." — und auf die Frage, ob der Text raus soll: MARKIEREN, nicht entfernen.
   Wer ihn findet, spricht mit dem Absender.

   Der Prüfkern ist der des Auslieferungsprüfers, byte-1:1 kopiert und in
   tests/eingang.mjs per SHA-256 gepinnt — dort pflegen, hier neu kopieren:
     assets/pruefer-anhang.js · assets/pruefer-mail.js · assets/pruefer-formate.js
   Diese Datei ist der Klebstoff: sie lädt den Kern erst, wenn etwas eingelesen wird,
   prüft die ORIGINALDATEI (ein Foto als Foto, nicht das daraus gebaute PDF) und gibt
   nur die Warnungen weiter, um die es hier geht.

   ⚠ GEMELDET wird nur, was eine KI oder einen Menschen täuschen soll: eine Anweisung an
     eine KI (im Text, auf einer Scan-Seite, im Bild, auch blass), unsichtbarer Text im
     PDF, versteckter Text in den Bildpunkten (Verdacht), eine Datei im PDF, ein Programm
     oder eine Tarnung. NICHT gemeldet, mit Absicht:
     · Personenbezug, Rechnungsdaten, Metadaten — in einem Formular normal;
     · PDF-AKTION (JavaScript, /AA …) — Behördenformulare rechnen damit, und diese App
       führt nichts davon aus (pdf.js zeigt ohne Skripte);
     · BILD-ANHAENGSEL — Kamerafotos (Bewegungsfoto) tragen das von sich aus.
   ⚠ Das Original bleibt UNVERÄNDERT. Nichts wird entfernt. Was fehlt, sagt die
     Prüfung selbst („nicht geprüft" mit Grund), nie still „sauber". */
(function () {
  'use strict';
  const WFP = window.WFP = window.WFP || {};
  const KERN = ['assets/pruefer-formate.js?v=2', 'assets/pruefer-mail.js?v=3', 'assets/pruefer-anhang.js?v=8'];
  /* Stand der Prüfregeln, nach denen ein Befund heute entsteht (= REGELSTAND des Prüfkerns, tests/pruefung-erneuern.mjs hält beide
     gleich). Steht hier als Zahl, weil der Kern erst beim Prüfen geladen wird. Ein PDF-Befund mit einem anderen Stand wird beim Öffnen
     einmal erneuert (pruefungAlt in app.js): 1.2.7 nimmt damit den Fehlalarm bei senkrechten Randnummern zurück. */
  const KERN_STAND = 3;
  const WARN = ['KI-ANWEISUNG', 'PDF-KI-ANWEISUNG', 'BILD-KI-ANWEISUNG', 'PDF-VERSTECKTER-TEXT', 'VERSTECKTER-TEXT',
    'BILD-LSB-VERDACHT', 'PDF-ANHANG', 'ANHANG-PROGRAMM', 'ANHANG-TARNUNG'];
  const NAME = {
    'KI-ANWEISUNG': 'Anweisung an eine KI im Text',
    'PDF-KI-ANWEISUNG': 'Anweisung an eine KI im Text',
    'BILD-KI-ANWEISUNG': 'Anweisung an eine KI im Bild',
    'PDF-VERSTECKTER-TEXT': 'Unsichtbarer Text im PDF',
    'VERSTECKTER-TEXT': 'Unsichtbarer Text',
    'BILD-LSB-VERDACHT': 'Verdacht: versteckter Text in den Bildpunkten',
    'PDF-ANHANG': 'Im PDF steckt eine weitere Datei',
    'ANHANG-PROGRAMM': 'Das ist ein Programm',
    'ANHANG-TARNUNG': 'Die Endung passt nicht zum Inhalt'
  };
  /* Herkunftsnachweis (C2PA, „Content Credentials"): womit eine Datei entstanden ist. Eine ANGABE,
     keine Gefahr — steht deshalb NIE in WARN und ändert den Stand nicht. Die Unterschrift prüft
     niemand nach; es ist die eigene Aussage des Programms. */
  const HERKUNFT = ['PDF-HERKUNFT', 'BILD-HERKUNFT'];
  /* Alles Übrige, was der Kern findet (Metadaten, frühere Speicherstände, Personenbezug …), ist in einem
     Formular normal und wird NICHT gemeldet — es steht aber im Prüfbericht (Klaus 2026-10-14: „man kann
     danach auch keine Analyse erkennen … so dass man weiß, Zertifikat und was nicht alles"). */
  const ANGABE_NAME = {
    'PDF-METADATEN': 'Angaben im Dateikopf (Verfasser, Programm …)',
    'PDF-ALTFASSUNG': 'Frühere Speicherstände in der Datei',
    'PDF-AKTION': 'Aktion im PDF (wird hier nicht ausgeführt)',
    'PDF-VERWEIS': 'Verweis nach außen',
    'BILD-METADATEN': 'Angaben im Bild (Kamera, Programm, Ort …)',
    'BILD-ANHAENGSEL': 'Daten hinter dem Bildende',
    'PERSONENBEZUG': 'Personenbezogene Angaben',
    'RECHNUNGSDATEN': 'Rechnungsdaten',
    'KI-BEGRIFF': 'Fachbegriff zu KI-Angriffen (keine Anweisung)',
    'FREMDE-ADRESSE': 'Adresse eines fremden Rechners',
    'UNSICHTBARE-ZEICHEN': 'Unsichtbare Zeichen im Text'
  };
  const MARKE_KANTE = 1600;   // die markierte Kopie liegt am Dokument — klein halten

  function skript(src) {
    return new Promise((ok, nein) => {
      const el = document.createElement('script'); el.src = src; el.async = false;
      el.onload = () => ok(); el.onerror = () => nein(new Error('Datei fehlt: ' + src.split('?')[0]));
      document.head.appendChild(el);
    });
  }
  let _bereit = null;
  function bereit() {
    if (_bereit) return _bereit;
    _bereit = (async () => {
      for (const s of KERN) await skript(s);
      const A = window.PrueferAnhang;
      if (!A || !A.pruefe) throw new Error('der Prüfkern meldet sich nicht');
      A.pfade({ pdfjs: new URL('vendor/pdfjs/', location.href).href, tesseract: new URL('vendor/tesseract/', location.href).href });
      return A;
    })();
    _bereit.catch(() => { _bereit = null; });   // ein späterer Versuch darf neu laden
    return _bereit;
  }

  /* Eine markierte Kopie (JPEG-Datenadresse) — nur bei Bildern mit Stelle. */
  async function markiert(A, bytes, befunde) {
    try {
      const c = await A.markieren(bytes, befunde); if (!c) return null;
      const f = Math.min(1, MARKE_KANTE / Math.max(c.width, c.height));
      const k = document.createElement('canvas'); k.width = Math.round(c.width * f); k.height = Math.round(c.height * f);
      k.getContext('2d').drawImage(c, 0, 0, k.width, k.height);
      return k.toDataURL('image/jpeg', 0.85);
    } catch (_) { return null; }
  }

  /* Die eine Tür. @returns {stand:'warnung'|'sauber'|'ungeprueft', funde:[{kennung,satz}], hinweise:[],
     markiert:dataURL|null, art, zeit, abgebrochen, nichtGanz}. Wirft nie: was schiefgeht, heißt „ungeprueft" mit Grund.
     opt geht unverändert an den Prüfkern (pruefe(name, bytes, opt), Auslieferungsprüfer #67, Klaus 2026-12-10):
     ocrSeitenMax (Scan-Seiten, die die Texterkennung liest; ohne: 10), fortschritt(i, n, seite), abbrechen() → true hält
     vor der nächsten Seite an. Ohne opt prüft der Kern wie bisher. */
  async function pruefen(name, bytes, opt) {
    const zeit = new Date().toISOString();
    try {
      const A = await bereit();
      const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      const r = opt ? await A.pruefe(name, b, opt) : await A.pruefe(name, b);
      let alle = r.befunde.slice(), hinweise = r.hinweise.slice();
      // Bildpunkte: nur bei verlustfreien Bildern messbar (PNG, verlustfreies WebP) — günstig, also immer
      if (/^(png|webp)$/.test(r.art) && A.verdachtPruefen) {
        const v = await A.verdachtPruefen(name, b);
        if (v.geprueft) alle = alle.concat(v.befunde); else if (r.art === 'png') hinweise.push(v.grund);
        hinweise = hinweise.concat(v.hinweise || []);
      }
      const funde = alle.filter(x => WARN.includes(x.kennung)).map(x => ({ kennung: x.kennung, satz: x.satz }));
      const stand = funde.length ? 'warnung' : (r.bildUngeprueft ? 'ungeprueft' : 'sauber');
      const m = funde.length ? await markiert(A, b, alle.filter(x => WARN.includes(x.kennung))) : null;
      // Herkunftsnachweis (C2PA, Klaus 2026-10-14): eine ANGABE, nie ein Befund — ändert den Stand nicht.
      const herkunft = alle.filter(x => HERKUNFT.includes(x.kennung)).map(x => ({ kennung: x.kennung, satz: x.satz, daten: Array.isArray(x.daten) ? x.daten.map(z => [String(z[0]), String(z[1])]) : null }));
      const angaben = alle.filter(x => !WARN.includes(x.kennung) && !HERKUNFT.includes(x.kennung)).map(x => ({ kennung: x.kennung, satz: x.satz }));
      return { stand, funde, hinweise, markiert: m, art: r.art, kern: A.REGELSTAND || 1, zeit, herkunft, angaben, abgebrochen: !!r.abgebrochen, nichtGanz: !!r.nichtGanzGeprueft };
    } catch (e) {
      return { stand: 'ungeprueft', funde: [], hinweise: ['Die Prüfung lief nicht: ' + (e && e.message || e)], markiert: null, art: '', zeit, herkunft: [], angaben: [] };
    }
  }
  function wasTun(kennung) {
    const A = window.PrueferAnhang;
    return A && A.wasTun ? A.wasTun(kennung) : [];
  }
  /* Was in einem Arbeitsstand neben der PDF steht (zeilen: WFP.Stand.texte): derselbe Prüfkern wie für eine Textdatei. Nur Warnungen zählen; Personenbezug ist
     in einem Formular normal. Wirft nie. Der Prüfkern entscheidet am Anfang und an Steuerzeichen, ob er etwas als Text liest. Beides kommt hier aus der fremden
     Datei, deshalb ein fester Anfang und Leerzeichen statt Steuerzeichen; stehen solche oder unsichtbare Zeichen mitten im Wort, folgt der Text noch einmal ganz
     ohne sie. Hat er ihn trotzdem nicht als Text oder nicht ganz gelesen, ist das ein Fehler, nie „sauber“. */
  const STEUER = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, UNSICHTBAR = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
  async function feldFunde(zeilen) {
    try {
      const A = await bereit(), roh = zeilen.join('\n'), ohne = roh.replace(UNSICHTBAR, '');
      const r = await A.pruefe('Felder.txt', new TextEncoder().encode('Angaben aus dem Arbeitsstand\n\n' + roh.replace(STEUER, ' ') + (ohne !== roh ? '\n\n' + ohne : '')));
      if (r.art !== 'text' || r.bildUngeprueft || r.nichtGanzGeprueft) return { funde: [], fehler: 'der Prüfkern hat sie nicht als Text gelesen' };
      const b = r.befunde.filter(x => WARN.includes(x.kennung));
      return { funde: [...new Set(b.map(x => x.kennung))].map(k => { const x = b.find(y => y.kennung === k); return { kennung: k, satz: 'Neben der PDF, in Feldern, Namen oder mitgebrachtem Text: ' + String(x.satz).replace(/ \(Zeile \d+\)$/, '') }; }) };
    } catch (e) { return { funde: [], fehler: String(e && e.message || e) }; }
  }
  /* Welches Foto ist das? Nur an den Bytes erkannt und nur die Arten, die der Prüfkern als Bild liest (artVon dort, tests/pruefung-original.mjs hält beide
     gleich). '' = kein Foto: Arbeitsstand, PDF, SVG, unbekannt. Nie nach Name, Typ oder d.quelle fragen: die können aus der fremden Datei kommen. */
  function fotoArt(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0), s = (a, n) => String.fromCharCode(...b.subarray(a, a + n));
    if (b.length >= 8 && s(0, 4) === '\x89PNG') return 'png';
    if (b.length >= 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpeg';
    if (b.length >= 6 && s(0, 4) === 'GIF8') return 'gif';
    return b.length >= 12 && s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP' ? 'webp' : '';
  }
  WFP.Eingang = { pruefen, feldFunde, bereit, wasTun, fotoArt, KERN_STAND, WARN, NAME, HERKUNFT, ANGABE_NAME };
})();
