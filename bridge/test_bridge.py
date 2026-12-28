import json
import sys
import threading
import unittest
import urllib.request
import urllib.error
from datetime import date
from unittest.mock import patch

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import ime_bridge as b

ROWS = [
    {"Symbol":"REBAR-16","GoodsName":"میلگرد","PacketName":"میلگرد 16 A3","ProducerName":"ذوب آهن اصفهان","Warehouse":"انبار اصفهان","Unit":"تن","Currency":"ریال","date":"1405/10/07","Price":1200000,"MinPrice":1190000,"MaxPrice":1210000,"ArzeBasePrice":1100000,"arze":500,"taghaza":700,"Quantity":450,"TotalPrice":540000000},
    {"Symbol":"REBAR-16","GoodsName":"میلگرد","PacketName":"میلگرد 16 A3","ProducerName":"ذوب آهن اصفهان","Warehouse":"انبار اصفهان","Unit":"تن","Currency":"ریال","date":"1405/10/06","Price":1180000,"MinPrice":1170000,"MaxPrice":1190000,"ArzeBasePrice":1080000,"arze":400,"taghaza":500,"Quantity":300,"TotalPrice":354000000},
    {"Symbol":"BLOOM-01","GoodsName":"شمش بلوم","PacketName":"بلوم 125x125 5SP","ProducerName":"فولاد خوزستان","Unit":"تن","Currency":"ریال","date":"1405/10/07","Price":0,"Quantity":0,"ArzeBasePrice":900000},
]


