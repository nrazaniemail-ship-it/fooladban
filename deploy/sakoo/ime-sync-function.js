
 /*
  * Fooladban scheduled IME sync for SakooCloud Functions.
  * HTTP-triggered only.
  * GitHub Actions provides the schedule.
  *
  * Authentication:
  * Authorization: Bearer FOOLADB_IME_INGEST_TOKEN
  *
  * Never log or return the token.
  * ES Module compatible.
 */

const IME_URL =
  "https://www.ime.co.ir/SubSystems/IME/Services/Home/imedata.asmx/GetAmareMoamelatList";

const API_URL =
  "https://fooladban-steel-api.n-razaniemail.workers.dev";

const MAX_DAYS = 45;
const MAX_RESPONSE = 8000000;

// --------------------------------------------------
// Number and date utilities
// --------------------------------------------------

function digits(value) {
  return String(value ?? "").replace(/[۰-۹٠-٩]/g, ch => {
    const fa = "۰۱۲۳۴۵۶۷۸۹";
    const ar = "٠١٢٣٤٥٦٧٨٩";
    const i = fa.indexOf(ch);
    return String(i >= 0 ? i : ar.indexOf(ch));
  });
}

function number(value) {
  const s = digits(value)
    .replace(/[٬, ]/g, "")
    .replace(/٫/g, ".");

  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function jalaliDateText(value) {
  return digits(value)
    .trim()
    .replace(/[-.]/g, "/")
    .replace(/\s+/g, "");
}

function gregorianToJalali(y, m, d) {
  const gdm = [
    0, 31, 59, 90, 120, 151,
    181, 212, 243, 273, 304, 334
  ];

  let gy2 = y - 1600;

  let dayNo =
    365 * gy2 +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400);

  dayNo += gdm[m - 1] + d - 1;

  if (
    m > 2 &&
    ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)
  ) {
    dayNo++;
  }

  let jDayNo = dayNo - 79;

  const jNp = Math.floor(jDayNo / 12053);
  jDayNo %= 12053;

  let jy =
    979 +
    33 * jNp +
    4 * Math.floor(jDayNo / 1461);

  jDayNo %= 1461;

  if (jDayNo >= 366) {
    jy += Math.floor((jDayNo - 1) / 365);
    jDayNo = (jDayNo - 1) % 365;
  }

  let jm, jd;

  if (jDayNo < 186) {
    jm = 1 + Math.floor(jDayNo / 31);
    jd = 1 + (jDayNo % 31);
  } else {
    jm = 7 + Math.floor((jDayNo - 186) / 30);
    jd = 1 + ((jDayNo - 186) % 30);
  }

  return (
    jy +
    "/" +
    String(jm).padStart(2, "0") +
    "/" +
    String(jd).padStart(2, "0")
  );
}

function jalaliTimestamp(value) {
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/
    .exec(jalaliDateText(value));

  if (!m) {
    throw new Error("invalid_ime_trade_date");
  }

  let [jy, jm, jd] = m.slice(1).map(Number);

  if (
    jm < 1 ||
    jm > 12 ||
    jd < 1 ||
    jd > (jm <= 6 ? 31 : 30)
  ) {
    throw new Error("invalid_ime_trade_date");
  }

  jy += 1595;

  let days =
    -355668 +
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    jd;

  days +=
    jm < 7
      ? (jm - 1) * 31
      : (jm - 7) * 30 + 186;

  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;

  if (days > 36524) {
    gy += 100 * Math.floor((days - 1) / 36524);
    days = (days - 1) % 36524;

    if (days >= 365) days++;
  }

  gy += 4 * Math.floor(days / 1461);
  days %= 1461;

  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }

  let gd = days + 1;

  const leap =
    (gy % 4 === 0 && gy % 100 !== 0) ||
    gy % 400 === 0;

  const lengths = [
    31,
    leap ? 29 : 28,
    31, 30, 31, 30,
    31, 31, 30, 31, 30, 31
  ];

  let gm = 1;

  for (const len of lengths) {
    if (gd <= len) break;
    gd -= len;
    gm++;
  }

  return Date.UTC(gy, gm - 1, gd, 8, 30);
}

function tehranToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);

  const p = Object.fromEntries(
    parts.map(x => [x.type, x.value])
  );

  return new Date(
    Date.UTC(
      Number(p.year),
      Number(p.month) - 1,
      Number(p.day)
    )
  );
}

function getField(row, ...keys) {
  for (const key of keys) {
    if (row?.[key] != null) return row[key];
  }

  return "";
}

// --------------------------------------------------
// HTTP and JSON
// --------------------------------------------------

async function fetchJson(
  url,
  options = {},
  timeoutMs = 25000,
  maxBytes = MAX_RESPONSE,
  fetchImpl = fetch
) {
  const controller = new AbortController();

  const timer = setTimeout(
    () => controller.abort(),
    timeoutMs
  );

  try {
    const response = await fetchImpl(url, {
      ...options,
      signal: controller.signal,
      redirect: "follow"
    });

    const body = await response.text();

    if (body.length > maxBytes) {
      throw new Error("upstream_response_too_large");
    }

    if (!response.ok) {
      throw new Error("upstream_http_" + response.status);
    }

    try {
      return JSON.parse(body.replace(/^\uFEFF/, ""));
    } catch {
      throw new Error("upstream_invalid_json");
    }
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("upstream_timeout");
    }

    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// --------------------------------------------------
// IME trade data
// --------------------------------------------------

async function fetchImeTrades(
  days = 7,
  now = new Date(),
  fetchImpl = fetch
) {
  const n = Math.max(
    1,
    Math.min(MAX_DAYS, Number(days) || 7)
  );

  const today = tehranToday(now);

  const from = new Date(
    today.getTime() - n * 86400000
  );

  const payload = {
    fari: false,

    GregorianFromDate: gregorianToJalali(
      from.getUTCFullYear(),
      from.getUTCMonth() + 1,
      from.getUTCDate()
    ),

    GregorianToDate: gregorianToJalali(
      today.getUTCFullYear(),
      today.getUTCMonth() + 1,
      today.getUTCDate()
    ),

    MainCat: 0,
    Cat: 0,
    SubCat: 0,
    Producer: 0,
    Language: 8
  };

  const parsed = await fetchJson(
    IME_URL,
    {
      method: "POST",

      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; FooladbanIMEBridge/1.0)",

        "Accept":
          "application/json, text/plain, */*",

        "Content-Type":
          "application/json; charset=utf-8",

        "Origin": "https://www.ime.co.ir",
        "Referer": "https://www.ime.co.ir/"
      },

      body: JSON.stringify(payload)
    },
    35000,
    MAX_RESPONSE,
    fetchImpl
  );

  let rows =
    parsed &&
    typeof parsed === "object" &&
    !Array.isArray(parsed)
      ? (parsed.d ?? parsed)
      : parsed;

  if (typeof rows === "string") {
    try {
      rows = JSON.parse(rows);
    } catch {
      throw new Error("ime_unexpected_response_shape");
    }
  }

  if (!Array.isArray(rows)) {
    throw new Error("ime_unexpected_response_shape");
  }

  return rows.filter(
    x => x && typeof x === "object"
  );
}

// --------------------------------------------------
// Fooladban Worker API
// --------------------------------------------------

async function workerGet(path, fetchImpl = fetch) {
  if (path !== "/public/sources") {
    throw new Error("ime_sync_route_not_allowed");
  }

  const rows = await fetchJson(
    API_URL + path,
    {
      headers: {
        Accept: "application/json"
      }
    },
    20000,
    2000000,
    fetchImpl
  );

  if (!Array.isArray(rows)) {
    throw new Error("ime_source_registry_invalid");
  }

  return rows;
}

