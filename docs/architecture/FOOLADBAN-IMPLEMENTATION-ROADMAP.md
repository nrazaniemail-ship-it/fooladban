# Fooladban Enterprise Implementation Roadmap

**Status:** Proposed staged delivery plan
**Companion document:** [Enterprise Architecture](FOOLADBAN-ENTERPRISE-ARCHITECTURE.md)
**Approach:** Incremental, reversible changes that preserve working PWA, Android, market-data, and analytics behavior

## 1. Delivery principles

- No big-bang rewrite and no speculative microservices.
- Secure CI and tenant isolation precede multi-organization onboarding.
- Existing local-only mode remains available throughout server-side state migration.
- Treat current D1 data as production evidence: preserve IDs and observation history.
- Prefer additive schema/API changes, feature flags, and compatibility adapters.
- Define and test rollback before production-impacting changes.
- Do not deploy production changes without explicit approval through the protected release process.
- External price sources and the IME integration require policy/licensing review; technical accessibility does not imply redistribution rights.

## 2. Priority overview

| Priority | Outcome | Exit condition |
|---|---|---|
| **P0** | Safe delivery and enforceable identity/tenant boundaries | PR workflow has no production secrets; reset/session policies are enforced; every private API has server-side workspace authorization |
| **P1** | Server-owned tenant data and dependable ingestion | Workspaces sync across devices; observations carry provenance; ingestion is bounded, idempotent, and observable |
| **P2** | Sustainable modularity, analytics governance, and operations | UI/API/domain boundaries are tested; analytics are evidence-based; SLOs, recovery, and scale decisions are measurable |

## 3. Phase plan

### Phase 0 — Secure delivery and authentication baseline

**Priority:** P0

**Objectives**

- Prevent PR-controlled code from running with production credentials.
- Require a dedicated session secret.
- Enforce password-change-required state.
- Reduce dependence on the full-admin legacy API token.
- Make audit write failures observable.

**Source files/modules**

- `.github/workflows/test.yml`
- `.github/workflows/deploy-api.yml`
- `workers/auth.js`
- `workers/access.js`
- `workers/steel-api.js`
- `core/admin/providers.js`
- `tests/auth.test.cjs`
- `tests/api.test.cjs`
- `tests/access.test.cjs`

**Dependencies**

- Protected GitHub environments/secrets and a staging environment.
- Cloudflare token scopes suitable for deployment and service operations.
- Inventory of all current legacy token use.

**Technical implementation strategy**

1. Split PR checks from protected live integration checks. PR CI must have zero production secrets and must use fixtures or staging.
2. Require `SESSION_SECRET` as an independent secret; fail closed if absent.
3. Enforce `must_change` in centralized server authorization, allowing only password change, logout, and session/identity endpoints until completion.
4. Replace the browser-facing global admin token path with scoped machine identities or narrowly scoped service tokens.
5. Add payload-size limits and explicit validation to JSON endpoints.
6. Emit structured audit failure logs/metrics and define action-specific fail-open/fail-closed behavior.

**Security considerations**

- Do not assume fork protections address same-repository PR risks.
- Do not log secrets, password material, or bearer tokens.
- Preserve session revocation and local-only product behavior.
- Add rotation and emergency revocation procedures.

**Testing requirements**

- Static CI check that PR workflows have no production secret references.
- Auth tests for missing secret, `must_change`, expiry, tampering, and revocation.
- Failure-injection test for audit storage errors.
- API authorization and oversized-body tests.

**Technical risks**

- A missing session secret in production could interrupt sign-in.
- Removing the old token too quickly could break legitimate administration or deployment.
- Tightened reset checks may reveal forgotten account recovery flows.

**Migration and rollback strategy**

- Verify and install the dedicated session secret in staging before enforcing it.
- Measure legacy token use, introduce scoped credentials, then revoke the old token.
- Keep an approved previous Worker artifact and documented emergency rollback; do not restore unsafe credential exposure as a routine rollback.

