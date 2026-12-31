import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Mic,
  Plus,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { SafeMarkdown } from '../components/SafeMarkdown';
import type {
  AssistantStatus,
  ConversationThread,
  JananStore,
  PendingConfirmation,
} from '../types/janan';

interface ChatViewProps {
  store: JananStore;
  activeConvId: string;
  onSelectConv: (id: string) => void;
  onNewConv: () => void;
  onDeleteConv: (id: string) => void;
  onSendMessage: (text: string) => Promise<void>;
  onSpeakMessage: (text: string) => void;
  onStopSpeaking: () => void;
  onToggleListen: () => void;
  onResolveConfirmation: (conf: PendingConfirmation, approved: boolean) => void;
  status: AssistantStatus;
  draftError: string | null;
}

const STARTER_PROMPTS = [
  'Tomorrow at 9 AM remind me to test my Flutter project',
  'Meri pasand save karo: Mujhe clean dark UI aur Roman Urdu explanations pasand hain',
  'Create a new folder called WebsiteProject in my workspace',
  'Search latest Python 3.13 performance improvements',
];

export const ChatView: React.FC<ChatViewProps> = ({
  store,
  activeConvId,
  onSelectConv,
  onNewConv,
  onDeleteConv,
  onSendMessage,
  onSpeakMessage,
  onStopSpeaking,
  onToggleListen,
  onResolveConfirmation,
  status,
  draftError,
}) => {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeConv: ConversationThread | undefined =
    store.conversations.find((c) => c.id === activeConvId) || store.conversations[0];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.messages.length, status]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || status === 'thinking') return;
    setInput('');
    await onSendMessage(trimmed);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-8.5rem)] min-h-[540px]">
      {/* Conversations sidebar */}
      <aside className="lg:col-span-3 janan-panel rounded-xl p-4 flex flex-col min-h-0">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <h2 className="text-sm font-semibold text-white">Conversations</h2>
          <button
            type="button"
            onClick={onNewConv}
            className="px-2.5 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/35 text-cyan-200 text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>

        <div className="mt-3 space-y-1.5 overflow-y-auto flex-1 pr-1">
          {store.conversations.map((conv) => {
            const isSelected = conv.id === activeConv?.id;
            return (
              <div
                key={conv.id}
                className={`group flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-cyan-500/15 border border-cyan-500/35 text-white'
                    : 'hover:bg-slate-800/60 border border-transparent text-slate-300'
                }`}
                onClick={() => onSelectConv(conv.id)}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">{conv.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                    {conv.messages.length} msgs · {new Date(conv.updatedAt).toLocaleDateString()}
                  </p>
                </div>
                {store.conversations.length > 1 && (
                  <button
                    type="button"
                    aria-label="Delete conversation"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConv(conv.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-rose-400 transition-opacity"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Main chat pane */}
      <section className="lg:col-span-9 janan-panel rounded-xl flex flex-col min-h-0 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              {activeConv?.title || `${store.settings.persona} AI Conversation`}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Persona: {store.settings.persona} · Language:{' '}
              {store.settings.language === 'ur-rom'
                ? 'Roman Urdu'
                : store.settings.language === 'en'
                ? 'English'
                : 'Auto Bilingual'}
              {' · '}Tool calling &amp; search active
            </p>
          </div>
          {status === 'speaking' && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-medium flex items-center gap-1.5 hover:bg-rose-500/30 transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop Voice
            </button>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {activeConv?.messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div className="flex items-center gap-2 mb-1 text-[11px] text-slate-400 font-mono tabular-nums">
                <span>{msg.role === 'user' ? 'You' : msg.persona || store.settings.persona}</span>
                <span>·</span>
                <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>

              <div
                className={`max-w-[88%] rounded-xl px-4 py-3 ${
                  msg.role === 'user'
                    ? 'bg-cyan-600/20 border border-cyan-500/30 text-[#E8F0FE] text-sm leading-relaxed'
                    : 'bg-[#071020] border border-slate-800/90 text-[#E8F0FE]'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <SafeMarkdown content={msg.content} />
                )}

                {/* Executed tool action receipts */}
                {msg.actions && msg.actions.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 space-y-1.5">
                    {msg.actions.map((act, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs">
                        <span
                          className={`font-medium shrink-0 ${
                            act.status === 'executed'
                              ? 'text-emerald-400'
                              : act.status === 'requires_confirmation'
                              ? 'text-amber-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {act.status === 'executed'
                            ? 'Action executed'
                            : act.status === 'requires_confirmation'
                            ? 'Needs approval'
                            : 'Blocked'}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-300">
                          {act.summary}
                          {act.details ? ` — ${act.details}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Pending Confirmation prompt */}
                {msg.pendingConfirmation && (
                  <div className="mt-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/35">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-amber-200">
                          Confirmation required: {msg.pendingConfirmation.action}
                        </p>
                        <p className="text-xs text-slate-300 mt-0.5">
                          {msg.pendingConfirmation.reason}
                        </p>
                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onResolveConfirmation(msg.pendingConfirmation!, true)}
                            className="px-3 py-1 rounded-md bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium flex items-center gap-1 transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onResolveConfirmation(msg.pendingConfirmation!, false)}
                            className="px-3 py-1 rounded-md border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs font-medium flex items-center gap-1 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Grounded citations */}
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-800/80">
                    <p className="text-[11px] text-slate-400 mb-1">Sources</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {msg.sources.map((src, si) => (
                        <a
                          key={si}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-cyan-300 hover:text-cyan-200 flex items-center gap-1"
                        >
                          <span className="truncate max-w-[220px]">{src.title || src.url}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {msg.role === 'assistant' && (
                <button
                  type="button"
                  onClick={() => onSpeakMessage(msg.content)}
                  className="mt-1.5 text-[11px] text-slate-400 hover:text-cyan-300 flex items-center gap-1 transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Speak with {msg.persona || store.settings.persona}
                </button>
              )}
            </div>
          ))}

          {status === 'thinking' && (
            <div className="flex items-start gap-2 text-xs text-cyan-300">
              <span>{store.settings.persona} is thinking and checking context…</span>
            </div>
          )}

          {draftError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
              {draftError}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Quick prompts strip */}
        {activeConv && activeConv.messages.length <= 2 && (
          <div className="px-5 pb-2 flex flex-wrap gap-2">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => setInput(prompt)}
                className="text-left text-xs text-slate-300 hover:text-cyan-200 border border-slate-800 hover:border-cyan-500/40 rounded-lg px-3 py-1.5 bg-[#070f1d] transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handleSubmit} className="p-4 border-t border-slate-800/80 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleListen}
            aria-label="Voice input"
            className={`p-2.5 rounded-lg border transition-colors shrink-0 ${
              status === 'listening'
                ? 'bg-teal-500/20 border-teal-400 text-teal-300'
                : 'border-slate-700 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200'
            }`}
          >
            <Mic className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Message ${store.settings.persona} in English or Roman Urdu…`}
            className="janan-input flex-1 rounded-lg px-4 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={status === 'thinking' || !input.trim()}
            className="px-4 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </form>
      </section>
    </div>
  );
};
