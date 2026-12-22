/**
 * The installed app: registering the service worker, installing, and updating.
 *
 * Every player in a room must run the same build, and the service worker keeps serving the
 * stored one until told otherwise. So a new build is applied only when it's safe (from the
 * menu, before joining a room, or after a room turned us away for our version), never during a
 * match: nothing here reloads the page by itself.
 */

/** How long to look for a new build before joining a room anyway. */
const CHECK_MS = 3000;
/** How long a new build found then may take to download. */
const INSTALL_MS = 20_000;
/** How long the browser may take to switch builds: before joining a room, and after a press. */
const SWITCH_MS = 5000;
const SWITCH_ASKED_MS = 60_000;

const supported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
let registered: Promise<ServiceWorkerRegistration | null> = Promise.resolve(null);
let reg: ServiceWorkerRegistration | null = null;
let installPrompt: InstallPrompt | null = null;
/** Another tab switched to a newer build after this page loaded: only a reload is missing. */
let stale = false;
/** Switching now: for a moment the new build is neither waiting nor in charge. */
let switching = false;

interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

/** Call once at start-up. The dev server has no service worker. */
export function registerApp(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e as InstallPrompt;
    changed();
  });
  addEventListener('appinstalled', () => {
    installPrompt = null;
    changed();
  });
  addEventListener('online', changed);
  addEventListener('offline', changed);
  if (!supported || !import.meta.env.PROD) return;
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      stale = true;
      changed();
    });
  }
  registered = navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`)
    .then((r) => {
      reg = r;
      r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', changed));
      changed();
      return r;
    })
    .catch(() => null);
}

export function onAppChange(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

const timeout = <T>(ms: number, value: T) => new Promise<T>((r) => setTimeout(r, ms, value));

/** Resolves true when `worker` has finished downloading (false if it failed). */
function installed(worker: ServiceWorker): Promise<boolean> {
  return new Promise((resolve) => {
    const look = () => {
      if (worker.state === 'installed') resolve(true);
      else if (worker.state !== 'installing') resolve(false);
    };
    worker.addEventListener('statechange', look);
    look();
  });
}

/** A newer build is stored and ready to apply. */
export function updateReady(): boolean {
  // Without a controller this is the first visit: that worker is this very build.
  return stale || switching || (!!reg?.waiting && !!navigator.serviceWorker.controller);
}

/** Looks for a newer build; true once one is ready to apply. */
export async function checkForUpdate(): Promise<boolean> {
  if (!supported || !navigator.onLine) return updateReady();
  const r = await Promise.race([registered, timeout(CHECK_MS, null)]);
  if (!r || !navigator.serviceWorker.controller) return false;
  if (updateReady()) return true;
  await Promise.race([r.update().catch(() => null), timeout(CHECK_MS, null)]);
  if (r.installing) await Promise.race([installed(r.installing), timeout(INSTALL_MS, false)]);
  return updateReady();
}

/**
 * Switches to the waiting build and reloads. False (no reload) when the switch didn't happen.
 * Pass `wanted` when the player pressed a button: a busy device then gets a minute, and the page
 * reloads only if they still want it (they may have started a match meanwhile).
 */
export async function applyUpdate(url?: string, wanted?: () => boolean): Promise<boolean> {
  const waiting = reg?.waiting;
  if (!waiting) {
    if (stale) reloadTo(url);
    return stale;
  }
  const took = new Promise<boolean>((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r(true), { once: true }));
  switching = true;
  waiting.postMessage({ type: 'SKIP_WAITING' });
  const done = await Promise.race([took, timeout(wanted ? SWITCH_ASKED_MS : SWITCH_MS, false)]);
  switching = false;
  changed();
  if (!done) return false;
  if (wanted && !wanted()) return false;
  reloadTo(url);
  return true;
}

function reloadTo(url?: string): void {
  if (url && url !== location.href) location.assign(url);
  else location.reload();
}

/**
 * After a room turned us away for our version: get the newest build and come back to `url`.
 * False when we already have the newest (then it's the other player who must update).
 */
export async function updateAndRejoin(url: string, wanted: () => boolean): Promise<boolean> {
  // No service worker in charge: a plain reload fetches the newest page.
  if (!supported || !navigator.serviceWorker.controller) {
    reloadTo(url);
    return true;
  }
  return (await checkForUpdate()) && (await applyUpdate(url, wanted));
}

export function canInstall(): boolean {
  return installPrompt !== null;
}

export async function install(): Promise<void> {
  const p = installPrompt;
  installPrompt = null; // a prompt works once
  changed();
  await p?.prompt();
}

/** iPhone and iPad have no install prompt: they need the Share menu. */
export function needsIosHint(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const alreadyInstalled = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return ios && !alreadyInstalled;
}
