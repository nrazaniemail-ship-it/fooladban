import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import "../../../core/extractor.js";
import "../../../core/price-domain.js";
import { useQueryClient } from "@tanstack/react-query";
import { createClient, type Client } from "../lib/api.ts";
import { createLocalProvider } from "../lib/localProvider.ts";
import { createProviders } from "../lib/providers.ts";
import { loadLocal, saveLocal, type LocalState, type Product, type Settings } from "../lib/store.ts";
import { checkProduct, type PricingDeps } from "../lib/pricing.ts";
import { mergeServer, needsServerRefresh, refreshPayload, type RefreshResult, type ServerEvent, type ServerObservation, type ServerSource } from "../lib/server.ts";

type G = { FooladbanExtractor: { extract: PricingDeps["extract"] }; FooladbanDomain: { normalizePrice: PricingDeps["normalize"] } };
const g = () => globalThis as unknown as G;

export type Theme = "light" | "dark";
export type ThemePref = Theme | "auto";
export interface Workspace {
  state: LocalState;
  client: Client;
  providers: ReturnType<typeof createProviders>;
  localProvider: ReturnType<typeof createLocalProvider>;
  theme: Theme;
  themePref: ThemePref;
  setTheme: (t: ThemePref) => void;
  upsertProduct: (p: Product) => void;
  removeProduct: (id: string) => void;
  updateSettings: (s: Partial<Settings>) => void;
  restoreState: (s: LocalState) => void;
  refresh: (ids?: string[]) => Promise<{ ok: number; failed: number; serverError?: string }>;
  syncServer: () => Promise<{ ok: boolean; sources: ServerSource[]; error?: string }>;
  serverSources: ServerSource[];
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
  const [serverSources, setServerSources] = useState<ServerSource[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [themePref, setThemeState] = useState<ThemePref>(() => { const v = storage.getItem(THEME_KEY); return v === "dark" || v === "auto" ? v : "light"; });
  const [systemDark, setSystemDark] = useState<boolean>(() => typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const theme: Theme = themePref === "auto" ? (systemDark ? "dark" : "light") : themePref;
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setSystemDark(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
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

  const setTheme = useCallback((t: ThemePref) => { storage.setItem(THEME_KEY, t); setThemeState(t); }, [storage]);
  const upsertProduct = useCallback((p: Product) => commit((s) => ({ ...s, products: s.products.some((x) => x.id === p.id) ? s.products.map((x) => (x.id === p.id ? p : x)) : [p, ...s.products] })), [commit]);
  const removeProduct = useCallback((id: string) => commit((s) => ({ ...s, products: s.products.filter((x) => x.id !== id), deletedIds: [...new Set([...s.deletedIds, id])] })), [commit]);
  const updateSettings = useCallback((patch: Partial<Settings>) => commit((s) => ({ ...s, settings: { ...s.settings, ...patch } })), [commit]);

  const restoreState = useCallback((next: LocalState) => commit(() => next), [commit]);

  const syncServer = useCallback(async () => {
    try {
      const pub = <T,>(path: string) => client.request<T>(path, { token: null });
      const [sources, events] = await Promise.all([pub<ServerSource[]>("/public/sources"), pub<ServerEvent[]>("/public/events")]);
      const keys: string[] = Array.from(new Set(sources.map((x) => x.product_key).filter((k): k is string => !!k)));
      const obs = (await Promise.all(keys.map((k: string) => pub<ServerObservation[]>("/public/observations?product_key=" + encodeURIComponent(k)).catch(() => [] as ServerObservation[])))).flat();
      commit((st) => mergeServer(st, { sources, observations: obs, events }));
      setServerSources(sources);
      return { ok: true, sources };
    } catch (e) {
      return { ok: false, sources: [] as ServerSource[], error: (e as Error).message };
    }
  }, [client, commit]);

  const refresh = useCallback(async (ids?: string[]) => {
    setBusy(true);
    let ok = 0, failed = 0, serverError: string | undefined;
    try {
      const targets = stateRef.current.products.filter((p) => !p.disabled && (!ids || ids.includes(p.id)));
      // ۱) منابع وب: سرور صفحهٔ منبع را می‌خواند و در D1 ثبت می‌کند (بدون مشکل CORS مرورگر)
      const viaServer = targets.filter(needsServerRefresh);
      const direct: typeof targets = [];
      for (let i = 0; i < viaServer.length; i += 10) {
        const chunk = viaServer.slice(i, i + 10);
        try {
          const res = await client.request<{ results: RefreshResult[] }>("/public/refresh", { method: "POST", token: null, body: { sources: chunk.map((p) => refreshPayload(p, stateRef.current.settings.interval)) } });
          for (const p of chunk) {
            const r = res.results?.find((x) => x.id === p.id);
            if (r?.ok) ok++; else { failed++; serverError = r?.error ?? serverError; }
          }
        } catch (e) {
          serverError = (e as Error).message;
          direct.push(...chunk); // سرور در دسترس نیست: تلاش مستقیم از مرورگر
        }
      }
      // ۲) بورس کالا و بقیه: داده از D1 سرور خوانده می‌شود (جمع‌آوری با پل/تابع بورس انجام می‌شود)
      const synced = await syncServer();
      if (!synced.ok) serverError = serverError ?? synced.error;
      for (const p of targets.filter((x) => x.sourceKind === "ime")) { if (synced.ok && stateRef.current.products.find((x) => x.id === p.id)?.history.length) ok++; else failed++; }
      // ۳) پشتیبان: دریافت مستقیم برای محصولاتی که سرور برایشان در دسترس نبود
      const deps: PricingDeps = { fetchImpl: (...a) => fetch(...a), extract: (a) => g().FooladbanExtractor.extract(a), normalize: (a, fx) => g().FooladbanDomain.normalizePrice(a, fx) };
      for (const p of direct) {
        const r = await checkProduct(p, stateRef.current.settings, deps);
        if (r.product.error) failed++; else ok++;
        commit((st) => ({ ...st, products: st.products.map((x) => (x.id === p.id ? r.product : x)), events: r.event ? [r.event, ...st.events].slice(0, 300) : st.events }));
      }
    } finally { setBusy(false); }
    return { ok, failed, serverError };
  }, [client, commit, syncServer]);

  // همگام‌سازی خودکار با سرور: هنگام باز شدن برنامه و سپس به‌صورت دوره‌ای
  useEffect(() => {
    void syncServer();
    if (!state.settings.auto) return;
    const ms = Math.max(5, state.settings.interval) * 60_000;
    const t = setInterval(() => void syncServer(), ms);
    return () => clearInterval(t);
  }, [syncServer, state.settings.auto, state.settings.interval]);

  const value = useMemo<Workspace>(() => ({ state, client, providers, localProvider, theme, themePref, setTheme, upsertProduct, removeProduct, updateSettings, restoreState, refresh, syncServer, serverSources, busy, paletteOpen, setPaletteOpen }), [state, client, providers, localProvider, theme, themePref, setTheme, upsertProduct, removeProduct, updateSettings, restoreState, refresh, syncServer, serverSources, busy, paletteOpen]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
