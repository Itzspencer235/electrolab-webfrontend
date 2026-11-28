'use client';
import { useEffect } from 'react';

/** Registers public/sw.js (offline support) in production builds.
 *  Set NEXT_PUBLIC_DISABLE_SW=1 to switch it off: visitors' existing
 *  service workers are then removed on their next visit. */
export default function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NEXT_PUBLIC_DISABLE_SW === '1') {
      navigator.serviceWorker.getRegistrations()
        .then(rs => rs.forEach(r => r.unregister())).catch(() => {});
      return;
    }
    if (process.env.NODE_ENV !== 'production') return;
    const register = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);
  return null;
}
