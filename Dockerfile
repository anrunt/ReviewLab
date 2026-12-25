FROM node:26-bookworm-slim AS base

RUN npm install -g pnpm@12.10.1

FROM base AS web-builder

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
COPY apps/cli/package.json apps/cli/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/reviewer/package.json packages/reviewer/*.patch packages/reviewer/

RUN pnpm install --frozen-lockfile --filter @review-lab/web...

COPY apps/web apps/web

RUN pnpm build:web

FROM base AS runtime

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates git \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/cli/package.json apps/cli/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/reviewer/package.json packages/reviewer/*.patch packages/reviewer/

RUN pnpm install --frozen-lockfile --filter @review-lab/server... --filter . \
  && rm -rf "$(pnpm store path)"

COPY SYSTEM-PROMPT.md ./
COPY apps/server/src apps/server/src
COPY packages/reviewer/src packages/reviewer/src
COPY --from=web-builder /app/apps/web/dist apps/web/dist

RUN mkdir -p /data && chown node:node /data && chmod 0700 /data

RUN printf '%s\n' '#!/bin/sh' 'exec node --import tsx /app/apps/server/src/reset-password.ts' > /usr/local/bin/reset-password \
  && chmod 0755 /usr/local/bin/reset-password

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    DATA_DIR=/data \
    PI_OAUTH_CALLBACK_HOST=0.0.0.0

EXPOSE 3000 1455

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT ?? 3000}/api/auth/status`).then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"]

USER node

CMD ["node", "--import", "tsx", "apps/server/src/index.ts"]