async function workerPost(
  path,
  token,
  payload,
  fetchImpl = fetch
) {
  if (path !== "/integrations/ime/observation") {
    throw new Error("ime_sync_route_not_allowed");
  }

  const result = await fetchJson(
    API_URL + path,
    {
      method: "POST",

      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        Accept: "application/json"
      },

      body: JSON.stringify(payload)
    },
    25000,
    256000,
    fetchImpl
  );

  if (!result || result.ok !== true) {
    throw new Error("ime_d1_ingest_rejected");
  }

  return result;
}

// --------------------------------------------------
// Trade aggregation
// --------------------------------------------------

function buildSeries(rows) {
  const grouped = new Map();

  for (const row of rows) {
    const symbol = String(
      getField(row, "Symbol", "symbol")
    ).trim();

    const date = jalaliDateText(
      getField(row, "date", "Date", "TradeDate")
    );

    const price = number(
      getField(row, "Price", "price")
    );

    const volume = number(
      getField(row, "Quantity", "traded_volume")
    );

    if (!symbol || !date || price <= 0 || volume <= 0) {
      continue;
    }

    const key = symbol + "\u0000" + date;

    let item = grouped.get(key);

    if (!item) {
      item = {
        symbol,
        date,
        weighted: 0,
        volume: 0,
        low: Infinity,
        high: 0,

        unit: String(
          getField(row, "Unit", "unit")
        ),

        currency: String(
          getField(row, "Currency", "currency") || "ریال"
        )
      };

      grouped.set(key, item);
    }

    item.weighted += price * volume;
    item.volume += volume;

    item.low = Math.min(
      item.low,
      number(
        getField(row, "MinPrice", "min_price")
      ) || price
    );

    item.high = Math.max(
      item.high,
      number(
        getField(row, "MaxPrice", "max_price")
      ) || price
    );
  }

  const bySymbol = new Map();

  for (const item of grouped.values()) {
    if (!bySymbol.has(item.symbol)) {
      bySymbol.set(item.symbol, []);
    }

    bySymbol.get(item.symbol).push({
      date: item.date,
      avg: item.weighted / item.volume,
      low: item.low,
      high: item.high,
      unit: item.unit,
      currency: item.currency
    });
  }

  return bySymbol;
}

// --------------------------------------------------
// Constant-time token comparison
// --------------------------------------------------

function constantTimeEqual(a, b) {
  if (
    typeof a !== "string" ||
    typeof b !== "string" ||
    a.length !== b.length ||
    !a.length
  ) {
    return false;
  }

  let diff = 0;

  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return diff === 0;
}

// --------------------------------------------------
// Synchronization
// --------------------------------------------------

async function runSync(
  token,
  days = 7,
  now = new Date(),
  fetchImpl = fetch
) {
  const sources = await workerGet(
    "/public/sources",
    fetchImpl
  );

  const eligible = sources.filter(source =>
    source &&
    source.source_kind === "ime" &&
    [1, true, "1"].includes(source.enabled) &&
    String(source.external_symbol || "").trim() &&
    source.currency === "IRT" &&
    source.measure_unit === "kg" &&
    source.tax_basis === "ime_trade_price"
  );

  const summary = {
    eligible: eligible.length,
    saved: 0,
    duplicates: 0,
    failed: []
  };

  if (!eligible.length) {
    return summary;
  }

  const rows = await fetchImeTrades(
    days,
    now,
    fetchImpl
  );

  const series = buildSeries(rows);

  for (const source of eligible) {
    const sourceId = String(source.id || "");

    const symbol = String(
      source.external_symbol || ""
    ).trim();

    try {
      const daysForSymbol = (
        series.get(symbol) || []
      ).sort(
        (a, b) => a.date.localeCompare(b.date)
      );

      const latest =
        daysForSymbol[daysForSymbol.length - 1];

      if (!latest) {
        throw new Error(
          "ime_trade_not_found_for_symbol"
        );
      }

      const unit = latest.unit.toLocaleLowerCase();
      const currency = latest.currency.toLocaleLowerCase();

      if (
        !["تن", "کیلو", "kg", "ton"].some(
          x => unit.includes(x)
        )
      ) {
        throw new Error("ime_unit_not_supported");
      }

      if (
        !["ریال", "irr", "rial"].some(
          x => currency.includes(x)
        )
      ) {
        throw new Error("ime_currency_not_supported");
      }

      const price = Math.round(latest.avg / 10);

      if (!Number.isFinite(price) || price <= 0) {
        throw new Error("ime_trade_price_missing");
      }

      const result = await workerPost(
        "/integrations/ime/observation",
        token,
        {
          id: sourceId,
          symbol,
          price,
          observed_at: jalaliTimestamp(latest.date),
          trade_date: latest.date
        },
        fetchImpl
      );

      if (result.duplicate) {
        summary.duplicates++;
      } else if (result.d1_saved) {
        summary.saved++;
      } else {
        throw new Error("ime_d1_write_not_confirmed");
      }

    } catch (error) {
      summary.failed.push({
        id: sourceId.slice(0, 120),

        error: String(
          error?.message || "ime_source_sync_failed"
        ).slice(0, 160)
      });
    }
  }

  return summary;
}

