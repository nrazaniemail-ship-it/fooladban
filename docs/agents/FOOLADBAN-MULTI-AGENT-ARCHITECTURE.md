# Fooladban Multi-Agent Collaboration Architecture

**Version:** 1.0.0  
**Status:** Orchestration foundation implemented; specialist adapters progressively integrated  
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
The current deployment remains a modular monolith: existing PWA, Cloudflare Worker API, D1 persistence and source adapters; pure orchestration in core/agent-network.js; existing market-science.js, market-intelligence.js, event intelligence and price-domain engines behind agent adapters. The central Refresh Orchestrator remains the only entry point for startup, scheduled and manual refresh.

Heavy ingestion/model jobs belong in bounded server-side/background work, not synchronous page-load execution. Agent runs should be idempotent and carry runId, snapshotId, dataCutoff, policyVersion and trace metadata as persistence is added.

## 6. Implementation status
Implemented in this phase:
- Declarative agent registry and dependency plan
- Concurrent execution of independent specialist agents
- Immutable context snapshots
- Per-agent status/error trace
- Profile-specific strategy routing
- Evidence provenance/timestamp validation
- Quality-gate and independent-source checks
- Safe NO_SIGNAL fallback
- Automated unit tests

Next phases:
1. Adapt existing market/event/fundamental/forecast engines to specialist contracts.
3. Persist agent runs, evidence links, model versions and snapshots in D1.
4. Add queue-backed execution, retries, cancellation and idempotency keys to central refresh.
5. Add agent health, latency, evidence coverage and disagreement observability.
6. Add human review/approval for high-impact procurement/sales decisions.
7. Add calibrated backtests and profile-specific policy registries before actionable production signals.

## 7. Acceptance criteria
- No decision strategist runs before the quality gate.
- No decision is returned when any required specialist is missing or fails.
- Future or stale evidence is rejected.
- Trader/procurement/industrial-sales routing is explicit.
- A run is inspectable through trace, gate, evidence and policy version.
- Existing app/PWA behavior remains backward-compatible.
