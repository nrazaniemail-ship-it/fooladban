# Fooladban — React 19 Enterprise UI & Steel Forecasting Architecture

**Status:** Architecture baseline / phased migration proposal  
**Target:** Preserve the existing PWA, Android WebView bridge, Cloudflare Worker + D1 API, immutable price ledger, and current light visual system while introducing a typed React application and a governed forecasting workbench.

## 1. Decisions

### Frontend platform
- **React 19 + TypeScript** is the UI runtime and application language.
- **Refine** owns resource-oriented CRUD, filters, pagination, mutations, access-aware actions, and enterprise data workflows.
- **Ant Design** supplies the enterprise component system, forms, tables, feedback, navigation primitives, and design tokens.
- **TanStack Query** is the server-state/cache/invalidation layer. Use the QueryClient integrated by Refine; do not create a second competing cache.
- **React Router** owns route definitions, nested layouts, route guards, deep links, and browser history.
- **Vite** is the build tool for the React application. It emits a static bundle suitable for GitHub Pages and the existing Android WebView.

### Migration strategy
Use a **strangler / route-by-route migration**, not a rewrite-in-place:
1. Keep the current vanilla JS application and its production entry point operational.
2. Introduce a separate typed React application under `frontend/` with its own Vite build.
3. Reuse the current Worker API, D1 data model, source adapters, authentication, and domain rules through typed API adapters.
4. Migrate one route/module at a time; retain legacy screens until the React equivalent passes parity and regression checks.
5. Switch the production entry only after the new static bundle passes build, browser, PWA, API-contract, and Android bridge compatibility checks.
6. Keep rollback to the last static release possible.

Do not attempt to mount React over the existing DOM before route ownership, lifecycle, and event-handler boundaries are explicit.

## 2. Target repository structure

```text
frontend/
  index.html
  vite.config.ts
  tsconfig.json
  src/
    app/
      App.tsx
      router.tsx
      providers.tsx
      access-control.ts
      query-client.ts
    layouts/
      AppLayout.tsx
      AuthLayout.tsx
    pages/
      dashboard/
      market/
      products/
      sources/
      history/
      forecasting/
      opportunities/
      procurement/
      industrial-sales/
      events/
      administration/
      settings/
    resources/
      products/
      sources/
      observations/
      evidence/
      forecasts/
      market-events/
      users/
    services/
      api-client.ts
      auth-provider.ts
      data-provider.ts
    domain/
      market.ts
      price.ts
      forecast.ts
      evidence.ts
    components/
      charts/
      data-quality/
      forecast/
      market/
    theme/
      tokens.ts
      fa-IR.ts
      rtl.ts
    bridge/
      android-bridge.ts
    tests/
workers/
  steel-api.js
  source-adapters.js
  evidence.js
  schema.sql
core/                 # legacy runtime retained during migration
docs/
  architecture/
```

The exact folder boundaries may evolve, but domain logic must not be embedded in page components.

## 3. Application composition

### Providers
Compose the app once at the root:
- React StrictMode
- Refine with the React Router integration
- Refine Ant Design UI integration
- Refine dataProvider backed by the existing REST Worker
- Refine authProvider backed by the existing session/token endpoints
- Refine accessControlProvider mapped to existing roles and resource permissions
- A single TanStack Query client configured for bounded retries, stale times, focus refetching, and mutation invalidation
- Ant Design `ConfigProvider` with Persian locale, RTL direction, and the fixed professional light theme

### API and resource contracts
Create typed resource adapters for:
- `products`
- `sources`
- `observations`
- `market-events`
- `evidence`
- `forecasts`
- `users` and `audit-log`

The frontend must not talk directly to D1. All reads and writes go through the Worker API. Keep authorization checks server-side; hiding a button is not authorization.

Use explicit DTOs and runtime validation at API boundaries. Preserve the existing append-only observation ledger and candidate/verified/rejected evidence lifecycle. A quote, news item, or model output must not become verified evidence merely because it was fetched.

