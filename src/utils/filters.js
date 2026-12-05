// Dashboard filtering: categorical selections, date range, numeric range and free-text search.

/**
 * filters = {
 *   values: { [column]: string[] },        // categorical include-list
 *   dateRange: { column, from, to } | null, // ISO strings (inclusive)
 *   search: string,
 * }
 */
export const emptyFilters = () => ({ values: {}, dateRange: null, search: '' });

export function hasActiveFilters(f) {
  if (!f) return false;
  return Object.values(f.values || {}).some((v) => v && v.length) || !!(f.dateRange && (f.dateRange.from || f.dateRange.to)) || !!(f.search && f.search.trim());
}

export function applyFilters(rows, filters, columns) {
  if (!filters || !hasActiveFilters(filters)) return rows;
  const valueEntries = Object.entries(filters.values || {}).filter(([, v]) => v && v.length).map(([k, v]) => [k, new Set(v.map(String))]);
  const dr = filters.dateRange && filters.dateRange.column && (filters.dateRange.from || filters.dateRange.to) ? filters.dateRange : null;
  const q = (filters.search || '').trim().toLowerCase();
  const textCols = q ? columns.map((c) => c.name) : [];
  return rows.filter((r) => {
    for (const [col, set] of valueEntries) {
      const v = r[col];
      if (!set.has(v === null || v === undefined ? '(blank)' : String(v))) return false;
    }
    if (dr) {
      const v = r[dr.column];
      if (!v) return false;
      const d = String(v).slice(0, 10);
      if (dr.from && d < dr.from) return false;
      if (dr.to && d > dr.to) return false;
    }
    if (q) {
      let hit = false;
      for (const c of textCols) {
        const v = r[c];
        if (v !== null && v !== undefined && String(v).toLowerCase().includes(q)) { hit = true; break; }
      }
      if (!hit) return false;
    }
    return true;
  });
}

export function distinctValues(rows, column, limit = 500) {
  const counts = new Map();
  for (const r of rows) {
    const v = r[column];
    const k = v === null || v === undefined || v === '' ? '(blank)' : String(v);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .slice(0, limit)
    .map(([value, count]) => ({ value, count }));
}
