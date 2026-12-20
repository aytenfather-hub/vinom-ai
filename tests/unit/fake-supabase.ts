/**
 * A tiny in-memory stand-in for the Supabase service client, enough for the query shapes our server modules use:
 * from(t).select/insert/update/delete + eq/is/in/order/range/limit + maybeSingle/single, and rpc().
 * Every query is recorded (table, op, columns, filters) so tests can assert what was asked of the database.
 */
type Row = Record<string, unknown>;
type Filter = [string, 'eq' | 'is' | 'in', unknown];
export type Recorded = { table: string; op: 'select' | 'insert' | 'update' | 'delete'; cols?: string; filters: Filter[]; values?: unknown };

export function fakeSupabase(tables: Record<string, Row[]>) {
  const queries: Recorded[] = [];
  const rpcs: { name: string; args: Record<string, unknown> }[] = [];
  let seq = 0;

  function builder(table: string) {
    const rec: Recorded = { table, op: 'select', filters: [] };
    let returning = false;
    let cols = '*';
    let limit = Infinity;
    let range: [number, number] | null = null;
    let order: [string, boolean] | null = null;
    let inserted: Row[] = [];
    queries.push(rec);

    const match = (r: Row) => rec.filters.every(([c, op, v]) => (op === 'eq' ? r[c] === v : op === 'is' ? (r[c] ?? null) === v : (v as unknown[]).includes(r[c])));
    const project = (r: Row) => {
      if (cols.trim() === '*') return { ...r };
      return Object.fromEntries(cols.split(',').map((c) => c.trim()).filter(Boolean).map((c) => [c, r[c] ?? null]));
    };
    const run = (): { data: Row[]; error: null } => {
      const rows = (tables[table] ??= []);
      if (rec.op === 'insert') return { data: inserted.map(project), error: null };
      let hit = rows.filter(match);
      if (rec.op === 'update') { for (const r of hit) Object.assign(r, rec.values as Row); return { data: returning ? hit.map(project) : [], error: null }; }
      if (rec.op === 'delete') { tables[table] = rows.filter((r) => !match(r)); return { data: hit.map(project), error: null }; }
      if (order) { const [c, asc] = order; hit = [...hit].sort((a, b) => String(a[c]).localeCompare(String(b[c])) * (asc ? 1 : -1)); }
      if (range) hit = hit.slice(range[0], range[1] + 1);
      return { data: hit.slice(0, limit).map(project), error: null };
    };

    const q = {
      select(c = '*') { if (rec.op === 'select') { cols = c; rec.cols = c; } else { returning = true; cols = c; } return q; },
      insert(v: Row | Row[]) {
        rec.op = 'insert'; rec.values = v;
        inserted = (Array.isArray(v) ? v : [v]).map((r) => ({ id: `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`, created_at: new Date(Date.now() + seq).toISOString(), ...r }));
        (tables[table] ??= []).push(...inserted);
        return q;
      },
      upsert(v: Row | Row[]) { return q.insert(v); },
      update(v: Row) { rec.op = 'update'; rec.values = v; return q; },
      delete() { rec.op = 'delete'; return q; },
      eq(c: string, v: unknown) { rec.filters.push([c, 'eq', v]); return q; },
      is(c: string, v: unknown) { rec.filters.push([c, 'is', v]); return q; },
      in(c: string, v: unknown[]) { rec.filters.push([c, 'in', v]); return q; },
      order(c: string, o?: { ascending?: boolean }) { order = [c, o?.ascending !== false]; return q; },
      range(a: number, b: number) { range = [a, b]; return q; },
      limit(n: number) { limit = n; return q; },
      maybeSingle() { const { data } = run(); return Promise.resolve({ data: data[0] ?? null, error: null }); },
      single() { const { data } = run(); return Promise.resolve(data[0] ? { data: data[0], error: null } : { data: null, error: { message: 'no rows' } }); },
      then<A, B>(ok: (v: { data: Row[]; error: null }) => A, bad?: (e: unknown) => B) { return Promise.resolve(run()).then(ok, bad); },
    };
    return q;
  }

  const client = {
    from: (t: string) => builder(t),
    rpc: (name: string, args: Record<string, unknown>) => { rpcs.push({ name, args }); return Promise.resolve({ data: name === 'admin_set_status' ? 'ok' : null, error: null }); },
  };
  return { client, tables, queries, rpcs };
}
