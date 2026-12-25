#!/usr/bin/env bash
# Runs every Supabase migration on a throwaway local Postgres, then the RLS tests and a
# concurrency test for the atomic credit deduction and the daily spend cap.
#   bash scripts/db-test-local.sh
# Needs Postgres 15+ binaries (initdb, pg_ctl, psql). Nothing here touches a real Supabase project.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
WORK="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
export PGHOST="$WORK" PGPORT="$PORT" PGUSER=postgres PGDATABASE=postgres

cleanup() { "$PGBIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

RUN_AS=()
if [ "$(id -u)" = "0" ]; then chown -R nobody "$WORK" 2>/dev/null || true; RUN_AS=(runuser -u nobody --); fi

"${RUN_AS[@]}" "$PGBIN/initdb" -D "$WORK/data" -U postgres -A trust >/dev/null
"${RUN_AS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -o "-k $WORK -p $PORT -c listen_addresses='' -c max_connections=200" -l "$WORK/log" -w start >/dev/null

PSQL=(psql -X -q -v ON_ERROR_STOP=1)

echo "▸ supabase stub"
"${PSQL[@]}" -f "$ROOT/supabase/tests/local/00_supabase_stub.sql" 2>&1 | grep -v -e wal_level -e HINT || true
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "▸ $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done

echo "▸ RLS + credits tests"
"${PSQL[@]}" -f "$ROOT/supabase/tests/rls.test.sql" | grep -v '^$'

echo "▸ order evidence (first-use attribution, append-only records)"
"${PSQL[@]}" -f "$ROOT/supabase/tests/order_evidence.test.sql" | grep -v '^$'

echo "▸ concurrency: 40 parallel reserves of 1 credit against a balance of 20"
U='00000000-0000-4000-8000-0000000000dd'
"${PSQL[@]}" -c "insert into auth.users (id, email) values ('$U', 'race@test.local');" \
             -c "set role service_role; select public.grant_credits('$U', 20, 'bonus', 'race');" >/dev/null
for i in $(seq 1 40); do
  psql -X -q -t -c "set role service_role; select public.reserve_credits('$U', gen_random_uuid(), 1, 'race');" >/dev/null 2>&1 &
done
wait
read -r BAL HELD HOLDS < <(psql -X -q -t -A -F' ' -c "select w.balance, w.held, (select count(*) from public.credit_holds h where h.user_id = w.user_id) from public.wallets w where w.user_id = '$U';")
echo "  balance=$BAL held=$HELD holds=$HOLDS"
[ "$BAL" = "0" ] && [ "$HELD" = "20" ] && [ "$HOLDS" = "20" ] || { echo "FAIL: credit race"; exit 1; }

echo "▸ concurrency: 50 parallel \$0.05 spend reservations against a \$1.00 cap"
"${PSQL[@]}" -c "delete from public.spend_daily; update public.app_settings set value = '1.00' where key = 'spend.daily_cap_usd';" >/dev/null
for i in $(seq 1 50); do
  psql -X -q -t -c "set role service_role; select public.reserve_spend('fal', 0.05);" >/dev/null 2>&1 &
done
wait
SPENT=$(psql -X -q -t -A -c "select sum(usd)::numeric(10,2) from public.spend_daily;")
echo "  spent=\$$SPENT"
[ "$SPENT" = "1.00" ] || { echo "FAIL: spend cap race"; exit 1; }

echo "▸ concurrency: 60 parallel start_generation (balance 10 ✦, cap \$0.30, \$0.05 each)"
G='00000000-0000-4000-8000-0000000000ee'
"${PSQL[@]}" -c "delete from public.spend_daily; update public.app_settings set value = '0.30' where key = 'spend.daily_cap_usd';" \
             -c "insert into auth.users (id, email) values ('$G', 'race2@test.local');" \
             -c "set role service_role; select public.grant_credits('$G', 10, 'bonus', 'race');" >/dev/null
for i in $(seq 1 60); do
  psql -X -q -t -c "set role service_role; select public.start_generation('$G', 'image.create', 'flux-schnell', 'race', null, '{}', '[]', null, 1, 0.05, 'replicate', 1000, 180, 'race', false);" >/dev/null 2>&1 &
done
wait
read -r BAL HELD GENS SPENT < <(psql -X -q -t -A -F' ' -c "select w.balance, w.held, (select count(*) from public.generations g where g.user_id = w.user_id), (select sum(usd)::numeric(10,2) from public.spend_daily) from public.wallets w where w.user_id = '$G';")
echo "  balance=$BAL held=$HELD generations=$GENS spent=\$$SPENT"
[ "$BAL" = "4" ] && [ "$HELD" = "6" ] && [ "$GENS" = "6" ] && [ "$SPENT" = "0.30" ] || { echo "FAIL: generation start race"; exit 1; }
"${PSQL[@]}" -c "update public.app_settings set value = '1.00' where key = 'spend.daily_cap_usd';" -c "delete from public.spend_daily;" >/dev/null
for i in $(seq 1 30); do
  psql -X -q -t -c "set role service_role; select public.start_generation('$G', 'image.create', 'flux-schnell', 'race', null, '{}', '[]', null, 1, 0.01, 'replicate', 1000, 180, 'race', false);" >/dev/null 2>&1 &
done
wait
read -r BAL GENS SPENT < <(psql -X -q -t -A -F' ' -c "select w.balance, (select count(*) from public.generations g where g.user_id = w.user_id), (select sum(usd)::numeric(10,2) from public.spend_daily) from public.wallets w where w.user_id = '$G';")
echo "  then 30 more at \$0.01 with 4 ✦ left: balance=$BAL generations=$GENS spent=\$$SPENT"
[ "$BAL" = "0" ] && [ "$GENS" = "10" ] && [ "$SPENT" = "0.04" ] || { echo "FAIL: no negative balance / budget returned"; exit 1; }

echo "▸ backup round trip (export → encrypt → restore into PGlite and an empty Postgres)"
node "$ROOT/scripts/db-backup-test-local.mjs"

echo "✓ all database tests passed"
