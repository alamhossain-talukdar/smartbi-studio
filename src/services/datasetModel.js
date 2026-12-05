// Dataset model: original (raw) rows are never modified. Processed rows are rebuilt by replaying
// type overrides + cleaning steps on top of the raw rows.
import { typeRows } from '../utils/typeDetection';
import { rowKey } from '../utils/profiler';
import { median } from '../utils/profiler';
import { uid } from '../utils/format';

export function createDataset({ name, headers, rows, source }) {
  const ds = {
    id: uid('ds'),
    name,
    source: { importedAt: Date.now(), ...source },
    rawHeaders: headers,
    rawRows: rows,
    typeOverrides: {},
    steps: [],
    version: 1,
  };
  return materialize(ds);
}

/** Rebuild columns and processed rows. */
export function materialize(ds) {
  const typed = typeRows(ds.rawRows, ds.rawHeaders, ds.typeOverrides || {});
  let columns = typed.columns.map((c) => ({ ...c, original: c.name }));
  let rows = typed.rows;
  for (const step of ds.steps || []) ({ columns, rows } = applyStep(step, columns, rows));
  return { ...ds, columns, rows, updatedAt: Date.now() };
}

export function applyStep(step, columns, rows) {
  switch (step.op) {
    case 'rename': {
      if (!columns.some((c) => c.name === step.from) || columns.some((c) => c.name === step.to)) return { columns, rows };
      const cols = columns.map((c) => (c.name === step.from ? { ...c, name: step.to } : c));
      const out = rows.map((r) => {
        const o = {};
        for (const c of columns) o[c.name === step.from ? step.to : c.name] = r[c.name];
        return o;
      });
      return { columns: cols, rows: out };
    }
    case 'removeColumn': {
      const cols = columns.filter((c) => c.name !== step.column);
      return { columns: cols, rows: rows.map((r) => { const o = { ...r }; delete o[step.column]; return o; }) };
    }
    case 'dedupe': {
      const seen = new Set();
      const out = [];
      for (const r of rows) { const k = rowKey(r, columns); if (!seen.has(k)) { seen.add(k); out.push(r); } }
      return { columns, rows: out };
    }
    case 'dropEmptyRows': {
      const target = step.column ? [step.column] : null;
      const out = rows.filter((r) => (target
        ? !(r[target[0]] === null || r[target[0]] === undefined || r[target[0]] === '')
        : columns.some((c) => !(r[c.name] === null || r[c.name] === undefined || r[c.name] === ''))));
      return { columns, rows: out };
    }
    case 'fill': {
      const col = columns.find((c) => c.name === step.column);
      if (!col) return { columns, rows };
      let value = step.value;
      const present = rows.map((r) => r[col.name]).filter((v) => v !== null && v !== undefined && v !== '');
      if (step.strategy === 'zero') value = 0;
      else if (step.strategy === 'mean') value = present.length ? present.reduce((a, b) => a + b, 0) / present.length : 0;
      else if (step.strategy === 'median') value = median([...present].sort((a, b) => a - b)) ?? 0;
      else if (step.strategy === 'mode') {
        const counts = new Map();
        present.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
        value = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      } else if (step.strategy === 'unknown') value = 'Unknown';
      else if (step.strategy === 'previous') {
        let last = null;
        return { columns, rows: rows.map((r) => { const v = r[col.name]; if (v === null || v === undefined || v === '') return { ...r, [col.name]: last }; last = v; return r; }) };
      }
      if (col.type === 'number' && typeof value === 'string') { const n = Number(value); value = Number.isFinite(n) ? n : null; }
      if (col.type === 'number' && typeof value === 'number' && step.strategy === 'mean') value = Math.round(value * 100) / 100;
      return { columns, rows: rows.map((r) => (r[col.name] === null || r[col.name] === undefined || r[col.name] === '' ? { ...r, [col.name]: value } : r)) };
    }
    case 'trim': {
      const textCols = columns.filter((c) => c.type === 'text').map((c) => c.name);
      return { columns, rows: rows.map((r) => { const o = { ...r }; for (const c of textCols) if (typeof o[c] === 'string') o[c] = o[c].replace(/\s+/g, ' ').trim(); return o; }) };
    }
    case 'case': {
      const fn = step.mode === 'upper' ? (s) => s.toUpperCase() : step.mode === 'lower' ? (s) => s.toLowerCase() : (s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
      return { columns, rows: rows.map((r) => (typeof r[step.column] === 'string' ? { ...r, [step.column]: fn(r[step.column]) } : r)) };
    }
    default:
      return { columns, rows };
  }
}

export function addStep(ds, step) {
  return materialize({ ...ds, steps: [...(ds.steps || []), { ...step, at: Date.now() }], version: (ds.version || 1) + 1 });
}

export function undoStep(ds) {
  return materialize({ ...ds, steps: (ds.steps || []).slice(0, -1), version: (ds.version || 1) + 1 });
}

export function resetDataset(ds) {
  return materialize({ ...ds, steps: [], typeOverrides: {}, version: (ds.version || 1) + 1 });
}

export function setColumnType(ds, columnName, type) {
  const col = ds.columns.find((c) => c.name === columnName);
  const original = col?.original || columnName;
  return materialize({ ...ds, typeOverrides: { ...(ds.typeOverrides || {}), [original]: type }, version: (ds.version || 1) + 1 });
}

/** Append multiple parsed sheets into a single dataset (union of columns). */
export function appendSheets(sheets) {
  const headers = [];
  sheets.forEach((s) => s.headers.forEach((h) => { if (!headers.includes(h)) headers.push(h); }));
  const withSheet = !headers.includes('Sheet');
  if (withSheet) headers.push('Sheet');
  const rows = [];
  sheets.forEach((s) => s.rows.forEach((r) => rows.push(withSheet ? { ...r, Sheet: s.name } : r)));
  return { headers, rows };
}

/** Lightweight serialisable version for storage (rows are rebuilt on load). */
export function toStorable(ds) {
  const { columns, rows, ...rest } = ds;
  return rest;
}

const SUMMARY_KEYS = ['id', 'name', 'source', 'version'];
export function summary(ds) {
  const o = {};
  SUMMARY_KEYS.forEach((k) => { o[k] = ds[k]; });
  o.rowCount = ds.rows?.length || 0;
  o.columnCount = ds.columns?.length || 0;
  return o;
}
