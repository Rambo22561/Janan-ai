import fs from 'fs';
import path from 'path';
import type { WorkspaceEntry } from '../src/types/janan';

export const WORKSPACE_ROOT = path.resolve(process.cwd(), 'janan_workspace');

function ensureSeededWorkspace(): void {
  if (!fs.existsSync(WORKSPACE_ROOT)) {
    fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });
  }
  const starterDir = path.join(WORKSPACE_ROOT, 'JANAN_AI_Desktop_Starter');
  if (!fs.existsSync(starterDir)) {
    fs.mkdirSync(path.join(starterDir, 'app'), { recursive: true });
    fs.mkdirSync(path.join(starterDir, 'config'), { recursive: true });
    fs.mkdirSync(path.join(WORKSPACE_ROOT, 'StudyNotes'), { recursive: true });

    fs.writeFileSync(
      path.join(starterDir, 'requirements.txt'),
      [
        '# JANAN AI — Phase 1 Dependencies (Windows 11 / Python 3.13)',
        'PySide6>=6.8.0',
        'psutil>=6.1.0',
        'python-dotenv>=1.0.1',
        '',
        '# Upcoming Phase 2-4 packages (install when needed):',
        '# google-genai',
        '# faster-whisper',
        '# kokoro-onnx',
        '# sounddevice',
        '# pyautogui',
      ].join('\n'),
      'utf-8'
    );

    fs.writeFileSync(
      path.join(starterDir, 'config', 'settings.json'),
      JSON.stringify(
        {
          assistant_name: 'JANAN AI',
          default_persona: 'JANAN',
          voices: {
            JANAN: 'am_michael',
            JANA: 'af_nicole',
          },
          language_mode: 'auto',
          wake_word: 'JANAN',
          require_confirm_delete: true,
          require_confirm_power: true,
          allowlisted_apps: ['code', 'chrome', 'explorer', 'notepad'],
        },
        null,
        2
      ),
      'utf-8'
    );

    fs.writeFileSync(
      path.join(starterDir, 'main.py'),
      [
        '"""JANAN AI — Phase 1 Desktop Entry Point (PySide6)"""',
        'import sys',
        'from PySide6.QtWidgets import QApplication, QMainWindow, QLabel, QVBoxLayout, QWidget',
        'from PySide6.QtCore import Qt',
        'import psutil',
        '',
        '',
        'class JananMainWindow(QMainWindow):',
        '    def __init__(self):',
        '        super().__init__()',
        '        self.setWindowTitle("JANAN AI — Phase 1 Desktop")',
        '        self.resize(1100, 720)',
        '        self.setStyleSheet("background-color: #040812; color: #E8F0FE;")',
        '',
        '        container = QWidget()',
        '        layout = QVBoxLayout(container)',
        '        cpu = psutil.cpu_percent(interval=0.2)',
        '        ram = psutil.virtual_memory().percent',
        '        title = QLabel("JANAN AI — Online")',
        '        title.setAlignment(Qt.AlignCenter)',
        '        title.setStyleSheet("font-size: 28px; color: #22D3EE; font-weight: bold;")',
        '        metrics = QLabel(f"CPU: {cpu}%   |   RAM: {ram}%")',
        '        metrics.setAlignment(Qt.AlignCenter)',
        '        metrics.setStyleSheet("font-size: 15px; color: #8BA0BE;")',
        '        layout.addStretch()',
        '        layout.addWidget(title)',
        '        layout.addWidget(metrics)',
        '        layout.addStretch()',
        '        self.setCentralWidget(container)',
        '',
        '',
        'if __name__ == "__main__":',
        '    app = QApplication(sys.argv)',
        '    win = JananMainWindow()',
        '    win.show()',
        '    sys.exit(app.exec())',
      ].join('\n'),
      'utf-8'
    );

    fs.writeFileSync(
      path.join(starterDir, 'PHASE_1_GUIDE.md'),
      [
        '# JANAN AI — Windows 11 Setup Guide (Phase 1)',
        '',
        '## Target Hardware',
        '- OS: Windows 11 Pro 64-bit',
        '- CPU: Intel Core i7-1165G7 (4C / 8T)',
        '- RAM: 16 GB',
        '- GPU: Intel Iris Xe + NVIDIA GeForce MX330 (2 GB VRAM)',
        '',
        '## Terminal Commands (PowerShell)',
        '```powershell',
        'mkdir JANAN_AI',
        'cd JANAN_AI',
        'python -m venv .venv',
        '.venv\\Scripts\\Activate.ps1',
        'pip install -r requirements.txt',
        'python main.py',
        '```',
        '',
        '## Hardware Tip (Roman Urdu)',
        'Aapke MX330 mein 2 GB VRAM hai, is liye local LLM (Ollama) mein 3B–4B quantized models (e.g., `llama3.2:3b` ya `qwen2.5:3b`) smoothly chalenge. Heavy reasoning aur live voice ke liye cloud API (Gemini) best performance deta hai.',
      ].join('\n'),
      'utf-8'
    );

    fs.writeFileSync(
      path.join(WORKSPACE_ROOT, 'StudyNotes', 'roadmap.md'),
      [
        '# Learning Roadmap',
        '',
        '1. Phase 1: Project foundation & PySide6 interface',
        '2. Phase 2: Conversational AI engine (English + Roman Urdu)',
        '3. Phase 3: Voice input (faster-whisper) & TTS (Kokoro ONNX)',
        '4. Phase 4: Permission-based PC Control',
        '5. Phase 5: SQLite Task Manager & smart reminders',
        '6. Phase 6: Personal Memory vault',
        '7. Phase 7: Web Intelligence & grounding',
        '8. Phase 8: Smart Automation workflows',
        '9. Phase 9: Security audit & allowlists',
        '10. Phase 10: Packaging with PyInstaller',
      ].join('\n'),
      'utf-8'
    );
  }
}

