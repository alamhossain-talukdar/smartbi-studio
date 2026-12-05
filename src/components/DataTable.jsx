// Interactive data grid: search, sort, pagination, column visibility, per-column filters, CSV download.
import { useMemo, useState, useEffect } from 'react';
import { Search, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ArrowUp, ArrowDown, Columns3, Download, FilterX } from 'lucide-react';
import { Button, Input, Select, Dropdown, cx } from './ui';
import FieldIcon from './FieldIcon';
import { formatCell } from '../utils/format';
import { exportCsv } from '../services/exporters';

function matchFilter(v, f, type) {
  if (!f) return true;
  const s = f.trim();
  if (!s) return true;
  if (s === '(blank)' || s === '=') return v === null || v === undefined || v === '';
  if (type === 'number' && typeof v === 'number') {
    const m = s.match(/^(>=|<=|>|<|=)?\s*(-?\d+(\.\d+)?)$/);
    if (m) {
      const n = Number(m[2]);
      switch (m[1]) {
        case '>': return v > n;
        case '<': return v < n;
        case '>=': return v >= n;
        case '<=': return v <= n;
        default: return v === n;
      }
    }
    const r = s.match(/^(-?\d+(\.\d+)?)\s*-\s*(-?\d+(\.\d+)?)$/);
    if (r) return v >= Number(r[1]) && v <= Number(r[3]);
  }
  if (v === null || v === undefined) return false;
  return String(v).toLowerCase().includes(s.toLowerCase());
}

