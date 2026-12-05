// Turns parsed sheets / samples / SQL results into datasets.
import { createDataset, appendSheets } from './datasetModel';
import { SAMPLE_DATASETS } from '../data/sampleDatasets';

export function datasetsFromSheets(sheets, selectedNames, { fileName, fileSize, sourceType = 'file', url, combine = false }) {
  const chosen = sheets.filter((s) => selectedNames.includes(s.name) && s.headers.length);
  if (!chosen.length) throw new Error('Select at least one sheet that contains data.');
  const baseName = (fileName || 'Data').replace(/\.(xlsx|xls|csv)$/i, '');
  if (combine && chosen.length > 1) {
    const { headers, rows } = appendSheets(chosen);
    return [createDataset({ name: `${baseName} (${chosen.length} sheets)`, headers, rows, source: { type: sourceType, fileName, fileSize, url, sheets: chosen.map((s) => s.name) } })];
  }
  return chosen.map((s) => createDataset({
    name: chosen.length > 1 || (sheets.length > 1 && s.name !== 'CSV') ? `${baseName} – ${s.name}` : baseName,
    headers: s.headers,
    rows: s.rows,
    source: { type: sourceType, fileName, fileSize, url, sheet: s.name === 'CSV' ? null : s.name },
  }));
}

export function datasetFromSample(id) {
  const sample = SAMPLE_DATASETS.find((s) => s.id === id);
  if (!sample) throw new Error('Unknown sample');
  const rows = sample.generate();
  const headers = Object.keys(rows[0]);
  return createDataset({ name: `${sample.name} (Sample)`, headers, rows, source: { type: 'sample', sampleId: id } });
}

export function datasetFromRows(name, rows, headers, source) {
  return createDataset({ name, headers: headers || Object.keys(rows[0] || {}), rows, source });
}
