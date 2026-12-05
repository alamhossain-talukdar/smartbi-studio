// Login state for the optional cloud mode. When cloud is not configured, `enabled` is false and the
// app behaves exactly like the local-only version.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as cloud from '../services/cloud';
import { useApp } from './AppContext';

const AuthContext = createContext(null);

const toUser = (session) => {
  const u = session?.user;
  if (!u) return null;
  return { id: u.id, email: (u.email || '').toLowerCase(), name: u.user_metadata?.full_name || (u.email || '').split('@')[0] };
};

export function AuthProvider({ children }) {
  const enabled = cloud.isCloudConfigured();
  const { dashboards, datasets, deleteDashboard, removeDataset } = useApp();
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!enabled);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    if (!enabled) return undefined;
    let unsub = () => {};
    let alive = true;
    cloud.getSession()
      .then((s) => { if (alive) setSession(s); })
      .catch((e) => console.warn('Auth init failed', e))
      .finally(() => { if (alive) setReady(true); });
    cloud.onAuthChange((s, event) => {
      if (!alive) return;
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
    }).then((fn) => { unsub = fn; }).catch(() => {});
    return () => { alive = false; unsub(); };
  }, [enabled]);

  const user = useMemo(() => toUser(session), [session]);

  const signIn = useCallback(async (args) => { const s = await cloud.signIn(args); setSession(s); return s; }, []);
  const signUp = useCallback(async (args) => { const r = await cloud.signUp(args); if (r.session) setSession(r.session); return r; }, []);
  // On sign-out, forget copies of other people's dashboards (and their data) kept in this browser.
  const signOut = useCallback(async () => {
    try { await cloud.signOut(); } finally {
      setSession(null);
      const foreign = dashboards.filter((d) => d.cloud && d.cloud.role !== 'owner');
      foreign.forEach((d) => deleteDashboard(d.id));
      const keep = new Set(dashboards.filter((d) => !foreign.includes(d)).map((d) => d.datasetId));
      datasets.filter((ds) => ds.source?.type === 'cloud' && !keep.has(ds.id)).forEach((ds) => removeDataset(ds.id));
    }
  }, [dashboards, datasets, deleteDashboard, removeDataset]);

  const value = { enabled, ready, user, signIn, signUp, signOut, recovery, setRecovery, resetPassword: cloud.resetPassword, updatePassword: cloud.updatePassword };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
