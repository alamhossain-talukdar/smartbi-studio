// Dashboard filter bar: categorical multi-selects, date range, search, reset + active filter chips.
import { useMemo, useState, useRef, useEffect } from 'react';
import { ChevronDown, Search, FilterX, X, Calendar, Plus, SlidersHorizontal } from 'lucide-react';
import { distinctValues, hasActiveFilters } from '../utils/filters';
import { Button, cx } from './ui';

function MultiSelect({ field, values, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const fn = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, [open]);
  const shown = values.filter((v) => v.value.toLowerCase().includes(q.toLowerCase()));
  const active = selected && selected.length;
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} className={cx('flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors', active ? 'border-brand-400 bg-brand-50 text-brand-700 dark:border-brand-600 dark:bg-brand-900/30 dark:text-brand-200' : 'border-ink-200 bg-white text-ink-700 hover:border-ink-300 dark:border-ink-700 dark:bg-ink-850 dark:text-ink-200')}>
        <span className="max-w-[140px] truncate">{field}</span>
        {active ? <span className="rounded bg-brand-500 px-1.5 text-[10px] font-bold text-white">{selected.length}</span> : null}
        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
      </button>
      {open && (
        <div className="absolute left-0 z-40 mt-1 w-64 animate-fadeIn rounded-xl border border-ink-200 bg-white p-2 shadow-pop dark:border-ink-700 dark:bg-ink-850">
          <input autoFocus className="mb-2 w-full rounded-lg border border-ink-200 px-2 py-1 text-sm dark:border-ink-700 dark:bg-ink-900" placeholder={`Search ${field}…`} value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="mb-1 flex justify-between px-1 text-xs">
            <button type="button" className="text-brand-600" onClick={() => onChange(shown.map((v) => v.value))}>Select all</button>
            <button type="button" className="text-ink-500" onClick={() => onChange([])}>Clear</button>
          </div>
          <div className="max-h-60 overflow-y-auto">
            {shown.map((v) => {
              const on = selected?.includes(v.value);
              return (
                <label key={v.value} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-ink-50 dark:hover:bg-ink-800">
                  <input type="checkbox" checked={!!on} onChange={() => onChange(on ? selected.filter((x) => x !== v.value) : [...(selected || []), v.value])} className="rounded border-ink-300 text-brand-500" />
                  <span className="flex-1 truncate">{v.value}</span>
                  <span className="text-[11px] text-ink-400">{v.count}</span>
                </label>
              );
            })}
            {!shown.length && <p className="p-2 text-xs text-ink-500">No values</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function FilterBar({ rows, columns, filters, onChange, filterFields, onFilterFieldsChange, filteredCount }) {
  const dateCols = columns.filter((c) => c.type === 'date');
  const candidates = useMemo(() => columns.filter((c) => (c.type === 'text' || c.type === 'boolean' || c.type === 'number')), [columns]);
  const valuesByField = useMemo(() => {
    const o = {};
    filterFields.forEach((f) => { o[f] = distinctValues(rows, f, 1000); });
    return o;
  }, [rows, filterFields]);
  const [addOpen, setAddOpen] = useState(false);
  const dr = filters.dateRange || { column: dateCols[0]?.name || '', from: '', to: '' };
  const minMax = useMemo(() => {
    if (!dr.column) return {};
    let min = null; let max = null;
    for (const r of rows) { const v = r[dr.column]; if (!v) continue; const d = String(v).slice(0, 10); if (!min || d < min) min = d; if (!max || d > max) max = d; }
    return { min, max };
  }, [rows, dr.column]);
  const setValues = (field, vals) => onChange({ ...filters, values: { ...filters.values, [field]: vals } });
  const active = hasActiveFilters(filters);
  const chips = Object.entries(filters.values || {}).filter(([, v]) => v && v.length);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <SlidersHorizontal className="h-4 w-4 text-ink-400" />
        {filterFields.map((f) => (
          <MultiSelect key={f} field={f} values={valuesByField[f] || []} selected={filters.values?.[f] || []} onChange={(v) => setValues(f, v)} />
        ))}
        <div className="relative">
          <button type="button" onClick={() => setAddOpen((o) => !o)} className="flex items-center gap-1 rounded-lg border border-dashed border-ink-300 px-2.5 py-1.5 text-xs text-ink-500 hover:border-brand-400 hover:text-brand-600 dark:border-ink-600"><Plus className="h-3.5 w-3.5" />Filter</button>
          {addOpen && (
            <div className="absolute left-0 z-40 mt-1 max-h-72 w-56 overflow-y-auto rounded-xl border border-ink-200 bg-white p-1 shadow-pop dark:border-ink-700 dark:bg-ink-850" onMouseLeave={() => setAddOpen(false)}>
              {candidates.map((c) => {
                const on = filterFields.includes(c.name);
                return (
                  <button key={c.name} type="button" onClick={() => onFilterFieldsChange(on ? filterFields.filter((x) => x !== c.name) : [...filterFields, c.name])} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-ink-50 dark:hover:bg-ink-800">
                    <input type="checkbox" readOnly checked={on} className="rounded border-ink-300 text-brand-500" /><span className="truncate">{c.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {dateCols.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-ink-200 bg-white px-2 py-1 text-sm dark:border-ink-700 dark:bg-ink-850">
            <Calendar className="h-3.5 w-3.5 text-ink-400" />
            {dateCols.length > 1 && (
              <select className="bg-transparent text-xs focus:outline-none" value={dr.column} onChange={(e) => onChange({ ...filters, dateRange: { ...dr, column: e.target.value } })}>
                {dateCols.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
              </select>
            )}
            <input type="date" aria-label="From date" className="w-[126px] bg-transparent text-xs focus:outline-none dark:[color-scheme:dark]" min={minMax.min || undefined} max={minMax.max || undefined} value={dr.from || ''} onChange={(e) => onChange({ ...filters, dateRange: { ...dr, from: e.target.value } })} />
            <span className="text-ink-400">–</span>
            <input type="date" aria-label="To date" className="w-[126px] bg-transparent text-xs focus:outline-none dark:[color-scheme:dark]" min={minMax.min || undefined} max={minMax.max || undefined} value={dr.to || ''} onChange={(e) => onChange({ ...filters, dateRange: { ...dr, to: e.target.value } })} />
          </div>
        )}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
          <input className="w-44 rounded-lg border border-ink-200 bg-white py-1.5 pl-8 pr-2 text-sm focus:border-brand-400 focus:outline-none dark:border-ink-700 dark:bg-ink-850" placeholder="Search data…" value={filters.search || ''} onChange={(e) => onChange({ ...filters, search: e.target.value })} />
        </div>
        {active && <Button size="sm" variant="ghost" icon={FilterX} onClick={() => onChange({ values: {}, dateRange: null, search: '' })}>Reset filters</Button>}
        <span className="ml-auto text-xs text-ink-500">{filteredCount.toLocaleString()} of {rows.length.toLocaleString()} rows</span>
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map(([f, vals]) => (
            <span key={f} className="inline-flex items-center gap-1 rounded-full bg-brand-500 px-2.5 py-0.5 text-xs font-medium text-white">
              {f}: {vals.length > 2 ? `${vals.slice(0, 2).join(', ')} +${vals.length - 2}` : vals.join(', ')}
              <button type="button" onClick={() => setValues(f, [])} aria-label={`Remove ${f} filter`}><X className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
