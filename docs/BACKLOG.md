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

Found by reading the API while rebuilding the web app. Not fixed there. In priority order:

1. **Original files cannot be opened.** `ObjectStorage.presignGet` exists but no route uses it, so neither readers nor approvers can see the uploaded file.
2. **Audience is not enforced.** `document_metadata.audience` only affects notification relevance; list, detail, search, dates and AI retrieval ignore it. Fix before (1).
3. **Draft details can leak.** `listVersions` does not check document status, and `supersede` accepts an unpublished replacement whose title is then shown to readers.
4. **Notifications are never created.** Nothing calls the deadline-reminder service, and publishing notifies nobody.
5. **Semantic search has no minimum similarity.** Unrelated queries still return results, so "found nothing" analytics stay almost empty.
6. **Rate limits are keyed by IP.** Members behind one campus address share 10 sign-ins and 60 searches a minute.
7. **Retry processing is likely a no-op.** It reuses the failed job's `jobId`, which BullMQ ignores while the failed job is retained.
8. **`PATCH /documents/:id` ignores `document_type`** and cannot clear academic year, course or semester. `POST /documents` drops `tags`.
9. **Reported missing searches are write-only.** `/search/unresolved` stores them; the admin analytics read a different table.
10. **No API for users and roles**, a new file version, or actor names in the audit log.
