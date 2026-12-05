// Share a cloud dashboard: public link toggle + per-person access (viewer / editor).
import { useEffect, useState } from 'react';
import { Link2, Copy, Globe, Lock, UserPlus, Trash2, Users, Eye, Pencil, Crown } from 'lucide-react';
import { Modal, Button, Input, Select, Toggle, Badge, Spinner } from './ui';
import { listShares, addShare, removeShare, setPublic, getPublicFlag, shareUrl } from '../services/cloud';
import { useApp } from '../store/AppContext';

const ROLE_OPTIONS = [{ value: 'viewer', label: 'Can view' }, { value: 'editor', label: 'Can edit' }];

export default function ShareModal({ open, onClose, cloud, onPublicChange }) {
  const { toast } = useApp();
  const isOwner = cloud?.role === 'owner';
  const [shares, setShares] = useState([]);
  const [isPublic, setIsPublic] = useState(!!cloud?.isPublic);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('viewer');
  const [busy, setBusy] = useState(false);
  const url = cloud?.id ? shareUrl(cloud.id) : '';

  useEffect(() => {
    if (!open || !cloud?.id) return;
    let alive = true;
    setLoading(true);
    Promise.all([isOwner ? listShares(cloud.id) : Promise.resolve([]), getPublicFlag(cloud.id)])
      .then(([s, p]) => { if (alive) { setShares(s); setIsPublic(p); } })
      .catch((e) => toast(e.message, 'error', 6000))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [open, cloud?.id, isOwner, toast]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { window.prompt('Copy this link:', url); }
  };

  const add = async (e) => {
    e?.preventDefault();
    setBusy(true);
    try {
      await addShare(cloud.id, email, role);
      setShares(await listShares(cloud.id));
      toast(`${email.trim()} can now ${role === 'editor' ? 'edit' : 'view'} this dashboard`);
      setEmail('');
    } catch (err) { toast(err.message, 'error', 6000); } finally { setBusy(false); }
  };

  const changeRole = async (s, r) => {
    try { await addShare(cloud.id, s.email, r); setShares((list) => list.map((x) => (x.email === s.email ? { ...x, role: r } : x))); } catch (err) { toast(err.message, 'error', 6000); }
  };
  const remove = async (s) => {
    try { await removeShare(cloud.id, s.email); setShares((list) => list.filter((x) => x.email !== s.email)); toast(`Access removed for ${s.email}`); } catch (err) { toast(err.message, 'error', 6000); }
  };
  const togglePublic = async (v) => {
    try { await setPublic(cloud.id, v); setIsPublic(v); onPublicChange?.(v); toast(v ? 'Anyone with the link can now view' : 'Only invited people can open the link'); } catch (err) { toast(err.message, 'error', 6000); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Share dashboard" subtitle={isOwner ? 'Choose who can open this dashboard and what they can do.' : `Owner: ${cloud?.ownerEmail || '—'}`} size="md"
      footer={<Button onClick={onClose}>Done</Button>}>
      <div className="space-y-5">
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-ink-600 dark:text-ink-300"><Link2 className="h-3.5 w-3.5" />Dashboard link</div>
          <div className="flex gap-2">
            <Input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Share link" className="font-mono text-xs" />
            <Button variant="secondary" icon={Copy} onClick={copy}>Copy</Button>
          </div>
          <p className="mt-1.5 text-xs text-ink-500">
            {isPublic ? 'Anyone who has this link can view the dashboard and its data (no login needed).' : 'Only people invited below can open this link, after they sign in with that email.'}
          </p>
        </div>

        {isOwner && (
          <div className="rounded-xl border border-ink-200 p-3 dark:border-ink-700">
            <Toggle checked={isPublic} onChange={togglePublic}
              label={<span className="flex items-center gap-1.5">{isPublic ? <Globe className="h-4 w-4 text-amber-500" /> : <Lock className="h-4 w-4 text-emerald-500" />}Anyone with the link can view</span>}
              description="Turn on only for data that is safe to share outside your team. Viewers can never edit." />
          </div>
        )}

        {isOwner ? (
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Users className="h-4 w-4 text-brand-500" />People with access</div>
            <form onSubmit={add} className="mb-3 flex flex-wrap gap-2">
              <Input type="email" className="min-w-[180px] flex-1" placeholder="colleague@company.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email to invite" />
              <Select className="w-32" value={role} onChange={setRole} options={ROLE_OPTIONS} aria-label="Access level" />
              <Button type="submit" icon={UserPlus} loading={busy} disabled={!email.trim() || busy}>Add</Button>
            </form>
            {loading ? <Spinner label="Loading…" /> : (
              <ul className="divide-y divide-ink-100 rounded-xl border border-ink-200 dark:divide-ink-800 dark:border-ink-700">
                <li className="flex items-center gap-2 p-2.5 text-sm"><Crown className="h-4 w-4 text-amber-500" /><span className="flex-1 truncate">{cloud.ownerEmail || 'You'}</span><Badge color="amber">Owner</Badge></li>
                {shares.map((s) => (
                  <li key={s.email} className="flex items-center gap-2 p-2.5 text-sm">
                    {s.role === 'editor' ? <Pencil className="h-4 w-4 text-brand-500" /> : <Eye className="h-4 w-4 text-ink-400" />}
                    <span className="min-w-0 flex-1 truncate">{s.email}</span>
                    <Select className="w-32 py-1 text-xs" value={s.role} onChange={(r) => changeRole(s, r)} options={ROLE_OPTIONS} aria-label={`Access for ${s.email}`} />
                    <button type="button" className="rounded p-1 text-ink-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40" onClick={() => remove(s)} aria-label={`Remove ${s.email}`}><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
                {!shares.length && <li className="p-2.5 text-xs text-ink-500">Nobody else yet. Add an email above, then send them the link.</li>}
              </ul>
            )}
            <p className="mt-2 text-xs text-ink-500"><b>Can view</b>: open, filter and export. <b>Can edit</b>: also change visuals and layout. Only you (the owner) can share, make public or delete.</p>
          </div>
        ) : (
          <p className="rounded-xl bg-ink-50 p-3 text-sm text-ink-600 dark:bg-ink-900 dark:text-ink-300">You have <b>{cloud?.role === 'editor' ? 'edit' : 'view'}</b> access. Only the owner can invite people or change access.</p>
        )}
      </div>
    </Modal>
  );
}
