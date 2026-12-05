import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Responsive, WidthProvider } from 'react-grid-layout';
import {
  LayoutDashboard, Plus, Pencil, Copy, Trash2, Image, GripVertical, Download, FileText, Printer, FileJson, FileCode2, Save, Lock, Unlock,
  Sparkles, Gauge, MoreVertical, Table as TableIcon, BarChart3, Database, Palette, CheckCircle2, FolderOpen, Sheet,
  Cloud, CloudOff, Share2, Eye, RefreshCw, Loader2,
} from 'lucide-react';
import { useAuth } from '../store/AuthContext';
import { saveDashboardToCloud } from '../services/cloud';
import ShareModal from '../components/ShareModal';
import { useApp } from '../store/AppContext';
import { Button, Card, EmptyState, Modal, Dropdown, MenuItem, IconButton, Select, Input, Toggle, Badge, cx } from '../components/ui';
import ChartRenderer, { computeKpi, buildTableData } from '../components/ChartRenderer';
import WidgetConfigPanel from '../components/WidgetConfigPanel';
import FilterBar from '../components/FilterBar';
import { applyFilters, hasActiveFilters } from '../utils/filters';
import { defaultWidget } from '../charts/chartTypes';
import { placeWidget, recToWidget, kpiToWidget } from '../engine/autoDashboard';
import { exportPng, exportPdf, exportCsv, exportJson, exportStandaloneHtml } from '../services/exporters';
import { buildChartConfig } from '../charts/chartConfig';
import { buildMatrix } from '../utils/aggregate';
import { formatNumber, uid, timeAgo } from '../utils/format';
import { sequentialColor } from '../charts/palettes';

const ResponsiveGrid = WidthProvider(Responsive);

// what gets compared to decide whether the cloud copy is out of date
const cloudKey = (d, ds) => (d ? JSON.stringify([d.name, d.description || '', d.widgets, d.layout, d.filters, d.filterFields || null, ds ? `${ds.id}:${ds.version}` : d.datasetId]) : '');
const FILTER_SEMANTICS = /region|zone|division|category|product|item|department|dept|factory|unit|plant|line|buyer|customer|status|channel|warehouse|location|style|gender|business/i;

function defaultFilterFields(columns, rows) {
  const out = [];
  for (const c of columns) {
    if (c.type !== 'text' || !FILTER_SEMANTICS.test(c.name)) continue;
    const uniq = new Set();
    for (let i = 0; i < rows.length && uniq.size <= 100; i++) uniq.add(rows[i][c.name]);
    if (uniq.size >= 2 && uniq.size <= 100) out.push(c.name);
    if (out.length >= 4) break;
  }
  return out;
}

function WidgetEditor({ open, widget, columns, rows, onClose, onSave }) {
  const [w, setW] = useState(widget);
  useEffect(() => { setW(widget); }, [widget]);
  if (!open || !w) return null;
  return (
    <Modal open onClose={onClose} title={widget.title ? `Edit: ${widget.title}` : 'New visual'} size="xl"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={CheckCircle2} onClick={() => onSave(w)}>Apply</Button></>}>
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="min-h-[360px] rounded-2xl border border-ink-100 p-4 dark:border-ink-800">
          <div className="mb-2 font-semibold">{w.title}</div>
          <div className={w.type === 'kpi' ? 'h-36' : 'h-[420px]'}><ChartRenderer widget={w} rows={rows} columns={columns} /></div>
        </div>
        <WidgetConfigPanel widget={w} onChange={setW} columns={columns} compact />
      </div>
    </Modal>
  );
}

