# UbatKu — production image (Next.js 16 standalone output + Prisma tooling)
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
# Generate the Prisma client (schema must be present for @prisma/client's postinstall).
RUN npm ci && npx prisma generate

FROM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Dummy URL so PrismaClient's constructor passes during page-data collection;
# no database is touched at build time. Real URL comes from compose at runtime.
ENV DATABASE_URL="file:/tmp/ubatku-build.db"
# Inlined into the client bundle at build time (compose passes it from the server env).
ARG NEXT_PUBLIC_GOOGLE_ENABLED=0
ENV NEXT_PUBLIC_GOOGLE_ENABLED=${NEXT_PUBLIC_GOOGLE_ENABLED}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
# Prisma CLI + tsx for migrations and seeding at startup (entrypoint.sh).
# bcryptjs is installed into /app/node_modules below because require() does not
# resolve global modules, and the standalone trace may not include it.
RUN npm install -g prisma@6 tsx@4 \
    && addgroup -S nodejs -g 1001 \
    && adduser -S nextjs -u 1001
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/public ./public
COPY --from=build --chown=nextjs:nodejs /app/prisma ./prisma
COPY --from=build --chown=nextjs:nodejs /app/package.json ./package.json
COPY --chown=nextjs:nodejs deploy/entrypoint.sh ./entrypoint.sh
RUN cd /app \
    && npm install --no-save --no-package-lock bcryptjs \
    && chmod +x ./entrypoint.sh \
    && mkdir -p /data \
    && chown nextjs:nodejs /data
USER nextjs
EXPOSE 3000
VOLUME /data
ENTRYPOINT ["./entrypoint.sh"]
