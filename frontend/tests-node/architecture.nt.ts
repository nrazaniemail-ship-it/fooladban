// نگهبان معماری: هر لایهٔ تعیین‌شده در دستور پروژه باید واقعاً در کد استفاده شود.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src', import.meta.url).pathname;
const files: string[] = [];
(function walk(d: string) {
  for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(tsx?|ts)$/.test(f) && files.push(p); }
})(root);
const src = (re: RegExp) => files.filter((f) => re.test(readFileSync(f, 'utf8')));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('React 19 + TypeScript', () => {
  assert.match(pkg.dependencies.react, /\^?19/);
  assert.match(pkg.dependencies['react-dom'], /\^?19/);
  assert.ok(files.some((f) => f.endsWith('.tsx')));
});
test('Refine: provider، منبع محلی products و hookهای عملیاتی', () => {
  assert.ok(src(/<Refine\b/).length >= 1);
  assert.ok(src(/useList|useCreate|useUpdate|useDelete/).length >= 2);
  assert.ok(src(/dataProviderName:\s*"local"/).length >= 2);
});
test('Ant Design در رابط کاربری', () => assert.ok(src(/from "antd"/).length >= 5));
test('TanStack Query برای داده‌های سرور', () => assert.ok(src(/useQuery\(/).length >= 2 && src(/QueryClientProvider/).length === 1));
test('React Router برای مسیریابی', () => assert.ok(src(/<Routes>/).length >= 1 && src(/<NavLink|useNavigate/).length >= 2));
