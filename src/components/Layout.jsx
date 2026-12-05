import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  House, Database, Table, Sparkles, Palette, LayoutDashboard, FolderOpen, Settings, Moon, Sun, Menu, X, ChevronLeft, ChevronRight,
  CheckCircle2, AlertTriangle, Info, ShieldCheck, Monitor, LogIn, LogOut, Cloud,
} from 'lucide-react';
import { useAuth } from '../store/AuthContext';
import { useApp } from '../store/AppContext';
import { cx, Select, Dropdown, MenuItem } from './ui';

export const NAV = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/sources', label: 'Data Sources', icon: Database },
  { to: '/preview', label: 'Data Preview', icon: Table },
  { to: '/insights', label: 'AI Insights', icon: Sparkles },
  { to: '/studio', label: 'Visualization Studio', icon: Palette },
  { to: '/builder', label: 'Dashboard Builder', icon: LayoutDashboard },
  { to: '/dashboards', label: 'My Dashboards', icon: FolderOpen },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function Logo({ collapsed }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-violet-500 shadow-md">
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-white" fill="currentColor"><rect x="3" y="12" width="4" height="9" rx="1" /><rect x="10" y="7" width="4" height="14" rx="1" /><rect x="17" y="3" width="4" height="18" rx="1" /></svg>
      </div>
      {!collapsed && (
        <div className="leading-tight">
          <div className="text-[15px] font-bold tracking-tight text-ink-900 dark:text-white">SmartBI <span className="bg-gradient-to-r from-brand-500 to-violet-500 bg-clip-text text-transparent">Studio</span></div>
          <div className="text-[10px] font-medium uppercase tracking-wider text-ink-400">Self-service BI</div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { enabled, user, signOut } = useAuth();
  const { toast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  if (!enabled) return null;
  if (!user) {
    if (location.pathname.startsWith('/login')) return null;
    const next = `?next=${encodeURIComponent(location.pathname + location.search)}`;
    return (
      <button type="button" onClick={() => navigate(`/login${next}`)} className="flex items-center gap-1.5 rounded-lg bg-brand-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-600">
        <LogIn className="h-4 w-4" /><span className="hidden sm:inline">Sign in</span>
      </button>
    );
  }
  const initials = (user.name || user.email).split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
  return (
    <Dropdown trigger={
      <button type="button" className="flex items-center gap-2 rounded-full p-0.5 pr-2 hover:bg-ink-100 dark:hover:bg-ink-800" aria-label="Account menu">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-500 text-xs font-bold text-white">{initials}</span>
        <span className="hidden max-w-[140px] truncate text-sm font-medium text-ink-700 dark:text-ink-200 md:inline">{user.name}</span>
      </button>
    }>
      <div className="border-b border-ink-100 px-3 py-2 text-xs dark:border-ink-800"><div className="font-semibold text-ink-800 dark:text-ink-100">{user.name}</div><div className="truncate text-ink-500">{user.email}</div></div>
      <MenuItem icon={Cloud} onClick={() => navigate('/dashboards?tab=cloud')}>My cloud dashboards</MenuItem>
      <MenuItem icon={LogOut} onClick={async () => { await signOut(); toast('Signed out'); navigate('/'); }}>Sign out</MenuItem>
    </Dropdown>
  );
}

function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[360px] max-w-[calc(100vw-2rem)] flex-col gap-2 no-print">
      {toasts.map((t) => {
        const Icon = t.type === 'error' ? AlertTriangle : t.type === 'warning' ? AlertTriangle : t.type === 'info' ? Info : CheckCircle2;
        return (
          <div key={t.id} className="pointer-events-auto flex animate-fadeIn items-start gap-2.5 rounded-xl border border-ink-200 bg-white p-3 text-sm shadow-pop dark:border-ink-700 dark:bg-ink-850" role="status">
            <Icon className={cx('mt-0.5 h-4 w-4 flex-shrink-0', t.type === 'error' ? 'text-red-500' : t.type === 'warning' ? 'text-amber-500' : t.type === 'info' ? 'text-brand-500' : 'text-emerald-500')} />
            <span className="flex-1 text-ink-700 dark:text-ink-200">{t.message}</span>
            <button type="button" onClick={() => dismissToast(t.id)} className="text-ink-400 hover:text-ink-700" aria-label="Dismiss"><X className="h-4 w-4" /></button>
          </div>
        );
      })}
    </div>
  );
}

export default function Layout() {
  const { settings, updateSettings, dark, datasets, activeDataset, setActiveDatasetId } = useApp();
  const { enabled: cloudOn } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const collapsed = settings.sidebarCollapsed;
  const location = useLocation();
  const navigate = useNavigate();
  const fullBleed = location.pathname.startsWith('/builder');
  const mainRef = useRef(null);
  useEffect(() => { if (mainRef.current) mainRef.current.scrollTop = 0; }, [location.pathname]);

  const nextTheme = settings.theme === 'light' ? 'dark' : settings.theme === 'dark' ? 'system' : 'light';
  const ThemeIcon = settings.theme === 'system' ? Monitor : dark ? Moon : Sun;

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className={cx('flex h-16 items-center border-b border-ink-100 dark:border-ink-800', collapsed ? 'justify-center px-2' : 'px-5')}>
        <button type="button" onClick={() => navigate('/')}><Logo collapsed={collapsed} /></button>
      </div>
      <div className="flex-1 space-y-0.5 overflow-y-auto p-3">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setMobileOpen(false)}
            className={({ isActive }) => cx('group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all', collapsed && 'justify-center px-0', isActive ? 'bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-md shadow-brand-500/20' : 'text-ink-600 hover:bg-ink-100 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-ink-800 dark:hover:text-white')}
            title={collapsed ? n.label : undefined}>
            <n.icon className="h-[18px] w-[18px] flex-shrink-0" />
            {!collapsed && <span className="truncate">{n.label}</span>}
          </NavLink>
        ))}
      </div>
      <div className="border-t border-ink-100 p-3 dark:border-ink-800">
        {!collapsed && (
          <div className="mb-2 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0" />
            <span>{cloudOn ? 'Private by default. Data leaves this browser only when you save a dashboard to your cloud.' : '100% private. Your data never leaves this browser.'}</span>
          </div>
        )}
        <button type="button" onClick={() => updateSettings({ sidebarCollapsed: !collapsed })} className="hidden w-full items-center justify-center gap-2 rounded-lg py-2 text-xs text-ink-500 hover:bg-ink-100 dark:hover:bg-ink-800 lg:flex">
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <><ChevronLeft className="h-4 w-4" />Collapse</>}
        </button>
      </div>
    </nav>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-ink-50 dark:bg-ink-950">
      <aside className={cx('hidden flex-shrink-0 border-r border-ink-200/70 bg-white transition-all duration-200 dark:border-ink-800 dark:bg-ink-900 lg:block', collapsed ? 'w-[72px]' : 'w-64')}>{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink-950/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 animate-fadeIn bg-white dark:bg-ink-900">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-header relative z-30 flex h-16 flex-shrink-0 items-center gap-3 border-b border-ink-200/70 bg-white/80 px-4 backdrop-blur dark:border-ink-800 dark:bg-ink-900/80 sm:px-6">
          <button type="button" className="rounded-lg p-2 text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <div className="lg:hidden"><Logo collapsed /></div>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {datasets.length > 0 && (
              <div className="flex min-w-0 items-center gap-2">
                <Database className="hidden h-4 w-4 flex-shrink-0 text-ink-400 sm:block" />
                <Select className="max-w-[260px] py-1.5 text-xs sm:text-sm" value={activeDataset?.id || ''} onChange={(id) => setActiveDatasetId(id)} options={datasets.map((d) => ({ value: d.id, label: `${d.name} (${d.rows.length.toLocaleString()} rows)` }))} aria-label="Active dataset" />
              </div>
            )}
          </div>
          <button type="button" onClick={() => updateSettings({ theme: nextTheme })} className="tip tip-below flex h-9 w-9 items-center justify-center rounded-lg text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-ink-800" data-tip={`Theme: ${settings.theme} (click for ${nextTheme})`} aria-label="Toggle theme">
            <ThemeIcon className="h-[18px] w-[18px]" />
          </button>
          <UserMenu />
        </header>
        <main ref={mainRef} className={cx('min-h-0 flex-1 overflow-y-auto print-full', fullBleed ? '' : 'p-4 sm:p-6 lg:p-8')}>
          <div className={cx(fullBleed ? 'h-full' : 'mx-auto max-w-[1440px] animate-fadeIn')} key={location.pathname}>
            <Outlet />
          </div>
        </main>
      </div>
      <Toasts />
    </div>
  );
}