export function resolveSafePath(relativePath = ''): string {
  ensureSeededWorkspace();
  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(WORKSPACE_ROOT, normalized);
  if (resolved !== WORKSPACE_ROOT && !resolved.startsWith(WORKSPACE_ROOT + path.sep)) {
    throw new Error('Access denied: path escapes the sandboxed JANAN workspace.');
  }
  return resolved;
}

export function toRelativePath(absPath: string): string {
  const rel = path.relative(WORKSPACE_ROOT, absPath).replace(/\\/g, '/');
  return rel === '' ? '' : rel;
}

export function listWorkspace(relativePath = ''): WorkspaceEntry[] {
  const target = resolveSafePath(relativePath);
  if (!fs.existsSync(target)) {
    throw new Error('Folder not found.');
  }
  const stat = fs.statSync(target);
  if (!stat.isDirectory()) {
    throw new Error('Target path is not a folder.');
  }
  const entries = fs.readdirSync(target, { withFileTypes: true });
  return entries
    .map((entry) => {
      const full = path.join(target, entry.name);
      const s = fs.statSync(full);
      const ext = entry.isFile() ? path.extname(entry.name).toLowerCase() : undefined;
      return {
        name: entry.name,
        path: toRelativePath(full),
        type: entry.isDirectory() ? 'folder' : 'file',
        size: entry.isDirectory() ? 0 : s.size,
        modifiedAt: s.mtime.toISOString(),
        extension: ext,
      } satisfies WorkspaceEntry;
    })
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

export function searchWorkspace(query: string): WorkspaceEntry[] {
  ensureSeededWorkspace();
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: WorkspaceEntry[] = [];

  function walk(dir: string) {
    if (results.length >= 60) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.name.toLowerCase().includes(q)) {
        const s = fs.statSync(full);
        results.push({
          name: entry.name,
          path: toRelativePath(full),
          type: entry.isDirectory() ? 'folder' : 'file',
          size: entry.isDirectory() ? 0 : s.size,
          modifiedAt: s.mtime.toISOString(),
          extension: entry.isFile() ? path.extname(entry.name).toLowerCase() : undefined,
        });
      }
      if (entry.isDirectory()) {
        walk(full);
      }
    }
  }
  walk(WORKSPACE_ROOT);
  return results;
}

