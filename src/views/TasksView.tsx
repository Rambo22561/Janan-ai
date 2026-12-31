import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { playReminderSound } from '../lib/audio';
import type { JananStore, TaskItem, TaskPriority, TaskRecurring } from '../types/janan';

interface TasksViewProps {
  store: JananStore;
  onCreateTask: (task: Omit<TaskItem, 'id' | 'completed' | 'createdAt'>) => Promise<void>;
  onUpdateTask: (id: string, patch: Partial<TaskItem>) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
}

const PRIORITY_RANK: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export const TasksView: React.FC<TasksViewProps> = ({
  store,
  onCreateTask,
  onUpdateTask,
  onDeleteTask,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [filter, setFilter] = useState<'all' | 'today' | 'upcoming' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TaskItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);

  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [dueTime, setDueTime] = useState('09:00');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [recurring, setRecurring] = useState<TaskRecurring>('none');
  const [notes, setNotes] = useState('');

  const resetForm = () => {
    setTitle('');
    setDueDate(today);
    setDueTime('09:00');
    setPriority('medium');
    setRecurring('none');
    setNotes('');
    setEditing(null);
    setShowForm(false);
  };

  const openEdit = (task: TaskItem) => {
    setEditing(task);
    setTitle(task.title);
    setDueDate(task.dueDate);
    setDueTime(task.dueTime);
    setPriority(task.priority);
    setRecurring(task.recurring);
    setNotes(task.notes);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (editing) {
      await onUpdateTask(editing.id, { title, dueDate, dueTime, priority, recurring, notes });
    } else {
      await onCreateTask({ title, dueDate, dueTime, priority, recurring, notes });
    }
    resetForm();
  };

  const filtered = useMemo(() => {
    return store.tasks
      .filter((t) => {
        if (filter === 'today' && (t.dueDate !== today || t.completed)) return false;
        if (filter === 'upcoming' && (t.dueDate <= today || t.completed)) return false;
        if (filter === 'completed' && !t.completed) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return t.title.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueTime !== b.dueTime) return a.dueTime.localeCompare(b.dueTime);
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      });
  }, [store.tasks, filter, search, today]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Task Manager</h1>
          <p className="text-sm text-slate-400 mt-0.5 tabular-nums">
            {store.tasks.filter((t) => !t.completed).length} active · {store.tasks.filter((t) => t.completed).length} completed · Voice &amp; chat synced
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => playReminderSound(store.settings.reminderSound)}
            className="px-3.5 py-2 rounded-lg border border-slate-700 hover:border-cyan-500/40 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Bell className="w-3.5 h-3.5 text-cyan-400" />
            Test Reminder Sound
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Task
          </button>
        </div>
      </div>

      {/* Add / Edit Task Form */}
      {showForm && (
        <form onSubmit={handleSave} className="janan-panel rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">
            {editing ? 'Edit Task' : 'New Task & Reminder'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="text-xs text-slate-400 block mb-1.5">Task Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Work on Flutter project"
                className="janan-input w-full rounded-lg px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Time</label>
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm"
              >
                <option value="high">High priority</option>
                <option value="medium">Medium priority</option>
                <option value="low">Low priority</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Recurring Reminder</label>
              <select
                value={recurring}
                onChange={(e) => setRecurring(e.target.value as TaskRecurring)}
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm"
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-slate-400 block mb-1.5">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional details or steps…"
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm resize-none"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 rounded-lg border border-slate-700 text-sm text-slate-200 hover:bg-slate-800/70 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-sm font-medium text-white transition-colors"
            >
              {editing ? 'Save Changes' : 'Schedule Task'}
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#071020] border border-slate-800/80 w-fit">
          {(['all', 'today', 'upcoming', 'completed'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                filter === tab
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks…"
            className="janan-input w-full rounded-lg pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* Task List */}
      <section className="janan-panel rounded-xl divide-y divide-slate-800/70">
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="text-sm text-slate-400">No tasks match the current filter.</p>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="mt-4 px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white transition-colors"
            >
              Create First Task
            </button>
          </div>
        ) : (
          filtered.map((task) => (
            <div key={task.id} className="p-5 flex items-start justify-between gap-4 hover:bg-slate-800/20 transition-colors">
              <button
                type="button"
                onClick={() => onUpdateTask(task.id, { completed: !task.completed })}
                className="flex items-start gap-3.5 text-left min-w-0 flex-1"
              >
                {task.completed ? (
                  <CheckCircle2 className="w-5 h-5 mt-0.5 text-emerald-400 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 mt-0.5 text-slate-500 hover:text-cyan-400 shrink-0 transition-colors" />
                )}
                <div className="min-w-0">
                  <p
                    className={`text-sm font-medium ${
                      task.completed ? 'line-through text-slate-500' : 'text-white'
                    }`}
                  >
                    {task.title}
                  </p>
                  {task.notes && (
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{task.notes}</p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs font-mono text-slate-400 tabular-nums">
                    <span>{task.dueDate}</span>
                    <span aria-hidden="true">·</span>
                    <span>{task.dueTime}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        task.priority === 'high'
                          ? 'text-rose-400'
                          : task.priority === 'medium'
                          ? 'text-amber-400'
                          : 'text-slate-400'
                      }
                    >
                      {task.priority} priority
                    </span>
                    {task.recurring !== 'none' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-cyan-300">repeats {task.recurring}</span>
                      </>
                    )}
                  </div>
                </div>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Edit task"
                  onClick={() => openEdit(task)}
                  className="p-2 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-slate-800/60 transition-colors"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Delete task"
                  onClick={() => setDeleteTarget(task)}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800/60 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </section>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete task?"
        description={`Remove "${deleteTarget?.title || ''}" from your Task Manager?`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteTask(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
