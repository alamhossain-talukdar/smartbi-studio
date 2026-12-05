# SmartBI Studio

**Upload Your Data. Discover Insights. Build Your Dashboard.**

SmartBI Studio is a free, open-source, AI-style self-service BI dashboard builder that runs **entirely in your browser**.
Upload an Excel/CSV file or import a Google Sheet, let the built-in rule-based analytics engine profile the data and
recommend KPIs and charts, then drag them onto an interactive dashboard — no code, no backend, no API keys.

> 🔒 Privacy: there is no server. Files are parsed by your browser (in a Web Worker), dashboards are stored in
> LocalStorage and datasets in IndexedDB on your own device. Nothing is uploaded anywhere.

---

## Features

| Area | What you get |
| --- | --- |
| **Data sources** | Drag & drop `.xlsx`, `.xls`, `.csv` · file validation · size display · progress · multi-sheet detection with one/many sheet selection (or append sheets into one dataset) · replace / remove / rename · Google Sheets & public Drive/URL import (no API key) · remembered links with re-sync |
| **Data preview** | Searchable, sortable, paginated grid · column show/hide · per-column filters (`>100`, `10-20`, `(blank)`) · filtered CSV download |
| **Profiling** | Rows, columns, types (number/text/date/boolean), empty values, duplicates, unique, min, max, average, sum, median, std-dev, null %, histograms, top values, data-quality score & warnings |
| **Cleaning** | Remove duplicates · remove empty rows · fill empty values (0 / mean / median / mode / fill-down / custom) · rename / remove columns · change type · trim & text case · undo / reset — the original file is never modified |
| **SQL Lab** | DuckDB-Wasm loaded on demand: run SQL on your dataset and save results as new datasets |
| **AI Insights** | Rule-based engine (no external AI): detects measures, dimensions, dates, IDs from names, types, cardinality & relationships → key insights, KPI suggestions, trend analysis, category comparisons, distributions, correlations, Top/Bottom 10, anomalies (IQR & z-score), data-quality warnings. Every recommendation shows title, chart type, X, Y, aggregation, business explanation and why it is useful |
| **Garments analytics** | Production-aware rules: Daily/Weekly Production Trend, Line-wise Production, Factory-wise Efficiency, Target vs Actual, Rejection & DHU analysis, Buyer-wise Order Performance, Shipment/Production Status, Department-wise Manpower, Target Achievement %, Rejection Rate % — all computed from the selected data |
| **Visualization Studio** | 15 visual types: Bar, Horizontal Bar, Stacked Bar, Line, Area, Pie, Doughnut, Scatter, Bubble, Radar, Polar Area, Mixed (bar + line), KPI Card, Data Table, Heatmap. Drag-and-drop field wells, multiple measures, group by, SUM/COUNT/AVERAGE/MIN/MAX/COUNT DISTINCT, sorting, Top N, colour palettes (colour-blind-safe default) + custom colour, legend, data labels, number formats, date grouping (day/week/month/quarter/year/month-of-year/weekday). Switching type keeps fields |
| **Dashboard builder** | Drag, resize and rearrange widgets (react-grid-layout) · KPI cards with sparkline & period change · add from AI recommendations · edit / duplicate / delete / rename · lock (view) mode · responsive |
| **Interactivity** | Filters by any category (region, product, department…) with multi-select, date range, search, reset · click a bar/slice to cross-filter · every visual and KPI updates |
| **Dashboard management** | Create, rename, duplicate, delete, open, save, auto-save, import/export JSON (optionally with data) |
| **Export** | Dashboard → PDF, PNG, print; single chart → PNG; filtered / processed data → CSV; configuration → JSON; **standalone offline HTML** dashboard (Chart.js and data embedded) |
| **Samples** | Garments Production, Sales Performance, Inventory Management, HR Employee Data, Financial Performance |
| **UI** | Light / dark / system theme, collapsible sidebar, toasts, tooltips, empty & error states, mobile layout |

## Tech stack

