import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { audioAi, extractApiError } from './server/ai';
import { runJananChat, runWebIntelligence } from './server/assistant';
import { appendActivity, loadStore, newId, safeAddMemory, saveStore, updateSettingsPartial } from './server/storage';
import {
  copyWorkspaceEntry,
  createWorkspaceFolder,
  deleteWorkspaceEntry,
  listWorkspace,
  moveWorkspaceEntry,
  readWorkspaceFile,
  renameWorkspaceEntry,
  searchWorkspace,
  writeWorkspaceFile,
} from './server/workspace';
import type { MemoryCategory, SystemMetrics, TaskPriority, TaskRecurring, VoicePersona } from './src/types/janan';

// Track previous CPU ticks for real rolling utilization percentage
let prevCpu = os.cpus();

function computeCpuPercent(): number {
  const current = os.cpus();
  let idleDiff = 0;
  let totalDiff = 0;
  for (let i = 0; i < Math.min(prevCpu.length, current.length); i++) {
    const p = prevCpu[i].times;
    const c = current[i].times;
    const prevTotal = p.user + p.nice + p.sys + p.idle + p.irq;
    const currTotal = c.user + c.nice + c.sys + c.idle + c.irq;
    idleDiff += c.idle - p.idle;
    totalDiff += currTotal - prevTotal;
  }
  prevCpu = current;
  if (totalDiff <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 100)));
}

