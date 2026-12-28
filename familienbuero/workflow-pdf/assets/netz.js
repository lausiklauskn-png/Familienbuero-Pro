/* Workfloh PDF — „Im Netz antworten“ (Klaus 2026-10-31, Punkt 5 seiner Antworten: die PWA antwortet im SBKIM-Netz wie Workflow PDF Pro).
   Vorlage: Workflow-PDF-Pro native/native-netz.js (Pro-Umbau 14 A3); Regeln wie BookLedgerPro src/sbkim/netz.js + src/domain/ueberall.js.
   ⚠ Bauregel (Sage docs/BAUREGEL_NETZ_UND_INHALTE.md, 2026-12-28): Öffentlich steht nur die Beschreibung der App (siegel-inhalt.js). Inhalte, auch
   Dateinamen, gehen NIE ins öffentliche Netz. Geantwortet wird — ab Werk AUS — nur im eigenen Netz (Netz-Box im Mycel-Fenster, Modul 23
   _meta.network === 'eigen'); geprüft beim Einschalten, bei jeder Frage und direkt vor dem Senden (darfAntworten):
     • mit dem Dateinamen; verglichen wird auch nur mit ihm.
     • auf Wunsch „Mit Ausschnitt“: verglichen wird der Seitentext in Abschnitten (Anfang und immer die letzten drei = Briefende, ≤ 60 je
       Dokument), eine Zeile je Dokument, dazu ein Ausschnitt um die Suchwörter (≤ 200 Zeichen). Die Vektoren stammen aus der Suche nach
       Bedeutung (Fach „vektoren“, dasselbe Modell wie Modul 03) und verlassen das Gerät nicht; nichts wird neu gerechnet.
   Bis 1.2.21 ging öffentlich der Dateiname hinaus.
   ⚠ Der Bestand wird NIE allgemein in Modul 04 angemeldet (setLocalCorpus): Dort fände ihn jedes andere Modul, auch Modul 05, das unverschlüsselt antwortet.
   Er geht nur je Frage mit (options.corpus), gebaut aus dem aktuellen Stand; neue Dokumente sind ohne Aus/An dabei. Bei jeder Frage wird vorher und nachher
   geprüft, ob ein eigenes Netz steht.
   Gelesen wird über die Datenbank der App (WFP.DB, db.js); fehlt sie, nur lesend und OHNE Versionsangabe (Lehre V3 #34). */
