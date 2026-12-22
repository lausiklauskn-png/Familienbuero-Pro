/* KI-Richter im Mycel-Fenster gesperrt (1.2.9, Datenschutz, 2026-12-22).
   Modul 04 aus Sage (vendor/sbkim/04_match.js) kann Antworten anderer Knoten von einer KI beurteilen lassen. Dafür gehen die Frage und die Titel der
   Treffer an den Anbieter. Seit 1.2.13 setzt Sage selbst eine Maske davor und sperrt ohne Maske oder ohne Namensliste. In dieser App bleibt er trotzdem
   ganz aus, auch mit einem früher eingetragenen Schlüssel oder Schalter: SAGE_KI_RICHTER_AUS sagt es der Quelle (sie nennt dann genau diesen einen
   Grund), der Riegel hier ist die zweite Sicherung, falls ein Modul 04 ohne Sperre geladen wird. Der Schlüssel selbst bleibt, wo er ist.
   Die gepinnten Module sind unverändert: gesperrt wird beim Ablegen an window.SbkimMatch, egal wer Modul 04 lädt (Knoten oder Suche nach Bedeutung).
   Deshalb steht dieses Skript VOR allen anderen. Der Vergleich nach Bedeutung (match, queryLocal …) läuft auf dem Gerät und bleibt.
   Der Knopf „🧠 KI-Richter“ ist in style.css ausgeblendet. Wieder erlauben: dieses Skript, die CSS-Zeile und die Probe zusammen herausnehmen. */
(function (W) {
  'use strict';
  W.SAGE_KI_RICHTER_AUS = true;
  const GRUND = 'Der KI-Richter ist in Workflow PDF ausgeschaltet.';
  const aus = () => Promise.resolve({ available: false, reason: GRUND, provider: null, model: null, region: null, judgedAt: null, verdicts: null, fallbackCandidates: null, tokensUsed: null, attestation: null });
  function sperren(m) {
    if (!m || typeof m !== 'object' || m.__richterAus) return m;
    const lokal = m.queryLocal;
    m.hybridMatch = aus; m.explainMatchLLM = aus;
    // Der Antwortweg für andere Knoten (Modul 15) nimmt diese Funktion: dieselbe Rangfolge, ohne Richter
    m.queryLocalJudged = async (text, k, opt) => {
      const o = { hybrid: !!(opt && opt.hybrid === true) }; if (opt && opt.corpus !== undefined) o.corpus = opt.corpus;
      return { judged: false, candidates: typeof lokal === 'function' ? await lokal(text, k, o) : [], judgment: null };
    };
    Object.defineProperty(m, '__richterAus', { value: true });
    return m;
  }
  let da = sperren(W.SbkimMatch);
  Object.defineProperty(W, 'SbkimMatch', { configurable: true, enumerable: true, get: () => da, set: v => { da = sperren(v); } });
})(window);
