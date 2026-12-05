import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Table, BarChart3, ShieldCheck, Wand2, Terminal, Download, Undo2, RotateCcw, Copy, Eraser, Scissors, PencilLine, Type, Trash2, CaseSensitive, AlertTriangle, Info, CheckCircle2, Play, Save, Database, Sparkles, Rows3, Columns3, Hash, Calendar, ToggleLeft, CircleOff } from 'lucide-react';
import { useApp, useActiveData } from '../store/AppContext';
import { Button, Card, Badge, PageHeader, EmptyState, Tabs, Select, Input, Field, Spinner } from '../components/ui';
import DataTable from '../components/DataTable';
import FieldIcon from '../components/FieldIcon';
import { addStep, undoStep, resetDataset, setColumnType } from '../services/datasetModel';
import { exportCsv } from '../services/exporters';
import { formatNumber } from '../utils/format';
import { datasetFromRows } from '../services/importer';

function NoData() {
  const navigate = useNavigate();
  return <EmptyState icon={Table} title="No data loaded" text="Upload a file or load a sample dataset to preview and profile your data." action={<><Button onClick={() => navigate('/sources')}>Go to Data Sources</Button><Button variant="secondary" onClick={() => navigate('/')}>Try sample data</Button></>} />;
}

function MiniHist({ bins }) {
  const max = Math.max(...bins, 1);
  return <div className="flex h-8 items-end gap-[2px]">{bins.map((b, i) => <div key={i} className="flex-1 rounded-t-sm bg-brand-400/80" style={{ height: `${Math.max(4, (b / max) * 100)}%` }} title={`${b} values`} />)}</div>;
}

