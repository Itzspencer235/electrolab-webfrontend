'use client';
import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect,
  useMemo, useRef, useState, type ReactNode,
} from 'react';
import { getActiveSales, getCategories, getProducts, type ActiveSale } from '@/lib/api';
import { useLang } from '@/context/LangContext';

// Shop catalogue (products, active sales, categories) — stale-while-revalidate,
// same idea as the app's ProductProvider: what was saved last visit shows
// instantly, fresh data is fetched in the background and quietly replaces it.
// A failed fetch (offline, server asleep) keeps the saved data on screen.

const MIN_GAP     = 30_000;          // pages may ask often; skip if refreshed this recently
const STALE_AFTER = 5 * 60_000;      // tab back in view after this long → refresh
const MAX_DETAILS = 40;              // saved product pages (oldest dropped)
const P = 'el_cat_';                 // localStorage key prefix

interface CatalogCtx {
  products:   any[];
  sales:      ActiveSale[];
  categories: string[];
  hasData:    boolean;
  fetching:   boolean;
  /** Last refresh failed — showing saved data (or nothing, if none yet). */
  offline:    boolean;
  /** First visit: nothing saved yet and still trying. */
  showSkeleton: boolean;
  /** Nothing saved and the network failed: show "offline, retry". */
  showOffline:  boolean;
  refresh: (force?: boolean) => Promise<void>;
  /** List entry for a product — enough to open its page instantly. */
  byId: (id: string) => any | undefined;
  /** Full product saved from an earlier visit of its page. */
  cachedDetail: (id: string, lang: string) => any | undefined;
  saveDetail:   (id: string, lang: string, product: any) => void;
}

const Ctx = createContext<CatalogCtx>({} as CatalogCtx);

// ── localStorage helpers (private mode / full storage must never break the shop)
function load<T>(key: string): T | undefined {
  try { const raw = localStorage.getItem(P + key); return raw ? JSON.parse(raw) as T : undefined; }
  catch { return undefined; }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(P + key, JSON.stringify(value)); }
  catch {
    // Probably full: drop saved product pages and try once more
    try {
      Object.keys(localStorage).filter(k => k.startsWith(P + 'p_')).forEach(k => localStorage.removeItem(k));
      localStorage.setItem(P + key, JSON.stringify(value));
    } catch {}
  }
}
const stillRunning = (sales: ActiveSale[] = []) =>
  sales.filter(s => !s.endsAt || new Date(s.endsAt).getTime() > Date.now());

// Read storage before the first paint in the browser (no skeleton flash)
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function CatalogProvider({ children }: { children: ReactNode }) {
  const { lang } = useLang();
  const [products,   setProducts]   = useState<any[]>([]);
  const [sales,      setSales]      = useState<ActiveSale[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [hasData,    setHasData]    = useState(false);
  const [fetching,   setFetching]   = useState(false);
  const [failed,     setFailed]     = useState(false);
  const [loaded,     setLoaded]     = useState(false); // storage read done

  const langRef   = useRef(lang);
  const lastFetch = useRef(0);
  const inflight  = useRef<{ lang: string; p: Promise<void> } | null>(null);
  langRef.current = lang;

  const fetchNow = useCallback(async (l: string) => {
    setFetching(true);
    const [p, s, c] = await Promise.all([
      getProducts(l).catch(() => null),
      getActiveSales(l).catch(() => null),
      getCategories().catch(() => null),
    ]);
    setFetching(false);
    if (l !== langRef.current) return; // a newer language took over
    if (Array.isArray(p)) {
      setProducts(p); setHasData(true); setFailed(false);
      lastFetch.current = Date.now();
      save(`products_${l}`, p);
    } else {
      setFailed(true);
    }
    if (Array.isArray(s)) { setSales(s); save(`sales_${l}`, s); }
    if (Array.isArray(c)) { setCategories(c); save('categories', c); }
  }, []);

  const refresh = useCallback((force = false): Promise<void> => {
    const l = langRef.current;
    const running = inflight.current;
    if (running) return running.lang === l ? running.p : running.p.then(() => refresh(true));
    if (!force && Date.now() - lastFetch.current < MIN_GAP) return Promise.resolve();
    const p = fetchNow(l).finally(() => { inflight.current = null; });
    inflight.current = { lang: l, p };
    return p;
  }, [fetchNow]);

  // Language (and first load): saved copy now, then fresh in the background.
  // With nothing saved for this language, keep the current list meanwhile.
  useBrowserLayoutEffect(() => {
    const p = load<any[]>(`products_${lang}`);
    if (Array.isArray(p)) {
      setProducts(p);
      setSales(stillRunning(load<ActiveSale[]>(`sales_${lang}`)));
      setHasData(true);
    }
    const c = load<string[]>('categories');
    if (Array.isArray(c)) setCategories(c);
    setLoaded(true);
    refresh(true);
  }, [lang, refresh]);

  // Back online, or the tab comes back after a while → refresh quietly
  useEffect(() => {
    const onOnline  = () => refresh(true);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetch.current > STALE_AFTER) refresh();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  const byId = useCallback((id: string) => products.find(p => p?._id === id), [products]);

  const cachedDetail = useCallback((id: string, l: string) => load<any>(`p_${id}_${l}`), []);

  const saveDetail = useCallback((id: string, l: string, product: any) => {
    save(`p_${id}_${l}`, product);
    // Keep only the most recently viewed product pages
    const order = (load<string[]>('p_order') || []).filter(k => k !== `${id}_${l}`);
    order.push(`${id}_${l}`);
    while (order.length > MAX_DETAILS) {
      try { localStorage.removeItem(`${P}p_${order.shift()}`); } catch {}
    }
    save('p_order', order);
  }, []);

  const value = useMemo<CatalogCtx>(() => ({
    products, sales, categories, hasData, fetching, offline: failed,
    showSkeleton: !hasData && (!failed || !loaded),
    showOffline:  loaded && !hasData && failed && !fetching,
    refresh, byId, cachedDetail, saveDetail,
  }), [products, sales, categories, hasData, fetching, failed, loaded, refresh, byId, cachedDetail, saveDetail]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCatalog = () => useContext(Ctx);
