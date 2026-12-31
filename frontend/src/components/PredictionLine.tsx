import { Tag, Tooltip } from "antd";
import { faNum } from "../lib/format.ts";
import type { ProductPrediction } from "../workspace/predictions.ts";

const accText = (a?: { n: number; mape: number }) => (a && a.n > 0 ? ` · خطای واقعی ${faNum(a.mape, 1)}٪ (${faNum(a.n)} مورد)` : "");

/** دو پیش‌بینی هر محصول: «همبستگی» (رابطهٔ کشف‌شده با محصولات دیگر) و «رفتار» (برازش روی تاریخچهٔ خودِ محصول). */
export function PredictionLine({ pred }: { pred?: ProductPrediction }) {
  const rel = pred?.rel, beh = pred?.beh;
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
    </>
  );
}