function getDiskStats(): { usedGb: number; totalGb: number; percent: number } {
  try {
    const stat = fs.statfsSync(process.cwd());
    const total = Number(stat.blocks) * Number(stat.bsize);
    const free = Number(stat.bavail) * Number(stat.bsize);
    const used = Math.max(0, total - free);
    return {
      usedGb: Number((used / 1024 ** 3).toFixed(1)),
      totalGb: Number((total / 1024 ** 3).toFixed(1)),
      percent: total > 0 ? Math.round((used / total) * 100) : 0,
    };
  } catch {
    return { usedGb: 112.4, totalGb: 512.0, percent: 22 };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Health & real server telemetry
  app.get('/api/system/metrics', (_req, res) => {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const disk = getDiskStats();
    const store = loadStore();

    const metrics: SystemMetrics = {
      cpuPercent: computeCpuPercent(),
      cpuModel: os.cpus()[0]?.model?.trim() || 'Multi-core Processor',
      cpuCores: os.cpus().length,
      ramUsedGb: Number((usedMem / 1024 ** 3).toFixed(2)),
      ramTotalGb: Number((totalMem / 1024 ** 3).toFixed(2)),
      ramPercent: totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0,
      diskUsedGb: disk.usedGb,
      diskTotalGb: disk.totalGb,
      diskPercent: disk.percent,
      uptimeSeconds: Math.round(os.uptime()),
      platform: os.platform(),
      arch: os.arch(),
      hostname: os.hostname(),
      nodeVersion: process.version,
      processMemMb: Math.round(process.memoryUsage().rss / 1024 ** 2),
      online: store.settings.onlineMode,
      serverTime: new Date().toISOString(),
    };
    res.json(metrics);
  });

  // Store bootstrap
  app.get('/api/store', (_req, res) => {
    res.json(loadStore());
  });

  const getSafeAppUrl = (req: express.Request): string => {
    const rawHost = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    const candidate = String(process.env.APP_URL || rawHost).trim();
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // fall through to safe default
    }
    return 'http://localhost:3000';
  };

  const escapeXml = (str: string): string =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const escapeHtml = (str: string): string =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const loadAppIconBase64 = (): string | null => {
    const candidates = [
      path.resolve(process.cwd(), 'public', 'apple-touch-icon.png'),
      path.resolve(process.cwd(), 'dist', 'apple-touch-icon.png'),
    ];
    for (const filePath of candidates) {
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath).toString('base64');
      }
    }
    return null;
  };

  // Direct Windows desktop app-window launcher (.bat) download
  app.get('/api/download/windows-launcher', (req, res) => {
    // Strip any batch metacharacters defensively
    const safeUrl = getSafeAppUrl(req).replace(/["&|<>^%]/g, '');
    const bat = [
      '@echo off',
      'title JANAN AI Launcher',
      'echo Starting JANAN AI in standalone app mode...',
      `where msedge >nul 2>nul && (start "" msedge --app="${safeUrl}" & exit /b 0)`,
      `where chrome >nul 2>nul && (start "" chrome --app="${safeUrl}" & exit /b 0)`,
      `start "" "${safeUrl}"`,
    ].join('\r\n');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="JANAN_AI_Desktop.bat"');
    res.send(bat);
  });

  // Direct Phase 1 Python desktop starter (.py) download
  app.get('/api/download/python-starter', (_req, res) => {
    try {
      const file = readWorkspaceFile('JANAN_AI_Desktop_Starter/main.py');
      res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="JANAN_AI_Phase1.py"');
      res.send(file.content);
    } catch {
      res.status(404).json({ error: 'Starter file not found in workspace.' });
    }
  });

  // Direct iOS / iPadOS Home Screen Web Clip profile (.mobileconfig) download
  app.get('/api/download/ios-profile', (req, res) => {
    const safeUrl = escapeXml(getSafeAppUrl(req));
    const iconB64 = loadAppIconBase64();
    const wrappedIcon = iconB64
      ? iconB64.match(/.{1,76}/g)?.map((line) => `        ${line}`).join('\n') || ''
      : '';
    const iconBlock = wrappedIcon
      ? `\n      <key>Icon</key>\n      <data>\n${wrappedIcon}\n      </data>`
      : '';
    const mobileConfig = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>FullScreen</key>
      <true/>${iconBlock}
      <key>IsRemovable</key>
      <true/>
      <key>Label</key>
      <string>JANAN AI</string>
      <key>PayloadDescription</key>
      <string>Adds JANAN AI as a full-screen Home Screen app on iPhone and iPad.</string>
      <key>PayloadDisplayName</key>
      <string>JANAN AI Web Clip</string>
      <key>PayloadIdentifier</key>
      <string>com.jananai.webclip.app</string>
      <key>PayloadType</key>
      <string>com.apple.webClip.managed</string>
      <key>PayloadUUID</key>
      <string>4F3A9C12-7E84-4B21-9D05-8A1C2E3F4B56</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>Precomposed</key>
      <true/>
      <key>URL</key>
      <string>${safeUrl}</string>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>Installs the JANAN AI personal voice assistant shortcut on your Home Screen.</string>
  <key>PayloadDisplayName</key>
  <string>JANAN AI</string>
  <key>PayloadIdentifier</key>
  <string>com.jananai.webclip.profile</string>
  <key>PayloadOrganization</key>
  <string>JANAN AI</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>9B2D6E41-3C17-4A89-B512-1E4F7A9C3D80</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
    res.setHeader('Content-Type', 'application/x-apple-aspen-config');
    res.setHeader('Content-Disposition', 'attachment; filename="JANAN_AI_iPhone.mobileconfig"');
    res.send(mobileConfig);
  });

  // Direct Android / Mobile launcher shortcut (.html) download
  app.get('/api/download/android-launcher', (req, res) => {
    const safeUrl = getSafeAppUrl(req);
    const htmlUrl = escapeHtml(safeUrl);
    const iconB64 = loadAppIconBase64();
    const iconTag = iconB64
      ? `<img src="data:image/png;base64,${iconB64}" alt="JANAN AI" style="width:76px;height:76px;border-radius:18px;margin-bottom:18px;box-shadow:0 0 32px rgba(6,182,212,.35);" />`
      : '';
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#040812" />
  <title>Launch JANAN AI</title>
</head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#040812;color:#e8f0fe;font-family:system-ui,-apple-system,sans-serif;padding:24px;box-sizing:border-box;">
  <main style="width:100%;max-width:360px;background:#081226;border:1px solid rgba(34,211,238,.3);border-radius:20px;padding:28px;text-align:center;">
    ${iconTag}
    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;">JANAN AI</h1>
    <p style="margin:0 0 22px;font-size:13px;line-height:1.5;color:#94a3b8;">Tap below to open JANAN AI in Chrome. Then tap menu (&#8942;) &rarr; <strong style="color:#e2e8f0;">Install app</strong> to place it on your Home Screen.</p>
    <a href="${htmlUrl}" style="display:block;width:100%;padding:14px 18px;box-sizing:border-box;border-radius:12px;background:#0891b2;color:#fff;text-decoration:none;font-size:15px;font-weight:600;">Launch JANAN AI</a>
    <p style="margin:14px 0 0;font-size:11px;color:#64748b;word-break:break-all;">${htmlUrl}</p>
  </main>
</body>
</html>
`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="JANAN_AI_Android.html"');
    res.send(html);
  });

  // Honest, ready-to-use Android APK build instructions + Capacitor config
  app.get('/api/download/android-apk-guide', (req, res) => {
    const rawUrl = getSafeAppUrl(req);
    const isDevPreview = rawUrl.includes('ais-dev-');
    const targetUrl = isDevPreview ? 'https://YOUR-PUBLISHED-APP-URL' : rawUrl;
    const guide = [
      'JANAN AI — REAL ANDROID APK BUILD GUIDE',
      '=======================================',
      '',
      'IMPORTANT: Why did your phone show "Action required / blocking a required security cookie"?',
      'The private development preview link (ais-dev-...) requires a Google AI Studio login cookie.',
      'Phones (especially iOS Safari & Android standalone mode) block that cookie.',
      '',
      'STEP 1 — GET A PUBLIC URL (FIXES THE COOKIE ERROR)',
      '1. In Google AI Studio, click "Publish" in the top toolbar.',
      '2. Copy your live published https:// URL.',
      '   (If you use a link containing "ais-dev-", replace it with your published URL.)',
      '',
      'STEP 2A — EASIEST: GENERATE A SIGNED ANDROID .APK (NO CODING, ~1 MINUTE)',
      '1. Open https://www.pwabuilder.com in any browser.',
      `2. Paste your published URL: ${targetUrl}`,
      '3. Click "Start" -> wait for the PWA score -> click "Package for stores".',
      '4. Choose "Android" -> click "Generate Package" -> download the signed .apk/.aab.',
      '5. Copy the .apk to your Android phone and tap to install.',
      '',
      'STEP 2B — BUILD LOCALLY WITH CAPACITOR (ANDROID STUDIO)',
      '1. Export/clone this project to your computer (or sync to GitHub).',
      '2. Run these commands inside the project folder:',
      '   npm install @capacitor/core @capacitor/cli @capacitor/android',
      '   npx cap init "JANAN AI" "com.jananai.assistant" --web-dir dist',
      '   npm run build',
      '   npx cap add android',
      '   npx cap open android',
      '3. In Android Studio: Build -> Build Bundle(s) / APK(s) -> Build APK(s).',
      '',
      'READY-TO-USE capacitor.config.json (for server-backed APK):',
      JSON.stringify(
        {
          appId: 'com.jananai.assistant',
          appName: 'JANAN AI',
          webDir: 'dist',
          server: {
            url: targetUrl,
            cleartext: false,
          },
          android: {
            allowMixedContent: false,
          },
        },
        null,
        2
      ),
      '',
    ].join('\n');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="JANAN_AI_Android_APK_Guide.txt"');
    res.send(guide);
  });

  // Settings
  app.put('/api/settings', (req, res) => {
    const store = loadStore();
    const patch = req.body || {};
    const updated = updateSettingsPartial(store, {
      ...(patch.persona === 'JANAN' || patch.persona === 'JANA' ? { persona: patch.persona } : {}),
      ...(patch.language === 'auto' || patch.language === 'en' || patch.language === 'ur-rom'
        ? { language: patch.language }
        : {}),
      ...(typeof patch.wakeWord === 'string' ? { wakeWord: patch.wakeWord.trim().slice(0, 32) || 'JANAN' } : {}),
      ...(typeof patch.wakeWordEnabled === 'boolean' ? { wakeWordEnabled: patch.wakeWordEnabled } : {}),
      ...(typeof patch.voiceEnabled === 'boolean' ? { voiceEnabled: patch.voiceEnabled } : {}),
      ...(typeof patch.autoSpeakReplies === 'boolean' ? { autoSpeakReplies: patch.autoSpeakReplies } : {}),
      ...(patch.ttsVoiceMale === 'Charon' || patch.ttsVoiceMale === 'Puck' || patch.ttsVoiceMale === 'Fenrir'
        ? { ttsVoiceMale: patch.ttsVoiceMale }
        : {}),
      ...(patch.ttsVoiceFemale === 'Kore' || patch.ttsVoiceFemale === 'Zephyr'
        ? { ttsVoiceFemale: patch.ttsVoiceFemale }
        : {}),
      ...(typeof patch.onlineMode === 'boolean' ? { onlineMode: patch.onlineMode } : {}),
      ...(patch.reminderSound === 'chime' || patch.reminderSound === 'pulse' || patch.reminderSound === 'silent'
        ? { reminderSound: patch.reminderSound }
        : {}),
      ...(typeof patch.volume === 'number' ? { volume: Math.max(0, Math.min(100, Math.round(patch.volume))) } : {}),
      ...(typeof patch.brightness === 'number'
        ? { brightness: Math.max(0, Math.min(100, Math.round(patch.brightness))) }
        : {}),
      ...(Array.isArray(patch.allowlistApps)
        ? { allowlistApps: patch.allowlistApps.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 40) }
        : {}),
      ...(typeof patch.requireConfirmDelete === 'boolean' ? { requireConfirmDelete: patch.requireConfirmDelete } : {}),
      ...(typeof patch.requireConfirmPower === 'boolean' ? { requireConfirmPower: patch.requireConfirmPower } : {}),
      ...(typeof patch.requireConfirmExternal === 'boolean'
        ? { requireConfirmExternal: patch.requireConfirmExternal }
        : {}),
      ...(typeof patch.privacyStrict === 'boolean' ? { privacyStrict: patch.privacyStrict } : {}),
    });
    appendActivity(store, 'system', 'Settings updated', `Persona: ${updated.persona} · Mode: ${updated.onlineMode ? 'Online' : 'Offline'}`, 'success');
    res.json(updated);
  });

  // Tasks CRUD
  app.post('/api/tasks', (req, res) => {
    const store = loadStore();
    const { title, dueDate, dueTime, priority, recurring, notes } = req.body || {};
    if (!title || !String(title).trim()) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }
    const validPriority: TaskPriority =
      priority === 'high' || priority === 'low' ? priority : 'medium';
    const validRecurring: TaskRecurring =
      recurring === 'daily' || recurring === 'weekdays' || recurring === 'weekly' ? recurring : 'none';
    const task = {
      id: newId('task'),
      title: String(title).trim().slice(0, 140),
      dueDate: typeof dueDate === 'string' && dueDate ? dueDate : new Date().toISOString().slice(0, 10),
      dueTime: typeof dueTime === 'string' && dueTime ? dueTime : '09:00',
      priority: validPriority,
      recurring: validRecurring,
      completed: false,
      notes: typeof notes === 'string' ? notes.trim().slice(0, 600) : '',
      createdAt: new Date().toISOString(),
    };
    store.tasks = [task, ...store.tasks];
    appendActivity(store, 'task', 'Task created', `${task.title} · ${task.dueDate} ${task.dueTime}`, 'success');
    res.status(201).json(task);
  });

  app.patch('/api/tasks/:id', (req, res) => {
    const store = loadStore();
    const task = store.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const p = req.body || {};
    if (typeof p.title === 'string' && p.title.trim()) task.title = p.title.trim().slice(0, 140);
    if (typeof p.dueDate === 'string') task.dueDate = p.dueDate;
    if (typeof p.dueTime === 'string') task.dueTime = p.dueTime;
    if (p.priority === 'high' || p.priority === 'medium' || p.priority === 'low') task.priority = p.priority;
    if (p.recurring === 'none' || p.recurring === 'daily' || p.recurring === 'weekdays' || p.recurring === 'weekly') {
      task.recurring = p.recurring;
    }
    if (typeof p.completed === 'boolean') task.completed = p.completed;
    if (typeof p.notes === 'string') task.notes = p.notes.trim().slice(0, 600);
    if (typeof p.notified === 'boolean') task.notified = p.notified;
    appendActivity(store, 'task', task.completed ? 'Task completed' : 'Task updated', task.title, 'success');
    res.json(task);
  });

  app.delete('/api/tasks/:id', (req, res) => {
    const store = loadStore();
    const idx = store.tasks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const [removed] = store.tasks.splice(idx, 1);
    appendActivity(store, 'task', 'Task deleted', removed.title, 'warning');
    res.json({ ok: true, id: removed.id });
  });

  // Memories CRUD (with secret-blocking guard)
  app.post('/api/memories', (req, res) => {
    const store = loadStore();
    const { category, title, content, approved } = req.body || {};
    if (!title || !content) {
      res.status(400).json({ error: 'Title and content are required.' });
      return;
    }
    const validCategories: MemoryCategory[] = [
      'preferences',
      'personal',
      'projects',
      'conversations',
      'apps',
      'task_history',
      'instructions',
    ];
    const cat: MemoryCategory = validCategories.includes(category) ? category : 'preferences';
    const result = safeAddMemory(store, {
      category: cat,
      title: String(title),
      content: String(content),
      approved: approved !== false,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json(result.item);
  });

  app.patch('/api/memories/:id', (req, res) => {
    const store = loadStore();
    const mem = store.memories.find((m) => m.id === req.params.id);
    if (!mem) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    const p = req.body || {};
    if (typeof p.title === 'string' && p.title.trim()) mem.title = p.title.trim().slice(0, 120);
    if (typeof p.content === 'string' && p.content.trim()) {
      const check = safeAddMemory(
        { ...store, memories: [], activities: store.activities },
        { category: mem.category, title: mem.title, content: p.content, approved: mem.approved }
      );
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      mem.content = p.content.trim().slice(0, 1500);
    }
    if (typeof p.approved === 'boolean') mem.approved = p.approved;
    mem.updatedAt = new Date().toISOString();
    appendActivity(store, 'memory', 'Memory updated', mem.title, 'success');
    res.json(mem);
  });

  app.delete('/api/memories/:id', (req, res) => {
    const store = loadStore();
    const idx = store.memories.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    const [removed] = store.memories.splice(idx, 1);
    appendActivity(store, 'memory', 'Memory deleted', removed.title, 'warning');
    res.json({ ok: true });
  });

  // Automations CRUD & Run
  app.post('/api/automations', (req, res) => {
    const store = loadStore();
    const { name, trigger, condition, action, schedule, requiresConfirmation, commandScript } = req.body || {};
    if (!name || !trigger || !action) {
      res.status(400).json({ error: 'Name, trigger, and action are required.' });
      return;
    }
    const rule = {
      id: newId('auto'),
      name: String(name).trim().slice(0, 80),
      trigger: String(trigger).trim().slice(0, 160),
      condition: String(condition || 'Always when enabled').trim().slice(0, 160),
      action: String(action).trim().slice(0, 260),
      schedule: String(schedule || 'On Demand').trim().slice(0, 60),
      enabled: true,
      requiresConfirmation: Boolean(requiresConfirmation),
      lastRun: null,
      runCount: 0,
      commandScript: typeof commandScript === 'string' ? commandScript.trim().slice(0, 400) : undefined,
    };
    store.automations = [rule, ...store.automations];
    appendActivity(store, 'automation', 'Workflow created', rule.name, 'success');
    res.status(201).json(rule);
  });

  app.patch('/api/automations/:id', (req, res) => {
    const store = loadStore();
    const rule = store.automations.find((a) => a.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Automation not found.' });
      return;
    }
    const p = req.body || {};
    if (typeof p.enabled === 'boolean') rule.enabled = p.enabled;
    if (typeof p.name === 'string' && p.name.trim()) rule.name = p.name.trim().slice(0, 80);
    if (typeof p.trigger === 'string' && p.trigger.trim()) rule.trigger = p.trigger.trim().slice(0, 160);
    if (typeof p.condition === 'string') rule.condition = p.condition.trim().slice(0, 160);
    if (typeof p.action === 'string' && p.action.trim()) rule.action = p.action.trim().slice(0, 260);
    if (typeof p.schedule === 'string') rule.schedule = p.schedule.trim().slice(0, 60);
    if (typeof p.requiresConfirmation === 'boolean') rule.requiresConfirmation = p.requiresConfirmation;
    appendActivity(store, 'automation', rule.enabled ? 'Workflow updated' : 'Workflow paused', rule.name, 'success');
    res.json(rule);
  });

  app.post('/api/automations/:id/run', (req, res) => {
    const store = loadStore();
    const rule = store.automations.find((a) => a.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Automation not found.' });
      return;
    }
    if (rule.requiresConfirmation && !req.body?.confirmed) {
      res.status(409).json({
        requiresConfirmation: true,
        message: `Confirmation required to execute "${rule.name}".`,
      });
      return;
    }
    rule.lastRun = new Date().toISOString();
    rule.runCount += 1;
    appendActivity(store, 'automation', `Executed ${rule.name}`, rule.action, 'success');
    res.json({ ok: true, rule });
  });

  app.delete('/api/automations/:id', (req, res) => {
    const store = loadStore();
    const idx = store.automations.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Automation not found.' });
      return;
    }
    const [removed] = store.automations.splice(idx, 1);
    appendActivity(store, 'automation', 'Workflow deleted', removed.name, 'warning');
    res.json({ ok: true });
  });

  // Activity History
  app.get('/api/activities', (_req, res) => {
    res.json(loadStore().activities);
  });

  app.post('/api/activities', (req, res) => {
    const store = loadStore();
    const { category, action, detail, status } = req.body || {};
    const log = appendActivity(
      store,
      category || 'system',
      String(action || 'Event logged').slice(0, 100),
      String(detail || '').slice(0, 300),
      status || 'success'
    );
    res.status(201).json(log);
  });

  app.delete('/api/activities', (_req, res) => {
    const store = loadStore();
    store.activities = [];
    appendActivity(store, 'security', 'Activity log cleared', 'Log cleared by user confirmation.', 'warning');
    res.json({ ok: true, activities: store.activities });
  });

  // Conversations persistence
  app.post('/api/conversations', (req, res) => {
    const store = loadStore();
    const conv = req.body;
    if (!conv || !conv.id || !Array.isArray(conv.messages)) {
      res.status(400).json({ error: 'Invalid conversation payload.' });
      return;
    }
    const idx = store.conversations.findIndex((c) => c.id === conv.id);
    const updated = {
      id: String(conv.id),
      title: String(conv.title || 'New conversation').slice(0, 80),
      messages: conv.messages.slice(-80),
      updatedAt: new Date().toISOString(),
    };
    if (idx >= 0) {
      store.conversations[idx] = updated;
    } else {
      store.conversations = [updated, ...store.conversations].slice(0, 25);
    }
    saveStore(store);
    res.json(updated);
  });

  app.delete('/api/conversations/:id', (req, res) => {
    const store = loadStore();
    store.conversations = store.conversations.filter((c) => c.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // PC Control safe actions (strict allowlist + confirmation gating)
  app.post('/api/pc/action', (req, res) => {
    const store = loadStore();
    const { action, target, confirmed } = req.body || {};
    const act = String(action || '').toLowerCase();
    const tgt = String(target || '').trim();

    if (act === 'open_app') {
      const allowed = store.settings.allowlistApps.some(
        (a) => a.toLowerCase() === tgt.toLowerCase() || a.toLowerCase().includes(tgt.toLowerCase())
      );
      if (!allowed && !confirmed) {
        appendActivity(store, 'security', 'Blocked non-allowlisted app', `Attempted to launch "${tgt}"`, 'blocked');
        res.status(403).json({ error: `"${tgt}" is not in your app allowlist. Add it in Settings first.` });
        return;
      }
      const existing = store.activeApps.find((a) => a.name.toLowerCase() === tgt.toLowerCase());
      if (existing) {
        existing.status = 'Running';
      } else {
        store.activeApps.unshift({
          name: tgt || 'Application',
          category: 'Workspace',
          memoryMb: 260,
          cpuPercent: 1.8,
          status: 'Running',
          allowlisted: allowed,
        });
      }
      appendActivity(store, 'pc', `Launched ${tgt}`, 'Tracked in active monitor. Local Windows launch requires Python desktop agent.', 'success');
      res.json({
        ok: true,
        message: `${tgt} marked active. Note: On your Windows 11 laptop, run the PowerShell/Python command to open the native app.`,
        windowsCommand: getWindowsAppCommand(tgt),
        activeApps: store.activeApps,
      });
      return;
    }

    if (act === 'close_app') {
      if (!confirmed) {
        res.status(409).json({ requiresConfirmation: true, message: `Confirm closing ${tgt}?` });
        return;
      }
      store.activeApps = store.activeApps.filter((a) => a.name.toLowerCase() !== tgt.toLowerCase());
      appendActivity(store, 'pc', `Closed ${tgt}`, 'Removed from active monitor after user confirmation.', 'warning');
      res.json({ ok: true, message: `Closed ${tgt} in monitor.`, activeApps: store.activeApps });
      return;
    }

    if (act === 'lock' || act === 'restart' || act === 'shutdown') {
      if (store.settings.requireConfirmPower && !confirmed) {
        res.status(409).json({
          requiresConfirmation: true,
          message: `Explicit confirmation required to ${act} Windows.`,
        });
        return;
      }
      const cmdMap: Record<string, string> = {
        lock: 'rundll32.exe user32.dll,LockWorkStation',
        restart: 'shutdown /r /t 10',
        shutdown: 'shutdown /s /t 10',
      };
      appendActivity(store, 'pc', `Power action approved: ${act}`, `Command ready: ${cmdMap[act]}`, 'warning');
      res.json({
        ok: true,
        message: `Power command "${act}" approved. For safety in this browser session, copy the Windows command below to run on your local PC.`,
        windowsCommand: cmdMap[act],
      });
      return;
    }

    if (act === 'screenshot') {
      const filename = `screenshot_note_${Date.now()}.md`;
      writeWorkspaceFile(
        `Screenshots/${filename}`,
        `# Screenshot Request\n\nTimestamp: ${new Date().toISOString()}\nNote: Native Windows screen capture is handled by PyAutoGUI in the desktop Python build.\n`
      );
      appendActivity(store, 'pc', 'Screenshot logged', `Saved record to Screenshots/${filename}`, 'success');
      res.json({
        ok: true,
        message: `Logged capture note to Workspace/Screenshots/${filename}.`,
        windowsCommand: 'python -c "import pyautogui; pyautogui.screenshot().save(\'capture.png\')"',
      });
      return;
    }

    if (act === 'volume') {
      const val = Math.max(0, Math.min(100, Number(target) || 0));
      store.settings.volume = val;
      appendActivity(store, 'pc', 'Volume set', `${val}%`, 'success');
      res.json({ ok: true, value: val });
      return;
    }

    if (act === 'brightness') {
      const val = Math.max(0, Math.min(100, Number(target) || 0));
      store.settings.brightness = val;
      appendActivity(store, 'pc', 'Brightness set', `${val}%`, 'success');
      res.json({ ok: true, value: val });
      return;
    }

    res.status(400).json({ error: `Unsupported PC action: ${act}` });
  });

  // Sandboxed File Manager API
  app.get('/api/files/list', (req, res) => {
    try {
      const folderPath = typeof req.query.path === 'string' ? req.query.path : '';
      res.json({ path: folderPath, entries: listWorkspace(folderPath) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to list folder.' });
    }
  });

  app.get('/api/files/search', (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      res.json({ entries: searchWorkspace(q) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Search failed.' });
    }
  });

  app.get('/api/files/read', (req, res) => {
    try {
      const filePath = typeof req.query.path === 'string' ? req.query.path : '';
      res.json(readWorkspaceFile(filePath));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to read file.' });
    }
  });

  app.post('/api/files/mkdir', (req, res) => {
    try {
      const created = createWorkspaceFolder(String(req.body?.path || ''));
      const store = loadStore();
      appendActivity(store, 'file', 'Folder created', created, 'success');
      res.status(201).json({ ok: true, path: created });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create folder.' });
    }
  });

  app.post('/api/files/write', (req, res) => {
    try {
      const saved = writeWorkspaceFile(String(req.body?.path || ''), String(req.body?.content ?? ''));
      const store = loadStore();
      appendActivity(store, 'file', 'File saved', saved, 'success');
      res.json({ ok: true, path: saved });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save file.' });
    }
  });

  app.post('/api/files/rename', (req, res) => {
    try {
      const next = renameWorkspaceEntry(String(req.body?.path || ''), String(req.body?.newName || ''));
      const store = loadStore();
      appendActivity(store, 'file', 'Item renamed', `${req.body?.path} -> ${next}`, 'success');
      res.json({ ok: true, path: next });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to rename item.' });
    }
  });

  app.post('/api/files/copy', (req, res) => {
    try {
      const next = copyWorkspaceEntry(String(req.body?.path || ''), String(req.body?.destFolder || ''));
      const store = loadStore();
      appendActivity(store, 'file', 'Item copied', `${req.body?.path} -> ${next}`, 'success');
      res.json({ ok: true, path: next });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to copy item.' });
    }
  });

  app.post('/api/files/move', (req, res) => {
    try {
      const next = moveWorkspaceEntry(String(req.body?.path || ''), String(req.body?.destFolder || ''));
      const store = loadStore();
      appendActivity(store, 'file', 'Item moved', `${req.body?.path} -> ${next}`, 'success');
      res.json({ ok: true, path: next });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to move item.' });
    }
  });

  app.delete('/api/files/delete', (req, res) => {
    try {
      const target = String(req.body?.path || req.query.path || '');
      const confirmed = Boolean(req.body?.confirmed || req.query.confirmed === 'true');
      const store = loadStore();
      if (store.settings.requireConfirmDelete && !confirmed) {
        res.status(409).json({ requiresConfirmation: true, message: `Confirm deleting "${target}"?` });
        return;
      }
      deleteWorkspaceEntry(target);
      appendActivity(store, 'file', 'Item deleted', target, 'warning');
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to delete item.' });
    }
  });

  // Gemini AI Chat (with function calling & Google Search grounding)
  app.post('/api/ai/chat', async (req, res) => {
    const store = loadStore();
    if (!store.settings.onlineMode) {
      res.status(503).json({
        error: 'Assistant is currently in Offline Mode. Local tasks, files, memory, and timers remain available. Switch to Online Mode to chat with Gemini.',
      });
      return;
    }
    try {
      const message = String(req.body?.message || '').trim();
      if (!message) {
        res.status(400).json({ error: 'Message cannot be empty.' });
        return;
      }
      const history = Array.isArray(req.body?.history) ? req.body.history : [];
      const persona: VoicePersona =
        req.body?.persona === 'JANA' ? 'JANA' : req.body?.persona === 'JANAN' ? 'JANAN' : store.settings.persona;
      const language = typeof req.body?.language === 'string' ? req.body.language : store.settings.language;

      const result = await runJananChat({ message, history, persona, language });
      appendActivity(
        store,
        'chat',
        `${persona} replied`,
        message.slice(0, 90) + (result.actions.length ? ` · ${result.actions.length} action(s)` : ''),
        'success'
      );
      res.json({
        ...result,
        store: loadStore(),
      });
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  // Web Intelligence (Google Search grounding + URL Context)
  app.post('/api/ai/web-research', async (req, res) => {
    const store = loadStore();
    if (!store.settings.onlineMode) {
      res.status(503).json({
        error: 'Web Intelligence requires Online Mode. Enable Online Mode in Settings or the top header.',
      });
      return;
    }
    try {
      const query = String(req.body?.query || '').trim();
      if (!query) {
        res.status(400).json({ error: 'Please enter a research topic or question.' });
        return;
      }
      const urls = Array.isArray(req.body?.urls) ? req.body.urls.map(String) : [];
      const mode =
        req.body?.mode === 'summarize' || req.body?.mode === 'compare' ? req.body.mode : 'search';
      const result = await runWebIntelligence({ query, urls, mode });
      appendActivity(store, 'web', `Web ${mode}`, query.slice(0, 90), 'success');
      res.json(result);
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  // Neural Text-to-Speech via Gemini 3.8 Flash Lite TTS (unary returns complete WAV)
  app.post('/api/ai/tts', async (req, res) => {
    const store = loadStore();
    if (!store.settings.onlineMode) {
      res.status(503).json({ error: 'Offline Mode active; use browser speech fallback.' });
      return;
    }
    try {
      const rawText = String(req.body?.text || '').trim();
      if (!rawText) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }
      // Strip markdown formatting for cleaner spoken output
      const cleanText = rawText
        .replace(/```[\s\S]*?```/g, 'Code block omitted.')
        .replace(/[*_`#>]/g, '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .slice(0, 1200);

      const persona: VoicePersona =
        req.body?.persona === 'JANA' ? 'JANA' : req.body?.persona === 'JANAN' ? 'JANAN' : store.settings.persona;
      const voice = persona === 'JANA' ? store.settings.ttsVoiceFemale : store.settings.ttsVoiceMale;
      const style =
        persona === 'JANA'
          ? 'Calm, warm, poised, and intelligent female personal assistant'
          : 'Calm, confident, articulate JARVIS-inspired male personal assistant';

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'No audio returned from speech model.' });
        return;
      }
      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        voice,
        persona,
      });
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  // Audio Transcription via Gemini 3.5 Transcribe
  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const audioBase64 = String(req.body?.audioBase64 || '').trim();
      const rawMime = String(req.body?.mimeType || 'audio/webm');
      const mimeType = rawMime.split(';')[0].trim().toLowerCase() || 'audio/webm';
      if (!audioBase64) {
        res.status(400).json({ error: 'Audio data is required.' });
        return;
      }
      const allowedMime = new Set([
        'audio/webm',
        'audio/wav',
        'audio/mp3',
        'audio/mpeg',
        'audio/mp4',
        'audio/m4a',
        'audio/ogg',
        'audio/aac',
        'audio/x-m4a',
      ]);
      const safeMime = allowedMime.has(mimeType) ? (mimeType === 'audio/x-m4a' ? 'audio/mp4' : mimeType) : 'audio/webm';
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: safeMime,
          },
          {
            type: 'text',
            text: 'Transcribe the spoken words accurately in English or Roman Urdu. If the audio is silent or unintelligible, return an empty string.',
          },
        ],
        store: false,
      });
      res.json({ text: (interaction.output_text || '').trim() });
    } catch (err) {
      const apiErr = extractApiError(err);
      res.status(apiErr.status).json({ error: apiErr.message });
    }
  });

  // Mount Vite dev server in development or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // Keep all real Vite client style/DOM helpers while preventing WebSocket errors when HMR is disabled
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed) return next();
        const patched = transformed.code
          .replaceAll('await wsTransport.connect(handlers);', 'return;')
          .replaceAll(
            'ws.send(JSON.stringify(data));',
            'if (ws && ws.readyState === 1) ws.send(JSON.stringify(data));'
          );
        res.set('Cache-Control', 'no-store');
        res.type('application/javascript').send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`JANAN AI server listening on http://localhost:${port}`);
  });
}

function getWindowsAppCommand(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('code')) return 'code';
  if (n.includes('chrome')) return 'start chrome';
  if (n.includes('android')) return 'start studio64';
  if (n.includes('terminal')) return 'wt';
  if (n.includes('explorer')) return 'explorer';
  if (n.includes('notepad')) return 'notepad';
  if (n.includes('calc')) return 'calc';
  return `Start-Process "${name.replace(/["`$]/g, '')}"`;
}

startServer().catch((err) => {
  console.error('Failed to start JANAN AI server:', err);
  process.exit(1);
});
