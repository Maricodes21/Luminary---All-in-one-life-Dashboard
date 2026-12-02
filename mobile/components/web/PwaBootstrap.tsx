import { useEffect } from 'react';
import { Platform } from 'react-native';

export function PwaBootstrap() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    ensureWebInstallMetadata();
    if (__DEV__ || !('serviceWorker' in navigator)) return;

    const registerServiceWorker = () => {
      const basePath = process.env.EXPO_BASE_URL ?? '';
      void navigator.serviceWorker
        .register(`${basePath}/service-worker.js`, { updateViaCache: 'none' })
        .catch((error) => console.warn('Luminary could not register its web app cache.', error));
    };
    if (document.readyState === 'complete') registerServiceWorker();
    else window.addEventListener('load', registerServiceWorker, { once: true });

    return () => window.removeEventListener('load', registerServiceWorker);
  }, []);

  return null;
}

function ensureWebInstallMetadata() {
  if (!document.querySelector('link[rel="manifest"]')) {
    const manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = `${process.env.EXPO_BASE_URL ?? ''}/manifest.webmanifest`;
    document.head.appendChild(manifest);
  }

  const metadata = [
    ['theme-color', '#0c0e10'],
    ['apple-mobile-web-app-capable', 'yes'],
    ['apple-mobile-web-app-status-bar-style', 'black-translucent'],
    ['apple-mobile-web-app-title', 'Luminary'],
  ];
  for (const [name, content] of metadata) {
    if (document.querySelector(`meta[name="${name}"]`)) continue;
    const meta = document.createElement('meta');
    meta.name = name;
    meta.content = content;
    document.head.appendChild(meta);
  }
}
