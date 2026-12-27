# Backlog — Deferred Ideas

Ideas that are useful but intentionally deferred. Revisit after MVP validation; do not implement opportunistically.

## Audit & Security

- Audit coverage for institution/department admin actions (currently only document events are recorded).
- MFA for administrators (security-checklist item).
- Password reset / email verification (depends on the email adapter, Phase 7).
- Rate limiting on all read routes (only auth/write routes and some reads carry per-route limits today).
- Refresh-token rotation wired into the web client (client stores tokens in localStorage today).
- `minio-init` style bucket provisioning documented as an operational step for non-Docker deployments.

## Processing

- PDF page rasterization for scanned-PDF OCR (the native `node-canvas` path conflicts with pnpm's blocked build-script policy; revisit with a prebuilt-friendly option or a rendering service before P3-010).

## Documents

- Department-scope editing: restrict department admins to their department's documents.
- `summary` in document list responses (arrives with extraction, Phase 3).
- Large-file streaming for storage reads/writes (buffers are fine for MVP sizes).

## Frontend

- TanStack Query on the web (defer until the search UI, P5-010).
- Password/session hardening (httpOnly cookies instead of localStorage).

## AI / Models

- Model benchmarks for the default LLM/embedding/OCR choices before production enablement (see `.agent/ai/AI_LLM_ARCHITECTURE.md`).

## Operations

- Backup/restore verification scripts (Phase 9).
- Load-testing for search and async processing (Phase 9).

## Findings from the frontend rebuild (2026-12-27)

In priority order. The original list also had file access, audience enforcement, draft leaks and
metadata that could not be cleared; those are fixed.

1. **Ask can state a wrong date and cite a real document.** The default mock LLM returns a canned answer.
2. **Notifications are never created.** Nothing calls the deadline-reminder service, and publishing notifies nobody.
3. **Semantic search has no minimum similarity.** Unrelated queries still return results, so "found nothing" analytics stay almost empty.
4. **Rate limits are keyed by IP.** Members behind one campus address share 10 sign-ins and 60 searches a minute.
5. **Retry processing is likely a no-op.** It reuses the failed job's `jobId`, which BullMQ ignores while the failed job is retained.
6. **Reported missing searches are write-only.** `/search/unresolved` stores them; the admin analytics read a different table.
7. **No API for users and roles**, a new file version, or actor names in the audit log.
