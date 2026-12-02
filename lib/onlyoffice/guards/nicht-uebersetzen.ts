/**
 * 19. Familienbüro Pro: der Editor-Rahmen trägt die Sprache der App und ist für die Übersetzung des Browsers gesperrt
 * (Klaus 02.12.2026, Bild vom Tablet: im Kontextmenü stand „Ändern“ statt „Kopieren“ und „Seitenumbruch oben“ statt
 * „Seitenumbruch oberhalb“ – beide Wörter stehen in keiner Datei der App). Die Seite im Rahmen nennt von sich aus keine
 * Sprache; Chrome/Android hielt die schon deutsche Oberfläche für fremd und „übersetzte“ sie. Die App übersetzt sich selbst.
 */
export function sperreUebersetzung(doc: Document, lang: string): void {
  const html = doc.documentElement;
  if (!html) return;
  if (lang && html.getAttribute('lang') !== lang) html.setAttribute('lang', lang);
  if (html.getAttribute('translate') !== 'no') html.setAttribute('translate', 'no');
  html.classList.add('notranslate');
  const kopf = doc.head;
  if (kopf && !kopf.querySelector('meta[name="google"][content="notranslate"]')) {
    const m = doc.createElement('meta');
    m.name = 'google';
    m.content = 'notranslate';
    kopf.appendChild(m);
  }
}
