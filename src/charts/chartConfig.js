// Builds Chart.js configuration objects from a widget config + dataset rows.
import { buildSeries, buildPoints, aggLabel } from '../utils/aggregate';
import { formatNumber } from '../utils/format';
import { getPalette, hexToRgba } from './palettes';

export const themeColors = (dark) => ({
  text: dark ? '#efefef' : '#191919',
  muted: dark ? '#9c9c9c' : '#666666',
  grid: dark ? 'rgba(255,255,255,0.08)' : 'rgba(17,22,30,0.07)',
  surface: dark ? '#171d27' : '#ffffff',
});

/** Inline plugin that draws value labels (selectively) when "Labels" is enabled. */
export const valueLabelPlugin = {
  id: 'smartLabels',
  afterDatasetsDraw(chart, _args, opts) {
    if (!opts || !opts.enabled) return;
    const { ctx } = chart;
    const type = chart.config.type;
    ctx.save();
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    chart.data.datasets.forEach((ds, di) => {
      const meta = chart.getDatasetMeta(di);
      if (meta.hidden) return;
      const total = (type === 'pie' || type === 'doughnut' || type === 'polarArea') ? ds.data.reduce((a, b) => a + (b || 0), 0) : 0;
      const n = meta.data.length;
      const every = n > 24 ? Math.ceil(n / 12) : 1; // selective labels on dense series
      meta.data.forEach((el, i) => {
        const v = ds.data[i];
        if (v === null || v === undefined || typeof v === 'object') return;
        if (every > 1 && i % every !== 0 && i !== n - 1) return;
        let { x, y } = el.tooltipPosition ? el.tooltipPosition() : el;
        let label = opts.format(v);
        if (total) {
          const share = v / total;
          if (share < 0.04) return;
          label = `${(share * 100).toFixed(0)}%`;
          ctx.fillStyle = '#ffffff';
        } else {
          ctx.fillStyle = opts.color;
          if (chart.options.indexAxis === 'y') { x += 6; ctx.textAlign = 'left'; } else if (!ds.stack && !chart.options.scales?.y?.stacked) { y -= 9; }
          else ctx.fillStyle = '#ffffff';
        }
        ctx.fillText(label, x, y);
        ctx.textAlign = 'center';
      });
    });
    ctx.restore();
  },
};

/**
 * @returns {{ type, data, options, keys, error, meta }}
 */
