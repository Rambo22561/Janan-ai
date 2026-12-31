import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import type { JananStore, MemoryCategory, MemoryItem } from '../types/janan';

interface MemoryViewProps {
  store: JananStore;
  onCreateMemory: (item: Omit<MemoryItem, 'id' | 'createdAt' | 'updatedAt'>) => Promise<{ ok: boolean; error?: string }>;
  onUpdateMemory: (id: string, patch: Partial<MemoryItem>) => Promise<{ ok: boolean; error?: string }>;
  onDeleteMemory: (id: string) => Promise<void>;
}

const CATEGORIES: Array<{ id: MemoryCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'personal', label: 'Personal' },
  { id: 'projects', label: 'Projects' },
  { id: 'apps', label: 'Frequent Apps' },
  { id: 'instructions', label: 'Instructions' },
  { id: 'conversations', label: 'Conversations' },
  { id: 'task_history', label: 'Task History' },
];

export const MemoryView: React.FC<MemoryViewProps> = ({
  store,
  onCreateMemory,
  onUpdateMemory,
  onDeleteMemory,
}) => {
  const [catFilter, setCatFilter] = useState<MemoryCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MemoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MemoryItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [category, setCategory] = useState<MemoryCategory>('preferences');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [approved, setApproved] = useState(true);

  const resetForm = () => {
    setCategory('preferences');
    setTitle('');
    setContent('');
    setApproved(true);
    setEditing(null);
    setShowForm(false);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !content.trim()) return;
    const res = editing
      ? await onUpdateMemory(editing.id, { title, content, approved })
      : await onCreateMemory({ category, title, content, approved });
    if (!res.ok) {
      setError(res.error || 'Could not save memory.');
      return;
    }
    resetForm();
  };

  const filtered = useMemo(() => {
    return store.memories.filter((m) => {
      if (catFilter !== 'all' && m.category !== catFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return m.title.toLowerCase().includes(q) || m.content.toLowerCase().includes(q);
      }
      return true;
    });
  }, [store.memories, catFilter, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Personal Memory</h1>
          <p className="text-sm text-slate-400 mt-0.5 tabular-nums">
            {store.memories.filter((m) => m.approved).length} approved memories shared with {store.settings.persona} context
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
          className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium flex items-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Memory
        </button>
      </div>

      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 flex items-center gap-2.5 text-xs text-emerald-200/90">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>
          Privacy guard active: passwords, API keys, and private keys are automatically blocked from ordinary memory storage.
        </span>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="janan-panel rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">
            {editing ? 'Edit Memory' : 'New Personal Memory'}
          </h2>
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Category</label>
              <select
                value={category}
                disabled={Boolean(editing)}
                onChange={(e) => setCategory(e.target.value as MemoryCategory)}
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm"
              >
                {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Memory Title</label>
              <input
                required
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Preferred study schedule"
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-slate-400 block mb-1.5">Content</label>
              <textarea
                required
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Concise preference or project context…"
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm resize-none"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => setApproved(e.target.checked)}
              className="accent-cyan-500"
            />
            Approved for assistant context
          </label>
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={resetForm} className="px-4 py-2 rounded-lg border border-slate-700 text-sm text-slate-200">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-sm font-medium text-white">
              {editing ? 'Save Changes' : 'Save Memory'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#071020] border border-slate-800/80">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(c.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                catFilter === c.id ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-60">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search memories…"
            className="janan-input w-full rounded-lg pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 janan-panel rounded-xl py-12 text-center text-sm text-slate-400">
            No memories found in this category.
          </div>
        ) : (
          filtered.map((mem) => (
            <div key={mem.id} className="janan-panel rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{mem.title}</h3>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5 tabular-nums">
                      {mem.category} · {mem.approved ? 'approved' : 'paused'} · updated {new Date(mem.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label="Edit memory"
                      onClick={() => {
                        setEditing(mem);
                        setCategory(mem.category);
                        setTitle(mem.title);
                        setContent(mem.content);
                        setApproved(mem.approved);
                        setShowForm(true);
                      }}
                      className="p-1.5 rounded text-slate-400 hover:text-cyan-300"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Delete memory"
                      onClick={() => setDeleteTarget(mem)}
                      className="p-1.5 rounded text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-3 text-sm text-slate-300 leading-relaxed">{mem.content}</p>
              </div>
              <div className="pt-3 border-t border-slate-800/70 flex items-center justify-between text-xs">
                <span className="text-slate-400">Use in conversations</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={mem.approved}
                  onClick={() => onUpdateMemory(mem.id, { approved: !mem.approved })}
                  className={`w-10 h-5 rounded-full transition-colors relative ${
                    mem.approved ? 'bg-cyan-600' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                      mem.approved ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete memory?"
        description={`Remove "${deleteTarget?.title || ''}" from Personal Memory?`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteMemory(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
