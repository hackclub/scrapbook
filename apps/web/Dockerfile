# syntax=docker/dockerfile:1
FROM dhi.io/bun:1-dev AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json bun.lock bunfig.toml ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/slack-bot/package.json ./apps/slack-bot/package.json
RUN bun install --frozen-lockfile
COPY apps/web ./apps/web
RUN cd apps/web && bun run build && rm -rf .next/cache \
  && cp -r /app/node_modules/.prisma /tmp/prisma \
  && rm -rf /app/node_modules && cd /app \
  && bun install --frozen-lockfile --production --ignore-scripts \
  && cp -r /tmp/prisma node_modules/.prisma

FROM dhi.io/bun:1
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build --chown=65532:65532 /app/node_modules ./node_modules
COPY --from=build --chown=65532:65532 /app/apps/web ./apps/web
WORKDIR /app/apps/web
USER 65532
EXPOSE 3000
CMD ["bun", "--bun", "next", "start", "--hostname", "0.0.0.0"]
