// Date parsing & bucketing. Dates are normalised to ISO strings: 'YYYY-MM-DD' (or 'YYYY-MM-DDTHH:mm').

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad = (n) => String(n).padStart(2, '0');

function validYMD(y, m, d) {
  if (y < 1900 || y > 2200 || m < 0 || m > 11 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m, d));
  return dt.getUTCMonth() === m;
}

function toIso(y, m, d, hh, mm) {
  if (!validYMD(y, m, d)) return null;
  const base = `${y}-${pad(m + 1)}-${pad(d)}`;
  if (hh !== undefined && hh !== null && (Number(hh) || Number(mm))) return `${base}T${pad(hh)}:${pad(mm || 0)}`;
  return base;
}

// Excel serial date -> ISO (1900 date system)
export function excelSerialToIso(serial) {
  if (typeof serial !== 'number' || serial < 1 || serial > 120000) return null;
  const ms = Math.round((serial - 25569) * 86400 * 1000);
  const dt = new Date(ms);
  return toIso(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), dt.getUTCHours(), dt.getUTCMinutes());
}

/**
 * Parse many common date representations. `dayFirst` controls dd/mm vs mm/dd for ambiguous slashes.
 * Returns ISO string or null.
 */
export function parseDate(value, dayFirst = true) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return toIso(value.getFullYear(), value.getMonth(), value.getDate(), value.getHours(), value.getMinutes());
  }
  if (typeof value === 'number') return null; // handled separately via excelSerialToIso when column is date-like
  const s = String(value).trim();
  if (s.length < 4 || s.length > 40) return null;
  let m;
  // ISO: 2024-03-15, 2024/03/15, 2024-03-15T10:20, 2024-03-15 10:20:00
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/))) {
    return toIso(+m[1], +m[2] - 1, +m[3], m[4], m[5]);
  }
  // 15/03/2024 or 03/15/2024 or 15-03-24
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?)?$/i))) {
    let a = +m[1];
    let b = +m[2];
    let y = +m[3];
    if (y < 100) y += y > 50 ? 1900 : 2000;
    let day;
    let mon;
    if (a > 12) { day = a; mon = b; } else if (b > 12) { day = b; mon = a; } else if (dayFirst) { day = a; mon = b; } else { day = b; mon = a; }
    let hh = m[4] ? +m[4] : undefined;
    if (m[6] && hh !== undefined) { if (/pm/i.test(m[6]) && hh < 12) hh += 12; if (/am/i.test(m[6]) && hh === 12) hh = 0; }
    return toIso(y, mon - 1, day, hh, m[5] ? +m[5] : undefined);
  }
  // 15-Mar-2024, 15 Mar 2024, 15 March, 2024
  if ((m = s.match(/^(\d{1,2})[\s\-/.]([A-Za-z]{3,9})[\s\-/.,]+(\d{2}|\d{4})$/))) {
    const mon = MONTHS[m[2].slice(0, 4).toLowerCase()] ?? MONTHS[m[2].slice(0, 3).toLowerCase()];
    if (mon === undefined) return null;
    let y = +m[3];
    if (y < 100) y += 2000;
    return toIso(y, mon, +m[1]);
  }
  // Mar 15, 2024 / March 15 2024
  if ((m = s.match(/^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/))) {
    const mon = MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (mon === undefined) return null;
    return toIso(+m[3], mon, +m[2]);
  }
  // Mar 2024, March-2024, Mar-24
  if ((m = s.match(/^([A-Za-z]{3,9})[\s\-/.,]+(\d{2}|\d{4})$/))) {
    const mon = MONTHS[m[1].slice(0, 3).toLowerCase()];
    if (mon === undefined) return null;
    let y = +m[2];
    if (y < 100) y += 2000;
    return toIso(y, mon, 1);
  }
  // 2024-03 (year-month)
  if ((m = s.match(/^(\d{4})[-/](\d{1,2})$/))) return toIso(+m[1], +m[2] - 1, 1);
  return null;
}

export function isoToDate(iso) {
  if (!iso) return null;
  const [d, t] = String(iso).split('T');
  const [y, mo, da] = d.split('-').map(Number);
  if (!y) return null;
  let hh = 0;
  let mi = 0;
  if (t) [hh, mi] = t.split(':').map(Number);
  return new Date(Date.UTC(y, (mo || 1) - 1, da || 1, hh || 0, mi || 0));
}

function isoWeek(dt) {
  const d = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return { year: d.getUTCFullYear(), week: Math.ceil(((d - yearStart) / 86400000 + 1) / 7) };
}

/** Bucket an ISO date into a sortable key for the chosen grouping. */
export function dateBucket(iso, grouping = 'month') {
  const dt = isoToDate(iso);
  if (!dt) return null;
  const y = dt.getUTCFullYear();
  const mo = dt.getUTCMonth();
  switch (grouping) {
    case 'year': return `${y}`;
    case 'quarter': return `${y}-Q${Math.floor(mo / 3) + 1}`;
    case 'week': { const w = isoWeek(dt); return `${w.year}-W${pad(w.week)}`; }
    case 'day': return `${y}-${pad(mo + 1)}-${pad(dt.getUTCDate())}`;
    case 'weekday': return `${(dt.getUTCDay() + 6) % 7}`;
    case 'monthName': return `${pad(mo + 1)}`;
    case 'month':
    default: return `${y}-${pad(mo + 1)}`;
  }
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Human label for a bucket key. */
export function bucketLabel(key, grouping = 'month') {
  if (key === null || key === undefined) return '(blank)';
  switch (grouping) {
    case 'month': { const [y, m] = key.split('-'); return `${MONTH_NAMES[+m - 1]} ${y}`; }
    case 'day': { const [y, m, d] = key.split('-'); return `${+d} ${MONTH_NAMES[+m - 1]} ${y.slice(2)}`; }
    case 'weekday': return WEEKDAYS[+key];
    case 'monthName': return MONTH_NAMES[+key - 1];
    default: return key;
  }
}

/** Choose a sensible default grouping from a date span in days. */
export function autoDateGrouping(minIso, maxIso) {
  const a = isoToDate(minIso);
  const b = isoToDate(maxIso);
  if (!a || !b) return 'month';
  const days = (b - a) / 86400000;
  if (days <= 62) return 'day';
  if (days <= 200) return 'week';
  if (days <= 365 * 4) return 'month';
  return 'quarter';
}

export function daysBetween(minIso, maxIso) {
  const a = isoToDate(minIso);
  const b = isoToDate(maxIso);
  if (!a || !b) return 0;
  return Math.round((b - a) / 86400000);
}
