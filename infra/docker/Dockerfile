# Images for production: `docker build --target api|worker|web -f infra/docker/Dockerfile .`
FROM node:22-slim AS build
RUN npm install --global pnpm@10.0.0
WORKDIR /repo
# Downloaded first, so that a code change doesn't fetch every package again.
COPY pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile && pnpm build:packages

FROM build AS build-server
RUN pnpm --filter @ikp/api --filter @ikp/worker build
# Installs again with only what runs in production.
RUN rm -rf node_modules apps/*/node_modules packages/*/node_modules apps/web
FROM build-server AS build-api
RUN pnpm install --offline --frozen-lockfile --prod --filter "@ikp/api..."
FROM build-server AS build-worker
RUN pnpm install --offline --frozen-lockfile --prod --filter "@ikp/worker..."

# Language data for reading scans, so the worker needs no download when it runs.
FROM node:22-slim AS ocr-data
RUN npm install --prefix /tmp/ocr @tesseract.js-data/eng@1.0.0 @tesseract.js-data/hin@1.0.0 \
  && mkdir /ocr \
  && cp /tmp/ocr/node_modules/@tesseract.js-data/*/4.0.0_best_int/*.traineddata.gz /ocr/

FROM build AS build-web
# Both are compiled into the pages, so a different address needs a new image.
ARG NEXT_PUBLIC_API_URL
ARG S3_PUBLIC_ENDPOINT
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL S3_PUBLIC_ENDPOINT=$S3_PUBLIC_ENDPOINT
ENV NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @ikp/web build

FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
USER node

FROM runtime AS api
COPY --from=build-api /repo /app
# Outside /app/apps/api, whose package.json would make Node read these as ES modules.
COPY infra/migrations /migrations
WORKDIR /app/apps/api
EXPOSE 4000
CMD ["node", "dist/index.js"]

FROM runtime AS worker
COPY --from=build-worker /repo /app
COPY --from=ocr-data /ocr /ocr
ENV OCR_LANG_PATH=/ocr
WORKDIR /app/apps/worker
EXPOSE 4100
CMD ["node", "dist/index.js"]

FROM runtime AS web
COPY --from=build-web /repo/apps/web/.next/standalone ./
COPY --from=build-web /repo/apps/web/.next/static ./apps/web/.next/static
ENV HOSTNAME=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
