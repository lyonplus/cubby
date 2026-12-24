export const SW_URL = './sw.js';

export function isStandalone() {
  return (
    globalThis.matchMedia?.('(display-mode: standalone)')?.matches ||
    globalThis.navigator?.standalone === true
  );
}

export function setOnlineStatus(el, online = globalThis.navigator?.onLine !== false) {
  if (!el) return online;
  el.dataset.state = online ? 'online' : 'offline';
  el.textContent = online ? 'Online' : 'Offline';
  el.setAttribute('aria-label', online ? 'Online' : 'Offline');
  return online;
}

export function bindOnlineStatus(el) {
  const update = () => setOnlineStatus(el);
  update();
  globalThis.addEventListener('online', update);
  globalThis.addEventListener('offline', update);
  return () => {
    globalThis.removeEventListener('online', update);
    globalThis.removeEventListener('offline', update);
  };
}

export function showUpdateBanner(banner, onReload) {
  if (!banner) return;
  banner.hidden = false;
  const button = banner.querySelector('[data-action="reload-update"]');
  if (button && onReload) {
    button.onclick = onReload;
  }
}

export async function registerServiceWorker({
  banner,
  onNeedRefresh,
} = {}) {
  if (!('serviceWorker' in navigator)) return null;

  const registration = await navigator.serviceWorker.register(SW_URL, { scope: './' });

  const promptUpdate = (worker) => {
    showUpdateBanner(banner, () => {
      worker?.postMessage({ type: 'SKIP_WAITING' });
    });
    onNeedRefresh?.(worker);
  };

  if (registration.waiting && navigator.serviceWorker.controller) {
    promptUpdate(registration.waiting);
  }

  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        promptUpdate(worker);
      }
    });
  });

  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    globalThis.location.reload();
  });

  return registration;
}
