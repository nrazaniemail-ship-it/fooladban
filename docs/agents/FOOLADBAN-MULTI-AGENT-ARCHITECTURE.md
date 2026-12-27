# Fooladban Multi-Agent Collaboration Architecture

**Version:** 1.0.0  
**Status:** Orchestration runtime and dashboard integrated; external specialist data adapters staged  
**Decision:** Modular-monolith agent network, not distributed microservices

## 1. Product objective
Build a coordinated network of specialist market-intelligence agents. The primary outcome is explainable, evidence-backed trader opportunity discovery. Procurement and industrial-sales decision profiles are first-class from day one and share verified market context without sharing objective functions.

This is an application-level agent network. It does not imply that every specialist is an autonomous LLM. Deterministic domain engines, source adapters, statistical models, and (where approved) language-model assistants may implement individual agent contracts.

## 2. Agent topology
| Agent | Responsibility | Depends on |
|---|---|---|
| Market Context Coordinator | Canonical market, product, units, currency, delivery basis, time cutoff | Input/context |
| Supply Analyst | Production, capacity, inventory, outages, imports/exports, availability | Context |
| Demand Analyst | Consumption, orders, end-market demand, seasonality | Context |
| Cost Analyst | Scrap, DRI, billet, energy, FX, freight, tax and landed cost | Context |
| Cross-Commodity Analyst | Steel/raw-material/energy/FX relationships and lead-lag | Context |
| Event Intelligence Analyst | Detect, deduplicate, verify and map events to products | Context |
| Fundamental Valuation Analyst | Reconcile supply/demand/cost/event evidence and fair-value drivers | Specialist agents |
| Forecast & Scenario Analyst | Forecast ranges, scenarios, uncertainty and invalidation | Fundamental valuation |
| Evidence & Risk Gate | Provenance, freshness, independence, coverage, model validation and risk controls | All analysts |
| Trading Opportunity Strategist | BUY/SELL/HOLD/WATCH/NO_SIGNAL for trader objective | Gate |
| Procurement Strategist | Buy timing, quantity, inventory cover and delivered input cost | Gate |
| Industrial Sales Strategist | Sell timing, quote bands, inventory and margin commitments | Gate |

## 3. Collaboration protocol
Each agent receives an immutable context envelope containing input, completed upstream results, one fixed run cutoff, and the selected profile. Outputs are structured data, never free-form instructions. Evidence items require sourceId and observedAt; adapters should also provide source URL/reference, publication/received times, product exposure, market basis, confidence, and transformation/model version.

The orchestrator validates the profile and creates the dependency plan; runs independent supply/demand/cost/cross-commodity/event agents concurrently; runs valuation and forecast/scenario synthesis after dependencies complete; runs the evidence/risk gate; invokes only the selected profile strategist; and returns trace, errors, rejected evidence, provenance, gate decision and policy version.

Agents do not call each other directly, mutate shared state, or bypass the orchestrator. Communication is through versionable structured contracts and immutable upstream results.

## 4. Decision and safety policy
- Missing, stale, future-dated, untraceable, conflicting or insufficient evidence means NO_SIGNAL.
- Independent source count is not the number of agent outputs; corroborating agents cannot manufacture source independence.
- A quality gate must explicitly return passed=true.
- Trader, procurement and industrial-sales actions use separate policy versions and objective functions.
- A forecast is a scenario, not a fact. Correlation is not causation.
- LLM-extracted news is only a candidate until verified and mapped to product exposure.
- No automatic brokerage execution, order placement or purchase-order submission.
- Current code enforces orchestration and basic provenance/freshness checks. Domain calibration, independent-source graph analysis, backtest registry and full agent adapters remain staged work.

## 5. Runtime architecture
The current deployment remains a modular monolith: existing PWA, Cloudflare Worker API, D1 persistence and source adapters; orchestration in `core/agent-network.js`; dashboard execution and trace in `core/agent-network-ui.js`; confirmed-event validation in `core/event-intelligence.js`; and existing `market-science.js`, `market-intelligence.js` and price-domain engines behind specialist adapters. The central Refresh Orchestrator remains the only entry point for startup, scheduled and manual price refresh. Agent analysis is an explicit dashboard action in this phase.

Heavy ingestion/model jobs belong in bounded server-side/background work, not synchronous page-load execution. Agent runs should be idempotent and carry runId, snapshotId, dataCutoff, policyVersion and trace metadata as persistence is added.

## 6. Implementation status
Implemented in this phase:
- Declarative 12-role agent registry and dependency plan
- Concurrent execution of independent specialist agents with immutable context snapshots
- Per-agent status/error trace and profile-specific strategy routing
- Evidence provenance/timestamp validation, independent-source checks and safe `NO_SIGNAL` fallback
- Strategy execution is blocked when the quality gate rejects or is unavailable
- Dashboard control for running the network and inspecting each product's agent trace
- Confirmed-only event normalization, deduplication, source-trust weighting, product exposure and expiry
- Market valuation consumes only validated, explicitly product-mapped event evidence
- Single fixed professional light theme; theme switching and user color overrides are removed
- Automated unit, browser and smoke tests

### Specialist adapter contract
The dashboard runner accepts specialist packets from `product.agentInputs.<agentId>` or an optional `globalThis.FooladbanAgentInputs[agentId](product)` adapter. The required specialist IDs are `supply`, `demand`, `cost`, `cross_commodity`, and `event`. Each packet must contain an `evidence` array with stable `sourceId` and `observedAt` fields; include `sourceUrl`, product mapping, market basis, units, confidence/quality, and model version wherever available. The cost and cross-commodity adapters may also return normalized `drivers` for the valuation engine. Confirmed event inputs are supplied separately as `product.confirmedEvents` and must satisfy the event contract in `core/event-intelligence.js`.

The supply, demand, landed-cost and cross-commodity adapters are not connected to production feeds yet. The dashboard intentionally reports them as unavailable and blocks decision agents rather than fabricating market evidence. No live event-news feed is claimed until a verified provider and persistence path are configured.

### Next phases
1. Connect the supply, demand, landed-cost and cross-commodity adapters to verified source APIs and D1 snapshots.
2. Add a verified event ingestion, review and persistence workflow.
3. Persist agent runs, evidence links, model versions and immutable snapshots in D1.
4. Add queue-backed execution, retries, cancellation and idempotency keys to the central refresh pipeline.
5. Add agent health, latency, evidence coverage, disagreement and provenance observability.
6. Add human review/approval for high-impact procurement and industrial-sales decisions.
7. Add calibrated backtests and profile-specific policy registries before actionable production signals.

### Evidence ledger implementation (current branch)
- D1 evidence records are append-first and start in `candidate` state; ingestion cannot mark records verified.
- Machine ingestion is restricted to the service API token, validates HTTPS allowlisted source URLs, domain/product/source identity, independent-source group, timestamps, confidence, payload size and numeric values.
- An analyst/admin must review each candidate before it appears in the public verified-evidence read endpoint. Rejections require a reason and reviews are audited.
- This is a persistence and governance foundation, not a claim that external supply/demand/news feeds are already connected. Provider-specific fetch adapters and scheduled collection remain a separate next phase.

## 7. Acceptance criteria
- No decision strategist runs before the quality gate.
- No decision is returned when any required specialist is missing or fails.
- Future or stale evidence is rejected.
- Trader/procurement/industrial-sales routing is explicit.
- A run is inspectable through trace, gate, evidence and policy version.
- Existing app/PWA behavior remains backward-compatible.
