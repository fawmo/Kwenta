import { registerSW } from 'virtual:pwa-register';

export interface PwaCallbacks {
  onOfflineReady: () => void;
  onNeedRefresh: (update: () => Promise<void>) => void;
}

export function initPwa(callbacks: PwaCallbacks): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const updateSW = registerSW({
    immediate: true,
    onOfflineReady() {
      callbacks.onOfflineReady();
    },
    onNeedRefresh() {
      callbacks.onNeedRefresh(() => updateSW(true));
    }
  });
}
