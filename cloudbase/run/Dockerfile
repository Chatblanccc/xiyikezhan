FROM node:22-bookworm-slim AS builder

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
WORKDIR /app

RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/tsconfig.json ./packages/contracts/
COPY packages/domain/package.json packages/domain/tsconfig.json ./packages/domain/
COPY services/api/package.json services/api/tsconfig.json services/api/tsconfig.build.json services/api/nest-cli.json ./services/api/
RUN pnpm install --frozen-lockfile

COPY packages/contracts ./packages/contracts
COPY packages/domain ./packages/domain
COPY services/api ./services/api
RUN pnpm --filter @xiyi/contracts build \
  && pnpm --filter @xiyi/domain build \
  && pnpm --filter @xiyi/api prisma:generate \
  && pnpm --filter @xiyi/api build

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
ENV PORT=3000
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable

COPY --from=builder --chown=node:node /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/services/api ./services/api

WORKDIR /app/services/api
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health/live').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["sh", "-c", "pnpm prisma:deploy && node dist/main.js"]
