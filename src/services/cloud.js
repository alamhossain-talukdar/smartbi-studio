// Optional cloud layer (Supabase free tier): login, dashboards saved to the cloud, sharing and permissions.
// When window.SMARTBI_CONFIG has no Supabase URL/key the app stays 100% local and none of this runs.

import { createDataset, materialize } from './datasetModel';

const MAX_DATASET_BYTES = 20 * 1024 * 1024;

export function cloudConfig() {
  const c = (typeof window !== 'undefined' && window.SMARTBI_CONFIG) || {};
  return { url: String(c.supabaseUrl || '').trim().replace(/\/+$/, ''), key: String(c.supabaseAnonKey || '').trim() };
}

export function isCloudConfigured() {
  if (typeof window !== 'undefined' && window.__SMARTBI_CLOUD_MOCK__) return true;
  const { url, key } = cloudConfig();
  return /^https:\/\/.+/.test(url) && key.length > 20;
}

let clientPromise = null;
export function getClient() {
  if (typeof window !== 'undefined' && window.__SMARTBI_CLOUD_MOCK__) return Promise.resolve(window.__SMARTBI_CLOUD_MOCK__);
  if (!isCloudConfigured()) return Promise.reject(new Error('Cloud is not configured. Add your Supabase URL and anon key to smartbi-config.js.'));
  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js').then(({ createClient }) => {
      const { url, key } = cloudConfig();
      return createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'smartbi.auth' } });
    });
  }
  return clientPromise;
}

const fail = (error, fallback) => {
  if (!error) return;
  const msg = error.message || fallback || 'Cloud request failed';
  if (/Failed to fetch|NetworkError/i.test(msg)) throw new Error('Cannot reach the cloud server. Check your internet connection.');
  if (/JWT|token/i.test(msg) && /expired|invalid/i.test(msg)) throw new Error('Your session expired. Please sign in again.');
  if (/relation .* does not exist|schema cache/i.test(msg)) throw new Error('The cloud database is not set up yet. Run supabase/setup.sql in your Supabase project (see README).');
  throw new Error(msg);
};

// ------------------------------------------------------------------ auth
export async function getSession() {
  const sb = await getClient();
  const { data, error } = await sb.auth.getSession();
  fail(error);
  return data.session || null;
}

export async function onAuthChange(cb) {
  const sb = await getClient();
  const { data } = sb.auth.onAuthStateChange((event, session) => cb(session || null, event));
  return () => data?.subscription?.unsubscribe?.();
}

export async function signUp({ email, password, fullName }) {
  const sb = await getClient();
  const { data, error } = await sb.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { data: { full_name: fullName || '' }, emailRedirectTo: window.location.href.split('#')[0] },
  });
  fail(error);
  return { session: data.session, needsConfirmation: !data.session };
}

export async function signIn({ email, password }) {
  const sb = await getClient();
  const { data, error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error && /Email not confirmed/i.test(error.message)) throw new Error('Please confirm your email first — open the link we sent to your inbox.');
  if (error && /Invalid login credentials/i.test(error.message)) throw new Error('Wrong email or password.');
  fail(error);
  return data.session;
}

export async function signOut() {
  const sb = await getClient();
  await sb.auth.signOut();
}

export async function resetPassword(email) {
  const sb = await getClient();
  const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.href.split('#')[0]}#/login?reset=1` });
  fail(error);
}

export async function updatePassword(password) {
  const sb = await getClient();
  const { error } = await sb.auth.updateUser({ password });
  fail(error);
}

// ------------------------------------------------------------------ dashboards
const dashConfig = (d) => ({ widgets: d.widgets, layout: d.layout, filters: d.filters, filterFields: d.filterFields || null, description: d.description || '' });

/**
 * Upload (create or update) a local dashboard and its dataset.
 * Returns the `cloud` descriptor to store on the local dashboard.
 */