function ColumnProfile({ profile, meta }) {
  const metaMap = Object.fromEntries((meta || []).map((m) => [m.name, m]));
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {profile.columns.map((c) => {
        const m = metaMap[c.name];
        return (
          <Card key={c.name} className="p-4">
            <div className="flex items-start gap-2">
              <FieldIcon type={c.type} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold" title={c.name}>{c.name}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge color="gray">{c.type}</Badge>
                  {m?.role && <Badge color={m.role === 'measure' ? 'green' : m.role === 'date' ? 'violet' : m.role === 'id' ? 'amber' : 'blue'}>{m.role}{m.defaultAgg ? ` · ${m.defaultAgg.toUpperCase()}` : ''}</Badge>}
                  {c.nullPct > 0 && <Badge color={c.nullPct > 20 ? 'red' : 'amber'}>{c.nullPct.toFixed(1)}% null</Badge>}
                </div>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
              <dt className="text-ink-500">Non-empty</dt><dd className="text-right font-medium">{c.count.toLocaleString()}</dd>
              <dt className="text-ink-500">Empty</dt><dd className="text-right font-medium">{c.nulls.toLocaleString()}</dd>
              <dt className="text-ink-500">Unique</dt><dd className="text-right font-medium">{c.unique.toLocaleString()}</dd>
              {c.type === 'number' && <>
                <dt className="text-ink-500">Min</dt><dd className="text-right font-medium">{formatNumber(c.min, 'number')}</dd>
                <dt className="text-ink-500">Max</dt><dd className="text-right font-medium">{formatNumber(c.max, 'number')}</dd>
                <dt className="text-ink-500">Average</dt><dd className="text-right font-medium">{formatNumber(c.mean, 'number', 2)}</dd>
                <dt className="text-ink-500">Median</dt><dd className="text-right font-medium">{formatNumber(c.median, 'number')}</dd>
                <dt className="text-ink-500">Sum</dt><dd className="text-right font-medium">{formatNumber(c.sum, 'number')}</dd>
                <dt className="text-ink-500">Std. dev.</dt><dd className="text-right font-medium">{formatNumber(c.std, 'number', 2)}</dd>
              </>}
              {c.type === 'date' && <>
                <dt className="text-ink-500">Earliest</dt><dd className="text-right font-medium">{c.min || '—'}</dd>
                <dt className="text-ink-500">Latest</dt><dd className="text-right font-medium">{c.max || '—'}</dd>
              </>}
              {c.type === 'boolean' && <>
                <dt className="text-ink-500">TRUE</dt><dd className="text-right font-medium">{c.trueCount}</dd>
                <dt className="text-ink-500">FALSE</dt><dd className="text-right font-medium">{c.falseCount}</dd>
              </>}
              {c.invalidCount > 0 && <><dt className="text-amber-600">Invalid</dt><dd className="text-right font-medium text-amber-600">{c.invalidCount}</dd></>}
            </dl>
            <div className="mt-3">
              {c.type === 'number' && c.histogram ? <MiniHist bins={c.histogram} /> : (
                <div className="space-y-1">
                  {c.topValues.slice(0, 4).map((t) => (
                    <div key={t.value} className="flex items-center gap-2 text-[11px]">
                      <span className="w-24 truncate text-ink-600 dark:text-ink-300" title={t.value}>{t.value}</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-100 dark:bg-ink-800"><div className="h-full bg-brand-400" style={{ width: `${(t.count / Math.max(1, c.count)) * 100}%` }} /></div>
                      <span className="w-10 text-right tabular-nums text-ink-500">{t.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function QualityReport({ profile }) {
  const score = profile.qualityScore;
  const color = score >= 90 ? 'text-emerald-500' : score >= 70 ? 'text-amber-500' : 'text-red-500';
  const icon = { error: AlertTriangle, warning: AlertTriangle, info: Info };
  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <Card className="p-5 text-center">
        <div className="text-sm font-medium text-ink-500">Data quality score</div>
        <div className={`mt-2 text-6xl font-extrabold ${color}`}>{score}</div>
        <div className="text-xs text-ink-400">out of 100</div>
        <div className="mt-5 grid grid-cols-2 gap-2 text-left text-xs">
          {[
            ['Rows', profile.rowCount.toLocaleString(), Rows3], ['Columns', profile.columnCount, Columns3],
            ['Numeric', profile.byType.number, Hash], ['Text', profile.byType.text, Type],
            ['Date', profile.byType.date, Calendar], ['Boolean', profile.byType.boolean, ToggleLeft],
            ['Empty cells', profile.emptyCells.toLocaleString(), CircleOff], ['Duplicate rows', profile.duplicates, Copy],
          ].map(([l, v, I]) => <div key={l} className="flex items-center gap-2 rounded-lg bg-ink-50 p-2 dark:bg-ink-900"><I className="h-3.5 w-3.5 text-ink-400" /><span className="flex-1 text-ink-500">{l}</span><b>{v}</b></div>)}
        </div>
      </Card>
      <Card className="p-5">
        <h3 className="mb-3 font-semibold">Issues & warnings</h3>
        {profile.issues.length ? (
          <ul className="space-y-2">
            {profile.issues.map((iss, i) => {
              const I = icon[iss.level] || Info;
              return <li key={i} className={`flex items-start gap-2 rounded-xl p-3 text-sm ${iss.level === 'info' ? 'bg-ink-50 dark:bg-ink-900' : 'bg-amber-50 text-amber-800 dark:bg-amber-900/20 dark:text-amber-200'}`}><I className="mt-0.5 h-4 w-4 flex-shrink-0" />{iss.text}</li>;
            })}
          </ul>
        ) : <p className="flex items-center gap-2 text-sm text-emerald-600"><CheckCircle2 className="h-4 w-4" />No data quality issues detected.</p>}
      </Card>
    </div>
  );
}

function CleaningPanel({ dataset, profile }) {
  const { updateDataset, toast } = useApp();
  const [fillCol, setFillCol] = useState('');
  const [fillStrategy, setFillStrategy] = useState('zero');
  const [fillValue, setFillValue] = useState('');
  const [renameCol, setRenameCol] = useState('');
  const [renameTo, setRenameTo] = useState('');
  const [typeCol, setTypeCol] = useState('');
  const [typeTo, setTypeTo] = useState('text');
  const [removeCol, setRemoveCol] = useState('');
  const [caseCol, setCaseCol] = useState('');
  const [caseMode, setCaseMode] = useState('title');
  const colOptions = dataset.columns.map((c) => ({ value: c.name, label: `${c.name} (${c.type})` }));
  const nullCols = profile.columns.filter((c) => c.nulls > 0);
  const apply = (step, msg) => { const before = dataset.rows.length; const next = addStep(dataset, step); updateDataset(next); toast(`${msg}${next.rows.length !== before ? ` — ${before - next.rows.length} row(s) removed` : ''}`); };
  const fillCol0 = dataset.columns.find((c) => c.name === fillCol);
  const describe = (s) => ({ dedupe: 'Removed duplicate rows', dropEmptyRows: `Removed empty rows${s.column ? ` in “${s.column}”` : ''}`, trim: 'Trimmed whitespace', fill: `Filled empty “${s.column}” with ${s.strategy === 'custom' ? `“${s.value}”` : s.strategy}`, rename: `Renamed “${s.from}” → “${s.to}”`, removeColumn: `Removed column “${s.column}”`, case: `Changed case of “${s.column}” to ${s.mode}` }[s.op] || s.op);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <h3 className="mb-1 flex items-center gap-2 font-semibold"><Copy className="h-4 w-4 text-brand-500" />Remove duplicate rows</h3>
          <p className="mb-3 text-xs text-ink-500">{profile.duplicates} exact duplicate row(s) detected.</p>
          <Button size="sm" disabled={!profile.duplicates} onClick={() => apply({ op: 'dedupe' }, 'Duplicates removed')}>Remove duplicates</Button>
        </Card>
        <Card className="p-4">
          <h3 className="mb-1 flex items-center gap-2 font-semibold"><Eraser className="h-4 w-4 text-brand-500" />Remove empty rows</h3>
          <p className="mb-3 text-xs text-ink-500">{profile.emptyRows} fully empty row(s). You can also drop rows where a specific column is empty.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => apply({ op: 'dropEmptyRows' }, 'Empty rows removed')}>All-empty rows</Button>
            <Select className="py-1 text-xs" value="" onChange={(c) => c && apply({ op: 'dropEmptyRows', column: c }, `Rows with empty “${c}” removed`)} options={nullCols.map((c) => ({ value: c.name, label: `${c.name} (${c.nulls})` }))} placeholder="Where column is empty…" />
          </div>
        </Card>
        <Card className="p-4">
          <h3 className="mb-2 flex items-center gap-2 font-semibold"><Wand2 className="h-4 w-4 text-brand-500" />Handle empty values</h3>
          <div className="space-y-2">
            <Select value={fillCol} onChange={setFillCol} options={nullCols.map((c) => ({ value: c.name, label: `${c.name} — ${c.nulls} empty` }))} placeholder={nullCols.length ? 'Choose column…' : 'No empty values 🎉'} />
            <div className="flex gap-2">
              <Select value={fillStrategy} onChange={setFillStrategy} options={[
                ...(fillCol0?.type === 'number' ? [{ value: 'zero', label: 'Fill with 0' }, { value: 'mean', label: 'Fill with average' }, { value: 'median', label: 'Fill with median' }] : []),
                { value: 'mode', label: 'Most frequent value' }, { value: 'previous', label: 'Previous value (fill down)' },
                ...(fillCol0?.type === 'text' ? [{ value: 'unknown', label: '“Unknown”' }] : []), { value: 'custom', label: 'Custom value…' },
              ]} />
              {fillStrategy === 'custom' && <Input value={fillValue} onChange={(e) => setFillValue(e.target.value)} placeholder="value" />}
            </div>
            <Button size="sm" disabled={!fillCol} onClick={() => { apply({ op: 'fill', column: fillCol, strategy: fillStrategy, value: fillValue }, `Filled empty values in “${fillCol}”`); setFillCol(''); }}>Apply</Button>
          </div>
        </Card>
        <Card className="p-4">
          <h3 className="mb-2 flex items-center gap-2 font-semibold"><PencilLine className="h-4 w-4 text-brand-500" />Rename column</h3>
          <div className="space-y-2">
            <Select value={renameCol} onChange={(v) => { setRenameCol(v); setRenameTo(v); }} options={colOptions} placeholder="Choose column…" />
            <Input value={renameTo} onChange={(e) => setRenameTo(e.target.value)} placeholder="New name" />
            <Button size="sm" disabled={!renameCol || !renameTo.trim() || renameTo === renameCol || dataset.columns.some((c) => c.name === renameTo.trim())} onClick={() => { apply({ op: 'rename', from: renameCol, to: renameTo.trim() }, 'Column renamed'); setRenameCol(''); setRenameTo(''); }}>Rename</Button>
          </div>
        </Card>
        <Card className="p-4">
          <h3 className="mb-2 flex items-center gap-2 font-semibold"><Type className="h-4 w-4 text-brand-500" />Change data type</h3>
          <p className="mb-2 text-xs text-ink-500">Override automatic detection (values are re-read from the original file).</p>
          <div className="flex gap-2">
            <Select value={typeCol} onChange={setTypeCol} options={colOptions} placeholder="Column…" />
            <Select className="w-[120px]" value={typeTo} onChange={setTypeTo} options={['text', 'number', 'date', 'boolean']} />
          </div>
          <Button size="sm" className="mt-2" disabled={!typeCol} onClick={() => { updateDataset(setColumnType(dataset, typeCol, typeTo)); toast(`“${typeCol}” is now ${typeTo}`); setTypeCol(''); }}>Apply type</Button>
        </Card>
        <Card className="p-4">
          <h3 className="mb-2 flex items-center gap-2 font-semibold"><Scissors className="h-4 w-4 text-brand-500" />Text clean-up & columns</h3>
          <div className="space-y-2">
            <Button size="sm" variant="secondary" onClick={() => apply({ op: 'trim' }, 'Whitespace trimmed')}>Trim extra spaces in text</Button>
            <div className="flex gap-2">
              <Select value={caseCol} onChange={setCaseCol} options={dataset.columns.filter((c) => c.type === 'text').map((c) => c.name)} placeholder="Text column…" />
              <Select className="w-[110px]" value={caseMode} onChange={setCaseMode} options={[{ value: 'title', label: 'Title Case' }, { value: 'upper', label: 'UPPER' }, { value: 'lower', label: 'lower' }]} />
              <Button size="sm" variant="secondary" icon={CaseSensitive} disabled={!caseCol} onClick={() => apply({ op: 'case', column: caseCol, mode: caseMode }, 'Text case changed')} aria-label="Apply case" />
            </div>
            <div className="flex gap-2">
              <Select value={removeCol} onChange={setRemoveCol} options={colOptions} placeholder="Remove column…" />
              <Button size="sm" variant="danger-ghost" icon={Trash2} disabled={!removeCol} onClick={() => { apply({ op: 'removeColumn', column: removeCol }, `Removed “${removeCol}”`); setRemoveCol(''); }} aria-label="Remove column" />
            </div>
          </div>
        </Card>
      </div>
      <Card className="h-fit p-4">
        <h3 className="mb-1 font-semibold">Applied steps</h3>
        <p className="mb-3 text-xs text-ink-500">Your original file is never modified. Steps are replayed on top of the original data and can be undone at any time.</p>
        {(dataset.steps?.length || Object.keys(dataset.typeOverrides || {}).length) ? (
          <ol className="mb-3 space-y-1.5 text-sm">
            {Object.entries(dataset.typeOverrides || {}).map(([c, t]) => <li key={c} className="rounded-lg bg-ink-50 px-3 py-1.5 text-xs dark:bg-ink-900">Type of “{c}” → {t}</li>)}
            {dataset.steps.map((s, i) => <li key={i} className="rounded-lg bg-ink-50 px-3 py-1.5 text-xs dark:bg-ink-900">{i + 1}. {describe(s)}</li>)}
          </ol>
        ) : <p className="mb-3 rounded-lg bg-ink-50 p-3 text-xs text-ink-500 dark:bg-ink-900">No cleaning steps yet.</p>}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" icon={Undo2} disabled={!dataset.steps?.length} onClick={() => { updateDataset(undoStep(dataset)); toast('Last step undone'); }}>Undo</Button>
          <Button size="sm" variant="secondary" icon={RotateCcw} disabled={!dataset.steps?.length && !Object.keys(dataset.typeOverrides || {}).length} onClick={() => { updateDataset(resetDataset(dataset)); toast('Reset to original data'); }}>Reset to original</Button>
          <Button size="sm" icon={Download} onClick={() => exportCsv(`${dataset.name}_processed`, dataset.rows, dataset.columns)}>Processed CSV</Button>
        </div>
      </Card>
    </div>
  );
}

function SqlLab({ dataset }) {
  const { addDatasets, toast } = useApp();
  const [table, setTable] = useState(null);
  const [sql, setSql] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [booting, setBooting] = useState(false);

  const boot = async () => {
    setBooting(true);
    setError('');
    try {
      const { loadDatasetIntoDuckDB } = await import('../services/duckdb');
      const t = await loadDatasetIntoDuckDB(dataset);
      setTable(t);
      const num = dataset.columns.find((c) => c.type === 'number');
      const dim = dataset.columns.find((c) => c.type === 'text');
      setSql(dim && num ? `SELECT "${dim.name}", COUNT(*) AS records, SUM("${num.name}") AS total_${num.name.replace(/\W+/g, '_').toLowerCase()}\nFROM ${t}\nGROUP BY 1\nORDER BY 3 DESC\nLIMIT 20;` : `SELECT * FROM ${t} LIMIT 100;`);
    } catch (e) {
      setError(`DuckDB could not start in this browser: ${e.message}`);
    } finally {
      setBooting(false);
    }
  };

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      const { runSql, loadDatasetIntoDuckDB } = await import('../services/duckdb');
      await loadDatasetIntoDuckDB(dataset);
      setResult(await runSql(sql));
    } catch (e) {
      setError(e.message);
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  if (!table) {
    return (
      <Card className="p-8 text-center">
        <Terminal className="mx-auto h-10 w-10 text-brand-500" />
        <h3 className="mt-3 text-lg font-semibold">SQL Lab (DuckDB-Wasm)</h3>
        <p className="mx-auto mt-1 max-w-lg text-sm text-ink-500">Run fast analytical SQL — joins, window functions, pivots — on your dataset using an embedded DuckDB engine compiled to WebAssembly. It loads on demand and runs entirely in your browser.</p>
        <Button className="mt-5" icon={Play} loading={booting} onClick={boot}>Start SQL engine</Button>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-ink-500">Table name: <code className="rounded bg-ink-100 px-1.5 py-0.5 text-ink-800 dark:bg-ink-800 dark:text-ink-100">{table}</code> · columns: {dataset.columns.map((c) => `"${c.name}"`).slice(0, 6).join(', ')}{dataset.columns.length > 6 ? '…' : ''}</p>
          <div className="flex gap-2">
            <Button size="sm" icon={Play} loading={busy} onClick={run}>Run (Ctrl+Enter)</Button>
          </div>
        </div>
        <textarea value={sql} onChange={(e) => setSql(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) run(); }} spellCheck={false} className="h-40 w-full rounded-xl border border-ink-200 bg-ink-950 p-3 font-mono text-sm text-emerald-200 focus:outline-none focus:ring-2 focus:ring-brand-300 dark:border-ink-700" />
        {error && <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
      </Card>
      {result && (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm text-ink-500">{result.rows.length.toLocaleString()} rows · {result.ms.toFixed(0)} ms</span>
            <Button size="sm" variant="secondary" icon={Save} disabled={!result.rows.length} onClick={() => { const ds = datasetFromRows(`${dataset.name} – SQL result`, result.rows, result.columns, { type: 'sql', sql }); addDatasets([ds]); toast('Query result saved as a new dataset'); }}>Save as dataset</Button>
          </div>
          <DataTable rows={result.rows} columns={result.columns.map((c) => ({ name: c, type: typeof result.rows[0]?.[c] === 'number' ? 'number' : 'text' }))} name="sql_result" />
        </Card>
      )}
    </div>
  );
}

export default function DataPreview() {
  const { settings, updateSettings } = useApp();
  const { dataset, profile, analysis } = useActiveData();
  const navigate = useNavigate();
  const [tab, setTab] = useState('data');
  const issues = profile?.issues.filter((i) => i.level !== 'info').length || 0;
  const tabs = useMemo(() => [
    { id: 'data', label: 'Data', icon: Table },
    { id: 'profile', label: 'Column profile', icon: BarChart3 },
    { id: 'quality', label: 'Data quality', icon: ShieldCheck, count: issues },
    { id: 'clean', label: 'Cleaning', icon: Wand2 },
    { id: 'sql', label: 'SQL Lab', icon: Terminal },
  ], [issues]);
  if (!dataset) return <><PageHeader icon={Table} title="Data Preview" subtitle="Explore, profile and clean your data." /><NoData /></>;
  return (
    <div>
      <PageHeader icon={Table} title="Data Preview" subtitle={`${dataset.name} · ${dataset.rows.length.toLocaleString()} rows × ${dataset.columns.length} columns`}
        actions={<><Button variant="secondary" icon={Download} onClick={() => exportCsv(`${dataset.name}_processed`, dataset.rows, dataset.columns)}>Processed CSV</Button><Button icon={Sparkles} onClick={() => navigate('/insights')}>AI Insights</Button></>} />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {[
          ['Rows', profile.rowCount.toLocaleString()], ['Columns', profile.columnCount], ['Numeric', profile.byType.number], ['Text', profile.byType.text], ['Dates', profile.byType.date], ['Quality', `${profile.qualityScore}/100`],
        ].map(([l, v]) => <Card key={l} className="px-4 py-3"><div className="text-xs text-ink-500">{l}</div><div className="text-lg font-bold">{v}</div></Card>)}
      </div>
      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-4 w-fit max-w-full" />
      {tab === 'data' && <Card className="p-4"><DataTable rows={dataset.rows} columns={dataset.columns} name={dataset.name} pageSize={settings.rowsPerPage} onPageSizeChange={(n) => updateSettings({ rowsPerPage: n })} /></Card>}
      {tab === 'profile' && <ColumnProfile profile={profile} meta={analysis?.meta} />}
      {tab === 'quality' && <QualityReport profile={profile} />}
      {tab === 'clean' && <CleaningPanel dataset={dataset} profile={profile} />}
      {tab === 'sql' && <SqlLab key={dataset.id} dataset={dataset} />}
    </div>
  );
}

