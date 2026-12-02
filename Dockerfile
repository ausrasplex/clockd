# Clockd's Docker image (used by the Unraid template in unraid/). Build: docker build -t clockd .
# Three stages: install dependencies, build Next.js's standalone server, then a small image that runs it.

# ---- dependencies (postinstall generates the Prisma client into generated/)
FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --no-audit --no-fund

# ---- build
FROM deps AS build
COPY . .
ENV CLOCKD_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1
RUN npm run build
# the Prisma command line on its own, to apply database updates when the container starts
RUN mkdir -p /opt/prisma-cli && cd /opt/prisma-cli && npm init -y >/dev/null \
  && npm install --omit=dev --no-audit --no-fund "prisma@$(node -p "require('/app/package.json').devDependencies.prisma")"

# ---- run
FROM node:22-bookworm-slim AS run
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates tini && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 DATA_DIR=/data BACKUP_DIR=/data/backups TZ=Australia/Melbourne
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY --from=build /app/prisma ./prisma
# restoring a backup: docker exec -it Clockd node scripts/restore.mjs /data/backups/database/clockd-….json.gz
COPY scripts/restore.mjs ./scripts/restore.mjs
# the PDF's fonts are loaded by path
COPY --from=build /app/node_modules/@fontsource/plus-jakarta-sans/files ./node_modules/@fontsource/plus-jakarta-sans/files
COPY --from=build /opt/prisma-cli /opt/prisma-cli
COPY docker/prisma.config.mjs /opt/prisma-cli/prisma.config.mjs
COPY docker/entrypoint.sh /entrypoint.sh
# a script checked out on Windows may have CRLF line endings, which sh cannot run
RUN sed -i 's/\r$//' /entrypoint.sh && chmod 755 /entrypoint.sh \
  && mkdir -p /data/backups /app/.next/cache && chown -R 99:100 /data /app/.next
# Unraid's usual user and group (nobody:users)
USER 99:100
EXPOSE 3000
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
ENTRYPOINT ["/usr/bin/tini", "--", "/entrypoint.sh"]
