#!/bin/sh
# UbatKu container entrypoint — migrate, seed (once), then serve.
set -e

echo "[ubatku] applying database migrations..."
prisma migrate deploy --schema prisma/schema.prisma

echo "[ubatku] seeding demo data (skips if present)..."
prisma db seed --schema prisma/schema.prisma

echo "[ubatku] starting server..."
exec node server.js
