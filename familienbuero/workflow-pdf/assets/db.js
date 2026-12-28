/* Workfloh PDF — Speicher (IndexedDB).
   Vier Fächer: folders (Ordner), docs (Metadaten + Felder), files (die PDF-Bytes),
   texte (Seitentext mit Lage, für die Suche — seit Version 2, 2026-09-26),
   vektoren (Bedeutungs-Vektoren je Abschnitt, für die Bedeutungssuche — seit Version 3).
   Die Bytes liegen getrennt, damit die Bibliothek schnell lädt, ohne jedes PDF
   mitzulesen. DB-Name ist app-eigen: github.io ist eine GETEILTE Adresse, und
   IndexedDB gehört dem Ursprung, nicht der App. Den Namen nie ändern. */
(function () {
  'use strict';
  const DB_NAME = 'WorkflohPDF1';
  const DB_VER = 3;
  let _db = null;

  function open() {
    if (_db) return Promise.resolve(_db);
    return new Promise((res, rej) => {
      const rq = indexedDB.open(DB_NAME, DB_VER);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('texte')) db.createObjectStore('texte', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('vektoren')) db.createObjectStore('vektoren', { keyPath: 'id' });
      };
      rq.onsuccess = () => { _db = rq.result; res(_db); };
      rq.onerror = () => rej(rq.error);
    });
  }

  function tx(store, mode, fn) {
    return open().then(db => new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const st = t.objectStore(store);
      let out;
      const r = fn(st);
      if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Speichern abgebrochen'));
    }));
  }

  /* Vektoren liegen je Dokument als Kopf (id) plus Blöcke (id#00000, id#00001 …) — ein
     400-Seiten-Handbuch wird so Stück für Stück gespeichert und nach einer Unterbrechung
     fortgesetzt, statt als ein Riesen-Eintrag bei jedem Zwischenstand neu geschrieben. */
  const vektorenWeg = id => tx('vektoren', 'readwrite', st => { st.delete(id); return st.delete(IDBKeyRange.bound(id + '#', id + '#\uffff')); });
  const abgeleitetWeg = id => tx('texte', 'readwrite', st => st.delete(id)).then(() => vektorenWeg(id));

  /* Einen vorhandenen Datensatz ändern (1.2.5): lesen, fn(datensatz) setzt nur die eigenen Felder, schreiben — in EINER Transaktion.
     Mit get und put einzeln ging verloren, was jemand anders dazwischen speicherte (Umbenennen, Feldwert). fn darf nicht warten;
     gibt fn false zurück, wird nichts geschrieben. Ergebnis: der geschriebene Datensatz, sonst null. Fehlt der Datensatz
     (inzwischen gelöscht), wird er nicht wieder angelegt. */
  const aendern = (store, id, fn) => open().then(db => new Promise((res, rej) => {
    const t = db.transaction(store, 'readwrite'), st = t.objectStore(store);
    let out = null, fehler = null;
    const r = st.get(id);
    r.onsuccess = () => {
      const d = r.result; if (!d) return;
      try { if (fn(d) === false) return; st.put(d); out = d; } catch (e) { fehler = e; t.abort(); }
    };
    t.oncomplete = () => res(out);
    t.onerror = () => rej(fehler || t.error);
    t.onabort = () => rej(fehler || t.error || new Error('Speichern abgebrochen'));
  }));
  /* Der Weg für die App: eine andere Ablage (Tresor der Pro-App ersetzt WFP.DB) kennt „aendern“ vielleicht nicht —
     dann mit get und put, eine Änderung nach der anderen. Zwischen beiden darf der Editor nicht speichern, sonst schriebe das put
     den Stand davor zurück (in der CI gesehen, 2026-12-22): er wartet auf dbRuhe(). null = es läuft nichts, also ohne Warten
     speichern — beim Schließen der Seite zählt jeder Augenblick. */
  /* Wartet höchstens WFP.speicherFrist ms: true = fertig, false = hängt noch. Ein Fehler kommt als Fehler heraus. Nichts darf hinter einem Schreiben,
     das nie fertig wird, für immer anstehen (1.2.8). 30 s sind gewählt; ein Tresor braucht am langsamen Gerät Sekunden. */
  function mitFrist(p) {
    let uhr; const ab = new Promise(r => { uhr = setTimeout(() => r(false), window.WFP.speicherFrist); });
    return Promise.race([Promise.resolve(p).then(() => true), ab]).finally(() => clearTimeout(uhr));
  }
  let _rueckfall = Promise.resolve(), _offen = 0;
  const dbRuhe = () => (_offen ? _rueckfall : null);
  function dbAendern(db, store, id, fn) {
    if (typeof db.aendern === 'function') return db.aendern(store, id, fn);
    _offen++;
    const lauf = _rueckfall.then(async () => {
      const d = await db.get(store, id); if (!d || fn(d) === false) return null;
      await db.put(store, d); return d;
    });
    _rueckfall = mitFrist(lauf).catch(() => {}).finally(() => { _offen--; });
    return lauf;
  }
  /* Einen ganzen Datensatz über einen vorhandenen schreiben (Editor, Verschieben). In einer Ablage ohne „aendern“ steht das in derselben Reihe wie dbAendern (1.2.23):
     Läuft ein Speichern noch (Tresor: Sekunden), läse eine Änderung aus dem Hintergrund sonst den Stand davor und schriebe ihn danach zurück. Gefunden, weil die CI
     einmal genau dort hineintraf. Läuft nichts, wird sofort geschrieben, ohne Warten: Beim Schließen der Seite zählt jeder Augenblick. */
  function dbSchreiben(db, store, satz) {
    if (typeof db.aendern === 'function') return db.put(store, satz);
    const lauf = _offen ? _rueckfall.then(() => db.put(store, satz)) : db.put(store, satz);
    _offen++; _rueckfall = mitFrist(lauf).catch(() => {}).finally(() => { _offen--; });
    return lauf;
  }
  /* Angaben eines Dokuments setzen, das zugleich im Arbeitsspeicher liegt (1.2.6): in der Liste der Bibliothek (S.docs), im Editor
     (S.doc) und in der Datenbank. Erst im Arbeitsspeicher, sonst überschriebe ein gleichzeitiges Speichern des Editors den Wert;
     danach noch einmal, falls die Liste inzwischen neu geladen wurde. fn läuft deshalb mehrmals und muss jedes Mal dasselbe setzen.
     Ergebnis: der gespeicherte Datensatz, null wenn das Dokument inzwischen gelöscht ist. */
  async function dokSetzen(S, db, id, fn) {
    const imSpeicher = () => { for (const x of [S.docs.find(y => y.id === id), S.doc]) if (x && x.id === id) fn(x); };
    imSpeicher();
    const d = await dbAendern(db, 'docs', id, fn);
    if (d) imSpeicher();
    return d;
  }

  /* Der Browser speichert keinen Eintrag über 133 169 152 Byte (Chrome, gemessen). Eine Ablage mit eigener Grenze setzt WFP.maxDatei. Gefragt wird VOR
     dem Schreiben, damit nichts halb liegen bleibt; meldet die Ablage selbst „zu groß“, macht fehlerSatz denselben Satz daraus. */
  const ZU_GROSS = 'Die Datei ist zu groß für diese App, höchstens rund 130 MB. Teile sie vorher auf.';
  function dateiPasst(bytes) { const n = typeof bytes === 'number' ? bytes : bytes ? bytes.byteLength || bytes.length || 0 : 0; if (n > window.WFP.maxDatei) throw Object.assign(new Error(ZU_GROSS), { zuGross: true }); }
  const fehlerSatz = e => (e && (e.zuGross || /too large|maximum .*size/i.test(String(e.message || e)))) ? ZU_GROSS : (e && e.message) || String(e);

  const DB = {
    aendern,
    all: store => tx(store, 'readonly', st => st.getAll()),
    keys: store => tx(store, 'readonly', st => st.getAllKeys()),
    // die nächsten n Einträge nach dem Schlüssel (null = von vorn): viele Einträge zügig lesen, ohne alles auf einmal. Eine andere Ablage kennt das vielleicht nicht.
    teile: (store, nach, n) => tx(store, 'readonly', st => st.getAll(nach == null ? null : IDBKeyRange.lowerBound(nach, true), n)),
    get: (store, id) => tx(store, 'readonly', st => st.get(id)),
    put: (store, obj) => tx(store, 'readwrite', st => st.put(obj)),
    // Der Seitentext hängt an den Bytes: wer sie ersetzt oder löscht, wirft ihn mit weg.
    // Die Suche erfasst ihn dann neu (app.js, texteNachholen) — ein veralteter Text
    // fände Dinge, die im PDF nicht mehr stehen. Die Bedeutungs-Vektoren ebenso.
    vektorenWeg,
    // Wer eine Datei löscht, löscht ihr aufgehobenes Originalfoto mit (app.js, Prüfung auf Knopfdruck)
    del: (store, id) => tx(store, 'readwrite', st => { st.delete(id); if (store === 'files' && !String(id).endsWith('~original')) st.delete(id + '~original'); })
      .then(r => (store === 'files' ? abgeleitetWeg(id).then(() => r) : r)),
    async putFile(id, bytes) { dateiPasst(bytes); await DB.put('files', { id, bytes }); await abgeleitetWeg(id); },
    async getFile(id) { const r = await DB.get('files', id); return r ? r.bytes : null; },
    async persist() {
      try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (_) {}
      return false;
    }
  };
  window.WFP = window.WFP || {};
  window.WFP.DB = DB;
  window.WFP.maxDatei = 130e6;
  window.WFP.dateiPasst = dateiPasst;
  window.WFP.fehlerSatz = fehlerSatz;
  window.WFP.zuGross = ZU_GROSS;
  window.WFP.dbAendern = dbAendern;
  window.WFP.dbRuhe = dbRuhe;
  window.WFP.dbSchreiben = dbSchreiben;
  window.WFP.speicherFrist = 30000;
  window.WFP.mitFrist = mitFrist;
  window.WFP.dokSetzen = dokSetzen;
})();