### Cache and mutation policy
- Use query keys scoped by resource, filters, market, product, and date range.
- Invalidate only affected resource families after a mutation.
- Do not optimistically mutate append-only observations or evidence verification state unless the server confirms the result.
- Treat refresh as a single-flight operation across manual and scheduled triggers.
- Surface source timestamp, freshness, source identity, unit, currency, and market basis beside every price.

## 4. Enterprise UI system

- Fixed light theme; no dark/system theme selector.
- Persian RTL layout, responsive desktop/tablet/mobile breakpoints.
- Consistent Ant Design tokens for page background, cards, borders, typography, spacing, status colors, and focus rings.
- Financial terminal information hierarchy: key metrics first, filters and context next, then tables/charts and detailed evidence.
- Dense tables must retain readable row height and support mobile card/scroll modes.
- All chart series must expose units, time range, source, and missing-data gaps.
- Color must not be the only carrier of positive/negative/alert state.
- Respect reduced motion and keyboard navigation.
- Do not introduce fake sample prices in production views. Clearly label fixtures and demo data.

## 5. Forecasting and market-science workbench

The three reference repositories contribute methods and dashboard patterns, not production data guarantees.

### 5.1 Historical price intelligence
Inspired by `steel-price-history-analysis`:
- Multi-region / multi-market price history with product and grade filters.
- Comparable price basis only: currency, unit, VAT/tax, delivery, grade, dimensions, and market must be normalized or shown as non-comparable.
- Absolute change, percentage change, market spread, and cross-market spread history.
- Event annotations on time-series charts.
- Scrap-to-finished-steel lead/lag analysis as a hypothesis to test, not a hard-coded 4–6 week rule.
- Data import pipeline for licensed historical CSV/report data with provenance and rights metadata.

Reference data in that repository is historical and US/global-market specific. It must not be presented as live Iranian market data or copied into production without checking source licensing and units.

### 5.2 Scrap price direction and explainability
Inspired by `steel-scrap-price-prediction`:
- Separate text/news and structured-market feature branches.
- News relevance screening and source-level deduplication before sentiment/event features are built.
- Candidate model family: title/body CNN feature extractors plus LSTM/BiLSTM structured time-series branch; compare with XGBoost/LightGBM, sentiment/lexicon baselines, ARIMA, and suitable time-series models such as PatchTST/TFT/TimesNet when data volume justifies them.
- Horizon-specific direction targets (up/down) and price-delta targets.
- Explainability: feature attribution (Integrated Gradients / Expected Gradients where applicable), permutation importance, branch ablation, and faithfulness tests.
- News keep-ratio/relevance can be a feature only when the news corpus and licensing permit its use.
- No copying of the reference repository's commercially licensed Korean news corpus.

### 5.3 Statistical time-series analysis
Inspired by `TimeSeries_steelPrice_Prediction`:
- PCA for exploratory dimensionality reduction and correlated indicator inspection.
- K-Means for anomaly candidates; every candidate must be reviewed against source, unit, timestamp, and market context before exclusion.
- SARIMA for seasonal baseline forecasts.
- Compare seasonal naive, naive/drift, ETS, SARIMA, gradient-boosted lag models, and deep models before selecting a production champion.
- Preserve anomaly flags and raw observations; never delete or rewrite original observations.

### 5.4 Forecast governance
Every model run must record:
- model name/version and hyperparameters
- target product/grade/market/unit
- feature set and source provenance
- training window and cutoff timestamp
- forecast horizons and generated timestamp
- walk-forward evaluation window and metrics
- baseline comparison and champion-selection reason
- point forecast plus calibrated interval/quantiles when available
- explanation artifacts and known limitations

Validation requirements:
- Strict chronological splits and rolling-origin / walk-forward evaluation; never random-split time series.
- Fit scalers, imputers, feature selection, and encoders only on the training fold.
- No future publication timestamps or revised data leaking into past features.
- Report MAE, RMSE, sMAPE (only where mathematically suitable), directional accuracy, and interval coverage/width.
- Keep a naive or seasonal-naive benchmark mandatory.
- Reject model promotion if it does not beat the baseline consistently or if evidence freshness/coverage fails.
- Forecasts are decision support, not guaranteed prices or investment instructions.