export function readWorkspaceFile(relativePath: string): { path: string; name: string; content: string; size: number } {
  const target = resolveSafePath(relativePath);
  if (!fs.existsSync(target)) throw new Error('File not found.');
  const s = fs.statSync(target);
  if (!s.isFile()) throw new Error('Cannot read a folder.');
  if (s.size > 512 * 1024) throw new Error('File exceeds 512 KB text preview limit.');
  const content = fs.readFileSync(target, 'utf-8');
  return {
    path: toRelativePath(target),
    name: path.basename(target),
    content,
    size: s.size,
  };
}

export function createWorkspaceFolder(relativePath: string): string {
  const clean = relativePath.trim();
  if (!clean) throw new Error('Folder name is required.');
  const target = resolveSafePath(clean);
  if (target === WORKSPACE_ROOT) throw new Error('Invalid folder path.');
  fs.mkdirSync(target, { recursive: true });
  return toRelativePath(target);
}

export function writeWorkspaceFile(relativePath: string, content: string): string {
  const target = resolveSafePath(relativePath);
  if (target === WORKSPACE_ROOT) throw new Error('Invalid file path.');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf-8');
  return toRelativePath(target);
}

export function renameWorkspaceEntry(relativePath: string, newName: string): string {
  const safeName = newName.trim();
  if (!safeName || safeName.includes('/') || safeName.includes('\\') || safeName === '.' || safeName === '..') {
    throw new Error('Invalid target name.');
  }
  const source = resolveSafePath(relativePath);
  if (source === WORKSPACE_ROOT) throw new Error('Cannot rename workspace root.');
  if (!fs.existsSync(source)) throw new Error('Item not found.');
  const destination = resolveSafePath(path.join(path.dirname(relativePath), safeName));
  if (fs.existsSync(destination)) throw new Error('An item with that name already exists.');
  fs.renameSync(source, destination);
  return toRelativePath(destination);
}

export function copyWorkspaceEntry(relativePath: string, destFolder = ''): string {
  const source = resolveSafePath(relativePath);
  if (source === WORKSPACE_ROOT || !fs.existsSync(source)) throw new Error('Source item not found.');
  const destDir = resolveSafePath(destFolder);
  if (!fs.existsSync(destDir) || !fs.statSync(destDir).isDirectory()) throw new Error('Destination folder not found.');
  const baseName = path.basename(source);
  const ext = path.extname(baseName);
  const stem = ext ? baseName.slice(0, -ext.length) : baseName;
  let candidate = path.join(destDir, baseName);
  if (fs.existsSync(candidate)) {
    candidate = path.join(destDir, `${stem}_copy${ext}`);
  }
  fs.cpSync(source, candidate, { recursive: true });
  return toRelativePath(candidate);
}

export function moveWorkspaceEntry(relativePath: string, destFolder: string): string {
  const source = resolveSafePath(relativePath);
  if (source === WORKSPACE_ROOT || !fs.existsSync(source)) throw new Error('Source item not found.');
  const destDir = resolveSafePath(destFolder);
  if (!fs.existsSync(destDir) || !fs.statSync(destDir).isDirectory()) throw new Error('Destination folder not found.');
  const dest = path.join(destDir, path.basename(source));
  if (dest === source) return relativePath;
  if (dest.startsWith(source + path.sep)) throw new Error('Cannot move a folder into itself.');
  if (fs.existsSync(dest)) throw new Error('Destination already contains an item with that name.');
  fs.renameSync(source, dest);
  return toRelativePath(dest);
}

export function deleteWorkspaceEntry(relativePath: string): void {
  const target = resolveSafePath(relativePath);
  if (target === WORKSPACE_ROOT) throw new Error('Cannot delete workspace root.');
  if (!fs.existsSync(target)) throw new Error('Item not found.');
  fs.rmSync(target, { recursive: true, force: false });
}
