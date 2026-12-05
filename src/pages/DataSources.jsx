import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Database, FileSpreadsheet, Link as LinkIcon, Trash2, Replace, Eye, RefreshCw, Pencil, CheckCircle2, Wand2, Globe, Sheet, MoreVertical, Download } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Button, Card, Badge, Modal, PageHeader, EmptyState, Input, Confirm, Dropdown, MenuItem, IconButton } from '../components/ui';
import ImportPanel from '../components/ImportPanel';
import { formatBytes, timeAgo } from '../utils/format';
import { importFromUrl } from '../services/googleSheets';
import { datasetsFromSheets } from '../services/importer';
import { SAMPLE_DATASETS } from '../data/sampleDatasets';
import useSampleLoader from '../hooks/useSampleLoader';
import { exportCsv } from '../services/exporters';

const SOURCE_META = {
  file: { label: 'File upload', icon: FileSpreadsheet, color: 'green' },
  google: { label: 'Google Sheets', icon: Sheet, color: 'blue' },
  url: { label: 'Web URL', icon: Globe, color: 'violet' },
  sample: { label: 'Sample', icon: Wand2, color: 'amber' },
  sql: { label: 'SQL result', icon: Database, color: 'gray' },
  json: { label: 'Imported JSON', icon: Database, color: 'gray' },
};

