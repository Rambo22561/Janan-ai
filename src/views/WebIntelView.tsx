import React, { useState } from 'react';
import { ExternalLink, Globe, Search, WifiOff } from 'lucide-react';
import { SafeMarkdown } from '../components/SafeMarkdown';
import type { JananStore, ResearchRecord } from '../types/janan';

interface WebIntelViewProps {
  store: JananStore;
  onRefreshStore: () => void;
}

export const WebIntelView: React.FC<WebIntelViewProps> = ({ store, onRefreshStore }) => {
  const [query, setQuery] = useState('');
  const [urlsText, setUrlsText] = useState('');
  const [mode, setMode] = useState<'search' | 'summarize' | 'compare'>('search');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ResearchRecord[]>([]);

  const handleResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    const urls = urlsText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch('/api/ai/web-research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim(), urls, mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Research request failed');
      const record: ResearchRecord = {
        id: `res_${Date.now()}`,
        query: query.trim(),
        urls,
        mode,
        answer: data.answer || '',
        sources: data.sources || [],
        timestamp: new Date().toISOString(),
      };
      setResults((prev) => [record, ...prev]);
      onRefreshStore();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete web research.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Web Intelligence</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Search current information, summarize web pages, compare technical options, and inspect verified source links.
        </p>
      </div>

      {!store.settings.onlineMode && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-center gap-3 text-sm text-amber-200">
          <WifiOff className="w-5 h-5 shrink-0" />
          <span>
            Offline Mode is enabled. Web Intelligence requires internet access — enable Online Mode in Settings to search live pages.
          </span>
        </div>
      )}

      <form onSubmit={handleResearch} className="janan-panel rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#071020] border border-slate-800/80 w-fit">
          {(
            [
              { id: 'search', label: 'Search & Research' },
              { id: 'summarize', label: 'Summarize URL / Topic' },
              { id: 'compare', label: 'Compare Options' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                mode === m.id ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1.5">Research Question or Topic</label>
            <input
              type="text"
              required
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                mode === 'compare'
                  ? 'e.g. Compare faster-whisper vs Vosk for offline Windows speech recognition'
                  : mode === 'summarize'
                  ? 'e.g. Summarize the key changes and setup requirements'
                  : 'e.g. Best PySide6 dark theme patterns for Python 3.13'
              }
              className="janan-input w-full rounded-lg px-4 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1.5">
              Optional Public URLs (one per line or comma-separated)
            </label>
            <textarea
              rows={2}
              value={urlsText}
              onChange={(e) => setUrlsText(e.target.value)}
              placeholder="https://docs.python.org/3.13/whatsnew/3.13.html"
              className="janan-input w-full rounded-lg px-3.5 py-2 text-xs font-mono resize-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => {
                setMode('compare');
                setQuery('Compare Ollama llama3.2:3b vs qwen2.5:3b on 16GB RAM with MX330 2GB GPU');
              }}
              className="hover:text-cyan-300"
            >
              Compare local LLMs
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                setMode('search');
                setQuery('Latest Kokoro ONNX voice models and Python installation steps');
              }}
              className="hover:text-cyan-300"
            >
              Kokoro ONNX setup
            </button>
          </div>
          <button
            type="submit"
            disabled={loading || !store.settings.onlineMode}
            className="px-5 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-2 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            {loading ? 'Researching…' : 'Run Research'}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {results.length === 0 ? (
        <section className="janan-panel rounded-xl py-12 px-6 text-center">
          <Globe className="w-8 h-8 text-cyan-400/50 mx-auto" />
          <p className="mt-3 text-sm text-slate-300">No web intelligence briefs yet.</p>
          <p className="mt-1 text-xs text-slate-400">
            Ask a current programming question, paste a public URL to summarize, or compare technologies above.
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {results.map((rec) => (
            <article key={rec.id} className="janan-panel rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-800/80">
                <h2 className="text-base font-semibold text-white">{rec.query}</h2>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {rec.mode} · {new Date(rec.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <SafeMarkdown content={rec.answer} />
              {rec.sources.length > 0 && (
                <div className="pt-3 border-t border-slate-800/80">
                  <p className="text-xs font-medium text-slate-400 mb-2">Verified Sources</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {rec.sources.map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-[#071020] border border-slate-800 hover:border-cyan-500/40 px-3 py-2 text-xs text-cyan-300 flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{src.title || src.url}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
