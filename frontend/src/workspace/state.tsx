import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import "../../../core/extractor.js";
import "../../../core/price-domain.js";
import { useQueryClient } from "@tanstack/react-query";
import { createClient, type Client } from "../lib/api.ts";
import { createLocalProvider } from "../lib/localProvider.ts";
import { createProviders } from "../lib/providers.ts";
import { loadLocal, saveLocal, type LocalState, type Product, type Settings } from "../lib/store.ts";
import { checkProduct, type PricingDeps } from "../lib/pricing.ts";

type G = { FooladbanExtractor: { extract: PricingDeps["extract"] }; FooladbanDomain: { normalizePrice: PricingDeps["normalize"] } };
const g = () => globalThis as unknown as G;

export type Theme = "light" | "dark";
export interface Workspace {
  state: LocalState;
  client: Client;
  providers: ReturnType<typeof createProviders>;
  localProvider: ReturnType<typeof createLocalProvider>;
  theme: Theme;
  setTheme: (t: Theme) => void;
  upsertProduct: (p: Product) => void;
  removeProduct: (id: string) => void;
  updateSettings: (s: Partial<Settings>) => void;
  refresh: (ids?: string[]) => Promise<{ ok: number; failed: number }>;
  busy: boolean;
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;
}
const Ctx = createContext<Workspace | null>(null);
export const useWorkspace = (): Workspace => {
  const v = useContext(Ctx);
  if (!v) throw new Error("WorkspaceProvider missing");
  return v;
};

const THEME_KEY = "fooladkar.web.theme";
const safeStorage = (): Storage => {
  try { return window.localStorage; } catch { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage; }
};

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const storage = useMemo(safeStorage, []);
  const client = useMemo(() => createClient({ storage }), [storage]);
  const providers = useMemo(() => createProviders(client), [client]);
  const queryClient = useQueryClient();
  const [state, setState] = useState<LocalState>(() => loadLocal(storage));
  const [busy, setBusy] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [theme, setThemeState] = useState<Theme>(() => (storage.getItem(THEME_KEY) === "dark" ? "dark" : "light"));
  const stateRef = useRef(state);
  stateRef.current = state;

  const commit = useCallback((fn: (s: LocalState) => LocalState) => {
    const next = fn(stateRef.current);
    stateRef.current = next;
    saveLocal(storage, next);
    setState(next);
    // هر تغییر مخزن محلی، کش TanStack Query منبع‌های محلی Refine را تازه می‌کند.
    void queryClient.invalidateQueries({ predicate: (q) => q.queryKey.includes("local") });
  }, [storage, queryClient]);
  const localProvider = useMemo(() => createLocalProvider({ get: () => stateRef.current, commit }), [commit]);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  // همگام با نسخهٔ کلاسیک در تب دیگر
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === "fooladban.v1") setState(loadLocal(storage)); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [storage]);

  const setTheme = useCallback((t: Theme) => { storage.setItem(THEME_KEY, t); setThemeState(t); }, [storage]);
  const upsertProduct = useCallback((p: Product) => commit((s) => ({ ...s, products: s.products.some((x) => x.id === p.id) ? s.products.map((x) => (x.id === p.id ? p : x)) : [p, ...s.products] })), [commit]);
  const removeProduct = useCallback((id: string) => commit((s) => ({ ...s, products: s.products.filter((x) => x.id !== id), deletedIds: [...new Set([...s.deletedIds, id])] })), [commit]);
  const updateSettings = useCallback((patch: Partial<Settings>) => commit((s) => ({ ...s, settings: { ...s.settings, ...patch } })), [commit]);

  const refresh = useCallback(async (ids?: string[]) => {
    setBusy(true);
    let ok = 0, failed = 0;
    try {
      const deps: PricingDeps = { fetchImpl: (...a) => fetch(...a), extract: (a) => g().FooladbanExtractor.extract(a), normalize: (a, fx) => g().FooladbanDomain.normalizePrice(a, fx) };
      const targets = stateRef.current.products.filter((p) => !p.disabled && (!ids || ids.includes(p.id)));
      for (const p of targets) {
        const r = await checkProduct(p, stateRef.current.settings, deps);
        if (r.product.error) failed++; else ok++;
        commit((s) => ({ ...s, products: s.products.map((x) => (x.id === p.id ? r.product : x)), events: r.event ? [r.event, ...s.events].slice(0, 300) : s.events }));
      }
    } finally { setBusy(false); }
    return { ok, failed };
  }, [commit]);

  const value = useMemo<Workspace>(() => ({ state, client, providers, localProvider, theme, setTheme, upsertProduct, removeProduct, updateSettings, refresh, busy, paletteOpen, setPaletteOpen }), [state, client, providers, localProvider, theme, setTheme, upsertProduct, removeProduct, updateSettings, refresh, busy, paletteOpen]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
