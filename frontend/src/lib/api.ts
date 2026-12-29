// API client for the Fooladkar Worker. Storage and fetch are injectable so the logic is testable without a browser.
export const DEFAULT_API = 'https://fooladban-steel-api.n-razaniemail.workers.dev';
export const KEY_URL = 'fooladkar.web.apiUrl';
export const KEY_SESSION = 'fooladkar.web.session';

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}
export interface User {
  id: string;
  username: string;
  display_name?: string;
  email?: string;
  role: string;
  active?: boolean;
  must_change?: boolean;
  created_at?: number;
  updated_at?: number;
  last_login_at?: number | null;
  service?: boolean;
}
export type Permissions = Record<string, string[]>;
export interface Session {
  token: string;
  expires_at: number;
  user: User;
  permissions: Permissions;
}

export const ERRORS: Record<string, string> = {
  invalid_credentials: 'نام کاربری یا گذرواژه نادرست است.',
  account_locked: 'حساب به‌دلیل تلاش ناموفق چندباره موقتاً قفل شد؛ ۱۵ دقیقه بعد دوباره تلاش کنید.',
  username_taken: 'این نام کاربری قبلاً ثبت شده است.',
  invalid_username: 'نام کاربری باید ۳ تا ۳۲ نویسهٔ انگلیسی کوچک، رقم، نقطه، خط تیره یا زیرخط باشد.',
  password_too_short: 'گذرواژه دست‌کم ۱۰ نویسه باشد.',
  password_too_long: 'گذرواژه بیش از حد بلند است.',
  password_needs_letter_and_digit: 'گذرواژه باید هم حرف و هم رقم داشته باشد.',
  invalid_role: 'نقش نامعتبر است.',
  last_admin: 'آخرین مدیر فعال را نمی‌توان حذف، غیرفعال یا تنزل داد.',
  cannot_delete_self: 'حساب خودتان را نمی‌توانید حذف کنید.',
  cannot_disable_self: 'حساب خودتان را نمی‌توانید غیرفعال کنید.',
  forbidden: 'دسترسی شما برای این کار کافی نیست.',
  unauthorized: 'ابتدا وارد شوید.',
  already_bootstrapped: 'مدیر اول قبلاً ساخته شده است؛ وارد شوید.',
  auth_not_configured: 'احراز هویت در سرور تنظیم نشده است (SESSION_SECRET).',
  not_found: 'یافت نشد.',
  internal_error: 'خطای داخلی سرور.',
  network_error: 'ارتباط با سرور برقرار نشد.',
};

export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number) {
    super(ERRORS[code] ?? code);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

export interface ClientOptions {
  storage: StorageLike;
  fetchImpl?: typeof fetch;
  now?: () => number;
  defaultUrl?: string;
}

export function createClient(opt: ClientOptions) {
  const { storage } = opt;
  const f: typeof fetch = opt.fetchImpl ?? ((...a) => fetch(...a));
  const now = opt.now ?? Date.now;
  const defaultUrl = opt.defaultUrl ?? DEFAULT_API;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  const baseUrl = () => (storage.getItem(KEY_URL) || defaultUrl).replace(/\/+$/, '');
  const setBaseUrl = (u: string) => {
    const v = u.trim().replace(/\/+$/, '');
    if (!/^https:\/\//i.test(v) && !/^http:\/\/localhost(:\d+)?$/i.test(v)) throw new Error('آدرس API باید با https:// شروع شود.');
    storage.setItem(KEY_URL, v);
    emit();
  };
  const getSession = (): Session | null => {
    try {
      const s = JSON.parse(storage.getItem(KEY_SESSION) || 'null') as Session | null;
      if (s && s.token && s.user && (!s.expires_at || s.expires_at > now())) return s;
    } catch {
      /* corrupt value: treat as signed out */
    }
    return null;
  };
  const setSession = (s: Session) => {
    storage.setItem(KEY_SESSION, JSON.stringify(s));
    emit();
  };
  const clearSession = () => {
    storage.removeItem(KEY_SESSION);
    emit();
  };

  async function request<T = unknown>(path: string, init: { method?: string; body?: unknown; token?: string | null } = {}): Promise<T> {
    const token = init.token === undefined ? getSession()?.token : init.token;
    const headers: Record<string, string> = {};
    if (init.body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers.authorization = 'Bearer ' + token;
    let res: Response;
    try {
      res = await f(baseUrl() + path, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
    } catch {
      throw new ApiError('network_error', 0);
    }
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      /* empty body */
    }
    if (!res.ok) {
      const code = (data as { error?: string } | null)?.error || (res.status === 401 ? 'unauthorized' : res.status === 403 ? 'forbidden' : 'internal_error');
      throw new ApiError(code, res.status);
    }
    return data as T;
  }

  return {
    baseUrl,
    setBaseUrl,
    getSession,
    setSession,
    clearSession,
    request,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
  };
}
export type Client = ReturnType<typeof createClient>;

export function can(perms: Permissions | null | undefined, resource: string, action: string): boolean {
  if (!perms) return false;
  const list = perms['*'] ?? perms[resource];
  return !!list && list.includes(action);
}
