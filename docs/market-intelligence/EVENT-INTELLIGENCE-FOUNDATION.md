# Event Intelligence Foundation

This module is the first implementation slice of FAMI Event Intelligence. It is intentionally a strict normalization and scoring boundary, not a news scraper.

## Accepted event contract
- Stable event ID, title, HTTPS source URL/name, publication and occurrence timestamps.
- Explicit lifecycle status; only `confirmed` events can affect a decision.
- Explicit affected product keys, region, category and expiry.
- Direction, severity (1–5), product exposure (0–1), source trust (0–1), and confidence (0–1).

## Safety and quality rules
- Unverified, stale, future-dated, expired, malformed, or unscoped events are rejected.
- Impact is derived as direction × severity/5 × product exposure × confidence × source trust. Client-supplied arbitrary impact is never trusted.
- Duplicate reports are collapsed by normalized title, region, occurrence day and publisher host. Independent publishers are retained as corroboration; duplicate URLs from one publisher do not increase corroboration.
- Product impact is computed only for explicitly mapped product keys. Missing mapping means no effect.
- This module does not claim causality. Event impact is a structured analyst/model estimate and must remain visible as such.

## Not yet implemented
Automated news collection, entity resolution, human review workflow, source trust calibration, event-to-product exposure graph, persistence/API and alert delivery. These remain separate roadmap work; no event feed is represented as live until connected and verified.
