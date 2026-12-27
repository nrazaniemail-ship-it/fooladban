# Fooladban 2.0.0

## User management (Refine pattern, vanilla JS)
- Server: `workers/access.js` (roles admin/analyst/trader/viewer), `workers/auth.js` (PBKDF2-SHA256, 12 h HMAC sessions re-validated per request, lockout after 5 failures, last-admin protection, audit log). Legacy `API_TOKEN` remains a full-access service principal.
- Client providers (`core/admin/providers.js`): auth, accessControl, data, notification, auditLog. Users page with CRUD, bulk actions, role matrix and audit log.
- **UI gating is cosmetic; the Worker enforces roles.** Local mode (no API) has no accounts.
- Deploy: set secrets `API_TOKEN` and `SESSION_SECRET`, apply `workers/schema.sql`, open Users page → "bootstrap first admin" (API token used once).

## Ant Design Pro pattern (dependency-free kit `core/admin/ui-kit.js`)
Grouped side menu + breadcrumb (switchable to top menu), stat cards, ProTable (search, sort, pagination, selection, column settings, CSV export), ProForm drawers, SVG charts. Pro dashboard and products table view.

## Market science (`core/market-science.js`)
Cleaning/resampling, back-tested forecasts with intervals, block-bootstrap direction skill, robust anomalies, PCA market factor, lead–lag, random-timing control, decision advice that refuses when back-tests show no skill (≈14 % false-recommendation rate on simulated random walks). CSV importer for `Date,Region,Product,Currency,Unit,Price`.
Inspired by (ideas re-implemented, no code/data copied): hyunwoomoon1990/steel-scrap-price-prediction (MIT), triciabeaudreau/steel-price-history-analysis, YingXu-swim/TimeSeries_steelPrice_Prediction. Not financial advice.

## Fixes
Hidden nav/bulk-bar CSS, chart "null" text, null-guard in `marketFactor`.
