// Rule-based "AI" recommendation engine. 100% local: analyses column names, types, cardinality and
// relationships to produce insights, KPI suggestions and visualization recommendations.
import { analyzeColumns, rolesSummary } from './semantics';
import { aggregateValue, buildSeries, correlation, measureLabel } from '../utils/aggregate';
import { formatNumber } from '../utils/format';
import { quantile } from '../utils/profiler';
import { autoDateGrouping, daysBetween } from '../utils/dates';

const fmt = (v, m) => formatNumber(v, m?.rate ? 'number' : 'auto', m?.rate ? 1 : null);
const pct = (v) => `${(v * 100).toFixed(1)}%`;

function dimLabel(d) {
  return d.name.replace(/\s*(name|number|no\.?)$/i, '').trim() || d.name;
}

/** Human-friendly title for "dimension × measure" */
function pairTitle(dim, m) {
  const d = dimLabel(dim);
  const mm = m.name;
  if (dim.semantic === 'region' && ['sales', 'revenue', 'profit', 'amount'].includes(m.semantic)) return `Regional Performance (${mm})`;
  if (dim.semantic === 'customer' && /buyer/i.test(dim.name)) return `${d}-wise Order Performance (${mm})`;
  if (dim.semantic === 'customer') return `Customer Analysis — ${mm} by ${d}`;
  if (dim.semantic === 'product' && !m.rate) return `Product Performance (${mm})`;
  if (m.semantic === 'actual' || m.semantic === 'quantity') return `${d}-wise ${mm.replace(/^actual\s+/i, '')}`;
  return `${d}-wise ${mm}`;
}

function aggOf(m) { return m.defaultAgg || 'sum'; }

function explainAgg(m) {
  return aggOf(m) === 'avg' ? `average ${m.name}` : `total ${m.name}`;
}

let recSeq = 0;
function rec(o) {
  recSeq++;
  return {
    id: `rec_${recSeq}`,
    sort: 'none',
    topN: 0,
    groupBy: '',
    dateGrouping: 'auto',
    showLegend: true,
    showLabels: false,
    numberFormat: 'auto',
    ...o,
  };
}

