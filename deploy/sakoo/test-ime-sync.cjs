const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const sandbox = {
  module: { exports: {} }, exports: {}, Response, URL, Intl, Date, Math, Map,
  Number, String, Object, Array, Set, JSON, RegExp, Error, AbortController,
  setTimeout, clearTimeout, fetch
};
vm.runInNewContext(fs.readFileSync(require("node:path").join(__dirname, "ime-sync-function.js"), "utf8"), sandbox);
const { digits, number, gregorianToJalali, jalaliTimestamp, buildSeries, runSync } = sandbox.module.exports;

test("normalizes Persian and Arabic digits and localized numbers", () => {
  assert.equal(digits("۱۴۰۵/۱۰/۰۷"), "1405/10/07");
  assert.equal(number("۲٬۰۰۰٬۰۰۰"), 2000000);
});

test("converts Gregorian date to Jalali", () => {
  assert.equal(gregorianToJalali(2026, 12, 28), "1405/10/07");
});

test("converts Jalali trade date to a valid timestamp", () => {
  assert.equal(new Date(jalaliTimestamp("1405/10/07")).toISOString(), "2026-12-28T08:30:00.000Z");
});

test("builds volume-weighted price series for exact symbols", () => {
  const series = buildSeries([
    { Symbol: "STEEL-A", date: "1405/10/07", Price: "2000000", Quantity: "10", Unit: "تن", Currency: "ریال" },
    { Symbol: "STEEL-A", date: "1405/10/07", Price: "3000000", Quantity: "30", Unit: "تن", Currency: "ریال" },
    { Symbol: "STEEL-B", date: "1405/10/07", Price: "9000000", Quantity: "1", Unit: "تن", Currency: "ریال" }
  ]);
  assert.equal(series.get("STEEL-A")[0].avg, 2750000);
  assert.equal(series.get("STEEL-B")[0].avg, 9000000);
});

test("does not assume Rial when IME currency is absent", () => {
  const series = buildSeries([
    { Symbol: "STEEL-C", date: "1405/10/07", Price: "2000000", Quantity: "10", Unit: "تن" }
  ]);
  assert.equal(series.get("STEEL-C")[0].currency, "");
});

test("sync filters unverified mappings and writes only exact registered symbol", async () => {
  const calls = [];
  const mockFetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith("/public/sources")) {
      return new Response(JSON.stringify([
        { id: "ime-good", source_kind: "ime", enabled: 1, external_symbol: "STEEL-A", currency: "IRT", measure_unit: "kg", tax_basis: "ime_trade_price" },
        { id: "pivan", source_kind: "pivan", enabled: 1, external_symbol: "STEEL-A", currency: "IRT", measure_unit: "kg", tax_basis: "ime_trade_price" },
        { id: "disabled", source_kind: "ime", enabled: 0, external_symbol: "STEEL-A", currency: "IRT", measure_unit: "kg", tax_basis: "ime_trade_price" }
      ]), { status: 200 });
    }
    if (String(url).includes("ime.co.ir")) {
      return new Response(JSON.stringify({ d: JSON.stringify([
        { Symbol: "STEEL-A", date: "1405/10/07", Price: "2000000", Quantity: "10", Unit: "تن", Currency: "ریال" },
        { Symbol: "STEEL-A", date: "1405/10/07", Price: "3000000", Quantity: "30", Unit: "تن", Currency: "ریال" }
      ]) }), { status: 200 });
    }
    if (String(url).endsWith("/integrations/ime/observation")) {
      assert.equal(options.headers.Authorization, "Bearer test-ingest-token");
      const body = JSON.parse(options.body);
      assert.equal(body.id, "ime-good");
      assert.equal(body.symbol, "STEEL-A");
      assert.equal(body.price, 275000);
      return new Response(JSON.stringify({ ok: true, d1_saved: true }), { status: 200 });
    }
    throw new Error("unexpected_mock_url");
  };
  const summary = await runSync("test-ingest-token", 7, new Date("2026-12-28T12:00:00Z"), mockFetch);
  assert.deepEqual(JSON.parse(JSON.stringify(summary)), { eligible: 1, saved: 1, duplicates: 0, failed: [] });
  assert.equal(calls.filter(x => x.url.includes("ime.co.ir")).length, 1);
  assert.equal(calls.filter(x => x.url.endsWith("/integrations/ime/observation")).length, 1);
});
