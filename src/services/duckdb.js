// Optional DuckDB-Wasm SQL engine. Loaded lazily (only when the SQL Lab is opened) and fully local:
// the WebAssembly files are bundled with the app and the data never leaves the browser.
import { rowsToCsv } from './exporters';

let dbPromise = null;

export async function getDuckDB() {
  if (!dbPromise) {
    dbPromise = (async () => {
      const duckdb = await import('@duckdb/duckdb-wasm');
      // Only the "exception handling" build is bundled (supported by all current browsers) to keep the site small.
      const [{ default: ehWasm }, { default: ehWorker }] = await Promise.all([
        import('@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url'),
        import('@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url'),
      ]);
      const bundle = { mainModule: ehWasm, mainWorker: ehWorker, pthreadWorker: null };
      const worker = new Worker(bundle.mainWorker);
      const logger = new duckdb.VoidLogger();
      const db = new duckdb.AsyncDuckDB(logger, worker);
      await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
      return db;
    })().catch((e) => { dbPromise = null; throw e; });
  }
  return dbPromise;
}

const loaded = new Map(); // table -> version

export const tableNameFor = (ds) => `data_${String(ds.name || 'dataset').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'dataset'}`;

export async function loadDatasetIntoDuckDB(ds) {
  const db = await getDuckDB();
  const table = tableNameFor(ds);
  const key = `${ds.id}:${ds.version}`;
  if (loaded.get(table) === key) return table;
  const fileName = `${table}.csv`;
  await db.registerFileText(fileName, rowsToCsv(ds.rows, ds.columns));
  const conn = await db.connect();
  try {
    await conn.query(`CREATE OR REPLACE TABLE "${table}" AS SELECT * FROM read_csv_auto('${fileName}', header=true, sample_size=-1)`);
  } finally {
    await conn.close();
  }
  loaded.set(table, key);
  return table;
}

export async function runSql(sql) {
  const db = await getDuckDB();
  const conn = await db.connect();
  try {
    const t0 = performance.now();
    const result = await conn.query(sql);
    const ms = performance.now() - t0;
    const columns = result.schema.fields.map((f) => f.name);
    // Arrow type ids: 8 = Date, 10 = Timestamp → convert epoch numbers to ISO strings
    const dateCols = new Set(result.schema.fields.filter((f) => f.type && (f.type.typeId === 8 || f.type.typeId === 10)).map((f) => f.name));
    const rows = result.toArray().map((r) => {
      const o = {};
      const obj = r.toJSON();
      for (const c of columns) {
        let v = obj[c];
        if (typeof v === 'bigint') v = Number(v);
        if (dateCols.has(c) && typeof v === 'number') { const d = new Date(v); v = Number.isNaN(d.getTime()) ? v : d.toISOString().slice(0, 10); }
        else if (v instanceof Date) v = v.toISOString().slice(0, 10);
        else if (v && typeof v === 'object' && typeof v.valueOf() === 'number') v = v.valueOf();
        o[c] = v;
      }
      return o;
    });
    return { columns, rows, ms };
  } finally {
    await conn.close();
  }
}