class T(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        b._cache.clear()
        b.cached_rows = lambda start, end: [b.normalize_row(row) for row in ROWS]
        b.fetch = lambda route, q: b.dispatch(route, q)
        h = b.make_handler("tok", {"https://app.example"}, "https://api.example", "ime-ingest-secret")
        cls.srv = b.ThreadingHTTPServer(("127.0.0.1", 0), h)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()

    def get(self, path, headers=None):
        req = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", headers=headers or {})
        try:
            with urllib.request.urlopen(req) as response:
                return response.status, dict(response.headers), json.loads(response.read())
        except urllib.error.HTTPError as exc:
            return exc.code, dict(exc.headers), json.loads(exc.read())

    def test_jalali_conversion(self):
        self.assertEqual(b.gregorian_to_jalali(date(2026, 10, 31)), "1405/08/09")
        self.assertEqual(b.gregorian_to_jalali(date(2026, 3, 21)), "1405/01/01")

    def post(self, path, body, headers=None):
        request_headers = {"Content-Type": "application/json", "X-Bridge-Token": "tok", "Origin": "https://app.example"}
        request_headers.update(headers or {})
        req = urllib.request.Request(
            f"http://127.0.0.1:{self.port}{path}",
            data=json.dumps(body).encode("utf-8"),
            headers=request_headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(req) as response:
                return response.status, dict(response.headers), json.loads(response.read())
        except urllib.error.HTTPError as exc:
            return exc.code, dict(exc.headers), json.loads(exc.read())

    def test_jalali_timestamp_round_trip(self):
        day = b.jalali_to_gregorian("1405/08/09")
        self.assertEqual(day, date(2026, 10, 31))
        self.assertEqual(b.gregorian_to_jalali(day), "1405/08/09")
        self.assertGreater(b.jalali_timestamp("1405/08/09"), 0)

    def test_register_posts_only_mapping_metadata_to_worker(self):
        payload = {
            "id": "product-1", "product_key": "rebar", "product_name": "میلگرد A3",
            "specification": "A3 · 16 · ذوب آهن", "delivery": "انبار اصفهان",
            "symbol": "REBAR-16", "tax_basis": "ime_trade_price",
        }
        with patch.object(b, "worker_post", return_value={"ok": True, "registered": True}) as sender:
            status, _, response = self.post("/v1/register", payload)
        self.assertEqual(status, 200)
        self.assertTrue(response["ok"])
        self.assertEqual(sender.call_args.args[2], "/integrations/ime/register")
        self.assertEqual(sender.call_args.args[3]["symbol"], "REBAR-16")

    def test_observe_posts_weighted_trade_price_to_worker_and_confirms_d1(self):
        with patch.object(b, "worker_post", return_value={"ok": True, "d1_saved": True}) as sender:
            status, _, response = self.post("/v1/observe", {"id": "product-1", "symbol": "REBAR-16"})
        self.assertEqual(status, 200)
        self.assertTrue(response["data"]["d1_saved"])
        self.assertEqual(response["data"]["price"], 120000)
        payload = sender.call_args.args[3]
        self.assertEqual(sender.call_args.args[2], "/integrations/ime/observation")
        self.assertEqual(payload["symbol"], "REBAR-16")
        self.assertEqual(payload["price"], 120000)
        self.assertEqual(payload["trade_date"], "1405/10/07")

    def test_normalizes_exchange_row_and_keeps_market_basis_fields(self):
        row = b.normalize_row(ROWS[0])
        self.assertEqual(row["symbol"], "REBAR-16")
        self.assertEqual(row["producer"], "ذوب آهن اصفهان")
        self.assertEqual(row["traded_tons"], 450)
        self.assertEqual(row["price"], 1200000)
        self.assertEqual(row["base_price"], 1100000)
        self.assertEqual(row["warehouse"], "انبار اصفهان")

    def test_health_open_and_catalog_requires_token(self):
        self.assertEqual(self.get("/health")[0], 200)
        self.assertEqual(self.get("/v1/catalog")[0], 401)
        self.assertEqual(self.get("/v1/catalog", {"X-Bridge-Token":"bad"})[0], 401)

    def test_catalog_deduplicates_by_real_exchange_symbol_and_cors(self):
        status, headers, payload = self.get("/v1/catalog?days=14", {"X-Bridge-Token":"tok","Origin":"https://app.example"})
        self.assertEqual(status, 200)
        self.assertEqual(headers["Access-Control-Allow-Origin"], "https://app.example")
        items = payload["data"]["items"]
        self.assertEqual(len(items), 2)
        self.assertEqual(items[0]["symbol"], "BLOOM-01")
        self.assertEqual(items[1]["symbol"], "REBAR-16")

    def test_prices_are_weighted_by_traded_tons_and_exclude_untraded_offers(self):
        status, _, payload = self.get("/v1/prices?q=REBAR-16&days=14", {"X-Bridge-Token":"tok"})
        self.assertEqual(status, 200)
        series = payload["data"]["series"]
        self.assertEqual(len(series), 1)
        self.assertEqual(len(series[0]["days"]), 2)
        self.assertEqual(series[0]["days"][0]["avg"], 1180000)
        self.assertEqual(series[0]["days"][1]["volume"], 450)


    def test_scheduled_sync_reads_only_registered_ime_sources_and_confirms_d1(self):
        registry = [
            {"id":"ime-rebar-1","source_kind":"ime","enabled":1,"external_symbol":"REBAR-16",
             "currency":"IRT","measure_unit":"kg","tax_basis":"ime_trade_price"},
            {"id":"pivan-1","source_kind":"pivan","enabled":1,"external_symbol":None,
             "currency":"IRT","measure_unit":"kg","tax_basis":"market_price"},
            {"id":"ime-disabled","source_kind":"ime","enabled":0,"external_symbol":"OLD",
             "currency":"IRT","measure_unit":"kg","tax_basis":"ime_trade_price"},
        ]
        data = {"series":[{"symbol":"REBAR-16","unit":"تن","currency":"ریال",
                           "days":[{"date":"1405/10/07","avg":1200000}]}]}
        with (
            patch.object(b, "worker_get", return_value=registry),
            patch.object(b, "dispatch", return_value=data),
            patch.object(b, "worker_post", return_value={"ok":True,"d1_saved":True}) as sender,
            patch.object(b.time, "sleep"),
        ):
            summary = b.sync_registered_sources("https://api.example", "secret", 7)
        self.assertEqual(summary, {"eligible":1,"saved":1,"duplicates":0,"failed":[]})
        self.assertEqual(sender.call_args.args[2], "/integrations/ime/observation")
        payload = sender.call_args.args[3]
        self.assertEqual(payload["id"], "ime-rebar-1")
        self.assertEqual(payload["symbol"], "REBAR-16")
        self.assertEqual(payload["price"], 120000)
        self.assertEqual(payload["trade_date"], "1405/10/07")

    def test_scheduled_sync_does_not_count_unconfirmed_d1_write(self):
        registry = [{"id":"ime-rebar-1","source_kind":"ime","enabled":1,"external_symbol":"REBAR-16",
                     "currency":"IRT","measure_unit":"kg","tax_basis":"ime_trade_price"}]
        data = {"series":[{"symbol":"REBAR-16","unit":"تن","currency":"ریال",
                           "days":[{"date":"1405/10/07","avg":1200000}]}]}
        with (
            patch.object(b, "worker_get", return_value=registry),
            patch.object(b, "dispatch", return_value=data),
            patch.object(b, "worker_post", return_value={"ok":True,"d1_saved":False,"duplicate":False}),
            patch.object(b.time, "sleep"),
        ):
            summary = b.sync_registered_sources("https://api.example", "secret", 7)
        self.assertEqual(summary["saved"], 0)
        self.assertEqual(summary["failed"][0]["error"], "ime_d1_write_not_confirmed")

    def test_foreign_origin_gets_no_cors_and_unknown_route_is_404(self):
        _, headers, _ = self.get("/v1/catalog", {"X-Bridge-Token":"tok","Origin":"https://evil.example"})
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertEqual(self.get("/etc/passwd")[0], 404)


if __name__ == "__main__":
    unittest.main()