/** Main entry point. */
export function analyzeDataset(dataset, profile) {
  recSeq = 0;
  const { rows, columns } = dataset;
  const meta = analyzeColumns(columns, profile);
  const roles = rolesSummary(meta);
  const { measures, dimensions, dates, ids } = roles;
  const primary = measures[0] || null;
  const date = dates[0] || null;
  const chartDims = dimensions.filter((d) => d.unique >= 2 && d.unique <= 60);
  const lowDims = chartDims.filter((d) => d.unique <= 8);
  const find = (sem) => measures.find((m) => m.semantic === sem);
  const findDim = (sem) => chartDims.find((d) => d.semantic === sem);
  const target = find('target');
  const actual = measures.find((m) => m !== target && ['actual', 'revenue', 'sales', 'quantity'].includes(m.semantic) && !/budget|target|plan/i.test(m.name));
  const rejection = measures.find((m) => m.semantic === 'rejection' && /reject/i.test(m.name)) || find('rejection');
  const recs = [];
  const used = new Set();
  const push = (r) => {
    const key = `${r.chartType}|${r.x}|${r.groupBy}|${r.measures.map((m) => `${m.field}:${m.agg}`).join(',')}`;
    if (used.has(key) || recs.some((x) => x.title === r.title)) return;
    used.add(key);
    recs.push(r);
  };

  // ------------------------------------------------------------ Trends over time
  if (date) {
    const minD = date.profile.min;
    const maxD = date.profile.max;
    const grouping = autoDateGrouping(minD, maxD);
    const span = daysBetween(minD, maxD);
    const periodWord = { day: 'Daily', week: 'Weekly', month: 'Monthly', quarter: 'Quarterly' }[grouping] || '';
    if (date.attribute) {
      push(rec({
        title: `${/join|hire/i.test(date.name) ? 'Hiring' : 'Records'} Trend by ${date.name}`, chartType: 'bar', x: date.name,
        measures: [{ field: '', agg: 'count' }], sort: 'label', dateGrouping: grouping === 'day' ? 'week' : grouping, category: 'Trend',
        explanation: `Counts records per ${grouping} of “${date.name}”.`, why: 'Shows how the population is distributed over time (e.g. hiring waves or restock activity).', score: 64,
      }));
    }
    (date.attribute ? [] : measures.slice(0, 3)).forEach((m, i) => {
      const prodLike = ['actual', 'quantity'].includes(m.semantic) && /prod|output/i.test(m.name);
      push(rec({
        title: prodLike ? `${periodWord} Production Trend` : `${periodWord} ${m.name} Trend`,
        chartType: m.rate ? 'line' : i === 0 ? 'area' : 'line',
        x: date.name,
        measures: [{ field: m.name, agg: aggOf(m) }],
        sort: 'label',
        dateGrouping: grouping,
        category: 'Trend',
        explanation: `Shows how ${explainAgg(m)} changes ${periodWord.toLowerCase() || 'over time'} across ${span} days of “${date.name}”.`,
        why: 'Line/area charts reveal growth, seasonality, peaks and sudden drops that tables hide.',
        score: 95 - i * 6 + (m === primary ? 3 : 0),
      }));
    });
    if (!measures.length) {
      push(rec({ title: `Records over time (${date.name})`, chartType: 'line', x: date.name, measures: [{ field: '', agg: 'count' }], sort: 'label', dateGrouping: grouping, category: 'Trend', explanation: `Counts how many records occur in each ${grouping}.`, why: 'Shows activity volume over time.', score: 80 }));
    }
  }

  // ------------------------------------------------------------ Target vs actual
  if (target && actual) {
    const by = (date && !date.attribute ? date : null) || findDim('line') || findDim('factory') || chartDims[0];
    if (by) {
      push(rec({
        title: `Target vs Actual ${/prod/i.test(actual.name) ? 'Production' : actual.name}`,
        chartType: by.role === 'date' ? 'mixed' : 'bar',
        x: by.name,
        measures: [{ field: actual.name, agg: 'sum' }, { field: target.name, agg: 'sum' }],
        sort: by.role === 'date' ? 'label' : 'desc',
        dateGrouping: by.role === 'date' ? autoDateGrouping(by.profile.min, by.profile.max) : 'auto',
        topN: by.role === 'date' ? 0 : 15,
        category: 'Comparison',
        explanation: `Compares ${actual.name} against ${target.name} by ${by.name}, highlighting where plans were missed or exceeded.`,
        why: 'Plan-vs-actual is the fastest way to see performance gaps and accountability.',
        score: 97,
      }));
    }
    const lineDim = findDim('line') || findDim('factory');
    if (lineDim && by !== lineDim) {
      push(rec({
        title: `Target vs Actual by ${dimLabel(lineDim)}`,
        chartType: 'bar', x: lineDim.name,
        measures: [{ field: actual.name, agg: 'sum' }, { field: target.name, agg: 'sum' }],
        sort: 'label', category: 'Comparison',
        explanation: `Side-by-side bars of ${actual.name} and ${target.name} for every ${dimLabel(lineDim)}.`,
        why: 'Identifies which units are under-performing against plan.',
        score: 90,
      }));
    }
  }

  // ------------------------------------------------------------ Dimension × measure comparisons
  const dimOrder = [...chartDims].sort((a, b) => b.dimPriority - a.dimPriority).slice(0, 6);
  dimOrder.forEach((d, di) => {
    if (!primary) return;
    const many = d.unique > 10;
    push(rec({
      title: pairTitle(d, primary),
      chartType: many ? 'hbar' : 'bar',
      x: d.name,
      measures: [{ field: primary.name, agg: aggOf(primary) }],
      sort: 'desc',
      topN: many ? 10 : 0,
      category: 'Comparison',
      explanation: `Ranks each ${dimLabel(d)} by ${explainAgg(primary)}${many ? ' (top 10 shown)' : ''}.`,
      why: `Quickly shows which ${dimLabel(d).toLowerCase()} values drive the business and which lag behind.`,
      score: 88 - di * 3,
    }));
  });

  // Rate measures (efficiency, DHU, margin %) by the most relevant dimension
  measures.filter((m) => m.rate && m !== primary).slice(0, 4).forEach((m, i) => {
    const d = (m.semantic === 'efficiency' || m.semantic === 'dhu' ? findDim('factory') || findDim('line') : null) || dimOrder[0];
    if (!d) return;
    const isDhu = m.semantic === 'dhu';
    push(rec({
      title: isDhu ? `DHU Analysis by ${dimLabel(d)}` : pairTitle(d, m),
      chartType: 'bar', x: d.name,
      measures: [{ field: m.name, agg: 'avg' }],
      sort: isDhu ? 'asc' : 'desc', topN: d.unique > 12 ? 12 : 0,
      category: 'Comparison',
      explanation: `Average ${m.name} per ${dimLabel(d)}. ${isDhu ? 'Lower DHU means better quality.' : ''}`.trim(),
      why: 'Averages are the right aggregation for rates and percentages — summing them would be misleading.',
      score: 84 - i * 3 + (['efficiency', 'dhu'].includes(m.semantic) ? 6 : 0),
    }));
    // second view: rate by line if exists
    const line = findDim('line');
    if (line && line !== d && ['efficiency', 'dhu'].includes(m.semantic)) {
      push(rec({
        title: `Line-wise ${m.name}`, chartType: 'bar', x: line.name,
        measures: [{ field: m.name, agg: 'avg' }], sort: 'label', category: 'Comparison',
        explanation: `Average ${m.name} for every production line.`, why: 'Pinpoints the lines that need supervision, training or balancing.', score: 80 - i,
      }));
    }
  });

  // Production by line, garments-specific naming
  const line = findDim('line');
  if (line && actual) {
    push(rec({
      title: `Line-wise ${/prod/i.test(actual.name) ? 'Production' : actual.name}`, chartType: 'bar', x: line.name,
      measures: [{ field: actual.name, agg: 'sum' }], sort: 'label', category: 'Comparison',
      explanation: `Total ${actual.name} produced by each line.`, why: 'Compares line output to balance workload and detect bottlenecks.', score: 89,
    }));
  }

  // Rejection analysis
  if (rejection) {
    const d = findDim('factory') || findDim('product') || dimOrder[0];
    if (d) {
      push(rec({
        title: `Rejection Analysis by ${dimLabel(d)}`, chartType: 'bar', x: d.name,
        measures: [{ field: rejection.name, agg: 'sum' }], sort: 'desc', topN: d.unique > 10 ? 10 : 0, category: 'Quality',
        explanation: `Total ${rejection.name} per ${dimLabel(d)}.`, why: 'Concentrated rejections point to process, operator or material problems that cost money.', score: 86,
      }));
    }
    const sty = findDim('product');
    if (sty && sty !== d) {
      push(rec({
        title: `Rejection by ${dimLabel(sty)}`, chartType: 'hbar', x: sty.name, measures: [{ field: rejection.name, agg: 'sum' }], sort: 'desc', topN: 10, category: 'Quality',
        explanation: `Which ${dimLabel(sty).toLowerCase()}s generate the most ${rejection.name}.`, why: 'Complex styles often need extra quality checkpoints.', score: 78,
      }));
    }
  }

  // Department / status / category distributions (COUNT)
  lowDims.slice(0, 4).forEach((d, i) => {
    const isStatus = d.semantic === 'status';
    const isShip = /ship|delivery|production status/i.test(d.name);
    push(rec({
      title: isShip ? 'Shipment / Production Status' : `${dimLabel(d)} Distribution`,
      chartType: 'doughnut', x: d.name, measures: [{ field: '', agg: 'count' }], sort: 'desc', category: 'Distribution', showLabels: true,
      explanation: `Share of records in each ${dimLabel(d)} (${d.unique} groups).`,
      why: isStatus ? 'Status mix shows workflow health at a glance.' : 'A part-to-whole chart works well when there are only a few groups.',
      score: 76 - i * 3 + (isStatus ? 6 : 0),
    }));
  });

  // Department-wise headcount / manpower
  const dept = findDim('department');
  const manpower = find('manpower');
  if (dept && manpower) {
    push(rec({
      title: 'Department-wise Manpower', chartType: 'bar', x: dept.name, measures: [{ field: manpower.name, agg: 'avg' }], sort: 'desc', category: 'Distribution',
      explanation: `Average ${manpower.name} per ${dept.name} entry.`, why: 'Shows how labour is allocated across departments.', score: 80,
    }));
  } else if (dept) {
    push(rec({
      title: 'Department Distribution', chartType: 'bar', x: dept.name, measures: [{ field: '', agg: 'count' }], sort: 'desc', category: 'Distribution',
      explanation: `Number of records (e.g. employees) in each ${dept.name}.`, why: 'Reveals organisational structure and staffing balance.', score: 82,
    }));
  }

  // Composition: two dimensions stacked
  if (primary && dimOrder.length >= 2) {
    const a = dimOrder.find((d) => d.unique <= 15) || dimOrder[0];
    const b = dimOrder.find((d) => d !== a && d.unique <= 8);
    if (a && b) {
      push(rec({
        title: `${primary.name} by ${dimLabel(a)} and ${dimLabel(b)}`, chartType: 'stacked', x: a.name, groupBy: b.name,
        measures: [{ field: primary.name, agg: aggOf(primary) }], sort: 'desc', category: 'Composition',
        explanation: `Each ${dimLabel(a)} bar is split by ${dimLabel(b)}.`, why: 'Stacked bars show both the total and its composition in one view.', score: 74,
      }));
      push(rec({
        title: `Heatmap: ${dimLabel(a)} × ${dimLabel(b)}`, chartType: 'heatmap', x: a.name, groupBy: b.name,
        measures: [{ field: (measures.find((m) => m.rate) || primary).name, agg: aggOf(measures.find((m) => m.rate) || primary) }], category: 'Composition', topN: 20,
        explanation: `Colour intensity shows ${explainAgg(measures.find((m) => m.rate) || primary)} for every combination.`, why: 'Heatmaps expose hot-spots and patterns across two dimensions.', score: 66,
      }));
    }
  }

  // Relationship: strongest correlation
  if (measures.length >= 2 && rows.length >= 10) {
    let best = null;
    for (let i = 0; i < Math.min(measures.length, 8); i++) {
      for (let j = i + 1; j < Math.min(measures.length, 8); j++) {
        const r = correlation(rows, measures[i].name, measures[j].name);
        if (r === null || Math.abs(r) > 0.995) continue;
        if (!best || Math.abs(r) > Math.abs(best.r)) best = { a: measures[i], b: measures[j], r };
      }
    }
    if (best && Math.abs(best.r) >= 0.3) {
      push(rec({
        title: `${best.b.name} vs ${best.a.name}`, chartType: 'scatter', x: best.a.name, measures: [{ field: best.b.name, agg: 'sum' }],
        groupBy: lowDims[0]?.name || '', category: 'Relationship', correlation: best.r,
        explanation: `${Math.abs(best.r) >= 0.7 ? 'Strong' : 'Moderate'} ${best.r > 0 ? 'positive' : 'negative'} correlation (r = ${best.r.toFixed(2)}) between ${best.a.name} and ${best.b.name}.`,
        why: 'Scatter plots reveal relationships, clusters and outliers between two numbers.', score: 70,
      }));
    }
  }

  // Bubble for top dimension with 3 measures
  if (measures.length >= 3 && dimOrder[0] && dimOrder[0].unique <= 25) {
    push(rec({
      title: `${dimLabel(dimOrder[0])} Portfolio Bubble`, chartType: 'bubble', x: dimOrder[0].name,
      measures: measures.slice(0, 3).map((m) => ({ field: m.name, agg: aggOf(m) })), category: 'Relationship',
      explanation: `Each bubble is a ${dimLabel(dimOrder[0])}: X = ${measures[0].name}, Y = ${measures[1].name}, size = ${measures[2].name}.`,
      why: 'Compares three metrics at once to spot stars and laggards.', score: 58,
    }));
  }

  // Top 10 records table
  if (primary) {
    push(rec({
      title: `Top 10 Records by ${primary.name}`, chartType: 'table', x: '', measures: [{ field: primary.name, agg: 'sum' }], sort: 'desc', topN: 10,
      columns: [...(ids[0] ? [ids[0].name] : []), ...dimOrder.slice(0, 3).map((d) => d.name), ...(date ? [date.name] : []), ...measures.slice(0, 3).map((m) => m.name)],
      category: 'Ranking', explanation: `The 10 individual records with the highest ${primary.name}.`, why: 'Tables give exact values for the most important records.', score: 60,
    }));
  }

  // Month-over-month mixed chart (measure bar + rate line) when both exist
  if (date && !date.attribute && primary && measures.length >= 2) {
    const second = measures.find((m) => m !== primary && !m.rate) || measures[1];
    push(rec({
      title: `${primary.name} & ${second.name} Over Time`, chartType: 'mixed', x: date.name,
      measures: [{ field: primary.name, agg: aggOf(primary) }, { field: second.name, agg: aggOf(second) }], sort: 'label',
      dateGrouping: autoDateGrouping(date.profile.min, date.profile.max), category: 'Trend',
      explanation: `Bars show ${primary.name}; the line shows ${second.name} on the same axis.`, why: 'Combines two related metrics to compare their movement.', score: 62,
    }));
  }

  recs.sort((a, b) => b.score - a.score);

  return {
    meta,
    roles,
    recommendations: recs,
    kpis: suggestKpis(dataset, meta, roles, { target, actual, rejection }),
    insights: generateInsights(dataset, profile, roles, { target, actual, rejection, primary, date }),
    topBottom: primary ? topBottom(rows, primary.name) : null,
    anomalies: detectAnomalies(rows, roles, date && !date.attribute ? date : null),
  };
}

