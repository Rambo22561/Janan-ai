import { ai } from './ai';
import { appendActivity, loadStore, newId, safeAddMemory, saveStore } from './storage';
import { createWorkspaceFolder, listWorkspace } from './workspace';
import os from 'os';
import type {
  ActionReceipt,
  CitationSource,
  MemoryCategory,
  PendingConfirmation,
  TaskPriority,
  TaskRecurring,
  VoicePersona,
} from '../src/types/janan';

const ASSISTANT_TOOLS = [
  { type: 'google_search' as const },
  {
    type: 'function' as const,
    name: 'create_task',
    description: 'Create a new task or reminder for the user.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short descriptive task title.' },
        dueDate: { type: 'string', description: 'Date in YYYY-MM-DD format.' },
        dueTime: { type: 'string', description: 'Time in 24-hour HH:mm format.' },
        priority: { type: 'string', description: 'Priority level: high, medium, or low.' },
        recurring: { type: 'string', description: 'Recurrence: none, daily, weekdays, or weekly.' },
        notes: { type: 'string', description: 'Optional task notes or context.' },
      },
      required: ['title'],
    },
  },
  {
    type: 'function' as const,
    name: 'complete_task',
    description: 'Mark an existing task as completed by title keyword or ID.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Task ID or keyword from task title.' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_tasks',
    description: 'List the user tasks and reminders.',
    parameters: {
      type: 'object',
      properties: {
        onlyPending: { type: 'boolean', description: 'If true, return only incomplete tasks.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'save_memory',
    description: 'Save a user-approved preference, project note, or custom instruction into Personal Memory. Never store passwords or API keys.',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'One of: preferences, personal, projects, conversations, apps, task_history, instructions.',
        },
        title: { type: 'string', description: 'Short title for the memory.' },
        content: { type: 'string', description: 'Concise factual content to remember.' },
      },
      required: ['category', 'title', 'content'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_folder',
    description: 'Create a new folder inside the sandboxed JANAN workspace.',
    parameters: {
      type: 'object',
      properties: {
        folderPath: { type: 'string', description: 'Relative folder path inside workspace, e.g. Projects/Website.' },
      },
      required: ['folderPath'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_workspace_files',
    description: 'List files and folders inside the JANAN workspace directory.',
    parameters: {
      type: 'object',
      properties: {
        folderPath: { type: 'string', description: 'Optional relative subfolder path.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'run_automation_mode',
    description: 'Run a named automation routine such as Study Mode, Morning Task Briefing, or Good Night Routine.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Automation name or keyword.' },
      },
      required: ['name'],
    },
  },
  {
    type: 'function' as const,
    name: 'switch_assistant_voice',
    description: 'Switch assistant persona between JANAN (male) and JANA (female).',
    parameters: {
      type: 'object',
      properties: {
        persona: { type: 'string', description: 'Either JANAN or JANA.' },
      },
      required: ['persona'],
    },
  },
  {
    type: 'function' as const,
    name: 'request_pc_action',
    description: 'Launch an allowlisted app, adjust volume/brightness, or request confirmation for destructive actions like shutdown, restart, lock, or closing apps.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          description: 'One of: open_app, close_app, set_volume, set_brightness, lock, restart, shutdown, screenshot.',
        },
        target: { type: 'string', description: 'App name or numeric value as string (e.g. "Visual Studio Code", "50").' },
        reason: { type: 'string', description: 'Brief human-readable reason for the action.' },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_system_status',
    description: 'Fetch current CPU, RAM, OS, and uptime information.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
];

function extractSources(steps: unknown[]): CitationSource[] {
  const seen = new Set<string>();
  const out: CitationSource[] = [];
  for (const rawStep of steps) {
    const step = rawStep as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && ann.url && /^https?:\/\//i.test(ann.url) && !seen.has(ann.url)) {
              seen.add(ann.url);
              out.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return out;
}

function buildSystemInstruction(persona: VoicePersona, language: string): string {
  const store = loadStore();
  const approvedMemories = store.memories
    .filter((m) => m.approved)
    .slice(0, 12)
    .map((m) => `- [${m.category}] ${m.title}: ${m.content}`)
    .join('\n');

  const today = new Date().toISOString().slice(0, 10);
  const openTasks = store.tasks
    .filter((t) => !t.completed)
    .slice(0, 10)
    .map((t) => `- ${t.title} (${t.dueDate} ${t.dueTime}, priority: ${t.priority})`)
    .join('\n');

  const langRule =
    language === 'ur-rom'
      ? 'Respond primarily in natural, clear Roman Urdu mixed with clean English technical terms where helpful.'
      : language === 'en'
      ? 'Respond clearly in natural, helpful English.'
      : 'Match the user language naturally: reply in English when spoken to in English, and in friendly, natural Roman Urdu (with clean English technical terms) when spoken to in Roman Urdu or Urdu-English mix.';

  const personaTone =
    persona === 'JANA'
      ? 'Your active persona is JANA (warm, articulate, poised female AI companion).'
      : 'Your active persona is JANAN (calm, intelligent, JARVIS-inspired male AI companion).';

  return `You are ${persona} AI, a futuristic personal AI assistant inspired by JARVIS.
${personaTone}
${langRule}

Current local date: ${today}
User's active allowlisted apps: ${store.settings.allowlistApps.join(', ')}

Approved Personal Memories:
${approvedMemories || '- None yet.'}

Upcoming Pending Tasks:
${openTasks || '- None pending.'}

Behavior rules:
1. Be genuinely conversational, intelligent, and context-aware — remember what the user is discussing across turns.
2. When the user asks to create/complete/list tasks, remember preferences, create a folder, switch voice persona (JANAN/JANA), check system status, run Study Mode/Morning Briefing/Good Night, or perform PC actions, CALL the matching tool right away!
3. Never claim you executed a dangerous or destructive Windows power action (shutdown, restart, lock, closing apps) without confirmation — use request_pc_action so the user gets a confirmation prompt.
4. For browser/cloud sandboxed limitations: explain clearly and honestly when an action runs in the JANAN workspace sandbox vs. generating the Windows 11 command/script for their local PC.
5. Never ask for or store API keys, passwords, or secrets in ordinary memory.
6. Keep responses crisp, structured with clean Markdown when useful, and easy to read aloud. Do not use fake telemetry prefixes or roleplay jargon.`;
}

interface ToolExecResult {
  output: Record<string, unknown>;
  receipt: ActionReceipt;
  pendingConfirmation?: PendingConfirmation;
}

function executeAssistantTool(name: string, args: Record<string, unknown>): ToolExecResult {
  const store = loadStore();
  const today = new Date().toISOString().slice(0, 10);

  switch (name) {
    case 'create_task': {
      const title = String(args.title || '').trim();
      if (!title) {
        return {
          output: { ok: false, error: 'Missing task title' },
          receipt: { tool: 'create_task', summary: 'Task creation failed (empty title)', status: 'error' },
        };
      }
      const priorityRaw = String(args.priority || 'medium').toLowerCase();
      const priority: TaskPriority =
        priorityRaw === 'high' || priorityRaw === 'low' ? priorityRaw : 'medium';
      const recRaw = String(args.recurring || 'none').toLowerCase();
      const recurring: TaskRecurring =
        recRaw === 'daily' || recRaw === 'weekly' || recRaw === 'weekdays' ? recRaw : 'none';
      const dueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(args.dueDate || '')) ? String(args.dueDate) : today;
      const dueTime = /^\d{2}:\d{2}$/.test(String(args.dueTime || '')) ? String(args.dueTime) : '09:00';
      const notes = String(args.notes || '').trim();

      const task = {
        id: newId('task'),
        title: title.slice(0, 140),
        dueDate,
        dueTime,
        priority,
        recurring,
        completed: false,
        notes: notes.slice(0, 500),
        createdAt: new Date().toISOString(),
      };
      store.tasks = [task, ...store.tasks];
      appendActivity(store, 'task', 'Task scheduled', `${task.title} · ${dueDate} ${dueTime}`, 'success');
      return {
        output: { ok: true, task },
        receipt: {
          tool: 'create_task',
          summary: `Scheduled "${task.title}"`,
          status: 'executed',
          details: `${dueDate} at ${dueTime} · ${priority} priority`,
        },
      };
    }

    case 'complete_task': {
      const query = String(args.query || '').trim().toLowerCase();
      const match = store.tasks.find(
        (t) => !t.completed && (t.id.toLowerCase() === query || t.title.toLowerCase().includes(query))
      );
      if (!match) {
        return {
          output: { ok: false, error: `No pending task matched "${query}".` },
          receipt: { tool: 'complete_task', summary: `Task "${query}" not found`, status: 'error' },
        };
      }
      match.completed = true;
      appendActivity(store, 'task', 'Task completed', match.title, 'success');
      return {
        output: { ok: true, task: match },
        receipt: { tool: 'complete_task', summary: `Completed "${match.title}"`, status: 'executed' },
      };
    }

    case 'list_tasks': {
      const onlyPending = Boolean(args.onlyPending);
      const list = onlyPending ? store.tasks.filter((t) => !t.completed) : store.tasks;
      return {
        output: { ok: true, count: list.length, tasks: list.slice(0, 15) },
        receipt: { tool: 'list_tasks', summary: `Checked ${list.length} tasks`, status: 'executed' },
      };
    }

    case 'save_memory': {
      const validCategories: MemoryCategory[] = [
        'preferences',
        'personal',
        'projects',
        'conversations',
        'apps',
        'task_history',
        'instructions',
      ];
      const rawCat = String(args.category || 'preferences') as MemoryCategory;
      const category: MemoryCategory = validCategories.includes(rawCat) ? rawCat : 'preferences';
      const title = String(args.title || 'Saved preference');
      const content = String(args.content || '');
      const result = safeAddMemory(store, { category, title, content, approved: true });
      if (!result.ok) {
        return {
          output: { ok: false, error: result.error },
          receipt: {
            tool: 'save_memory',
            summary: 'Blocked sensitive info',
            status: 'blocked',
            details: result.error,
          },
        };
      }
      return {
        output: { ok: true, memory: result.item },
        receipt: {
          tool: 'save_memory',
          summary: `Saved memory "${result.item.title}"`,
          status: 'executed',
          details: category,
        },
      };
    }

    case 'create_folder': {
      const folderPath = String(args.folderPath || '').trim();
      try {
        const created = createWorkspaceFolder(folderPath);
        appendActivity(store, 'file', 'Created folder', `Workspace/${created}`, 'success');
        return {
          output: { ok: true, path: created, location: 'janan_workspace' },
          receipt: {
            tool: 'create_folder',
            summary: `Created folder "${created}"`,
            status: 'executed',
            details: 'Inside sandboxed JANAN workspace',
          },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Folder creation failed';
        return {
          output: { ok: false, error: msg },
          receipt: { tool: 'create_folder', summary: 'Folder creation blocked', status: 'blocked', details: msg },
        };
      }
    }

    case 'list_workspace_files': {
      try {
        const folderPath = String(args.folderPath || '');
        const items = listWorkspace(folderPath);
        return {
          output: { ok: true, path: folderPath || '/', items },
          receipt: {
            tool: 'list_workspace_files',
            summary: `Listed ${items.length} workspace items`,
            status: 'executed',
          },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to list files';
        return {
          output: { ok: false, error: msg },
          receipt: { tool: 'list_workspace_files', summary: 'Could not list folder', status: 'error', details: msg },
        };
      }
    }

    case 'run_automation_mode': {
      const query = String(args.name || '').trim().toLowerCase();
      const rule = store.automations.find((a) => a.name.toLowerCase().includes(query));
      if (!rule) {
        return {
          output: { ok: false, error: `Automation matching "${query}" not found.` },
          receipt: { tool: 'run_automation_mode', summary: `Automation "${query}" not found`, status: 'error' },
        };
      }
      if (rule.requiresConfirmation) {
        const confirmation: PendingConfirmation = {
          id: newId('conf'),
          action: `Run "${rule.name}"`,
          target: rule.name,
          reason: rule.action,
          commandType: 'automation',
          payload: { automationId: rule.id },
        };
        return {
          output: { ok: false, requiresConfirmation: true, message: `User confirmation required to run ${rule.name}.` },
          receipt: {
            tool: 'run_automation_mode',
            summary: `Confirmation needed: ${rule.name}`,
            status: 'requires_confirmation',
            details: rule.action,
          },
          pendingConfirmation: confirmation,
        };
      }
      rule.lastRun = new Date().toISOString();
      rule.runCount += 1;
      appendActivity(store, 'automation', `Ran ${rule.name}`, rule.action, 'success');
      saveStore(store);
      return {
        output: { ok: true, executed: rule.name, action: rule.action, note: 'Executed in JANAN assistant context.' },
        receipt: {
          tool: 'run_automation_mode',
          summary: `Activated "${rule.name}"`,
          status: 'executed',
          details: rule.action,
        },
      };
    }

    case 'switch_assistant_voice': {
      const desired = String(args.persona || 'JANAN').toUpperCase() === 'JANA' ? 'JANA' : 'JANAN';
      store.settings.persona = desired;
      appendActivity(store, 'voice', 'Voice persona changed', `Switched to ${desired}`, 'success');
      return {
        output: { ok: true, persona: desired },
        receipt: {
          tool: 'switch_assistant_voice',
          summary: `Switched persona to ${desired}`,
          status: 'executed',
        },
      };
    }

    case 'request_pc_action': {
      const action = String(args.action || '').toLowerCase();
      const target = String(args.target || '').trim();
      const reason = String(args.reason || 'Requested via JANAN AI conversation');

      if (action === 'lock' || action === 'restart' || action === 'shutdown') {
        const confirmation: PendingConfirmation = {
          id: newId('conf'),
          action: `${action.toUpperCase()} PC`,
          target: 'Windows 11 System',
          reason: `${reason} (Generates safe confirmation before executing on local desktop agent.)`,
          commandType: 'pc_power',
          payload: { action },
        };
        appendActivity(store, 'security', 'Confirmation requested', `Awaiting user approval for PC ${action}.`, 'pending');
        return {
          output: {
            ok: false,
            requiresConfirmation: true,
            message: `Explicit user confirmation is required before ${action}.`,
          },
          receipt: {
            tool: 'request_pc_action',
            summary: `Approval needed: ${action}`,
            status: 'requires_confirmation',
          },
          pendingConfirmation: confirmation,
        };
      }

      if (action === 'close_app') {
        const confirmation: PendingConfirmation = {
          id: newId('conf'),
          action: `Close ${target || 'application'}`,
          target: target || 'Selected app',
          reason,
          commandType: 'pc_app_close',
          payload: { target },
        };
        return {
          output: { ok: false, requiresConfirmation: true, message: `Confirmation required to close ${target}.` },
          receipt: {
            tool: 'request_pc_action',
            summary: `Approval needed: close ${target}`,
            status: 'requires_confirmation',
          },
          pendingConfirmation: confirmation,
        };
      }

      if (action === 'set_volume' || action === 'set_brightness') {
        const num = Math.max(0, Math.min(100, Number.parseInt(target, 10) || 50));
        if (action === 'set_volume') {
          store.settings.volume = num;
        } else {
          store.settings.brightness = num;
        }
        appendActivity(store, 'pc', action === 'set_volume' ? 'Volume updated' : 'Brightness updated', `Set to ${num}%`, 'success');
        return {
          output: { ok: true, action, value: num },
          receipt: {
            tool: 'request_pc_action',
            summary: `${action === 'set_volume' ? 'Volume' : 'Brightness'} set to ${num}%`,
            status: 'executed',
          },
        };
      }

      if (action === 'open_app') {
        const allowed = store.settings.allowlistApps.some((a) =>
          a.toLowerCase().includes(target.toLowerCase()) || target.toLowerCase().includes(a.toLowerCase())
        );
        if (!allowed && target) {
          appendActivity(store, 'security', 'App not allowlisted', `Blocked direct launch for "${target}".`, 'blocked');
          return {
            output: {
              ok: false,
              error: `"${target}" is not in the allowlist. Add it in Settings or approve manually.`,
            },
            receipt: {
              tool: 'request_pc_action',
              summary: `Blocked: "${target}" not allowlisted`,
              status: 'blocked',
            },
          };
        }
        const existing = store.activeApps.find((a) => a.name.toLowerCase().includes(target.toLowerCase()));
        if (existing) {
          existing.status = 'Running';
        } else if (target) {
          store.activeApps.unshift({
            name: target,
            category: 'Launched',
            memoryMb: 280,
            cpuPercent: 1.5,
            status: 'Running',
            allowlisted: true,
          });
        }
        appendActivity(store, 'pc', 'App launch queued', `${target || 'Application'} (allowlisted)`, 'success');
        return {
          output: {
            ok: true,
            app: target,
            note: 'Tracked in active apps monitor. Local Windows launch requires the Python desktop bridge.',
          },
          receipt: {
            tool: 'request_pc_action',
            summary: `Queued launch: ${target}`,
            status: 'executed',
            details: 'Allowlisted app',
          },
        };
      }

      appendActivity(store, 'pc', `Action: ${action}`, target || 'Completed', 'success');
      return {
        output: { ok: true, action, target, note: 'Action logged in JANAN PC control state.' },
        receipt: { tool: 'request_pc_action', summary: `Processed ${action}`, status: 'executed' },
      };
    }

    case 'get_system_status': {
      const totalMem = os.totalmem();
      const freeMem = os.freemem();
      const usedMem = totalMem - freeMem;
      const ramPercent = Math.round((usedMem / totalMem) * 100);
      const info = {
        platform: os.platform(),
        arch: os.arch(),
        cpuCores: os.cpus().length,
        cpuModel: os.cpus()[0]?.model || 'Processor',
        ramUsedGb: Number((usedMem / 1024 ** 3).toFixed(2)),
        ramTotalGb: Number((totalMem / 1024 ** 3).toFixed(2)),
        ramPercent,
        uptimeMinutes: Math.round(os.uptime() / 60),
      };
      return {
        output: { ok: true, system: info },
        receipt: {
          tool: 'get_system_status',
          summary: `RAM ${ramPercent}% · ${info.cpuCores} cores`,
          status: 'executed',
        },
      };
    }

    default:
      return {
        output: { ok: false, error: `Unknown tool: ${name}` },
        receipt: { tool: name, summary: `Unknown tool ${name}`, status: 'error' },
      };
  }
}

export interface ChatHistoryInput {
  role: 'user' | 'assistant';
  content: string;
}

const CHAT_FUNCTIONS_ONLY = ASSISTANT_TOOLS.filter((tool) => tool.type === 'function');

export async function runJananChat(params: {
  message: string;
  history: ChatHistoryInput[];
  persona?: VoicePersona;
  language?: string;
}): Promise<{
  reply: string;
  actions: ActionReceipt[];
  sources: CitationSource[];
  pendingConfirmation: PendingConfirmation | null;
}> {
  const store = loadStore();
  const persona: VoicePersona = params.persona || store.settings.persona || 'JANAN';
  const language = params.language || store.settings.language || 'auto';
  const systemInstruction = buildSystemInstruction(persona, language);

  // Build stateless multi-turn input array from recent conversation history
  const recentHistory = params.history.slice(-8);
  const inputSteps: unknown[] = recentHistory.map((m) =>
    m.role === 'user'
      ? { type: 'user_input', content: [{ type: 'text', text: m.content }] }
      : { type: 'model_output', content: [{ type: 'text', text: m.content }] }
  );
  inputSteps.push({ type: 'user_input', content: [{ type: 'text', text: params.message }] });

  const receipts: ActionReceipt[] = [];
  let pendingConfirmation: PendingConfirmation | null = null;
  let allSteps: unknown[] = [];

  // Use fast gemini-3.5-flash-lite with minimal thinking for ~1s interactive replies
  let currentInput: unknown[] = inputSteps;
  let finalText = '';

  for (let round = 0; round < 2; round++) {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: currentInput as never,
      system_instruction: systemInstruction,
      tools: CHAT_FUNCTIONS_ONLY as never,
      generation_config: {
        thinking_level: 'minimal',
      },
      store: false,
    });

    const steps = (interaction.steps ?? []) as Array<Record<string, unknown>>;
    allSteps = [...allSteps, ...steps];

    const functionCalls = steps.filter((s) => s.type === 'function_call') as Array<{
      type: 'function_call';
      id: string;
      name: string;
      arguments?: Record<string, unknown>;
    }>;

    if (functionCalls.length === 0) {
      finalText = (interaction.output_text || '').trim();
      break;
    }

    const resultSteps: Array<Record<string, unknown>> = [];
    for (const call of functionCalls) {
      const exec = executeAssistantTool(call.name, call.arguments || {});
      receipts.push(exec.receipt);
      if (exec.pendingConfirmation && !pendingConfirmation) {
        pendingConfirmation = exec.pendingConfirmation;
      }
      resultSteps.push({
        type: 'function_result',
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(exec.output),
      });
    }

    currentInput = [...currentInput, ...steps, ...resultSteps];
    if (round === 1) {
      finalText = (interaction.output_text || '').trim();
    }
  }

  if (!finalText) {
    finalText =
      receipts.length > 0
        ? receipts.map((r) => `- ${r.summary}`).join('\n')
        : 'Understood. How else can I assist you?';
  }

  const sources = extractSources(allSteps);
  return {
    reply: finalText,
    actions: receipts,
    sources,
    pendingConfirmation,
  };
}

export function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host === '169.254.169.254' ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function runWebIntelligence(params: {
  query: string;
  urls: string[];
  mode: 'search' | 'summarize' | 'compare';
}): Promise<{ answer: string; sources: CitationSource[] }> {
  const safeUrls = params.urls.map((u) => u.trim()).filter(Boolean).slice(0, 5);
  for (const url of safeUrls) {
    if (!isSafePublicHttpUrl(url)) {
      throw new Error(`Blocked unsafe or invalid URL: ${url}. Only public http/https URLs are supported.`);
    }
  }

  const tools: Array<Record<string, unknown>> = [];
  if (safeUrls.length > 0) {
    tools.push({ type: 'url_context' });
  }
  tools.push({ type: 'google_search' });

  const modePrompt =
    params.mode === 'summarize'
      ? `Provide a clear, structured executive summary with key takeaways, practical details, and bullet points.\n\nQuery / Topic: ${params.query}\n${safeUrls.length ? `URLs to inspect:\n${safeUrls.join('\n')}` : ''}`
      : params.mode === 'compare'
      ? `Compare the relevant options clearly using concise sections, pros/cons, and a direct recommendation table in Markdown.\n\nComparison request: ${params.query}\n${safeUrls.length ? `Reference URLs:\n${safeUrls.join('\n')}` : ''}`
      : `Research this topic thoroughly using current web information. Provide accurate, practical, well-structured findings with clear headings and code/examples if relevant.\n\nQuery: ${params.query}\n${safeUrls.length ? `Include URLs:\n${safeUrls.join('\n')}` : ''}`;

  const interaction = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    input: modePrompt,
    system_instruction:
      'You are JANAN AI Web Intelligence module. Be accurate, cite current facts naturally, and respond in the same language (English or Roman Urdu) used by the user.',
    tools: tools as never,
    generation_config: {
      thinking_level: params.mode === 'compare' ? 'low' : 'minimal',
    },
    store: false,
  });

  const sources = extractSources((interaction.steps ?? []) as unknown[]);
  return {
    answer: (interaction.output_text || 'No summary returned.').trim(),
    sources,
  };
}