export default function DataTable({ rows, columns, pageSize: initialPageSize = 25, name = 'data', toolbarExtra, onPageSizeChange }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState(null); // {col, dir}
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [hidden, setHidden] = useState([]);
  const [colFilters, setColFilters] = useState({});
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => { setPage(0); }, [search, sort, colFilters, rows]);
  const visibleCols = columns.filter((c) => !hidden.includes(c.name));
  const types = useMemo(() => Object.fromEntries(columns.map((c) => [c.name, c.type])), [columns]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cf = Object.entries(colFilters).filter(([, v]) => v && v.trim());
    let out = rows;
    if (q || cf.length) {
      out = rows.filter((r) => {
        if (q) {
          let hit = false;
          for (const c of columns) { const v = r[c.name]; if (v !== null && v !== undefined && String(v).toLowerCase().includes(q)) { hit = true; break; } }
          if (!hit) return false;
        }
        for (const [c, f] of cf) if (!matchFilter(r[c], f, types[c])) return false;
        return true;
      });
    }
    if (sort) {
      const { col, dir } = sort;
      const mul = dir === 'asc' ? 1 : -1;
      out = [...out].sort((a, b) => {
        const x = a[col];
        const y = b[col];
        if (x === y) return 0;
        if (x === null || x === undefined || x === '') return 1;
        if (y === null || y === undefined || y === '') return -1;
        return (x > y ? 1 : -1) * mul;
      });
    }
    return out;
  }, [rows, columns, search, sort, colFilters, types]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice(page * pageSize, page * pageSize + pageSize);
  const toggleSort = (col) => setSort((s) => (!s || s.col !== col ? { col, dir: 'asc' } : s.dir === 'asc' ? { col, dir: 'desc' } : null));
  const activeColFilters = Object.values(colFilters).filter((v) => v && v.trim()).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <Input className="pl-9" placeholder={`Search ${rows.length.toLocaleString()} rows…`} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Button variant={showFilters || activeColFilters ? 'primary' : 'secondary'} size="sm" onClick={() => setShowFilters((s) => !s)}>Column filters{activeColFilters ? ` (${activeColFilters})` : ''}</Button>
        {activeColFilters > 0 && <Button variant="ghost" size="sm" icon={FilterX} onClick={() => setColFilters({})}>Clear</Button>}
        <Dropdown trigger={<Button variant="secondary" size="sm" icon={Columns3}>Columns ({visibleCols.length}/{columns.length})</Button>}>
          <div className="max-h-72 w-64 overflow-y-auto p-1" onClick={(e) => e.stopPropagation()}>
            <div className="mb-1 flex gap-1 px-2 pt-1">
              <button type="button" className="text-xs text-brand-600" onClick={() => setHidden([])}>Show all</button>
              <span className="text-xs text-ink-300">·</span>
              <button type="button" className="text-xs text-brand-600" onClick={() => setHidden(columns.map((c) => c.name))}>Hide all</button>
            </div>
            {columns.map((c) => (
              <label key={c.name} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-ink-50 dark:hover:bg-ink-800">
                <input type="checkbox" checked={!hidden.includes(c.name)} onChange={() => setHidden((h) => (h.includes(c.name) ? h.filter((x) => x !== c.name) : [...h, c.name]))} className="rounded border-ink-300 text-brand-500" />
                <FieldIcon type={c.type} /><span className="truncate">{c.name}</span>
              </label>
            ))}
          </div>
        </Dropdown>
        <Button variant="secondary" size="sm" icon={Download} onClick={() => exportCsv(`${name}_filtered`, filtered, visibleCols)} data-tip="Download the rows currently matching search & filters">Filtered CSV</Button>
        {toolbarExtra}
      </div>
      {showFilters && <p className="text-xs text-ink-500">Tip: type text to match, or for numbers use <code>&gt;100</code>, <code>&lt;=5</code>, <code>10-20</code>. Use <code>(blank)</code> for empty cells.</p>}

      <div className="overflow-auto rounded-xl border border-ink-200 dark:border-ink-800" style={{ maxHeight: '62vh' }}>
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-ink-50 dark:bg-ink-900">
            <tr>
              <th className="w-12 border-b border-ink-200 px-3 py-2 text-left text-xs font-medium text-ink-400 dark:border-ink-800">#</th>
              {visibleCols.map((c) => (
                <th key={c.name} className="border-b border-ink-200 px-3 py-2 text-left dark:border-ink-800">
                  <button type="button" onClick={() => toggleSort(c.name)} className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-ink-600 hover:text-ink-900 dark:text-ink-300 dark:hover:text-white">
                    <FieldIcon type={c.type} />{c.name}
                    {sort?.col === c.name && (sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                  </button>
                  {showFilters && (
                    <input className="mt-1 w-full min-w-[90px] rounded border border-ink-200 bg-white px-1.5 py-0.5 text-xs font-normal dark:border-ink-700 dark:bg-ink-850" placeholder="filter…" value={colFilters[c.name] || ''} onChange={(e) => setColFilters((f) => ({ ...f, [c.name]: e.target.value }))} />
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r, i) => (
              <tr key={i} className="border-b border-ink-100 last:border-0 hover:bg-brand-50/40 dark:border-ink-800 dark:hover:bg-ink-800/40">
                <td className="px-3 py-1.5 text-xs text-ink-400">{page * pageSize + i + 1}</td>
                {visibleCols.map((c) => {
                  const v = r[c.name];
                  const empty = v === null || v === undefined || v === '';
                  return <td key={c.name} className={cx('whitespace-nowrap px-3 py-1.5', c.type === 'number' && 'text-right tabular-nums', empty && 'text-ink-300 dark:text-ink-600')}>{empty ? 'null' : formatCell(v, c.type)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {!pageRows.length && <div className="p-10 text-center text-sm text-ink-500">No rows match your search or filters.</div>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-500">
        <span>{filtered.length === rows.length ? `${rows.length.toLocaleString()} rows` : `${filtered.length.toLocaleString()} of ${rows.length.toLocaleString()} rows`}</span>
        <div className="flex items-center gap-1">
          <Select className="w-[110px] py-1 text-xs" value={pageSize} onChange={(v) => { setPageSize(Number(v)); onPageSizeChange?.(Number(v)); }} options={[10, 25, 50, 100, 250].map((n) => ({ value: n, label: `${n} / page` }))} />
          <button type="button" className="rounded p-1.5 hover:bg-ink-100 disabled:opacity-30 dark:hover:bg-ink-800" disabled={page === 0} onClick={() => setPage(0)} aria-label="First page"><ChevronsLeft className="h-4 w-4" /></button>
          <button type="button" className="rounded p-1.5 hover:bg-ink-100 disabled:opacity-30 dark:hover:bg-ink-800" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
          <span className="px-2 text-xs">Page {page + 1} / {pages}</span>
          <button type="button" className="rounded p-1.5 hover:bg-ink-100 disabled:opacity-30 dark:hover:bg-ink-800" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
          <button type="button" className="rounded p-1.5 hover:bg-ink-100 disabled:opacity-30 dark:hover:bg-ink-800" disabled={page >= pages - 1} onClick={() => setPage(pages - 1)} aria-label="Last page"><ChevronsRight className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  );
}
