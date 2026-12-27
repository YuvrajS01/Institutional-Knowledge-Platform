# Architecture Decisions

This file is the persistent record of significant architecture decisions.

## ADR-001 — PostgreSQL + pgvector for MVP

**Status:** Accepted

### Decision

Use PostgreSQL as the primary database and pgvector for initial semantic retrieval.

### Rationale

- One primary data system.
- Strong relational modeling for institutional documents/workflows.
- Vector support without a second database.
- Lower operational complexity for MVP.
- Can migrate/extend to a dedicated search engine later.

### Consequence

Search abstractions must not expose pgvector-specific behavior outside the search module.

---

## ADR-002 — Asynchronous document processing

**Status:** Accepted

### Decision

OCR, extraction, metadata enrichment, chunking, embeddings, and indexing run as asynchronous jobs.

### Rationale

These tasks are slower and failure-prone compared with HTTP request handling.

### Consequence

Document processing has explicit job states and retries.

---

## ADR-003 — AI provider abstraction

**Status:** Accepted

### Decision

LLM, embeddings, rerankers, and OCR are accessed through provider interfaces.

### Rationale

Supports:
- self-hosted deployments
- cloud fallback
- model upgrades
- institution-specific deployment requirements

---

## ADR-004 — Source-grounded institutional AI

**Status:** Accepted

### Decision

Institutional AI answers are generated from permission-aware retrieval results and must cite source documents.

### Rationale

Institutional information is authoritative and often time-sensitive. Model memory is not an acceptable source of truth.

---

## ADR-005 — Current-version precedence

**Status:** Accepted

### Decision

Search and AI retrieval prefer current approved/published versions and penalize superseded/archived versions.

### Rationale

Prevents users from acting on outdated instructions.

---

## ADR-006 — REST API for MVP

**Status:** Accepted

### Decision

Use REST/JSON under `/api/v1`.

### Rationale

Simple browser integration, easy debugging, clear resource model, strong ecosystem support.

---

## ADR-007 — Local-first AI development

**Status:** Accepted

### Decision

Development must support local OCR, embeddings, and LLM execution.

### Rationale

Enables low-cost development, privacy-preserving testing, and eventual private/on-premise deployments.

---

## ADR-008 — Web visual identity: the notice board

**Status:** Proposed

### Decision

The web app is styled as a college notice board: a baize green board, with each document shown as a dated sheet whose paper colour is its type. Anek Latin and Anek Devanagari are self-hosted. The institution's name leads the interface; the product name lives only in `apps/web/src/lib/brand.ts`.

### Rationale

Paper colour is an existing office convention, so it carries meaning rather than decoration. One type family covers English and Hindi. Self-hosting fonts satisfies the CSP, which blocked the earlier Google Fonts import.

---

## ADR-009 — No model by default, and no unsupported numbers

**Status:** Proposed

### Decision

`LLM_PROVIDER` and `EMBEDDING_PROVIDER` default to `none`. Search then matches words in titles and document text, and Ask quotes the best sentence word for word, or says it found nothing. When a model answers, an answer containing a number that is not in the documents it was given is discarded. Mock providers are for tests and are refused in production.

### Rationale

The mock was the default, also in production. It answered every deadline question with the same invented date and cited a real document. People act on dates and fees, so a missing answer is better than a wrong one. This also lets a college start without running a model.

### Consequences

Mock vectors stored earlier are random. Before configuring an embedding model, documents must be processed again. The number check does not catch a wrong statement that contains no number.
