import React, { useState } from 'react';
import { Bell, Plus, ShieldCheck, Smartphone, Trash2, Volume2 } from 'lucide-react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { playReminderSound } from '../lib/audio';
import type { AssistantSettings, JananStore, LanguageMode, VoicePersona } from '../types/janan';

interface SettingsViewProps {
  store: JananStore;
  onUpdateSettings: (patch: Partial<AssistantSettings>) => Promise<void>;
  onTestVoice: (persona: VoicePersona) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  store,
  onUpdateSettings,
  onTestVoice,
}) => {
  const s = store.settings;
  const [newApp, setNewApp] = useState('');

  const addAllowlistApp = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newApp.trim();
    if (!cleaned || s.allowlistApps.some((a) => a.toLowerCase() === cleaned.toLowerCase())) return;
    onUpdateSettings({ allowlistApps: [...s.allowlistApps, cleaned] });
    setNewApp('');
  };

  const removeAllowlistApp = (app: string) => {
    onUpdateSettings({ allowlistApps: s.allowlistApps.filter((a) => a !== app) });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Settings</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Configure assistant persona, voices, communication language, mobile app install, permissions, and allowlists.
        </p>
      </div>

      {/* Mobile App Installation */}
      <section className="janan-panel rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-cyan-500/15 text-cyan-300 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">Install on Phone &amp; Desktop</h2>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Install JANAN AI on Android or iPhone via QR code, one-tap app install, iPhone profile, or Android launcher — plus Windows desktop launcher downloads.
            </p>
          </div>
        </div>
        <PWAInstallButton />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Persona & Voice */}
        <section className="janan-panel rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-white">Persona &amp; Voice</h2>

          <div className="space-y-2">
            <label className="text-xs text-slate-400 block">Active Persona</label>
            <div className="grid grid-cols-2 gap-2.5">
              {(['JANAN', 'JANA'] as VoicePersona[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onUpdateSettings({ persona: p })}
                  className={`py-2.5 px-4 rounded-lg border text-sm font-medium transition-colors ${
                    s.persona === p
                      ? 'bg-cyan-600/20 border-cyan-400/70 text-cyan-100'
                      : 'bg-[#071020] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {p} ({p === 'JANAN' ? 'Male' : 'Female'})
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">JANAN Male Voice</label>
              <select
                value={s.ttsVoiceMale}
                onChange={(e) =>
                  onUpdateSettings({ ttsVoiceMale: e.target.value as AssistantSettings['ttsVoiceMale'] })
                }
                className="janan-input w-full rounded-lg px-3 py-2 text-sm"
              >
                <option value="Charon">Charon (Calm JARVIS)</option>
                <option value="Puck">Puck (Bright)</option>
                <option value="Fenrir">Fenrir (Deep)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1.5">JANA Female Voice</label>
              <select
                value={s.ttsVoiceFemale}
                onChange={(e) =>
                  onUpdateSettings({ ttsVoiceFemale: e.target.value as AssistantSettings['ttsVoiceFemale'] })
                }
                className="janan-input w-full rounded-lg px-3 py-2 text-sm"
              >
                <option value="Kore">Kore (Clear &amp; Poised)</option>
                <option value="Zephyr">Zephyr (Warm)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1.5">Language Mode</label>
            <select
              value={s.language}
              onChange={(e) => onUpdateSettings({ language: e.target.value as LanguageMode })}
              className="janan-input w-full rounded-lg px-3 py-2 text-sm"
            >
              <option value="auto">Auto (English &amp; Roman Urdu)</option>
              <option value="en">English Only</option>
              <option value="ur-rom">Roman Urdu Preferred</option>
            </select>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
            <div>
              <p className="text-sm font-medium text-slate-200">Auto-speak AI replies</p>
              <p className="text-xs text-slate-400">Read responses aloud automatically after chat replies</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={s.autoSpeakReplies}
              onClick={() => onUpdateSettings({ autoSpeakReplies: !s.autoSpeakReplies })}
              className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                s.autoSpeakReplies ? 'bg-cyan-600' : 'bg-slate-700'
              }`}
            >
              <span
                className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                  s.autoSpeakReplies ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onTestVoice(s.persona)}
              className="px-4 py-2 rounded-lg border border-slate-700 hover:border-cyan-500/40 text-xs font-medium text-slate-200 flex items-center gap-2"
            >
              <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
              Preview {s.persona} Voice
            </button>
            <select
              value={s.reminderSound}
              onChange={(e) =>
                onUpdateSettings({ reminderSound: e.target.value as AssistantSettings['reminderSound'] })
              }
              className="janan-input rounded-lg px-3 py-2 text-xs"
            >
              <option value="chime">Chime Alert</option>
              <option value="pulse">Pulse Alert</option>
              <option value="silent">Silent</option>
            </select>
            <button
              type="button"
              onClick={() => playReminderSound(s.reminderSound)}
              className="p-2 rounded-lg border border-slate-700 text-slate-300 hover:text-cyan-300"
              aria-label="Test reminder chime"
            >
              <Bell className="w-4 h-4" />
            </button>
          </div>
        </section>

        {/* Connectivity & Security Guardrails */}
        <section className="janan-panel rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Security &amp; Connectivity</h2>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>

          {(
            [
              {
                key: 'onlineMode',
                label: 'Online AI & Web Intelligence',
                desc: 'Disable to operate purely with local tasks, files, memory, and browser speech.',
              },
              {
                key: 'requireConfirmDelete',
                label: 'Confirm file & data deletions',
                desc: 'Require explicit dialog approval before deleting workspace files.',
              },
              {
                key: 'requireConfirmPower',
                label: 'Confirm Windows power actions',
                desc: 'Gate lock, restart, and shutdown behind confirmation prompts.',
              },
              {
                key: 'privacyStrict',
                label: 'Strict microphone privacy indicator',
                desc: 'Always highlight active microphone state in the top header.',
              },
            ] as const
          ).map((item) => (
            <div key={item.key} className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-200">{item.label}</p>
                <p className="text-xs text-slate-400">{item.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={s[item.key]}
                onClick={() => onUpdateSettings({ [item.key]: !s[item.key] })}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                  s[item.key] ? 'bg-cyan-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                    s[item.key] ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))}
        </section>
      </div>

      {/* Application Allowlist */}
      <section className="janan-panel rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Application Allowlist</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Only apps listed here can be launched directly via JANAN AI commands.
            </p>
          </div>
          <form onSubmit={addAllowlistApp} className="flex items-center gap-2">
            <input
              type="text"
              value={newApp}
              onChange={(e) => setNewApp(e.target.value)}
              placeholder="Add app name…"
              className="janan-input rounded-lg px-3 py-1.5 text-xs w-48"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </form>
        </div>

        <div className="divide-y divide-slate-800/70">
          {s.allowlistApps.map((app) => (
            <div key={app} className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-sm text-slate-200">{app}</span>
              <button
                type="button"
                aria-label={`Remove ${app}`}
                onClick={() => removeAllowlistApp(app)}
                className="p-1.5 rounded text-slate-400 hover:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
