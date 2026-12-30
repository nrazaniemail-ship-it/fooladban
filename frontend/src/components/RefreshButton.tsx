import { Button, message } from "antd";
import { faNum } from "../lib/format.ts";
import { useWorkspace } from "../workspace/state.tsx";

/** دکمهٔ بروزرسانی قیمت: زمینهٔ آبی کم‌رنگ؛ در حین بروزرسانی یک دایرهٔ چرخان پشت عنوان نشان می‌دهد و پس از پایان ناپدید می‌شود. */
export function RefreshButton({ ids, block = false, label = "به‌روزرسانی قیمت‌ها" }: { ids?: string[]; block?: boolean; label?: string }) {
  const ws = useWorkspace();
  const run = () => {
    if (ws.busy) return;
    void ws.refresh(ids).then((r) => {
      if (r.failed === 0 && !r.serverError) void message.success(`قیمت‌ها به‌روز شد (${faNum(r.ok)} مورد)`);
      else void message.warning(`${faNum(r.ok)} موفق، ${faNum(r.failed)} ناموفق${r.serverError ? " · " + r.serverError : ""}`);
    });
  };
  return (
    <Button className="gh-btn-soft gh-refresh" block={block} onClick={run} aria-busy={ws.busy} aria-live="polite">
      <span>{label}</span>
      {ws.busy && <span className="gh-spinner" role="status" aria-label="در حال به‌روزرسانی" />}
    </Button>
  );
}
