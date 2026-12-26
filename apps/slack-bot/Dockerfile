# syntax=docker/dockerfile:1
FROM dhi.io/bun:1-dev AS build
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/slack-bot/package.json ./apps/slack-bot/package.json
RUN bun install --frozen-lockfile
COPY apps/slack-bot ./apps/slack-bot
RUN cd apps/slack-bot && bun run generate \
  && cp -r /app/node_modules/.prisma /tmp/prisma \
  && rm -rf /app/node_modules && cd /app \
  && bun install --frozen-lockfile --production --ignore-scripts \
  && cp -r /tmp/prisma node_modules/.prisma

FROM dhi.io/bun:1
ENV NODE_ENV=production
WORKDIR /app
COPY --from=mwader/static-ffmpeg:9.1-1@sha256:52d9dd0ea1d6521e6205634f27bb187860b1c5a4bb8f7f1279aded27184ae138 /ffmpeg /ffprobe /usr/local/bin/
COPY --from=build --chown=65532:65532 /app/node_modules ./node_modules
COPY --from=build --chown=65532:65532 /app/apps/slack-bot ./apps/slack-bot
WORKDIR /app/apps/slack-bot
USER 65532
EXPOSE 3001
CMD ["bun", "src/app.js"]
