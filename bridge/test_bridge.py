import json
import sys
import threading
import unittest
import urllib.request
import urllib.error
from datetime import date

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
        h = b.make_handler("tok", {"https://app.example"})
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

    def test_foreign_origin_gets_no_cors_and_unknown_route_is_404(self):
        _, headers, _ = self.get("/v1/catalog", {"X-Bridge-Token":"tok","Origin":"https://evil.example"})
        self.assertNotIn("Access-Control-Allow-Origin", headers)
        self.assertEqual(self.get("/etc/passwd")[0], 404)


if __name__ == "__main__":
    unittest.main()
