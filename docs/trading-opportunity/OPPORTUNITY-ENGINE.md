# Trading Opportunity Engine — v1.0

## Purpose
Evaluate every product with a current normalized price and return BUY, SELL, or NO_SIGNAL. The engine is deterministic and auditable; it does not place orders, scrape arbitrary websites, or ask an LLM to invent market direction.

## Evidence domains
- `supply`: producer output, capacity utilization, outages, maintenance, feedstock availability, inventories and offers.
- `demand`: end-user orders, construction/industrial activity, buyer inventory, exports/imports and consumption.
- `landed_cost`: raw materials, conversion, energy, freight, FX, duties, tax and delivery basis.
- `cross_commodity`: iron ore, pellets, DRI, scrap, coking coal, coke, energy and relevant steel benchmarks.
- `event`: policy, regulation, logistics, sanctions, accidents, conflict and other supply-chain disruptions.

Evidence must be stored in the D1 evidence ledger with a source URL on the allowlist, source identity, independence group, product mapping, observation/publication/expiry times, confidence, market basis and a structured payload. Ingestion creates `candidate` records only. A reviewer must promote a record to `verified` before it can affect the search index or trade scoring.

## Directional evidence payload
Use one explicit field: `direction`, `price_direction`, or `impact_direction`.
Accepted bullish values: `bullish`, `positive`, `up`, `increase`, `tightening`, `shortage`, `cost_up`, `demand_up`, `supply_down`.
Accepted bearish values: `bearish`, `negative`, `down`, `decrease`, `loosening`, `surplus`, `cost_down`, `demand_down`, `supply_up`.
Neutral or ambiguous directions are not counted as decision evidence. Optional fields: `summary`, `title`, `horizon_days`, `impact_pct`, `product_exposure`, `market_basis`, `method_version`.

Direction means expected impact on the subject product's price, not whether the raw metric itself rose or fell. Example: a fall in available supply is bullish for price; an increase in energy cost is bullish for price.

## Comparable price rules
- Only `irr_per_kg` observations are eligible for cross-source comparison.
- Current prices are grouped by source kind, market, delivery and tax basis. The engine selects the largest comparable group and never mixes unlike delivery/tax bases.
- History is kept per source and each source must have at least five observations.
- A valid opportunity requires at least two comparable price sources and at least five observations per source.

## Decision policy v1
- Evidence must be verified, product-mapped, directional, confidence >= 0.50, not future-dated, not expired and no older than 14 days.
- Current prices must be no older than 48 hours.
- Require at least 3 independent source groups and 3 directional evidence domains.
- Evidence independence is determined by `independence_group`, not by the number of agents or documents.
- Domain weights: supply 1.15, demand 1.15, landed cost 0.90, cross-commodity 0.85, event 0.90.
- Composite score blends directional fundamental evidence (72%) and historical valuation position (28%).
- BUY or SELL requires score >= 65, a 12-point margin over the opposite side, and evidence confidence >= 65%.
- Conflicting, stale, thin or unverified evidence results in NO_SIGNAL.

## Output
Per product: action, buy/sell scores, confidence, risk band, comparable current price, historical median, premium/discount to history, volatility, source counts, domain coverage, evidence explanations, blocked reasons, as-of time, validity deadline and policy version.

The historical median is a reference, not a guaranteed fair value or target price. No target price, return promise or brokerage execution is emitted in v1.

## Automatic refresh lifecycle
The React page reads current market rows and verified evidence when opened, refreshes them on the existing query intervals, and requests per-product observation history. The manual refresh control invalidates/re-fetches the same source queries and re-evaluates opportunities. The scoring function is pure and re-runs whenever its input snapshot changes.

## Important implementation boundary
The engine and dashboard are implemented. The D1 API exposes verified evidence, but evidence ingestion remains candidate-only and the five domain feeds are not yet a complete production ingestion pipeline. No live supply/demand, energy, cross-commodity or global event feed is claimed until each source adapter is configured, independently validated, monitored and reviewed. Therefore the engine is intentionally expected to show NO_SIGNAL where coverage is insufficient.
