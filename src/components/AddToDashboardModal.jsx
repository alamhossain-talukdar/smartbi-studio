import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutDashboard, Plus } from 'lucide-react';
import { Modal, Button, Input, cx } from './ui';
import { useApp } from '../store/AppContext';
import { placeWidget } from '../engine/autoDashboard';
import { uid } from '../utils/format';

/** Choose an existing dashboard or create a new one and add widgets to it. */
export default function AddToDashboardModal({ open, onClose, widgets, datasetId }) {
  const { dashboards, createDashboard, updateDashboard, toast } = useApp();
  const navigate = useNavigate();
  const [target, setTarget] = useState('new');
  const [name, setName] = useState('');
  const candidates = dashboards.filter((d) => !datasetId || d.datasetId === datasetId || !d.datasetId);

  const add = (openAfter) => {
    const ws = widgets.map((w) => ({ ...w, id: uid('w') }));
    let id = target;
    if (target === 'new') {
      const layout = [];
      ws.forEach((w) => layout.push(placeWidget(layout, w)));
      const d = createDashboard({ name: name.trim() || undefined, datasetId, widgets: ws, layout });
      id = d.id;
    } else {
      updateDashboard(target, (d) => {
        const layout = [...d.layout];
        ws.forEach((w) => layout.push(placeWidget(layout, w)));
        return { widgets: [...d.widgets, ...ws], layout, datasetId: d.datasetId || datasetId };
      });
    }
    toast(`${ws.length} visual${ws.length === 1 ? '' : 's'} added to dashboard`);
    onClose();
    if (openAfter) navigate(`/builder/${id}`);
  };

  return (
    <Modal open={open} onClose={onClose} title={`Add ${widgets.length} visual${widgets.length === 1 ? '' : 's'} to a dashboard`} size="sm"
      footer={<><Button variant="secondary" onClick={() => add(false)}>Add</Button><Button onClick={() => add(true)}>Add & open</Button></>}>
      <div className="space-y-2">
        <button type="button" onClick={() => setTarget('new')} className={cx('flex w-full items-center gap-3 rounded-xl border p-3 text-left', target === 'new' ? 'border-brand-400 bg-brand-50/60 dark:bg-brand-900/20' : 'border-ink-200 dark:border-ink-700')}>
          <Plus className="h-4 w-4 text-brand-500" /><span className="text-sm font-medium">New dashboard</span>
        </button>
        {target === 'new' && <Input autoFocus placeholder="Dashboard name (optional)" value={name} onChange={(e) => setName(e.target.value)} />}
        {candidates.map((d) => (
          <button key={d.id} type="button" onClick={() => setTarget(d.id)} className={cx('flex w-full items-center gap-3 rounded-xl border p-3 text-left', target === d.id ? 'border-brand-400 bg-brand-50/60 dark:bg-brand-900/20' : 'border-ink-200 dark:border-ink-700')}>
            <LayoutDashboard className="h-4 w-4 text-ink-400" /><span className="flex-1 truncate text-sm">{d.name}</span><span className="text-xs text-ink-400">{d.widgets.length} visuals</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
