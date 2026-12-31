import { Tag, Tooltip } from "antd";
import { faNum } from "../lib/format.ts";
import { HEALTH_FA } from "../lib/engine/health.ts";
import { BLOCK_FA } from "../lib/engine/adapt.ts";
import type { ProductPrediction } from "../workspace/predictions.ts";

const accText = (a?: { n: number; mape: number }) => (a && a.n > 0 ? ` · خطای واقعی ${faNum(a.mape, 1)}٪ (${faNum(a.n)} مورد)` : "");

/** دو پیش‌بینی هر محصول: «همبستگی» (رابطهٔ کشف‌شده با محصولات دیگر) و «رفتار» (برازش روی تاریخچهٔ خودِ محصول). */
export function PredictionLine({ pred }: { pred?: ProductPrediction }) {
  const rel = pred?.rel, beh = pred?.beh, eng = pred?.eng;
  return (
    <>
      <span>
        <Tooltip title={rel ? `بر پایهٔ رابطه با «${rel.fromName}»، تأخیر ${faNum(rel.lag)} روز، خطای آزمون ${faNum(rel.mape, 1)}٪` : "هنوز رابطهٔ قابل‌اتکایی با محصولات دیگر کشف نشده است (حداقل ۱۰ روز مشاهده برای دو محصول لازم است)"}>
          <span>پیش‌بینی همبستگی: </span>
        </Tooltip>
        <b>{rel ? faNum(Math.round(rel.price)) : "—"}</b>
        {rel && <small className="gh-muted"> ({faNum(rel.lag)} روز بعد · {rel.established ? "تثبیت‌شده" : "آزمایشی"}{accText(rel.acc)})</small>}
        {rel && !rel.established && <Tag style={{ marginInlineStart: 4 }}>آزمایشی</Tag>}
      </span>
      <span>
        <Tooltip title="برازش روند و رفتار گذشتهٔ قیمت همین محصول (هفتهٔ آینده)">
          <span>پیش‌بینی رفتار: </span>
        </Tooltip>
        <b>{beh ? faNum(Math.round(beh.price)) : "—"}</b>
        {beh && <small className="gh-muted"> (۷ روز بعد{accText(beh.acc)})</small>}
      </span>
      <span>
        <Tooltip title={eng ? `موتور تلفیقی (${BLOCK_FA[eng.block]}) · خطای آزمون walk-forward ${eng.mape == null ? "—" : faNum(eng.mape, 1) + "٪"} روی ${faNum(eng.n)} مبدأ · سهم پیش‌بینی‌های زیر ۵٪: ${eng.hit == null ? "—" : faNum(eng.hit * 100) + "٪"}${eng.status === "validated" ? "" : " · هنوز اعتبارسنجی نشده؛ سیگنال معامله نیست"}` : "داده کافی برای موتور تلفیقی نیست"}>
          <span>پیش‌بینی هوشمند: </span>
        </Tooltip>
        <b>{eng ? faNum(Math.round(eng.price)) : "—"}</b>
        {eng && eng.p10 != null && eng.p90 != null && <small className="gh-muted"> [{faNum(Math.round(eng.p10))} تا {faNum(Math.round(eng.p90))}]</small>}
        {eng && <small className="gh-muted"> ({faNum(eng.days)} روز بعد{accText(eng.acc)})</small>}
        {eng && <Tag color={eng.status === "validated" ? (eng.meets ? "green" : "blue") : "default"} style={{ marginInlineStart: 4 }}>{eng.status === "validated" ? (eng.meets ? "معتبر · زیر ۵٪" : "معتبر") : "آزمایشی"}</Tag>}
        {eng && (eng.health === "watch" || eng.health === "degraded") && <Tag color={eng.health === "degraded" ? "red" : "orange"}>{HEALTH_FA[eng.health]}</Tag>}
      </span>
    </>
  );
}