**Acceptance criteria**

- PR jobs cannot access production secrets or invoke production mutation endpoints.
- Missing `SESSION_SECRET` fails closed.
- `must_change` users cannot access protected resources.
- Browser flows never persist a global admin token.
- Audit failures are observable and covered by tests.

**Dependencies for next phase:** P0 auth and CI guardrails must be active before tenant-aware APIs are exposed.

---

### Phase 1 — Workspace model and tenant isolation

**Priority:** P0

**Objectives**

- Add an explicit organization/workspace boundary.
- Scope roles and private data to workspace membership.
- Separate shared/public market catalog data from private customer state.
- Preserve existing accounts/data through a default legacy workspace.

**Source files/modules**

- `workers/schema.sql`
- `workers/auth.js`
- `workers/access.js`
- `workers/steel-api.js`
- `core/admin/access.js`
- `core/admin/providers.js`
- `core/admin/users-page.js`
- `tests/api.test.cjs`
- `tests/auth.test.cjs`
- Proposed `workers/tenancy/*`
- Proposed `tests/security/tenant-isolation.test.cjs`

**Dependencies**

- Phase 0.
- A documented decision on shared source catalog, private source configuration, and data redistribution policy.
- Migration runner and migration tests from Phase 2 should be available before production rollout.

**Technical implementation strategy**

1. Add workspace/organization and membership concepts with role per membership.
2. Define explicit ownership for watchlists, alert rules, settings, saved scenarios, private source configuration, and exports.
3. Mark shared sources and observations explicitly; default ambiguous records to private/default-workspace until reviewed.
4. Derive workspace context from authenticated membership, not unchecked client IDs.
5. Apply tenant predicates in every private-resource query and mutation.
6. Backfill current users and data to a documented default workspace.
7. Retain local-only mode as a device-local workspace that does not upload without user intent.

**Security considerations**

- Deny by default on missing workspace membership.
- Tenant context is immutable after request resolution.
- Public endpoints must return only explicitly shareable rows and fields.
- Audit rows for private changes must be tenant-qualified.

**Testing requirements**

- Cross-tenant denial tests for list/get/create/update/delete, source checks, events, audit, and exports.
- Tests for workspace switching and revoked membership.
- Tests that public data cannot reveal private source URLs or tenant configuration.
- Migration/backfill verification using representative existing records.

**Technical risks**

- Existing sources have no owner/visibility classification.
- A mistaken “all existing data is public” decision would leak customer or source information.
- Changing global source management to workspace management may affect analysts/admins.

**Migration and rollback strategy**

- Add ownership columns/tables first; backfill current records to a single legacy workspace.
- Keep compatibility routes mapped to that workspace for existing clients.
- Roll back by disabling workspace creation or new UI paths, not by dropping ownership columns.

**Acceptance criteria**

- All private endpoints require authenticated workspace membership.
- Automated tests prove cross-tenant access is denied for all resource operations.
- Existing accounts and source records remain reachable in the default workspace.
- Public data classification is explicit and reviewable.
- Local-only mode remains functional without network or login.

**Dependencies for next phase:** Instrument, source, and observation schema changes require this ownership model.

---

### Phase 2 — Versioned migrations and API contracts

**Priority:** P0/P1

**Objectives**

- Replace implicit schema evolution with numbered migrations.
- Establish stable versioned API contracts.
- Add the provenance and integrity fields needed by ingestion and tenant isolation.

**Source files/modules**

- `workers/schema.sql`
- `workers/auth.js` (`ensureSchema`)
- `workers/steel-api.js`
- `.github/workflows/deploy-api.yml`
- `tests/schema_test.py`
- `tests/api.test.cjs`
- Proposed `workers/migrations/*`
- Proposed `tests/migrations/*`
- Proposed `docs/api/openapi.yaml`

**Dependencies**

- Tenant and shared/private data decisions from Phase 1.
- Staging D1 database, representative schema/data fixture, and verified backup.

