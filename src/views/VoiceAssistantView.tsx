import React, { useEffect, useState } from 'react';
import { Mic, MicOff, Square, Volume2 } from 'lucide-react';
import { JananCore } from '../components/JananCore';
import { WaveformVisualizer } from '../components/WaveformVisualizer';
import type { AssistantStatus, JananStore, VoicePersona } from '../types/janan';

interface VoiceAssistantViewProps {
  store: JananStore;
  status: AssistantStatus;
  analyser: AnalyserNode | null;
  audioLevel: number;
  liveTranscript: string;
  lastVoiceReply: string;
  voiceError: string | null;
  micSupported: boolean;
  onToggleListen: () => void;
  onStopSpeaking: () => void;
  onEmergencyStop: () => void;
  onSwitchPersona: (persona: VoicePersona) => void;
  onUpdateWakeWord: (enabled: boolean, word: string) => void;
  onTestVoice: (persona: VoicePersona) => void;
}

const VOICE_EXAMPLES = [
  'Hello JANAN, what can you do?',
  'What tasks do I have today?',
  'Remind me to study at 8 PM',
  'How much RAM is being used?',
  'Mere liye Study Mode start karo',
  'Switch voice to JANA',
];

export const VoiceAssistantView: React.FC<VoiceAssistantViewProps> = ({
  store,
  status,
  analyser,
  audioLevel,
  liveTranscript,
  lastVoiceReply,
  voiceError,
  micSupported,
  onToggleListen,
  onStopSpeaking,
  onEmergencyStop,
  onSwitchPersona,
  onUpdateWakeWord,
  onTestVoice,
}) => {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDevice, setSelectedDevice] = useState('default');
  const [wakeInput, setWakeInput] = useState(store.settings.wakeWord);

  useEffect(() => {
    setWakeInput(store.settings.wakeWord);
  }, [store.settings.wakeWord]);

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => setDevices(list.filter((d) => d.kind === 'audioinput')))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <section className="janan-panel rounded-2xl p-6 lg:p-10 flex flex-col items-center text-center">
        <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
          {(['JANAN', 'JANA'] as VoicePersona[]).map((p) => {
            const active = store.settings.persona === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onSwitchPersona(p)}
                className={`px-4 py-2.5 min-h-[44px] rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-cyan-600 text-white'
                    : 'bg-[#071020] border border-slate-800 text-slate-300 hover:border-cyan-500/40'
                }`}
              >
                {p} · {p === 'JANAN' ? `Male (${store.settings.ttsVoiceMale})` : `Female (${store.settings.ttsVoiceFemale})`}
              </button>
            );
          })}
        </div>

        <JananCore
          status={status}
          persona={store.settings.persona}
          size="xl"
          audioLevel={audioLevel}
          onClick={onToggleListen}
        />

        <div className="mt-6 w-full max-w-2xl rounded-xl bg-[#050b17] border border-cyan-500/15 px-5 py-3">
          <WaveformVisualizer status={status} analyser={analyser} height={76} />
        </div>

        <div className="mt-5 max-w-xl min-h-[56px]">
          <p className="text-sm text-cyan-200 font-medium">
            {status === 'listening'
              ? liveTranscript || 'Listening… speak now, then pause 2 seconds or tap Send Voice.'
              : status === 'thinking'
              ? liveTranscript
                ? `You said: "${liveTranscript}" — replying…`
                : 'Transcribing voice and preparing response…'
              : status === 'speaking'
              ? 'Speaking response aloud… tap Stop Voice to interrupt.'
              : 'Tap Start Voice or click the AI Core to speak.'}
          </p>
          {lastVoiceReply && status !== 'listening' && (
            <p className="mt-2 text-xs text-slate-300 leading-relaxed line-clamp-3">{lastVoiceReply}</p>
          )}
        </div>

        {voiceError && (
          <div className="mt-3 max-w-lg rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {voiceError}
          </div>
        )}

        {!micSupported && (
          <p className="mt-3 text-xs text-amber-300">
            Microphone recording is unavailable in this browser context. Open the app directly over HTTPS in Chrome or Safari to enable voice commands.
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onToggleListen}
            className={`px-6 py-3 min-h-[46px] rounded-lg text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
              status === 'listening'
                ? 'bg-teal-600 hover:bg-teal-500 text-white'
                : 'bg-cyan-600 hover:bg-cyan-500 text-white'
            }`}
          >
            {status === 'listening' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {status === 'listening' ? 'Stop & Send Voice' : 'Start Voice'}
          </button>

          {status === 'speaking' && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="px-4 py-3 min-h-[46px] rounded-lg border border-amber-500/50 text-amber-300 hover:bg-amber-500/15 text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Interrupt Voice
            </button>
          )}

          <button
            type="button"
            onClick={() => onTestVoice(store.settings.persona)}
            className="px-4 py-3 min-h-[46px] rounded-lg border border-slate-700 hover:border-cyan-500/40 text-slate-200 text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4" />
            Test Voice
          </button>

          <button
            type="button"
            onClick={onEmergencyStop}
            className="px-4 py-3 min-h-[46px] rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/15 text-sm font-medium transition-colors whitespace-nowrap"
          >
            Stop All Audio
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="janan-panel rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Microphone &amp; Wake Word</h2>
          <div className="space-y-2">
            <label className="text-xs text-slate-400 block">Input Microphone</label>
            <select
              value={selectedDevice}
              onChange={(e) => setSelectedDevice(e.target.value)}
              className="janan-input w-full rounded-lg px-3 py-2 text-sm"
            >
              <option value="default">System Default Microphone</option>
              {devices.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Microphone ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>
          <div className="pt-2 border-t border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-200">Wake Word Activation</p>
                <p className="text-xs text-slate-400">Listens only when explicitly enabled</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={store.settings.wakeWordEnabled}
                onClick={() => onUpdateWakeWord(!store.settings.wakeWordEnabled, wakeInput)}
                className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                  store.settings.wakeWordEnabled ? 'bg-cyan-600' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${
                    store.settings.wakeWordEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={wakeInput}
                onChange={(e) => setWakeInput(e.target.value)}
                placeholder="Wake word (e.g. JANAN)"
                className="janan-input flex-1 rounded-lg px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => onUpdateWakeWord(store.settings.wakeWordEnabled, wakeInput || 'JANAN')}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-white transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </section>

        <section className="janan-panel rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-white">Voice Command Examples</h2>
          <p className="text-xs text-slate-400">
            Speak these naturally in English or Roman Urdu. Click any line to preview it.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {VOICE_EXAMPLES.map((example) => (
              <div
                key={example}
                className="rounded-lg bg-[#071020] border border-slate-800/80 px-3.5 py-2.5 text-xs text-slate-200"
              >
                &ldquo;{example}&rdquo;
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-400">
            Desktop Python mapping: JANAN uses <span className="font-mono text-cyan-300">am_michael</span> and JANA uses <span className="font-mono text-cyan-300">af_nicole</span> via Kokoro ONNX. In this web workspace, Gemini Neural TTS drives live voice playback with browser speech fallback offline.
          </p>
        </section>
      </div>
    </div>
  );
};
