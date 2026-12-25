// Geladene KI-Modelle (Suche nach Bedeutung, Whisper, örtliches Modell) überstehen ein Update der App: der neue Worker räumt nur
// Vorräte des Familienbüros weg (Wunsch HS5, 25.12.2026). Läuft gegen den ausgelieferten Worker public/sw.js.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const QUELLE = readFileSync(resolve('public/sw.js'), 'utf8');
const MODELLE = ['transformers-cache', 'local-ai-wllama-models-v1'];
const ALT = ['document-editor-core-1', 'document-editor-runtime-alt'];

async function aktivieren(quelle: string): Promise<string[]> {
  const horcher = new Map<string, (e: unknown) => void>();
  const da = new Set([...MODELLE, ...ALT]);
  const vorrat = {
    match: async () => undefined,
    put: async () => {},
    keys: async () => [],
    delete: async () => true,
  };
  runInNewContext(quelle, {
    URL,
    Date,
    Promise,
    Response,
    self: {
      location: new URL('https://editor.example/sw.js'),
      addEventListener: (art: string, fn: (e: unknown) => void) => horcher.set(art, fn),
      clients: { claim: async () => {}, matchAll: async () => [] },
      registration: { unregister: async () => true },
    },
    caches: {
      keys: async () => [...da],
      open: async () => vorrat,
      has: async (n: string) => da.has(n),
      match: async () => undefined,
      delete: async (n: string) => da.delete(n),
    },
    fetch: async () => new Response(''),
  });
  let fertig: Promise<unknown> = Promise.resolve();
  horcher.get('activate')!({ waitUntil: (p: Promise<unknown>) => (fertig = p) });
  await fertig;
  return [...da];
}

describe('KI-Modelle nach einem Update', () => {
  it('bleiben da, alte Vorräte der App gehen', async () => {
    expect(await aktivieren(QUELLE)).toEqual(MODELLE);
  });
  it('Gegenprobe: räumte der Worker alles weg, fiele es auf', async () => {
    const kaputt = QUELLE.replace(
      'if (isOwnedAppCache(cacheName) && cacheName !== CORE_CACHE',
      'if (cacheName !== CORE_CACHE',
    );
    expect(kaputt).not.toBe(QUELLE);
    expect(await aktivieren(kaputt)).toEqual([]);
  });
});
