FROM node:22-bookworm-slim AS api
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY api/package*.json ./
COPY api/prisma/ ./prisma/
RUN npm ci --no-audit --no-fund && ./node_modules/.bin/prisma generate
COPY api/src/ ./src/
COPY api/tsconfig.json ./
CMD ["node", "--import", "tsx", "src/main.ts"]

FROM node:22-bookworm-slim AS web
WORKDIR /app
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/index.html web/tsconfig.json web/vite.config.ts ./
COPY web/src/ ./src/
CMD ["node", "node_modules/vite/bin/vite.js", "--host", "0.0.0.0"]
