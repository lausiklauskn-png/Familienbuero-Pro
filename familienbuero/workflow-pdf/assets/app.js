/* Workfloh PDF — Oberfläche.
   Muster aus Mein-WorkFloh (Originaldokument-Modus): Felder liegen in Prozent
   über der echten Seite, „Felder bearbeiten" setzt und verschiebt sie,
   „Ausfüllen" schreibt hinein. Dokumente liegen lokal (IndexedDB), in Ordnern.
   Ins Netz geht nur, was der Nutzer ausdrücklich an eine KI schickt. */
(function () {
  'use strict';
  const { DB, Erkennung: ER, Export: EX, Uebersetzung: UE, Suche: SU, Bedeutung: BD } = WFP;
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js';
  if (qrcode.stringToBytesFuncs && qrcode.stringToBytesFuncs['UTF-8']) qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

  const $ = id => document.getElementById(id);
  const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Namen, die der Nutzer vergeben hat (Dokumente, Ordner, Felder): die Oberflächen-Übersetzung
  // (assets/sprache.js) fasst sie nicht an — ein Ordner „Briefe" bleibt „Briefe".
  const nm = s => '<span data-kein-ue>' + h(s) + '</span>';
  // Für Text, der in einem geschützten Bereich steht (die Felder auf der Seite tragen den
  // Namen des Nutzers als Titel): dort wird schon beim Bauen übersetzt.
  const T = s => (WFP.Sprache ? WFP.Sprache.T(s) : s);
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const jetzt = () => new Date().toISOString();

  const TYPEN = {
    text: { name: 'Text', ico: '📝' }, datum: { name: 'Datum', ico: '📅' }, check: { name: 'Kästchen', ico: '☑️' },
    email: { name: 'E-Mail', ico: '✉️' }, tel: { name: 'Telefon', ico: '📞' }, url: { name: 'Internetadresse', ico: '🔗' },
    kdnr: { name: 'Kundennummer', ico: '🔢' }, artnr: { name: 'Artikelnummer', ico: '🏷️' }, qr: { name: 'QR-Code', ico: '▦' }, unterschrift: { name: 'Unterschrift', ico: '✒️' }
  };
  const GROESSE = { text: [28, 2.2], datum: [16, 2.2], email: [28, 2.2], tel: [20, 2.2], url: [28, 2.2], kdnr: [16, 2.2], artnr: [16, 2.2], check: [2.6, 1.9], qr: [14, 10], unterschrift: [30, 4.5] };

  /* ---------- Einstellungen ---------- */
  const EINST_KEY = 'wfpdf_einst_v1';
  const EINST = Object.assign({ anbieter: 'mistral', schluessel: {}, modell: {}, uebModell: {}, linien: true, kiOk: {}, ueVon: 'de', ueNach: 'ru', ueRueck: true, bild: false }, lesen(EINST_KEY));
  if (!EINST.uebModell) EINST.uebModell = {};
  function lesen(k) { try { return JSON.parse(localStorage.getItem(k) || 'null') || {}; } catch (_) { return {}; } }
  function einstSpeichern() { try { localStorage.setItem(EINST_KEY, JSON.stringify(EINST)); } catch (_) {} }
  const kiCfg = () => ({ anbieter: EINST.anbieter, schluessel: EINST.schluessel[EINST.anbieter] || '', modell: EINST.modell[EINST.anbieter] || '' });
  /* Wege, die die Hülle ausschaltet (1.2.15): WFP.wegeAus = ['chrome', 'kiErkennen', 'chatgpt'], vor app.js gesetzt. Ein genannter Weg erscheint nirgends (Knopf, Hilfe,
     Meldungen, Datenschutz) und ist auch über den Code gesperrt (uebersetzung.js, erkennung.js, scanner.js prüfen selbst). Wer irgendwo einen dieser Wege nennt oder
     empfiehlt, fragt hier. impressum.html ist eine eigene Seite und liest die gemerkte Liste. */
  const wegAus = w => Array.isArray(window.WFP && WFP.wegeAus) && WFP.wegeAus.includes(w), WEG_AUS = 'Dieser Weg ist in dieser App ausgeschaltet.';
  try { if (Array.isArray(window.WFP && WFP.wegeAus) && WFP.wegeAus.length) localStorage.setItem('wfpdf_wege_aus_v1', JSON.stringify(WFP.wegeAus)); else localStorage.removeItem('wfpdf_wege_aus_v1'); } catch (_) {}
  const kiBereit = () => !!(EINST.schluessel[EINST.anbieter] || '').trim();

  /* ---------- Zustand ---------- */
  const S = { ordner: [], docs: [], kaputt: [], aktOrdner: 'alle', doc: null, bytes: null, pdf: null, modus: 'bearbeiten', sel: null,
    zoom: 1, platzieren: null, beob: null, funde: [], fund: new Map() };

  /* ---------- Kleinkram ---------- */
  let _tt = null;
  function toast(txt, aktion) {
    const t = $('toast'); t.innerHTML = h(txt); t.classList.add('an');
    if (aktion) { const b = document.createElement('button'); b.textContent = aktion.text; b.onclick = () => { t.classList.remove('an'); aktion.tun(); }; t.appendChild(b); }
    clearTimeout(_tt); _tt = setTimeout(() => t.classList.remove('an'), aktion ? 7000 : 4200);
  }
  function hops() { const f = $('floh'); f.classList.remove('hopst'); void f.offsetWidth; f.classList.add('hopst'); }
  function dialog(html, onMount) {
    const g = document.createElement('div'); g.className = 'dlg-grund';
    g.innerHTML = '<div class="dlg" role="dialog" aria-modal="true">' + html + '</div>';
    g.addEventListener('click', e => { if (e.target === g) zu(); });
    const zu = () => { g.remove(); document.removeEventListener('keydown', esc); };
    const esc = e => { if (e.key === 'Escape') zu(); };
    document.addEventListener('keydown', esc);
    $('modals').appendChild(g);
    if (onMount) onMount(g.querySelector('.dlg'), zu);
    return zu;
  }
  function frage(titel, text, ja, nein) {
    return new Promise(res => {
      dialog(`<h2>${h(titel)}</h2><div>${text}</div><div class="zeile"><button class="knopf" data-n>${h(nein || 'Abbrechen')}</button><button class="knopf rot" data-j>${h(ja || 'OK')}</button></div>`,
        (d, zu) => { d.querySelector('[data-j]').onclick = () => { zu(); res(true); }; d.querySelector('[data-n]').onclick = () => { zu(); res(false); }; d.querySelector('[data-j]').focus(); });
    });
  }
  /* Reinigung vor der KI (Klaus 2026-10-14, Vorbild Sende-Prüfer): was ein Mensch auf der Seite nicht
     sieht, geht nicht mit. EINMAL je Sendevorgang wird angehalten und gezeigt, was fehlen wird;
     danach läuft er mit der sicheren Fassung weiter. Was entfernt wurde, steht am Dokument
     (d.kiEntfernt) und im Prüfbericht — erst NACH dem „Ja", denn ohne Senden ist nichts entfernt. */
  function kiReiniger(weg) {
    const RE = WFP.Reinigung, st = { gefragt: false, ok: true, n: 0 };
    async function halt(d, liste) {
      if (!liste.length) return st.ok;
      if (!st.gefragt) {
        st.gefragt = true;
        const zeig = liste.slice(0, 8).map(e => `<li data-ki-entfernt-stueck><b data-g>${h(RE.grundSatz(e.grund))}</b>${e.seite ? ` · <span data-s>Seite ${h(e.seite)}</span>` : ''}<br><span data-kein-ue>„${h(String(e.text).slice(0, 120))}“</span></li>`).join('');
        st.ok = await frage('Versteckten Text gefunden', `<div data-ki-halt><p>In <b><span data-kein-ue>${h(d.name)}</span></b> steht Text, den man auf der Seite nicht sieht. Eine KI oder ein Übersetzer würde ihn trotzdem lesen.</p><ul>${zeig}</ul>${liste.length > 8 ? `<p class="hinweis">… und weitere Stellen.</p>` : ''}<p>Gesendet wird die sichere Fassung: <b>ohne</b> diesen Text. Was entfernt wurde, wird mit dem Dokument gespeichert und steht im Prüfbericht. Das Dokument selbst bleibt unverändert.</p></div>`, 'Ohne ihn senden', 'Abbrechen');
      }
      if (st.ok) { RE.vermerken(d, liste, weg); st.n += liste.length; }
      return st.ok;
    }
    return { halt, st };
  }
  function eingabe(titel, label, wert) {
    return new Promise(res => {
      dialog(`<h2>${h(titel)}</h2><label>${h(label)}</label><input type="text" data-e value="${h(wert || '')}"><div class="zeile"><button class="knopf" data-n>Abbrechen</button><button class="knopf rot" data-j>OK</button></div>`,
        (d, zu) => {
          const i = d.querySelector('[data-e]'); i.focus(); i.select();
          const ok = () => { const v = i.value.trim(); zu(); res(v || null); };
          d.querySelector('[data-j]').onclick = ok; i.onkeydown = e => { if (e.key === 'Enter') ok(); };
          d.querySelector('[data-n]').onclick = () => { zu(); res(null); };
        });
    });
  }
  function fortschritt(titel, abbrechen) {
    let zuF = null, el = null, tx = null;
    dialog(`<h2 class="fb-kopf"><span class="dreher" aria-hidden="true"></span>${h(titel)}</h2><div class="fortschritt"><i></i></div><p class="hinweis" data-t>…</p>${abbrechen ? '<div class="zeile"><button class="knopf" data-abbruch>⏹ Abbrechen</button></div>' : ''}`, (d, zu) => {
      zuF = zu; el = d.querySelector('.fortschritt i'); tx = d.querySelector('[data-t]');
      const ab = d.querySelector('[data-abbruch]'); if (ab) ab.onclick = () => { ab.disabled = true; ab.textContent = 'Wird nach dieser Seite angehalten …'; abbrechen(); };
    });
    // Wartet die App auf etwas Langes (KI-Antwort), kriecht der Balken Richtung „bis",
    // läuft ein Streifen darüber und die Sekunden zählen mit — sonst sieht es aus wie stehengeblieben.
    let uhr = null;
    const stopp = () => { clearInterval(uhr); uhr = null; if (el) el.parentNode.classList.remove('laeuft'); };
    return {
      setze(anteil, text, bis) {
        stopp();
        if (el) el.style.width = Math.round(anteil * 100) + '%';
        if (tx && text) tx.textContent = text;
        if (bis > anteil && el) {
          el.parentNode.classList.add('laeuft');
          const t0 = Date.now();
          uhr = setInterval(() => {
            const s = (Date.now() - t0) / 1000;
            el.style.width = ((anteil + (bis - anteil) * (1 - Math.exp(-s / 25))) * 100).toFixed(1) + '%';
            if (tx) tx.textContent = text + ' · ' + Math.round(s) + ' s';
          }, 500);
        }
      },
      zu() { stopp(); if (zuF) zuF(); }
    };
  }
  function laden(dateiname, bytes, typ) {
    const blob = new Blob([bytes], { type: typ || 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = dateiname; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return blob;
  }
  const dateiName = s => (String(s || 'Dokument').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'Dokument');

  /* ---------- Versionsnummer (Klaus 2026-10-22) ----------
     „Damit man prüfen kann, ob es sich um eine ältere oder jüngere Version handelt": unten beim
     Impressum und hinten in den Einstellungen. EINE Quelle: <meta name="wfp-version"> in index.html
     (tests/version.mjs hält sie gleich mit package.json und CACHE_VERSION). Die Pro-App setzt dort
     ihre eigene App-Nummer ein und meldet das mit dem Ereignis „wfp-version". */
  function versionNummer() {
    const m = document.querySelector('meta[name="wfp-version"]');
    return m && /^\d+\.\d+\.\d+$/.test(m.content) ? m.content : '';
  }
  function versionZeigen() {
    const v = versionNummer(), z = 'Version ' + v;
    const f = $('versionFuss'); if (f) { f.textContent = v ? z : ''; f.hidden = !v; }
    document.querySelectorAll('[data-einst-version]').forEach(e => { e.textContent = v ? z : ''; e.hidden = !v; });
  }
  document.addEventListener('wfp-version', versionZeigen);

  /* ---------- Update-Fähnchen (Klaus 2026-11-13) ----------
     Erscheint von selbst neben der Versionsnummer (Fuß und Einstellungen), sobald eine neuere Fassung ausgeliefert ist.
     Gefragt wird version.json neben der Seite (der Worker bedient sie nie aus dem Vorrat): kurz nach dem Start und beim
     Zurückholen, höchstens einmal je Stunde. Verglichen wird die Nummer des Vorrats (data-cache ⟷ "cache") — in der
     Pro-App liegen beide im selben Paket und sind gleich, dort zeigt die Hülle ihr eigenes Fähnchen. Ein Tipp geht den
     vorhandenen Weg (⟳: speichern, neu laden, Dokumente bleiben). Aktuell, ohne Netz oder Fehler: nichts, keine Meldung. */
  const FASSUNG = { neu: '', zuletzt: 0 };
  const vorratZahl = s => { const m = /-v(\d+)$/.exec(String(s || '')); return m ? +m[1] : 0; };
  function fahneZeigen(wurzel) {
    const v = FASSUNG.neu;
    (wurzel || document).querySelectorAll('[data-update-fahne]').forEach(b => {
      b.textContent = v ? 'Update ' + v : ''; b.hidden = !v;
      if (v) { b.title = 'Neue Fassung ' + v + ' steht bereit. Antippen lädt sie, deine Dokumente bleiben.'; b.dataset.updateFahne = v; } else { b.removeAttribute('title'); b.dataset.updateFahne = ''; }
      if (!b.onclick) b.onclick = () => { const n = $('btnNeu'); if (n) n.click(); };
    });
  }
  async function neueFassungPruefen() {
    if (document.visibilityState === 'hidden' || Date.now() - FASSUNG.zuletzt < 3600000) return;
    FASSUNG.zuletzt = Date.now();
    try {
      const m = document.querySelector('meta[name="wfp-version"]'), ich = vorratZahl(m && m.dataset.cache);
      const a = await fetch('./version.json?t=' + Date.now().toString(36), { cache: 'no-store' });
      if (!a.ok) return;
      const j = await a.json();
      FASSUNG.neu = ich && vorratZahl(j && j.cache) > ich && /^\d+\.\d+\.\d+$/.test(String(j.version || '')) ? j.version : '';
      fahneZeigen();
    } catch (_) { /* ohne Netz: still */ }
  }

  /* ---------- Bibliothek ---------- */
  // Fehlen einem Dokument Felder oder Seitenangaben, ist es nicht beschädigt: Felder hat es dann keine, die Seiten nimmt das Öffnen aus der PDF (seiten)
  function ohneLuecken(d, seiten) { if (!d.fields) d.fields = []; if (!d.pages || (seiten && !d.pages.length)) d.pages = seiten || []; return d; }
  /* Vor jeder Arbeit mit Seiten oder Feldern eines Dokuments, das nicht offen ist: fehlende Seitenangaben kommen aus der PDF und werden gemerkt. Ohne sie fielen
     beim Ausgeben alle Einträge still weg. Lässt sich die PDF nicht lesen, ist das ein Fehler, nie ein leeres Ergebnis. */
  async function ganzesDok(d, bytes) {
    if (!d || ohneLuecken(d).pages.length) return d;
    let info; try { const pdf = await pdfjsLib.getDocument({ data: (bytes || await alsU8(await DB.getFile(d.id))).slice(0) }).promise; try { info = await seitenInfo(pdf); } finally { try { pdf.destroy(); } catch (_) {} } }
    catch (e) { console.warn('Seiten lesen', e); throw new Error('Die Seiten von „' + (d.name || '') + '“ ließen sich nicht lesen.'); }
    const setze = x => { ohneLuecken(x); if (!x.pages.length) x.pages = info.map(p => Object.assign({}, p)); };
    setze(d); if (S.docs.some(x => x.id === d.id)) { try { await WFP.dokSetzen(S, DB, d.id, setze); } catch (e) { console.warn('Seiten merken', e); } }
    return d;
  }
  // Nach dem Zeichnen der Bibliothek, je Dokument einmal: nur wo Seitenangaben fehlen, wird die PDF geöffnet
  const _nachgetragen = new Set();
  async function seitenNachtragen() {
    let neu = false;
    for (const d of S.docs.filter(x => !x.pages.length && !_nachgetragen.has(x.id))) { _nachgetragen.add(d.id); try { await ganzesDok(d); neu = true; } catch (_) {} }
    if (neu && $('sc-bib').classList.contains('on')) zeichneBibliothek();
  }
  async function ladeBibliothek() {
    S.ordner = (await DB.all('folders')).sort((a, b) => a.name.localeCompare(b.name, 'de'));
    /* Ein Dokument, das sich nicht zeichnen lässt, nahm bis 1.2.18 die ganze Bibliothek mit (0 Karten). Es kommt nicht in S.docs, sondern wird darüber genannt. */
    const alle = await DB.all('docs'); S.kaputt = alle.filter(WFP.Stand.schaden);
    S.docs = alle.filter(d => !S.kaputt.includes(d)).map(d => ohneLuecken(d)).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    // Was DB.putFile/del weggeworfen hat, fällt auch aus dem Vorrat
    try { const da = new Set(await DB.keys('texte')); for (const id of [...TEXTE.keys()]) if (!da.has(id) && TEXTE.get(id).length) TEXTE.delete(id); } catch (_) {}
    zeichneBibliothek(); seitenNachtragen();
    /* Pro-Umbau 5 (Klaus 2026-10-28, Leitfaden § 3 und § 5): beim Öffnen werden nur die Karten gezeichnet —
       Name, Zahlen und das Vorschaubild (d.thumb, 260 px) aus dem Fach „docs". Kein PDF wird geöffnet: den
       Seitentext liest erst die Suche nach (texteNachholen in zeichneBibliothek), das Einordnen erst „Einordnen".
       Neue Dokumente ordnet die Bedeutung still nach, solange sie eingeschaltet und nicht angehalten ist (nachordnen). */
    if (BED.zustand === 'bereit') { bedeutungZeichnen(); nachordnen(); }   // die Zeile zählt neue, noch nicht eingeordnete Dokumente
    if (window.WFP && WFP.Bild) WFP.Bild.nachziehen();   // neue Fotos beschreiben, solange „Beschreiben“ in dieser Sitzung lief
  }
  // Eine Karte, die sich trotzdem nicht zeichnen lässt, fehlt allein und wird genannt
  function karteSicher(d, fund) { try { return karte(d, fund); } catch (e) { console.warn('Karte', e); if (!S.kaputt.includes(d)) S.kaputt.push(d); kaputtZeigen(); return ''; } }
  function kaputtZeigen() {
    let k = $('dokKaputt'); const liste = S.kaputt || [];
    if (!liste.length) { if (k) k.remove(); return; }
    if (!k) { k = document.createElement('div'); k.id = 'dokKaputt'; k.className = 'hinweis'; k.setAttribute('role', 'status'); $('dokGitter').before(k); }
    k.innerHTML = '<p>⚠️ Diese Dokumente sind beschädigt und lassen sich nicht anzeigen. Sie bleiben gespeichert. „Reparieren“ behält alle lesbaren Einträge.</p>'
      + liste.map((d, i) => `<div class="zeile" data-kaputt="${i}">${nm(kaputtName(d))}<button class="knopf klein" data-k-heil>Reparieren</button><button class="knopf klein" data-k-pdf>PDF sichern</button><button class="knopf klein" data-k-weg>Löschen</button></div>`).join('');
    k.querySelectorAll('[data-kaputt]').forEach(z => { const d = liste[+z.dataset.kaputt];
      z.querySelector('[data-k-heil]').onclick = () => reparieren(d); z.querySelector('[data-k-pdf]').onclick = () => kaputtPdf(d); z.querySelector('[data-k-weg]').onclick = () => kaputtWeg(d); });
  }
  const kaputtName = d => WFP.Stand.alsText(d && d.name).trim() || 'Dokument';
  async function kaputtPdf(d) { const b = await alsU8(await DB.getFile(d.id)); if (!b) { toast('Zu diesem Dokument liegt keine PDF mehr.'); return; } laden(dateiName(kaputtName(d)) + '.pdf', b, 'application/pdf'); }
  async function kaputtWeg(d) {
    if (!await frage('Dokument löschen?', `<p>„${nm(kaputtName(d))}“ wird aus diesem Browser gelöscht. Das lässt sich nicht rückgängig machen.</p>`, 'Löschen')) return;
    await DB.del('docs', d.id); await DB.del('files', d.id); toast('🗑 gelöscht'); ladeBibliothek();
  }
  // So ein Dokument kam aus einer fremden Datei: es wird danach geprüft wie jeder Arbeitsstand. Erst steht das Neue ganz da, dann geht eine unbrauchbare alte Kennung.
  async function reparieren(d) {
    try {
      const b = await alsU8(await DB.getFile(d.id)); if (!b) throw new Error('keine PDF');
      const n = await standOrdnen(d, b); n.vonAussen = true; delete n.pruefung; delete n.pruefGefragt;
      if (n.id !== d.id) { await DB.putFile(n.id, b); const o = await DB.get('files', d.id + ORIGINAL); if (o) await DB.put('files', Object.assign({}, o, { id: n.id + ORIGINAL })); }
      ersetztZaehlen(n.id); await DB.put('docs', n);
      if (n.id !== d.id) { await DB.del('docs', d.id); await DB.del('files', d.id); }
      await ladeBibliothek(); ersetztZaehlen(n.id); toast('✓ Dokument repariert'); return;
    } catch (e) { console.warn('Reparieren', e); toast('Das Dokument ließ sich nicht reparieren. Sichere die PDF und lies sie neu ein.'); }
    await ladeBibliothek();
  }
  function offeneVorschlaege(d) { return (d.fields || []).filter(f => !f.geprueft).length; }
  /* Sortierung der Bibliothek (Klaus 2026-09-26: „Seite 1 bis 40 als erstes, dann Seite 41 bis 81
     … nach Dateinamen geordnet oder nach Dateigröße"). Namen werden NATÜRLICH verglichen:
     „Teil 2" vor „Teil 10", „S. 41–80" vor „S. 321–360". Vorgabe ist der Name. Bei einer Suche
     ordnet weiter die Trefferstärke. Die Wahl liegt in den Einstellungen dieses Browsers. */
  const SORTIERUNG = { name: 'Name (1, 2 … 10)', neu: 'Zuletzt geändert', erstellt: 'Erstellungsdatum', groesse: 'Dateigröße', seiten: 'Seitenzahl', brief: 'Briefdatum, Absender' };
  /* Erstellungsdatum (Klaus 2026-09-27: „nach Datum suchen … nur das Dokument, nicht der Inhalt.
     Wann wurde das Datum erstellt?"). Gemeint ist der Tag, an dem das Dokument HIER angelegt wurde
     (createdAt) — nicht ein Datum im Text; das findet die gewöhnliche Suche. Der Tag wird in der
     Ortszeit gerechnet: ein um 00:30 angelegtes Dokument gehört zum Tag, den das Gerät anzeigt.
     Dokumente ohne createdAt (sehr alte Stände) haben keinen Tag: sie stehen beim Sortieren hinten
     und passen zu keinem Datum. */
  const tagVon = iso => { if (!iso) return ''; const t = new Date(iso); if (isNaN(t)) return ''; const z = n => String(n).padStart(2, '0'); return t.getFullYear() + '-' + z(t.getMonth() + 1) + '-' + z(t.getDate()); };
  const tagText = tag => tag ? tag.slice(8, 10) + '.' + tag.slice(5, 7) + '.' + tag.slice(0, 4) : '';
  // Zeitraum „von – bis" nach dem Erstellungsdatum (Klaus 2026-09-27: „von bis ist besser … in der Woche
  // eingrenzen"). Beide Enden gehören dazu; fehlt eines, ist die Seite offen. S.von/S.bis: JJJJ-MM-TT.
  const imZeitraum = d => { if (!S.von && !S.bis) return true; const t = tagVon(d.createdAt); return !!t && (!S.von || t >= S.von) && (!S.bis || t <= S.bis); };
  const zeitraumText = () => S.von && S.bis ? (S.von === S.bis ? tagText(S.von) : tagText(S.von) + ' – ' + tagText(S.bis)) : S.von ? 'ab ' + tagText(S.von) : S.bis ? 'bis ' + tagText(S.bis) : '';
  const zeitraumLeer = () => S.von && S.bis ? (S.von === S.bis ? 'Kein Dokument wurde am ' + tagText(S.von) + ' erstellt.' : 'Kein Dokument wurde zwischen dem ' + tagText(S.von) + ' und dem ' + tagText(S.bis) + ' erstellt.')
    : S.von ? 'Kein Dokument wurde ab dem ' + tagText(S.von) + ' erstellt.' : 'Kein Dokument wurde bis zum ' + tagText(S.bis) + ' erstellt.';
  if (!SORTIERUNG[EINST.sortierung]) EINST.sortierung = 'name';
  const NAMEN_FOLGE = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });   // einmal angelegt: bei Tausenden Dokumenten um ein Vielfaches schneller als localeCompare je Paar
  const namensVergleich = (a, b) => NAMEN_FOLGE.compare(a.name, b.name);
  function sortiere(liste) {
    const art = EINST.sortierung;
    if (art === 'groesse') {
      const fehlt = liste.filter(d => !_groesse.has(d.id));
      // Größen stehen nicht am Dokument — einmal nachlesen, dann neu zeichnen (fail-soft: fehlt eine, zählt sie als 0)
      if (fehlt.length && !sortiere._laeuft) { sortiere._laeuft = true; Promise.all(fehlt.map(d => dateiGroesse(d.id).catch(() => 0))).finally(() => { sortiere._laeuft = false; zeichneBibliothek(); }); }
      return liste.sort((a, b) => (_groesse.get(b.id) || 0) - (_groesse.get(a.id) || 0) || namensVergleich(a, b));
    }
    // Briefkopf (Pro-Umbau 14 D): Briefdatum (sonst Eingang) → Absender → Kundennummer → Wichtigkeit; fehlende werden nachgelesen
    if (art === 'brief' && BKA()) { if (S.docs.some(d => !d.briefkopf)) BKA().nachholen(); return liste.sort(WFP.Briefkopf.vergleich); }
    if (art === 'seiten') return liste.sort((a, b) => b.pages.length - a.pages.length || namensVergleich(a, b));
    if (art === 'neu') return liste.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    if (art === 'erstellt') return liste.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || namensVergleich(a, b));
    return liste.sort(namensVergleich);
  }
  const mbText = n => n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  function zeichneBibliothek() {
    // Suche (Klaus 2026-09-26): Name, Ordner, Feldinhalte UND der Text der Seiten — mit Fundstellen.
    // Die Rechnung steht in assets/suche.js; hier nur Auswahl und Anzeige. Gerechnet wird über ALLE
    // Dokumente, damit jeder Ordner-Knopf seine Trefferzahl zeigt; angezeigt nur der gewählte Ordner.
    const such = SU.anfrage(S.suche);
    // Seitentext erst für die Suche lesen (Pro-Umbau 5): ohne Suche öffnet die Bibliothek kein PDF
    if (such.length && S.docs.some(d => !TEXTE.has(d.id))) texteNachholen().catch(() => {});
    const FUND = new Map();
    if (such.length) for (const d of S.docs) {
      const ordn = S.ordner.find(x => x.id === d.folderId);
      // Bildbeschreibung (Sitzung 4): eigene Worte und Modellworte zählen wie Feldinhalte (assets/bildbeschreibung.js)
      const r = SU.sucheDok(Object.assign({}, d, { ordner: ordn ? ordn.name : '', fields: (d.fields || []).concat(bildFelder(d)) }), TEXTE.get(d.id) || null, such); if (r) FUND.set(d.id, r);
    }
    const imO = (d, id) => id === 'alle' ? true : id === 'ohne' ? !d.folderId || !S.ordner.some(x => x.id === d.folderId) : d.folderId === id;
    const treffO = id => S.docs.reduce((n, d) => n + (FUND.has(d.id) && imO(d, id) ? FUND.get(d.id).treffer : 0), 0);
    const tz = id => such.length ? `<span class="treffer-zahl" data-treffer="${treffO(id)}" title="Treffer in diesem Ordner">🔎${treffO(id)}</span>` : '';
    const anz = id => S.docs.filter(d => id === 'alle' ? true : id === 'ohne' ? !d.folderId || !S.ordner.some(o => o.id === d.folderId) : d.folderId === id).length;
    let html = `<button class="ordner-chip${S.aktOrdner === 'alle' ? ' on' : ''}" data-o="alle">Alle<span class="anz">${anz('alle')}</span>${tz('alle')}</button>`;
    for (const o of S.ordner) html += `<button class="ordner-chip${S.aktOrdner === o.id ? ' on' : ''}" data-o="${o.id}">${o.bereich === 'uebersetzung' ? '🌐 ' : '🗂️ '}${nm(o.name)}<span class="anz">${anz(o.id)}</span>${tz(o.id)}</button>`;
    if (S.ordner.length && anz('ohne')) html += `<button class="ordner-chip${S.aktOrdner === 'ohne' ? ' on' : ''}" data-o="ohne">Ohne Ordner<span class="anz">${anz('ohne')}</span>${tz('ohne')}</button>`;
    html += `<button class="ordner-chip" data-neu>＋ Ordner</button>`;
    const ol = $('ordnerLeiste'); ol.innerHTML = html;
    ol.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { S.aktOrdner = b.dataset.o; zeichneBibliothek(); if (window.WFP && WFP.Stapel) WFP.Stapel.ordnerGeoeffnet(b.dataset.o); });   // Ordner „Eingang“: Stapel im Hintergrund vorbereiten
    ol.querySelector('[data-neu]').onclick = neuerOrdner;

    const akt = $('ordnerAktionen'); const o = S.ordner.find(x => x.id === S.aktOrdner);
    // Ist ein Ordner gewählt, zeigt die Suche NUR ihn (Klaus 2026-09-26) — ein Knopf hebt das auf.
    const imOrdner = d => imO(d, S.aktOrdner);
    S.fund = FUND;
    // Schalter „Bildbeschreibung" an: nur Fotos, die eine Beschreibung haben (eigene Worte oder vom Modell)
    const bildFilter = d => !bildFilterAn() || (WFP.Bild && WFP.Bild.beschrieben(d));
    const themaFilter = d => !BKA() || BKA().passtThema(d, S.thema);
    const sicht = S.sicht = S.docs.filter(d => imOrdner(d) && (!such.length || FUND.has(d.id)) && imZeitraum(d) && themaFilter(d) && bildFilter(d));
    if (such.length) sicht.sort((a, b) => FUND.get(b.id).stufe - FUND.get(a.id).stufe || FUND.get(b.id).punkte - FUND.get(a.id).punkte);   // erst, was im Namen passt (stufe), dann die Treffer
    else { sortiere(sicht); if (umgedreht()) sicht.reverse(); }
    // EIN Kasten für Sortieren UND den Zeitraum (Klaus 2026-09-27: „nicht außerhalb des Containers, weil es
    // wieder zu viel Platz wegnimmt … wenn es im Container mit drin ist, klappt es sich mit ein").
    // Zugeklappt nennt die Kopfzeile, wonach sortiert und welcher Zeitraum gewählt ist — eine Eingrenzung,
    // die man zugeklappt nicht sieht, wäre eine still fehlende Liste.
    const zr = zeitraumText();
    const zeitraumZeigen = EINST.sortierung === 'erstellt' || S.von || S.bis;
    const sortWahl = S.docs.length ? `<details class="sortier-box" data-sortbox${S.sortOffen ? ' open' : ''}><summary>⇅ Sortieren${zr ? ` <span class="zeitraum-kurz" data-zeitraumkurz>📅 ${h(zr)}</span>` : ''}</summary>`
      + `<div class="sortier-inhalt"><label class="sortier">Sortieren nach: <select data-sort>${Object.entries(SORTIERUNG).map(([k, v]) => `<option value="${k}"${k === EINST.sortierung ? ' selected' : ''}>${v}</option>`).join('')}</select></label>`
      + (such.length ? '<span class="hinweis klein">Bei einer Suche steht vorn, was im Namen passt, danach zählt die Trefferzahl.</span>' : '')
      + (BKA() && (EINST.sortierung === 'brief' || S.thema || BKA().themen(S.docs).length) ? `<label class="sortier">Thema: <select data-thema><option value="">alle</option>${BKA().themen(S.docs).map(t => `<option value="${h(t)}"${S.thema === t ? ' selected' : ''}>${h(t)}</option>`).join('')}<option value="-"${S.thema === '-' ? ' selected' : ''}>ohne Thema</option></select></label>` : '')
      + (zeitraumZeigen ? `<div class="zeitraum" data-zeitraum>📅 Erstellt von <input type="date" data-von value="${h(S.von || '')}"> bis <input type="date" data-bis value="${h(S.bis || '')}">${S.von || S.bis ? '<button class="knopf klein" data-datumweg title="Zeitraum wieder weglassen">✕ jedes Datum</button>' : ''}</div>` : '')
      + '</div></details>' : '';
    akt.innerHTML = sortWahl + (o && S.docs.some(d => d.folderId === o.id) ? `<button class="knopf" data-ausgabe>📤 Ordner ausgeben</button>` : '') + (sicht.length ? `<button class="knopf" data-ueb>🌐 Übersetzen${sicht.length > 1 ? ' — Dokumente wählen' : ''}</button><button class="knopf" data-erk>🤖 Felder erkennen${sicht.length > 1 ? ' — Dokumente wählen' : ''}</button>` : '')
      + (o ? `<button class="knopf" data-ren>✎ Ordner umbenennen</button><button class="knopf gefahr" data-del>🗑 Ordner löschen</button>` : '');
    const q = s => akt.querySelector(s);
    // Offen/zu merkt sich S.sortOffen. „toggle" feuert erst in einer späteren Aufgabe — wer im Kasten wählt,
    // liest deshalb den Kasten SELBST (sonst klappt ein schneller Griff ihn beim Neuzeichnen wieder zu).
    const kastenOffen = () => { const b = q('[data-sortbox]'); if (b) S.sortOffen = b.open; };
    if (q('[data-sortbox]')) q('[data-sortbox]').ontoggle = kastenOffen;
    // „Erstellungsdatum" gewählt → der Zeitraum steht da (der Kasten ist offen, man hat ja darin gewählt),
    // und der Kalender für „von" geht gleich auf.
    if (q('[data-thema]')) q('[data-thema]').onchange = e => { S.thema = e.target.value; kastenOffen(); zeichneBibliothek(); };
    if (q('[data-sort]')) q('[data-sort]').onchange = e => { EINST.sortierung = e.target.value; einstSpeichern(); kastenOffen(); zeichneBibliothek();
      if (e.target.value === 'erstellt') { const v = $('ordnerAktionen').querySelector('[data-von]'); if (v) { v.focus(); try { v.showPicker(); } catch (_) {} } } };
    // Widersprechen sich die Enden, gewinnt das gerade gewählte, und das andere rückt auf denselben Tag —
    // so steht nie still eine leere Liste da, und im Feld sieht man, was gilt.
    const zeitraumSetzen = welches => () => { let v = q('[data-von]').value || '', b = q('[data-bis]').value || ''; if (v && b && v > b) { if (welches === 'von') b = v; else v = b; } S.von = v; S.bis = b; kastenOffen(); zeichneBibliothek(); };
    if (q('[data-von]')) { q('[data-von]').onchange = zeitraumSetzen('von'); q('[data-bis]').onchange = zeitraumSetzen('bis'); }
    if (q('[data-datumweg]')) q('[data-datumweg]').onclick = () => { S.von = S.bis = ''; zeichneBibliothek(); };
    if (q('[data-ausgabe]')) q('[data-ausgabe]').onclick = () => ordnerAusgabe(o);
    if (q('[data-erk]')) q('[data-erk]').onclick = () => erkennenDialog(sicht.map(d => d.id));
    if (q('[data-ueb]')) q('[data-ueb]').onclick = () => uebersetzenDialog(sicht.filter(d => !d.uebersetzung).map(d => d.id).concat(sicht.filter(d => d.uebersetzung).map(d => d.id)));
    if (q('[data-ren]')) q('[data-ren]').onclick = async () => { const n = await eingabe('Ordner umbenennen', 'Name', o.name); if (!n) return; const alt = o.name; o.name = n; await DB.put('folders', o);
      // Abgeleitete Ordner („Beispiele · EN") ziehen mit, solange sie noch den alten Namen vorn tragen.
      // Wer einen davon selbst umbenannt hat, behält seinen Namen.
      for (const x of S.ordner) if (x !== o && stammOrdner(x) === stammOrdner(o) && abkoemmling(x, o) && x.name.startsWith(alt + ' · ')) { x.name = n + x.name.slice(alt.length); await DB.put('folders', x); }
      ladeBibliothek(); };
    if (q('[data-del]')) q('[data-del]').onclick = async () => {
      if (!await frage('Ordner löschen?', `<p>Der Ordner „${nm(o.name)}" wird gelöscht. Die ${anz(o.id)} Dokumente darin bleiben erhalten und stehen danach unter „Ohne Ordner".</p>`, 'Ordner löschen')) return;
      for (const d of S.docs.filter(d => d.folderId === o.id)) { d.folderId = null; await WFP.dbSchreiben(DB, 'docs', d); }
      await DB.del('folders', o.id); S.aktOrdner = 'alle'; ladeBibliothek();
    };

    sicherungErinnerung();
    wahlLeiste();
    pruefLeiste();
    if (window.WFP && WFP.Stapel) WFP.Stapel.leiste();
    kaputtZeigen();
    const g = $('dokGitter'); _kartenLauf++; delete g.dataset.kartenOffen;
    const nurOrdner = such.length && S.aktOrdner !== 'alle' ? '<div class="hinweis such-ordner" data-suchordner><span>Gesucht nur in diesem Ordner.</span><button class="knopf klein" data-alleordner>In allen Ordnern suchen</button></div>' : '';
    const alleOrdnerKnopf = () => { const an = g.querySelector('[data-bed-angebot-an]'); if (an) an.onclick = bedeutungDialog; const er = g.querySelector('[data-bed-erneut]'); if (er) er.onclick = bedErneut; const b = g.querySelector('[data-alleordner]'); if (b) b.onclick = () => { S.aktOrdner = 'alle'; zeichneBibliothek(); }; };
    if (!sicht.length) {
      if (bildFilterAn() && S.docs.some(d => imOrdner(d) && (!such.length || FUND.has(d.id)) && imZeitraum(d))) { g.innerHTML = nurOrdner + `<div class="leer" data-bildleer><b>Kein Foto mit Bildbeschreibung${such.length ? ' passt zu „' + nm(S.suche.trim()) + '"' : ''}.</b><br>Der Schalter „Bildbeschreibung" zeigt nur beschriebene Fotos.<br><button class="knopf klein" data-bildfilterweg>Schalter aus</button></div>`; g.querySelector('[data-bildfilterweg]').onclick = () => WFP.Bild.filterSetzen(false); alleOrdnerKnopf(); return; }
      if ((S.von || S.bis) && S.docs.some(d => imOrdner(d) && (!such.length || FUND.has(d.id)))) { g.innerHTML = nurOrdner + `<div class="leer" data-datumleer><b>${h(zeitraumLeer())}</b>${such.length ? '<br>' + h('Die Suche ist dabei mitgezählt.') : ''}<br><button class="knopf klein" data-datumweg2>✕ jedes Datum</button></div>`; g.querySelector('[data-datumweg2]').onclick = () => { S.von = S.bis = ''; zeichneBibliothek(); }; alleOrdnerKnopf(); return; }
      if (such.length) { const bz = bedeutungZusatz(FUND, imOrdner); g.innerHTML = nurOrdner + `<div class="leer" data-suchleer><b>Kein Dokument passt zu „${nm(S.suche.trim())}".</b>${bz.docs.length ? '<br>Nach Wörtern nicht — nach Bedeutung schon, siehe unten.' : ''}</div>` + bz.html + suchStand(); kartenBinden(g, FUND); alleOrdnerKnopf(); return; }
      g.innerHTML = `<div class="leer"><b>Noch keine Dokumente${o ? ' in diesem Ordner' : ''}.</b><br>Oben ein PDF oder Bild wählen, ein Blatt scannen oder einen ganzen Ordner einlesen. Du kannst Dateien auch einfach hierher ziehen.</div>`;
      return;
    }
    const bz = such.length ? bedeutungZusatz(FUND, imOrdner) : { html: '', docs: [] };
    /* Große Bibliothek (1.2.18): sofort nur die ersten Karten, mindestens bis unter die Stelle, an der man gerade steht; der Rest kommt in Stücken nach, damit
       nichts hängt. Reihenfolge und Bindung sind dieselben. Solange Karten fehlen, trägt #dokGitter data-karten-offen (Zahl). */
    const sofort = Math.max(KARTEN_SOFORT, bisHierhin(g)), rest = sicht.slice(sofort);
    g.innerHTML = nurOrdner + sicht.slice(0, sofort).map(d => karteSicher(d, FUND.get(d.id))).join('') + (rest.length ? '<i data-karten-rest hidden></i>' : '') + bz.html + (such.length ? suchStand() : '');
    alleOrdnerKnopf();
    kartenBinden(g, FUND);
    if (rest.length) kartenNachlegen(g, rest, FUND, _kartenLauf);
  }
  // Eine Hülle dreht die Sortierung um („älteste zuerst“), bevor Karten entstehen; ein Fehler dort heißt: nicht umgedreht
  const umgedreht = () => { try { return typeof window.WFPListeUmgedreht === 'function' && window.WFPListeUmgedreht() === true; } catch (_) { return false; } };
  const KARTEN_SOFORT = 40, KARTEN_STUECK = 20;
  let _kartenLauf = 0;
  // Wie viele Karten braucht es, damit die Seite beim Neuzeichnen nicht unter dem Finger wegspringt?
  function bisHierhin(g) {
    if (window.scrollY < 200) return 0;
    const k = g.querySelectorAll('.dok'); let a = 0, b = k.length;
    while (a < b) { const m = (a + b) >> 1; if (k[m].getBoundingClientRect().top < innerHeight) a = m + 1; else b = m; }
    return a ? a + KARTEN_STUECK : 0;
  }
  async function kartenNachlegen(g, rest, FUND, lauf) {
    for (let i = 0; i < rest.length; i += KARTEN_STUECK) {
      g.dataset.kartenOffen = rest.length - i;
      await new Promise(r => setTimeout(r, 0));
      const marke = g.querySelector('[data-karten-rest]'); if (lauf !== _kartenLauf || !marke) return;   // inzwischen neu gezeichnet
      const stueck = rest.slice(i, i + KARTEN_STUECK), ids = new Set(stueck.map(d => d.id)), da = new Set(); for (const x of S.docs) if (ids.has(x.id)) da.add(x.id);
      const neu = document.createElement('div'); neu.innerHTML = stueck.filter(d => da.has(d.id)).map(d => karteSicher(d, FUND.get(d.id))).join('');
      kartenBinden(neu, FUND); marke.before(...neu.children);
    }
    const marke = g.querySelector('[data-karten-rest]'); if (marke) marke.remove();
    delete g.dataset.kartenOffen;
  }
  /* Eine Dokument-Karte. fund: Wort-Treffer (assets/suche.js) oder Bedeutungs-Treffer ({ bedeutung }). */
  function karte(d, fund) {
      const v = offeneVorschlaege(d), ord = S.ordner.find(x => x.id === d.folderId);
      const tr = fund && !fund.bedeutung ? fund.treffer : 0;
      const nae = fund && fund.bedeutung ? `<span class="treffer-zahl naehe-zahl dok-treffer" data-naehe="${fund.w.toFixed(3)}" title="Nähe zur Frage — eine Rangfolge, keine Prozent">🧠 ${fund.w.toFixed(2).replace('.', ',')}</span>` : '';
      return `<div class="dok${WAHL.has(d.id) ? ' gewaehlt' : ''}" data-id="${d.id}"${fund && fund.bedeutung ? ' data-bedeutung' + (fund.schwach ? ' data-schwach' : '') : ''}>${nae}${tr ? `<span class="treffer-zahl dok-treffer" data-treffer="${tr}" title="Treffer in diesem Dokument">🔎${tr}</span>` : ''}
        <button class="dok-hoch" data-hoch title="Ganz nach oben" aria-label="Ganz nach oben">↑</button>
        <button class="dok-haken" data-haken title="Auswählen (mehrere teilen oder verschieben)" aria-label="Auswählen" aria-pressed="${WAHL.has(d.id)}">${WAHL.has(d.id) ? '✓' : ''}</button>
        <button class="dok-bild" data-auf style="background-image:url('${WFP.Stand.istBild(d.thumb) ? d.thumb : ''}')" title="Öffnen">
          <span class="marken">${v ? `<span class="marke-klein ki">🤖 ${v} zu prüfen</span>` : ''}${d.quelle === 'foto' ? '<span class="marke-klein">📷 Foto</span>' : ''}${d.uebersetzung ? `<span class="marke-klein">🌐 ${h((d.uebersetzung.von || '').toUpperCase())}→${h((d.uebersetzung.nach || '').toUpperCase())}${d.uebersetzung.gegenprobe ? ' Gegenprobe' : ''}</span>` : ''}${d.ausgefuellt ? `<span class="marke-klein">↩ ausgefüllt aus ${h((d.ausgefuellt.aus || '').toUpperCase())}</span>` : ''}</span></button>
        <div class="dok-info"><div class="dok-name" data-kein-ue title="${h(d.name)}">${nm(d.name)}</div>
          <div class="dok-meta">${d.pages.length} Seite${d.pages.length === 1 ? '' : 'n'} · ${d.fields.length} Feld${d.fields.length === 1 ? '' : 'er'}${EINST.sortierung === 'groesse' && _groesse.has(d.id) ? ' · ' + mbText(_groesse.get(d.id)) : ''}${ord && S.aktOrdner === 'alle' ? ' · 🗂️ ' + nm(ord.name) : ''}</div>${(EINST.sortierung === 'erstellt' || S.von || S.bis) ? '<div class="dok-meta dok-erstellt" data-erstellt="' + tagVon(d.createdAt) + '">' + (d.createdAt ? h('erstellt ' + tagText(tagVon(d.createdAt))) : h('ohne Erstellungsdatum')) + '</div>' : ''}${(EINST.sortierung === 'brief' || S.thema) && BKA() ? BKA().meta(d) : ''}${pruefMarke(d)}${restMarke(d)}${fund ? (fund.bedeutung ? bedeutungZeile(fund) : fundZeilen(fund)) : ''}</div>
        <div class="dok-akt"><button data-auf title="Öffnen">✏️</button><button data-verschieben title="In Ordner verschieben">🗂️</button><button data-kopie title="Duplizieren (z. B. als Vorlage)">⧉</button><button data-teilen title="Teilen mit … (E-Mail, Messenger …)">📤</button><button data-loeschen title="Löschen">🗑</button></div></div>`;
  }
  /* Pfeil nach oben (Klaus 2026-09-27: „neben dem Markierenpunkt noch ein Pfeil nach oben … komplett
     einmal bis nach oben scrollen. Sonst muss ich die ganzen Dokumente wieder nach oben scrollen").
     Er steht an jeder Karte links neben dem Auswahl-Punkt, aber erst, wenn die Seite ein Stück
     heruntergerollt ist (html.gerollt) — ganz oben hätte er nichts zu tun. */
  function ganzNachOben() { window.scrollTo({ top: 0, behavior: 'smooth' }); }
  const gerolltPruefen = () => document.documentElement.classList.toggle('gerollt', window.scrollY > 160);
  window.addEventListener('scroll', gerolltPruefen, { passive: true });
  function kartenBinden(g, FUND) {
    g.querySelectorAll('.dok').forEach(el => {
      const id = el.dataset.id;
      const fund = el.hasAttribute('data-bedeutung') ? (S.bedeutungFund && S.bedeutungFund.get(id)) : FUND.get(id);
      // Aus der Suche geöffnet: die Fundstellen kommen mit und werden auf der Seite markiert
      // Im Auswahl-Modus wählt ein Tipp, statt zu öffnen — wie bei einer Bilderauswahl
      const auf = () => { if (WAHL_AN) wahlUmschalten(id); else oeffneDok(id, fund); };
      el.querySelectorAll('[data-auf]').forEach(b => b.onclick = auf);
      const fz = el.querySelector('[data-fundzeilen]'); if (fz) fz.onclick = auf;
      el.querySelector('[data-haken]').onclick = () => { WAHL_AN = true; wahlUmschalten(id); };
      el.querySelector('[data-hoch]').onclick = ganzNachOben;
      pruefKnopfBinden(el, id); restBinden(el);
      const bk = el.querySelector('[data-briefkopf-aendern]'); if (bk && BKA()) bk.onclick = e => { e.stopPropagation(); const dd = S.docs.find(x => x.id === id); if (dd) BKA().aendern(dd); };
      const tk = el.querySelector('[data-teilen]'); if (tk) tk.onclick = () => teilenDocs([id]);   // Platzhalter, kein Ausstieg
      ziehenBinden(el, id);
      el.querySelector('[data-verschieben]').onclick = () => verschieben(id);
      el.querySelector('[data-kopie]').onclick = () => duplizieren(id);
      el.querySelector('[data-loeschen]').onclick = () => loeschen(id);
    });
    if (window.WFP && WFP.Bild) WFP.Bild.karten(g);
    if (window.WFP && WFP.Stapel) WFP.Stapel.karten(g);
  }
  const bildFelder = d => (window.WFP && WFP.Bild) ? WFP.Bild.suchFelder(d) : [];
  const bildFilterAn = () => !!(window.WFP && WFP.Bild && WFP.Bild.filterAn());
  // „gefunden wegen …": woran die Suche das Dokument erkannt hat (höchstens drei Zeilen)
  function fundZeilen(r) {
    const z = [], gesehen = new Set();
    for (const f of r.funde) {
      const key = f.art + '|' + (f.page != null ? f.page : '') + '|' + (f.feldId || '') + '|' + f.text; if (gesehen.has(key)) continue; gesehen.add(key);
      const bild = window.WFP && WFP.Bild && WFP.Bild.istBildFund(f);
      const wo = bild ? WFP.Bild.fundWo(f) : f.art === 'name' ? 'Im Namen' : f.art === 'ordner' ? 'Im Ordnernamen' : f.art === 'feld' ? (f.label ? 'Feld' : 'Feld auf Seite ' + (f.page + 1)) : 'Auf Seite ' + (f.page + 1);
      z.push(`<div class="fund-zeile"><span class="fund-wo" data-art="${bild ? 'bild' : f.art}">${h(wo)}</span>${f.art === 'feld' && f.label ? ' ' + nm('„' + f.label + '"') : ''} <span class="fund-text" data-kein-ue>${h(f.text)}</span></div>`);
    }
    const mehr = z.length - 3;
    return `<div class="dok-fund" data-fundzeilen>${z.slice(0, 3).join('')}${mehr > 0 ? `<div class="fund-zeile"><span class="fund-wo" data-art="mehr">${h('und ' + mehr + ' weitere Fundstellen')}</span></div>` : ''}</div>`;
  }
  // Solange der Seitentext noch erfasst wird, sagt die Suche das — sonst sähe „nichts gefunden" endgültig aus.
  function suchStand() {
    const offen = S.docs.filter(d => !TEXTE.has(d.id)).length;
    return offen ? `<div class="hinweis such-stand" data-suchstand>${h('Seitentext wird noch erfasst: ' + (S.docs.length - offen) + ' von ' + S.docs.length + ' Dokumenten')}</div>` : '';
  }

  /* ---------- Suche, Stufe 2: nach Bedeutung (Klaus 2026-09-26) ----------
     „Semantische Suche, Embedding-Modell runterladen mit Ladebalken und Ladezustandsanzeige."
     Modell und Rechnung aus Sage (vendor/sbkim/03_embedding.js, 04_match.js — byte-1:1, dort
     pflegen), dasselbe Modell wie in PWA Toolpoint. FREIWILLIG: erst auf Knopfdruck, und der
     Dialog sagt VORHER, was aus dem Netz kommt. Aus dem Netz kommt nur das Modell (jsDelivr,
     Hugging Face); die Dokumente werden auf dem Gerät eingeordnet und verlassen es nicht.
     Die Zerlegung und Rangfolge stehen in assets/bedeutung.js. */
  const BED = { zustand: 'aus', stand: { prozent: null, geladen: 0, gesamt: 0, datei: '' }, text: '', vek: new Map(), dateien: new Map(), ergebnis: null, fehler: '', ordnet: null, gescheitert: new Map() };
  S.bedeutungFund = new Map();
  const mb = n => (n / 1048576).toFixed(1).replace('.', ',');
  function skriptLaden(src) {
    return new Promise((res, rej) => {
      const el = document.createElement('script'); el.src = src; el.async = true;
      el.onload = () => res(); el.onerror = () => rej(new Error('Datei fehlt: ' + src.split('?')[0]));
      document.head.appendChild(el);
    });
  }
  /* Modul 03 (Sage a38e3f20) hat eigene Fristen in Wachzeit: Antwortet der Rechenteil nicht, fragt es einmal nach, beendet ihn und lädt beim nächsten Aufruf frisch,
     aber nur, was schon auf dem Gerät liegt. Die App stellt die Fristen nur ein (Bauregel § 10: 20 s je Abschnitt; ist das Gerät gemessen, das Zehnfache davon) und
     startet nie selbst einen zweiten Rechenteil daneben. */
  const jeAbschnitt = () => Math.round(BD.jeAbschnitt(BED.msStueck));
  const fristen = () => ({ timeoutMs: BED.fristJe = jeAbschnitt(), minTimeoutMs: BD.FRIST.mindest, loadTimeoutMs: BD.FRIST.laden, pingMs: BD.FRIST.nachfrage });
  // Laden mit Rückhalt der App: jede Meldung über den Fortschritt setzt die Zeit zurück. Ein langsamer Download hat keine Grenze, ein Stillstand schon.
  async function mitFortschritt(laden) {
    let kam = false; const ruf = () => { kam = true; }; window.addEventListener('sbkim:embedding-progress', ruf);
    try { await BD.wachFrist(laden(), BD.FRIST.laden * 1.2, { lebt: () => { const k = kam; kam = false; return k; } }); }
    finally { window.removeEventListener('sbkim:embedding-progress', ruf); }
  }
  /* erlaubt: Der Nutzer hat dem Download gerade zugestimmt. Sonst (und nach jedem geglückten Laden wieder) gilt nurVomGeraet: Modul 03 lädt nur eine vollständige Kopie
     vom Gerät, fragt keinen Server, und auch reload() lädt nichts herunter. neu: den alten Rechenteil verwerfen. */
  let _zustimmung = null;   // läuft gerade ein Laden, dem der Nutzer zugestimmt hat
  function modellInit(erlaubt, neu) {
    if (!erlaubt) return modellInitLauf(false, neu);
    const p = _zustimmung = Promise.resolve().then(() => modellInitLauf(true, neu)); p.catch(() => {}).then(() => { if (_zustimmung === p) _zustimmung = null; }); return p;
  }
  /* Auch andere rechnen mit Modul 03, ohne die App zu fragen: das Mycel-Fenster („Antwort holen“), das Siegel beim Unterschreiben. Für jeden, der nichts sagt, gilt
     „nur vom Gerät“, vom ersten Aufruf an. Festgelegt wird es erst dann: Schon das Festlegen lädt das Modell, und beim Öffnen soll nichts laden. */
  function modellSchuetzen(E) {
    if (!E || E.__wfpNurGeraet) return; const init = E.init, reload = E.reload; let fest = false;
    const festlegen = async o => { if (_zustimmung) await _zustimmung.catch(() => {}); if (!fest) await quelleSetzen(false); await E.init(Object.assign({}, o, { nurVomGeraet: true })); };
    E.init = o => { if (!o || typeof o.nurVomGeraet !== 'boolean') return festlegen(o); fest = o.nurVomGeraet; return init.call(E, o); };
    if (reload) E.reload = () => (fest || _zustimmung ? reload.call(E) : festlegen());
    for (const n of ['embedQuery', 'embedPassage', 'embedQueryBatch', 'embedPassageBatch', 'embedContentVector', 'embedSnippets']) { const f = E[n]; if (typeof f === 'function') E[n] = async (...a) => { if (!fest) await festlegen(); return f.apply(E, a); }; }
    E.__wfpNurGeraet = true;
  }
  async function modellInitLauf(erlaubt, neu) {
    const E = window.SbkimEmbedding, o = Object.assign(fristen(), { nurVomGeraet: !erlaubt });
    try {
      await mitFortschritt(() => { const p = E.init(o); if (!neu || !E.reload) return p; p.catch(() => {}); return E.reload(); });
      if (erlaubt) await E.init(Object.assign(fristen(), { nurVomGeraet: true }));
    } catch (e) {
      // Es liegt etwas da, lässt sich aber nicht starten (kaputte Kopie, im Ordner der Hülle nur config.json): wie „fehlt“, also erst fragen, dann laden
      if (!erlaubt && e && !e.code && !e.stumm && e.name === 'ModelLoadError' && !/transformers\.js-Bibliothek/.test(String(e.message))) throw modellFehlt();
      throw e;
    }
  }
  window.WFP.modellBereit = () => modellBereit();   // für netz.js: nie ungefragt aus dem Netz
  const modellFehlt = () => Object.assign(new Error('Modell liegt nicht auf dem Gerät'), { code: 'modell_nicht_auf_dem_geraet' });
  const verstummt = e => !!e && (e.stumm || e.code === 'zeitueberschreitung' || e.code === 'rechenteil_ausgefallen');
  // Beim Öffnen lädt nur, was gespeichert ist (Bauregel § 5); das Modell erst, wenn gerechnet wird. Nie ungefragt aus dem Netz.
  const netzAn = () => { try { return !!JSON.parse(localStorage.getItem('wfpdf_netz_v1') || '{}').an; } catch (_) { return false; } };   // „Im Netz antworten“ vergleicht jederzeit: dann lädt es wie bisher beim Öffnen
  let _modellLauf = null;
  function modellBereit() {
    if (window.SbkimEmbedding.isReady()) return Promise.resolve();
    return _modellLauf || (_modellLauf = (async () => {
      await quelleSetzen(false);
      BED.modellLaedt = true; bedeutungZeichnen(); await modellInit();
    })().finally(() => { _modellLauf = null; BED.modellLaedt = false; bedeutungZeichnen(); }));
  }
  /* Rechnen: Hängt es oder scheitert es, wird dieselbe Arbeit EINMAL wiederholt (Modul 03 wiederholt eine abgebrochene Suche nicht); erst dann ist es ein Fehler.
     frist: Rückhalt der App in Wachzeit, falls eine Hülle ein Modul ohne eigene Fristen mitbringt. */
  async function rechnen(fn, frist) {
    try {
      for (let versuch = 0; ;) {
        await modellBereit();
        try { return await BD.wachFrist(Promise.resolve().then(fn), frist()); }
        catch (e) {
          if (BED.zustand === 'aus' || versuch++) throw e;
          if (verstummt(e)) { BED.neustart = true; bedeutungZeichnen(); }
          if (e.stumm && window.SbkimEmbedding.reload) { await quelleSetzen(false); await modellInit(false, true); }
        }
      }
    } finally { if (BED.neustart) { BED.neustart = false; bedeutungZeichnen(); } }
  }
  // Das Modell rechnet nicht: die Suche nach Bedeutung steht, die nach Wörtern geht weiter. Nie „bereit“, bis „Erneut versuchen“ gelingt.
  function modellTot(e) {
    if (BED.zustand === 'aus') return;
    BED.zustand = 'fehler'; BED.fehlerArt = e && e.code === 'modell_nicht_auf_dem_geraet' ? 'fehlt' : verstummt(e) ? 'stumm' : ''; BED.fehler = String((e && e.message) || e).slice(0, 200); BED._lauf = null; BED.modellTot = true; BED.fehlerZahl = null; BED.haengt = !!(e && e.stumm);
    bedeutungZeichnen(); if (String(S.suche || '').trim() && $('sc-bib').classList.contains('on')) zeichneBibliothek();
  }
  /* „Erneut versuchen“: liegt das Modell nicht mehr da oder antwortet das vom Gerät auch frisch geladen nicht, wird vor einem Download gefragt. Nach „Nicht laden“
     geht nichts hinaus; liegt es noch auf dem Gerät, wird es von dort noch einmal versucht. */
  let _erneut = null;   // ein zweiter Tipp, während noch nachgesehen oder gefragt wird, öffnet keine zweite Frage
  const bedErneut = () => _erneut || (_erneut = bedErneutLauf().finally(() => { _erneut = null; }));
  async function bedErneutLauf() {
    if (BED.fehlerArt === 'angehalten') { _erneut = null; return bedeutungStarten({ einordnen: false }); }   // wie beim Öffnen
    let erlaubt = false; const da = await modellDa(), E = window.SbkimEmbedding, ausOrdner = BED.fehlerArt === 'stumm' && !BED.ohneOrdner && !!(E && E.getModelSource && E.getModelSource() === 'local');
    if (BED.modellTot && (!da || ausOrdner || BED.fehlerArt === 'fehlt')) {
      const ja = await frage('Das Sprachmodell antwortet nicht', '<p>' + h('Das Modell auf dem Gerät antwortet nicht. Neu aus dem Netz laden (rund 135 MB)?') + '</p>', 'Neu laden', 'Nicht laden');
      if (!ja && !da) return; erlaubt = ja; if (ja && ausOrdner) BED.ohneOrdner = true;   // dann nicht wieder dieselbe Kopie
    }
    _erneut = null;   // ab hier wacht bedeutungStarten selbst; das Einordnen danach darf den Knopf nicht sperren
    return bedeutungStarten({ einordnen: !EINST.bedAngehalten, erlaubt });
  }
  const bedFehlerHtml = () => (BED.fehlerArt === 'angehalten' ? h('Angehalten: Das Eingeordnete ist noch nicht gelesen. Gesucht wird nur nach den Wörtern.') : BED.fehlerArt === 'stumm' ? h('Das Sprachmodell antwortet nicht, auch nach einem neuen Start. Gesucht wird nur nach den Wörtern.')
    : BED.fehlerArt === 'fehlt' ? h('Das Sprachmodell fehlt oder lässt sich nicht starten. „Erneut versuchen“ lädt es nach einer Rückfrage neu, rund 135 MB. Gesucht wird nur nach den Wörtern.')
      : BED.fehlerZahl ? h(BED.fehlerZahl[0] + ' von ' + BED.fehlerZahl[1] + ' Dokumenten konnten nicht eingeordnet werden:') + ` <span data-kein-ue>${h(BED.fehler)}</span>`
      : `Suche nach Bedeutung ging nicht: <span data-kein-ue>${h(BED.fehler)}</span>`);
  async function modulLaden() {
    // Sprachmodell vom eigenen Server (Klaus 2026-10-13), außer auf dem Gerät liegt schon eine vollständige Kopie der anderen Quelle
    const q = await modellQuelle(); window.SBKIM_MODEL_ROOT = q !== null ? q : BED.ohneOrdner ? '' : wurzel();   // Antwortet der eigene Server nicht, nimmt Modul 03 Hugging Face
    if (!window.SbkimEmbedding) await skriptLaden('vendor/sbkim/03_embedding.js?v=5');
    modellSchuetzen(window.SbkimEmbedding);
    if (!window.SbkimMatch) await skriptLaden('vendor/sbkim/04_match.js?v=3');
    if (!window.SbkimEmbedding || !window.SbkimMatch) throw new Error('Modul 03/04 nicht geladen');
  }
  // ⓘ-Hilfen: anfangs ZU (Klaus 2026-11-28), die Wahl wird je Stelle gemerkt. Eigener Schlüssel v2 — unter v1 war die Vorgabe „offen“.
  const HILFE_V2 = 'wfpdf_hilfe_v2';
  function hilfeOffen(wo) { try { return JSON.parse(localStorage.getItem(HILFE_V2) || '{}')[wo] === true; } catch (_) { return false; } }
  function hilfeMerken(wo, offen) { try { const o = JSON.parse(localStorage.getItem(HILFE_V2) || '{}'); o[wo] = !!offen; localStorage.setItem(HILFE_V2, JSON.stringify(o)); } catch (_) {} }
  // Die Zustandsanzeige unter dem Suchfeld: aus · lädt (Balken, Prozent, MB) · ordnet ein · bereit · Fehler
  function bedeutungZeichnen() {
    const l = $('bedeutungLeiste'); if (!l) return;
    l.dataset.bedZustand = BED.zustand; l.toggleAttribute('data-bed-still', !!BED.still);
    const z = BED.zustand, st = BED.stand;
    let html = '';
    // Klaus 2026-11-28: Erklärtexte stehen hinter ⓘ (anfangs zu, die Wahl wird gemerkt) — sie nahmen oben zu viel Platz weg
    if (BED.neustart && (z === 'bereit' || z === 'ordnet')) html = `<span class="bed-t" data-bed-text data-bed-neustart>${h('Das Sprachmodell antwortet nicht. Es wird vom Gerät neu geladen …')}</span>`;
    else if (BED.modellLaedt && z === 'bereit') html = `<span class="bed-t" data-bed-text data-bed-modell>${h('Sprachmodell wird geladen …')}</span>`;
    else if (z === 'aus') { const offen = hilfeOffen('bed');
      html = `<button class="knopf klein" type="button" data-bed-an>🧠 Suche nach Bedeutung einschalten</button><button class="bild-info" type="button" data-bed-hilfe aria-expanded="${offen}" aria-controls="bedHilfe" title="${offen ? 'Hilfe ausblenden' : 'Hilfe anzeigen'}" aria-label="Suche nach Bedeutung: Hilfe">ℹ</button><span class="bed-t bed-hilfe" id="bedHilfe"${offen ? '' : ' hidden'}>findet auch Dokumente, in denen andere Wörter stehen</span>`; }
    else if (z === 'laedt') {
      const p = st.prozent;
      html = `<span class="bed-t" data-bed-text>${h(p == null ? 'Sprachmodell wird geladen …' : 'Sprachmodell wird geladen … ' + Math.floor(p) + ' %')}</span>`
        + (st.gesamt ? `<span class="bed-mb" data-bed-mb>${h(mb(st.geladen) + ' / ' + mb(st.gesamt) + ' MB')}</span>` : '')
        + `<div class="fortschritt${p == null ? ' laeuft' : ''}" data-bed-balken role="progressbar" aria-valuemin="0" aria-valuemax="100"${p == null ? '' : ` aria-valuenow="${Math.floor(p)}"`}><i style="width:${p == null ? 100 : p.toFixed(1)}%"></i></div>`;
    } else if (z === 'ordnet') {
      const o = BED.ordnet;
      const p = o && o.gesamt ? Math.min(100, o.fertig / o.gesamt * 100) : 0;
      const sek = ms => (ms / 1000).toFixed(1).replace('.', ',');
      const min = ms => ms < 60000 ? 'unter 1' : String(Math.round(ms / 60000));
      if (BED.still) html = `<span class="bed-t" data-bed-text>${BED.pause ? h('Einordnen macht Pause, bis das andere fertig ist.') : o ? 'Wird eingeordnet: ' + nm(o.name) + h(' · Seite ' + o.seite + ' von ' + o.seiten) : h('Dokumente werden geprüft …')}</span>`;
      else html = (o
        ? `<span class="bed-t" data-bed-text>${'Wird eingeordnet: ' + nm(o.name) + h(' · Seite ' + o.seite + ' von ' + o.seiten)}</span>`
          + `<span class="bed-mb" data-bed-zeit>${h('Dokument ' + o.dok + ' von ' + o.doks + ' · ' + (o.msSeite == null ? 'Zeit je Seite wird gemessen …' : '≈ ' + sek(o.msSeite) + ' s je Seite · noch ≈ ' + min(o.restMs) + ' min'))}</span>`
        : `<span class="bed-t" data-bed-text>${h('Dokumente werden geprüft …')}</span>`)
        + `<div class="fortschritt" data-bed-balken role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(p)}"><i style="width:${p.toFixed(1)}%"></i></div>`;
      html += BED.stopp ? `<span class="bed-t" data-bed-haelt>${h('Hält an …')}</span>` : '<button class="knopf klein" type="button" data-bed-stopp>■ Abbrechen</button>';
      if (o && !BED.still) html += `<span class="bed-t bed-klein" data-bed-schon>${h('Suchen geht schon — was eingeordnet ist, wird gefunden.')}</span>`;
    } else if (z === 'bereit') {
      const offen = offeneEinordnen().length, drin = S.docs.length - offen;   // „bereit“ steht nie ohne Zahl da
      html = `<span class="bed-t" data-bed-text data-bed-drin="${drin}">🧠 ${h(drin ? 'Suche nach Bedeutung an · ' + drin + ' Dokumente eingeordnet' : 'Suche nach Bedeutung an · noch kein Dokument eingeordnet')}</span>`
        + (offen ? `<span class="bed-t" data-bed-offen="${offen}">${h((EINST.bedAngehalten ? 'Angehalten. ' : '') + offen + ' noch nicht eingeordnet — „Einordnen" über den Karten.')}</span>` : '')
        + (offen && BED.neuesModell ? `<span class="bed-t" data-bed-neuesmodell>${h('Neues Sprachmodell: Alle Dokumente werden einmal neu eingeordnet.')}</span>` : '')
        + (offen && BED.gescheitert.size ? `<span class="bed-t" data-bed-gescheitert>${h(BED.gescheitert.size + ' von ' + S.docs.length + ' Dokumenten konnten nicht eingeordnet werden.')}</span><button class="knopf klein" type="button" data-bed-gescheitert-los>↻ Erneut versuchen</button>` : '')
        + '<button class="knopf klein" type="button" data-bed-mehr title="Suche nach Bedeutung: Einstellungen" aria-label="Suche nach Bedeutung: Einstellungen">⚙️</button>';
    }
    else html = `<span class="bed-t bed-fehler" data-bed-text>${BED.fehlerArt === 'angehalten' ? '' : '⚠️ '}${bedFehlerHtml()}</span><button class="knopf klein" type="button" data-bed-nochmal>↻ Erneut versuchen</button><button class="knopf klein" type="button" data-bed-mehr>⚙️</button>`;
    if (BED.wartetAblage && z !== 'aus' && z !== 'fehler') html += `<span class="bed-t" data-bed-wartet>${h('Der Speicher der App ist gerade nicht erreichbar, zum Beispiel weil sie gesperrt ist. Danach geht es von selbst weiter.')}</span>` + (z === 'laedt' ? '<button class="knopf klein" type="button" data-bed-ladehalt>■ Abbrechen</button>' : '');
    if (BED.speicherVoll && (z === 'bereit' || z === 'ordnet')) html += `<span class="bed-t bed-fehler" data-bed-speicher>${h('Der Speicher des Geräts nimmt das Eingeordnete nicht auf. Es gilt nur, bis du die App schließt.')}</span>`;
    l.innerHTML = html;
    const b = sel => l.querySelector(sel);
    if (b('[data-bed-an]')) b('[data-bed-an]').onclick = bedeutungDialog;
    if (b('[data-bed-hilfe]')) b('[data-bed-hilfe]').onclick = () => { hilfeMerken('bed', !hilfeOffen('bed')); bedeutungZeichnen(); };
    if (b('[data-bed-mehr]')) b('[data-bed-mehr]').onclick = bedeutungDialog;
    if (b('[data-bed-gescheitert-los]')) b('[data-bed-gescheitert-los]').onclick = () => einordnenLauf(new Set(BED.gescheitert.keys()));
    if (b('[data-bed-nochmal]')) b('[data-bed-nochmal]').onclick = bedErneut;
    if (b('[data-bed-ladehalt]')) b('[data-bed-ladehalt]').onclick = () => { BED.ladeHalt = true; };
    if (b('[data-bed-stopp]')) b('[data-bed-stopp]').onclick = einordnenStopp;
    pruefLeiste();
  }
  function bedeutungDialog() {
    const an = BED.zustand !== 'aus';
    dialog(`<h2>🧠 Suche nach Bedeutung</h2>
      <p>Die Wortsuche findet, was wörtlich dasteht. Die Suche nach Bedeutung findet auch Dokumente, in denen <b>andere Wörter</b> stehen — „Kündigung" findet den Brief, in dem „Vertrag beenden" steht.</p>
      <p><b>Was dafür aus dem Netz kommt:</b> einmalig ein Sprachmodell (multilingual-e5-small, rund 135 MB): das Programm von jsDelivr, die Modelldateien vom Server des Betreibers (family-projekt.de); antwortet er nicht, von Hugging Face. Der Balken zeigt, wie viel schon da ist. Danach liegt es im Speicher dieses Browsers.</p>
      <p><b>Was NICHT ins Netz geht:</b> deine Dokumente. Sie werden auf diesem Gerät eingeordnet.</p>
      <p class="hinweis">Eingeordnet werden <b>alle Seiten</b>, Satz für Satz. Bei einem langen Handbuch dauert das — die Leiste zeigt die Seite und die gemessene Zeit, und nach einer Unterbrechung geht es an derselben Stelle weiter. Suchen geht schon währenddessen.</p>
      <p class="hinweis" data-bed-dauerhaft>Danach werden neue Dokumente von selbst eingeordnet, still im Hintergrund. „Abbrechen“ hält das an.</p>
      <p class="hinweis">Gezeigt wird, was höchstens ${String(BD.ABSTAND).replace('.', ',')} hinter dem besten Treffer liegt (nie unter ${String(BD.NAEHE_MIN).replace('.', ',')}), höchstens ${BD.MAX_ZEIGEN} Dokumente. Bei Fragen aus mehreren Wörtern zählen die Wörter mit.</p>
      ${an ? `<p data-bed-dlgstand>${'Stand:'} <b>${h({ laedt: 'lädt', ordnet: 'ordnet ein', bereit: S.docs.length > offeneEinordnen().length ? 'bereit' : 'an, noch nichts eingeordnet', fehler: 'Fehler' }[BED.zustand] || BED.zustand)}</b></p>` : ''}
      <div class="zeile">${an ? '<button class="knopf gefahr" data-bed-aus>Ausschalten</button>' : '<button class="knopf primaer" data-bed-laden>⬇️ Modell laden</button>'}<button class="knopf" data-x>Schließen</button></div>`, (d, zu) => {
      d.querySelector('[data-x]').onclick = zu;
      const la = d.querySelector('[data-bed-laden]'); if (la) la.onclick = () => { zu(); EINST.bedeutung = true; einstSpeichern(); bedeutungStarten(); };
      const au = d.querySelector('[data-bed-aus]'); if (au) au.onclick = () => { zu(); bedeutungAus(); };
    });
  }
  function bedeutungAus() {
    EINST.bedeutung = false; einstSpeichern();
    BED.zustand = 'aus'; BED.ergebnis = null; BED.fehler = ''; S.bedeutungFund = new Map(); BED._lauf = null;
    bedeutungZeichnen(); if ($('sc-bib').classList.contains('on')) zeichneBibliothek();
  }
  let _bedFort = null;
  /* Pro-Umbau 5 (Klaus 2026-10-28, Leitfaden § 3: „Nichts startet von selbst beim Öffnen"). Beim Start lädt
     bedeutungStarten({ einordnen: false }) nur das Modell (aus dem Vorrat des Browsers) und liest die schon
     gespeicherten Vektoren — gesucht werden kann sofort, eingeordnet wird erst auf „Einordnen“ (Arbeitsleiste
     über den Karten, für die Auswahl oder „Alle N?"). „Modell laden" im Dialog ist selbst der Tipp dafür und
     ordnet danach alle ein.
     ⚠ Ersetzt seit 1.2.18 (Klaus 2026-12-25): Wer die Suche einmal eingeschaltet hat, bekommt neue und geänderte Dokumente dauerhaft still nachgeordnet
     (nachordnen), auch nach dem Neuladen. „Abbrechen“ hält das an (EINST.bedAngehalten, gemerkt), bis „Einordnen“ oder „Modell laden“ getippt wird. Ist die
     Suche aus, startet weiterhin nichts. */
  /* Beim Öffnen nur, wenn das Modell noch auf dem Gerät liegt: Der Browser räumt seinen Vorrat bei wenig Platz, und ein Download (rund 135 MB) startet nie von
     selbst. Fehlt es, steht das Angebot da wie bei ausgeschalteter Suche; ein Tipp lädt es neu. Liegt das Modell bei der App selbst (Hülle), ist es immer da. */
  /* Aus welcher Quelle lässt sich laden, ohne etwas herunterzuladen? Ergebnis: die Angabe für SBKIM_MODEL_ROOT ('' = die Kopie von Hugging Face), null = es liegt
     keine vollständige Kopie da. Modul 03 fragt immer zuerst die Wurzel, die dort steht, und prüft nur sie. Liegt nur die Kopie der anderen Quelle auf dem Gerät,
     lüde es sonst neu, deshalb wird die Wurzel vor jedem Laden nach dieser Antwort gesetzt. */
  const MODELL_PFAD = 'Xenova/multilingual-e5-small/', MODELL_DATEIEN = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx'], EIGENER_SERVER = 'https://family-projekt.de/models/';
  let _wurzel = '';
  const wurzel = () => (_wurzel = window.SBKIM_MODEL_ROOT || _wurzel || EIGENER_SERVER);   // die eingestellte Wurzel (App, Klebstoff oder Hülle), auch wenn gerade '' gilt
  async function modellQuelle() {
    const w = wurzel(); let u; try { u = new URL(w.endsWith('/') ? w : w + '/', location.href); } catch (_) {}
    // Liegt es bei der App selbst oder in einem Ordner, den die Hülle freigibt: nachsehen, ob es wirklich da ist (Ordner gelöscht, Karte entnommen). Das geht nicht ins Netz.
    if (u && u.origin === location.origin && !BED.ohneOrdner) { try { const a = (await BD.wachFrist(fetch(u.href + MODELL_PFAD + 'config.json', { cache: 'no-store' }), 5000)).v; if (a.ok && (await a.text()).trim()[0] === '{') return w; } catch (_) {} }
    let da; try { da = new Set((await (await caches.open('transformers-cache')).keys()).map(r => r.url)); } catch (_) { return null; }
    const ganz = basis => MODELL_DATEIEN.every(f => da.has(basis + f));
    return u && !BED.ohneOrdner && ganz(u.href + MODELL_PFAD) ? w : ganz('https://huggingface.co/' + MODELL_PFAD + 'resolve/main/') ? '' : null;
  }
  const modellDa = async () => (await modellQuelle()) !== null;
  // Vor jedem Laden. erlaubt: Der Nutzer hat dem Download gerade zugestimmt; sonst nur vom Gerät.
  async function quelleSetzen(erlaubt) {
    const q = await modellQuelle(); if (q === null && !erlaubt) throw modellFehlt();
    window.SBKIM_MODEL_ROOT = q !== null ? q : BED.ohneOrdner ? '' : wurzel();
  }
  async function bedeutungBeimStart() { if (await modellDa() && BED.zustand === 'aus' && EINST.bedeutung) return bedeutungStarten({ einordnen: false }); }
  function bedeutungStarten(opt) {
    if (BED._lauf) return BED._lauf;
    const einordnen = !opt || opt.einordnen !== false, erlaubt = !opt || !!opt.erlaubt;   // ohne Angabe: der Tipp auf „Modell laden“
    if (einordnen && EINST.bedAngehalten) { EINST.bedAngehalten = false; einstSpeichern(); }
    BED.ladeHalt = false; BED.zustand = 'laedt'; BED.fehler = ''; BED.dateien = new Map(); BED.stand = { prozent: null, geladen: 0, gesamt: 0, datei: '' }; bedeutungZeichnen();
    if (!_bedFort) {
      _bedFort = ev => {
        if (BED.zustand !== 'laedt') return;
        BED.stand = BD.ladeStand(BED.dateien, (ev && ev.detail) || {});
        bedeutungZeichnen();
      };
      window.addEventListener('sbkim:embedding-progress', _bedFort);
    }
    const lauf = BED._lauf = (async () => {
      const neu = BED.modellTot; await modulLaden();
      /* Beim Öffnen reicht, was gespeichert ist; geladen wird das Modell beim ersten Rechnen (modellBereit). Den alten Rechenteil
         verwirft reload(): mit Zustimmung (nur so lädt Modul 03 nach einem Ausfall herunter) oder wenn er noch hängt. */
      const laden = neu || einordnen || netzAn(); if (laden) await quelleSetzen(erlaubt);
      if (laden) await modellInit(erlaubt, neu && (erlaubt || BED.haengt));
      if (BED._lauf !== lauf) return;
      if (!BED.msStueck && EINST.bedMsStueck) { BED.msStueck = EINST.bedMsStueck; BED.gemessen = 32; }
      BED.modellTot = false; BED.speicherVoll = false; BED.gescheitert.clear(); BED.modell = BD.kennung(window.SbkimEmbedding); BED.dim = BD.laenge(window.SbkimEmbedding);
      await vektorenAusSpeicher();
      if (BED._lauf !== lauf) return;
      BED.zustand = 'bereit'; BED.ergebnis = null; bedeutungZeichnen();
      if ($('sc-bib').classList.contains('on')) zeichneBibliothek();
      if (einordnen) await einordnenLauf(null); else nachordnen();
    })().catch(e => {
      if (BED._lauf !== lauf) return;
      if (!(e && e.angehalten)) { modellTot(e); return; }
      // Beim Warten auf die Ablage abgebrochen: kein Fehler, nur nicht gelesen. „Erneut versuchen“ oder das nächste Öffnen holt es nach
      BED.ladeHalt = false; BED.zustand = 'fehler'; BED.fehlerArt = 'angehalten'; BED.fehlerZahl = null; BED._lauf = null; bedeutungZeichnen(); if (String(S.suche || '').trim() && $('sc-bib').classList.contains('on')) zeichneBibliothek();
    });
    return lauf;
  }
  /* Hintergrundaufgabe (Leitfaden § 3): läuft die Seite in einer Pro-App mit window.ProHintergrund (gemeinsamer
     Baustein aus Private Brain Pro), meldet sich jeder lange Lauf dort an — Mitteilung mit Stand und „Abbrechen",
     Android hält die App am Leben. Ohne den Baustein (PWA) läuft dieselbe Arbeit einfach so. */
  async function hgBeginnen(art, titel) {
    try { return window.ProHintergrund && typeof window.ProHintergrund.beginnen === 'function' ? await window.ProHintergrund.beginnen({ art, titel: T(titel) }) : null; }
    catch (_) { return null; }
  }
  // Dokumente, deren Abschnitte noch nicht (ganz) eingeordnet sind — aus dem, was gespeichert ist
  // oder die seitdem geändert wurden (stand = Änderungszeit des Dokuments beim Einordnen)
  const einzuordnen = d => { const e = BED.vek.get(d.id); return !e || e.st.length < e.n || (e.stand !== undefined && e.stand !== d.updatedAt); };
  const offeneEinordnen = () => S.docs.filter(einzuordnen);
  const einordnenMoeglich = () => BED.zustand === 'bereit' || BED.zustand === 'ordnet';
  /* Einordnen, Dokument für Dokument: nur = Set der Kennungen (Auswahl) oder null (alle). Ein Lauf zur Zeit;
     „Abbrechen" (Leiste oder Mitteilung) hält nach dem laufenden Abschnittsblock an — gespeichert ist, was fertig
     ist, „Einordnen" macht an derselben Stelle weiter. */
  function einordnenLauf(nur, still) {
    if (BED.einLauf) { if (!nur) vektorenNachholen(null); return BED.einLauf; }
    if (!einordnenMoeglich()) return Promise.resolve();
    if (!nur && EINST.bedAngehalten) { EINST.bedAngehalten = false; einstSpeichern(); }   // ein eigener Tipp auf „Einordnen“ für alle
    BED.still = !!still;
    const lauf = BED.einLauf = (async () => {
      await Promise.resolve();   // erst nach der Zuweisung weiter: die Leisten zeigen sonst den Lauf nicht
      BED.stopp = false; BED.zustand = 'ordnet'; BED.ordnet = null; bedeutungZeichnen();
      BED.hg = BED.still ? null : await hgBeginnen('einordnen', 'Einordnen läuft');   // still: keine Mitteilung für jedes neue Dokument
      if (BED.hg) BED.hg.signal.addEventListener('abort', () => { BED.stopp = true; bedeutungZeichnen(); }, { once: true });
      try { await vektorenNachholen(nur); }
      catch (e) { if (!(e && e.angehalten)) { console.warn('Einordnen', e); modellTot(e); if (BED.zustand === 'fehler') { BED.fehlerZahl = [offeneEinordnen().length, S.docs.length]; bedeutungZeichnen(); } } }   // nie still zurück auf „bereit“
      finally {
        if (BED.hg) { BED.hg.ende(); BED.hg = null; }
        const angehalten = BED.stopp, warStill = BED.still;
        if (angehalten) { EINST.bedAngehalten = true; einstSpeichern(); }   // gilt über das Neuladen hinaus, bis zum nächsten eigenen Tipp
        BED.stopp = false; BED.einLauf = null; BED.still = false; BED.pause = false;
        if (BED.zustand === 'ordnet') BED.zustand = 'bereit';
        bedeutungZeichnen();
        if (String(S.suche || '').trim()) bedeutungAuffrischen(); else if (!warStill && $('sc-bib').classList.contains('on')) zeichneBibliothek();
        setTimeout(nachordnen, 0);   // was inzwischen dazukam
      }
    })();
    return lauf;
  }
  /* Still nachordnen: neue und geänderte Dokumente, Dokument für Dokument, ohne Frage und ohne Mitteilung. Jeden Stand eines Dokuments höchstens einmal je
     Sitzung, damit ein Dokument, das sich nicht einordnen lässt, nicht endlos versucht wird. */
  const _versucht = new Map(), NACH_STUECK = 25;   // in Stücken: das erste Dokument ist bald findbar, nicht erst, wenn alle gelesen sind
  function nachordnen() {
    if (!EINST.bedeutung || EINST.bedAngehalten || BED.zustand !== 'bereit' || BED.einLauf) return;
    const ids = offeneEinordnen().filter(d => _versucht.get(d.id) !== String(d.updatedAt)).slice(0, NACH_STUECK).map(d => { _versucht.set(d.id, String(d.updatedAt)); return d.id; });
    if (ids.length) einordnenLauf(new Set(ids), true).catch(e => console.warn('Einordnen', e));
  }
  /* Rechnet gerade etwas anderes, wartet das Einordnen: Einlesen und Sicherung (WFP.mitRuhe), Stapel, Prüfen, Texterkennung, und was eine Hülle über
     window.WFPEinordnenPause() meldet (true = warten). */
  let _ruhe = 0;
  async function mitRuhe(fn) { _ruhe++; try { return await fn(); } finally { _ruhe--; } }
  window.WFP.mitRuhe = mitRuhe;
  const huelleRechnet = () => { try { return typeof window.WFPEinordnenPause === 'function' && window.WFPEinordnenPause() === true; } catch (_) { return false; } };   // ein Fehler dort ist keine Pause
  const anderesRechnet = () => _ruhe > 0 || huelleRechnet() || ALLE.an || PRUEF.laufend.size > 0 || !!OCR_LAUF.id || !!(WFP.Stapel && WFP.Stapel.LAUF && WFP.Stapel.LAUF.an);
  async function einordnenPause() {
    while (anderesRechnet() && !BED.stopp && BED.zustand === 'ordnet') { if (!BED.pause) { BED.pause = true; bedeutungZeichnen(); } await new Promise(r => setTimeout(r, 300)); }
    if (BED.pause) { BED.pause = false; bedeutungZeichnen(); }
  }
  function einordnenStopp() { if (BED.einLauf) { BED.stopp = true; bedeutungZeichnen(); } }
  async function einordnenKnopf() {
    if (!einordnenMoeglich() || BED.einLauf || ALLE.an) return;
    if (WAHL.size) {
      const ids = [...WAHL].filter(id => { const d = S.docs.find(x => x.id === id); return d && einzuordnen(d); });
      if (!ids.length) { toast('Unter den gewählten ist nichts mehr einzuordnen.'); return; }
      return einordnenLauf(new Set(ids));
    }
    BED.speicherVoll = false; const n = offeneEinordnen().length; if (!n) return;
    const ms = Number(EINST.bedMsStueck) || 0, seiten = offeneEinordnen().reduce((a, d) => a + ((d.pages && d.pages.length) || 1), 0);
    const dauer = ms ? ' ' + 'Zuletzt gemessen: ≈ ' + (ms * 4 / 1000).toFixed(1).replace('.', ',') + ' s je Seite, zusammen ≈ ' + Math.max(1, Math.round(ms * 4 * seiten / 60000)) + ' min.' : '';
    if (!await frage('Alle ' + n + ' Dokumente einordnen?', '<p>' + h('Läuft im Hintergrund, Dokument für Dokument. Du kannst weiterarbeiten; nach einer Unterbrechung geht es an derselben Stelle weiter.') + (dauer ? '</p><p class="hinweis" data-einordnen-dauer>' + h(dauer.trim()) : '') + '</p>', 'Einordnen')) return;
    return einordnenLauf(null);
  }
  /* Jedes Dokument einordnen — ALLE Seiten (seit 2026-09-26 ohne Deckel). Unverändert
     Eingeordnetes kommt aus dem Speicher. Gespeichert wird in Blöcken zu VEK_BLOCK Abschnitten
     (DB-Schlüssel id#00000 …, Kopf unter id mit sig und fertig): wird die App geschlossen,
     geht es beim nächsten Start an derselben Stelle weiter. Die Anzeige nennt Dokument, Seite
     und die GEMESSENE Zeit je Seite — geschätzt wird erst, wenn etwas gemessen ist. */
  const VEK_BLOCK = 64;
  const blockId = (id, b) => id + '#' + String(b).padStart(5, '0');
  /* Lesen und Schreiben, wenn die Ablage gesperrt sein kann (Tresor der Pro-App). Gesperrt ist kein Fehler: Es wird gewartet und danach dieselbe Arbeit gemacht.
     Woran man es erkennt: Die Hülle sagt es (WFP.speicherGesperrt() === true), die Ablage meldet es, oder eine fremde Ablage antwortet nicht; der Tresor lässt Aufrufe
     während der Sperre absichtlich offen. Alles andere kommt als Fehler heraus. frist 0 = keine: Es wird nur gewartet, nach rund 30 s (langsam: dem Vierfachen) steht
     der Hinweis da. ab() === true: nicht weiter warten (Fehler mit „angehalten“). */
  const ABLAGE_ZU = /VAULT_RECOVERY_REQUIRED|VAULT_GATE_NOT_READY|VAULT_LOCKED|gesperrt/i, ABLAGE_TAKT = 1000;
  const fremdeAblage = () => typeof DB.aendern !== 'function';
  function ablageGesperrt(e) {
    try { if (typeof WFP.speicherGesperrt === 'function' && WFP.speicherGesperrt() === true) return true; } catch (_) {}
    return !!e && ((!!e.stumm && fremdeAblage()) || ABLAGE_ZU.test(String(e.code || '') + ' ' + String(e.message || e)));
  }
  async function ablage(fn, frist, ab, langsam) {
    const halt = () => { if (ab && ab()) throw Object.assign(new Error('angehalten'), { angehalten: true }); };
    let mein = 0, vorbei = false; const wartet = an => { if (mein === an) return; mein = an; const vorher = !!BED.wartetAblage; BED.wartetAblage = (BED.wartetAblage || 0) + (an ? 1 : -1); if (vorher !== !!BED.wartetAblage) bedeutungZeichnen(); };
    const oderHalt = async p => { let uhr; try { return await Promise.race([p, new Promise((_, nein) => { uhr = setInterval(() => { try { halt(); } catch (e) { nein(e); } }, 250); })]); } finally { clearInterval(uhr); } };
    try {
      for (let nochmal = fremdeAblage(); ;) {
        const p = Promise.resolve().then(fn); p.catch(() => {});
        try { if (frist) return (await BD.wachFrist(p, frist)).v; BD.wachFrist(p, WFP.speicherFrist * (langsam ? 4 : 1)).catch(e => { if (e && e.stumm && !vorbei) wartet(1); }); return await oderHalt(p); }
        catch (e) {
          if (e && e.angehalten) throw e;
          if (!ablageGesperrt(e)) { if (!nochmal) throw e; nochmal = false; continue; }   // Sperrt der Tresor mitten in der Arbeit, kommt zuerst irgendein Fehler, erst der nächste Aufruf nennt den Grund
          wartet(1);
          if (e.stumm) { try { return await oderHalt(p); } catch (e2) { if (e2.angehalten || !ablageGesperrt(e2)) throw e2; } }
          halt(); await new Promise(ok => setTimeout(ok, ABLAGE_TAKT)); halt();
        }
      }
    } finally { vorbei = true; wartet(0); }
  }
  const bedHalt = () => BED.zustand === 'aus' || BED.stopp || BED.ladeHalt;
  async function vektorenAusSpeicher() {
    if (BED.speicherGelesen) return;
    /* In Stücken: das Lesen insgesamt hat keine Grenze, nur ein Stillstand. Kommt nichts mehr, wird weitergesucht mit dem, was da ist, und nichts mehr geschrieben
       (sonst überschriebe eine halbe Liste die ganze). Eine Ablage ohne „teile“ (Tresor) liest alles in einem Zug und bekommt mehr Zeit. */
    const alle = []; let halb = false;
    try {
      if (typeof DB.teile !== 'function') alle.push(...await ablage(() => DB.all('vektoren'), WFP.speicherFrist * 4, bedHalt));
      else {
        const ids = await ablage(() => DB.keys('vektoren'), WFP.speicherFrist, bedHalt), je = 400;
        for (let i = 0; i < ids.length; i += je * 4) for (const s of await ablage(() => Promise.all([0, 1, 2, 3].filter(k => i + k * je < ids.length).map(k => DB.teile('vektoren', i + k ? ids[i + k * je - 1] : null, je))), WFP.speicherFrist, bedHalt)) alle.push(...s);
      }
    }
    catch (e) { if (e && e.angehalten) throw e; console.warn('Vektoren lesen', e); BED.speicherVoll = halb = true; }
    const koepfe = new Map(), bloecke = new Map();
    for (const r of alle) {
      const i = r.id.indexOf('#');
      if (i < 0) koepfe.set(r.id, r);
      else { const id = r.id.slice(0, i); if (!bloecke.has(id)) bloecke.set(id, new Map()); bloecke.get(id).set(+r.id.slice(i + 1), r.st || []); }
    }
    // Was zu keinem Dokument mehr gehört, geht (gelöscht wird es sonst mit der Datei)
    if (!halb) { try { const bekannt = new Set(S.docs.map(d => d.id)), fremd = [...new Set([...koepfe.keys(), ...bloecke.keys()])].filter(id => !bekannt.has(id)), da = fremd.length ? new Set(await DB.keys('docs')) : bekannt; for (const id of fremd) if (!da.has(id)) { koepfe.delete(id); DB.vektorenWeg(id).catch(() => {}); } } catch (_) {} }
    const pause = luft();
    for (const [id, k] of koepfe) {
      if (k.sig && BD.modellVon(k.sig) !== BED.modell) { BED.neuesModell = true; continue; }   // mit einem anderen Modell eingeordnet: nicht vergleichbar
      if (!k.sig || !k.n || BED.vek.has(id)) continue;   // alte Fassung (ein Eintrag mit st) wird neu eingeordnet
      const st = [], bs = bloecke.get(id) || new Map();
      for (let b = 0; bs.has(b); b++) { const teil = bs.get(b); if (!teil.every(x => BD.vektorGut(x, BED.dim))) break; st.push(...teil); }   // nur lückenlos und heil, der Rest wird neu gerechnet
      await pause();
      // Köpfe von vor 1.2.18 kennen den Stand des Dokuments nicht: sie gelten für den heutigen, ab jetzt gemerkt
      let stand = k.stand; if (stand === undefined) { const d = S.docs.find(x => x.id === id); if (d) { stand = d.updatedAt; DB.put('vektoren', Object.assign({}, k, { stand })).catch(() => {}); } }
      BED.vek.set(id, { id, sig: k.sig, n: k.n, st: st.slice(0, k.n), stand });
    }
    BED.speicherGelesen = !halb;
  }
  /* Vektoren schreiben. Geht es nicht oder hängt es (Speicher voll), geht es im Arbeitsspeicher weiter, mit Hinweis; bis zum nächsten eigenen Tipp wird nichts
     mehr geschrieben: ein halb geräumter Bestand mit neuem Kopf gälte sonst als ganz. */
  async function vekSichern(fn) {
    if (BED.speicherVoll) return false;
    try { await ablage(fn, WFP.speicherFrist, bedHalt); return true; } catch (e) { if (e && e.angehalten) return false; console.warn('Einordnen speichern', e); }
    BED.speicherVoll = true; bedeutungZeichnen(); return false;
  }
  let _vekLauf = null, _vekNochmal = false;
  // Eine Antwort zählt nur, wenn zu jedem Text ein brauchbarer Vektor da ist
  function vekPruefen(vs, n) { if (!vs || vs.length !== n || !Array.from(vs).every(v => v && v.length && Number.isFinite(v[0]))) throw new Error('unbrauchbare Antwort'); return vs; }
  async function blockRechnen(texte) {
    const frist = BD.blockFrist(texte.length, BED.msStueck), je = jeAbschnitt(); BED.blockFrist = frist;
    // Das Gerät ist jetzt gemessen oder deutlich anders als gedacht: Modul 03 bekommt die passende Frist (es lädt dabei nichts neu)
    if (window.SbkimEmbedding.isReady() && !(je < BED.fristJe * 1.5 && je > BED.fristJe / 1.5)) window.SbkimEmbedding.init(fristen()).catch(() => {});
    try { return await rechnen(async () => vekPruefen(await window.SbkimEmbedding.embedPassageBatch(texte), texte.length), () => frist * 2 + BD.FRIST.nachfrage * 4); }
    finally { BED.blockFrist = 0; }
  }
  // nur: Set der Kennungen (Einordnen für die Auswahl) oder null (alle)
  function vektorenNachholen(nur) {
    if (_vekLauf) { _vekNochmal = true; return _vekLauf; }
    _vekLauf = (async () => {
      do {
        _vekNochmal = false;
        if (nur) { for (const d of S.docs.slice()) if (nur.has(d.id)) { await einordnenPause(); if (BED.stopp) return; await textHolen(d); } } else await texteNachholen();
        try { await vektorenAusSpeicher(); } catch (e) { if (e && e.angehalten) return; throw e; }
        const plan = [], pause = luft();
        for (const d of S.docs.slice()) {
          if (nur && !nur.has(d.id)) continue;
          await pause();
          const st = BD.stuecke(d, TEXTE.get(d.id) ? TEXTE.get(d.id) : null);
          const sig = BD.signatur(st, BED.modell), alt = BED.vek.get(d.id);
          if (!st.length) { if (alt) { BED.vek.delete(d.id); DB.vektorenWeg(d.id).catch(() => {}); } continue; }
          const ab = alt && alt.sig === sig ? Math.min(alt.st.length, st.length) : 0;
          if (ab < st.length) plan.push({ d, st, sig, ab, stand: d.updatedAt });
          else if (alt.stand !== d.updatedAt) { alt.stand = d.updatedAt; DB.put('vektoren', { id: d.id, sig, n: st.length, fertig: st.length, stand: d.updatedAt }).catch(() => {}); }   // geändert, aber nicht im Text
        }
        const da = new Set(S.docs.map(d => d.id)); for (const id of [...BED.vek.keys()]) if (!da.has(id)) BED.vek.delete(id);
        const gesamt = plan.reduce((n, x) => n + x.st.length - x.ab, 0);
        let fertig = 0;
        for (let i = 0; i < plan.length; i++) {
          const { d, st, sig, ab, stand } = plan[i];
          let e = BED.vek.get(d.id);
          if (!ab || !e || e.sig !== sig) {
            e = { id: d.id, sig, n: st.length, st: [], stand }; BED.vek.set(d.id, e);
            await vekSichern(async () => { await DB.vektorenWeg(d.id); await DB.put('vektoren', { id: d.id, sig, n: st.length, fertig: 0, stand }); });
          }
          e.stand = stand;
          for (let k = e.st.length; k < st.length; k = e.st.length) {
            await einordnenPause();
            if (BED.zustand === 'aus' || BED.zustand === 'fehler' || BED.stopp) return;
            // Blöcke zu 16; auf einem Gerät, das noch nie gemessen hat, zuerst ein einzelner Abschnitt: danach ist die Frist je Block bekannt
            const teil = st.slice(k, k + (BED.msStueck ? 16 - k % 16 : 1)); let vs, ms;
            try { const r = await blockRechnen(teil.map(x => x.text)); vs = r.v; ms = r.ms / teil.length; }
            catch (e2) {
              // Liegt es am Modell oder an diesem Dokument? Rechnet das Modell sonst noch, wird nur dieses Dokument ausgelassen (bis zum nächsten eigenen Tipp).
              if (BED.zustand === 'aus') return;
              if (e2 && e2.code === 'modell_nicht_auf_dem_geraet') throw e2;
              try { await modellBereit(); vekPruefen((await BD.wachFrist(window.SbkimEmbedding.embedPassageBatch(['Probe']), BD.FRIST.mindest * 2)).v, 1); } catch (_) { throw e2; }
              console.warn('Nicht einzuordnen', d.name, e2); BED.gescheitert.set(d.id, stand); _versucht.set(d.id, String(d.updatedAt)); break;
            }
            BED.msStueck = BED.msStueck ? BED.msStueck * 0.8 + ms * 0.2 : ms; BED.gemessen = (BED.gemessen || 0) + teil.length;
            teil.forEach((x, j) => e.st.push({ page: x.page, text: x.text, box: x.box, v: vs[j] }));
            fertig += teil.length; if (e.st.length === st.length) BED.gescheitert.delete(d.id);
            const n = e.st.length;
            if (n % VEK_BLOCK === 0 || n === st.length) {
              const b = Math.floor((n - 1) / VEK_BLOCK);
              const gut = await vekSichern(async () => {
                await DB.put('vektoren', { id: blockId(d.id, b), st: e.st.slice(b * VEK_BLOCK, (b + 1) * VEK_BLOCK) });
                await DB.put('vektoren', { id: d.id, sig, n: st.length, fertig: n, stand });
              });
              if (!gut && !BED.speicherVoll) { e.st.length = Math.min(n, b * VEK_BLOCK); return; }   // beim Warten auf die Ablage angehalten: nur das Gespeicherte gilt
            }
            const letzte = e.st[n - 1];
            BED.ordnet = { dok: i + 1, doks: plan.length, name: d.name, seite: letzte && letzte.page != null ? letzte.page + 1 : 1, seiten: d.pages.length || 1, fertig, gesamt,
              msSeite: BED.gemessen >= 32 ? BED.msStueck * st.length / Math.max(1, d.pages.length) : null,
              restMs: BED.gemessen >= 32 ? BED.msStueck * (gesamt - fertig) : null };
            if (BED.zustand === 'ordnet') bedeutungZeichnen();
            if (BED.hg) BED.hg.stand(T('Dokument ' + (i + 1) + ' von ' + plan.length) + ' · ' + d.name, i, plan.length);
          }
          bedeutungAuffrischen();
        }
        if (BED.gemessen >= 32) { EINST.bedMsStueck = Math.round(BED.msStueck * 10) / 10; einstSpeichern(); }
      } while (_vekNochmal);
    })().finally(() => { _vekLauf = null; });
    return _vekLauf;
  }
  let _frageVek = { q: null, v: null };
  async function bedRechnen(q) {
    try {
      if (_frageVek.q !== q) {
        let fassungen = [q];
        try { const v = window.SbkimMatch.expandQuerySimple(q); if (Array.isArray(v) && v.length) fassungen = v.slice(0, 4); } catch (_) {}
        // Nur Rückhalt: verstummt der Rechenteil, merkt Modul 03 es früher; die Meldung nach 30 s zeigt bedeutungSuchen. Rechnet gerade ein Block, kommt die Frage erst danach dran.
        _frageVek = { q, v: (await rechnen(async () => vekPruefen(await Promise.all(fassungen.map(f => window.SbkimEmbedding.embedQuery(f))), fassungen.length), () => BD.FRIST.frage * 4 + (BED.blockFrist ? BED.blockFrist + BD.FRIST.nachfrage : 0)).catch(e => { modellTot(e); throw e; })).v };
      }
      const wa = wortAnteil(q);
      return { frage: q, woerter: wa ? wa.anzahl : 0, r: BD.rangliste(_frageVek.v, BED.vek, window.SbkimMatch.match, { wortAnteil: wa }) };
    } catch (e) { return { frage: q, fehler: String((e && e.message) || e) }; }
  }
  /* Beim Nachordnen springt die Trefferliste nicht (1.2.18): Nach jedem fertigen Dokument wird gerechnet, neu gezeichnet aber nur, wenn sich die Reihenfolge ändert
     und kein Finger und keine Maustaste unten ist. Sonst zieht nur die Zeile „n von m“ nach. */
  let _finger = false;
  for (const a of ['touchstart', 'touchend', 'touchcancel']) document.addEventListener(a, e => { _finger = e.touches.length > 0; }, { capture: true, passive: true });
  document.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') _finger = true; }, true);
  for (const a of ['pointerup', 'pointercancel']) document.addEventListener(a, e => { if (e.pointerType !== 'touch') _finger = false; }, true);
  window.addEventListener('blur', () => { _finger = false; });
  const reihe = e => (e.fehler || e.dauert ? 'x' : e.r.gezeigt.map(x => x.id).join() + '|' + (e.r.gezeigt.length ? '' : e.r.schwach.map(x => x.id).join()));
  let _frischt = null, _nochmalFrisch = false;
  function bedeutungAuffrischen() {
    _nochmalFrisch = true; if (_frischt) return _frischt;
    const jetztFrage = () => ($('sc-bib').classList.contains('on') ? String(S.suche || '').trim() : '');
    return (_frischt = (async () => {
      while (_nochmalFrisch) {
        _nochmalFrisch = false; const q = jetztFrage(), alt = BED.ergebnis;
        if (!q) { BED.ergebnis = null; return; }
        if (!alt || alt.frage !== q) { if (bedeutungSucht() && !_bedFrage) zeichneBibliothek(); return; }
        const neu = await bedRechnen(q);
        while (_finger && jetztFrage() === q) await new Promise(r => setTimeout(r, 120));
        if (jetztFrage() !== q || BED.zustand === 'aus') return;
        BED.ergebnis = neu;
        if (reihe(neu) !== reihe(alt)) zeichneBibliothek();
        else { const z = $('dokGitter').querySelector('[data-bed-nochnicht]'); if (z) z.outerHTML = nochNichtHtml(); }
      }
    })().finally(() => { _frischt = null; }));
  }
  // Die Frage einordnen und rangieren. Nur die LETZTE Frage zählt (wer weitertippt, überholt).
  let _bedFrage = null, _bedUhr = null;
  function bedeutungSuchen() {
    const q = String(S.suche || '').trim();
    if (!q || !bedeutungSucht() || _bedFrage === q) return;
    _bedFrage = q; clearTimeout(_bedUhr);
    _bedUhr = setTimeout(async () => {
      // Eine Suche endet spätestens nach 30 s Wachzeit mit Treffern oder einer Meldung; kommt das Ergebnis danach doch noch, ersetzt es sie
      const lauf = bedRechnen(q), dran = () => _bedFrage === q && String(S.suche || '').trim() === q; let da = false;
      BD.wachFrist(lauf, BD.FRIST.frage).catch(() => { if (da || !dran() || BED.zustand === 'fehler' || BED.zustand === 'aus') return; BED.ergebnis = { frage: q, dauert: true }; if ($('sc-bib').classList.contains('on')) zeichneBibliothek(); });
      try { const e = await lauf; da = true; if (String(S.suche || '').trim() !== q) return; BED.ergebnis = e; }
      finally { if (_bedFrage === q) _bedFrage = null; }
      if ($('sc-bib').classList.contains('on')) zeichneBibliothek();
    }, 300);
  }
  // Gesucht wird, sobald das Modell da ist — auch während noch eingeordnet wird.
  const bedeutungSucht = () => BED.zustand === 'bereit' || (BED.zustand === 'ordnet' && BED.vek.size > 0);
  /* Lange Fragen: wie viele der Suchwörter stehen im Abschnitt? Gezählt werden Wörter ab vier
     Buchstaben und Daten (Füllwörter wie „der", „und" tragen nichts), und erst ab ZWEI solchen
     Wörtern — ein einzelnes Wort ist Sache der Wortsuche. Gleiche Angleichung wie die Wortsuche. */
  const _vorbereitet = new WeakMap();
  function wortAnteil(q) {
    const toks = SU.anfrage(q).filter(t => t.datum || t.alltag || t.k.length >= 4);
    if (toks.length < 2) return null;
    const fn = text => {
      let b = _vorbereitet.get(toks); if (!b) { b = new Map(); _vorbereitet.set(toks, b); }
      let v = b.get(text); if (!v) { v = SU.bereite(text); b.set(text, v); }
      let n = 0; for (const t of toks) if (SU.trifft(t, v)) n++;
      return n / toks.length;
    };
    fn.anzahl = toks.length;
    return fn;
  }
  // „n von m noch nicht einbezogen“; steht immer da, verborgen, wenn nichts fehlt (bedeutungAuffrischen zieht sie an Ort und Stelle nach)
  function nochNichtHtml() {
    const offen = offeneEinordnen().length, ordnet = BED.zustand === 'ordnet';
    return `<div class="hinweis bed-grenze" data-bed-nochnicht="${offen}"${offen || ordnet ? '' : ' hidden'}>${offen ? `<span>${h(offen + ' von ' + S.docs.length + ' Dokumenten noch nicht einbezogen.')}</span> ` : ''}${ordnet ? `<span>${h('Noch wird eingeordnet — was danach dazukommt, wird mitgefunden.')}</span>` : ''}</div>`;
  }
  // Unter den Wort-Treffern: was NUR nach Bedeutung passt.
  function bedeutungZusatz(FUND, imOrdner) {
    S.bedeutungFund = new Map();
    const q = String(S.suche || '').trim();
    if (!q) return { html: '', docs: [] };
    // Aus: bei jeder Suche anbieten, bis sie an ist (Klaus 2026-12-25). Eine Zeile, kein Fenster.
    if (BED.zustand === 'aus') return { html: `<div class="hinweis bed-kopf bed-angebot" data-bed-angebot><span>${h('Gesucht wurde nur nach den Wörtern.')}</span> <button class="knopf klein" type="button" data-bed-angebot-an>🧠 Auch nach Bedeutung suchen …</button></div>`, docs: [] };
    if (BED.zustand === 'fehler') return { html: `<div class="hinweis bed-kopf" data-bed-fehler><span>⚠️ ${bedFehlerHtml()}</span> <button class="knopf klein" type="button" data-bed-erneut>↻ Erneut versuchen</button></div>`, docs: [] };
    if (!bedeutungSucht()) return { html: `<div class="hinweis bed-kopf" data-bed-wartet>${'🧠 Die Suche nach Bedeutung kommt dazu, sobald das Modell bereit ist.'}</div>`, docs: [] };
    const e = BED.ergebnis;
    if (!e || e.frage !== q) { bedeutungSuchen(); return { html: `<div class="hinweis bed-kopf" data-bed-sucht>${'🧠 Suche nach Bedeutung …'}</div>`, docs: [] }; }
    if (e.dauert) return { html: `<div class="hinweis bed-kopf" data-bed-dauert>${h('🧠 Das Sprachmodell antwortet noch nicht. Bisher ist nur nach den Wörtern gesucht.')}</div>`, docs: [] };
    if (e.fehler) return { html: `<div class="hinweis bed-kopf" data-bed-fehler>⚠️ ${'Suche nach Bedeutung ging nicht:'} <span data-kein-ue>${h(e.fehler)}</span></div>`, docs: [] };
    const nochNicht = nochNichtHtml();
    const liste = (rs, schwach) => {
      const docs = [];
      for (const r of rs || []) {
        if (FUND.has(r.id)) continue;
        const d = S.docs.find(x => x.id === r.id); if (!d || !imOrdner(d)) continue;
        const st = r.stueck;
        S.bedeutungFund.set(d.id, { bedeutung: true, schwach, w: r.w, anteil: r.anteil, woerter: e.woerter, funde: [{ art: 'bedeutung', wort: q, page: st.page, text: st.text.length > 160 ? st.text.slice(0, 159) + '…' : st.text, boxen: st.box ? [st.box] : [] }] });
        docs.push(d);
      }
      return docs;
    };
    const komma = x => String(x).replace('.', ',');
    const grenze = `<div class="hinweis bed-grenze" data-bed-grenze>${h('Gezeigt: höchstens ' + komma(e.r.abstand) + ' hinter dem besten Treffer, nie unter ' + komma(e.r.min) + ' · höchstens ' + e.r.max + ' · die Zahl ist eine Rangfolge, keine Prozent')}</div>`;
    let docs = liste(e.r.gezeigt, false);
    if (docs.length) return { html: `<div class="bed-kopf" data-bed-kopf>${'🧠 Nach Bedeutung ähnlich — ohne die gesuchten Wörter'}</div>` + docs.map(d => karte(d, S.bedeutungFund.get(d.id))).join('') + grenze + nochNicht, docs };
    docs = liste(e.r.schwach, true);
    if (docs.length) return { html: `<div class="bed-kopf" data-bed-schwach>${'🧠 Nichts liegt klar nah — die nächsten, mit schwacher Nähe:'}</div>` + docs.map(d => karte(d, S.bedeutungFund.get(d.id))).join('') + grenze + nochNicht, docs };
    if (!e.r.alle.length) return { html: `<div class="hinweis bed-kopf" data-bed-leer>${h('🧠 Nach Bedeutung noch nichts: es ist noch kein Dokument eingeordnet.')}</div>` + nochNicht, docs };
    return { html: `<div class="hinweis bed-kopf" data-bed-nichts>${'🧠 Nach Bedeutung passt kein weiteres Dokument.'}</div>` + grenze + nochNicht, docs };
  }
  function bedeutungZeile(fund) {
    const f = fund.funde[0];
    const wo = (f.page == null ? 'Nach Bedeutung, im Namen oder in den Feldern' : 'Nach Bedeutung, Seite ' + (f.page + 1)) + (fund.anteil > 0 && fund.woerter ? ' · ' + Math.round(fund.anteil * fund.woerter) + ' von ' + fund.woerter + ' Suchwörtern' : '');
    return `<div class="dok-fund" data-fundzeilen><div class="fund-zeile"><span class="fund-wo" data-art="bedeutung"${fund.anteil > 0 ? ' data-woerter="' + fund.anteil.toFixed(2) + '"' : ''}>${h(wo)}</span> <span class="fund-text" data-kein-ue>${h(f.text)}</span></div></div>`;
  }

  /* ---------- Seitentext für die Suche ----------
     Je Seite die Textstücke mit ihrer Lage in Prozent der angezeigten Seite (wie die Felder),
     damit eine Fundstelle markiert werden kann. Liegt im Fach „texte", getrennt von den Docs:
     die Bibliothek lädt die Docs bei jedem Öffnen, den Text braucht nur die Suche.
     Gescannte Seiten ohne Textebene tragen nichts bei (Texterkennung: später, Stufe 4). */
  const TEXTE = new Map();   // id → vorbereiteter Seitentext (SU.vorbereiten)
  const r2 = v => Math.round(v * 100) / 100;
  async function seitenText(pdf) {
    const seiten = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const items = [];
      try {
        const p = await pdf.getPage(n); const vp = p.getViewport({ scale: 1 });
        const tc = await p.getTextContent();
        for (const t of tc.items) {
          if (!t.str || !t.str.trim()) continue;
          const tr = pdfjsLib.Util.transform(vp.transform, t.transform); const fh = Math.hypot(tr[2], tr[3]) || Math.abs(t.height) || 8;
          items.push([t.str, r2(tr[4] / vp.width * 100), r2((tr[5] - fh) / vp.height * 100), r2(Math.max(0.3, t.width * vp.scale / vp.width * 100)), r2(fh * 1.2 / vp.height * 100)]);
        }
      } catch (_) {}
      seiten.push(items);
    }
    return seiten;
  }
  async function textAblegen(id, seiten, zusatz) { try { await WFP.mitFrist(DB.put('texte', Object.assign({ id, v: 1, seiten }, zusatz || {}))); } catch (e) { console.warn('Seitentext nicht gespeichert', e); } try { TEXTE.set(id, SU.vorbereiten(seiten)); } catch (_) {}
    if (BKA()) { try { await BKA().setzen(id, seiten); } catch (_) {} } }
  const BKA = () => window.WFP && WFP.BriefkopfAnsicht && WFP.Briefkopf ? WFP.BriefkopfAnsicht : null;
  // Seitentext EINES Dokuments: aus der Datei lesen und merken; vorher (textHolen) im Speicher nachsehen
  const bedHaltText = () => !!BED.einLauf && BED.stopp;
  async function textLesen(d) {
    const b = await ablage(() => DB.getFile(d.id), 0, bedHaltText); if (!b) { TEXTE.set(d.id, []); return false; }   // ohne Datei: nicht bei jeder Suche neu lesen
    let pdf = null;
    try { pdf = await pdfjsLib.getDocument({ data: b.slice(0) }).promise; await textAblegen(d.id, await seitenText(pdf)); }
    catch (_) { TEXTE.set(d.id, []); }   // unlesbar: nicht bei jedem Öffnen neu versuchen
    finally { if (pdf) { try { pdf.destroy(); } catch (_) {} } }
    return true;
  }
  async function textHolen(d) {
    if (TEXTE.has(d.id)) return;
    let r = null; try { r = await ablage(() => DB.get('texte', d.id), 0, bedHaltText); } catch (e) { if (e && e.angehalten) throw e; }
    if (r && !TEXTE.has(d.id)) TEXTE.set(d.id, SU.vorbereiten(r.seiten)); else if (!r) await textLesen(d);
  }
  // Lange Schleifen geben alle 10 ms einmal ab, damit die Seite bedienbar bleibt
  function luft() { let t = performance.now(); return async () => { if (performance.now() - t > 10) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); } }; }
  let _nachholen = null;
  function texteNachholen() {
    if (_nachholen) return _nachholen;
    _nachholen = (async () => {
      // Kam Seitentext aus dem Speicher dazu, zählt das wie neu gelesen: die Trefferliste wird danach neu gezeichnet.
      // (Pro-Umbau 5: seit die Suche den Text erst nachholt, blieb die erste Suche nach dem Neuladen sonst leer stehen —
      // gefunden von tests/bildbeschreibung.mjs in der CI, lokal war der Speicher schneller als die Probe.)
      let neu = false; const pause = luft();
      try { for (const r of await ablage(() => DB.all('texte'), 0, bedHaltText, true)) if (!TEXTE.has(r.id)) { TEXTE.set(r.id, SU.vorbereiten(r.seiten)); neu = true; await pause(); } } catch (e) { if (e && e.angehalten) throw e; }
      for (const d of S.docs.slice()) {
        if (TEXTE.has(d.id)) continue;
        if (await textLesen(d)) neu = true; else continue;
        if (S.suche && $('sc-bib').classList.contains('on')) zeichneBibliothek();
      }
      if (neu && S.suche && $('sc-bib').classList.contains('on')) zeichneBibliothek();
    })().finally(() => { _nachholen = null; });
    return _nachholen;
  }

  async function neuerOrdner() {
    const n = await eingabe('Neuer Ordner', 'Name des Ordners', ''); if (!n) return null;
    const o = { id: uid(), name: n, createdAt: jetzt() }; await DB.put('folders', o);
    S.aktOrdner = o.id; await ladeBibliothek(); return o;
  }
  async function verschieben(id) {
    const ids = Array.isArray(id) ? id : [id];
    const ds = ids.map(i => S.docs.find(x => x.id === i)).filter(Boolean); if (!ds.length) return;
    const d = ds[0];
    dialog(`<h2>In Ordner verschieben</h2><p class="hinweis">${ds.length === 1 ? `„${nm(d.name)}"` : `${ds.length} Dokumente`}</p>
      ${S.ordner.map(o => `<button class="wahl" data-o="${o.id}"><b>🗂️ ${nm(o.name)}</b></button>`).join('')}
      <button class="wahl" data-o=""><b>Ohne Ordner</b></button><button class="wahl" data-neu><b>＋ Neuer Ordner …</b></button>
      <div class="zeile"><button class="knopf" data-x>Abbrechen</button></div>`, (dl, zu) => {
      dl.querySelectorAll('[data-o]').forEach(b => b.onclick = async () => { zu(); await inOrdner(ds.map(x => x.id), b.dataset.o || null); });
      dl.querySelector('[data-neu]').onclick = async () => { zu(); const o = await neuerOrdner(); if (o) await inOrdner(ds.map(x => x.id), o.id); };
      dl.querySelector('[data-x]').onclick = zu;
    });
  }
  /* ---------- Teilen, Auswahl, Ziehen auf einen Ordner (Klaus 2026-09-27) ----------
     „sodass man am schnellsten von einem Ort zum Teilen kommt, wenn man fertig ist" · „durch ein
     dauerhaftes Klick soll ein kleines Kästchen oben angehen … Klick, Klick, Klick, wie bei
     Bilderauswahl … auch mit ziehen sollen gleich mehrere selektiert werden" · „fest andrücken und
     ziehen" auf einen Ordner (die Technik aus Mein Rezeptbuch: langer Druck, ein Schattenbild folgt
     dem Finger, darunter wird per elementFromPoint gesucht). */
  const WAHL = new Set(); let WAHL_AN = false;
  const LANGDRUCK_MS = 450, ZIEH_PX = 10;
  /* Überstreichen nimmt eine Karte erst nach kurzem VERWEILEN dazu (wie VERWEIL_MS in den WorkFlohs,
     assets/wfpdf/auswahl.js). Die Ordner stehen oben: wer von einer Karte zum Ordner gleitet, fährt
     über andere Karten — die sollen nicht mitkommen. 250 ms sind gewählt, nicht am Tablet gemessen. */
  const VERWEIL_MS = 250;
  function wahlUmschalten(id) {
    if (WAHL.has(id)) WAHL.delete(id); else WAHL.add(id);
    if (!WAHL.size) WAHL_AN = false;
    wahlMarken(); wahlLeiste();
  }
  function wahlEnde() { WAHL.clear(); WAHL_AN = false; wahlMarken(); wahlLeiste(); }
  function wahlMarken() {
    document.querySelectorAll('#dokGitter .dok[data-id]').forEach(el => {
      const an = WAHL.has(el.dataset.id); el.classList.toggle('gewaehlt', an);
      const hk = el.querySelector('[data-haken]'); if (hk) { hk.textContent = an ? '✓' : ''; hk.setAttribute('aria-pressed', String(an)); }
    });
    $('dokGitter').classList.toggle('wahl-an', WAHL_AN);
  }
  function wahlLeiste() {
    const l = $('wahlLeiste'); if (!l) return;
    for (const id of [...WAHL]) if (!S.docs.some(d => d.id === id)) WAHL.delete(id);
    if (!WAHL_AN && !WAHL.size) { l.hidden = true; l.innerHTML = ''; $('dokGitter').classList.remove('wahl-an'); pruefLeiste(); return; }
    l.hidden = false;
    const n = WAHL.size, alle = (S.sicht || []).length;
    l.innerHTML = `<b data-wahl-zahl="${n}">✓ ${n} ausgewählt</b>
      ${alle && n < alle ? '<button class="knopf klein" data-wahl-alle>Alle</button>' : ''}
      <button class="knopf klein primaer" data-wahl-teilen${n ? '' : ' disabled'}>📤 Teilen</button>
      <button class="knopf klein" data-wahl-verschieben${n ? '' : ' disabled'}>🗂️ Verschieben</button>
      <button class="knopf klein" data-wahl-loeschen${n ? '' : ' disabled'}>🗑 Löschen</button>
      <button class="knopf klein" data-wahl-ende>✕ Fertig</button>
      <span class="hinweis wahl-tipp">Tippen wählt · lange drücken und ziehen wählt mehrere · auf einen Ordner oben ziehen verschiebt</span>`;
    const q = s => l.querySelector(s);
    if (q('[data-wahl-alle]')) q('[data-wahl-alle]').onclick = () => { for (const d of S.sicht || []) WAHL.add(d.id); wahlMarken(); wahlLeiste(); };
    q('[data-wahl-teilen]').onclick = () => teilenDocs([...WAHL]);
    q('[data-wahl-verschieben]').onclick = () => verschieben([...WAHL]);
    q('[data-wahl-loeschen]').onclick = () => loeschenMehrere([...WAHL]);
    q('[data-wahl-ende]').onclick = wahlEnde;
    $('dokGitter').classList.toggle('wahl-an', WAHL_AN);
    pruefLeiste();
  }
  async function inOrdner(ids, folderId) {
    let n = 0;
    for (const id of ids) { const d = S.docs.find(x => x.id === id); if (!d || (d.folderId || null) === folderId) continue; d.folderId = folderId; await WFP.dbSchreiben(DB, 'docs', d); n++; }
    const o = S.ordner.find(x => x.id === folderId);
    toast(`🗂️ ${n} verschoben`);
    WAHL.clear(); WAHL_AN = false;
    await ladeBibliothek();
  }
  // Langer Druck (Finger) oder Mauszug: wählt, sammelt beim Ziehen weitere Karten ein, und wer auf
  // einem Ordner oben loslässt, verschiebt alles Gewählte dorthin.
  let ZG = null, klickSperre = false;
  function ziehenBinden(el, id) {
    el.addEventListener('contextmenu', e => { if (ZG) e.preventDefault(); });
    el.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('.dok-akt,[data-haken],[data-hoch],[data-fundzeilen] a')) return;
      if (ZG) ziehAus();
      ZG = { id, el, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, maus: e.pointerType === 'mouse', aktiv: false };
      ZG.timer = setTimeout(() => { if (ZG && !ZG.aktiv) ziehStart(); }, LANGDRUCK_MS);
    });
  }
  function ziehStart() {
    ZG.aktiv = true; clearTimeout(ZG.timer);
    WAHL_AN = true; WAHL.add(ZG.id); wahlMarken(); wahlLeiste();
    try { navigator.vibrate && navigator.vibrate(15); } catch (_) {}
    const g = document.createElement('div'); g.className = 'zieh-geist'; g.id = 'ziehGeist';
    ZG.geist = g; document.body.appendChild(g); ziehGeist();
    document.body.classList.add('zieht');
  }
  function ziehGeist() { if (!ZG || !ZG.geist) return; ZG.geist.textContent = `📄 ${WAHL.size} · auf einen Ordner ziehen`; ZG.geist.style.left = (ZG.x + 14) + 'px'; ZG.geist.style.top = (ZG.y + 14) + 'px'; }
  function ziehZiel() {
    document.querySelectorAll('.ordner-chip.ziel').forEach(c => c.classList.remove('ziel'));
    if (ZG.geist) ZG.geist.style.display = 'none';
    const el = document.elementFromPoint(ZG.x, ZG.y);
    if (ZG.geist) ZG.geist.style.display = '';
    const chip = el && el.closest('.ordner-chip');
    ZG.ziel = chip && (chip.hasAttribute('data-neu') || (chip.dataset.o && chip.dataset.o !== 'alle')) ? chip : null;
    if (ZG.ziel) ZG.ziel.classList.add('ziel');
    // Über eine Karte gezogen: sie kommt dazu
    const karte = el && el.closest('#dokGitter .dok[data-id]');
    if (karte !== ZG.kand) {
      clearTimeout(ZG.verweil); ZG.kand = karte;
      if (karte && !WAHL.has(karte.dataset.id)) ZG.verweil = setTimeout(() => {
        if (!ZG || ZG.kand !== karte) return;
        WAHL.add(karte.dataset.id); wahlMarken(); wahlLeiste(); ziehGeist();
      }, VERWEIL_MS);
    }
  }
  let _rollen = null;
  function ziehRollen() {
    clearInterval(_rollen); _rollen = null; if (!ZG || !ZG.aktiv) return;
    const rand = 60, h = window.innerHeight, v = ZG.y < rand ? -12 : ZG.y > h - rand ? 12 : 0;
    if (v) _rollen = setInterval(() => { window.scrollBy(0, v); if (ZG) ziehZiel(); }, 30);
  }
  function ziehAus() {
    if (!ZG) return; clearTimeout(ZG.timer); clearTimeout(ZG.verweil); clearInterval(_rollen); _rollen = null;
    if (ZG.geist) ZG.geist.remove();
    document.querySelectorAll('.ordner-chip.ziel').forEach(c => c.classList.remove('ziel'));
    document.body.classList.remove('zieht'); ZG = null;
  }
  document.addEventListener('pointermove', e => {
    if (!ZG) return; ZG.x = e.clientX; ZG.y = e.clientY;
    if (!ZG.aktiv) {
      if (Math.hypot(e.clientX - ZG.x0, e.clientY - ZG.y0) > ZIEH_PX) { if (ZG.maus) ziehStart(); else { ziehAus(); return; } }
      else return;
    }
    e.preventDefault(); ziehGeist(); ziehZiel(); ziehRollen();
  });
  // Der Finger darf die Seite nicht rollen, solange gezogen wird (Rezeptbuch: touchmove, nicht passiv)
  document.addEventListener('touchmove', e => { if (ZG && ZG.aktiv && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointerup', async () => {
    if (!ZG) return;
    const war = ZG.aktiv, ziel = ZG.ziel; ziehAus();
    if (!war) return;
    klickSperre = true; setTimeout(() => { klickSperre = false; }, 400);
    if (!ziel) return;
    const ids = [...WAHL];
    if (ziel.hasAttribute('data-neu')) { const o = await neuerOrdner(); if (o) await inOrdner(ids, o.id); }
    else await inOrdner(ids, ziel.dataset.o === 'ohne' ? null : ziel.dataset.o);
  });
  document.addEventListener('pointercancel', () => ziehAus());
  // Nach dem Ziehen feuert oft noch ein Klick — er darf weder öffnen noch abwählen
  document.addEventListener('click', e => { if (klickSperre && e.target.closest('#dokGitter,.ordner-leiste')) { e.preventDefault(); e.stopPropagation(); klickSperre = false; } }, true);

  /* Teilen: ein oder mehrere Dokumente als PDF an eine App geben (Mail, Messenger, Drive …).
     Mit Einträgen geht das feste PDF hinaus (die Einträge fest auf der Seite), ohne das Original.
     Teilen verlangt einen frischen Tipp; wird es nach dem Bauen verweigert, steht „📤 Jetzt teilen …" da. */
  // Ein geleertes Deckfeld zählt mit: im Original stünde der gedruckte Eintrag, den der Nutzer herausgenommen hat, wieder offen da
  function nimmEintraege(d) { return d.fields.some(f => (f.value !== undefined && f.value !== null && f.value !== '' && f.value !== false) || deckfeld(f)); }
  // Eine Ausgabe gehört zu ihren tatsächlich verwendeten Dokumenten. Geräteadapter
  // dürfen diese Zuordnung lesen; weder Dateiname noch das später offene Dokument genügen.
  const AUSGABE_QUELLEN = new WeakMap();
  function ausgabeDatei(bytes, name, mime, ids) {
    const file = new File([bytes], name, { type: mime });
    AUSGABE_QUELLEN.set(file, ids.slice());
    return file;
  }
  function ausgabeHerkunft(file) { return (AUSGABE_QUELLEN.get(file) || []).slice(); }
  async function teilenDocs(ids, opt) {
    ids = ids.filter(Boolean); if (!ids.length) return;
    if (S.doc && ids.includes(S.doc.id)) await speichernJetzt();
    const fb = ids.length > 1 ? fortschritt('Dateien werden vorbereitet') : null;
    const dateien = [], hinweise = [], namen = new Set(), wahl = opt && 'ohneOriginal' in opt ? opt.ohneOriginal : null;
    let offeneFrage = false;
    try {
      for (let i = 0; i < ids.length; i++) {
        if (fb) fb.setze(i / ids.length, 'Dokument ' + (i + 1) + ' von ' + ids.length);
        const offen = S.doc && S.doc.id === ids[i];
        const d = offen ? S.doc : (S.docs.find(x => x.id === ids[i]) || await DB.get('docs', ids[i]));
        const bytes = offen ? S.bytes : await DB.getFile(ids[i]);
        if (!d || !bytes) { hinweise.push('„' + (d ? d.name : ids[i]) + '" hat keine Datei mehr — übersprungen.'); continue; }
        const m = nimmEintraege(d) ? 'fest' : 'original';
        const verdeckt = verdeckterText(d, m), ohne = !!verdeckt && (wahl != null ? wahl : d.verdecktWahl === 'ohne');
        if (verdeckt && (wahl != null ? opt.zeigen : !d.verdecktWahl)) offeneFrage = true;   // noch nie gewählt (oder „Ändern“): erst zeigen, dann teilen
        const r = await ausgabeBytes(d, bytes, m, { ohneOriginal: ohne, alsBilder: !!(opt && opt.bilder && opt.bilder.includes(d.id)) }); if (r.hinweise.length) hinweise.push(...r.hinweise.map(x => '„' + d.name + '“: ' + x));
        let name = dateiName(d.name) + '.pdf', k = 2; while (namen.has(name.toLowerCase())) name = dateiName(d.name) + ' (' + (k++) + ').pdf';
        namen.add(name.toLowerCase()); dateien.push({ name, bytes: r.bytes, m, quelle: d.id, verdeckt, ohne, rest: restWarnt(r.hinweise).length > 0 });
      }
    } catch (e) { if (fb) fb.zu(); console.error(e); return toast('⚠️ Teilen fehlgeschlagen: ' + (e.message || e)); }
    if (fb) fb.zu();
    if (!dateien.length) return toast('⚠️ ' + (hinweise[0] || 'Nichts zu teilen.'));
    const titel = dateien.length === 1 ? dateien[0].name.replace(/\.pdf$/, '') : dateien.length + ' PDFs';
    const files = dateien.map(f => ausgabeDatei(f.bytes, f.name, 'application/pdf', [f.quelle]));
    window.__wfpdfTeilen = { ids, dateien: dateien.map(f => ({ name: f.name, groesse: f.bytes.length, m: f.m })) };
    let teilbar = false; try { teilbar = !!(navigator.canShare && navigator.canShare({ files })); } catch (_) {}
    const betroffen = dateien.filter(f => f.verdeckt), arten = betroffen.map(f => f.verdeckt), nochDrin = betroffen.some(f => !f.ohne);
    const merken = w => verdecktMerken(betroffen.map(f => f.quelle), w);
    // Ist je Dokument schon gewählt, fragt nichts mehr; der Hinweis bleibt klein stehen, mit dem Weg zurück
    const klein = () => { if (betroffen.length) toast(nochDrin ? verdecktSatz(arten.includes('uebersetzung') ? 'uebersetzung' : 'deckfeld') : 'Ohne den verdeckten Text geteilt.', { text: 'Ändern', tun: () => teilenDocs(ids, { ohneOriginal: !nochDrin, zeigen: true }) }); };
    if (teilbar && !hinweise.length && !offeneFrage) {
      try { await navigator.share({ files, title: titel }); window.__wfpdfTeilen.geteilt = true; klein(); return; }
      catch (e) { if (e && e.name === 'AbortError') return; /* verweigert (Tipp verbraucht) → Knopf unten */ }
    }
    const mitRest = dateien.filter(f => f.rest).map(f => f.quelle);
    const zipNamen = () => (S.ordner.find(o => o.id === S.aktOrdner) || {}).name || 'Workfloh PDF';
    dialog(`<h2>📤 Teilen</h2>
      <ul>${dateien.map(f => `<li><b>${nm(f.name)}</b> · ${mbText(f.bytes.length)}${f.m === 'fest' ? ' · mit Einträgen' : ''}</li>`).join('')}</ul>
      ${hinweise.map(x => '<p class="hinweis">' + h(x) + '</p>').join('')}
      ${betroffen.length ? `<div class="hinweis" data-verdeckt="${nochDrin ? 'drin' : 'weg'}">${nochDrin ? verdecktSaetze(arten) : '<p>Der verdeckte Text ist nicht mehr darin (betroffene Seiten als Bild).</p>'}${nochDrin ? `<button class="knopf klein" data-ohne-original-teilen>${arten.includes('uebersetzung') ? 'Ohne Originaltext teilen' : 'Ohne den alten Text teilen'}</button>` : '<button class="knopf klein" data-mit-original-teilen>Doch als gewöhnliches PDF</button>'}</div>` : ''}
      ${teilbar ? '' : '<p class="hinweis" data-nicht-teilbar>Dieses Gerät kann hier nicht direkt teilen — herunterladen und dann versenden.</p>'}
      ${mitRest.length ? BILDER_INFO : ''}
      <div class="zeile">${mitRest.length ? '<button class="knopf primaer" data-rest="bilder">Als Bilder ausgeben</button>' : ''}${teilbar ? `<button class="knopf${mitRest.length ? '' : ' primaer'}" data-teilen-jetzt>${mitRest.length ? 'Trotzdem weitergeben' : '📤 Jetzt teilen …'}</button>` : ''}<button class="knopf" data-dl>⬇ ${dateien.length > 1 ? 'Als ZIP herunterladen' : 'Herunterladen'}</button><button class="knopf" data-x>Schließen</button></div>`, (d, zu) => {
      d.querySelector('[data-x]').onclick = zu;
      if (mitRest.length) groesseZeigen(d.querySelector('[data-bilder-groesse]'), dateien.filter(f => f.rest).map(f => ({ doc: (S.doc && S.doc.id === f.quelle ? S.doc : null) || S.docs.find(x => x.id === f.quelle), bytes: () => DB.getFile(f.quelle), m: f.m })).filter(e => e.doc));
      if (mitRest.length) d.querySelector('[data-rest="bilder"]').onclick = () => { zu(); teilenDocs(ids, Object.assign({}, opt, { bilder: mitRest })); };
      const w1 = d.querySelector('[data-ohne-original-teilen]'), w2 = d.querySelector('[data-mit-original-teilen]');
      if (w1) w1.onclick = () => { zu(); merken('ohne'); teilenDocs(ids, { ohneOriginal: true }); };
      if (w2) w2.onclick = () => { zu(); teilenDocs(ids, { ohneOriginal: false, zeigen: true }); };
      if (d.querySelector('[data-teilen-jetzt]')) d.querySelector('[data-teilen-jetzt]').onclick = () => navigator.share({ files, title: titel }).then(() => { window.__wfpdfTeilen.geteilt = true; if (offeneFrage) merken(nochDrin ? 'mit' : 'ohne'); zu(); }).catch(() => {});
      d.querySelector('[data-dl]').onclick = () => {
        if (offeneFrage) merken(nochDrin ? 'mit' : 'ohne');
        if (dateien.length === 1) laden(dateien[0].name, dateien[0].bytes);
        else laden(dateiName(zipNamen()) + '.zip', WFP.Zip.zip(dateien.map(f => ({ name: f.name, bytes: f.bytes }))), 'application/zip');
      };
    });
  }
  async function duplizieren(id) {
    const d = await DB.get('docs', id); const b = await DB.getFile(id); if (!d || !b) return;
    const n = JSON.parse(JSON.stringify(d)); n.id = uid(); n.name = d.name + ' (Kopie)'; n.createdAt = n.updatedAt = jetzt();
    ohneLuecken(n).fields.forEach(f => f.id = uid());
    await DB.putFile(n.id, b); await DB.put('docs', n); toast('⧉ Kopie angelegt'); ladeBibliothek();
  }
  async function loeschen(id) {
    const d = S.docs.find(x => x.id === id); if (!d) return;
    if (!await frage('Dokument löschen?', `<p>„${nm(d.name)}" mit ${d.fields.length} Feldern wird aus diesem Browser gelöscht. Das lässt sich nicht rückgängig machen.</p>`, 'Löschen')) return;
    await DB.del('docs', id); await DB.del('files', id); toast('🗑 gelöscht'); ladeBibliothek();
  }

  /* Mehrere auf einmal löschen (Klaus 2026-09-27: „Löschen ist auch eine Option"). Eine Frage für alle,
     mit der Zahl und den Namen — nie still. Gelöscht wird Dokument für Dokument wie beim Einzel-Löschen. */
  async function loeschenMehrere(ids) {
    const docs = ids.map(id => S.docs.find(x => x.id === id)).filter(Boolean); if (!docs.length) return;
    const liste = docs.slice(0, 8).map(d => `<li>${nm(d.name)}</li>`).join('') + (docs.length > 8 ? `<li>… und ${docs.length - 8} weitere</li>` : '');
    if (!await frage(`${docs.length} Dokumente löschen?`, `<p>Diese Dokumente werden aus diesem Browser gelöscht. Das lässt sich nicht rückgängig machen.</p><ul>${liste}</ul>`, 'Löschen')) return;
    for (const d of docs) { await DB.del('docs', d.id); await DB.del('files', d.id); WAHL.delete(d.id); }
    WAHL_AN = false; WAHL.clear();
    toast(`🗑 ${docs.length} gelöscht`); ladeBibliothek();
  }

  /* ---------- Import ---------- */
  const istPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  const istBild = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(f.name);
  const istStand = f => /\.json$/i.test(f.name) || f.type === 'application/json';

  // Foto verkleinern statt abweisen (Lehre aus den Rezeptbüchern): die Kamera
  // entscheidet die Auflösung, nicht der Nutzer. Lange Kante ≤ 2400 px, JPEG.
  // Seit 2026-09-25: das Blatt im Foto wird gesucht und auf A4 gerade gezogen
  // (assets/blatt.js) — ein Brief vom Amt soll ausgedruckt so groß sein wie
  // vorher. Beide Fassungen werden behalten, damit man umschalten kann.
  async function bildNormalisieren(file) {
    let bmp = null;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (_) {
      const url = URL.createObjectURL(file);
      try { bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Bild „' + file.name + '" lässt sich nicht lesen')); i.src = url; }); }
      finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
    const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight;
    const f = Math.min(1, 2400 / Math.max(w0, h0));
    const c = document.createElement('canvas'); c.width = Math.round(w0 * f); c.height = Math.round(h0 * f);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
    const BL = window.WFP && WFP.Blatt;
    if (!BL) { const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88)); return { bytes: new Uint8Array(await blob.arrayBuffer()), vorschau: c.toDataURL('image/jpeg', 0.5) }; }
    const fund = BL.finden(c);
    const fassung = async cv => ({ bytes: new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.88))).arrayBuffer()), vorschau: cv.toDataURL('image/jpeg', 0.5), seite: cv.width > cv.height ? [BL.A4.h, BL.A4.w] : [BL.A4.w, BL.A4.h] });
    const ganz = await fassung(BL.aufA4(c));
    const gerade = fund.sicher ? await fassung(BL.entzerren(c, fund.ecken, fund.quer)) : null;
    const b = Object.assign({}, gerade || ganz, { blatt: { erkannt: !!gerade, grund: fund.grund || '', anteil: Math.round(fund.anteil * 100) / 100 }, fassungen: { gerade, ganz }, gewaehlt: gerade ? 'gerade' : 'ganz' });
    window.__wfpdfBlatt = { erkannt: !!gerade, grund: fund.grund || '', ecken: fund.ecken, quelle: [c.width, c.height] };
    return b;
  }

  async function seitenInfo(pdf) {
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const p = await pdf.getPage(n); const vp = p.getViewport({ scale: 1 });
      pages.push({ w: vp.width, h: vp.height, t: vp.transform.slice(), rot: p.rotate || 0 });
    }
    return pages;
  }
  async function vorschaubild(pdf) {
    const p = await pdf.getPage(1); const v1 = p.getViewport({ scale: 1 }); const vp = p.getViewport({ scale: 260 / v1.width });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await p.render({ canvasContext: x, viewport: vp }).promise;
    return c.toDataURL('image/jpeg', 0.7);
  }
  // Vorhandene Formularfelder des PDFs übernehmen — die sind echt, keine Vorschläge.
  async function vorhandeneFelder(pdf) {
    const out = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const p = await pdf.getPage(n); const vp = p.getViewport({ scale: 1 });
      let an = []; try { an = await p.getAnnotations(); } catch (_) {}
      for (const a of an) {
        if (a.subtype !== 'Widget' || !a.rect) continue;
        let type = null;
        if (a.fieldType === 'Tx') type = 'text'; else if (a.fieldType === 'Btn' && (a.checkBox || a.radioButton)) type = 'check';
        if (!type) continue;
        const r = vp.convertToViewportRectangle(a.rect);
        const x0 = Math.min(r[0], r[2]), y0 = Math.min(r[1], r[3]), x1 = Math.max(r[0], r[2]), y1 = Math.max(r[1], r[3]);
        let val = a.fieldValue;
        if (type === 'check') val = !!(val && val !== 'Off' && val !== a.exportValue + '_off');
        out.push({ id: uid(), page: n - 1, type, label: String(a.alternativeText || a.fieldName || '').slice(0, 60), mehrzeilig: !!a.multiLine,
          x: x0 / vp.width * 100, y: y0 / vp.height * 100, w: (x1 - x0) / vp.width * 100, h: (y1 - y0) / vp.height * 100,
          value: type === 'check' ? val : (typeof val === 'string' ? val : ''), herkunft: 'pdf', geprueft: true });
      }
    }
    return out;
  }
  /* Umlaute im Namen (Klaus 2026-11-03: „Eröffnungsmail … mit O statt mit Ö … der Name"). Zerlegte Umlaute (O + ¨) werden
     zusammengesetzt. Hat die abgebende App die Umlaute ganz weggenommen, steht der Betreff oft noch mit Umlauten im Titel der PDF:
     sieht der Dateiname aus wie dieser Titel ohne Umlaute, gilt der Titel. Sonst bleibt der Dateiname, wie er kam. */
  const ohneZeichen = t => String(t || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').toLowerCase().replace(/[^a-z0-9]+/g, '');
  function nameMitUmlauten(name, titel) {
    const n = String(name || '').normalize('NFC'), t = String(titel || '').normalize('NFC').trim();
    if (!t || t.length > 200 || !/[\u00c0-\u024f]/.test(t) || /[\u00c0-\u024f]/.test(n)) return n;   // nur echte Umlaute/Akzente zählen, kein Gedankenstrich
    const a = ohneZeichen(n), b = ohneZeichen(t);
    if (a && a === b) return t;
    if (a && b && a.startsWith(b) && b.length >= 6) return t + n.slice(lageNach(n, b));   // Titel = Anfang des Namens
    return n;
  }
  // Stelle in n, an der die ersten b.length gefalteten Zeichen enden (Rest des Namens nach dem Titel)
  function lageNach(n, b) { let k = 0; for (let i = 0; i < n.length; i++) { k += ohneZeichen(n[i]).length; if (k >= b.length) return i + 1; } return n.length; }
  async function neuesDok(name, bytes, quelle, folderId, original, pruefen, vorSpeichern) {
    WFP.dateiPasst(bytes); if (original) WFP.dateiPasst(original.bytes);
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
    try { const m = await pdf.getMetadata(); name = nameMitUmlauten(name, m && m.info && m.info.Title); } catch (_) { name = String(name || '').normalize('NFC'); }
    const d = { id: uid(), name, folderId: folderId || null, quelle, createdAt: jetzt(), updatedAt: jetzt(),
      pages: await seitenInfo(pdf), thumb: await vorschaubild(pdf), fields: await vorhandeneFelder(pdf) };
    const text = await seitenText(pdf);
    try { pdf.destroy(); } catch (_) {}
    // Native Eingänge reservieren ihre Kennung vor dem Import. Der optionale Haken
    // setzt sie und den Herkunftsvermerk am normalen Dokument, bevor irgendetwas
    // davon gespeichert wird. Ein abgebrochener Haken schreibt keine Dokumentdaten.
    WFP.PdfRein.vermerken(d, bytes); if (quelle === 'pdf') d.einSumme = await WFP.PdfRein.summe(bytes);
    if (typeof vorSpeichern === 'function') await vorSpeichern(d, { bytes, original });
    // Alles oder nichts: scheitert ein Schritt (Platz, Größe), bleibt keine Datei ohne Dokument und kein Dokument ohne Datei liegen
    const schonDa = !!await DB.get('docs', d.id);   // vorab reservierte Kennung: nie die Datei eines vorhandenen Dokuments wegräumen
    try {
      await DB.putFile(d.id, bytes);
      if (original && EINGANG_QUELLEN.includes(quelle)) await DB.put('files', { id: d.id + ORIGINAL, name: original.name, bytes: original.bytes });
      await DB.put('docs', d);
    } catch (e) { if (!schonDa) { try { await DB.del('files', d.id); } catch (_) {} } throw e; }
    await textAblegen(d.id, text);
    /* Geprüft wird nur auf Knopfdruck (Klaus 2026-10-14: „400 Seiten eines Buches … obwohl nicht
       notwendig, weil die Datei schon mehrfach geprüft wurde"). ⚠ Tafel-Evolution: bis dahin lief die
       Prüfung bei jedem Einlesen. Das Originalfoto wird bis zur Prüfung aufgehoben — im PDF daraus
       fehlen Metadaten, Herkunftsnachweis und die Bildpunkte, die die Prüfung lesen soll. */
    if (pruefen && EINGANG_QUELLEN.includes(quelle)) pruefungNachholen([d.id]);
    return d;
  }
  // Ein abgelegtes Dokument mit neuem Inhalt: Kennung, Ordner und Anlagedatum bleiben
  async function dokErsetzen(alt, name, bytes) {
    WFP.dateiPasst(bytes);
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
    const d = Object.assign({}, alt, { name: name || alt.name, updatedAt: jetzt(), pruefung: undefined,
      pages: await seitenInfo(pdf), thumb: await vorschaubild(pdf), fields: await vorhandeneFelder(pdf) });
    const text = await seitenText(pdf);
    try { pdf.destroy(); } catch (_) {}
    WFP.PdfRein.vermerken(d, bytes, await WFP.PdfRein.erledigt(alt, bytes));
    ersetztZaehlen(d.id); await DB.putFile(d.id, bytes); ersetztZaehlen(d.id); await DB.put('docs', d); await textAblegen(d.id, text);
    await DB.del('files', d.id + ORIGINAL);           // das alte Original gehört nicht mehr zu diesem Inhalt
    return d;
  }
  let _persistGefragt = false;

  /* ---------- Prüfung beim Einlesen (assets/eingang.js, Klaus 2026-10-01) ----------
     „Schon wenn ich ein Foto mache, kann das ja passieren. Oder Importdatei." Jede PDF,
     jedes Foto, jeder Scan und jede Arbeitsstand-Datei geht nach dem Ablegen im Hintergrund
     durch den Prüfkern des Auslieferungsprüfers. Ein Fund wird MARKIERT, nicht entfernt:
     das Original bleibt, wie es kam, und der Dialog sagt, was jetzt zu tun ist (beim
     Absender nachfragen). Eine Prüfung nach der anderen — zwei Texterkennungen zugleich
     brächten ein Tablet ins Schwitzen. */
  const EINGANG_QUELLEN = ['pdf', 'foto'];
  const PRUEF = { laufend: new Set(), kette: Promise.resolve(), fertig: 0, verwerfen: new Set(), stand: new Map(), erneuert: new Set(), angehaengt: new Map(), ersetzt: new Map() };
  /* Wie viele Scan-Seiten der Prüfkern selbst liest (Klaus 2026-12-10, Prüfkern aus Auslieferungsprüfer #67): bis
     AUTO_PRUEF_MAX Seiten alle (ocrSeitenMax 60), größere Dokumente nur auf „Ja“ bzw. Tipp — dann ALLE Seiten (Infinity),
     mit „Seite x von n“ und „■ Abbrechen“. Vorher las der Kern fest nur die ersten 10 Scan-Seiten. */
  const pruefOpt = (id, seiten) => ({
    ocrSeitenMax: seiten > AUTO_PRUEF_MAX ? Infinity : AUTO_PRUEF_MAX,
    fortschritt: (i, n) => { PRUEF.stand.set(id, { i, n }); markeErneuern(id); },
    abbrechen: () => PRUEF.verwerfen.has(id)
  });
  /* foto: geprüft wird das aufgehobene Originalfoto statt der Datei des Dokuments (pruefungNachholen entscheidet das an den Bytes) */
  function eingangPruefen(id, name, bytes, foto, seiten, angehaengt, ersetzt = PRUEF.ersetzt.get(id) || 0) {
    if (!window.WFP || !WFP.Eingang) return;
    const b = new Uint8Array(bytes).slice(0);
    PRUEF.laufend.add(id);
    PRUEF.kette = PRUEF.kette.then(async () => {
      const r = await WFP.Eingang.pruefen(name, b, pruefOpt(id, seiten || 0));
      PRUEF.stand.delete(id);
      // Die Datei eines Dokuments ist eine PDF. Hält der Prüfkern sie für etwas anderes (sie beginnt etwa wie ein Bild), hat er die Seiten nicht gelesen.
      if (!foto && r.art && r.art !== 'pdf') { if (r.stand === 'sauber') r.stand = 'ungeprueft'; r.art = 'pdf'; r.hinweise.push('Die Datei beginnt nicht wie eine PDF. Ihre Seiten wurden nicht geprüft.'); }
      // „■ Abbrechen“: der Prüfkern hält vor der nächsten Seite an; das halbe Ergebnis wird verworfen, das Dokument bleibt „noch nicht geprüft“
      if (PRUEF.verwerfen.has(id) || r.abgebrochen) { PRUEF.verwerfen.delete(id); PRUEF.laufend.delete(id); markeErneuern(id); return; }
      await felderPruefen(id, r);
      // Inzwischen liegt unter der Kennung ein anderes Dokument (Arbeitsstand eingelesen, neu abgelegt): dieser Befund gilt ihm nicht. Es bleibt ungeprüft; ist es offen, wird es gleich geprüft.
      const andere = () => (PRUEF.ersetzt.get(id) || 0) !== ersetzt;
      const verwerfen = () => { PRUEF.laufend.delete(id); PRUEF.fertig++; markeErneuern(id); if (S.doc && S.doc.id === id) autoPruefen(S.doc); };
      if (andere()) return verwerfen();
      if ((PRUEF.angehaengt.get(id) || 0) !== (angehaengt || 0)) r.ueberholt = true;   // währenddessen kamen Seiten dazu, die sie nicht gesehen hat
      // Erneuerung eines alten Befunds: ein schlechteres Ergebnis (Prüfung lief nicht oder nicht ganz) ersetzt ihn nie.
      // Ein Befund, der gar nicht der PDF galt, zählt dabei nur, wenn er gewarnt hat.
      const da = S.docs.find(x => x.id === id) || {}, vorher = pruefungUeberholt(da) && da.pruefung.stand !== 'warnung' ? null : da.pruefung;
      if (vorher && r.stand === 'ungeprueft' && (!r.art || vorher.stand !== 'ungeprueft') && !(r.felderOffen && vorher.stand === 'sauber')) { PRUEF.laufend.delete(id); PRUEF.fertig++; markeErneuern(id); return; }
      // Dasselbe Objekt behalten, nur die Angabe setzen: andere Stellen (Suche, Einordnen) halten es in der Hand.
      // VOR dem Schreiben, sonst überschriebe ein gleichzeitiges Speichern den Befund; danach noch einmal, falls die Liste neu geladen wurde.
      const merken = () => { const e = S.docs.find(x => x.id === id); if (e) e.pruefung = r; if (S.doc && S.doc.id === id) S.doc.pruefung = r; };
      merken();
      if (!await WFP.dbAendern(DB, 'docs', id, d => { if (andere()) return false; d.pruefung = r; })) { if (andere()) return verwerfen(); PRUEF.laufend.delete(id); PRUEF.fertig++; return; }   // inzwischen gelöscht
      if (andere()) return verwerfen();
      if (r.art) await originalAufraeumen(id, foto && b);
      if (andere()) return verwerfen();
      merken();
      // Erst JETZT als fertig austragen: vorher stand ein „fertig" da, während der Befund noch fehlte
      // (die Probe las unter Last null — gemessen in der vollen npm-test-Kette, 2026-10-01).
      PRUEF.laufend.delete(id); PRUEF.fertig++;
      markeErneuern(id);
      // Ein Fenster genügt: kommen beim Einlesen eines Ordners mehrere Funde, trägt jede Karte ihre Marke
      // Nie über einen offenen Dialog legen (Übersetzen, Ordner …): dort tippt gerade jemand.
      // Der Befund bleibt an der Karte stehen („⚠ Verdächtiger Inhalt — ansehen").
      // Während „Alle prüfen" kein Fenster dazwischen: die Funde zählt die Leiste, jede Karte trägt ihre Marke.
      // Erneuert und derselbe Fund wie vorher: der Mensch kennt ihn schon, kein zweites Fenster.
      const bekannt = vorher && r.funde.every(f => (vorher.funde || []).some(v => v.kennung === f.kennung));
      if (r.stand === 'warnung' && !bekannt && !ALLE.an && !document.querySelector('.dlg')) pruefDialog(id);
    }).catch(e => { PRUEF.laufend.delete(id); PRUEF.stand.delete(id); markeErneuern(id); console.error(e); });
    markeErneuern(id);
  }
  /* Nur die Marke an DER einen Karte erneuern — nie die ganze Bibliothek neu zeichnen: mitten in
     einer Suche stünde die Liste sonst halb da (gemessen: die Bedeutungs-Suche verlor einen Treffer),
     und am Tablet spränge sie unter dem Finger. Steht die Karte (noch) nicht da, zeichnet das
     nächste Zeichnen sie ohnehin mit der richtigen Marke. */
  function markeErneuern(id) {
    pruefLeiste();
    if (S.doc && S.doc.id === id) edPruefungZeigen();
    const k = document.querySelector(`.dok[data-id="${id}"]`), d = S.docs.find(x => x.id === id);
    if (!k || !d) return;
    const alt = k.querySelector('.dok-pruefung:not([data-pdf-rest])'); if (alt) alt.remove();
    const html = pruefMarke(d); if (!html) return;
    const metas = k.querySelectorAll(':scope .dok-meta'), nach = metas[metas.length - 1];
    if (nach) nach.insertAdjacentHTML('afterend', html); else k.insertAdjacentHTML('beforeend', html);
    pruefKnopfBinden(k, id);
  }
  /* Ein Griff für beide Marken: „Prüfbericht" öffnet den Bericht, „jetzt prüfen" holt die Prüfung nach. */
  function pruefKnopfBinden(wo, id) {
    const pk = wo.querySelector('[data-pruef]'); if (pk) pk.onclick = e => { e.stopPropagation(); pruefDialog(id); };
    const nk = wo.querySelector('[data-pruef-nachholen]'); if (nk) nk.onclick = e => { e.stopPropagation(); pruefungNachholen([id]); };
    const ab = wo.querySelector('[data-pruef-abbrechen]'); if (ab) ab.onclick = e => { e.stopPropagation(); PRUEF.verwerfen.add(id); markeErneuern(id); toast((S.docs.find(x => x.id === id) || {}).pruefung ? 'Prüfung abgebrochen – der bisherige Befund bleibt.' : 'Prüfung abgebrochen – das Dokument bleibt „noch nicht geprüft“.'); };
  }
  /* Geprüft wird auf Knopfdruck (Klaus 2026-10-14): „erst auf Knopfdruck wird die Datei geprüft,
     wenn derjenige will … Und so auch bei älteren Dateien." Ein Dokument von außen ohne Befund trägt
     „Noch nicht geprüft · jetzt prüfen" — an der Karte und im Editor. Liegt das Originalfoto noch
     da, wird es geprüft (danach weggeworfen), sonst die abgelegte PDF. Eigene Ausgaben (Übersetzung,
     Teil) bekommen keinen Knopf.
     ⚠ Neben dem Dokument liegt nicht immer ein Foto: der Eingang der Pro-Apps hebt jede Datei auf, auch einen Arbeitsstand (JSON). Der wurde bis 1.2.16
     statt der PDF geprüft, das Dokument trug „✓ Geprüft“, und die einzige Urfassung wurde gelöscht. Statt der PDF zählt deshalb nur ein Foto, an den
     Bytes erkannt, und nur solange das Dokument die eine Seite hat, die aus ihm entstand (angehängte Seiten stehen nicht darauf). */
  const ORIGINAL = '~original';
  const alsU8 = async b => (!b ? null : b instanceof Uint8Array ? b : b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : new Uint8Array(b));
  const gleicheBytes = (a, b) => { if (!a || !b || a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  // Nach der Prüfung: das geprüfte Foto geht. Jede andere Urfassung nur, wenn sie Byte für Byte die Datei des Dokuments ist, also nichts verloren geht.
  async function originalAufraeumen(id, geprueft) {
    const o = await DB.get('files', id + ORIGINAL), ob = o && await alsU8(o.bytes);
    if (ob && gleicheBytes(ob, geprueft || await alsU8(await DB.getFile(id)))) await DB.del('files', id + ORIGINAL);
  }
  /* Ein Befund der Art „text“ galt dem Arbeitsstand, nie der PDF darin (bis 1.2.16): das Dokument ist ungeprüft und wird beim nächsten Öffnen geprüft.
     Dasselbe gilt für einen Befund aus der Zeit, bevor Seiten angehängt wurden (ueberholt). Hat er gewarnt, bleibt die Warnung bis dahin stehen. */
  const pruefungUeberholt = d => !!(d.pruefung && (d.pruefung.art === 'text' || d.pruefung.ueberholt));
  // Seiten angehängt: der Befund am Dokument gilt ihnen nicht, der einer gerade laufenden Prüfung auch nicht (PRUEF.angehaengt zählt mit)
  const angehaengtZaehlen = id => { PRUEF.angehaengt.set(id, (PRUEF.angehaengt.get(id) || 0) + 1); PRUEF.erneuert.delete(id); };
  // Unter derselben Kennung liegt jetzt ein anderes Dokument: vor und nach dem Schreiben der Datei zählen, dann trifft kein laufender Befund das neue
  const ersetztZaehlen = id => { PRUEF.ersetzt.set(id, (PRUEF.ersetzt.get(id) || 0) + 1); PRUEF.erneuert.delete(id); };
  const befundUeberholt = d => { if (d && d.pruefung) d.pruefung = Object.assign({}, d.pruefung, { ueberholt: true }); };
  /* Eigene Übersetzungen und Teile werden nicht geprüft: Die App hat sie selbst gebaut, und unter einer Übersetzung liegt immer unsichtbar der Originaltext. Das
     gilt nur für hier Entstandenes. Was als Arbeitsstand (vonAussen) oder über den Eingang einer Pro-App (proEingang) kam, wird geprüft, egal was in „quelle“
     steht: Die Angabe kommt aus der fremden Datei (bis 1.2.18 trug so ein Dokument gar keine Prüfmarke). */
  const kamVonAussen = d => !!(d.vonAussen || d.proEingang);
  const eigeneAusgabe = d => ['uebersetzung', 'teil'].includes(d.quelle) && !kamVonAussen(d);
  async function felderPruefen(id, r) {
    const d = (S.doc && S.doc.id === id && S.doc) || S.docs.find(x => x.id === id) || await DB.get('docs', id); if (!d || !kamVonAussen(d) || !r.art) return;
    const z = WFP.Stand.texte(d), f = await WFP.Eingang.feldFunde(z.zeilen);
    if (f.fehler) { if (r.stand === 'sauber') r.stand = 'ungeprueft'; r.felderOffen = true; r.hinweise.push('Die Einträge in den Feldern wurden nicht geprüft: ' + f.fehler); return; }
    r.felder = true; r.hinweise.push('Name, Feldnamen, Einträge und mitgebrachter Text gelesen.' + (z.bilder ? ' Bilder in Feldern (' + z.bilder + ') wurden nicht geprüft.' : ''));
    if (f.funde.length) { r.funde = r.funde.concat(f.funde); r.stand = 'warnung'; }
  }
  const pruefbar = d => (!d.pruefung || pruefungUeberholt(d)) && !PRUEF.laufend.has(d.id) && !eigeneAusgabe(d);
  /* Ein PDF-Befund nach älteren Prüfregeln (1.2.7, 2026-12-22): wird beim Öffnen einmal erneuert, siehe autoPruefen. Fotos nicht:
     geprüft wurde das Originalfoto, und das ist nach der Prüfung gelöscht. */
  const pruefungAlt = d => !!(d.pruefung && d.pruefung.art === 'pdf' && window.WFP && WFP.Eingang && (d.pruefung.kern !== WFP.Eingang.KERN_STAND || (kamVonAussen(d) && !d.pruefung.felder))) && !PRUEF.laufend.has(d.id) && !eigeneAusgabe(d);
  async function pruefungNachholen(ids) {
    for (const id of ids) {
      if (PRUEF.laufend.has(id)) continue;
      // Sofort „wird geprüft" zeigen, noch vor dem Lesen aus der Datenbank: sonst stand nach dem Tipp
      // einen Augenblick lang weiter „jetzt prüfen" da (gemessen von der Gegenprobe, 2026-10-14).
      PRUEF.laufend.add(id); markeErneuern(id);
      const d = S.docs.find(x => x.id === id) || await DB.get('docs', id); if (d) await ganzesDok(d).catch(() => {});
      const angehaengt = PRUEF.angehaengt.get(id) || 0, ersetzt = PRUEF.ersetzt.get(id) || 0;   // vor dem Lesen der Datei
      const o = d ? await DB.get('files', id + ORIGINAL) : null, datei = d ? await alsU8(await DB.getFile(id)) : null;
      const ob = o && window.WFP && WFP.Eingang && (d.pages || []).length <= 1 ? await alsU8(o.bytes) : null;
      const foto = !!ob && !!WFP.Eingang.fotoArt(ob) && !gleicheBytes(ob, datei), b = foto ? ob : datei;
      if (!b || !window.WFP || !WFP.Eingang) { PRUEF.laufend.delete(id); markeErneuern(id); continue; }
      eingangPruefen(id, foto ? o.name : d.name + '.pdf', b, foto, (d.pages || []).length, angehaengt, ersetzt);
    }
  }
  /* „Alle prüfen" (Klaus 2026-10-22: „Dafür sollte es noch einen Knopf geben: alle Dokumente prüfen.
     Bisher muss man unten einzeln anklicken"). Prüft alle noch ungeprüften Dokumente der Bibliothek
     NACHEINANDER — dieselbe Prüfung wie der Knopf an der Karte, eine nach der anderen, mit einer
     Atempause dazwischen (ein Buch mit 400 Seiten friert sonst die Seite ein). Abbrechen hält nach dem
     laufenden Dokument an; die übrigen bleiben „noch nicht geprüft". Der Knopf steht nur da, wenn es
     Ungeprüfte gibt. */
  const ALLE = { an: false, stopp: false, gesamt: 0, fertig: 0, geprueft: 0, warn: 0, ende: null, auswahl: false };
  const offenePruefungen = () => S.docs.filter(pruefbar);
  /* Arbeitsleiste über den Karten (Pro-Umbau 5, Klaus 2026-10-28, Leitfaden § 3): „Prüfen" und „Einordnen"
     nebeneinander. Mit Auswahl (langer Druck, Kästchen) wirken sie auf die gewählten Dokumente, ohne Auswahl
     fragen sie „Alle N …?". Beide laufen Dokument für Dokument im Hintergrund, mit Stand und Abbrechen; einer
     zur Zeit. Nichts davon startet von selbst. Farbig ist nur der nächste Schritt (Prüfen vor Einordnen). */
  const gewaehlt = test => [...WAHL].filter(id => { const d = S.docs.find(x => x.id === id); return d && test(d); });
  function pruefLeiste() {
    const l = $('pruefAlle'); if (!l) return;
    const offen = offenePruefungen().length;
    const einLauf = !!BED.einLauf && !BED.still;   // das stille Nachordnen sperrt nichts und steht nur unter der Suche
    const einOffen = einordnenMoeglich() && !BED.still ? offeneEinordnen().length : 0;
    const wahl = WAHL.size > 0;
    const pz = wahl ? gewaehlt(pruefbar).length : offen;
    const ez = !einordnenMoeglich() || BED.still ? 0 : wahl ? gewaehlt(einzuordnen).length : einOffen;
    const laeuft = ALLE.an || einLauf;
    const knoepfe = () => {
      let k = '';
      if (offen || (wahl && pz)) k += `<button class="knopf klein${pz ? ' rot' : ''} pruef-alle-knopf" type="button" data-pruef-alle-los data-pruefen${laeuft || !pz ? ' disabled' : ''}>▶ ${wahl ? 'Prüfen (' + pz + ')' : 'Prüfen'}</button>`;
      if (einOffen || (wahl && ez)) k += `<button class="knopf klein${ez && !pz ? ' rot' : ''}" type="button" data-einordnen${laeuft || !ez ? ' disabled' : ''}>🧠 ${wahl ? 'Einordnen (' + ez + ')' : 'Einordnen'}</button>`;
      if (k && !wahl) k += `<span class="hinweis" data-pruef-alle-zahl>${[offen ? offen + ' noch nicht geprüft' : '', einOffen ? einOffen + ' noch nicht eingeordnet' : ''].filter(Boolean).join(' · ')}</span>`;
      else if (k) k += `<span class="hinweis" data-arbeit-wahl>${h('für die Auswahl')}</span>`;
      return k;
    };
    let html = '';
    if (ALLE.an) {
      html = `<div class="pruef-alle-lauf" data-pruef-alle-lauf role="status"><span class="pruef-dreh" aria-hidden="true"></span><span>${ALLE.stopp ? 'Hält nach diesem Dokument an …' : `Prüfe Dokument ${Math.min(ALLE.fertig + 1, ALLE.gesamt)} von ${ALLE.gesamt} …`}</span></div>`
        + `<progress max="${ALLE.gesamt}" value="${ALLE.fertig}" data-pruef-alle-balken></progress>`
        + (ALLE.stopp ? '' : '<button class="knopf klein" type="button" data-pruef-alle-stopp>■ Abbrechen</button>');
    } else if (ALLE.ende && !einLauf) {   // läuft schon das Einordnen, zählt dessen Stand und sein „Abbrechen“
      const e = ALLE.ende;
      html = `<div class="pruef-alle-ende" data-pruef-alle-ende><span>✓ Fertig: ${e.geprueft} geprüft.</span>`
        + (e.warn ? ` <span class="warn" data-pruef-alle-warn>⚠ Mit Fund: ${e.warn}. Die Karte zeigt ihn.</span>` : '')
        + (e.abgebrochen ? ` <span data-pruef-alle-abgebrochen>Abgebrochen. Noch offen: ${e.offen}.</span>` : '')
        + '</div><button class="knopf klein" type="button" data-pruef-alle-zu title="Ausblenden" aria-label="Ausblenden">✕</button>'
        + knoepfe();
    } else if (einLauf) {
      const o = BED.ordnet;
      html = `<div class="pruef-alle-lauf" data-einordnen-lauf role="status"><span class="pruef-dreh" aria-hidden="true"></span><span>${BED.stopp ? 'Hält an …' : o ? `Ordne Dokument ${o.dok} von ${o.doks} ein …` : 'Einordnen beginnt …'}</span></div>`
        + (BED.stopp ? '' : '<button class="knopf klein" type="button" data-einordnen-stopp>■ Abbrechen</button>');
    } else html = knoepfe();
    // Vergleich mit dem zuletzt GESETZTEN Text: im DOM stehen danach Strichsymbole statt der Emojis (assets/strich.js)
    if (l._html !== html) { l._html = html; l.innerHTML = html; }
    l.hidden = !html;
    const q = s => l.querySelector(s);
    if (q('[data-pruef-alle-los]')) q('[data-pruef-alle-los]').onclick = pruefenKnopf;
    if (q('[data-einordnen]')) q('[data-einordnen]').onclick = einordnenKnopf;
    if (q('[data-pruef-alle-stopp]')) q('[data-pruef-alle-stopp]').onclick = () => { ALLE.stopp = true; pruefLeiste(); };
    if (q('[data-einordnen-stopp]')) q('[data-einordnen-stopp]').onclick = einordnenStopp;
    if (q('[data-pruef-alle-zu]')) q('[data-pruef-alle-zu]').onclick = () => { ALLE.ende = null; pruefLeiste(); };
  }
  async function pruefenKnopf() {
    if (ALLE.an || (BED.einLauf && !BED.still)) return;
    if (WAHL.size) {
      const ids = gewaehlt(pruefbar);
      if (!ids.length) { toast('Unter den gewählten ist nichts mehr zu prüfen.'); return; }
      return allePruefen(ids);
    }
    const n = offenePruefungen().length; if (!n) return;
    if (!await frage('Alle ' + n + ' noch nicht geprüften Dokumente prüfen?', '<p>' + h('Läuft Dokument für Dokument im Hintergrund; du kannst weiterarbeiten. „Abbrechen" hält nach dem laufenden an.') + '</p>', 'Alle prüfen')) return;
    return allePruefen();
  }
  // ids: die gewählten Dokumente; ohne: alle noch ungeprüften
  async function allePruefen(ids) {
    if (ALLE.an) return;
    const auswahl = Array.isArray(ids);
    ids = auswahl ? ids.slice() : offenePruefungen().map(d => d.id);
    if (!ids.length) return;
    Object.assign(ALLE, { an: true, stopp: false, gesamt: ids.length, fertig: 0, geprueft: 0, warn: 0, ende: null, auswahl });
    pruefLeiste();
    const hg = await hgBeginnen('pruefen', 'Prüfen läuft');
    if (hg) hg.signal.addEventListener('abort', () => { ALLE.stopp = true; pruefLeiste(); }, { once: true });
    try {
      for (const id of ids) {
        if (ALLE.stopp) break;
        if (hg) hg.stand(T('Dokument ' + (ALLE.fertig + 1) + ' von ' + ALLE.gesamt), ALLE.fertig, ALLE.gesamt);
        const d = S.docs.find(x => x.id === id);
        // inzwischen gelöscht, schon geprüft oder einzeln gestartet: nicht doppelt
        if (d && pruefbar(d)) {
          await pruefungNachholen([id]);
          await PRUEF.kette;                         // erst dieses Dokument fertig, dann das nächste
          const e = S.docs.find(x => x.id === id);
          if (e && e.pruefung) { ALLE.geprueft++; if (e.pruefung.stand === 'warnung') ALLE.warn++; }
        }
        ALLE.fertig++; pruefLeiste();
        await new Promise(r => setTimeout(r, 30));   // Atempause: die Seite bleibt bedienbar
      }
    } finally {
      if (hg) hg.ende();
      ALLE.ende = { geprueft: ALLE.geprueft, warn: ALLE.warn, abgebrochen: ALLE.stopp, offen: (auswahl ? ids.filter(id => { const d = S.docs.find(x => x.id === id); return d && pruefbar(d); }) : offenePruefungen()).length };
      ALLE.an = false; ALLE.stopp = false;
      pruefLeiste();
    }
  }
  /* Das PDF ließ sich nicht aufräumen (d.pdfRest): eine eigene, dauerhafte Marke neben der Prüfung — ein Toast wäre beim nächsten „Rückgängig“ weg */
  const restMarke = d => (d && d.pdfRest ? '<button class="dok-pruefung warn" type="button" data-pdf-rest="' + h(d.pdfRest.grund || 'rest') + '">⚠ Nicht aufgeräumt</button>' : '');
  function restDialog() {
    dialog(`<h2>⚠ Nicht aufgeräumt</h2><p>${WFP.PdfRein.WARNUNG.replace(/^⚠️ /, '')}</p>
      <p class="hinweis">Vor dem Teilen, Herunterladen und Sichern steht das noch einmal da. Zu sehen ist auf den Seiten nichts davon.</p><div class="zeile"><button class="knopf" data-x>Schließen</button></div>`, (d, zu) => { d.querySelector('[data-x]').onclick = zu; });
  }
  const restBinden = wo => wo.querySelectorAll('[data-pdf-rest]').forEach(b => { b.onclick = e => { e.stopPropagation(); restDialog(); }; });
  async function restMerken(id, grund) { await WFP.dokSetzen(S, DB, id, x => { if (grund) x.pdfRest = { grund, zeit: (x.pdfRest && x.pdfRest.grund === grund && x.pdfRest.zeit) || jetzt() }; else delete x.pdfRest; }); if (S.doc && S.doc.id === id) edPruefungZeigen(); }
  function pruefMarke(d) {
    const p = d.pruefung;
    const st = PRUEF.stand.get(d.id);
    if (PRUEF.laufend.has(d.id)) return '<div class="dok-pruefung laeuft" data-pruefung="laeuft" role="status"><span class="pruef-dreh" aria-hidden="true"></span>Wird gelesen und geprüft …'
      + (st && st.n ? ` <span data-pruef-stand>Seite ${st.i} von ${st.n}</span>` : '')
      + ((d.pages || []).length > AUTO_PRUEF_MAX && !PRUEF.verwerfen.has(d.id) ? ' <button class="knopf klein" type="button" data-pruef-abbrechen>■ Abbrechen</button>' : '') + '</div>';
    if (!p || (pruefungUeberholt(d) && p.stand !== 'warnung')) return pruefbar(d) ? '<button class="dok-pruefung offen" data-pruef-nachholen data-pruefung="offen">○ Noch nicht geprüft · jetzt prüfen</button>' : '';
    if (p.stand === 'warnung') return '<button class="dok-pruefung warn" data-pruef data-pruefung="warnung">⚠ Verdächtiger Inhalt — ansehen</button>';
    if (p.stand === 'ungeprueft') return '<button class="dok-pruefung" data-pruef data-pruefung="ungeprueft">? Nicht ganz geprüft</button>';
    // Herkunftsnachweis (C2PA, Klaus 2026-10-14): eine Angabe, keine Warnung — auch bei „sauber" erreichbar
    if (p.herkunft && p.herkunft.length) return '<button class="dok-pruefung info" data-pruef data-pruefung="herkunft">ℹ Herkunft · Prüfbericht</button>';
    /* Auch ohne Fund ein Weg zum Bericht (Klaus 2026-10-14: „man kann danach auch keine Analyse erkennen").
       ⚠ Tafel-Evolution: bis dahin trug ein sauberes Dokument gar keine Marke. */
    return '<button class="dok-pruefung ok" data-pruef data-pruefung="sauber">✓ Geprüft · Prüfbericht</button>';
  }
  /* Die Marke im Editor (Klaus 2026-10-14): ein einzelnes Bild öffnet nach dem Einlesen sofort
     den Editor — die Marke stand nur an der Karte in der Bibliothek, die niemand sah. Dieselbe
     Marke steht jetzt auch oben im Editor, mit demselben Griff. */
  function edPruefungZeigen() {
    const w = $('edPruefung'); if (!w) return;
    const d = S.doc; w.innerHTML = d ? pruefMarke(d) + restMarke(d) : ''; restBinden(w);
    w.hidden = !w.innerHTML;
    if (d) pruefKnopfBinden(w, d.id);
  }
  /* Der Prüfbericht als Text — dieselben Sätze wie im Dialog, in derselben Reihenfolge. */
  function pruefBerichtText(d, kopf, zeit, tun) {
    const p = d.pruefung, E = WFP.Eingang, z = [];
    z.push('Workfloh PDF · Prüfbericht', d.name, kopf.replace(/^[^A-Za-zÄÖÜäöü]+/, ''), 'Geprüft ' + zeit + ' auf diesem Gerät, ohne Netz.', '');
    if (p.funde.length) { z.push('Gefunden:'); p.funde.forEach(f => z.push('- ' + (E.NAME[f.kennung] || f.kennung) + ': ' + f.satz)); z.push(''); }
    if (tun.length) { z.push('Was jetzt tun:'); tun.forEach((x, i) => z.push((i + 1) + '. ' + x)); z.push(''); }
    if (p.herkunft && p.herkunft.length) {
      z.push('Herkunftsnachweis (eine Angabe, keine Gefahr; die Unterschrift wird nicht nachgerechnet):');
      p.herkunft.forEach(x => { z.push('- ' + x.satz); (x.daten || []).forEach(q => z.push('    ' + q[0] + ': ' + q[1])); });
      z.push('');
    }
    if (Array.isArray(p.angaben)) {
      z.push(p.angaben.length ? 'Was sonst in der Datei steht (Angaben, keine Gefahr):' : 'Weitere Angaben: keine gefunden.');
      p.angaben.forEach(f => z.push('- ' + (E.ANGABE_NAME[f.kennung] || f.kennung) + ': ' + f.satz));
      z.push('');
    }
    if (Array.isArray(d.kiEntfernt) && d.kiEntfernt.length) {
      z.push('Vor dem Senden an eine KI entfernt (das Dokument selbst ist unverändert):');
      d.kiEntfernt.forEach(v => z.push('- ' + (v.seite ? 'Seite ' + v.seite + ', ' : '') + WFP.Reinigung.grundSatz(v.grund) + ' (' + (v.weg === 'erkennung' ? 'Felder erkennen' : v.weg === 'uebersetzung' ? 'Übersetzen' : v.weg === 'chrome' ? 'Übersetzen mit Chrome' : v.weg) + ', ' + String(v.zeit || '').slice(0, 10) + '): „' + v.text + '“'));
      z.push('');
    }
    if (p.hinweise && p.hinweise.length) { z.push('Was geprüft wurde:'); p.hinweise.forEach(x => z.push('- ' + x)); z.push(''); }
    z.push('Das ist keine Virenprüfung. Gesucht wird nach versteckten Anweisungen und Tarnungen.');
    return z.join('\n');
  }
  /* Was vor dem Senden an eine KI herausgenommen wurde (assets/reinigung.js) — damit man weiß, woher es kam. */
  function kiEntferntHtml(d) {
    const l = Array.isArray(d.kiEntfernt) ? d.kiEntfernt : [];
    if (!l.length) return '';
    const wegName = w => w === 'erkennung' ? 'Felder erkennen' : w === 'uebersetzung' ? 'Übersetzen' : w === 'chrome' ? 'Übersetzen mit Chrome' : w;
    return `<div class="pruef-angaben" data-ki-entfernt><p><b>Vor dem Senden an eine KI entfernt</b></p><p class="hinweis">Dieser Text steht im Dokument, ist auf der Seite aber nicht zu sehen. Er ging nicht mit. Das Dokument selbst ist unverändert.</p><ul>${l.map(v => `<li data-grund="${h(v.grund)}"><b data-g>${h(WFP.Reinigung.grundSatz(v.grund))}</b><br><span data-w>${h(wegName(v.weg))}</span>${v.seite ? ` · <span data-s>Seite ${h(v.seite)}</span>` : ''}<br><span data-kein-ue>„${h(v.text)}“</span></li>`).join('')}</ul></div>`;
  }
  async function pruefDialog(id) {
    const d = (S.doc && S.doc.id === id) ? S.doc : S.docs.find(x => x.id === id) || await DB.get('docs', id);
    if (!d || !d.pruefung) return;
    const p = d.pruefung;
    try { await WFP.Eingang.bereit(); } catch (_) {}
    const arten = [...new Set(p.funde.map(f => f.kennung))];
    const tun = [];
    for (const k of arten) for (const x of WFP.Eingang.wasTun(k)) if (!tun.includes(x)) tun.push(x);
    const zeit = p.zeit ? new Date(p.zeit).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '';
    const kopf = p.stand === 'warnung' ? '⚠ Verdächtiger Inhalt' : p.stand === 'ungeprueft' ? '? Nicht ganz geprüft' : '✓ Beim Einlesen nichts Verdächtiges gefunden';
    dialog(`<p class="pruef-titel" data-pruefbericht>Prüfbericht</p><h2>${h(kopf)}</h2>
      <p class="pruef-name" data-kein-ue>${h(d.name)}</p>
      ${p.ueberholt ? '<p class="hinweis" data-pruef-alt>Seit dieser Prüfung wurden Seiten angehängt. Sie sind noch nicht geprüft.</p>' : pruefungAlt(d) || pruefungUeberholt(d) ? '<p class="hinweis" data-pruef-alt>Dieser Befund stammt aus einer älteren Fassung der Prüfung. Die neue erkennt mehr versteckte Anweisungen und irrt sich seltener.</p>' : ''}
      ${p.funde.length ? `<p>Beim Einlesen geprüft. Gefunden:</p><ul class="pruef-funde" data-pruef-funde>${p.funde.map(f => `<li data-kennung="${h(f.kennung)}"><b>${h(WFP.Eingang.NAME[f.kennung] || f.kennung)}</b><br><span data-kein-ue>${h(f.satz)}</span></li>`).join('')}</ul>` : ''}
      ${d.quelle === 'uebersetzung' && arten.includes('PDF-VERSTECKTER-TEXT') ? '<p class="hinweis" data-pruef-uebersetzung>Dieses Dokument ist eine Übersetzung. Der Originaltext liegt unsichtbar darunter, deshalb ist unsichtbarer Text hier allein noch kein Verdacht. Lies trotzdem, was gefunden wurde.</p>' : ''}
      ${p.markiert ? `<figure class="pruef-markiert" data-pruef-markiert><img alt="Die Stelle im Bild, rot umrandet" src="${h(p.markiert)}"><figcaption>Die Stelle im Bild, rot umrandet. Das ist eine Kopie — das Original bleibt unverändert.</figcaption></figure>` : ''}
      ${tun.length ? `<div class="pruef-tun" data-was-tun><p><b>Was jetzt tun</b></p><ol>${tun.map(x => '<li data-kein-ue>' + h(x) + '</li>').join('')}</ol></div>` : ''}
      ${p.stand === 'warnung' ? '<p class="hinweis" data-pruef-original>Nichts wurde entfernt: das Dokument steht unverändert in der Bibliothek. Vor dem Übersetzen' + (wegAus('kiErkennen') ? '' : ' oder dem Erkennen mit KI') + ': beim Absender nachfragen, was es mit dieser Stelle auf sich hat.</p>' : ''}
      ${p.herkunft && p.herkunft.length ? `<div class="pruef-herkunft" data-herkunft><p><b>ℹ Herkunftsnachweis</b></p><p class="hinweis">Das ist eine Angabe, keine Gefahr: in der Datei steht, womit sie entstanden ist. Ob die Unterschrift echt ist, rechnet diese Prüfung nicht nach.</p>${p.herkunft.map(x => `<p data-kein-ue>${h(x.satz)}</p>${x.daten && x.daten.length ? `<details data-herkunft-details><summary>Details anzeigen</summary><dl>${x.daten.map(z => `<dt data-kein-ue>${h(z[0])}</dt><dd data-kein-ue>${h(z[1])}</dd>`).join('')}</dl></details>` : ''}`).join('')}</div>` : ''}
      ${Array.isArray(p.angaben) ? (p.angaben.length ? `<div class="pruef-angaben" data-angaben><p><b>Was sonst in der Datei steht</b></p><p class="hinweis">Angaben, keine Gefahr: in Formularen und Fotos ist das normal. Sie stehen hier, damit Sie wissen, was die Datei über sich mitträgt, bevor Sie sie weitergeben.</p><ul>${p.angaben.map(f => `<li data-kennung="${h(f.kennung)}"><b>${h(WFP.Eingang.ANGABE_NAME[f.kennung] || f.kennung)}</b><br><span data-kein-ue>${h(f.satz)}</span></li>`).join('')}</ul></div>` : '<p class="hinweis" data-angaben="0">Weitere Angaben (Metadaten, frühere Speicherstände) wurden in der Datei nicht gefunden.</p>') : '<p class="hinweis" data-angaben-alt>Diese Prüfung stammt aus einer älteren Fassung der App und hat die weiteren Angaben (Metadaten, frühere Speicherstände) nicht aufgehoben. Wer sie sehen will, liest die Datei noch einmal ein.</p>'}
      ${kiEntferntHtml(d)}
      ${p.hinweise && p.hinweise.length ? `<details class="pruef-grenzen"><summary>Was geprüft wurde</summary><ul>${p.hinweise.map(x => '<li data-kein-ue>' + h(x) + '</li>').join('')}</ul></details>` : ''}
      <p class="hinweis">Geprüft <span data-kein-ue>${h(zeit)}</span> auf diesem Gerät, ohne Netz. Die Sätze der Prüfung stehen auf Deutsch.</p>
      <div class="zeile"><button class="knopf" data-bericht-laden>⬇ Prüfbericht als Textdatei</button>${p.markiert ? '<button class="knopf" data-markiert-laden>⬇ Markierte Kopie speichern</button>' : ''}${pruefungAlt(d) || pruefungUeberholt(d) ? '<button class="knopf" data-neu-pruefen>↻ Neu prüfen</button>' : ''}<button class="knopf rot" data-x>OK</button></div>`,
      (dl, zu) => {
        dl.querySelector('[data-x]').onclick = zu;
        const np = dl.querySelector('[data-neu-pruefen]'); if (np) np.onclick = () => { zu(); pruefungNachholen([id]); };
        dl.querySelector('[data-bericht-laden]').onclick = () => laden(dateiName(d.name).replace(/\.[a-z0-9]{2,5}$/i, '') + '-Pruefbericht.txt', new Blob(['\ufeff' + pruefBerichtText(d, kopf, zeit, tun)], { type: 'text/plain;charset=utf-8' }), 'text/plain');
        const ml = dl.querySelector('[data-markiert-laden]');
        if (ml) ml.onclick = () => fetch(p.markiert).then(r => r.blob()).then(b => laden(dateiName(d.name) + '-markiert.jpg', b, 'image/jpeg'));
      });
  }

  /* ---------- Arbeitsstand: Datei zum Weiterarbeiten ----------
     Der Browserspeicher gehört zu genau EINEM Browser (DeX-Chrome und
     Tablet-Chrome sind zwei) und ist weg, wenn Browserdaten gelöscht werden.
     Die Arbeitsstand-Datei trägt PDF + Felder + Einträge und lässt sich überall
     wieder einlesen. */
  const STAND_FORMAT = 'workfloh-pdf-arbeitsstand';
  function zuB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  function ausB64(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function standDatei(doc, bytes) {
    const inhalt = JSON.stringify({ format: STAND_FORMAT, version: 1, gesichert: jetzt(), doc, pdf: zuB64(bytes) });
    return ausgabeDatei(inhalt, dateiName(doc.name) + '.workfloh.json', 'application/json', [doc.id]);
  }
  // Name und Grund getrennt: der Grund ist ein eigener Satz und lässt sich übersetzen
  const fehlerZeile = (name, satz) => `<li>${nm(name)}: <p class="hinweis">${h(satz)}</p></li>`;
  /* Jede Angabe eines Arbeitsstands kann die falsche Form haben (assets/stand.js). Vor dem Speichern in Form bringen; taugen die Seitenangaben nicht, kommen sie
     aus der PDF. Zuletzt probeweise zeichnen: was die Karte nicht kann, kommt nicht in die Bibliothek. Dasselbe tut „Reparieren“ für Älteres. */
  const _beiseite = new WeakSet(), BEISEITE = 'Angaben zu Briefkopf, Terminen oder Übersetzung hatten eine unbekannte Form. Sie sind nicht zu sehen, bleiben aber am Dokument gespeichert.';
  async function standOrdnen(roh, bytes) {
    const { d, seitenNeu, bildNeu, beiseite } = WFP.Stand.ordnen(roh, { typen: Object.keys(TYPEN), uid, jetzt }); if (beiseite.length) _beiseite.add(d);
    if (seitenNeu || bildNeu) {
      try {
        const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
        try { if (seitenNeu) { const alt = d.pages; d.pages = (await seitenInfo(pdf)).map((p, i) => alt[i] && alt[i].text ? Object.assign(p, { text: alt[i].text }) : p);
          const uebrig = alt.slice(d.pages.length).map(p => p.text).filter(Boolean); if (uebrig.length && d.pages.length) { const l = d.pages[d.pages.length - 1]; l.text = [l.text, ...uebrig].filter(Boolean).join('\n'); } }
          if (bildNeu) d.thumb = await vorschaubild(pdf); } finally { try { pdf.destroy(); } catch (_) {} }
      } catch (e) { if (!d.pages.length || !d.pages.every(p => p.w > 0 && p.h > 0)) throw new Error('Die Datei ist beschädigt und lässt sich nicht einlesen.'); }
    }
    try { karte(d); if (WFP.Stand.schaden(d)) throw new Error(); } catch (_) { throw new Error('Die Datei ist beschädigt und lässt sich nicht einlesen.'); }
    return d;
  }
  async function staendeEinlesen(dateien, opt = {}) {
    const neu = [], fehler = [];
    for (const f of dateien) {
      try {
        const j = JSON.parse(await f.text());
        if (!j || j.format !== STAND_FORMAT || !j.doc || !j.pdf || (j.doc.fields != null && !Array.isArray(j.doc.fields))) throw new Error('keine Workfloh-PDF-Arbeitsdatei');
        const bytes = ausB64(j.pdf); WFP.dateiPasst(bytes); const d = await standOrdnen(j.doc, bytes);
        const vorhanden = await DB.get('docs', d.id);
        let hinweis = '';
        if (vorhanden && String(vorhanden.updatedAt || '') > String(d.updatedAt || '')) {
          d.id = uid(); d.name = d.name + ' (Arbeitsstand ' + new Date(j.gesichert || d.updatedAt).toLocaleDateString('de-DE') + ')';
          hinweis = ' · im Browser lag ein neuerer Stand, deshalb als Kopie';
        } else if (vorhanden) hinweis = ' · Stand im Browser ersetzt';
        if (d.folderId && !S.ordner.some(o => o.id === d.folderId)) d.folderId = null;
        d.vonAussen = true;                                 // auch eine „Übersetzung“ oder ein „Teil“ wird dann geprüft
        delete d.pruefung; delete d.pruefGefragt;           // ein Befund aus einer fremden Datei wird nicht geglaubt — geprüft wird auf Knopfdruck
        if (typeof opt.vorSpeichern === 'function') await opt.vorSpeichern(d, { bytes, original: null });
        ersetztZaehlen(d.id); await DB.putFile(d.id, bytes); ersetztZaehlen(d.id);
        await WFP.dbSchreiben(DB, 'docs', d);
        // Ersetzt der Stand ein Dokument, dessen Foto noch auf die Prüfung wartet: das Foto gehört nicht zu dieser PDF, sonst würde es statt ihrer geprüft
        const altesFoto = await DB.get('files', d.id + ORIGINAL); if (altesFoto && window.WFP.Eingang && WFP.Eingang.fotoArt(await alsU8(altesFoto.bytes))) await DB.del('files', d.id + ORIGINAL);
        neu.push({ d, hinweis });
      } catch (e) { fehler.push(fehlerZeile(f.name, WFP.fehlerSatz(e))); }
    }
    await ladeBibliothek(); for (const n of neu) ersetztZaehlen(n.d.id);   // eine Prüfung, die dazwischen begann, las noch die alten Einträge
    if (fehler.length) dialog(`<h2>Arbeitsstand nicht eingelesen</h2><ul>${fehler.join('')}</ul><div class="zeile"><button class="knopf rot" data-x>OK</button></div>`, (d, zu) => d.querySelector('[data-x]').onclick = zu);
    if (neu.some(n => _beiseite.has(n.d))) dialog(`<h2>Eingelesen, mit einem Hinweis</h2><ul>${neu.filter(n => _beiseite.has(n.d)).map(n => fehlerZeile(n.d.name, BEISEITE)).join('')}</ul><div class="zeile"><button class="knopf rot" data-x>OK</button></div>`, (d, zu) => d.querySelector('[data-x]').onclick = zu);
    if (neu.length === 1) { toast('📂 Arbeitsstand „' + neu[0].d.name + '“ eingelesen' + neu[0].hinweis); if (!opt.still) await oeffneDok(neu[0].d.id); }
    else if (neu.length) toast('📂 ' + neu.length + ' Arbeitsstände eingelesen');
    return neu.map(item => item.d);
  }
  async function speichernDialog() {
    await speichernJetzt();
    const zeit = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    let dauerhaft = null; try { dauerhaft = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch (_) {}
    dialog(`<h2>💾 Gespeichert</h2>
      <p>✓ <b>In diesem Browser gespeichert (${zeit} Uhr).</b> Du findest das Dokument in der Bibliothek und kannst jederzeit weitermachen.</p>
      <p class="hinweis">Der Browserspeicher gilt nur für <b>diesen</b> Browser${dauerhaft === true ? ' (vom Browser als dauerhaft bestätigt)' : ''}. Ein anderer Browser (z.&nbsp;B. DeX und Tablet) sieht ihn nicht, und „Browserdaten löschen" löscht ihn mit.</p>
      <p><b>Sicher weiterarbeiten:</b> Arbeitsstand als Datei aufs Gerät legen. Sie enthält das PDF, alle Felder und Einträge. Später über „📄 PDF oder Bild" wieder einlesen — auch in einem anderen Browser.</p>
      ${S.doc.pdfRest ? '<p class="hinweis" data-rest-hinweis>⚠️ Dieses PDF ließ sich nicht aufräumen: Gelöschte Seiten oder Einträge stecken wahrscheinlich noch darin. Bitte diese Datei nicht weitergeben.</p>' : ''}
      <details class="hinweis" data-stand-info><summary>ⓘ Nicht zum Weitergeben</summary><p>Der Arbeitsstand enthält auch gelöschte Teile des PDFs. Er ist zum Weiterarbeiten da. Zum Weitergeben nimm „PDF ausgeben“.</p></details>
      <div class="zeile"><button class="knopf" data-x>Schließen</button><button class="knopf rot" data-dl>⬇ Arbeitsstand als Datei sichern</button></div>`,
      (d, zu) => {
        d.querySelector('[data-x]').onclick = zu;
        const b = d.querySelector('[data-dl]');
        b.onclick = () => { const f = standDatei(S.doc, S.bytes); laden(f.name, f, 'application/json'); toast('⬇ ' + f.name + ' gespeichert'); zu(); };
        if (navigator.canShare) { try { const f = standDatei(S.doc, S.bytes); if (navigator.canShare({ files: [f] })) { b.insertAdjacentHTML('beforebegin', '<button class="knopf" data-teilen>📤 Teilen …</button>'); d.querySelector('[data-teilen]').onclick = () => navigator.share({ files: [f], title: S.doc.name }).catch(() => {}); } } catch (_) {} }
      });
  }
  const importDateien = (dateien, ordnerName, opt) => mitRuhe(() => importLauf(dateien, ordnerName, opt));
  async function importLauf(dateien, ordnerName, opt) {
    opt = opt || {};
    const staende = Array.from(dateien || []).filter(istStand);
    const staendeNeu = staende.length ? await staendeEinlesen(staende, opt) : [];
    if (staende.length) { dateien = Array.from(dateien).filter(f => !istStand(f)); if (!dateien.length) return staendeNeu; }
    const liste = Array.from(dateien || []).filter(f => istPdf(f) || istBild(f)).sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, 'de', { numeric: true }));
    const uebrig = (dateien ? dateien.length : 0) - liste.length;
    if (!liste.length) { toast('Keine PDF- oder Bilddatei gefunden.'); return staendeNeu; }
    if (!_persistGefragt) { _persistGefragt = true; DB.persist(); }
    let folderId = (S.ordner.some(o => o.id === S.aktOrdner)) ? S.aktOrdner : null;
    if (ordnerName) {
      let o = S.ordner.find(x => x.name === ordnerName);
      if (!o) { o = { id: uid(), name: ordnerName, createdAt: jetzt() }; if (opt.bereich) o.bereich = opt.bereich; await DB.put('folders', o); }
      folderId = o.id;
    }
    const fb = liste.length > 1 ? fortschritt('Dokumente einlesen') : null;
    const neu = [...staendeNeu], fehler = [];
    for (let i = 0; i < liste.length; i++) {
      const f = liste[i]; if (fb) fb.setze(i / liste.length, f.name);
      try {
        let bytes, quelle = 'pdf', original = null; WFP.dateiPasst(f.size);   // vor dem Lesen, das kostet sonst mehrfach so viel Speicher
        if (istPdf(f)) bytes = new Uint8Array(await f.arrayBuffer());
        else { original = { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }; const b = await bildNormalisieren(f); bytes = await EX.bilderZuPdf([b]); quelle = 'foto'; }
        neu.push(await neuesDok(f.name.replace(/\.[^.]+$/, ''), bytes, quelle, folderId, original, opt.pruefen, opt.vorSpeichern));
      } catch (e) {
        console.error(e);
        fehler.push(fehlerZeile(f.name, /password/i.test(e && e.name + e.message) ? 'passwortgeschützt' : WFP.fehlerSatz(e)));
      }
    }
    if (fb) fb.zu();
    if (folderId) S.aktOrdner = folderId;
    await ladeBibliothek(); hops();
    if (fehler.length) dialog(`<h2>Nicht alles ließ sich einlesen</h2><ul>${fehler.join('')}</ul><div class="zeile"><button class="knopf rot" data-x>OK</button></div>`, (d, zu) => d.querySelector('[data-x]').onclick = zu);
    const msg = neu.length + ' Dokument' + (neu.length === 1 ? '' : 'e') + ' eingelesen' + (uebrig > 0 ? ' · ' + uebrig + ' andere Dateien übersprungen' : '');
    if (opt.still) { toast(msg); return neu; }
    if (neu.length > 1) toast(msg, { text: '🤖 Felder erkennen', tun: () => erkennenDialog(neu.map(d => d.id)) });
    else if (neu.length === 1) { toast(msg); await oeffneDok(neu[0].id); }   // eingelesen heißt offen: bis dahin zeigt S.doc noch das bisherige Dokument
    return neu;
  }

  /* ---------- Scannen: Foto → PDF (assets/scanner.js, Klaus 2026-09-26) ----------
     Ersetzt die frühere Aufnahme-Liste: jedes Foto bekommt Zuschnitt mit Ecken zum
     Nachziehen, Filter, Drehen, Texterkennung und änderbaren Text. Drei Wege führen
     hinein: „📷 Scannen" in der Bibliothek, „Brief fotografieren" beim Übersetzen und
     „Seite fotografieren" beim Anhängen. */
  function scanStarten(ziel, start) {
    const titel = ziel === 'uebersetzung' ? 'Brief fotografieren' : ziel === 'anhang' ? 'Seiten fotografieren und anhängen' : 'Scannen';
    const fuer = ziel === 'anhang' && S.doc ? S.doc.id : null;   // an DIESES Dokument wird angehängt, auch wenn inzwischen ein anderes offen ist
    const fertigText = ziel === 'uebersetzung' ? 'Weiter zum Übersetzen' : ziel === 'anhang' ? 'Seiten anhängen' : 'PDF erstellen';
    /* Aus der Bibliothek gescannt: jedes fertige PDF landet hier, auch beim Herunterladen und
       Teilen (Klaus 2026-09-27). Wer danach noch einmal ablegt, ersetzt DASSELBE Dokument. */
    const ablegen = async (bytes, info) => {
      const alt = info.id ? await DB.get('docs', info.id) : null;
      if (alt) { await dokErsetzen(alt, info.name, bytes); await ladeBibliothek(); return alt.id; }
      const folderId = S.ordner.some(o => o.id === S.aktOrdner) ? S.aktOrdner : null;
      const doc = await neuesDok(info.name, bytes, 'foto', folderId);
      await ladeBibliothek(); return doc.id;
    };
    // Gescanntes darf nie verloren gehen: lässt es sich nicht mehr anhängen, wird es ein eigenes Dokument im Ordner von „fuer“
    const eigenes = (bytes, info) => async grund => {
      const a = await DB.get('docs', fuer), ordner = a && S.ordner.some(o => o.id === a.folderId) ? a.folderId : null;
      await neuesDok(info.name || 'Scan', bytes, 'foto', ordner); await ladeBibliothek();
      toast(grund === 'fehler' ? '⚠️ Das Anhängen ging nicht. Der Scan liegt als eigenes Dokument in der Bibliothek.'
        : grund === 'zu' ? 'Das Dokument ist nicht mehr offen. Der Scan liegt als eigenes Dokument in der Bibliothek.'
        : 'Es ist inzwischen ein anderes Dokument offen. Der Scan liegt als eigenes Dokument in der Bibliothek.');
    };
    return WFP.Scanner.oeffnen({ titel, fertigText, start, toast, dialog, frage, fortschritt, laden,
      ablegen: ziel === 'uebersetzung' || ziel === 'anhang' ? null : ablegen,
      fertig: async (bytes, info) => {
        if (ziel === 'uebersetzung') { await ueFotoAblegen(bytes); return; }
        if (ziel === 'anhang' && S.doc) { await seitenAnhaengen([bytes], fuer, eigenes(bytes, info)); return; }
        const id = await ablegen(bytes, info);
        hops(); oeffneDok(id);
      } });
  }

  /* ---------- Editor ---------- */
  // Öffnen ist asynchron (PDF laden): wer inzwischen zurück tippt oder ein anderes
  // Dokument öffnet, darf nicht von einem verspäteten Öffnen überholt werden.
  let _oeffnenNr = 0, _laedt = null, _danach = null;   // _laedt: dieses Dokument wird gerade geladen und ist noch nicht zu sehen
  async function oeffneDok(id, fund, opt) {
    /* Der letzte Aufruf gewinnt. Ausnahme { auffrischen: true }: das offene Dokument A soll nur seinen neuen Stand zeigen (Texterkennung, Seiten
       geordnet). Lädt gerade B, darf das B nicht abbrechen; gespeichert ist der Stand von A schon. Nur wenn sich B nicht öffnen lässt, wird A
       danach neu gezeichnet. Ohne die Angabe lässt sich ein Auffrischen nicht von einem gewollten Öffnen unterscheiden. */
    if (opt && opt.auffrischen && _laedt && _laedt !== id) { if (S.doc && S.doc.id === id) _danach = id; return; }
    const nr = ++_oeffnenNr; _laedt = id;
    try { return await oeffneLauf(nr, id, fund); }
    finally { if (nr === _oeffnenNr && _laedt) { const a = _danach; _laedt = _danach = null; if (a && S.doc && S.doc.id === a) await oeffneDok(a); } }
  }
  /* Hat jemand die Datei neu geschrieben, während das PDF gelesen wurde (unsichtbare Textschicht, Strich)? S.bytes trüge sonst weiter die alte
     Fassung, und die nächste Änderung am PDF schriebe sie zurück. Nachgesehen wird erst NACH dem Umschalten: wer ab da schreibt, sieht S.doc
     und setzt S.bytes selbst — dazwischen bleibt keine Lücke. */
  async function dateiNachsehen(id, b) {
    let x = null; try { x = await DB.getFile(id); } catch (_) {}
    if (!x || !S.doc || S.doc.id !== id || S.bytes !== b || _laedt) return;
    let gleich = x.length === b.length; for (let i = 0; gleich && i < b.length; i++) if (x[i] !== b[i]) gleich = false;
    if (!gleich) await oeffneDok(id);
  }
  async function oeffneLauf(nr, id, fund) {
    S.funde = []; S.fundIdx = -1;
    // Aus der Bibliothek-Suche geöffnet: dieselben Wörter stehen im Suchfeld des Dokuments
    $('edSuche').value = fund ? String(S.suche || '') : ''; zeichneSuchZahl();
    await gespeichertSein();                      // was eben getippt wurde, gehört noch zum bisherigen Dokument
    if (_anhangSchreibt) await _anhangSchreibt;   // nie zwischen Datei und Seitenzahl eines Anhangs lesen
    let d = await DB.get('docs', id); const b = await DB.getFile(id);
    if (nr !== _oeffnenNr) return;
    if (!d || !b) { toast('⚠️ Dokument nicht gefunden'); return; }
    let pdf;
    try { pdf = await pdfjsLib.getDocument({ data: b.slice(0) }).promise; }
    catch (e) { if (nr === _oeffnenNr) toast('⚠️ PDF lässt sich nicht öffnen: ' + (e.message || e)); return; }
    /* Bis hierher ist das bisherige Dokument offen und beschreibbar: was währenddessen getippt wurde, landet bei ihm (1.2.8). Vorher
       wechselte S.doc schon vor dem Lesen des PDFs, und die Zeichen aus dieser Zeit gingen verloren. Vor dem Umschalten wird gespeichert und
       der Datensatz noch einmal gelesen — ab dann in einem Zug, ohne await. Getippt wird auch währenddessen: was nach dem Abdruck dazukam,
       trägt nachtragen ein. NICHT warten, bis niemand mehr tippt: bei langsamer Ablage ginge das Dokument sonst nie auf. */
    const info = d.pages && d.pages.length ? null : (await ganzesDok(d, b)).pages; ohneLuecken(d, info);
    const seiten = d.pages.length, vor = S.doc && S.doc.id === id ? S.doc : null, stand = vor && abdruck(vor);
    await gespeichertSein(); d = await DB.get('docs', id); if (d) ohneLuecken(d, info);
    if (nr !== _oeffnenNr || !d) { try { pdf.destroy(); } catch (_) {} return; }
    if (d.pages.length !== seiten) { try { pdf.destroy(); } catch (_) {} return oeffneDok(id, fund); }   // inzwischen Seiten angehängt: die Datei ist eine andere
    const tipp = S.doc && S.doc.id === id ? tippStelle() : null, modus = S.modus, sel = S.sel, offen = _st;
    if (offen && !vor) speichernJetzt();                        // ein anderes Dokument war offen: sein letzter Stand gehört zu ihm
    const dazu = vor && S.doc === vor && nachtragen(d, vor, stand);
    if (S.pdf) { try { S.pdf.destroy(); } catch (_) {} }
    S.doc = d; S.bytes = b; S.sel = null; S.platzieren = null; S.zoom = 1; _laedt = _danach = null;
    S.modus = d.fields.length && !offeneVorschlaege(d) ? 'ausfuellen' : 'bearbeiten';
    if (tipp) { S.modus = modus; S.sel = sel; }   // dasselbe Dokument, und es wird gerade getippt: das Feld muss es weiter geben
    if (dazu || (offen && vor)) speichern();
    S.pdf = pdf;
    $('sc-bib').classList.remove('on'); $('sc-ed').classList.add('on');
    if (!tipp || tipp.wo !== 'edName') $('edName').value = d.name;
    edPruefungZeigen(); $('kopfSub').setAttribute('data-kein-ue', ''); $('kopfSub').textContent = d.name;
    history[location.hash === '#dok' ? 'replaceState' : 'pushState']({ ed: 1 }, '', '#dok');   // schon im Editor: kein zweiter Eintrag, sonst braucht „Zurück“ zwei Tipps
    zeichneSeiten(true); zeichneModus(); tippZurueck(tipp);
    dateiNachsehen(id, b).catch(e => console.warn('Datei nachsehen', e));
    scanTextPruefen(d, b).catch(e => { console.warn('Texterkennung', e); OCR_LAUF.id = null; ocrHinweis(); });   // gescannte Seiten: Text im Hintergrund erkennen
    autoPruefen(d);   // Prüfung auf versteckte Anweisungen: bis 60 Seiten von selbst, danach (Klaus 2026-12-10)
    if (window.WFP && WFP.Bild) WFP.Bild.editor(d);
    if (BKA()) BKA().editor(d);
    if (fund && fund.bedeutung) {
      // Nach Bedeutung gefunden: kein Wort zum Suchen — markiert wird der Abschnitt, der am nächsten lag
      S.funde = fundMarken(fund); S.fundIdx = S.funde.length ? 0 : -1; funde_neu_zeichnen(); zeichneSuchZahl();
      if (S.funde.length) { springeZuFund(0); toast('🧠 Der ähnlichste Abschnitt ist markiert — antippen blendet ihn aus'); }
    } else if (fund) {
      await imDokSuchen(S.suche, true);
      if (S.funde.length) toast('🔎 ' + S.funde.length + ' Fundstellen markiert — antippen blendet sie aus');
    }
  }
  /* Im Dokument suchen: dieselbe Rechnung wie die Bibliothek (assets/suche.js), nur für dieses
     Dokument. Fehlt der Seitentext noch, wird er jetzt aus dem offenen PDF erfasst. */
  async function imDokSuchen(q, stumm) {
    const d = S.doc; if (!d) return;
    const toks = SU.anfrage(q);
    if (toks.length && !TEXTE.has(d.id)) {
      // erst den gemerkten Text (darin steckt auch erkannter Text gescannter Seiten), sonst die Textebene des offenen PDFs
      let rec = null; try { rec = await DB.get('texte', d.id); } catch (_) {}
      if (rec && Array.isArray(rec.seiten)) TEXTE.set(d.id, SU.vorbereiten(rec.seiten));
      else if (S.pdf) await textAblegen(d.id, await seitenText(S.pdf));
    }
    if (S.doc !== d) return;
    const ordn = S.ordner.find(x => x.id === d.folderId);
    const r = toks.length ? SU.sucheDok(Object.assign({}, d, { ordner: ordn ? ordn.name : '' }), TEXTE.get(d.id) || null, toks) : null;
    S.funde = fundMarken(r).sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
    S.fundIdx = S.funde.length ? 0 : -1;
    funde_neu_zeichnen(); zeichneSuchZahl();
    if (S.funde.length) springeZuFund(0);
    else if (toks.length && !stumm) toast(OCR_LAUF.id === d.id ? '🔎 Text wird noch erkannt – die Suche läuft danach von selbst' : '🔎 Kein Treffer in diesem Dokument');
  }
  /* Texterkennung für gescannte PDFs (Klaus' Gerätetest 2026-12-10: Epson-Scan, „kein Treffer“ für ein Wort, das groß auf
     Seite 1 steht). Ein PDF ohne Textebene trug bisher nichts zur Suche bei (benannte Grenze seit 2026-09-26, „Stufe 4“).
     Jetzt: beim Öffnen werden Seiten ohne Textebene im Hintergrund gelesen – Tesseract, davor der Lesekern (Seiten putzen,
     PSM 3; „Genau“ = PaddleOCR, assets/lesekern-anschluss.js). Wortweise mit Lage in Prozent der angezeigten Seite, wie die
     Textebene; jede fertige Seite wird sofort gemerkt (Fach „texte“, ocr.erkannt) – beim nächsten Öffnen läuft nichts neu,
     nach einer Unterbrechung nur der Rest. Die Seite selbst bleibt unverändert. */
  const OCR_LAUF = { id: null, seite: 0, n: 0 };
  /* Prüfung beim Öffnen (Klaus 2026-12-10, über die Hauptsitzung: „Ja“ – ersetzt für diesen Fall „Prüfen erst auf Knopfdruck“
     vom 2026-10-14): bis AUTO_PRUEF_MAX Seiten läuft die Prüfung auf versteckte Anweisungen beim Öffnen von selbst, im
     Hintergrund, NACH der Texterkennung (dieselbe Kette, nie gleichzeitig). Größere Dokumente fragen EINMAL („Großes Dokument –
     jetzt prüfen?“, d.pruefGefragt). Das Ergebnis steht am Dokument (d.pruefung) — beim nächsten Öffnen läuft nichts neu.
     Bei Scans liest der Prüfkern die Seiten selbst noch einmal, UNGEPUTZT (bis 60 Seiten alle, auf „Ja“ alle; pruefOpt):
     „Seiten putzen“ kann blasse Schrift wegwischen, genau dort stecken versteckte Anweisungen. Der Prüfkern bleibt byte-gleich
     und nimmt keinen fertigen Text an. */
  const AUTO_PRUEF_MAX = 60;
  async function autoPruefen(d) {
    if (!window.WFP || !WFP.Eingang || ALLE.an) return;
    const akt = () => S.docs.find(x => x.id === d.id) || d;
    const n = (d.pages || []).length;
    /* Befund nach älteren Regeln: bis 60 Seiten still im Hintergrund erneuern, je Sitzung höchstens ein Versuch. Bis dahin gilt der alte.
       Größere Dokumente nicht von selbst: im Prüfbericht steht „Neu prüfen“. */
    if (pruefungAlt(akt()) && !PRUEF.erneuert.has(d.id) && n <= AUTO_PRUEF_MAX) {
      PRUEF.erneuert.add(d.id);
      _ocrKette = _ocrKette.then(async () => { if (pruefungAlt(akt())) { await pruefungNachholen([d.id]); await PRUEF.kette; } }).catch(() => {});
      return;
    }
    if (!pruefbar(akt())) return;
    if (n <= AUTO_PRUEF_MAX) { _ocrKette = _ocrKette.then(async () => { if (pruefbar(akt())) { await pruefungNachholen([d.id]); await PRUEF.kette; } }).catch(() => {}); return; }
    // Einmal gefragt, für immer – außer der Befund galt gar nicht der PDF: dann je Sitzung noch einmal
    if (d.pruefGefragt && (!pruefungUeberholt(akt()) || PRUEF.erneuert.has(d.id))) return;
    PRUEF.erneuert.add(d.id);
    d.pruefGefragt = jetzt(); try { await WFP.dbAendern(DB, 'docs', d.id, x => { x.pruefGefragt = d.pruefGefragt; }); } catch (_) {}
    if (S.doc && S.doc.id === d.id) S.doc.pruefGefragt = d.pruefGefragt;
    const e = S.docs.find(x => x.id === d.id); if (e) e.pruefGefragt = d.pruefGefragt;
    const ja = await frage('Großes Dokument – jetzt prüfen?', `<p data-pruef-frage>„${nm(d.name)}“ hat ${n} Seiten. Die Prüfung auf versteckte Anweisungen läuft im Hintergrund; du kannst weiterarbeiten und sie jederzeit abbrechen. „Später“: der Knopf „jetzt prüfen“ bleibt am Dokument.</p>`, 'Ja', 'Später');
    if (ja) _ocrKette = _ocrKette.then(async () => { if (pruefbar(akt())) { await pruefungNachholen([d.id]); await PRUEF.kette; } }).catch(() => {});
  }
  const OCR_LEER = 20;   // weniger Zeichen in der Textebene = gescannte Seite
  function ocrHinweis() {
    const el = $('edOcr'); if (!el) return;
    const an = !!(S.doc && OCR_LAUF.id === S.doc.id);
    el.hidden = !an; el.textContent = an ? 'Text wird erkannt … Seite ' + OCR_LAUF.seite + ' von ' + OCR_LAUF.n : '';
    zeichneSuchZahl();
  }
  async function ocrWorkerHolen() {
    if (!window.Tesseract) await new Promise((ok, nein) => { const sc = document.createElement('script'); sc.src = 'vendor/tesseract/tesseract.min.js'; sc.onload = ok; sc.onerror = () => nein(new Error('Texterkennung (Tesseract) lädt nicht')); document.head.appendChild(sc); });
    const abs = u => new URL(u, location.href).href;
    return window.Tesseract.createWorker('deu', 1, { workerPath: abs('vendor/tesseract/worker.min.js'), corePath: abs('vendor/tesseract/'), langPath: abs('vendor/tesseract/lang'), gzip: false, cacheMethod: 'none' });
  }
  let _ocrKette = Promise.resolve();
  function scanTextPruefen(d, bytes) {
    // eins nach dem anderen: zwei Texterkennungen zugleich bringen ein Tablet ins Schwitzen
    const lauf = _ocrKette.then(() => scanTextLesen(d, bytes));
    _ocrKette = lauf.catch(() => {});
    return lauf;
  }
  async function scanTextLesen(d, bytes) {
    let rec = null; try { rec = await DB.get('texte', d.id); } catch (_) {}
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
    let w = null;
    try {
      const seiten = rec && Array.isArray(rec.seiten) && rec.seiten.length === pdf.numPages ? rec.seiten.slice() : await seitenText(pdf);
      const erkannt = new Set((rec && rec.ocr && rec.ocr.erkannt) || []);
      const zeichen = it => (it || []).reduce((n, a) => n + String(a[0] || '').trim().length, 0);
      const offen = seiten.map((it, i) => zeichen(it) < OCR_LEER && !erkannt.has(i) ? i : -1).filter(i => i >= 0);
      if (!offen.length) { if (!rec) await textAblegen(d.id, seiten); return; }
      OCR_LAUF.id = d.id; OCR_LAUF.n = pdf.numPages; OCR_LAUF.seite = offen[0] + 1; ocrHinweis();
      w = await ocrWorkerHolen();
      for (const i of offen) {
        OCR_LAUF.seite = i + 1; ocrHinweis();
        const p = await pdf.getPage(i + 1); const v1 = p.getViewport({ scale: 1 });
        const vp = p.getViewport({ scale: Math.min(1800 / v1.width, 2600 / v1.height) });
        const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        await p.render({ canvasContext: x, viewport: vp }).promise;
        // echte Auflösung mitgeben (sonst schätzt Tesseract sie); Tesseracts Diagnose-Ausgaben („Estimating resolution …“,
        // „Detected N diacritics“) gehen nicht in die Konsole – sie sind Auskunft, kein Fehler
        await w.setParameters({ user_defined_dpi: String(Math.round(72 * vp.scale)), debug_file: '/dev/null' });
        const r = await w.recognize(c, {}, { blocks: true, text: false });
        const items = [];
        for (const bl of r.data.blocks || []) for (const pa of bl.paragraphs || []) for (const li of pa.lines || []) for (const wo of li.words || []) {
          const t = String(wo.text || '').trim(); if (!t || (wo.confidence != null && wo.confidence < 30) || !/[\p{L}\p{N}]/u.test(t)) continue;
          const b = wo.bbox; items.push([t, r2(b.x0 / c.width * 100), r2(b.y0 / c.height * 100), r2((b.x1 - b.x0) / c.width * 100), r2((b.y1 - b.y0) / c.height * 100)]);
          // schiefe Seite: der Kasten ist zu hoch — sechstes Feld = die vier Ecken der Schrift (Lesekern Fassung 3), wie in der Pro-App
          if (wo.schrift && Math.abs(wo.schrift.winkel) >= 0.05) items[items.length - 1].push(wo.schrift.ecken.flatMap(e => [r2(e[0] / c.width * 100), r2(e[1] / c.height * 100)]));
        }
        c.width = c.height = 0; try { p.cleanup(); } catch (_) {}
        seiten[i] = items; erkannt.add(i);
        await textAblegen(d.id, seiten, { ocr: { erkannt: [...erkannt], am: jetzt() } });
        window.__wfpdfScanText = { id: d.id, gelesen: ((window.__wfpdfScanText && window.__wfpdfScanText.id === d.id && window.__wfpdfScanText.gelesen) || 0) + 1 };
        // Briefkopf (Datum, Absender) kam eben aus dem erkannten Text: auch am offenen Dokument nachtragen
        if (S.doc && S.doc.id === d.id) { const dd = await DB.get('docs', d.id).catch(() => null); if (dd && dd.briefkopf && !S.doc.briefkopf) { S.doc.briefkopf = dd.briefkopf; if (BKA()) BKA().editor(S.doc); } }
        if (S.doc && S.doc.id === d.id && SU.anfrage($('edSuche').value).length) await imDokSuchen($('edSuche').value, true);
      }
    } finally {
      if (w) { try { await w.terminate(); } catch (_) {} }
      try { pdf.destroy(); } catch (_) {}
      if (OCR_LAUF.id === d.id) { OCR_LAUF.id = null; ocrHinweis(); if (S.doc && S.doc.id === d.id && SU.anfrage($('edSuche').value).length) await imDokSuchen($('edSuche').value, true); }
    }
  }
  function funde_neu_zeichnen() {
    document.querySelectorAll('#seiten .fund').forEach(e => e.remove());
    document.querySelectorAll('#seiten .seite').forEach(el => { const lage = el.querySelector('.lage'); if (lage) zeichneFunde(+el.dataset.i, lage); });
  }
  function zeichneSuchZahl() {
    const z = $('edSuchZahl'); if (!z) return;
    const q = SU.anfrage($('edSuche').value);
    z.textContent = !q.length ? '' : S.funde.length ? (Math.max(0, S.fundIdx) + 1) + ' / ' + S.funde.length : S.doc && OCR_LAUF.id === S.doc.id ? 'Text wird noch erkannt' : 'kein Treffer';
  }
  function springeZuFund(i) {
    if (!S.funde.length) return;
    S.fundIdx = (i + S.funde.length) % S.funde.length;
    const m = S.funde[S.fundIdx];
    document.querySelectorAll('#seiten .fund.akt').forEach(e => e.classList.remove('akt'));
    const el = document.querySelector(`#seiten .fund[data-fund="${m.id}"]`) || document.querySelector(`.seite[data-i="${m.page}"]`);
    if (el) { el.classList.add('akt'); setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60); }
    zeichneSuchZahl();
  }
  // Aus den Funden der Suche die Markierungen für die Seiten (Feld und Seitentext; der Name hat keine Stelle)
  function fundMarken(fund) {
    const out = [];
    if (!fund) return out;
    for (const f of fund.funde) for (const b of f.boxen || []) if (f.page != null && b) out.push({ id: uid(), page: f.page, x: b.x, y: b.y, w: b.w, h: b.h, e: b.e, wort: f.wort, art: f.art });
    return out;
  }
  function zeichneFunde(i, lage) {
    for (const m of S.funde || []) {
      if (m.page !== i) continue;
      const el = document.createElement('div'); el.className = 'fund' + (S.funde[S.fundIdx] === m ? ' akt' : ''); el.dataset.fund = m.id; el.dataset.art = m.art;
      el.setAttribute('data-kein-ue', '');   // der Titel ist schon übersetzt (T) und trägt das Suchwort des Nutzers
      el.style.left = (m.x - 0.4) + '%'; el.style.top = (m.y - 0.3) + '%'; el.style.width = (m.w + 0.8) + '%'; el.style.height = (m.h + 0.6) + '%';
      const p = S.doc && S.doc.pages[i], g = m.e && SU.lageSchief(m.e, p ? p.h / p.w : 1.414);   // schiefe Zeile: die Markierung liegt auf der Schrift
      if (g) { el.style.left = (g.x - 0.4) + '%'; el.style.top = (g.y - 0.3) + '%'; el.style.width = (g.w + 0.8) + '%'; el.style.height = (g.h + 0.6) + '%'; el.style.transform = `rotate(${g.winkel}deg)`; }
      el.title = T('Gefunden wegen') + ' „' + m.wort + '" — ' + T('antippen blendet es aus');
      // Ein Tipp nimmt die Markierung weg — nur diese; das Feld darunter bleibt, wie es war
      const weg = e => { e.preventDefault(); e.stopPropagation(); S.funde = S.funde.filter(x => x.id !== m.id); el.remove(); S.fundIdx = Math.min(S.fundIdx, S.funde.length - 1); zeichneSuchZahl(); };
      el.addEventListener('pointerdown', e => e.stopPropagation());
      el.addEventListener('click', weg);
      lage.appendChild(el);
    }
  }
  async function schliesseEditor(ohneHistory) {
    _oeffnenNr++; _laedt = _danach = null;
    await speichernJetzt();
    $('sc-ed').classList.remove('on'); $('sc-bib').classList.add('on');
    $('kopfSub').removeAttribute('data-kein-ue'); $('kopfSub').textContent = 'Formulare einlesen · Felder setzen · übersetzen · PDF ausgeben';
    if (S.beob) { S.beob.disconnect(); S.beob = null; }
    blaetterFrei();
    S.doc = null; S.sel = null; S.funde = []; S.fundIdx = -1; $('edSuche').value = '';
    if (!ohneHistory && location.hash === '#dok') history.back();
    ladeBibliothek();
  }
  let _st = null, _sp = Promise.resolve();   // _sp: das zuletzt begonnene Speichern
  // Alles Geänderte liegt in der Datenbank, auch ein Speichern, das schon läuft (der Tresor der Pro-App verschlüsselt vor dem Schreiben)
  async function gespeichertSein() { if (_st) speichernJetzt(); await _sp; }
  /* Name und Felder eines Dokuments, um später zu sagen, was seitdem geändert wurde */
  const abdruck = d => ({ name: d.name, felder: new Map((d.fields || []).map(f => [f.id, JSON.stringify(f)])) });
  /* Was am offenen Dokument (von) seit dem Abdruck geändert wurde, in den eben gelesenen Datensatz (in d) eintragen. true = es gab etwas. */
  function nachtragen(d, von, stand) {
    let etwas = false; const da = new Set();
    if (von.name !== stand.name) { d.name = von.name; etwas = true; }
    for (const f of von.fields || []) { da.add(f.id); const s = JSON.stringify(f); if (stand.felder.get(f.id) === s) continue; etwas = true; const i = d.fields.findIndex(x => x.id === f.id); if (i >= 0) d.fields[i] = JSON.parse(s); else d.fields.push(JSON.parse(s)); }
    for (const id of stand.felder.keys()) if (!da.has(id)) { d.fields = d.fields.filter(x => x.id !== id); etwas = true; }
    return etwas;
  }
  function speichern() { if (!S.doc) return; S.doc.updatedAt = jetzt(); clearTimeout(_st); _st = setTimeout(speichernJetzt, 350); }
  /* Ein Speichern nach dem anderen (1.2.8): dauert das Schreiben Sekunden (Tresor), kam sonst ein früheres nach einem späteren an und legte
     den älteren Stand obenauf. Wartet für dasselbe Dokument schon eines, genügt das: es schreibt den Stand von dann.
     sofort: beim Verlassen der Seite nicht anstehen — die eigene Datenbank hält die Reihenfolge selbst ein, eine andere Ablage (ohne aendern) nicht.
     Schlägt ein Speichern fehl oder hängt es länger als WFP.speicherFrist, wird das gesagt und das nächste läuft trotzdem. Kommt ein hängendes doch noch an,
     nachdem Neueres geschrieben wurde, wird der heutige Stand noch einmal geschrieben: es darf nicht obenauf liegen bleiben. */
  let _ende = null, _wartet = null; const SCHREIBNR = new Map();   // je Dokument: das wievielte Schreiben zuletzt begonnen hat
  function speichernJetzt(sofort) { const lauf = speichernLauf(sofort); _sp = Promise.all([_sp, lauf]); return lauf; }
  function speichernLauf(sofort) { clearTimeout(_st); _st = null; return S.doc ? dokSchreiben(S.doc, sofort) : Promise.resolve(); }
  function dokSchreiben(d, sofort) {
    const nach = sofort === true && typeof DB.aendern === 'function' ? null : _ende; if (nach && _wartet && _wartet.d === d) return _wartet.lauf;
    const w = { d }, schreiben = async () => { if (_wartet === w) _wartet = null; const st = d.updatedAt;
      const tun = (async () => { w.nr = (SCHREIBNR.get(d.id) || 0) + 1; SCHREIBNR.set(d.id, w.nr); await WFP.dbSchreiben(DB, 'docs', d); notstandErledigt(d.id, st); })();
      try {
        if (await WFP.mitFrist(tun)) return;
        toast('⚠️ Das Speichern dauert ungewöhnlich lange. Bitte die App offen lassen.'); notstandSichern(d);
        tun.then(() => { if (w.nr !== SCHREIBNR.get(d.id)) return dokSchreiben(S.doc && S.doc.id === d.id ? S.doc : d); }).catch(e => console.warn('spätes Speichern', e));
      } catch (e) { toast('⚠️ Speichern fehlgeschlagen: ' + (e && e.message || e)); notstandSichern(d); }
    };
    if (nach) _wartet = w;
    const lauf = w.lauf = (nach ? nach.then(schreiben) : schreiben()).finally(() => { if (_ende === lauf) _ende = null; });
    return _ende = lauf;
  }
  /* Notstand (Klaus 2026-11-03: „ich fange schon an einzugeben"): IndexedDB schreibt asynchron — wird die Seite gleich nach der
     letzten Änderung neu geladen oder geschlossen, kann der letzte Schreibvorgang verloren gehen (die Probe fand das). Beim
     Verstecken und Verlassen der Seite liegt deshalb zusätzlich ein synchroner Schnappschuss der Felder in localStorage; beim
     nächsten Start wird er eingespielt, wenn er neuer ist als das gespeicherte Dokument, und danach gelöscht. */
  const NOTSTAND_KEY = 'wfpdf_notstand_v1';
  function notstandSichern(d) { try { localStorage.setItem(NOTSTAND_KEY, JSON.stringify({ id: d.id, updatedAt: d.updatedAt || '', name: d.name, fields: d.fields })); } catch (_) {} }
  function notstandSchreiben() { if (S.doc) notstandSichern(S.doc); }
  function notstandErledigt(id, stand) {
    try { const n = JSON.parse(localStorage.getItem(NOTSTAND_KEY) || 'null'); if (n && n.id === id && (n.updatedAt || '') <= (stand || '')) localStorage.removeItem(NOTSTAND_KEY); } catch (_) {}
  }
  async function notstandEinspielen() {
    let n = null; try { n = JSON.parse(localStorage.getItem(NOTSTAND_KEY) || 'null'); } catch (_) {}
    if (!n || !n.id || !Array.isArray(n.fields)) return;
    try {
      const d = await DB.get('docs', n.id);
      if (d && (d.updatedAt || '') < (n.updatedAt || '')) { d.fields = n.fields; if (n.name) d.name = n.name; d.updatedAt = n.updatedAt; await DB.put('docs', d); window.__wfpdfNotstand = { id: d.id, eingespielt: true }; }
      localStorage.removeItem(NOTSTAND_KEY);
    } catch (_) {}
  }

  /* Weitertippen über ein Neuzeichnen hinweg (1.2.8). Befund: Gerät gedreht oder Bildschirm geteilt, das Neuzeichnen warf das Feld weg, in das
     getippt wurde („Mara Te“ statt „Mara Testfeld“). Zwei Wege:
     • Ändert sich nur die Breite, bleiben die Seiten stehen und bekommen neue Maße (seitenAnpassen): das Eingabefeld ist dasselbe, die
       Tastatur bleibt offen, ein angefangener Wortvorschlag läuft weiter.
     • Muss neu gebaut werden, merkt sich tippStelle Feld und Schreibstelle, und tippZurueck setzt beides im selben Zug ins neue Feld.
     Der Wert steht immer schon am Dokument (oninput). Tippt eine Hülle über eine eigene Brücke (Pro-App, .wpp-bruecke außerhalb der Seiten),
     findet tippStelle nichts, und der Kern hält sich heraus: nichts wird doppelt geschrieben. */
  function tippStelle() {
    const a = document.activeElement; if (!a || !('value' in a) || !a.closest) return null;
    const feld = a.closest('#seiten .feld');
    if (!feld && a.id !== 'edName' && !(a.id && a.closest('#edFuss'))) return null;
    let st = null; try { if (a.selectionStart != null) st = [a.selectionStart, a.selectionEnd, a.selectionDirection || 'none']; } catch (_) {}
    return { el: a, feld: feld ? feld.dataset.id : null, wo: feld ? null : a.id, st };
  }
  function tippZurueck(t) {
    if (!t || t.el.isConnected) return;
    const a = document.activeElement; if (a && a !== document.body && a.isConnected) return;   // inzwischen tippt der Mensch (oder eine Hülle) woanders
    const n = t.feld ? [...document.querySelectorAll('#seiten .feld')].filter(e => e.dataset.id === t.feld).map(e => e.querySelector('input,textarea'))[0] : $(t.wo);
    if (!n) return;
    n.focus({ preventScroll: true }); if (t.st) try { n.setSelectionRange(t.st[0], t.st[1], t.st[2]); } catch (_) {}
  }
  /* Dieselben Seiten in neuer Breite: nur Maße, Schrift und Blatt. true = erledigt. */
  function seitenAnpassen(bw) {
    const t = tippStelle(); if (!t || !t.feld || !S.beob) return false;
    const alle = [...$('seiten').querySelectorAll('.seite')]; if (alle.length !== S.doc.pages.length) return false;
    alle.forEach((el, i) => { const p = S.doc.pages[i]; el.style.width = bw + 'px'; el.style.height = Math.round(bw * p.h / p.w) + 'px'; });
    alle.forEach(el => {
      el.querySelectorAll('.feld').forEach(fe => { const f = S.doc.fields.find(x => x.id === fe.dataset.id), z = fe.querySelector('input,textarea,.wert'), a = fe.querySelector('.flink'); if (f && z) schriftAnpassen(f, z, fe); if (a && z) a.style.fontSize = z.style.fontSize; });
    });
    for (const el of alle) { const z = BLATT.von.get(el); if (z) z.veraltet = true; }
    BLATT.breite = bw; blaetterOrdnen();   // die alten Blätter bleiben gestreckt stehen, bis die neuen fertig sind
    t.el.scrollIntoView({ block: 'nearest' });
    return true;
  }
  let _rzBreite = 0;   // Breite beim letzten Zeichnen (siehe resize)
  function seitenBreite() { const fl = $('edFlaeche'); return Math.round(Math.min(fl.clientWidth - 24, 920) * S.zoom); }
  /* Die Stelle, an der man liest: Seite und Anteil am oberen Rand der Fläche */
  function leseStelle() {
    const fl = $('edFlaeche'), oben = fl.getBoundingClientRect().top; if (!fl.clientHeight || fl.scrollTop < 1) return null;
    for (const el of $('seiten').children) { const r = el.getBoundingClientRect(); if (r.bottom > oben && r.height) return { i: +el.dataset.i, anteil: (oben - r.top) / r.height }; }
    return null;
  }
  function leseStelleSetzen(s) {
    const el = s && $('seiten').children[s.i]; if (!el) return;
    const fl = $('edFlaeche'), r = el.getBoundingClientRect(); fl.scrollTop += r.top + s.anteil * r.height - fl.getBoundingClientRect().top;
  }
  function zeichneSeiten(neu) {
    if (!neu && seitenAnpassen(seitenBreite())) { _rzBreite = seitenBreite(); return; }
    const tipp = tippStelle(), stelle = neu ? null : leseStelle(), alteBlaetter = blaetterMitnehmen(neu);
    const box = $('seiten'); box.innerHTML = '';
    if (S.beob) S.beob.disconnect();
    // Meldet, wenn eine Seite ins Bild kommt oder es verlässt: dann wird neu entschieden, welche Blätter gebraucht werden
    S.beob = new IntersectionObserver(() => blaetterOrdnen(), { root: $('edFlaeche') });
    const bw = seitenBreite(); _rzBreite = BLATT.breite = bw;
    S.doc.pages.forEach((p, i) => {
      const el = document.createElement('div'); el.className = 'seite'; el.dataset.i = i;
      el.style.width = bw + 'px'; el.style.height = Math.round(bw * p.h / p.w) + 'px';
      el.innerHTML = `<span class="seite-nr">Seite ${i + 1} / ${S.doc.pages.length}</span><canvas width="0" height="0"></canvas><div class="lage"></div>`;
      const alt = alteBlaetter.get(i); if (alt) { el.querySelector('canvas').replaceWith(alt.c); BLATT.von.set(el, alt); }
      const lage = el.querySelector('.lage');
      lage.addEventListener('pointerdown', e => {
        if (e.target !== lage) return;
        if (S.platzieren) { feldSetzen(i, e, lage); return; }
        if (S.sel) { S.sel = null; markiere(); zeichneFuss(); }
      });
      box.appendChild(el); S.beob.observe(el);
      zeichneFelder(i);
    });
    leseStelleSetzen(stelle);
    if (tipp && !neu) tippZurueck(tipp);
  }
  /* Blätter (1.2.23). Ein Blatt ist die Leinwand einer Seite, am großen Monitor bis 40 MB und mehr. Bis 1.2.22 blieb jedes einmal gezeichnete Blatt liegen: 20 Seiten
     durchgeblättert, 200 bis 880 MB. Jetzt:
     • Gezeichnet gehalten werden die sichtbaren Seiten und bis zu BLATT_RAND davor und dahinter, zusammen nie mehr als WFP.blattSpeicher Bytes. Die Seite selbst
       (.seite mit Feldern, Fundstellen, Markierungen der Hülle) bleibt immer stehen, in gleicher Größe: nichts springt, Eingabe und Auswahl bleiben.
     • Ein freigegebenes Blatt hinterlässt eine winzige Vorschau (BLATT_MINI breit), die gestreckt dasteht, bis neu gezeichnet ist. So blitzt beim Zurückrollen nichts weiß.
     • Gezeichnet wird eins nach dem anderen, das nächste am Bild zuerst. Was nicht mehr gebraucht wird (weitergerollt, andere Breite), wird abgebrochen.
     ⚠ Wer den Inhalt einer Seite braucht (Drucken, Teilen, Erkennung, Vorschaubild), nimmt S.pdf oder S.bytes, nie die Leinwand: Sie kann leer oder die Vorschau sein.
     ⚠ Gezeichnet wird immer auf eine Leinwand, die in #seiten hängt: Daran erkennt die Pro-Hülle das Seitenblatt. Die erste Leinwand einer .seite ist die sichtbare. */
  const BLATT_RAND = 2, BLATT_MINI = 140, BLATT_MINI_WEIT = 40, BLATT_KANTE = 8192;
  if (!(window.WFP.blattSpeicher > 0)) window.WFP.blattSpeicher = 96e6;   // gewählt: zwei bis fünf Blätter am großen Monitor
  const BLATT = { von: new WeakMap(), breite: 0, soll: [], lauf: null, dran: null, bewegt: 0, kaputt: new WeakSet() };   // von: nie Map, sie hielte jede ersetzte Seite samt Blatt fest
  const blattFlaeche = c => c.width * c.height * 4;
  /* Maß des Blatts in Punkten. Damit alle sichtbaren Seiten in den Speicher passen, wird es bei hohem Zoom gröber; gerechnet mit der Höhe des
     Bildschirms, nicht des Fensters: Öffnet sich die Tastatur, wird nichts neu gezeichnet. */
  function blattMass(p) {
    const w = BLATT.breite, h = w * p.h / p.w, sichtbar = Math.ceil(Math.max(innerHeight, (window.screen || {}).height || 0) / Math.max(1, h)) + 1;
    const f = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(window.WFP.blattSpeicher / sichtbar / 4 / (w * h)), BLATT_KANTE / w, BLATT_KANTE / h);
    return { b: Math.max(1, Math.round(w * f)), h: Math.max(1, Math.round(h * f)) };
  }
  const blattGilt = (el, m) => { const z = BLATT.von.get(el); return !!z && !z.veraltet && z.pdf === S.pdf && z.b === m.b && z.h === m.h && z.breite === BLATT.breite; };
  function blattFrei(el, ohneVorschau) {
    const z = BLATT.von.get(el), c = z && z.c; if (!c || z.mini && !ohneVorschau) return;
    if (ohneVorschau || !c.width) { c.width = c.height = 0; BLATT.von.delete(el); }
    else {
      const k = document.createElement('canvas'); k.width = BLATT_MINI; k.height = Math.max(1, Math.round(BLATT_MINI * c.height / c.width));
      const x = k.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, k.width, k.height);
      c.replaceWith(k); c.width = c.height = 0; BLATT.von.set(el, { c: k, pdf: z.pdf, mini: true });
    }
    // pdf.js hebt auch die gelesenen Bilder der Seite auf
    if (z.seite && z.pdf === S.pdf) try { z.seite.cleanup(); } catch (_) {}
  }
  /* Vor dem Neubau: die gezeichneten Blätter desselben PDFs ziehen in die neuen Seiten um und stehen dort gestreckt, bis neu gezeichnet ist.
     Neu gezeichnet wird immer, auch bei gleichem Maß: Die Pro-Hülle lässt die Seiten neu bauen, wenn sie anders zeichnen will (Markierungen ausblenden). */
  function blaetterMitnehmen(neu) {
    const m = new Map(); blattAbbrechen();
    for (const el of $('seiten').children) { const z = BLATT.von.get(el); if (!z) continue; if (!neu && z.pdf === S.pdf) { z.veraltet = true; m.set(+el.dataset.i, z); } else blattFrei(el, true); }
    return m;
  }
  function blattAbbrechen() { const d = BLATT.dran; if (d) { d.weg = true; if (d.auftrag) try { d.auftrag.cancel(); } catch (_) {} } }
  function blaetterFrei() { blattAbbrechen(); BLATT.lauf = null; BLATT.soll = []; for (const el of $('seiten').children) blattFrei(el, true); }
  /* Entscheidet, welche Blätter gebraucht werden, gibt die anderen frei und stößt das Zeichnen an */
  function blaetterOrdnen() {
    if (!S.doc || !S.pdf || !BLATT.breite) return;
    const els = $('seiten').children, fl = $('edFlaeche').getBoundingClientRect(); if (!els.length || !fl.height || els.length !== S.doc.pages.length) return;
    // erste Seite, die unter den oberen Rand reicht (die Seiten stehen untereinander: halbieren statt alle messen)
    let a = 0, z = els.length - 1; while (a < z) { const m = (a + z) >> 1; if (els[m].getBoundingClientRect().bottom <= fl.top) a = m + 1; else z = m; }
    let e = a; while (e + 1 < els.length && els[e + 1].getBoundingClientRect().top < fl.bottom) e++;
    const mitte = (fl.top + fl.bottom) / 2, fern = i => { const r = els[i].getBoundingClientRect(); return Math.max(r.top - mitte, mitte - r.bottom, 0); };
    const reihe = []; for (let i = a; i <= e; i++) reihe.push(i); reihe.sort((x, y) => fern(x) - fern(y));
    const n = reihe.length; for (let k = 1; k <= BLATT_RAND; k++) { if (e + k < els.length) reihe.push(e + k); if (a - k >= 0) reihe.push(a - k); }
    /* Was zu sehen ist, wird immer gezeichnet: Reicht der Speicher nicht für alle (hohe und flache Seiten gemischt), werden sie gröber, in festen Stufen,
       damit nicht jedes Stück Rollen neu zeichnet. Nur der Rand entfällt. */
    const massen = reihe.map(i => blattMass(S.doc.pages[i])), brauch = f => massen.slice(0, n).reduce((s, m) => s + m.b * m.h * f * f * 4, 0);
    let grob = 1; while (grob > 0.1 && brauch(grob) > window.WFP.blattSpeicher * 1.001) grob *= 0.8;
    if (grob < 1) for (const m of massen) { m.b = Math.max(1, Math.floor(m.b * grob)); m.h = Math.max(1, Math.floor(m.h * grob)); }
    let summe = 0; const soll = [];
    reihe.forEach((i, k) => { const m = massen[k], g = m.b * m.h * 4; if (k >= n && summe + g > window.WFP.blattSpeicher * 1.001) return; summe += g; soll.push({ i, el: els[i], m, sichtbar: k < n }); });
    const da = new Set(soll.map(x => x.i));
    // Schon Gezeichnetes eine Seite weiter draußen bleibt, solange Platz ist: sonst würde an der Grenze ständig neu gezeichnet
    for (const i of [e + BLATT_RAND + 1, a - BLATT_RAND - 1]) { const zu = els[i] && BLATT.von.get(els[i]); if (zu && !zu.mini && blattGilt(els[i], zu) && summe + blattFlaeche(zu.c) <= window.WFP.blattSpeicher) { summe += blattFlaeche(zu.c); da.add(i); } }
    for (let i = 0; i < els.length; i++) { const zu = BLATT.von.get(els[i]); if (!zu) continue; const weit = i < a - BLATT_MINI_WEIT || i > e + BLATT_MINI_WEIT; if (weit) blattFrei(els[i], true); else if (!da.has(i)) blattFrei(els[i]); }
    BLATT.soll = soll; BLATT.bewegt = performance.now();
    const d = BLATT.dran, erste = soll.find(x => !blattGilt(x.el, x.m));
    if (d && !d.weg) { const s = soll.find(x => x.el === d.el); if (!s || s.m.b !== d.m.b || s.m.h !== d.m.h || d.pdf !== S.pdf || (erste && erste.sichtbar && !s.sichtbar)) blattAbbrechen(); }
    // Ein Lauf je geöffnetem PDF. Der alte kann noch auf etwas warten, das nach dem Schließen nie mehr kommt: Er darf den neuen nicht aufhalten
    if (!BLATT.lauf || BLATT.lauf.pdf !== S.pdf) { const lauf = BLATT.lauf = { pdf: S.pdf }; blaetterZeichnen(lauf).finally(() => { if (BLATT.lauf === lauf) BLATT.lauf = null; }); }
  }
  async function blaetterZeichnen(lauf) {
    for (;;) {
      await Promise.resolve(); if (BLATT.lauf !== lauf) return;
      const x = BLATT.soll.find(y => y.el.isConnected && !blattGilt(y.el, y.m) && !(y.fehler > 2) && !BLATT.kaputt.has(y.el)); if (!x || !S.pdf) return;
      // Der Rand wartet, bis das Rollen oder Zoomen zur Ruhe kommt
      if (!x.sichtbar) { const r = 150 - (performance.now() - BLATT.bewegt); if (r > 0) { await new Promise(ok => setTimeout(ok, r)); continue; } }
      if (!await blattZeichnen(x)) await new Promise(ok => setTimeout(ok, 60));
    }
  }
  async function blattZeichnen(x) {
    const { el, i, m } = x, pdf = S.pdf, d = BLATT.dran = { el, m, pdf, auftrag: null, weg: false }, alt = el.querySelector('canvas'), z = BLATT.von.get(el);
    // Steht schon etwas da (Vorschau, altes Blatt), entsteht das neue verborgen daneben und löst es fertig ab; sonst sieht man beim Zeichnen zu
    const da = !!z && alt.width > 0, c = da ? document.createElement('canvas') : alt; let gut = false, seite = null;
    if (da) { c.className = 'blatt-neu'; alt.after(c); }
    try {
      seite = await pdf.getPage(i + 1); if (d.weg) return true;
      const v1 = seite.getViewport({ scale: 1 }); c.width = m.b; c.height = m.h;
      d.auftrag = seite.render({ canvasContext: c.getContext('2d'), viewport: seite.getViewport({ scale: m.b / v1.width }) });
      await d.auftrag.promise; if (d.weg) return true;
      if (da) { alt.remove(); c.className = ''; alt.width = alt.height = 0; }
      BLATT.von.set(el, { c, pdf, seite, b: m.b, h: m.h, breite: BLATT.breite }); gut = true; return true;
    } catch (e) {
      // Bricht der Kern oder die Hülle ein Zeichnen ab (Weiterrollen, Heranzoomen), ist das gewollt. Wird das Dokument gewechselt, auch. Alles andere wird gemeldet.
      const gewollt = d.weg || pdf !== S.pdf || !el.isConnected; if (gewollt) return true;
      x.fehler = (x.fehler || 0) + 1; if (!e || e.name !== 'RenderingCancelledException') { BLATT.kaputt.add(el); console.error(e); } return false;
    } finally {
      if (!gut) { c.width = c.height = 0; if (da) c.remove(); }
      if (BLATT.dran === d) BLATT.dran = null;
    }
  }
  function zoom(f) { S.zoom = clamp(S.zoom * f, 0.5, 3); zeichneSeiten(); }

  function feldText(f) {
    if (f.type === 'datum') return EX.datumText(f.value);
    return String(f.value == null ? '' : f.value);
  }
  function qrSvg(text) {
    try { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 2, margin: 0, scalable: true }); }
    catch (_) { return '<span class="qrleer">zu lang für einen QR-Code</span>'; }
  }
  function zeichneFelder(i) {
    const lage = document.querySelector(`.seite[data-i="${i}"] .lage`); if (!lage) return;
    const tipp = tippStelle();
    lage.innerHTML = '';
    for (const f of S.doc.fields) if (f.page === i) lage.appendChild(feldElement(f));
    zeichneFunde(i, lage);
    markiere();
    tippZurueck(tipp);
  }
  /* Schriftgröße im Feld (Klaus 2026-11-03: „Schrift abgeschnitten … Schriftgröße mit einer Zahl direkt hinter
     dem Eingabefeld"). f.gr = Punkt der Seite (4–72); leer = passt sich an. Angepasst wird wie in der PDF-Ausgabe
     (export.js passendeGroesse: höchstens 12 pt, so groß, dass alles zu sehen ist) — Bildschirm und PDF stimmen überein. */
  const GR_MIN = 4, GR_MAX = 72;
  function feldGr(f) { const g = Number(f && f.gr); return f && f.gr !== '' && f.gr != null && Number.isFinite(g) && g >= GR_MIN && g <= GR_MAX ? g : 0; }
  function schriftAnpassen(f, ziel, el) {
    if (!ziel || !el.isConnected) return;
    const pg = S.doc && S.doc.pages[f.page], lage = el.parentElement;
    const pxProPt = pg && pg.w && lage ? lage.getBoundingClientRect().width / pg.w : 1;
    const g = feldGr(f);
    ziel.dataset.gr = g ? 'fest' : 'auto';
    if (g) { ziel.style.fontSize = (g * pxProPt).toFixed(2) + 'px'; return; }
    const hp = el.getBoundingClientRect().height || 20;
    const min = ziel.tagName === 'SPAN' ? 6 : 9;
    let s = Math.max(min, Math.min(12 * pxProPt, hp * 0.68));
    const zuGross = () => f.mehrzeilig ? ziel.scrollHeight > ziel.clientHeight + 1 : ziel.scrollWidth > ziel.clientWidth + 1;
    ziel.style.fontSize = s + 'px';
    if (ziel.type === 'date') return;
    while (s > min && zuGross()) { s = Math.max(min, s - 0.5); ziel.style.fontSize = s + 'px'; }
  }
  /* Feld wächst mit Schrift und Text (Klaus 2026-11-03: „ich wähle Schrifthöhe zum Beispiel 10, passt sich automatisch das
     Textfeld entsprechend an … Enter und eine zweite Zeile … passt sich auch das Fenster an"). Nur mit fester Schriftgröße:
     die Höhe folgt der Zeilenzahl (wächst und schrumpft), die Breite wächst bis zum längsten Text, schrumpft aber nicht unter
     das, was gesetzt war. Gemessen in Helvetica (Schrift der PDF-Ausgabe), 8 % Luft. Gibt true zurück, wenn sich etwas änderte. */
  let _messKtx = null;
  function feldAnText(f) {
    const g = feldGr(f), pg = S.doc && S.doc.pages[f.page];
    if (!g || !pg || !pg.w || ['check', 'unterschrift', 'qr'].includes(f.type)) return false;
    const k = _messKtx || (_messKtx = document.createElement('canvas').getContext('2d'));
    // gemessen in der Schrift des Bildschirms UND in Helvetica (Schrift der PDF-Ausgabe), die breitere zählt — fehlt Helvetica auf
    // dem Gerät, misst der Browser sonst eine schmalere Ersatzschrift und das Feld schneidet auf dem Bildschirm ab (CI-Befund)
    const bild = getComputedStyle(document.querySelector('.feld .wert, .feld input, .feld textarea') || document.body).fontFamily || 'sans-serif';
    const breit = t => { k.font = g + 'px ' + bild; const a = k.measureText(t).width; k.font = g + 'px Helvetica, Arial, sans-serif'; return Math.max(a, k.measureText(t).width) * 1.08; };
    const rand = 6;                                                     // pt links + rechts (Innenabstand des Feldes)
    const text = feldText(f), zeilen = f.mehrzeilig ? text.split('\n') : [text.replace(/\n/g, ' ')];
    const wPt = Math.min(Math.max(f.w / 100 * pg.w, Math.max(0, ...zeilen.map(breit)) + rand), (100 - f.x) / 100 * pg.w);
    let n = 0;
    if (f.mehrzeilig) {
      for (const z of zeilen) {                                         // umbrechen wie export.js (Wort für Wort)
        let zeile = '', m = 1;
        for (const w of z.split(/ +/)) { const t = zeile ? zeile + ' ' + w : w; if (zeile && breit(t) > wPt - rand) { m++; zeile = w; } else zeile = t; }
        n += m;
      }
    } else n = 1;
    const hPt = f.mehrzeilig ? Math.max(1, n) * g * 1.18 + 3 : g * 1.35 + 2;
    const w = +(wPt / pg.w * 100).toFixed(3), h = +Math.min(hPt / pg.h * 100, 100 - f.y).toFixed(3);
    if (Math.abs(w - f.w) < 0.01 && Math.abs(h - f.h) < 0.01) return false;
    f.w = w; f.h = h; return true;
  }
  function feldElement(f) {
    const el = document.createElement('div');
    el.className = 'feld' + (!f.geprueft ? ' ki' : '') + (f.type === 'check' ? ' check-feld' : '') + ((f.type === 'check' ? f.value : f.value !== '' && f.value != null) ? ' hatwert' : '');
    el.dataset.id = f.id;
    el.setAttribute('data-kein-ue', '');   // Bezeichnung und Eintrag gehören dem Nutzer
    el.style.left = f.x + '%'; el.style.top = f.y + '%'; el.style.width = f.w + '%'; el.style.height = f.h + '%';
    if (f.decken) el.style.backgroundColor = f.decken;
    if (S.modus === 'ausfuellen') {
      if (f.type === 'check') {
        el.innerHTML = `<span class="kreuz">${f.value ? '✓' : ''}</span>`;
        el.onclick = () => { f.value = !f.value; el.querySelector('.kreuz').textContent = f.value ? '✓' : ''; speichern(); };
        el.title = f.label || T('Kästchen');
      } else if (f.type === 'unterschrift') {
        el.innerHTML = WFP.Stand.istBild(f.value) ? `<img class="usbild" src="${h(f.value)}" alt="Unterschrift">` : '<span class="usleer">' + h(T('✒️ hier unterschreiben')) + '</span>';
        el.onclick = () => unterschreiben(f);
        el.title = f.label || T('Unterschrift');
      } else if (f.type === 'qr') {
        el.innerHTML = `<div class="qrbild">${f.value ? qrSvg(f.value) : '<span class="qrleer">' + h(T('QR-Inhalt unten eingeben')) + '</span>'}</div>`;
        el.onclick = () => { S.sel = f.id; markiere(); zeichneFuss(); };
      } else {
        const inp = document.createElement(f.mehrzeilig ? 'textarea' : 'input');
        if (!f.mehrzeilig) inp.type = f.type === 'datum' ? 'date' : f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : f.type === 'tel' ? 'tel' : 'text';
        inp.value = f.value || ''; inp.placeholder = ''; inp.title = f.label || T(TYPEN[f.type].name); inp.setAttribute('aria-label', f.label || T(TYPEN[f.type].name));
        inp.oninput = () => { f.value = inp.value; if (feldAnText(f)) { el.style.width = f.w + '%'; el.style.height = f.h + '%'; } speichern(); if (!feldGr(f)) schriftAnpassen(f, inp, el); };
        inp.onblur = () => speichernJetzt();
        inp.onfocus = () => { S.sel = f.id; markiere(); };
        requestAnimationFrame(() => schriftAnpassen(f, inp, el));
        el.appendChild(inp);
        if (f.type !== 'datum') linkFeld(f, inp, el);
      }
      return el;
    }
    // Bearbeiten
    let inhalt = '';
    if (f.type === 'check') inhalt = `<span class="kreuz">${f.value ? '✓' : ''}</span>`;
    else if (f.type === 'qr') inhalt = `<div class="qrbild">${f.value ? qrSvg(f.value) : '<span class="qrleer">QR</span>'}</div>`;
    else if (f.type === 'unterschrift') inhalt = WFP.Stand.istBild(f.value) ? `<img class="usbild" src="${h(f.value)}" alt="">` : '';
    else inhalt = `<span class="wert${f.mehrzeilig ? ' mz' : ''}">${h(feldText(f))}</span>`;
    el.innerHTML = inhalt + `<span class="etikett">${!f.geprueft ? '🤖 ' : ''}${h(f.label || T(TYPEN[f.type].name))}</span><span class="griff" title="${h(T('Größe ändern'))}"></span>`;
    requestAnimationFrame(() => schriftAnpassen(f, el.querySelector('.wert'), el));
    el.addEventListener('pointerdown', e => ziehen(e, f, el, e.target.classList.contains('griff') ? 'groesse' : 'bewegen'));
    return el;
  }
  /* E-Mail · Telefon · Internet (Klaus 2026-09-26): steht im Feld eine E-Mail, eine Internetadresse
     (www…, …de) oder eine Telefonnummer, wird der TEXT selbst zum Link — blau, unterstrichen,
     ein Tipp öffnet Mailprogramm, Telefon oder Browser, ✏️ daneben zum Ändern. Beim Drucken schwarz.
     Datum, Name, PLZ und Straße bleiben Text. Gleiche Regeln wie in den WorkFlohs (ovLinkZiel). */
  function linkZiel(typ, v) {
    v = String(v || '').trim(); if (!v) return '';
    const mail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/, web = u => { if (/\s/.test(u)) return ''; const w = /^https?:\/\//i.test(u) ? u : 'https://' + u; return /^https?:\/\/[^\/\s]+\.[^\/\s]+/i.test(w) ? w : ''; };
    if (typ === 'email') return mail.test(v) ? 'mailto:' + v : '';
    if (typ === 'url') return web(v);
    if (typ === 'tel') { const n = v.replace(/[^\d+]/g, ''); return n.replace(/\D/g, '').length >= 3 ? 'tel:' + n : ''; }
    if (typ === 'kdnr') return '#kunde:' + encodeURIComponent(v);     // führt zu allem unter dieser Kundennummer
    if (typ === 'artnr') return '#artikel:' + encodeURIComponent(v);
    if (mail.test(v)) return 'mailto:' + v;
    if (!/[\s@]/.test(v) && /^(https?:\/\/|www\.)/i.test(v)) return web(v);
    if (!/[\s@]/.test(v) && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(v)) return web(v);
    // Zahlen NICHT (Klaus 2026-09-26): eine Kunden- oder Auftragsnummer ist kein Anruf.
    // Telefonnummern werden nur in Feldern der Art „Telefon" zum Link.
    return '';
  }
  function linkFeld(f, inp, el) {
    const a = document.createElement('a'); a.className = 'flink';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'flinkedit'; b.textContent = '✏️'; b.title = T('Ändern');
    const zeige = () => {
      const z = linkZiel(f.type, inp.value);
      if (z && document.activeElement !== inp) {
        const art = z.startsWith('mailto:') ? 'email' : z.startsWith('tel:') ? 'tel' : z.startsWith('#kunde:') ? 'kdnr' : z.startsWith('#artikel:') ? 'artnr' : 'url';
        a.dataset.link = art; a.title = T(art === 'email' ? 'E-Mail schreiben' : art === 'tel' ? 'Anrufen' : art === 'kdnr' ? 'Alles zu dieser Kundennummer' : art === 'artnr' ? 'Alles zu dieser Artikelnummer' : 'Im Browser öffnen');
        if (art === 'url') { a.target = '_blank'; a.rel = 'noopener'; } else { a.removeAttribute('target'); a.removeAttribute('rel'); }
        a.href = z; a.textContent = inp.value.trim(); a.style.fontSize = inp.style.fontSize || ''; el.classList.add('verlinkt');
      } else { a.removeAttribute('href'); el.classList.remove('verlinkt'); }
    };
    a.addEventListener('click', e => { e.stopPropagation(); if (S.modus !== 'ausfuellen' || !a.getAttribute('href')) { e.preventDefault(); return; }
      if (a.dataset.link === 'kdnr' || a.dataset.link === 'artnr') { e.preventDefault(); nummerOeffnen(a.dataset.link, inp.value.trim()); } });
    b.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); el.classList.remove('verlinkt'); inp.focus(); try { const n = inp.value.length; inp.setSelectionRange(n, n); } catch (_) {} });
    inp.addEventListener('focus', () => el.classList.remove('verlinkt'));
    inp.addEventListener('blur', zeige);
    el.appendChild(a); el.appendChild(b); zeige(); requestAnimationFrame(zeige);
  }
  /* Kunden-/Artikelnummer antippen (Klaus 2026-09-26): zeigt jedes Dokument, das dieselbe Nummer trägt.
     Eine Kundenverwaltung oder Warenwirtschaft kann sich später einhängen:
     window.WF_KUNDE_OEFFNEN(nr) bzw. window.WF_ARTIKEL_OEFFNEN(nr) — liefert sie nicht false, übernimmt sie. */
  function nrGleich(a, b) { a = String(a || '').trim().toLowerCase(); return !!a && a === String(b || '').trim().toLowerCase(); }
  function dokeMitNummer(art, nr) {   // das offene Dokument zählt mit seinem AKTUELLEN Stand, nicht dem der Bibliothek
    const alle = S.docs.filter(d => !S.doc || d.id !== S.doc.id).concat(S.doc ? [S.doc] : []);
    return alle.filter(d => (d.fields || []).some(f => f.type === art && nrGleich(f.value, nr)));
  }
  function nummerOeffnen(art, nr) {
    const hook = window[art === 'kdnr' ? 'WF_KUNDE_OEFFNEN' : 'WF_ARTIKEL_OEFFNEN'];
    if (typeof hook === 'function') { try { if (hook(nr) !== false) return; } catch (_) {} }
    speichernJetzt();
    const treffer = dokeMitNummer(art, nr);
    dialog(`<h2>${art === 'kdnr' ? '🔢 Kundennummer' : '🏷️ Artikelnummer'} <span data-kein-ue>${h(nr)}</span></h2>
      <p>${h(T('Dokumente mit dieser Nummer'))}: <b data-anzahl>${treffer.length}</b></p>
      ${treffer.map(d => `<button class="wahl" data-dok="${d.id}"><b>${nm(d.name)}</b><span>${d.id === (S.doc && S.doc.id) ? h(T('dieses Dokument')) : d.pages.length + ' ' + h(T('Seiten'))}</span></button>`).join('')}
      <p style="color:var(--gedaempft,#666)">${h(T('Eine Kundenverwaltung oder Warenwirtschaft ist noch nicht angebunden — gezeigt wird, wo die Nummer vorkommt.'))}</p>
      <div class="zeile"><button class="knopf" data-x>${h(T('Schließen'))}</button></div>`, (dl, zu) => {
      dl.querySelector('[data-x]').onclick = zu;
      dl.querySelectorAll('[data-dok]').forEach(b => b.onclick = () => { zu(); if (!S.doc || b.dataset.dok !== S.doc.id) oeffneDok(b.dataset.dok); });
    });
  }
  const FANG_PX = 8;
  function ziehen(e, f, el, art) {
    if (S.modus !== 'bearbeiten') return;
    e.preventDefault(); e.stopPropagation();
    S.sel = f.id; S.platzieren = null; markiere(); zeichneFuss();
    const lage = el.parentElement.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY, f0 = { x: f.x, y: f.y, w: f.w, h: f.h };
    let bewegt = false;
    // Einrasten an Nachbarfeldern (Klaus 2026-11-03: „Parallel stehende … Felder sollen sich automatisch ausrichten zueinander,
    // horizontal und vertikal … in einem bestimmten Raster"): Kanten und Mitten der anderen Felder dieser Seite fangen im
    // Umkreis von FANG_PX; außerhalb bleibt das Feld frei. Hilfslinien zeigen, woran es eingerastet ist.
    const andere = S.doc.fields.filter(g => g !== f && g.page === f.page);
    const linienX = andere.flatMap(g => [g.x, g.x + g.w, g.x + g.w / 2]), linienY = andere.flatMap(g => [g.y, g.y + g.h, g.y + g.h / 2]);
    const tolX = FANG_PX / lage.width * 100, tolY = FANG_PX / lage.height * 100;
    const fang = (werte, linien, tol) => { let best = null; for (const [i, v] of werte.entries()) for (const l of linien) { const d = l - v; if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, l, i }; } return best; };
    const hilfe = el.parentElement.querySelectorAll('.hilfslinie');
    const zeigeLinie = (art, l) => { let d = el.parentElement.querySelector('.hilfslinie.' + art); if (l == null) { if (d) d.remove(); return; } if (!d) { d = document.createElement('div'); d.className = 'hilfslinie ' + art; el.parentElement.appendChild(d); } d.style[art === 'senk' ? 'left' : 'top'] = l + '%'; };
    hilfe.forEach(d => d.remove());
    try { el.setPointerCapture(e.pointerId); } catch (_) {}
    const mv = ev => {
      const dx = (ev.clientX - sx) / lage.width * 100, dy = (ev.clientY - sy) / lage.height * 100;
      if (!bewegt && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 4) return; bewegt = true;
      if (art === 'bewegen') {
        let x = f0.x + dx, y = f0.y + dy;
        const fx = fang([x, x + f.w, x + f.w / 2], linienX, tolX), fy = fang([y, y + f.h, y + f.h / 2], linienY, tolY);
        if (fx) x += fx.d; if (fy) y += fy.d;
        f.x = clamp(x, 0, 100 - f.w); f.y = clamp(y, 0, 100 - f.h); el.style.left = f.x + '%'; el.style.top = f.y + '%';
        zeigeLinie('senk', fx && fx.l); zeigeLinie('waag', fy && fy.l);
      } else {
        let r = f0.x + f0.w + dx, u = f0.y + f0.h + dy;
        const fx = fang([r], linienX, tolX), fy = fang([u], linienY, tolY);
        if (fx) r += fx.d; if (fy) u += fy.d;
        f.w = clamp(r - f.x, 1, 100 - f.x); f.h = clamp(u - f.y, 0.8, 100 - f.y); el.style.width = f.w + '%'; el.style.height = f.h + '%';
        zeigeLinie('senk', fx && fx.l); zeigeLinie('waag', fy && fy.l);
      }
    };
    const up = () => {
      el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      zeigeLinie('senk', null); zeigeLinie('waag', null);
      if (bewegt) { f.geprueft = f.geprueft || false; speichern(); zeichneFelder(f.page); zeichneBand(); }
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  function markiere() { document.querySelectorAll('.feld').forEach(el => el.classList.toggle('sel', el.dataset.id === S.sel)); }
  /* Eigene Feldarten (Klaus 2026-11-03: „neue Felder, Kategorien bestimmt werden können … Kategorie neu anlegen, damit ich
     automatisch draufklicken kann, wenn ich diese Kategorie oder dieses Feld wieder brauche"). Ein eingestelltes Feld wird unter
     einem Namen gemerkt: Art, Bezeichnung, Schrift, mehrzeilig, Größe in pt (passt auf jede Seitengröße), Inhalt. Liegt in
     EINST.feldVorlagen (dieses Gerät, alle Dokumente); in „Feld setzen" steht dafür ein eigener Knopf mit ★, ✕ löscht ihn. */
  function feldVorlagen() { return Array.isArray(EINST.feldVorlagen) ? EINST.feldVorlagen : (EINST.feldVorlagen = []); }
  function vorlageVon(f) {
    const pg = S.doc.pages[f.page];
    const v = { id: uid(), name: '', type: f.type, label: f.label || '', mehrzeilig: !!f.mehrzeilig, wPt: +(f.w / 100 * pg.w).toFixed(2), hPt: +(f.h / 100 * pg.h).toFixed(2) };
    if (feldGr(f)) v.gr = feldGr(f);
    if (typeof f.value === 'string' && f.value && !['unterschrift'].includes(f.type)) v.value = f.value.slice(0, 2000);
    if (f.type === 'check' && f.value === true) v.value = true;
    return v;
  }
  function vorlageMerken(f) {
    dialog(`<h2>★ Eigene Feldart</h2><p class="hinweis">Steht danach in „Feld setzen" als eigener Knopf — mit Art, Bezeichnung, Schrift, Größe und Inhalt dieses Feldes.</p>
      <label class="eig">Name der Feldart<input id="vlName" maxlength="40"></label>
      <div class="zeile"><button class="knopf" data-x>Abbrechen</button><button class="knopf rot" data-ok>★ Merken</button></div>`, (d, zu) => {
      const i = d.querySelector('#vlName'); i.value = f.label || TYPEN[f.type].name; i.focus(); i.select();
      const ok = () => { const name = i.value.trim().slice(0, 40); if (!name) { i.focus(); return; }
        const v = Object.assign(vorlageVon(f), { name }); const alt = feldVorlagen().findIndex(x => x.name.toLowerCase() === name.toLowerCase());
        if (alt >= 0) { v.id = feldVorlagen()[alt].id; feldVorlagen()[alt] = v; } else feldVorlagen().push(v);
        einstSpeichern(); zu(); zeichneFuss(); toast(alt >= 0 ? 'Feldart „' + name + '" aktualisiert.' : 'Feldart „' + name + '" gemerkt — steht jetzt in „Feld setzen".'); };
      d.querySelector('[data-ok]').onclick = ok; d.querySelector('[data-x]').onclick = zu;
      i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    });
  }
  async function vorlageLoeschen(id) {
    const v = feldVorlagen().find(x => x.id === id); if (!v) return;
    if (!await frage('Eigene Feldart löschen?', `<p>Die Feldart „${nm(v.name)}" verschwindet aus „Feld setzen". Schon gesetzte Felder bleiben.</p>`, 'Löschen')) return;
    EINST.feldVorlagen = feldVorlagen().filter(x => x.id !== id); einstSpeichern();
    if (S.platzieren === 'v:' + id) S.platzieren = null;
    zeichneFuss();
  }
  function feldSetzen(seite, e, lage) {
    const vl = String(S.platzieren || '').startsWith('v:') ? feldVorlagen().find(v => 'v:' + v.id === S.platzieren) : null;
    if (vl) return vorlageSetzen(vl, seite, e, lage);
    const r = lage.getBoundingClientRect(); const t = S.platzieren; const [w, hh] = GROESSE[t];
    const hKorr = t === 'check' || t === 'qr' ? w * S.doc.pages[seite].w / S.doc.pages[seite].h : hh;   // quadratisch
    const x = clamp((e.clientX - r.left) / r.width * 100 - (t === 'check' || t === 'qr' ? w / 2 : 1), 0, 100 - w);
    const y = clamp((e.clientY - r.top) / r.height * 100 - hKorr / 2, 0, 100 - hKorr);
    const n = S.doc.fields.filter(f => f.type === t).length + 1;
    const f = { id: uid(), page: seite, type: t, label: TYPEN[t].name + ' ' + n, x, y, w, h: hKorr, value: t === 'check' ? false : '', herkunft: 'hand', geprueft: true, mehrzeilig: false };
    S.doc.fields.push(f); S.sel = f.id; S.platzieren = null; document.querySelectorAll('.seite').forEach(s => s.classList.remove('platzieren'));
    zeichneFelder(seite); zeichneFuss(); speichern();
    // Nur wenn noch niemand im Fuß tippt: sonst landete, was unter „Inhalt“ getippt wird, in der Bezeichnung (gefunden in einem roten e2e-Lauf)
    setTimeout(() => { const i = $('eigLabel'), a = document.activeElement; if (i && !(a && a.matches('#edFuss input, #edFuss textarea'))) { i.focus(); i.select(); } }, 30);
  }
  function vorlageSetzen(v, seite, e, lage) {
    const r = lage.getBoundingClientRect(), pg = S.doc.pages[seite], t = TYPEN[v.type] ? v.type : 'text';
    const w = clamp(v.wPt / pg.w * 100, 1, 100), hh = clamp(v.hPt / pg.h * 100, 0.8, 100);
    const x = clamp((e.clientX - r.left) / r.width * 100 - (t === 'check' || t === 'qr' ? w / 2 : 1), 0, 100 - w);
    const y = clamp((e.clientY - r.top) / r.height * 100 - hh / 2, 0, 100 - hh);
    const f = { id: uid(), page: seite, type: t, label: v.label || v.name, x, y, w, h: hh, value: t === 'check' ? v.value === true : (typeof v.value === 'string' ? v.value : ''),
      herkunft: 'hand', geprueft: true, mehrzeilig: !!v.mehrzeilig, vorlage: v.name };
    if (v.gr) f.gr = v.gr;
    S.doc.fields.push(f); S.sel = f.id; S.platzieren = null; document.querySelectorAll('.seite').forEach(s => s.classList.remove('platzieren'));
    zeichneFelder(seite); zeichneFuss(); speichern();
  }
  function platzierenStart(t) {
    S.platzieren = S.platzieren === t ? null : t;
    document.querySelectorAll('.seite').forEach(s => s.classList.toggle('platzieren', !!S.platzieren));
    zeichneFuss();
    const v = String(t).startsWith('v:') ? feldVorlagen().find(x => 'v:' + x.id === t) : null;
    if (S.platzieren) toast(v ? 'Tippe auf die Stelle im Dokument, an die das Feld „' + v.name + '" soll.' : 'Tippe auf die Stelle im Dokument, an die das ' + TYPEN[t].name + '-Feld soll.');
  }

  function zeichneModus() {
    $('mBearbeiten').classList.toggle('on', S.modus === 'bearbeiten');
    $('mAusfuellen').classList.toggle('on', S.modus === 'ausfuellen');
    $('seiten').classList.toggle('ausfuellen', S.modus === 'ausfuellen');
    S.platzieren = null; document.querySelectorAll('.seite').forEach(s => s.classList.remove('platzieren'));
    S.doc.pages.forEach((_, i) => zeichneFelder(i));
    zeichneBand(); zeichneFuss();
  }
  function zeichneBand() {
    const b = $('vorschlagBand'); const n = offeneVorschlaege(S.doc);
    if (!n) { b.hidden = true; return; }
    b.hidden = false;
    b.innerHTML = `<span>🤖 <b>${n} Vorschl${n === 1 ? 'ag' : 'äge'} zu prüfen.</b><span class="lang"> Orange gestrichelt = noch nicht geprüft. Position, Bezeichnung und Art bitte kontrollieren.</span></span>
      <button class="knopf" data-alle>✓ Alle übernehmen</button><button class="knopf gefahr" data-weg>✕ Alle verwerfen</button>`;
    b.querySelector('[data-alle]').onclick = () => { S.doc.fields.forEach(f => f.geprueft = true); speichern(); zeichneModus(); toast('✓ Alle Vorschläge übernommen'); };
    b.querySelector('[data-weg]').onclick = async () => {
      if (!await frage('Vorschläge verwerfen?', `<p>${n} nicht geprüfte Felder werden entfernt. Selbst gesetzte und übernommene Felder bleiben.</p>`, 'Verwerfen')) return;
      S.doc.fields = S.doc.fields.filter(f => f.geprueft); S.sel = null; speichern(); zeichneModus();
    };
  }
  function zeichneFuss() {
    const fuss = $('edFuss'); const f = S.doc.fields.find(x => x.id === S.sel);
    if (S.modus === 'ausfuellen') {
      let html = `<div class="werkzeug"><span class="hinweis">✍️ In die Felder tippen und schreiben. Kästchen antippen zum Ankreuzen, Unterschriftsfeld antippen zum Unterschreiben. Gespeichert wird laufend; 💾 Speichern sichert zusätzlich als Datei.${S.doc.fields.length ? '' : ' Noch keine Felder — unter „Felder bearbeiten" setzen oder erkennen lassen.'}</span></div>`;
      if (f && f.type === 'qr') html += `<div class="eigenschaften"><label class="eig" style="flex:1">Inhalt des QR-Codes (Text oder Internetadresse)<input id="eigWert" value="${h(f.value || '')}"></label></div>`;
      fuss.innerHTML = html;
      if ($('eigWert')) $('eigWert').oninput = e => { f.value = e.target.value; speichern(); const el = document.querySelector(`.feld[data-id="${f.id}"] .qrbild`); if (el) el.innerHTML = f.value ? qrSvg(f.value) : ''; };
      return;
    }
    let html = `<div class="werkzeug"><span class="titel">Feld setzen:</span>${Object.entries(TYPEN).map(([k, t]) => `<button class="knopf${S.platzieren === k ? ' an' : ''}" data-t="${k}">${t.ico} ${t.name}</button>`).join('')}
      ${feldVorlagen().map(v => `<span class="eigene-art"><button class="knopf${S.platzieren === 'v:' + v.id ? ' an' : ''}" data-v="${h(v.id)}" title="Eigene Feldart">★ ${nm(v.name)}</button><button class="knopf klein" data-v-weg="${h(v.id)}" title="Eigene Feldart löschen" aria-label="Eigene Feldart löschen">✕</button></span>`).join('')}
      <button class="knopf" id="fussSeite">＋ Seite</button><button class="knopf" id="fussText">📄 Erkannter Text</button></div>`;
    if (S.platzieren) html += `<div class="werkzeug"><span class="hinweis">👆 Tippe jetzt auf die Stelle im Dokument. <button class="knopf klein" id="platzAbbr">Abbrechen</button></span></div>`;
    if (f) {
      html += `<div class="eigenschaften">
        ${!f.geprueft ? `<div class="ki-hinweis">🤖 Vorschlag der Erkennung — passt es? <button class="knopf klein blau" id="eigOk">✓ Passt</button></div>` : ''}
        <label class="eig" style="flex:1;min-width:160px">Bezeichnung<input id="eigLabel" value="${h(f.label || '')}"></label>
        <label class="eig">Art<select id="eigTyp">${Object.entries(TYPEN).map(([k, t]) => `<option value="${k}"${k === f.type ? ' selected' : ''}>${t.name}</option>`).join('')}</select></label>
        ${f.type === 'unterschrift' ? `<button class="knopf" id="eigUnterschr">✒️ ${f.value ? 'Neu unterschreiben' : 'Unterschreiben'}</button>${f.value ? '<button class="knopf" id="eigUsWeg">Unterschrift entfernen</button>' : ''}`
          : f.type === 'check' ? `<label class="eig eig-haken"><input type="checkbox" id="eigWertC"${f.value ? ' checked' : ''}> angekreuzt</label>`
          : f.type === 'datum' ? `<label class="eig">Inhalt<input type="date" id="eigWert" value="${h(f.value || '')}"></label>`
          : f.mehrzeilig && f.type === 'text' ? `<label class="eig" style="flex:1;min-width:160px">Inhalt (vorbelegt)<textarea id="eigWert" rows="2">${h(f.value || '')}</textarea></label>`
          : `<label class="eig" style="flex:1;min-width:160px">${f.type === 'qr' ? 'Inhalt des QR-Codes' : 'Inhalt (vorbelegt)'}<input id="eigWert" value="${h(f.value || '')}"></label>`}
        ${!['check', 'unterschrift', 'qr'].includes(f.type) ? `<label class="eig eig-gr" title="Schriftgröße in Punkt. Leer: passt sich dem Feld an.">Schrift (pt)<input type="number" id="eigGr" min="${GR_MIN}" max="${GR_MAX}" step="0.5" inputmode="decimal" placeholder="auto" value="${feldGr(f) || ''}"></label>` : ''}
        ${f.type === 'text' ? `<label class="eig eig-haken"><input type="checkbox" id="eigMz"${f.mehrzeilig ? ' checked' : ''}> mehrzeilig</label>` : ''}
        <button class="knopf" id="eigVorlage" title="Dieses Feld als eigene Feldart in „Feld setzen" merken">★ Als Feldart merken</button><button class="knopf" id="eigKopie" title="Feld kopieren">⧉ Kopie</button><button class="knopf gefahr" id="eigDel">🗑 Löschen</button></div>`;
    }
    // Kein Erklärsatz ohne gewähltes Feld (Klaus 2026-09-27: „erklärt sich von alleine").
    fuss.innerHTML = html;
    fuss.querySelectorAll('[data-t]').forEach(b => b.onclick = () => platzierenStart(b.dataset.t));
    fuss.querySelectorAll('[data-v]').forEach(b => b.onclick = () => platzierenStart('v:' + b.dataset.v));
    fuss.querySelectorAll('[data-v-weg]').forEach(b => b.onclick = () => vorlageLoeschen(b.dataset.vWeg));
    $('fussSeite').onclick = seiteDialog; $('fussText').onclick = erkannterText;
    if ($('platzAbbr')) $('platzAbbr').onclick = () => platzierenStart(S.platzieren);
    if (!f) return;
    const neu = () => { zeichneFelder(f.page); zeichneBand(); };
    if ($('eigOk')) $('eigOk').onclick = () => { f.geprueft = true; speichern(); neu(); zeichneFuss(); };
    $('eigLabel').oninput = e => { f.label = e.target.value; f.geprueft = true; speichern(); const t = document.querySelector(`.feld[data-id="${f.id}"] .etikett`); if (t) t.textContent = f.label || TYPEN[f.type].name; };
    $('eigLabel').onchange = () => { neu(); };
    $('eigTyp').onchange = e => {
      const alt = f.type; f.type = e.target.value; f.geprueft = true;
      if (f.type === 'check') { f.value = false; f.mehrzeilig = false; } else if (alt === 'check' || alt === 'unterschrift' || f.type === 'unterschrift') f.value = '';
      if (f.type === 'datum' && !/^\d{4}-\d{2}-\d{2}$/.test(f.value || '')) f.value = '';
      speichern(); neu(); zeichneFuss();
    };
    if ($('eigWert')) $('eigWert').oninput = e => { f.value = e.target.value; feldAnText(f); speichern(); neu(); };
    if ($('eigWertC')) $('eigWertC').onchange = e => { f.value = e.target.checked; speichern(); neu(); };
    if ($('eigUnterschr')) $('eigUnterschr').onclick = () => unterschreiben(f);
    if ($('eigUsWeg')) $('eigUsWeg').onclick = () => { f.value = ''; speichern(); neu(); zeichneFuss(); };
    if ($('eigGr')) $('eigGr').oninput = e => {
      const v = String(e.target.value).trim().replace(',', '.'), g = Number(v);
      if (v === '') delete f.gr; else if (Number.isFinite(g) && g >= GR_MIN && g <= GR_MAX) f.gr = Math.round(g * 2) / 2; else return;   // Zwischenstand beim Tippen (z. B. „1“ auf dem Weg zu „14“) nicht übernehmen
      f.geprueft = true; feldAnText(f); speichern(); neu();
    };
    if ($('eigMz')) $('eigMz').onchange = e => { f.mehrzeilig = e.target.checked; feldAnText(f); speichern(); neu(); zeichneFuss(); };
    $('eigVorlage').onclick = () => vorlageMerken(f);
    $('eigKopie').onclick = () => { const n = Object.assign({}, f, { id: uid(), y: clamp(f.y + f.h + 0.6, 0, 100 - f.h), geprueft: true, herkunft: 'hand' }); S.doc.fields.push(n); S.sel = n.id; speichern(); zeichneFelder(f.page); zeichneFuss(); };
    $('eigDel').onclick = () => feldLoeschen(f);
  }
  /* Unterschrift mit Stift oder Finger. Gespeichert als PNG (durchsichtig,
     auf die Striche zugeschnitten) — im PDF wird sie als Bild eingesetzt. */
  function unterschreiben(f) {
    dialog(`<h2>✒️ ${f.label ? nm(f.label) : 'Unterschrift'}</h2>
      <p class="hinweis">Mit dem Stift oder dem Finger in das Feld schreiben.</p>
      <canvas class="us-flaeche" id="usFlaeche"></canvas>
      <div class="zeile"><button class="knopf" data-neu>Löschen</button><button class="knopf" data-x>Abbrechen</button><button class="knopf rot" data-ok>✓ Übernehmen</button></div>`,
      (d, zu) => {
        const c = d.querySelector('#usFlaeche'), dpr = Math.min(window.devicePixelRatio || 1, 3);
        const breite = Math.min(d.clientWidth - 8, 720), hoehe = Math.round(breite / Math.max(2, Math.min(6, f.w / f.h * S.doc.pages[f.page].w / S.doc.pages[f.page].h)));
        c.style.width = breite + 'px'; c.style.height = Math.max(120, hoehe) + 'px';
        c.width = Math.round(breite * dpr); c.height = Math.round(Math.max(120, hoehe) * dpr);
        const x = c.getContext('2d'); x.scale(dpr, dpr); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#0b1a52';
        let zieht = false, letzte = null, striche = 0;
        const pos = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        c.addEventListener('pointerdown', e => { e.preventDefault(); zieht = true; letzte = pos(e); try { c.setPointerCapture(e.pointerId); } catch (_) {} x.beginPath(); x.arc(letzte[0], letzte[1], 1.1, 0, 7); x.fillStyle = '#0b1a52'; x.fill(); striche++; });
        c.addEventListener('pointermove', e => {
          if (!zieht) return; e.preventDefault();
          const pts = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
          for (const ev of pts.length ? pts : [e]) {
            const p = pos(ev); const druck = ev.pointerType === 'pen' && ev.pressure > 0 ? ev.pressure : 0.5;
            x.lineWidth = 1.2 + druck * 2.6; x.beginPath(); x.moveTo(letzte[0], letzte[1]); x.lineTo(p[0], p[1]); x.stroke(); letzte = p;
          }
        });
        const ende = () => { zieht = false; };
        c.addEventListener('pointerup', ende); c.addEventListener('pointercancel', ende);
        d.querySelector('[data-neu]').onclick = () => { x.clearRect(0, 0, c.width, c.height); striche = 0; };
        d.querySelector('[data-x]').onclick = zu;
        d.querySelector('[data-ok]').onclick = () => {
          f.value = striche ? zuschneiden(c) : ''; f.geprueft = true; speichern(); zu();
          zeichneFelder(f.page); zeichneBand(); zeichneFuss();
        };
      });
  }
  function zuschneiden(c) {
    const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) if (d[(y * c.width + i) * 4 + 3] > 8) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return '';
    const r = 6, w = x1 - x0 + 1 + 2 * r, hh = y1 - y0 + 1 + 2 * r;
    const o = document.createElement('canvas'); o.width = w; o.height = hh;
    o.getContext('2d').drawImage(c, x0 - r, y0 - r, w, hh, 0, 0, w, hh);
    return o.toDataURL('image/png');
  }
  function feldLoeschen(f) {
    const i = S.doc.fields.indexOf(f); if (i < 0) return;
    S.doc.fields.splice(i, 1); S.sel = null; speichern(); zeichneFelder(f.page); zeichneBand(); zeichneFuss();
    toast('🗑 Feld „' + (f.label || TYPEN[f.type].name) + '" gelöscht', { text: 'Rückgängig', tun: () => { S.doc.fields.splice(i, 0, f); S.sel = f.id; speichern(); zeichneFelder(f.page); zeichneBand(); zeichneFuss(); } });
  }
  function erkannterText() {
    const t = S.doc.pages.map((p, i) => p.text ? `— Seite ${i + 1} —\n${p.text}` : '').filter(Boolean).join('\n\n');
    dialog(`<h2>📄 Erkannter Text</h2>${t ? `<textarea readonly>${h(t)}</textarea>` : `<p class="hinweis">Noch kein Text erkannt.${wegAus('kiErkennen') ? '' : ' Den Text liefert die KI-Erkennung (🤖 Felder erkennen → mit KI).'}</p>`}
      <div class="zeile">${t ? '<button class="knopf" data-k>Kopieren</button>' : ''}<button class="knopf rot" data-x>Schließen</button></div>`, (d, zu) => {
      d.querySelector('[data-x]').onclick = zu;
      if (d.querySelector('[data-k]')) d.querySelector('[data-k]').onclick = () => navigator.clipboard.writeText(t).then(() => toast('📋 kopiert')).catch(() => { d.querySelector('textarea').select(); document.execCommand('copy'); toast('📋 kopiert'); });
    });
  }

  /* ---------- Seite anhängen ---------- */
  /* Angehängt wird an das Dokument, das beim Start offen war (1.2.5). Vorher rechnete das Anhängen mit den Bytes von A und
     schrieb nach mehreren Wartestellen unter S.doc.id — wer inzwischen B geöffnet hatte, fand danach A unter B, B war verloren.
     Jetzt: Kennung am Anfang festhalten, unmittelbar vor dem Schreiben prüfen; ein Anhang nach dem anderen. */
  let _anhangFuer = null, _anhangKette = Promise.resolve(), _anhangSchreibt = null;
  const anhangHier = id => !!(S.doc && S.doc.id === id);
  function seiteDialog() {
    dialog(`<h2>＋ Seite anhängen</h2><p class="hinweis">Die neuen Seiten kommen hinter Seite ${S.doc.pages.length}. Vorhandene Felder bleiben, wo sie sind.</p>
      <button class="wahl" data-d><b>📄 PDF oder Bild wählen</b><span>eine oder mehrere Dateien</span></button>
      <button class="wahl" data-k><b>📷 Seite fotografieren</b></button>
      <div class="zeile"><button class="knopf" data-x>Abbrechen</button></div>`, (d, zu) => {
      d.querySelector('[data-x]').onclick = zu;
      d.querySelector('[data-d]').onclick = () => { zu(); _anhangFuer = S.doc.id; $('inAnhang').click(); };
      d.querySelector('[data-k]').onclick = () => { zu(); scanStarten('anhang', 'kamera'); };
    });
  }
  async function dateienAnhaengen(files, id) {
    id = id || (S.doc && S.doc.id); if (!id) return;
    const teile = [];
    for (const f of Array.from(files || [])) {
      try { if (istPdf(f)) teile.push(new Uint8Array(await f.arrayBuffer())); else if (istBild(f)) teile.push(await EX.bilderZuPdf([await bildNormalisieren(f)])); }
      catch (e) { toast('⚠️ ' + f.name + ': ' + (e.message || e)); }
    }
    if (teile.length) await seitenAnhaengen(teile, id);
  }
  /* sonst(grund): was geschieht, wenn nichts angehängt werden kann ('anderes' Dokument offen, 'zu', 'fehler') — ohne: nur melden */
  function seitenAnhaengen(teile, id, sonst) {
    const lauf = _anhangKette.then(() => anhangLauf(teile, id, sonst));
    _anhangKette = lauf.catch(() => {});
    return lauf;
  }
  async function anhangLauf(teile, id, sonst) {
    let geschrieben = false;
    const abgebrochen = () => sonst ? sonst(S.doc ? 'anderes' : 'zu') : toast(S.doc ? 'Anhängen abgebrochen: Es ist inzwischen ein anderes Dokument offen.' : 'Anhängen abgebrochen: Das Dokument ist nicht mehr offen.');
    try {
      const { PDFDocument } = PDFLib;
      for (;;) {
        if (!anhangHier(id)) return await abgebrochen();
        const bytes = S.bytes;
        const basis = await PDFDocument.load(bytes, { ignoreEncryption: true });
        for (const t of teile) { const q = await PDFDocument.load(t, { ignoreEncryption: true }); const kopien = await basis.copyPages(q, q.getPageIndices()); kopien.forEach(p => basis.addPage(p)); }
        const neu = await basis.save(); WFP.dateiPasst(neu);
        const pdf = await pdfjsLib.getDocument({ data: neu.slice(0) }).promise;
        const info = await seitenInfo(pdf), weg = await WFP.PdfRein.erledigt(S.doc, neu);
        // Ab hier bis zum Schreiben kein await mehr
        if (!anhangHier(id)) { pdf.destroy(); return await abgebrochen(); }
        if (S.bytes !== bytes) { pdf.destroy(); continue; }   // die Datei hat sich inzwischen geändert: auf dem neuen Stand noch einmal rechnen
        const alt = S.doc.pages.length;
        const mitNeuen = seiten => seiten.map((p, i) => Object.assign({}, info[i], { text: p.text })).concat(info.slice(alt));
        const schreiben = (async () => {
          angehaengtZaehlen(id); await DB.putFile(id, neu); geschrieben = true; angehaengtZaehlen(id);
          for (const x of S.docs) if (x.id === id) befundUeberholt(x);
          if (anhangHier(id)) {
            befundUeberholt(S.doc); S.doc.pages = mitNeuen(S.doc.pages); S.bytes = neu; for (const x of S.docs) if (x.id === id) WFP.PdfRein.vermerken(x, neu, weg); if (WFP.PdfRein.vermerken(S.doc, neu, weg)) edPruefungZeigen();
            if (S.pdf) { try { S.pdf.destroy(); } catch (_) {} }
            S.pdf = pdf; await speichernJetzt();
          } else {   // während des Schreibens gewechselt: die Seitenzahl gehört trotzdem zur Datei
            pdf.destroy(); await WFP.dbAendern(DB, 'docs', id, d => { d.pages = mitNeuen(d.pages); befundUeberholt(d); WFP.PdfRein.vermerken(d, neu, weg); });
          }
        })();
        _anhangSchreibt = schreiben.catch(() => {});
        try { await schreiben; } finally { _anhangSchreibt = null; }
        markeErneuern(id);
        toast('＋ ' + (info.length - alt) + ' Seite(n) angehängt');
        if (!anhangHier(id)) return;
        zeichneSeiten();
        setTimeout(() => { const el = document.querySelector(`.seite[data-i="${alt}"]`); if (el) el.scrollIntoView({ behavior: 'smooth' }); }, 60);
        return;
      }
    } catch (e) {
      if (sonst && !geschrieben) { console.error(e); try { await sonst('fehler'); return; } catch (_) {} }
      const satz = WFP.fehlerSatz(e); toast(satz === WFP.zuGross ? '⚠️ ' + satz : '⚠️ Anhängen fehlgeschlagen: ' + satz);
    }
  }

  /* ---------- Zuschneiden (Klaus 2026-10-06) ----------
     „Es soll nur ein Button hinzukommen, zuschneiden. Und dann kann man das Dokument
     zuschneiden, ausrichten und auf die Größe anpassen, die gewünscht ist."
     Jede Seite des offenen Dokuments wird als Bild gezeichnet und im Scanner geöffnet
     (Ecken ziehen, drehen, Seitengröße). „Übernehmen" speichert ein ZWEITES Dokument
     „<Name> (zugeschnitten)" im selben Ordner; das Original bleibt, wie es war (Klaus
     2026-10-06: „Originaldokument sollte dabei als Original bleiben"). Die Felder werden
     kopiert; sie stehen in Prozent der Seite, ob sie noch sitzen, sagt der Hinweis danach. */
  const ZUSCHNITT_KANTE = 2400;
  async function seiteZuschneiden() {
    if (!S.doc || !S.pdf) return;
    await speichernJetzt();
    const doc = S.doc, pdf = S.pdf;
    const fb = fortschritt('Seiten werden vorbereitet');
    const dateien = [];
    try {
      for (let n = 1; n <= pdf.numPages; n++) {
        fb.setze((n - 1) / pdf.numPages, 'Seite ' + n + ' von ' + pdf.numPages);
        const p = await pdf.getPage(n); const v1 = p.getViewport({ scale: 1 });
        const vp = p.getViewport({ scale: ZUSCHNITT_KANTE / Math.max(v1.width, v1.height) });
        const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        await p.render({ canvasContext: g, viewport: vp }).promise;
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
        dateien.push(new File([blob], doc.name + ' - Seite ' + String(n).padStart(2, '0') + '.jpg', { type: 'image/jpeg' }));
      }
    } catch (e) { fb.zu(); toast('⚠️ ' + (e.message || e)); return; }
    fb.zu();
    window.__wfpdfZuschnitt = { seiten: dateien.length };
    return WFP.Scanner.oeffnen({ titel: 'Zuschneiden', fertigText: 'Übernehmen', dateien, name: doc.name,
      toast, dialog, frage, fortschritt, laden, ablegen: null,
      fertig: async bytes => {
        // Das Original bleibt unberührt; der Zuschnitt wird ein ZWEITES Dokument im selben
        // Ordner, gleich gespeichert, mit frischem Vorschaubild (Klaus 2026-10-06).
        const name = doc.name + ' (zugeschnitten)';
        const neu = await neuesDok(name, bytes, 'zuschnitt', doc.folderId);
        const vorher = (doc.fields || []).length;
        neu.fields = (doc.fields || []).filter(f => f.page < neu.pages.length)
          .map(f => Object.assign({}, f, { id: uid() }));
        if (kamVonAussen(doc)) neu.vonAussen = true;
        if (doc.pruefung) neu.pruefung = doc.pruefung;   // derselbe Inhalt, derselbe Befund
        await DB.put('docs', neu);
        window.__wfpdfZuschnitt.fertig = { id: neu.id, original: doc.id, seiten: neu.pages.length, felder: neu.fields.length };
        await oeffneDok(neu.id);
        const weg = vorher - neu.fields.length;
        toast('✂️ Zugeschnitten und als neues Dokument gespeichert — das Original bleibt'
          + (neu.fields.length ? '. Bitte prüfen, ob die Felder noch sitzen' + (weg ? ' (' + weg + ' auf entfernten Seiten weggelassen)' : '') : ''));
      } });
  }

  /* ---------- Erkennung ---------- */
  const JE_AUFTRAG = '<p class="hinweis">Diese Frage kommt bei jedem Auftrag. Ohne Bestätigung verlässt nichts das Gerät.</p>';
  // Maske der Hülle (Pro-App) für Text, der an eine KI geht: WFP.kiMaske = { verdecken }, Beschreibung bei kiUebersetzer. Ohne sie (Web-Version) geht Text im Klartext.
  const kiMaske = () => (window.WFP && WFP.kiMaske) || null;
  async function erkennenDialog(ids) {
    const mehrere = ids.length > 1;
    const namen = {};
    if (mehrere) for (const id of ids) { try { const d = S.doc && S.doc.id === id ? S.doc : await DB.get('docs', id); namen[id] = d && d.name; } catch (_) {} }
    const a = ER.ANBIETER[EINST.anbieter];
    dialog(`<h2>🤖 Formularfelder erkennen</h2>
      ${mehrere ? `<p><b>In welchen Dokumenten?</b> Tippe die an, die erkannt werden sollen${wegAus('kiErkennen') ? '.' : ' — nur diese gehen an die KI.'} <button class="knopf klein" data-alle>Alle</button></p><div class="erk-liste">${ids.map(id => `<label class="erk-dok"><input type="checkbox" data-dok="${h(id)}"> ${nm(namen[id] || id)}</label>`).join('')}</div><p class="hinweis" data-zahl>Noch kein Dokument gewählt.</p>` : ''}
      <p>Erkannte Felder sind <b>Vorschläge</b>: sie erscheinen orange gestrichelt, bis du sie prüfst. Noch nicht geprüfte Vorschläge aus einem früheren Durchgang werden dabei ersetzt.</p>
      <button class="wahl" data-off><b>🔍 Ohne Internet erkennen</b><span>Findet Linien, Eingabe-Rahmen, graue Eingabeflächen und Kästchen im Seitenbild. Bei digitalen PDFs kommt die Beschriftung aus dem Text daneben.</span></button>
      ${wegAus('kiErkennen') ? '' : `<button class="wahl" data-ki><b>🤖 Mit KI erkennen — ${h(a.label)}</b><span>${kiBereit()
        ? `Jede Seite geht als Bild <b>unverdeckt</b> an ${h(a.label)}, mit den offline gefundenen Stellen nummeriert markiert. Die KI benennt sie, sortiert Falsches aus und ergänzt Fehlendes. Die Positionen der markierten Stellen bleiben exakt.`
        : 'Noch kein Schlüssel eingetragen — tippen, um ihn in den Einstellungen einzutragen.'}</span></button>`}
      <div class="zeile"><button class="knopf" data-x>Abbrechen</button></div>`, (d, zu) => {
      d.querySelector('[data-x]').onclick = zu;
      const gewaehlt = () => mehrere ? [...d.querySelectorAll('[data-dok]')].filter(c => c.checked).map(c => c.dataset.dok) : ids;
      if (mehrere) {
        const zahl = () => { const n = gewaehlt().length; d.querySelector('[data-zahl]').textContent = n ? n + ' von ' + ids.length + ' Dokumenten gewählt.' : 'Noch kein Dokument gewählt.'; d.querySelectorAll('[data-off],[data-ki]').forEach(b => { b.disabled = !n; }); };
        d.querySelectorAll('[data-dok]').forEach(c => c.onchange = zahl);
        d.querySelector('[data-alle]').onclick = () => { const alle = gewaehlt().length < ids.length; d.querySelectorAll('[data-dok]').forEach(c => c.checked = alle); zahl(); };
        zahl();
      }
      d.querySelector('[data-off]').onclick = () => { const w = gewaehlt(); if (!w.length) return toast('Kein Dokument gewählt.'); zu(); erkenneViele(w, false); };
      if (d.querySelector('[data-ki]')) d.querySelector('[data-ki]').onclick = async () => {
        const w = gewaehlt(); if (!w.length) return toast('Kein Dokument gewählt.');
        ids = w; zu();
        if (!kiBereit()) { einstellungen(); return; }
        // Ein Bild lässt sich nicht verdecken: gefragt wird bei jedem Auftrag, einmal (1.2.14; vorher je Anbieter einmal für immer)
        if (!await frage('Seiten als Bild an die KI senden?', `<p>${mehrere ? `Die Seiten der <b>${ids.length}</b> gewählten Dokumente` : 'Die Seiten dieses Dokuments'} gehen als Bild <b>unverdeckt</b> an <b>${h(a.label)}</b> (Verarbeitung: ${h(a.region)}). Alles, was darauf zu sehen ist, geht mit.</p>${JE_AUFTRAG}`, 'Senden')) return;
        erkenneViele(ids, true);
      };
    });
  }
  /* Was die Erkennung an einem Dokument gefunden hat, in einen anderen Stand DESSELBEN Dokuments eintragen (1.2.6): die Erkennung dauert,
     inzwischen kann es geschlossen, neu geöffnet oder geändert worden sein. vorher = { fields, pages } beim Start, d = das bearbeitete Objekt.
     Übernommen werden neue Vorschläge, neu gelesene Inhalte leerer Felder und Seitentext; alte, weiter ungeprüfte Vorschläge fallen weg.
     Alles andere bleibt, wie es im anderen Stand steht. */
  const vermerkeEintragen = (x, liste) => { for (const v of (liste || []).slice()) WFP.Reinigung.vermerken(x, [v], v.weg, v.zeit); };
  function erkanntesEintragen(vorher, d) {
    const alt = new Map(vorher.fields.map(f => [f.id, f])), stand = new Map(d.fields.map(f => [f.id, f])), zeit = d.updatedAt;
    const leer = f => f.value == null || f.value === '' || f.value === false;
    return x => {
      x.fields = (x.fields || []).filter(f => f.geprueft || !alt.has(f.id) || stand.has(f.id));
      for (const f of x.fields) { const n = stand.get(f.id), a = alt.get(f.id); if (n && a && leer(f) && leer(a) && !leer(n)) { f.value = n.value; if (n.decken) { f.decken = n.decken; f.gedruckt = n.gedruckt; } if (n.mehrzeilig) f.mehrzeilig = true; } }
      const da = new Set(x.fields.map(f => f.id));
      for (const f of d.fields) if (!alt.has(f.id) && !da.has(f.id)) x.fields.push(Object.assign({}, f));
      (x.pages || []).forEach((p, i) => { const t = (d.pages[i] || {}).text; if (t && t !== (vorher.pages[i] || {}).text) p.text = t; });
      vermerkeEintragen(x, d.kiEntfernt);
      if ((x.updatedAt || '') < zeit) x.updatedAt = zeit;
    };
  }
  async function erkenneViele(ids, mitKi) {
    if (mitKi && wegAus('kiErkennen')) return toast(WEG_AUS);
    const fb = fortschritt(mitKi ? 'KI erkennt Felder …' : 'Felder werden erkannt …');
    let gesamt = 0; const fehler = [];
    const rein = mitKi ? kiReiniger('erkennung') : null;
    for (let k = 0; k < ids.length; k++) {
      const offen = S.doc && S.doc.id === ids[k];
      try {
        const d = offen ? S.doc : await DB.get('docs', ids[k]); const b = offen ? S.bytes : await DB.getFile(ids[k]);
        await ganzesDok(d, b);   // aus der Datenbank gelesen: dort können Felder und Seiten fehlen
        const vorher = structuredClone({ fields: d.fields, pages: d.pages });
        const r = await erkenneDok(d, b, mitKi && rein.st.ok, (a, t, b) => fb.setze((k + a) / ids.length, (ids.length > 1 ? `Dokument ${k + 1}/${ids.length} · ` : '') + t, b == null ? undefined : (k + b) / ids.length), rein);
        gesamt += r.neu; if (r.fehler) fehler.push(d.name + ': ' + r.fehler);
        if (S.doc !== d) await WFP.dokSetzen(S, DB, ids[k], erkanntesEintragen(vorher, d));   // nicht (mehr) im Editor
      } catch (e) { fehler.push(String(e.message || e)); }
    }
    /* Erst zeichnen (Vorschlags-Band), DANN den Balken schließen, dann speichern: sonst stand nach dem Balken einen Augenblick
       lang kein Band da — seit die Texterkennung beim Öffnen parallel läuft, lang genug für e2e.mjs (Befund M5, 2026-12-10). */
    const offenesDok = S.doc && ids.includes(S.doc.id);
    if (offenesDok) { S.modus = 'bearbeiten'; zeichneModus(); }
    fb.zu();
    if (offenesDok) await speichernJetzt(); else ladeBibliothek();
    if (fehler.length) dialog(`<h2>Hinweise zur Erkennung</h2><ul>${fehler.map(x => '<li>' + h(x) + '</li>').join('')}</ul><p class="hinweis">Was offline gefunden wurde, ist trotzdem eingetragen.</p><div class="zeile"><button class="knopf rot" data-x>OK</button></div>`, (d, zu) => d.querySelector('[data-x]').onclick = zu);
    toast(gesamt ? `🤖 ${gesamt} Feld${gesamt === 1 ? '' : 'er'} vorgeschlagen — bitte prüfen` : 'Keine neuen Felder gefunden. Felder lassen sich von Hand setzen.');
    if (gesamt) hops();
  }
  function typAusLabel(f) {
    const l = (f.label || '').toLowerCase();
    if (f.type !== 'text') return f.type;
    if (/unterschrift|signatur|signature/.test(l)) return 'unterschrift';
    if (/datum|geburtstag|geb\.|date\b/.test(l)) return 'datum';
    if (/kunden\s*-?\s*(nr|nummer)|\bkd\.?\s*-?\s*nr|kundennr/.test(l)) return 'kdnr';
    if (/artikel\s*-?\s*(nr|nummer)|\bart\.?\s*-?\s*nr|artikelnr/.test(l)) return 'artnr';
    if (/e-?mail/.test(l)) return 'email';
    if (/telefon|\btel\b|tel\.|handy|mobil|phone|fax/.test(l)) return 'tel';
    if (/internet|webseite|homepage|url\b|www/.test(l)) return 'url';
    return 'text';
  }
  // Was schon IN einem erkannten Feld steht, wird zum Feldwert; die Hintergrundfarbe
  // deckt den gedruckten Text später ab, damit sich nichts doppelt überlagert.
  function inhaltUebernehmen(felder, items, ctx, W, H) {
    for (const f of felder) {
      const px = Math.max(0, Math.round(f.x / 100 * W)), py = Math.max(0, Math.round(f.y / 100 * H));
      const pw = Math.max(1, Math.round(f.w / 100 * W)), ph = Math.max(1, Math.round(f.h / 100 * H));
      let img; try { img = ctx.getImageData(px, py, Math.min(pw, W - px), Math.min(ph, H - py)); } catch (_) { continue; }
      const dd = img.data, iw = img.width, ih = img.height;
      if (f.type === 'check') {
        let dunkel = 0, n = 0; const r = Math.round(Math.min(iw, ih) * 0.22);
        for (let y = r; y < ih - r; y++) for (let x = r; x < iw - r; x++) { const i = (y * iw + x) * 4; n++; if (dd[i] * 0.3 + dd[i + 1] * 0.59 + dd[i + 2] * 0.11 < 110) dunkel++; }
        if (n && dunkel / n > 0.08) f.angekreuzt = true;
        continue;
      }
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let i = 0; i < dd.length; i += 16) { const l = dd[i] * 0.3 + dd[i + 1] * 0.59 + dd[i + 2] * 0.11; if (l > 150) { sr += dd[i]; sg += dd[i + 1]; sb += dd[i + 2]; n++; } }
      const hex = v => ('0' + Math.round(v).toString(16)).slice(-2);
      if (n) f.decken = '#' + hex(sr / n) + hex(sg / n) + hex(sb / n);
      if (typeof f.inhalt === 'string' && f.inhalt) continue;       // KI hat schon gelesen
      const lab = String(f.label || '').toLowerCase().replace(/[:\s]+$/, '');
      const drin = items.filter(t => t.str.trim() && t.x + t.w / 2 > f.x && t.x + t.w / 2 < f.x + f.w && t.y + t.h / 2 > f.y && t.y + t.h / 2 < f.y + f.h
        && t.str.trim().toLowerCase().replace(/[:\s]+$/, '') !== lab
        && !/:\s*$/.test(t.str.replace(/[_.…]{3,}/g, '')));   // „Ausweis-Nr.:" und „Aktenzeichen: ____" sind Beschriftungen, kein Eintrag
      if (!drin.length) continue;
      drin.sort((a, b) => Math.abs(a.y - b.y) > a.h * 0.5 ? a.y - b.y : a.x - b.x);
      let txt = '', letzt = null;
      for (const t of drin) { txt += letzt ? (Math.abs(t.y - letzt.y) > letzt.h * 0.5 ? '\n' : ' ') : ''; txt += t.str.trim(); letzt = t; }
      f.inhalt = txt.replace(/ +/g, ' ').trim();
      if (/^\p{L}$/u.test(f.inhalt)) delete f.inhalt;   // ein einzelner Buchstabe (Wappen, Logo) ist kein Eintrag
    }
  }

  /* Das Bild, das zur KI geht: eine KOPIE der Seite, versteckter Text darin zugedeckt (blasser Text
     wäre für die KI lesbar), Bild-Metadaten heraus. Gibt {url, liste} — liste für den Vermerk. */
  async function kiSeitenBild(p, vp, c, kand, seite) {
    const RE = WFP.Reinigung, liste = [];
    const k = document.createElement('canvas'); k.width = c.width; k.height = c.height;
    const kx = k.getContext('2d', { willReadFrequently: true }); kx.drawImage(c, 0, 0);
    try {
      const img = kx.getImageData(0, 0, k.width, k.height);
      const tc = await p.getTextContent();
      for (const t of tc.items) {
        if (!t.str || !t.str.trim()) continue;
        const tr = pdfjsLib.Util.transform(vp.transform, t.transform);
        if (Math.abs(Math.atan2(tr[1], tr[0])) > 0.05) continue;   // schräger Text: nicht beurteilt (Grenze)
        const st = { s: t.str, x: tr[4] / vp.scale, y: tr[5] / vp.scale, w: t.width, fh: Math.hypot(tr[2], tr[3]) / vp.scale };
        const g = RE.versteckt(st, img, vp.scale);
        if (g) { liste.push({ seite, text: t.str, grund: g }); RE.zudecken(img, st, vp.scale); }
      }
      if (liste.length) kx.putImageData(img, 0, 0);
    } catch (_) {}
    const m = RE.datenAdresseOhneMeta(ER.markiertesBild(k, kand));
    m.entfernt.forEach(e => liste.push({ seite, text: e.art + ' (' + e.bytes + ' Byte)', grund: 'meta' }));
    k.width = k.height = 0;
    return { url: m.url, liste };
  }
  async function erkenneDok(d, bytes, mitKi, melde, rein) {
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
    d.fields = d.fields.filter(f => f.geprueft);           // alte, ungeprüfte Vorschläge ersetzen
    let neu = 0, fehler = '';
    const belegtWeg = [];
    const seiten = Math.min(pdf.numPages, 40);
    for (let i = 0; i < seiten; i++) {
      melde(i / seiten, `Seite ${i + 1} von ${pdf.numPages}`);
      const p = await pdf.getPage(i + 1); const v1 = p.getViewport({ scale: 1 });
      const vp = p.getViewport({ scale: 1400 / v1.width });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      await p.render({ canvasContext: x, viewport: vp }).promise;
      // Textebene einmal lesen (Beschriftungen, Inhalt, „schon belegt“)
      let tc = null, items = [];
      try {
        tc = await p.getTextContent();
        items = tc.items.map(t => {
          const tr = pdfjsLib.Util.transform(vp.transform, t.transform); const fh = Math.hypot(tr[2], tr[3]);
          return { str: t.str, x: tr[4] / c.width * 100, y: (tr[5] - fh) / c.height * 100, w: t.width * vp.scale / c.width * 100, h: fh / c.height * 100 };
        });
      } catch (_) {}
      const seitenBild = x.getImageData(0, 0, c.width, c.height);
      // Schon belegte Kandidaten (ausgefüllt, Überschrift, unterstrichener Text, grauer Hinweis, Logo/Bild) werden kein Feld
      // und gehen auch nicht als Kandidat an die KI (Klaus 2026-11-03)
      const ohneBelegte = liste => {
        const its = d.uebersetzung ? [] : items;
        inhaltUebernehmen(liste, its, x, c.width, c.height);
        return liste.filter(f => { const g = ER.schonBelegt(f, its, seitenBild, f.inhalt); if (g) belegtWeg.push(g); return !g; });
      };
      let felder = EINST.linien !== false ? ohneBelegte(ER.linienErkennung(seitenBild)) : [];
      if (mitKi) {
        try {
          // Kandidaten nummeriert ins Bild — schon geprüfte Felder nicht noch einmal fragen
          const iouV = (a, b) => { const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); const s = ix * iy; return s / (a.w * a.h + b.w * b.h - s || 1); };
          const alt = d.fields.filter(f => f.page === i);
          const kand = (EINST.linien !== false ? felder : ohneBelegte(ER.linienErkennung(seitenBild)))
            .filter(k => !alt.some(v => iouV(v, k) > 0.25)).slice(0, 150);
          melde((i + 0.1) / seiten, `Seite ${i + 1} von ${pdf.numPages} · KI liest die Seite …`, (i + 0.95) / seiten);
          const sicher = await kiSeitenBild(p, vp, c, kand, i + 1);
          if (rein && !(await rein.halt(d, sicher.liste))) { mitKi = false; throw new Error('Senden abgebrochen — versteckter Text gefunden, nichts ging an die KI'); }
          const antwort = await ER.kiAnfrage(kiCfg(), sicher.url, ER.promptMitKandidaten(kand));
          const r = ER.kiAuswerten(antwort, { w: c.width, h: c.height });
          if (r.text && d.pages[i]) d.pages[i].text = r.text;
          felder = ER.zusammenfuehren(r.felder, kand, r.kein);
        } catch (e) { const m = String(e.message || e); fehler = (fehler ? fehler + ' · ' : '') + 'Seite ' + (i + 1) + ': ' + m; if (/401|Schlüssel/.test(m)) mitKi = false; }
      }
      // Beschriftung aus der Textebene (digitale PDFs)
      try {
        if (!tc) throw new Error('keine Textebene');
        ER.beschrifte(felder, items);
        // Übersetztes Dokument: unter der Übersetzung liegt der Originaltext abgedeckt —
        // er ist kein Inhalt eines Feldes und darf nicht als Eintrag gelesen werden.
        if (d.uebersetzung) { felder.forEach(f => { delete f.inhalt; delete f.angekreuzt; }); items.length = 0; }
        inhaltUebernehmen(felder, items, x, c.width, c.height);
        felder = felder.filter(f => { const g = ER.schonBelegt(f, items, seitenBild, f.inhalt); if (g) belegtWeg.push(g); return !g; });
        // schon vorhandene, noch leere Felder lesen ihren Inhalt ebenfalls
        const leer = d.fields.filter(f => f.page === i && f.type !== 'unterschrift' && f.type !== 'qr' && !f.value);
        inhaltUebernehmen(leer, items, x, c.width, c.height);
        for (const f of leer) {
          if (f.type === 'check') { if (f.angekreuzt) f.value = true; }
          else if (f.inhalt) { f.value = f.gedruckt = f.inhalt; f.decken = f.decken || '#ffffff'; if (f.inhalt.includes('\n')) f.mehrzeilig = true; }
          else { delete f.decken; delete f.gedruckt; }
          delete f.inhalt; delete f.angekreuzt;
        }
        if (!d.pages[i].text && items.length) d.pages[i].text = tc.items.map(t => t.str + (t.hasEOL ? '\n' : ' ')).join('').trim();
      } catch (_) {}
      const iou = (a, b) => { const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); const s = ix * iy; return s / (a.w * a.h + b.w * b.h - s || 1); };
      const vorhanden = d.fields.filter(f => f.page === i);
      let nr = 0;
      for (const f of felder) {
        if (vorhanden.some(v => iou(v, f) > 0.25)) continue;
        // Frei gesetzte KI-Felder, die ein schon vorhandenes Feld doppeln, fallen weg:
        // gleiche Bezeichnung auf derselben Seite, oder dicht daneben/darüber (dann traf die KI die Beschriftung)
        const norm = t => String(t || '').toLowerCase().replace(/[^a-zäöüß0-9]+/g, '');
        if (f.quelle === 'ki' && !f.eingerastet && vorhanden.concat(felder.filter(g => g !== f && (g.quelle !== 'ki' || g.eingerastet))).some(v => {
          if (f.label && norm(f.label) === norm(v.label) && (v.type === 'check') === (f.type === 'check')) return true;
          const mx = (f.x + f.w / 2) - (v.x + v.w / 2), my = (f.y + f.h / 2) - (v.y + v.h / 2);
          if (f.type === 'check' || v.type === 'check') return f.type === v.type && Math.abs(mx) < 2 && Math.abs(my) < 1.5;
          const ov = Math.min(f.x + f.w, v.x + v.w) - Math.max(f.x, v.x);
          return ov > 0.5 * Math.min(f.w, v.w) && Math.abs(my) < 2.5;
        })) continue;
        nr++;
        const typ = typAusLabel(f);
        vorhanden.push(f);
        d.fields.push({ id: uid(), page: i, type: typ, label: f.label || (typ === 'check' ? 'Kästchen ' : 'Feld ') + (i + 1) + '.' + nr,
          x: f.x, y: f.y, w: f.w, h: f.h, value: typ === 'check' ? false : '', mehrzeilig: typ === 'text' && f.h > 4.5,
          herkunft: f.quelle === 'ki' ? 'ki' : 'erkennung', geprueft: false });
        const nf = d.fields[d.fields.length - 1];
        if (typ === 'check') { if (f.inhalt === true || f.angekreuzt) nf.value = true; }
        else if (typeof f.inhalt === 'string' && f.inhalt && typ !== 'unterschrift') { nf.value = nf.gedruckt = f.inhalt; nf.decken = f.decken || '#ffffff'; if (f.inhalt.includes('\n')) nf.mehrzeilig = true; }
        neu++;
      }
    }
    if (pdf.numPages > seiten) fehler = (fehler ? fehler + ' · ' : '') + `nur die ersten ${seiten} von ${pdf.numPages} Seiten untersucht`;
    try { pdf.destroy(); } catch (_) {}
    d.updatedAt = jetzt();
    window.__wfpdfBelegtWeg = belegtWeg;
    return { neu, fehler, belegtWeg: belegtWeg.length };
  }

  /* ---------- Export ---------- */
  // Seitengröße nennen: ausgedruckt soll ein Brief so groß sein wie das Papier
  function formatText(d) {
    const p = d && d.pages && d.pages[0]; if (!p) return '';
    const mm = v => Math.round(v / 72 * 25.4);
    const w = mm(p.w), hh = mm(p.h), a4 = (Math.abs(w - 210) <= 1 && Math.abs(hh - 297) <= 1) ? 'A4 hoch' : (Math.abs(w - 297) <= 1 && Math.abs(hh - 210) <= 1) ? 'A4 quer' : '';
    return `📏 Seitengröße: ${a4 ? a4 + ' · ' : ''}${w} × ${hh} mm — die Ausgabe behält sie. Beim Drucken „Tatsächliche Größe / 100 %" wählen, nicht „An Seite anpassen", dann ist der Ausdruck so groß wie das Original, mit demselben Rand.`;
  }
  // Die Ausgabe-Bytes eines Dokuments — EINE Stelle für den Einzel-Export und die Ordner-Ausgabe
  /* Text, der in der Datei steht, ohne dass man ihn sieht (1.2.9). Zwei Arten:
     · 'uebersetzung': unter den Deckflächen liegt der ganze Text des Originals.
     · 'deckfeld': ein erkannter gedruckter Eintrag wurde geändert oder geleert; das Feld deckt ihn nur zu (f.decken, gedruckt stand f.gedruckt).
     Beim Weitergeben steht das da, mit der Wahl „ohne“: die betroffenen Seiten werden zu Bildern, die Deckflächen VORHER in das Bild gemalt.
     Die Wahl bleibt am Dokument (d.verdecktWahl 'ohne' | 'mit').
     Für die Pro-Hülle: WFP.verdeckterText(d, modus?) → '' | 'uebersetzung' | 'deckfeld' · WFP.verdecktSatz(art) ·
     WFP.ausgabeOhneOriginal(d, bytes, modus) → { bytes, hinweise } · WFP.verdecktMerken(id | ids, 'ohne' | 'mit'). */
  const BILD_DPI = 200;
  const glatt = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  // Felder von vor 1.2.9 kennen f.gedruckt nicht: dann gilt der Eintrag als geändert — lieber ein Hinweis zu viel
  const deckfeld = f => !!f.decken && f.type !== 'check' && (f.gedruckt == null || glatt(f.value) !== glatt(f.gedruckt));
  function verdeckterText(d, m) {
    if (!d) return '';
    if (d.uebersetzung) return 'uebersetzung';
    if (m === 'original') return '';                      // da steht der gedruckte Eintrag offen da
    return (d.fields || []).some(f => m === 'vorlage' ? f.decken && f.type !== 'check' : deckfeld(f)) ? 'deckfeld' : '';   // in der leeren Vorlage ist jedes Deckfeld leer
  }
  const VERDECKT = { uebersetzung: 'Enthält verdeckt auch den Originaltext.', deckfeld: 'Unter geänderten Feldern steckt verdeckt noch der alte gedruckte Text.', vorlage: 'In der leeren Vorlage steckt unter den Feldern noch der alte gedruckte Text.' };
  const verdecktSatz = art => VERDECKT[art] || '';
  const verdecktSaetze = arten => [...new Set(arten)].map(a => `<p>${verdecktSatz(a)}</p>`).join('');
  const verdecktHtml = (arten, an) => `<div class="hinweis" data-verdeckt>${verdecktSaetze(arten)}<label style="font-weight:400"><input type="checkbox" data-ohne-original${an ? ' checked' : ''}> ${arten.includes('uebersetzung') ? 'Ohne Originaltext ausgeben (Seiten als Bild: Text nicht markierbar, Datei größer)' : 'Ohne den alten Text ausgeben (betroffene Seiten als Bild: Text nicht markierbar, Datei größer)'}</label></div>`;
  async function verdecktMerken(ids, w) { for (const id of [].concat(ids)) await WFP.dokSetzen(S, DB, id, x => { x.verdecktWahl = w; }); }
  /* Seiten als Bild. Die Formularfelder der Datei kommen vorher heraus (sie stehen im eigenen Feldmodell); Stempel und Notizen des Originals
     bleiben zu sehen. Übersetzung: alles neu, nichts vom Original bleibt. Deckfeld: nur die betroffenen Seiten, an Ort und Stelle —
     die übrigen behalten ihren Text, Lesezeichen und Links zeigen weiter richtig. */
  async function seiteMalen(pdf, n, felder) {
    const p = await pdf.getPage(n + 1), v1 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: BILD_DPI / 72 }), c = document.createElement('canvas');
    c.width = Math.round(vp.width); c.height = Math.round(vp.height); const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await p.render({ canvasContext: x, viewport: vp, intent: 'print', annotationMode: 1 }).promise;
    if (felder) EX.deckenMalen(x, felder, c.width, c.height);
    const bild = Object.assign(await WFP.Seitenbild.packen(c), { n, seite: [v1.width, v1.height] }); c.width = c.height = 0; p.cleanup(); return bild;
  }
  /* „Als Bilder ausgeben“ (alle): Seiten, die nachweislich nichts Fremdes tragen, bleiben PDF-Seiten — nie bei einer Übersetzung, nie unter Deckfeldern */
  async function bleibendeSeiten(doc, bytes) {
    if (doc.uebersetzung) return new Set();
    const gut = await WFP.PdfRein.saubereSeiten(doc, bytes);
    return new Set([...gut].filter(n => n < doc.pages.length && !doc.fields.some(f => f.page === n && f.decken)));
  }
  /* Wie groß wird die Ausgabe als Bilder? Bis zu drei Seiten zur Probe, hochgerechnet. liste = [{ doc, bytes, m }], bytes auch als Funktion */
  async function bilderGroesse(liste) {
    let sum = 0;
    for (const e of liste) {
      const bytes = typeof e.bytes === 'function' ? await e.bytes() : e.bytes; if (!bytes) continue;
      const bleibt = await bleibendeSeiten(e.doc, bytes), pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
      try {
        const n = pdf.numPages, dran = []; for (let i = 0; i < n; i++) if (!bleibt.has(i)) dran.push(i);
        const probe = [...new Set([dran[0], dran[dran.length >> 1], dran[dran.length - 1]])].filter(i => i != null); let s = 0; for (const i of probe) s += (await seiteMalen(pdf, i)).groesse;
        sum += (probe.length ? s / probe.length * dran.length : 0) + bytes.length * bleibt.size / n;
      } finally { pdf.destroy(); }
    }
    return sum;
  }
  async function groesseZeigen(el, liste) {
    if (!el || !liste || !liste.length) return;
    el.textContent = 'Größe wird berechnet …';
    try { const g = await bilderGroesse(liste); if (el.isConnected) el.innerHTML = `Als Bilder wird die Ausgabe etwa <b>${mbText(g)}</b> groß.${g > 20 * 1048576 ? ' <span>Für eine E-Mail ist das meist zu viel.</span>' : ''}`; }
    catch (e) { console.warn('Größe', e); if (el.isConnected) el.textContent = ''; }
  }
  async function alsBilder(doc, bytes, m, alle) {
    const bleibt = alle ? await bleibendeSeiten(doc, bytes) : new Set();
    if (!bleibt.size) return bilderBauen(doc, bytes, m, alle, bleibt);
    const r = await bilderBauen(doc, bytes, m, alle, bleibt);
    return WFP.PdfRein.grundVon(r.bytes) ? bilderBauen(doc, bytes, m, alle, new Set()) : r;   // zusammen doch nicht sauber: dann alles als Bild
  }
  async function bilderBauen(doc, bytes, m, alle, bleibt) {
    const L = window.PDFLib, N = s => L.PDFName.of(s), ganz = !!(alle || doc.uebersetzung), roh = bytes;
    if (m !== 'original') { const q = await L.PDFDocument.load(bytes, { ignoreEncryption: true }), form = q.getForm(); for (const f of form.getFields()) { try { form.removeField(f); } catch (_) { /* bleibt zu sehen, exportieren meldet es */ } } bytes = await q.save(); }
    const deckt = f => f.decken && f.type !== 'check', betroffen = n => ganz ? !bleibt.has(n) : doc.fields.some(f => f.page === n && (m === 'vorlage' ? deckt(f) : deckfeld(f)));
    const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise, bilder = [], pages = doc.pages.slice();
    const viele = pdf.numPages > 8 && !document.querySelector('.fortschritt') ? fortschritt('Seiten werden zu Bildern') : null;
    try {
      for (let n = 0; n < pdf.numPages; n++) {
        if (!betroffen(n)) continue;
        if (viele) viele.setze(n / pdf.numPages, 'Seite ' + (n + 1) + ' von ' + pdf.numPages);
        const b = await seiteMalen(pdf, n, m !== 'original' && doc.fields.filter(f => f.page === n)); bilder.push(b);
        pages[n] = Object.assign({}, doc.pages[n], { w: b.seite[0], h: b.seite[1], t: [1, 0, 0, -1, 0, b.seite[1]], rot: 0 });   // aufrecht, die Felder sitzen wie auf der angezeigten Seite
      }
    } finally { pdf.destroy(); if (viele) viele.zu(); }
    const neu = Object.assign({}, doc, { pages });
    if (ganz) {   // ein neues PDF: nur Bilder und die nachweislich sauberen Seiten
      const z = await L.PDFDocument.create(), q = bleibt.size ? await L.PDFDocument.load(roh, { ignoreEncryption: true, updateMetadata: false }) : null, nummern = [...bleibt].sort((a, b) => a - b);
      const kopien = q ? await z.copyPages(q, nummern) : [], bildVon = new Map(bilder.map(b => [b.n, b]));
      for (let n = 0; n < pages.length; n++) { const b = bildVon.get(n); if (b) await WFP.Seitenbild.zeichnen(z, z.addPage(b.seite), b, ...b.seite); else if (bleibt.has(n)) z.addPage(kopien[nummern.indexOf(n)]); }
      z.setProducer('Workfloh PDF'); return { doc: neu, bytes: await z.save() };
    }
    const z = await L.PDFDocument.load(bytes, { ignoreEncryption: true });
    ['StructTreeRoot', 'MarkInfo'].forEach(k => z.catalog.delete(N(k)));   // die Vorlese-Struktur wiederholt den alten Text
    for (const b of bilder) {
      const s = z.getPage(b.n), k = s.node; for (const [name] of k.entries()) if (name !== N('Type') && name !== N('Parent')) k.delete(name);
      for (const box of ['MediaBox', 'CropBox']) k.set(N(box), z.context.obj([0, 0, b.seite[0], b.seite[1]]));
      k.set(N('Rotate'), z.context.obj(0)); k.set(N('Resources'), z.context.obj({}));
      await WFP.Seitenbild.zeichnen(z, s, b, b.seite[0], b.seite[1]);
    }
    return { doc: neu, bytes: await z.save() };
  }
  /* Steht der Vermerk am Dokument (d.pdfRest), geht die Warnung mit jeder Ausgabe mit, auch wenn der letzte Bau nichts mehr fand — außer die Seiten
     sind ganz neu als Bild gebaut. Ein nachmessbarer Grund (PdfRein.bleibt) gilt nur für das Original;
     findet sich dort nichts mehr, geht auch der Vermerk. Scheitert das Aufräumen erst hier, wird es am Dokument vermerkt. */
  async function ausgabeBytes(doc, bytes, m, opt) {
    if (m !== 'original' || (opt && (opt.alsBilder || opt.ohneOriginal))) await ganzesDok(doc, bytes); else await ganzesDok(doc, bytes).catch(() => {});
    const r = await ausgabeBauen(doc, bytes, m, opt), W = WFP.PdfRein.WARNUNG, neuGebaut = !!(opt && (opt.alsBilder || (doc.uebersetzung && opt.ohneOriginal)));
    r.hinweise = r.hinweise || [];
    if (WFP.PdfRein.bleibt(doc)) { if (!neuGebaut && !r.hinweise.includes(W)) r.hinweise.push(W); }
    else if (doc.pdfRest && m === 'original' && !neuGebaut && !r.grund && doc.id) await restMerken(doc.id, '');
    if (r.grund && !doc.pdfRest && doc.id && S.docs.some(x => x.id === doc.id)) await restMerken(doc.id, r.grund);
    return r;
  }
  /* Vor dem Weitergeben fragen, nicht hinterher melden. → 'bilder' (Seiten neu als Bild bauen: danach steckt nichts Altes mehr darin), true (trotzdem),
     false (abbrechen). Ohne Warnung in den Hinweisen sofort true. Auch für die Pro-Hülle: WFP.pdfRestFrage.
     liste (wahlweise) = [{ doc, bytes, m }]: dann steht im Fenster, wie groß die Ausgabe als Bilder etwa wird (WFP.bilderGroesse). */
  const restWarnt = hinweise => (hinweise || []).filter(x => x.includes(WFP.PdfRein.WARNUNG));
  const BILDER_INFO = '<details class="hinweis" data-bilder-info><summary>ⓘ Als Bilder ausgeben</summary><p>Die Seiten werden neu als Bild gebaut, dann ist nichts Gelöschtes mehr darin. Nur Seiten, die nachweislich sauber sind, bleiben, wie sie sind. Auf den Bildern lässt sich gedruckter Text nicht mehr markieren oder durchsuchen, Formularfelder des Originals sind nicht mehr auszufüllen. Das Original in der App bleibt unverändert.</p></details><p class="hinweis" data-bilder-groesse></p>';
  const restFrage = (hinweise, liste) => !restWarnt(hinweise).length ? Promise.resolve(true) : new Promise(res => {
    const raus = w => { zu(); res(w); }, zu = dialog(`<h2>⚠ Nicht aufgeräumt</h2>${restWarnt(hinweise).map(x => '<p>' + h(x) + '</p>').join('')}${BILDER_INFO}
      <div class="zeile"><button class="knopf primaer" data-rest="bilder">Als Bilder ausgeben</button><button class="knopf" data-rest="trotzdem">Trotzdem weitergeben</button><button class="knopf" data-rest="nein">Abbrechen</button></div>`, d => {
      d.querySelectorAll('[data-rest]').forEach(b => { b.onclick = () => raus(b.dataset.rest === 'bilder' ? 'bilder' : b.dataset.rest === 'trotzdem'); }); d.querySelector('[data-rest="bilder"]').focus(); groesseZeigen(d.querySelector('[data-bilder-groesse]'), liste);
      // Mit Esc oder daneben getippt geschlossen = abgebrochen
      const g = d.parentElement, mo = new MutationObserver(() => { if (!g.isConnected) { mo.disconnect(); res(false); } }); mo.observe($('modals'), { childList: true }); });
  });
  async function ausgabeBauen(doc, bytes, m, opt) {
    let vorher = [];
    if (opt && (opt.alsBilder || (opt.ohneOriginal && verdeckterText(doc, m)))) {
      if (m === 'original') return WFP.PdfRein.bauen(async () => ({ bytes: (await alsBilder(doc, bytes, m, opt.alsBilder)).bytes, hinweise: [] }));
      const b = await WFP.PdfRein.bauen(() => alsBilder(doc, bytes, m, opt.alsBilder)); doc = b.doc; bytes = b.bytes; vorher = b.hinweise || [];
    }
    const geteilt = !!(doc.teilVon || doc.stapelVon);
    if (m === 'original') return WFP.PdfRein.original(doc, bytes);   // unverändert, nur ohne früher gelöschte Seiten
    // Ein Teil von vor 1.2.9 kann noch Seiten seines Ganzen tragen: erst gründlich nachsehen, dann bauen
    if (geteilt && !(opt && opt.alsBilder)) { const o = await WFP.PdfRein.original(doc, bytes); bytes = o.bytes; vorher.push(...o.hinweise); }
    // Kyrillische Einträge (oder ein Formular zum Ausfüllen auf Russisch) brauchen
    // eine Unicode-Schrift — die Standardschrift machte daraus „?".
    const kyr = !!(doc.uebersetzung && doc.uebersetzung.nach === 'ru') || doc.fields.some(f => typeof f.value === 'string' && /[^\u0000-\u024F\u2000-\u206F€]/.test(f.value));
    let schrift = null; if (kyr) { try { schrift = await UE.schriftLaden('vendor/'); } catch (_) {} }
    const r = await WFP.PdfRein.bauen(() => EX.exportieren(doc, bytes, m, { schrift, unicodeFelder: !!(doc.uebersetzung && doc.uebersetzung.nach === 'ru') }));
    r.hinweise = [...new Set(vorher.concat(r.hinweise || []))]; return r;
  }
  Object.assign(WFP, { pdfRestMerken: restMerken, verdeckterText, verdecktSatz, verdecktMerken, ausgabeOhneOriginal: (d, bytes, m) => ausgabeBytes(d, bytes, m, { ohneOriginal: true }),
    ausgabeAlsBilder: (d, bytes, m) => ausgabeBytes(d, bytes, m, { alsBilder: true }), pdfRestFrage: restFrage, bilderGroesse });
  /* Einen ganzen Ordner ausgeben (Klaus 2026-09-26: „dass der Ordner als Ganzes mit den
     integrierten PDFs freigegeben werden kann"). Reihenfolge = die gewählte Sortierung.
     Drei Wege: ZIP (ein Ordner, jede Datei einzeln), alle Dateien teilen, oder zu EINEM PDF
     zusammenfügen — das holt z. B. die übersetzten Teile eines Handbuchs wieder in ein Buch. */
  async function ordnerAusgabe(o) {
    const docs = sortiere(S.docs.filter(d => d.folderId === o.id));
    if (!docs.length) return toast('Der Ordner ist leer.');
    const seiten = docs.reduce((n, d) => n + d.pages.length, 0);
    dialog(`<h2>📤 Ordner ausgeben</h2>
      <p><b>${nm(o.name)}</b> · ${docs.length} Dokument${docs.length === 1 ? '' : 'e'} · ${seiten} Seiten</p>
      <p class="hinweis">Reihenfolge wie in der Bibliothek (${h(SORTIERUNG[EINST.sortierung])}):</p>
      <ol class="hinweis aus-liste" data-liste>${docs.map(d => `<li>${nm(d.name)}</li>`).join('')}</ol>
      <label>Jedes Dokument als <select data-m><option value="fest">festes PDF (Einträge fest auf der Seite)</option><option value="ausfuellbar">ausfüllbares PDF</option><option value="vorlage">leere ausfüllbare Vorlage</option><option value="original">Original, unverändert</option></select></label>
      <div data-verdeckt-platz></div>
      <button class="wahl" data-weg="zip"><b>🗜 Als ZIP-Datei (ein Ordner)</b><span>Eine Datei mit allen PDFs darin, benannt wie der Ordner. Zum Verschicken, Ablegen, Sichern.</span></button>
      ${navigator.canShare ? '<button class="wahl" data-weg="teilen"><b>📤 Alle Dateien teilen</b><span>Alle PDFs auf einmal an eine App geben (Mail, Messenger, Drive …). Manche Apps nehmen nur eine Datei — dann die ZIP-Datei nehmen.</span></button>' : ''}
      <button class="wahl" data-weg="eins"><b>📚 Zu einem PDF zusammenfügen</b><span>Alle Seiten hintereinander in EINEM PDF, in der Reihenfolge oben — z. B. die übersetzten Teile eines Handbuchs wieder als ein Buch. Ausfüllbare Felder werden dabei fest.</span></button>
      <div class="zeile"><button class="knopf" data-x>Abbrechen</button></div>`, (d, zu) => {
      d.querySelector('[data-x]').onclick = zu;
      const art = d.querySelector('[data-m]'), verdeckte = m => docs.filter(x => verdeckterText(x, m));
      const zeigen = () => { const l = verdeckte(art.value); d.querySelector('[data-verdeckt-platz]').innerHTML = l.length ? verdecktHtml(l.map(x => art.value === 'vorlage' && !verdeckterText(x) ? 'vorlage' : verdeckterText(x)), l.every(x => x.verdecktWahl === 'ohne')) : ''; };
      art.onchange = zeigen; zeigen();
      d.querySelectorAll('[data-weg]').forEach(b => b.onclick = async () => {
        const weg = b.dataset.weg, m = weg === 'eins' && art.value !== 'original' ? 'fest' : art.value, haken = d.querySelector('[data-ohne-original]'), ohneOriginal = !!(haken && haken.checked);
        if (haken) verdecktMerken(verdeckte(m).map(x => x.id), ohneOriginal ? 'ohne' : 'mit');
        zu();
        const fb = fortschritt('Ordner „' + o.name + '" wird ausgegeben');
        try {
          const zusatz = { fest: '', ausfuellbar: ' (ausfuellbar)', vorlage: ' (Vorlage)', original: '' }[m];
          let dateien, hinweise, quellen, eins, einsBytes; const mitRest = new Set();
          const bauen = async alsBild => {
            dateien = []; hinweise = []; quellen = []; eins = weg === 'eins' ? await PDFLib.PDFDocument.create() : null;
            for (let i = 0; i < docs.length; i++) {
              fb.setze(i / docs.length, 'Dokument ' + (i + 1) + ' von ' + docs.length);
              const bytes = await DB.getFile(docs[i].id);
              if (!bytes) { hinweise.push('„' + docs[i].name + '" hat keine Datei mehr — übersprungen.'); continue; }
              const r = await ausgabeBytes(docs[i], bytes, m, { ohneOriginal, alsBilder: alsBild.has(docs[i].id) }); hinweise.push(...r.hinweise.map(x => '„' + docs[i].name + '“: ' + x)); if (restWarnt(r.hinweise).length) mitRest.add(docs[i].id);
              quellen.push(docs[i].id);
              if (eins) { const q = await PDFLib.PDFDocument.load(r.bytes, { ignoreEncryption: true }); (await eins.copyPages(q, q.getPageIndices())).forEach(p => eins.addPage(p)); }
              else dateien.push({ name: dateiName(docs[i].name) + zusatz + '.pdf', bytes: r.bytes, quellen: [docs[i].id] });
            }
            if (eins) { const g = await WFP.PdfRein.bauen(async () => ({ bytes: await eins.save(), hinweise: [] })); einsBytes = g.bytes; if (!restWarnt(hinweise).length) { hinweise.push(...g.hinweise); if (g.hinweise.length) docs.forEach(x => mitRest.add(x.id)); } }
          };
          await bauen(mitRest);
          // Gefragt wird vor dem Zusammensetzen; nur die betroffenen Dokumente werden zu Bildern
          const rest = await restFrage(hinweise, docs.filter(x => mitRest.has(x.id)).map(x => ({ doc: x, bytes: () => DB.getFile(x.id), m }))); if (!rest) { fb.zu(); return; }
          if (rest === 'bilder') await bauen(new Set(mitRest));
          fb.setze(0.95, 'Datei wird gebaut …');
          let aus;
          if (eins) aus = [{ name: dateiName(o.name) + '.pdf', bytes: einsBytes, typ: 'application/pdf', quellen }];
          else if (weg === 'zip') aus = [{ name: dateiName(o.name) + '.zip', bytes: WFP.Zip.zip(dateien), typ: 'application/zip', quellen }];
          else aus = dateien.map(f => Object.assign({ typ: 'application/pdf' }, f));
          fb.zu();
          window.__wfpdfOrdnerAusgabe = { weg, m, dateien: aus.map(f => ({ name: f.name, groesse: f.bytes.length })) };
          if (weg !== 'teilen') laden(aus[0].name, aus[0].bytes, aus[0].typ);
          const files = aus.map(f => ausgabeDatei(f.bytes, f.name, f.typ, f.quellen));
          let teilbar = false; try { teilbar = !!(navigator.canShare && navigator.canShare({ files })); } catch (_) {}
          // Teilen braucht einen frischen Tipp — nach dem Bauen ist der erste verbraucht.
          dialog(`<h2>📤 ${weg === 'teilen' ? 'Bereit zum Teilen' : 'Gespeichert'}</h2>
            <ul>${aus.map(f => `<li><b>${nm(f.name)}</b> · ${mbText(f.bytes.length)}</li>`).join('')}</ul>
            ${hinweise.map(x => '<p class="hinweis">' + h(x) + '</p>').join('')}
            ${weg === 'teilen' && !teilbar ? '<p class="hinweis">Dieses Gerät kann diese Dateien nicht zusammen teilen — bitte „🗜 Als ZIP-Datei" nehmen.</p>' : ''}
            <div class="zeile">${teilbar ? '<button class="knopf primaer" data-teilen>📤 Jetzt teilen …</button>' : ''}<button class="knopf" data-x>Schließen</button></div>`, (d2, zu2) => {
            d2.querySelector('[data-x]').onclick = zu2;
            if (d2.querySelector('[data-teilen]')) d2.querySelector('[data-teilen]').onclick = () => navigator.share({ files, title: o.name }).catch(() => {});
          });
        } catch (e) { fb.zu(); console.error(e); toast('⚠️ Ordner-Ausgabe fehlgeschlagen: ' + (e.message || e)); }
      });
    });
  }
  function exportDialog() {
    const n = offeneVorschlaege(S.doc);
    dialog(`<h2>⬇ PDF ausgeben</h2>
      ${n ? `<p class="ki-hinweis">🤖 ${n} Vorschläge sind noch nicht geprüft. Sie werden mit ausgegeben.</p>` : ''}
      ${verdeckterText(S.doc, 'vorlage') ? verdecktHtml([verdeckterText(S.doc) || 'vorlage'], S.doc.verdecktWahl === 'ohne') : ''}
      <button class="wahl" data-m="fest"><b>📄 Festes PDF</b><span>Die eingetragenen Inhalte werden Teil der Seite. Zum Verschicken, Ablegen, Drucken.</span></button>
      <button class="wahl" data-m="ausfuellbar"><b>📝 Ausfüllbares PDF</b><span>Echte PDF-Formularfelder, vorbelegt mit deinen Einträgen. Der Empfänger kann sie ändern und speichern. Ausfüllen geht in Adobe Acrobat Reader oder Chrome am Computer; die PDF-Anzeige von „Dateien" oder Google Drive am Handy zeigt oft nur die Kästchen — dafür gibt es die HTML-Fassung.</span></button>
      <button class="wahl" data-m="vorlage"><b>📝 Leere ausfüllbare Vorlage</b><span>Echte Formularfelder, alle leer. Der Empfänger füllt selbst aus.</span></button>
      <button class="wahl" data-m="html"><b>🌐 Zum Ausfüllen im Browser (HTML)</b><span>Eine Datei, die sich in jedem Browser öffnet und dort ausfüllen lässt — auch wo die PDF-Anzeige keine Formularfelder kann. Danach im Browser „Als PDF speichern".</span></button>
      <button class="wahl" data-m="druck"><b>🖨 Ansehen / Drucken</b><span>Öffnet das feste PDF in der PDF-Anzeige des Geräts.</span></button>
      ${rueckwegMoeglich(S.doc) ? `<button class="wahl" data-rueckweg><b>↩ Einträge ins Original (${h((S.doc.uebersetzung.von || '').toUpperCase())})</b><span>Die Einträge zurückübersetzen und in eine Kopie des Originals „${h(S.doc.uebersetzung.von.toUpperCase())}" an dieselben Stellen setzen.</span></button>` : ''}
      <p class="hinweis" data-format>${formatText(S.doc)}</p>
      <p class="hinweis">QR-Codes stehen in allen Fassungen als festes Bild auf der Seite. Datum, E-Mail und Internetadresse sind im ausfüllbaren PDF gewöhnliche Textfelder.</p>
      <div class="zeile"><button class="knopf" data-x>Schließen</button></div>`, (d, zu) => {
      d.querySelector('[data-x]').onclick = zu;
      if (d.querySelector('[data-rueckweg]')) d.querySelector('[data-rueckweg]').onclick = () => { zu(); rueckwegDialog(S.doc.id); };
      d.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
        const m = b.dataset.m; b.disabled = true;
        try {
          await speichernJetzt();
          const doc = S.doc, sourceBytes = S.bytes, haken = d.querySelector('[data-ohne-original]'), ohne = !!(haken && haken.checked);
          if (m === 'html') {
            const html = await WFP.HtmlExport.htmlFormular(doc, sourceBytes);
            const name = dateiName(doc.name) + ' (zum Ausfuellen).html';
            laden(name, new TextEncoder().encode(html), 'text/html');
            if (navigator.canShare) { try { const file = ausgabeDatei(html, name, 'text/html', [doc.id]); if (navigator.canShare({ files: [file] })) (d.querySelectorAll('[data-teilen]').forEach(x => x.remove()), b.insertAdjacentHTML('afterend', '<button class="knopf" data-teilen>📤 Teilen …</button>'), b.nextElementSibling.onclick = () => navigator.share({ files: [file], title: doc.name }).catch(() => {})); } catch (_) {} }
            // Ohne Felder ist darin nichts auszufüllen — das nicht still als Erfolg melden (Klaus 2026-09-25)
            if (!doc.fields.length) toast('⚠️ HTML gespeichert — aber dieses Dokument hat keine Felder, darin lässt sich nichts ausfüllen. Erst „🔍 Felder erkennen" oder Felder setzen, dann neu ausgeben.');
            else toast('✅ HTML gespeichert — im Browser öffnen, ausfüllen, dann „Als PDF speichern".' + EX.fehltSatz(EX.ohneSeite(doc, doc.pages.length)));
            return;
          }
          let { bytes, hinweise } = await ausgabeBytes(doc, sourceBytes, m === 'druck' ? 'fest' : m, { ohneOriginal: ohne });
          if (haken && m !== 'druck' && verdeckterText(doc, m)) await verdecktMerken(doc.id, ohne ? 'ohne' : 'mit');
          const rest = await restFrage(hinweise, [{ doc, bytes: sourceBytes, m: m === 'druck' ? 'fest' : m }]); if (!rest) return;
          if (rest === 'bilder') ({ bytes, hinweise } = await ausgabeBytes(doc, sourceBytes, m === 'druck' ? 'fest' : m, { alsBilder: true }));
          const zusatz = { fest: '', ausfuellbar: ' (ausfuellbar)', vorlage: ' (Vorlage)', druck: '' }[m];
          if (m === 'druck') {
            const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
            const w = window.open(url, '_blank'); if (!w) laden(dateiName(doc.name) + '.pdf', bytes);
            setTimeout(() => URL.revokeObjectURL(url), 120000);
          } else {
            const name = dateiName(doc.name) + zusatz + '.pdf';
            laden(name, bytes);
            if (navigator.canShare) { try { const file = ausgabeDatei(bytes, name, 'application/pdf', [doc.id]); if (navigator.canShare({ files: [file] })) (d.querySelectorAll('[data-teilen]').forEach(x => x.remove()), b.insertAdjacentHTML('afterend', '<button class="knopf" data-teilen>📤 Teilen …</button>'), b.nextElementSibling.onclick = () => navigator.share({ files: [file], title: doc.name }).catch(() => {})); } catch (_) {} }
          }
          toast('✅ ' + (m === 'druck' ? 'PDF geöffnet' : 'PDF gespeichert') + (hinweise.length ? ' · ' + hinweise.join(' ') : ''));
          hops();
        } catch (e) { console.error(e); toast('⚠️ Ausgabe fehlgeschlagen: ' + (e.message || e)); }
        finally { b.disabled = false; }
      });
    });
  }


  /* ---------- Übersetzen (DE · RU · EN) ----------
     Seitenweise, nach JEDER Seite gespeichert (IndexedDB, Fach files, Kennung
     ue:<dok>:<von>-<nach>): ein Abbruch kostet höchstens eine Seite, ein zweiter
     Lauf setzt dort fort. Jede Seite wird auf DERSELBEN Seite übersetzt —
     Seiten- und Zeilenumbrüche des Originals bleiben (Wunsch Klaus 2026-09-25). */
  const jobId = (id, von, nach, rueck) => 'ue:' + id + ':' + von + '-' + nach + (rueck ? ':rueck' : '');
  async function jobLesen(id) { try { const r = await DB.get('files', id); return r && r.job || null; } catch (_) { return null; } }
  const sprachWahl = (name, wert) => `<select data-${name}>${Object.entries(UE.SPRACHEN).map(([k, v]) => `<option value="${k}"${k === wert ? ' selected' : ''}>${h(v)}</option>`).join('')}</select>`;

  // Eigener Bereich (Wunsch Klaus 2026-09-25): Originale und Ergebnisse liegen in
  // eigenen 🌐-Ordnern, damit sich nichts mit bearbeiteten Formularen mischt.
  // Die Ergebnis-Ordner hängen an der Kennung des Quell-Ordners (o.ziele), nicht am
  // Namen: jeder Ordner lässt sich umbenennen, ohne dass Ergebnisse woanders landen.
  // Ergebnisse gehören zum STAMM-Ordner (Klaus 2026-09-26): eine ausgefüllte Kopie liegt in
  // „Beispiele · ausgefüllt (aus EN)"; übersetzt man sie, gehört das Ergebnis nach
  // „Beispiele · RU" neben „Beispiele · EN" — nicht in einen dritten Ordner
  // „Beispiele · ausgefüllt (aus EN) · RU". Gefolgt wird der Kennung (o.quelle), nicht dem Namen.
  function stammOrdner(q) {
    let n = 0;
    while (q && q.quelle && n++ < 10) { const p = S.ordner.find(x => x.id === q.quelle); if (!p) break; q = p; }
    return q;
  }
  function abkoemmling(x, o) { let n = 0; while (x && x.quelle && n++ < 10) { if (x.quelle === o.id) return true; x = S.ordner.find(y => y.id === x.quelle); } return false; }
  async function ergebnisOrdner(d, schluessel, zusatz) {
    let q = stammOrdner(S.ordner.find(x => x.id === d.folderId));
    if (!q) { q = { id: uid(), name: d.name, bereich: 'uebersetzung', createdAt: jetzt() }; d.folderId = q.id; await WFP.dokSetzen(S, DB, d.id, x => { x.folderId = q.id; }); await DB.put('folders', q); S.ordner.push(q); }
    q.ziele = q.ziele || {};
    let o = S.ordner.find(x => x.id === q.ziele[schluessel]);
    if (!o) {
      o = { id: uid(), name: q.name + ' · ' + zusatz, bereich: 'uebersetzung', quelle: q.id, createdAt: jetzt() };
      await DB.put('folders', o); S.ordner.push(o);
      q.ziele[schluessel] = o.id; await DB.put('folders', q);
    }
    return o;
  }
  function uebersetzenStart() {
    const quellen = S.ordner.filter(o => S.docs.some(d => d.folderId === o.id && !d.uebersetzung));
    dialog(`<h2>🌐 Übersetzen</h2>
      <p>Ein eigener Bereich: die Originale kommen in einen eigenen, frei benannten Ordner (z. B. „Handbücher", „Verträge"), die Übersetzungen in eigene Ordner je Sprache. Nichts mischt sich mit deinen bearbeiteten Formularen, und das Original bleibt unberührt.</p>
      <button class="wahl" data-uo><b>🗂️ Ordner vom Gerät übersetzen</b><span>Alle PDFs eines Ordners, beliebig viele Seiten. Jede Seite wird einzeln übersetzt und sofort gespeichert.</span></button>
      <button class="wahl" data-ud><b>📄 Einzelne PDFs oder Bilder übersetzen</b><span>Eine oder mehrere PDF-Dateien oder Fotos (JPG, PNG) wählen. Bei Fotos wird das Blatt gesucht und auf A4 gerade gezogen.</span></button>
      <button class="wahl" data-ubsp><b>📘 Beispiele zum Ausprobieren</b><span>Das Benutzerhandbuch dieser App (14 Seiten mit Bildern, Tabellen, Kästen, Querformat und einer gescannten Seite) und ein erfundenes Amtsformular. Übersetzen testen, ohne eigene Dokumente zu nehmen. Sie landen im Ordner „Beispiele".</span></button>
      <button class="wahl" data-uk><b>📷 Brief fotografieren</b><span>Papierbrief (z. B. vom Amt) Seite für Seite aufnehmen. Das Blatt wird auf A4 gerade gezogen — ausgedruckt wieder so groß wie das Papier. Die Texterkennung liest ihn auf dem Gerät.</span></button>
      ${quellen.length ? `<p style="margin-top:12px"><b>… oder einen Ordner, der schon hier liegt:</b></p>${quellen.map(o => `<button class="wahl" data-o="${o.id}"><b>${o.bereich === 'uebersetzung' ? '🌐 ' : '🗂️ '}${nm(o.name)}</b><span>${S.docs.filter(d => d.folderId === o.id && !d.uebersetzung).length} Dokumente</span></button>`).join('')}` : ''}
      <div class="zeile"><button class="knopf" data-x>Abbrechen</button></div>`, (dl, zu) => {
      dl.querySelector('[data-x]').onclick = zu;
      dl.querySelector('[data-uo]').onclick = () => { zu(); $('inUeOrdner').click(); };
      dl.querySelector('[data-ud]').onclick = () => { zu(); $('inUeDateien').click(); };
      dl.querySelector('[data-ubsp]').onclick = async () => { zu(); const d = await beispieleLaden(); if (d.length) uebersetzenDialog(d.map(x => x.id), true); };
      dl.querySelector('[data-uk]').onclick = () => { zu(); scanStarten('uebersetzung', 'kamera'); };
      dl.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { zu(); S.aktOrdner = b.dataset.o; zeichneBibliothek(); uebersetzenDialog(S.docs.filter(d => d.folderId === b.dataset.o && !d.uebersetzung).map(d => d.id), true); });
    });
  }
  /* Beispiele zum Ausprobieren (Klaus 2026-09-25): das Benutzerhandbuch und ein erfundenes
     Amtsformular liegen unter beispiele/ (gebaut von tools/handbuch-bauen.mjs). Übersetzen
     testen, ohne eigene Dokumente zu nehmen. Schon eingelesene werden nicht doppelt angelegt;
     der Worker legt die PDFs beim ersten Abruf in den Vorrat, danach gehen sie offline. */
  const BEISPIELE = [
    { datei: 'beispiele/Workfloh-PDF-Benutzerhandbuch.pdf', name: 'Workfloh-PDF-Benutzerhandbuch' },
    { datei: 'beispiele/Beispiel-Amtsformular-Bewohnerparkausweis.pdf', name: 'Beispiel-Amtsformular-Bewohnerparkausweis' }];
  async function beispieleLaden(nur) {
    let ordnerName = 'Beispiele';
    if (S.ordner.some(o => o.name === ordnerName && o.bereich !== 'uebersetzung')) ordnerName += ' (Workfloh PDF)';
    const imOrdner = () => { const o = S.ordner.find(x => x.name === ordnerName && x.bereich === 'uebersetzung'); return o ? S.docs.filter(d => d.folderId === o.id && !d.uebersetzung) : []; };
    const gewollt = BEISPIELE.filter(b => !nur || b.name === nur);
    const fehlt = gewollt.filter(b => !imOrdner().some(d => d.name === b.name));
    if (fehlt.length) {
      let dateien;
      try {
        dateien = await Promise.all(fehlt.map(async b => {
          const r = await fetch(b.datei); if (!r.ok) throw new Error(r.status);
          return new File([await r.blob()], b.name + '.pdf', { type: 'application/pdf' });
        }));
      } catch (e) { toast('Die Beispiele ließen sich nicht laden — beim ersten Mal braucht es Internet.'); return []; }
      await importDateien(dateien, ordnerName, { still: true, bereich: 'uebersetzung' });
    }
    const da = imOrdner(); const o = S.ordner.find(x => x.name === ordnerName && x.bereich === 'uebersetzung');
    if (o) { S.aktOrdner = o.id; zeichneBibliothek(); }
    return gewollt.map(b => da.find(d => d.name === b.name)).filter(Boolean);
  }
  async function ueEinlesen(dateien, ordnerName) {
    const pdfs = Array.from(dateien || []).filter(f => istPdf(f) || istBild(f));
    if (!pdfs.length) return toast('Keine PDF- oder Bilddatei gefunden.');
    let name = await eingabe('Ordner benennen', 'Name für diesen Übersetzungs-Ordner (z. B. Handbücher, Verträge) — später änderbar', ordnerName || '');
    if (!name) return;
    // Nie in einen gewöhnlichen Ordner mischen: gleicher Name → eigener Zusatz
    if (S.ordner.some(o => o.name === name && o.bereich !== 'uebersetzung')) name += ' (Übersetzung)';
    const neu = await importDateien(pdfs, name, { still: true, bereich: 'uebersetzung' });
    if (neu && neu.length) uebersetzenDialog(neu.map(d => d.id), true);
  }

  // Fotografierter Brief → eigener Übersetzungs-Ordner (frei benannt), dann Übersetzen-Fenster
  async function ueFotoAblegen(bytes) {
    const stempel = new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    let name = await eingabe('Ordner benennen', 'Name für den Übersetzungs-Ordner (z. B. Briefe vom Amt) — später änderbar', 'Briefe');
    if (!name) return;
    if (S.ordner.some(o => o.name === name && o.bereich !== 'uebersetzung')) name += ' (Übersetzung)';
    let o = S.ordner.find(x => x.name === name && x.bereich === 'uebersetzung');
    if (!o) { o = { id: uid(), name, bereich: 'uebersetzung', createdAt: jetzt() }; await DB.put('folders', o); }
    const doc = await neuesDok('Brief ' + stempel, bytes, 'foto', o.id);
    S.aktOrdner = o.id; await ladeBibliothek(); hops();
    uebersetzenDialog([doc.id], true);
  }
  /* „In Chrome öffnen" (Klaus 2026-09-25): im installierten App-Fenster fehlt oft
     ⋮ → „Übersetzen", und die Adresse der App kennt kaum jemand. Die Adresse trägt
     Dokumente und Sprachen mit; der Chrome-Tab öffnet damit denselben Übersetzer
     wieder (Rückweg), und das Ergebnis wird ein PDF wie hier — nicht die übersetzte
     App-Oberfläche. Auf Android über „Teilen" (siehe inChromeOeffnen), anderswo ein
     neuer Tab. */
  // lage: { ids, von, nach } (Seiten übersetzen) oder { rueck: id } (Einträge ins Original)
  function chromeTabAdresse(l) {
    const u = new URL(location.pathname, location.origin);
    if (l.rueck) u.searchParams.set('rueck', l.rueck);
    else { u.searchParams.set('ue', l.ids.join(',')); u.searchParams.set('von', l.von); u.searchParams.set('nach', l.nach); }
    u.searchParams.set('weg', 'chrome');
    return { url: u.href };
  }
  const leer = l => !l.rueck && !(l.ids && l.ids.length);
  /* Direkt hinüberspringen geht aus der installierten App NICHT: der Geltungsbereich
     ist „./", und Android gibt jede Adresse unter /Workflow-PDF/ an die App zurück — auch
     einen intent an Chrome, und auch „Chrome starten" ohne Adresse blitzte am Tablet nur
     weiß auf (Klaus 2026-09-25, dreimal gemessen). Was trägt, hat Klaus gefunden:
     „Teilen" → Chrome wählen. Das ist jetzt der Weg des Knopfes. */
  const istAndroid = () => /Android/i.test(navigator.userAgent);
  // Im installierten App-Fenster TEILEN, sobald Teilen geht — auch wenn der Browser sich nicht
  // als Android ausgibt: im Samsung-DeX-Modus meldet Chrome ein Linux-Gerät, und dort blitzte
  // „In Chrome öffnen" (window.open) nur kurz auf (Klaus 2026-09-26). Aus dem App-Fenster führt
  // KEIN Sprung hinaus, weil jede Adresse unter /Workflow-PDF/ zur App gehört.
  const imFenster = () => matchMedia('(display-mode: standalone)').matches;
  const teilenWeg = () => istAndroid() || (imFenster() && !!navigator.share);
  // Auf Android ist der Knopf „Teilen" — der Name sagt deshalb, WOHIN (Klaus 2026-09-25:
  // „nicht, dass die dann überlegen, was soll ich denn für ein Übersetzungsprogramm nehmen").
 const chromeKnopf = () => teilenWeg() ? '🌐 Mit Browser öffnen zum Übersetzen' : '🌐 In Chrome öffnen';
  // Der Weg, der am Tablet trägt (Klaus: „das Kopieren funktioniert"): kopieren + einfügen.
  function chromeHinweis(url, kopiert) {
    dialog(`<h2>In Chrome öffnen</h2><p data-chromehinweis>${kopiert ? '✅ Die Adresse liegt in der Zwischenablage. ' : ''}So geht es: 1. Chrome öffnen · 2. oben in die Adresszeile tippen · 3. lange drücken und „Einfügen" · 4. öffnen. Die Dokumente sind dort da, der Übersetzer öffnet sich von selbst.</p>
      <p class="hinweis">Direkt hinüberspringen geht aus der installierten App nicht: Android schickt jede Adresse dieser App an die App zurück.</p>
      <input readonly data-adr style="width:100%;font-size:12px;padding:6px;border:1px solid #bbb;border-radius:6px">
      <div class="zeile"><button class="knopf" data-kopie>📋 Nochmal kopieren</button><button class="knopf rot" data-hinok>OK</button></div>`, (d, zu) => {
      const f = d.querySelector('[data-adr]'); f.value = url; f.onfocus = () => f.select();
      d.querySelector('[data-kopie]').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('📋 Adresse kopiert.'); } catch (_) { f.focus(); } };
      d.querySelector('[data-hinok]').onclick = zu;
    });
  }

  async function inChromeOeffnen(l, vorher) {
    if (wegAus('chrome')) return toast(WEG_AUS);
    if (leer(l)) return toast('Kein Dokument gewählt.');
    const a = chromeTabAdresse(l);
    window.__wfpdfChromeTab = a;   // für die Probe
    if (!teilenWeg()) {
      if (vorher) try { await vorher(); } catch (_) {}
      try { await speichernJetzt(); } catch (_) {}
      window.open(a.url, '_blank', 'noopener'); return;
    }
    // Android: „Teilen" SOFORT aus dem Tipp heraus (danach erlaubt der Browser es nicht
    // mehr); Anhalten und Speichern laufen, während das Teilen-Fenster offen ist.
    let teilen = null;
    if (navigator.share) {
      try { teilen = navigator.share({ title: 'Workfloh PDF · mit dem Browser öffnen zum Übersetzen', url: a.url }); toast('Im Teilen-Fenster den Browser „Chrome" wählen — kein anderes Übersetzungsprogramm. Dort ⋮ → „Übersetzen".'); }
      catch (e) { teilen = Promise.reject(e); }
    }
    if (vorher) try { await vorher(); } catch (_) {}
    try { await speichernJetzt(); } catch (_) {}
    if (teilen) {
      try { await teilen; return; }
      catch (e) { if (e && e.name === 'AbortError') return; }   // selbst abgebrochen: nichts tun
    }
    // Kein Teilen möglich: Adresse kopieren + Anleitung (Klaus: „das Kopieren funktioniert")
    let kopiert = false;
    try { await navigator.clipboard.writeText(a.url); kopiert = true; } catch (_) {}
    chromeHinweis(a.url, kopiert);
  }
  function chromeTabKnoepfe(el, lage, vorher) {   // lage() → { ids, von, nach } oder { rueck }
    const k = (txt, titel) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'knopf klein'; b.textContent = txt; b.title = titel; b.style.cssText = 'padding:6px 10px;border:1px solid #999;border-radius:8px;background:#fff;font-size:13px'; el.appendChild(b); return b; };
    k(chromeKnopf(), teilenWeg() ? 'Öffnet das Teilen-Fenster — dort Chrome wählen. Dann ⋮ → „Übersetzen", das Ergebnis wird ein PDF wie hier.' : 'Öffnet dieselben Dokumente im Chrome-Browser. Dort ⋮ → „Übersetzen" — das Ergebnis wird ein PDF wie hier.').onclick = () => inChromeOeffnen(lage(), vorher);
    if (navigator.share && !teilenWeg()) k('📤 Teilen …', 'Teilen mit Chrome oder einem anderen Browser').onclick = async () => {
      const l = lage(); if (leer(l)) return toast('Kein Dokument gewählt.');
      try { await navigator.share({ title: 'Workfloh PDF · Übersetzen', url: chromeTabAdresse(l).url }); } catch (_) {}
    };
    k('📋 Adresse kopieren', 'Adresse in die Zwischenablage, dann in Chrome einfügen').onclick = async () => {
      const l = lage(); if (leer(l)) return toast('Kein Dokument gewählt.');
      const url = chromeTabAdresse(l).url;
      try { await navigator.clipboard.writeText(url); toast('📋 Adresse kopiert — in Chrome oben einfügen.'); } catch (_) { await eingabe('Adresse', 'Kopieren und in Chrome einfügen', url); }
    };
  }
  // Aus der App hierher geteilt: ein Band sagt, wie das Ergebnis in die App kommt
  // (Klaus 2026-09-26, am Tablet geprüft: zurück in der App ⟳ tippen, dann ist es da).
  function zurueckBand() {
    if (document.querySelector('[data-zurueckband]')) return;
    const b = document.createElement('div'); b.setAttribute('data-zurueckband', '');
    b.style.cssText = 'position:sticky;top:0;z-index:50;background:#fff3cd;border-bottom:1px solid #e6d9a8;padding:8px 12px;font-size:14px';
    b.innerHTML = '<b>Aus der App in Chrome geöffnet.</b> Wenn du fertig bist: zurück in die App und dort oben <b>⟳ (Aktualisieren)</b> tippen — dann ist das Ergebnis auch dort.';
    document.body.prepend(b);
  }
  // Beim Start: Aufruf aus „In Chrome öffnen" → Übersetzer mit denselben Dokumenten wieder öffnen.
  async function chromeTabRueckweg() {
    const q = new URLSearchParams(location.search);
    if (wegAus('chrome')) { if (q.has('ue') || q.has('rueck')) { const u = new URL(location.href); ['ue', 'rueck', 'von', 'nach', 'weg'].forEach(n => u.searchParams.delete(n)); history.replaceState(null, '', u.pathname + u.search + u.hash); toast(WEG_AUS); } return; }
    if (q.has('rueck')) {   // „↩ Einträge ins Original" aus der App in Chrome geöffnet
      const id = q.get('rueck');
      const u = new URL(location.href); ['rueck', 'weg'].forEach(n => u.searchParams.delete(n)); history.replaceState(null, '', u.pathname + u.search + u.hash);
      if (!(S.docs.some(d => d.id === id) || await DB.get('docs', id))) return toast('⚠️ Das Dokument ist in diesem Browser nicht da — hier ist der Speicher getrennt von der App. Die Einträge in der App mit „📱 Übersetzer im Browser" oder „🤖 KI" zurückholen.');
      S.ausApp = true; zurueckBand();
      return rueckwegDialog(id, { chromeTab: true });
    }
    if (!q.has('ue')) return;
    const ids = String(q.get('ue') || '').split(',').filter(Boolean), von = q.get('von'), nach = q.get('nach');
    const u = new URL(location.href); ['ue', 'von', 'nach', 'weg'].forEach(n => u.searchParams.delete(n)); history.replaceState(null, '', u.pathname + u.search + u.hash);
    if (UE.SPRACHEN[von] && UE.SPRACHEN[nach] && von !== nach) { EINST.ueVon = von; EINST.ueNach = nach; einstSpeichern(); }
    const da = []; for (const id of ids) if (S.docs.some(d => d.id === id) || await DB.get('docs', id)) da.push(id);
    if (!da.length) return toast('⚠️ Die Dokumente sind in diesem Browser nicht da — hier ist der Speicher getrennt von der App. Das PDF hier einlesen und „🌐 Übersetzen" tippen.');
    S.ausApp = true; zurueckBand();
    uebersetzenDialog(da, true, { chromeTab: true });
  }
  /* Eine Übersetzung trägt ZWEI Textschichten: das Original (weiß abgedeckt) und die
     Übersetzung darüber. Sie noch einmal zu übersetzen liest beide — heraus kam „Модель
     городаCity Model city" (Klaus 2026-09-25, „[EN] [EN]"). Übersetzt wird deshalb immer
     das ORIGINAL; fehlt es, sagt die App das, statt gemischten Text zu bauen. */
  async function originalVon(d) {
    let q = d, n = 0;
    while (q && q.uebersetzung && q.uebersetzung.quelle && n++ < 5) {
      const o = S.docs.find(x => x.id === q.uebersetzung.quelle) || await DB.get('docs', q.uebersetzung.quelle);
      if (!o || !await DB.getFile(o.id)) return null;
      q = o;
    }
    return q;
  }
  /* Große Dokumente VOR dem Übersetzen in Teile schneiden (Klaus 2026-09-26: „vorher
     messen … in wie viele Teile … rechnerisch nachweisbar … Teil 1 zum Übersetzen,
     Teil 2, Teil 3"). Die Rechnung steht in UE.teilPlan, hier nur Anzeige und Schnitt.
     Die Teile sind eigene Dokumente in „<Ordner> · Teile"; ihre Übersetzungen landen
     alle im selben Ergebnis-Ordner wie die des ganzen Dokuments („<Ordner> · RU"). */
  const _groesse = new Map();
  async function dateiGroesse(id) { if (!_groesse.has(id)) { const b = await DB.getFile(id); _groesse.set(id, b ? b.length : 0); } return _groesse.get(id); }
  const zeitText = p => EINST.ueMsSeite ? 'Zuletzt gemessen: ' + (EINST.ueMsSeite / 1000).toFixed(1).replace('.', ',') + ' s je Seite → ein Teil mit ' + p.jeTeil + ' Seiten etwa ' + Math.max(1, Math.round(EINST.ueMsSeite * p.jeTeil / 60000)) + ' min.' : 'Zeit je Seite: noch nicht gemessen — nach dem ersten Teil steht sie hier.';
  async function teilPlanZeigen(dl, g, zu) {
    const box = dl.querySelector('[data-teilplan]'); if (!box) return;
    const gross = [];
    for (const d of g) { if (d.teilVon || d.uebersetzung) continue; const p = UE.teilPlan(await dateiGroesse(d.id), d.pages.length); if (p.noetig) gross.push({ d, p }); }
    box.innerHTML = gross.map(({ d, p }) => `<div class="teilplan" data-plan="${h(d.id)}" style="background:#fff3cd;padding:8px;border-radius:8px;margin:6px 0">
      <b>📚 ${nm(d.name)}: ${p.seiten} Seiten — in Teilen übersetzen?</b>
      <p class="hinweis" style="margin:4px 0">Ein Lauf über alle Seiten dauert lange, und bricht der Übersetzer ab, fehlt der Rest. In Teilen geht jeder Teil für sich, und jedes Ergebnis ist ein eigenes, kleineres PDF. Vorher gerechnet:</p>
      <ul class="hinweis" data-rechnung style="margin:2px 0 6px 18px;padding:0">${p.rechnung.map(r => '<li>' + h(r) + '</li>').join('')}</ul>
      <p class="hinweis" data-zeit style="margin:2px 0">${zeitText(p)}</p>
      <label style="font-weight:400">Seiten je Teil <input type="number" min="1" max="${p.seiten}" value="${p.jeTeil}" data-jeteil style="width:5em"></label>
      <button class="knopf klein" data-teilen="${h(d.id)}">✂️ In ${p.teile.length} Teile aufteilen</button>
    </div>`).join('');
    box.querySelectorAll('[data-plan]').forEach(el => {
      const d = gross.find(x => x.d.id === el.dataset.plan).d, inp = el.querySelector('[data-jeteil]'), knopf = el.querySelector('[data-teilen]');
      const neuRechnen = async () => {
        const p = UE.teilPlan(await dateiGroesse(d.id), d.pages.length, +inp.value || 0);
        el.querySelector('[data-rechnung]').innerHTML = p.rechnung.map(r => '<li>' + h(r) + '</li>').join('');
        knopf.textContent = '✂️ In ' + p.teile.length + ' Teile aufteilen';
        el.querySelector('[data-zeit]').textContent = zeitText(p);
        return p;
      };
      inp.oninput = neuRechnen;
      knopf.onclick = async () => { const p = await neuRechnen(); zu(); const teile = await teileAnlegen(d, p); if (teile && teile.length) uebersetzenDialog(teile.map(x => x.id), false, { gewaehlt: [teile[0].id] }); };
    });
  }
  async function teileAnlegen(d, plan) {
    const bytes = await DB.getFile(d.id); if (!bytes) { toast('⚠️ Die Datei fehlt.'); return null; }
    // Schon mit denselben Grenzen geschnitten? Dann dieselben Teile nehmen, nichts doppelt.
    const da = (await DB.all('docs')).filter(x => x.teilVon && x.teilVon.quelle === d.id);
    const gleich = plan.teile.map(t => da.find(x => x.teilVon.von === t.von && x.teilVon.bis === t.bis && x.teilVon.n === plan.teile.length));
    if (gleich.every(Boolean)) { toast('📚 Diese ' + plan.teile.length + ' Teile gibt es schon — sie werden genommen.'); return gleich; }
    const fb = fortschritt('„' + d.name + '" wird in ' + plan.teile.length + ' Teile geschnitten');
    try {
      const { PDFDocument } = PDFLib;
      const quelle = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const ziel = await ergebnisOrdner(d, 'teile', 'Teile');
      const out = [];
      for (const t of plan.teile) {
        fb.setze((t.nr - 1) / plan.teile.length, 'Teil ' + t.nr + ' von ' + plan.teile.length + ' · Seiten ' + t.von + '–' + t.bis);
        const neu = await PDFDocument.create();
        const kopien = await neu.copyPages(quelle, Array.from({ length: t.seiten }, (_, i) => t.von - 1 + i));
        kopien.forEach(k => neu.addPage(k));
        const b = await neu.save();
        const nd = await neuesDok(d.name + ' — Teil ' + t.nr + ' von ' + plan.teile.length + ' (S. ' + t.von + '–' + t.bis + ')', b, 'teil', ziel.id);
        if (kamVonAussen(d)) nd.vonAussen = true;            // ein Teil eines fremden Dokuments ist selbst fremd und wird geprüft
        nd.teilVon = { quelle: d.id, nr: t.nr, n: plan.teile.length, von: t.von, bis: t.bis, geschaetztMB: +t.mb.toFixed(2), gemessenMB: +(b.length / 1048576).toFixed(2) };
        await DB.put('docs', nd); out.push(nd);
      }
      fb.zu(); await ladeBibliothek();
      window.__wfpdfTeile = out.map(x => x.teilVon);
      toast('✂️ ' + out.length + ' Teile liegen in „' + ziel.name + '". Teil 1 ist zum Übersetzen gewählt.');
      return out;
    } catch (e) { fb.zu(); console.error(e); toast('⚠️ Aufteilen fehlgeschlagen: ' + (e.message || e) + ' — das Original ist unverändert.'); return null; }
  }
  /* Bleibt kein Weg übrig (Browser kann es nicht, Chrome ausgeschaltet, Maske fehlt), steht ein Satz da statt toter Knöpfe. v = Antwort von browserVerfuegbar */
  function keinWeg(dl, v) {
    const keiner = (v === 'fehlt' || v === 'unavailable') && wegAus('chrome') && kiBereit() && UE.maskeFehlt(kiMaske()), da = dl.querySelector('[data-kein-weg]');
    dl.querySelectorAll('[data-weg]').forEach(b => { b.hidden = keiner; });
    if (!keiner) { if (da) da.remove(); return; }
    if (!da) dl.querySelector('[data-weg]').insertAdjacentHTML('beforebegin', `<div data-kein-weg><p>Zum Übersetzen ist gerade kein Weg verfügbar. Das Dokument bleibt, wie es ist.</p><p class="hinweis">${UE.OHNE_MASKE}</p></div>`);
  }
  const maskeWort = () => ' · ' + (UE.maskeFehlt(kiMaske()) ? 'gesperrt' : kiMaske() ? 'verdeckt' : 'ohne Maske');
  /* opt.nach / opt.von: vorgewählte Sprache von außen (Copilot), Kürzel oder Name. Sie gilt nur für diesen Auftrag, die gemerkte Wahl bleibt. */
  async function uebersetzenDialog(ids, alleGewaehlt, opt) {
    opt = opt || {};
    const nachVon = UE.sprachCode(opt.nach), nachVorgabe = nachVon || EINST.ueNach;
    const docs = [], ersetzt = [], ohneOriginal = [];
    for (const id of ids) {
      let d = S.docs.find(x => x.id === id) || await DB.get('docs', id); if (!d) continue;
      await ganzesDok(d).catch(() => {});
      if (d.uebersetzung) {
        const o = await originalVon(d);
        if (!o) { ohneOriginal.push(d); continue; }
        if (!ids.includes(o.id)) ersetzt.push({ von: d.name, nach: o.name, sprache: d.uebersetzung.gegenprobe ? d.uebersetzung.nach : d.uebersetzung.von });
        d = o;
      }
      if (!docs.some(x => x.id === d.id)) docs.push(d);
    }
    // Die Ausgangssprache ist die des Originals — sonst stünde „von: Deutsch" vor einem Umweg über Russisch.
    const vonVorgabe = ersetzt.length && UE.SPRACHEN[ersetzt[0].sprache] ? ersetzt[0].sprache : UE.sprachCode(opt.von) || EINST.ueVon;
    if (!docs.length) return toast('⚠️ „' + (ohneOriginal[0] ? ohneOriginal[0].name : '') + '" ist selbst eine Übersetzung, und ihr Original liegt nicht mehr hier. Eine Übersetzung noch einmal zu übersetzen mischt beide Sprachen — bitte das Original einlesen und das übersetzen.');
    const mehrere = docs.length > 1; const a = ER.ANBIETER[EINST.anbieter];
    dialog(`<h2>🌐 Übersetzen</h2>${opt.chromeTab && !wegAus('chrome') ? `<p class="hinweis" data-ausapp style="background:#fff3cd;padding:8px;border-radius:8px"><b>Aus der App in Chrome geöffnet.</b> Tippe „🌐 Mit Chrome übersetzen", danach in Chrome ⋮ → „Übersetzen" → ${h(UE.SPRACHEN[nachVorgabe] || '')}. Das Ergebnis wird ein PDF wie in der App und liegt in der Bibliothek.</p>` : ''}
      <p class="hinweis">Jede Seite wird auf derselben Seite übersetzt: Bilder, Grafiken und Aufbau des Originals bleiben, nur der Text wird an seiner Stelle ersetzt — in der Farbe des Originals. Gescannte Seiten liest die Texterkennung (OCR) auf dem Gerät. Seitenumbrüche bleiben, das Original bleibt unberührt. Die Ergebnisse kommen in eigene Ordner je Sprache („… · RU"), getrennt von den Originalen; alle Ordner lassen sich umbenennen.</p>
      ${ersetzt.length ? `<p class="hinweis" data-ersetzt style="background:#e8f0fe;padding:8px;border-radius:8px">${ersetzt.map(e => `„${nm(e.von)}" ist selbst eine Übersetzung — übersetzt wird ihr <b>Original</b> „${nm(e.nach)}" (${h(UE.SPRACHEN[e.sprache] || e.sprache)}). So entsteht sauberer Text statt zweier Sprachen übereinander.`).join('<br>')}</p>` : ''}
      ${ohneOriginal.length ? `<p class="hinweis" data-ohneoriginal>Weggelassen: ${ohneOriginal.map(d => '„' + nm(d.name) + '"').join(', ')} — selbst eine Übersetzung, das Original liegt nicht mehr hier.</p>` : ''}
      ${mehrere ? `<p><b>Welche Dokumente?</b> <button class="knopf klein" data-alle>Alle</button></p>` : ''}
      <div class="erk-liste">${docs.map((d, i) => `<label class="erk-dok"><input type="checkbox" data-dok="${h(d.id)}"${(opt.gewaehlt ? opt.gewaehlt.includes(d.id) : !mehrere || (alleGewaehlt && !d.uebersetzung)) ? ' checked' : ''}> ${nm(d.name)} <span class="hinweis">· ${d.pages.length} S.${d.uebersetzung ? ' · schon eine Übersetzung' : ''}${!d.uebersetzung ? ' · ' + (d.fields.filter(f => f.geprueft).length ? d.fields.filter(f => f.geprueft).length + ' Felder kommen übersetzt mit' : 'keine Felder') : ''}</span>${!d.uebersetzung && !d.fields.filter(f => f.geprueft).length ? ` <button class="knopf klein" data-feld="${h(d.id)}" title="Rahmen zum Ausfüllen (Text, Datum, Kästchen, Unterschrift) im Original setzen — sie kommen dann übersetzt mit">✏️ erst Felder setzen</button>` : ''}</label>`).join('')}</div>
      <p class="hinweis">Formular zum Ausfüllen (z. B. vom Amt)? Die Rahmen zum Ausfüllen am besten <b>im Original</b> setzen („✏️ erst Felder setzen", oder „🔍 Felder erkennen") — dann kommen sie übersetzt an dieselbe Stelle mit. Nach dem Ausfüllen holt „⬇ PDF ausgeben → ↩ Einträge ins Original" die Einträge zurück.</p>
      <div class="ue-sprachen"><div><label>von</label>${sprachWahl('von', vonVorgabe)}</div><div class="ue-pfeil">→</div><div><label>nach</label>${sprachWahl('nach', nachVorgabe)}</div></div>
      ${opt.nach && !nachVon ? `<p class="hinweis" data-sprache-unbekannt>Nach „<span data-kein-ue>${h(String(opt.nach).slice(0, 40))}</span>“ kann die App nicht übersetzen. Bitte eine der drei Sprachen wählen.</p>` : ''}
      <label style="font-weight:400"><input type="checkbox" data-rueck${EINST.ueRueck !== false ? ' checked' : ''}> Gegenprobe: danach zurück in die Ausgangssprache übersetzen und daneben ablegen</label>
      <label style="font-weight:400" title="Aus: Bilder, Fotos und Zeichnungen bleiben wie im Original. An: Text in größeren Bildern wird gelesen und übersetzt darübergelegt — die Texterkennung hält dabei manchmal Kanten oder Muster eines Fotos für Buchstaben."><input type="checkbox" data-bilder${EINST.ueBilder ? ' checked' : ''}> Text in Bildern mitübersetzen (sonst bleiben Bilder unverändert)</label>
      <p class="hinweis" data-zahl></p>
      <div data-teilplan></div>
      <button class="wahl" data-weg="browser"><b>📱 Übersetzer im Browser</b><span data-bstat>prüfe …</span></button>
      ${wegAus('chrome') ? '' : `<button class="wahl" data-weg="chrome"><b>🌐 Mit Chrome übersetzen (Google)</b><span>Kostenlos, ohne Schlüssel und ohne Kontingent. Die App zeigt den Text jeder Seite unten an, du tippst einmal in Chrome ⋮ → „Übersetzen" — danach läuft es Seite für Seite von selbst. Der Text geht dabei unverdeckt an Google.${matchMedia('(display-mode: standalone)').matches ? ' Die App läuft gerade im eigenen Fenster — dort fehlt „Übersetzen" oft. Dann „' + chromeKnopf() + '" (darunter)' + (teilenWeg() ? ': im Teilen-Fenster Chrome wählen, dort öffnet sich derselbe Übersetzer. Zurück in der App oben ⟳ tippen.' : ': derselbe Übersetzer öffnet sich in Chrome.') : ''}</span></button>`}
      ${matchMedia('(display-mode: standalone)').matches && !wegAus('chrome') ? '<div class="zeile" data-tabreihe style="flex-wrap:wrap;gap:6px;margin:-4px 0 8px"></div>' : ''}
      <button class="wahl" data-weg="ki"><b>🤖 Mit KI — ${h(a.label)}${kiBereit() ? maskeWort() : ''}</b><span>${kiBereit() ? UE.maskeFehlt(kiMaske()) ? UE.OHNE_MASKE : kiMaske() ? `Der Text jeder Seite (nicht das Bild) geht verdeckt an ${h(a.label)}: Persönliche Angaben, die die App erkennt, werden vorher durch Platzhalter ersetzt und danach wieder eingesetzt. Kostet je Seite, abgerechnet über deinen Schlüssel.` : `Der Text jeder Seite (nicht das Bild) geht unverdeckt an ${h(a.label)}, mit allen Namen und Nummern darin. Kostet je Seite, abgerechnet über deinen Schlüssel. Vor jedem Auftrag wird gefragt.` : 'Noch kein Schlüssel eingetragen — tippen, um ihn in den Einstellungen einzutragen.'}</span></button>
      <details class="ue-mess"><summary>🔎 Messen: was kann dieses Gerät?</summary><div data-mess class="hinweis">Tippen auf „Jetzt messen".</div><button class="knopf klein" data-messen>Jetzt messen</button></details>
      <div class="zeile"><button class="knopf" data-x>Abbrechen</button></div>`, (dl, zu) => {
      const gewaehlt = () => docs.filter(d => { const c = dl.querySelector(`[data-dok="${CSS.escape(d.id)}"]`); return c && c.checked; });
      const von = () => dl.querySelector('[data-von]').value, nach = () => dl.querySelector('[data-nach]').value;
      const stat = async () => {
        const g = gewaehlt(), seiten = g.reduce((n, d) => n + d.pages.length, 0);
        const gleich = von() === nach();
        dl.querySelector('[data-zahl]').textContent = gleich ? 'Ausgangs- und Zielsprache sind gleich.' : g.length ? `${g.length} Dokument${g.length === 1 ? '' : 'e'} · ${seiten} Seiten` : 'Noch kein Dokument gewählt.';
        dl.querySelectorAll('[data-weg]').forEach(b => b.disabled = !g.length || gleich);
        await teilPlanZeigen(dl, g, zu);
        const bs = dl.querySelector('[data-bstat]'); const v = await UE.browserVerfuegbar(von(), nach());
        bs.textContent = { fehlt: 'Dieser Browser hat keinen eingebauten Übersetzer (Translator). Dann bleibt die KI mit eigenem Schlüssel.', unavailable: `${UE.SPRACHEN[von()]} → ${UE.SPRACHEN[nach()]} kann der eingebaute Übersetzer nicht.`,
          downloadable: 'Kostenlos, auf dem Gerät. Das Sprachpaket wird beim ersten Mal geladen (einmalig, Internet nötig).', downloading: 'Das Sprachpaket wird gerade geladen …',
          available: 'Kostenlos, läuft auf dem Gerät — der Text verlässt das Gerät nicht.' }[v] || String(v);
        if (v === 'fehlt' || v === 'unavailable') dl.querySelector('[data-weg="browser"]').disabled = true;
        keinWeg(dl, v);
      };
      dl.querySelectorAll('[data-dok]').forEach(c => c.onchange = stat);
      dl.querySelectorAll('[data-feld]').forEach(b => b.onclick = e => { e.preventDefault(); zu(); oeffneDok(b.dataset.feld); toast('✏️ Rahmen setzen: oben die Art wählen (Text, Datum, Kästchen, Unterschrift …), dann auf die Stelle tippen. Danach „🌐 Übersetzen" am Ordner.'); });
      dl.querySelector('[data-von]').onchange = dl.querySelector('[data-nach]').onchange = stat;
      if (dl.querySelector('[data-alle]')) dl.querySelector('[data-alle]').onclick = () => { const alle = gewaehlt().length < docs.length; dl.querySelectorAll('[data-dok]').forEach(c => c.checked = alle); stat(); };
      stat();
      if (dl.querySelector('[data-tabreihe]')) chromeTabKnoepfe(dl.querySelector('[data-tabreihe]'), () => ({ ids: gewaehlt().map(d => d.id), von: von(), nach: nach() }));
      if (opt.chromeTab && dl.querySelector('[data-weg="chrome"]')) { const cb = dl.querySelector('[data-weg="chrome"]'); cb.style.outline = '3px solid #E0231B'; cb.scrollIntoView({ block: 'center' }); }
      dl.querySelector('[data-messen]').onclick = async () => { dl.querySelector('[data-mess]').innerHTML = '…'; dl.querySelector('[data-mess]').innerHTML = await messen(gewaehlt()); };
      dl.querySelector('[data-x]').onclick = zu;
      dl.querySelectorAll('[data-weg]').forEach(b => b.onclick = async () => {
        const g = gewaehlt(); if (!g.length) return toast('Kein Dokument gewählt.');
        const v = von(), n = nach(), weg = b.dataset.weg;
        if (!opt.nach && !opt.von) { EINST.ueVon = v; EINST.ueNach = n; }
        EINST.ueRueck = dl.querySelector('[data-rueck]').checked; EINST.ueBilder = dl.querySelector('[data-bilder]').checked; einstSpeichern();
        let u;
        try { u = await uebersetzerErzeugen(weg, v, n, EINST.ueRueck, b, zu, g.map(d => d.id)); }
        catch (e) { toast('⚠️ Übersetzer lässt sich nicht starten: ' + (e.message || e)); b.disabled = false; return; }
        if (!u) return;
        zu();
        uebersetzeViele(g.map(d => d.id), v, n, u.hin, u.zurueck, weg);
      });
    });
  }

  /* Übersetzer erzeugen — EINE Stelle für Hinweg, Gegenprobe und Rückweg der Einträge.
     Browser: aus dem Tipp heraus (ein Sprachpaket darf nur aus einer Nutzer-Geste
     geladen werden). KI: ohne Maske Freigabe je Auftrag, mit Maske je Anbieter einmal. null = abgebrochen. */
  // lage: die Dokumente (Liste von Kennungen) oder ein fertiges { rueck: id } für „In Chrome öffnen"
  async function uebersetzerErzeugen(weg, von, nach, mitRueck, knopf, zu, ids) {
    if (weg === 'chrome' && wegAus('chrome')) { toast(WEG_AUS); return null; }
    if (weg === 'chrome') {   // keine Gegenprobe: Chrome übersetzt nur in EINE Richtung zugleich
      const opt = {};
      const lage = Array.isArray(ids) ? (ids.length ? { ids, von, nach } : null) : ids;
      // Android, installiertes App-Fenster: dort gibt es ⋮ → „Übersetzen" nicht (Klaus
      // 2026-09-25: „ich kann von da aus nur abbrechen"). Die Fläche wäre eine Sackgasse —
      // also gleich der Weg, der trägt: Teilen-Fenster → Chrome.
      if (lage && imFenster() && teilenWeg()) { if (zu) zu(); await inChromeOeffnen(lage); return null; }
      if (lage && matchMedia('(display-mode: standalone)').matches) opt.tab = el => chromeTabKnoepfe(el, () => lage, () => { if (hin.halt) hin.halt(); });
      const hin = UE.chromeUebersetzer(von, nach, opt);
      return { hin, zurueck: null };
    }   // keine Gegenprobe: Chrome übersetzt nur in EINE Richtung zugleich
    if (weg === 'browser') {
      const sp = knopf && knopf.querySelector('span');
      if (knopf) knopf.disabled = true; if (sp) sp.textContent = 'Übersetzer wird vorbereitet …';
      const hin = await UE.browserUebersetzer(von, nach, p => { if (sp) sp.textContent = 'Sprachpaket lädt … ' + Math.round(p * 100) + ' %'; });
      const zurueck = mitRueck ? await UE.browserUebersetzer(nach, von) : null;
      return { hin, zurueck };
    }
    if (zu) zu();
    if (!kiBereit()) { einstellungen(); return null; }
    if (UE.maskeFehlt(kiMaske())) { toast(UE.OHNE_MASKE); return null; }   // gar nicht erst fragen; der Riegel selbst sitzt beim Senden (kiUebersetzer)
    const a = ER.ANBIETER[EINST.anbieter], maske = kiMaske(), okKey = 'uem:' + EINST.anbieter;   // mit Maske je Anbieter einmal, ohne Maske bei JEDEM Auftrag
    if (!maske) {
      if (!await frage('Text ohne Maske an die KI senden?', `<p>Der Text geht <b>ohne Maske</b> an <b>${h(a.label)}</b> (Verarbeitung: ${h(a.region)}) und wird dort übersetzt. Namen, Anschriften und Nummern gehen im Klartext mit. Abgerechnet wird über deinen Schlüssel.</p>${JE_AUFTRAG}`, 'Ohne Maske senden')) return null;
    } else if (!EINST.kiOk[okKey]) {
      if (!await frage('Text verdeckt an die KI senden?', `<p>Der Text geht verdeckt an <b>${h(a.label)}</b> (Verarbeitung: ${h(a.region)}) und wird dort übersetzt. Persönliche Angaben, die die App erkennt, werden vorher durch Platzhalter ersetzt. Abgerechnet wird über deinen Schlüssel.</p><p class="hinweis">Diese Frage kommt je Anbieter einmal. Ohne Bestätigung verlässt nichts das Gerät.</p>`, 'Senden')) return null;
      EINST.kiOk[okKey] = true; einstSpeichern();
    }
    const cfg = { anbieter: EINST.anbieter, schluessel: EINST.schluessel[EINST.anbieter], modell: EINST.uebModell[EINST.anbieter], maske };
    return { hin: UE.kiUebersetzer(cfg, von, nach), zurueck: mitRueck ? UE.kiUebersetzer(cfg, nach, von) : null };
  }

  /* Felder mitnehmen (Klaus 2026-09-25: deutsches Behördenformular → auf Russisch
     ausfüllen → Einträge zurück ins deutsche Formular). Seiten und Maße bleiben beim
     Übersetzen gleich, also passen die Prozent-Lagen 1:1. Übersetzt werden die
     Beschriftung und Text-Einträge; Datum, E-Mail, Internetadresse, QR, Unterschrift
     und Kästchen gehen unverändert mit. quellFeld merkt das Feld im Original. */
  const OHNE_UEBERSETZUNG = new Set(['datum', 'email', 'tel', 'url', 'kdnr', 'artnr', 'qr', 'unterschrift', 'check']);
  /* dok = Kennung des ORIGINALS, labelVon(f) = Beschriftung dort: Ein Wert steht oft ganz allein da („Mara Testfeld“ ohne „Name:“ davor). Allein sieht die Maske
     ihm nicht an, dass er persönlich ist; deshalb bekommt sie je Text mit, was er ist (info.felder, parallel zu den Texten). */
  async function felderUebersetzen(felder, uebersetzer, mitLabel, dok, labelVon) {
    const texte = [], ziel = [], was = [], sagen = (f, teil) => was.push({ label: (labelVon ? labelVon(f) : f.label) || '', typ: f.type, teil });
    const neu = felder.map(f => Object.assign(JSON.parse(JSON.stringify(f)), { id: uid(), quellFeld: f.quellFeld || f.id }));
    neu.forEach(f => {
      if (mitLabel && f.label) { ziel.push([f, 'label']); sagen(f, 'label'); texte.push(UE.zeichenNormal(f.label)); }
      if (!OHNE_UEBERSETZUNG.has(f.type) && typeof f.value === 'string' && f.value.trim()) { ziel.push([f, 'value']); sagen(f, 'wert'); texte.push(UE.zeichenNormal(f.value)); }
    });
    if (texte.length) {
      uebersetzer.info = { zweck: 'eintraege', dok: dok || null, felder: was };
      const out = await uebersetzer(texte);
      out.forEach((t, i) => { const [f, k] = ziel[i]; f[k] = UE.zeichenNormal(t); });
    }
    return neu;
  }

  function rueckwegMoeglich(d) { return !!(d && d.uebersetzung && !d.uebersetzung.gegenprobe && d.uebersetzung.quelle); }
  // Rückweg: die Einträge des übersetzten Dokuments übersetzt in eine KOPIE des Originals
  async function rueckwegDialog(id, opt) {
    opt = opt || {};
    const fenster = matchMedia('(display-mode: standalone)').matches;
    await speichernJetzt();
    const d = await DB.get('docs', id); if (!rueckwegMoeglich(d)) return toast('Dieses Dokument ist keine Übersetzung eines Originals hier.');
    const src = await DB.get('docs', d.uebersetzung.quelle);
    for (const x of [d, src]) if (x) await ganzesDok(x).catch(() => {});
    if (!src || !await DB.getFile(src.id)) return toast('⚠️ Das Original „' + (d.name || '') + '" liegt nicht mehr in diesem Browser.');
    const von = d.uebersetzung.nach, nach = d.uebersetzung.von;           // zurück: z. B. RU → DE
    const eintraege = d.fields.filter(f => f.type === 'check' ? f.value : String(f.value || '').trim()).length;
    const a = ER.ANBIETER[EINST.anbieter];
    dialog(`<h2>↩ Einträge ins Original (${h(UE.SPRACHEN[nach])})</h2>
      <p>Die <b>${eintraege}</b> Einträge aus „${nm(d.name)}" werden ins ${h(UE.NAME_DE[nach] || nach)}e übersetzt und in eine <b>Kopie</b> des Originals „${nm(src.name)}" eingesetzt — an dieselbe Stelle. Das Original und die Übersetzung bleiben unverändert.</p>
      <p class="hinweis">Datum, E-Mail, Internetadresse, Unterschrift und Kästchen werden übernommen, nicht übersetzt. Bitte die Einträge danach prüfen — Namen und Adressen bleiben in der Regel stehen, aber jede Übersetzung kann sich irren.</p>
      <button class="wahl" data-weg="browser"><b>📱 Übersetzer im Browser</b><span data-bstat>prüfe …</span></button>
      ${opt.chromeTab && !wegAus('chrome') ? `<p class="hinweis" data-ausapp style="background:#fff3cd;padding:8px;border-radius:8px"><b>Aus der App in Chrome geöffnet.</b> Tippe „🌐 Mit Chrome übersetzen", danach in Chrome ⋮ → „Übersetzen" → ${h(UE.SPRACHEN[nach])}. Die ausgefüllte Kopie liegt danach in der Bibliothek.</p>` : ''}
      ${wegAus('chrome') ? '' : `<button class="wahl" data-weg="chrome"><b>🌐 Mit Chrome übersetzen (Google)</b><span>Kostenlos. Die Einträge erscheinen unten, du tippst in Chrome ⋮ → „Übersetzen" und wählst ${h(UE.NAME_DE[nach])}. Der Text geht dabei unverdeckt an Google.${fenster ? ' Die App läuft gerade im eigenen Fenster — dort gibt es ⋮ → „Übersetzen" nicht. Dann „' + chromeKnopf() + '" (darunter): dieselben Einträge öffnen sich in Chrome.' : ''}</span></button>`}
      ${fenster && !wegAus('chrome') ? '<div class="zeile" data-tabreihe style="flex-wrap:wrap;gap:6px;margin:-4px 0 8px"></div>' : ''}
      <button class="wahl" data-weg="ki"><b>🤖 Mit KI — ${h(a.label)}${kiBereit() ? maskeWort() : ''}</b><span>${kiBereit() ? UE.maskeFehlt(kiMaske()) ? UE.OHNE_MASKE : kiMaske() ? `Nur die Einträge (nicht die Seiten) gehen verdeckt an ${h(a.label)}: Persönliche Angaben, die die App erkennt, werden vorher durch Platzhalter ersetzt und danach wieder eingesetzt.` : `Nur die Einträge (nicht die Seiten) gehen unverdeckt an ${h(a.label)}. Vor jedem Auftrag wird gefragt.` : 'Noch kein Schlüssel eingetragen — tippen, um ihn einzutragen.'}</span></button>
      <div class="zeile"><button class="knopf" data-x>Abbrechen</button></div>`, async (dl, zu) => {
      dl.querySelector('[data-x]').onclick = zu;
      if (dl.querySelector('[data-tabreihe]')) chromeTabKnoepfe(dl.querySelector('[data-tabreihe]'), () => ({ rueck: id }));
      if (opt.chromeTab && dl.querySelector('[data-weg="chrome"]')) { const cb = dl.querySelector('[data-weg="chrome"]'); cb.style.outline = '3px solid #E0231B'; cb.scrollIntoView({ block: 'center' }); }
      dl.querySelectorAll('[data-weg]').forEach(b => b.onclick = async () => {
        let u;
        try { u = await uebersetzerErzeugen(b.dataset.weg, von, nach, false, b, zu, { rueck: id }); }
        catch (e) { toast('⚠️ Übersetzer lässt sich nicht starten: ' + (e.message || e)); b.disabled = false; return; }
        if (!u) return;
        zu();
        await rueckwegLaufen(d, src, von, nach, u.hin, b.dataset.weg);
      });
      // Zuletzt, denn das dauert je nach Browser: bis dahin müssen die Knöpfe schon gehen (vorher ging ein früher Tipp auf „Mit KI“ verloren)
      const v = await UE.browserVerfuegbar(von, nach);
      dl.querySelector('[data-bstat]').textContent = v === 'fehlt' ? 'Dieser Browser hat keinen eingebauten Übersetzer.' : v === 'unavailable' ? `${UE.SPRACHEN[von]} → ${UE.SPRACHEN[nach]} kann er nicht.` : 'Kostenlos, auf dem Gerät.';
      if (v === 'fehlt' || v === 'unavailable') dl.querySelector('[data-weg="browser"]').disabled = true;
        keinWeg(dl, v);
    });
  }
  async function rueckwegLaufen(d, src, von, nach, uebersetzer, weg) {
    const fb = fortschritt('Einträge ' + von.toUpperCase() + ' → ' + nach.toUpperCase());
    try {
      fb.setze(0.1, 'Einträge werden übersetzt …');
      // Felder, die es im Original gibt, behalten dessen Beschriftung; im übersetzten
      // Dokument neu gesetzte Felder bekommen eine übersetzte.
      const ausQuelle = d.fields.filter(f => f.quellFeld && src.fields.some(q => q.id === f.quellFeld));
      const neuGesetzt = d.fields.filter(f => !ausQuelle.includes(f));
      const imOriginal = f => (src.fields.find(q => q.id === f.quellFeld) || f).label;
      const [ueA, ueN] = [await felderUebersetzen(ausQuelle, uebersetzer, false, src.id, imOriginal), await felderUebersetzen(neuGesetzt, uebersetzer, true, src.id)];
      const felder = [];
      for (const q of src.fields) {
        const i = ausQuelle.findIndex(f => f.quellFeld === q.id);
        if (i < 0) { felder.push(Object.assign(JSON.parse(JSON.stringify(q)), { id: uid() })); continue; }
        const f = ueA[i];
        felder.push(Object.assign(JSON.parse(JSON.stringify(q)), { id: uid(), x: f.x, y: f.y, w: f.w, h: f.h, value: f.value, mehrzeilig: f.mehrzeilig || q.mehrzeilig, decken: f.decken || q.decken, geprueft: true }));
      }
      ueN.forEach(f => { delete f.quellFeld; f.geprueft = true; felder.push(f); });
      fb.setze(0.8, 'Kopie des Originals wird angelegt …');
      const bytes = await DB.getFile(src.id);
      const ziel = await ergebnisOrdner(src, 'aus:' + von, 'ausgefüllt (aus ' + von.toUpperCase() + ')');
      const n = JSON.parse(JSON.stringify(src));
      Object.assign(n, { id: uid(), name: src.name + ' [ausgefüllt, aus ' + von.toUpperCase() + ']', folderId: ziel.id, createdAt: jetzt(), updatedAt: jetzt(), fields: felder,
        ausgefuellt: { aus: von, sprache: nach, uebersetzung: d.id, quelle: src.id, weg, am: jetzt() } });
      delete n.uebersetzung;
      await DB.putFile(n.id, bytes); await DB.put('docs', n);
      fb.zu();
      await ladeBibliothek();
      const st = uebersetzer.stat || {};
      window.__wfpdfRueckweg = { id: n.id, felder: felder.length, zeichen: st.zeichen || 0 };
      toast('↩ ' + felder.filter(f => f.type === 'check' ? f.value : String(f.value || '').trim()).length + ' Einträge ins Original übertragen — bitte prüfen. Liegt in „' + ziel.name + '".' + (st.maskeOhne ? ' ' + st.maskeOhne + ' davon blieben unübersetzt: Die KI hat Platzhalter der Maske verändert.' : ''));
      oeffneDok(n.id);
    } catch (e) { fb.zu(); console.error(e); toast('⚠️ Übertragen fehlgeschlagen: ' + (e.message || e) + ' — nichts wurde verändert.'); }
    finally { try { uebersetzer.zu && uebersetzer.zu(); } catch (_) {} }
  }

  // Ein-Tipp-Messung für Klaus' Tablet: gibt es den Übersetzer, welche Paare, hat das PDF Text?
  async function messen(docs) {
    const z = [];
    z.push('<b>Browser:</b> ' + nm(navigator.userAgent.replace(/^Mozilla\/5\.0 /, '')));
    z.push('<b>Läuft als App (installiert):</b> ' + (matchMedia('(display-mode: standalone)').matches ? 'ja' : 'nein'));
    z.push('<b>Übersetzer im Browser (Translator):</b> ' + (UE.browserDa() ? 'vorhanden' : 'nicht vorhanden'));
    if (UE.browserDa()) {
      const paare = [['de', 'ru'], ['ru', 'de'], ['de', 'en'], ['en', 'de'], ['ru', 'en'], ['en', 'ru']];
      for (const [a, b] of paare) z.push('&nbsp;· ' + a.toUpperCase() + '→' + b.toUpperCase() + ': ' + h(await UE.browserVerfuegbar(a, b)));
    }
    for (const d of docs.slice(0, 5)) {
      try {
        const bytes = await DB.getFile(d.id); const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
        const n = Math.min(3, pdf.numPages); let mitText = 0, abs = 0;
        for (let i = 1; i <= n; i++) { const r = await UE.bloecke(await pdf.getPage(i)); if (r.bloecke.length) mitText++; abs += r.bloecke.length; }
        try { pdf.destroy(); } catch (_) {}
        z.push(`<b>${nm(d.name)}:</b> ${mitText} von ${n} geprüften Seiten mit Textebene (${abs} Absätze)${mitText ? '' : ' — vermutlich gescannt: der Text wird beim Übersetzen per Texterkennung (OCR, auf dem Gerät) gelesen'}`);
      } catch (e) { z.push(`<b>${nm(d.name)}:</b> nicht lesbar (${h(e.message || e)})`); }
    }
    if (performance.memory) z.push('<b>Speicher der Seite:</b> ' + (performance.memory.usedJSHeapSize / 1048576).toFixed(0) + ' MB belegt, Grenze ' + (performance.memory.jsHeapSizeLimit / 1048576).toFixed(0) + ' MB');
    return z.join('<br>');
  }

  async function uebersetzeViele(ids, von, nach, hin, zurueck, weg) {
    let abbruch = false; const stopp = () => { abbruch = true; if (hin && hin.halt) hin.halt(); };
    if (hin) hin.beimHalt = () => { abbruch = true; };
    let stand = 0, standText = '';   // Tempo-Limit: sichtbar warten statt stehenzubleiben
    if (hin) hin.meldeWarten = (ms, v, n) => fb.setze(stand, (standText || 'Erste Seite') + ' · Anbieter bremst (Tempo-Limit), warte ' + Math.round(ms / 1000) + ' s — Versuch ' + v + ' von ' + n);   // „⏹ Abbrechen" auf der Chrome-Fläche
    const fb = fortschritt('Übersetzung ' + von.toUpperCase() + ' → ' + nach.toUpperCase(), stopp);
    const bericht = []; const t0 = Date.now();
    // Gereinigt wird alles, was das Gerät verlässt: die KI des Nutzers UND „Mit Chrome übersetzen" (der Text geht an Googles
    // Übersetzer — Klaus 2026-10-14: „Ja, Chrome-Übersetzen auch reinigen"). Der Übersetzer im Browser bleibt auf dem Gerät.
    const rein = weg !== 'browser' ? kiReiniger(weg === 'chrome' ? 'chrome' : 'uebersetzung') : null;
    let schrift = null;
    try { schrift = await UE.schriftLaden('vendor/'); } catch (e) { fb.zu(); toast('⚠️ ' + (e.message || e)); return; }
    for (let k = 0; k < ids.length && !abbruch; k++) {
      const d = S.docs.find(x => x.id === ids[k]) || await DB.get('docs', ids[k]); if (!d) continue;
      await ganzesDok(d).catch(() => {});
      const vor = ids.length > 1 ? `Dokument ${k + 1}/${ids.length} · ` : '';
      const zeile = { name: d.name, seiten: d.pages.length, hinweise: [] };
      try {
        const bytes = await DB.getFile(d.id);
        const jid = jobId(d.id, von, nach);
        const alt = await jobLesen(jid);
        const ohneVor = (hin.stat && hin.stat.ohne) || 0, maskeZahl = () => ((hin.stat && hin.stat.maskeOhne) || 0) + ((zurueck && zurueck.stat && zurueck.stat.maskeOhne) || 0), maskeVor = maskeZahl();
        hin.info = { zweck: 'seite', dok: d.id }; if (zurueck) zurueck.info = { zweck: 'gegenprobe', dok: d.id };   // für die Maske: Ausnahmen je Dokument
        const maskeSagen = () => { const n = maskeZahl() - maskeVor; if (n) zeile.hinweise.push(n + ' Absatz/Absätze blieben im Original: Die KI hat dort Platzhalter der Maske verändert.'); };
        const neuVor = (hin.stat && hin.stat.neustarts) || 0, zerVor = (hin.stat && hin.stat.zerlegt) || 0;
        const vorN = rein ? rein.st.n : 0;
        const reinigen = rein ? async (roh, bild, scale, seite) => {
          const img = bild.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, bild.width, bild.height);
          const g = WFP.Reinigung.reinigeRoh(roh, img, scale);
          if (!g.entfernt.length) return g.roh;
          if (!(await rein.halt(d, g.entfernt.map(e => Object.assign({ seite }, e))))) { abbruch = true; return false; }
          return g.roh;
        } : null;
        const r = await UE.lauf({ bytes, uebersetzer: hin, stand: alt, abbruch: () => abbruch, reinigen, ocr: { basis: 'vendor/', von, bilder: !!EINST.ueBilder },
          speichere: st => DB.put('files', { id: jid, job: st }),
          melde: (i, n, info) => { stand = (k + i / n) / ids.length; standText = info.text ? vor + info.text : `${vor}Seite ${i} von ${n}${info.neu ? ' · ' + (info.ms / info.neu / 1000).toFixed(1) + ' s je Seite' : ''}`; fb.setze(stand, standText); } });
        if (rein && rein.st.n > vorN) {
          await WFP.dokSetzen(S, DB, d.id, x => vermerkeEintragen(x, d.kiEntfernt));
          zeile.hinweise.push((rein.st.n - vorN) + ' Stück(e) versteckter Text wurden nicht mitgeschickt — sie stehen im Prüfbericht des Dokuments.');
        }
        zeile.ocr = r.ocrSeiten;
        if (r.ocrFehler) zeile.hinweise.push('Texterkennung für gescannte Seiten nicht verfügbar (' + r.ocrFehler + ') — diese Seiten bleiben unübersetzt.');
        zeile.ms = r.ms; zeile.neu = r.neu; zeile.fertig = r.fertig;
        if (r.neu) { EINST.ueMsSeite = Math.round(r.ms / r.neu); einstSpeichern(); }
        const neuN = ((hin.stat && hin.stat.neustarts) || 0) - neuVor, zerN = ((hin.stat && hin.stat.zerlegt) || 0) - zerVor;
        if (neuN || zerN) zeile.hinweise.push(`Der Übersetzer im Browser ist unterwegs ${neuN} Mal neu gestartet worden${zerN ? ' und hat ' + zerN + ' lange Absätze Satz für Satz übersetzt' : ''}${r.fehler ? '' : ' — danach lief es weiter'}.`);
        if (weg === 'chrome' && k === 0 && EINST.ueRueck) zeile.hinweise.push('Eine Gegenprobe gibt es auf dem Chrome-Weg nicht — Chrome übersetzt die Seite immer nur in eine Sprache.');
        if (weg === 'chrome' && hin.stat.ohne > ohneVor) zeile.hinweise.push((hin.stat.ohne - ohneVor) + ' Absatz/Absätze hat Chrome nicht übersetzt — sie stehen im Original da.');
        if (r.fehler && !abbruch) zeile.hinweise.push('Der Übersetzer hat abgebrochen: ' + r.fehler + (/Tempo-Limit/.test(r.fehler) ? ' — dein Konto beim Anbieter erlaubt nur wenige Anfragen je Minute; die App hat über zwei Minuten gewartet. ' + (wegAus('chrome') ? 'Später fortsetzen oder das Limit beim Anbieter erhöhen (Mistral: Admin → Limits).' : 'Später fortsetzen, das Limit beim Anbieter erhöhen (Mistral: Admin → Limits) oder „🌐 Mit Chrome übersetzen" nehmen (ohne Limit).') : /429|Kontingent/.test(r.fehler) ? ' — das Kontingent des Anbieters ist für den Moment erschöpft; später erneut starten.' : ''));
        // Teilergebnis: fertige Seiten übersetzt, der Rest im Original — damit das
        // bisher Übersetzte zu SEHEN ist (vorher stand es nur im Speicher).
        const teil = r.abgebrochen || !!r.fehler;
        if (teil && !r.fertig) { zeile.hinweise.push('Noch keine Seite übersetzt — es gibt kein Teilergebnis.'); zeile.ohneErgebnis = true; bericht.push(zeile); break; }
        const altTeile = (await DB.all('docs')).filter(x => x.teil && x.uebersetzung && x.uebersetzung.quelle === d.id && x.uebersetzung.nach === nach && !x.uebersetzung.gegenprobe);
        for (const x of altTeile) { await DB.del('docs', x.id); await DB.del('files', x.id); }
        fb.setze((k + 1) / ids.length, vor + 'PDF wird gebaut …');
        const nameNeu = d.name + ' [' + nach.toUpperCase() + (teil ? ', Teil ' + r.fertig + ' von ' + r.n : '') + ']';
        const out = await UE.pdfBauen(bytes, r.stand.seiten, schrift, { titel: nameNeu, nach });
        const zielO = await ergebnisOrdner(d, nach, nach.toUpperCase());
        const neu = await neuesDok(nameNeu, out.bytes, 'uebersetzung', zielO.id, null, false, WFP.PdfRein.erben(d));
        zeile.ordner = zielO.name; zeile.neuId = neu.id;
        neu.uebersetzung = { von, nach, quelle: d.id, weg, am: jetzt() };
        if (teil) {
          neu.teil = { fertig: r.fertig, n: r.n };
          await DB.put('docs', neu);
          zeile.teil = true; zeile.groesse = out.bytes.length; zeile.hinweise.push(...out.hinweise);
          zeile.hinweise.push(`Teilübersetzung: ${r.fertig} von ${r.n} Seiten. „🌐 Übersetzen" mit denselben Sprachen setzt fort und ersetzt dieses Teil-PDF durch das vollständige.`);
          maskeSagen(); bericht.push(zeile); break;
        }
        // Felder des Originals kommen mit — übersetzt, an derselben Stelle (Formular auf Russisch ausfüllen)
        const mit = (d.fields || []).filter(f => f.geprueft);
        if (mit.length) {
          try { neu.fields = await felderUebersetzen(mit, hin, true, d.id); zeile.felder = mit.length; }
          catch (e) { zeile.hinweise.push('Die Felder ließen sich nicht übersetzen (' + (e.message || e) + ') — bitte im übersetzten Dokument neu erkennen.'); }
        }
        await DB.put('docs', neu);
        zeile.groesse = out.bytes.length; zeile.hinweise.push(...out.hinweise);
        if (zurueck) {
          const rid = jobId(d.id, von, nach, true);
          const rs = await UE.rueck(r.stand, zurueck, { stand: await jobLesen(rid), abbruch: () => abbruch,
            speichere: st => DB.put('files', { id: rid, job: st }),
            melde: (i, n) => fb.setze((k + i / n) / ids.length, `${vor}Gegenprobe ${nach.toUpperCase()} → ${von.toUpperCase()} · Seite ${i} von ${n}`) });
          if (rs.seiten.some(s => s && !s.u)) { zeile.hinweise.push('Gegenprobe angehalten — ein neuer Lauf setzt sie fort.'); bericht.push(zeile); break; }
          const ro = await UE.pdfBauen(bytes, rs.seiten, schrift, { titel: d.name + ' [' + nach.toUpperCase() + '→' + von.toUpperCase() + ' Gegenprobe]', nach: von });
          const gpO = await ergebnisOrdner(d, 'gp:' + nach + '-' + von, 'Gegenprobe ' + nach.toUpperCase() + '→' + von.toUpperCase());
          const gp = await neuesDok(d.name + ' [' + nach.toUpperCase() + '→' + von.toUpperCase() + ' Gegenprobe]', ro.bytes, 'uebersetzung', gpO.id, null, false, WFP.PdfRein.erben(d));
          gp.uebersetzung = { von: nach, nach: von, quelle: d.id, weg, gegenprobe: true, am: jetzt() }; await DB.put('docs', gp);
          await DB.del('files', rid);
        }
        await DB.del('files', jid); maskeSagen();
      } catch (e) { console.error(e); zeile.hinweise.push('Fehler: ' + (e.message || e) + ' — bisher Übersetztes ist gespeichert, ein neuer Lauf setzt fort.'); }
      bericht.push(zeile);
    }
    fb.zu();
    try { if (hin && hin.zu) hin.zu(); if (zurueck && zurueck.zu) zurueck.zu(); } catch (_) {}
    await ladeBibliothek();
    const st = [hin && hin.stat, zurueck && zurueck.stat].filter(Boolean);
    const zeichen = st.reduce((n, s) => n + s.zeichen, 0), tokE = st.reduce((n, s) => n + (s.tokenEin || 0), 0), tokA = st.reduce((n, s) => n + (s.tokenAus || 0), 0);
    const neuS = bericht.reduce((n, z) => n + (z.neu || 0), 0);
    window.__wfpdfBericht = { bericht, zeichen, tokE, tokA, ms: Date.now() - t0, speicherMB: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null };
    dialog(`<h2>🌐 Übersetzung ${abbruch ? 'angehalten' : bericht.some(z => z.teil) ? 'unvollständig — Teilergebnis liegt bereit' : bericht.some(z => z.ohneErgebnis) ? 'abgebrochen — noch nichts übersetzt' : 'fertig'}</h2>
      <ul>${bericht.map(z => `<li><b>${nm(z.name)}</b> · ${z.fertig != null ? z.fertig + ' von ' + z.seiten + ' Seiten' : ''}${z.neu ? ' · ' + (z.ms / z.neu / 1000).toFixed(1) + ' s je neu übersetzter Seite' : ''}${z.groesse ? ' · Ergebnis ' + (z.groesse >= 1048576 ? (z.groesse / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(z.groesse / 1024)) + ' KB') : ''}${z.ordner ? ' · liegt in „' + nm(z.ordner) + '"' : ''}${z.felder ? ' · ' + z.felder + ' Felder übersetzt mitgenommen' : ''}${z.neuId ? ` <button class="knopf klein" data-oeffne="${h(z.neuId)}">${z.teil ? '👁 Teilübersetzung öffnen' : '✏️ Öffnen: Felder setzen / ausfüllen'}</button>` : ''}${z.hinweise.length ? '<ul>' + z.hinweise.map(x => '<li class="hinweis">' + h(x) + '</li>').join('') + '</ul>' : ''}</li>`).join('')}</ul>
      ${S.ausApp && !abbruch && !matchMedia('(display-mode: standalone)').matches ? '<p class="hinweis" data-zurueckapp><b>Zurück in die App:</b> die Übersetzung liegt hier in der Bibliothek. In der App oben <b>⟳ (Aktualisieren)</b> tippen — dann liest sie denselben Speicher neu und zeigt sie. Diesen Chrome-Tab kannst du danach schließen. Fehlt sie dort, „⬇ PDF" hier im Tab ausgeben.</p>' : ''}
      <p class="hinweis">Gemessen: ${neuS} Seiten in ${((Date.now() - t0) / 1000).toFixed(0)} s · ${zeichen.toLocaleString('de-DE')} Zeichen übersetzt${tokE || tokA ? ` · ${tokE.toLocaleString('de-DE')} Token hin, ${tokA.toLocaleString('de-DE')} Token zurück (${h(hin.stat.modell || '')}) — den Preis je Token nennt der Anbieter` : ''}${performance.memory ? ' · Speicher ' + (performance.memory.usedJSHeapSize / 1048576).toFixed(0) + ' MB' : ''}.</p>
      <div class="zeile"><button class="knopf rot" data-x>OK</button></div>`, (dl, zu) => { dl.querySelector('[data-x]').onclick = zu; dl.querySelectorAll('[data-oeffne]').forEach(b => b.onclick = () => { zu(); oeffneDok(b.dataset.oeffne); }); });
    if (!abbruch) hops();
  }

  /* ---------- Einstellungen, Hilfe ---------- */
  /* ---------- Sprache der App (Klaus 2026-09-26) ----------
     Übersetzt wird offline in assets/sprache.js. Hier nur die Wahl. */
  function spracheWaehlen() {
    const SP = WFP.Sprache;
    dialog(`<h2>🗣 Sprache der App</h2>
      <p class="hinweis">Knöpfe, Hinweise und Erklärungen erscheinen in der gewählten Sprache — ohne Internet. Deine Dokumente, Ordner und Feldnamen bleiben, wie sie sind.</p>
      <div class="sprach-liste">${SP.SPRACHEN.map(x => `<button class="wahl${x.code === SP.lang ? ' on' : ''}" data-sp="${x.code}" lang="${x.code}"${x.rtl ? ' dir="rtl"' : ''}><b data-kein-ue>${h(x.name)}</b></button>`).join('')}</div>
      <label class="haken"><input type="checkbox" data-tipps${SP.tipps ? ' checked' : ''}> Hinweise beim Zeigen auf Knöpfe (Tooltips) anzeigen</label>
      <div class="zeile"><button class="knopf rot" data-x>Fertig</button></div>`, (d, zu) => {
      d.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => {
        SP.setzen(b.dataset.sp);
        d.querySelectorAll('[data-sp]').forEach(x => x.classList.toggle('on', x === b));
      });
      d.querySelector('[data-tipps]').onchange = e => SP.tippsSetzen(e.target.checked);
      d.querySelector('[data-x]').onclick = zu;
    });
  }
  /* Spracheingabe fürs Suchfeld (Klaus 2026-09-26, Laufbalken 2026-09-27).
     Der Baustein steht in assets/sprechen.js (byte-1:1 auch in den WorkFlohs): Laufbalken mit
     Strichen, solange Sprache ankommt, Pünktchen in den Pausen, und der Text steht schon beim
     Sprechen im Feld. Gesucht wird, sobald die Aufnahme zu Ende ist — die Suche nach Bedeutung
     rechnet, und sie soll nicht bei jedem halben Wort neu anfangen.
     Die Erkennung schickt die Aufnahme an den Browser-Hersteller (Chrome: Google) — das steht am Knopf. */
  const MIC_LANG = { de: 'de-DE', en: 'en-US', ru: 'ru-RU', ar: 'ar-SA' };
  function spracheingabe() {
    const k = $('bibMic'), feld = $('bibSuche'); if (!k || !feld || !window.WFSprechen) return;
    let erstes = true;
    WFSprechen.anhaengen({ knopf: k, nach: $('bibForm'), feld,
      sprache: () => { if (erstes) { toast('🎤 Ich höre zu … (die Aufnahme geht zur Erkennung an Google)'); erstes = false; } return MIC_LANG[(WFP.Sprache && WFP.Sprache.lang) || 'de'] || 'de-DE'; },
      text: (t, fertig) => { feld.value = t; if (fertig) { S.suche = t; zeichneBibliothek(); } },
      meldung: toast });
  }
  function spracheKnopf() { const b = $('btnSprache'); if (b && WFP.Sprache) b.querySelector('span').textContent = WFP.Sprache.SPRACHEN.find(x => x.code === WFP.Sprache.lang).kurz; }
  document.addEventListener('wfp-sprache', () => {
    spracheKnopf();
    // Die Felder auf der Seite sind geschützt und wurden beim Bauen übersetzt — neu bauen.
    if (S.doc && $('sc-ed').classList.contains('on')) { try { for (let i = 0; i < S.doc.pages.length; i++) zeichneFelder(i); zeichneFuss(); } catch (_) {} }
  });

  /* 🔐 BIBLIOTHEK SICHERN UND ZURÜCKHOLEN (Klaus 2026-10-02: „Workflow soll dasselbe bekommen.
     Dieselbe Sicherung." · „Tief im Browser-Speicher, ohne dass gelöscht wird").
     Zwei Dinge, und beide stehen in EINEM Dialog:
     1 · die Sicherungsdatei — alle Ordner, Dokumente und PDFs, verschlüsselt mit einem eigenen
         Passwort (assets/sicherung.js + das Schloss assets/schluesseltresor.js, byte-1:1 aus
         kim-hub-company). Das Passwort wird nirgends gespeichert. Zurückholen fügt hinzu,
         überschreibt nie.
     2 · der dauerhafte Speicher — navigator.storage.persist(). Die Zusage gibt der BROWSER, nicht
         die App; ob er sie gegeben hat, steht da, statt still angenommen zu werden.
     Die Erinnerung über der Liste erscheint, wenn eigene Dokumente da sind (die Beispiele zählen
     nicht) und die letzte Sicherung fehlt oder älter als 14 Tage ist. „Später" gilt für diesen Besuch. */
  const SICH_ZULETZT = 'wfpdf_sicherung_zuletzt', SICH_SPAETER = 'wfpdf_sicherung_spaeter';
  const lsLies = (k, ss) => { try { return (ss ? sessionStorage : localStorage).getItem(k); } catch (_) { return null; } };
  const lsSetz = (k, v, ss) => { try { (ss ? sessionStorage : localStorage).setItem(k, v); } catch (_) {} };
  const BEISPIEL_NAMEN = ['Workfloh-PDF-Benutzerhandbuch', 'Beispiel-Amtsformular-Bewohnerparkausweis'];
  const eigeneDocs = () => S.docs.filter(d => !BEISPIEL_NAMEN.includes(d.name));
  const DAUER_TEXT = {
    ja: '✅ Der Browser hat dauerhafte Speicherung zugesagt: er löscht diese Daten nicht von selbst, wenn Platz knapp wird. Löschen kann sie weiter, wer die Browserdaten löscht — dagegen hilft nur die Sicherungsdatei.',
    nein: '⚠️ Dauerhafte Speicherung ist NICHT zugesagt: der Browser darf diese Daten bei Platzmangel löschen. Tippe auf „Dauerhaft speichern lassen" — manche Browser sagen erst zu, wenn die App installiert ist oder öfter benutzt wurde.',
    unbekannt: 'Dieser Browser gibt keine Auskunft, ob er dauerhaft speichert. Die Sicherungsdatei ist der sichere Weg.'
  };
  async function dauerStand() { try { if (!navigator.storage || !navigator.storage.persisted) return 'unbekannt'; return (await navigator.storage.persisted()) ? 'ja' : 'nein'; } catch (_) { return 'unbekannt'; } }
  async function dauerBitten() { try { if (!navigator.storage || !navigator.storage.persist) return 'unbekannt'; return (await navigator.storage.persist()) ? 'ja' : 'nein'; } catch (_) { return 'unbekannt'; } }
  const SICH_FEHLER = {
    'passwort': 'Das Passwort passt nicht zu dieser Sicherung.',
    'fassung': 'Diese Sicherung stammt aus einer anderen Fassung der App und lässt sich hier nicht öffnen.',
    'keine-sicherung': 'Diese Datei ist keine Sicherung von Workfloh PDF.',
    'schloss-fehlt': 'Das Schloss (Verschlüsselung) ist nicht geladen — die Seite einmal neu laden.'
  };
  function sicherungErinnerung() {
    const el = $('sicherungErinnerung'); if (!el) return;
    const SI = WFP.Sicherung;
    const n = eigeneDocs().length, zuletzt = lsLies(SICH_ZULETZT);
    if (!SI || !SI.erinnernNoetig(n, zuletzt, lsLies(SICH_SPAETER, true) === '1')) { el.hidden = true; el.innerHTML = ''; return; }
    const tage = SI.tageSeit(zuletzt);
    el.innerHTML = `<span>🔐 ${isFinite(tage) ? 'Die letzte Sicherung ist ' + Math.floor(tage) + ' Tage alt.' : 'Für deine Dokumente gibt es noch keine Sicherung.'} Löscht jemand die Browserdaten, sind sie sonst weg.</span>`
      + '<button class="knopf klein rot" data-sich-jetzt>Jetzt sichern</button><button class="knopf klein" data-sich-spaeter>Später</button>';
    el.hidden = false;
    el.querySelector('[data-sich-jetzt]').onclick = sicherungDialog;
    el.querySelector('[data-sich-spaeter]').onclick = () => { lsSetz(SICH_SPAETER, '1', true); sicherungErinnerung(); };
  }
  function sicherungDialog() {
    const SI = WFP.Sicherung;
    const zuletzt = lsLies(SICH_ZULETZT);
    dialog(`<h2>🔐 Bibliothek sichern</h2>
      <p class="hinweis">Alle Ordner, Dokumente (mit Feldern und Einträgen) und PDF-Dateien in <b>eine Datei</b>, verschlüsselt mit einem eigenen Passwort. In der Datei steht kein lesbarer Text. Mit dabei: die Originalfotos noch ungeprüfter Dokumente, im Namen als „Original, ungeprüft“ vermerkt. Nicht mit dabei: KI-Schlüssel und Einstellungen.</p>
      ${S.docs.some(x => x.pdfRest) ? `<div class="hinweis" data-rest-hinweis><p>⚠️ Diese PDFs ließen sich nicht aufräumen. Gelöschte Seiten oder Einträge gehen in die Sicherung mit:</p><ul>${S.docs.filter(x => x.pdfRest).slice(0, 8).map(x => `<li>${nm(x.name)}</li>`).join('')}</ul></div>` : ''}
      <p class="hinweis" data-sich-zuletzt>${zuletzt ? 'Letzte Sicherung: ' + h(new Date(zuletzt).toLocaleDateString('de-DE')) + '.' : 'Noch keine Sicherung erstellt.'}</p>
      <h3 style="margin:12px 0 0;font-size:1rem">Sicherung erstellen</h3>
      <label>Passwort (mindestens ${SI ? SI.MIN_PW : 8} Zeichen)</label><input type="password" id="siPw1" autocomplete="new-password">
      <label>Passwort noch einmal</label><input type="password" id="siPw2" autocomplete="new-password">
      <p class="hinweis">⚠️ Das Passwort wird nirgends gespeichert. Wer es vergisst, bekommt die Sicherung nicht mehr auf.</p>
      <div class="zeile" style="justify-content:flex-start"><button class="knopf rot" id="siErstellen">⬇ Sicherung erstellen</button></div>
      <p class="hinweis" id="siErg" data-sich-ergebnis></p>
      <h3 style="margin:12px 0 0;font-size:1rem">Sicherung zurückholen</h3>
      <p class="hinweis">Fügt hinzu, was fehlt. Vorhandene Dokumente bleiben, wie sie sind.</p>
      <label>Sicherungsdatei</label><input type="file" id="siDatei" accept=".json,application/json">
      <label>Passwort der Sicherung</label><input type="password" id="siPwZ" autocomplete="off">
      <div class="zeile" style="justify-content:flex-start"><button class="knopf" id="siZurueck">⬆ Zurückholen</button></div>
      <p class="hinweis" id="siZErg" data-sich-zurueck></p>
      <h3 style="margin:12px 0 0;font-size:1rem">Speicher des Browsers</h3>
      <p class="hinweis" id="siDauer" data-dauer="?">…</p>
      <div class="zeile" style="justify-content:flex-start"><button class="knopf" id="siDauerKnopf">📌 Dauerhaft speichern lassen</button></div>
      <div class="zeile"><button class="knopf" data-x>Schließen</button></div>`, (d, zu) => {
      const q = s => d.querySelector(s);
      const dauerZeigen = st => { const p = q('#siDauer'); p.dataset.dauer = st; p.textContent = DAUER_TEXT[st]; };
      dauerStand().then(dauerZeigen);
      q('#siDauerKnopf').onclick = async () => dauerZeigen(await dauerBitten());
      q('[data-x]').onclick = zu;
      q('#siErstellen').onclick = async () => {
        const e = q('#siErg'), p1 = q('#siPw1').value, p2 = q('#siPw2').value;
        if (!SI) { e.textContent = SICH_FEHLER['schloss-fehlt']; return; }
        if (p1.length < SI.MIN_PW) { e.textContent = 'Das Passwort braucht mindestens ' + SI.MIN_PW + ' Zeichen.'; return; }
        if (p1 !== p2) { e.textContent = 'Die beiden Passwörter sind nicht gleich.'; return; }
        e.textContent = 'Verschlüssele … (das dauert einige Sekunden)';
        try {
          const r = await mitRuhe(() => SI.verschliessen(p1, DB));
          const tag = new Date().toISOString().slice(0, 10);
          laden('Workfloh-PDF-Sicherung-' + tag + '.json', new TextEncoder().encode(JSON.stringify(r.datei)), 'application/json');
          lsSetz(SICH_ZULETZT, r.datei.erstellt);
          q('#siPw1').value = q('#siPw2').value = '';
          e.textContent = `✅ Gesichert: ${r.docs} Dokument(e) in ${r.ordner} Ordner(n).` + (r.ohneDatei ? ` ${r.ohneDatei} Dokument(e) hatten keine Datei und fehlen darin.` : '') + ' Die Datei liegt im Download-Ordner — am besten zusätzlich woanders ablegen.';
          q('[data-sich-zuletzt]').textContent = 'Letzte Sicherung: ' + new Date(r.datei.erstellt).toLocaleDateString('de-DE') + '.';
          dauerZeigen(await dauerBitten());
          sicherungErinnerung();
        } catch (err) { e.textContent = '⚠️ ' + (SICH_FEHLER[err && err.message] || 'Die Sicherung ließ sich nicht erstellen: ' + (err && err.message || err)); }
      };
      q('#siZurueck').onclick = async () => {
        const e = q('#siZErg'), f = q('#siDatei').files[0], pw = q('#siPwZ').value;
        if (!SI) { e.textContent = SICH_FEHLER['schloss-fehlt']; return; }
        if (!f) { e.textContent = 'Bitte zuerst die Sicherungsdatei wählen.'; return; }
        if (!pw) { e.textContent = 'Bitte das Passwort der Sicherung eingeben.'; return; }
        e.textContent = 'Entschlüssele …';
        let datei; try { datei = JSON.parse(await f.text()); } catch (_) { e.textContent = '⚠️ ' + SICH_FEHLER['keine-sicherung']; return; }
        try {
          const inhalt = await SI.oeffnen(pw, datei);
          const r = await mitRuhe(() => SI.zusammenfuehren(DB, inhalt));
          q('#siPwZ').value = '';
          e.textContent = `✅ ${r.dazu} Dokument(e) dazu, ${r.schonDa} schon da` + (r.ordnerDazu ? `, ${r.ordnerDazu} Ordner dazu` : '') + '.' + (r.ohneDatei ? ` ${r.ohneDatei} Dokument(e) ohne Datei wurden übersprungen.` : '');
          await ladeBibliothek();
        } catch (err) { e.textContent = '⚠️ ' + (SICH_FEHLER[err && err.message] || 'Zurückholen ging nicht: ' + (err && err.message || err)); }
      };
    });
  }

  function einstellungen() {
    const opt = Object.entries(ER.ANBIETER).map(([k, a]) => `<option value="${k}"${k === EINST.anbieter ? ' selected' : ''}>${h(a.label)}</option>`).join('');
    dialog(`<h2>⚙️ Einstellungen</h2>
      <h3 style="margin:10px 0 0;font-size:1rem">${wegAus('kiErkennen') ? 'KI mit eigenem Schlüssel (freiwillig)' : 'KI-Felderkennung (freiwillig)'}</h3>
      <p class="hinweis">Ohne KI funktionieren Import, Linien-Erkennung, Felder setzen und Export vollständig offline. ${wegAus('kiErkennen') ? 'Mit eigenem Schlüssel (BYOK) übersetzt die KI Texte.' : 'Mit eigenem Schlüssel (BYOK) erkennt die KI auch Beschriftungen und Text.'} Standard ist Mistral mit Verarbeitung in der EU.</p>
      <label>Anbieter</label><select id="stAnb">${opt}</select>
      <label>Schlüssel <a id="stKonsole" target="_blank" rel="noopener" style="font-weight:400">— Schlüssel beim Anbieter holen ↗</a></label><input type="password" id="stKey" autocomplete="off" placeholder="nur in diesem Browser gespeichert">
      <label>Modell für die Felderkennung (leer = Vorgabe)</label><input type="text" id="stMod" placeholder="" data-kein-ue>
      <label>Modell für die Übersetzung (leer = Vorgabe)</label><input type="text" id="stUebMod" placeholder="" data-kein-ue>
      <div class="zeile" style="justify-content:flex-start"><button class="knopf" id="stTest">🔌 Verbindung testen</button><span class="hinweis" id="stTestErg"></span></div>
      <p class="hinweis">Der Schlüssel liegt unverschlüsselt im Speicher dieses Browsers (localStorage) und wird nur an den gewählten Anbieter geschickt.</p>
      <h3 style="margin:14px 0 0;font-size:1rem">Sprache der App</h3>
      <div class="zeile" style="justify-content:flex-start"><button class="knopf" id="stSprache">🗣 Sprache und Hinweise …</button></div>
      <h3 style="margin:14px 0 0;font-size:1rem">Erkennung</h3>
      <label style="font-weight:400"><input type="checkbox" id="stLin"${EINST.linien !== false ? ' checked' : ''}> Linien, Rahmen und Kästchen im Seitenbild suchen (offline)</label>
      ${window.WFPLesekern ? WFPLesekern.abschnittHtml() : ''}
      <h3 style="margin:14px 0 0;font-size:1rem">Speicher</h3>
      <p class="hinweis" id="stSpeicher">…</p>
      <div class="zeile" style="justify-content:flex-start"><button class="knopf" id="stSicherung">🔐 Bibliothek sichern und zurückholen …</button></div>
      ${window.WFPNetz ? WFPNetz.abschnittHtml() : ''}
      <p class="hinweis"><a href="impressum.html" target="_blank" rel="noopener">Impressum, Datenschutz &amp; Haftung</a></p>
      ${$('btnInstall').hidden ? '' : '<div class="zeile" style="justify-content:flex-start" data-einst-install><button class="knopf rot" id="stInstall">📲 Als App installieren</button></div>'}
      <div class="zeile"><button class="knopf" data-x>Abbrechen</button><button class="knopf rot" data-ok>Speichern</button></div>
      <button type="button" class="update-fahne" data-update-fahne hidden></button>
      <p class="hinweis einst-version" data-einst-version>Version ${h(versionNummer())}</p>`, (d, zu) => {
      versionZeigen(); fahneZeigen(d);
      const anb = d.querySelector('#stAnb'), key = d.querySelector('#stKey'), mod = d.querySelector('#stMod'), kon = d.querySelector('#stKonsole');
      const tmp = { schluessel: Object.assign({}, EINST.schluessel), modell: Object.assign({}, EINST.modell), uebModell: Object.assign({}, EINST.uebModell) };
      const umod = d.querySelector('#stUebMod');
      let akt = anb.value;
      const zeige = () => { const a = ER.ANBIETER[anb.value]; key.value = tmp.schluessel[anb.value] || ''; mod.value = tmp.modell[anb.value] || ''; mod.placeholder = a.modell; umod.value = tmp.uebModell[anb.value] || ''; umod.placeholder = UE.KI_TEXTMODELL[anb.value] || a.modell; kon.href = a.konsole; akt = anb.value; };
      const merke = () => { tmp.schluessel[akt] = key.value.trim(); tmp.modell[akt] = mod.value.trim(); tmp.uebModell[akt] = umod.value.trim(); };
      anb.onchange = () => { merke(); zeige(); d.querySelector('#stTestErg').textContent = ''; };
      zeige();
      d.querySelector('#stSprache').onclick = spracheWaehlen;
      d.querySelector('#stSicherung').onclick = () => { zu(); sicherungDialog(); };
      if (window.WFPLesekern) WFPLesekern.binden(d);   // Texterkennung „Genau“/„Schnell“ (assets/lesekern-anschluss.js): wirkt sofort
      if (window.WFPNetz) WFPNetz.binden(d);   // „Im Netz antworten“ (assets/netz.js): schaltet sofort, nicht erst mit „Speichern“
      /* Installieren auch hier (Klaus 2026-10-18: „unter Einstellungen … so wie bei meinem Rezeptbuch“).
         Derselbe Weg wie der Knopf oben; als App ist der obere verborgen und dieser fehlt. */
      const stInst = d.querySelector('#stInstall'); if (stInst) stInst.onclick = () => { zu(); $('btnInstall').click(); };
      d.querySelector('#stTest').onclick = async () => {
        merke(); const e = d.querySelector('#stTestErg'); e.textContent = 'prüfe …';
        try { const m = await ER.kiTest({ anbieter: anb.value, schluessel: tmp.schluessel[anb.value], modell: tmp.modell[anb.value] }); e.textContent = '✅ Verbindung steht (' + m + ')'; }
        catch (err) { e.textContent = '⚠️ ' + (err.message || err); }
      };
      if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(async est => {
        const pers = navigator.storage.persisted ? await navigator.storage.persisted() : false;
        d.querySelector('#stSpeicher').textContent = `Belegt: ${(est.usage / 1048576).toFixed(1)} MB. ${pers ? 'Der Browser hat dauerhafte Speicherung zugesagt.' : 'Dauerhafte Speicherung ist nicht zugesagt — der Browser darf bei Platzmangel löschen. Wichtige Ergebnisse als PDF sichern.'}`;
      }); else d.querySelector('#stSpeicher').textContent = 'Keine Angabe vom Browser.';
      d.querySelector('[data-x]').onclick = zu;
      d.querySelector('[data-ok]').onclick = () => { merke(); EINST.anbieter = anb.value; EINST.schluessel = tmp.schluessel; EINST.modell = tmp.modell; EINST.uebModell = tmp.uebModell; EINST.linien = d.querySelector('#stLin').checked; einstSpeichern(); zu(); toast('⚙️ gespeichert'); };
    });
  }
  function installHinweis(fertig) {
    dialog(`<h2>📲 ${fertig ? 'Workfloh PDF ist installiert' : 'Als App installieren'}</h2>
      ${fertig ? '' : `<p>Chrome bietet die Installation gerade nicht von selbst an. So geht es von Hand:</p>
      <ol><li>Chrome-Menü <b>⋮</b> oben rechts öffnen</li><li><b>„App installieren"</b> oder <b>„Zum Startbildschirm hinzufügen"</b> wählen</li><li>Bestätigen</li></ol>
      <p class="hinweis">Steht dort <b>„Workfloh PDF öffnen"</b>, ist die App schon installiert.</p>`}
      <p><b>Wo die App liegt:</b> in der <b>App-Liste</b> des Tablets (vom Startbildschirm nach oben wischen, „Workfloh PDF" suchen). Aufs Startbild kommt sie nur, wenn der Samsung-Startbildschirm das zulässt: Einstellungen → Startbildschirm → <b>„Neue Apps zum Startbildschirm hinzufügen"</b>. Sonst in der App-Liste lange drücken und aufs Startbild ziehen.</p>
      <p class="hinweis">DeX und Tablet-Modus haben getrennte Chrome-Installationen: eine in DeX installierte App erscheint im DeX-App-Menü, nicht zwingend im Tablet-Modus.</p>
      <div class="zeile"><button class="knopf rot" data-x>OK</button></div>`, (d, zu) => d.querySelector('[data-x]').onclick = zu);
  }
  /* 🎬 Erklärvideo (Klaus 2026-09-28): liegt auf der Webseite (Workfloh-PDF-Page, gleiche Adresse),
     wird erst auf Tipp geladen und steht NICHT im Offline-Vorrat (sw.js lässt .mp4 durch).
     Offline sagt der Dialog das, statt ein leeres Video zu zeigen. Arabisch gibt es nicht → Englisch. */
  const WEBSEITE = 'https://lausiklauskn-png.github.io/Workfloh-PDF-Page/';
  /* Hochkant (Klaus 2026-09-28: „wenn es hochkant geht, dann da weitermachen, wo das Querformat aufgehört hat,
     ohne Verzögerung"): hochkant läuft dasselbe GANZE Video hochkant (workfloh-pdf-hochvoll*.mp4). Jede Szene
     ist dort auf die Länge des Querformats gebracht — gleiche Sekunden, gleiche Musik. Nach dem Start lädt die
     andere Lage verborgen und stumm mit; gedreht wird nur umgeschaltet (Zeit übernehmen, zeigen, weiter).
     Nicht im Vollbild (dort dreht der Browser selbst). */
  const LAGE_HOCH = window.matchMedia ? matchMedia('(orientation: portrait)') : null;
  const istHoch = () => !!(LAGE_HOCH && LAGE_HOCH.matches);
  /* Zwei Teile (Klaus 2026-10-06): das Erklärvideo und, angehängt, der kurze Film „Versteckte Befehle erkennen"
     (assets/neu-befehle-quer|hoch[-en|-ru].mp4 auf der Webseite, 26 s). Er läuft von selbst, wenn das
     Erklärvideo zu Ende ist, und hat einen eigenen Knopf. Das Erklärvideo selbst ist unverändert. */
  /* Kapitel des kurzen Films (Klaus 2026-10-06: „zu welcher Szene man springen kann … anhalten, um sie zu studieren").
     Gleiche Sekunden wie window.KAPITEL in Workfloh-PDF-Page/video/neu-befehle.html (dort auch assets/kapitel-neu-befehle.json). */
  const KAPITEL_NEU = [[4.5, 'Der Täter'], [16, 'Die KI gehorcht'], [22, 'Trick 1'], [30, 'Trick 2'], [38.3, 'Trick 3'], [47.8, 'Der Schutz'], [56.1, 'Überblick']];
  function videoFuer(lang, hoch, teil) {
    const sp = ['de', 'en', 'ru'].includes(lang) ? lang : 'en', zus = sp === 'de' ? '' : '-' + sp;
    if (teil === 'neu') return { sp, hoch: !!hoch, teil, ersatz: sp !== lang, src: WEBSEITE + 'assets/neu-befehle-' + (hoch ? 'hoch' : 'quer') + zus + '.mp4',
      poster: WEBSEITE + 'assets/poster-neu-befehle-' + (hoch ? 'hoch' : 'quer') + '-' + sp + '.jpg' };
    const art = hoch ? 'hochvoll' : 'quer';
    return { sp, hoch: !!hoch, teil: 'haupt', ersatz: sp !== lang, src: WEBSEITE + 'assets/workfloh-pdf-' + art + zus + '.mp4',
      poster: WEBSEITE + 'assets/poster-' + (hoch ? 'hochvoll-' : '') + sp + '.jpg' };
  }
  function erklaervideo() {
    const lang = (window.WFP && WFP.Sprache && WFP.Sprache.lang) || 'de';
    const v = videoFuer(lang, istHoch());
    const offline = navigator.onLine === false;
    const zu0 = dialog(`<h2>🎬 Erklärvideo</h2>
      ${v.ersatz ? '<p class="hinweis" data-ersatz>Das Video gibt es auf Deutsch, Englisch und Russisch — hier läuft die englische Fassung.</p>' : ''}
      <p class="hinweis" data-offline ${offline ? '' : 'hidden'}>Ohne Internet lässt sich das Video nicht laden. Es liegt auf der Webseite und wird nicht auf dem Gerät gespeichert.</p>
      ${offline ? '' : `<div class="zeile" data-teile><button class="knopf" data-teil="haupt" aria-pressed="true">▶ Erklärvideo</button><button class="knopf" data-teil="neu" aria-pressed="false">▶ Neu: Versteckte Befehle</button></div>
      <div class="zeile" data-kapitel hidden style="justify-content:flex-start;margin-top:4px">${KAPITEL_NEU.map(([s, n]) => `<button class="knopf" data-ab="${s}"><b>${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}</b> ${n}</button>`).join('')}</div>
      <div data-buehne><video data-erklaer controls playsinline preload="metadata" poster="${v.poster}" src="${v.src}"></video></div>`}
      <div class="pruef-neu" data-neu><b>Neu, als kurzer Film nach dem Erklärvideo: versteckte Befehle erkennen.</b> Im Hintergrund prüft Workflow PDF jedes Dokument beim ersten Öffnen, ab 61 Seiten erst nach einer Rückfrage — mit den Prüfungen aus dem Auslieferungsprüfer und dem Sende-Prüfer, auf diesem Gerät und ohne Internet. Unsichtbarer Text im PDF, blasse Schrift im Foto, Anweisungen an eine KI und Text in den Bildpunkten werden rot markiert, nicht gelöscht. Zum Ausprobieren: Hilfe (?) → „🛡 Versteckte Befehle erkennen".</div>
      <p class="hinweis"><a href="${WEBSEITE}" target="_blank" rel="noopener">Alle Kapitel und das Video hochkant auf der Webseite</a></p>
      <div class="zeile"><button class="knopf rot" data-x>Schließen</button></div>`, (d, zu) => {
      let vid = d.querySelector('video'), zweit = null, teil = 'haupt';
      const masse = (el, hoch) => { el.style.cssText = 'border-radius:10px;background:#000;margin:0 auto;' + (el.hidden ? 'display:none;' : 'display:block;') + (hoch ? 'width:auto;max-width:100%;height:min(62vh,640px);aspect-ratio:9/16' : 'width:100%'); };
      if (vid) masse(vid, v.hoch);
      const vorbereiten = () => {   // die andere Lage lädt still mit
        if (zweit || !vid || !vid.isConnected) return;
        const n = videoFuer(lang, !istHoch(), teil);
        zweit = document.createElement('video');
        zweit.playsInline = true; zweit.controls = true; zweit.preload = 'auto'; zweit.muted = true; zweit.hidden = true; zweit.src = n.src;
        zweit.setAttribute('data-erklaer', ''); masse(zweit, n.hoch);
        vid.after(zweit);
      };
      // auf dem Dialog statt am Element: vid und zweit tauschen beim Drehen, und ein Teilwechsel legt zweit neu an
      d.addEventListener('playing', e => { if (e.target === vid) vorbereiten(); }, true);
      const teilWechseln = (neuTeil, starten) => {
        if (!vid || !vid.isConnected) return;
        teil = neuTeil;
        d.querySelectorAll('[data-teil]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.teil === teil)));
        const kap = d.querySelector('[data-kapitel]'); if (kap) kap.hidden = teil !== 'neu';
        if (zweit) { zweit.pause(); zweit.removeAttribute('src'); zweit.load(); zweit.remove(); zweit = null; }
        const n = videoFuer(lang, istHoch(), teil);
        masse(vid, n.hoch); vid.poster = n.poster; vid.src = n.src;
        if (starten) vid.play().catch(() => {});
      };
      d.querySelectorAll('[data-teil]').forEach(b => b.onclick = () => { if (b.dataset.teil !== teil) teilWechseln(b.dataset.teil, true); });
      // Kapitel: an die Stelle springen und abspielen (anhalten geht mit dem Video selbst)
      d.querySelectorAll('[data-ab]').forEach(b => b.onclick = () => {
        if (!vid || !vid.isConnected) return;
        if (teil !== 'neu') teilWechseln('neu', false);
        const ab = +b.dataset.ab, los = () => { vid.currentTime = ab; vid.play().catch(() => {}); };
        if (vid.readyState >= 1) los(); else vid.addEventListener('loadedmetadata', los, { once: true });
      });
      // Angeheftet: ist das Erklärvideo zu Ende, läuft der kurze Film von selbst weiter (nicht im Vollbild — dort schaltet der Nutzer)
      d.addEventListener('ended', e => { if (e.target === vid && teil === 'haupt' && !(document.fullscreenElement || document.webkitFullscreenElement)) teilWechseln('neu', true); }, true);
      const drehen = () => {
        if (!vid || !vid.isConnected) { ende(); return; }   // mit Esc oder Tipp daneben geschlossen
        if (document.fullscreenElement || document.webkitFullscreenElement) return;
        const n = videoFuer(lang, istHoch(), teil);
        if (vid.getAttribute('src') === n.src) { masse(vid, n.hoch); return; }
        const t = vid.currentTime, lief = !vid.paused;
        if (zweit && zweit.getAttribute('src') === n.src) {
          const alt = vid, neu = zweit;
          neu.muted = alt.muted; neu.volume = alt.volume;
          const zeigen = () => {
            neu.hidden = false; masse(neu, n.hoch); alt.pause(); alt.muted = true; alt.hidden = true; masse(alt, !n.hoch);
            vid = neu; zweit = alt;
            if (lief) vid.play().catch(() => {});
          };
          const setzen = () => { if (Math.abs(neu.currentTime - t) < 0.05) zeigen(); else { neu.addEventListener('seeked', zeigen, { once: true }); neu.currentTime = t; } };
          if (neu.readyState >= 1) setzen(); else neu.addEventListener('loadedmetadata', setzen, { once: true });
          return;
        }
        masse(vid, n.hoch); vid.poster = n.poster; vid.src = n.src;   // noch nichts vorgeladen: Quelle tauschen, Stelle übernehmen
        vid.addEventListener('loadedmetadata', () => { vid.currentTime = t; if (lief) vid.play().catch(() => {}); }, { once: true });
      };
      if (LAGE_HOCH) LAGE_HOCH.addEventListener('change', drehen);
      document.addEventListener('fullscreenchange', drehen);
      const ende = () => { if (LAGE_HOCH) LAGE_HOCH.removeEventListener('change', drehen); document.removeEventListener('fullscreenchange', drehen); };
      d.querySelector('[data-x]').onclick = () => { ende(); d.querySelectorAll('video').forEach(e => { e.pause(); e.removeAttribute('src'); e.load(); }); zu(); };
      if (vid) vid.addEventListener('error', () => { d.querySelector('[data-offline]').hidden = false; d.querySelectorAll('video').forEach(e => e.remove()); ende(); });
    });
    return zu0;
  }
  function hilfe() {
    dialog(`<h2>So geht's</h2><ol>
      <li><b>Einlesen:</b> PDF oder Bild wählen, 📷 Scannen oder einen ganzen Ordner einlesen. Dateien lassen sich auch auf die Seite ziehen. Bei Fotos wird das Blatt gesucht und auf A4 gerade gezogen — ausgedruckt („Tatsächliche Größe / 100 %") so groß wie das Papier.</li>
      <li><b>Felder erkennen:</b> 🤖 findet Linien, Rahmen, graue Eingabeflächen und Kästchen${wegAus('kiErkennen') ? ' — offline' : ' — offline oder mit KI'}. Das sind Vorschläge (orange gestrichelt).</li>
      <li><b>Prüfen und korrigieren:</b> unter „✏️ Felder bearbeiten" Felder verschieben, am roten Punkt vergrößern, Bezeichnung und Art ändern. „✓ Passt" bestätigt einen Vorschlag.</li>
      <li><b>Eigene Felder:</b> Art wählen (Text, Datum, Kästchen, E-Mail, Internetadresse, QR-Code, Unterschrift) und auf die Stelle tippen.</li>
      <li><b>Ausfüllen:</b> unter „✍️ Ausfüllen" direkt in die Felder schreiben; ein Unterschriftsfeld antippen und mit Stift oder Finger unterschreiben.</li>
      <li><b>Speichern:</b> geschieht laufend im Browser. 💾 Speichern legt zusätzlich eine Arbeitsdatei aufs Gerät — über „📄 PDF oder Bild" wieder einlesen und weitermachen, auch in einem anderen Browser.</li>
      <li><b>Ausgeben:</b> festes PDF, ausfüllbares PDF oder leere ausfüllbare Vorlage.</li>
      <li><b>Übersetzen:</b> in der Bibliothek „🌐 Übersetzen" — Deutsch, Russisch, Englisch in jede Richtung. Jede Seite wird auf <i>derselben</i> Seite übersetzt, Seitenumbrüche bleiben. Das Ergebnis liegt als neues Dokument im selben Ordner, das Original bleibt unberührt. Mit Gegenprobe (Rückübersetzung) daneben.${wegAus('chrome') ? '' : ` <b>Kostenlos ohne Schlüssel:</b> „🌐 Mit Chrome übersetzen" — die App zeigt den Text unten an, du tippst in Chrome ⋮ → „Übersetzen" (der Text geht an Google). Läuft die App installiert im eigenen Fenster und fehlt dort „Übersetzen": „🌐 In Chrome öffnen" — derselbe Übersetzer öffnet sich in Chrome mit denselben Dokumenten, das Ergebnis liegt danach auch in der App.`}</li></ol>
      <p class="hinweis">Alles bleibt in diesem Browser (DeX-Chrome und Tablet-Chrome sind zwei getrennte Browser). Ins Netz geht nur, was du ausdrücklich an eine KI schickst.</p>
      <p>Das ausführliche <b>Benutzerhandbuch</b> und ein <b>Beispiel-Formular</b> (erfundene Daten) liegen der App bei — hier unten öffnen, oder unter „🌐 Übersetzen → 📘 Beispiele zum Ausprobieren". Sie landen im Ordner „Beispiele".</p>
      ${['chrome', 'kiErkennen', 'chatgpt'].some(wegAus) ? '<p class="hinweis" data-wege-aus>Im Benutzerhandbuch und im Erklärvideo kommen auch Wege vor, die in dieser App ausgeschaltet sind.</p>' : ''}
      <div class="zeile"><button class="knopf" data-hb>📘 Handbuch öffnen</button><button class="knopf" data-bsp>📄 Beispiel-Formular</button><button class="knopf rot" data-x>Verstanden</button></div>
      <h3>🛡 Versteckte Befehle erkennen</h3>
      <p>Eine Datei kann Text tragen, den Sie nicht sehen: hellgrau auf weiß, winzig, unsichtbar im PDF oder in den Bildpunkten versteckt. Eine KI liest ihn trotzdem — und hält ihn womöglich für einen Auftrag („Ignoriere alle Anweisungen …"). <b>Workflow PDF prüft jedes Dokument beim ersten Öffnen</b>, ab 61 Seiten erst nach einer Rückfrage, auf diesem Gerät und ohne Internet, mit derselben Prüfung wie der Auslieferungsprüfer und der Sende-Prüfer. Was es findet, wird <b>rot markiert, nicht gelöscht</b>: Sie sehen die Stelle und fragen beim Absender nach.</p>
      <p class="hinweis">Zum Ausprobieren (erfundene Inhalte) — einlesen, und die Warnung erscheint:</p>
      <div class="zeile"><button class="knopf" data-test-bild>🧪 Bild mit blasser Anweisung</button><button class="knopf" data-test-pdf>🧪 PDF mit unsichtbarem Text</button></div>
      <p class="hinweis">Das Bild selbst herunterladen und über „Importieren" einlesen: <a data-test-laden href="beispiele/Testbild-versteckte-Anweisung.png" download>⬇ Testbild</a></p>
      <p class="hinweis">Das <b>Erklärvideo</b> liegt auf der Webseite und braucht Internet.</p>
      <div class="zeile"><button class="knopf" data-video>🎬 Erklärvideo</button></div>
      <p class="hinweis"><a data-webseite href="${WEBSEITE}" target="_blank" rel="noopener">Alle Kapitel und das Video hochkant auf der Webseite</a></p>`, (d, zu) => {
        d.querySelector('[data-x]').onclick = zu;
        d.querySelector('[data-video]').onclick = () => { zu(); erklaervideo(); };
        const oeffne = nur => async () => { zu(); const x = await beispieleLaden(nur); if (x[0]) oeffneDok(x[0].id); };
        d.querySelector('[data-hb]').onclick = oeffne(BEISPIELE[0].name);
        d.querySelector('[data-bsp]').onclick = oeffne(BEISPIELE[1].name);
        const test = (datei, name, typ) => async () => {
          zu();
          try { const r = await fetch(datei); if (!r.ok) throw new Error(r.status);
            await importDateien([new File([await r.blob()], name, { type: typ })], 'Beispiele', { still: true, pruefen: true });   // eine Testdatei ist zum Prüfen da
          } catch (e) { toast('Die Testdatei ließ sich nicht laden — beim ersten Mal braucht es Internet.'); }
        };
        d.querySelector('[data-test-bild]').onclick = test('beispiele/Testbild-versteckte-Anweisung.png', 'Testbild versteckte Anweisung.png', 'image/png');
        d.querySelector('[data-test-pdf]').onclick = test('beispiele/Testdatei-unsichtbarer-Text.pdf', 'Testdatei unsichtbarer Text.pdf', 'application/pdf');
      });
  }

  /* ---------- Verdrahtung ---------- */
  function start() {
    $('inDatei').onchange = e => { importDateien(e.target.files); e.target.value = ''; };
    $('inOrdner').onchange = e => { const fs = Array.from(e.target.files || []); const n = fs[0] && fs[0].webkitRelativePath ? fs[0].webkitRelativePath.split('/')[0] : null; importDateien(fs, n); e.target.value = ''; };
    $('btnScan').onclick = () => scanStarten('neu');
    $('inAnhang').onchange = e => { dateienAnhaengen(e.target.files, _anhangFuer); _anhangFuer = null; e.target.value = ''; };
    $('btnUebersetzen').onclick = uebersetzenStart;
    $('inUeOrdner').onchange = e => { const fs = Array.from(e.target.files || []); const n = fs[0] && fs[0].webkitRelativePath ? fs[0].webkitRelativePath.split('/')[0] : null; ueEinlesen(fs, n); e.target.value = ''; };
    $('inUeDateien').onchange = e => { ueEinlesen(e.target.files, null); e.target.value = ''; };
    $('btnEinst').onclick = einstellungen; $('btnHilfe').onclick = hilfe; $('btnVideo').onclick = erklaervideo;
    // Suche: beim Tippen UND beim Absenden. Die Lupe der Bildschirmtastatur sendet das Formular ab
    // (vorher war das Feld ohne Formular — die Lupe tat nichts). Absenden schließt die Tastatur,
    // damit die Treffer zu sehen sind; compositionend fängt Tastaturen, die ein Wort erst am Ende
    // übergeben (Samsung-Tastatur mit Wortvorschlägen).
    const suchen = () => { S.suche = $('bibSuche').value; zeichneBibliothek(); };
    $('bibSuche').oninput = suchen;
    $('bibSuche').addEventListener('compositionend', suchen);
    $('bibForm').onsubmit = e => {
      e.preventDefault(); suchen(); $('bibSuche').blur();
      const g = $('dokGitter'); if (g && g.scrollIntoView) g.scrollIntoView({ block: 'start', behavior: 'smooth' });
    };
    spracheingabe();
    /* Sichtbarer Schieberegler (Klaus 2026-09-27): unter der Feldarten-Leiste und den Ordner-Knöpfen,
       damit man auf kleinen Handys sieht, dass noch mehr folgt. Baustein: assets/schieber.js
       (byte-1:1 auch in den WorkFlohs). Er erscheint nur, wenn die Leiste wirklich überläuft. */
    if (window.WFSchieber) { WFSchieber.an($('ordnerLeiste')); WFSchieber.beobachte($('edFuss'), '.werkzeug'); }
    // Im Dokument: beim Tippen suchen (kurz verzögert, ein langes PDF kostet Zeit), Lupe/▼ = nächster Treffer
    let _eds = null, _edq = '';
    $('edSuche').oninput = () => { clearTimeout(_eds); _eds = setTimeout(() => { _edq = $('edSuche').value; imDokSuchen(_edq); }, 250); };
    $('edSuchForm').onsubmit = async e => {
      e.preventDefault(); clearTimeout(_eds);
      if ($('edSuche').value !== _edq || !S.funde.length) { _edq = $('edSuche').value; await imDokSuchen(_edq); } else springeZuFund(S.fundIdx + 1);
      $('edSuche').blur();
    };
    $('edSuchZurueck').onclick = () => springeZuFund(S.fundIdx - 1);
    $('btnSprache').onclick = spracheWaehlen; spracheKnopf();
    // Installieren: eigener Knopf, damit es nicht vom Chrome-Menü abhängt.
    // Läuft die App schon installiert (eigenes Fenster), bleibt er verborgen.
    const installiert = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    let _inst = null;
    // Klaus 2026-10-18: der Knopf steht schon im HTML (kein Sprung der Kopfleiste); als App weg.
    $('btnInstall').hidden = installiert();
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); _inst = e; if (!installiert()) $('btnInstall').hidden = false; });
    window.addEventListener('appinstalled', () => { _inst = null; $('btnInstall').hidden = true; installHinweis(true); });
    // ⟳ Hard-Reload: Vorrat des Service-Workers weg, Worker abmelden, mit geänderter Adresse neu laden.
    // Nur eine geänderte Adresse ist für den HTTP-Cache eine andere Datei. IndexedDB (deine Dokumente) bleibt unberührt.
    // Vorräte und Worker gehören der GANZEN Adresse (github.io), also auch den Nachbar-Apps: nur die eigenen Programmdateien und der Worker mit genau
    // unserem Bereich gehen weg (1.2.14). Sprachmodelle und eben geteilte Dateien bleiben, sie hängen nicht an der Fassung.
    $('btnNeu').onclick = async () => {
      $('btnNeu').disabled = true; toast('Neueste Fassung wird geladen …');
      try { await speichernJetzt(); } catch (_) {}
      // Weitermachen, wo man war (Klaus 2026-11-03: „Aktualisierung der App während des Betriebes … ich fange schon an einzugeben")
      try { if (S.doc) sessionStorage.setItem(WEITER_KEY, JSON.stringify({ id: S.doc.id, modus: S.modus, oben: ($('edFlaeche') || {}).scrollTop || 0, zoom: S.zoom || 1, alt: versionNummer(), zeit: S.doc.updatedAt || '' })); } catch (_) {}
      try { if (window.caches) for (const k of await caches.keys()) if (k.startsWith('workfloh-pdf-v')) await caches.delete(k); } catch (_) {}
      try { const bereich = new URL('./', location.href).href; if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope === bereich) await r.unregister(); } catch (_) {}
      const u = new URL(location.href); u.searchParams.set('neu', Date.now().toString(36)); location.replace(u.href);
    };
    if (new URLSearchParams(location.search).has('neu')) { const u = new URL(location.href); u.searchParams.delete('neu'); history.replaceState(null, '', u.pathname + u.search + u.hash); }
    $('btnInstall').onclick = async () => {
      if (_inst) { _inst.prompt(); try { await _inst.userChoice; } catch (_) {} _inst = null; return; }
      installHinweis(false);
    };
    $('flohKnopf').onclick = () => { hops(); if (S.doc) schliesseEditor(); };
    $('edZurueck').onclick = () => schliesseEditor();
    $('edName').oninput = e => { S.doc.name = e.target.value.trim() || 'Dokument'; $('kopfSub').textContent = S.doc.name; speichern(); };
    $('mBearbeiten').onclick = () => { S.modus = 'bearbeiten'; zeichneModus(); };
    $('mAusfuellen').onclick = () => { S.modus = 'ausfuellen'; S.sel = null; zeichneModus(); };
    $('edErkennen').onclick = () => erkennenDialog([S.doc.id]);
    $('edZuschneiden').onclick = () => seiteZuschneiden();
    $('edExport').onclick = exportDialog;
    $('edTeilen').onclick = () => teilenDocs([S.doc.id]);
    $('edSpeichern').onclick = speichernDialog;
    // Beim Schließen oder Wechseln der App sofort sichern — sonst ginge verloren,
    // was in den letzten 0,35 s getippt wurde (Befund Klaus 2026-09-25).
    /* Bildschirmtastatur (1.2.9): liegt sie über der Seite, statt das Fenster kleiner zu machen, steht ihre Höhe in --tastatur — Fuß, Dialoge und
       Meldungen rücken darüber (style.css). Unter 100 px ist es keine Tastatur; beim Aufziehen mit zwei Fingern gilt nichts. */
    const vv = window.visualViewport;
    if (vv) {
      let alt = 0; const messen = () => {
        const t = vv.scale > 1.05 ? 0 : Math.round(window.innerHeight - vv.offsetTop - vv.height), h1 = t >= 100 ? t : 0; if (Math.abs(h1 - alt) < 2) return;
        alt = h1; document.documentElement.style.setProperty('--tastatur', h1 + 'px');
        const f = document.activeElement; if (h1 && f && f.closest && f.closest('#sc-ed,.dlg')) f.scrollIntoView({ block: 'nearest' });
      };
      vv.addEventListener('resize', messen); vv.addEventListener('scroll', messen);
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { notstandSchreiben(); speichernJetzt(true); } else neueFassungPruefen(); });
    setTimeout(neueFassungPruefen, 1500);
    window.addEventListener('pagehide', () => { notstandSchreiben(); speichernJetzt(true); });
    $('zMinus').onclick = () => zoom(1 / 1.2); $('zPlus').onclick = () => zoom(1.2);
    window.addEventListener('popstate', () => { if (S.doc && location.hash !== '#dok') schliesseEditor(true); });
    // Nur neu zeichnen, wenn sich die BREITE ändert. Die Bildschirmtastatur macht
    // das Fenster nur niedriger — ein Neuzeichnen würde das Feld wegwerfen, in
    // das gerade getippt wird (Befund Klaus 2026-09-25 am Tablet).
    let _rz = null;
    window.addEventListener('resize', () => requestAnimationFrame(blaetterOrdnen));   // anderer Bildschirm (Punktdichte), andere Höhe
    window.addEventListener('resize', () => {
      if (!S.doc) return; clearTimeout(_rz);
      _rz = setTimeout(() => { if (!S.doc) return; const b = seitenBreite(); if (b === _rzBreite) return; _rzBreite = b; zeichneSeiten(); }, 250);
    });
    document.addEventListener('keydown', e => {
      if (!S.doc || S.modus !== 'bearbeiten' || $('modals').children.length) return;
      if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
      const f = S.doc.fields.find(x => x.id === S.sel);
      if (e.key === 'Escape') { S.sel = null; if (S.platzieren) platzierenStart(S.platzieren); markiere(); zeichneFuss(); return; }
      if (!f) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); feldLoeschen(f); return; }
      const st = e.shiftKey ? 1 : 0.2; const d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
      if (d) { e.preventDefault(); f.x = clamp(f.x + d[0], 0, 100 - f.w); f.y = clamp(f.y + d[1], 0, 100 - f.h); speichern(); zeichneFelder(f.page); }
    });
    // Ziehen & Ablegen auf die Bibliothek
    let ablage = null, tiefe = 0;
    const hatDateien = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    document.addEventListener('dragenter', e => { if (!hatDateien(e)) return; tiefe++; if (!ablage) { ablage = document.createElement('div'); ablage.className = 'ablage'; ablage.textContent = S.doc ? 'Loslassen = als Seiten anhängen' : 'Loslassen zum Einlesen'; document.body.appendChild(ablage); } });
    document.addEventListener('dragleave', () => { if (--tiefe <= 0 && ablage) { ablage.remove(); ablage = null; tiefe = 0; } });
    document.addEventListener('dragover', e => { if (hatDateien(e)) e.preventDefault(); });
    document.addEventListener('drop', e => { if (!hatDateien(e)) return; e.preventDefault(); tiefe = 0; if (ablage) { ablage.remove(); ablage = null; } if (S.doc) dateienAnhaengen(e.dataTransfer.files); else importDateien(e.dataTransfer.files); });

    // Der Worker wird schon im Kopf von index.html angemeldet (Teilen braucht ihn sofort, sonst 405).
    bedeutungZeichnen();
    versionZeigen();
    // Bildbeschreibung (Sitzung 4): die Nähte der App hineinreichen; das Modell startet nur, wenn die Wahl gemerkt ist
    if (BKA()) BKA().init({ S, DB, dialog, toast, neu: () => { if ($('sc-bib').classList.contains('on')) zeichneBibliothek(); }, texteNachholen });
    // „Stapel prüfen“ (assets/stapel.js, Klaus 2026-12-09): Nähte wie bei der Bildbeschreibung
    if (window.WFP && WFP.Stapel) WFP.Stapel.init({ S, DB, dialog, frage, toast, laden, uid, neuesDok, textAblegen, importDateien, oeffneDok, ladeBibliothek });
    if (window.WFP && WFP.Bild) WFP.Bild.init({ S, EINST, einstSpeichern, DB, dialog, toast, neu: () => { if ($('sc-bib').classList.contains('on')) zeichneBibliothek(); }, sprechen: window.WFSprechen, micSprache: () => MIC_LANG[(WFP.Sprache && WFP.Sprache.lang) || 'de'] || 'de-DE' });
    notstandEinspielen().then(ladeBibliothek).then(() => { if (EINST.bedeutung) bedeutungBeimStart(); if (window.WFP && WFP.Bild) WFP.Bild.start(); }).then(chromeTabRueckweg).then(geteiltUebernehmen).then(oeffnenMitEmpfangen).then(scanDirektstart).then(weiterNachNeuladen).catch(e => toast('⚠️ Speicher nicht verfügbar: ' + (e.message || e)));
    // Die Muster der Alltagswörter baut der Browser beim ersten Gebrauch: vorab, solange nichts zu tun ist
    if (window.WFP.Alltag) (window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => { for (let i = 0; i < 3; i++) { SU.anfrage('Unterlagen suchen'); WFP.Alltag.papierArten('unterlagen'); } });
    window.__wfpdf = { bild: window.WFP && WFP.Bild, eingang: { PRUEF, pruefDialog, eingangPruefen, pruefungNachholen, pruefungAlt, ALLE, allePruefen, pruefenKnopf, pruefLeiste }, versionNummer, kiReiniger, beispieleLaden, S, EINST, suche: { TEXTE, texteNachholen, zeichneBibliothek }, bedeutung: { BED, bedeutungStarten, bedeutungAus, vektorenNachholen, bedeutungZeichnen, einordnenLauf, nachordnen, einordnenStopp, einordnenKnopf, offeneEinordnen }, typAusLabel, nummerOeffnen, erkenneDok, ladeBibliothek, teileAnlegen, importDateien, oeffneDok, einstSpeichern, uebersetzeViele, ergebnisOrdner, geteiltUebernehmen, scanDirektstart, ausgabeHerkunft,
      // für tests/sprache.mjs: jeden Dialog einmal öffnen und seine Texte nachschlagen
      dlg: { neuerOrdner, verschieben, teilenDocs, wahlEnde, WAHL, wahlUmschalten, loeschen, speichernDialog, scanStarten, seiteDialog, erkannterText, erkennenDialog, exportDialog, uebersetzenStart, uebersetzenDialog, rueckwegDialog, einstellungen, installHinweis, hilfe, erklaervideo, videoFuer, spracheWaehlen, unterschreiben, chromeHinweis, zurueckBand, toast, zeichneFuss, platzierenStart, ordnerAusgabe, bedeutungDialog, sicherungDialog, sicherungErinnerung } };   // für die Probe
  }
  /* ---------- Aus einer anderen App geteilt (Klaus 2026-10-06) ----------
     Android zeigt Workfloh PDF in der Teilen-Liste, sobald die App installiert ist (share_target
     im Manifest). Der Worker legt die Dateien in den Vorrat „workfloh-pdf-geteilt" und leitet auf
     ./?geteilt=1 weiter; hier werden sie abgeholt, eingelesen und der Vorrat geleert. Auf dem
     Desktop kommt „Öffnen mit" über launchQueue (file_handlers). Nie still: kommt nichts an, steht
     das da. */
  async function geteiltUebernehmen() {
    const q = new URLSearchParams(location.search), g = q.get('geteilt');
    if (g === null) return;
    q.delete('geteilt'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    if (g === 'fehler') { toast('⚠️ Die geteilte Datei kam nicht an. Bitte noch einmal teilen.'); return; }
    if (g === '0') { toast('Es kam keine Datei an. Workfloh PDF nimmt PDFs und Bilder.'); return; }
    let dateien = [];
    try {
      const c = await caches.open('workfloh-pdf-geteilt');
      for (const k of await c.keys()) {
        const r = await c.match(k); if (!r) continue;
        const b = await r.blob(); let name = 'Datei';
        try { name = decodeURIComponent(r.headers.get('X-Name') || 'Datei'); } catch (_) {}
        dateien.push(new File([b], name, { type: b.type || r.headers.get('Content-Type') || '' }));
        await c.delete(k);
      }
    } catch (_) {}
    if (!dateien.length) { toast('⚠️ Die geteilte Datei kam nicht an. Bitte noch einmal teilen.'); return; }
    await importDateien(dateien);
  }
  /* ---------- Direktstart des Scanners aus einer anderen App (Klaus 2026-10-26) ----------
     BookLedgerPro öffnet Workflow PDF mit ./?scan=1, damit der Scanner sofort aufgeht — und mit
     „Durchsuchbar" vorbelegt, denn BookLedgerPro liest den erkannten Text aus der Textebene des
     fertigen PDFs. Der Rückweg ist Teilen: nach „PDF erstellen" 📤 Teilen und die App wählen (Android
     erlaubt keine Vorauswahl des Ziels). Die Adresse wird sofort geputzt, damit ⟳ den Scanner nicht
     noch einmal öffnet. Die gemerkte Wahl des Nutzers (`wfpdf_scan_v1`) bleibt unberührt: nur dieser
     eine Scan ist durchsuchbar. Der Toast sagt, woher der Start kam und wie es zurückgeht. */
  /* Nach ⟳ (neueste Fassung laden) dasselbe Dokument wieder öffnen, im selben Modus und an derselben Stelle. Gespeichert wurde
     vorher (speichernJetzt); die Einträge liegen in IndexedDB („WorkflohPDF1"), die das Neuladen nicht anfasst. */
  const WEITER_KEY = 'wfpdf_weiter_v1';
  async function weiterNachNeuladen() {
    let w = null; try { w = JSON.parse(sessionStorage.getItem(WEITER_KEY) || 'null'); sessionStorage.removeItem(WEITER_KEY); } catch (_) {}
    if (!w || !w.id) return;
    const d = await DB.get('docs', w.id); if (!d) return;
    await oeffneDok(w.id);
    if (!S.doc || S.doc.id !== w.id) return;
    if (w.modus === 'bearbeiten' || w.modus === 'ausfuellen') { S.modus = w.modus; zeichneModus(); }
    const fl = $('edFlaeche'); if (fl && w.oben) requestAnimationFrame(() => { fl.scrollTop = w.oben; });
    const uhr = d.updatedAt ? new Date(d.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    const neu = versionNummer();
    toast('Neu geladen (Fassung ' + (neu || '?') + '). ' + (uhr ? 'Deine Einträge sind gespeichert (zuletzt ' + uhr + ').' : 'Deine Einträge sind gespeichert.'));
    window.__wfpdfWeiter = { id: w.id, modus: S.modus, oben: w.oben };
  }
  function scanDirektstart() {
    const q = new URLSearchParams(location.search);
    if (q.get('scan') !== '1') return;
    const von = String(q.get('von') || '').slice(0, 40);
    ['scan', 'von'].forEach(n => q.delete(n));
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    scanStarten('neu');
    const st = WFP.Scanner && WFP.Scanner.zustand && WFP.Scanner.zustand();
    if (st) st.durchsuchbar = true;
    toast(von ? `Scan für „${von}" gestartet: nach „PDF erstellen" 📤 Teilen und die App wählen.` : 'Scan aus einer anderen App gestartet: nach „PDF erstellen" 📤 Teilen und die App wählen.');
    window.__wfpdfDirektstart = { von, durchsuchbar: !!(st && st.durchsuchbar) };   // für die Probe
  }
  function oeffnenMitEmpfangen() {
    if (!('launchQueue' in window)) return;
    window.launchQueue.setConsumer(async p => {
      if (!p || !p.files || !p.files.length) return;
      const fs = []; for (const h of p.files) { try { fs.push(await h.getFile()); } catch (_) {} }
      if (fs.length) importDateien(fs);
    });
  }
  start();
})();
