---
name: fooladban-multi-agent-network
description: Design, implement, orchestrate, test, and evolve Fooladban's coordinated specialist-agent network for steel-market intelligence, trader opportunity discovery, procurement, and industrial sales.
---

# Fooladban Multi-Agent Network Skill

## Mission
Build an explainable, evidence-first collaboration network. Trader opportunity discovery is the primary outcome. Procurement and industrial sales must remain first-class profiles from day one.

## Required architecture
Read:
- docs/agents/FOOLADBAN-MULTI-AGENT-ARCHITECTURE.md

Use a modular monolith and the current PWA, Cloudflare Workers, and D1 stack. Do not introduce microservices, new databases, or a frontend rewrite without measured need and an explicit migration plan.

## Agent roles
1. Market Context Coordinator
2. Supply Analyst
3. Demand Analyst
4. Cost and Landed-Cost Analyst
5. Cross-Commodity Analyst
6. Event Intelligence Analyst
7. Fundamental Valuation Analyst
8. Forecast and Scenario Analyst
9. Evidence and Risk Gate
10. Trader Opportunity Strategist
11. Procurement Strategist
12. Industrial Sales Strategist

The dependency graph and structured message contract are defined in the architecture document and implemented by core/agent-network.js. Dashboard execution and trace are exposed by core/agent-network-ui.js. Confirmed-only event validation is implemented in core/event-intelligence.js.

## Collaboration rules
- Agents communicate only through immutable, structured orchestrator context.
- Independent specialists may execute concurrently; synthesis and decisions must respect dependency order.
- Every evidence item requires a stable source identifier and a valid observation timestamp. Preserve URL/reference, received/published times, product mapping, market basis, confidence and model version whenever available.
- Agent count does not equal independent evidence count.
- The quality gate must explicitly pass before a profile strategist can run.
- Any missing, stale, future, conflicting, or untraceable critical evidence returns NO_SIGNAL / review-required.
- Keep objective functions and policy versions separate by profile.
- LLM output is untrusted candidate data until validated by deterministic domain rules.
- Never execute trades, place orders, or submit purchase orders automatically.

## Current adapter readiness
The dashboard network runner accepts verified domain packets through `product.agentInputs` or the optional `FooladbanAgentInputs` adapter registry. Supply, demand, landed-cost, and cross-commodity agents remain unavailable until their source adapters provide evidence-bearing packets. Do not fabricate these packets. The quality gate must reject incomplete coverage and the decision layer must not execute after rejection.

The web app uses one fixed professional light theme. Do not reintroduce dark-mode toggles or per-user theme color overrides unless the product owner explicitly requests a new design decision.

## Implementation discipline
- Inspect existing domain engines before adding a new agent.
- Prefer adapters around existing modules over duplicated logic.
- Keep agents pure where possible; isolate network and persistence I/O in adapters.
- Make refresh/run jobs idempotent, bounded, observable and cancellable.
- Record run ID, snapshot ID, data cutoff, policy/model versions and trace.
- Add tests for dependency ordering, concurrency, failures, stale/future evidence, gate rejection and profile routing.
- Update the PWA service-worker cache version and precache list whenever new runtime modules are introduced.
- Never claim production deployment without verifying the successful deployment run and deployed commit.
