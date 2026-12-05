import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../store/AppContext';
import { datasetFromSample } from '../services/importer';

/** Loads a sample dataset (re-uses it if already loaded) and navigates to AI Insights. */
export default function useSampleLoader() {
  const { datasets, addDatasets, setActiveDatasetId, toast } = useApp();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(null);
  const load = useCallback((id, to = '/insights') => {
    setBusy(id);
    setTimeout(() => {
      try {
        const existing = datasets.find((d) => d.source?.type === 'sample' && d.source.sampleId === id);
        if (existing) setActiveDatasetId(existing.id);
        else {
          const ds = datasetFromSample(id);
          addDatasets([ds]);
          toast(`Loaded sample “${ds.name}” — ${ds.rows.length.toLocaleString()} rows`);
        }
        if (to) navigate(to);
      } catch (e) {
        toast(e.message, 'error');
      } finally {
        setBusy(null);
      }
    }, 20);
  }, [datasets, addDatasets, setActiveDatasetId, toast, navigate]);
  return { load, busy };
}
