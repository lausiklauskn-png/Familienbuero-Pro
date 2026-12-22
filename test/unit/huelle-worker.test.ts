// Familienbüro Pro: kein Offline-Worker in den Hüllen. Ausführlich im Browser: test/probe/huelle-worker-probe.mjs.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { raeumeWorkerAuf } from '../../lib/offline-worker-control';

const lies = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

function worker(adresse: string) {
  const horcher: Record<string, (e: unknown) => void> = {};
  const caches = {
    open: vi.fn(async () => ({ addAll: vi.fn(async () => undefined), add: vi.fn(async () => undefined) })),
    keys: vi.fn(async () => ['document-editor-core-1', 'document-editor-runtime-2', 'fremd-3']),
    delete: vi.fn(async () => true),
  };
  const self = {
    location: new URL(adresse),
    addEventListener: (n: string, f: (e: unknown) => void) => (horcher[n] = f),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn(), matchAll: vi.fn(async () => []) },
    registration: { unregister: vi.fn(async () => true) },
  };
  vm.runInNewContext(lies('public/sw.js'), {
    self,
    caches,
    URL,
    Response,
    Request,
    Headers,
    fetch: vi.fn(),
    console,
    setTimeout,
  });
  return { horcher, caches, self };
}

describe('Offline-Worker in den Hüllen', () => {
  for (const ort of ['https://tauri.localhost/sw.js', 'http://tauri.localhost/sw.js', 'https://localhost/sw.js'])
    it(`${ort}: legt nichts ab, fängt nichts ab, löst sich auf`, async () => {
      const w = worker(ort);
      const waitUntil = vi.fn();
      w.horcher.install({ waitUntil });
      expect(waitUntil).not.toHaveBeenCalled();
      expect(w.caches.open).not.toHaveBeenCalled();
      const respondWith = vi.fn();
      w.horcher.fetch({
        request: { url: new URL('/index.html', ort).href, method: 'GET', mode: 'navigate' },
        respondWith,
      });
      expect(respondWith).not.toHaveBeenCalled();
      w.horcher.activate({ waitUntil });
      await waitUntil.mock.calls[0][0];
      expect(w.caches.delete.mock.calls).toEqual([['document-editor-core-1'], ['document-editor-runtime-2']]);
      expect(w.self.registration.unregister).toHaveBeenCalled();
    });

  it('Gegenprobe: in der Web-App und beim Entwickeln arbeitet er wie bisher', () => {
    for (const ort of ['https://beispiel.example/Familienbuero-Pro/sw.js', 'http://localhost:5173/sw.js']) {
      const w = worker(ort);
      const waitUntil = vi.fn((p: Promise<unknown>) => void p.catch(() => undefined));
      w.horcher.install({ waitUntil });
      expect(waitUntil, ort).toHaveBeenCalled();
    }
  });

  it('räumt nur unseren Worker und unsere Vorräte auf', async () => {
    const eigen = { active: { scriptURL: 'https://tauri.localhost/sw.js' }, unregister: vi.fn(async () => true) };
    const kern = {
      active: { scriptURL: 'https://tauri.localhost/document_editor_service_worker.js' },
      unregister: vi.fn(async () => true),
    };
    const weg = vi.fn(async () => true);
    await raeumeWorkerAuf(
      { getRegistrations: async () => [eigen, kern] as unknown as ServiceWorkerRegistration[] },
      { keys: async () => ['document-editor-core-1', 'transformers-cache'], delete: weg },
    );
    expect(eigen.unregister).toHaveBeenCalled();
    expect(kern.unregister).not.toHaveBeenCalled();
    expect(weg.mock.calls).toEqual([['document-editor-core-1']]);
  });

  it('der Editor meldet ihn nur außerhalb der Hüllen an', () => {
    expect(lies('index.ts')).toMatch(
      /if \(isNativeShell\(\)\) void raeumeWorkerAuf\(\);\s*else if \('serviceWorker' in navigator\)/,
    );
  });
});
