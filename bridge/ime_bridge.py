#!/usr/bin/env python3
"""Read-only, first-party IME public-data bridge for Fooladban.

Uses the same public ASMX service called by ime.co.ir's own physical-market pages.
No third-party IME client package is required. Run on a host with direct access to
the Iranian exchange network.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hmac
import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlparse
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

IME_URL = "https://www.ime.co.ir/SubSystems/IME/Services/Home/imedata.asmx/"
MAX_DAYS = 45
MAX_ROWS = 1200
CACHE_TTL = 90
MAX_CACHE = 48
_cache: dict[tuple, tuple[float, object]] = {}
_lock = threading.Lock()


def clean_text(v: str | None) -> str:
    return (v or "").strip()[:100]


def clean_days(v: str | None, default: int) -> int:
    try:
        n = int(v) if v else default
    except (TypeError, ValueError):
        n = default
    return max(1, min(MAX_DAYS, n))


def gregorian_to_jalali(date: dt.date) -> str:
    gy, gm, gd = date.year, date.month, date.day
    gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
    gy2 = gy - 1600
    day_no = 365 * gy2 + (gy2 + 3) // 4 - (gy2 + 99) // 100 + (gy2 + 399) // 400
    day_no += gdm[gm - 1] + gd - 1
    if gm > 2 and (gy % 4 == 0 and (gy % 100 != 0 or gy % 400 == 0)):
        day_no += 1
    j_day_no = day_no - 79
    j_np = j_day_no // 12053
    j_day_no %= 12053
    jy = 979 + 33 * j_np + 4 * (j_day_no // 1461)
    j_day_no %= 1461
    if j_day_no >= 366:
        jy += (j_day_no - 1) // 365
        j_day_no = (j_day_no - 1) % 365
    if j_day_no < 186:
        jm, jd = 1 + j_day_no // 31, 1 + j_day_no % 31
    else:
        jm, jd = 7 + (j_day_no - 186) // 30, 1 + (j_day_no - 186) % 30
    return f"{jy:04d}/{jm:02d}/{jd:02d}"


def jalali_to_gregorian(value: str) -> dt.date:
    match = __import__("re").fullmatch(r"(\d{4})/(\d{1,2})/(\d{1,2})", str(value or "").strip())
    if not match:
        raise ValueError("invalid_ime_trade_date")
    jy, jm, jd = map(int, match.groups())
    if jm < 1 or jm > 12 or jd < 1 or jd > (31 if jm <= 6 else 30):
        raise ValueError("invalid_ime_trade_date")
    jy += 1595
    days = -355668 + 365 * jy + (jy // 33) * 8 + ((jy % 33 + 3) // 4) + jd
    days += (jm - 1) * 31 if jm < 7 else (jm - 7) * 30 + 186
    gy = 400 * (days // 146097)
    days %= 146097
    if days > 36524:
        gy += 100 * ((days - 1) // 36524)
        days = (days - 1) % 36524
        if days >= 365:
            days += 1
    gy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        gy += (days - 1) // 365
        days = (days - 1) % 365
    gd = days + 1
    lengths = [31, 29 if (gy % 4 == 0 and gy % 100 != 0) or gy % 400 == 0 else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    gm = 1
    for length in lengths:
        if gd <= length:
            break
        gd -= length
        gm += 1
    return dt.date(gy, gm, gd)


def jalali_timestamp(value: str) -> int:
    day = jalali_to_gregorian(value)
    return int(dt.datetime.combine(day, dt.time(8, 30), tzinfo=dt.timezone.utc).timestamp() * 1000)


def jalali_today() -> dt.date:
    return dt.datetime.now(ZoneInfo("Asia/Tehran")).date()


def ime_request(method: str, payload: dict, timeout: float = 35.0):
    body = json.dumps({**payload, "Language": 8}, ensure_ascii=False).encode("utf-8")
    req = Request(
        IME_URL + method,
        data=body,
        method="POST",
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
            "Accept": "application/json, text/plain, */*",
            "Content-Type": "application/json; charset=utf-8",
            "Origin": "https://www.ime.co.ir",
            "Referer": "https://www.ime.co.ir/",
        },
    )
    last_error = None
    for attempt in range(3):
        try:
            with urlopen(req, timeout=timeout) as response:
                raw = response.read(8_000_001)
                if len(raw) > 8_000_000:
                    raise RuntimeError("ime_response_too_large")
                parsed = json.loads(raw.decode("utf-8-sig"))
                data = parsed.get("d", parsed) if isinstance(parsed, dict) else parsed
                if isinstance(data, str):
                    data = json.loads(data)
                if not isinstance(data, list):
                    raise RuntimeError("ime_unexpected_response_shape")
                return data
        except HTTPError as exc:
            last_error = RuntimeError(f"ime_http_{exc.code}")
            if exc.code not in (429, 500, 502, 503, 504):
                raise last_error from exc
        except (URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
            last_error = RuntimeError("ime_upstream_unavailable")
        if attempt < 2:
            time.sleep(0.35 * (attempt + 1))
    raise last_error or RuntimeError("ime_upstream_unavailable")


def fetch_trades(start: dt.date, end: dt.date):
    payload = {
        "fari": False,
        "GregorianFromDate": gregorian_to_jalali(start),
        "GregorianToDate": gregorian_to_jalali(end),
        "MainCat": 0,
        "Cat": 0,
        "SubCat": 0,
        "Producer": 0,
    }
    return ime_request("GetAmareMoamelatList", payload)


def value(row: dict, *names, default=""):
    for name in names:
        if row.get(name) is not None:
            return row[name]
    return default


def normalize_row(row: dict) -> dict:
    return {
        "symbol": str(value(row, "Symbol", "symbol")).strip(),
        "commodity": str(value(row, "GoodsName", "Commodity", "commodity")).strip(),
        "packet": str(value(row, "PacketName", "packet")).strip(),
        "producer": str(value(row, "ProducerName", "producer")).strip(),
        "supplier": str(value(row, "ArzehKonandeh", "SupplierName", "supplier")).strip(),
        "hall": str(value(row, "Talar", "hall")).strip(),
        "contract_type": str(value(row, "ContractType", "contract_type")).strip(),
        "settlement": str(value(row, "Tasvieh", "Settlement", "settlement")).strip(),
        "delivery_date": str(value(row, "DeliveryDate", "delivery_date")).strip(),
        "settlement_date": str(value(row, "SettlementDate", "settlement_date")).strip(),
        "warehouse": str(value(row, "Warehouse", "warehouse")).strip(),
        "unit": str(value(row, "Unit", "unit")).strip(),
        "currency": str(value(row, "Currency", "currency", default="ریال")).strip(),
        "date": str(value(row, "date", "Date", "TradeDate")).strip(),
        "price": _number(value(row, "Price", "price", default=0)),
        "min_price": _number(value(row, "MinPrice", "min_price", default=0)),
        "max_price": _number(value(row, "MaxPrice", "max_price", default=0)),
        "base_price": _number(value(row, "ArzeBasePrice", "BasePrice", "base_price", default=0)),
        "offered_tons": _number(value(row, "arze", "OfferVolume", default=0)),
        "volume": _number(value(row, "arze", "OfferVolume", default=0)),
        "demand_tons": _number(value(row, "taghaza", "DemandVolume", default=0)),
        "traded_tons": _number(value(row, "Quantity", "traded_volume", default=0)),
        "total_value_k_rial": _number(value(row, "TotalPrice", "total_value", default=0)),
        "category": str(value(row, "Category", "category")).strip(),
    }


def _number(v):
    if isinstance(v, (int, float)):
        return float(v)
    text = str(v or "").translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩٬٫", "01234567890123456789,."))
    text = text.replace(",", "").replace(" ", "")
    try:
        return float(text)
    except ValueError:
        return 0.0


def _filter(rows, query: str):
    q = query.casefold()
    if not q:
        return rows
    return [r for r in rows if q in " ".join(str(r.get(k, "")) for k in ("symbol", "commodity", "packet", "producer", "supplier")).casefold()]


def cached_rows(start: dt.date, end: dt.date):
    key = ("trades", start.isoformat(), end.isoformat())
    with _lock:
        hit = _cache.get(key)
        if hit and time.time() - hit[0] < CACHE_TTL:
            return hit[1]
    raw = fetch_trades(start, end)
    rows = [normalize_row(x) for x in raw if isinstance(x, dict)]
    with _lock:
        if len(_cache) >= MAX_CACHE:
            _cache.pop(min(_cache, key=lambda k: _cache[k][0]))
        _cache[key] = (time.time(), rows)
    return rows


def catalog(rows):
    by_symbol = {}
    for row in rows:
        symbol = row["symbol"]
        if not symbol:
            continue
        old = by_symbol.get(symbol)
        if old is None or (row["date"], row["traded_tons"]) > (old["date"], old["traded_tons"]):
            by_symbol[symbol] = row
    return sorted(by_symbol.values(), key=lambda x: (x["commodity"], x["producer"], x["symbol"]))


def dispatch(route: str, q: dict[str, str]):
    query = clean_text(q.get("q"))
    today = jalali_today()
    if route == "/v1/summary":
        rows = ime_request("GetHomeFizikiWithDateGrid", {
            "GregorianFromDate": gregorian_to_jalali(today),
            "GregorianToDate": gregorian_to_jalali(today),
        })
        return {"rings": rows}
    if route == "/v1/supply":
        days = clean_days(q.get("days"), 7)
        rows = cached_rows(today, today + dt.timedelta(days=days))
        offers = [r for r in _filter(rows, query) if not r["price"] and r["base_price"] > 0]
        return {"offers": offers[:100]}
    days = clean_days(q.get("days"), 7 if route == "/v1/catalog" else 3 if route == "/v1/trades" else 21)
    rows = cached_rows(today - dt.timedelta(days=days), today)
    rows = _filter(rows, query)
    if route == "/v1/catalog":
        return {"items": catalog(rows)[:MAX_ROWS], "sessions": len({r["date"] for r in rows})}
    if route == "/v1/trades":
        return {"trades": rows[:MAX_ROWS]}
    if route == "/v1/prices":
        grouped = {}
        for row in rows:
            if not row["symbol"] or not row["price"] or not row["traded_tons"]:
                continue
            key = (row["symbol"], row["date"])
            grouped.setdefault(key, []).append(row)
        series = {}
        for (symbol, date), items in grouped.items():
            total_tons = sum(x["traded_tons"] for x in items)
            avg = sum(x["price"] * x["traded_tons"] for x in items) / total_tons
            day = {
                "date": date,
                "low": min(x["min_price"] or x["price"] for x in items),
                "high": max(x["max_price"] or x["price"] for x in items),
                "avg": avg,
                "volume": total_tons,
            }
            first = items[0]
            series.setdefault(symbol, {
                "symbol": symbol, "commodity": first["commodity"], "unit": first["unit"],
                "currency": first["currency"], "days": [],
            })["days"].append(day)
        return {"series": [{**item, "days": sorted(item["days"], key=lambda d: d["date"])} for item in series.values()]}
    raise KeyError(route)


ROUTES = {"/v1/catalog", "/v1/prices", "/v1/supply", "/v1/summary", "/v1/trades"}


def fetch(route: str, q: dict[str, str]):
    key = (route, tuple(sorted(q.items())))
    with _lock:
        hit = _cache.get(("response", key))
        if hit and time.time() - hit[0] < CACHE_TTL:
            return hit[1]
    data = dispatch(route, q)
    with _lock:
        if len(_cache) >= MAX_CACHE:
            _cache.pop(min(_cache, key=lambda k: _cache[k][0]))
        _cache[("response", key)] = (time.time(), data)
    return data


def worker_post(api_url: str, ingest_token: str, path: str, payload: dict):
    base = str(api_url or "").rstrip("/")
    if not base or not ingest_token:
        raise RuntimeError("ime_d1_ingest_not_configured")
    parsed = urlparse(base)
    if parsed.scheme != "https" or not parsed.netloc or parsed.username or parsed.password:
        raise RuntimeError("ime_d1_api_url_must_be_https")
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = Request(base + path, data=body, method="POST", headers={
        "Authorization": "Bearer " + ingest_token,
        "Content-Type": "application/json",
        "Accept": "application/json",
    })
    try:
        with urlopen(req, timeout=25) as response:
            result = json.loads(response.read(256_001).decode("utf-8"))
            if not isinstance(result, dict) or result.get("ok") is not True:
                raise RuntimeError("ime_d1_ingest_rejected")
            return result
    except HTTPError as exc:
        try:
            detail = json.loads(exc.read(16_001).decode("utf-8"))
            message = str(detail.get("error") or "ime_d1_ingest_http_" + str(exc.code))
        except Exception:
            message = "ime_d1_ingest_http_" + str(exc.code)
        raise RuntimeError(message) from exc
    except (URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        raise RuntimeError("ime_d1_api_unavailable") from exc


def worker_get(api_url: str, path: str):
    base = str(api_url or "").rstrip("/")
    parsed = urlparse(base)
    if parsed.scheme != "https" or not parsed.netloc or parsed.username or parsed.password:
        raise RuntimeError("ime_d1_api_url_must_be_https")
    if path != "/public/sources":
        raise RuntimeError("ime_sync_route_not_allowed")
    req = Request(base + path, headers={"Accept": "application/json"})
    try:
        with urlopen(req, timeout=20) as response:
            raw = response.read(2_000_001)
            if len(raw) > 2_000_000:
                raise RuntimeError("ime_source_registry_too_large")
            result = json.loads(raw.decode("utf-8"))
            if not isinstance(result, list):
                raise RuntimeError("ime_source_registry_invalid")
            return result
    except HTTPError as exc:
        raise RuntimeError("ime_source_registry_http_" + str(exc.code)) from exc
    except (URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        raise RuntimeError("ime_source_registry_unavailable") from exc


def sync_registered_sources(api_url: str, ingest_token: str, days: int = 7):
    """Refresh only already-registered, enabled IME mappings from D1."""
    if not ingest_token:
        raise RuntimeError("ime_d1_ingest_not_configured")
    days = clean_days(str(days), 7)
    sources = worker_get(api_url, "/public/sources")
    eligible = [
        source for source in sources
        if isinstance(source, dict)
        and source.get("source_kind") == "ime"
        and source.get("enabled") in (1, True, "1")
        and str(source.get("external_symbol") or "").strip()
        and source.get("currency") == "IRT"
        and source.get("measure_unit") == "kg"
        and source.get("tax_basis") == "ime_trade_price"
    ]
    summary = {"eligible": len(eligible), "saved": 0, "duplicates": 0, "failed": []}
    for source in eligible:
        source_id = str(source.get("id") or "")
        symbol = str(source.get("external_symbol") or "").strip()
        try:
            data = dispatch("/v1/prices", {"q": symbol, "days": str(days)})
            series = next(
                (item for item in data.get("series", []) if item.get("symbol") == symbol),
                None,
            )
            if not series or not series.get("days"):
                raise RuntimeError("ime_trade_not_found_for_symbol")
            if not any(x in str(series.get("unit", "")).casefold() for x in ("تن", "کیلو", "kg", "ton")):
                raise RuntimeError("ime_unit_not_supported")
            if not any(x in str(series.get("currency", "")).casefold() for x in ("ریال", "irr", "rial")):
                raise RuntimeError("ime_currency_not_supported")
            latest = sorted(series["days"], key=lambda item: str(item.get("date") or ""))[-1]
            raw_price = float(latest.get("avg") or 0)
            if raw_price <= 0:
                raise RuntimeError("ime_trade_price_missing")
            trade_date = str(latest.get("date") or "")
            price = round(raw_price / 10)
            result = worker_post(api_url, ingest_token, "/integrations/ime/observation", {
                "id": source_id,
                "symbol": symbol,
                "price": price,
                "observed_at": jalali_timestamp(trade_date),
                "trade_date": trade_date,
            })
            if result.get("duplicate"):
                summary["duplicates"] += 1
            elif result.get("d1_saved"):
                summary["saved"] += 1
            else:
                raise RuntimeError("ime_d1_write_not_confirmed")
        except Exception as exc:
            summary["failed"].append({
                "id": source_id[:120],
                "error": str(exc)[:160] or exc.__class__.__name__,
            })
        time.sleep(0.2)
    return summary


def make_handler(token: str, origins: set[str], api_url: str = "", ingest_token: str = ""):
    class Handler(BaseHTTPRequestHandler):
        server_version = "FooladbanIMEBridge/2.0"

        def log_message(self, *a):
            pass

        def _send(self, code: int, body: object):
            raw = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            origin = self.headers.get("Origin", "")
            if origin and ("*" in origins or origin in origins):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def do_OPTIONS(self):
            self.send_response(204)
            origin = self.headers.get("Origin", "")
            if origin and ("*" in origins or origin in origins):
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Access-Control-Allow-Headers", "X-Bridge-Token, Content-Type")
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Max-Age", "600")
                self.send_header("Vary", "Origin")
            self.end_headers()

        def do_POST(self):
            u = urlparse(self.path)
            if u.path not in ("/v1/register", "/v1/observe"):
                return self._send(404, {"error": "not_found"})
            if token and not hmac.compare_digest(self.headers.get("X-Bridge-Token", ""), token):
                return self._send(401, {"error": "unauthorized"})
            origin = self.headers.get("Origin", "")
            if origin and origin not in origins and "*" not in origins:
                return self._send(403, {"error": "origin_not_allowed"})
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length < 1 or length > 16_384:
                    raise ValueError("invalid_request_size")
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                if not isinstance(body, dict):
                    raise ValueError("invalid_json")
                if u.path == "/v1/register":
                    payload = {
                        "id": str(body.get("id") or ""),
                        "product_key": str(body.get("product_key") or ""),
                        "product_name": str(body.get("product_name") or ""),
                        "specification": str(body.get("specification") or ""),
                        "delivery": str(body.get("delivery") or ""),
                        "symbol": str(body.get("symbol") or ""),
                        "tax_basis": str(body.get("tax_basis") or ""),
                    }
                    result = worker_post(api_url, ingest_token, "/integrations/ime/register", payload)
                    return self._send(200, {"ok": True, "data": result})
                symbol = str(body.get("symbol") or "").strip()
                source_id = str(body.get("id") or "").strip()
                if not symbol or not source_id:
                    raise ValueError("ime_symbol_and_source_id_required")
                data = dispatch("/v1/prices", {"q": symbol, "days": "7"})
                series = next((item for item in data.get("series", []) if item.get("symbol") == symbol), None)
                if not series or not series.get("days"):
                    raise RuntimeError("ime_trade_not_found_for_symbol")
                if not any(x in str(series.get("unit", "")).casefold() for x in ("تن", "کیلو", "kg", "ton")):
                    raise RuntimeError("ime_unit_not_supported")
                if not any(x in str(series.get("currency", "")).casefold() for x in ("ریال", "irr", "rial")):
                    raise RuntimeError("ime_currency_not_supported")
                days = sorted(series["days"], key=lambda item: str(item.get("date") or ""))
                latest = days[-1]
                raw_price = float(latest.get("avg") or 0)
                if raw_price <= 0:
                    raise RuntimeError("ime_trade_price_missing")
                price = round(raw_price / 10)
                trade_date = str(latest.get("date") or "")
                observed_at = jalali_timestamp(trade_date)
                result = worker_post(api_url, ingest_token, "/integrations/ime/observation", {
                    "id": source_id, "symbol": symbol, "price": price,
                    "observed_at": observed_at, "trade_date": trade_date,
                })
                return self._send(200, {"ok": True, "data": {
                    "id": source_id, "symbol": symbol, "price": price,
                    "currency": "IRT", "measure_unit": "kg",
                    "observed_at": observed_at, "trade_date": trade_date,
                    "d1_saved": bool(result.get("d1_saved") or result.get("duplicate")),
                    "duplicate": bool(result.get("duplicate")),
                }})
            except Exception as exc:
                message = str(exc)[:240] or exc.__class__.__name__
                return self._send(502, {"ok": False, "error": message})

        def do_GET(self):
            u = urlparse(self.path)
            if u.path == "/health":
                return self._send(200, {"ok": True, "service": "fooladban-ime-bridge", "version": 2})
            if u.path not in ROUTES:
                return self._send(404, {"error": "not_found"})
            if token and not hmac.compare_digest(self.headers.get("X-Bridge-Token", ""), token):
                return self._send(401, {"error": "unauthorized"})
            q = {k: v[0] for k, v in parse_qs(u.query).items()}
            try:
                return self._send(200, {"ok": True, "data": fetch(u.path, q)})
            except Exception as exc:
                message = str(exc)[:300] or exc.__class__.__name__
                return self._send(502, {"ok": False, "error": message})

    return Handler


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\\n")[0])
    ap.add_argument("--host", default=os.environ.get("IME_BRIDGE_HOST", "127.0.0.1"))
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", os.environ.get("IME_BRIDGE_PORT", "8787"))))
    ap.add_argument("--sync", action="store_true", help="Run one scheduled D1 refresh and exit.")
    ap.add_argument("--days", type=int, default=7, help="IME trading-history window for --sync (1-45).")
    args = ap.parse_args()
    token = os.environ.get("IME_BRIDGE_TOKEN", "")
    origins = {o.strip() for o in os.environ.get("IME_BRIDGE_ORIGINS", "").split(",") if o.strip()}
    api_url = os.environ.get("FOOLADB_API_URL", "").strip()
    ingest_token = os.environ.get("FOOLADB_IME_TOKEN", "")
    if args.sync:
        summary = sync_registered_sources(api_url, ingest_token, args.days)
        print(json.dumps(summary, ensure_ascii=False, separators=(",", ":")))
        if summary["failed"]:
            raise SystemExit(1)
        return
    if args.host not in ("127.0.0.1", "localhost", "::1") and not token:
        raise SystemExit("Refusing to listen on a public address without IME_BRIDGE_TOKEN.")
    print(f"IME bridge on http://{args.host}:{args.port} token={'on' if token else 'off'}")
    ThreadingHTTPServer((args.host, args.port), make_handler(token, origins, api_url, ingest_token)).serve_forever()



if __name__ == "__main__":
    main()
