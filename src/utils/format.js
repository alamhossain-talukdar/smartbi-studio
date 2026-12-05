// Number / value formatting helpers used across charts, KPI cards and tables.

const compactFmt = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export function formatNumber(value, format = 'auto', decimals = null, currency = 'USD') {
  if (value === null || value === undefined || value === '' || Number.isNaN(value)) return '—';
  if (typeof value !== 'number') return String(value);
  const abs = Math.abs(value);
  const d = decimals === null || decimals === undefined || decimals === '' ? null : Number(decimals);
  switch (format) {
    case 'compact':
      return compactFmt.format(value);
    case 'currency':
      try {
        return new Intl.NumberFormat('en-US', {
          style: 'currency', currency, maximumFractionDigits: d ?? (abs >= 1000 ? 0 : 2), minimumFractionDigits: d ?? 0,
        }).format(value);
      } catch {
        return value.toFixed(2);
      }
    case 'percent':
      // values already expressed in % (e.g. 85.4) are shown as-is; fractions (0.854) are scaled.
      return `${(abs <= 1.5 && abs !== 0 ? value * 100 : value).toFixed(d ?? 1)}%`;
    case 'number':
      return new Intl.NumberFormat('en-US', { maximumFractionDigits: d ?? 2, minimumFractionDigits: d ?? 0 }).format(value);
    case 'auto':
    default:
      if (abs >= 1e6) return compactFmt.format(value);
      if (Number.isInteger(value)) return new Intl.NumberFormat('en-US').format(value);
      return new Intl.NumberFormat('en-US', { maximumFractionDigits: d ?? (abs < 10 ? 2 : 1) }).format(value);
  }
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatCell(value, type) {
  if (value === null || value === undefined || value === '') return '';
  if (type === 'number' && typeof value === 'number') return formatNumber(value, 'number');
  if (type === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}

export function timeAgo(ts) {
  if (!ts) return '';
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(ts).toLocaleDateString();
}

// "target_qty" -> "Target Qty"
export function prettyLabel(name) {
  return String(name)
    .replace(/[_]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const uid = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
