// Categorical palettes. "SmartBI" is a CVD-validated 8-hue order with separate light/dark steps.
export const PALETTES = {
  smartbi: {
    name: 'SmartBI (colour-blind safe)',
    light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
    dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
  },
  ocean: { name: 'Ocean', light: ['#0e3d7e', '#1b64be', '#338ced', '#6aabf1', '#00a888', '#4fd1c5', '#9dc8f7', '#1757ac'], dark: ['#6aabf1', '#338ced', '#9dc8f7', '#4fd1c5', '#00b894', '#1b64be', '#cce3fd', '#2370cd'] },
  sunset: { name: 'Sunset', light: ['#c2410c', '#f47230', '#f2a600', '#e11d48', '#ee7fac', '#7c3aed', '#fb923c', '#be185d'], dark: ['#fb923c', '#f47230', '#fbbf24', '#fb7185', '#f9a8d4', '#a78bfa', '#fdba74', '#f472b6'] },
  forest: { name: 'Forest', light: ['#166534', '#008a17', '#65a30d', '#0d9488', '#a16207', '#15803d', '#4d7c0f', '#047857'], dark: ['#4ade80', '#0aac23', '#a3e635', '#2dd4bf', '#facc15', '#86efac', '#bef264', '#34d399'] },
  mono: { name: 'Monochrome blue', light: ['#0e3d7e', '#1757ac', '#2370cd', '#338ced', '#6aabf1', '#9dc8f7', '#b6d5f8', '#cce3fd'], dark: ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1b64be', '#1757ac', '#0f4a96'] },
  corporate: { name: 'Corporate', light: ['#1f2937', '#257de0', '#64748b', '#00b894', '#94a3b8', '#f2a600', '#334155', '#cbd5e1'], dark: ['#e5e7eb', '#338ced', '#94a3b8', '#00a888', '#64748b', '#d28e05', '#cbd5e1', '#475569'] },
};

export function getPalette(id = 'smartbi', dark = false) {
  const p = PALETTES[id] || PALETTES.smartbi;
  return dark ? p.dark : p.light;
}

export function hexToRgba(hex, alpha = 1) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return hex;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Sequential blue ramp for heatmaps (light → dark). */
export const SEQUENTIAL = ['#eef5fe', '#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#257de0', '#1b64be', '#0f4a96', '#0e3d7e'];
export function sequentialColor(t) {
  if (t === null || t === undefined || Number.isNaN(t)) return 'transparent';
  const i = Math.max(0, Math.min(SEQUENTIAL.length - 1, Math.round(t * (SEQUENTIAL.length - 1))));
  return SEQUENTIAL[i];
}
