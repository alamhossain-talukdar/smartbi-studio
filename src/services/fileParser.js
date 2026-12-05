// File validation + parsing (delegates heavy lifting to a Web Worker).

export const ACCEPTED_EXT = ['xlsx', 'xls', 'csv'];
export const MAX_FILE_MB = 100;

export function getExt(name = '') {
  const m = String(name).toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

export function validateFile(file) {
  if (!file) return 'No file selected.';
  const ext = getExt(file.name);
  if (!ACCEPTED_EXT.includes(ext)) return `“${file.name}” is not supported. Please upload an .xlsx, .xls or .csv file.`;
  if (file.size === 0) return `“${file.name}” is empty.`;
  if (file.size > MAX_FILE_MB * 1024 * 1024) return `“${file.name}” is larger than ${MAX_FILE_MB} MB. Please split it or remove unused columns/sheets.`;
  return null;
}

let worker = null;
let seq = 0;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('../workers/parser.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const { id, status } = e.data;
      const p = pending.get(id);
      if (!p) return;
      if (status === 'progress') p.onProgress?.(e.data.message);
      else if (status === 'done') { pending.delete(id); p.resolve(e.data.sheets); }
      else if (status === 'error') { pending.delete(id); p.reject(new Error(e.data.error)); }
    };
    worker.onerror = (e) => {
      for (const [, p] of pending) p.reject(new Error(e.message || 'The file parser crashed.'));
      pending.clear();
      worker = null;
    };
  }
  return worker;
}

/** Parse an ArrayBuffer (xlsx/xls/csv). Returns [{ name, headers, rows, warnings }] */
export function parseBuffer(buffer, kind, onProgress) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, kind, buffer }, [buffer]);
  });
}

export function parseCsvText(text, onProgress) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject, onProgress });
    getWorker().postMessage({ id, kind: 'csv', text });
  });
}

export function readFileAsArrayBuffer(file, onProgress) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('The file could not be read by the browser.'));
    reader.readAsArrayBuffer(file);
  });
}

export async function parseFile(file, onProgress) {
  const err = validateFile(file);
  if (err) throw new Error(err);
  onProgress?.({ stage: 'reading', percent: 0, message: 'Reading file…' });
  const buf = await readFileAsArrayBuffer(file, (p) => onProgress?.({ stage: 'reading', percent: p, message: `Reading file… ${p}%` }));
  onProgress?.({ stage: 'parsing', percent: 100, message: 'Parsing spreadsheet…' });
  const ext = getExt(file.name);
  const sheets = await parseBuffer(buf, ext === 'csv' ? 'csv' : 'xlsx', (m) => onProgress?.({ stage: 'parsing', percent: 100, message: m }));
  const usable = sheets.filter((s) => s.headers.length);
  if (!usable.length) throw new Error('No tabular data was found in this file. Make sure the first sheet has a header row and data below it.');
  return sheets;
}
