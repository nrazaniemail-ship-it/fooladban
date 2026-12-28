# SakooCloud Functions: scheduled IME ingestion

This is an optional low-cost alternative to running the Docker bridge continuously.
It uses a SakooCloud JavaScript Function to reach the Iran-only IME endpoint, while
GitHub Actions supplies the schedule and forwards the existing ingest secret.

## Important platform constraints

- Sakoo Functions support JavaScript handlers deployed from the console or CLI.
  They do not support direct Git repository deployment or prebuilt Docker images.
- The separate Sakoo PaaS GitHub integration deploys regular applications, not
  this Function. Do not create a paid always-running Fooladban app for this task.
- Functions scale to zero while idle. Keep always-on disabled.
- Sakoo documents 1,000 free Function requests/month, 100 GB-seconds and
  10 CPU-seconds per account/month. This workflow runs every two hours
  (about 360 calls/month). CPU and outbound traffic beyond included allowances
  can be billed from the wallet; check the console's live estimate and do not
  enable paid features or add funds without approval.
- A new account's promotional credit is not unlimited free compute.
- Network access from the Function to www.ime.co.ir must be tested before
  enabling the schedule. The /probe route performs a read-only reachability check.

## Deploy the Function once

1. Open Functions in the SakooCloud console and create a JavaScript Function
   named `fooladban-ime-sync` in project `Fooladban`.
2. Paste the complete contents of `ime-sync-function.js` as the handler.
3. Choose 256 MB memory, set timeout to 300 seconds (or the highest available
   value up to 900 seconds), and keep always-on disabled.
4. Deploy and confirm the Function status is active.
5. Copy the Function ID from its details page. The ID is not the public invoke URL.
6. Copy the generated HTTPS invoke URL for the scheduled invocation workflow.

## Automatic Function deployment from GitHub

Sakoo's PaaS GitHub connection does not deploy Functions. GitHub Actions can
deploy the Function by invoking the Sakoo CLI after the handler tests pass.

**Credential warning:** Sakoo's current API reference documents Function
redeploy as requiring an account token or an API key with the `admin` scope;
project-restricted keys are not accepted. The CLI's generic `deploy` scope is
documented for app deployment and is not documented as sufficient for Function
redeploy. An admin-scoped key is broad account-level access. Do not create or
store one in GitHub unless you explicitly accept that risk. Never use an
unrestricted account key.

If you choose to enable automated Function deployment, configure:

- Repository secret `SAKOOCLOUD_TOKEN`: the dedicated Sakoo API key.
- Repository variable `SAKOO_FUNCTION_ID`: the Function ID copied from its details.

The workflow `.github/workflows/sakoo-function-deploy.yml` validates the handler
and deploys it after changes reach `main`. It also supports manual execution
from Actions. It does not create an app, Function, or paid resource. The deploy
job remains skipped until `SAKOO_FUNCTION_ID` is configured.

## Configure scheduled ingestion

In repository Settings → Secrets and variables → Actions, add:

- Secret `SAKOO_IME_SYNC_URL`: the Function invoke URL, without `/sync` or `/probe`.
- Variable `SAKOO_IME_SYNC_ENABLED` = `true`.

The existing `FOOLADB_IME_INGEST_TOKEN` GitHub secret is reused. It is sent only
as an HTTPS Authorization header to the Function, then forwarded to the Worker
for the D1 write. It is never printed or returned.

The workflow `.github/workflows/sakoo-ime-sync.yml` calls `/sync` every two
hours. You can also run it manually from Actions → Scheduled IME D1 sync
(Sakoo FaaS).

## What the sync does

- Reads only existing, enabled IME source mappings from `/public/sources`.
- Accepts only `source_kind=ime`, `currency=IRT`, `measure_unit=kg`,
  `tax_basis=ime_trade_price`, and a non-empty exact `external_symbol`.
- Fetches public physical-market trades from the IME ASMX endpoint.
- Computes a traded-volume-weighted average for each exact symbol/date,
  converts Rial/kg to Toman/kg, and submits the latest available date to D1.
- Counts a source as successful only when Worker confirms `d1_saved` or
  duplicate. It never infers mappings, modifies Pivan sources, or writes
  unverified prices.

## Security and cost

- Keep the GHCR Docker image private; this Function path does not need it.
- Never commit the ingest token or Sakoo API key or share them in chat.
- The Function has a public HTTPS URL but rejects requests without the bearer
  token. The token is not echoed in errors or success output.
- The two-hour schedule is intentionally below the documented 1,000 free
  requests/month. Actual CPU/network use must still be monitored in the Sakoo
  console. Disable the workflow if usage approaches the free allowance or
  any unexpected charge appears.
- This is not a production ingestion deployment until `/probe` succeeds and
  a real `/sync` run confirms D1 writes.
