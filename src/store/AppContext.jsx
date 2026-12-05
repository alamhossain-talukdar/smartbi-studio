// Global application state: datasets, dashboards, settings, toasts. Persistence is 100% local.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { datasetStore, loadJson, saveJson, KEYS } from '../services/storage';
import { materialize, toStorable } from '../services/datasetModel';
import { profileDataset } from '../utils/profiler';
import { analyzeDataset } from '../engine/recommendations';
import { uid } from '../utils/format';

const AppContext = createContext(null);

const DEFAULT_SETTINGS = {
  theme: 'system',
  persistData: true,
  palette: 'smartbi',
  currency: 'BDT',
  rowsPerPage: 25,
  autoSave: true,
  sidebarCollapsed: false,
};

export function AppProvider({ children }) {
  const [settings, setSettings] = useState(() => ({ ...DEFAULT_SETTINGS, ...loadJson(KEYS.settings, {}) }));
  const [datasets, setDatasets] = useState([]);
  const [activeDatasetId, setActiveDatasetIdState] = useState(() => loadJson(KEYS.activeDataset, null));
  const [dashboards, setDashboards] = useState(() => loadJson(KEYS.dashboards, []));
  const [connections, setConnections] = useState(() => loadJson(KEYS.connections, []));
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  // ---------- theme
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return undefined;
    const fn = (e) => setSystemDark(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  const dark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  useEffect(() => { saveJson(KEYS.settings, settings); }, [settings]);
  useEffect(() => { saveJson(KEYS.dashboards, dashboards); }, [dashboards]);
  useEffect(() => { saveJson(KEYS.connections, connections); }, [connections]);
  useEffect(() => { saveJson(KEYS.activeDataset, activeDatasetId); }, [activeDatasetId]);

  // ---------- toasts
  const toast = useCallback((message, type = 'success', timeout = 3500) => {
    const id = uid('t');
    setToasts((t) => [...t, { id, message, type }]);
    if (timeout) setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), timeout);
  }, []);
  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // ---------- load persisted datasets
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!settings.persistData) { setLoading(false); return; }
      try {
        const stored = await datasetStore.getAll();
        if (cancelled) return;
        const restored = stored.map((s) => materialize(s));
        restored.sort((a, b) => (a.source?.importedAt || 0) - (b.source?.importedAt || 0));
        setDatasets(restored);
      } catch (e) {
        console.warn('Could not restore datasets', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistDataset = useCallback(async (ds) => {
    if (!settings.persistData) return;
    try { await datasetStore.put(toStorable(ds)); } catch (e) {
      toast('Browser storage is full — the dataset is available for this session only. Export your work or clear old datasets.', 'warning', 7000);
    }
  }, [settings.persistData, toast]);

  // ---------- dataset actions
  const addDatasets = useCallback((list, { activate = true } = {}) => {
    setDatasets((prev) => [...prev, ...list]);
    list.forEach((d) => persistDataset(d));
    if (activate && list.length) setActiveDatasetIdState(list[0].id);
  }, [persistDataset]);

  const updateDataset = useCallback((ds) => {
    setDatasets((prev) => prev.map((d) => (d.id === ds.id ? ds : d)));
    persistDataset(ds);
  }, [persistDataset]);

  const removeDataset = useCallback(async (id) => {
    setDatasets((prev) => prev.filter((d) => d.id !== id));
    setActiveDatasetIdState((cur) => (cur === id ? null : cur));
    try { await datasetStore.remove(id); } catch { /* ignore */ }
  }, []);

  const replaceDataset = useCallback((oldId, ds) => {
    const next = { ...ds, id: oldId };
    setDatasets((prev) => prev.map((d) => (d.id === oldId ? next : d)));
    persistDataset(next);
    return next;
  }, [persistDataset]);

  // insert or replace by id (used for datasets that come from the cloud)
  const upsertDataset = useCallback((ds) => {
    setDatasets((prev) => (prev.some((d) => d.id === ds.id) ? prev.map((d) => (d.id === ds.id ? ds : d)) : [...prev, ds]));
    persistDataset(ds);
  }, [persistDataset]);

  const setActiveDatasetId = useCallback((id) => setActiveDatasetIdState(id), []);

  const activeDataset = useMemo(() => datasets.find((d) => d.id === activeDatasetId) || datasets[datasets.length - 1] || null, [datasets, activeDatasetId]);

  // profile + analysis cache by id:version
  const cache = useRef(new Map());
  const getAnalysis = useCallback((ds) => {
    if (!ds) return null;
    const key = `${ds.id}:${ds.version}:${ds.rows.length}`;
    if (!cache.current.has(key)) {
      const profile = profileDataset(ds.rows, ds.columns);
      let analysis = null;
      try { analysis = analyzeDataset(ds, profile); } catch (e) { console.error(e); analysis = { error: e.message, recommendations: [], kpis: [], insights: [], anomalies: [], meta: [], roles: { measures: [], dimensions: [], dates: [], ids: [] } }; }
      cache.current.set(key, { profile, analysis });
    }
    return cache.current.get(key);
  }, []);

  // ---------- dashboards
  const createDashboard = useCallback((partial = {}) => {
    const d = {
      id: uid('db'),
      name: partial.name || `Dashboard ${dashboards.length + 1}`,
      description: partial.description || '',
      datasetId: partial.datasetId ?? activeDataset?.id ?? null,
      widgets: partial.widgets || [],
      layout: partial.layout || [],
      filters: partial.filters || { values: {}, dateRange: null, search: '' },
      filterFields: partial.filterFields || null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setDashboards((prev) => [...prev, d]);
    return d;
  }, [dashboards.length, activeDataset]);

  const updateDashboard = useCallback((id, patch) => {
    setDashboards((prev) => prev.map((d) => (d.id === id ? { ...d, ...(typeof patch === 'function' ? patch(d) : patch), updatedAt: Date.now() } : d)));
  }, []);

  const upsertDashboard = useCallback((d) => {
    setDashboards((prev) => (prev.some((x) => x.id === d.id) ? prev.map((x) => (x.id === d.id ? d : x)) : [...prev, d]));
  }, []);

  const deleteDashboard = useCallback((id) => setDashboards((prev) => prev.filter((d) => d.id !== id)), []);

  const duplicateDashboard = useCallback((id) => {
    let copy = null;
    setDashboards((prev) => {
      const src = prev.find((d) => d.id === id);
      if (!src) return prev;
      const idMap = {};
      const widgets = src.widgets.map((w) => { const nid = uid('w'); idMap[w.id] = nid; return { ...w, id: nid }; });
      const layout = src.layout.map((l) => ({ ...l, i: idMap[l.i] || l.i }));
      const { cloud: _cloud, ...plain } = JSON.parse(JSON.stringify(src));
      copy = { ...plain, widgets, layout, id: uid('db'), name: `${src.name} (copy)`, createdAt: Date.now(), updatedAt: Date.now() };
      return [...prev, copy];
    });
    return copy;
  }, []);

  const importDashboard = useCallback((d) => {
    const { cloud: _cloud, ...plain } = d;
    const copy = { ...plain, id: uid('db'), createdAt: Date.now(), updatedAt: Date.now() };
    setDashboards((prev) => [...prev, copy]);
    return copy;
  }, []);

  // ---------- connections (Google Sheets links)
  const saveConnection = useCallback((c) => {
    setConnections((prev) => [{ id: uid('cn'), ...c, lastSync: Date.now() }, ...prev.filter((p) => p.url !== c.url)].slice(0, 20));
  }, []);
  const removeConnection = useCallback((id) => setConnections((prev) => prev.filter((c) => c.id !== id)), []);

  // ---------- privacy
  const clearAllData = useCallback(async () => {
    try { await datasetStore.clear(); } catch { /* ignore */ }
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
    setDatasets([]);
    setDashboards([]);
    setConnections([]);
    setActiveDatasetIdState(null);
    cache.current.clear();
    setSettings({ ...DEFAULT_SETTINGS });
  }, []);

  const clearDatasets = useCallback(async () => {
    try { await datasetStore.clear(); } catch { /* ignore */ }
    setDatasets([]);
    setActiveDatasetIdState(null);
    cache.current.clear();
  }, []);

  const updateSettings = useCallback(async (patch) => {
    setSettings((s) => ({ ...s, ...patch }));
    if (patch.persistData === false) { try { await datasetStore.clear(); } catch { /* ignore */ } }
    if (patch.persistData === true) { datasets.forEach((d) => datasetStore.put(toStorable(d)).catch(() => {})); }
  }, [datasets]);

  const value = {
    settings, updateSettings, dark,
    datasets, addDatasets, updateDataset, removeDataset, replaceDataset, upsertDataset, activeDataset, setActiveDatasetId, getAnalysis, loading,
    dashboards, createDashboard, updateDashboard, upsertDashboard, deleteDashboard, duplicateDashboard, importDashboard, setDashboards,
    connections, saveConnection, removeConnection,
    clearAllData, clearDatasets,
    toasts, toast, dismissToast,
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

/** Convenience hook: active dataset + its profile/analysis */
export function useActiveData() {
  const { activeDataset, getAnalysis } = useApp();
  const res = useMemo(() => (activeDataset ? getAnalysis(activeDataset) : null), [activeDataset, getAnalysis]);
  return { dataset: activeDataset, profile: res?.profile || null, analysis: res?.analysis || null };
}
