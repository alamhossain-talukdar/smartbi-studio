import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UploadCloud, Link as LinkIcon, Sparkles, LayoutDashboard, Database, Rows3, BarChart3, ShieldCheck, ArrowRight, Wand2, Lock, Zap, FileSpreadsheet, Clock } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Button, Card, Modal, Badge, Spinner } from '../components/ui';
import ImportPanel from '../components/ImportPanel';
import { SAMPLE_DATASETS } from '../data/sampleDatasets';
import { iconByName } from '../components/icons';
import useSampleLoader from '../hooks/useSampleLoader';
import { timeAgo } from '../utils/format';

function Stat({ icon: Icon, label, value, color }) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}><Icon className="h-5 w-5" /></div>
      <div>
        <div className="text-2xl font-bold text-ink-900 dark:text-white">{value}</div>
        <div className="text-xs text-ink-500">{label}</div>
      </div>
    </Card>
  );
}

export default function Home() {
  const { datasets, dashboards } = useApp();
  const navigate = useNavigate();
  const [importOpen, setImportOpen] = useState(null);
  const { load, busy } = useSampleLoader();
  const totalRows = datasets.reduce((a, d) => a + d.rows.length, 0);
  const widgetCount = dashboards.reduce((a, d) => a + d.widgets.length, 0);
  const recent = [...dashboards].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4);

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ink-900 via-[#13254a] to-[#2b1f63] p-6 text-white shadow-xl sm:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-violet-500/30 blur-3xl" />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <Badge color="blue" className="!bg-white/10 !text-brand-100"><Sparkles className="h-3 w-3" />Free · No sign-up · Runs in your browser</Badge>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">Welcome to SmartBI Studio</h1>
            <p className="mt-3 text-lg font-medium text-brand-100 sm:text-xl">Upload Your Data. Discover Insights. Build Your Dashboard.</p>
            <p className="mt-3 max-w-xl text-sm text-ink-300">Drop in an Excel or CSV file, let the built-in analytics engine detect measures, dimensions and dates, and turn its recommendations into an interactive dashboard — without writing a single formula.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="lg" variant="gradient" icon={UploadCloud} onClick={() => setImportOpen('file')}>Upload data</Button>
              <Button size="lg" variant="secondary" icon={LinkIcon} className="!border-white/20 !bg-white/10 !text-white hover:!bg-white/20" onClick={() => setImportOpen('url')}>Import Google Sheets</Button>
              <Button size="lg" variant="secondary" icon={Wand2} className="!border-white/20 !bg-white/10 !text-white hover:!bg-white/20" onClick={() => document.getElementById('samples')?.scrollIntoView({ behavior: 'smooth' })}>Try sample data</Button>
            </div>
          </div>
          <div className="hidden grid-cols-2 gap-3 lg:grid">
            {[
              { icon: FileSpreadsheet, t: 'Excel, CSV & Sheets', d: 'Multi-sheet workbooks supported' },
              { icon: Sparkles, t: 'AI-style insights', d: 'Rule-based engine, no API keys' },
              { icon: LayoutDashboard, t: 'Drag & drop builder', d: '15 visual types, cross-filtering' },
              { icon: Lock, t: 'Private by design', d: 'Nothing is uploaded to a server' },
            ].map((f) => (
              <div key={f.t} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">
                <f.icon className="h-5 w-5 text-brand-200" />
                <div className="mt-2 text-sm font-semibold">{f.t}</div>
                <div className="text-xs text-ink-300">{f.d}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={Database} label="Datasets loaded" value={datasets.length} color="bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300" />
        <Stat icon={Rows3} label="Rows analysed" value={totalRows.toLocaleString()} color="bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300" />
        <Stat icon={LayoutDashboard} label="Dashboards" value={dashboards.length} color="bg-violet-50 text-violet-600 dark:bg-violet-900/30 dark:text-violet-300" />
        <Stat icon={BarChart3} label="Visuals created" value={widgetCount} color="bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300" />
      </div>

      {/* Workflow */}
      <div className="grid gap-4 md:grid-cols-4">
        {[
          { n: 1, t: 'Connect data', d: 'Upload Excel/CSV or paste a Google Sheets link.', to: '/sources' },
          { n: 2, t: 'Review & clean', d: 'Profile columns, fix types, remove duplicates.', to: '/preview' },
          { n: 3, t: 'Get insights', d: 'See KPIs, trends, anomalies & chart ideas.', to: '/insights' },
          { n: 4, t: 'Build & share', d: 'Drag charts onto a dashboard, export PDF/PNG/HTML.', to: '/dashboards' },
        ].map((s) => (
          <Link key={s.n} to={s.to} className="group rounded-2xl border border-ink-200/70 bg-white p-4 transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-pop dark:border-ink-800 dark:bg-ink-850">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-500 text-xs font-bold text-white">{s.n}</span>
              <span className="font-semibold text-ink-900 dark:text-white">{s.t}</span>
              <ArrowRight className="ml-auto h-4 w-4 text-ink-300 transition-transform group-hover:translate-x-1 group-hover:text-brand-500" />
            </div>
            <p className="mt-2 text-sm text-ink-500">{s.d}</p>
          </Link>
        ))}
      </div>

      {/* Samples */}
      <section id="samples">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <h2 className="text-lg font-bold text-ink-900 dark:text-white">Try sample data</h2>
            <p className="text-sm text-ink-500">Realistic datasets to explore every feature — including a garments manufacturing dataset.</p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {SAMPLE_DATASETS.map((s) => {
            const Icon = iconByName(s.icon);
            return (
              <button key={s.id} type="button" onClick={() => load(s.id)} disabled={!!busy} className="group flex flex-col rounded-2xl border border-ink-200/70 bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-pop disabled:opacity-60 dark:border-ink-800 dark:bg-ink-850">
                <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${s.color} text-white shadow`}><Icon className="h-5 w-5" /></div>
                <div className="flex items-center gap-2 font-semibold text-ink-900 dark:text-white">{s.name}{s.id === 'garments' && <Badge color="violet">RMG</Badge>}</div>
                <p className="mt-1 flex-1 text-xs text-ink-500">{s.description}</p>
                <span className="mt-3 flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400">{busy === s.id ? <Spinner label="Loading…" /> : <>Explore <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" /></>}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        {/* Recent dashboards */}
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold text-ink-900 dark:text-white">Recent dashboards</h2>
            <Link to="/dashboards" className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">View all</Link>
          </div>
          {recent.length ? (
            <div className="divide-y divide-ink-100 dark:divide-ink-800">
              {recent.map((d) => (
                <button key={d.id} type="button" onClick={() => navigate(`/builder/${d.id}`)} className="flex w-full items-center gap-3 py-3 text-left hover:opacity-80">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-900/30"><LayoutDashboard className="h-4 w-4" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{d.name}</div>
                    <div className="text-xs text-ink-500">{d.widgets.length} visuals</div>
                  </div>
                  <span className="flex items-center gap-1 text-xs text-ink-400"><Clock className="h-3 w-3" />{timeAgo(d.updatedAt)}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-ink-500">No dashboards yet. Load data and open <b>AI Insights</b> to auto-build your first one.</p>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 font-bold text-ink-900 dark:text-white"><ShieldCheck className="h-5 w-5 text-emerald-500" />Privacy first</h2>
          <ul className="space-y-2 text-sm text-ink-600 dark:text-ink-300">
            <li className="flex gap-2"><Zap className="mt-0.5 h-4 w-4 flex-shrink-0 text-brand-500" />Files are read and analysed inside your browser — no backend, no uploads.</li>
            <li className="flex gap-2"><Zap className="mt-0.5 h-4 w-4 flex-shrink-0 text-brand-500" />Dashboards are saved in this browser only (LocalStorage / IndexedDB).</li>
            <li className="flex gap-2"><Zap className="mt-0.5 h-4 w-4 flex-shrink-0 text-brand-500" />Share by exporting PDF, PNG, CSV, JSON or a standalone HTML file.</li>
            <li className="flex gap-2"><Zap className="mt-0.5 h-4 w-4 flex-shrink-0 text-brand-500" />One click in Settings clears all local data.</li>
          </ul>
        </Card>
      </div>

      <Modal open={!!importOpen} onClose={() => setImportOpen(null)} title="Import data" subtitle="Excel (.xlsx, .xls), CSV or a Google Sheets link" size="md">
        <ImportPanelWithMode mode={importOpen} />
      </Modal>
    </div>
  );
}

function ImportPanelWithMode({ mode }) {
  // re-mount ImportPanel with the requested initial mode
  return <ImportPanelInitial key={mode} initialMode={mode} />;
}

function ImportPanelInitial({ initialMode }) {
  return <ImportPanel initialMode={initialMode} />;
}
