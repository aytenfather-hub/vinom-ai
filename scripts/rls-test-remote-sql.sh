#!/usr/bin/env bash
# Prints supabase/tests/rls.test.sql as one self-contained SQL script for a REAL Supabase project
# (SQL editor / MCP execute_sql). Everything runs in one transaction that is always rolled back:
# the script ends by raising 'RLS_OK <n>' on success (or 'FAIL: ...' on the first failure), so no
# test user, file or row is ever left behind.
set -euo pipefail
F="$(cd "$(dirname "$0")/.." && pwd)/supabase/tests/rls.test.sql"
declare -A V
while read -r name val; do V[$name]="$val"; done < <(sed -n "s/^\\\\set \([a-zA-Z0-9]*\) *'\\\\'\(.*\)\\\\''$/\1 '\2'/p" "$F")
echo "begin;"
grep -v -e '^\\' -e '\\gset$' "$F" | while IFS= read -r line; do
  for k in "${!V[@]}"; do line="${line//:$k/${V[$k]}}"; done
  printf '%s\n' "$line"
done
echo "do \$\$ begin raise exception 'RLS_OK %', (select count(*) from tests.passed); end \$\$;"
