# Fooladban Enterprise Architecture

**Status:** Proposed target architecture and current-state reference
**Audience:** Product and engineering teams, security reviewers, operations, and future contributors
**Scope:** Incremental evolution of the repository; not a claim that target components are already implemented

## 1. Architectural direction

Fooladban is a steel-market monitoring and decision-support product. Its current implementation is a static Persian PWA, a Cloudflare Worker/D1 API, an Android WebView wrapper, and an optional Python bridge for read-only IME access. The enterprise direction is to evolve those components into a secure, tenant-aware modular platform without replacing working market workflows in a big-bang rewrite.

The first target is a **modular monolith**: clear domain modules behind the existing Worker deployment, with server-side workspace ownership, tested API contracts, and controlled database migrations. Queueing, PostgreSQL, object storage, a frontend framework, and separately deployed services are future options, not prerequisites. Introduce them only when security needs, measured load, retention, or release independence justify the operational cost.

### Design principles

1. Preserve existing capabilities: local watchlists, market comparison, source checks, alerts, IME read-only integration, freight/deal tools, TOPSIS, and market-science functions.
2. Make private data ownership and authorization explicit on the server.
3. Separate public/licensed market data from workspace-owned configuration and analysis.
4. Treat each price as evidence with provenance and quality state, not as an unqualified number.
5. Keep observations append-only. Corrections are new, auditable records.
6. Evolve using expand–migrate–contract; support existing clients during transitions.
7. Fail closed on authentication and tenant authorization. Local-only mode remains an explicit independent mode.
8. Do not scale infrastructure speculatively; measure before introducing services or databases.

## 2. Current architecture

The diagram describes observed repository behavior. Dashed components are optional integrations.

```mermaid
flowchart TB
    subgraph Devices["User devices"]
        PWA["PWA<br/>index.html and core JavaScript"]
        BrowserState["localStorage and IndexedDB"]
        Android["Android WebView shell<br/>MainActivity.java"]
        NativeState["SharedPreferences<br/>PriceMonitorWorker.kt"]
    end
    subgraph Static["Static delivery"]
        Pages["GitHub Pages"]
        SW["Service worker<br/>sw.js"]
    end
    subgraph Cloudflare["Cloudflare"]
        API["Steel API Worker<br/>workers/steel-api.js"]
        Auth["Auth and users<br/>workers/auth.js"]
        RBAC["Role matrix<br/>workers/access.js"]
        Adapters["Source adapters<br/>workers/source-adapters.js"]
        D1[("D1<br/>sources, observations, events,<br/>users, audit log")]
        Cron["15-minute Cron trigger"]
        Proxy["Optional price proxy"]
    end
    subgraph Integrations["External integrations"]
        Sources["Allowlisted HTTPS price sources"]
        IMEBridge["Optional Python IME bridge"]
        IME["IME via ime-mcp"]
        Geo["Nominatim / OSRM<br/>freight estimates"]
    end
    subgraph Delivery["GitHub Actions"]
        CI["test.yml<br/>tests + live checks"]
        PagesDeploy["pages.yml"]
        APIDeploy["deploy-api.yml"]
        AndroidBuild["android.yml<br/>manual debug APK"]
    end
    Pages --> PWA
    SW --> PWA
    PWA <--> BrowserState
    Android --> PWA
    Android <--> NativeState
    PWA -->|"Public reads and authenticated requests"| API
    API --> Auth
    API --> RBAC
    API --> Adapters
    API <--> D1
    Cron --> API
    API --> Sources
    PWA -. "Optional proxy fetch" .-> Proxy
    Proxy --> Sources
    PWA -.-> IMEBridge
    IMEBridge --> IME
    PWA -. "Optional freight lookup" .-> Geo
    CI --> API
    PagesDeploy --> Pages
    APIDeploy --> API
    APIDeploy --> D1
    AndroidBuild --> Android
```

### Current implementation facts

