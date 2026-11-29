FROM node:22-bookworm-slim
WORKDIR /app

# Placeholder values for build time only (prisma generate, next build).
# The real ones come from docker-compose at runtime.
ARG DATABASE_URL=postgresql://build:build@localhost:5432/build
ARG BETTER_AUTH_SECRET=build-time-placeholder-not-used-at-runtime

COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# --legacy-peer-deps: better-auth's optional peer conflicts with shadcn (see CLAUDE.md).
RUN DATABASE_URL=$DATABASE_URL npm ci --legacy-peer-deps
COPY . .
RUN DATABASE_URL=$DATABASE_URL BETTER_AUTH_SECRET=$BETTER_AUTH_SECRET npm run build

ENV NODE_ENV=production
EXPOSE 3000
# Applies pending migrations to the compose database, then serves the app.
CMD ["sh", "-c", "npx prisma migrate deploy && npx next start -H 0.0.0.0 -p 3000"]