**Technical implementation strategy**

1. Add a `schema_migrations` ledger and immutable sequential SQL migrations.
2. Keep `schema.sql` as a clean-database bootstrap only during transition; do not silently mix ad hoc schema creation with versioned upgrades.
3. Use expand–migrate–contract:
   - Add nullable fields and new tables.
   - Deploy code that can read both shapes.
   - Backfill in resumable batches.
   - Verify IDs/counts/checksums.
   - Enforce constraints after verification.
   - Remove old paths only after clients migrate.
4. Add provenance: parser/version, quote and fetch timestamps, FX snapshot, quality status, and response hash/artifact pointer where permitted.
5. Preserve append-only triggers; use audited superseding records for corrections.
6. Add `/v1` routes and keep existing paths as compatibility adapters.
7. Contract-test schemas, pagination, errors, authorization, and deprecation behavior.

**Security considerations**

- Migration credentials are production-scoped and protected.
- Avoid logging row contents and source secrets.
- Keep tenant predicates active during backfills and dual reads.
- Retain backups and access controls for data snapshots.

**Testing requirements**

- Migrate empty database and current-schema fixture.
- Upgrade from each supported version.
- Test migration retry, partial failure, and idempotency.
- Verify foreign keys, uniqueness, append-only triggers, and tenant constraints.
- Validate API contracts and compatibility route parity.

**Technical risks**

- D1 migration execution time and DDL limits.
- Incorrect backfill classification or normalized values.
- Old PWA/Android bundles may continue to call legacy routes.

**Migration and rollback strategy**

- Take and verify a pre-migration snapshot.
- Use resumable backfill markers and row-count verification.
- Prefer forward-fix migrations; never drop legacy data during the first rollout.
- Keep old routes/columns until client usage metrics show they can be retired.

**Acceptance criteria**

- Migration state is tracked and deployment halts on failed migration.
- New and existing databases reach the same expected schema.
- Observation history is preserved and remains append-only.
- New API contracts are machine-readable and tested.
- Existing PWA and Android clients continue to function during the compatibility window.

**Dependencies for next phase:** Server-backed state uses versioned workspace APIs and migration-managed tables.

---

### Phase 3 — Server-side workspace state and client synchronization

**Priority:** P1

**Objectives**

- Make signed-in workspace state available across devices.
- Retain offline reading and local-only use.
- Provide explicit and recoverable local-to-cloud migration.

**Source files/modules**

- `index.html`
- `core/market-config.js`
- `core/assistant.js`
- `core/spread.js`
- `core/topsis.js`
- `core/freight.js`
- `core/admin/providers.js`
- `workers/steel-api.js`
- `workers/schema.sql` or migration files
- `tests/browser.smoke.cjs`
- Proposed `workers/workspace/*`
- Proposed `core/api/*`

**Dependencies**

- Phases 1 and 2.
- A conflict policy for simultaneous edits and offline changes.

**Technical implementation strategy**

1. Add versioned endpoints for watchlists, alerts, preferences, saved scenarios, and permitted workspace sources.
2. Introduce frontend repository interfaces for local and server storage.
3. Keep current local storage keys readable; add a migration/merge flow with preview and backup.
4. For signed-in users, use server state as authority and local storage as cache/offline queue.
5. Use revision/ETag or equivalent optimistic concurrency to detect conflicts.
6. Validate all client-synced data server-side; make writes idempotent.
7. Avoid silent local uploads; require user confirmation to migrate local data into a workspace.

**Security considerations**

- Treat cached local state as untrusted.
- Do not store service credentials in browser storage.
- If adopting cookies, add CSRF defenses; if retaining bearer storage, use strict CSP and reduce token lifetime.
- Ensure sync endpoints are tenant-scoped and rate-limited.

**Testing requirements**

