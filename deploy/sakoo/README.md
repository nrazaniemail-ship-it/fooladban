# SakooCloud Functions: scheduled IME ingestion

This is an optional low-cost alternative to running the Docker bridge continuously.
It uses a SakooCloud JavaScript Function to reach the Iran-only IME endpoint, while
GitHub Actions supplies the schedule and forwards the existing ingest secret.

## Important platform constraints

- Sakoo Functions currently document HTTP, Cron, and Queue triggers, but the
  official trigger guide explicitly says automatic Cron execution is not yet
  running. This setup therefore uses GitHub Actions schedule to call the
  Function's authenticated HTTPS endpoint instead.
- Sakoo Functions support JavaScript handlers, not prebuilt Docker images or
  direct Git deployments.
- Sakoo documents 1,000 free Function requests/month, 100 GB-seconds and
  10 CPU-seconds per account/month. This workflow runs every two hours
  (about 360 calls/month). CPU and outbound traffic beyond included allowances
  can be billed from the wallet; check the console's live estimate and do not
  enable paid features or add funds without approval.
- A new account receives 100,000 Toman credit after mobile verification.
  This is a credit, not unlimited free compute.
- Network access from the Function to www.ime.co.ir must be tested before
  enabling the schedule. The /probe route performs a read-only reachability check.

## Deploy the Function

1. Create a SakooCloud account and verify the mobile number.
2. Open Functions in the console and create a JavaScript Function named
   fooladban-ime-sync.
3. Paste the complete contents of ime-sync-function.js as the handler.
4. Choose 256 MB memory and set timeout to 300 seconds (or the highest
   available value up to 900 seconds). Do not enable always-on.
5. Deploy and copy the generated HTTPS invoke URL.
6. Test reachability by sending an authenticated POST to <invokeUrl>/probe
   with Authorization: Bearer <FOOLADB_IME_INGEST_TOKEN>. A successful response
   includes ime_reachable: true. Never paste the token into chat or commit it.

## Connect GitHub Actions

In the Fooladban repository, open Settings → Secrets and variables → Actions
and add this repository secret:

- SAKOO_IME_SYNC_URL: the Function invoke URL, without /sync or /probe.

Also add this repository variable (Settings → Secrets and variables → Actions → Variables):

- SAKOO_IME_SYNC_ENABLED = true

The scheduled workflow stays skipped until this variable is explicitly enabled. Manual workflow dispatch can be used for the initial test.

The existing FOOLADB_IME_INGEST_TOKEN GitHub secret is reused. It is sent only
as an HTTPS Authorization header to the Function, then forwarded to the Worker
for the D1 write. It is never printed or returned.

The workflow .github/workflows/sakoo-ime-sync.yml calls /sync every two hours.
You can also run it manually from Actions → Scheduled IME D1 sync (Sakoo FaaS).

## What the sync does

- Reads only existing, enabled IME source mappings from /public/sources.
- Accepts only source_kind=ime, currency=IRT, measure_unit=kg,
  tax_basis=ime_trade_price, and a non-empty exact external_symbol.
- Fetches public physical-market trades from the same IME ASMX endpoint used
  by the exchange website.
- Computes a traded-volume-weighted average for each exact symbol/date,
  converts Rial/kg to Toman/kg, and submits the latest available date to D1.
- Counts a source as successful only when Worker confirms d1_saved or
  duplicate. It never infers mappings, modifies Pivan sources, or writes
  unverified prices.

## Security and cost

- Keep the GHCR Docker image private; this Function path does not need it.
- Never commit the ingest token or share it in screenshots/chat.
- The Function has a public HTTPS URL but rejects requests without the bearer
  token. The token is not echoed in errors or success output.
- The two-hour schedule is intentionally below the documented 1,000 free
  requests/month. Actual CPU/network use must still be monitored in the Sakoo
  console. Disable the workflow if usage approaches the free allowance or
  any unexpected charge appears.
- This is not a production deployment until /probe succeeds and a real /sync
  run confirms D1 writes.
