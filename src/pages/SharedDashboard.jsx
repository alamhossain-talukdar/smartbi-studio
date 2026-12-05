// Opens a cloud dashboard from a share link (#/d/<id>): downloads it with its data, keeps a local
// copy in this browser and opens it in the builder with the user's permission level.
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Lock, CloudOff, SearchX, LogIn } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useAuth } from '../store/AuthContext';
import { fetchCloudDashboard, materializeCloudDashboard } from '../services/cloud';
import { Button, EmptyState, Spinner } from '../components/ui';

export default function SharedDashboard() {
  const { cloudId } = useParams();
  const navigate = useNavigate();
  const { enabled, ready, user } = useAuth();
  const { datasets, dashboards, upsertDataset, upsertDashboard } = useApp();
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    if (!enabled || !ready) return undefined;
    let alive = true;
    setState({ status: 'loading' });
    (async () => {
      try {
        const res = await fetchCloudDashboard(cloudId, user);
        if (!alive) return;
        if (res.notFound) { setState({ status: user ? 'denied' : 'login' }); return; }
        const { dataset, dashboard } = await materializeCloudDashboard(res, { datasets, dashboards });
        if (!alive) return;
        if (dataset) upsertDataset(dataset);
        upsertDashboard(dashboard);
        navigate(`/builder/${dashboard.id}`, { replace: true });
      } catch (e) {
        if (alive) setState({ status: 'error', message: e.message });
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudId, enabled, ready, user?.id]);

  const loginUrl = `/login?next=${encodeURIComponent(`/d/${cloudId}`)}`;
  if (!enabled) return <EmptyState icon={CloudOff} title="Cloud sharing is not set up" text="This copy of SmartBI Studio is not connected to a cloud database, so shared links cannot be opened here." action={<Button onClick={() => navigate('/')}>Home</Button>} />;
  if (state.status === 'loading') return <div className="flex h-64 items-center justify-center"><Spinner label="Opening shared dashboard…" /></div>;
  if (state.status === 'login') return <EmptyState icon={Lock} title="Sign in to open this dashboard" text="This dashboard is private. Sign in with the email address it was shared with." action={<Button icon={LogIn} onClick={() => navigate(loginUrl)}>Sign in</Button>} />;
  if (state.status === 'denied') return <EmptyState icon={SearchX} title="You don't have access" text={`This dashboard doesn't exist or hasn't been shared with ${user?.email}. Ask the owner to add your email in Share → People with access.`} action={<Button variant="secondary" onClick={() => navigate('/dashboards')}>My Dashboards</Button>} />;
  return <EmptyState icon={CloudOff} title="Could not open the dashboard" text={state.message} action={<Button onClick={() => window.location.reload()}>Try again</Button>} />;
}
