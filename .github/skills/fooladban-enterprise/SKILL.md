---
name: fooladban-enterprise
description: Apply Fooladban's approved enterprise architecture when planning, implementing, testing, reviewing, or documenting repository changes. Use for changes to the PWA, Cloudflare Workers/D1, authentication, tenant isolation, market-data ingestion, analytics, Android wrapper, CI/CD, or architecture documentation.
---

# Fooladban Enterprise Engineering Skill

## Mission

Evolve Fooladban into a secure, tenant-aware steel-market intelligence platform through small, reversible changes. Preserve working product behavior and avoid big-bang rewrites. Use the repository's actual implementation as the source of truth; do not claim that a target capability exists until code and tests demonstrate it.

The approved architecture and delivery plan are:

- `docs/architecture/FOOLADBAN-ENTERPRISE-ARCHITECTURE.md`
- `docs/architecture/FOOLADBAN-IMPLEMENTATION-ROADMAP.md`

Read the relevant sections before changing architecture, data ownership, API, authentication, ingestion, analytics, database, or deployment behavior. If source code conflicts with the documents, identify the discrepancy and follow the user's request and repository reality; do not silently change the architecture.

## Repository context

The current repository includes:

- A static Persian RTL PWA with substantial inline application logic in `index.html`.
- Vanilla JavaScript modules under `core/`, including domain normalization, market science, source health, PWA shell, admin UI, IME, spread, and trade tools.
- A Cloudflare Worker API in `workers/steel-api.js`, with auth in `workers/auth.js`, role policy in `workers/access.js`, parser adapters in `workers/source-adapters.js`, an optional proxy in `workers/price-proxy.js`, and D1 schema in `workers/schema.sql`.
- A local browser state model using `localStorage` and IndexedDB; Android has a separate WebView/WorkManager path and SharedPreferences state.
- An optional read-only IME bridge in `bridge/ime_bridge.py`; the bridge documentation describes a non-commercial restriction for the imported `ime-mcp` package.
- GitHub Actions for tests, Pages, API deployment, and manual Android debug packaging.

The following are **target capabilities, not current facts** unless code proves otherwise: tenant/workspace isolation, server-owned watchlists, versioned API contracts, migration runner, queue-based ingestion, PostgreSQL, object storage, OIDC/SAML, model registry, and production observability platform.

## Required working method

### 1. Inspect before editing

- Check the worktree and current branch before making changes. Preserve all user changes; never reset or discard them.
- Read applicable repository guidance and inspect the touched modules, callers, tests, schema, and workflows.
- Search for existing patterns before introducing a new helper, dependency, API route, storage mechanism, or policy.
- Trace the relevant behavior through client, API, persistence, and deployment paths where applicable.
- State assumptions when a design choice is not decided. Ask the user when behavior, tenant ownership, data visibility, source licensing, or compatibility has multiple reasonable interpretations.

### 2. Preserve business functionality

Do not remove or regress working flows without explicit approval. Depending on the change, preserve:

- Local-only mode and local storage compatibility.
- Persian/Arabic numeral parsing and RTL presentation.
- Currency and unit conversion, including IRT/IRR and tonne/kilogram.
- Separation of Iranian and global markets and like-for-like comparison.
- Source health, source attribution, price history, and append-only observations.
- PWA offline caching and notification behavior.
- Android WebView assets, background fallback checks, and notification paths.
- IME as a read-only optional integration and its documented license boundary.
- Spread analysis, freight/trade tools, TOPSIS, and market-science behavior.

Prefer adapters, feature flags, and compatibility windows over replacing public paths, local storage keys, parsers, or client contracts.

### 3. Enforce tenant isolation and authorization

- Treat role checks in `core/admin/access.js` as presentation only. The server is authoritative.
- Resolve a workspace from a validated user membership; never trust a caller-supplied tenant/workspace ID without checking membership.
- Deny by default when identity, workspace, membership, or permission is absent.
- Apply tenant predicates to every private-resource read, write, source check, export, alert, and audit query.
- Keep public/shared market data explicitly classified. Do not assume an existing source or observation is public.
- Add negative cross-tenant tests for every new or changed endpoint.
- Never expose password hashes, tokens, private URLs, private source configuration, or another workspace's audit data.
- Enforce account state such as `active`, token revocation, and password-change-required on every protected route.
- Do not introduce a client-held global administrator token. Prefer scoped service identities.

### 4. Protect API and session boundaries

- Validate and bound every API input server-side; client validation is not security.
- Preserve HTTPS, allowlists, redirect validation, request timeouts, response-size/content-type limits, and explicit error handling for source fetches.
- Apply rate limits to authentication and mutation endpoints.
- Avoid broad catches, silent fallback, or success-shaped error responses.
- Never log passwords, bearer tokens, API secrets, private source credentials, or unnecessary personal data.
- Require a dedicated session signing secret; do not derive it from a general-purpose admin token.
- If adding cookie sessions, implement CSRF protection; if retaining bearer tokens, account for same-origin script exposure and CSP.
- Maintain stable API error codes and compatibility adapters while clients migrate.

