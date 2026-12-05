// Chart type catalogue used by the Visualization Studio and Dashboard builder.
export const CHART_TYPES = [
  { id: 'bar', label: 'Bar', icon: 'BarChart3', needs: 'category', multiMeasure: true, group: true },
  { id: 'hbar', label: 'Horizontal Bar', icon: 'BarChartHorizontal', needs: 'category', multiMeasure: true, group: true },
  { id: 'stacked', label: 'Stacked Bar', icon: 'BarChartBig', needs: 'category', multiMeasure: true, group: true },
  { id: 'line', label: 'Line', icon: 'LineChart', needs: 'category', multiMeasure: true, group: true },
  { id: 'area', label: 'Area', icon: 'AreaChart', needs: 'category', multiMeasure: true, group: true },
  { id: 'pie', label: 'Pie', icon: 'PieChart', needs: 'category', multiMeasure: false },
  { id: 'doughnut', label: 'Doughnut', icon: 'Donut', needs: 'category', multiMeasure: false },
  { id: 'scatter', label: 'Scatter', icon: 'ScatterChart', needs: 'numeric', multiMeasure: false, group: true },
  { id: 'bubble', label: 'Bubble', icon: 'CircleDot', needs: 'category3', multiMeasure: true },
  { id: 'radar', label: 'Radar', icon: 'Radar', needs: 'category', multiMeasure: true, group: true },
  { id: 'polarArea', label: 'Polar Area', icon: 'Target', needs: 'category', multiMeasure: false },
  { id: 'mixed', label: 'Mixed (Bar + Line)', icon: 'ChartColumnBig', needs: 'category', multiMeasure: true },
  { id: 'kpi', label: 'KPI Card', icon: 'Gauge', needs: 'measure', multiMeasure: false },
  { id: 'table', label: 'Data Table', icon: 'Table', needs: 'none', multiMeasure: true, group: false },
  { id: 'heatmap', label: 'Heatmap', icon: 'Grid3x3', needs: 'matrix', multiMeasure: false, group: true },
];

export const chartTypeInfo = (id) => CHART_TYPES.find((c) => c.id === id) || CHART_TYPES[0];

export const NUMBER_FORMATS = [
  { id: 'auto', label: 'Auto' },
  { id: 'number', label: 'Number (1,234.5)' },
  { id: 'compact', label: 'Compact (1.2K)' },
  { id: 'currency', label: 'Currency' },
  { id: 'percent', label: 'Percent' },
];

export const DATE_GROUPINGS = [
  { id: 'auto', label: 'Auto' },
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'quarter', label: 'Quarter' },
  { id: 'year', label: 'Year' },
  { id: 'monthName', label: 'Month of year' },
  { id: 'weekday', label: 'Day of week' },
];

export const SORTS = [
  { id: 'none', label: 'Default' },
  { id: 'desc', label: 'Value: high → low' },
  { id: 'asc', label: 'Value: low → high' },
  { id: 'label', label: 'Label A → Z / chronological' },
];

export function defaultWidget(overrides = {}) {
  return {
    type: 'bar',
    title: 'New chart',
    x: '',
    measures: [{ field: '', agg: 'sum' }],
    groupBy: '',
    sort: 'none',
    topN: 0,
    dateGrouping: 'auto',
    palette: 'smartbi',
    color: '',
    showLegend: true,
    showLabels: false,
    numberFormat: 'auto',
    decimals: '',
    columns: [],
    ratioOf: '',
    ...overrides,
  };
}
