import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ActivityCategory,
  ActivityLog,
  AssistantSettings,
  JananStore,
  MemoryItem,
} from '../src/types/janan';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'janan_store.json');

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

export function containsSensitiveSecret(text: string): boolean {
  const patterns = [
    /\bsk-[a-zA-Z0-9_-]{20,}\b/,
    /\bAIza[0-9A-Za-z_-]{20,}\b/,
    /\bghp_[a-zA-Z0-9]{20,}\b/,
    /\b(password|passcode|api[_ -]?key|secret[_ -]?key|private[_ -]?key)\s*[:=]\s*\S{4,}/i,
    /-----BEGIN (RSA |EC )?PRIVATE KEY-----/,
  ];
  return patterns.some((re) => re.test(text));
}

function createInitialStore(): JananStore {
  const now = new Date().toISOString();
  const today = todayIso();
  const tomorrow = tomorrowIso();

  return {
    tasks: [
      {
        id: 'task_flutter_01',
        title: 'Work on Flutter project UI & navigation',
        dueDate: tomorrow,
        dueTime: '09:00',
        priority: 'high',
        recurring: 'none',
        completed: false,
        notes: 'Review screen widgets and prepare API service layer in Android Studio.',
        createdAt: now,
      },
      {
        id: 'task_study_02',
        title: 'Python 3.13 async & PySide6 practice',
        dueDate: today,
        dueTime: '20:00',
        priority: 'high',
        recurring: 'daily',
        completed: false,
        notes: 'Complete Phase 1 main window layout and signal/slot event practice.',
        createdAt: now,
      },
      {
        id: 'task_voice_03',
        title: 'Test Kokoro ONNX voice samples (am_michael / af_nicole)',
        dueDate: tomorrow,
        dueTime: '15:30',
        priority: 'medium',
        recurring: 'none',
        completed: false,
        notes: 'Benchmark CPU inference latency on Intel Core i7-1165G7.',
        createdAt: now,
      },
      {
        id: 'task_backup_04',
        title: 'Organize Desktop study notes into project folder',
        dueDate: today,
        dueTime: '22:00',
        priority: 'low',
        recurring: 'weekly',
        completed: false,
        notes: 'Keep documents grouped by subject after user approval.',
        createdAt: now,
      },
    ],
    memories: [
      {
        id: 'mem_01',
        category: 'preferences',
        title: 'Bilingual Communication Style',
        content: 'User prefers natural, step-by-step explanations in simple English and Roman Urdu.',
        approved: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem_02',
        category: 'projects',
        title: 'JANAN AI Desktop Companion',
        content: 'Building a modular JARVIS-style personal AI assistant with Python 3.13, PySide6, SQLite, faster-whisper, and Kokoro ONNX.',
        approved: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem_03',
        category: 'apps',
        title: 'Primary Development Hardware & Tools',
        content: 'Windows 11 Pro 64-bit, Intel Core i7-1165G7, 16 GB RAM, Iris Xe + NVIDIA MX330. Uses VS Code and Android Studio.',
        approved: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'mem_04',
        category: 'instructions',
        title: 'Safety & Confirmation Policy',
        content: 'Always request explicit user confirmation before deleting files, closing important apps, or running system power actions.',
        approved: true,
        createdAt: now,
        updatedAt: now,
      },
    ],
    automations: [
      {
        id: 'auto_study',
        name: 'Study Mode',
        trigger: 'Voice phrase: "Study Mode"',
        condition: 'Manual or voice trigger',
        action: 'Open VS Code, focus study folder in workspace, mute distractions',
        schedule: 'On Demand',
        enabled: true,
        requiresConfirmation: false,
        lastRun: null,
        runCount: 0,
        commandScript: 'code "$HOME\\Documents\\JANAN_Study"',
      },
      {
        id: 'auto_morning',
        name: 'Morning Task Briefing',
        trigger: 'Scheduled time: 08:00 AM',
        condition: 'When assistant is online',
        action: 'Summarize high-priority tasks for today and read aloud with active persona',
        schedule: 'Daily · 08:00',
        enabled: true,
        requiresConfirmation: false,
        lastRun: null,
        runCount: 0,
      },
      {
        id: 'auto_battery',
        name: 'Low Battery Guard',
        trigger: 'Battery level below 20%',
        condition: 'Not plugged into AC charger',
        action: 'Send smart notification and suggest saving open work',
        schedule: 'Continuous check',
        enabled: true,
        requiresConfirmation: false,
        lastRun: null,
        runCount: 0,
      },
      {
        id: 'auto_night',
        name: 'Good Night Routine',
        trigger: 'Voice phrase: "Good Night"',
        condition: 'Requires explicit confirmation',
        action: 'List active tasks for tomorrow and request confirmation to close selected apps',
        schedule: 'On Demand',
        enabled: true,
        requiresConfirmation: true,
        lastRun: null,
        runCount: 0,
      },
      {
        id: 'auto_organize',
        name: 'Workspace File Organizer',
        trigger: 'Manual approval trigger',
        condition: 'Sandboxed workspace folder only',
        action: 'Sort ungrouped files into Notes, Scripts, and Config folders after review',
        schedule: 'Weekly · Sunday 21:00',
        enabled: false,
        requiresConfirmation: true,
        lastRun: null,
        runCount: 0,
      },
    ],
    activities: [
      {
        id: makeId('act'),
        category: 'system',
        action: 'Assistant initialized',
        detail: 'JANAN AI local workspace, memory guard, and Gemini engine ready.',
        status: 'success',
        timestamp: now,
      },
      {
        id: makeId('act'),
        category: 'security',
        action: 'Permission guardrails active',
        detail: 'Confirmation required for file deletion, app closing, and power actions.',
        status: 'success',
        timestamp: now,
      },
    ],
    conversations: [
      {
        id: 'conv_welcome',
        title: 'Getting started with JANAN AI',
        updatedAt: now,
        messages: [
          {
            id: 'msg_welcome',
            role: 'assistant',
            persona: 'JANAN',
            timestamp: now,
            content:
              'Assalam-o-Alaikum! I am **JANAN AI**, your personal assistant. Aap mujh se English ya Roman Urdu mein baat kar sakte hain — tasks schedule karein, memory save karein, web research karein, ya apna workspace manage karein.\n\nTry saying:\n- *"Remind me tomorrow at 10 AM to test PySide6 widgets"*\n- *"Mere liye Study Mode start karo"*\n- *"What tasks do I have today?"*\n- *"Search latest Python 3.13 features"*',
          },
        ],
      },
    ],
    settings: {
      persona: 'JANAN',
      language: 'auto',
      wakeWord: 'JANAN',
      wakeWordEnabled: false,
      voiceEnabled: true,
      autoSpeakReplies: false,
      ttsVoiceMale: 'Charon',
      ttsVoiceFemale: 'Kore',
      onlineMode: true,
      reminderSound: 'chime',
      volume: 72,
      brightness: 80,
      allowlistApps: [
        'Visual Studio Code',
        'Android Studio',
        'Google Chrome',
        'Windows Terminal',
        'File Explorer',
        'Notepad',
        'Calculator',
      ],
      requireConfirmDelete: true,
      requireConfirmPower: true,
      requireConfirmExternal: true,
      privacyStrict: true,
    },
    activeApps: [
      {
        name: 'Visual Studio Code',
        category: 'Development',
        memoryMb: 640,
        cpuPercent: 4.2,
        status: 'Running',
        allowlisted: true,
      },
      {
        name: 'Google Chrome',
        category: 'Browser',
        memoryMb: 1120,
        cpuPercent: 7.8,
        status: 'Running',
        allowlisted: true,
      },
      {
        name: 'Android Studio',
        category: 'Development',
        memoryMb: 1840,
        cpuPercent: 9.4,
        status: 'Background',
        allowlisted: true,
      },
      {
        name: 'Windows Terminal',
        category: 'System',
        memoryMb: 145,
        cpuPercent: 0.6,
        status: 'Running',
        allowlisted: true,
      },
    ],
  };
}

