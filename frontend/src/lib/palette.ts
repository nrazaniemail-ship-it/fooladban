// Command-palette ranking (Ctrl+K). Pure so it can be tested.
import { normalizeText } from './format.ts';

export interface PaletteItem {
  id: string;
  title: string;
  hint?: string;
  group: string;
  keywords?: string;
}
export function scoreItem(query: string, item: PaletteItem): number {
  const q = normalizeText(query);
  if (!q) return 1;
  const title = normalizeText(item.title);
  const all = title + ' ' + normalizeText(item.keywords ?? '') + ' ' + normalizeText(item.hint ?? '');
  if (title === q) return 100;
  if (title.startsWith(q)) return 80;
  if (title.includes(q)) return 60;
  if (all.includes(q)) return 40;
  // every word must appear somewhere
  const words = q.split(/\s+/).filter(Boolean);
  if (words.length > 1 && words.every((w) => all.includes(w))) return 30;
  // ordered subsequence (fuzzy), weaker
  let i = 0;
  for (const ch of title) if (ch === q[i]) i += 1;
  return i === q.length && q.length >= 2 ? 10 : 0;
}
export function rank(query: string, items: PaletteItem[], limit = 12): PaletteItem[] {
  return items
    .map((it) => ({ it, s: scoreItem(query, it) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.it.title.localeCompare(b.it.title, 'fa'))
    .slice(0, limit)
    .map((x) => x.it);
}
