import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FolderOpen, Plus, Upload, Pencil, Copy, Trash2, LayoutDashboard, MoreVertical, Database, Clock, FileJson, Info, Sparkles } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Button, Card, PageHeader, EmptyState, Modal, Input, Select, Confirm, Dropdown, MenuItem, IconButton, Badge } from '../components/ui';
import { timeAgo } from '../utils/format';
import { datasetFromRows } from '../services/importer';
import { exportJson } from '../services/exporters';
import { iconByName } from '../components/icons';
import { chartTypeInfo } from '../charts/chartTypes';

export default function MyDashboards() {
  const { dashboards, datasets, activeDataset, createDashboard, updateDashboard, deleteDashboard, duplicateDashboard, importDashboard, addDatasets, toast } = useApp();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [dsId, setDsId] = useState('');
  const [renaming, setRenaming] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const fileRef = useRef(null);
  const sorted = [...dashboards].sort((a, b) => b.updatedAt - a.updatedAt);

  const importFile = async (file) => {
    try {
      if (!/\.json$/i.test(file.name)) throw new Error('Please choose a .json dashboard file exported from SmartBI Studio.');
      const json = JSON.parse(await file.text());
      const dash = json.dashboard || json;
      if (!dash || !Array.isArray(dash.widgets) || !Array.isArray(dash.layout)) throw new Error('This JSON file is not a SmartBI Studio dashboard.');
      let datasetId = activeDataset?.id || null;
      if (json.dataset && Array.isArray(json.dataset.rows)) {
        const ds = datasetFromRows(json.dataset.name || `${dash.name} data`, json.dataset.rows, json.dataset.columns?.map((c) => c.name), { type: 'json', fileName: file.name, fileSize: file.size });
        addDatasets([ds]);
        datasetId = ds.id;
      } else {
        // bind to a loaded dataset that has all fields used by the dashboard
        const needed = new Set(dash.widgets.flatMap((w) => [w.x, w.groupBy, ...(w.measures || []).map((m) => m.field)]).filter(Boolean));
        const match = datasets.find((d) => [...needed].every((f) => d.columns.some((c) => c.name === f)));
        if (match) datasetId = match.id;
      }
      const d = importDashboard({ ...dash, datasetId });
      toast(`Imported dashboard “${d.name}”${json.dataset ? ' with its data' : ''}`);
      navigate(`/builder/${d.id}`);
    } catch (e) {
      toast(e.message || 'Invalid JSON file', 'error', 6000);
    }
  };

  return (
    <div>
      <PageHeader icon={FolderOpen} title="My Dashboards" subtitle="Dashboards are saved in this browser. Export JSON/PDF/HTML to share or back them up."
        actions={<>
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importFile(f); }} />
          <Button variant="secondary" icon={Upload} onClick={() => fileRef.current?.click()}>Import JSON</Button>
          <Button icon={Plus} onClick={() => { setName(''); setDsId(activeDataset?.id || ''); setCreating(true); }}>New dashboard</Button>
        </>} />

      <div className="mb-5 flex items-start gap-2 rounded-xl border border-brand-100 bg-brand-50/60 p-3 text-sm text-brand-800 dark:border-brand-900 dark:bg-brand-900/20 dark:text-brand-200">
        <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
        <span>Dashboards saved here live only in <b>this browser on this device</b>. To use them elsewhere or share them, export as JSON (optionally with data), PDF, PNG or a standalone HTML file from the dashboard’s Export menu.</span>
      </div>

      {!sorted.length ? (
        <EmptyState icon={LayoutDashboard} title="No dashboards yet" text="Create a blank dashboard, import a JSON file, or let AI Insights build one automatically from your data."
          action={<><Button icon={Plus} onClick={() => { setDsId(activeDataset?.id || ''); setCreating(true); }}>New dashboard</Button><Button variant="secondary" icon={Sparkles} onClick={() => navigate('/insights')}>Auto-build from AI Insights</Button></>} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((d) => {
            const ds = datasets.find((x) => x.id === d.datasetId);
            const types = [...new Set(d.widgets.map((w) => w.type))].slice(0, 6);
            return (
              <Card key={d.id} className="group flex flex-col overflow-hidden transition-all hover:-translate-y-0.5 hover:shadow-pop">
                <button type="button" onClick={() => navigate(`/builder/${d.id}`)} className="relative h-32 overflow-hidden bg-gradient-to-br from-brand-50 via-white to-violet-50 p-3 text-left dark:from-ink-800 dark:via-ink-850 dark:to-ink-800">
                  {/* mini layout thumbnail */}
                  <div className="relative h-full w-full">
                    {d.layout.slice(0, 14).map((l) => {
                      const maxY = Math.max(12, ...d.layout.map((x) => x.y + x.h));
                      return <div key={l.i} className="absolute rounded-md border border-brand-200 bg-white/80 dark:border-ink-600 dark:bg-ink-700/80" style={{ left: `${(l.x / 12) * 100}%`, top: `${(l.y / maxY) * 100}%`, width: `calc(${(l.w / 12) * 100}% - 3px)`, height: `calc(${(l.h / maxY) * 100}% - 3px)` }} />;
                    })}
                    {!d.layout.length && <div className="flex h-full items-center justify-center text-xs text-ink-400">Empty canvas</div>}
                  </div>
                </button>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      {renaming === d.id ? (
                        <Input autoFocus defaultValue={d.name} onBlur={(e) => { updateDashboard(d.id, { name: e.target.value.trim() || d.name }); setRenaming(null); }} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') setRenaming(null); }} />
                      ) : <h3 className="truncate font-semibold text-ink-900 dark:text-white" title={d.name}>{d.name}</h3>}
                      <div className="mt-1 flex items-center gap-3 text-xs text-ink-500">
                        <span className="flex items-center gap-1"><LayoutDashboard className="h-3 w-3" />{d.widgets.length} visuals</span>
                        <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{timeAgo(d.updatedAt)}</span>
                      </div>
                    </div>
                    <Dropdown trigger={<IconButton icon={MoreVertical} label="Actions" size="sm" />}>
                      <MenuItem icon={FolderOpen} onClick={() => navigate(`/builder/${d.id}`)}>Open</MenuItem>
                      <MenuItem icon={Pencil} onClick={() => setRenaming(d.id)}>Rename</MenuItem>
                      <MenuItem icon={Copy} onClick={() => { duplicateDashboard(d.id); toast('Dashboard duplicated'); }}>Duplicate</MenuItem>
                      <MenuItem icon={FileJson} onClick={() => exportJson(d.name, { app: 'SmartBI Studio', format: 'smartbi-dashboard', version: 1, exportedAt: new Date().toISOString(), dashboard: d })}>Export JSON</MenuItem>
                      <MenuItem icon={Trash2} danger onClick={() => setConfirm(d)}>Delete</MenuItem>
                    </Dropdown>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {types.map((t) => { const I = iconByName(chartTypeInfo(t).icon); return <Badge key={t} color="gray"><I className="h-3 w-3" />{chartTypeInfo(t).label}</Badge>; })}
                  </div>
                  <div className="mt-auto flex items-center gap-1.5 pt-3 text-xs">
                    <Database className="h-3.5 w-3.5 text-ink-400" />
                    {ds ? <span className="truncate text-ink-600 dark:text-ink-300">{ds.name}</span> : <span className="text-amber-600">Dataset not loaded</span>}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="New dashboard" size="sm"
        footer={<><Button variant="secondary" onClick={() => setCreating(false)}>Cancel</Button><Button onClick={() => { const d = createDashboard({ name: name.trim() || undefined, datasetId: dsId || null }); setCreating(false); navigate(`/builder/${d.id}`); }}>Create</Button></>}>
        <div className="space-y-3">
          <label className="block"><span className="mb-1 block text-xs font-medium text-ink-600">Name</span><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={`Dashboard ${dashboards.length + 1}`} /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-ink-600">Dataset</span><Select value={dsId} onChange={setDsId} options={datasets.map((d) => ({ value: d.id, label: d.name }))} placeholder={datasets.length ? '— choose —' : 'No datasets loaded'} /></label>
        </div>
      </Modal>
      <Confirm open={!!confirm} onClose={() => setConfirm(null)} title="Delete dashboard?" text={`“${confirm?.name}” will be permanently deleted from this browser.`} onConfirm={() => { deleteDashboard(confirm.id); toast('Dashboard deleted'); }} />
    </div>
  );
}
