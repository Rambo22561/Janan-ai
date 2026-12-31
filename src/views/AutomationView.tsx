import React, { useState } from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import type { AutomationRule, JananStore } from '../types/janan';

interface AutomationViewProps {
  store: JananStore;
  onCreateRule: (rule: Omit<AutomationRule, 'id' | 'enabled' | 'lastRun' | 'runCount'>) => Promise<void>;
  onToggleRule: (id: string, enabled: boolean) => Promise<void>;
  onRunRule: (id: string, confirmed?: boolean) => Promise<{ ok?: boolean; requiresConfirmation?: boolean; message?: string }>;
  onDeleteRule: (id: string) => Promise<void>;
}

export const AutomationView: React.FC<AutomationViewProps> = ({
  store,
  onCreateRule,
  onToggleRule,
  onRunRule,
  onDeleteRule,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState('');
  const [condition, setCondition] = useState('Always when enabled');
  const [action, setAction] = useState('');
  const [schedule, setSchedule] = useState('On Demand');
  const [requiresConfirmation, setRequiresConfirmation] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingRun, setPendingRun] = useState<AutomationRule | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AutomationRule | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !trigger.trim() || !action.trim()) return;
    await onCreateRule({ name, trigger, condition, action, schedule, requiresConfirmation });
    setName('');
    setTrigger('');
    setCondition('Always when enabled');
    setAction('');
    setSchedule('On Demand');
    setRequiresConfirmation(false);
    setShowForm(false);
  };

  const handleRunClick = async (rule: AutomationRule) => {
    if (rule.requiresConfirmation) {
      setPendingRun(rule);
      return;
    }
    const res = await onRunRule(rule.id, false);
    if (res.ok) setNotice(`Workflow "${rule.name}" executed and logged.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Smart Automation</h1>
          <p className="text-sm text-slate-400 mt-0.5 tabular-nums">
            {store.automations.filter((a) => a.enabled).length} enabled of {store.automations.length} workflows
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Workflow
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/35 px-4 py-3 text-sm text-cyan-100 flex items-center justify-between gap-4">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs text-cyan-300 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="janan-panel rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Create Automation Workflow</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Workflow Name</label>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Evening Coding Focus"
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Schedule</label>
              <input
                type="text"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="On Demand or Daily · 19:00"
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Trigger</label>
              <input
                required
                type="text"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value)}
                placeholder='e.g. Voice phrase: "Focus Mode"'
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">Condition</label>
              <input
                type="text"
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-slate-400 block mb-1.5">Action</label>
              <input
                required
                type="text"
                value={action}
                onChange={(e) => setAction(e.target.value)}
                placeholder="e.g. Open VS Code, announce top task, open study notes"
                className="janan-input w-full rounded-lg px-3.5 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={requiresConfirmation}
              onChange={(e) => setRequiresConfirmation(e.target.checked)}
              className="accent-cyan-500"
            />
            Require explicit user confirmation before executing
          </label>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-700 text-sm text-slate-200 hover:bg-slate-800/70"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-sm font-medium text-white"
            >
              Save Workflow
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {store.automations.map((rule) => (
          <div key={rule.id} className="janan-panel rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-white">{rule.name}</h3>
                  <p className="text-xs font-mono text-slate-400 mt-0.5 tabular-nums">
                    {rule.schedule} · {rule.runCount} runs
                    {rule.requiresConfirmation ? ' · confirms first' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={rule.enabled}
                  aria-label={`Toggle ${rule.name}`}
                  onClick={() => onToggleRule(rule.id, !rule.enabled)}
                  className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                    rule.enabled ? 'bg-cyan-600' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                      rule.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
              <div className="text-xs space-y-1 text-slate-300">
                <p>
                  <span className="text-slate-500">Trigger:</span> {rule.trigger}
                </p>
                <p>
                  <span className="text-slate-500">Condition:</span> {rule.condition}
                </p>
                <p>
                  <span className="text-slate-500">Action:</span> {rule.action}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800/70 flex items-center justify-between gap-3">
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {rule.lastRun
                  ? `Last run ${new Date(rule.lastRun).toLocaleString()}`
                  : 'Never executed'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleRunClick(rule)}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 text-cyan-200 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  Run Now
                </button>
                <button
                  type="button"
                  aria-label="Delete workflow"
                  onClick={() => setPendingDelete(rule)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800/70 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <ConfirmModal
        open={Boolean(pendingRun)}
        title={`Run "${pendingRun?.name || ''}"?`}
        description={pendingRun?.action || ''}
        confirmLabel="Approve & Run"
        danger={false}
        onCancel={() => setPendingRun(null)}
        onConfirm={async () => {
          if (pendingRun) {
            const res = await onRunRule(pendingRun.id, true);
            if (res.ok) setNotice(`Workflow "${pendingRun.name}" approved and executed.`);
          }
          setPendingRun(null);
        }}
      />

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete workflow?"
        description={`Remove "${pendingDelete?.name || ''}" from Smart Automation?`}
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) onDeleteRule(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
};
