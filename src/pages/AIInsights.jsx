import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Wand2, LayoutDashboard, Plus, Palette, AlertTriangle, Info, Lightbulb, ArrowUpRight, ArrowDownRight, Gauge, CheckSquare, Square, ShieldAlert, Hash, Calendar, Type, Fingerprint } from 'lucide-react';
import { useApp, useActiveData } from '../store/AppContext';
import { Button, Card, Badge, PageHeader, EmptyState, Tabs, cx } from '../components/ui';
import ChartRenderer from '../components/ChartRenderer';
import AddToDashboardModal from '../components/AddToDashboardModal';
import { recToWidget, kpiToWidget, buildAutoDashboard } from '../engine/autoDashboard';
import { chartTypeInfo } from '../charts/chartTypes';
import { aggLabel } from '../utils/aggregate';
import { formatNumber, formatCell } from '../utils/format';
import { iconByName } from '../components/icons';

const TONE = {
  positive: 'border-l-emerald-500',
  negative: 'border-l-red-500',
  warning: 'border-l-amber-500',
  neutral: 'border-l-brand-500',
};

function InsightCard({ ins }) {
  const Icon = iconByName(ins.icon, Lightbulb);
  return (
    <Card className={cx('border-l-4 p-4', TONE[ins.tone] || TONE.neutral)}>
      <div className="flex items-start gap-3">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300"><Icon className="h-4 w-4" /></div>
        <div>
          <div className="font-semibold text-ink-900 dark:text-white">{ins.title}</div>
          <p className="mt-0.5 text-sm text-ink-600 dark:text-ink-300">{ins.text}</p>
        </div>
      </div>
    </Card>
  );
}

function RecCard({ rec, rows, columns, selected, onToggle, onStudio, onAdd }) {
  const widget = useMemo(() => recToWidget(rec), [rec]);
  const Icon = iconByName(chartTypeInfo(rec.chartType).icon);
  return (
    <Card className={cx('flex flex-col overflow-hidden transition-all', selected && 'ring-2 ring-brand-400')}>
      <div className="flex items-start gap-2 border-b border-ink-100 p-4 dark:border-ink-800">
        <button type="button" onClick={onToggle} className="mt-0.5 text-brand-500" aria-label={selected ? 'Deselect' : 'Select'}>{selected ? <CheckSquare className="h-5 w-5" /> : <Square className="h-5 w-5 text-ink-300" />}</button>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-ink-900 dark:text-white">{rec.title}</div>
          <div className="mt-1 flex flex-wrap gap-1">
            <Badge color="blue"><Icon className="h-3 w-3" />{chartTypeInfo(rec.chartType).label}</Badge>
            <Badge color="gray">{rec.category}</Badge>
            <Badge color="green">Score {rec.score}</Badge>
          </div>
        </div>
      </div>
      <div className="h-52 p-3"><ChartRenderer widget={widget} rows={rows} columns={columns} /></div>
      <div className="space-y-2 border-t border-ink-100 p-4 text-xs dark:border-ink-800">
        <dl className="grid grid-cols-[90px_1fr] gap-y-0.5">
          {rec.x && <><dt className="text-ink-500">X-axis</dt><dd className="truncate font-medium">{rec.x}{rec.dateGrouping && rec.dateGrouping !== 'auto' ? ` (by ${rec.dateGrouping})` : ''}</dd></>}
          <dt className="text-ink-500">Y-axis</dt><dd className="truncate font-medium">{rec.measures.map((m) => m.field || 'Records').join(', ')}</dd>
          <dt className="text-ink-500">Aggregation</dt><dd className="font-medium">{rec.chartType === 'scatter' || rec.chartType === 'table' ? 'None (raw values)' : rec.measures.map((m) => aggLabel(m.agg)).join(', ')}</dd>
          {rec.groupBy && <><dt className="text-ink-500">Group by</dt><dd className="truncate font-medium">{rec.groupBy}</dd></>}
        </dl>
        <p className="text-ink-600 dark:text-ink-300"><b>Insight: </b>{rec.explanation}</p>
        <p className="text-ink-500"><b>Why this chart: </b>{rec.why}</p>
      </div>
      <div className="mt-auto flex gap-2 border-t border-ink-100 p-3 dark:border-ink-800">
        <Button size="sm" variant="secondary" icon={Palette} onClick={onStudio}>Customize</Button>
        <Button size="sm" icon={Plus} onClick={onAdd}>Add to dashboard</Button>
      </div>
    </Card>
  );
}

