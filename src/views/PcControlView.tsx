import React, { useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Globe,
  Lock,
  Power,
  RotateCcw,
  ShieldCheck,
  Sun,
  Terminal,
  Volume2,
  X,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import type { JananStore } from '../types/janan';

interface PcControlViewProps {
  store: JananStore;
  onPcAction: (action: string, target?: string | number, confirmed?: boolean) => Promise<{
    ok?: boolean;
    message?: string;
    windowsCommand?: string;
    error?: string;
    requiresConfirmation?: boolean;
  }>;
}

const QUICK_SITES = [
  { name: 'GitHub', url: 'https://github.com' },
  { name: 'Python Docs', url: 'https://docs.python.org/3.13/' },
  { name: 'Flutter Docs', url: 'https://docs.flutter.dev' },
  { name: 'Stack Overflow', url: 'https://stackoverflow.com' },
];

export const PcControlView: React.FC<PcControlViewProps> = ({ store, onPcAction }) => {
  const [feedback, setFeedback] = useState<{ text: string; cmd?: string; tone: 'ok' | 'err' } | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [pendingModal, setPendingModal] = useState<{
    action: string;
    target: string;
    title: string;
    description: string;
    confirmLabel: string;
  } | null>(null);

  const runAction = async (action: string, target?: string | number, confirmed = false) => {
    const res = await onPcAction(action, target, confirmed);
    if (res.error) {
      setFeedback({ text: res.error, tone: 'err' });
    } else if (res.message) {
      setFeedback({ text: res.message, cmd: res.windowsCommand, tone: 'ok' });
    }
  };

  const copyCommand = (cmd: string) => {
    navigator.clipboard.writeText(cmd).then(() => {
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-white">PC Control</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Permission-gated controls with application allowlisting and Windows 11 command export.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-emerald-400">
          <ShieldCheck className="w-4 h-4" />
          <span>Safe execution active</span>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3.5 border text-sm ${
            feedback.tone === 'err'
              ? 'bg-rose-500/10 border-rose-500/40 text-rose-200'
              : 'bg-cyan-500/10 border-cyan-500/35 text-cyan-100'
          }`}
        >
          <p>{feedback.text}</p>
          {feedback.cmd && (
            <div className="mt-2.5 flex items-center justify-between gap-3 rounded-lg bg-[#050a14] border border-slate-800 px-3 py-2">
              <code className="text-xs font-mono text-cyan-300 truncate">{feedback.cmd}</code>
              <button
                type="button"
                onClick={() => copyCommand(feedback.cmd!)}
                className="text-xs text-slate-300 hover:text-white flex items-center gap-1 shrink-0"
              >
                {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCmd ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Allowlisted App Launcher */}
        <section className="lg:col-span-7 janan-panel rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Allowlisted Applications</h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {store.settings.allowlistApps.length} approved
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {store.settings.allowlistApps.map((appName) => (
              <button
                key={appName}
                type="button"
                onClick={() => runAction('open_app', appName)}
                className="janan-panel-hover rounded-lg bg-[#071020] border border-slate-800/90 px-4 py-3 text-left flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-100 truncate">{appName}</p>
                  <p className="text-xs text-slate-400 mt-0.5">Click to launch</p>
                </div>
                <Terminal className="w-4 h-4 text-cyan-400/80 shrink-0" />
              </button>
            ))}
          </div>
        </section>

        {/* Controls: Volume, Brightness, Screenshot, Websites */}
        <section className="lg:col-span-5 janan-panel rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-white">System Controls</h2>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-slate-300">
                <Volume2 className="w-4 h-4 text-cyan-400" />
                System Volume
              </span>
              <span className="font-mono text-white tabular-nums">{store.settings.volume}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={store.settings.volume}
              onChange={(e) => runAction('volume', Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-slate-300">
                <Sun className="w-4 h-4 text-cyan-400" />
                Display Brightness
              </span>
              <span className="font-mono text-white tabular-nums">{store.settings.brightness}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={store.settings.brightness}
              onChange={(e) => runAction('brightness', Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
            <button
              type="button"
              onClick={() => runAction('screenshot')}
              className="w-full py-2.5 px-4 rounded-lg bg-[#071020] border border-slate-700 hover:border-cyan-500/50 text-sm font-medium text-slate-100 flex items-center justify-center gap-2 transition-colors"
            >
              <Camera className="w-4 h-4 text-cyan-400" />
              Log Screenshot Capture
            </button>
          </div>

          <div className="pt-2 border-t border-slate-800/80">
            <p className="text-xs text-slate-400 mb-2.5">Quick Developer Websites</p>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_SITES.map((site) => (
                <a
                  key={site.url}
                  href={site.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 rounded-lg bg-[#071020] border border-slate-800 hover:border-cyan-500/40 text-xs text-slate-200 flex items-center gap-2 transition-colors"
                >
                  <Globe className="w-3.5 h-3.5 text-cyan-400/80 shrink-0" />
                  <span className="truncate">{site.name}</span>
                </a>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Active Processes Table */}
      <section className="janan-panel rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800/80 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Running Processes Monitor</h2>
            <p className="text-xs text-slate-400 mt-0.5">Closing any process requires explicit confirmation</p>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">{store.activeApps.length} active</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#071020] text-xs text-slate-400 border-b border-slate-800/80">
              <tr>
                <th className="px-6 py-3 font-medium">Application</th>
                <th className="px-6 py-3 font-medium">Category</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium text-right">CPU</th>
                <th className="px-6 py-3 font-medium text-right">Memory</th>
                <th className="px-6 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {store.activeApps.map((app) => (
                <tr key={app.name} className="hover:bg-slate-800/30 transition-colors">
                  <td className="px-6 py-3.5 font-medium text-slate-100">{app.name}</td>
                  <td className="px-6 py-3.5 text-xs text-slate-400">{app.category}</td>
                  <td className="px-6 py-3.5 text-xs text-emerald-400">{app.status}</td>
                  <td className="px-6 py-3.5 text-right font-mono text-xs text-slate-300 tabular-nums">
                    {app.cpuPercent.toFixed(1)}%
                  </td>
                  <td className="px-6 py-3.5 text-right font-mono text-xs text-slate-300 tabular-nums">
                    {app.memoryMb} MB
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setPendingModal({
                          action: 'close_app',
                          target: app.name,
                          title: `Close ${app.name}?`,
                          description: `JANAN will remove ${app.name} from the active monitor. Any unsaved work inside the native app should be saved first.`,
                          confirmLabel: 'Close App',
                        })
                      }
                      className="text-xs text-rose-400 hover:text-rose-300 inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      Close
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Power Actions with Mandatory Confirmation */}
      <section className="janan-panel rounded-xl p-6">
        <h2 className="text-base font-semibold text-white">Windows Power Actions</h2>
        <p className="text-xs text-slate-400 mt-1">
          Every power action requires explicit confirmation and outputs the exact Windows 11 command for safety.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() =>
              setPendingModal({
                action: 'lock',
                target: 'Windows',
                title: 'Lock Windows session?',
                description: 'Prepares and logs the Lock Workstation command after confirmation.',
                confirmLabel: 'Approve Lock',
              })
            }
            className="px-4 py-2.5 rounded-lg border border-slate-700 hover:border-amber-500/50 text-sm text-slate-100 flex items-center gap-2 transition-colors"
          >
            <Lock className="w-4 h-4 text-amber-400" />
            Lock Windows
          </button>
          <button
            type="button"
            onClick={() =>
              setPendingModal({
                action: 'restart',
                target: 'Windows',
                title: 'Approve Windows Restart?',
                description: 'Logs and displays the restart command (shutdown /r /t 10). Nothing restarts automatically inside the browser.',
                confirmLabel: 'Approve Restart',
              })
            }
            className="px-4 py-2.5 rounded-lg border border-amber-500/35 hover:bg-amber-500/10 text-sm text-amber-200 flex items-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4 text-amber-400" />
            Restart PC
          </button>
          <button
            type="button"
            onClick={() =>
              setPendingModal({
                action: 'shutdown',
                target: 'Windows',
                title: 'Approve Windows Shutdown?',
                description: 'Prepares the shutdown command (shutdown /s /t 10) after your confirmation.',
                confirmLabel: 'Approve Shutdown',
              })
            }
            className="px-4 py-2.5 rounded-lg border border-rose-500/40 hover:bg-rose-500/15 text-sm text-rose-200 flex items-center gap-2 transition-colors"
          >
            <Power className="w-4 h-4 text-rose-400" />
            Shutdown PC
          </button>
        </div>
      </section>

      <ConfirmModal
        open={Boolean(pendingModal)}
        title={pendingModal?.title || ''}
        description={pendingModal?.description || ''}
        confirmLabel={pendingModal?.confirmLabel || 'Confirm'}
        danger={pendingModal?.action === 'shutdown' || pendingModal?.action === 'close_app'}
        onCancel={() => setPendingModal(null)}
        onConfirm={() => {
          if (pendingModal) {
            runAction(pendingModal.action, pendingModal.target, true);
          }
          setPendingModal(null);
        }}
      />
    </div>
  );
};
