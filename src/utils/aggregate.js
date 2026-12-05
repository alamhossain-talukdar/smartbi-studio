// Aggregation engine: turns rows + a widget config into labels/series for any chart type.
import { dateBucket, bucketLabel, autoDateGrouping } from './dates';

export const AGGREGATIONS = [
  { id: 'sum', label: 'SUM' },
  { id: 'count', label: 'COUNT' },
  { id: 'avg', label: 'AVERAGE' },
  { id: 'min', label: 'MIN' },
  { id: 'max', label: 'MAX' },
  { id: 'distinct', label: 'COUNT DISTINCT' },
];

export const aggLabel = (id) => (AGGREGATIONS.find((a) => a.id === id) || { label: id }).label;

/** Running accumulator for one aggregation */
function makeAcc() {
  return { sum: 0, count: 0, n: 0, min: Infinity, max: -Infinity, set: null };
}
function push(acc, v, agg) {
  acc.count++;
  if (agg === 'distinct') {
    if (v !== null && v !== undefined && v !== '') { if (!acc.set) acc.set = new Set(); acc.set.add(v); }
    return;
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    acc.n++;
    acc.sum += v;
    if (v < acc.min) acc.min = v;
    if (v > acc.max) acc.max = v;
  } else if (agg === 'count' && v !== null && v !== undefined && v !== '') {
    // count non-empty text values too
  }
}
function finish(acc, agg) {
  switch (agg) {
    case 'count': return acc.count;
    case 'distinct': return acc.set ? acc.set.size : 0;
    case 'avg': return acc.n ? acc.sum / acc.n : null;
    case 'min': return acc.n ? acc.min : null;
    case 'max': return acc.n ? acc.max : null;
    case 'sum':
    default: return acc.n ? acc.sum : 0;
  }
}

/** Aggregate a single measure over all rows (used by KPI cards). */
export function aggregateValue(rows, field, agg = 'sum') {
  const acc = makeAcc();
  if (!field || agg === 'count') return rows.length;
  for (const r of rows) push(acc, r[field], agg);
  return finish(acc, agg);
}

function keyOf(row, field, colType, grouping) {
  const v = row[field];
  if (v === null || v === undefined || v === '') return '(blank)';
  if (colType === 'date') return dateBucket(v, grouping) ?? '(blank)';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return String(v);
}

function sortKeys(keys, colType) {
  if (colType === 'number') return keys.sort((a, b) => (a === '(blank)') - (b === '(blank)') || Number(a) - Number(b));
  return keys.sort((a, b) => (a === '(blank)') - (b === '(blank)') || (a < b ? -1 : a > b ? 1 : 0));
}

export function resolveDateGrouping(config, rows, xCol) {
  if (!xCol || xCol.type !== 'date') return null;
  if (config.dateGrouping && config.dateGrouping !== 'auto') return config.dateGrouping;
  let min = null;
  let max = null;
  for (const r of rows) {
    const v = r[xCol.name];
    if (!v) continue;
    if (min === null || v < min) min = v;
    if (max === null || v > max) max = v;
  }
  return autoDateGrouping(min, max);
}

/**
 * Build categorical series.
 * config: { x, measures:[{field, agg}], groupBy, sort: 'none'|'asc'|'desc'|'label', topN, dateGrouping, maxGroups }
 * returns { labels, keys, series:[{label, field, agg, data}], grouping, xType }
 */
