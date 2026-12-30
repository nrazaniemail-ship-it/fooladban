import { useCreate, useDelete, useUpdate } from "@refinedev/core";
import type { Product } from "../lib/store.ts";

/** عملیات محصول از مسیر Refine (منبع «products» با dataProvider محلی). */
export function useProductActions() {
  const c = useCreate();
  const u = useUpdate();
  const d = useDelete();
  const base = { resource: "products", dataProviderName: "local" } as const;
  return {
    create: (values: Product) => c.mutate({ ...base, values }),
    patch: (id: string, values: Partial<Product>) => u.mutate({ ...base, id, values }),
    remove: (id: string) => d.mutate({ ...base, id }),
  };
}