- `index.html` contains the application shell, extensive inline CSS, and substantial application/state/API logic.
- `core/*.js` contains vanilla JavaScript domain and UI modules, many attached to globals and DOM events.
- Local browser data is stored under keys including `fooladban.v1` and `fooladban.market-config.v1`; the append-only observation ledger uses IndexedDB with a local-storage fallback.
- `workers/steel-api.js` handles routing, source checks, parsing, persistence, diagnostics, and scheduled ingestion. Auth and source adapters are separate files.
- `workers/schema.sql` defines sources, observations, market events, diagnostics, users, and audit log. Observation update/delete triggers enforce append-only behavior.
- `workers/auth.js` implements PBKDF2-SHA256 password hashes, signed 12-hour sessions, token-version revocation, login lockout, and user/audit endpoints. The legacy `API_TOKEN` is a full-admin service principal.
- Source fetches are restricted to configured HTTPS hosts, redirects are revalidated, timeouts and response-size/content-type limits are applied.
- The scheduled Worker handles due sources serially, with a query limit of 20 per run. It is not a queue-based ingestion system.
- `app/` provides an Android WebView package and WorkManager checks, with its own persisted state and fetching/parsing implementation.
- `bridge/ime_bridge.py` provides an optional read-only HTTP bridge to `ime-mcp`; `bridge/README.md` documents a PolyForm Noncommercial restriction for the imported package.
- `docs/PRODUCT_BLUEPRINT.md` describes future-facing product and architecture ambitions. Those aspirations must not be mistaken for shipped functionality.

## 3. Target architecture

```mermaid
flowchart TB
    subgraph Clients
        Web["PWA<br/>incrementally modularized"]
        Mobile["Android WebView shell<br/>native fallback and notifications"]
        Offline["Local offline cache<br/>IndexedDB/local storage"]
    end
    CDN["GitHub Pages / CDN"] --> Web
    Web <--> Offline
    Mobile --> Web

    WAF["Edge protections<br/>rate limits and request limits"]
    API["Versioned API<br/>modular Worker monolith"]
    Web --> WAF --> API
    Mobile --> WAF

    subgraph Security["Security boundary"]
        Identity["Identity and session validation"]
        Tenant["Workspace context and authorization"]
    end
    API --> Identity --> Tenant

    subgraph Domains["Domain modules"]
        Workspace["Workspace and membership"]
        Catalog["Instrument and source catalog"]
        Market["Market data and observations"]
        Alerts["Alert rules and delivery"]
        Analytics["Market Intelligence Engine"]
        Audit["Audit and administration"]
    end
    Tenant --> Workspace
    Tenant --> Catalog
    Tenant --> Market
    Tenant --> Alerts
    Tenant --> Analytics
    Tenant --> Audit

    subgraph Ingestion["Ingestion pipeline"]
        Scheduler["Due-source scheduler"]
        Queue["Bounded queue<br/>when scale requires"]
        Fetch["Allowlisted fetch adapters"]
        Parse["Parser registry"]
        Validate["Quality and normalization"]
        Review["Retry / needs-review state"]
    end
    Scheduler --> Queue --> Fetch --> Parse --> Validate
    Validate --> Review

    subgraph Data["Persistence"]
        D1[("D1<br/>initial store")]
        Artifacts[("Optional object storage<br/>permitted artifacts")]
        PG[("PostgreSQL<br/>only after measured need")]
    end
    Workspace --> D1
    Catalog --> D1
    Market --> D1
    Alerts --> D1
    Audit --> D1
    Validate --> D1
    Validate -.-> Artifacts
    D1 -. "evidence-based migration if required" .-> PG

    Sources["Approved/licensed price sources"]
    FX["FX inputs with provenance"]
    IME["Optional IME bridge"]
    Fetch --> Sources
    Validate --> FX
    Fetch -.-> IME

    Telemetry["Logs, metrics, traces"]
    Operations["SLOs, alerts, runbooks"]
    API --> Telemetry
    Ingestion --> Telemetry
    Alerts --> Telemetry
    Telemetry --> Operations
    CI["PR CI<br/>no production secrets"] --> Protected["Protected release workflow"]
    Protected --> API
    Protected --> D1
```

The queue, object storage, PostgreSQL, and a dedicated WAF are target options, not current repository capabilities. The first implementation can stay on Cloudflare Workers and D1 while introducing the domain and security boundaries.