- Local-only, signed-in, offline, expired-session, and workspace-switch tests.
- Two-device concurrent edit/conflict tests.
- Migration preview, cancel, merge, retry, and rollback tests.
- Browser tests for permissions and accessible error/status messages.

**Technical risks**

- Duplicate or lost user state during merge.
- Stale offline changes overwriting newer server values.
- Increased API volume from naïve full-state synchronization.

**Migration and rollback strategy**

- Feature flag server writes; begin with read-only shadow sync and diff comparisons.
- Keep local keys and export capability until rollout is complete.
- If write sync fails, switch to local-only writes while preserving queued changes for replay.

**Acceptance criteria**

- A user's watchlists/scenarios are consistent across two devices.
- Local-only behavior remains unchanged when no account/API is configured.
- Offline updates never silently overwrite newer server data.
- Local-to-server migration is user-confirmed, idempotent, and recoverable.

**Dependencies for next phase:** Ingestion ownership, provenance, and customer-specific source configuration must be defined before broad ingestion expansion.

---

### Phase 4 — Unified ingestion and market-data quality

**Priority:** P1

**Objectives**

- Unify manual checks and cron ingestion.
- Improve deduplication, retry behavior, source health, and price quality validation.
- Preserve provenance and source policy.

**Source files/modules**

- `workers/steel-api.js`
- `workers/source-adapters.js`
- `workers/price-proxy.js`
- `workers/schema.sql` and migration files
- `core/source-health.js`
- `core/price-domain.js`
- `core/market-config.js`
- `app/src/main/java/com/fooladban/app/PriceMonitorWorker.kt`
- `bridge/ime_bridge.py`
- `bridge/README.md`
- `tests/source-adapters.test.cjs`
- `tests/api.test.cjs`
- Proposed `workers/ingestion/*`, fixtures, and `tests/ingestion/*`

**Dependencies**

- Phases 1 and 2.
- Source licensing/terms review.
- Representative parser fixtures and staging source allowlist.

**Technical implementation strategy**

1. Build one pipeline: authorize source → validate URL/policy → fetch → parse candidate → validate product/basis → normalize with FX snapshot → append observation/event → update health.
2. Route both `/sources/:id/check` and scheduled checks through that pipeline.
3. Add job ID/idempotency semantics; deduplicate retries and overlapping checks.
4. Record parser version, quote/fetch timestamps, raw value, normalization context, response hash, validation state, and rejection reason.
5. Add bounded per-host concurrency, request budgets, backoff/jitter, and explicit `needs_review`.
6. Begin with bounded Cron/Worker processing. Introduce a queue only if measured freshness or retry requirements exceed this model.
7. Keep IME bridge separate and read-only. Do not use it for commercial distribution without confirming license.
8. Treat Android polling as fallback and deduplicate its observations against server data.

**Security considerations**

- Maintain HTTPS allowlist, redirect revalidation, timeout, size and content-type restrictions.
- Bound regex complexity and parser configuration.
- Never bypass source authentication/paywalls/CAPTCHAs or violate access terms.
- Keep private source credentials out of D1 plaintext and logs.

**Testing requirements**

- Fixture tests for each adapter and source-specific edge cases.
- SSRF and redirect tests for private IP, invalid host, port, redirect, DNS resolution, timeout, and large response.
- Retry/overlap idempotency tests.
- Tests for unknown units/FX, ambiguous specification, stale values, and implausible jumps.
- Load tests at expected source counts and cadence.
- Regression tests for Android and IME data paths.

**Technical risks**

- Stricter validation may reject existing source output.
- Source HTML changes can cause silent parser failures.
- Queueing introduces new cost and operational responsibilities.

**Migration and rollback strategy**

- Start new quality checks in shadow mode, recording rejection reasons without suppressing current published values.
- Compare old/new output per fixture and live staging source.
- Enable enforcement by adapter/source with a feature flag.
- Roll back to prior parser behavior per source while retaining raw candidate/error evidence; never delete appended observations.

**Acceptance criteria**

