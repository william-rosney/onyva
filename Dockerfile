# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install --global corepack@0.37.0 && corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm build:migrate

FROM node:22-alpine
WORKDIR /app
# Without HOSTNAME, the server would listen on the container's own name only.
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/dist/migrate.cjs ./
COPY --from=build /app/drizzle ./drizzle
# Next.js writes its cache here.
RUN mkdir -p .next/cache && chown node:node .next/cache
# The commit this image was built from, reported by the health check.
ARG APP_VERSION=""
ENV APP_VERSION=$APP_VERSION
USER node
EXPOSE 3000
# The long start period leaves time for the migrations: Swarm replaces an unhealthy container.
HEALTHCHECK --interval=10s --timeout=5s --start-period=300s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1:3000/api/health || exit 1
# The server only starts once the migrations succeeded.
CMD ["sh", "-c", "node migrate.cjs && exec node server.js"]
