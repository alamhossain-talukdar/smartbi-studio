import { Hash, Calendar, Type, ToggleLeft } from 'lucide-react';

const MAP = {
  number: { icon: Hash, cls: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 dark:text-emerald-300' },
  date: { icon: Calendar, cls: 'text-violet-600 bg-violet-50 dark:bg-violet-900/30 dark:text-violet-300' },
  text: { icon: Type, cls: 'text-brand-600 bg-brand-50 dark:bg-brand-900/30 dark:text-brand-300' },
  boolean: { icon: ToggleLeft, cls: 'text-amber-600 bg-amber-50 dark:bg-amber-900/30 dark:text-amber-300' },
};

export default function FieldIcon({ type, className = '' }) {
  const m = MAP[type] || MAP.text;
  const Icon = m.icon;
  return <span className={`inline-flex h-5 w-5 flex-shrink-0 items-center justify-center rounded ${m.cls} ${className}`} title={type}><Icon className="h-3 w-3" /></span>;
}
