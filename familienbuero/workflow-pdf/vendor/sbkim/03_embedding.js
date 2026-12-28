/*
 * SBKIM — Modul 03 — Embedding
 *
 * Text → Float32Array(384) via Xenova/multilingual-e5-small (transformers.js).
 * All vectors are L2-normalized so Modul 04 Match can use the dot product
 * as cosine similarity. The e5 role prefix ("query: " / "passage: ") is
 * applied internally — there is no mode parameter.
 *
 * Public surface (registered on window.SbkimEmbedding):
 *   init() -> Promise<void>                          // loads the model (model_quantized.onnx 118 MB, measured 2026-10-13)
 *   isReady() -> boolean                             // „rechnet"; nach einem Ausfall false
 *   init({nurVomGeraet: true})                       // nur Kopie vom Gerät, nie Download, keine Modell-Anfrage
 *   init({worker?, timeoutMs?, minTimeoutMs?, loadTimeoutMs?, pingMs?})  // Wachzeit: je Text 20 s, mind. 40 s; Laden 120 s
 *   reload() -> Promise<void>                        // Rechenteil verwerfen, frisch laden
 *   getModelInfo()                                   // Kennung; unbekannt = null
 *   Fehler-Codes: "zeitueberschreitung" · "rechenteil_ausgefallen" · "modell_nicht_auf_dem_geraet"
 *   embedQuery(text) -> Promise<Float32Array(384)>
 *   embedPassage(text) -> Promise<Float32Array(384)>
 *   embedQueryBatch(texts) -> Promise<Float32Array[]>
 *   embedPassageBatch(texts) -> Promise<Float32Array[]>
 *   embedContentVector(samples, opts?) -> Promise<{vector,count,source}>  // inhalts-treuer Domänen-Vektor
 *   embedSnippets(text|string[], opts?) -> Promise<[{vec:Float32Array(384), text}]>  // A10 Satz-Schnipsel
 *   getModelSource() / getModelRoot()   // "local"|"remote" · Wurzel des eigenen Servers (window.SBKIM_MODEL_ROOT)
 *   getModelFallback()                  // null | {from, reason, droppedCacheEntries} — Rückfall auf HuggingFace (2026-10-15)
 *
 * Self-check: console.info after init() succeeds — not on script load,
 * because the model download is asynchronous. See INTERFACES.md and
 * docs/components/03_embedding.md for the binding spec.
 */
