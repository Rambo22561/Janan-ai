import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Battery,
  CheckCircle2,
  Circle,
  Cpu,
  HardDrive,
  MemoryStick,
  Mic,
  Send,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { JananCore } from '../components/JananCore';
import { WaveformVisualizer } from '../components/WaveformVisualizer';
import type {
  AssistantStatus,
  JananStore,
  NavSection,
  SystemMetrics,
} from '../types/janan';

interface DashboardViewProps {
  store: JananStore;
  metrics: SystemMetrics | null;
  status: AssistantStatus;
  analyser: AnalyserNode | null;
  audioLevel: number;
  onToggleListen: () => void;
  onQuickCommand: (text: string) => void;
  onNavigate: (section: NavSection) => void;
  onToggleTask: (id: string, completed: boolean) => void;
}

function formatClock(now: Date) {
  return {
    time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    date: now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
  };
}

function formatMetricBarColor(pct: number): string {
  if (pct >= 85) return 'bg-rose-500';
  if (pct >= 65) return 'bg-amber-400';
  return 'bg-cyan-400';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  store,
  metrics,
  status,
  analyser,
  audioLevel,
  onToggleListen,
  onQuickCommand,
  onNavigate,
  onToggleTask,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [command, setCommand] = useState('');
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener?: (e: string, cb: () => void) => void }>;
    };
    if (typeof nav.getBattery === 'function') {
      nav.getBattery()
        .then((b) => {
          const update = () => setBattery({ level: Math.round(b.level * 100), charging: b.charging });
          update();
          b.addEventListener?.('levelchange', update);
          b.addEventListener?.('chargingchange', update);
        })
        .catch(() => {});
    }
  }, []);

  const clock = formatClock(now);
  const pendingTasks = store.tasks.filter((t) => !t.completed).slice(0, 4);
  const recentActivities = store.activities.slice(0, 5);
  const onlineConnected = store.settings.onlineMode && (typeof navigator === 'undefined' ? true : navigator.onLine);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!command.trim()) return;
    onQuickCommand(command.trim());
    setCommand('');
  };

  return (
    <div className="space-y-6">
      {/* Hero Core Centerpiece */}
      <section className="janan-panel rounded-2xl p-6 lg:p-8 relative overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 22% 50%, rgba(34, 211, 238, 0.11), transparent 52%), radial-gradient(circle at 80% 25%, rgba(59, 130, 246, 0.08), transparent 48%)',
          }}
        />
        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <JananCore
              status={status}
              persona={store.settings.persona}
              size="lg"
              audioLevel={audioLevel}
              onClick={onToggleListen}
            />
            <p className="mt-3 text-xs text-slate-400">
              Click core to {status === 'listening' ? 'stop listening' : 'start voice command'}
            </p>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <h1 className="text-3xl lg:text-4xl font-semibold text-white tracking-tight">
                  {store.settings.persona} AI
                </h1>
                <p className="mt-1 text-sm text-slate-400">
                  {status === 'listening'
                    ? 'Listening to your voice command…'
                    : status === 'thinking'
                    ? 'Processing request and checking context…'
                    : status === 'speaking'
                    ? 'Speaking response aloud…'
                    : status === 'offline'
                    ? 'Offline mode active · Local tools ready'
                    : 'Ready to assist in English and Roman Urdu'}
                </p>
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl font-medium text-cyan-200 tabular-nums">
                  {clock.time}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">{clock.date}</div>
              </div>
            </div>

            <div className="rounded-xl bg-[#050b17]/90 border border-cyan-500/15 px-4 py-2.5">
              <WaveformVisualizer status={status} analyser={analyser} height={54} />
            </div>

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder={`Ask ${store.settings.persona} anything or run a command (e.g. "Study Mode" or "Remind me at 8 PM")…`}
                className="janan-input flex-1 rounded-lg px-4 py-2.5 text-sm"
              />
              <button
                type="button"
                onClick={onToggleListen}
                aria-label="Toggle microphone"
                className={`p-2.5 rounded-lg border transition-colors shrink-0 ${
                  status === 'listening'
                    ? 'bg-teal-500/20 border-teal-400/60 text-teal-300'
                    : 'border-slate-700 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200'
                }`}
              >
                <Mic className="w-4 h-4" />
              </button>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                Send
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
              <button
                type="button"
                onClick={() => onQuickCommand('What tasks do I have today?')}
                className="hover:text-cyan-300 transition-colors"
              >
                Check today&apos;s tasks
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onQuickCommand('Mere liye Study Mode start karo')}
                className="hover:text-cyan-300 transition-colors"
              >
                Start Study Mode
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onQuickCommand('How much RAM and CPU is being used?')}
                className="hover:text-cyan-300 transition-colors"
              >
                System diagnostics
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onQuickCommand('Explain Python 3.13 new features in Roman Urdu')}
                className="hover:text-cyan-300 transition-colors"
              >
                Roman Urdu demo
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column Hardware Metrics Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="janan-panel rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>CPU Usage</span>
            <Cpu className="w-4 h-4 text-cyan-400/80" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            {metrics ? `${metrics.cpuPercent}%` : '—'}
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${formatMetricBarColor(metrics?.cpuPercent ?? 0)}`}
              style={{ width: `${Math.max(4, metrics?.cpuPercent ?? 0)}%` }}
            />
          </div>
          <div className="mt-2 text-xs text-slate-400 truncate">
            {metrics ? `${metrics.cpuCores} cores · ${metrics.arch}` : 'Sampling host processor…'}
          </div>
        </div>

        <div className="janan-panel rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>RAM Usage</span>
            <MemoryStick className="w-4 h-4 text-cyan-400/80" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            {metrics ? `${metrics.ramPercent}%` : '—'}
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${formatMetricBarColor(metrics?.ramPercent ?? 0)}`}
              style={{ width: `${Math.max(4, metrics?.ramPercent ?? 0)}%` }}
            />
          </div>
          <div className="mt-2 text-xs font-mono text-slate-400 tabular-nums">
            {metrics ? `${metrics.ramUsedGb} / ${metrics.ramTotalGb} GB` : 'Reading memory…'}
          </div>
        </div>

        <div className="janan-panel rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Disk Usage</span>
            <HardDrive className="w-4 h-4 text-cyan-400/80" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            {metrics ? `${metrics.diskPercent}%` : '—'}
          </div>
          <div className="mt-3 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${formatMetricBarColor(metrics?.diskPercent ?? 0)}`}
              style={{ width: `${Math.max(4, metrics?.diskPercent ?? 0)}%` }}
            />
          </div>
          <div className="mt-2 text-xs font-mono text-slate-400 tabular-nums">
            {metrics ? `${metrics.diskUsedGb} / ${metrics.diskTotalGb} GB` : 'Checking storage…'}
          </div>
        </div>

        <div className="janan-panel rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Power &amp; Connectivity</span>
            {onlineConnected ? (
              <Wifi className="w-4 h-4 text-emerald-400" />
            ) : (
              <WifiOff className="w-4 h-4 text-amber-400" />
            )}
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            {onlineConnected ? 'Online' : 'Offline'}
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-300">
            <Battery className="w-4 h-4 text-cyan-400/80 shrink-0" />
            <span className="tabular-nums">
              {battery
                ? `Battery ${battery.level}%${battery.charging ? ' · Charging' : ''}`
                : 'AC / Host power active'}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {store.settings.persona} voice · {store.settings.language === 'ur-rom' ? 'Roman Urdu' : store.settings.language === 'en' ? 'English' : 'Auto bilingual'}
          </div>
        </div>
      </section>

      {/* Operational Panels */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upcoming Tasks */}
        <div className="lg:col-span-7 janan-panel rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
            <div>
              <h2 className="text-lg font-semibold text-white">Upcoming Tasks</h2>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {store.tasks.filter((t) => !t.completed).length} pending · {store.tasks.filter((t) => t.completed).length} completed
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 flex items-center gap-1 whitespace-nowrap"
            >
              Manage Tasks
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-800/60 mt-1">
            {pendingTasks.length === 0 ? (
              <p className="py-8 text-sm text-slate-400 text-center">
                All tasks are complete. Add a reminder from Task Manager or AI Chat.
              </p>
            ) : (
              pendingTasks.map((task) => (
                <div key={task.id} className="py-3.5 flex items-start justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id, !task.completed)}
                    className="flex items-start gap-3 text-left group min-w-0"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 mt-0.5 text-slate-500 group-hover:text-cyan-400 shrink-0 transition-colors" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">{task.title}</p>
                      <p className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                        {task.dueDate} · {task.dueTime} · {task.priority} priority
                      </p>
                    </div>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Active Applications */}
        <div className="lg:col-span-5 janan-panel rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
            <div>
              <h2 className="text-lg font-semibold text-white">Active Applications</h2>
              <p className="text-xs text-slate-400 mt-0.5">Tracked allowlisted desktop apps</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pc')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 flex items-center gap-1 whitespace-nowrap"
            >
              PC Control
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-800/60 mt-1">
            {store.activeApps.slice(0, 5).map((app) => (
              <div key={app.name} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-100 truncate">{app.name}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {app.category} · {app.status}
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-300 tabular-nums shrink-0">
                  {app.memoryMb} MB
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Activities */}
      <section className="janan-panel rounded-xl p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <Activity className="w-4 h-4 text-cyan-400" />
            <h2 className="text-lg font-semibold text-white">Recent Activities</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-medium text-cyan-300 hover:text-cyan-200 flex items-center gap-1 whitespace-nowrap"
          >
            Full History
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="divide-y divide-slate-800/60 mt-1">
          {recentActivities.map((act) => (
            <div key={act.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div className="min-w-0">
                <span className="text-sm font-medium text-slate-100">{act.action}</span>
                <span className="text-slate-500 mx-2 hidden sm:inline">·</span>
                <span className="block sm:inline text-xs text-slate-400 truncate">{act.detail}</span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono text-slate-400 tabular-nums shrink-0">
                <span
                  className={
                    act.status === 'success'
                      ? 'text-emerald-400'
                      : act.status === 'blocked' || act.status === 'error'
                      ? 'text-rose-400'
                      : 'text-amber-400'
                  }
                >
                  {act.status}
                </span>
                <span>{new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
