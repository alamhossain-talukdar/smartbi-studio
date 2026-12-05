// Renders any widget type (Chart.js charts, KPI cards, tables, heatmaps) from a widget config.
import { memo, useMemo, forwardRef } from 'react';
import {
  Chart as ChartJS, CategoryScale, LinearScale, RadialLinearScale, BarElement, LineElement, PointElement, ArcElement,
  Filler, Tooltip, Legend, BarController, LineController, PieController, DoughnutController, PolarAreaController,
  RadarController, ScatterController, BubbleController,
} from 'chart.js';
import { Chart } from 'react-chartjs-2';
import { AlertCircle, TrendingUp, TrendingDown } from 'lucide-react';
import { buildChartConfig, valueLabelPlugin } from '../charts/chartConfig';
import { aggregateValue, buildMatrix, buildSeries, aggLabel } from '../utils/aggregate';
import { formatNumber, formatCell } from '../utils/format';
import { sequentialColor, getPalette } from '../charts/palettes';
import { useApp } from '../store/AppContext';

ChartJS.register(
  CategoryScale, LinearScale, RadialLinearScale, BarElement, LineElement, PointElement, ArcElement, Filler, Tooltip, Legend,
  BarController, LineController, PieController, DoughnutController, PolarAreaController, RadarController, ScatterController, BubbleController,
  valueLabelPlugin,
);
ChartJS.defaults.font.family = "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans Bengali', sans-serif";

function Problem({ text }) {
  return (
    <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2 p-4 text-center text-sm text-ink-500">
      <AlertCircle className="h-5 w-5 text-amber-500" />
      {text}
    </div>
  );
}

// ------------------------------------------------------------------ KPI
export function computeKpi(widget, rows, columns) {
  const m = widget.measures?.[0] || { agg: 'count' };
  let value = aggregateValue(rows, m.field, m.agg);
  let isRatio = false;
  if (widget.ratioOf) {
    const denom = aggregateValue(rows, widget.ratioOf, 'sum');
    value = denom ? (aggregateValue(rows, m.field, 'sum') / denom) * 100 : null;
    isRatio = true;
  }
  // sparkline + change vs previous period if a date column exists
  const dateCol = columns.find((c) => c.type === 'date' && (!widget.x || c.name === widget.x));
  let spark = null;
  let change = null;
  if (dateCol && rows.length) {
    const cfg = { x: dateCol.name, measures: isRatio ? [{ field: m.field, agg: 'sum' }, { field: widget.ratioOf, agg: 'sum' }] : [m], sort: 'label', dateGrouping: 'auto' };
    const s = buildSeries(rows, cfg, columns);
    if (!s.error && s.labels.length >= 2) {
      const keys = s.keys.filter((k) => k !== '(blank)');
      let vals = keys.map((k) => s.keys.indexOf(k)).map((i) => (isRatio ? (s.series[1].data[i] ? (s.series[0].data[i] / s.series[1].data[i]) * 100 : null) : s.series[0].data[i]));
      vals = vals.slice(-24);
      spark = vals;
      const a = vals[vals.length - 2];
      const b = vals[vals.length - 1];
      if (typeof a === 'number' && typeof b === 'number' && a !== 0 && vals.length >= 3) change = { pct: ((b - a) / Math.abs(a)) * 100, grouping: s.grouping };
    }
  }
  return { value, spark, change, label: isRatio ? `${m.field} ÷ ${widget.ratioOf}` : `${aggLabel(m.agg)}${m.field ? ` of ${m.field}` : ' of records'}` };
}