## 4. Domain-driven modular architecture

Keep one deployment initially, with explicit modules and dependencies. HTTP handlers translate requests; domain services own rules; repository adapters own D1 or local persistence. Domain modules must not depend directly on DOM, `Request`, D1, or global browser state.

| Domain | Responsibilities | Existing anchors | Target boundary |
|---|---|---|---|
| Identity and access | Authentication, sessions, roles, membership, permission decisions | `workers/auth.js`, `workers/access.js`, `core/admin/access.js`, `core/admin/providers.js` | Server-authoritative identity; tenant membership resolved per request; UI gates are advisory only |
| Workspace | Organization/workspace lifecycle, members, preferences, watchlists, saved scenarios | Currently browser-local in `index.html`, `core/market-config.js`, `core/assistant.js`, `core/spread.js`, `core/topsis.js` | Tenant-owned state with revisioned APIs and offline cache |
| Instrument catalog | Canonical product identity, grade, dimensions, standard, mill, region, quote basis | `core/market-config.js`, `core/price-domain.js` | Canonical instrument IDs; comparison eligibility explicit |
| Source registry | Source ownership/visibility, URL, adapter, terms review, schedule, health | `workers/steel-api.js`, `workers/source-adapters.js`, `core/market-config.js` | Shared approved catalog distinct from workspace-private source configuration |
| Ingestion | Fetch, parse, normalize, plausibility checks, retry, persistence | `workers/steel-api.js`, `workers/source-adapters.js`, `workers/price-proxy.js`, Android worker | One pipeline for scheduled and manual checks; idempotency and bounded concurrency |
| Market data | Immutable raw observation, normalization, freshness, provenance, query/read models | `workers/schema.sql`, `core/price-domain.js`, `core/price-ledger.js` | Observation references instrument, source, parser version, timestamps, and FX snapshot |
| Alerts | Rules, transitions, deduplication, delivery attempts and preferences | `index.html`, `core/spread.js`, `sw.js`, Android worker | Tenant-owned rules; server-side durable delivery and audit |
| Steel Market Intelligence Engine | Comparison, market factors, spread, anomalies, forecasts, backtests | `core/market-science.js`, `core/spread.js`, `core/decision-tools.js`, `core/topsis.js`, `core/trader-toolkit.js`, `core/assistant.js` | Deterministic analytics domain module with quality gates and model evidence |
| IME integration | Read-only bridge, upstream mapping, licensing and health | `core/ime-board.js`, `bridge/ime_bridge.py`, `bridge/README.md` | Optional adapter isolated from core source ingestion; usage must respect license |
| Presentation | PWA navigation, tables/forms/charts, RTL and offline behavior | `index.html`, `core/app-shell.js`, `core/admin/*`, `sw.js` | UI consumes API/domain contracts; local-only mode remains supported |
| Operations and audit | Audit events, health, deployment, telemetry, recovery | `workers/auth.js`, `.github/workflows/*` | Security-relevant audit failures observable; operational signals and runbooks |

## 5. Multi-tenancy and workspace isolation

### Ownership model

Use an explicit division between shared and private data:

- **Shared catalog:** Canonical instruments and source entries deliberately marked public or licensed for shared use.
- **Workspace data:** Watchlists, selected sources, alert rules, user preferences, private source URLs/configuration, saved scenarios, and exports.
- **Market observations:** Shared only where the source terms and product policy allow redistribution. Private-source observations remain workspace-scoped.
- **Identity:** Users can belong to one or more workspaces through a membership table. Role assignment is scoped to a workspace.
- **Audit:** Every tenant operation records workspace, actor, action, resource, and outcome. Do not return another workspace's audit history.

### Current gap

`workers/schema.sql` has no workspace, organization, membership, or tenant identifier. `sources`, `observations`, `market_events`, and `audit_log` are global tables. Public endpoints in `workers/steel-api.js` do not apply tenant filtering. The frontend's primary user data is stored locally, not in server workspace records. RBAC restricts actions by role but does not establish data isolation.

### Target enforcement

