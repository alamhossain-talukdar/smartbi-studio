import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';
import { Settings as SettingsIcon, Sun, Moon, Monitor, ShieldCheck, Trash2, HardDrive, Database, Palette, Info, Lock, Cloud, LogIn, LogOut, UserCircle2 } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { Button, Card, PageHeader, Toggle, Select, Confirm, cx } from '../components/ui';
import { PALETTES, getPalette } from '../charts/palettes';
import { estimateUsage } from '../services/storage';
import { formatBytes } from '../utils/format';

export default function SettingsPage() {
  const { settings, updateSettings, dark, clearAllData, clearDatasets, datasets, dashboards, toast } = useApp();
  const { enabled: cloudOn, user, signOut } = useAuth();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(null);
  const [usage, setUsage] = useState(null);
  useEffect(() => { estimateUsage().then(setUsage); }, [datasets, dashboards]);

  return (
    <div className="max-w-4xl">
      <PageHeader icon={SettingsIcon} title="Settings" subtitle="Appearance, data privacy and local storage." />
      <div className="space-y-6">
        <Card className="p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold"><Palette className="h-4 w-4 text-brand-500" />Appearance</h2>
          <div className="mb-5 grid grid-cols-3 gap-3">
            {[{ id: 'light', label: 'Light', icon: Sun }, { id: 'dark', label: 'Dark', icon: Moon }, { id: 'system', label: 'System', icon: Monitor }].map((t) => (
              <button key={t.id} type="button" onClick={() => updateSettings({ theme: t.id })} className={cx('flex flex-col items-center gap-2 rounded-xl border p-4 text-sm font-medium transition-all', settings.theme === t.id ? 'border-brand-400 bg-brand-50 text-brand-700 ring-2 ring-brand-100 dark:bg-brand-900/30 dark:text-brand-200 dark:ring-brand-900/40' : 'border-ink-200 hover:border-ink-300 dark:border-ink-700')}>
                <t.icon className="h-5 w-5" />{t.label}
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="mb-1 block text-xs font-medium text-ink-600 dark:text-ink-300">Default chart palette (new visuals)</span>
              <Select value={settings.palette} onChange={(palette) => updateSettings({ palette })} options={Object.entries(PALETTES).map(([id, p]) => ({ value: id, label: p.name }))} />
              <div className="mt-2 flex gap-1">{getPalette(settings.palette, dark).map((c) => <span key={c} className="h-3 flex-1 rounded-sm" style={{ background: c }} />)}</div>
            </label>
            <label className="block"><span className="mb-1 block text-xs font-medium text-ink-600 dark:text-ink-300">Currency for “Currency” number format</span>
              <Select value={settings.currency} onChange={(currency) => updateSettings({ currency })} options={['BDT', 'USD', 'EUR', 'GBP', 'INR', 'JPY', 'CNY', 'AUD', 'CAD', 'SAR', 'AED'].map((c) => ({ value: c, label: c }))} />
            </label>
          </div>
          <div className="mt-5 space-y-4">
            <Toggle checked={settings.autoSave} onChange={(autoSave) => updateSettings({ autoSave })} label="Auto-save dashboards" description="Save layout and visual changes instantly. When off, use the Save button." />
            <Toggle checked={settings.sidebarCollapsed} onChange={(sidebarCollapsed) => updateSettings({ sidebarCollapsed })} label="Compact sidebar" />
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><Cloud className="h-4 w-4 text-brand-500" />Account &amp; cloud</h2>
          {!cloudOn ? (
            <p className="text-sm text-ink-600 dark:text-ink-300">Cloud mode is <b>off</b>: there is no login, and everything stays in this browser. The site owner can switch on login, cloud dashboards and sharing with a free Supabase project (see the README, “Cloud mode”).</p>
          ) : user ? (
            <div className="flex flex-wrap items-center gap-3">
              <UserCircle2 className="h-9 w-9 text-brand-500" />
              <div className="min-w-0 flex-1"><div className="font-medium">{user.name}</div><div className="truncate text-sm text-ink-500">{user.email}</div></div>
              <Button variant="secondary" icon={Cloud} onClick={() => navigate('/dashboards?tab=cloud')}>Cloud dashboards</Button>
              <Button variant="secondary" icon={LogOut} onClick={async () => { await signOut(); toast('Signed out'); }}>Sign out</Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <p className="flex-1 text-sm text-ink-600 dark:text-ink-300">Sign in to save dashboards to the cloud, open them from any browser and share them with view or edit access.</p>
              <Button icon={LogIn} onClick={() => navigate('/login?next=/settings')}>Sign in</Button>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold"><ShieldCheck className="h-4 w-4 text-emerald-500" />Data privacy</h2>
          <ul className="mb-5 grid gap-2 text-sm text-ink-600 dark:text-ink-300 sm:grid-cols-2">
            {(cloudOn ? ['Files are parsed by your browser; nothing is uploaded until you click “Save to cloud”.', 'Cloud data goes only to your organisation’s own Supabase database.', 'Database security rules: only the owner and invited people can read a dashboard.', 'A public link is off by default — the owner must switch it on.', 'No trackers or analytics.', 'Clear local data at any time with one click.'] : ['No backend server — the app is static files only.', 'Files are parsed by your browser; nothing is uploaded.', 'No API keys, trackers, cookies or analytics.', 'Google Sheets are fetched directly from Google by your browser.', 'Uploaded data is never exposed through a public URL.', 'Clear everything at any time with one click.']).map((t) => (
              <li key={t} className="flex gap-2"><Lock className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-500" />{t}</li>
            ))}
          </ul>
          <Toggle checked={settings.persistData} onChange={(persistData) => { updateSettings({ persistData }); toast(persistData ? 'Datasets will be kept in this browser (IndexedDB)' : 'Datasets will be forgotten when you close the tab', 'info'); }}
            label="Remember datasets in this browser" description="Stores imported data in IndexedDB on this device so dashboards reopen with data after a refresh. Turn off on shared computers — data is then kept in memory for this session only." />
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 flex items-center gap-2 font-semibold"><HardDrive className="h-4 w-4 text-brand-500" />Local storage</h2>
          <div className="mb-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-ink-50 p-3 dark:bg-ink-900"><div className="text-xl font-bold">{datasets.length}</div><div className="text-xs text-ink-500">datasets</div></div>
            <div className="rounded-xl bg-ink-50 p-3 dark:bg-ink-900"><div className="text-xl font-bold">{dashboards.length}</div><div className="text-xs text-ink-500">dashboards</div></div>
            <div className="rounded-xl bg-ink-50 p-3 dark:bg-ink-900"><div className="text-xl font-bold">{usage ? formatBytes(usage.usage) : '—'}</div><div className="text-xs text-ink-500">used{usage ? ` of ${formatBytes(usage.quota)}` : ''}</div></div>
          </div>
          <p className="mb-4 flex items-start gap-2 text-xs text-ink-500"><Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />Saved dashboards are local to this browser. Export them (JSON / PDF / HTML) to share or move to another computer.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={Database} onClick={() => setConfirm('datasets')} disabled={!datasets.length}>Clear datasets only</Button>
            <Button variant="danger" icon={Trash2} onClick={() => setConfirm('all')}>Clear all data</Button>
          </div>
        </Card>

        <Card className="p-5 text-sm text-ink-500">
          <b className="text-ink-800 dark:text-ink-100">SmartBI Studio</b> v1.0 · Free & open-source · Built with React, Vite, Tailwind CSS, Chart.js, SheetJS, PapaParse, DuckDB-Wasm, react-grid-layout and Lucide icons.
        </Card>
      </div>
      <Confirm open={confirm === 'all'} onClose={() => setConfirm(null)} title="Clear all local data?" confirmLabel="Clear everything" text="This permanently deletes all datasets, dashboards, saved links and settings stored by SmartBI Studio in this browser. Export anything you want to keep first." onConfirm={async () => { await clearAllData(); toast('All local data cleared'); }} />
      <Confirm open={confirm === 'datasets'} onClose={() => setConfirm(null)} title="Clear all datasets?" confirmLabel="Clear datasets" text="Removes every imported dataset from this browser. Dashboards are kept and can be re-connected after you load data again." onConfirm={async () => { await clearDatasets(); toast('Datasets cleared'); }} />
    </div>
  );
}
