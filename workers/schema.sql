PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS sources (
 id TEXT PRIMARY KEY, product_key TEXT NOT NULL, product_name TEXT NOT NULL,
 specification TEXT NOT NULL DEFAULT '', source_kind TEXT NOT NULL CHECK(source_kind IN ('factory','ime','free_market','export','other')),
 market TEXT NOT NULL DEFAULT 'Iran', url TEXT NOT NULL, parser_mode TEXT NOT NULL DEFAULT 'auto',
 selector TEXT, regex TEXT, json_path TEXT, currency TEXT NOT NULL DEFAULT 'IRR',
 measure_unit TEXT NOT NULL DEFAULT 'kg', delivery TEXT NOT NULL DEFAULT '',
 tax_basis TEXT NOT NULL DEFAULT '', interval_minutes INTEGER NOT NULL DEFAULT 15,
 enabled INTEGER NOT NULL DEFAULT 1, last_attempt_at INTEGER, last_success_at INTEGER,
 last_error TEXT, consecutive_failures INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sources_enabled ON sources(enabled);
CREATE TABLE IF NOT EXISTS observations (
 id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES sources(id),
 product_key TEXT NOT NULL, source_kind TEXT NOT NULL, raw_price REAL NOT NULL,
 currency TEXT NOT NULL, measure_unit TEXT NOT NULL, irr_per_kg REAL,
 observed_at INTEGER NOT NULL, recorded_at INTEGER NOT NULL, response_hash TEXT
);
CREATE INDEX IF NOT EXISTS idx_obs_product_time ON observations(product_key,observed_at);
CREATE INDEX IF NOT EXISTS idx_obs_source_time ON observations(source_id,observed_at);
CREATE TRIGGER IF NOT EXISTS observations_no_update BEFORE UPDATE ON observations BEGIN SELECT RAISE(ABORT,'observations are append-only'); END;
CREATE TRIGGER IF NOT EXISTS observations_no_delete BEFORE DELETE ON observations BEGIN SELECT RAISE(ABORT,'observations are append-only'); END;
CREATE TABLE IF NOT EXISTS market_events(id TEXT PRIMARY KEY,product_key TEXT NOT NULL,source_id TEXT NOT NULL,old_price REAL,new_price REAL NOT NULL,change_pct REAL,created_at INTEGER NOT NULL,FOREIGN KEY(source_id) REFERENCES sources(id));
CREATE INDEX IF NOT EXISTS idx_events_time ON market_events(created_at);

CREATE TABLE IF NOT EXISTS d1_diagnostics (
 id TEXT PRIMARY KEY, nonce TEXT NOT NULL, checked_at INTEGER NOT NULL
);

-- Users, sessions and audit log (v2.0). Also created lazily by the API on first use.
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE,display_name TEXT NOT NULL DEFAULT '',email TEXT NOT NULL DEFAULT '',role TEXT NOT NULL DEFAULT 'viewer',active INTEGER NOT NULL DEFAULT 1,password_hash TEXT NOT NULL,token_version INTEGER NOT NULL DEFAULT 0,failed_count INTEGER NOT NULL DEFAULT 0,locked_until INTEGER NOT NULL DEFAULT 0,must_change INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,last_login_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE TABLE IF NOT EXISTS user_invitations(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL,created_by TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',consumed_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_invites_user ON user_invitations(user_id,created_at);
CREATE TABLE IF NOT EXISTS audit_log(id TEXT PRIMARY KEY,at INTEGER NOT NULL,actor TEXT NOT NULL,actor_role TEXT NOT NULL DEFAULT '',action TEXT NOT NULL,resource TEXT NOT NULL DEFAULT '',target TEXT NOT NULL DEFAULT '',detail TEXT NOT NULL DEFAULT '',ip TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS idx_audit_at ON audit_log(at);


-- Verified market evidence ledger (v1). Ingestion is candidate-only; human review is required.
CREATE TABLE IF NOT EXISTS evidence_records (
 id TEXT PRIMARY KEY,
 product_key TEXT NOT NULL,
 domain TEXT NOT NULL CHECK(domain IN ('supply','demand','landed_cost','cross_commodity','event')),
 source_id TEXT NOT NULL,
 source_name TEXT NOT NULL,
 source_url TEXT NOT NULL,
 independence_group TEXT NOT NULL,
 observed_at INTEGER NOT NULL,
 published_at INTEGER,
 expires_at INTEGER,
 numeric_value REAL,
 unit TEXT NOT NULL DEFAULT '',
 market_basis TEXT NOT NULL DEFAULT '',
 confidence REAL NOT NULL CHECK(confidence >= 0 AND confidence <= 1),
 payload_json TEXT NOT NULL DEFAULT '{}',
 status TEXT NOT NULL DEFAULT 'candidate' CHECK(status IN ('candidate','verified','rejected')),
 review_note TEXT NOT NULL DEFAULT '',
 reviewed_by TEXT NOT NULL DEFAULT '',
 reviewed_at INTEGER,
 created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_evidence_product_domain_status_time
 ON evidence_records(product_key,domain,status,observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_evidence_source_time
 ON evidence_records(source_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_evidence_expiry
 ON evidence_records(status,expires_at);


-- Operational telemetry for scheduled public evidence feeds.
CREATE TABLE IF NOT EXISTS evidence_feed_runs (
 id TEXT PRIMARY KEY,
 feed_id TEXT NOT NULL,
 started_at INTEGER NOT NULL,
 finished_at INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('success','error')),
 fetched_items INTEGER NOT NULL DEFAULT 0,
 candidate_count INTEGER NOT NULL DEFAULT 0,
 inserted_count INTEGER NOT NULL DEFAULT 0,
 error TEXT,
 duration_ms INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_evidence_feed_runs_started ON evidence_feed_runs(feed_id,started_at DESC);


-- Anonymous manual refresh throttling (hashed client IP; one-minute rolling window).
CREATE TABLE IF NOT EXISTS public_refresh_limits (
 id TEXT PRIMARY KEY, window_started_at INTEGER NOT NULL, request_count INTEGER NOT NULL DEFAULT 0
);
