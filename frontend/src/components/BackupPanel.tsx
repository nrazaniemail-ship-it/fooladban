import { useEffect, useRef, useState } from "react";
import { Alert, Button, Card, Input, Modal, Progress, Segmented, Switch, message } from "antd";
import { useWorkspace } from "../workspace/state.tsx";
import { AUTO_KEY, LATEST_KEY, QUOTA_BYTES, backupText, fileName, loadAuto, parseBackup, usage, type AutoCfg } from "../lib/backup.ts";
import { clearFolder, folderName, folderSupported, pickFolder, writeToFolder } from "../lib/backupFolder.ts";

const ls = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
const fa = (n: number) => n.toLocaleString("fa-IR");
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "medium" }) : "—");
const download = (name: string, text: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; a.click(); URL.revokeObjectURL(a.href); };

/** اجرای پشتیبان‌گیری خودکار؛ در پوستهٔ برنامه سوار می‌شود تا با بسته‌بودن تنظیمات هم کار کند. */
export function AutoBackupRunner() {
  useEffect(() => {
    const tick = async () => {
      const st = ls(); if (!st) return;
      const cfg = loadAuto(st.getItem(AUTO_KEY));
      if (!cfg.enabled || (cfg.last && Date.now() - Date.parse(cfg.last) < cfg.minutes * 60000)) return;
      const text = backupText(st), u = usage(st);
      let saved = false;
      if (u.bytes + text.length * 2 < QUOTA_BYTES * 0.9) { try { st.setItem(LATEST_KEY, text); saved = true; } catch { /* quota */ } }
      const inFolder = await writeToFolder("fooladkar-latest.json", text, false);
      if (saved || inFolder) { try { st.setItem(AUTO_KEY, JSON.stringify({ ...cfg, last: new Date().toISOString() })); } catch { /* quota */ } }
    };
    void tick(); const t = window.setInterval(() => void tick(), 60000);
    return () => window.clearInterval(t);
  }, []);
  return null;
}