export async function saveDashboardToCloud(dashboard, dataset, user) {
  const sb = await getClient();
  if (!user) throw new Error('Sign in to save dashboards to the cloud.');
  const cloud = dashboard.cloud || {};
  let datasetId = cloud.datasetId || null;
  const datasetChanged = dataset && (!datasetId || cloud.datasetVersion !== `${dataset.id}:${dataset.version}`);
  if (dataset && datasetChanged) {
    const payload = {
      name: dataset.name,
      columns: dataset.columns.map((c) => ({ name: c.name, type: c.type })),
      rows: dataset.rows,
      row_count: dataset.rows.length,
    };
    const size = JSON.stringify(payload.rows).length;
    if (size > MAX_DATASET_BYTES) throw new Error(`This dataset is too large to save to the cloud (${(size / 1048576).toFixed(1)} MB, limit 20 MB). Remove unused columns or rows first.`);
    // keep using the same cloud dataset only if this dashboard already pointed at it and the local dataset is the same one
    const sameSource = datasetId && cloud.localDatasetId === dataset.id;
    if (sameSource) {
      const { error } = await sb.from('datasets').update(payload).eq('id', datasetId);
      fail(error);
    } else {
      const { data, error } = await sb.from('datasets').insert(payload).select('id').single();
      fail(error);
      datasetId = data.id;
    }
  }
  const row = { name: dashboard.name, config: dashConfig(dashboard), dataset_id: datasetId };
  let id = cloud.id;
  if (id) {
    const { data, error } = await sb.from('dashboards').update(row).eq('id', id).select('id');
    fail(error);
    if (!data || !data.length) throw new Error('You do not have permission to edit this cloud dashboard (view-only access).');
  } else {
    const { data, error } = await sb.from('dashboards').insert({ ...row, owner_email: user.email }).select('id').single();
    fail(error);
    id = data.id;
  }
  return {
    ...cloud,
    id,
    role: cloud.role || 'owner',
    datasetId,
    localDatasetId: dataset ? dataset.id : cloud.localDatasetId,
    datasetVersion: dataset ? `${dataset.id}:${dataset.version}` : cloud.datasetVersion,
    syncedAt: Date.now(),
    ownerEmail: cloud.ownerEmail || user.email,
  };
}

/** Owned + shared-with-me dashboards (metadata only). */
export async function listCloudDashboards(user) {
  const sb = await getClient();
  const email = user.email.toLowerCase();
  const [{ data: mine, error: e1 }, { data: shares, error: e2 }] = await Promise.all([
    sb.from('dashboards').select('id,name,owner_id,owner_email,is_public,updated_at,dataset_id').eq('owner_id', user.id).order('updated_at', { ascending: false }),
    sb.from('dashboard_shares').select('dashboard_id,role,email').eq('email', email),
  ]);
  fail(e1); fail(e2);
  let shared = [];
  if (shares && shares.length) {
    const { data, error } = await sb.from('dashboards').select('id,name,owner_id,owner_email,is_public,updated_at,dataset_id').in('id', shares.map((s) => s.dashboard_id));
    fail(error);
    const roleOf = Object.fromEntries(shares.map((s) => [s.dashboard_id, s.role]));
    shared = (data || []).filter((d) => d.owner_id !== user.id).map((d) => ({ ...d, role: roleOf[d.id] }));
  }
  return { mine: (mine || []).map((d) => ({ ...d, role: 'owner' })), shared };
}

/** Full dashboard + dataset, with the current user's role. */
export async function fetchCloudDashboard(id, user) {
  const sb = await getClient();
  const { data: row, error } = await sb.from('dashboards').select('*').eq('id', id).maybeSingle();
  fail(error);
  if (!row) return { notFound: true };
  let role = 'viewer';
  if (user && row.owner_id === user.id) role = 'owner';
  else if (user) {
    const { data: s } = await sb.from('dashboard_shares').select('role').eq('dashboard_id', id).eq('email', user.email.toLowerCase()).maybeSingle();
    if (s) role = s.role;
  }
  let dataset = null;
  if (row.dataset_id) {
    const { data, error: e2 } = await sb.from('datasets').select('*').eq('id', row.dataset_id).maybeSingle();
    fail(e2);
    dataset = data;
  }
  return { row, dataset, role };
}