- Manual and scheduled checks use the same pipeline.
- Retry and overlapping executions do not duplicate observations/events.
- Every published observation has provenance and normalized basis or is explicitly unnormalized.
- Invalid/incomparable candidates are labeled/rejected with a reason.
- Source health distinguishes stale, failed, disabled, and needs-review.
- Per-host limits and source terms are enforced.

**Dependencies for next phase:** Analytics quality gates depend on reliable observation provenance and source health.

---

### Phase 5 — Modularize PWA and Worker by domain

**Priority:** P1/P2

**Objectives**

- Reduce coupling without replacing the current PWA or API.
- Make domain rules independently testable.
- Establish CSP-compatible, safe presentation boundaries.

**Source files/modules**

- `index.html`
- `workers/steel-api.js`
- `workers/auth.js`
- `workers/access.js`
- `workers/source-adapters.js`
- `core/app-shell.js`
- `core/admin/*`
- `core/price-domain.js`
- `core/market-science.js`
- `.github/workflows/pages.yml`
- `tests/browser.smoke.cjs`

**Dependencies**

- API contract and regression tests from phases 2–4.
- Successful local/server state boundary from Phase 3.

**Technical implementation strategy**

1. Extract inline application behavior from `index.html` by responsibility, keeping existing globals/events as temporary adapters.
2. Split Worker routes and application services while keeping `steel-api.js` as composition/entry point.
3. Add repository interfaces for D1 and local storage.
4. Preserve PWA paths and Android asset bundle ordering until smoke tests cover both.
5. Consolidate CSS design tokens gradually; retain the current `core/admin/ui-kit.js` as prior art.
6. Replace dynamic HTML interpolation with safe DOM/text APIs and gradually enforce CSP.
7. Use the target repository layout in the architecture document only as code is moved; no bulk move is required.

**Security considerations**

- Output-encode untrusted names, source errors, and imported data.
- Add CSP in report-only mode before enforcement; account for inline scripts/styles and approved font/network hosts.
- Do not add third-party runtime dependencies without license, security, and maintenance review.

**Testing requirements**

- Existing Node suite, API contracts, and schema suite.
- Browser smoke tests on supported mobile and desktop viewports.
- Accessibility tests for keyboard use, labels, contrast, and reduced motion.
- CSP report-only telemetry and Pages/Android asset bundle smoke tests.

**Technical risks**

- Script ordering changes can break dynamically mounted UI modules.
- CSP can block existing inline or external integrations.
- Android copies the web bundle at build time and may drift from Pages.

**Migration and rollback strategy**

- Extract one module at a time with compatibility exports.
- Keep the previous HTML and asset set available as the release rollback artifact.
- Use CSP report-only before enforcement and address violations incrementally.

**Acceptance criteria**

- Core workflows are no longer embedded in the HTML entry file.
- Worker route composition is separated from domain and persistence logic.
- PWA and Android smoke tests pass from their packaged asset sets.
- Existing local storage keys remain readable until tested migration.
- CSP enforcement introduces no unexplained violations.

**Dependencies for next phase:** Analytics changes must consume normalized/provenanced domain data rather than UI-owned state.

---

### Phase 6 — Govern market intelligence and forecasting

**Priority:** P2

**Objectives**

- Preserve the existing market-science, spread, and decision-support functions.
- Surface source quality and comparability to users.
- Make forecasts reproducible and avoid unsupported advice.

**Source files/modules**

- `core/market-science.js`
- `core/spread.js`
- `core/decision-tools.js`
- `core/topsis.js`
- `core/trader-toolkit.js`
- `core/assistant.js`
- `core/admin/science-card.js`
- `core/admin/dashboard-pro.js`
- Market-data schema and ingestion modules

**Dependencies**

- Phase 4 provenance/quality state.
- Adequate history and agreed forecast evaluation policy.

**Technical implementation strategy**