1. Resolve an authenticated user and selected workspace from server-side membership data.
2. Never trust a workspace ID from a request body or query without checking membership and permission.
3. Add ownership/visibility columns and tenant predicates to all private-resource reads and writes.
4. Default deny when tenant context or membership is missing.
5. Keep explicitly public routes separate and return only fields approved for public exposure.
6. Add negative tests for cross-tenant list/get/create/update/delete, source checks, alerts, exports, and audit.
7. Backfill existing accounts and data into a documented legacy/default workspace. Do not mark all existing sources public by assumption.
8. Keep unauthenticated local-only PWA mode independent. Signing in must offer an explicit local-data migration/merge rather than silently uploading device state.

## 6. Identity and access management

### Current capabilities

- Roles `admin`, `analyst`, `trader`, and `viewer` are defined in `workers/access.js` and mirrored in `core/admin/access.js`.
- `workers/auth.js` implements password hashing, signed sessions, token-version invalidation, account lockout, first-admin bootstrap, user management, and audit events.
- `core/admin/providers.js` and `core/admin/users-page.js` provide client-side admin screens.
- The legacy `API_TOKEN` is treated as an administrator/service principal.
- The `must_change` flag is stored and exposed, but protected-route enforcement is not currently implemented.
- Session signing can fall back to a value derived from `API_TOKEN` if `SESSION_SECRET` is absent.

### Target requirements

- Keep authorization authoritative on the server.
- Introduce workspace memberships and workspace-scoped roles. Preserve existing role semantics as a starting point; do not expand privilege implicitly.
- Require a dedicated `SESSION_SECRET`; fail closed when it is absent. Define and test rotation behavior.
- Enforce password-change-required state for every protected route.
- Replace the global browser-usable admin token with scoped machine identities. Keep a time-limited compatibility path only where necessary.
- Add distributed login throttling by account and network/source, plus monitoring.
- Use short-lived sessions, revocation, and secure transport. If moving to cookies, implement CSRF protections; if retaining bearer tokens, strengthen CSP and minimize token exposure.
- Redact passwords, session tokens, API tokens, FX secrets, and source credentials from logs.
- Consider OIDC/SAML only when enterprise identity requirements justify it; it is not currently implemented.

## 7. API architecture

### Current API

The Worker exposes `/health`, public reads such as `/public/market`, `/public/sources`, `/public/observations`, `/public/events`, protected source management/check routes, comparison endpoints, diagnostics, and auth/user/audit routes. Route handling and application logic are concentrated in `workers/steel-api.js`; auth is partly separated in `workers/auth.js`.

### Target API

- Keep a modular Worker monolith; separate routers, domain services, and repository adapters.
- Introduce `/v1` APIs for new workspace-aware contracts.
- Keep existing unversioned paths as compatibility adapters until PWA and Android clients migrate.
- Define request/response schemas, pagination, stable error codes, idempotency, and authorization requirements.
- Resolve tenant context on the server.
- Apply request body and query bounds, timeouts, rate limits, CORS allowlists, and output filtering.
- Separate public catalog/market reads from private workspace endpoints.
- Document contracts with OpenAPI or an equivalent machine-readable format and enforce them in tests.
- Do not expose raw source URLs, credentials, audit details, or workspace data through public endpoints.

## 8. Data architecture

### Current persistence

- Cloudflare D1 schema in `workers/schema.sql`: `sources`, append-only `observations`, `market_events`, `d1_diagnostics`, `users`, and `audit_log`.
- Browser local state in `localStorage`, with an IndexedDB observation ledger in `core/price-ledger.js`.
- Android state in `SharedPreferences`; native observations are stored in a bounded JSON ledger.
- No formal migration directory/version table is present in the inspected schema.
- `response_hash` is available on observations, but the current observation write path does not populate it.

### Target logical model

```text
organizations
workspaces
workspace_memberships
users

instruments
sources
workspace_sources
observations
fx_snapshots
market_events

watchlists
watchlist_items
alert_rules
alert_deliveries
saved_scenarios
forecast_runs

audit_log
schema_migrations
```

The model is conceptual, not an implemented schema. Add only entities required by product decisions and migration needs.

### Observation provenance contract

For each accepted quote, preserve as available:

