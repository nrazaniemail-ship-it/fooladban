import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient, can, ApiError, KEY_SESSION } from '../src/lib/api.ts';
import { createProviders } from '../src/lib/providers.ts';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
type Call = { url: string; method: string; auth?: string; body?: string };
function setup(handler: (c: Call) => { status?: number; body?: unknown }) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    const c: Call = { url, method: init.method ?? 'GET', auth: (init.headers as Record<string, string> | undefined)?.authorization, body: init.body as string | undefined };
    calls.push(c);
    const r = handler(c);
    return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body ?? {} } as Response;
  }) as unknown as typeof fetch;
  const storage = mem();
  const client = createClient({ storage, fetchImpl, defaultUrl: 'https://api.test', now: () => 1000 });
  return { calls, storage, client, ...createProviders(client) };
}
const SESSION = { token: 'tok', expires_at: 5000, user: { id: '1', username: 'admin', role: 'admin' }, permissions: { '*': ['list', 'view'] } };

test('login stores the session and sends no bearer; wrong password gives a Persian message', async () => {
  const t = setup((c) => (c.body?.includes('bad') ? { status: 401, body: { error: 'invalid_credentials' } } : { body: SESSION }));
  assert.equal((await t.authProvider.login({ username: 'admin', password: 'good' })).success, true);
  assert.equal(t.calls[0].auth, undefined);
  assert.equal(t.client.getSession()?.token, 'tok');
  const bad = await t.authProvider.login({ username: 'admin', password: 'bad' });
  assert.equal(bad.success, false);
  assert.match((bad as { error: Error }).error.message, /نادرست/);
});
test('expired and corrupt sessions are signed out', () => {
  const t = setup(() => ({}));
  t.storage.setItem(KEY_SESSION, JSON.stringify({ ...SESSION, expires_at: 999 }));
  assert.equal(t.client.getSession(), null);
  t.storage.setItem(KEY_SESSION, '{nope');
  assert.equal(t.client.getSession(), null);
});
test('check clears the session on 401 but keeps it on network failure', async () => {
  const t = setup(() => ({ status: 401, body: { error: 'unauthorized' } }));
  t.client.setSession(SESSION);
  assert.equal((await t.authProvider.check()).authenticated, false);
  assert.equal(t.client.getSession(), null);
  const n = createClient({ storage: mem(), fetchImpl: (async () => { throw new Error('offline'); }) as unknown as typeof fetch, defaultUrl: 'https://api.test', now: () => 1000 });
  n.setSession(SESSION);
  assert.equal((await createProviders(n).authProvider.check()).authenticated, true);
});
test('getList maps pagination/sorting/filters and sends the bearer; arrays are accepted', async () => {
  const t = setup(() => ({ body: { data: [{ id: 'a' }], total: 41, page: 2, pageSize: 20 } }));
  t.client.setSession(SESSION);
  const r = await t.dataProvider.getList({ resource: 'users', pagination: { currentPage: 2, pageSize: 20 }, sorters: [{ field: 'username', order: 'asc' }], filters: [{ field: 'q', value: 'ali' }, { field: 'role', value: '' }] });
  assert.equal(r.total, 41);
  const u = new URL(t.calls[0].url);
  assert.deepEqual([u.pathname, u.searchParams.get('page'), u.searchParams.get('pageSize'), u.searchParams.get('sort'), u.searchParams.get('order'), u.searchParams.get('q'), u.searchParams.has('role')], ['/users', '2', '20', 'username', 'asc', 'ali', false]);
  assert.equal(t.calls[0].auth, 'Bearer tok');
  const a = setup(() => ({ body: [{ id: 1 }, { id: 2 }] }));
  assert.equal((await a.dataProvider.getList({ resource: 'sources' })).total, 2);
});
test('create/update/delete verbs, id encoding, unknown resources rejected', async () => {
  const t = setup(() => ({ body: { ok: true } }));
  await t.dataProvider.create({ resource: 'users', variables: { username: 'x' } });
  await t.dataProvider.update({ resource: 'users', id: 'a/b', variables: { role: 'viewer' } });
  await t.dataProvider.deleteOne({ resource: 'users', id: 'z' });
  assert.deepEqual(t.calls.map((c) => c.method), ['POST', 'PATCH', 'DELETE']);
  assert.match(t.calls[1].url, /\/users\/a%2Fb$/);
  await assert.rejects(() => t.dataProvider.getList({ resource: 'evil' }), /unknown_resource/);
  assert.equal(t.calls.length, 3);
});
test('API and network errors are mapped', async () => {
  const t = setup(() => ({ status: 409, body: { error: 'username_taken' } }));
  await assert.rejects(() => t.client.request('/users', { method: 'POST', body: {} }), (e: unknown) => e instanceof ApiError && e.code === 'username_taken' && e.status === 409 && /ثبت/.test(e.message));
  const n = createClient({ storage: mem(), fetchImpl: (async () => { throw new Error('x'); }) as unknown as typeof fetch });
  await assert.rejects(() => n.request('/health'), (e: unknown) => e instanceof ApiError && e.code === 'network_error');
});
test('access control follows the server permission matrix; base URL must be https', async () => {
  const t = setup(() => ({}));
  t.client.setSession({ ...SESSION, permissions: { dashboard: ['view'], users: [] } });
  assert.equal((await t.accessControlProvider.can({ resource: 'dashboard', action: 'view' })).can, true);
  assert.equal((await t.accessControlProvider.can({ resource: 'users', action: 'list' })).can, false);
  assert.equal(can({ '*': ['list'] }, 'x', 'delete'), false);
  assert.equal(can(null, 'users', 'list'), false);
  assert.throws(() => t.client.setBaseUrl('http://evil.example'));
  t.client.setBaseUrl('https://x.workers.dev/');
  assert.equal(t.client.baseUrl(), 'https://x.workers.dev');
});
