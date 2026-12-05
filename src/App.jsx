import { Component } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider, useApp } from './store/AppContext';
import Layout from './components/Layout';
import Home from './pages/Home';
import DataSources from './pages/DataSources';
import DataPreview from './pages/DataPreview';
import AIInsights from './pages/AIInsights';
import VisualizationStudio from './pages/VisualizationStudio';
import DashboardBuilder from './pages/DashboardBuilder';
import MyDashboards from './pages/MyDashboards';
import SettingsPage from './pages/Settings';
import Login from './pages/Login';
import SharedDashboard from './pages/SharedDashboard';
import { AuthProvider, useAuth } from './store/AuthContext';
import { Spinner } from './components/ui';

class ErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error(error, info); }
  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto mt-20 max-w-lg rounded-2xl border border-red-200 bg-white p-6 text-sm dark:border-red-900 dark:bg-ink-850">
          <h2 className="mb-2 text-lg font-semibold text-red-600">Something went wrong</h2>
          <p className="mb-4 text-ink-600 dark:text-ink-300">{String(this.state.error.message || this.state.error)}</p>
          <button type="button" className="rounded-lg bg-brand-500 px-4 py-2 text-white" onClick={() => { this.setState({ error: null }); window.location.hash = '#/'; }}>Back to Home</button>
        </div>
      );
    }
    return this.props.children;
  }
}

function Gate({ children }) {
  const { loading } = useApp();
  const { ready } = useAuth();
  if (loading || !ready) return <div className="flex h-screen items-center justify-center"><Spinner label="Loading your local workspace…" /></div>;
  return children;
}

export default function App() {
  return (
    <AppProvider>
      <AuthProvider>
      {/* HashRouter: deep links and page refreshes work on GitHub Pages without server rewrites */}
      <HashRouter>
        <ErrorBoundary>
          <Gate>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="sources" element={<DataSources />} />
                <Route path="preview" element={<DataPreview />} />
                <Route path="insights" element={<AIInsights />} />
                <Route path="studio" element={<VisualizationStudio />} />
                <Route path="builder" element={<DashboardBuilder />} />
                <Route path="builder/:id" element={<DashboardBuilder />} />
                <Route path="dashboards" element={<MyDashboards />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="login" element={<Login />} />
                <Route path="d/:cloudId" element={<SharedDashboard />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Gate>
        </ErrorBoundary>
      </HashRouter>
      </AuthProvider>
    </AppProvider>
  );
}
