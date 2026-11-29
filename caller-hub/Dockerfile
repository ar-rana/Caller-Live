FROM node:22-bookworm-slim
# CA certificates for the LiveKit, Sarvam and Azure TLS connections.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production
# Reached only by the web container on the compose network (no published port).
ENV HUB_HOST=0.0.0.0
# Sarvam's SDK prefers Node's built-in WebSocket, which drops the API-key header; this makes it use `ws`.
CMD ["node", "--no-experimental-websocket", "--enable-source-maps", "dist/index.js"]
