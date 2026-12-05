import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, KeyRound, Mail, Lock, User, CloudOff, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../store/AuthContext';
import { useApp } from '../store/AppContext';
import { Button, Card, Input, EmptyState } from '../components/ui';

function useNext() {
  const { search } = useLocation();
  const next = new URLSearchParams(search).get('next') || '/dashboards';
  return next.startsWith('/') ? next : '/dashboards';
}

export default function Login() {
  const { enabled, user, signIn, signUp, resetPassword, updatePassword, recovery, setRecovery } = useAuth();
  const { toast } = useApp();
  const navigate = useNavigate();
  const next = useNext();
  const [mode, setMode] = useState('signin'); // signin | signup | forgot
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => { if (user && !recovery) navigate(next, { replace: true }); }, [user, recovery, next, navigate]);

  if (!enabled) {
    return (
      <EmptyState icon={CloudOff} title="Login is not switched on yet"
        text="This copy of SmartBI Studio runs in local mode (everything stays in this browser). To enable login, sharing and cloud dashboards, add your free Supabase URL and anon key to smartbi-config.js — see the README."
        action={<Button onClick={() => navigate('/')}>Back to Home</Button>} />
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setNotice('');
    setBusy(true);
    try {
      if (recovery) {
        if (form.password.length < 6) throw new Error('Password must be at least 6 characters.');
        await updatePassword(form.password);
        setRecovery(false);
        toast('Password changed');
        navigate(next, { replace: true });
      } else if (mode === 'signin') {
        await signIn({ email: form.email, password: form.password });
        toast('Signed in');
      } else if (mode === 'signup') {
        if (form.password.length < 6) throw new Error('Password must be at least 6 characters.');
        const r = await signUp({ email: form.email, password: form.password, fullName: form.name });
        if (r.needsConfirmation) { setNotice(`Account created. We sent a confirmation link to ${form.email.trim()} — open it, then sign in here.`); setMode('signin'); }
        else toast('Account created — you are signed in');
      } else {
        await resetPassword(form.email);
        setNotice('If this email has an account, a password-reset link is on its way.');
      }
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const title = recovery ? 'Choose a new password' : mode === 'signin' ? 'Sign in to SmartBI Studio' : mode === 'signup' ? 'Create your free account' : 'Reset your password';
  return (
    <div className="mx-auto mt-4 max-w-md sm:mt-10">
      <Card className="p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-violet-500 text-white shadow-md">
            {mode === 'signup' ? <UserPlus className="h-6 w-6" /> : mode === 'forgot' || recovery ? <KeyRound className="h-6 w-6" /> : <LogIn className="h-6 w-6" />}
          </div>
          <h1 className="text-xl font-bold text-ink-900 dark:text-white">{title}</h1>
          <p className="mt-1 text-sm text-ink-500">Sign in to open your dashboards from any browser and share them with your team.</p>
        </div>
        <form onSubmit={submit} className="space-y-3" noValidate>
          {mode === 'signup' && !recovery && (
            <label className="block"><span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-ink-600 dark:text-ink-300"><User className="h-3.5 w-3.5" />Full name</span>
              <Input value={form.name} onChange={set('name')} placeholder="e.g. Rahim Uddin" autoComplete="name" /></label>
          )}
          {!recovery && (
            <label className="block"><span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-ink-600 dark:text-ink-300"><Mail className="h-3.5 w-3.5" />Email</span>
              <Input type="email" name="email" value={form.email} onChange={set('email')} placeholder="you@company.com" autoComplete="email" required /></label>
          )}
          {(mode !== 'forgot' || recovery) && (
            <label className="block"><span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-ink-600 dark:text-ink-300"><Lock className="h-3.5 w-3.5" />{recovery ? 'New password' : 'Password'}</span>
              <Input type="password" name="password" value={form.password} onChange={set('password')} placeholder={mode === 'signup' || recovery ? 'At least 6 characters' : ''} autoComplete={mode === 'signin' && !recovery ? 'current-password' : 'new-password'} required /></label>
          )}
          {error && <div className="rounded-lg bg-red-50 p-2.5 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300" role="alert">{error}</div>}
          {notice && <div className="flex gap-2 rounded-lg bg-emerald-50 p-2.5 text-sm text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" role="status"><CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />{notice}</div>}
          <Button type="submit" className="w-full justify-center" loading={busy} disabled={busy}>
            {recovery ? 'Save new password' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
          </Button>
        </form>
        {!recovery && (
          <div className="mt-5 space-y-2 text-center text-sm">
            {mode === 'signin' && <>
              <div>New here? <button type="button" className="font-medium text-brand-600 hover:underline dark:text-brand-300" onClick={() => { setMode('signup'); setError(''); }}>Create an account</button></div>
              <button type="button" className="text-xs text-ink-500 hover:underline" onClick={() => { setMode('forgot'); setError(''); }}>Forgot password?</button>
            </>}
            {mode !== 'signin' && <div>Already have an account? <button type="button" className="font-medium text-brand-600 hover:underline dark:text-brand-300" onClick={() => { setMode('signin'); setError(''); }}>Sign in</button></div>}
          </div>
        )}
      </Card>
      <p className="mt-4 flex items-start justify-center gap-1.5 text-center text-xs text-ink-500"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />Without signing in, everything keeps working locally in this browser.</p>
    </div>
  );
}
