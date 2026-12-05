// Converts recommendations/KPI suggestions into dashboard widgets and an initial grid layout.
import { defaultWidget } from '../charts/chartTypes';
import { uid } from '../utils/format';

export function recToWidget(rec) {
  return defaultWidget({
    id: uid('w'),
    type: rec.chartType,
    title: rec.title,
    x: rec.x || '',
    measures: rec.measures,
    groupBy: rec.groupBy || '',
    sort: rec.sort || 'none',
    topN: rec.topN || 0,
    dateGrouping: rec.dateGrouping || 'auto',
    showLabels: !!rec.showLabels,
    columns: rec.columns || [],
  });
}

export function kpiToWidget(k) {
  return defaultWidget({
    id: uid('w'),
    type: 'kpi',
    title: k.title,
    measures: [{ field: k.field, agg: k.agg }],
    ratioOf: k.ratioOf || '',
    numberFormat: k.numberFormat === 'percent' ? 'number' : k.numberFormat || 'auto',
  });
}

export const DEFAULT_SIZE = {
  kpi: { w: 3, h: 2 },
  table: { w: 12, h: 6 },
  heatmap: { w: 12, h: 6 },
  pie: { w: 4, h: 5 },
  doughnut: { w: 4, h: 5 },
  polarArea: { w: 4, h: 5 },
  radar: { w: 4, h: 5 },
  default: { w: 6, h: 5 },
};

export const sizeFor = (type) => DEFAULT_SIZE[type] || DEFAULT_SIZE.default;

/** Place a new widget at the bottom of a 12-column layout, filling rows left-to-right. */
export function placeWidget(layout, widget) {
  const { w, h } = sizeFor(widget.type);
  const maxY = layout.reduce((m, l) => Math.max(m, l.y + l.h), 0);
  // try to fit in the last row
  const lastRowItems = layout.filter((l) => l.y + l.h === maxY);
  const lastRowY = lastRowItems.length ? Math.min(...lastRowItems.map((l) => l.y)) : 0;
  const usedX = layout.filter((l) => l.y >= lastRowY).reduce((m, l) => Math.max(m, l.x + l.w), 0);
  const sameHeight = lastRowItems.every((l) => l.h === h);
  if (layout.length && sameHeight && usedX + w <= 12) return { i: widget.id, x: usedX, y: lastRowY, w, h, minW: 2, minH: 2 };
  return { i: widget.id, x: 0, y: maxY, w, h, minW: 2, minH: 2 };
}

export function buildAutoDashboard(analysis, { maxKpis = 4, maxCharts = 6 } = {}) {
  const widgets = [];
  const layout = [];
  analysis.kpis.slice(0, maxKpis).forEach((k) => {
    const w = kpiToWidget(k);
    widgets.push(w);
    layout.push(placeWidget(layout, w));
  });
  const charts = analysis.recommendations.filter((r) => r.chartType !== 'table' && r.chartType !== 'heatmap').slice(0, maxCharts);
  charts.forEach((r) => {
    const w = recToWidget(r);
    if (['pie', 'doughnut', 'polarArea', 'radar'].includes(w.type)) w.type = 'doughnut';
    widgets.push(w);
    const l = placeWidget(layout, { ...w, type: 'bar' });
    layout.push(l);
  });
  const table = analysis.recommendations.find((r) => r.chartType === 'table');
  if (table) {
    const w = recToWidget(table);
    widgets.push(w);
    layout.push(placeWidget(layout, w));
  }
  return { widgets, layout };
}