function RecPicker({ open, onClose, analysis, onPick }) {
  const [sel, setSel] = useState([]);
  if (!open) return null;
  const items = [...analysis.kpis.map((k, i) => ({ id: `k${i}`, label: k.title, kind: 'KPI', make: () => kpiToWidget(k) })), ...analysis.recommendations.map((r) => ({ id: r.id, label: r.title, kind: r.chartType, make: () => recToWidget(r), why: r.explanation }))];
  return (
    <Modal open onClose={onClose} title="Add from AI recommendations" subtitle="Pick any number of suggested KPIs and charts" size="md"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!sel.length} onClick={() => { onPick(items.filter((i) => sel.includes(i.id)).map((i) => i.make())); setSel([]); }}>Add {sel.length || ''}</Button></>}>
      <div className="space-y-1.5">
        {items.map((i) => (
          <label key={i.id} className={cx('flex cursor-pointer items-start gap-3 rounded-xl border p-2.5', sel.includes(i.id) ? 'border-brand-400 bg-brand-50/50 dark:bg-brand-900/20' : 'border-ink-200 dark:border-ink-700')}>
            <input type="checkbox" className="mt-1 rounded border-ink-300 text-brand-500" checked={sel.includes(i.id)} onChange={() => setSel((s) => (s.includes(i.id) ? s.filter((x) => x !== i.id) : [...s, i.id]))} />
            <div className="min-w-0 flex-1"><div className="text-sm font-medium">{i.label}</div>{i.why && <div className="truncate text-xs text-ink-500">{i.why}</div>}</div>
            <Badge color={i.kind === 'KPI' ? 'green' : 'blue'}>{i.kind}</Badge>
          </label>
        ))}
      </div>
    </Modal>
  );
}

