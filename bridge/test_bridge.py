import json, sys, threading, types, unittest, urllib.request, urllib.error
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import ime_bridge as b


class FakeIme(types.SimpleNamespace):
    pass


async def prices(**kw):
    return {"series": [{"symbol": "X", "days": [{"date": "1405/09/01", "avg": 1}]}], "echo": kw}


async def boom(**kw):
    raise RuntimeError("ime down")


def jdate(v, off=0):
    return f"d{off}"


class T(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        b._ime = FakeIme(ime_price_history=prices, ime_supply=boom, jdate=jdate,
                         ime_market_summary=boom, ime_trades=boom)
        h = b.make_handler("tok", {"https://app.example"})
        cls.srv = b.ThreadingHTTPServer(("127.0.0.1", 0), h)
        cls.port = cls.srv.server_address[1]
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()

    def get(self, path, headers=None):
        r = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", headers=headers or {})
        try:
            with urllib.request.urlopen(r) as x:
                return x.status, dict(x.headers), json.loads(x.read())
        except urllib.error.HTTPError as e:
            return e.code, dict(e.headers), json.loads(e.read())

    def test_health_open(self):
        self.assertEqual(self.get("/health")[0], 200)

    def test_auth_required(self):
        self.assertEqual(self.get("/v1/prices?q=x")[0], 401)
        self.assertEqual(self.get("/v1/prices?q=x", {"X-Bridge-Token": "bad"})[0], 401)

    def test_prices_clamped_and_cors(self):
        s, h, j = self.get("/v1/prices?q=%D9%88%D8%B1%D9%82&days=999", {"X-Bridge-Token": "tok", "Origin": "https://app.example"})
        self.assertEqual(s, 200)
        self.assertEqual(h["Access-Control-Allow-Origin"], "https://app.example")
        self.assertEqual(j["data"]["echo"]["date_from"], "d-45")
        self.assertEqual(j["data"]["echo"]["search"], "ورق")

    def test_foreign_origin_gets_no_cors(self):
        _, h, _ = self.get("/v1/prices?q=a1", {"X-Bridge-Token": "tok", "Origin": "https://evil.example"})
        self.assertNotIn("Access-Control-Allow-Origin", h)

    def test_upstream_error_is_502(self):
        s, _, j = self.get("/v1/summary", {"X-Bridge-Token": "tok"})
        self.assertEqual(s, 502)
        self.assertIn("ime down", j["error"])

    def test_unknown_route(self):
        self.assertEqual(self.get("/etc/passwd")[0], 404)


if __name__ == "__main__":
    unittest.main()