(() => {
  'use strict';
  if (window.WFPNetz) return;
  const DB_NAME = 'WorkflohPDF1';
  const JE_DOK = 60, GESAMT = 4000, ENDE = 3, DOKS_MAX = 300, LABEL_MAX = 200;
  const SPEICHER = 'wfpdf_netz_v1';   // nur: an/aus und mit Ausschnitt (nie Inhalt)
  const W = window;
  const rdv = () => W.SbkimRendezvous || null;
  const eigen = () => { const r = rdv(); try { return !!(r && r._meta && r._meta.network === 'eigen'); } catch { return false; } };
  const txt = v => (v === undefined || v === null ? '' : String(v));

  // ---------- reine Logik (ohne DOM, ohne Datenbank; in tests/netz.mjs geprüft) ----------
  /** Höchstens `max` Abschnitte: die ersten und immer die letzten ENDE (Briefende). */
  function abschnitteWaehlen(a, max = JE_DOK) {
    a = Array.isArray(a) ? a : [];
    if (max <= 0) return [];
    if (a.length <= max) return a.slice();
    const e = Math.min(ENDE, max);
    return [...a.slice(0, max - e), ...a.slice(a.length - e)];
  }
  const titel = d => txt(d && d.name).replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 150) || 'Dokument';
  const label = d => 'Dokument · ' + titel(d);
  const fold = s => txt(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
  const woerter = frage => fold(frage).split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3);
  /** Ausschnitt um das erste Suchwort, höchstens `max` Zeichen. */
  function ausschnitt(text, frage, max) {
    const t = txt(text).replace(/\s+/g, ' ').trim();
    if (!t) return '';
    const f = fold(t); let pos = -1;
    for (const w of woerter(frage)) { const i = f.indexOf(w); if (i >= 0 && (pos < 0 || i < pos)) pos = i; }
    const start = Math.max(0, (pos < 0 ? 0 : pos) - Math.floor(max / 3));
    let s = t.slice(start, start + max);
    if (start > 0) s = '…' + s.slice(1);
    if (start + max < t.length) s = s.slice(0, -1) + '…';
    return s;
  }
  function ausschnittLabel(l, text, frage, max = LABEL_MAX) {
    l = txt(l).slice(0, max);
    const rest = max - l.length - 3;
    if (!txt(text).trim() || rest < 40) return l;
    const a = ausschnitt(text, frage, rest);
    return a ? (l + ' — ' + a).slice(0, max) : l;
  }
  const vek = v => (v instanceof Float32Array ? v : (v && typeof v.length === 'number' ? Float32Array.from(v) : null));
  /**
   * Korpus mit Ausschnitt aus Dokumenten und gespeicherten Abschnitten.
   * @param {object[]} docs  Einträge des Fachs „docs“ ({id,name,createdAt})
   * @param {Map<string,{page,text,v}[]>} stuecke  Abschnitte je Dokument (lückenlos aus „vektoren“)
   * @returns {{eintraege:object[], texte:Map<string,string>}}
   */
  function korpusMitAusschnitt(docs, stuecke) {
    const aus = [], texte = new Map();
    let budget = GESAMT;
    const sortiert = (docs || []).filter(d => d && d.id).slice().sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)).slice(0, DOKS_MAX);
    for (const d of sortiert) {
      if (budget <= 0) break;
      const st = (stuecke.get(d.id) || []).filter(x => x && x.text && vek(x.v));
      if (!st.length) continue;
      const teile = abschnitteWaehlen(st, Math.max(1, Math.min(JE_DOK, budget)));
      const anchorId = 'dok:' + d.id, l = label(d);
      texte.set(d.id, st.map(x => x.text).join(' '));
      for (const x of teile) aus.push({ label: l, text: l + ' · ' + x.text, anchorId, passageVec: vek(x.v) });
      budget -= teile.length;
    }
    return { eintraege: aus, texte };
  }
  /** Korpus ohne Ausschnitt: nur Dateinamen (Vektor aus Modul 03, nur aus dem Namen; gemerkt je Name). */
  async function korpusNamen(docs, embed, cache) {
    const aus = [];
    const sortiert = (docs || []).filter(d => d && d.id).slice().sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0)).slice(0, DOKS_MAX);
    for (const d of sortiert) {
      const l = label(d);
      let v = cache.get(l);
      if (!v) { v = vek(await embed(l)); if (!v) continue; cache.set(l, v); }
      aus.push({ label: l, text: l, anchorId: 'dok:' + d.id, passageVec: v });
    }
    return aus;
  }
  /** Antwort-Filter für Modul 23 (configure({match})): außerhalb eines eigenen Netzes nichts, sonst je Dokument ein Treffer, mit Ausschnitt nur, wenn `texte` welche hat. */
  function antwortFilter(echt, { istEigen, texte, bestand }) {
    const f = Object.create(echt || null);
    f.queryLocal = async (frage, k, opts) => {
      if (typeof istEigen !== 'function' || !istEigen()) return [];
      const kk = Number.isInteger(k) && k > 0 ? k : 5;
      const hits = await echt.queryLocal(frage, kk * 4, { ...opts, corpus: await bestand() });
      if (!istEigen()) return [];   // während der Suche gewechselt
      const gesehen = new Set();
      return (Array.isArray(hits) ? hits : []).filter(h => {
        const a = txt(h && h.anchorId); if (!a) return true;
        if (gesehen.has(a)) return false; gesehen.add(a); return true;
      }).slice(0, kk).map(h => {
        const id = txt(h && h.anchorId).startsWith('dok:') ? txt(h.anchorId).slice(4) : '';
        const t = id ? texte().get(id) : '';
        return { ...h, label: ausschnittLabel(h && h.label, t, frage) };
      });
    };
    f.__wfpAusschnitt = true;
    return f;
  }

  /** Abschnitte je Dokument aus dem Fach „vektoren“ (Kopf id + Blöcke id#00000 …), nur lückenlos wie der Kern. */
  function stueckeAus(roh) {
    const koepfe = new Map(), bloecke = new Map();
    for (const r of roh) {
      const i = txt(r.id).indexOf('#');
      if (i < 0) koepfe.set(r.id, r);
      else { const id = r.id.slice(0, i); if (!bloecke.has(id)) bloecke.set(id, new Map()); bloecke.get(id).set(+r.id.slice(i + 1), r.st || []); }
    }
    const BD = W.WFP && W.WFP.Bedeutung;
    const stuecke = new Map();
    for (const [id, k] of koepfe) {
      if (!k.sig || !k.n) continue;
      if (BD && BD.modellVon && BD.modellVon(k.sig) !== BD.kennung(W.SbkimEmbedding)) continue;   // mit einem anderen Modell eingeordnet: nicht vergleichbar
      const st = [], bs = bloecke.get(id) || new Map();
      for (let b = 0; bs.has(b); b++) st.push(...bs.get(b));   // nur lückenlos, wie der Kern
      if (st.length) stuecke.set(id, st.slice(0, k.n));
    }
    return stuecke;
  }

  // ---------- Datenbank: nur lesen ----------
  async function lesen() {
    const A = W.WFP && W.WFP.DB;
    if (A && typeof A.all === 'function') {   // die Datenbank der App selbst (db.js, eigene Version) — nur lesende Aufrufe
      let docs = [], roh = [];
      try { docs = await A.all('docs'); } catch { /* fail-soft */ }
      try { roh = await A.all('vektoren'); } catch { /* fail-soft */ }
      return { docs: docs || [], stuecke: stueckeAus(roh || []) };
    }
    if (!W.indexedDB) return { docs: [], stuecke: new Map() };
    try { if (typeof indexedDB.databases === 'function' && !(await indexedDB.databases()).some(x => x.name === DB_NAME)) return { docs: [], stuecke: new Map() }; } catch { /* weiter */ }
    const db = await new Promise((ok, no) => {
      const r = indexedDB.open(DB_NAME);   // ohne Version: nie ein Versionssprung von hier (Lehre V3 #34)
      r.onupgradeneeded = () => { try { r.transaction.abort(); } catch { /* nicht anlegen */ } };
      r.onsuccess = () => { const d = r.result; d.onversionchange = () => d.close(); ok(d); };
      r.onerror = () => no(r.error);
    });
    try {
      const alle = name => new Promise(ok => {
        if (!db.objectStoreNames.contains(name)) return ok([]);
        const q = db.transaction(name).objectStore(name).getAll(); q.onsuccess = () => ok(q.result || []); q.onerror = () => ok([]);
      });
      const docs = await alle('docs'), roh = await alle('vektoren');
      const stuecke = stueckeAus(roh);
      return { docs, stuecke };
    } finally { try { db.close(); } catch { /* fail-soft */ } }
  }

  // ---------- Antworten an/aus ----------
  let lauf = { an: false, beginnt: false, mitAusschnitt: false, anzahl: 0 };
  let texteLive = new Map();
  const namenCache = new Map();
  const embed = () => W.SbkimEmbedding;

  /** Der Bestand für die aktuelle Lage, bei jeder Frage neu; ihn bekommt nur der Antwort-Filter. */
  async function korpus() {
    const { docs, stuecke } = await lesen();
    if (lauf.mitAusschnitt) {
      const k = korpusMitAusschnitt(docs, stuecke);
      texteLive = k.texte; lauf.anzahl = new Set(k.eintraege.map(e => e.anchorId)).size;
      return k.eintraege;
    }
    const e = embed();
    const k = await korpusNamen(docs, t => e.embedPassage(t), namenCache);
    lauf.anzahl = k.length;
    return k;
  }

  /* Riegel an Modul 23 (configure({ canAnswer }), Sage #1221): gefragt vor dem Suchen UND noch einmal kurz vor dem Absenden. Ohne „Im Netz antworten“ geht
     nichts hinaus, auch nicht über den Knopf im Mycel-Fenster. Modul 23 kennt nur EINE Angabe, die letzte gewinnt. Damit eine Hülle, die ihre Sperre dort
     meldet, und dieser Riegel sich nicht überschreiben, merkt sich configure hier die fremde Angabe: Sagt einer Nein, bleibt es Nein.
     ⚠ Modul 05 (Fragen über das Relais) bekommt absichtlich KEINE Erlaubnis und schweigt damit immer: Es verschickt Antworten unverschlüsselt und mit
     öffentlicher Marke, auch wenn Modul 23 in einem eigenen Netz steht. */
  let fremderRiegel = null;
  /* Modul 23 beendet das Antworten selbst, wenn das Netz gewechselt wird; auch der Knopf im Mycel-Fenster kann es beenden. Dann gilt es auch hier als aus. */
  const nachsehen = () => {
    if (!lauf.an) return false;
    let hoert = true; try { hoert = rdv()._meta.answering !== false; } catch { hoert = false; }
    if (!eigen() || !hoert) aus();
    return lauf.an;
  };
  async function darfAntworten() {
    const wir = () => (lauf.beginnt || nachsehen()) && eigen();
    if (!wir()) return false;
    if (fremderRiegel === null) return true;
    if (typeof fremderRiegel !== 'function') return false;
    try { return (await fremderRiegel()) === true && wir(); } catch { return false; }
  }
  function riegeln() {
    const r = rdv(); if (!r || typeof r.configure !== 'function') return false;
    if (!r.configure.__wfpRiegel) {
      const echt = r.configure;
      r.configure = function (o) {
        if (o && typeof o === 'object' && o.canAnswer !== undefined && o.canAnswer !== darfAntworten) { fremderRiegel = o.canAnswer; o = Object.assign({}, o, { canAnswer: darfAntworten }); }
        return echt.call(this, o);
      };
      r.configure.__wfpRiegel = true;
    }
    r.configure({ canAnswer: darfAntworten });
    return true;
  }

  const NUR_EIGEN = 'Antworten geht nur im eigenen Netz (Netz-Box im Mycel-Fenster).';
  async function an({ mitAusschnitt = false } = {}) {
    const r = rdv(), m = W.SbkimMatch, e = embed();
    if (!r || typeof r.enableAnswering !== 'function') return { ok: false, grund: 'Das Mycel ist noch nicht geladen.' };
    if (!eigen()) { aus(); return { ok: false, grund: NUR_EIGEN }; }
    if (!m || typeof m.queryLocal !== 'function') return { ok: false, grund: 'Modul 04 (Treffer) ist nicht geladen.' };
    if (!e || typeof e.embedPassage !== 'function' || typeof e.embedQuery !== 'function')
      return { ok: false, grund: 'Erst in der Bibliothek die Suche nach Bedeutung einschalten (Sprachmodell laden). Ohne Modell kann diese App keine Fragen vergleichen.' };
    if (lauf.an) aus();
    const dieser = lauf = { an: false, beginnt: true, mitAusschnitt: !!mitAusschnitt, anzahl: 0 };
    try {
      riegeln();
      if (W.WFP && typeof W.WFP.modellBereit === 'function') await W.WFP.modellBereit(); else if (typeof e.init === 'function') await e.init();   // lädt nur vom Gerät
      await korpus();   // einmal vorab: Fehler früh melden, Namen eingebettet
      if (!eigen()) { aus(); return { ok: false, grund: NUR_EIGEN }; }   // das Modell zu laden dauert: vor dem Anmelden noch einmal
      r.configure({ match: antwortFilter(m, { istEigen: eigen, texte: () => texteLive, bestand: korpus }) });
      const ann = typeof r.connectAndAnnounce === 'function' ? await r.connectAndAnnounce({}).catch(x => ({ ok: false, reason: String((x && x.message) || x) })) : { ok: true };
      if (ann && ann.ok === false) { aus(); return { ok: false, grund: ann.reason || 'Anmelden im Netz fehlgeschlagen.' }; }
      const res = await r.enableAnswering({}).catch(x => ({ ok: false, reason: String((x && x.message) || x) }));
      dieser.an = !!(res && res.ok) && lauf === dieser && dieser.beginnt && eigen(); dieser.beginnt = false;   // währenddessen ausgeschaltet oder das Netz gewechselt: aus bleibt aus
      if (!dieser.an) { aus(); return { ok: false, grund: (res && res.reason) || 'Antworten ließ sich nicht einschalten.' }; }
      return { ok: true, anzahl: lauf.anzahl, mitAusschnitt: lauf.mitAusschnitt };
    } catch (x) { aus(); return { ok: false, grund: String((x && x.message) || x) }; }
  }
  function aus() {
    const r = rdv();
    lauf.an = false; lauf.beginnt = false; lauf.mitAusschnitt = false; texteLive = new Map();
    try { if (r && typeof r.disableAnswering === 'function') r.disableAnswering(); } catch { /* fail-soft */ }
    try { if (r && typeof r.configure === 'function') r.configure({ match: null }); } catch { /* fail-soft */ }
    return { ok: true };
  }
  const stand = () => ({ an: nachsehen(), mitAusschnitt: lauf.mitAusschnitt, anzahl: lauf.anzahl, eigen: eigen() });

  // ---------- Abschnitt in ⚙️ Einstellungen (app.js ruft abschnittHtml() und binden(dialog)) ----------
  const merken = v => { try { localStorage.setItem(SPEICHER, JSON.stringify(v)); } catch { /* fail-soft */ } };
  const gemerkt = () => { try { return JSON.parse(localStorage.getItem(SPEICHER) || '{}') || {}; } catch { return {}; } };
  const modellDa = () => { const e = embed(); return !!(e && typeof e.embedPassage === 'function'); };
  function abschnittHtml() {
    return '<section data-netz-antworten>'
      + '<h3 style="margin:14px 0 0;font-size:1rem">Im Netz antworten</h3>'
      + '<p class="hinweis">Andere Arbeitsplätze in deinem eigenen Netz dürfen fragen. Workfloh PDF antwortet mit dem Dateinamen, auf Wunsch mit einem kurzen Ausschnitt aus dem Seitentext. Die Dateien selbst gehen nie hinaus. Im öffentlichen Netz antwortet Workfloh PDF nicht; dort steht nur die Beschreibung der App.</p>'
      + '<p class="hinweis" data-netz-stand></p>'
      + '<p class="hinweis" data-netz-lage></p>'
      + '<label style="font-weight:400"><input type="checkbox" data-netz-an> Anderen antworten (nur im eigenen Netz)</label>'
      + '<label style="font-weight:400"><input type="checkbox" data-netz-ausschnitt> Mit Ausschnitt antworten</label>'
      + '<p class="hinweis" data-netz-meldung role="status"></p>'
      + '</section>';
  }
  function binden(d) {
    const q = s => d.querySelector(s);
    const box = q('[data-netz-antworten]'); if (!box) return;
    const c1 = q('[data-netz-an]'), c2 = q('[data-netz-ausschnitt]'), meldung = q('[data-netz-meldung]');
    const zeichnen = () => {
      const s = stand();
      c1.checked = s.an; c2.checked = s.an && s.mitAusschnitt; c2.disabled = !s.eigen;
      q('[data-netz-stand]').textContent = s.an ? ('● Antwortet ' + (s.mitAusschnitt ? 'mit Ausschnitt' : 'mit Dateinamen') + ' · ' + s.anzahl + ' Dokument(e)') : '○ Antwortet nicht';
      q('[data-netz-lage]').textContent = (s.eigen ? 'Netz: eigenes Netz.' : 'Netz: öffentlich.') + (modellDa() ? '' : ' Braucht die Suche nach Bedeutung (Sprachmodell).');
      box.dataset.netzZustand = s.an ? (s.mitAusschnitt ? 'ausschnitt' : 'namen') : 'aus';
    };
    const schalten = async () => {
      meldung.textContent = '';
      if (!c1.checked) { aus(); merken({ an: false }); zeichnen(); return; }
      c1.disabled = true;
      const r = await an({ mitAusschnitt: c2.checked });
      c1.disabled = false;
      if (!r.ok) { meldung.textContent = r.grund; merken({ an: false }); }
      else merken({ an: true, mitAusschnitt: r.mitAusschnitt });
      zeichnen();
    };
    c1.addEventListener('change', schalten);
    c2.addEventListener('change', () => { if (c1.checked) schalten(); });
    zeichnen();
  }

  // Gemerkt „an“: nach dem Start wieder einschalten, sobald Mycel und Modell da sind (das Modell lädt nur die App, nie diese Datei).
  let versuche = 0;
  const wieder = () => {
    const g = gemerkt();
    if (!g.an || lauf.an || versuche++ > 40) return;
    // Ohne eigenes Netz wird hier auch nicht verbunden
    if (rdv() && eigen() && W.SbkimMatch && modellDa()) { an({ mitAusschnitt: !!g.mitAusschnitt }); return; }
    setTimeout(wieder, 3000);
  };
  addEventListener('load', () => setTimeout(wieder, 2000));

  W.WFPNetz = Object.freeze({ abschnitteWaehlen, ausschnittLabel, korpusMitAusschnitt, korpusNamen, antwortFilter, stueckeAus, lesen, an, aus, stand, riegeln,
    abschnittHtml, binden, JE_DOK, GESAMT, ENDE, LABEL_MAX });
})();
