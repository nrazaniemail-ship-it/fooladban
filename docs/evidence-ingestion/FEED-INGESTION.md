# Evidence ingestion — phase 1

## Scope
This phase adds a conservative RSS adapter for the U.S. Energy Information Administration (EIA) "Today in Energy" feed. EIA publishes RSS feeds including Today in Energy, What's New and Press Releases; its open-data portal also documents public energy API datasets. See https://www.eia.gov/tools/rssfeeds/ and https://www.eia.gov/opendata/.

## Safety model
- Feed records are never trade signals. They are inserted only as `candidate` evidence through the existing authenticated `/evidence/ingest` endpoint.
- Product mapping is explicit and operator-configured through `EVIDENCE_PRODUCT_MAP` (JSON array: `[{"keyword":"natural gas","product_keys":["dri","rebar"]}]`). No fuzzy or LLM-generated product mapping.
- No price direction is inferred from headlines. The payload deliberately contains no `direction`; reviewers must add a justified directional interpretation in a later review workflow before evidence can affect BUY/SELL.
- Publication time is preserved; future-dated, malformed, oversized and unlinked entries are discarded.
- Source URL host allowlisting remains enforced by the existing evidence normalizer. Add `www.eia.gov` to `FOOLADB_ALLOWED_HOSTS` before enabling ingestion.
- Duplicate records are idempotent through the existing evidence record primary key / INSERT OR IGNORE behavior.

## Operational configuration
Set `EVIDENCE_PRODUCT_MAP` as a Worker secret/variable only after reviewing the product taxonomy. Empty or absent configuration means zero candidates are emitted. This phase intentionally does not auto-verify records.

## Next adapters
1. World Bank Pink Sheet monthly commodity history (numeric, unit-aware series with explicit series metadata).
2. USGS Mineral Commodity Summaries (annual production/import/export statistics; CC0 data release where applicable).
3. IMIDRO and IME official market/production records after endpoint stability, terms and data definitions are checked.
4. EIA API time series only after a registered API key and series IDs are configured.

## Non-goals
No scraping of arbitrary pages, no unsupported API assumptions for IME, no headline sentiment as a proxy for price direction, and no automated approval. A feed headline is not an independent supply/demand observation merely because it appears in an RSS entry.
