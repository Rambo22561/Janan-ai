export type NavSection =
  | 'dashboard'
  | 'chat'
  | 'voice'
  | 'pc'
  | 'tasks'
  | 'automation'
  | 'files'
  | 'web'
  | 'memory'
  | 'history'
  | 'settings';

export type AssistantStatus = 'online' | 'offline' | 'listening' | 'thinking' | 'speaking';

export type VoicePersona = 'JANAN' | 'JANA';

export type LanguageMode = 'auto' | 'en' | 'ur-rom';

export type TaskPriority = 'high' | 'medium' | 'low';

export type TaskRecurring = 'none' | 'daily' | 'weekdays' | 'weekly';

export interface TaskItem {
  id: string;
  title: string;
  dueDate: string; // YYYY-MM-DD
  dueTime: string; // HH:mm
  priority: TaskPriority;
  recurring: TaskRecurring;
  completed: boolean;
  notes: string;
  createdAt: string;
  notified?: boolean;
}

export type MemoryCategory =
  | 'preferences'
  | 'personal'
  | 'projects'
  | 'conversations'
  | 'apps'
  | 'task_history'
  | 'instructions';

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  title: string;
  content: string;
  approved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  trigger: string;
  condition: string;
  action: string;
  schedule: string;
  enabled: boolean;
  requiresConfirmation: boolean;
  lastRun: string | null;
  runCount: number;
  commandScript?: string;
}

export type ActivityCategory =
  | 'chat'
  | 'voice'
  | 'pc'
  | 'task'
  | 'automation'
  | 'file'
  | 'web'
  | 'memory'
  | 'security'
  | 'system';

export interface ActivityLog {
  id: string;
  category: ActivityCategory;
  action: string;
  detail: string;
  status: 'success' | 'warning' | 'error' | 'blocked' | 'pending';
  timestamp: string;
}

export interface ActionReceipt {
  tool: string;
  summary: string;
  status: 'executed' | 'requires_confirmation' | 'blocked' | 'error';
  details?: string;
}

export interface PendingConfirmation {
  id: string;
  action: string;
  target: string;
  reason: string;
  commandType: 'pc_power' | 'pc_app_close' | 'file_delete' | 'automation' | 'custom';
  payload?: Record<string, unknown>;
}

export interface CitationSource {
  title?: string;
  url: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  persona?: VoicePersona;
  actions?: ActionReceipt[];
  sources?: CitationSource[];
  pendingConfirmation?: PendingConfirmation | null;
}

export interface ConversationThread {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface ActiveApp {
  name: string;
  category: string;
  memoryMb: number;
  cpuPercent: number;
  status: 'Running' | 'Background' | 'Suspended';
  allowlisted: boolean;
}

export interface AssistantSettings {
  persona: VoicePersona;
  language: LanguageMode;
  wakeWord: string;
  wakeWordEnabled: boolean;
  voiceEnabled: boolean;
  autoSpeakReplies: boolean;
  ttsVoiceMale: 'Charon' | 'Puck' | 'Fenrir';
  ttsVoiceFemale: 'Kore' | 'Zephyr';
  onlineMode: boolean;
  reminderSound: 'chime' | 'pulse' | 'silent';
  volume: number;
  brightness: number;
  allowlistApps: string[];
  requireConfirmDelete: boolean;
  requireConfirmPower: boolean;
  requireConfirmExternal: boolean;
  privacyStrict: boolean;
}

export interface JananStore {
  tasks: TaskItem[];
  memories: MemoryItem[];
  automations: AutomationRule[];
  activities: ActivityLog[];
  conversations: ConversationThread[];
  settings: AssistantSettings;
  activeApps: ActiveApp[];
}

export interface SystemMetrics {
  cpuPercent: number;
  cpuModel: string;
  cpuCores: number;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPercent: number;
  diskUsedGb: number;
  diskTotalGb: number;
  diskPercent: number;
  uptimeSeconds: number;
  platform: string;
  arch: string;
  hostname: string;
  nodeVersion: string;
  processMemMb: number;
  online: boolean;
  serverTime: string;
}

export interface WorkspaceEntry {
  name: string;
  path: string;
  type: 'file' | 'folder';
  size: number;
  modifiedAt: string;
  extension?: string;
}

export interface ResearchRecord {
  id: string;
  query: string;
  urls: string[];
  mode: 'search' | 'summarize' | 'compare';
  answer: string;
  sources: CitationSource[];
  timestamp: string;
}