function RecordsTable({ rows, columns, highlight }) {
  const cols = columns.slice(0, 7);
  if (!cols.some((c) => c.name === highlight)) cols.push(columns.find((c) => c.name === highlight));
  return (
    <div className="overflow-auto">
      <table className="w-full text-xs">
        <thead><tr>{cols.map((c) => <th key={c.name} className={cx('whitespace-nowrap border-b border-ink-200 px-2 py-1.5 text-left font-semibold text-ink-500 dark:border-ink-800', c.name === highlight && 'text-brand-600')}>{c.name}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-ink-100 dark:border-ink-800">{cols.map((c) => <td key={c.name} className={cx('whitespace-nowrap px-2 py-1.5', c.type === 'number' && 'text-right tabular-nums', c.name === highlight && 'font-semibold text-brand-700 dark:text-brand-300')}>{formatCell(r[c.name], c.type)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default function AIInsights() {
  const { createDashboard, toast } = useApp();
  const { dataset, profile, analysis } = useActiveData();
  const navigate = useNavigate();
  const [selected, setSelected] = useState([]);
  const [adding, setAdding] = useState(null);
  const [tab, setTab] = useState('all');
  const [tbTab, setTbTab] = useState('top');

  if (!dataset) {
    return (<><PageHeader icon={Sparkles} title="AI Insights" subtitle="Automatic insights, KPI and chart recommendations." />
      <EmptyState icon={Sparkles} title="Load data to generate insights" text="The local analytics engine needs a dataset. Upload a file or try one of the samples." action={<><Button onClick={() => navigate('/sources')}>Data Sources</Button><Button variant="secondary" onClick={() => navigate('/')}>Try sample data</Button></>} /></>);
  }
  const { recommendations, kpis, insights, topBottom, anomalies, roles } = analysis;
  const categories = ['all', ...new Set(recommendations.map((r) => r.category))];
  const visibleRecs = tab === 'all' ? recommendations : recommendations.filter((r) => r.category === tab);
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const autoBuild = () => {
    const { widgets, layout } = buildAutoDashboard(analysis);
    const d = createDashboard({ name: `${dataset.name.replace(/\s*\(Sample\)/, '')} Dashboard`, datasetId: dataset.id, widgets, layout });
    toast(`Dashboard created with ${widgets.length} visuals`);
    navigate(`/builder/${d.id}`);
  };

  const warnings = profile.issues.filter((i) => i.level !== 'info');

  return (
    <div className="space-y-8">
      <PageHeader icon={Sparkles} title="AI Insights" subtitle={`Generated locally from “${dataset.name}” — ${recommendations.length} chart ideas, ${kpis.length} KPIs, ${insights.length} insights`}
        actions={<>
          {selected.length > 0 && <Button variant="secondary" icon={LayoutDashboard} onClick={() => setAdding(recommendations.filter((r) => selected.includes(r.id)).map(recToWidget))}>Add selected ({selected.length})</Button>}
          <Button variant="gradient" icon={Wand2} onClick={autoBuild}>Auto-build dashboard</Button>
        </>} />

      {/* Field roles */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span className="font-semibold">Detected fields:</span>
          <span className="flex flex-wrap items-center gap-1"><Hash className="h-4 w-4 text-emerald-500" />Measures: {roles.measures.map((m) => <Badge key={m.name} color="green">{m.name}{m.defaultAgg === 'avg' ? ' (avg)' : ''}</Badge>)}{!roles.measures.length && <span className="text-ink-400">none</span>}</span>
          <span className="flex flex-wrap items-center gap-1"><Type className="h-4 w-4 text-brand-500" />Dimensions: {roles.dimensions.slice(0, 10).map((m) => <Badge key={m.name} color="blue">{m.name}</Badge>)}</span>
          <span className="flex flex-wrap items-center gap-1"><Calendar className="h-4 w-4 text-violet-500" />Dates: {roles.dates.map((m) => <Badge key={m.name} color="violet">{m.name}</Badge>)}{!roles.dates.length && <span className="text-ink-400">none</span>}</span>
          {roles.ids.length > 0 && <span className="flex flex-wrap items-center gap-1"><Fingerprint className="h-4 w-4 text-amber-500" />IDs: {roles.ids.map((m) => <Badge key={m.name} color="amber">{m.name}</Badge>)}</span>}
        </div>
      </Card>

      {/* Insights */}
      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><Lightbulb className="h-5 w-5 text-amber-500" />Key business insights</h2>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{insights.map((ins, i) => <InsightCard key={i} ins={ins} />)}</div>
      </section>

      {/* KPIs */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-bold"><Gauge className="h-5 w-5 text-brand-500" />Recommended KPI cards</h2>
          <Button size="sm" variant="secondary" icon={Plus} onClick={() => setAdding(kpis.slice(0, 4).map(kpiToWidget))}>Add top 4 KPIs</Button>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {kpis.map((k, i) => (
            <Card key={i} className="group relative p-4">
              <div className="truncate text-xs font-medium text-ink-500" title={k.title}>{k.title}</div>
              <div className="mt-1 text-2xl font-bold text-ink-900 dark:text-white">{k.numberFormat === 'percent' ? `${formatNumber(k.value, 'number', 1)}%` : formatNumber(k.value, k.numberFormat === 'number' ? 'number' : 'compact', k.numberFormat === 'number' && !Number.isInteger(k.value) ? 1 : null)}</div>
              <div className="mt-1 text-[11px] text-ink-400">{k.ratioOf ? `${k.field} ÷ ${k.ratioOf}` : `${aggLabel(k.agg)}${k.field ? ` · ${k.field}` : ''}`}</div>
              <button type="button" onClick={() => setAdding([kpiToWidget(k)])} className="absolute right-2 top-2 rounded-md p-1 text-ink-400 opacity-0 transition-opacity hover:bg-ink-100 hover:text-brand-600 group-hover:opacity-100 dark:hover:bg-ink-800" aria-label="Add KPI to dashboard"><Plus className="h-4 w-4" /></button>
            </Card>
          ))}
        </div>
      </section>

      {/* Recommendations */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold"><Sparkles className="h-5 w-5 text-violet-500" />Visualization recommendations</h2>
          <div className="flex items-center gap-2">
            <Button size="xs" variant="ghost" onClick={() => setSelected(visibleRecs.map((r) => r.id))}>Select all</Button>
            {selected.length > 0 && <Button size="xs" variant="ghost" onClick={() => setSelected([])}>Clear selection</Button>}
          </div>
        </div>
        <Tabs className="mb-4 w-fit max-w-full" tabs={categories.map((c) => ({ id: c, label: c === 'all' ? 'All' : c, count: c === 'all' ? recommendations.length : recommendations.filter((r) => r.category === c).length }))} value={tab} onChange={setTab} />
        {visibleRecs.length ? (
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {visibleRecs.map((r) => (
              <RecCard key={r.id} rec={r} rows={dataset.rows} columns={dataset.columns} selected={selected.includes(r.id)} onToggle={() => toggle(r.id)}
                onStudio={() => navigate('/studio', { state: { widget: recToWidget(r) } })} onAdd={() => setAdding([recToWidget(r)])} />
            ))}
          </div>
        ) : <EmptyState icon={Info} title="No recommendations" text="This dataset has no numeric measures or categorical dimensions the engine can chart. Check column types in Data Preview → Cleaning." />}
      </section>

      {/* Top / bottom + anomalies */}
      <div className="grid gap-6 xl:grid-cols-2">
        {topBottom && (
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-bold">Top 10 / Bottom 10 by {topBottom.field}</h2>
              <Tabs tabs={[{ id: 'top', label: 'Top 10', icon: ArrowUpRight }, { id: 'bottom', label: 'Bottom 10', icon: ArrowDownRight }]} value={tbTab} onChange={setTbTab} />
            </div>
            <RecordsTable rows={tbTab === 'top' ? topBottom.top : topBottom.bottom} columns={dataset.columns} highlight={topBottom.field} />
          </Card>
        )}
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 font-bold"><ShieldAlert className="h-5 w-5 text-red-500" />Possible anomalies</h2>
            {anomalies.length ? <ul className="space-y-2">{anomalies.map((a, i) => <li key={i} className="flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200"><AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />{a.text}</li>)}</ul> : <p className="text-sm text-ink-500">No significant outliers or sudden spikes found.</p>}
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 font-bold"><AlertTriangle className="h-5 w-5 text-amber-500" />Data quality warnings</h2>
            {warnings.length ? <ul className="space-y-2">{warnings.map((w, i) => <li key={i} className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/20 dark:text-amber-200">{w.text}</li>)}</ul> : <p className="text-sm text-ink-500">No major data quality issues. Score {profile.qualityScore}/100.</p>}
            <Button size="sm" variant="secondary" className="mt-3" onClick={() => navigate('/preview')}>Open data cleaning</Button>
          </Card>
        </div>
      </div>

      {adding && <AddToDashboardModal open widgets={adding} datasetId={dataset.id} onClose={() => { setAdding(null); setSelected([]); }} />}
    </div>
  );
}