// ---------------------------------------------------------------- KPIs
function kpiTitle(m) {
  const agg = aggOf(m);
  if (agg === 'avg') return `Average ${m.name}`;
  if (/^total/i.test(m.name)) return m.name;
  return `Total ${m.name}`;
}

export function suggestKpis(dataset, meta, roles, special = {}) {
  const { rows } = dataset;
  const { measures, dimensions, ids } = roles;
  const out = [];
  measures.slice(0, 6).forEach((m) => {
    out.push({ title: kpiTitle(m), field: m.name, agg: aggOf(m), numberFormat: m.rate ? 'number' : 'compact', value: aggregateValue(rows, m.name, aggOf(m)), semantic: m.semantic });
    if (m.money && aggOf(m) === 'sum' && out.length < 10) {
      out.push({ title: `Average ${m.name}`, field: m.name, agg: 'avg', numberFormat: 'number', value: aggregateValue(rows, m.name, 'avg'), semantic: m.semantic });
    }
  });
  const orderDim = [...dimensions, ...ids].find((d) => /order|invoice|po\b/i.test(d.name));
  if (orderDim) out.push({ title: 'Total Orders', field: orderDim.name, agg: 'distinct', numberFormat: 'number', value: aggregateValue(rows, orderDim.name, 'distinct') });
  const custDim = dimensions.find((d) => d.semantic === 'customer');
  if (custDim) out.push({ title: `Total ${/buyer/i.test(custDim.name) ? 'Buyers' : 'Customers'}`, field: custDim.name, agg: 'distinct', numberFormat: 'number', value: aggregateValue(rows, custDim.name, 'distinct') });
  const empId = ids.find((d) => /emp|staff/i.test(d.name));
  if (empId) out.push({ title: 'Total Employees', field: empId.name, agg: 'distinct', numberFormat: 'number', value: aggregateValue(rows, empId.name, 'distinct') });
  if (!empId && !orderDim) out.push({ title: 'Total Records', field: '', agg: 'count', numberFormat: 'number', value: rows.length });
  if (special.target && special.actual) {
    const a = aggregateValue(rows, special.actual.name, 'sum');
    const t = aggregateValue(rows, special.target.name, 'sum');
    out.unshift({ title: 'Target Achievement %', field: special.actual.name, agg: 'sum', ratioOf: special.target.name, numberFormat: 'percent', value: t ? (a / t) * 100 : null });
  }
  if (special.rejection && special.actual && special.rejection !== special.actual) {
    const a = aggregateValue(rows, special.actual.name, 'sum');
    const rj = aggregateValue(rows, special.rejection.name, 'sum');
    out.push({ title: 'Rejection Rate %', field: special.rejection.name, agg: 'sum', ratioOf: special.actual.name, numberFormat: 'percent', value: a ? (rj / a) * 100 : null });
  }
  const profit = measures.find((m) => m.semantic === 'profit');
  const revenue = measures.find((m) => m.semantic === 'sales' || m.semantic === 'revenue');
  if (profit && revenue) {
    const p = aggregateValue(rows, profit.name, 'sum');
    const r = aggregateValue(rows, revenue.name, 'sum');
    out.push({ title: 'Profit Margin %', field: profit.name, agg: 'sum', ratioOf: revenue.name, numberFormat: 'percent', value: r ? (p / r) * 100 : null });
  }
  return out.slice(0, 12);
}

