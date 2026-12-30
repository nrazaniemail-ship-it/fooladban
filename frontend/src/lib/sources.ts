// تعریف منبع قیمت جدید (فهرست منابع کاربر). خالص و تست‌پذیر.
import type { CustomSource } from "./store.ts";
import type { CatalogSource } from "./catalog.ts";

export interface SourceForm { name?: string; url?: string; market?: string; type?: string }
export type SourceResult = { ok: true; source: CustomSource } | { ok: false; error: string };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function buildSource(v: SourceForm, takenIds: string[]): SourceResult {
  const name = (v.name ?? "").trim();
  if (name.length < 2) return { ok: false, error: "نام منبع لازم است" };
  if (name.length > 80) return { ok: false, error: "نام منبع بیش از حد طولانی است" };
  let u: URL;
  try { u = new URL((v.url ?? "").trim()); } catch { return { ok: false, error: "نشانی منبع معتبر نیست" }; }
  if (u.protocol !== "https:") return { ok: false, error: "نشانی منبع باید با https شروع شود" };
  if (!u.hostname.includes(".")) return { ok: false, error: "نشانی منبع معتبر نیست" };
  const host = u.hostname.replace(/^www\./, "");
  const base = "custom-" + (slug(host) || "source");
  let id = base, n = 2;
  while (takenIds.includes(id)) id = `${base}-${n++}`;
  return { ok: true, source: { id, name, market: (v.market ?? "iran").trim() || "iran", url: u.toString(), type: (v.type ?? "").trim() || "منبع تعریف‌شده توسط کاربر", enabled: true, custom: true } };
}

export type AnySource = CatalogSource | CustomSource;
export function allSources(defaults: CatalogSource[], custom: CustomSource[] | undefined): AnySource[] {
  return [...defaults, ...(custom ?? [])];
}
