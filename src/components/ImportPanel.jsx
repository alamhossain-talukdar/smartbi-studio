// File upload (drag & drop) + Google Sheets / URL import + multi-sheet selection.
import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UploadCloud, FileSpreadsheet, Link as LinkIcon, X, CheckCircle2, AlertTriangle, Sheet, Info, Lock, Replace } from 'lucide-react';
import { Button, Card, Modal, Progress, Input, Badge, cx } from './ui';
import { parseFile, validateFile, ACCEPTED_EXT } from '../services/fileParser';
import { importFromUrl, analyzeUrl } from '../services/googleSheets';
import { datasetsFromSheets } from '../services/importer';
import { formatBytes } from '../utils/format';
import { useApp } from '../store/AppContext';

export function SheetSelector({ open, sheets, fileName, onCancel, onConfirm }) {
  const usable = sheets.filter((s) => s.headers.length);
  const [selected, setSelected] = useState(() => usable.slice(0, 1).map((s) => s.name));
  const [combine, setCombine] = useState(false);
  const toggle = (n) => setSelected((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]));
  return (
    <Modal open={open} onClose={onCancel} title="Select sheets to import" subtitle={`${fileName} contains ${sheets.length} sheet(s)`} size="md"
      footer={<><Button variant="secondary" onClick={onCancel}>Cancel</Button><Button onClick={() => onConfirm(selected, combine)} disabled={!selected.length}>Import {selected.length} sheet{selected.length === 1 ? '' : 's'}</Button></>}>
      <div className="mb-3 flex gap-2">
        <Button size="xs" variant="secondary" onClick={() => setSelected(usable.map((s) => s.name))}>Select all</Button>
        <Button size="xs" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
      </div>
      <div className="space-y-2">
        {sheets.map((s) => {
          const disabled = !s.headers.length;
          const on = selected.includes(s.name);
          return (
            <label key={s.name} className={cx('flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors', disabled ? 'cursor-not-allowed opacity-50' : on ? 'border-brand-400 bg-brand-50/60 dark:bg-brand-900/20' : 'border-ink-200 hover:border-brand-300 dark:border-ink-700')}>
              <input type="checkbox" disabled={disabled} checked={on} onChange={() => toggle(s.name)} className="h-4 w-4 rounded border-ink-300 text-brand-500" />
              <Sheet className="h-5 w-5 text-emerald-600" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{s.name}</div>
                <div className="truncate text-xs text-ink-500">{disabled ? 'Empty sheet' : `${s.rows.length.toLocaleString()} rows · ${s.headers.length} columns · ${s.headers.slice(0, 5).join(', ')}${s.headers.length > 5 ? '…' : ''}`}</div>
              </div>
            </label>
          );
        })}
      </div>
      {selected.length > 1 && (
        <label className="mt-4 flex items-start gap-2 rounded-xl bg-ink-50 p-3 text-sm dark:bg-ink-900">
          <input type="checkbox" checked={combine} onChange={(e) => setCombine(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-ink-300 text-brand-500" />
          <span><b>Append into one dataset</b><span className="block text-xs text-ink-500">Stacks rows of the selected sheets (e.g. monthly sheets) and adds a “Sheet” column. Otherwise each sheet becomes its own dataset.</span></span>
        </label>
      )}
    </Modal>
  );
}

export default function ImportPanel({ replaceId, onDone, compact, initialMode = 'file' }) {
  const { addDatasets, replaceDataset, toast, saveConnection, setActiveDatasetId } = useApp();
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const [status, setStatus] = useState(null); // {file, percent, message}
  const [error, setError] = useState('');
  const [pending, setPending] = useState(null); // {sheets, fileName, fileSize, sourceType, url}
  const [url, setUrl] = useState('');
  const [urlBusy, setUrlBusy] = useState(false);
  const [mode, setMode] = useState(initialMode === 'url' ? 'url' : 'file');

  const finish = useCallback((list) => {
    if (replaceId && list.length) {
      const ds = replaceDataset(replaceId, list[0]);
      setActiveDatasetId(ds.id);
      toast(`Replaced data source with “${ds.name}”`);
      if (list.length > 1) addDatasets(list.slice(1), { activate: false });
    } else {
      addDatasets(list);
      toast(`Imported ${list.length === 1 ? `“${list[0].name}”` : `${list.length} datasets`} — ${list.reduce((a, d) => a + d.rows.length, 0).toLocaleString()} rows`);
    }
    setStatus(null);
    setPending(null);
    if (onDone) onDone(list); else navigate('/preview');
  }, [replaceId, replaceDataset, addDatasets, toast, navigate, onDone, setActiveDatasetId]);

  const handleParsed = useCallback((sheets, meta) => {
    const usable = sheets.filter((s) => s.headers.length);
    if (usable.length > 1) { setPending({ sheets, ...meta }); setStatus(null); return; }
    setStatus((s) => ({ ...(s || {}), percent: 100, message: 'Analysing columns…' }));
    setTimeout(() => {
      try { finish(datasetsFromSheets(sheets, usable.map((s) => s.name), meta)); } catch (e) { setError(e.message); setStatus(null); }
    }, 30);
  }, [finish]);

  const handleFile = useCallback(async (file) => {
    setError('');
    const err = validateFile(file);
    if (err) { setError(err); return; }
    setStatus({ file, percent: 0, message: 'Reading file…' });
    try {
      const sheets = await parseFile(file, (p) => setStatus({ file, percent: p.percent, message: p.message }));
      handleParsed(sheets, { fileName: file.name, fileSize: file.size, sourceType: 'file' });
    } catch (e) {
      setError(e.message || 'The file could not be processed.');
      setStatus(null);
    }
  }, [handleParsed]);

  const onDrop = (e) => {
    e.preventDefault();
    setDrag(false);
    const files = [...(e.dataTransfer.files || [])];
    if (!files.length) return;
    if (files.length > 1) toast('Multiple files dropped — importing the first one. Drop the others one by one.', 'warning');
    handleFile(files[0]);
  };

  const importUrl = async () => {
    setError('');
    const info = analyzeUrl(url);
    if (!info.ok) { setError(info.error); return; }
    setUrlBusy(true);
    try {
      const { sheets, bytes } = await importFromUrl(url, (m) => setStatus({ percent: 60, message: m, file: { name: info.label, size: 0 } }));
      saveConnection({ url, label: info.label, kind: info.kind });
      handleParsed(sheets, { fileName: info.kind === 'google-sheet' ? `Google Sheet ${info.id.slice(0, 6)}` : info.label, fileSize: bytes, sourceType: info.kind.startsWith('google') ? 'google' : 'url', url });
    } catch (e) {
      setError(e.message);
      setStatus(null);
    } finally {
      setUrlBusy(false);
    }
  };

  const urlInfo = url ? analyzeUrl(url) : null;

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button variant={mode === 'file' ? 'primary' : 'secondary'} size="sm" icon={FileSpreadsheet} onClick={() => setMode('file')}>{replaceId ? 'Replace with file' : 'Upload file'}</Button>
        <Button variant={mode === 'url' ? 'primary' : 'secondary'} size="sm" icon={LinkIcon} onClick={() => setMode('url')}>Google Sheets / URL</Button>
      </div>

      {mode === 'file' ? (
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          onClick={() => !status && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter') inputRef.current?.click(); }}
          className={cx('group relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition-all', compact ? 'px-4 py-8' : 'px-6 py-14', drag ? 'scale-[1.01] border-brand-400 bg-brand-50 dark:bg-brand-900/20' : 'border-ink-200 bg-white hover:border-brand-300 hover:bg-brand-50/30 dark:border-ink-700 dark:bg-ink-850 dark:hover:border-brand-600')}
        >
          <input ref={inputRef} type="file" accept={ACCEPTED_EXT.map((e) => `.${e}`).join(',')} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleFile(f); }} />
          {status ? (
            <div className="w-full max-w-sm space-y-3" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-3 text-left">
                <FileSpreadsheet className="h-9 w-9 flex-shrink-0 text-emerald-600" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{status.file?.name}</div>
                  <div className="text-xs text-ink-500">{status.file?.size ? formatBytes(status.file.size) : ''} {status.message}</div>
                </div>
              </div>
              <Progress value={status.percent} />
            </div>
          ) : (
            <>
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-lg transition-transform group-hover:-translate-y-0.5">
                {replaceId ? <Replace className="h-7 w-7" /> : <UploadCloud className="h-7 w-7" />}
              </div>
              <p className="text-base font-semibold text-ink-900 dark:text-white">Drag & drop your Excel or CSV file here</p>
              <p className="mt-1 text-sm text-ink-500">or <span className="font-medium text-brand-600 underline-offset-2 group-hover:underline">browse your computer</span></p>
              <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                {ACCEPTED_EXT.map((e) => <Badge key={e} color="gray">.{e}</Badge>)}
                <Badge color="green"><Lock className="h-3 w-3" />Processed locally</Badge>
              </div>
            </>
          )}
        </div>
      ) : (
        <Card className="space-y-3 p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…  or a published CSV / XLSX link" onKeyDown={(e) => { if (e.key === 'Enter') importUrl(); }} />
            <Button onClick={importUrl} loading={urlBusy} disabled={!url} icon={LinkIcon}>Import</Button>
          </div>
          {urlInfo && (urlInfo.ok
            ? <p className="flex items-center gap-1.5 text-xs text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" />Recognised: {urlInfo.label}</p>
            : <p className="flex items-center gap-1.5 text-xs text-amber-600"><AlertTriangle className="h-3.5 w-3.5" />{urlInfo.error}</p>)}
          {status && <div className="space-y-1"><p className="text-xs text-ink-500">{status.message}</p><Progress value={status.percent} /></div>}
          <div className="rounded-xl bg-ink-50 p-3 text-xs leading-relaxed text-ink-600 dark:bg-ink-900 dark:text-ink-300">
            <p className="mb-1 flex items-center gap-1 font-semibold"><Info className="h-3.5 w-3.5" />Supported links (no API key needed)</p>
            <ul className="list-disc space-y-0.5 pl-5">
              <li>Google Sheets shared as <b>“Anyone with the link – Viewer”</b> (the tab in the link’s <code>gid</code> is imported).</li>
              <li>Google Sheets <b>File → Share → Publish to web → CSV</b> links.</li>
              <li>Public Google Drive CSV/XLSX file links and any direct .csv/.xlsx URL that allows browser downloads (CORS).</li>
            </ul>
            <p className="mt-2 flex items-start gap-1"><Lock className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />Private Google Drive files need Google sign-in (OAuth) and are not supported in this free, backend-free version. Download the file and upload it instead.</p>
          </div>
        </Card>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss"><X className="h-4 w-4" /></button>
        </div>
      )}

      {pending && (
        <SheetSelector open sheets={pending.sheets} fileName={pending.fileName} onCancel={() => setPending(null)}
          onConfirm={(names, combine) => { try { finish(datasetsFromSheets(pending.sheets, names, { ...pending, combine })); } catch (e) { setError(e.message); setPending(null); } }} />
      )}
    </div>
  );
}