function Sparkline({ values, color }) {
  const nums = values.map((v) => (typeof v === 'number' ? v : null));
  const valid = nums.filter((v) => v !== null);
  if (valid.length < 2) return null;
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const w = 120;
  const h = 32;
  const pts = nums.map((v, i) => (v === null ? null : [(i / (nums.length - 1)) * w, h - 3 - ((v - min) / (max - min || 1)) * (h - 6)])).filter(Boolean);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-6 w-full max-w-[140px]" preserveAspectRatio="none" aria-hidden>
      <path d={`${d} L${w},${h} L0,${h} Z`} fill={color} opacity="0.12" />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function KpiCard({ widget, rows, columns, compact }) {
  const { dark, settings } = useApp();
  const k = useMemo(() => computeKpi(widget, rows, columns), [widget, rows, columns]);
  const color = widget.color || getPalette(widget.palette, dark)[0];
  const fmt = widget.ratioOf ? (v) => formatNumber(v, 'number', widget.decimals === '' ? 1 : widget.decimals) + '%' : (v) => formatNumber(v, widget.numberFormat === 'auto' ? 'compact' : widget.numberFormat, widget.decimals, settings.currency);
  const lowerIsBetter = /dhu|reject|defect|cost|absent|delay|return/i.test(`${widget.title} ${widget.measures?.[0]?.field}`);
  const up = k.change && k.change.pct >= 0;
  const good = k.change ? (up !== lowerIsBetter) : null;
  return (
    <div className="flex h-full flex-col justify-between gap-1 overflow-hidden">
      <div className="min-w-0">
        <div className={`truncate font-bold leading-tight tracking-tight text-ink-900 dark:text-white ${compact ? 'text-2xl' : 'text-[28px]'}`}>{fmt(k.value)}</div>
        <div className="truncate text-xs text-ink-500" title={k.label}>{k.label}</div>
      </div>
      <div className="flex min-h-0 items-end justify-between gap-2">
        {k.change ? (
          <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold ${good ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'}`} title={`Last ${k.change.grouping} vs previous`}>
            {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            {`${up ? '+' : ''}${k.change.pct.toFixed(1)}%`}
          </span>
        ) : <span />}
        {k.spark && <Sparkline values={k.spark} color={color} />}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Table
export function buildTableData(widget, rows, columns) {
  if (widget.x) {
    const s = buildSeries(rows, widget, columns);
    if (s.error) return { error: s.error };
    const head = [widget.x, ...s.series.map((x) => x.label)];
    const body = s.labels.map((l, i) => [l, ...s.series.map((x) => x.data[i])]);
    return { head, body, numeric: head.map((_, i) => i > 0) };
  }
  const colNames = (widget.columns && widget.columns.length ? widget.columns : columns.slice(0, 8).map((c) => c.name)).filter((c) => columns.some((x) => x.name === c));
  let data = rows;
  const sortField = widget.measures?.[0]?.field;
  if (sortField && (widget.sort === 'desc' || widget.sort === 'asc')) {
    data = [...rows].sort((a, b) => {
      const x = a[sortField];
      const y = b[sortField];
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      return widget.sort === 'desc' ? (y > x ? 1 : -1) : (x > y ? 1 : -1);
    });
  }
  const limit = Number(widget.topN) || 200;
  const types = Object.fromEntries(columns.map((c) => [c.name, c.type]));
  return {
    head: colNames,
    body: data.slice(0, limit).map((r) => colNames.map((c) => r[c])),
    numeric: colNames.map((c) => types[c] === 'number'),
    types: colNames.map((c) => types[c]),
    total: data.length,
  };
}

export function WidgetTable({ widget, rows, columns }) {
  const { settings } = useApp();
  const t = useMemo(() => buildTableData(widget, rows, columns), [widget, rows, columns]);
  if (t.error) return <Problem text={t.error} />;
  return (
    <div className="h-full overflow-auto rounded-lg border border-ink-100 dark:border-ink-800">
      <table className="w-full text-xs">
        <thead className="sticky top-0 z-10 bg-ink-50 dark:bg-ink-900">
          <tr>{t.head.map((h, i) => <th key={i} className={`whitespace-nowrap px-3 py-2 font-semibold text-ink-500 ${t.numeric[i] ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {t.body.map((r, i) => (
            <tr key={i} className="border-t border-ink-100 hover:bg-brand-50/40 dark:border-ink-800 dark:hover:bg-ink-800/50">
              {r.map((v, j) => <td key={j} className={`whitespace-nowrap px-3 py-1.5 ${t.numeric[j] ? 'text-right tabular-nums' : ''}`}>{t.numeric[j] ? formatNumber(v, widget.numberFormat === 'auto' ? 'number' : widget.numberFormat, widget.decimals, settings.currency) : formatCell(v, t.types?.[j])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {!t.body.length && <Problem text="No rows match the current filters." />}
    </div>
  );
}

// ------------------------------------------------------------------ Heatmap
export function Heatmap({ widget, rows, columns }) {
  const { settings } = useApp();
  const m = useMemo(() => buildMatrix(rows, widget, columns), [widget, rows, columns]);
  if (m.error) return <Problem text={m.error} />;
  if (!m.xLabels.length) return <Problem text="No data for the current selection." />;
  const span = m.max - m.min || 1;
  const fmt = (v) => formatNumber(v, widget.numberFormat === 'auto' ? 'compact' : widget.numberFormat, widget.decimals, settings.currency);
  return (
    <div className="flex h-full flex-col overflow-auto">
      <table className="border-separate text-[11px]" style={{ borderSpacing: 2 }}>
        <thead>
          <tr>
            <th />
            {m.xLabels.map((l) => <th key={l} className="whitespace-nowrap px-1 pb-1 font-medium text-ink-500" title={l}><span className="inline-block max-w-[70px] truncate align-bottom">{l}</span></th>)}
          </tr>
        </thead>
        <tbody>
          {m.yLabels.map((yl, yi) => (
            <tr key={yl}>
              <th className="whitespace-nowrap pr-2 text-right font-medium text-ink-500"><span className="inline-block max-w-[120px] truncate align-middle" title={yl}>{yl}</span></th>
              {m.matrix[yi].map((v, xi) => {
                const tt = v === null ? null : (v - m.min) / span;
                return (
                  <td key={xi} title={`${yl} × ${m.xLabels[xi]}: ${v === null ? '—' : fmt(v)}`} className="h-8 min-w-[44px] rounded text-center font-medium tabular-nums transition-transform hover:scale-105" style={{ background: v === null ? 'transparent' : sequentialColor(tt), color: tt !== null && tt > 0.55 ? '#fff' : '#191919', outline: v === null ? '1px dashed rgba(143,153,171,.35)' : 'none' }}>
                    {widget.showLabels !== false && v !== null ? fmt(v) : ''}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex items-center gap-2 text-[11px] text-ink-500">
        <span>{fmt(m.min)}</span>
        <div className="h-2 w-32 rounded-full" style={{ background: 'linear-gradient(90deg,#eef5fe,#9dc8f7,#338ced,#1b64be,#0e3d7e)' }} />
        <span>{fmt(m.max)}</span>
        <span className="ml-2">{aggLabel(m.measure.agg)} of {m.measure.field || 'records'}</span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Chart.js
const ChartCanvas = memo(forwardRef(function ChartCanvas({ widget, rows, columns, onCrossFilter }, ref) {
  const { dark, settings } = useApp();
  const cfg = useMemo(() => {
    try {
      return buildChartConfig(widget, rows, columns, { dark, currency: settings.currency, onClick: onCrossFilter });
    } catch (e) {
      return { error: `Could not draw this chart: ${e.message}` };
    }
  }, [widget, rows, columns, dark, settings.currency, onCrossFilter]);
  if (cfg.error) return <Problem text={cfg.error} />;
  return (
    <div className="relative h-full w-full">
      <Chart ref={ref} type={cfg.type} data={cfg.data} options={cfg.options} />
      {cfg.meta?.sampled && <span className="absolute right-1 top-0 text-[10px] text-ink-400">sampled</span>}
    </div>
  );
}));

/** Generic renderer used everywhere. */
export default function ChartRenderer({ widget, rows, columns, onCrossFilter, chartRef }) {
  if (!widget) return null;
  if (!rows) return <Problem text="Dataset not available. Load the data source used by this dashboard." />;
  if (widget.type === 'kpi') return <KpiCard widget={widget} rows={rows} columns={columns} />;
  if (widget.type === 'table') return <WidgetTable widget={widget} rows={rows} columns={columns} />;
  if (widget.type === 'heatmap') return <Heatmap widget={widget} rows={rows} columns={columns} />;
  const missing = [widget.x, widget.groupBy, ...(widget.measures || []).map((m) => m.field)].filter(Boolean).filter((f) => !columns.some((c) => c.name === f));
  if (missing.length) return <Problem text={`Field(s) not found in the current dataset: ${missing.join(', ')}. Edit the chart to pick other fields.`} />;
  return <ChartCanvas ref={chartRef} widget={widget} rows={rows} columns={columns} onCrossFilter={onCrossFilter} />;
}
