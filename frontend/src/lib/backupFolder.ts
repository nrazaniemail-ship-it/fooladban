// Optional folder target via the File System Access API (Chrome/Edge). Handle is kept in IndexedDB.
type Dir = { name: string; getDirectoryHandle(n: string, o?: { create: boolean }): Promise<Dir>; getFileHandle(n: string, o?: { create: boolean }): Promise<{ createWritable(): Promise<{ write(d: string): Promise<void>; close(): Promise<void> }> }>;
  queryPermission?(o: { mode: 'readwrite' }): Promise<string>; requestPermission?(o: { mode: 'readwrite' }): Promise<string> };
const DB = 'fooladkar-backup', ST = 'kv', KEY = 'dir';
const open = () => new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => { const db = await open(); return new Promise((res, rej) => { const r = f(db.transaction(ST, mode).objectStore(ST)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); };
export const folderSupported = (): boolean => typeof window !== 'undefined' && 'showDirectoryPicker' in window && typeof indexedDB !== 'undefined';
export async function pickFolder(): Promise<string> {
  const dir = await (window as unknown as { showDirectoryPicker(o: object): Promise<Dir> }).showDirectoryPicker({ mode: 'readwrite' });
  await tx('readwrite', (s) => s.put(dir, KEY));
  return dir.name;
}
export async function clearFolder(): Promise<void> { await tx('readwrite', (s) => s.delete(KEY)); }
export async function folderName(): Promise<string | null> { try { return folderSupported() ? ((await tx<Dir | undefined>('readonly', (s) => s.get(KEY)))?.name ?? null) : null; } catch { return null; } }
/** Writes `<picked>/Fooladkar/<file>`. Returns false when no folder / permission (caller falls back to download). */
export async function writeToFolder(file: string, text: string, interactive: boolean): Promise<boolean> {
  try {
    const dir = await tx<Dir | undefined>('readonly', (s) => s.get(KEY));
    if (!dir) return false;
    let p = await dir.queryPermission?.({ mode: 'readwrite' });
    if (p !== 'granted' && interactive) p = await dir.requestPermission?.({ mode: 'readwrite' });
    if (p !== 'granted') return false;
    const sub = await dir.getDirectoryHandle('Fooladkar', { create: true });
    const w = await (await sub.getFileHandle(file, { create: true })).createWritable();
    await w.write(text); await w.close();
    return true;
  } catch { return false; }
}
