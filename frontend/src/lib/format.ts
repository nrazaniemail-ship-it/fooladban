// Persian-aware formatting and text normalisation (pure).
const FA = '۰۱۲۳۴۵۶۷۸۹';
const AR = '٠١٢٣٤٥٦٧٨٩';

/** Normalise Persian/Arabic text for matching: unify ye/kaf, strip ZWNJ and diacritics, map digits to ASCII, lowercase. */
export function normalizeText(s: unknown): string {
  return String(s ?? '')
    .replace(/[۰-۹]/g, (d) => String(FA.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)))
    .replace(/[يى]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[\u200c\u200f\u200e]/g, '')
    .replace(/[\u064b-\u065f\u0670]/g, '')
    .trim()
    .toLowerCase();
}

export function faNum(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return n.toLocaleString('fa-IR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}
export function faPct(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return (n > 0 ? '+' : '') + faNum(n, digits) + '٪';
}
export function faDate(t: number | null | undefined): string {
  if (!t || !Number.isFinite(t)) return '—';
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(t));
}
export function faDay(t: number): string {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'short', day: 'numeric' }).format(new Date(t));
}
/** "۳ ساعت پیش" style relative time (GitHub shows these on every list row). */
export function relativeTime(t: number | null | undefined, now = Date.now()): string {
  if (!t || !Number.isFinite(t)) return 'هرگز';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return 'همین الان';
  const m = Math.round(s / 60);
  if (m < 60) return `${faNum(m)} دقیقه پیش`;
  const h = Math.round(m / 60);
  if (h < 24) return `${faNum(h)} ساعت پیش`;
  const d = Math.round(h / 24);
  if (d < 30) return `${faNum(d)} روز پیش`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `${faNum(mo)} ماه پیش`;
  return `${faNum(Math.round(mo / 12))} سال پیش`;
}
