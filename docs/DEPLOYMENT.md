# Deployment (P9-007)

**Stack:** `Fastify` API (`:4000`), `Next.js` web (`:3000`), `pgvector:pg17`, `redis:7`, `minio`, BullMQ worker.

## Prerequisites

- `Node >=22`, `pnpm@10`, `Docker + Compose`
- `.env` from `.env.example` (fill `DATABASE_URL`, `JWT_SECRET` ≥32, `S3_*`, `REDIS_URL`)
- For production, set `NODE_ENV=production` and use `docker-compose.prod.yml` (secrets required, not defaults).

## Local Development

```bash
pnpm install
pnpm build:packages
docker compose up -d   # postgres:5434->5432, redis:6379, minio:9000 (host 5434 avoids conflict with host Postgres on 5432)
pnpm db:migrate
pnpm dev               # api:4000, web:3000, worker:4100
# Verify
curl http://localhost:4000/health
curl http://localhost:4000/ready
curl http://localhost:4000/metrics
```

## Production (P9-007)

### 1. Prepare secrets

```bash
cp .env.example .env
# Edit .env: DATABASE_URL, JWT_SECRET (≥32), POSTGRES_PASSWORD, REDIS_PASSWORD, S3_ACCESS_KEY/SECRET_KEY, API_PORT/WEB_PORT
```

Inside the Compose network the services are called `postgres`, `redis` and `minio`, so for example
`DATABASE_URL=postgresql://postgres:<password>@postgres:5432/institutional_knowledge`.

These are the addresses people's browsers use, so `localhost` only works on the server itself:

| Variable              | What it is                      | Example                       |
| --------------------- | ------------------------------- | ----------------------------- |
| `APP_URL`             | The site                        | `https://notices.example.edu` |
| `CORS_ORIGINS`        | The same, as allowed by the API | `https://notices.example.edu` |
| `NEXT_PUBLIC_API_URL` | The API                         | `https://api.example.edu`     |
| `S3_PUBLIC_ENDPOINT`  | Object storage (port 9000)      | `https://files.example.edu`   |
| `TRUST_PROXY`         | Reverse proxies before the API  | `1`                           |

`NEXT_PUBLIC_API_URL` and `S3_PUBLIC_ENDPOINT` are compiled into the web image. Rebuild it after
changing them.

### 2. Deploy

```bash
./infra/scripts/deploy.sh production
# Or explicit
COMPOSE_FILE=docker-compose.prod.yml ./infra/scripts/deploy.sh production
```

What it does:

1. Validates `.env` (`DATABASE_URL`, `JWT_SECRET` ≥32, `S3_*`).
2. `docker compose -f docker-compose.prod.yml build`
3. Starts `postgres`, `redis`, `minio` and waits for `healthy`.
4. Runs the migrations in the `migrate` container.
5. Starts `api`, `worker`, `web`.
6. Waits for `http://localhost:4000/health` and `/ready`, then `/metrics`.
7. Runs `backup.sh` as post-deploy verification.

### 3. Create the institution and its first admin

```bash
docker compose -f docker-compose.prod.yml exec api node dist/cli/create-institution.js \
  --name "Example College" --admin-name "Asha Rao" --admin-email asha@example.edu
```

It prints a temporary password. The admin chooses their own at first sign-in, then adds departments
under Settings and everyone else under People. Never run `pnpm db:seed` in production: its password
is public.

### 4. Verify

```bash
curl http://localhost:4000/health
curl http://localhost:4000/metrics
curl http://localhost:3000
pnpm test   # or DATABASE_URL=...:5434 REDIS_URL=... npx vitest run
```

### 5. Rollback

```bash
# Rollback containers only
./infra/scripts/rollback.sh

# Rollback DB from backup
./infra/scripts/rollback.sh ./backups/institutional_knowledge-20260820T120000Z.sql.gz
```

### 6. Backup (pre-deploy)

```bash
./infra/scripts/backup.sh ./backups
# Validates gzip -t and header
```

## Docker Images

- `infra/docker/Dockerfile` has one target each for `api`, `worker` and `web`. CI builds them and signs in to the running stack.
- Production compose uses `restart: unless-stopped`, healthchecks, and secret-required env (`:?`).

## Environment Matrix

| Var                  | Local                                                                                   | Production                                                         |
| -------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `DATABASE_URL`       | `postgres:postgres@localhost:5434/institutional_knowledge` (host 5434 → container 5432) | `postgresql://user:pass@prod-db:5432/db` (required)                |
| `REDIS_URL`          | `redis://localhost:6379`                                                                | `redis://:pass@prod-redis:6379`                                    |
| `JWT_SECRET`         | `insecure-dev...` (≥32, rejected in prod if default)                                    | `≥32` random (required)                                            |
| `S3_*`               | `minioadmin/minioadmin@localhost:9000`                                                  | Managed S3/R2 (required)                                           |
| `LLM_PROVIDER`       | `none`: Ask quotes documents                                                            | `none`, `local` (Ollama) or `cloud` (+ API key). `mock` is refused |
| `EMBEDDING_PROVIDER` | `none`: search matches words                                                            | `none` or `local` with `bge-m3`. `mock` is refused                 |

## Observability (P9-005)

- `GET /metrics` JSON, `GET /metrics/prometheus` text, `GET /health` / `/ready`.
- Structured logs with `request_id`, `method`, `url`, `statusCode`, `latency_ms` via `pino` + `onResponse` hook.

## CI

- `.github/workflows/ci.yml` runs `lint`, `build`, `typecheck`, `test` with `pgvector:pg17`, `minio`, `redis:7`.
- Migration check runs `pnpm db:migrate` on `pgvector:pg17`.

## Rollback & Recovery

See `docs/BACKUP_RESTORE.md` for RPO 24h/RTO 8h, `backup.sh`/`restore.sh`, and disaster recovery runbook.