- Source and canonical instrument identity.
- Original raw value, currency, and measurement unit.
- Normalized value and normalization basis.
- Quote/publication time and fetch/record time as distinct fields.
- Parser/adapter name and version.
- FX rate, provider, and timestamp used for normalization.
- Grade/specification, delivery/location, and tax basis used for comparability.
- Payload hash or permitted artifact reference.
- Validation status, quality flags, and rejection reason.

Do not overwrite accepted observations. A correction is a new record with traceable lineage.

### Database evolution

Use numbered immutable migrations and an expand–migrate–contract rollout:

1. Add nullable columns/new tables.
2. Deploy code able to read old and new representations.
3. Backfill existing users/data into the default workspace and verify counts.
4. Dual-read/write only for a bounded transition with explicit consistency checks.
5. Enforce new constraints after backfill and verification.
6. Remove legacy columns/routes only after PWA and Android compatibility is confirmed.

Use D1 initially. Evaluate PostgreSQL for multi-tenant query patterns, history volume, analytics, retention, or transaction needs only after measurement. Do not introduce Redis, a queue, or object storage without an identified need and operational owner.

## 9. Security architecture

### Current positive controls

- HTTPS-only source requests and host allowlisting.
- Redirect revalidation and response content-type/size/time limits.
- Role checks on API routes.
- Password hashing, signed sessions, token revocation, and lockout.
- Append-only D1 observation triggers.
- Minimal permissions are declared on several workflows.

### Priority security gaps

1. **CI credential exposure:** `.github/workflows/test.yml` runs for `pull_request` and includes steps that reference `FOOLADB_API_TOKEN` and invoke live API diagnostics/source checks. Move credentialed checks to protected pushes or manually approved protected environments. PR workflows must have no production secrets.
2. **Global admin token:** `API_TOKEN` grants full admin service access. Replace with scoped service identities and remove from normal browser workflows.
3. **Password reset enforcement:** `must_change` is recorded but not enforced on protected endpoints.
4. **Secret fallback:** session signing can derive its secret from the legacy API token. Require a separate session secret.
5. **Audit failure handling:** `workers/auth.js` suppresses audit write exceptions. Emit structured failure signals and define fail-open/fail-closed policy per action.
6. **No tenant boundary:** RBAC is not tenant isolation. Add server-side tenant scoping before onboarding multiple organizations.
7. **Frontend hardening:** `index.html` and modules use dynamic `innerHTML` in places and rely on inline script/style. Establish a CSP-compatible path, output encoding, and security headers.
8. **Abuse controls:** Login lockout is account-based. Add distributed rate limiting and abuse monitoring.
9. **IME licensing:** `bridge/README.md` documents a non-commercial license constraint. Do not assume commercial deployment or redistribution is permitted.

### Security requirements for every change

- Validate all inputs on the server even if the UI validates them.
- Apply least privilege and deny by default.
- Do not log credentials or personal data unnecessarily.
- Test SSRF boundaries for host, port, redirect, DNS, private IP, timeout, and payload size.
- Respect source terms and access controls; do not bypass authentication, paywalls, CAPTCHAs, or technical restrictions.
- Add authorization and cross-tenant tests for new endpoints before implementation is considered complete.

## 10. CI/CD and deployment architecture

### Current deployment paths

- `.github/workflows/pages.yml` builds a static release bundle and deploys to GitHub Pages.
- `.github/workflows/deploy-api.yml` applies `workers/schema.sql`, deploys the Worker, sets secrets, and runs live verification.
- `.github/workflows/android.yml` is manual and uploads a debug APK.
- `.github/workflows/test.yml` runs syntax/tests, browser smoke checks, and live API/source checks.

### Target workflow separation

1. **PR CI, no secrets:** static checks, unit tests, schema tests, browser tests, security checks, migration validation, and Worker dry run using test fixtures.
2. **Protected integration:** staging API and data only; secrets scoped to the staging environment.
3. **Production deployment:** protected environment, reviewers where appropriate, least-privilege deployment token, migration preflight, deploy, smoke tests, and rollback instructions.
4. **Android release:** signed release artifact, dependency review, Android-specific tests, and provenance; debug packaging remains separate.

