// Chart configuration form: fields (drag & drop or select), aggregation, sorting, formatting, colours.
import { useState } from 'react';
import { iconByName } from './icons';
import { Plus, Trash2, GripVertical, ArrowUpDown } from 'lucide-react';
import { CHART_TYPES, NUMBER_FORMATS, DATE_GROUPINGS, SORTS, chartTypeInfo } from '../charts/chartTypes';
import { AGGREGATIONS } from '../utils/aggregate';
import { PALETTES, getPalette } from '../charts/palettes';
import { Field, Input, Select, Toggle, cx } from './ui';
import FieldIcon from './FieldIcon';
import { useApp } from '../store/AppContext';

export function ChartTypePicker({ value, onChange }) {
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {CHART_TYPES.map((t) => {
        const Icon = iconByName(t.icon);
        return (
          <button key={t.id} type="button" onClick={() => onChange(t.id)} data-tip={t.label} className={cx('tip flex aspect-square flex-col items-center justify-center rounded-lg border text-[10px] transition-all', value === t.id ? 'border-brand-400 bg-brand-50 text-brand-600 ring-2 ring-brand-100 dark:border-brand-500 dark:bg-brand-900/30 dark:text-brand-300 dark:ring-brand-900/40' : 'border-ink-200 text-ink-500 hover:border-brand-300 hover:text-brand-600 dark:border-ink-700 dark:hover:border-brand-600')}>
            <Icon className="h-5 w-5" />
          </button>
        );
      })}
    </div>
  );
}

function DropWell({ label, hint, onDropField, children, accepts }) {
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => { if (e.dataTransfer.types.includes('text/smartbi-field')) { e.preventDefault(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.getData('text/smartbi-field');
        if (f) onDropField(JSON.parse(f));
      }}
      className={cx('rounded-xl border p-2.5 transition-colors', over ? 'border-brand-400 bg-brand-50/70 dark:bg-brand-900/20' : 'border-ink-200 bg-ink-50/50 dark:border-ink-700 dark:bg-ink-900/40')}
    >
      <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-ink-500">
        <span>{label}</span>
        {accepts && <span className="font-normal normal-case text-ink-400">{accepts}</span>}
      </div>
      {children}
      {hint && <p className="mt-1 text-[11px] text-ink-400">{hint}</p>}
    </div>
  );
}

