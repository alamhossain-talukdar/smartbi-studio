// Google Sheets / Google Drive / direct URL import without API keys.
// Works for sheets shared as "Anyone with the link" or "Published to the web", and for direct file URLs that allow CORS.
import { parseBuffer } from './fileParser';

export function analyzeUrl(input) {
  let url;
  try { url = new URL(String(input).trim()); } catch { return { ok: false, error: 'This is not a valid URL. Paste the full link starting with https://' }; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, error: 'Only http(s) links are supported.' };
  const host = url.hostname;
  const path = url.pathname;

  if (host === 'docs.google.com' && path.startsWith('/spreadsheets/')) {
    // Published to web: /spreadsheets/d/e/<pubId>/pubhtml or /pub?output=csv
    const pub = path.match(/\/spreadsheets\/d\/e\/([^/]+)/);
    if (pub) {
      const gid = url.searchParams.get('gid');
      const csv = `https://docs.google.com/spreadsheets/d/e/${pub[1]}/pub?output=csv${gid ? `&gid=${gid}` : ''}&single=true`;
      return { ok: true, kind: 'google-published', fetchUrl: csv, format: 'csv', label: 'Published Google Sheet' };
    }
    const m = path.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (!m) return { ok: false, error: 'Could not find the spreadsheet ID in this Google Sheets link.' };
    const gidHash = (url.hash.match(/gid=(\d+)/) || [])[1];
    const gid = url.searchParams.get('gid') || gidHash || '0';
    return {
      ok: true, kind: 'google-sheet', id: m[1], gid,
      fetchUrl: `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`,
      format: 'csv', label: `Google Sheet (tab gid ${gid})`,
    };
  }
  if (host === 'drive.google.com') {
    const id = (path.match(/\/file\/d\/([a-zA-Z0-9-_]+)/) || [])[1] || url.searchParams.get('id');
    if (!id) return { ok: false, error: 'Could not find the file ID in this Google Drive link.' };
    return { ok: true, kind: 'google-drive', id, fetchUrl: `https://drive.google.com/uc?export=download&id=${id}`, format: 'auto', label: 'Google Drive file' };
  }
  const lower = path.toLowerCase();
  if (lower.endsWith('.csv')) return { ok: true, kind: 'url', fetchUrl: url.href, format: 'csv', label: 'CSV file' };
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) return { ok: true, kind: 'url', fetchUrl: url.href, format: 'xlsx', label: 'Excel file' };
  return { ok: true, kind: 'url', fetchUrl: url.href, format: 'auto', label: 'Web file' };
}

function looksLikeHtml(text) {
  return /^\s*<(!doctype|html|head|body)/i.test(text);
}

export async function importFromUrl(input, onProgress) {
  const info = analyzeUrl(input);
  if (!info.ok) throw new Error(info.error);
  onProgress?.(`Connecting to ${info.label}…`);
  let res;
  try {
    res = await fetch(info.fetchUrl, { method: 'GET', credentials: 'omit', redirect: 'follow' });
  } catch {
    throw new Error(
      info.kind.startsWith('google')
        ? 'The file could not be downloaded. The sheet is probably private. In Google Sheets use Share → “Anyone with the link: Viewer”, or File → Share → Publish to web → CSV, then try again. Private Google Drive files need sign-in and are not supported in the free version.'
        : 'The server blocked the download (CORS) or is unreachable. Download the file and upload it instead.',
    );
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error('Access denied — this file is private. Share it as “Anyone with the link” or publish it to the web.');
    if (res.status === 404) throw new Error('File not found (404). Check that the link is correct and that the sheet tab still exists.');
    throw new Error(`Download failed with HTTP ${res.status}.`);
  }
  onProgress?.('Downloading data…');
  const type = res.headers.get('content-type') || '';
  const buf = await res.arrayBuffer();
  if (!buf.byteLength) throw new Error('The downloaded file is empty.');
  const head = new TextDecoder('utf-8').decode(buf.slice(0, 512));
  if (looksLikeHtml(head) || type.includes('text/html')) {
    throw new Error('Google returned a web page instead of data. The file is private, requires sign-in, or is too large for a direct download (Drive virus-scan page). Share it publicly or publish it as CSV.');
  }
  const isZip = new Uint8Array(buf.slice(0, 4))[0] === 0x50; // 'PK' = xlsx
  const isOle = new Uint8Array(buf.slice(0, 2))[0] === 0xd0; // legacy xls
  const kind = info.format === 'xlsx' || isZip || isOle || /spreadsheetml|ms-excel/.test(type) ? 'xlsx' : 'csv';
  onProgress?.('Parsing data…');
  const sheets = await parseBuffer(buf, kind);
  if (!sheets.some((s) => s.headers.length)) throw new Error('No tabular data found at this link.');
  return { info, sheets, bytes: buf.byteLength };
}
