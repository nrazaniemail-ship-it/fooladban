# Fooladban Data Source Strategy — Trader-First

Updated: 2026-12-27

This is a provider qualification plan, not a claim that the feeds are already connected. Provider onboarding requires endpoint-level validation, terms/licensing review, cadence tests, stable identifiers and historical backfill assessment.

## Source tiers

### Tier A — primary / official / structured
| Domain | Candidate provider | Best use | Cadence / caveat |
|---|---|---|---|
| International trade | UN Comtrade public preview API | Monthly/annual HS 26, 72–83 import/export quantities, values, partners and trade-flow shifts | Public preview has a 500-record response limit; registered free access provides higher limits. Reporting lags and revisions must be retained. |
| Commodity prices | World Bank Commodity Markets Pink Sheet | Monthly iron ore, coal, energy and other global benchmark context | Monthly frequency; benchmark context, not a substitute for local spot quotes. |
| Energy | EIA Open Data API v2 | Oil, gas, coal, electricity and energy-market context | Free API key required; coverage is strongest for US/global series, not Iran's administered industrial tariffs. |
| Steel production | worldsteel Steel Data Viewer / statistical publications | Country production, crude steel, capacity/demand context | Monthly data is subscription-gated; public annual indicators and releases have distinct coverage and licensing. |
| Iran mineral/steel context | USGS Minerals Yearbook country chapters | Annual independent cross-check of Iranian output, capacity and mineral context | Annual and delayed; use as a cross-check, not a live feed. |
| Global news/event discovery | GDELT 2.0 Events and GKG | Discovery of production outages, trade restrictions, port/logistics disruptions, energy shocks and geopolitical events | Updates every 15 minutes; noisy media-derived signals require deduplication, source review and confirmation before influencing decisions. |

### Tier B — licensed market intelligence
Argus, Fastmarkets, S&P Global Commodity Insights/Platts, CRU, MEPS, SteelOrbis and regional services such as MESteel can provide price assessments, market commentary, production and cost context. Integrate only under an appropriate license and preserve benchmark methodology, attribution, redistribution rights and user entitlements. Never scrape or redistribute paywalled data.

### Tier C — domestic commercial and public sources
Iranian mill price lists, IME disclosures, authorized market-data vendors, producer notices, energy notices, port/rail/freight bulletins and trade associations. Each source needs its own adapter, exact product specification mapping, publication-time capture and permitted-use review. A website being public does not automatically grant bulk extraction or redistribution rights.

## High-value differentiation

1. **Iran + MENA parity engine:** comparable grade/specification, producer, tax basis, delivery terms, FX, freight, duties and destination premium. Show non-comparable records separately.
2. **Value-chain margin map:** connect ore/concentrate/pellet/DRI/scrap/energy → billet/slab → HRC/plate/rebar/sections, with route-specific yields and conversion costs. User assumptions must be explicit.
3. **Event-to-exposure graph:** translate a verified event into affected assets, regions, products and channels (supply, demand, energy, logistics, policy), including impact horizon and expiry.
4. **Cross-commodity transmission:** estimate lagged relationships among steel, iron ore, scrap, coking coal, energy, FX and freight; distinguish correlation from causality and re-test after regime shifts.
5. **Supply-demand nowcast:** combine official production/trade releases, exchange offers and transactions, mill outages, inventory proxies and downstream demand indicators, each with a separate freshness SLA.
6. **Decision-grade evidence:** every opportunity has a reproducible snapshot, source-level provenance, counter-evidence, uncertainty, costs, invalidation triggers and model/backtest version.

## Provider qualification gate

No provider becomes a live dependency until the following are recorded:
- Exact endpoint or permitted data-access path, credentials owner and terms/license.
- Product/region/frequency coverage and publication lag.
- Stable series identifiers and unit/currency/Incoterm metadata.
- Backfill depth, revision policy, uptime and rate limits.
- Parser/adapter contract tests and fixture data.
- Data freshness SLA and stale-data behavior.
- Whether data may be stored, shown to users, exported or redistributed.

## Data governance

- Keep raw source observation, normalized observation, benchmark, model estimate and forecast as different record types.
- Store source publication time separately from fetch/ingestion time.
- Do not infer Iran energy prices or mill output from US/global series.
- Do not convert a news mention into a confirmed event without independent corroboration or an explicit analyst review.
- Keep a complete audit trail of event confirmation, product exposure mapping and analyst overrides.
- If source licensing is unknown, restrict it to internal evaluation until clarified.

## Official provider references
- UN Comtrade API: https://comtrade.un.org/en/api-docs
- World Bank Commodity Markets / Pink Sheet: https://www.worldbank.org/en/research/commodity-markets
- EIA Open Data and API v2: https://www.eia.gov/opendata/ and https://www.eia.gov/opendata/documentation.php
- worldsteel data methodology and access: https://worldsteel.org/data/about-our-data/
- worldsteel Steel Data Viewer: https://worldsteel.org/data/annual-production-steel-data/
- USGS Iran Minerals Yearbook: https://www.usgs.gov/centers/national-minerals-information-center/iran
- GDELT 2.0 data documentation: https://www.gdeltproject.org/data.html

