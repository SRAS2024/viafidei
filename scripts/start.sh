#!/bin/sh
# Container start script. Used by both the Dockerfile CMD and Railway's
# startCommand. Four responsibilities, each fail-fast:
#
#   1. Wait briefly for the database to accept a connection. Railway can
#      spin up the web container before the linked Postgres service is
#      ready, so we poll for up to 60s before giving up.
#
#   2. Run `prisma migrate deploy`. If it fails, exit non-zero so the
#      deploy fails immediately instead of letting the Next.js server come
#      up against a half-migrated schema and serve 500s for every request.
#      Railway's restart policy will retry; if the migration is genuinely
#      broken the deploy stays red, which is the correct signal.
#
#   3. Run scripts/validate-db.js. This double-checks that every required
#      table, column, and migration row is in place after migrate deploy
#      claims to have succeeded. If validation fails, exit non-zero — same
#      reasoning as step 2: we'd rather have a failing deploy than a
#      running container with a broken database.
#
#   4. exec into the Next.js standalone server so signals (SIGTERM on
#      Railway redeploy) reach Node directly instead of the shell.
set -u

PRISMA_CLI="node node_modules/prisma/build/index.js"
DB_PROBE='node -e "const{PrismaClient}=require(\"@prisma/client\");const p=new PrismaClient();p.\$queryRaw\`SELECT 1\`.then(()=>{p.\$disconnect();process.exit(0)}).catch(()=>process.exit(1))"'

log() { echo "[start] $*"; }
fail() {
  log "FATAL $*"
  exit 1
}

log "viafidei container starting at $(date -u +%FT%TZ)"
log "node $(node --version), platform $(uname -srm), cwd $(pwd)"

# 1. Wait for DB. 30 attempts × 2s ≈ 60s total. Bounded so a permanently
# unreachable DB doesn't make the container hang past Railway's healthcheck
# timeout — but unlike before, an unreachable DB is now a hard failure.
log "waiting for database to accept connections (up to 60s)..."
i=0
until eval "$DB_PROBE" >/dev/null 2>&1; do
  i=$((i + 1))
  if [ "$i" -ge 30 ]; then
    fail "database unreachable after 60s — refusing to start server"
  fi
  sleep 2
done
log "database reachable after $((i * 2))s"

# 2. Migrations. Delegated to scripts/migrate-deploy.sh, which runs
# `migrate deploy` and self-heals the one recoverable wedge — a migration
# recorded as failed (P3009) whose SQL is certified idempotent — by marking
# it rolled-back and retrying once. Any other failure (or a non-idempotent
# wedged migration) still exits non-zero here, so the container fails the
# deploy instead of starting against a half-applied schema.
log "applying database migrations..."
if ! PRISMA_CLI="$PRISMA_CLI" MIGRATIONS_DIR="prisma/migrations" sh ./scripts/migrate-deploy.sh; then
  fail "database migrations failed — refusing to start server"
fi
log "migrations OK"

# 3. Post-migration validation: tables, columns, migration history, sample
# read on every public content table. See scripts/validate-db.js.
log "validating database schema..."
if ! node ./scripts/validate-db.js; then
  fail "database validation failed — refusing to start server"
fi
log "database validation OK"
# Official parish verifications (owner item 10): committed data files, applied by a guarded,
# idempotent loader that skips any row changed since it was read. It never fails the deploy.
log "applying parish verifications..."
node ./scripts/apply-parish-verifications.js || log "parish verifications skipped"

# 4. Hand off. exec replaces this shell so Node owns PID 1 and receives signals.
# The heap is capped at 1536 MB for the server alone (not through NODE_OPTIONS, which
# would also cap the probe, migrations and validation above). With no flag, Node on this
# 24 GB container allows a 4 GB heap and grows it fourfold after each crawler burst,
# keeping the slack until the next deploy. The cap is above anything the whole container
# has ever used; the server logs its heap limit at start and its memory peaks every half
# hour ("runtime.heap_limit", "runtime.memory": src/lib/observability/memory-timer.ts).
log "starting next.js standalone server on ${HOSTNAME:-0.0.0.0}:${PORT:-3000}"
exec node --max-old-space-size=1536 server.js