### 5.5 Forecast API and persistence
Add a migration (do not edit deployed D1 schema ad hoc) for forecast runs, model registry, evaluation metrics, and feature provenance. Suggested entities:
- `forecast_models`
- `forecast_runs`
- `forecast_points`
- `forecast_evaluations`
- `forecast_explanations`

Each row should include immutable run IDs, model version, target definition, cutoff, horizon, unit, market basis, evidence references, and created timestamp. Store large model artifacts outside D1 in a controlled artifact store; D1 stores metadata and references only.

## 6. User-facing modules

1. **Market overview:** current verified prices, source freshness, market spreads, and source health.
2. **Historical intelligence:** price history, regional comparisons, change decomposition, and event overlays.
3. **Forecasting studio:** product/market/horizon selection, model comparison, forecast bands, backtest scorecard, and explainability.
4. **Opportunity radar:** explainable candidate opportunities with independent evidence, freshness, downside/risk, and explicit NO_SIGNAL state.
5. **Procurement:** landed-cost scenarios, supplier comparisons, delivery/tax basis, and price-risk windows.
6. **Industrial sales:** customer/region price context, margin scenarios, and demand evidence.
7. **Evidence center:** source registry, evidence review queue, provenance, corroboration, and expiry.
8. **Administration:** users, roles, audit trail, data-source operations, and model governance.

## 7. PWA and Android compatibility

- Preserve `manifest.webmanifest`, installability, offline shell, and service-worker update lifecycle.
- Version the new asset cache on every release and precache only the built app shell and essential assets.
- Preserve the existing Android WebView origin and bridge contract. Wrap native calls in a typed adapter and provide browser-safe fallbacks.
- Do not expose tokens to localStorage or bundled frontend code; retain the current session-scoped security approach.
- Verify deep links, back navigation, file export, notifications, and external URL handling in both browser and Android WebView before route cutover.

## 8. Build and deployment plan

### Phase A — foundation (first implementation slice)
- Add Vite, React 19, TypeScript, Refine, Ant Design, TanStack Query, and React Router dependencies.
- Add strict TypeScript configuration, lint/typecheck/build scripts, RTL theme, root providers, and a typed Worker API client.
- Build a shell-only React route that can run alongside the legacy app.
- Extend CI to install, typecheck, test, and build the frontend.
- Do not change the production entry point yet.

### Phase B — data resources
- Implement typed Refine dataProvider/authProvider/access control.
- Add products, sources, observations, and evidence list/detail resources.
- Verify pagination, filters, permissions, error states, and cache invalidation against the real Worker API.

### Phase C — intelligence screens
- Migrate market dashboard and history views.
- Add cross-market comparison and event overlays.
- Validate parity with existing legacy data and avoid mixed market/unit comparisons.

### Phase D — forecasting engine
- Implement reproducible Python model-training/evaluation pipeline as a separate worker/service (not inside the browser).
- Persist model registry, forecast runs, evaluations, and explanation metadata.
- Promote models only after walk-forward validation and data-quality gates.

### Phase E — decision workflows and cutover
- Migrate opportunity radar, procurement, industrial sales, and administration.
- Run browser, accessibility, PWA, Android bridge, API, and regression suites.
- Switch Pages deployment to the Vite `dist/` output only after acceptance criteria pass.
- Keep the legacy entry and previous deployment available for rollback until stability is confirmed.

## 9. Acceptance criteria

- Existing Worker health, authentication, permissions, price ingestion, D1 history, and evidence review continue to work.
- React app builds reproducibly from a clean checkout.
- TypeScript strict mode passes without suppressing errors broadly.
- RTL/Persian layout is verified at mobile and desktop widths.
- No route bypasses server-side authorization.
- No forecast uses future data or random time-series splitting.
- Every forecast is traceable to model version, cutoff, input evidence, and evaluation metrics.
- Baseline and uncertainty are visible; missing or weak data yields `NO_SIGNAL`, not fabricated certainty.
- Existing PWA and Android WebView flows pass regression tests.
- A production release is reported only after the GitHub Pages deployment workflow succeeds for the merged commit.