export async function deleteCloudDashboard(id) {
  const sb = await getClient();
  const { data, error } = await sb.from('dashboards').delete().eq('id', id).select('id,dataset_id');
  fail(error);
  if (!data || !data.length) throw new Error('Only the owner can delete this cloud dashboard.');
  const dsId = data[0].dataset_id;
  if (dsId) {
    // delete the dataset too when no other dashboard uses it (RLS: only the owner can)
    const { data: others } = await sb.from('dashboards').select('id').eq('dataset_id', dsId).limit(1);
    if (!others || !others.length) await sb.from('datasets').delete().eq('id', dsId);
  }
}

// ------------------------------------------------------------------ sharing & permissions
export async function listShares(id) {
  const sb = await getClient();
  const { data, error } = await sb.from('dashboard_shares').select('email,role,created_at').eq('dashboard_id', id).order('created_at');
  fail(error);
  return data || [];
}

export async function addShare(id, email, role = 'viewer') {
  const sb = await getClient();
  const clean = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new Error('Enter a valid email address.');
  const { error } = await sb.from('dashboard_shares').upsert({ dashboard_id: id, email: clean, role }, { onConflict: 'dashboard_id,email' });
  fail(error);
}

export async function removeShare(id, email) {
  const sb = await getClient();
  const { error } = await sb.from('dashboard_shares').delete().eq('dashboard_id', id).eq('email', email);
  fail(error);
}

export async function setPublic(id, isPublic) {
  const sb = await getClient();
  const { error } = await sb.from('dashboards').update({ is_public: isPublic }).eq('id', id);
  fail(error);
}

export async function getPublicFlag(id) {
  const sb = await getClient();
  const { data, error } = await sb.from('dashboards').select('is_public').eq('id', id).maybeSingle();
  fail(error);
  return !!data?.is_public;
}

export function shareUrl(id) {
  return `${window.location.origin}${window.location.pathname}#/d/${id}`;
}

// ------------------------------------------------------------------ cloud → local
/**
 * Turn a fetched cloud dashboard into a local dataset + local dashboard (upsert), so the normal
 * builder can render it. Returns { dataset, dashboard } (dataset may be null).
 */
export async function materializeCloudDashboard({ row, dataset: dsRow, role }, { datasets, dashboards }) {
  let dataset = null;
  if (dsRow) {
    const localId = `cloud_${dsRow.id}`;
    const stamp = String(dsRow.updated_at || '');
    const existing = datasets.find((d) => d.id === localId);
    if (existing && existing.source?.cloudUpdatedAt === stamp) dataset = existing;
    else {
      const headers = (dsRow.columns || []).map((c) => c.name);
      const typeOverrides = Object.fromEntries((dsRow.columns || []).filter((c) => c.type).map((c) => [c.name, c.type]));
      const base = createDataset({ name: dsRow.name, headers, rows: dsRow.rows || [], source: { type: 'cloud', cloudDatasetId: dsRow.id, cloudUpdatedAt: stamp } });
      dataset = materialize({ ...base, id: localId, typeOverrides, version: (existing?.version || 0) + 1 });
    }
  }
  const cfg = row.config || {};
  const local = dashboards.find((d) => d.cloud?.id === row.id);
  const dashboard = {
    ...(local || {}),
    id: local?.id || `dbc_${row.id.slice(0, 8)}${Date.now().toString(36)}`,
    name: row.name,
    description: cfg.description || '',
    datasetId: dataset ? dataset.id : null,
    widgets: cfg.widgets || [],
    layout: cfg.layout || [],
    filters: cfg.filters || { values: {}, dateRange: null, search: '' },
    filterFields: cfg.filterFields || null,
    createdAt: local?.createdAt || Date.parse(row.created_at) || Date.now(),
    updatedAt: Date.now(),
    cloud: {
      id: row.id,
      role,
      datasetId: row.dataset_id || null,
      localDatasetId: dataset ? dataset.id : null,
      datasetVersion: dataset ? `${dataset.id}:${dataset.version}` : null,
      ownerEmail: row.owner_email || '',
      isPublic: !!row.is_public,
      remoteUpdatedAt: row.updated_at,
      syncedAt: Date.now(),
    },
  };
  return { dataset, dashboard, isNewDataset: dataset && !datasets.some((d) => d.id === dataset.id) };
}
