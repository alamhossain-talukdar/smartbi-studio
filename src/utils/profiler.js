// Dataset profiling: per-column statistics and data quality report.

export function median(sorted) {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined ? sorted[base] + rest * (sorted[base + 1] - sorted[base]) : sorted[base];
}

export function rowKey(row, columns) {
  return columns.map((c) => {
    const v = row[c.name];
    return v === null || v === undefined ? '\u0000' : String(v);
  }).join('\u0001');
}

export function countDuplicates(rows, columns) {
  const seen = new Set();
  let dup = 0;
  for (const r of rows) {
    const k = rowKey(r, columns);
    if (seen.has(k)) dup++;
    else seen.add(k);
  }
  return dup;
}

export function profileColumn(rows, col) {
  const total = rows.length;
  let nulls = 0;
  const counts = new Map();
  const nums = [];
  let minDate = null;
  let maxDate = null;
  let trues = 0;
  for (const r of rows) {
    const v = r[col.name];
    if (v === null || v === undefined || v === '') { nulls++; continue; }
    const k = typeof v === 'string' ? v : String(v);
    counts.set(k, (counts.get(k) || 0) + 1);
    if (col.type === 'number') nums.push(v);
    else if (col.type === 'date') {
      if (minDate === null || v < minDate) minDate = v;
      if (maxDate === null || v > maxDate) maxDate = v;
    } else if (col.type === 'boolean' && v === true) trues++;
  }
  const nonNull = total - nulls;
  const p = {
    name: col.name,
    type: col.type,
    count: nonNull,
    nulls,
    nullPct: total ? (nulls / total) * 100 : 0,
    unique: counts.size,
    uniquePct: nonNull ? (counts.size / nonNull) * 100 : 0,
    invalidCount: col.invalidCount || 0,
    mixed: !!col.mixed,
  };
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  p.topValues = top.map(([value, count]) => ({ value, count }));
  if (col.type === 'number' && nums.length) {
    const sorted = Float64Array.from(nums).sort();
    let sum = 0;
    for (const x of sorted) sum += x;
    const mean = sum / sorted.length;
    let sq = 0;
    for (const x of sorted) sq += (x - mean) ** 2;
    p.min = sorted[0];
    p.max = sorted[sorted.length - 1];
    p.sum = sum;
    p.mean = mean;
    p.median = median(sorted);
    p.std = Math.sqrt(sq / Math.max(1, sorted.length - 1));
    p.q1 = quantile(sorted, 0.25);
    p.q3 = quantile(sorted, 0.75);
    p.negatives = nums.filter((x) => x < 0).length;
    p.zeros = nums.filter((x) => x === 0).length;
    p.isInteger = nums.every((x) => Number.isInteger(x));
    // histogram (10 bins) for column profile sparkline
    const bins = new Array(10).fill(0);
    const span = p.max - p.min || 1;
    for (const x of nums) bins[Math.min(9, Math.floor(((x - p.min) / span) * 10))]++;
    p.histogram = bins;
  }
  if (col.type === 'date') {
    p.min = minDate;
    p.max = maxDate;
  }
  if (col.type === 'boolean') {
    p.trueCount = trues;
    p.falseCount = nonNull - trues;
  }
  return p;
}

export function profileDataset(rows, columns) {
  const colProfiles = columns.map((c) => profileColumn(rows, c));
  const duplicates = countDuplicates(rows, columns);
  const totalCells = rows.length * columns.length;
  const emptyCells = colProfiles.reduce((a, c) => a + c.nulls, 0);
  const emptyRows = rows.filter((r) => columns.every((c) => r[c.name] === null || r[c.name] === undefined || r[c.name] === '')).length;
  const byType = { number: 0, text: 0, date: 0, boolean: 0 };
  colProfiles.forEach((c) => { byType[c.type] = (byType[c.type] || 0) + 1; });

  const issues = [];
  if (!rows.length) issues.push({ level: 'error', text: 'The dataset has no data rows.' });
  if (duplicates) issues.push({ level: 'warning', text: `${duplicates} duplicate row(s) found. Use “Remove duplicates” in Data Preview to clean them.` });
  if (emptyRows) issues.push({ level: 'warning', text: `${emptyRows} completely empty row(s).` });
  for (const c of colProfiles) {
    if (c.nullPct >= 50) issues.push({ level: 'warning', column: c.name, text: `“${c.name}” is ${c.nullPct.toFixed(0)}% empty — consider excluding it.` });
    else if (c.nullPct >= 5) issues.push({ level: 'info', column: c.name, text: `“${c.name}” has ${c.nulls} empty value(s) (${c.nullPct.toFixed(1)}%).` });
    if (c.invalidCount) issues.push({ level: 'warning', column: c.name, text: `“${c.name}” has ${c.invalidCount} value(s) that could not be read as ${c.type} (treated as empty).` });
    if (c.mixed && c.type === 'text') issues.push({ level: 'info', column: c.name, text: `“${c.name}” mixes numbers and text.` });
    if (c.unique === 1 && rows.length > 1) issues.push({ level: 'info', column: c.name, text: `“${c.name}” has a single constant value — it adds no analytical value.` });
    if (c.type === 'number' && c.negatives && c.negatives / Math.max(1, c.count) < 0.05) issues.push({ level: 'info', column: c.name, text: `“${c.name}” has ${c.negatives} negative value(s) — check for data entry errors.` });
  }
  const qualityScore = Math.max(0, Math.round(100 - (totalCells ? (emptyCells / totalCells) * 60 : 0) - (rows.length ? (duplicates / rows.length) * 30 : 0) - colProfiles.reduce((a, c) => a + (c.invalidCount ? 2 : 0), 0)));
  return {
    rowCount: rows.length,
    columnCount: columns.length,
    columns: colProfiles,
    duplicates,
    emptyCells,
    emptyRows,
    byType,
    issues,
    qualityScore,
  };
}
