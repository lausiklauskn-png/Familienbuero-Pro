/* PDFs ohne Reste ausgeben (1.2.9, Datenschutz): Anschluss des Bausteins assets/pro-pdf-rein.js.
   Der Baustein ist BYTE-GLEICH aus Workflow-PDF-Pro (native/pro-pdf-rein.js, Pin pdf-rein-herkunft.json) — nie dort ändern.
   · Jedes PDFDocument.save der App schreibt ohne Reste (weggelassene Seiten, alter Feldinhalt).
   · Ein Original, das unverändert weitergegeben wird, läuft durch original(): dieselben Bytes, wenn nichts übrig ist.
   · Klappt das Aufräumen nicht, wird trotzdem gespeichert (nie Arbeit verlieren). Das steht dann DAUERHAFT am Dokument
     (d.pdfRest = { grund, zeit }, vermerken) und wird VOR dem Teilen, Herunterladen und Sichern gezeigt — ein Toast allein ginge unter
     dem nächsten („Rückgängig“) verloren. Erst eine sauber geschriebene Fassung nimmt den Vermerk weg.
   Der Arbeitsstand (💾) und die Sicherung tragen mit Absicht das unveränderte Original: das sind Sicherungen, keine Weitergabe. */
(function () {
  'use strict';
  const WFP = window.WFP = window.WFP || {}, L = window.PDFLib;
  /* Lädt die Hülle (Familienakte) später eine neuere Fassung des Bausteins, schreibt ab dann DIE; nur sie kennt ihre Bytes. Hier nie ein altes Objekt
     festhalten: sonst gilt Sauberes als unsauber, und ein gemeldeter Grund geht verloren. Was vorher geschrieben wurde, weiß nur die ältere. */
  let R = window.WFPPdfRein; const aeltere = [];
  const rein = () => { const n = window.WFPPdfRein; if (n && n !== R) { if (R) aeltere.unshift(R); R = n; } return R; };
  const WARNUNG = '⚠️ Dieses PDF ließ sich nicht aufräumen. Gelöschte Seiten oder Einträge könnten noch darin stecken — bitte nicht weitergeben.';
  const da = !!(R && L && R.speichernUmhuellen(L));
  if (da && !R.beiFehler) R.beiFehler = e => console.warn('PDF aufräumen', e);
  /* Was wurde beim Speichern zu genau diesen Bytes gemeldet? '' = sauber oder nicht hier geschrieben */
  const gemeldet = bytes => { if (!da) return undefined; for (const x of [rein(), ...aeltere]) { const g = x.grundVon(bytes); if (g !== undefined) return g; } return undefined; };
  const grundVon = bytes => gemeldet(bytes) || '', istSauber = bytes => gemeldet(bytes) === '';
  /* Trägt eine neu geschriebene Datei den früher gemeldeten Grund wirklich nicht mehr? „gemeinsam“ ist ihr allein nicht anzusehen, deshalb wird mit
     dem alten Grund im Blick gesucht. Vor vermerken rufen und das Ergebnis mitgeben (vermerken selbst darf nicht warten). */
  async function erledigt(d, bytes) {
    const alt = d && d.pdfRest && d.pdfRest.grund; if (!alt || !da || !istSauber(bytes)) return '';
    try { return (await rein().bytes(bytes, L, { vorher: alt })).grund ? '' : alt; } catch (e) { console.warn('PDF aufräumen', e); return ''; }
  }
  /* Den Vermerk am Dokument nachziehen, wenn seine Datei neu geschrieben wird: true = er hat sich geändert */
  function vermerken(d, bytes, weg) {
    const g = grundVon(bytes);
    if (g) { if (d.pdfRest && d.pdfRest.grund === g) return false; d.pdfRest = { grund: g, zeit: new Date().toISOString() }; return true; }
    if (d.pdfRest && weg && d.pdfRest.grund === weg) { delete d.pdfRest; return true; }
    return false;
  }
  /* Aus der Datei von d neu gebaut (Übersetzung): was dort nicht aufzuräumen war, steckt auch darin, der neuen Datei allein aber nicht anzusehen.
     Als Haken vorSpeichern für neuesDok. */
  const erben = d => async (neu, { bytes }) => { const g = bleibt(d); if (g && !neu.pdfRest && !await erledigt(d, bytes)) neu.pdfRest = { grund: g, zeit: new Date().toISOString() }; };
  /* Welche Seiten sind nachweislich sauber und dürfen beim „Als Bilder ausgeben“ bleiben, wie sie sind? Jede wird allein in ein leeres PDF gelegt und
     geschrieben; meldet der Baustein dabei nichts, trägt sie nichts Fremdes. Nur bei Gründen, die an einzelnen Seiten hängen oder nur an der alten
     Datei; im Zweifel keine: verschlüsselt, Ebenen (ausgeblendet hieße: steckt noch darin), Formularkästchen, dauert zu lange. → Set der Seitennummern */
  const EINZELN = ['gemeinsam', 'angehaengt', 'unterschrieben'], SEITEN_FRIST = 8000, _sauber = new WeakMap();
  async function saubereSeiten(d, bytes) {
    const grund = d && d.pdfRest && d.pdfRest.grund, leer = new Set();
    if (!da || !EINZELN.includes(grund)) return leer;
    if (_sauber.has(bytes)) return _sauber.get(bytes);
    const gut = new Set(), ende = performance.now() + SEITEN_FRIST, N = s => L.PDFName.of(s);
    try {
      const q = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
      if (q.isEncrypted || q.catalog.get(N('OCProperties'))) return leer;
      const n = q.getPageCount();
      for (let i = 0; i < n && performance.now() < ende; i++) {
        const an = q.getPage(i).node.Annots(); if (an && an.asArray().some(x => { const a = q.context.lookup(x); return a instanceof L.PDFDict && String(a.lookup(N('Subtype'))) === '/Widget'; })) continue;
        const z = await L.PDFDocument.create(); z.addPage((await z.copyPages(q, [i]))[0]); if (istSauber(await z.save())) gut.add(i);
      }
    } catch (e) { console.warn('Seiten einzeln ansehen', e); return leer; }
    _sauber.set(bytes, gut); return gut;
  }
  /* Ein Bau, dessen Ergebnis weitergegeben wird: ist es nicht als sauber geschrieben bekannt, geht die Warnung mit */
  async function bauen(tun) {
    const erg = await tun();
    if (!da || !erg.bytes || !istSauber(erg.bytes)) { erg.hinweise = (erg.hinweise || []).concat(WARNUNG); erg.grund = grundVon(erg.bytes) || 'rest'; }
    return erg;
  }
  /* Fingerabdruck der eingelesenen Datei (d.einSumme): nur daran ist sicher zu erkennen, dass sie seitdem niemand geändert hat, auch die Hülle nicht */
  async function summe(bytes) {
    try { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), x => x.toString(16).padStart(2, '0')).join(''); } catch (_) { return ''; }
  }
  /* „angehaengt“ und „unterschrieben“ stecken in der eingelesenen Datei selbst und werden bei jeder Weitergabe neu nachgesehen; eine neu gebaute Fassung
     trägt sie nicht. Alles andere ist der Datei später nicht sicher anzusehen: dann gilt der Vermerk für jede Ausgabe. */
  const NACHMESSBAR = ['angehaengt', 'unterschrieben'];
  const bleibt = d => (d && d.pdfRest && !NACHMESSBAR.includes(d.pdfRest.grund) ? d.pdfRest.grund || 'rest' : '');
  /* Die Datei eines Dokuments, unverändert weitergegeben. Aus einem Teil oder Brief wurden schon Seiten weggelassen (herausgenommen). */
  async function original(d, bytes) {
    try {
      if (!da) throw new Error('der Baustein fehlt');
      const u = d.einSumme ? d.einSumme === await summe(bytes) : null;   // null = eingelesen vor 1.2.9, nicht bekannt
      const r = await rein().bytes(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), L, { seiten: d.pages && d.pages.length, herausgenommen: !!(d.teilVon || d.stapelVon),
        unberuehrt: u === true && !bleibt(d), geaendert: u === false, vorher: bleibt(d) || undefined });
      // grund = nicht (ganz) aufgeräumt; gewarnt wird, wenn dabei wirklich Reste zu vermuten sind
      return r.grund && r.verdacht ? { bytes: r.bytes, hinweise: [WARNUNG], grund: r.grund } : { bytes: r.bytes, hinweise: [] };
    } catch (e) { console.warn('PDF aufräumen', e); return { bytes, hinweise: [WARNUNG], grund: 'rest' }; }
  }
  WFP.PdfRein = { da, bauen, original, vermerken, erledigt, erben, saubereSeiten, bleibt, grundVon, summe, WARNUNG };
})();
