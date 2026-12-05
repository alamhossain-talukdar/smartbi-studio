// Web Worker: parses Excel / CSV files off the main thread so the UI stays responsive.
import * as XLSX from 'xlsx';
import Papa from 'papaparse';

function cleanHeaders(headerRow, width) {
  const used = new Map();
  const headers = [];
  for (let i = 0; i < width; i++) {
    let h = headerRow[i];
    h = h === null || h === undefined ? '' : String(h).replace(/\s+/g, ' ').trim();
    if (!h) h = `Column ${i + 1}`;
    const base = h;
    let n = used.get(base) || 0;
    if (n) { h = `${base} (${n + 1})`; }
    used.set(base, n + 1);
    headers.push(h);
  }
  return headers;
}

/** Convert a 2D array (rows of cells) into { headers, rows } with header row detection. */
function matrixToTable(matrix) {
  const nonEmpty = (row) => row.filter((c) => c !== null && c !== undefined && String(c).trim() !== '').length;
  // drop leading fully-empty rows
  let start = 0;
  while (start < matrix.length && nonEmpty(matrix[start] || []) === 0) start++;
  if (start >= matrix.length) return { headers: [], rows: [], skipped: start };
  // choose the header row: within first 10 rows, the first row whose filled count >= 60% of max filled count
  const window = matrix.slice(start, start + 10);
  const maxFilled = Math.max(...window.map((r) => nonEmpty(r || [])));
  let h = start;
  for (let i = 0; i < window.length; i++) {
    const row = window[i] || [];
    const filled = nonEmpty(row);
    const textish = row.filter((c) => typeof c === 'string' && c.trim() && Number.isNaN(Number(c))).length;
    if (filled >= Math.max(1, maxFilled * 0.6) && textish >= filled * 0.5) { h = start + i; break; }
  }
  const width = Math.max(...matrix.slice(h, h + 200).map((r) => (r ? r.length : 0)));
  const headers = cleanHeaders(matrix[h] || [], width);
  const rows = [];
  for (let i = h + 1; i < matrix.length; i++) {
    const r = matrix[i];
    if (!r || nonEmpty(r) === 0) continue;
    const o = {};
    for (let c = 0; c < headers.length; c++) {
      const v = r[c];
      o[headers[c]] = v === undefined ? null : v;
    }
    rows.push(o);
  }
  // drop columns that are entirely empty and auto-named
  const keep = headers.filter((name) => !/^Column \d+$/.test(name) || rows.some((r) => r[name] !== null && r[name] !== '' && r[name] !== undefined));
  if (keep.length !== headers.length) {
    for (const r of rows) for (const name of headers) if (!keep.includes(name)) delete r[name];
  }
  return { headers: keep, rows, skipped: h };
}

function parseWorkbook(buffer) {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true, dense: true });
  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
    const table = matrixToTable(matrix);
    return { name, ...table };
  });
}

function parseCsvText(text) {
  const res = Papa.parse(text, { header: false, skipEmptyLines: 'greedy', dynamicTyping: false });
  if (res.errors && res.errors.length && !res.data.length) throw new Error(res.errors[0].message);
  return [{ name: 'CSV', ...matrixToTable(res.data), warnings: res.errors.slice(0, 5).map((e) => `Row ${e.row}: ${e.message}`) }];
}

self.onmessage = (e) => {
  const { id, kind, buffer, text } = e.data;
  try {
    self.postMessage({ id, status: 'progress', message: 'Reading file…' });
    let sheets;
    if (kind === 'csv') {
      const t = text ?? new TextDecoder('utf-8').decode(buffer);
      sheets = parseCsvText(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t);
    } else {
      sheets = parseWorkbook(buffer);
    }
    self.postMessage({ id, status: 'done', sheets });
  } catch (err) {
    self.postMessage({ id, status: 'error', error: err && err.message ? err.message : String(err) });
  }
};