export default function DataSources() {
  const { datasets, activeDataset, setActiveDatasetId, removeDataset, updateDataset, replaceDataset, connections, removeConnection, toast, addDatasets } = useApp();
  const navigate = useNavigate();
  const [replaceId, setReplaceId] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [refreshing, setRefreshing] = useState(null);
  const { load, busy } = useSampleLoader();

  const refresh = async (ds) => {
    setRefreshing(ds.id);
    try {
      const { sheets, bytes } = await importFromUrl(ds.source.url);
      const usable = sheets.filter((s) => s.headers.length);
      const [fresh] = datasetsFromSheets(sheets, [usable[0].name], { fileName: ds.source.fileName, fileSize: bytes, sourceType: ds.source.type, url: ds.source.url });
      replaceDataset(ds.id, { ...fresh, name: ds.name });
      toast(`Refreshed “${ds.name}” — ${fresh.rows.length.toLocaleString()} rows`);
    } catch (e) {
      toast(e.message, 'error', 7000);
    } finally {
      setRefreshing(null);
    }
  };

  const reimportConnection = async (c) => {
    setRefreshing(c.id);
    try {
      const { sheets, bytes } = await importFromUrl(c.url);
      const usable = sheets.filter((s) => s.headers.length);
      const list = datasetsFromSheets(sheets, [usable[0].name], { fileName: c.label, fileSize: bytes, sourceType: c.kind?.startsWith('google') ? 'google' : 'url', url: c.url });
      const existing = datasets.find((d) => d.source?.url === c.url);
      if (existing) replaceDataset(existing.id, { ...list[0], name: existing.name });
      else addDatasets(list);
      toast('Connection synced');
    } catch (e) {
      toast(e.message, 'error', 7000);
    } finally {
      setRefreshing(null);
    }
  };

  return (
    <div>
      <PageHeader icon={Database} title="Data Sources" subtitle="Upload files, connect Google Sheets and manage the datasets available in this browser." />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-3 font-semibold text-ink-900 dark:text-white">Add a data source</h2>
            <ImportPanel compact />
          </Card>

          <div>
            <h2 className="mb-3 font-semibold text-ink-900 dark:text-white">Datasets ({datasets.length})</h2>
            {!datasets.length ? (
              <EmptyState icon={Database} title="No datasets yet" text="Upload an Excel/CSV file, import a Google Sheet or load a sample dataset to begin." />
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {datasets.map((d) => {
                  const meta = SOURCE_META[d.source?.type] || SOURCE_META.file;
                  const active = activeDataset?.id === d.id;
                  return (
                    <Card key={d.id} className={`p-4 transition-all ${active ? 'ring-2 ring-brand-400' : ''}`}>
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300"><meta.icon className="h-5 w-5" /></div>
                        <div className="min-w-0 flex-1">
                          {renaming === d.id ? (
                            <Input autoFocus defaultValue={d.name} onBlur={(e) => { updateDataset({ ...d, name: e.target.value.trim() || d.name }); setRenaming(null); }} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') setRenaming(null); }} />
                          ) : (
                            <div className="truncate font-semibold text-ink-900 dark:text-white" title={d.name}>{d.name}</div>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge color={meta.color}>{meta.label}</Badge>
                            {active && <Badge color="blue"><CheckCircle2 className="h-3 w-3" />Active</Badge>}
                            {d.steps?.length > 0 && <Badge color="violet">{d.steps.length} cleaning step(s)</Badge>}
                          </div>
                          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs text-ink-500">
                            <dt>Rows</dt><dd className="text-right font-medium text-ink-700 dark:text-ink-200">{d.rows.length.toLocaleString()}</dd>
                            <dt>Columns</dt><dd className="text-right font-medium text-ink-700 dark:text-ink-200">{d.columns.length}</dd>
                            {d.source?.fileName && <><dt>File</dt><dd className="truncate text-right" title={d.source.fileName}>{d.source.fileName}</dd></>}
                            {d.source?.fileSize ? <><dt>Size</dt><dd className="text-right">{formatBytes(d.source.fileSize)}</dd></> : null}
                            {d.source?.sheet && <><dt>Sheet</dt><dd className="truncate text-right">{d.source.sheet}</dd></>}
                            <dt>Imported</dt><dd className="text-right">{timeAgo(d.source?.importedAt)}</dd>
                          </dl>
                        </div>
                        <Dropdown trigger={<IconButton icon={MoreVertical} label="Actions" size="sm" />}>
                          <MenuItem icon={Pencil} onClick={() => setRenaming(d.id)}>Rename</MenuItem>
                          <MenuItem icon={Replace} onClick={() => setReplaceId(d.id)}>Replace file</MenuItem>
                          {d.source?.url && <MenuItem icon={RefreshCw} onClick={() => refresh(d)}>Refresh from link</MenuItem>}
                          <MenuItem icon={Download} onClick={() => exportCsv(d.name, d.rows, d.columns)}>Download processed CSV</MenuItem>
                          <MenuItem icon={Trash2} danger onClick={() => setConfirm(d)}>Remove</MenuItem>
                        </Dropdown>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <Button size="sm" variant="secondary" icon={Eye} onClick={() => { setActiveDatasetId(d.id); navigate('/preview'); }}>Preview</Button>
                        <Button size="sm" variant="secondary" icon={Wand2} onClick={() => { setActiveDatasetId(d.id); navigate('/insights'); }}>Insights</Button>
                        {refreshing === d.id && <span className="self-center text-xs text-ink-500">Refreshing…</span>}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-ink-900 dark:text-white"><LinkIcon className="h-4 w-4" />Google Sheets connections</h2>
            {connections.length ? (
              <ul className="space-y-2">
                {connections.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 rounded-xl border border-ink-200 p-2.5 dark:border-ink-700">
                    <Sheet className="h-4 w-4 flex-shrink-0 text-emerald-600" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{c.label}</div>
                      <div className="truncate text-[11px] text-ink-500" title={c.url}>{c.url}</div>
                    </div>
                    <IconButton icon={RefreshCw} label="Re-import" size="sm" onClick={() => reimportConnection(c)} disabled={refreshing === c.id} />
                    <IconButton icon={Trash2} label="Forget link" size="sm" onClick={() => removeConnection(c.id)} />
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-ink-500">Links you import are remembered here (only the URL, never the data) so you can re-sync them later.</p>}
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 font-semibold text-ink-900 dark:text-white">Sample datasets</h2>
            <div className="space-y-2">
              {SAMPLE_DATASETS.map((s) => (
                <button key={s.id} type="button" onClick={() => load(s.id, '/preview')} disabled={!!busy} className="flex w-full items-center justify-between rounded-xl border border-ink-200 px-3 py-2 text-left text-sm hover:border-brand-300 hover:bg-brand-50/40 dark:border-ink-700 dark:hover:bg-ink-800">
                  <span>{s.name}</span>
                  <span className="text-xs text-brand-600">{busy === s.id ? 'Loading…' : 'Load'}</span>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <Modal open={!!replaceId} onClose={() => setReplaceId(null)} title="Replace data source" subtitle="Dashboards using this dataset will use the new data (fields are matched by column name).">
        {replaceId && <ImportPanel replaceId={replaceId} onDone={() => setReplaceId(null)} />}
      </Modal>
      <Confirm open={!!confirm} onClose={() => setConfirm(null)} title="Remove dataset?" text={`“${confirm?.name}” will be removed from this browser. Dashboards that use it will show an empty state until you load data again.`} onConfirm={() => { removeDataset(confirm.id); toast('Dataset removed'); }} />
    </div>
  );
}
