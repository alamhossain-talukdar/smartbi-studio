import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Palette, Plus, Search, RotateCcw, Image, Table as TableIcon, Save, GripVertical, Sparkles } from 'lucide-react';
import { useApp, useActiveData } from '../store/AppContext';
import { Button, Card, PageHeader, EmptyState, Input, Badge } from '../components/ui';
import ChartRenderer, { buildTableData } from '../components/ChartRenderer';
import WidgetConfigPanel from '../components/WidgetConfigPanel';
import AddToDashboardModal from '../components/AddToDashboardModal';
import FieldIcon from '../components/FieldIcon';
import { defaultWidget } from '../charts/chartTypes';
import { exportPng } from '../services/exporters';
import { formatNumber } from '../utils/format';

const STORE_KEY = 'smartbi.studio';

function initialWidget(analysis) {
  const rec = analysis?.recommendations?.[0];
  if (rec) return defaultWidget({ type: rec.chartType === 'table' ? 'bar' : rec.chartType, title: rec.title, x: rec.x, measures: rec.measures, groupBy: rec.groupBy || '', sort: rec.sort, topN: rec.topN, dateGrouping: rec.dateGrouping });
  return defaultWidget();
}

export default function VisualizationStudio() {
  const { updateDashboard, toast, dashboards } = useApp();
  const { dataset, analysis } = useActiveData();
  const location = useLocation();
  const navigate = useNavigate();
  const editing = location.state?.dashboardId ? { dashboardId: location.state.dashboardId, widgetId: location.state.widget?.id } : null;
  const [widget, setWidget] = useState(() => {
    if (location.state?.widget) return { ...defaultWidget(), ...location.state.widget };
    try { const s = JSON.parse(sessionStorage.getItem(STORE_KEY)); if (s && s.datasetId === dataset?.id) return s.widget; } catch { /* ignore */ }
    return initialWidget(analysis);
  });
  const [fieldSearch, setFieldSearch] = useState('');
  const [showData, setShowData] = useState(false);
  const [adding, setAdding] = useState(false);
  const previewRef = useRef(null);

  useEffect(() => { if (dataset) sessionStorage.setItem(STORE_KEY, JSON.stringify({ datasetId: dataset.id, widget })); }, [widget, dataset]);

  const metaMap = useMemo(() => Object.fromEntries((analysis?.meta || []).map((m) => [m.name, m])), [analysis]);
  const groups = useMemo(() => {
    if (!dataset) return [];
    const q = fieldSearch.toLowerCase();
    const cols = dataset.columns.filter((c) => c.name.toLowerCase().includes(q));
    const by = (role) => cols.filter((c) => (metaMap[c.name]?.role || (c.type === 'number' ? 'measure' : c.type === 'date' ? 'date' : 'dimension')) === role);
    return [
      { title: 'Measures', items: by('measure') },
      { title: 'Dimensions', items: by('dimension') },
      { title: 'Dates', items: by('date') },
      { title: 'IDs & other', items: [...by('id'), ...by('constant')] },
    ].filter((g) => g.items.length);
  }, [dataset, fieldSearch, metaMap]);

  if (!dataset) {
    return (<><PageHeader icon={Palette} title="Visualization Studio" subtitle="Build and customise charts with live preview." />
      <EmptyState icon={Palette} title="No dataset loaded" text="Load data first, then design charts by dragging fields onto the chart wells." action={<Button onClick={() => navigate('/sources')}>Load data</Button>} /></>);
  }

  const quickAdd = (col) => {
    const role = metaMap[col.name]?.role;
    if (role === 'measure') {
      const measures = widget.measures.filter((m) => m.field);
      setWidget({ ...widget, measures: widget.type === 'kpi' || widget.type === 'pie' || widget.type === 'doughnut' ? [{ field: col.name, agg: metaMap[col.name]?.defaultAgg || 'sum' }] : [...measures, { field: col.name, agg: metaMap[col.name]?.defaultAgg || 'sum' }] });
    } else if (!widget.x) setWidget({ ...widget, x: col.name });
    else if (!widget.groupBy && widget.x !== col.name) setWidget({ ...widget, groupBy: col.name });
    else setWidget({ ...widget, x: col.name });
  };

  const table = showData && widget.type !== 'table' && widget.type !== 'kpi' && widget.type !== 'scatter' && widget.x ? buildTableData({ ...widget, type: 'table' }, dataset.rows, dataset.columns) : null;
  const editingDash = editing && dashboards.find((d) => d.id === editing.dashboardId);

  return (
    <div>
      <PageHeader icon={Palette} title="Visualization Studio" subtitle={editingDash ? `Editing a visual of “${editingDash.name}”` : 'Drag fields onto the chart wells or click a field to add it. Preview updates live.'}
        actions={<>
          <Button variant="ghost" icon={RotateCcw} onClick={() => setWidget(defaultWidget({ title: 'New chart' }))}>Reset</Button>
          <Button variant="secondary" icon={Sparkles} onClick={() => setWidget(initialWidget(analysis))}>Suggest</Button>
          <Button variant="secondary" icon={Image} onClick={() => exportPng(previewRef.current, widget.title)}>PNG</Button>
          {editingDash ? (
            <Button icon={Save} onClick={() => { updateDashboard(editing.dashboardId, (d) => ({ widgets: d.widgets.map((w) => (w.id === editing.widgetId ? { ...widget, id: w.id } : w)) })); toast('Visual updated'); navigate(`/builder/${editing.dashboardId}`); }}>Save to dashboard</Button>
          ) : <Button icon={Plus} onClick={() => setAdding(true)}>Add to dashboard</Button>}
        </>} />

      <div className="grid gap-4 lg:grid-cols-[240px_1fr] xl:grid-cols-[240px_1fr_340px]">
        {/* Fields */}
        <Card className="h-fit p-3 lg:sticky lg:top-0">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
            <Input className="py-1.5 pl-8 text-xs" placeholder="Search fields" value={fieldSearch} onChange={(e) => setFieldSearch(e.target.value)} />
          </div>
          <div className="max-h-[70vh] space-y-3 overflow-y-auto">
            {groups.map((g) => (
              <div key={g.title}>
                <div className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-ink-400">{g.title}</div>
                {g.items.map((c) => (
                  <div key={c.name} draggable onDragStart={(e) => { e.dataTransfer.setData('text/smartbi-field', JSON.stringify({ name: c.name, type: c.type })); e.dataTransfer.effectAllowed = 'copy'; }}
                    onClick={() => quickAdd(c)} title="Drag onto a well or click to add"
                    className="group flex cursor-grab items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-brand-50 active:cursor-grabbing dark:hover:bg-ink-800">
                    <GripVertical className="h-3.5 w-3.5 text-ink-300 group-hover:text-ink-500" />
                    <FieldIcon type={c.type} />
                    <span className="truncate">{c.name}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Card>

        {/* Preview */}
        <div className="min-w-0 space-y-4">
          <Card className="p-5" ref={previewRef}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="truncate text-lg font-semibold">{widget.title || 'Untitled chart'}</h2>
              <Badge color="gray">{dataset.rows.length.toLocaleString()} rows</Badge>
            </div>
            <div className={widget.type === 'kpi' ? 'mx-auto h-40 max-w-sm rounded-2xl border border-ink-100 p-5 dark:border-ink-800' : 'h-[440px]'}>
              <ChartRenderer widget={widget} rows={dataset.rows} columns={dataset.columns} />
            </div>
          </Card>
          {widget.type !== 'kpi' && widget.type !== 'table' && widget.type !== 'scatter' && widget.x && (
            <Card className="p-4">
              <button type="button" className="flex items-center gap-2 text-sm font-medium text-brand-600 dark:text-brand-400" onClick={() => setShowData((s) => !s)}><TableIcon className="h-4 w-4" />{showData ? 'Hide' : 'Show'} aggregated values</button>
              {table && !table.error && (
                <div className="mt-3 max-h-72 overflow-auto">
                  <table className="w-full text-xs"><thead><tr>{table.head.map((h) => <th key={h} className="border-b border-ink-200 px-2 py-1.5 text-left font-semibold text-ink-500 dark:border-ink-800">{h}</th>)}</tr></thead>
                    <tbody>{table.body.map((r, i) => <tr key={i} className="border-b border-ink-100 dark:border-ink-800">{r.map((v, j) => <td key={j} className={`px-2 py-1 ${j ? 'text-right tabular-nums' : ''}`}>{j ? formatNumber(v, 'number') : v}</td>)}</tr>)}</tbody></table>
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Config */}
        <Card className="h-fit p-4 lg:col-span-2 xl:col-span-1">
          <WidgetConfigPanel widget={widget} onChange={setWidget} columns={dataset.columns} />
        </Card>
      </div>
      {adding && <AddToDashboardModal open widgets={[widget]} datasetId={dataset.id} onClose={() => setAdding(false)} />}
    </div>
  );
}
