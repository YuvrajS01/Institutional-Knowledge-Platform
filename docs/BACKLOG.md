# Backlog — Deferred Ideas

Ideas that are useful but intentionally deferred. Revisit after MVP validation; do not implement opportunistically.

## Audit & Security

- Audit coverage for institution/department admin actions (document and member events are recorded).
- MFA for administrators (security-checklist item).
- Password reset by email, and email verification. An admin can reset a password today.
- The API does not enforce `must_change_password`; only the web app does.
- A signed upload link stays valid for about 15 minutes after the upload is confirmed, so the uploader could still swap the file.
- The web CSP allows `unsafe-eval` and any `https:` connection.
- Rate limiting on all read routes (only auth/write routes and some reads carry per-route limits today).
- Refresh-token rotation wired into the web client (client stores tokens in localStorage today).
- `minio-init` style bucket provisioning documented as an operational step for non-Docker deployments.

## Processing

- Old Word files (`.doc`) can be uploaded but not read.
- Scans are read up to 50 pages.
- Reading all documents again in one go, for when an embedding model is first configured.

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

## Found in the review of 2026-12-27, not done

1. **No way to upload a new version of a document.** A changed notice has to be a new document that replaces the old one.
2. **Notifications are only inside the app.** The email adapter exists but nothing uses it.
3. **`GET /admin/analytics/popular-documents` returns searches, not documents.** Document views are not recorded. The web app does not use it.
4. **Ask gives up on questions with a lot of unrelated text in them** (`rag-prompt-injection-012`).
5. **`backup.sh` runs on the host**, where the production database has no published port.
