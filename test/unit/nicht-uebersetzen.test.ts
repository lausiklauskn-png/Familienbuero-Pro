// @vitest-environment jsdom
// Familienbüro Pro: der Editor-Rahmen ist für die Übersetzung des Browsers gesperrt und trägt die Sprache der App
// (Klaus 02.12.2026: im Kontextmenü stand „Ändern“ statt „Kopieren“). Dazu: Fehler der Vorlage kommen deutsch an die Karte.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sperreUebersetzung } from '../../lib/onlyoffice/guards/nicht-uebersetzen';
import { aufDeutsch } from '../../lib/copilot/dokument';

describe('Keine Übersetzung durch den Browser', () => {
  it('der Rahmen bekommt Sprache, translate="no" und genau eine notranslate-Marke', () => {
    const doc = document.implementation.createHTMLDocument('Rahmen');
    expect(doc.documentElement.getAttribute('translate')).toBeNull();
    sperreUebersetzung(doc, 'de');
    sperreUebersetzung(doc, 'de');
    expect(doc.documentElement.getAttribute('lang')).toBe('de');
    expect(doc.documentElement.getAttribute('translate')).toBe('no');
    expect(doc.documentElement.classList.contains('notranslate')).toBe(true);
    expect(doc.head.querySelectorAll('meta[name="google"][content="notranslate"]')).toHaveLength(1);
  });

  it('die Editorseite selbst ist gesperrt, und der Rahmen wird beim Einrichten gesperrt', () => {
    const editor = readFileSync(resolve(__dirname, '../../editor.html'), 'utf8');
    expect(editor).toMatch(/<html[^>]*translate="no"/);
    expect(editor).toContain('<meta name="google" content="notranslate" />');
    const guards = readFileSync(resolve(__dirname, '../../lib/onlyoffice/iframe-guards.ts'), 'utf8');
    expect(guards).toMatch(/sperreUebersetzung\(doc,/);
  });
});

describe('Fehler der Vorlage kommen deutsch an die Karte', () => {
  it('„could not be verified“ wird ein deutscher Satz', () => {
    const m = aufDeutsch(
      new Error('The change could not be verified. Check the document and use Undo if needed.'),
    ).message;
    expect(m).toMatch(/nicht sicher einfügen/);
    expect(m).not.toMatch(/verified/);
  });
  it('ein schon deutscher Satz bleibt, wie er ist', () => {
    expect(aufDeutsch(new Error('Es ist nichts markiert.')).message).toBe('Es ist nichts markiert.');
  });
});