// ---------------------------------------------------------------- Insights
function shareInsight(rows, dim, m) {
  const s = buildSeries(rows, { x: dim.name, measures: [{ field: m.name, agg: aggOf(m) }], sort: 'desc' }, [{ name: dim.name, type: dim.type }, { name: m.name, type: 'number' }]);
  const vals = s.series[0]?.data || [];
  if (vals.length < 2) return null;
  const labels = s.labels;
  if (aggOf(m) === 'avg') {
    const top = labels[0];
    const bottom = labels[labels.length - 1];
    const gap = vals[0] - vals[vals.length - 1];
    const lowerBetter = ['dhu', 'rejection'].includes(m.semantic) || /reject|defect|dhu|absent|cost|lead time/i.test(m.name);
    return {
      type: 'comparison', icon: 'BarChart3',
      title: lowerBetter ? `${top} has the highest ${m.name}` : `${top} leads on ${m.name}`,
      text: `${top} has the highest average ${m.name} (${fmt(vals[0], m)}), while ${bottom} has the lowest (${fmt(vals[vals.length - 1], m)}) — a gap of ${fmt(gap, m)}.${lowerBetter ? ` Lower is better: ${bottom} performs best.` : ''}`,
      tone: lowerBetter ? 'warning' : 'positive',
    };
  }
  const total = vals.reduce((a, b) => a + (b || 0), 0);
  if (!total) return null;
  const share = vals[0] / total;
  const n20 = Math.max(1, Math.round(vals.length * 0.2));
  const top20 = vals.slice(0, n20).reduce((a, b) => a + (b || 0), 0) / total;
  return {
    type: 'comparison', icon: 'Crown',
    title: `${labels[0]} is the top ${dimLabel(dim)}`,
    text: `${labels[0]} contributes ${pct(share)} of total ${m.name} (${fmt(vals[0], m)}). ${vals.length >= 5 ? `The top ${n20} of ${vals.length} ${dimLabel(dim).toLowerCase()} values generate ${pct(top20)} of the total.` : `Lowest: ${labels[labels.length - 1]} (${fmt(vals[vals.length - 1], m)}).`}`,
    tone: 'positive',
  };
}

