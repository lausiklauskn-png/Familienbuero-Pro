/**
 * Familienbüro Pro: die Wurzel der App als Pfad mit Schrägstrich am Ende. An
 * der Wurzel einer Adresse ist das '/', unter GitHub Pages '/Familienbuero-Pro/'.
 * Abgeleitet vom Ort dieses Programmteils (<Wurzel>/assets/…), nicht von der
 * Seite: die kann in einem Unterordner wie /zh-CN/ liegen.
 */
export function appRoot(href = location.href): string {
  try {
    const self = new URL(import.meta.url);
    const cut = self.pathname.lastIndexOf('/assets/');
    if (cut >= 0 && self.origin === new URL(href).origin) return self.pathname.slice(0, cut + 1);
  } catch {
    /* ohne brauchbare Adresse gilt die Wurzel */
  }
  return '/';
}

/**
 * Familienbüro Pro: läuft die App in einer Hülle (Windows über Tauri, Android
 * über Capacitor), liegt alles im Paket. Dort gibt es keinen Offline-Worker, und
 * es darf auch nicht auf einen gewartet werden.
 */
export function isNativeShell(scope: object = globalThis): boolean {
  const s = scope as { __TAURI_INTERNALS__?: unknown; Capacitor?: { isNativePlatform?: () => boolean } };
  return Boolean(s.__TAURI_INTERNALS__) || s.Capacitor?.isNativePlatform?.() === true;
}

/** In einer Hülle gibt es keinen Offline-Worker. Bis 0.1.16 meldete der Editor trotzdem einen an, wenn die Seite langsam lud: unseren
 *  Worker und seine Vorräte wegnehmen (dasselbe auf der Startseite in public/sw-register.js). */
export async function raeumeWorkerAuf(
  worker: Pick<ServiceWorkerContainer, 'getRegistrations'> | undefined = navigator.serviceWorker,
  vorrat: Pick<CacheStorage, 'keys' | 'delete'> | undefined = globalThis.caches,
): Promise<void> {
  try {
    for (const r of (await worker?.getRegistrations()) ?? [])
      if (/\/sw\.js(?:\?|$)/.test((r.active ?? r.waiting ?? r.installing)?.scriptURL ?? '')) await r.unregister();
    for (const name of (await vorrat?.keys()) ?? [])
      if (/^document-editor-(?:core|runtime)-/.test(name)) await vorrat!.delete(name);
  } catch {
    /* ohne diese Fähigkeit gibt es auch nichts aufzuräumen */
  }
}

/** The page chooses the response policy; a Service Worker itself is not isolated. */
export function appWorkerScriptURL(href = location.href, isolated = globalThis.crossOriginIsolated === true): string {
  const url = new URL(appRoot(href) + 'sw.js', href);
  if (isolated) url.searchParams.set('isolation', '1');
  return url.href;
}

interface WorkerControl {
  controller: { scriptURL: string } | null;
  addEventListener(type: 'controllerchange', listener: () => void): void;
  removeEventListener(type: 'controllerchange', listener: () => void): void;
}

/** An embedded page can require COEP while its ancestor prevents isolation. */
export async function resolveAppWorkerScriptURL(
  href = location.href,
  isolated = globalThis.crossOriginIsolated === true,
  embedded = window.parent !== window,
  request: typeof fetch = fetch,
  controllerURL = navigator.serviceWorker?.controller?.scriptURL,
): Promise<string> {
  if (isolated || !embedded) return appWorkerScriptURL(href, isolated);
  const plainURL = appWorkerScriptURL(href, false);
  const isolatedURL = appWorkerScriptURL(href, true);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const target = new URL(appRoot(href) + 'editor', href);
    const response = await request(target.href, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
    const sameOrigin = !response.url || new URL(response.url).origin === target.origin;
    return response.ok &&
      sameOrigin &&
      response.headers.get('cross-origin-opener-policy') === 'same-origin' &&
      response.headers.get('cross-origin-embedder-policy') === 'require-corp'
      ? isolatedURL
      : plainURL;
  } catch {
    return controllerURL === isolatedURL ? isolatedURL : plainURL;
  } finally {
    clearTimeout(timer);
  }
}

let workerScriptURL: Promise<string> | undefined;
export function getAppWorkerScriptURL(): Promise<string> {
  return (workerScriptURL ??= resolveAppWorkerScriptURL());
}

/** Let the first editor load be observed by our cache worker; unavailable storage stays usable. */
export async function waitForAppWorkerControl(
  worker: WorkerControl | undefined = navigator.serviceWorker,
  scriptURL?: string,
  timeoutMs = 15000,
): Promise<boolean> {
  if (!worker || isNativeShell()) return false;
  const wantedURL = scriptURL ?? (await getAppWorkerScriptURL());
  if (worker.controller?.scriptURL === wantedURL) return true;
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout>;
    const finish = (controlled: boolean): void => {
      clearTimeout(timer);
      worker.removeEventListener('controllerchange', changed);
      resolve(controlled);
    };
    const changed = (): void => {
      if (worker.controller?.scriptURL === wantedURL) finish(true);
    };
    worker.addEventListener('controllerchange', changed);
    timer = setTimeout(() => finish(false), timeoutMs);
    changed();
  });
}
