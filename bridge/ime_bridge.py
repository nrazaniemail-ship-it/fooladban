#!/usr/bin/env python3
"""Fooladban <-> IME bridge.

A tiny read-only HTTP/JSON server that exposes a few functions of the `ime-mcp` package
(https://github.com/sepehr071/ime-mcp, PolyForm Noncommercial: personal use only) to the Fooladban PWA.

Why it exists: ime.co.ir only answers from Iranian networks and needs a Chrome-like TLS fingerprint, so neither a
Cloudflare Worker nor a browser page can call it. Run this on a machine with a direct Iranian line (home PC, an
Iranian VPS, a Termux phone) and point Fooladban's "بورس کالا" card at it.

    pip install ime-mcp
    IME_BRIDGE_TOKEN=secret IME_BRIDGE_ORIGINS=https://you.github.io python3 ime_bridge.py --port 8787

Routes (GET, JSON):  /health  /v1/prices?q=ورق گرم&days=14  /v1/supply?q=&days=7  /v1/summary  /v1/trades?q=&days=3
"""
from __future__ import annotations

import argparse
import asyncio
import hmac
import json
import os
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

MAX_DAYS = 45
CACHE_TTL = 120
MAX_CACHE = 64
_cache: dict[tuple, tuple[float, object]] = {}
_loop: asyncio.AbstractEventLoop | None = None
_ime = None  # the ime_mcp.ime module, imported lazily (or injected by tests)


def start_loop() -> asyncio.AbstractEventLoop:
    """ime-mcp keeps loop-bound HTTP clients, so every call must run on one long-lived loop."""
    global _loop
    if _loop is None:
        _loop = asyncio.new_event_loop()
        threading.Thread(target=_loop.run_forever, name="ime-loop", daemon=True).start()
    return _loop


def load_ime():
    global _ime
    if _ime is None:
        from ime_mcp import ime  # noqa: PLC0415

        _ime = ime
    return _ime


def clean_text(v: str | None) -> str | None:
    v = (v or "").strip()[:80]
    return v or None


def clean_days(v: str | None, default: int) -> int:
    try:
        n = int(v) if v else default
    except ValueError:
        n = default
    return max(1, min(MAX_DAYS, n))


async def dispatch(route: str, q: dict[str, str]):
    ime = load_ime()
    text = clean_text(q.get("q"))
    if route == "/v1/prices":
        days = clean_days(q.get("days"), 14)
        return await ime.ime_price_history(
            date_from=ime.jdate(None, -days), date_to=ime.jdate(None), search=text,
            main_cat=0, cat=0, sub_cat=0, producer=0, market="physical",
        )
    if route == "/v1/supply":
        days = clean_days(q.get("days"), 7)
        return await ime.ime_supply(
            date_from=ime.jdate(None), date_to=ime.jdate(None, days), main_cat=0, cat=0, sub_cat=0,
            producer=0, search=text, limit=20, offset=0, market="physical",
        )
    if route == "/v1/summary":
        return await ime.ime_market_summary(date_from=ime.jdate(None), date_to=ime.jdate(None))
    if route == "/v1/trades":
        days = clean_days(q.get("days"), 3)
        return await ime.ime_trades(
            date_from=ime.jdate(None, -days), date_to=ime.jdate(None), main_cat=0, cat=0, sub_cat=0,
            producer=0, search=text, limit=30, market="physical",
        )
    raise KeyError(route)


ROUTES = {"/v1/prices", "/v1/supply", "/v1/summary", "/v1/trades"}


def fetch(route: str, q: dict[str, str], timeout: float = 60.0):
    key = (route, tuple(sorted(q.items())))
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < CACHE_TTL:
        return hit[1]
    data = asyncio.run_coroutine_threadsafe(dispatch(route, q), start_loop()).result(timeout)
    if len(_cache) >= MAX_CACHE:
        _cache.pop(min(_cache, key=lambda k: _cache[k][0]))
    _cache[key] = (time.time(), data)
    return data


def make_handler(token: str, origins: set[str]):
    class Handler(BaseHTTPRequestHandler):
        server_version = "FooladbanIMEBridge/1.0"

        def log_message(self, *a):  # quiet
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
                self.send_header("Access-Control-Allow-Headers", "X-Bridge-Token")
                self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
                self.send_header("Access-Control-Max-Age", "600")
                self.send_header("Vary", "Origin")
            self.end_headers()

        def do_GET(self):
            u = urlparse(self.path)
            if u.path == "/health":
                return self._send(200, {"ok": True, "service": "fooladban-ime-bridge"})
            if u.path not in ROUTES:
                return self._send(404, {"error": "not_found"})
            if token and not hmac.compare_digest(self.headers.get("X-Bridge-Token", ""), token):
                return self._send(401, {"error": "unauthorized"})
            q = {k: v[0] for k, v in parse_qs(u.query).items()}
            try:
                return self._send(200, {"ok": True, "data": fetch(u.path, q)})
            except Exception as e:  # upstream failure: report, never crash the server
                msg = str(e)[:300] or e.__class__.__name__
                return self._send(502, {"ok": False, "error": msg})

    return Handler


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--host", default=os.environ.get("IME_BRIDGE_HOST", "127.0.0.1"))
    ap.add_argument("--port", type=int, default=int(os.environ.get("IME_BRIDGE_PORT", "8787")))
    a = ap.parse_args()
    token = os.environ.get("IME_BRIDGE_TOKEN", "")
    origins = {o.strip() for o in os.environ.get("IME_BRIDGE_ORIGINS", "").split(",") if o.strip()}
    if a.host not in ("127.0.0.1", "localhost", "::1") and not token:
        raise SystemExit("Refusing to listen on a public address without IME_BRIDGE_TOKEN.")
    start_loop()
    print(f"IME bridge on http://{a.host}:{a.port}  token={'on' if token else 'off'}  origins={sorted(origins) or 'none'}")
    ThreadingHTTPServer((a.host, a.port), make_handler(token, origins)).serve_forever()


if __name__ == "__main__":
    main()