function trendInsight(rows, date, m) {
  const grouping = autoDateGrouping(date.profile.min, date.profile.max);
  const s = buildSeries(rows, { x: date.name, measures: [{ field: m.name, agg: aggOf(m) }], sort: 'label', dateGrouping: grouping }, [{ name: date.name, type: 'date' }, { name: m.name, type: 'number' }]);
  let vals = s.series[0]?.data || [];
  let labels = s.labels;
  // ignore blank bucket
  const blank = s.keys.indexOf('(blank)');
  if (blank >= 0) { vals = vals.filter((_, i) => i !== blank); labels = labels.filter((_, i) => i !== blank); }
  if (vals.length < 3) return [];
  const out = [];
  const half = Math.floor(vals.length / 2);
  const avg = (a) => a.reduce((x, y) => x + (y || 0), 0) / Math.max(1, a.length);
  const first = avg(vals.slice(0, half));
  const second = avg(vals.slice(vals.length - half));
  if (first) {
    const ch = (second - first) / Math.abs(first);
    out.push({
      type: 'trend', icon: ch >= 0 ? 'TrendingUp' : 'TrendingDown',
      title: `${m.name} is ${Math.abs(ch) < 0.02 ? 'stable' : ch > 0 ? 'trending up' : 'trending down'}`,
      text: `Average ${grouping} ${m.name} in the second half of the period is ${fmt(second, m)} vs ${fmt(first, m)} in the first half (${ch >= 0 ? '+' : ''}${pct(ch)}).`,
      tone: Math.abs(ch) < 0.02 ? 'neutral' : (ch > 0) !== (m.semantic === 'dhu' || m.semantic === 'rejection') ? 'positive' : 'negative',
    });
  }
  let maxI = 0; let minI = 0;
  vals.forEach((v, i) => { if (v > vals[maxI]) maxI = i; if (v < vals[minI]) minI = i; });
  out.push({
    type: 'trend', icon: 'CalendarRange',
    title: `Best and worst ${grouping}`,
    text: `Peak ${m.name}: ${labels[maxI]} (${fmt(vals[maxI], m)}). Lowest: ${labels[minI]} (${fmt(vals[minI], m)}).`,
    tone: 'neutral',
  });
  const last = vals[vals.length - 1];
  const prev = vals[vals.length - 2];
  if (prev) {
    const ch = (last - prev) / Math.abs(prev);
    out.push({ type: 'trend', icon: 'Activity', title: `Latest ${grouping}: ${labels[labels.length - 1]}`, text: `${m.name} was ${fmt(last, m)}, ${ch >= 0 ? 'up' : 'down'} ${pct(Math.abs(ch))} vs ${labels[labels.length - 2]}. (The last period may be incomplete.)`, tone: ch >= 0 ? 'positive' : 'negative' });
  }
  return out;
}