### 5. Make steel market data trustworthy

Every ingestion change must consider:

- Source ownership and permission.
- URL allowlist, HTTPS, redirects, private IP/SSRF defenses, timeout, response size, content type, and host limits.
- Parser mode and version; fixture-based parser tests.
- Product key/instrument, grade, dimensions, market, delivery, tax/VAT basis, currency, and measure unit.
- Source quote time vs fetch/record time.
- FX rate, provider, timestamp, and normalization method.
- Freshness, duplicate handling, plausibility, and quality/rejection reason.
- Source terms and licenses. Technical access does not imply redistribution rights.

Do not silently compare unlike products, markets, units, currencies, tax bases, or delivery bases. Do not call stale, unverified, or rejected data “live.” Keep observations append-only; correct data with a traceable new record rather than mutating history.

Manual and scheduled checks should use the same validation and persistence pipeline. Retries must be idempotent. Keep Android polling a fallback and avoid duplicate observations between device and server.

### 6. Use safe database evolution

- Never modify production schema through ad hoc SQL outside the repository's approved migration process.
- Add numbered, immutable migrations when the migration system is established; until then, follow the current repository's tested schema deployment path and call out the migration-system gap.
- Use expand–migrate–contract: add fields/tables, deploy compatible code, backfill, verify, enforce constraints, then retire old representations.
- Test migrations against both an empty database and a representative copy of the current schema.
- Preserve existing D1 rows and append-only triggers. No destructive migration without explicit approval, backup, verification, and rollback plan.
- Do not assume D1 must be replaced. Recommend PostgreSQL, a queue, object storage, or Redis only with measured requirements and operational ownership.

### 7. Keep analytics honest and reproducible

- Keep calculations deterministic and separate from UI/network code where practical.
- Preserve the existing `core/market-science.js`, `core/spread.js`, `core/topsis.js`, `core/decision-tools.js`, `core/trader-toolkit.js`, and `core/assistant.js` behavior unless a requested change requires otherwise.
- Forecast changes must report model/version, horizon, sample/training window, baseline comparison, backtest metrics, and uncertainty where applicable.
- Use time-aware rolling backtests, not random splits for time series.
- Suppress recommendations for insufficient, stale, anomalous, or incomparable data.
- Keep disclaimers and do not represent uncalibrated metrics as probabilities or financial advice.

### 8. Test before proposing changes

Write or update focused tests before proposing a behavioral change. Select the smallest relevant test set, then run broader checks when shared behavior is affected.

Repository checks include:

- `npm test`
- `python3 tests/schema_test.py`
- `python3 tests/check_ui.py`
- `python3 -I bridge/test_bridge.py`
- Browser smoke tests in `.github/workflows/test.yml` (`tests/browser.smoke.cjs`, `tests/ime.smoke.cjs`, `tests/spread.smoke.cjs`)
- Worker syntax/dry-run checks and Android build checks where affected

Tests should cover relevant success, denial, invalid input, failure, retry, and compatibility cases. Tenant-aware work requires cross-tenant negative tests. Migration work requires upgrade tests. Ingestion work requires source fixtures and SSRF/timeout/size checks. Do not claim a check passed unless it was run and its result observed. Do not run live production checks as part of ordinary PR validation.

### 9. Secure CI/CD and deployment

- PR workflows must not receive production secrets or call production mutation endpoints.
- Separate no-secret PR CI from protected staging/live checks.
- Use protected environments and least-privilege credentials for deployment and migration.
- Gate Pages/API releases on the required tests.
- Keep Android debug packaging distinct from signed release distribution.
- Do not deploy production changes, execute production migrations, rotate production secrets, or invoke live production operations without explicit user approval.
- A user's request to implement code is not, by itself, permission to deploy.

### 10. Branch and pull request discipline

- Work on an isolated feature branch; do not change or commit directly on `main`.
- Keep the patch scoped to the user's request. Do not include unrelated cleanup.
- Before opening a pull request, inspect repository PR templates and follow the template.
- Summarize behavior changes, security/data implications, migrations, tests run, and rollback plan in the PR.
- Do not commit or open a PR unless the user asks for it or the active task explicitly requires it.
- Do not merge or deploy without explicit approval.

## Change completion checklist

Before handing off a code change, verify all applicable items:

- [ ] The change follows the approved architecture or explicitly records a justified deviation.
- [ ] Existing business flows and backward compatibility are preserved.
- [ ] Private data is tenant-scoped server-side; cross-tenant tests pass.
- [ ] Authentication, role checks, validation, and secret handling are server-enforced.
- [ ] Market data has clear source, quote/fetch timestamps, normalization basis, and quality state.
- [ ] Database changes use tested, reversible migration steps.
- [ ] Focused tests were added before proposing new behavior and relevant checks were run.
- [ ] PR CI requires no production credentials.
- [ ] Operational errors are surfaced through repository-standard responses/logging; no silent fallback.
- [ ] Deployment, production migration, and secret changes have not been performed without explicit approval.
- [ ] The handoff accurately reports tests, limitations, and remaining work.
