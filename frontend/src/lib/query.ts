// GitHub-style search query ("is:open label:x -author:y sort:created-desc free text") adapted for products.
import { normalizeText } from './format.ts';

export interface Token {
  key: string;
  value: string;
  negate: boolean;
}
export interface ParsedQuery {
  tokens: Token[];
  text: string;
  sort: { field: string; order: 'asc' | 'desc' } | null;
}

/** Split on whitespace but keep "quoted phrases" and key:"quoted value" together. */
function split(input: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (const ch of input) {
    if (ch === '"') {
      q = !q;
      cur += ch;
    } else if (/\s/.test(ch) && !q) {
      if (cur) out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

export function parseQuery(input: string): ParsedQuery {
  const tokens: Token[] = [];
  const words: string[] = [];
  let sort: ParsedQuery['sort'] = null;
  for (const raw of split(input)) {
    const m = /^(-?)([\p{L}_]+):(.*)$/u.exec(raw);
    if (!m) {
      words.push(raw.replace(/"/g, ''));
      continue;
    }
    const negate = m[1] === '-';
    const key = normalizeText(m[2]);
    const value = m[3].replace(/^"|"$/g, '');
    if (key === 'sort') {
      const sm = /^(.*?)(?:-(asc|desc))?$/.exec(value);
      if (sm && sm[1]) sort = { field: sm[1], order: (sm[2] as 'asc' | 'desc') ?? 'desc' };
      continue;
    }
    if (!value) {
      words.push(raw);
      continue;
    }
    tokens.push({ key, value, negate });
  }
  return { tokens, text: words.join(' '), sort };
}

export type Accessors<T> = Record<string, (row: T) => string | number | null | undefined>;

/** Apply tokens + free text. Unknown keys never match (so typos are visible instead of silently ignored). */
export function applyQuery<T>(rows: T[], q: ParsedQuery, acc: Accessors<T>, haystack: (row: T) => string): T[] {
  const text = normalizeText(q.text);
  let out = rows.filter((row) => {
    for (const t of q.tokens) {
      const get = acc[t.key];
      if (!get) return false;
      const v = get(row);
      const cmp = /^(>=|<=|>|<)(-?\d+(?:\.\d+)?)$/.exec(normalizeText(t.value));
      if (cmp) {
        const n = typeof v === 'number' ? v : NaN;
        const lim = Number(cmp[2]);
        const ok = cmp[1] === '>' ? n > lim : cmp[1] === '<' ? n < lim : cmp[1] === '>=' ? n >= lim : n <= lim;
        if (t.negate ? ok : !ok) return false;
        continue;
      }
      const hit = normalizeText(v) === normalizeText(t.value) || (typeof v === 'string' && normalizeText(v).includes(normalizeText(t.value)) && t.key !== 'is' && t.key !== 'status');
      if (t.negate ? hit : !hit) return false;
    }
    return !text || normalizeText(haystack(row)).includes(text);
  });
  if (q.sort) {
    const get = acc[q.sort.field];
    if (get) {
      const dir = q.sort.order === 'asc' ? 1 : -1;
      out = [...out].sort((a, b) => {
        const x = get(a);
        const y = get(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        return typeof x === 'number' && typeof y === 'number' ? (x - y) * dir : String(x).localeCompare(String(y), 'fa') * dir;
      });
    }
  }
  return out;
}

/** Re-serialise a query with one token toggled (used by label chips: clicking a label adds `label:value` to the search box). */
export function toggleToken(input: string, key: string, value: string): string {
  const q = parseQuery(input);
  const has = q.tokens.some((t) => t.key === key && t.value === value && !t.negate);
  const parts = split(input).filter((p) => {
    const m = /^(-?)([\p{L}_]+):(.*)$/u.exec(p);
    return !(m && m[1] === '' && normalizeText(m[2]) === key && m[3].replace(/^"|"$/g, '') === value);
  });
  if (!has) parts.push(/\s/.test(value) ? `${key}:"${value}"` : `${key}:${value}`);
  return parts.join(' ');
}
