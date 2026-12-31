// Backup / restore of the app's browser data. Pure helpers (no DOM) so they are unit-testable.
import { loadLocal, STORE_KEY, type LocalState } from './store.ts';
import type { StorageLike } from './api.ts';
const asStorage = (s: { getItem(k: string): string | null }) => s as unknown as StorageLike;

export const BACKUP_APP = 'fooladkar';
export const AUTO_KEY = 'fooladkar.backup.auto.v1';     // { enabled, minutes, last }
export const LATEST_KEY = 'fooladkar.backup.latest.v1'; // last automatic copy (single, replaced each time)
export const QUOTA_BYTES = 5 * 1024 * 1024;
/** Extra keys saved with the main store. Auth tokens are deliberately NOT included. */
export const EXTRA_KEYS = ['fooladkar.relations.v1', 'fooladkar.forecasts.v1', 'fooladkar.engine.history.v1', 'fooladkar.web.theme'];
export interface Store { getItem(k: string): string | null }

export interface BackupFile { app: string; version: 1; exportedAt: string; state: LocalState; extras: Record<string, string> }
export function makeBackup(s: Store, now = Date.now()): BackupFile {
  const state = loadLocal(asStorage(s));
  const extras: Record<string, string> = {};
  for (const k of EXTRA_KEYS) { const v = s.getItem(k); if (v) extras[k] = v; }
  return { app: BACKUP_APP, version: 1, exportedAt: new Date(now).toISOString(), state, extras };
}
export const backupText = (s: Store, now?: number): string => JSON.stringify(makeBackup(s, now), null, 1);

/** Parses and sanitises a backup; throws a Persian message when the text is not a usable backup. */
export function parseBackup(text: string): BackupFile {
  let v: unknown;
  try { v = JSON.parse(text); } catch { throw new Error('متن پشتیبان JSON معتبر نیست'); }
  const b = v as Partial<BackupFile> | null;
  if (!b || typeof b !== 'object' || b.app !== BACKUP_APP || b.version !== 1 || !b.state || !Array.isArray((b.state as LocalState).products)) throw new Error('این فایل پشتیبان فولادکار نیست');
  const state = loadLocal(asStorage({ getItem: () => JSON.stringify(b.state) }));
  const extras: Record<string, string> = {};
  for (const k of EXTRA_KEYS) { const x = b.extras?.[k]; if (typeof x === 'string') extras[k] = x; }
  return { app: BACKUP_APP, version: 1, exportedAt: String(b.exportedAt ?? ''), state, extras };
}
/** Approximate browser-storage use: UTF-16 => 2 bytes per character, as browsers count it. */
export function usage(s: { length: number; key(i: number): string | null; getItem(k: string): string | null }): { bytes: number; pct: number } {
  let chars = 0;
  for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k) chars += k.length + (s.getItem(k)?.length ?? 0); }
  const bytes = chars * 2;
  return { bytes, pct: Math.min(100, Math.round((bytes / QUOTA_BYTES) * 100)) };
}
export const fileName = (now = Date.now()) => `fooladkar-backup-${new Date(now).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
export interface AutoCfg { enabled: boolean; minutes: number; last?: string }
export function loadAuto(raw: string | null): AutoCfg {
  try { const v = JSON.parse(raw || '{}') as Partial<AutoCfg>; return { enabled: !!v.enabled, minutes: [15, 60, 360].includes(Number(v.minutes)) ? Number(v.minutes) : 60, last: typeof v.last === 'string' ? v.last : undefined }; } catch { return { enabled: false, minutes: 60 }; }
}
export const STATE_KEY = STORE_KEY;