// --------------------------------------------------
// HTTP request handler
// --------------------------------------------------

async function handleRequest(
  request,
  fetchImpl = fetch
) {
  const url = new URL(request.url);

  if (
    request.method !== "POST" ||
    !["/sync", "/probe", "/catalog"].includes(
      url.pathname
    )
  ) {
    return Response.json(
      { error: "not_found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  const authorization =
    request.headers.get("Authorization") || "";

  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token || token.length < 24) {
    return Response.json(
      { error: "unauthorized" },
      {
        status: 401,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  try {
    // IME connectivity test
    if (url.pathname === "/probe") {
      const rows = await fetchImeTrades(
        2,
        new Date(),
        fetchImpl
      );

      return Response.json(
        {
          ok: true,
          ime_reachable: true,
          rows: rows.length
        },
        {
          headers: {
            "Cache-Control": "no-store"
          }
        }
      );
    }

    // IME symbol catalog
    if (url.pathname === "/catalog") {
      const rows = await fetchImeTrades(
        14,
        new Date(),
        fetchImpl
      );

      const keep = [
        "Symbol",
        "GoodsName",
        "PacketName",
        "ProducerName",
        "Warehouse",
        "Quantity",
        "date",
        "Date",
        "TradeDate",
        "Unit",
        "Currency",
        "DeliveryDate",
        "Talar"
      ];

      const slim = rows.map(r =>
        Object.fromEntries(
          keep
            .filter(k => r && r[k] != null)
            .map(k => [k, r[k]])
        )
      );

      return Response.json(
        {
          ok: true,
          rows: slim.slice(0, 20000)
        },
        {
          headers: {
            "Cache-Control": "no-store"
          }
        }
      );
    }

    // Main synchronization
    const result = await runSync(
      token,
      7,
      new Date(),
      fetchImpl
    );

    const ok = result.failed.length === 0;

    return Response.json(
      {
        ok,
        ...result
      },
      {
        status: ok ? 200 : 502,

        headers: {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      }
    );

  } catch (error) {
    return Response.json(
      {
        ok: false,

        error: String(
          error?.message || "ime_sync_failed"
        ).slice(0, 160)
      },
      {
        status: 502,

        headers: {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff"
        }
      }
    );
  }
}

// --------------------------------------------------
// Runtime-neutral function registry
// --------------------------------------------------
// No CommonJS module.exports and no ES-module export syntax.
// This file is loaded as a classic script by Sakoo and by the
// GitHub Actions vm bootstrap checker.

globalThis.FooladbanImeSync = Object.freeze({
  fetchImeTrades,
  digits,
  number,
  gregorianToJalali,
  jalaliTimestamp,
  buildSeries,
  runSync,
  handleRequest,
  constantTimeEqual
});

// --------------------------------------------------
// Sakoo HTTP entry point
// --------------------------------------------------

if (typeof globalThis.addEventListener === "function") {
  globalThis.addEventListener("fetch", event => {
    event.respondWith(handleRequest(event.request));
  });
}