1. Keep analytics as deterministic pure functions where possible.
2. Attach model version, horizon, training period, sample count, backtest metrics, baseline result, and uncertainty interval.
3. Gate analytics on freshness, comparability, FX basis, and source quality.
4. Use rolling-origin time-series backtests, not random splits.
5. Persist forecast runs only where reproducibility, enterprise audit, or product use justifies it.
6. Keep TOPSIS, freight, trade calculations, and forecasts as decision support; do not market an uncalibrated score as a probability.

**Security considerations**

- Saved analysis and scenarios are workspace-owned.
- Validate imported CSV and user-provided calculations.
- Do not expose another workspace's source or saved-analysis data.
- Make limitations and input assumptions visible.

**Testing requirements**

- Deterministic model/unit tests and rolling-origin tests.
- Sparse, stale, anomalous, incomparable, and missing-FX cases.
- Recommendation suppression when evidence is inadequate.
- UI tests that verify model metadata, quality warnings, and disclaimers.

**Technical risks**

- Changes to advice may influence purchasing decisions.
- Model performance can degrade across market regimes.
- More persisted analytics increase storage and audit requirements.

**Migration and rollback strategy**

- Run new analytics in shadow mode and compare outputs.
- Version model outputs and retain prior model behavior during rollout.
- Disable the new model behind a flag without removing source observations or saved scenarios.

**Acceptance criteria**

- Each forecast includes reproducible model/evidence metadata.
- Weak or incomparable data results in “insufficient evidence,” not a recommendation.
- Backtests compare with a naïve baseline and report sample size.
- Existing spread, freight, TOPSIS, and assistant workflows remain available.

**Dependencies for next phase:** Operational SLOs and capacity tests require instrumented API and ingestion paths.

---

### Phase 7 — Operational resilience and evidence-based scaling

**Priority:** P2

**Objectives**

- Make reliability, freshness, and ingestion health measurable.
- Define backup, restore, rollback, and incident response.
- Decide whether to add queue, PostgreSQL, object storage, or more services from evidence.

**Source files/modules**

- `workers/steel-api.js`
- `workers/auth.js`
- `workers/schema.sql` and migrations
- `.github/workflows/test.yml`
- `.github/workflows/deploy-api.yml`
- `.github/workflows/pages.yml`
- `.github/workflows/android.yml`
- `README.md`
- `docs/PRODUCT_BLUEPRINT.md`
- Proposed `docs/operations/*` and telemetry modules

**Dependencies**

- Secure deployment controls from Phase 0.
- Metrics, source/job IDs, and migration framework.
- Defined availability and freshness objectives.

**Technical implementation strategy**

1. Instrument API latency/error rate, source freshness, parser success, ingestion retries/backlog, notification delivery, auth abuse, and audit failures.
2. Use request IDs, workspace IDs, source IDs, and job IDs; redact secrets and sensitive payloads.
3. Define SLOs and alert thresholds.
4. Write runbooks for upstream outage, D1 failure, bad parser release, secret rotation, migration failure, and restoration.
5. Verify backups and practice restore.
6. Capacity-test Worker/D1 and serial cron; adopt a queue, PostgreSQL, or separate services only where tests show a limitation.
7. Add Android release signing, Android-specific tests, and closed-app notification verification before enterprise distribution.

**Security considerations**

- Restrict audit, telemetry, and backup access.
- Apply retention limits to logs and market data.
- Keep tokens and personal information out of telemetry.
- Ensure rollback does not silently reverse an incompatible schema.

**Testing requirements**

- Load/soak tests at documented source and tenant volumes.
- Failure injection for D1, upstream timeouts, retry backlog, and notification provider errors.
- Backup restore and deployment rollback exercises in staging.
- Android release artifact, signing, and notification tests.

**Technical risks**

- Telemetry and queues increase operating cost and on-call complexity.
- Overly aggressive retention can remove required market history.
- D1-to-PostgreSQL migration can affect query semantics and cost.

**Migration and rollback strategy**