Pin third-party Actions to immutable revisions when practical; avoid `latest` dependencies for repeatable CI. Pages deployment should be gated on the appropriate test result. Live source checks must not run on untrusted PR code.

## 11. Steel Market Intelligence Engine architecture

The repository already contains substantial analytics functions; this section formalizes their future boundaries and does not claim a separate deployed service exists.

### Current modules

- `core/price-domain.js`: currency/unit conversion, comparison key and quote grouping.
- `core/source-health.js`: browser-side health evaluation.
- `core/market-science.js`: cleaning, resampling, forecasting, direction skill, anomalies, factors, lead/lag, spreads, timing backtest, and CSV import.
- `core/spread.js`: IME/free-market alignment, spread thresholds, and transition alerts.
- `core/decision-tools.js`, `core/topsis.js`, `core/trader-toolkit.js`, `core/assistant.js`: decision-support and trade calculations.
- `core/admin/science-card.js`, `core/admin/dashboard-pro.js`: analysis and dashboard presentation.

### Target pipeline

```mermaid
flowchart LR
    Obs["Provenanced observations"] --> Eligibility["Eligibility and quality gates"]
    Eligibility --> Normalize["Unit / currency / quote-basis normalization"]
    Normalize --> Compare["Like-for-like market comparisons"]
    Normalize --> Features["Indicators, anomalies, market factors, spreads"]
    Features --> Forecast["Forecast model selection and backtesting"]
    Compare --> API["Versioned intelligence API"]
    Features --> API
    Forecast --> API
    API --> UI["Dashboard, analysis, assistant, reports"]
    Quality["Freshness, parser health, source confidence"] --> Eligibility
    ModelMeta["Model version, horizon, inputs, backtest"] --> Forecast
```

### Target behavior

- Reject or label incomparable quotes; never silently merge different markets, grades, delivery bases, tax bases, currencies, or units.
- Track freshness and source quality alongside values.
- Keep analytics pure and deterministic where possible; separate calculations from UI and network access.
- Use rolling-origin backtests for time series and compare against a naïve baseline.
- Include model version, horizon, training window, sample size, backtest metrics, uncertainty interval, and input-quality context with forecasts.
- Suppress recommendations when history is sparse, stale, anomalous, or weakly validated.
- Maintain decision-support disclaimers; do not portray an uncalibrated score as probability or financial advice.
- Store forecast runs only when reproducibility or audit requirements justify the retention cost.

## 12. Repository evolution guidance

The following is a target structure to adopt gradually, not a request for a wholesale move:

```text
apps/
  pwa/                              # incrementally extracted from index.html
  android/                          # current app/ moved only when useful
packages/
  market-domain/                    # normalization, instrument comparison, quality rules
  market-intelligence/              # forecasts, spreads, backtests
  api-contracts/                    # versioned request/response schemas
services/
  api/
    routes/
    identity/
    tenancy/
    workspace/
    catalog/
    market-data/
    ingestion/
    alerts/
    analytics/
    audit/
    infrastructure/                 # D1, fetch, telemetry adapters
workers/
  migrations/
bridge/                              # optional IME integration
tests/
  unit/
  integration/
  browser/
  security/
  migrations/
docs/
  architecture/
  operations/
```

Keep existing paths and exports working until tests prove each move. A gradual modularization is preferred over moving everything at once.

## 13. Architecture decision gates

- **Tenant model:** Decide shared catalog vs private workspace ownership before introducing tenant IDs; source visibility is not inferred from URL.
- **Identity provider:** Add OIDC/SAML when customer identity requirements exist; current username/password auth is what is implemented.
- **Queue:** Add when serial cron cannot meet documented freshness or retry objectives.
- **PostgreSQL:** Add when measured D1 limits, query patterns, tenant needs, or analytics workload require it.
- **Frontend framework:** Adopt only with a clear maintainability/interaction case and a migration plan preserving PWA and Android behavior.
- **Raw payload storage:** Store only if source terms permit it, and define access and retention.
- **Service extraction:** Extract a separately deployed service only for independent scaling, release cadence, or ownership.
