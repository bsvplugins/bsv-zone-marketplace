# Marketplace kit: one image, the website.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund
COPY tsconfig*.json ./
COPY packages packages
COPY apps/web apps/web
ARG NEXT_PUBLIC_OPERATOR_ID
ARG NEXT_PUBLIC_SITE_NAME
ARG NEXT_PUBLIC_SITE_TAGLINE
ARG NEXT_PUBLIC_SUPPORT_EMAIL
ARG NEXT_PUBLIC_APP_ORIGINATOR
ARG NEXT_PUBLIC_LOGO_URL
ARG NEXT_PUBLIC_SOURCE_URL
ARG NEXT_PUBLIC_BSV_NETWORK=mainnet
ARG NEXT_PUBLIC_API_URL=https://api.bsv.zone
ARG NEXT_PUBLIC_USE_OVERLAY=1
ARG NEXT_PUBLIC_OVERLAY_URL=https://overlay.bsv.zone
ARG NEXT_PUBLIC_PLATFORM_IDENTITY_KEY
ARG NEXT_PUBLIC_ALLOW_INDEXING
RUN npm run build:shared && npm run build -w @bsvzone/web && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim
ENV NODE_ENV=production OPERATOR_DATA_DIR=/data PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules node_modules
COPY --from=build --chown=node:node /app/packages/shared/package.json packages/shared/
COPY --from=build --chown=node:node /app/packages/shared/dist packages/shared/dist
COPY --from=build --chown=node:node /app/apps/web apps/web
RUN mkdir -p /data && chown node:node /data
USER node
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000"]
