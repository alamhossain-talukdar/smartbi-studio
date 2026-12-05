// Column type detection and value normalisation.
import { parseDate, excelSerialToIso } from './dates';

const BOOL_TRUE = new Set(['true', 'yes', 'y', 't']);
const BOOL_FALSE = new Set(['false', 'no', 'n', 'f']);
const DATE_NAME = /(date|time|day|month|period|dt$|_dt|created|updated|timestamp|shipment|delivery|joining|hire|dob|ex[-_ ]?factory)/i;
const NUM_CLEAN = /[,\s$€£৳₹¥%]|BDT|Tk\.?|USD/gi;

export function isEmpty(v) {
  return v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (typeof v === 'number' && Number.isNaN(v));
}

export function parseNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return null;
  if (v === null || v === undefined) return null;
  let s = String(v).trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(NUM_CLEAN, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

export function parseBoolean(v) {
  if (typeof v === 'boolean') return v;
  if (v === null || v === undefined) return null;
  const s = String(v).trim().toLowerCase();
  if (BOOL_TRUE.has(s)) return true;
  if (BOOL_FALSE.has(s)) return false;
  return null;
}

/** Detect whether day-first or month-first is used in a slash-date column. */
function detectDayFirst(samples) {
  let dayFirst = 0;
  let monthFirst = 0;
  for (const s of samples) {
    const m = String(s).match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/);
    if (!m) continue;
    if (+m[1] > 12) dayFirst++;
    else if (+m[2] > 12) monthFirst++;
  }
  return monthFirst > dayFirst ? false : true;
}

/**
 * Detect the type of a column given its raw values.
 * Returns { type: 'number'|'date'|'boolean'|'text', dayFirst, excelSerial, mixed }
 */
export function detectColumnType(name, values) {
  const sample = [];
  for (let i = 0; i < values.length && sample.length < 1500; i++) {
    const v = values[i];
    if (!isEmpty(v)) sample.push(v);
  }
  if (!sample.length) return { type: 'text', mixed: false };

  let nums = 0;
  let bools = 0;
  let dates = 0;
  let dateObjs = 0;
  const dayFirst = detectDayFirst(sample.slice(0, 300));
  for (const v of sample) {
    if (v instanceof Date) { dateObjs++; dates++; continue; }
    if (typeof v === 'boolean') { bools++; continue; }
    if (parseNumber(v) !== null) nums++;
    else if (parseBoolean(v) !== null) bools++;
    if (typeof v === 'string' && parseDate(v, dayFirst)) dates++;
  }
  const n = sample.length;
  const isDateName = DATE_NAME.test(name);

  if (dateObjs / n >= 0.6 || (dates / n >= 0.8 && nums / n < 0.5)) {
    return { type: 'date', dayFirst, mixed: dates / n < 0.98 };
  }
  if (bools / n >= 0.95 && nums / n < 0.5) return { type: 'boolean', mixed: bools / n < 1 };
  if (nums / n >= 0.9) {
    // Excel serial numbers in a date-named column
    if (isDateName) {
      const serialOk = sample.filter((v) => { const x = parseNumber(v); return x !== null && x > 20000 && x < 80000; }).length;
      if (serialOk / n > 0.9) return { type: 'date', excelSerial: true, mixed: false };
      // years like 2021..2030 stay numeric
    }
    return { type: 'number', mixed: nums / n < 0.995 };
  }
  return { type: 'text', mixed: nums / n > 0.2 && nums / n < 0.9 };
}

/** Convert a raw value to the typed representation. Returns { value, invalid } */
export function coerceValue(v, typeInfo) {
  if (isEmpty(v)) return { value: null, invalid: false };
  switch (typeInfo.type) {
    case 'number': {
      const n = parseNumber(v);
      return n === null ? { value: null, invalid: true } : { value: n, invalid: false };
    }
    case 'date': {
      let iso = null;
      if (v instanceof Date) iso = parseDate(v);
      else if (typeof v === 'number') iso = excelSerialToIso(v);
      else if (typeInfo.excelSerial) iso = excelSerialToIso(parseNumber(v));
      else iso = parseDate(v, typeInfo.dayFirst !== false);
      return iso ? { value: iso, invalid: false } : { value: null, invalid: true };
    }
    case 'boolean': {
      const b = parseBoolean(v);
      return b === null ? { value: null, invalid: true } : { value: b, invalid: false };
    }
    default:
      if (v instanceof Date) return { value: parseDate(v) || String(v), invalid: false };
      return { value: String(v).trim(), invalid: false };
  }
}

/**
 * Build a typed dataset from raw rows.
 * @param {object[]} rawRows - rows keyed by header
 * @param {string[]} headers
 * @param {object} overrides - optional { [column]: type } user overrides
 */
export function typeRows(rawRows, headers, overrides = {}) {
  const columns = headers.map((name) => {
    const values = rawRows.map((r) => r[name]);
    const detected = detectColumnType(name, values);
    const info = overrides[name] ? { ...detected, type: overrides[name] } : detected;
    return { name, type: info.type, detectedType: detected.type, info, invalidCount: 0, mixed: detected.mixed };
  });
  const rows = new Array(rawRows.length);
  for (let i = 0; i < rawRows.length; i++) {
    const raw = rawRows[i];
    const out = {};
    for (const col of columns) {
      const { value, invalid } = coerceValue(raw[col.name], col.info);
      out[col.name] = value;
      if (invalid) col.invalidCount++;
    }
    rows[i] = out;
  }
  return {
    columns: columns.map(({ info, ...c }) => ({ ...c, dayFirst: info.dayFirst, excelSerial: info.excelSerial })),
    rows,
  };
}