export default function WidgetConfigPanel({ widget, onChange, columns, compact = false }) {
  const { dark } = useApp();
  const set = (patch) => onChange({ ...widget, ...patch });
  const info = chartTypeInfo(widget.type);
  const fieldOptions = columns.map((c) => ({ value: c.name, label: `${c.name} · ${c.type}` }));
  const numericOptions = columns.filter((c) => c.type === 'number').map((c) => ({ value: c.name, label: c.name }));
  const xCol = columns.find((c) => c.name === widget.x);
  const measures = widget.measures?.length ? widget.measures : [{ field: '', agg: 'sum' }];
  const setMeasure = (i, patch) => set({ measures: measures.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const addMeasure = (field = '') => {
    const col = columns.find((c) => c.name === field);
    set({ measures: [...measures.filter((m) => m.field || m.agg === 'count'), { field, agg: col && col.type !== 'number' ? 'count' : 'sum' }] });
  };
  const isTable = widget.type === 'table';
  const isKpi = widget.type === 'kpi';
  const palette = getPalette(widget.palette || 'smartbi', dark);

  return (
    <div className="space-y-4">
      <Field label="Chart title">
        <Input value={widget.title} onChange={(e) => set({ title: e.target.value })} placeholder="Chart title" />
      </Field>
      <Field label="Chart type" hint="Switching type keeps your fields where compatible.">
        <ChartTypePicker value={widget.type} onChange={(type) => set({ type })} />
        <p className="mt-1 text-xs text-ink-500">{info.label}</p>
      </Field>

      {!isKpi && (
        <DropWell
          label={widget.type === 'scatter' ? 'X-axis (numeric)' : widget.type === 'heatmap' ? 'Columns (X)' : isTable ? 'Group rows by (optional)' : 'X-axis / Category'}
          accepts="drop a field"
          onDropField={(f) => set({ x: f.name })}
          hint={xCol?.type === 'date' ? 'Date field — choose a date grouping below.' : undefined}
        >
          <Select value={widget.x} onChange={(x) => set({ x })} options={widget.type === 'scatter' ? numericOptions : fieldOptions} placeholder={isTable ? '— Raw rows —' : '— Select field —'} />
        </DropWell>
      )}

      <DropWell label={isKpi ? 'Measure' : widget.type === 'bubble' ? 'Values (X, Y, Size)' : widget.type === 'scatter' ? 'Y-axis (numeric)' : isTable && !widget.x ? 'Sort by' : 'Values / Y-axis'} accepts="drop a field" onDropField={(f) => (info.multiMeasure && !isKpi ? addMeasure(f.name) : setMeasure(0, { field: f.name, agg: f.type === 'number' ? measures[0].agg : 'count' }))}>
        <div className="space-y-2">
          {measures.slice(0, info.multiMeasure && !isKpi ? 6 : 1).map((m, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <GripVertical className="h-4 w-4 flex-shrink-0 text-ink-300" />
              <Select className="w-0 min-w-0 flex-1" value={m.field} onChange={(field) => setMeasure(i, { field, agg: columns.find((c) => c.name === field)?.type === 'number' ? m.agg === 'count' || m.agg === 'distinct' ? 'sum' : m.agg : m.agg === 'distinct' ? 'distinct' : 'count' })} options={widget.type === 'scatter' ? numericOptions : fieldOptions} placeholder={isTable && !widget.x ? '— none —' : '(count of records)'} />
              {widget.type !== 'scatter' && !(isTable && !widget.x) && (
                <Select className="w-[104px] flex-shrink-0 px-2" value={m.agg} onChange={(agg) => setMeasure(i, { agg })} options={AGGREGATIONS.map((a) => ({ value: a.id, label: a.label }))} />
              )}
              {measures.length > 1 && <button type="button" className="rounded p-1 text-ink-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30" onClick={() => set({ measures: measures.filter((_, j) => j !== i) })} aria-label="Remove measure"><Trash2 className="h-3.5 w-3.5" /></button>}
            </div>
          ))}
          {info.multiMeasure && !isKpi && !(isTable && !widget.x) && measures.length < 6 && (
            <button type="button" onClick={() => addMeasure('')} className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400"><Plus className="h-3.5 w-3.5" />Add measure</button>
          )}
        </div>
      </DropWell>

      {isKpi && (
        <Field label="Divide by (optional ratio, shows %)" hint="e.g. Actual Production ÷ Target Quantity = achievement %. Both are summed.">
          <Select value={widget.ratioOf || ''} onChange={(ratioOf) => set({ ratioOf })} options={numericOptions} placeholder="— none —" />
        </Field>
      )}

      {isTable && !widget.x && (
        <Field label="Visible columns">
          <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-ink-200 p-2 dark:border-ink-700">
            {columns.map((c) => {
              const cols = widget.columns?.length ? widget.columns : columns.slice(0, 8).map((x) => x.name);
              const on = cols.includes(c.name);
              return (
                <label key={c.name} className="flex cursor-pointer items-center gap-2 text-xs">
                  <input type="checkbox" checked={on} onChange={() => set({ columns: on ? cols.filter((x) => x !== c.name) : [...cols, c.name] })} className="rounded border-ink-300 text-brand-500" />
                  <FieldIcon type={c.type} /> <span className="truncate">{c.name}</span>
                </label>
              );
            })}
          </div>
        </Field>
      )}

      {(info.group || widget.type === 'heatmap') && !isTable && (
        <DropWell label={widget.type === 'heatmap' ? 'Rows (Y)' : 'Group by / Legend'} accepts="drop a field" onDropField={(f) => set({ groupBy: f.name })} hint={widget.type === 'heatmap' ? undefined : 'Splits the first measure into one series per group (max 8 + Other).'}>
          <Select value={widget.groupBy} onChange={(groupBy) => set({ groupBy })} options={fieldOptions.filter((o) => o.value !== widget.x)} placeholder="— none —" />
        </DropWell>
      )}

      {xCol?.type === 'date' && !isKpi && (
        <Field label="Date grouping">
          <Select value={widget.dateGrouping || 'auto'} onChange={(dateGrouping) => set({ dateGrouping })} options={DATE_GROUPINGS.map((d) => ({ value: d.id, label: d.label }))} />
        </Field>
      )}

      {!isKpi && widget.type !== 'scatter' && (
        <div className="grid grid-cols-2 gap-3">
          <Field label={<span className="flex items-center gap-1"><ArrowUpDown className="h-3 w-3" />Sorting</span>}>
            <Select value={widget.sort || 'none'} onChange={(sort) => set({ sort })} options={SORTS.map((s) => ({ value: s.id, label: s.label }))} />
          </Field>
          <Field label="Top N" hint="Show only the first N categories after sorting (0 = all).">
            <Input type="number" min="0" max="500" value={widget.topN || 0} onChange={(e) => set({ topN: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
        </div>
      )}

      {!compact && <hr className="border-ink-100 dark:border-ink-800" />}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Number format">
          <Select value={widget.numberFormat || 'auto'} onChange={(numberFormat) => set({ numberFormat })} options={NUMBER_FORMATS.map((n) => ({ value: n.id, label: n.label }))} />
        </Field>
        <Field label="Decimals">
          <Select value={widget.decimals ?? ''} onChange={(decimals) => set({ decimals })} options={[{ value: '0', label: '0' }, { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]} placeholder="Auto" />
        </Field>
      </div>

      {!isTable && (
        <Field label="Colours">
          <div className="flex items-center gap-2">
            <Select className="flex-1" value={widget.palette || 'smartbi'} onChange={(p) => set({ palette: p })} options={Object.entries(PALETTES).map(([id, p]) => ({ value: id, label: p.name }))} />
            <label className="tip relative h-9 w-9 flex-shrink-0 cursor-pointer overflow-hidden rounded-lg border border-ink-200 dark:border-ink-700" data-tip="Primary colour override" style={{ background: widget.color || palette[0] }}>
              <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={widget.color || palette[0]} onChange={(e) => set({ color: e.target.value })} />
            </label>
            {widget.color && <button type="button" className="text-xs text-ink-500 hover:text-ink-800" onClick={() => set({ color: '' })}>Reset</button>}
          </div>
          <div className="mt-2 flex gap-1">{palette.map((c) => <span key={c} className="h-3 flex-1 rounded-sm" style={{ background: c }} />)}</div>
        </Field>
      )}

      {!isKpi && !isTable && (
        <div className="space-y-3 rounded-xl border border-ink-200 p-3 dark:border-ink-700">
          <Toggle checked={widget.showLegend !== false} onChange={(showLegend) => set({ showLegend })} label="Show legend" />
          <Toggle checked={!!widget.showLabels || (widget.type === 'heatmap' && widget.showLabels !== false)} onChange={(showLabels) => set({ showLabels })} label="Show data labels" />
        </div>
      )}
    </div>
  );
}