function WidgetCard({ widget, rows, columns, editable, onEdit, onDuplicate, onDelete, onRename, onCrossFilter, onStudio }) {
  const ref = useRef(null);
  const [renaming, setRenaming] = useState(false);
  return (
    <div ref={ref} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-ink-200/70 bg-white shadow-card transition-shadow hover:shadow-pop dark:border-ink-800 dark:bg-ink-850">
      <div className="flex items-center gap-1 px-3 pt-2.5">
        {editable && <span className="drag-handle no-export cursor-grab rounded p-0.5 text-ink-300 hover:bg-ink-100 hover:text-ink-600 active:cursor-grabbing dark:hover:bg-ink-800" title="Drag to move"><GripVertical className="h-4 w-4" /></span>}
        {renaming ? (
          <input autoFocus defaultValue={widget.title} className="min-w-0 flex-1 rounded border border-brand-300 px-1 text-sm font-semibold dark:bg-ink-900" onBlur={(e) => { onRename(e.target.value.trim() || widget.title); setRenaming(false); }} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') setRenaming(false); }} />
        ) : (
          <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-ink-800 dark:text-ink-100" title={editable ? 'Double-click to rename' : widget.title} onDoubleClick={() => editable && setRenaming(true)}>{widget.title}</h3>
        )}
        <div className="no-export flex items-center opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
          {editable && <IconButton size="sm" icon={Pencil} label="Edit visual" onClick={onEdit} />}
          <IconButton size="sm" icon={Image} label="Export PNG" onClick={() => exportPng(ref.current, widget.title)} />
          {editable && (
            <Dropdown trigger={<IconButton size="sm" icon={MoreVertical} label="More actions" />}>
              <MenuItem icon={Palette} onClick={onStudio}>Open in Studio</MenuItem>
              <MenuItem icon={Pencil} onClick={() => setRenaming(true)}>Rename</MenuItem>
              <MenuItem icon={Copy} onClick={onDuplicate}>Duplicate</MenuItem>
              <MenuItem icon={Trash2} danger onClick={onDelete}>Delete</MenuItem>
            </Dropdown>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 p-3 pt-1.5" onMouseDown={(e) => e.stopPropagation()}>
        <ChartRenderer widget={widget} rows={rows} columns={columns} onCrossFilter={onCrossFilter} />
      </div>
    </div>
  );
}

export default function DashboardBuilder() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { dashboards, datasets, activeDataset, createDashboard, updateDashboard, getAnalysis, toast, settings, dark, setActiveDatasetId } = useApp();
  const { enabled: cloudOn, user } = useAuth();
  const dashboard = dashboards.find((d) => d.id === id) || null;

  // /builder without id → open the most recent dashboard
  useEffect(() => {
    if (!id && dashboards.length) {
      const latest = [...dashboards].sort((a, b) => b.updatedAt - a.updatedAt)[0];
      navigate(`/builder/${latest.id}`, { replace: true });
    }
  }, [id, dashboards, navigate]);

  const [draft, setDraft] = useState(dashboard);
  const [dirty, setDirty] = useState(false);
  const [editMode, setEditMode] = useState(true);
  const [editing, setEditing] = useState(null);
  const [picker, setPicker] = useState(false);
  const [exportOpts, setExportOpts] = useState(null);
  const [savedAt, setSavedAt] = useState(null);
  const canvasRef = useRef(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [sync, setSync] = useState({ status: 'idle', error: '' }); // idle | syncing | synced | error
  const syncedKey = useRef('');

  useEffect(() => {
    setDraft(dashboard); setDirty(false);
    setEditMode(dashboard?.cloud?.role !== 'viewer');
    syncedKey.current = dashboard?.cloud ? cloudKey(dashboard, datasets.find((x) => x.id === dashboard.datasetId) || null) : '';
    setSync({ status: dashboard?.cloud ? 'synced' : 'idle', error: '' });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const role = draft?.cloud?.role || null;
  const readOnly = role === 'viewer';
  const canSync = cloudOn && !!user && !!draft?.cloud && (role === 'owner' || role === 'editor');

  const dataset = draft ? datasets.find((d) => d.id === draft.datasetId) || null : null;
  useEffect(() => { if (dataset && activeDataset?.id !== dataset.id) setActiveDatasetId(dataset.id); }, [dataset]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------- cloud sync (owner / editor)
  const syncNow = useCallback(async (d, { quiet = false } = {}) => {
    if (!d) return null;
    const ds = datasets.find((x) => x.id === d.datasetId) || null;
    setSync({ status: 'syncing', error: '' });
    try {
      const cloud = await saveDashboardToCloud(d, ds, user);
      syncedKey.current = cloudKey(d, ds);
      updateDashboard(d.id, { cloud });
      setDraft((cur) => (cur && cur.id === d.id ? { ...cur, cloud } : cur));
      setSync({ status: 'synced', error: '' });
      if (!quiet) toast('Saved to cloud — open it from any browser after signing in');
      return cloud;
    } catch (e) {
      setSync({ status: 'error', error: e.message });
      toast(`Cloud save failed: ${e.message}`, 'error', 7000);
      return null;
    }
  }, [datasets, user, updateDashboard, toast]);

  // auto-sync shortly after changes (only when auto-save is on)
  useEffect(() => {
    if (!canSync || !settings.autoSave || !draft) return undefined;
    const key = cloudKey(draft, dataset);
    if (key === syncedKey.current) return undefined;
    const t = setTimeout(() => syncNow(draft, { quiet: true }), 1500);
    return () => clearTimeout(t);
  }, [draft, dataset, canSync, settings.autoSave, syncNow]);

  const openShare = async () => {
    if (!user) { navigate(`/login?next=${encodeURIComponent(`/builder/${id}`)}`); return; }
    if (!draft.cloud) {
      if (!dataset) { toast('Choose a dataset for this dashboard first', 'warning'); return; }
      const cloud = await syncNow(draft);
      if (!cloud) return;
    }
    setShareOpen(true);
  };

  const commit = useCallback((next) => { updateDashboard(next.id, next); setDirty(false); setSavedAt(Date.now()); }, [updateDashboard]);
  const change = useCallback((patch) => {
    setDraft((d) => {
      const next = { ...d, ...(typeof patch === 'function' ? patch(d) : patch) };
      if (settings.autoSave) { updateDashboard(next.id, next); setSavedAt(Date.now()); } else setDirty(true);
      return next;
    });
  }, [settings.autoSave, updateDashboard]);

  useEffect(() => {
    if (!dirty) return undefined;
    const fn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', fn);
    return () => window.removeEventListener('beforeunload', fn);
  }, [dirty]);

  const filterFields = useMemo(() => {
    if (!draft || !dataset) return [];
    if (draft.filterFields) return draft.filterFields.filter((f) => dataset.columns.some((c) => c.name === f));
    return defaultFilterFields(dataset.columns, dataset.rows);
  }, [draft, dataset]);

  const filters = draft?.filters || { values: {}, dateRange: null, search: '' };
  const filteredRows = useMemo(() => (dataset ? applyFilters(dataset.rows, filters, dataset.columns) : null), [dataset, filters]);
  const analysis = useMemo(() => (dataset ? getAnalysis(dataset).analysis : null), [dataset, getAnalysis]);

  const onCrossFilter = useCallback((field, value) => {
    change((d) => {
      const cur = d.filters?.values?.[field] || [];
      const nextVals = cur.length === 1 && cur[0] === String(value) ? [] : [String(value)];
      const ff = d.filterFields || filterFields;
      return { filters: { ...(d.filters || {}), values: { ...(d.filters?.values || {}), [field]: nextVals } }, filterFields: ff.includes(field) ? ff : [...ff, field] };
    });
  }, [change, filterFields]);

  const addWidgets = (ws) => {
    change((d) => {
      const layout = [...d.layout];
      const withIds = ws.map((w) => ({ ...w, id: uid('w') }));
      withIds.forEach((w) => layout.push(placeWidget(layout, w)));
      return { widgets: [...d.widgets, ...withIds], layout };
    });
    toast(`${ws.length} visual${ws.length === 1 ? '' : 's'} added`);
  };

  const newWidget = (type) => {
    const meta = analysis?.roles;
    const m = meta?.measures?.[0];
    const dim = meta?.dimensions?.[0];
    const base = defaultWidget({
      type,
      title: type === 'kpi' ? (m ? `Total ${m.name}` : 'Total records') : type === 'table' ? 'Data table' : 'New chart',
      x: type === 'kpi' || type === 'table' ? '' : dim?.name || '',
      measures: [{ field: m?.name || '', agg: m ? m.defaultAgg || 'sum' : 'count' }],
      sort: type === 'table' ? 'desc' : 'desc',
      topN: type === 'table' ? 50 : 0,
    });
    setEditing({ widget: base, isNew: true });
  };

  // ------- exports
  const doExport = async (kind, opts = {}) => {
    try {
      if (kind === 'pdf') { toast('Generating PDF…', 'info', 1500); await exportPdf(canvasRef.current, draft.name); }
      if (kind === 'png') await exportPng(canvasRef.current, draft.name);
      if (kind === 'print') window.print();
      if (kind === 'csv') exportCsv(`${draft.name}_filtered_data`, filteredRows, dataset.columns);
      if (kind === 'json') {
        const payload = { app: 'SmartBI Studio', format: 'smartbi-dashboard', version: 1, exportedAt: new Date().toISOString(), dashboard: { ...draft } };
        if (opts.includeData && dataset) payload.dataset = { name: dataset.name, columns: dataset.columns.map((c) => ({ name: c.name, type: c.type })), rows: dataset.rows };
        exportJson(draft.name, payload);
      }
      if (kind === 'html') {
        const widgets = draft.widgets.map((w) => {
          const layout = draft.layout.find((l) => l.i === w.id) || { x: 0, y: 0, w: 6, h: 5 };
          const base = { id: w.id, title: w.title, layout };
          if (w.type === 'kpi') {
            const k = computeKpi(w, filteredRows, dataset.columns);
            return { ...base, kind: 'kpi', kpi: { value: w.ratioOf ? `${formatNumber(k.value, 'number', 1)}%` : formatNumber(k.value, w.numberFormat === 'auto' ? 'compact' : w.numberFormat, w.decimals, settings.currency), sub: `${k.label}${k.change ? ` · ${k.change.pct >= 0 ? '+' : ''}${k.change.pct.toFixed(1)}% vs previous ${k.change.grouping}` : ''}` } };
          }
          if (w.type === 'table') {
            const t = buildTableData(w, filteredRows, dataset.columns);
            if (t.error) return { ...base, kind: 'error', error: t.error };
            return { ...base, kind: 'table', table: { columns: t.head, rows: t.body.slice(0, 200).map((r) => r.map((v, i) => (t.numeric[i] ? formatNumber(v, 'number') : v ?? ''))) } };
          }
          if (w.type === 'heatmap') {
            const m = buildMatrix(filteredRows, w, dataset.columns);
            if (m.error) return { ...base, kind: 'error', error: m.error };
            const span = m.max - m.min || 1;
            const html = `<table><thead><tr><th></th>${m.xLabels.map((l) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${m.yLabels.map((yl, yi) => `<tr><th>${yl}</th>${m.matrix[yi].map((v) => { const t = v === null ? null : (v - m.min) / span; return `<td style="background:${v === null ? 'transparent' : sequentialColor(t)};color:${t > 0.55 ? '#fff' : '#191919'};text-align:center">${v === null ? '' : formatNumber(v, 'compact')}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
            return { ...base, kind: 'heatmap', heatmapHtml: html };
          }
          const cfg = buildChartConfig(w, filteredRows, dataset.columns, { dark, currency: settings.currency });
          if (cfg.error) return { ...base, kind: 'error', error: cfg.error };
          return { ...base, kind: 'chart', chart: cfg };
        });
        await exportStandaloneHtml({ title: draft.name, subtitle: `${dataset.name} · ${filteredRows.length.toLocaleString()} rows${hasActiveFilters(filters) ? ' (filtered)' : ''}`, widgets, dark });
      }
      if (kind !== 'print' && kind !== 'pdf') toast('Export ready');
    } catch (e) {
      toast(`Export failed: ${e.message}`, 'error', 6000);
    }
  };

  // ------- empty states
  if (!id && !dashboards.length) {
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <EmptyState icon={LayoutDashboard} title="Create your first dashboard" text={activeDataset ? `Start from scratch with “${activeDataset.name}”, or let AI Insights auto-build one for you.` : 'Load a dataset first, then build a dashboard.'}
          action={activeDataset ? <><Button icon={Plus} onClick={() => { const d = createDashboard({ datasetId: activeDataset.id }); navigate(`/builder/${d.id}`); }}>Blank dashboard</Button><Button variant="secondary" icon={Sparkles} onClick={() => navigate('/insights')}>Auto-build from AI Insights</Button></> : <Button onClick={() => navigate('/sources')}>Load data</Button>} />
      </div>
    );
  }
  if (!draft) {
    return <div className="p-8"><EmptyState icon={FolderOpen} title="Dashboard not found" text={cloudOn ? 'It may have been deleted or belongs to another browser. If someone shared it with you, open their share link (or My Dashboards → Cloud).' : 'It may have been deleted or belongs to another browser.'} action={<Button onClick={() => navigate('/dashboards')}>My Dashboards</Button>} /></div>;
  }

  const layouts = { lg: draft.layout.map((l) => ({ ...l, static: !editMode })) };

  return (
    <div className="flex min-h-full flex-col">
      {/* Toolbar */}
      <div className="no-print sticky top-0 z-20 border-b border-ink-200/70 bg-white/90 px-4 py-3 backdrop-blur dark:border-ink-800 dark:bg-ink-900/90 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <LayoutDashboard className="h-5 w-5 text-brand-500" />
          <input className="min-w-[160px] max-w-[320px] flex-1 truncate rounded-lg border border-transparent bg-transparent px-2 py-1 text-lg font-bold text-ink-900 hover:border-ink-200 focus:border-brand-400 focus:outline-none dark:text-white dark:hover:border-ink-700" value={draft.name} readOnly={readOnly} onChange={(e) => change({ name: e.target.value })} aria-label="Dashboard name" />
          <div className="flex items-center gap-1.5">
            <Database className="h-4 w-4 text-ink-400" />
            <Select className="max-w-[200px] py-1 text-xs" value={draft.datasetId || ''} onChange={(v) => change({ datasetId: v || null, filters: { values: {}, dateRange: null, search: '' }, filterFields: null })} options={datasets.map((d) => ({ value: d.id, label: d.name }))} placeholder="— choose dataset —" aria-label="Dashboard dataset" disabled={readOnly} />
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {draft.cloud ? (
              <span className={cx('hidden items-center gap-1 text-xs md:inline-flex', sync.status === 'error' ? 'text-red-500' : 'text-ink-400')} title={sync.error || (draft.cloud.ownerEmail ? `Owner: ${draft.cloud.ownerEmail}` : '')} data-testid="cloud-status">
                {sync.status === 'syncing' ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />Saving to cloud…</>
                  : sync.status === 'error' ? <><CloudOff className="h-3.5 w-3.5" />Cloud save failed</>
                  : readOnly ? <><Eye className="h-3.5 w-3.5" />View only</>
                  : !canSync ? <><CloudOff className="h-3.5 w-3.5" />{user ? 'Not your cloud copy' : 'Sign in to sync'}</>
                  : dirty ? <><Cloud className="h-3.5 w-3.5" />Unsaved changes</>
                  : <><Cloud className="h-3.5 w-3.5 text-emerald-500" />Saved to cloud</>}
              </span>
            ) : (
              <span className="hidden text-xs text-ink-400 md:inline">{dirty ? 'Unsaved changes' : savedAt ? `Saved ${timeAgo(savedAt)}` : settings.autoSave ? 'Auto-save on' : ''}</span>
            )}
            {!readOnly && <Button size="sm" variant="secondary" icon={editMode ? Unlock : Lock} onClick={() => setEditMode((e) => !e)} data-tip={editMode ? 'Lock layout (view mode)' : 'Unlock to edit'}>{editMode ? 'Editing' : 'View'}</Button>}
            {editMode && dataset && (
              <Dropdown trigger={<Button size="sm" icon={Plus}>Add visual</Button>}>
                <MenuItem icon={Sparkles} onClick={() => setPicker(true)}>From AI recommendations</MenuItem>
                <MenuItem icon={BarChart3} onClick={() => newWidget('bar')}>Chart</MenuItem>
                <MenuItem icon={Gauge} onClick={() => newWidget('kpi')}>KPI card</MenuItem>
                <MenuItem icon={TableIcon} onClick={() => newWidget('table')}>Data table</MenuItem>
                <MenuItem icon={Palette} onClick={() => navigate('/studio')}>Open Visualization Studio</MenuItem>
              </Dropdown>
            )}
            <Dropdown trigger={<Button size="sm" variant="secondary" icon={Download}>Export</Button>}>
              <MenuItem icon={FileText} onClick={() => doExport('pdf')}>Dashboard as PDF</MenuItem>
              <MenuItem icon={Image} onClick={() => doExport('png')}>Dashboard as PNG</MenuItem>
              <MenuItem icon={FileCode2} onClick={() => doExport('html')}>Standalone HTML file</MenuItem>
              <MenuItem icon={Printer} onClick={() => doExport('print')}>Print</MenuItem>
              <MenuItem icon={Sheet} onClick={() => doExport('csv')}>Filtered data as CSV</MenuItem>
              <MenuItem icon={FileJson} onClick={() => setExportOpts({ includeData: false })}>Configuration (JSON)</MenuItem>
            </Dropdown>
            {draft.cloud && role !== 'owner' && (
              <IconButton icon={RefreshCw} label="Reload latest version from cloud" onClick={() => navigate(`/d/${draft.cloud.id}`)} />
            )}
            {!readOnly && <Button size="sm" icon={Save} variant={dirty ? 'primary' : 'secondary'} onClick={() => { commit(draft); if (canSync) syncNow(draft); else toast('Dashboard saved in this browser'); }}>Save</Button>}
            {cloudOn && (
              <Button size="sm" variant={draft.cloud ? 'secondary' : 'gradient'} icon={draft.cloud ? Share2 : Cloud} onClick={openShare} loading={sync.status === 'syncing' && !draft.cloud}>
                {draft.cloud ? 'Share' : 'Save to cloud & share'}
              </Button>
            )}
          </div>
        </div>
        {dataset && (
          <div className="mt-3">
            <FilterBar rows={dataset.rows} columns={dataset.columns} filters={filters} filteredCount={filteredRows.length}
              onChange={(f) => change({ filters: f })} filterFields={filterFields} onFilterFieldsChange={(ff) => change({ filterFields: ff })} />
          </div>
        )}
      </div>

      {readOnly && (
        <div className="no-print no-export mx-3 mt-3 flex items-center gap-2 rounded-xl border border-brand-100 bg-brand-50/70 px-3 py-2 text-sm text-brand-800 dark:border-brand-900 dark:bg-brand-900/20 dark:text-brand-200 sm:mx-5">
          <Eye className="h-4 w-4 flex-shrink-0" />
          <span>View-only dashboard{draft.cloud.ownerEmail ? <> shared by <b>{draft.cloud.ownerEmail}</b></> : ''}. You can filter and export; changes are not saved to the cloud.</span>
        </div>
      )}

      {/* Canvas */}
      <div className="flex-1 p-3 sm:p-5" ref={canvasRef}>
        <div className="mb-1 hidden px-1 print:block"><h1 className="text-xl font-bold">{draft.name}</h1></div>
        {!dataset ? (
          <EmptyState icon={Database} title="This dashboard has no data" text={datasets.length ? 'Choose the dataset it should use from the selector above (fields are matched by column name).' : 'Its dataset is no longer in this browser. Load the original file again, then select it above.'} action={<Button onClick={() => navigate('/sources')}>Data Sources</Button>} />
        ) : !draft.widgets.length ? (
          <EmptyState icon={LayoutDashboard} title="Your canvas is empty" text={readOnly ? 'The owner has not added any visuals yet.' : 'Add AI-recommended visuals, or build KPI cards, charts and tables yourself.'} action={readOnly ? null : <><Button icon={Sparkles} onClick={() => setPicker(true)}>Add recommendations</Button><Button variant="secondary" icon={BarChart3} onClick={() => newWidget('bar')}>New chart</Button><Button variant="secondary" icon={Gauge} onClick={() => newWidget('kpi')}>KPI card</Button></>} />
        ) : (
          <ResponsiveGrid
            className="layout"
            layouts={layouts}
            breakpoints={{ lg: 1100, md: 800, sm: 600, xs: 0 }}
            cols={{ lg: 12, md: 12, sm: 6, xs: 1 }}
            rowHeight={60}
            margin={[14, 14]}
            containerPadding={[0, 0]}
            draggableHandle=".drag-handle"
            isDraggable={editMode}
            isResizable={editMode}
            compactType="vertical"
            onLayoutChange={(current, all) => {
              if (!editMode || !all.lg) return;
              const next = all.lg.map(({ i, x, y, w, h }) => ({ i, x, y, w, h, minW: 2, minH: 2 }));
              const prev = draft.layout.map(({ i, x, y, w, h }) => `${i}:${x}:${y}:${w}:${h}`).join('|');
              if (next.map(({ i, x, y, w, h }) => `${i}:${x}:${y}:${w}:${h}`).join('|') !== prev) change({ layout: next });
            }}
          >
            {draft.widgets.map((w) => (
              <div key={w.id}>
                <WidgetCard widget={w} rows={filteredRows} columns={dataset.columns} editable={editMode}
                  onEdit={() => setEditing({ widget: w })}
                  onStudio={() => navigate('/studio', { state: { widget: w, dashboardId: draft.id } })}
                  onRename={(title) => change((d) => ({ widgets: d.widgets.map((x) => (x.id === w.id ? { ...x, title } : x)) }))}
                  onDuplicate={() => change((d) => {
                    const copy = { ...w, id: uid('w'), title: `${w.title} (copy)` };
                    const src = d.layout.find((l) => l.i === w.id);
                    const maxY = d.layout.reduce((m, l) => Math.max(m, l.y + l.h), 0);
                    return { widgets: [...d.widgets, copy], layout: [...d.layout, { ...(src || { w: 6, h: 5 }), i: copy.id, x: 0, y: maxY }] };
                  })}
                  onDelete={() => change((d) => ({ widgets: d.widgets.filter((x) => x.id !== w.id), layout: d.layout.filter((l) => l.i !== w.id) }))}
                  onCrossFilter={onCrossFilter} />
              </div>
            ))}
          </ResponsiveGrid>
        )}
        {dataset && draft.widgets.length > 0 && editMode && <p className="no-export no-print mt-4 text-center text-xs text-ink-400">Drag ⋮⋮ to move · drag the bottom-right corner to resize · double-click a title to rename · click a bar or slice to cross-filter</p>}
      </div>

      {editing && dataset && (
        <WidgetEditor open widget={editing.widget} columns={dataset.columns} rows={filteredRows} onClose={() => setEditing(null)}
          onSave={(w) => {
            if (editing.isNew) addWidgets([w]);
            else change((d) => ({ widgets: d.widgets.map((x) => (x.id === w.id ? w : x)) }));
            setEditing(null);
          }} />
      )}
      {picker && analysis && <RecPicker open analysis={analysis} onClose={() => setPicker(false)} onPick={(ws) => { addWidgets(ws); setPicker(false); }} />}
      {shareOpen && draft.cloud && (
        <ShareModal open cloud={draft.cloud} onClose={() => setShareOpen(false)}
          onPublicChange={(isPublic) => { const cloud = { ...draft.cloud, isPublic }; updateDashboard(draft.id, { cloud }); setDraft((d) => ({ ...d, cloud })); }} />
      )}
      <Modal open={!!exportOpts} onClose={() => setExportOpts(null)} title="Export dashboard configuration" size="sm"
        footer={<><Button variant="secondary" onClick={() => setExportOpts(null)}>Cancel</Button><Button icon={FileJson} onClick={() => { doExport('json', exportOpts); setExportOpts(null); }}>Download JSON</Button></>}>
        <p className="mb-4 text-sm text-ink-600 dark:text-ink-300">The JSON file contains the layout, visuals and filters. Import it later from <b>My Dashboards</b> or share it with a colleague.</p>
        <Toggle checked={!!exportOpts?.includeData} onChange={(v) => setExportOpts({ includeData: v })} label="Include the dataset" description={`Embeds ${dataset?.rows.length.toLocaleString() || 0} processed rows so the dashboard opens without the original file. Only share with people allowed to see this data.`} />
      </Modal>
    </div>
  );
}