- Add telemetry without changing product behavior first.
- Keep the existing Cron/Worker path available as fallback if a queue is introduced.
- Use dual-read/compare before database cutover; preserve D1 snapshots and a verified backout path.
- Stop scaling work if expected usage does not justify additional infrastructure.

**Acceptance criteria**

- SLOs and alert thresholds are published and tested.
- Operational dashboards identify stale sources and failed jobs.
- Restore and rollback are rehearsed.
- Capacity benchmarks document supported source/tenant volume and D1 decision thresholds.
- Android release behavior is validated independently.

## 4. Dependency map

```mermaid
flowchart LR
    P0["Phase 0<br/>secure CI and auth"] --> P1["Phase 1<br/>tenant/workspace isolation"]
    P1 --> P2["Phase 2<br/>migrations and API contracts"]
    P2 --> P3["Phase 3<br/>server-side state"]
    P2 --> P4["Phase 4<br/>unified ingestion"]
    P3 --> P5["Phase 5<br/>modularize clients/API"]
    P4 --> P5
    P4 --> P6["Phase 6<br/>market intelligence governance"]
    P5 --> P7["Phase 7<br/>operations and scaling"]
    P6 --> P7
```

Phase 2 should begin its migration tooling in parallel with Phase 1 planning, but production schema changes must follow the ownership decision. Phase 3 and Phase 4 may proceed in parallel after the common tenant model and migration safeguards are established.

## 5. P0, P1, and P2 release gates

### P0 gate — Safe to build tenant features

- PR workflow has no production secrets or production mutation calls.
- Dedicated session secret is mandatory.
- `must_change` is enforced.
- Legacy API token use is scoped and measured.
- Tenant/workspace model and public/private classification are agreed.
- Cross-tenant authorization tests exist before multi-tenant release.

### P1 gate — Safe to onboard multiple workspaces

- Existing data is assigned to a documented legacy/default workspace.
- Private workspace state persists server-side and syncs across devices.
- API compatibility and schema migrations are tested.
- Manual and scheduled source checks use the same idempotent pipeline.
- Observation provenance and quality states are present.
- Source terms/licensing are reviewed.

### P2 gate — Enterprise operations and analytics maturity

- Domain boundaries are reflected in tested modules.
- Forecasts report model evidence and suppress weak-evidence outputs.
- SLOs, dashboards, runbooks, backup, and restore are tested.
- Scaling changes are justified by capacity tests.
- Android enterprise release process is signed and tested if distributed.

## 6. Global migration and rollback rules

1. **Additive first:** New columns, tables, and routes precede code that requires them.
2. **Compatibility period:** Old PWA and Android clients continue to function through adapters.
3. **Measure before contract:** Record usage of old endpoints and data shapes before removal.
4. **Preserve evidence:** Never rewrite or delete immutable observations as part of application migration.
5. **Feature gate:** Tenant writes, server sync, stricter parsing, and new analytics are individually controllable.
6. **Forward repair:** Prefer corrective migrations over destructive rollback. Restore backup only under an incident procedure.
7. **Explicit approval:** Production deployments and production schema changes require approval; this roadmap does not authorize deployment.
8. **No hidden fallback:** On error, return an explicit error/state; do not represent stale or rejected data as live.

## 7. Definition of Done

A phase or change is complete only when all relevant criteria are met:

- Existing business flows are preserved or have an approved, tested replacement.
- New private routes enforce server-side tenant membership and authorization.
- API contracts and migration behavior are tested.
- Observation provenance, source freshness, and comparison eligibility are explicit.
- Unit, API, schema/migration, browser, security, and applicable Android tests pass.
- PR CI has no production secrets; production release runs through a protected process.
- Changes include logging/metrics and operational instructions where behavior affects reliability.
- Rollback, feature-disable, and data preservation behavior are documented and verified.
- Documentation distinguishes implemented behavior from target architecture.
- No production deployment occurs without explicit approval.
