// Refine providers (auth, data, access control) over the Fooladkar API.
import { ApiError, can as canPerm } from './api.ts';
import type { Client, Session, User } from './api.ts';

export interface ListParams {
  resource: string;
  pagination?: { currentPage?: number; current?: number; pageSize?: number };
  sorters?: { field: string; order: 'asc' | 'desc' }[];
  filters?: { field: string; operator?: string; value?: unknown }[];
}
export interface ListResult<T> {
  data: T[];
  total: number;
}
const PATHS: Record<string, string> = { users: '/users', audit: '/audit', sources: '/sources' };
const pathOf = (resource: string) => {
  const p = PATHS[resource];
  if (!p) throw new Error('unknown_resource:' + resource);
  return p;
};

export function createProviders(client: Client) {
  const authProvider = {
    async login(p: { username?: string; password?: string; apiUrl?: string }) {
      try {
        if (p.apiUrl) client.setBaseUrl(p.apiUrl);
        const s = await client.request<Session>('/auth/login', { method: 'POST', body: { username: p.username, password: p.password }, token: null });
        client.setSession(s);
        return { success: true, redirectTo: '/' };
      } catch (e) {
        const err = e instanceof Error ? e : new Error('login_failed');
        return { success: false, error: { name: 'LoginError', message: err.message } };
      }
    },
    async logout() {
      try {
        if (client.getSession()) await client.request('/auth/logout', { method: 'POST' });
      } catch {
        /* the local session is cleared regardless */
      }
      client.clearSession();
      return { success: true, redirectTo: '/login' };
    },
    async check() {
      const s = client.getSession();
      if (!s) return { authenticated: false, redirectTo: '/login', logout: true };
      try {
        const r = await client.request<{ user: User; permissions: Session['permissions'] }>('/auth/me');
        client.setSession({ ...s, user: r.user, permissions: r.permissions });
        return { authenticated: true };
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          client.clearSession();
          return { authenticated: false, redirectTo: '/login', logout: true };
        }
        return { authenticated: true }; // network trouble: keep the cached session
      }
    },
    async getIdentity() {
      return client.getSession()?.user ?? null;
    },
    async getPermissions() {
      return client.getSession()?.permissions ?? null;
    },
    async onError(error: unknown) {
      if (error instanceof ApiError && error.status === 401) {
        client.clearSession();
        return { logout: true, redirectTo: '/login' };
      }
      return { error: error instanceof Error ? error : new Error('error') };
    },
  };

  // The server is the authority; this only decides what the UI shows.
  const accessControlProvider = {
    async can({ resource, action }: { resource?: string; action: string }) {
      const ok = canPerm(client.getSession()?.permissions, resource ?? '', action);
      return ok ? { can: true } : { can: false, reason: 'دسترسی شما کافی نیست.' };
    },
  };

  const dataProvider = {
    getApiUrl: () => client.baseUrl(),
    async getList<T = Record<string, unknown>>(p: ListParams): Promise<ListResult<T>> {
      const q = new URLSearchParams();
      q.set('page', String(p.pagination?.currentPage ?? p.pagination?.current ?? 1));
      q.set('pageSize', String(p.pagination?.pageSize ?? 10));
      const s = p.sorters?.[0];
      if (s) {
        q.set('sort', s.field);
        q.set('order', s.order);
      }
      for (const f of p.filters ?? []) if (f.value !== undefined && f.value !== null && f.value !== '') q.set(f.field, String(f.value));
      const r = await client.request<ListResult<T> | T[]>(pathOf(p.resource) + '?' + q.toString());
      if (Array.isArray(r)) return { data: r, total: r.length };
      return { data: r.data, total: r.total };
    },
    async getOne<T = Record<string, unknown>>(p: { resource: string; id: string }): Promise<{ data: T }> {
      return { data: await client.request<T>(pathOf(p.resource) + '/' + encodeURIComponent(p.id)) };
    },
    async create<T = Record<string, unknown>>(p: { resource: string; variables: unknown }): Promise<{ data: T }> {
      return { data: await client.request<T>(pathOf(p.resource), { method: 'POST', body: p.variables }) };
    },
    async update<T = Record<string, unknown>>(p: { resource: string; id: string; variables: unknown }): Promise<{ data: T }> {
      return { data: await client.request<T>(pathOf(p.resource) + '/' + encodeURIComponent(p.id), { method: 'PATCH', body: p.variables }) };
    },
    async deleteOne<T = Record<string, unknown>>(p: { resource: string; id: string }): Promise<{ data: T }> {
      return { data: await client.request<T>(pathOf(p.resource) + '/' + encodeURIComponent(p.id), { method: 'DELETE' }) };
    },
    async custom<T = unknown>(p: { url: string; method?: string; payload?: unknown }): Promise<{ data: T }> {
      return { data: await client.request<T>(p.url, { method: p.method ?? 'GET', body: p.payload }) };
    },
  };

  return { authProvider, accessControlProvider, dataProvider };
}
export type Providers = ReturnType<typeof createProviders>;
