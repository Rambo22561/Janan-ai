import React, { useEffect, useState } from 'react';
import {
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileCode2,
  FilePlus2,
  Folder,
  FolderPlus,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import type { WorkspaceEntry } from '../types/janan';

interface FileManagerViewProps {
  onRefreshStore: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export const FileManagerView: React.FC<FileManagerViewProps> = ({ onRefreshStore }) => {
  const [currentPath, setCurrentPath] = useState('');
  const [entries, setEntries] = useState<WorkspaceEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [openFile, setOpenFile] = useState<{ path: string; name: string; content: string } | null>(null);
  const [savingFile, setSavingFile] = useState(false);

  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [showNewFile, setShowNewFile] = useState(false);

  const [renameTarget, setRenameTarget] = useState<WorkspaceEntry | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceEntry | null>(null);

  const loadDir = async (dir: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/files/list?path=${encodeURIComponent(dir)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load folder');
      setEntries(data.entries || []);
      setCurrentPath(dir);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open folder.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDir('');
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      loadDir(currentPath);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/files/search?q=${encodeURIComponent(searchQuery.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Search failed');
      setEntries(data.entries || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenEntry = async (entry: WorkspaceEntry) => {
    if (entry.type === 'folder') {
      setSearchQuery('');
      setOpenFile(null);
      await loadDir(entry.path);
      return;
    }
    setError(null);
    try {
      const res = await fetch(`/api/files/read?path=${encodeURIComponent(entry.path)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Cannot read file');
      setOpenFile({ path: data.path, name: data.name, content: data.content });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open file.');
    }
  };

  const handleSaveFile = async () => {
    if (!openFile) return;
    setSavingFile(true);
    setError(null);
    try {
      const res = await fetch('/api/files/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: openFile.path, content: openFile.content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');
      setNotice(`Saved ${openFile.name}`);
      onRefreshStore();
      await loadDir(currentPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSavingFile(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const rel = currentPath ? `${currentPath}/${newFolderName.trim()}` : newFolderName.trim();
    const res = await fetch('/api/files/mkdir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: rel }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Folder creation failed');
      return;
    }
    setNewFolderName('');
    setShowNewFolder(false);
    setNotice(`Created folder "${rel}"`);
    onRefreshStore();
    await loadDir(currentPath);
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFileName.trim()) return;
    const rel = currentPath ? `${currentPath}/${newFileName.trim()}` : newFileName.trim();
    const res = await fetch('/api/files/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: rel, content: '' }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'File creation failed');
      return;
    }
    setNewFileName('');
    setShowNewFile(false);
    onRefreshStore();
    await loadDir(currentPath);
    setOpenFile({ path: data.path, name: data.path.split('/').pop() || newFileName, content: '' });
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    const res = await fetch('/api/files/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: renameTarget.path, newName: renameValue.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Rename failed');
      return;
    }
    setRenameTarget(null);
    setRenameValue('');
    setNotice('Item renamed.');
    onRefreshStore();
    await loadDir(currentPath);
  };

  const handleCopy = async (entry: WorkspaceEntry) => {
    const res = await fetch('/api/files/copy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: entry.path, destFolder: currentPath }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Copy failed');
      return;
    }
    setNotice(`Copied ${entry.name}`);
    onRefreshStore();
    await loadDir(currentPath);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const res = await fetch('/api/files/delete', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: deleteTarget.path, confirmed: true }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Delete failed');
    } else {
      if (openFile?.path === deleteTarget.path) setOpenFile(null);
      setNotice(`Deleted ${deleteTarget.name}`);
      onRefreshStore();
      await loadDir(currentPath);
    }
    setDeleteTarget(null);
  };

  const handleDownloadOpenFile = () => {
    if (!openFile) return;
    const blob = new Blob([openFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = openFile.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const crumbs = currentPath ? currentPath.split('/') : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">File Manager</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Sandboxed local workspace with real file creation, editing, search, and Phase 1 Python starter files.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowNewFolder((s) => !s);
              setShowNewFile(false);
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-700 hover:border-cyan-500/40 text-xs font-medium text-slate-200 flex items-center gap-1.5"
          >
            <FolderPlus className="w-3.5 h-3.5 text-cyan-400" />
            New Folder
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNewFile((s) => !s);
              setShowNewFolder(false);
            }}
            className="px-3.5 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white flex items-center gap-1.5"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            New File
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-100 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-cyan-300 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {showNewFolder && (
        <form onSubmit={handleCreateFolder} className="janan-panel rounded-xl p-4 flex items-center gap-2.5">
          <input
            autoFocus
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Folder name (e.g. FlutterApp)"
            className="janan-input flex-1 rounded-lg px-3 py-2 text-sm"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white">
            Create
          </button>
        </form>
      )}

      {showNewFile && (
        <form onSubmit={handleCreateFile} className="janan-panel rounded-xl p-4 flex items-center gap-2.5">
          <input
            autoFocus
            type="text"
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            placeholder="File name (e.g. notes.md or script.py)"
            className="janan-input flex-1 rounded-lg px-3 py-2 text-sm"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white">
            Create
          </button>
        </form>
      )}

      {/* Breadcrumb & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 text-xs flex-wrap">
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              loadDir('');
            }}
            className="text-cyan-300 hover:text-cyan-200 font-medium"
          >
            janan_workspace
          </button>
          {crumbs.map((seg, i) => {
            const pathToHere = crumbs.slice(0, i + 1).join('/');
            return (
              <React.Fragment key={pathToHere}>
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    loadDir(pathToHere);
                  }}
                  className="text-slate-200 hover:text-cyan-300"
                >
                  {seg}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <form onSubmit={handleSearch} className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search workspace files…"
            className="janan-input w-full rounded-lg pl-9 pr-3 py-2 text-xs"
          />
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Listing */}
        <section className={`${openFile ? 'lg:col-span-5' : 'lg:col-span-12'} janan-panel rounded-xl overflow-hidden`}>
          {loading ? (
            <div className="p-8 text-sm text-slate-400 text-center">Loading workspace…</div>
          ) : entries.length === 0 ? (
            <div className="p-10 text-sm text-slate-400 text-center">
              This folder is empty. Create a file or folder above.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {entries.map((entry) => (
                <div
                  key={entry.path}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => handleOpenEntry(entry)}
                    className="flex items-center gap-3 min-w-0 text-left flex-1"
                  >
                    {entry.type === 'folder' ? (
                      <Folder className="w-4 h-4 text-cyan-400 shrink-0" />
                    ) : (
                      <FileCode2 className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm text-slate-100 truncate">{entry.name}</p>
                      <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {entry.type === 'folder' ? 'Folder' : formatBytes(entry.size)}
                        {' · '}
                        {new Date(entry.modifiedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Copy"
                      onClick={() => handleCopy(entry)}
                      className="p-1.5 rounded text-slate-400 hover:text-cyan-300"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Rename"
                      onClick={() => {
                        setRenameTarget(entry);
                        setRenameValue(entry.name);
                      }}
                      className="p-1.5 rounded text-slate-400 hover:text-cyan-300"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Delete"
                      onClick={() => setDeleteTarget(entry)}
                      className="p-1.5 rounded text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* File editor */}
        {openFile && (
          <section className="lg:col-span-7 janan-panel rounded-xl flex flex-col min-h-[420px] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-white truncate">{openFile.name}</p>
                <p className="text-[11px] font-mono text-slate-400 truncate">{openFile.path}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadOpenFile}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200 hover:bg-slate-800/70 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={handleSaveFile}
                  disabled={savingFile}
                  className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-medium text-white flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingFile ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
            <textarea
              value={openFile.content}
              onChange={(e) => setOpenFile({ ...openFile, content: e.target.value })}
              className="flex-1 w-full bg-[#050a14] p-4 font-mono text-xs text-cyan-100/95 leading-relaxed focus:outline-none resize-none"
              spellCheck={false}
            />
          </section>
        )}
      </div>

      {renameTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={handleRenameSubmit} className="janan-panel rounded-xl p-6 w-full max-w-sm space-y-4">
            <h3 className="text-base font-semibold text-white">Rename {renameTarget.name}</h3>
            <input
              autoFocus
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="janan-input w-full rounded-lg px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-700 text-xs text-slate-200"
              >
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-600 text-xs font-medium text-white">
                Rename
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.type || 'item'}?`}
        description={`Permanently remove "${deleteTarget?.path || ''}" from the JANAN workspace?`}
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
};
