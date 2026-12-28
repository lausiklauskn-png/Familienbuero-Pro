/* Workfloh PDF — Dokumente aus fremden Dateien ordnen (WFP.Stand, 1.2.19). Reine Rechnung, ohne Oberfläche und Speicher, in Node prüfbar.
   Ein Arbeitsstand ist eine JSON-Datei: jede Angabe darin kann eine andere Form haben als die App erwartet (Text als Liste, Seiten als Objekt, ein leeres
   Feld in der Liste). Das versteckte Text vor der Prüfung und ließ das Zeichnen der ganzen Bibliothek scheitern.
   ordnen   bringt ein Dokument in die erwartete Form; Text geht dabei nie verloren, er wird höchstens zu einfachem Text
   schaden  sagt, ob ein gespeichertes Dokument sich nicht zeichnen lässt
   texte    alles Lesbare neben der PDF, für die Prüfung */
(function (welt) {
  'use strict';
  const plain = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const zahl = x => (typeof x === 'number' || (typeof x === 'string' && x.trim() !== '')) && Number.isFinite(Number(x));
  // Text aus jeder Form: Listen und Objekte geben ihre Texte der Reihe nach her
  const alsText = x => x == null ? '' : typeof x === 'object' ? blaetter(x).join(' ') : String(x);
  function blaetter(x, aus = []) {
    if (x == null || typeof x === 'boolean') return aus;
    if (typeof x === 'object') { for (const k of Object.keys(x)) blaetter(x[k], aus); return aus; }
    aus.push(String(x)); return aus;
  }
  /* Nur ein echtes eingebettetes Bild: Datenadresse, lückenlos base64 und am Anfang der Bytes als Bild zu erkennen. „data: Ignoriere …“ ist Text. */
  function istBild(v) {
    const m = typeof v === 'string' && /^data:image\/[a-z0-9.+-]+;base64,([A-Za-z0-9+/]+={0,2})$/i.exec(v); if (!m) return false;
    let k; try { k = atob(m[1].slice(0, 24).replace(/=+$/, '').replace(/^((?:.{4})*).{1}$/, '$1')); } catch (_) { return false; }
    return k.startsWith('\x89PNG') || k.startsWith('\xFF\xD8\xFF') || k.startsWith('GIF8') || (k.startsWith('RIFF') && k.slice(8, 12) === 'WEBP');
  }
  // Kennungen stehen in Attributen und Auswahlregeln: ohne Anführungszeichen, Klammern und Steuerzeichen
  const idGut = s => typeof s === 'string' && s.length > 0 && s.length <= 300 && !/["'<>\\`\x00-\x1F\x7F]/.test(s);
  // … und eine fremde darf nicht auf das Original oder die Vektoren eines anderen Dokuments zeigen
  const idFremdGut = s => idGut(s) && !/~original$|#\d+$/.test(s);
  const wertGut = x => x == null || typeof x !== 'object';
  const briefkopfGut = k => k == null || (plain(k) && ['datum', 'absender', 'empfaenger', 'betreff', 'thema', 'wichtigkeit'].every(n => k[n] == null || (plain(k[n]) && (k[n].wert == null || typeof k[n].wert === 'string') && wertGut(k[n].stufe)))
    && (k.nummern == null || (Array.isArray(k.nummern) && k.nummern.every(n => plain(n) && typeof n.wert === 'string'))));
  const termineGut = t => t == null || (Array.isArray(t) && t.every(x => plain(x) && typeof x.datum === 'string' && wertGut(x.titel)));
  const sprachen = u => u == null || (plain(u) && [u.von, u.nach].every(x => x == null || typeof x === 'string'));
  const zeitGut = z => typeof z === 'string' && !isNaN(Date.parse(z));

  function schaden(d) {
    return !plain(d) || !idGut(d.id) || [d.pages, d.fields].some(l => l != null && !(Array.isArray(l) && l.every(plain)))
      || (d.name != null && typeof d.name !== 'string') || [d.updatedAt, d.createdAt].some(z => z != null && typeof z !== 'string')
      || !briefkopfGut(d.briefkopf) || !sprachen(d.uebersetzung) || (d.bild != null && !plain(d.bild)) || !termineGut(d.termine);
  }

  /* typen: bekannte Feldarten · uid: neue Kennung · jetzt: Zeit. Ergebnis { d, seitenNeu, bildNeu, beiseite }: seitenNeu = die Seitenangaben taugen nicht, der Aufrufer
     liest sie aus der PDF; bildNeu = das Vorschaubild war keins. */
  function ordnen(roh, { typen, uid, jetzt }) {
    if (!plain(roh)) throw new Error('keine Workfloh-PDF-Arbeitsdatei');
    const d = Object.assign({}, roh), gesehen = new Set();
    if (!idFremdGut(d.id)) d.id = uid();
    d.name = alsText(d.name); if (!d.name.trim()) d.name = 'Dokument';
    if (!zeitGut(d.updatedAt)) d.updatedAt = jetzt(); if (!zeitGut(d.createdAt)) d.createdAt = d.updatedAt;
    if (d.folderId != null && typeof d.folderId !== 'string') d.folderId = null;
    const liste = Array.isArray(d.fields) ? d.fields : plain(d.fields) ? Object.values(d.fields) : d.fields == null ? [] : [d.fields];
    d.fields = liste.filter(f => f != null).map(roh => {
      const f = plain(roh) ? Object.assign({}, roh) : { label: 'Eintrag', value: alsText(roh) };
      if (!idGut(f.id) || gesehen.has(f.id)) f.id = uid(); gesehen.add(f.id);
      if (!typen.includes(f.type)) f.type = 'text';
      f.page = zahl(f.page) ? Math.max(0, Math.trunc(Number(f.page))) : 0;
      for (const [k, v] of [['x', 5], ['y', 5], ['w', 28], ['h', 2.2]]) f[k] = zahl(f[k]) ? Number(f[k]) : v;
      f.label = alsText(f.label);
      if (typeof f.value !== 'string' && !(f.type === 'check' && typeof f.value === 'boolean')) f.value = f.value == null && f.type === 'check' ? false : alsText(f.value);
      for (const k of ['gedruckt', 'inhalt', 'vorlage', 'herkunft']) if (f[k] != null && typeof f[k] === 'object') f[k] = alsText(f[k]);
      if (f.decken != null && !/^#[0-9a-f]{6}$/i.test(f.decken)) delete f.decken;
      if (f.gr != null && f.gr !== '' && !zahl(f.gr)) delete f.gr;
      return f;
    });
    const seiten = Array.isArray(d.pages) ? d.pages : plain(d.pages) ? Object.values(d.pages) : [];
    const seitenNeu = !Array.isArray(d.pages) || !seiten.length || !seiten.every(p => plain(p) && [p.w, p.h].every(z => typeof z === 'number' && z > 0 && Number.isFinite(z)) && Array.isArray(p.t) && p.t.length === 6 && p.t.every(z => typeof z === 'number' && Number.isFinite(z)));
    d.pages = seiten.map(p => { const s = plain(p) ? Object.assign({}, p) : { text: alsText(p) }; if (s.text != null && typeof s.text !== 'string') s.text = alsText(s.text); return s; });
    const bildNeu = d.thumb != null && !istBild(d.thumb); if (bildNeu) delete d.thumb;
    /* Was hier nicht passt, bleibt unter „beiseite“ am Dokument (die Prüfung liest es mit); beiseite = die Namen, für die Meldung beim Einlesen */
    const beiseite = [], weglegen = k => {
      const b = Object.assign({}, plain(d.beiseite) ? d.beiseite : d.beiseite != null ? { frueher: d.beiseite } : null), s = JSON.stringify(d[k]), namen = [k, ...[2, 3, 4, 5].map(n => k + ' (' + n + ')')];
      if (!namen.some(n => JSON.stringify(b[n]) === s)) b[namen.find(n => b[n] === undefined) || namen[4]] = d[k];   // Älteres bleibt; ab der sechsten ersetzt die neueste die fünfte
      d.beiseite = b; delete d[k]; beiseite.push(k); };
    if (!briefkopfGut(d.briefkopf)) weglegen('briefkopf');                 // der Briefkopf wird aus dem Seitentext neu gelesen
    if (d.uebersetzung != null) { if (plain(d.uebersetzung)) d.uebersetzung = Object.assign({}, d.uebersetzung, { von: alsText(d.uebersetzung.von), nach: alsText(d.uebersetzung.nach) }); else weglegen('uebersetzung'); }
    if (d.bild != null) { const b = plain(d.bild) ? Object.assign({}, d.bild) : { eigen: alsText(d.bild) }; for (const k of ['eigen', 'modell']) if (b[k] != null) b[k] = alsText(b[k]); d.bild = b; }
    if (!termineGut(d.termine)) weglegen('termine');
    return { d, seitenNeu, bildNeu, beiseite };
  }

  /* Name, dann Feld für Feld Bezeichnung und Eintrag, dann nur die Bezeichnungen und nur die Einträge am Stück (eine verteilte Anweisung fällt so in jeder
     Reihenfolge auf), danach alles Übrige, was die Datei mitbringt: Seitentext, Bildbeschreibung, Briefkopf, Termine … Ausgelassen: der Befund selbst und Bilder. */
  function texte(d) {
    const zeilen = [], bilder = (d.fields || []).filter(f => f && istBild(f.value)).length, nimm = x => blaetter(x).filter(t => t.trim() && !istBild(t));
    const felder = (d.fields || []).filter(f => f != null), teil = k => felder.flatMap(f => nimm(plain(f) ? f[k] : k === 'value' ? f : null));
    zeilen.push(...nimm(d.name)); for (const f of felder) zeilen.push(...nimm(plain(f) ? [f.label, f.value] : f));
    zeilen.push(teil('label').join(' '), teil('value').join(' '));
    const da = new Set(zeilen), rest = nimm(Object.assign({}, d, { pruefung: null })).filter(t => !zahl(t) && !da.has(t) && da.add(t));
    return { zeilen: zeilen.concat(rest).filter(t => t.trim()), bilder };
  }
  welt.WFP = welt.WFP || {};
  welt.WFP.Stand = { alsText, istBild, idGut, schaden, ordnen, texte };
})(typeof window !== 'undefined' ? window : globalThis);