let cachedStore: JananStore | null = null;

function ensureDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadStore(): JananStore {
  if (cachedStore) return cachedStore;
  ensureDir();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as JananStore;
      if (parsed && parsed.settings && Array.isArray(parsed.tasks)) {
        cachedStore = parsed;
        return cachedStore;
      }
    } catch {
      // Fall back to fresh initial store if JSON file is corrupted
    }
  }
  cachedStore = createInitialStore();
  saveStore(cachedStore);
  return cachedStore;
}

export function saveStore(store: JananStore): void {
  ensureDir();
  cachedStore = store;
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function appendActivity(
  store: JananStore,
  category: ActivityCategory,
  action: string,
  detail: string,
  status: ActivityLog['status'] = 'success'
): ActivityLog {
  const log: ActivityLog = {
    id: makeId('act'),
    category,
    action,
    detail,
    status,
    timestamp: new Date().toISOString(),
  };
  store.activities = [log, ...store.activities].slice(0, 200);
  saveStore(store);
  return log;
}

export function safeAddMemory(
  store: JananStore,
  entry: Omit<MemoryItem, 'id' | 'createdAt' | 'updatedAt'>
): { ok: true; item: MemoryItem } | { ok: false; error: string } {
  const combined = `${entry.title} ${entry.content}`;
  if (containsSensitiveSecret(combined)) {
    appendActivity(
      store,
      'security',
      'Blocked sensitive memory',
      `Prevented storing potential password or API key in memory "${entry.title}".`,
      'blocked'
    );
    return {
      ok: false,
      error: 'For your privacy, passwords, API keys, and private keys cannot be stored in ordinary memory.',
    };
  }
  const now = new Date().toISOString();
  const item: MemoryItem = {
    id: makeId('mem'),
    category: entry.category,
    title: entry.title.trim().slice(0, 120),
    content: entry.content.trim().slice(0, 1500),
    approved: entry.approved,
    createdAt: now,
    updatedAt: now,
  };
  store.memories = [item, ...store.memories];
  appendActivity(store, 'memory', 'Memory saved', `"${item.title}" (${item.category})`, 'success');
  return { ok: true, item };
}

export function updateSettingsPartial(
  store: JananStore,
  patch: Partial<AssistantSettings>
): AssistantSettings {
  store.settings = { ...store.settings, ...patch };
  saveStore(store);
  return store.settings;
}

export function newId(prefix: string): string {
  return makeId(prefix);
}
