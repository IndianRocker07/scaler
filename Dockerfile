# syntax=docker/dockerfile:1
# Targets: `web` (Next.js production server) and `relay` (Node WebSocket relay).
FROM node:22-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---- web ----
FROM deps AS web
ARG NEXT_PUBLIC_RELAY_URL=ws://localhost:8787
ARG NEXT_PUBLIC_RELAY_HTTP=http://localhost:8787
ENV NEXT_PUBLIC_RELAY_URL=$NEXT_PUBLIC_RELAY_URL \
    NEXT_PUBLIC_RELAY_HTTP=$NEXT_PUBLIC_RELAY_HTTP
COPY . .
RUN npm run build
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000"]

# ---- relay ----
FROM deps AS relay
COPY package.json tsconfig.json ./
COPY server ./server
COPY shared ./shared
ENV NODE_ENV=production RELAY_PORT=8787
EXPOSE 8787
CMD ["npx", "tsx", "server/index.ts"]
