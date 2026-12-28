/**
 * Familienbüro Pro: Impressum, Datenschutz, Haftung und Lizenz stehen nur in den Einstellungen (Klaus 23.12.2026), keine Fußzeile dafür.
 * Von der Startseite sind es zwei Tipps: Zahnrad, dann die Zeile. Impressum, Datenschutz und Haftung sind eine Seite im PDF-Teil.
 */
import { abschnitt } from './einstellungen-liste';

type Wahl = (de: string, en: string) => string;

export function rechtHtml(L: Wahl): string {
  const a = (href: string, text: string): string => `<a href="${href}">${text}</a>`;
  return `<div class="es"><a class="es-tipp es-verweis" data-recht="impressum" href="./workflow-pdf/impressum.html"><span class="es-titel">${L(
    'Impressum, Datenschutz, Haftung',
    'Imprint, privacy, liability',
  )}</span><span class="es-pfeil" aria-hidden="true">›</span></a></div>${abschnitt(
    'lizenz',
    L('Lizenz', 'License'),
    { text: 'AGPL-3.0', art: 'neutral' },
    '',
    `<p class="recht-text">${L(
      `Freie Software unter AGPL-3.0. Aufgebaut auf den ONLYOFFICE-Editoren und dem Projekt ${a('https://github.com/ranuts/document', 'ranuts/document')}; Lizenz und Herkunft: ${a('./LICENSE', 'LICENSE')}, ${a('./NOTICE', 'NOTICE')}. Quelltext: ${a('https://github.com/lausiklauskn-png/Familienbuero-Pro', 'github.com/lausiklauskn-png/Familienbuero-Pro')}. ONLYOFFICE ist eine Marke von Ascensio System SIA; dies ist kein offizielles ONLYOFFICE-Produkt. Word, Excel und PowerPoint sind Marken von Microsoft und bezeichnen hier nur die Dateiformate.`,
      `Free software under AGPL-3.0. Built on the ONLYOFFICE editors and the project ${a('https://github.com/ranuts/document', 'ranuts/document')}; license and origin: ${a('./LICENSE', 'LICENSE')}, ${a('./NOTICE', 'NOTICE')}. Source code: ${a('https://github.com/lausiklauskn-png/Familienbuero-Pro', 'github.com/lausiklauskn-png/Familienbuero-Pro')}. ONLYOFFICE is a trademark of Ascensio System SIA; this is not an official ONLYOFFICE product. Word, Excel and PowerPoint are trademarks of Microsoft and only name the file formats here.`,
    )}</p>`,
  )}`;
}
