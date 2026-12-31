import React, { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import type { ActivityCategory, JananStore } from '../types/janan';

interface ActivityHistoryViewProps {
  store: JananStore;
  onClearLogs: () => Promise<void>;
}

const LOG_CATS: Array<ActivityCategory | 'all'> = [
  'all',
  'chat',
  'voice',
  'pc',
  'task',
  'automation',
  'file',
  'web',
  'memory',
  'security',
  'system',
];

export const ActivityHistoryView: React.FC<ActivityHistoryViewProps> = ({ store, onClearLogs }) => {
  const [cat, setCat] = useState<ActivityCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const filtered = useMemo(() => {
    return store.activities.filter((a) => {
      if (cat !== 'all' && a.category !== cat) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return a.action.toLowerCase().includes(q) || a.detail.toLowerCase().includes(q);
      }
      return true;
    });
  }, [store.activities, cat, search]);

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(filtered, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `janan_activity_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Activity History</h1>
          <p className="text-sm text-slate-400 mt-0.5 tabular-nums">
            {filtered.length} recorded actions · Complete transparency &amp; security audit trail
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportJson}
            className="px-3.5 py-2 rounded-lg border border-slate-700 hover:border-cyan-500/40 text-xs font-medium text-slate-200 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => setShowClearConfirm(true)}
            className="px-3.5 py-2 rounded-lg border border-rose-500/35 hover:bg-rose-500/15 text-xs font-medium text-rose-300 flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Log
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value as ActivityCategory | 'all')}
          className="janan-input rounded-lg px-3.5 py-2 text-xs w-full lg:w-48 capitalize"
        >
          {LOG_CATS.map((c) => (
            <option key={c} value={c}>
              {c === 'all' ? 'All Categories' : c}
            </option>
          ))}
        </select>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter logs…"
            className="janan-input w-full rounded-lg pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      <section className="janan-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#071020] text-xs text-slate-400 border-b border-slate-800/80">
              <tr>
                <th className="px-5 py-3 font-medium">Timestamp</th>
                <th className="px-5 py-3 font-medium">Category</th>
                <th className="px-5 py-3 font-medium">Action</th>
                <th className="px-5 py-3 font-medium">Details</th>
                <th className="px-5 py-3 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-400">
                    No activity entries match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/25 transition-colors">
                    <td className="px-5 py-3 font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                      {new Date(item.timestamp).toLocaleString()}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-300 capitalize whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="px-5 py-3 text-sm font-medium text-slate-100 whitespace-nowrap">
                      {item.action}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-400 max-w-md truncate">
                      {item.detail}
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-mono text-xs whitespace-nowrap ${
                        item.status === 'success'
                          ? 'text-emerald-400'
                          : item.status === 'blocked' || item.status === 'error'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {item.status}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmModal
        open={showClearConfirm}
        title="Clear Activity History?"
        description="This removes existing log entries and records a fresh audit entry noting the log was cleared."
        confirmLabel="Clear Log"
        onCancel={() => setShowClearConfirm(false)}
        onConfirm={() => {
          onClearLogs();
          setShowClearConfirm(false);
        }}
      />
    </div>
  );
};