React 18 · Vite 5 · JavaScript · Tailwind CSS 3 · SheetJS (xlsx) · PapaParse · Chart.js 4 + react-chartjs-2 ·
DuckDB-Wasm · react-grid-layout · Lucide React · jsPDF + html2canvas · React Router (HashRouter) · IndexedDB / LocalStorage.
All free and open source.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve the production build
```

Requires Node.js 18+ (20 recommended).

## Deploy to GitHub Pages (free)

1. Create a new GitHub repository (e.g. `smartbi-studio`) and push this project to the `main` branch:
   ```bash
   git init && git add . && git commit -m "SmartBI Studio"
   git branch -M main
   git remote add origin https://github.com/<your-user>/smartbi-studio.git
   git push -u origin main
   ```
2. In the repository open **Settings → Pages** and set **Source = GitHub Actions**.
3. The included workflow `.github/workflows/deploy.yml` builds and deploys on every push to `main`
   (or run it manually from the **Actions** tab).
4. Your app is live at `https://<your-user>.github.io/smartbi-studio/`.

**Base path & refresh:** `vite.config.js` uses a relative base (`./`), so the same build works under any repository
name, a user site (`<user>.github.io`) or a custom domain. Navigation uses hash URLs (`#/insights`, `#/builder/<id>`), so
refreshing any page or sharing a deep link never produces a 404 on GitHub Pages. A `404.html` copy is also produced.
To use an absolute base instead, build with `VITE_BASE=/your-repo/ npm run build`.

## Google Sheets & Google Drive import

No Google API key or sign-in is needed for:

* Sheets shared as **Anyone with the link → Viewer** — paste the normal sheet URL; the tab in the URL's `gid` is imported.
* **File → Share → Publish to web → CSV** links.
* Public Google Drive `.csv` / `.xlsx` file links and any direct CSV/XLSX URL that allows browser (CORS) downloads.

Private files require Google OAuth and a registered client, which a free backend-less app cannot provide — download the
file and upload it instead. The app explains this when a link is private.

## Privacy & storage notes

* No backend, no analytics, no cookies, no external data storage, no automatic uploads.
* Dashboards and datasets saved in the browser are **local to that browser and device**. To share or move them, export
  JSON (optionally with data), PDF, PNG, CSV or the standalone HTML file.
* Settings → *Remember datasets in this browser* can be switched off for shared computers.
* Settings → *Clear all data* removes everything SmartBI Studio stored.

## Project structure

```
src/
  App.jsx, main.jsx, index.css
  components/      UI primitives, Layout/sidebar, ImportPanel, DataTable, ChartRenderer, WidgetConfigPanel, FilterBar …
  pages/           Home, DataSources, DataPreview, AIInsights, VisualizationStudio, DashboardBuilder, MyDashboards, Settings
  services/        fileParser, googleSheets, importer, datasetModel (cleaning pipeline), storage, exporters, duckdb
  workers/         parser.worker.js (SheetJS + PapaParse off the main thread)
  utils/           typeDetection, dates, profiler, aggregate (aggregation engine), filters, format
  engine/          semantics (column roles), recommendations (insights/KPIs/charts), autoDashboard
  charts/          chartTypes, chartConfig (Chart.js builder), palettes
  data/            sampleDatasets (seeded generators)
  hooks/           useSampleLoader
  store/           AppContext (state, persistence, dashboard management)
.github/workflows/deploy.yml   GitHub Pages deployment
```

## Notes & limits

* Designed for normal business spreadsheets (tens to a few hundred thousand rows). Tables are paginated and
  scatter plots are sampled above 3,000 points.
* Dates are detected in ISO, `dd/mm/yyyy` (default for ambiguous dates), `mm/dd/yyyy`, `15-Mar-2024`, `Mar 2024` and
  Excel serial formats; change a column's type in *Data Preview → Cleaning* if detection is wrong.
* The npm build of SheetJS is 0.18.5. SheetJS now publishes newer versions on its own CDN; for the latest parser you can
  run `npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`.

## License

MIT — free for personal and commercial use.