export function buildSeries(rows, config, columns) {
  const colMap = Object.fromEntries(columns.map((c) => [c.name, c]));
  const xCol = colMap[config.x];
  const measures = (config.measures || []).filter((m) => m && (m.field || m.agg === 'count'));
  if (!xCol) return { labels: [], keys: [], series: [], error: 'Choose a field for the X-axis / category.' };
  if (!measures.length) return { labels: [], keys: [], series: [], error: 'Add at least one value (measure).' };
  const grouping = resolveDateGrouping(config, rows, xCol);
  const gCol = config.groupBy && config.groupBy !== config.x ? colMap[config.groupBy] : null;

  if (gCol) {
    const m = measures[0];
    const table = new Map(); // xKey -> Map(gKey -> acc)
    const gTotals = new Map();
    for (const r of rows) {
      const xk = keyOf(r, xCol.name, xCol.type, grouping);
      const gk = keyOf(r, gCol.name, gCol.type, 'month');
      let inner = table.get(xk);
      if (!inner) { inner = new Map(); table.set(xk, inner); }
      let acc = inner.get(gk);
      if (!acc) { acc = makeAcc(); inner.set(gk, acc); }
      const v = m.agg === 'count' ? 1 : r[m.field];
      push(acc, v, m.agg);
      gTotals.set(gk, (gTotals.get(gk) || 0) + (typeof v === 'number' ? Math.abs(v) : 1));
    }
    const maxGroups = config.maxGroups || 8;
    let gKeys = [...gTotals.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
    const other = gKeys.length > maxGroups;
    const kept = new Set(gKeys.slice(0, other ? maxGroups - 1 : maxGroups));
    gKeys = gKeys.filter((k) => kept.has(k));
    if (gCol.type !== 'number') gKeys.sort();
    let xKeys = [...table.keys()];
    const totals = new Map();
    const seriesData = gKeys.map(() => new Map());
    const otherData = new Map();
    for (const xk of xKeys) {
      const inner = table.get(xk);
      let tot = 0;
      let otherAcc = null;
      for (const [gk, acc] of inner) {
        const idx = gKeys.indexOf(gk);
        const val = finish(acc, m.agg);
        if (idx >= 0) seriesData[idx].set(xk, val);
        else {
          if (!otherAcc) otherAcc = makeAcc();
          // merge accumulators (approximation for avg: weighted by n)
          otherAcc.sum += acc.sum; otherAcc.n += acc.n; otherAcc.count += acc.count;
          otherAcc.min = Math.min(otherAcc.min, acc.min); otherAcc.max = Math.max(otherAcc.max, acc.max);
          if (acc.set) { otherAcc.set = otherAcc.set || new Set(); acc.set.forEach((x) => otherAcc.set.add(x)); }
        }
        tot += val || 0;
      }
      if (otherAcc) otherData.set(xk, finish(otherAcc, m.agg));
      totals.set(xk, tot);
    }
    xKeys = orderKeys(xKeys, xCol, config, totals);
    const series = gKeys.map((gk, i) => ({ label: gk, field: m.field, agg: m.agg, data: xKeys.map((k) => seriesData[i].get(k) ?? null) }));
    if (other && otherData.size) series.push({ label: 'Other', field: m.field, agg: m.agg, data: xKeys.map((k) => otherData.get(k) ?? null) });
    return { keys: xKeys, labels: xKeys.map((k) => labelFor(k, xCol, grouping)), series, grouping, xType: xCol.type, grouped: true };
  }

  const accs = new Map(); // xKey -> acc[]
  for (const r of rows) {
    const xk = keyOf(r, xCol.name, xCol.type, grouping);
    let arr = accs.get(xk);
    if (!arr) { arr = measures.map(() => makeAcc()); accs.set(xk, arr); }
    measures.forEach((m, i) => push(arr[i], m.agg === 'count' ? 1 : r[m.field], m.agg));
  }
  let xKeys = [...accs.keys()];
  const values = new Map(xKeys.map((k) => [k, accs.get(k).map((a, i) => finish(a, measures[i].agg))]));
  const totals = new Map(xKeys.map((k) => [k, values.get(k)[0] ?? 0]));
  xKeys = orderKeys(xKeys, xCol, config, totals);
  const series = measures.map((m, i) => ({ label: m.label || measureLabel(m), field: m.field, agg: m.agg, data: xKeys.map((k) => values.get(k)[i]) }));
  return { keys: xKeys, labels: xKeys.map((k) => labelFor(k, xCol, grouping)), series, grouping, xType: xCol.type, grouped: false };
}

function labelFor(k, xCol, grouping) {
  if (xCol.type === 'date' && k !== '(blank)') return bucketLabel(k, grouping);
  return k;
}

function orderKeys(keys, xCol, config, totals) {
  const sort = config.sort || (xCol.type === 'date' ? 'label' : 'desc');
  let out = [...keys];
  if (sort === 'desc') out.sort((a, b) => (totals.get(b) ?? -Infinity) - (totals.get(a) ?? -Infinity));
  else if (sort === 'asc') out.sort((a, b) => (totals.get(a) ?? Infinity) - (totals.get(b) ?? Infinity));
  else if (sort === 'label' || xCol.type === 'date') out = sortKeys(out, xCol.type);
  const n = Number(config.topN);
  if (n > 0 && out.length > n) {
    if (xCol.type === 'date' && (sort === 'label' || sort === 'none')) out = out.slice(-n); // latest N periods
    else out = out.slice(0, n);
  }
  return out;
}

export function measureLabel(m) {
  if (!m) return '';
  if (m.agg === 'count' && !m.field) return 'Count of records';
  const aggText = { sum: 'Total', avg: 'Avg', min: 'Min', max: 'Max', count: 'Count of', distinct: 'Distinct' }[m.agg] || '';
  return `${aggText} ${m.field || 'records'}`.trim();
}

/** Raw points for scatter / bubble on numeric axes. */
export function buildPoints(rows, config, limit = 3000) {
  const xf = config.x;
  const yf = config.measures?.[0]?.field;
  const rf = config.measures?.[1]?.field;
  if (!xf || !yf) return { groups: [], error: 'Scatter needs a numeric X field and a numeric Y value.' };
  const groupField = config.groupBy;
  const groups = new Map();
  const step = Math.max(1, Math.ceil(rows.length / limit));
  for (let i = 0; i < rows.length; i += step) {
    const r = rows[i];
    const x = r[xf];
    const y = r[yf];
    if (typeof x !== 'number' || typeof y !== 'number') continue;
    const g = groupField ? String(r[groupField] ?? '(blank)') : 'All records';
    if (!groups.has(g)) groups.set(g, []);
    const pt = { x, y };
    if (rf && typeof r[rf] === 'number') pt.rv = r[rf];
    groups.get(g).push(pt);
  }
  let arr = [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
  if (arr.length > 8) {
    const other = arr.slice(7).flatMap((e) => e[1]);
    arr = [...arr.slice(0, 7), ['Other', other]];
  }
  return { groups: arr.map(([label, points]) => ({ label, points })), sampled: step > 1 };
}

/** Pearson correlation of two numeric fields. */
export function correlation(rows, a, b) {
  let n = 0; let sa = 0; let sb = 0; let saa = 0; let sbb = 0; let sab = 0;
  for (const r of rows) {
    const x = r[a];
    const y = r[b];
    if (typeof x !== 'number' || typeof y !== 'number') continue;
    n++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y;
  }
  if (n < 5) return null;
  const cov = sab / n - (sa / n) * (sb / n);
  const va = saa / n - (sa / n) ** 2;
  const vb = sbb / n - (sb / n) ** 2;
  if (va <= 0 || vb <= 0) return null;
  return cov / Math.sqrt(va * vb);
}

/** Two-dimensional matrix for heatmaps. */
export function buildMatrix(rows, config, columns) {
  const colMap = Object.fromEntries(columns.map((c) => [c.name, c]));
  const xCol = colMap[config.x];
  const yCol = colMap[config.groupBy];
  const m = config.measures?.[0] || { agg: 'count' };
  if (!xCol || !yCol) return { error: 'Heatmap needs an X field and a “Group by” field for rows.' };
  const grouping = resolveDateGrouping(config, rows, xCol);
  const yGrouping = yCol.type === 'date' ? resolveDateGrouping({}, rows, yCol) : null;
  const cells = new Map();
  const xTot = new Map();
  const yTot = new Map();
  for (const r of rows) {
    const xk = keyOf(r, xCol.name, xCol.type, grouping);
    const yk = keyOf(r, yCol.name, yCol.type, yGrouping);
    const k = `${xk}\u0001${yk}`;
    let acc = cells.get(k);
    if (!acc) { acc = makeAcc(); cells.set(k, acc); }
    const v = m.agg === 'count' ? 1 : r[m.field];
    push(acc, v, m.agg);
    xTot.set(xk, (xTot.get(xk) || 0) + (typeof v === 'number' ? v : 1));
    yTot.set(yk, (yTot.get(yk) || 0) + (typeof v === 'number' ? v : 1));
  }
  const limitN = Number(config.topN) || 20;
  let xKeys = [...xTot.keys()];
  xKeys = xCol.type === 'date' || xCol.type === 'number' ? sortKeys(xKeys, xCol.type).slice(-limitN) : xKeys.sort((a, b) => xTot.get(b) - xTot.get(a)).slice(0, limitN);
  let yKeys = [...yTot.keys()];
  yKeys = yCol.type === 'date' || yCol.type === 'number' ? sortKeys(yKeys, yCol.type).slice(-15) : yKeys.sort((a, b) => yTot.get(b) - yTot.get(a)).slice(0, 15);
  let min = Infinity;
  let max = -Infinity;
  const matrix = yKeys.map((yk) => xKeys.map((xk) => {
    const acc = cells.get(`${xk}\u0001${yk}`);
    const val = acc ? finish(acc, m.agg) : null;
    if (val !== null) { min = Math.min(min, val); max = Math.max(max, val); }
    return val;
  }));
  return {
    xLabels: xKeys.map((k) => labelFor(k, xCol, grouping)),
    yLabels: yKeys.map((k) => labelFor(k, yCol, yGrouping)),
    xKeys, yKeys, matrix, min, max,
    measure: m,
  };
}