export function buildChartConfig(widget, rows, columns, { dark = false, currency = 'USD', onClick } = {}) {
  const t = themeColors(dark);
  const palette = getPalette(widget.palette, dark);
  const colorAt = (i) => (i === 0 && widget.color ? widget.color : palette[i % palette.length]);
  const fmt = (v) => formatNumber(v, widget.numberFormat || 'auto', widget.decimals, currency);
  const type = widget.type;
  const baseOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 350 },
    plugins: {
      legend: {
        display: widget.showLegend !== false,
        position: 'bottom',
        labels: { color: t.muted, usePointStyle: true, pointStyle: 'rectRounded', boxWidth: 8, boxHeight: 8, padding: 12, font: { size: 11 } },
      },
      tooltip: {
        backgroundColor: dark ? '#0b0f15' : '#ffffff',
        titleColor: t.text,
        bodyColor: t.text,
        borderColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(17,22,30,0.12)',
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
        boxPadding: 4,
        usePointStyle: true,
      },
      smartLabels: { enabled: !!widget.showLabels, format: fmt, color: t.text },
    },
    interaction: { mode: 'nearest', intersect: true },
  };
  const axis = (extra = {}) => ({
    grid: { color: t.grid, drawTicks: false },
    border: { display: false },
    ticks: { color: t.muted, font: { size: 11 }, padding: 6, maxRotation: 45, autoSkip: true, autoSkipPadding: 8 },
    ...extra,
  });
  const valueAxis = (extra = {}) => axis({ beginAtZero: true, ticks: { color: t.muted, font: { size: 11 }, padding: 6, callback: (v) => formatNumber(v, widget.numberFormat === 'auto' ? 'compact' : widget.numberFormat, null, currency) }, ...extra });
  const catAxis = (extra = {}) => axis({ grid: { display: false }, ...extra, ticks: { color: t.muted, font: { size: 11 }, padding: 6, maxRotation: 45, autoSkip: true, callback(v) { const l = this.getLabelForValue(v); return typeof l === 'string' && l.length > 18 ? `${l.slice(0, 17)}…` : l; } } });

  // ---- Scatter: raw numeric points
  if (type === 'scatter') {
    const res = buildPoints(rows, widget);
    if (res.error) return { error: res.error };
    const yField = widget.measures?.[0]?.field;
    return {
      type: 'scatter',
      data: {
        datasets: res.groups.slice(0, widget.groupBy ? 8 : 1).map((g, i) => ({
          label: g.label,
          data: g.points,
          backgroundColor: hexToRgba(colorAt(i), 0.7),
          borderColor: t.surface,
          borderWidth: 1,
          pointRadius: 4,
          pointHoverRadius: 6,
        })),
      },
      options: {
        ...baseOptions,
        plugins: { ...baseOptions.plugins, legend: { ...baseOptions.plugins.legend, display: widget.showLegend !== false && !!widget.groupBy }, tooltip: { ...baseOptions.plugins.tooltip, callbacks: { label: (c) => `${c.dataset.label}: ${widget.x} ${formatNumber(c.raw.x)}, ${yField} ${fmt(c.raw.y)}` } }, smartLabels: { enabled: false } },
        scales: { x: valueAxis({ type: 'linear', beginAtZero: false, title: { display: true, text: widget.x, color: t.muted } }), y: valueAxis({ beginAtZero: false, title: { display: true, text: yField, color: t.muted } }) },
      },
      meta: { sampled: res.sampled },
    };
  }

  const s = buildSeries(rows, widget, columns);
  if (s.error) return { error: s.error };
  if (!s.labels.length) return { error: 'No data for the current selection / filters.' };
  const handleClick = onClick && !s.grouped && s.xType !== 'date'
    ? (_e, els) => { if (els.length) onClick(widget.x, s.keys[els[0].index]); }
    : onClick && s.grouped && s.xType !== 'date'
      ? (_e, els) => { if (els.length) onClick(widget.x, s.keys[els[0].index]); }
      : undefined;
  const withClick = (o) => (handleClick ? { ...o, onClick: handleClick, onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; } } : o);
  const tooltipCb = { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(typeof c.raw === 'object' && c.raw ? c.raw.y ?? c.raw.r : c.raw)}` } };

  // ---- Pie / doughnut / polar
  if (type === 'pie' || type === 'doughnut' || type === 'polarArea') {
    const ser = s.series[0];
    let labels = s.labels;
    let data = ser.data.map((v) => v || 0);
    if (labels.length > 8 && !Number(widget.topN)) {
      // fold the tail into "Other" (max 8 slices)
      const idx = data.map((v, i) => i).sort((a, b) => data[b] - data[a]);
      const keep = idx.slice(0, 7);
      const other = idx.slice(7).reduce((a, i) => a + data[i], 0);
      labels = [...keep.map((i) => labels[i]), 'Other'];
      data = [...keep.map((i) => data[i]), other];
    }
    return {
      type,
      data: {
        labels,
        datasets: [{
          label: ser.label,
          data,
          backgroundColor: labels.map((_, i) => (type === 'polarArea' ? hexToRgba(palette[i % palette.length], 0.75) : palette[i % palette.length])),
          borderColor: t.surface,
          borderWidth: 2,
          hoverOffset: 6,
        }],
      },
      options: withClick({
        ...baseOptions,
        cutout: type === 'doughnut' ? '62%' : undefined,
        plugins: { ...baseOptions.plugins, legend: { ...baseOptions.plugins.legend, position: 'right' }, tooltip: { ...baseOptions.plugins.tooltip, callbacks: { label: (c) => { const tot = c.dataset.data.reduce((a, b) => a + b, 0); return `${c.label}: ${fmt(c.raw)} (${tot ? ((c.raw / tot) * 100).toFixed(1) : 0}%)`; } } } },
        scales: type === 'polarArea' ? { r: { grid: { color: t.grid }, angleLines: { color: t.grid }, ticks: { display: false, backdropColor: 'transparent' }, pointLabels: { color: t.muted } } } : undefined,
      }),
      keys: s.keys,
    };
  }

  // ---- Bubble: each category is a bubble (x = measure1, y = measure2, r = measure3)
  if (type === 'bubble') {
    const ms = s.series;
    if (ms.length < 2) return { error: 'Bubble chart needs at least 2 values (X and Y), optionally a 3rd for bubble size.' };
    const rVals = ms[2] ? ms[2].data.map((v) => v || 0) : s.labels.map(() => 1);
    const rMax = Math.max(...rVals.map(Math.abs), 1);
    return {
      type: 'bubble',
      data: {
        datasets: s.labels.slice(0, 40).map((l, i) => ({
          label: l,
          data: [{ x: ms[0].data[i] || 0, y: ms[1].data[i] || 0, r: 5 + (Math.abs(rVals[i]) / rMax) * 22, rv: rVals[i] }],
          backgroundColor: hexToRgba(palette[i % palette.length], 0.65),
          borderColor: palette[i % palette.length],
          borderWidth: 1,
        })),
      },
      options: withClick({
        ...baseOptions,
        plugins: { ...baseOptions.plugins, legend: { ...baseOptions.plugins.legend, display: widget.showLegend !== false && s.labels.length <= 12 }, smartLabels: { enabled: false }, tooltip: { ...baseOptions.plugins.tooltip, callbacks: { label: (c) => `${c.dataset.label} — ${ms[0].label}: ${fmt(c.raw.x)}, ${ms[1].label}: ${fmt(c.raw.y)}${ms[2] ? `, ${ms[2].label}: ${fmt(c.raw.rv)}` : ''}` } } },
        scales: { x: valueAxis({ beginAtZero: false, title: { display: true, text: ms[0].label, color: t.muted } }), y: valueAxis({ beginAtZero: false, title: { display: true, text: ms[1].label, color: t.muted } }) },
      }),
      keys: s.keys,
    };
  }

  // ---- Radar
  if (type === 'radar') {
    return {
      type: 'radar',
      data: {
        labels: s.labels.slice(0, 16),
        datasets: s.series.map((ser, i) => ({ label: ser.label, data: ser.data.slice(0, 16), borderColor: colorAt(i), backgroundColor: hexToRgba(colorAt(i), 0.15), borderWidth: 2, pointRadius: 3, pointBackgroundColor: colorAt(i) })),
      },
      options: {
        ...baseOptions,
        plugins: { ...baseOptions.plugins, legend: { ...baseOptions.plugins.legend, display: widget.showLegend !== false && s.series.length > 1 }, tooltip: { ...baseOptions.plugins.tooltip, ...tooltipCb }, smartLabels: { enabled: false } },
        scales: { r: { beginAtZero: true, grid: { color: t.grid }, angleLines: { color: t.grid }, pointLabels: { color: t.muted, font: { size: 11 } }, ticks: { color: t.muted, backdropColor: 'transparent', callback: (v) => formatNumber(v, 'compact') } } },
      },
      keys: s.keys,
    };
  }

  // ---- Bar / line / area / stacked / mixed / hbar
  const horizontal = type === 'hbar';
  const stacked = type === 'stacked';
  const multi = s.series.length > 1;
  const datasets = s.series.map((ser, i) => {
    const color = colorAt(i);
    const asLine = type === 'line' || type === 'area' || (type === 'mixed' && i > 0);
    if (asLine) {
      return {
        type: 'line',
        label: ser.label,
        data: ser.data,
        borderColor: color,
        backgroundColor: type === 'area' ? hexToRgba(color, multi ? 0.12 : 0.18) : color,
        fill: type === 'area' ? (multi ? 'origin' : 'origin') : false,
        tension: 0.3,
        borderWidth: 2,
        pointRadius: ser.data.length > 40 ? 0 : 3,
        pointHoverRadius: 5,
        pointBackgroundColor: color,
        pointBorderColor: t.surface,
        spanGaps: true,
        order: 0,
      };
    }
    return {
      type: 'bar',
      label: ser.label,
      data: ser.data,
      backgroundColor: color,
      hoverBackgroundColor: hexToRgba(color, 0.85),
      borderColor: t.surface,
      borderWidth: stacked ? { top: 0, bottom: 0, left: 0, right: 0 } : 0,
      borderRadius: stacked ? 0 : 4,
      borderSkipped: 'start',
      maxBarThickness: 48,
      categoryPercentage: 0.8,
      barPercentage: multi && !stacked ? 0.92 : 0.86,
      order: 1,
      ...(stacked ? { stack: 's' } : {}),
    };
  });
  // stacked: round only the top segment & keep a 2px surface gap between segments
  if (stacked) datasets.forEach((d, i) => { d.borderWidth = { top: i === datasets.length - 1 ? 0 : 2 }; d.borderRadius = i === datasets.length - 1 ? { topLeft: 4, topRight: 4 } : 0; d.borderSkipped = false; d.borderColor = t.surface; });

  const showLegend = widget.showLegend !== false && (multi || type === 'mixed');
  return {
    type: type === 'line' || type === 'area' ? 'line' : 'bar',
    data: { labels: s.labels, datasets },
    options: withClick({
      ...baseOptions,
      indexAxis: horizontal ? 'y' : 'x',
      interaction: { mode: 'index', intersect: false, axis: horizontal ? 'y' : 'x' },
      plugins: {
        ...baseOptions.plugins,
        legend: { ...baseOptions.plugins.legend, display: showLegend },
        tooltip: { ...baseOptions.plugins.tooltip, ...tooltipCb },
      },
      scales: horizontal
        ? { y: catAxis({ stacked }), x: valueAxis({ stacked }) }
        : { x: catAxis({ stacked }), y: valueAxis({ stacked }) },
    }),
    keys: s.keys,
    meta: { grouping: s.grouping, aggLabels: s.series.map((x) => aggLabel(x.agg)) },
  };
}