export function generateInsights(dataset, profile, roles, ctx) {
  const { rows } = dataset;
  const { measures, dimensions, dates } = roles;
  const out = [];
  const date = ctx.date;
  out.push({
    type: 'overview', icon: 'Database', tone: 'neutral',
    title: 'Dataset overview',
    text: `${rows.length.toLocaleString()} rows × ${dataset.columns.length} columns: ${measures.length} measure(s), ${dimensions.length} dimension(s), ${dates.length} date field(s).${date ? ` Data covers ${date.profile.min} to ${date.profile.max} (${daysBetween(date.profile.min, date.profile.max) + 1} days).` : ''} Data quality score: ${profile.qualityScore}/100.`,
  });
  if (ctx.primary) {
    const m = ctx.primary;
    out.push({ type: 'kpi', icon: 'Sigma', tone: 'neutral', title: `${aggOf(m) === 'avg' ? 'Average' : 'Total'} ${m.name}`, text: `${aggOf(m) === 'avg' ? 'Average' : 'Total'} ${m.name} is ${fmt(aggregateValue(rows, m.name, aggOf(m)), m)} across all records (mean per record ${fmt(m.profile.mean, m)}, median ${fmt(m.profile.median, m)}).` });
  }
  if (ctx.target && ctx.actual) {
    const a = aggregateValue(rows, ctx.actual.name, 'sum');
    const t = aggregateValue(rows, ctx.target.name, 'sum');
    if (t) {
      const ach = a / t;
      out.push({ type: 'kpi', icon: 'Target', tone: ach >= 0.95 ? 'positive' : ach >= 0.85 ? 'warning' : 'negative', title: `Target achievement ${pct(ach)}`, text: `${ctx.actual.name} of ${fmt(a)} vs ${ctx.target.name} of ${fmt(t)} — ${ach >= 1 ? 'target exceeded' : `short by ${fmt(t - a)}`}.` });
      const unit = dimensions.find((d) => ['line', 'factory'].includes(d.semantic) && d.unique <= 60);
      if (unit) {
        const cols = [{ name: unit.name, type: unit.type }, { name: ctx.actual.name, type: 'number' }, { name: ctx.target.name, type: 'number' }];
        const s = buildSeries(rows, { x: unit.name, measures: [{ field: ctx.actual.name, agg: 'sum' }, { field: ctx.target.name, agg: 'sum' }], sort: 'label' }, cols);
        const ach2 = s.labels.map((l, i) => ({ l, v: s.series[1].data[i] ? s.series[0].data[i] / s.series[1].data[i] : 0 })).sort((x, y) => y.v - x.v);
        if (ach2.length >= 2) out.push({ type: 'comparison', icon: 'Factory', tone: 'neutral', title: `${dimLabel(unit)} achievement range`, text: `Best: ${ach2[0].l} (${pct(ach2[0].v)} of target). Weakest: ${ach2[ach2.length - 1].l} (${pct(ach2[ach2.length - 1].v)}).` });
      }
    }
  }
  if (ctx.rejection && ctx.actual && ctx.rejection !== ctx.actual) {
    const rj = aggregateValue(rows, ctx.rejection.name, 'sum');
    const a = aggregateValue(rows, ctx.actual.name, 'sum');
    if (a) out.push({ type: 'quality', icon: 'ShieldAlert', tone: rj / a > 0.02 ? 'warning' : 'positive', title: `Rejection rate ${pct(rj / a)}`, text: `${fmt(rj)} ${ctx.rejection.name} against ${fmt(a)} ${ctx.actual.name}.` });
  }
  if (date && !date.attribute) measures.slice(0, 2).forEach((m) => out.push(...trendInsight(rows, date, m)));
  const chartDims = dimensions.filter((d) => d.unique >= 2 && d.unique <= 60).sort((a, b) => b.dimPriority - a.dimPriority);
  if (ctx.primary) chartDims.slice(0, 3).forEach((d) => { const ins = shareInsight(rows, d, ctx.primary); if (ins) out.push(ins); });
  measures.filter((m) => m.rate && m !== ctx.primary).slice(0, 2).forEach((m) => {
    const d = chartDims[0];
    if (d) { const ins = shareInsight(rows, d, m); if (ins) out.push(ins); }
  });
  // correlation insight
  for (let i = 0; i < Math.min(measures.length, 6); i++) {
    for (let j = i + 1; j < Math.min(measures.length, 6); j++) {
      const r = correlation(rows, measures[i].name, measures[j].name);
      if (r !== null && Math.abs(r) >= 0.6 && Math.abs(r) < 0.995) {
        out.push({ type: 'relationship', icon: 'GitCompare', tone: 'neutral', title: `${measures[i].name} ↔ ${measures[j].name}`, text: `${Math.abs(r) >= 0.8 ? 'Strong' : 'Clear'} ${r > 0 ? 'positive' : 'negative'} relationship (r = ${r.toFixed(2)}): when ${measures[i].name} rises, ${measures[j].name} tends to ${r > 0 ? 'rise' : 'fall'}.` });
        i = 99; break;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- Top / bottom & anomalies
export function topBottom(rows, field, n = 10) {
  const valid = rows.filter((r) => typeof r[field] === 'number');
  const sorted = [...valid].sort((a, b) => b[field] - a[field]);
  return { field, top: sorted.slice(0, n), bottom: sorted.slice(-n).reverse() };
}

export function detectAnomalies(rows, roles, date) {
  const out = [];
  roles.measures.slice(0, 6).forEach((m) => {
    const vals = rows.map((r) => r[m.name]).filter((v) => typeof v === 'number').sort((a, b) => a - b);
    if (vals.length < 20) return;
    const q1 = quantile(vals, 0.25);
    const q3 = quantile(vals, 0.75);
    const iqr = q3 - q1;
    if (!iqr) return;
    const lo = q1 - 3 * iqr;
    const hi = q3 + 3 * iqr;
    const outliers = rows.filter((r) => typeof r[m.name] === 'number' && (r[m.name] < lo || r[m.name] > hi));
    if (outliers.length) {
      out.push({
        measure: m.name, count: outliers.length, low: lo, high: hi,
        text: `${outliers.length} unusual value(s) in “${m.name}” outside the expected range ${formatNumber(lo)} – ${formatNumber(hi)} (3×IQR rule).`,
        examples: outliers.slice(0, 5),
      });
    }
    // sudden drops in time series
    if (date) {
      const grouping = autoDateGrouping(date.profile.min, date.profile.max);
      const s = buildSeries(rows, { x: date.name, measures: [{ field: m.name, agg: aggOf(m) }], sort: 'label', dateGrouping: grouping }, [{ name: date.name, type: 'date' }, { name: m.name, type: 'number' }]);
      const v = (s.series[0]?.data || []).map((x) => x || 0);
      if (v.length >= 8) {
        const mean = v.reduce((a, b) => a + b, 0) / v.length;
        const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
        if (sd) {
          v.forEach((x, i) => {
            const z = (x - mean) / sd;
            if (Math.abs(z) >= 2.5 && i !== v.length - 1) {
              out.push({ measure: m.name, count: 1, text: `${s.labels[i]}: ${m.name} was ${z < 0 ? 'unusually low' : 'unusually high'} (${formatNumber(x)}, ${Math.abs(z).toFixed(1)} standard deviations from the ${grouping} average).` });
            }
          });
        }
      }
    }
  });
  return out.slice(0, 12);
}

export { measureLabel };