export function BackupPanel() {
  const ws = useWorkspace();
  const [msg, msgCtx] = message.useMessage();
  const [text, setText] = useState("");
  const [folder, setFolder] = useState<string | null>(null);
  const [auto, setAuto] = useState<AutoCfg>(() => loadAuto(ls()?.getItem(AUTO_KEY) ?? null));
  const [use, setUse] = useState(() => (ls() ? usage(ls()!) : { bytes: 0, pct: 0 }));
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { void folderName().then(setFolder); }, []);
  const refresh = () => { const st = ls(); if (st) { setUse(usage(st)); setAuto(loadAuto(st.getItem(AUTO_KEY))); } };
  const saveAuto = (c: AutoCfg) => { setAuto(c); try { ls()?.setItem(AUTO_KEY, JSON.stringify(c)); } catch { msg.error("حافظهٔ مرورگر پر است"); } };

  const create = async () => {
    const st = ls(); if (!st) return msg.error("حافظهٔ مرورگر در دسترس نیست");
    const body = backupText(st), name = fileName();
    if (await writeToFolder(name, body, true)) msg.success(`ذخیره شد: ${folder}/Fooladkar/${name}`); else { download(name, body); msg.success("فایل پشتیبان دانلود شد"); }
  };
  const restore = (src: string) => {
    let b; try { b = parseBackup(src); } catch (e) { return msg.error(e instanceof Error ? e.message : "پشتیبان نامعتبر است"); }
    Modal.confirm({
      title: "بازیابی پشتیبان", okText: "بازیابی", cancelText: "انصراف", okButtonProps: { danger: true },
      content: `${fa(b.state.products.length)} کالا و تنظیمات از پشتیبان (${when(b.exportedAt)}) جایگزین داده‌های فعلی می‌شود. پیشنهاد: قبل از آن یک پشتیبان بگیرید.`,
      onOk: () => { const st = ls(); if (st) for (const [k, v] of Object.entries(b.extras)) { try { st.setItem(k, v); } catch { /* quota */ } } ws.restoreState(b.state); setText(""); refresh(); msg.success("بازیابی انجام شد"); },
    });
  };
  const latest = ls()?.getItem(LATEST_KEY) ?? null;
  const pick = async () => { try { setFolder(await pickFolder()); } catch { /* cancelled */ } };

  return (
    <div className="gh-backup">
      {msgCtx}
      <Card size="small" title="💾 پشتیبان‌گیری و بازیابی داده‌ها" style={{ marginBottom: 12 }}>
        <p className="gh-muted">پشتیبان شامل کالاها، تاریخچهٔ قیمت، رویدادها، تنظیمات، روابط و پیش‌بینی‌های ثبت‌شده و تاریخچهٔ واردشده است. توکن ورود و رمزها در آن ذخیره نمی‌شود.</p>
        <Alert type="info" showIcon style={{ marginBottom: 10 }} message="فایل پشتیبان را در جای امن نگه دارید؛ داده‌های کسب‌وکار شما در آن است." />
        <h4>📁 محل ذخیرهٔ پشتیبان</h4>
        <p className="gh-muted gh-small">پیش‌فرض: فایل در پوشهٔ Download دانلود می‌شود. در Chrome و Edge رایانه می‌توانید پوشه انتخاب کنید؛ پشتیبان‌ها در زیرپوشهٔ «Fooladkar» ذخیره می‌شوند و پشتیبان خودکار هم از همان پوشه استفاده می‌کند.</p>
        <b dir="ltr" style={{ display: "block", marginBottom: 8 }}>{folder ? `${folder}/Fooladkar` : "Downloads"}</b>
        <div className="gh-actions">
          <Button disabled={!folderSupported()} onClick={() => void pick()}>📁 انتخاب پوشه</Button>
          <Button disabled={!folder} onClick={() => void clearFolder().then(() => setFolder(null))}>↩ پیش‌فرض</Button>
          {!folderSupported() && <span className="gh-muted gh-small">این مرورگر انتخاب پوشه را پشتیبانی نمی‌کند.</span>}
        </div>
        <div className="gh-actions" style={{ marginTop: 8 }}>
          <Button type="primary" onClick={() => void create()}>ایجاد پشتیبان</Button>
          <Button onClick={() => { const st = ls(); if (st) setText(backupText(st)); }}>نمایش متن پشتیبان</Button>
          <Button onClick={() => file.current?.click()}>انتخاب فایل پشتیبان</Button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then(setText); e.target.value = ""; }} />
        </div>
        <Input.TextArea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="متن پشتیبان اینجا نمایش داده یا چسبانده می‌شود" style={{ direction: "ltr", marginTop: 8 }} />
        <Button style={{ marginTop: 8 }} disabled={!text.trim()} onClick={() => restore(text)}>بازیابی از این متن</Button>
      </Card>
      <Card size="small" title="🗄 حجم داده‌های برنامه" style={{ marginBottom: 12 }}>
        <Progress percent={use.pct} status={use.pct >= 85 ? "exception" : "normal"} />
        <p className="gh-muted gh-small">{fa(Math.round(use.bytes / 1024))} کیلوبایت از سقف تقریبی ۵ مگابایت مرورگر{use.pct >= 85 ? " — نزدیک پر شدن است؛ پشتیبان بگیرید و دادهٔ قدیمی را پاک کنید." : ""}</p>
      </Card>
      <Card size="small" title="☁ پشتیبان‌گیری خودکار">
        <p className="gh-muted gh-small">آخرین نسخهٔ خودکار در حافظهٔ همین مرورگر نگه‌داری می‌شود (فقط یک نسخه؛ جایگزین قبلی). اگر پوشه انتخاب کرده باشید و مرورگر اجازهٔ نوشتن بدهد، همان نسخه در پوشه هم ذخیره می‌شود. با پاک‌شدن حافظهٔ مرورگر، نسخهٔ داخل مرورگر از بین می‌رود؛ برای ایمنی بیشتر پوشه انتخاب کنید. پشتیبان‌گیری فقط وقتی برنامه باز است انجام می‌شود.</p>
        <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 8 }}><Switch checked={auto.enabled} onChange={(v) => saveAuto({ ...auto, enabled: v })} /> فعال‌سازی پشتیبان‌گیری خودکار</div>
        <Segmented value={auto.minutes} onChange={(v) => saveAuto({ ...auto, minutes: Number(v) })} options={[{ value: 15, label: "۱۵ دقیقه" }, { value: 60, label: "۱ ساعت" }, { value: 360, label: "۶ ساعت" }]} />
        <p className="gh-muted gh-small" style={{ marginTop: 8 }}>آخرین نسخه: {when(auto.last)}</p>
        <Button disabled={!latest} onClick={() => latest && restore(latest)}>↻ بازیابی آخرین نسخهٔ خودکار</Button>
      </Card>
    </div>
  );
}