(function (global) {
  "use strict";

  var EMBEDDING_MODEL = "Xenova/multilingual-e5-small";
  var EMBEDDING_DIM = 384;
  var EMBEDDING_MAX_TOKENS = 512;
  var EMBEDDING_QUERY_PREFIX = "query: ";
  var EMBEDDING_PASSAGE_PREFIX = "passage: ";

  // --- A10: „Schnipsel-Mittel" (Spore v0.2, 2026-07-14) ---------------------
  // Spiegelt INTERFACES §0 SPORE_SNIPPET_MAX / SPORE_SNIPPET_GRANULARITY.
  // embedSnippets zerlegt den Domänen-Text SATZ-weise und bettet bis zu
  // SPORE_SNIPPET_MAX Sätze als Passage-Vektoren ein — reine Berechnung, KEIN
  // Spore-Schreibvorgang (Modul 02 assembliert daraus die Spore).
  var SPORE_SNIPPET_MAX = 20;
  var SPORE_SNIPPET_GRANULARITY = "sentence";
  // Anzeige/Debug-Kürzung des Quell-Satzes (KEIN PII — kuratierte Domänen-Sätze).
  var SNIPPET_TEXT_MAX = 160;

  // Pinned CDN version so reproducible across browsers / re-installs.
  // Bump in lockstep with a spec note when the e5-small handling changes.
  var TRANSFORMERS_CDN =
    "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2";

  // Selbst-gehostetes Modell (offline-first): liegt das Modell unter
  // <origin>/models/<EMBEDDING_MODEL>/…, laden wir es vom eigenen Server statt
  // von HuggingFace. transformers.js schaut per Default ZUERST lokal nach —
  // auf einem SPA-Server (try_files … /index.html) antwortet ein fehlender
  // Pfad aber mit der Startseite (HTTP 200 + <!doctype html>), nicht mit 404.
  // transformers.js liest die HTML-Seite dann als JSON und wirft
  // „Unexpected token '<'“. Deshalb entscheiden wir die Quelle selbst über
  // eine Body-Probe (Status allein genügt nicht) statt der eingebauten
  // Lokal-Erkennung zu vertrauen.
  var LOCAL_MODEL_ROOT = "/models/"; // = transformers.js env.localModelPath
  var LOCAL_MODEL_PROBE = LOCAL_MODEL_ROOT + EMBEDDING_MODEL + "/config.json";
  var modelSource = null; // "local" | "remote" | null (noch nicht bestimmt)

  // Modell von einem ANDEREN eigenen Server (Klaus 2026-10-13): eine App auf
  // einer fremden Adresse (z. B. GitHub Pages) setzt VOR dem ersten init()
  //   window.SBKIM_MODEL_ROOT = "https://family-projekt.de/models/";
  // Gelesen wird spät (beim Laden), angenommen nur https:// oder ein Pfad ab
  // "/". Der Server muss Access-Control-Allow-Origin senden. Liegt dort nichts
  // (oder antwortet er nicht), wird wie bisher "/models/" geprobt, dann
  // HuggingFace. Ohne Einstellung: Verhalten unverändert.
  var MODEL_ROOT_SETTING = "SBKIM_MODEL_ROOT";
  var modelRoot = LOCAL_MODEL_ROOT; // Wurzel, aus der "local" kam
  // --- Rückfall auf HuggingFace (Klaus 2026-10-15) --------------------------
  // Die Quelle wurde bisher nur an der kleinen config.json entschieden.
  // Antwortete der eigene Server darauf, war HuggingFace abgeschaltet — und
  // scheiterte danach das MODELL (gemessen an Klaus' Tablet: „Can't create a
  // session", während ein Inkognito-Tab mit leerem Zwischenspeicher lud und
  // die Datei auf dem Server dieselbe sha256 trug wie bei HuggingFace), gab
  // es keinen zweiten Weg. Jetzt: scheitert das Laden aus "local", wird
  // genau EINMAL von HuggingFace geladen.
  //
  // ⚠ Der Quellenwechsel allein reicht NICHT. transformers.js 2.17.2
  // (src/utils/hub.js, tryCache) sieht im Browser-Zwischenspeicher ZUERST
  // unter dem lokalen Pfad nach — auch mit allowLocalModels=false. Eine
  // verdorbene Kopie unter der Server-Adresse würde also wieder gegriffen.
  // Deshalb werden die Einträge DIESER Wurzel aus "transformers-cache"
  // entfernt, bevor HuggingFace gefragt wird — nur sie, nie der ganze
  // Speicher (er ist auf einer geteilten Adresse für alle Apps derselbe).
  //
  // ⚠ NUR DIE EIGENE KOPIE (2026-12-23): liegt die Wurzel NICHT im Ordner
  // dieser Seite (z. B. family-projekt.de/models/ für mehrere Apps), nutzen
  // Nachbarn dieselben Einträge. Dann wird nichts gelöscht; läge der zweite
  // Weg unter demselben Pfad, wird der Zwischenspeicher nur übergangen.
  // Preis: eine wirklich verdorbene geteilte Kopie bleibt liegen, jeder Start
  // dieser App geht dann wieder über den zweiten Weg.
  var MODEL_CACHE_NAME = "transformers-cache"; // = transformers.js 2.17.2 hub.js
  var MODEL_FILES = ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model_quantized.onnx"];
  var modelFallback = null; // null | {from, reason, droppedCacheEntries, sharedKept}
  var skipBrowserCache = false;

  function absoluteUrl(path) {
    try { return new global.URL(path, global.location && global.location.href).href; }
    catch (_u) { return String(path); }
  }

  // Eigen ist eine Wurzel nur, wenn sie im Ordner der Seite liegt.
  function isOwnRoot(root) {
    if (!global.location || !global.location.href) return false;
    var folder = absoluteUrl("./");
    return /^https?:/.test(folder) && absoluteUrl(root).indexOf(folder) === 0;
  }

  function configuredModelRoot() {
    var v = global ? global[MODEL_ROOT_SETTING] : null;
    if (typeof v !== "string") return null;
    v = v.trim();
    var ok = /^https:\/\/[^\s\/?#]+(\/[^\s?#]*)?$/.test(v) || /^\/(?!\/)[^\s?#]*$/.test(v);
    if (!ok) return null;
    return v.charAt(v.length - 1) === "/" ? v : v + "/";
  }

  function makeError(name, message, cause) {
    var e = new Error(message);
    e.name = name;
    if (cause !== undefined) e.cause = cause;
    return e;
  }

  var pipePromise = null;
  var pipe = null;
  var mainPipePromise = null;
  var selfCheckEmitted = false;
  var truncateWarned = false;

  // --- A (Last-Schoner): Web-Worker fürs Embedding (2026-07-12) -------------
  // Das e5-Modell rechnet bei jeder Suche — im Browser lief diese Rechnung
  // bisher im HAUPT-Faden und fror die Anzeige ein (Klaus' Tablet: mehrfach
  // eingefroren/abgestürzt bei wiederholten Cross-Knoten-Suchen). Ein Web-
  // Worker verschiebt die Modell-Rechnung in einen Hintergrund-Faden → die
  // Anzeige bleibt flüssig. STRENG fail-soft: kein Worker verfügbar (Node,
  // alter Browser, CSP verbietet Blob-Worker) → transparenter Rückfall auf
  // den Haupt-Faden = bisheriges Verhalten, byte-gleiche Vektoren.
  //
  // Der Worker wird als INLINE Blob gebaut (kein Extra-File) → offline-first,
  // byte-kopier-tauglich für jede App. Er lädt transformers.js per dynamischem
  // import() im Worker-Kontext genauso wie der Haupt-Faden.
  var USE_WORKER = true;      // via init({worker:false}) abschaltbar
  var worker = null;
  var workerReady = false;
  var workerFailed = false;   // einmal gescheitert → nie wieder versuchen
  var workerTried = false;
  var workerReqId = 0;
  var workerPending = Object.create(null); // id -> {resolve,reject,type,limit,timer,pings}

  // --- Fristen und Ausfall (2026-12-26) -------------------------------------
  // Fristen zählen WACHZEIT (Zeit, in der die Seite lief), nicht die Uhr.
  // Nach einem Ausfall wird nur neu geladen, wenn das Modell auf dem Gerät
  // liegt; sonst Fehler "modell_nicht_auf_dem_geraet" — die App fragt und ruft
  // reload(). Ein Download passiert nie ungefragt.
  // Kein Aufruf bleibt offen. Rechnen: timeoutMs JE TEXT, mindestens minTimeoutMs. Laden: loadTimeoutMs
  // OHNE Fortschritt. Läuft eine Rechen-Frist ab, wird erst gepingt (nach dem
  // Standby laufen Uhren sofort ab, obwohl der Worker nur schlief); antwortet er
  // innerhalb von pingMs, beginnt die Frist neu — höchstens MAX_PINGS Mal.
  // Nach einem Ausfall lädt der nächste Aufruf EINMAL frisch; fällt auch das
  // aus, wird jeder weitere Aufruf sofort abgelehnt, bis reload() gerufen wird.
  var timeoutMs = 20000, minTimeoutMs = 40000, loadTimeoutMs = 600000, probeTimeoutMs = 30000, pingMs = 5000;
  var MAX_PINGS = 2;
  var MAX_OUTAGES = 2;
  var outages = 0;            // Ausfälle in Folge; eine Rechnung setzt auf 0
  var mustBeLocal = false;    // nach Ausfall: nur laden, was schon hier liegt
  // init({nurVomGeraet:true}): nur eine vollständige Kopie vom Gerät, egal aus
  // welcher Quelle. Keine Probe, kein Download, nichts wird gelöscht. Gilt bis
  // init({nurVomGeraet:false}); auch reload() lädt dann nicht herunter.
  var onlyDevice = false;
  var NO_LOCAL_PATH = "/models/__nur-vom-geraet__/"; // dort liegt nie etwas
  var HF_FILES = "https://huggingface.co/" + EMBEDDING_MODEL + "/resolve/main/";
  var SHIPPED = /^(file|capacitor):|^https?:\/\/(localhost|127\.0\.0\.1)(:|\/)/; // in der App ausgeliefert
  var generation = 0;         // jedes Verwerfen zählt; alte Läufe fassen nichts an
  var queue = [], busy = false;
  var mainLoad = null;        // {key, promise} — ein laufendes Laden wird nie doppelt gestartet

  // Rechnen nacheinander: die Frist eines Auftrags beginnt erst, wenn er an der
  // Reihe ist. Ein rechnender Worker beantwortet keinen Ping.
  function inTurn(run) {
    return new Promise(function (resolve, reject) {
      queue.push({ run: run, resolve: resolve, reject: reject });
      nextJob();
    });
  }
  function nextJob() {
    if (busy || !queue.length) return;
    busy = true;
    var job = queue.shift(), mine = generation;
    function done(fn, v) {
      if (mine === generation) busy = false;
      fn(v);
      nextJob();
    }
    job.run().then(function (v) { done(job.resolve, v); }, function (e) { done(job.reject, e); });
  }
  function flushQueue(err) {
    queue.splice(0).forEach(function (j) { j.reject(err); });
  }

  function computeLimit(count) { return Math.max(minTimeoutMs, timeoutMs * count); }

  // Zählt die Frist in kleinen Schritten: nach dem Standby zählt nur EIN Schritt.
  function awakeTimer(ms, done) {
    var left = ms, handle = null;
    function step() {
      var part = Math.min(left, 1000, Math.max(1, Math.ceil(ms / 10)));
      handle = global.setTimeout(function () {
        left -= part;
        if (left > 0) step(); else done();
      }, part);
    }
    step();
    return { cancel: function () { if (handle !== null) global.clearTimeout(handle); handle = null; } };
  }

  // Liegt die Modelldatei schon auf dem Gerät? Im Zweifel: nein.
  async function modelOnDevice() {
    var file = EMBEDDING_MODEL + "/onnx/model_quantized.onnx";
    var source = modelSource;
    if (source === "local") {
      // In der App ausgeliefert (APK/Desktop): kein Netz nötig.
      if (SHIPPED.test(absoluteUrl(modelRoot + file))) return true;
    }
    // Wird der Zwischenspeicher übergangen (kaputte geteilte Kopie), hieße
    // jedes Laden: herunterladen.
    if (skipBrowserCache) return false;
    var urls = source === "local" ? [absoluteUrl(modelRoot + file)]
      : [absoluteUrl(LOCAL_MODEL_ROOT + file), HF_FILES + "onnx/model_quantized.onnx"];
    var stored = await storedUrls();
    return urls.some(function (u) { return stored.indexOf(u) !== -1; });
  }

  function isReady() {
    // „rechnet": ein beendeter oder ausgefallener Rechenteil zählt nicht.
    return pipe !== null || (worker !== null && workerReady && !workerFailed);
  }

  function codedError(code, message) {
    var e = makeError("EmbeddingError", message);
    e.code = code;
    return e;
  }
  function timeoutError(ms) {
    return codedError("zeitueberschreitung", "Keine Antwort des Rechenteils innerhalb von " + ms + " ms.");
  }

  function isWorkerActive() {
    return worker !== null && workerReady && !workerFailed;
  }

  function getModelSource() {
    return modelSource; // "local" | "remote" | null (vor dem ersten init)
  }

  function getModelFallback() {
    return modelFallback; // null, solange kein Rückfall nötig war
  }

  // Kennung des Modells, mit dem Vektoren gerechnet werden. null = unbekannt
  // (die Revision ist nicht festgenagelt, eine Prüfsumme wird nicht gebildet).
  function getModelInfo() {
    return {
      id: EMBEDDING_MODEL,
      revision: null,
      requestedRevision: "main",
      dim: EMBEDDING_DIM,
      dtype: "q8",
      file: "onnx/model_quantized.onnx",
      checksum: null,
      source: modelSource,
      root: modelSource === "local" ? modelRoot : null,
      runsIn: isWorkerActive() ? "worker" : (pipe ? "main" : null),
      pooling: "mean",
      normalized: true,
      maxTokens: EMBEDDING_MAX_TOKENS,
      queryPrefix: EMBEDDING_QUERY_PREFIX,
      passagePrefix: EMBEDDING_PASSAGE_PREFIX,
    };
  }

  function getModelRoot() {
    return modelSource === "local" ? modelRoot : null; // Wurzel des eigenen Servers
  }

  function warnTruncateOnce() {
    if (truncateWarned) return;
    truncateWarned = true;
    if (typeof console !== "undefined" && console.warn) {
      console.warn(
        "MODUL 03 EMBEDDING: Eingabe > " +
        EMBEDDING_MAX_TOKENS +
        " Tokens, abgeschnitten",
      );
    }
  }

  function emitSelfCheckOnce() {
    if (selfCheckEmitted) return;
    selfCheckEmitted = true;
    if (typeof console !== "undefined" && console.info) {
      console.info(
        "MODUL 03 EMBEDDING bereit, Funktionen: " +
        "init/isReady/embedQuery/embedPassage/embedQueryBatch/embedPassageBatch/embedContentVector/embedSnippets, " +
        "Modell: " + EMBEDDING_MODEL + ", Dim: " + EMBEDDING_DIM +
        ", Quelle: " + (modelSource === "local" ? "lokal (" + modelRoot + ")" : "HuggingFace") +
        (modelFallback ? " — Rückfall, " + modelFallback.from + " scheiterte" : ""),
      );
    }
  }

  function loadTransformers() {
    // Dynamic import works in classic <script> tags as a function call
    // (Top-level await is not needed because we always call this from
    // an async context).
    return import(TRANSFORMERS_CDN).catch(function (err) {
      throw makeError(
        "ModelLoadError",
        "transformers.js-Bibliothek konnte nicht geladen werden (" +
        TRANSFORMERS_CDN + "). Beim ersten Lauf wird Internet benoetigt.",
        err,
      );
    });
  }

  function emitProgress(data) {
    // Pflege 2026-05-28: meldet den Modell-Download-Fortschritt als
    // window-Event, damit UIs (Sage-Andock-Wizard, Modul-18-Wizard) einen
    // Fortschritts-Stand zeigen können statt „lädt ewig" ohne Rückmeldung.
    // Fail-soft + konsumentenfrei (passt zum Event-Bus von Modul 17) — wer
    // nicht lauscht, merkt nichts. transformers.js progress_callback liefert
    // u.a. {status, file, progress(0-100), loaded, total}.
    try {
      if (global && typeof global.dispatchEvent === "function" &&
          typeof global.CustomEvent === "function") {
        global.dispatchEvent(new global.CustomEvent("sbkim:embedding-progress", {
          detail: data,
        }));
      }
    } catch (_e) { /* nb — Render-Hinweis, nie kritisch */ }
  }

  // Body-Probe: liegt das Modell lokal auf dem eigenen Server? Ein SPA-Server
  // liefert für fehlende Dateien die index.html (200, text/html) aus — daher
  // reicht der HTTP-Status nicht, wir müssen in den Inhalt schauen. Nur wenn
  // wirklich JSON zurückkommt (`{`…), ist das Modell selbst-gehostet.
  // Fail-soft: jeder Fehler (offline, Netz, kein Modell) → "remote".
  async function probeModelRoot(root) {
    try {
      var res = await global.fetch(root + EMBEDDING_MODEL + "/config.json", { cache: "no-store" });
      if (!res || !res.ok) return false;
      var ct = (res.headers && res.headers.get("content-type")) || "";
      if (ct.indexOf("html") !== -1) return false;
      var txt = await res.text();
      return txt.trim().charAt(0) === "{";
    } catch (_e) {
      return false;
    }
  }

  // Hält ein Server die Anfrage zu lange, zählt er als „nicht da" — das Laden
  // weicht dann aus, statt zu scheitern.
  function probeInTime(root) {
    return withDeadline(probeTimeoutMs, function () { return probeModelRoot(root); })
      .catch(function () { return false; });
  }

  // Adressen im Zwischenspeicher; bei Fehler oder Fristablauf leer.
  async function storedUrls() {
    try {
      if (!global.caches || typeof global.caches.open !== "function") return [];
      return await withDeadline(probeTimeoutMs, async function () {
        var cache = await global.caches.open(MODEL_CACHE_NAME);
        return (await cache.keys()).map(function (k) { return (k && k.url) || String(k); });
      });
    } catch (_e) { return []; }
  }

  // Liegt von dieser Wurzel ALLES da, was zum Laden gebraucht wird? Eine
  // übergangene (kaputte) Kopie zählt nicht.
  async function completeCopy(root) {
    if (skipBrowserCache) return false;
    var stored = await storedUrls();
    if (!stored.length) return false;
    return MODEL_FILES.every(function (f) {
      return stored.indexOf(absoluteUrl(root + EMBEDDING_MODEL + "/" + f)) !== -1;
    });
  }

  async function detectModelSource() {
    modelRoot = LOCAL_MODEL_ROOT;
    if (!global || typeof global.fetch !== "function") return "remote";
    var roots = [], eigen = configuredModelRoot(), gen = generation;
    if (eigen) roots.push(eigen);
    if (roots.indexOf(LOCAL_MODEL_ROOT) === -1) roots.push(LOCAL_MODEL_ROOT);
    for (var i = 0; i < roots.length; i++) {
      if (gen !== generation) return null; // verworfen: nichts mehr anfragen
      // Antwortet der Server nicht (rechtzeitig), geht die eigene Kopie vor:
      // vor jedem Ausweichen im Zwischenspeicher nachsehen.
      if (await probeInTime(roots[i]) || await completeCopy(roots[i])) {
        if (gen !== generation) return null;
        modelRoot = roots[i];
        return "local";
      }
    }
    return "remote";
  }

  // Bei "remote" sieht transformers.js zuerst unter diesem Pfad im Zwischenspeicher
  // nach. Mit nurVomGeraet soll dort keine (kaputte) eigene Kopie vorgehen.
  function pathBesideRemote() { return onlyDevice ? NO_LOCAL_PATH : LOCAL_MODEL_ROOT; }

  // Was liegt vollständig hier? Nur Zwischenspeicher ansehen, keine Anfrage.
  // Zuletzt die mit der App ausgelieferten Dateien.
  async function deviceCopies() {
    var roots = [], eigen = configuredModelRoot();
    if (eigen) roots.push(eigen);
    if (roots.indexOf(LOCAL_MODEL_ROOT) === -1) roots.push(LOCAL_MODEL_ROOT);
    var stored = await storedUrls();
    function complete(base) {
      return MODEL_FILES.every(function (name) { return stored.indexOf(base + name) !== -1; });
    }
    var out = [], shipped = [];
    for (var i = 0; i < roots.length; i++) {
      var base = absoluteUrl(roots[i] + EMBEDDING_MODEL + "/");
      if (complete(base)) out.push({ source: "local", root: roots[i] });
      // In der Hülle zählt nur, was wirklich mitgeliefert ist: config.json ansehen
      // (bleibt auf dem Gerät), eine HTML-Seite statt der Datei zählt nicht.
      else if (SHIPPED.test(base) && await probeInTime(roots[i])) shipped.push({ source: "local", root: roots[i] });
    }
    if (complete(HF_FILES)) out.push({ source: "remote", root: LOCAL_MODEL_ROOT });
    return out.concat(shipped);
  }

  // Jede Kopie der Reihe nach; startet keine, bleibt alles liegen.
  async function loadFromDevice() {
    var mine = generation;
    var copies = await deviceCopies();
    if (mine !== generation) throw codedError("rechenteil_ausgefallen", "Während des Ladens verworfen.");
    if (!copies.length) throw notOnDevice();
    var last = null;
    for (var i = 0; i < copies.length; i++) {
      modelSource = copies[i].source;
      modelRoot = copies[i].root;
      mine = generation;
      try {
        await loadModel();
        return;
      } catch (err) {
        if (mine !== generation || (err && err.code === "zeitueberschreitung")) throw err;
        last = err;
        resetLoaders();
      }
    }
    throw last;
  }

  function configureModelSource(env, source) {
    if (!env) return;
    if (skipBrowserCache) env.useBrowserCache = false;
    if (onlyDevice) env.useBrowserCache = true;
    if (source === "local") {
      // Modell liegt im Repo (models/…): nur lokal laden, echtes Offline.
      env.allowLocalModels = true;
      env.localModelPath = modelRoot;
      env.allowRemoteModels = false;
    } else {
      // Kein lokales Modell: die eingebaute Lokal-Erkennung überspringen
      // (sonst tappt sie in die SPA-index.html-Falle) und direkt von
      // HuggingFace laden.
      env.allowLocalModels = false;
      env.allowRemoteModels = true;
      // Nach einem Rückfall zeigte der lokale Pfad sonst weiter auf den
      // eigenen Server — und transformers.js fragt den Zwischenspeicher
      // zuerst unter diesem Pfad (siehe MODEL_CACHE_NAME).
      env.localModelPath = pathBesideRemote();
    }
  }

  // Entfernt die Zwischenspeicher-Einträge einer Modell-Wurzel. Fail-soft:
  // ohne Cache-API (Node, Iframe-Sperre) → 0. Gibt die Zahl zurück.
  async function dropCachedModel(root) {
    try {
      if (!global.caches || typeof global.caches.open !== "function") return 0;
      var base = String(root) + EMBEDDING_MODEL + "/";
      try {
        base = new global.URL(base, global.location && global.location.href).href;
      } catch (_u) { /* absolute Wurzel bleibt wie sie ist */ }
      var cache = await global.caches.open(MODEL_CACHE_NAME);
      var keys = await cache.keys();
      var n = 0;
      for (var i = 0; i < keys.length; i++) {
        var u = (keys[i] && keys[i].url) || String(keys[i] || "");
        if (u.indexOf(base) === 0 && (await cache.delete(keys[i]))) n++;
      }
      return n;
    } catch (_e) {
      return 0;
    }
  }

  function noop() { /* void */ }

  // Konfig, die der Worker zum Laden des Modells braucht (strukturell klonbar).
  function makeCfg() {
    return {
      cdn: TRANSFORMERS_CDN,
      model: EMBEDDING_MODEL,
      source: modelSource, // "local" | "remote"
      localRoot: modelRoot,
      defaultRoot: pathBesideRemote(),
      skipCache: skipBrowserCache && !onlyDevice,
    };
  }

  // Der Worker-Quelltext (läuft als Modul-Worker: import() + self verfügbar).
  // Lädt transformers.js genau wie der Haupt-Faden, hält seine eigene pipeline
  // und rechnet die Embeddings dort — der Haupt-Faden bleibt frei.
  function workerSource() {
    return [
      '"use strict";',
      'let pipe=null,T=null;',
      'async function ensure(cfg){',
      '  if(pipe) return;',
      '  T=await import(cfg.cdn);',
      '  const env=T.env;',
      '  if(cfg.skipCache)env.useBrowserCache=false;',
      '  if(cfg.source==="local"){env.allowLocalModels=true;env.localModelPath=cfg.localRoot;env.allowRemoteModels=false;}',
      '  else {env.allowLocalModels=false;env.allowRemoteModels=true;env.localModelPath=cfg.defaultRoot;}',
      '  pipe=await T.pipeline("feature-extraction",cfg.model,{progress_callback:function(d){self.postMessage({type:"progress",data:d});}});',
      '}',
      'self.onmessage=async function(e){',
      '  const m=e.data; if(!m) return;',
      '  if(m.type==="ping"){ self.postMessage({type:"pong",id:m.id}); return; }',
      '  if(m.type==="init"){',
      '    try{ await ensure(m.cfg); self.postMessage({type:"ready",id:m.id}); }',
      '    catch(err){ self.postMessage({type:"error",id:m.id,error:String((err&&err.message)||err)}); }',
      '    return;',
      '  }',
      '  if(m.type==="embed"){',
      '    try{',
      '      await ensure(m.cfg);',
      '      const out=await pipe(m.texts,{pooling:"mean",normalize:true});',
      '      const src=out&&out.data?out.data:out;',
      '      const data=new Float32Array(src);',
      '      self.postMessage({type:"result",id:m.id,data:data,count:m.texts.length},[data.buffer]);',
      '    }catch(err){ self.postMessage({type:"error",id:m.id,error:String((err&&err.message)||err)}); }',
      '  }',
      '};',
    ].join("\n");
  }

  function clearTimer(slot) {
    if (slot.timer !== null) { slot.timer.cancel(); slot.timer = null; }
  }

  function arm(id, ms) {
    var slot = workerPending[id];
    if (!slot) return;
    clearTimer(slot);
    slot.timer = awakeTimer(ms, function () { expire(id); });
  }

  // Fortschritt oder ein Ergebnis: der Worker lebt, wartende Fristen beginnen neu.
  function rearmAll() {
    var ids = Object.keys(workerPending);
    for (var i = 0; i < ids.length; i++) arm(ids[i], workerPending[ids[i]].limit);
  }

  function takeSlot(id) {
    var slot = workerPending[id];
    if (!slot) return null;
    clearTimer(slot);
    delete workerPending[id];
    return slot;
  }

  function expire(id) {
    var slot = workerPending[id];
    if (!slot) return;
    slot.timer = null;
    if (slot.type === "init") {
      // loadModel() fängt das und nimmt den Haupt-Faden.
      takeSlot(id).reject(timeoutError(slot.limit));
      return;
    }
    if (!slot.pinging && slot.pings < MAX_PINGS) {
      slot.pings++;
      slot.pinging = true;
      try {
        worker.postMessage({ type: "ping", id: Number(id) });
        arm(id, pingMs);
        return;
      } catch (_e) { /* Ping geht nicht → Ausfall */ }
    }
    outage(timeoutError(slot.limit));
  }

  function onWorkerMessage(e) {
    var m = e && e.data;
    if (!m) return;
    if (m.type === "progress") { rearmAll(); emitProgress(m.data); return; }
    var slot = workerPending[m.id];
    if (!slot) return;
    if (m.type === "pong") { slot.pinging = false; arm(m.id, slot.limit); return; }
    takeSlot(m.id);
    if (m.type === "ready") {
      workerReady = true;
      slot.resolve();
    } else if (m.type === "result") {
      workerReady = true;
      slot.resolve(m.data); // flache Float32Array (count*dim)
    } else if (m.type === "error") {
      slot.reject(makeError("EmbeddingError", "Worker: " + m.error));
    }
    rearmAll();
  }

  function rejectPending(err) {
    var ids = Object.keys(workerPending);
    for (var i = 0; i < ids.length; i++) {
      var s = takeSlot(ids[i]);
      try { s.reject(err); } catch (_x) { /* nb */ }
    }
  }

  // Worker als gescheitert markieren → alle offenen Anfragen fallen zurück.
  function failWorker(err) {
    workerFailed = true;
    workerReady = false;
    rejectPending(err || makeError("EmbeddingError", "Embedding-Worker gescheitert"));
    try { if (worker && worker.terminate) worker.terminate(); } catch (_y) { /* nb */ }
    worker = null;
  }

  // Echter Ausfall (stumm, onerror, messageerror): alles vergessen, offene
  // Zusagen mit Fehler; der nächste Aufruf lädt frisch.
  function outage(err) {
    outages++;
    mustBeLocal = true;
    resetLoaders();
    pipePromise = null;
    flushQueue(err);
    rejectPending(err);
  }

  function workerBroke(text) {
    var err = codedError("rechenteil_ausgefallen", text);
    if (workerReady) outage(err); else failWorker(err);
  }

  // Öffentlich: Rechenteil verwerfen und das Modell frisch laden.
  function reload() {
    var err = codedError("rechenteil_ausgefallen", "Neu geladen.");
    resetLoaders();
    pipePromise = null;
    flushQueue(err);
    rejectPending(err);
    outages = 0;
    mustBeLocal = false; // ausdrücklich verlangt: darf auch herunterladen
    return ensureLoaded();
  }

  // Baut den Worker (einmalig). Gibt true zurück, wenn er nutzbar ist.
  // Fail-soft: fehlt Worker/Blob/URL.createObjectURL (Node, alte Umgebung) →
  // false, der Aufrufer nimmt den Haupt-Faden.
  function ensureWorker() {
    if (!USE_WORKER || workerFailed) return false;
    if (worker) return true;
    if (workerTried) return worker !== null;
    workerTried = true;
    try {
      if (typeof global.Worker !== "function" ||
          typeof global.Blob !== "function" ||
          !global.URL || typeof global.URL.createObjectURL !== "function") {
        workerFailed = true;
        return false;
      }
      var blob = new global.Blob([workerSource()], { type: "application/javascript" });
      var url = global.URL.createObjectURL(blob);
      worker = new global.Worker(url, { type: "module" });
      worker.onmessage = onWorkerMessage;
      var mine = worker;
      worker.onerror = function () { if (worker === mine) workerBroke("Worker-Fehler"); };
      worker.onmessageerror = function () { if (worker === mine) workerBroke("Worker-Nachricht nicht lesbar"); };
      return true;
    } catch (_e) {
      workerFailed = true;
      worker = null;
      return false;
    }
  }

  function postToWorker(msg) {
    return new Promise(function (resolve, reject) {
      var id = ++workerReqId;
      var limit = msg.type === "embed" ? computeLimit(msg.texts.length) : loadTimeoutMs;
      workerPending[id] = { resolve: resolve, reject: reject, type: msg.type, limit: limit, timer: null, pings: 0, pinging: false };
      msg.id = id;
      msg.cfg = makeCfg();
      try {
        worker.postMessage(msg);
        arm(id, limit);
      } catch (e) {
        takeSlot(id);
        reject(e);
      }
    });
  }

  // Haupt-Faden-Pipeline (Rückfall + ursprünglicher Pfad). Lädt das Modell im
  // Haupt-Faden, wenn kein Worker läuft. Idempotent.
  // Frist für den Haupt-Faden: start(bump) liefert die Zusage; bump() setzt
  // die Frist neu (Fortschritt beim Laden).
  function withDeadline(ms, start) {
    return new Promise(function (resolve, reject) {
      var timer = null, done = false;
      function bump() {
        if (done) return;
        if (timer !== null) timer.cancel();
        timer = awakeTimer(ms, function () { done = true; reject(timeoutError(ms)); });
      }
      function end(fn, v) { if (done) return; done = true; if (timer !== null) timer.cancel(); fn(v); }
      bump();
      start(bump).then(function (v) { end(resolve, v); }, function (e) { end(reject, e); });
    });
  }

  function loadMainPipe() {
    if (pipe) return Promise.resolve(pipe);
    if (mainPipePromise) return mainPipePromise;
    var mine = generation;
    var attempt = (async function () {
      var p = await withDeadline(loadTimeoutMs, function (bump) {
        return rawMainLoad(bump);
      });
      if (mine !== generation) throw codedError("rechenteil_ausgefallen", "Während des Ladens verworfen.");
      mainLoad = null;
      pipe = p;
      return p;
    })();
    mainPipePromise = attempt;
    attempt.catch(function () { if (mainPipePromise === attempt) mainPipePromise = null; });
    return attempt;
  }

  // Ein nach Fristablauf noch laufendes Laden wird wiederverwendet, nie verdoppelt.
  function rawMainLoad(bump) {
    var key = String(onlyDevice) + "|" + String(modelSource) + "|" + modelRoot;
    if (mainLoad && mainLoad.key === key) { mainLoad.bump = bump; return mainLoad.promise; }
    var entry = { key: key, bump: bump, promise: null };
    var mayDownload = !onlyDevice;
    function stillAllowed() {
      if (mayDownload && onlyDevice) throw codedError("rechenteil_ausgefallen", "Während des Ladens verworfen.");
    }
    entry.promise = (async function () {
      var transformers = await loadTransformers();
      stillAllowed(); // inzwischen nurVomGeraet: nichts mehr herunterladen
      if (modelSource === null) await determineSource();
      stillAllowed();
      configureModelSource(transformers.env, modelSource);
      return transformers.pipeline("feature-extraction", EMBEDDING_MODEL, {
        progress_callback: function (data) { entry.bump(); emitProgress(data); },
      });
    })();
    mainLoad = entry;
    entry.promise.catch(function () { if (mainLoad === entry) mainLoad = null; });
    return entry.promise;
  }

  // Die Quelle wird EINMAL je Laden bestimmt. Antwortet die Probe nie, gibt es
  // einen Fehler, keinen Wechsel der Quelle.
  async function determineSource() {
    var gen = generation;
    var source = await detectModelSource();
    if (gen === generation) modelSource = source;
    return modelSource;
  }

  // Worker zuerst (verschiebt die Rechnung aus dem Anzeige-Faden), sonst der
  // Haupt-Faden. Wirft, wenn beide mit der aktuellen Quelle scheitern.
  async function loadModel() {
    var mine = generation;
    if (ensureWorker()) {
      try {
        await postToWorker({ type: "init" });
        return;
      } catch (e) {
        if (mine !== generation) throw e;
        // Zeitablauf: kein zweites Laden daneben, keine andere Quelle.
        if (e && e.code === "zeitueberschreitung") { resetLoaders(); throw e; }
        failWorker(e); // Rückfall auf den Haupt-Faden
      }
    }
    await loadMainPipe();
  }

  // Vor dem zweiten Weg: Worker und Haupt-Faden vergessen, was sie mit der
  // alten Quelle angefangen haben. Ein Worker, der nur am Modell scheiterte,
  // darf es mit HuggingFace noch einmal versuchen.
  function resetLoaders() {
    generation++;
    busy = false;
    try { if (worker && worker.terminate) worker.terminate(); } catch (_t) { /* nb */ }
    worker = null;
    workerReady = false;
    workerFailed = false;
    workerTried = false;
    // Altes Modell im Haupt-Faden freigeben, sonst liegen zwei im Speicher.
    try { if (pipe && typeof pipe.dispose === "function") Promise.resolve(pipe.dispose()).catch(noop); } catch (_d) { /* nb */ }
    pipe = null;
    mainPipePromise = null;
  }

  function positive(v, before) {
    return (typeof v === "number" && isFinite(v) && v > 0) ? v : before;
  }

  // Öffentlich: ein ausdrückliches init() hebt die Sperre nach Ausfällen auf
  // (alte Apps kennen reload() nicht). Einen Download erlaubt nur reload().
  function init(opts) {
    if (opts && opts.worker === false) USE_WORKER = false;
    if (outages >= MAX_OUTAGES) outages = 0;
    var lifted = false;
    if (opts && typeof opts.nurVomGeraet === "boolean") {
      // Ein noch laufendes Laden durfte herunterladen: verwerfen.
      if (opts.nurVomGeraet && !onlyDevice && pipePromise && !isReady()) {
        var err = codedError("rechenteil_ausgefallen", "Neu geladen.");
        resetLoaders();
        pipePromise = null;
        flushQueue(err);
        rejectPending(err);
      }
      lifted = onlyDevice && !opts.nurVomGeraet;
      onlyDevice = opts.nurVomGeraet;
    }
    if (opts) {
      timeoutMs = positive(opts.timeoutMs, timeoutMs);
      minTimeoutMs = positive(opts.minTimeoutMs, minTimeoutMs);
      loadTimeoutMs = positive(opts.loadTimeoutMs, loadTimeoutMs);
      probeTimeoutMs = positive(opts.probeTimeoutMs, probeTimeoutMs);
      pingMs = positive(opts.pingMs, pingMs);
    }
    // Läuft noch ein Laden „nur vom Gerät“, gilt dessen Fehler hier nicht.
    if (lifted && pipePromise && !isReady()) return pipePromise.then(noop, function () { return ensureLoaded(); });
    return ensureLoaded();
  }

  function ensureLoaded() {
    if (pipePromise) return pipePromise.then(noop);
    var mine = generation;
    var run = (async function () {
      if (onlyDevice) {
        await loadFromDevice();
      } else {
        await determineSource();
        if (mine !== generation) throw codedError("rechenteil_ausgefallen", "Während des Ladens verworfen.");
        if (mustBeLocal && !(await modelOnDevice())) throw notOnDevice();
        mine = generation;
        try {
          await loadModel();
        } catch (err) {
          if (mine !== generation) throw err;
          // Zeitablauf löscht nichts und wechselt nie die Quelle.
          if (err && err.code === "zeitueberschreitung") throw err;
          // Nach einem Ausfall wird nicht auf das Netz ausgewichen.
          if (mustBeLocal) throw notOnDevice();
          // Nur aus "local" gibt es einen zweiten Weg; HuggingFace selbst
          // scheitert weiter wie bisher (ModelLoadError unten).
          if (modelSource !== "local") throw err;
          var from = modelRoot;
          var own = isOwnRoot(from);
          var dropped = own ? await dropCachedModel(from) : 0;
          // Der zweite Weg sucht zuerst unter LOCAL_MODEL_ROOT im Zwischenspeicher.
          skipBrowserCache = !own && absoluteUrl(from) === absoluteUrl(LOCAL_MODEL_ROOT);
          modelFallback = {
            from: from,
            reason: String((err && err.message) || err),
            droppedCacheEntries: dropped,
            sharedKept: !own,
          };
          if (typeof console !== "undefined" && console.warn) {
            console.warn(
              "MODUL 03 EMBEDDING: Modell aus " + from + " nicht startbar (" +
              modelFallback.reason + ") — " + dropped +
              " Zwischenspeicher-Eintrag/Einträge entfernt, Rückfall auf HuggingFace.",
            );
          }
          modelSource = "remote";
          modelRoot = LOCAL_MODEL_ROOT;
          resetLoaders();
          mine = generation;
          await loadModel();
        }
      }
      emitSelfCheckOnce();
    })().catch(function (err) {
      // Inzwischen neu geladen? Dann gilt der neue Lauf.
      if (mine !== generation && pipePromise && pipePromise !== run) return pipePromise;
      // Reset so a retry can attempt again.
      if (pipePromise === run) pipePromise = null;
      if (err && err.code === "modell_nicht_auf_dem_geraet") throw err;
      var e = makeError(
        "ModelLoadError",
        "Modell '" + EMBEDDING_MODEL + "' konnte nicht geladen werden: " +
        (err && err.message),
        err,
      );
      if (err && err.code) e.code = err.code;
      throw e;
    });
    pipePromise = run;
    return pipePromise.then(noop);
  }

  function notOnDevice() {
    return codedError("modell_nicht_auf_dem_geraet", "Das Modell liegt nicht auf dem Gerät. Neu laden erst nach Rückfrage (reload()).");
  }

  // Zerlegt eine flache Float32Array (count*dim) in einzelne dim-Vektoren.
  function sliceVectors(flat, count) {
    var res = new Array(count);
    for (var i = 0; i < count; i++) {
      var start = i * EMBEDDING_DIM;
      res[i] = new Float32Array(flat.slice(start, start + EMBEDDING_DIM));
    }
    return res;
  }

  // Zentrale Rechen-Stelle: Worker zuerst, sonst Haupt-Faden. Bekommt bereits
  // präfigierte Texte, gibt L2-normalisierte Float32Array(dim)[] zurück.
  function computeVectors(prefixed) {
    return inTurn(function () { return computeNow(prefixed); });
  }

  async function computeNow(prefixed) {
    await ensureLoaded(); // inzwischen ausgefallen? Dann mit allen Riegeln neu.
    if (isWorkerActive()) {
      try {
        var flat = await postToWorker({ type: "embed", texts: prefixed });
        outages = 0;
        return sliceVectors(flat, prefixed.length);
      } catch (e) {
        if (e && e.code) throw e; // Ausfall: ehrlich weitergeben, kein stiller Umweg
        failWorker(e); // Rechenfehler: ab jetzt Haupt-Faden; dieser Aufruf fällt durch
        // Vor dem zweiten Laden erneut prüfen, ob es ohne Download geht.
        if ((onlyDevice || mustBeLocal) && !pipe) { pipePromise = null; await ensureLoaded(); }
      }
    }
    await loadMainPipe();
    var out, mine = generation;
    try {
      out = await withDeadline(computeLimit(prefixed.length), function () {
        return Promise.resolve(pipe(prefixed, { pooling: "mean", normalize: true }));
      });
    } catch (e) {
      if (e && e.code && mine === generation) outage(e);
      throw e;
    }
    outages = 0;
    var res = new Array(prefixed.length);
    for (var j = 0; j < prefixed.length; j++) res[j] = vectorAt(out, j);
    return res;
  }

  function ensureNonEmpty(text, ctx) {
    if (typeof text !== "string" || text.trim().length === 0) {
      throw makeError(
        "EmptyInputError",
        "Leere oder reine Whitespace-Eingabe bei " + ctx + ".",
      );
    }
  }

  function tokenCountOrNull(text) {
    if (!pipe || !pipe.tokenizer) return null;
    try {
      var t = pipe.tokenizer(text);
      if (t && t.input_ids && t.input_ids.dims && t.input_ids.dims.length >= 2) {
        return t.input_ids.dims[1];
      }
    } catch (_e) {
      // Best-effort. If the tokenizer surface changes between
      // transformers.js versions, we silently skip the pre-count.
      return null;
    }
    return null;
  }

  function checkTruncate(prefixedTexts) {
    for (var i = 0; i < prefixedTexts.length; i++) {
      var n = tokenCountOrNull(prefixedTexts[i]);
      if (n !== null && n > EMBEDDING_MAX_TOKENS) {
        warnTruncateOnce();
        return;
      }
    }
  }

  function vectorAt(out, index) {
    // out.data is a Float32Array of length batch * dim; copy out the slice.
    var start = index * EMBEDDING_DIM;
    var end = start + EMBEDDING_DIM;
    return new Float32Array(out.data.slice(start, end));
  }

  function refuseIfBroken(ctx) {
    if (outages >= MAX_OUTAGES) {
      throw codedError("rechenteil_ausgefallen", ctx + ": der Rechenteil ist zweimal hintereinander ausgefallen (reload() versucht es neu).");
    }
  }

  function wrapped(ctx, err) {
    var e = makeError("EmbeddingError", ctx + " scheiterte: " + (err && err.message), err);
    if (err && err.code) e.code = err.code;
    return e;
  }

  async function embedSingle(text, prefix, ctx) {
    ensureNonEmpty(text, ctx);
    refuseIfBroken(ctx);
    await ensureLoaded();
    var prefixed = prefix + text;
    checkTruncate([prefixed]);
    var vecs;
    try {
      vecs = await computeVectors([prefixed]);
    } catch (err) {
      throw wrapped(ctx, err);
    }
    return vecs[0];
  }

  async function embedBatch(texts, prefix, ctx) {
    if (!Array.isArray(texts)) {
      throw makeError(
        "EmbeddingError",
        ctx + " erwartet ein Array, bekam: " + typeof texts,
      );
    }
    if (texts.length === 0) return [];
    for (var i = 0; i < texts.length; i++) {
      ensureNonEmpty(texts[i], ctx + "[" + i + "]");
    }
    refuseIfBroken(ctx);
    await ensureLoaded();
    var prefixed = texts.map(function (t) { return prefix + t; });
    checkTruncate(prefixed);
    var result;
    try {
      result = await computeVectors(prefixed);
    } catch (err) {
      throw wrapped(ctx, err);
    }
    return result;
  }

  // --- Inhalts-treuer Domänen-Vektor (2026-06-28) --------------------------
  // Baut EINEN repräsentativen, L2-normalisierten Passage-Vektor aus vielen
  // echten Inhalts-Schnipseln (Rezepte / Cocktails / Fach-Labels …): jeden
  // Schnipsel einzeln einbetten (gedeckelt), den Schwerpunkt (Mittelwert)
  // bilden, wieder normalisieren. Das ist der „beschreibe den Knoten durch
  // seinen INHALT statt durch seine Hülle"-Pfad (Modul 18 Sub f/g, Brief
  // 2026-06-28).
  //
  // Modul-Grenze: das Verketten/Mitteln von EINGABE-Texten zu einem Zentroid
  // liegt VOR der Ähnlichkeits-Bewertung (Modul 04). Es ist KEINE Cosinus-
  // /Match-Rechnung — die bleibt Modul 04. Hier entsteht nur ein einzelner
  // Bedeutungs-Punkt, exakt das, was embedPassage für einen Text tut.
  var CONTENT_SAMPLE_MAX = 32;

  // --- A3: Contextual Chunking (2026-07-01) --------------------------------
  // Optional wird jedem Schnipsel VOR dem Einbetten ein kurzer, geteilter
  // Kontext-Vorspann vorangestellt (Anthropic „Contextual Retrieval"-Idee,
  // deterministisch/offline/gratis: der Schnipsel trägt dann sein Dokument-/
  // Domänen-Umfeld mit sich). Das verankert jeden Schnipsel-Vektor in der
  // Domäne, bevor gemittelt wird — der Zentroid soll dadurch domänen-treuer
  // und zwischen Domänen besser trennbar werden.
  //
  // STRENG ADDITIV: ohne Kontext (Default) ist das assemblierte Text-Array
  // byte-gleich zum bisherigen Verhalten → identische Vektoren, kein Bruch.
  // Kontext-Quellen (per Schnipsel überschreibt global):
  //   - global:      opts.context (String)
  //   - pro Schnipsel: {label, text, context} → context überschreibt global
  // Der Ausgabe-Vertrag (ein L2-normalisierter 384-Vektor) bleibt gleich;
  // KEIN Spore-Feld, KEIN PROTOCOL_VERSION-/DB_VERSION-Bump — das ist nur die
  // Vor-Einbettungs-Textform. Die Match-Schwelle (Modul 04/05) ist unberührt.
  var CONTENT_CONTEXT_SEP = " — ";

  // Reine, deterministische Text-Assemblierung — VOR jedem Embedding. Als
  // Test-Brücke (_assembleContentTexts) exportiert, damit die Contextual-
  // Chunking-Logik headless (ohne Modell) beweisbar ist.
  function assembleContentTexts(samples, cap, globalContext) {
    var gctx = (typeof globalContext === "string") ? globalContext.trim() : "";
    var texts = [];
    var contextUsed = false;
    for (var i = 0; i < samples.length && texts.length < cap; i++) {
      var s = samples[i];
      var rest = null;
      var perCtx = null;
      if (typeof s === "string") {
        rest = s;
      } else if (s && typeof s === "object") {
        var label = typeof s.label === "string" ? s.label : "";
        var body = typeof s.text === "string" ? s.text : "";
        rest = (label + " " + body).trim();
        if (typeof s.context === "string" && s.context.trim().length > 0) {
          perCtx = s.context.trim();
        }
      }
      if (typeof rest !== "string" || rest.trim().length === 0) continue;
      rest = rest.trim();
      var ctx = perCtx !== null ? perCtx : gctx;
      var finalText;
      if (ctx && ctx.length > 0) {
        finalText = ctx + CONTENT_CONTEXT_SEP + rest;
        contextUsed = true;
      } else {
        finalText = rest;
      }
      texts.push(finalText);
    }
    return { texts: texts, contextUsed: contextUsed };
  }

  async function embedContentVector(samples, opts) {
    opts = (opts && typeof opts === "object") ? opts : {};
    if (!Array.isArray(samples)) {
      throw makeError(
        "EmbeddingError",
        "embedContentVector erwartet ein Array, bekam: " + typeof samples,
      );
    }
    var cap = (typeof opts.max === "number" && opts.max > 0)
      ? Math.floor(opts.max)
      : CONTENT_SAMPLE_MAX;

    // Schnipsel → nicht-leere Strings. Objekte {label,text} werden verkettet.
    // Leere Einträge werden fail-soft übersprungen (kein Throw je Eintrag).
    // A3: optionaler Kontext-Vorspann (opts.context / s.context) additiv.
    var assembled = assembleContentTexts(samples, cap, opts.context);
    var texts = assembled.texts;
    if (texts.length === 0) {
      throw makeError(
        "EmptyInputError",
        "embedContentVector: keine nicht-leeren Inhalts-Schnipsel.",
      );
    }

    var vecs = await embedPassageBatch(texts);
    var dim = EMBEDDING_DIM;
    var acc = new Float32Array(dim);
    for (var v = 0; v < vecs.length; v++) {
      var vv = vecs[v];
      for (var d = 0; d < dim; d++) acc[d] += vv[d];
    }
    var norm = 0;
    for (var k = 0; k < dim; k++) norm += acc[k] * acc[k];
    norm = Math.sqrt(norm);
    if (norm === 0) {
      // Entartet (Vektoren heben sich exakt auf) — auf den ersten zurückfallen.
      return { vector: vecs[0], count: texts.length, source: "content", contextUsed: assembled.contextUsed };
    }
    for (var m = 0; m < dim; m++) acc[m] = acc[m] / norm;
    return { vector: acc, count: texts.length, source: "content", contextUsed: assembled.contextUsed };
  }

  // --- A10: Satz-Zerlegung + Schnipsel-Einbettung --------------------------
  // Deterministisch, offline, fail-soft. Zerlegt Domänen-Text in Sätze:
  // erst an Zeilenumbrüchen (Listen/Absätze), dann an Satz-Endzeichen
  // (. ! ? …). Whitespace wird pro Zeile normalisiert. Keine externen
  // Abhängigkeiten. Kein-String / leer / nur-Whitespace → [].
  function splitIntoSentences(text) {
    if (typeof text !== "string") return [];
    if (text.trim().length === 0) return [];
    var lines = text.split(/[\r\n]+/);
    var out = [];
    for (var li = 0; li < lines.length; li++) {
      var line = lines[li].replace(/\s+/g, " ").trim();
      if (line.length === 0) continue;
      // Split nach Satz-Endzeichen gefolgt von Leerraum (Lookbehind: Chrome 62+
      // / Node — im gesamten Repo verwendet). Kein Leerraum danach → ganze Zeile
      // bleibt ein Satz (fail-soft, nie leere Fragmente).
      var parts = line.split(/(?<=[.!?…])\s+/);
      for (var pi = 0; pi < parts.length; pi++) {
        var s = parts[pi].trim();
        if (s.length > 0) out.push(s);
      }
    }
    return out;
  }

  // Kürzt einen Quell-Satz für Anzeige/Debug (KEIN PII). Nur die `text`-Anzeige
  // wird gekürzt — der eingebettete Vektor nutzt den vollen Satz.
  function shortenSnippetText(s) {
    s = String(s).trim();
    if (s.length <= SNIPPET_TEXT_MAX) return s;
    return s.slice(0, SNIPPET_TEXT_MAX - 1).trim() + "…";
  }

  // Reine, deterministische Satz-Vorbereitung VOR jedem Embedding. Nimmt einen
  // String ODER ein String-Array (mehrere Domänen-Texte, in Reihenfolge) und
  // liefert bis zu opts.max (Default SPORE_SNIPPET_MAX) Sätze in
  // Satz-Reihenfolge. Als Test-Brücke (_prepareSnippetTexts) exportiert, damit
  // die Zerlegungs-/Deckel-Logik headless (ohne Modell) beweisbar ist.
  function prepareSnippetTexts(input, cap) {
    cap = (typeof cap === "number" && cap > 0) ? Math.floor(cap) : SPORE_SNIPPET_MAX;
    var sources = Array.isArray(input) ? input : [input];
    var sentences = [];
    for (var i = 0; i < sources.length && sentences.length < cap; i++) {
      var parts = splitIntoSentences(sources[i]);
      for (var j = 0; j < parts.length && sentences.length < cap; j++) {
        sentences.push(shortenSnippetText(parts[j]));
      }
    }
    return sentences;
  }

  // A10 „Schnipsel-Mittel": jeder Satz ein L2-normalisierter Passage-Vektor.
  // Rückgabe in Satz-Reihenfolge. Fail-soft: leer → Promise<[]>. Reine
  // Berechnung — schreibt KEINE Spore (Modul 02 nimmt das Ergebnis auf).
  async function embedSnippets(input, opts) {
    opts = (opts && typeof opts === "object") ? opts : {};
    var cap = (typeof opts.max === "number" && opts.max > 0)
      ? Math.floor(opts.max) : SPORE_SNIPPET_MAX;
    var texts = prepareSnippetTexts(input, cap);
    if (texts.length === 0) return [];
    var vecs = await embedPassageBatch(texts);
    var out = [];
    for (var i = 0; i < texts.length; i++) {
      out.push({ vec: vecs[i], text: texts[i] });
    }
    return out;
  }

  function embedQuery(text) {
    return embedSingle(text, EMBEDDING_QUERY_PREFIX, "embedQuery");
  }
  function embedPassage(text) {
    return embedSingle(text, EMBEDDING_PASSAGE_PREFIX, "embedPassage");
  }
  function embedQueryBatch(texts) {
    return embedBatch(texts, EMBEDDING_QUERY_PREFIX, "embedQueryBatch");
  }
  function embedPassageBatch(texts) {
    return embedBatch(texts, EMBEDDING_PASSAGE_PREFIX, "embedPassageBatch");
  }

  var SbkimEmbedding = {
    init: init,
    isReady: isReady,
    getModelSource: getModelSource,
    getModelRoot: getModelRoot,
    getModelFallback: getModelFallback,
    getModelInfo: getModelInfo,
    reload: reload,
    embedQuery: embedQuery,
    embedPassage: embedPassage,
    embedQueryBatch: embedQueryBatch,
    embedPassageBatch: embedPassageBatch,
    embedContentVector: embedContentVector,
    embedSnippets: embedSnippets,
    // Test-Brücke: Modell-Quellen-Erkennung (Body-Probe) headless prüfbar —
    // unterscheidet echtes JSON (selbst-gehostet) von der SPA-index.html-Falle.
    _detectModelSource: detectModelSource,
    _configuredModelRoot: configuredModelRoot,
    _modelRoot: function () { return modelRoot; },
    // Test-Brücke (A3): reine, deterministische Text-Assemblierung VOR dem
    // Embedding — beweist die Contextual-Chunking-Logik headless.
    _assembleContentTexts: function (samples, opts) {
      opts = (opts && typeof opts === "object") ? opts : {};
      var cap = (typeof opts.max === "number" && opts.max > 0)
        ? Math.floor(opts.max) : CONTENT_SAMPLE_MAX;
      return assembleContentTexts(
        Array.isArray(samples) ? samples : [], cap, opts.context);
    },
    // Test-Brücke (A10): reine Satz-Zerlegung + Deckel VOR dem Embedding —
    // beweist die Schnipsel-Vorbereitung headless (ohne Modell).
    _splitIntoSentences: splitIntoSentences,
    _prepareSnippetTexts: function (input, opts) {
      opts = (opts && typeof opts === "object") ? opts : {};
      var cap = (typeof opts.max === "number" && opts.max > 0)
        ? Math.floor(opts.max) : SPORE_SNIPPET_MAX;
      return prepareSnippetTexts(input, cap);
    },
    // Test-Brücke (A Last-Schoner): Worker-Zustand headless prüfbar.
    _workerState: function () {
      return {
        useWorker: USE_WORKER,
        hasWorker: worker !== null,
        ready: workerReady,
        failed: workerFailed,
        tried: workerTried,
        active: isWorkerActive(),
      };
    },
    _meta: {
      model: EMBEDDING_MODEL,
      dim: EMBEDDING_DIM,
      maxTokens: EMBEDDING_MAX_TOKENS,
      queryPrefix: EMBEDDING_QUERY_PREFIX,
      passagePrefix: EMBEDDING_PASSAGE_PREFIX,
      transformersCdn: TRANSFORMERS_CDN,
      localModelRoot: LOCAL_MODEL_ROOT,
      localModelProbe: LOCAL_MODEL_PROBE,
      modelRootSetting: MODEL_ROOT_SETTING,
      modelCacheName: MODEL_CACHE_NAME,
      contentSampleMax: CONTENT_SAMPLE_MAX,
      contentContextSep: CONTENT_CONTEXT_SEP,
      sporeSnippetMax: SPORE_SNIPPET_MAX,
      sporeSnippetGranularity: SPORE_SNIPPET_GRANULARITY,
      snippetTextMax: SNIPPET_TEXT_MAX,
      workerMode: true,
    },
  };

  global.SbkimEmbedding = SbkimEmbedding;

  // No self-check on script load — the model is not yet downloaded.
  // The first successful init() emits the console.info line.
})(typeof window !== "undefined" ? window : globalThis);
