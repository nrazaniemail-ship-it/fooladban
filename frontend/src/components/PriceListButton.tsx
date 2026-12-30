import { useState } from "react";
import { Button, Modal, Rate, Tag } from "antd";
import { useWorkspace } from "../workspace/state.tsx";
import { currentStars, LEVEL_LABEL, levelOf, scoreOf, sourceKeyOf, sourceScores } from "../lib/credibility.ts";
import { series, type Product } from "../lib/store.ts";
import { faDate, faNum } from "../lib/format.ts";

/** دکمهٔ «قیمت‌ها»: فهرست قیمت‌های دریافت‌شده از این محصول با ذکر منبع، و قیمت‌های همان کالا در منابع دیگر. */
export function PriceListButton({ product, size = "small" }: { product: Product; size?: "small" | "middle" }) {
  const ws = useWorkspace();
  const [open, setOpen] = useState(false);
  const scores = sourceScores(ws.state.settings.priceRatings);
  const key = sourceKeyOf(product);
  const pts = series(product).slice().reverse();
  const srcName = product.sourceName || key || "منبع نامشخص";
  const peers = product.productKey ? ws.state.products.filter((x) => x.id !== product.id && x.productKey === product.productKey && !x.disabled) : [];
  return (
    <>
      <Button size={size} className="gh-btn-soft" onClick={() => setOpen(true)}>قیمت‌ها</Button>
      <Modal open={open} onCancel={() => setOpen(false)} footer={null} title={"قیمت‌های دریافت‌شده · " + product.name} width={640} destroyOnClose>
        <div className="gh-pricelist">
          <div className="gh-muted gh-small">منبع: <b>{srcName}</b>{product.url && <> · <a href={product.url} target="_blank" rel="noreferrer noopener">صفحهٔ منبع</a></>}</div>
          {pts.length === 0 && <div className="gh-empty-sm">هنوز قیمتی از این منبع دریافت نشده است.</div>}
          {pts.slice(0, 60).map((x, i) => (
            <div key={x.t} className="gh-pricelist-row">
              <span className="gh-muted">{faDate(x.t)}</span>
              <b>{faNum(Math.round(x.v))}</b>
              <span className="gh-muted gh-small">{srcName}</span>
              {i === 0 && <Tag color="blue">آخرین</Tag>}
            </div>
          ))}
          {peers.length > 0 && <h4 style={{ marginTop: 16 }}>همین کالا در منابع دیگر</h4>}
          {peers.map((x) => {
            const k = sourceKeyOf(x), sc = scoreOf(scores, k), last = series(x).at(-1);
            return (
              <div key={x.id} className="gh-pricelist-row">
                <span>{x.sourceName || k || "—"}</span>
                <b>{last ? faNum(Math.round(last.v)) : "—"}</b>
                <span className="gh-muted gh-small">{last ? faDate(last.t) : ""}</span>
                <Tag>{LEVEL_LABEL[levelOf(sc)]}</Tag>
                <Rate disabled value={currentStars(ws.state.settings.priceRatings, x.id, k)} />
              </div>
            );
          })}
        </div>
      </Modal>
    </>
  );
}
