// Refine dataProvider روی مخزن محلی (همان سند «fooladban.v1»)؛ منبع «products». بدون وابستگی به React/Refine تا تست‌پذیر بماند.
import type { LocalState, Product } from "./store.ts";

export interface LocalAccess {
  get: () => LocalState;
  commit: (fn: (s: LocalState) => LocalState) => void;
}
type Params = { resource: string; id?: string | number; variables?: unknown };

const guard = (resource: string) => {
  if (resource !== "products") throw new Error("unknown_resource:" + resource);
};
const idOf = (id: string | number | undefined) => {
  const raw = String(id ?? "");
  try { return decodeURIComponent(raw); } catch { return raw; }
};

export function createLocalProvider(acc: LocalAccess) {
  return {
    getApiUrl: () => "local://fooladban.v1",
    async getList(p: Params) {
      guard(p.resource);
      const data = acc.get().products;
      return { data: data as unknown as never[], total: data.length };
    },
    async getOne(p: Params) {
      guard(p.resource);
      const found = acc.get().products.find((x) => x.id === idOf(p.id));
      if (!found) throw new Error("not_found");
      return { data: found as unknown as never };
    },
    async create(p: Params) {
      guard(p.resource);
      const v = (p.variables ?? {}) as Partial<Product>;
      const prod: Product = { history: [], ...v, id: v.id ?? crypto.randomUUID(), name: v.name ?? "محصول جدید" } as Product;
      acc.commit((s) => ({ ...s, products: [prod, ...s.products] }));
      return { data: prod as unknown as never };
    },
    async update(p: Params) {
      guard(p.resource);
      const id = idOf(p.id);
      const cur = acc.get().products.find((x) => x.id === id);
      if (!cur) throw new Error("not_found");
      const next = { ...cur, ...(p.variables as Partial<Product>), id } as Product;
      acc.commit((s) => ({ ...s, products: s.products.map((x) => (x.id === id ? next : x)) }));
      return { data: next as unknown as never };
    },
    async deleteOne(p: Params) {
      guard(p.resource);
      const id = idOf(p.id);
      acc.commit((s) => ({ ...s, products: s.products.filter((x) => x.id !== id), deletedIds: [...new Set([...s.deletedIds, id])] }));
      return { data: { id } as unknown as never };
    },
  };
}
