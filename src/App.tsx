import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  Brain,
  CheckSquare,
  FolderOpen,
  Globe,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Mic,
  Monitor,
  OctagonX,
  Settings,
  Workflow,
  X,
} from 'lucide-react';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  blobToBase64,
  pickSupportedRecorderMime,
  playReminderSound,
  speakNeural,
  stopAllSpeech,
  unlockAudioPlayback,
} from './lib/audio';
import { ActivityHistoryView } from './views/ActivityHistoryView';
import { AutomationView } from './views/AutomationView';
import { ChatView } from './views/ChatView';
import { DashboardView } from './views/DashboardView';
import { FileManagerView } from './views/FileManagerView';
import { MemoryView } from './views/MemoryView';
import { PcControlView } from './views/PcControlView';
import { SettingsView } from './views/SettingsView';
import { TasksView } from './views/TasksView';
import { VoiceAssistantView } from './views/VoiceAssistantView';
import { WebIntelView } from './views/WebIntelView';
import type {
  AssistantSettings,
  AssistantStatus,
  AutomationRule,
  ChatMessage,
  ConversationThread,
  JananStore,
  MemoryItem,
  NavSection,
  PendingConfirmation,
  SystemMetrics,
  TaskItem,
  VoicePersona,
} from './types/janan';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'chat', label: 'AI Chat', icon: MessageSquare },
  { id: 'voice', label: 'Voice Assistant', icon: Mic },
  { id: 'pc', label: 'PC Control', icon: Monitor },
  { id: 'tasks', label: 'Task Manager', icon: CheckSquare },
  { id: 'automation', label: 'Smart Automation', icon: Workflow },
  { id: 'files', label: 'File Manager', icon: FolderOpen },
  { id: 'web', label: 'Web Intelligence', icon: Globe },
  { id: 'memory', label: 'Personal Memory', icon: Brain },
  { id: 'history', label: 'Activity History', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export default function App() {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [store, setStore] = useState<JananStore | null>(null);
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [status, setStatus] = useState<AssistantStatus>('online');
  const [activeConvId, setActiveConvId] = useState<string>('conv_welcome');
  const [chatError, setChatError] = useState<string | null>(null);
  const [reminderBanner, setReminderBanner] = useState<TaskItem | null>(null);

  // Voice & Audio FFT state
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastVoiceReply, setLastVoiceReply] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const isNetworkOnline = useOnlineStatus();

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const cancelRecordingRef = useRef<boolean>(false);
  const maxRecordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number>(0);

  const speechCtor =
    typeof window !== 'undefined'
      ? (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition
      : undefined;
  const hasMediaRecorder =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);
  const micSupported = Boolean(hasMediaRecorder || speechCtor);

  const fetchStore = useCallback(async () => {
    try {
      const res = await fetch('/api/store');
      if (!res.ok) return;
      const data = (await res.json()) as JananStore;
      setStore(data);
      setActiveConvId((prev) =>
        data.conversations.some((c) => c.id === prev) ? prev : data.conversations[0]?.id || 'conv_welcome'
      );
      setStatus((prev) =>
        prev === 'listening' || prev === 'thinking' || prev === 'speaking'
          ? prev
          : data.settings.onlineMode
          ? 'online'
          : 'offline'
      );
    } catch {
      // Keep existing state if server is reloading
    }
  }, []);

  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch('/api/system/metrics');
      if (!res.ok) return;
      const data = (await res.json()) as SystemMetrics;
      setMetrics(data);
    } catch {
      // Ignore transient poll error
    }
  }, []);

  useEffect(() => {
    fetchStore();
    fetchMetrics();
    const metricsTimer = setInterval(fetchMetrics, 4000);
    return () => clearInterval(metricsTimer);
  }, [fetchStore, fetchMetrics]);

  // Smart Task Reminder watcher (checks every 30s)
  useEffect(() => {
    if (!store) return;
    const checker = setInterval(() => {
      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const due = store.tasks.find(
        (t) => !t.completed && !t.notified && t.dueDate === todayStr && t.dueTime === hm
      );
      if (due) {
        setReminderBanner(due);
        playReminderSound(store.settings.reminderSound);
        fetch(`/api/tasks/${due.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notified: true }),
        }).then(() => fetchStore());
      }
    }, 20000);
    return () => clearInterval(checker);
  }, [store, fetchStore]);

  const cleanupMicStream = useCallback(() => {
    if (maxRecordTimerRef.current) {
      clearTimeout(maxRecordTimerRef.current);
      maxRecordTimerRef.current = null;
    }
    if (levelRafRef.current) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = 0;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAnalyser(null);
    setAudioLevel(0);
  }, []);

  const teardownMic = useCallback(
    (cancel = true) => {
      cancelRecordingRef.current = cancel;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore stop errors
        }
      }
      if (cancel) {
        mediaRecorderRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors
        }
        recognitionRef.current = null;
      }
      cleanupMicStream();
    },
    [cleanupMicStream]
  );

  const persistConversation = useCallback(async (conv: ConversationThread) => {
    try {
      await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(conv),
      });
    } catch {
      // Non-fatal
    }
  }, []);

  const handleSpeakText = useCallback(
    async (text: string, personaOverride?: VoicePersona) => {
      if (!store) return;
      const persona = personaOverride || store.settings.persona;
      await speakNeural(
        text,
        persona,
        store.settings.onlineMode,
        () => setStatus('speaking'),
        () => setStatus(store.settings.onlineMode ? 'online' : 'offline')
      );
    },
    [store]
  );

  const handleSendMessage = useCallback(
    async (rawText: string, speakReply = false) => {
      if (!store) return;
      const text = rawText.trim();
      if (!text) return;

      setChatError(null);
      const nowIso = new Date().toISOString();
      const targetConv =
        store.conversations.find((c) => c.id === activeConvId) || store.conversations[0];
      if (!targetConv) return;

      const userMsg: ChatMessage = {
        id: `msg_${Date.now()}_u`,
        role: 'user',
        content: text,
        timestamp: nowIso,
      };

      const nextTitle =
        targetConv.messages.length <= 1 ? text.slice(0, 48) : targetConv.title;

      const optimisticConv: ConversationThread = {
        ...targetConv,
        title: nextTitle,
        updatedAt: nowIso,
        messages: [...targetConv.messages, userMsg],
      };

      setStore((prev) =>
        prev
          ? {
              ...prev,
              conversations: prev.conversations.map((c) =>
                c.id === targetConv.id ? optimisticConv : c
              ),
            }
          : prev
      );
      setStatus('thinking');

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 25000);
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            message: text,
            history: targetConv.messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
            persona: store.settings.persona,
            language: store.settings.language,
          }),
        });
        clearTimeout(timeoutId);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Assistant could not respond right now.');
        }

        const assistantMsg: ChatMessage = {
          id: `msg_${Date.now()}_a`,
          role: 'assistant',
          content: data.reply,
          timestamp: new Date().toISOString(),
          persona: data.store?.settings?.persona || store.settings.persona,
          actions: data.actions || [],
          sources: data.sources || [],
          pendingConfirmation: data.pendingConfirmation || null,
        };

        const finalConv: ConversationThread = {
          ...optimisticConv,
          updatedAt: assistantMsg.timestamp,
          messages: [...optimisticConv.messages, assistantMsg],
        };

        setLastVoiceReply(data.reply);

        if (data.store) {
          const serverStore = data.store as JananStore;
          const hasConv = serverStore.conversations.some((c) => c.id === finalConv.id);
          setStore({
            ...serverStore,
            conversations: hasConv
              ? serverStore.conversations.map((c) => (c.id === finalConv.id ? finalConv : c))
              : [finalConv, ...serverStore.conversations],
          });
        } else {
          setStore((prev) =>
            prev
              ? {
                  ...prev,
                  conversations: prev.conversations.map((c) =>
                    c.id === finalConv.id ? finalConv : c
                  ),
                }
              : prev
          );
        }

        // Clear thinking state immediately and persist in background
        setStatus(store.settings.onlineMode ? 'online' : 'offline');
        void persistConversation(finalConv);

        if (speakReply || store.settings.autoSpeakReplies) {
          void handleSpeakText(data.reply, assistantMsg.persona);
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'AbortError'
            ? 'Request timed out. Please try again with a shorter message.'
            : err instanceof Error
            ? err.message
            : 'Unable to reach AI engine.';
        setChatError(msg);
        setStatus(store.settings.onlineMode ? 'online' : 'offline');
      }
    },
    [store, activeConvId, persistConversation, handleSpeakText]
  );

  const handleStopSpeaking = useCallback(() => {
    stopAllSpeech();
    setStatus(store?.settings.onlineMode ? 'online' : 'offline');
  }, [store?.settings.onlineMode]);

  const handleEmergencyStop = useCallback(() => {
    teardownMic(true);
    stopAllSpeech();
    setLiveTranscript('');
    setVoiceError(null);
    setStatus(store?.settings.onlineMode ? 'online' : 'offline');
  }, [teardownMic, store?.settings.onlineMode]);

  const startSpeechRecognitionFallback = useCallback(() => {
    if (!store || !speechCtor) {
      setVoiceError('Microphone recording is not available in this browser.');
      setStatus(store?.settings.onlineMode ? 'online' : 'offline');
      return;
    }
    const recognition = new speechCtor();
    recognitionRef.current = recognition;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = store.settings.language === 'ur-rom' ? 'ur-PK' : 'en-US';

    let finalSpoken = '';
    let latestInterim = '';
    recognition.onresult = (event) => {
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const r = event.results[i];
        if (r.isFinal) {
          finalSpoken += r[0].transcript;
        } else {
          interim += r[0].transcript;
        }
      }
      latestInterim = interim;
      setLiveTranscript((finalSpoken + interim).trim());
    };

    recognition.onerror = () => {
      teardownMic(true);
      setVoiceError('Could not capture voice. Check microphone permission and try again.');
      setStatus(store.settings.onlineMode ? 'online' : 'offline');
    };

    recognition.onend = () => {
      const captured = (finalSpoken || latestInterim).trim();
      cleanupMicStream();
      recognitionRef.current = null;
      if (captured) {
        handleSendMessage(captured, true);
      } else {
        setVoiceError('I did not hear anything. Tap the mic and speak clearly.');
        setStatus(store.settings.onlineMode ? 'online' : 'offline');
      }
    };

    try {
      recognition.start();
    } catch {
      teardownMic(true);
      setVoiceError('Unable to start microphone. Please try again.');
      setStatus(store.settings.onlineMode ? 'online' : 'offline');
    }
  }, [store, speechCtor, teardownMic, cleanupMicStream, handleSendMessage]);

  const startListening = useCallback(async () => {
    if (!store) return;
    unlockAudioPlayback();
    stopAllSpeech();
    setVoiceError(null);
    setChatError(null);
    setLiveTranscript('');
    cancelRecordingRef.current = false;

    // Prefer universal MediaRecorder -> /api/ai/transcribe (works reliably on Android, iOS Safari, and PWAs!)
    if (hasMediaRecorder && store.settings.onlineMode) {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        setVoiceError(
          name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'Microphone permission blocked. Allow mic access in your browser/phone settings and tap again.'
            : name === 'NotFoundError'
            ? 'No microphone was detected on this device.'
            : 'Could not access microphone. Make sure you opened the app over HTTPS.'
        );
        setStatus(store.settings.onlineMode ? 'online' : 'offline');
        return;
      }

      micStreamRef.current = stream;
      setStatus('listening');

      // Attach live FFT analyser on the SAME stream (never competes for mic lock on mobile!)
      let heardSpeech = false;
      let lastLoudAt = Date.now();
      const startedAt = Date.now();
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const node = ctx.createAnalyser();
        node.fftSize = 128;
        src.connect(node);
        setAnalyser(node);
        const bins = new Uint8Array(node.frequencyBinCount);
        const sample = () => {
          if (!micStreamRef.current) return;
          node.getByteFrequencyData(bins);
          let sum = 0;
          for (let i = 0; i < bins.length; i++) sum += bins[i];
          const avg = sum / (bins.length * 255);
          setAudioLevel(avg);

          const now = Date.now();
          if (avg > 0.045) {
            heardSpeech = true;
            lastLoudAt = now;
          } else if (
            heardSpeech &&
            now - startedAt > 1200 &&
            now - lastLoudAt > 2100 &&
            mediaRecorderRef.current?.state === 'recording'
          ) {
            mediaRecorderRef.current.stop();
            return;
          }
          levelRafRef.current = requestAnimationFrame(sample);
        };
        sample();
      } catch {
        // Proceed recording even if AudioContext visualization fails
      }

      const preferredMime = pickSupportedRecorderMime();
      let recorder: MediaRecorder;
      try {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);
      } catch {
        cleanupMicStream();
        startSpeechRecognitionFallback();
        return;
      }

      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelRecordingRef.current;
        const recordedMime = recorder.mimeType || preferredMime || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: recordedMime });
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        cleanupMicStream();

        if (wasCancelled) {
          setStatus(store.settings.onlineMode ? 'online' : 'offline');
          return;
        }

        if (blob.size < 1000) {
          setVoiceError('Recording was too short. Tap Start Voice, speak clearly, then tap Stop & Send.');
          setStatus(store.settings.onlineMode ? 'online' : 'offline');
          return;
        }

        setStatus('thinking');
        setLiveTranscript('Transcribing your voice…');
        try {
          const audioBase64 = await blobToBase64(blob);
          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType: recordedMime }),
          });
          const data = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) {
            throw new Error(data.error || 'Voice transcription failed.');
          }
          const transcript = (data.text || '').trim();
          if (!transcript) {
            setLiveTranscript('');
            setVoiceError('Could not hear clear speech. Please speak closer to your phone mic and try again.');
            setStatus(store.settings.onlineMode ? 'online' : 'offline');
            return;
          }
          setLiveTranscript(transcript);
          await handleSendMessage(transcript, true);
        } catch (err) {
          setLiveTranscript('');
          setVoiceError(err instanceof Error ? err.message : 'Unable to transcribe voice message.');
          setStatus(store.settings.onlineMode ? 'online' : 'offline');
        }
      };

      try {
        recorder.start(250);
      } catch {
        cleanupMicStream();
        setVoiceError('Unable to start audio recorder on this device.');
        setStatus(store.settings.onlineMode ? 'online' : 'offline');
        return;
      }

      // Safety cap at 20 seconds so it never records indefinitely
      maxRecordTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 20000);
      return;
    }

    // Offline or no MediaRecorder -> use SpeechRecognition directly (no competing getUserMedia)
    setStatus('listening');
    startSpeechRecognitionFallback();
  }, [store, hasMediaRecorder, cleanupMicStream, startSpeechRecognitionFallback, handleSendMessage]);

  const handleToggleListen = useCallback(() => {
    if (status === 'listening') {
      // Stop & send recorded voice if using MediaRecorder; otherwise cancel fallback recognition
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        cancelRecordingRef.current = false;
        mediaRecorderRef.current.stop();
      } else {
        teardownMic(false);
        setStatus(store?.settings.onlineMode ? 'online' : 'offline');
      }
    } else {
      startListening();
    }
  }, [status, teardownMic, startListening, store?.settings.onlineMode]);

  const handleNewConv = useCallback(async () => {
    if (!store) return;
    const conv: ConversationThread = {
      id: `conv_${Date.now()}`,
      title: 'New conversation',
      updatedAt: new Date().toISOString(),
      messages: [
        {
          id: `msg_${Date.now()}_init`,
          role: 'assistant',
          persona: store.settings.persona,
          timestamp: new Date().toISOString(),
          content: `Hello! I'm **${store.settings.persona} AI**. What would you like to build, organize, or research today?`,
        },
      ],
    };
    setStore((prev) => (prev ? { ...prev, conversations: [conv, ...prev.conversations] } : prev));
    setActiveConvId(conv.id);
    await persistConversation(conv);
  }, [store, persistConversation]);

  const handleDeleteConv = useCallback(
    async (id: string) => {
      if (!store || store.conversations.length <= 1) return;
      await fetch(`/api/conversations/${id}`, { method: 'DELETE' });
      const remaining = store.conversations.filter((c) => c.id !== id);
      setStore((prev) => (prev ? { ...prev, conversations: remaining } : prev));
      if (activeConvId === id) {
        setActiveConvId(remaining[0].id);
      }
    },
    [store, activeConvId]
  );

  const handleUpdateSettings = useCallback(
    async (patch: Partial<AssistantSettings>) => {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return;
      const updated = (await res.json()) as AssistantSettings;
      setStore((prev) => (prev ? { ...prev, settings: updated } : prev));
      if (typeof patch.onlineMode === 'boolean') {
        setStatus(patch.onlineMode ? 'online' : 'offline');
      }
      fetchStore();
    },
    [fetchStore]
  );

  const handlePcAction = useCallback(
    async (action: string, target?: string | number, confirmed = false) => {
      const res = await fetch('/api/pc/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, target, confirmed }),
      });
      const data = await res.json();
      await fetchStore();
      return data;
    },
    [fetchStore]
  );

  const handleResolveConfirmation = useCallback(
    async (conf: PendingConfirmation, approved: boolean) => {
      if (!approved) {
        await fetch('/api/activities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: 'security',
            action: 'Action cancelled',
            detail: `User declined: ${conf.action}`,
            status: 'warning',
          }),
        });
      } else if (conf.commandType === 'pc_power') {
        await handlePcAction(String(conf.payload?.action || 'lock'), 'Windows', true);
      } else if (conf.commandType === 'pc_app_close') {
        await handlePcAction('close_app', String(conf.payload?.target || ''), true);
      } else if (conf.commandType === 'automation' && conf.payload?.automationId) {
        await fetch(`/api/automations/${conf.payload.automationId}/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirmed: true }),
        });
      }
      // Clear pending confirmation card inside local thread
      setStore((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          conversations: prev.conversations.map((conv) => ({
            ...conv,
            messages: conv.messages.map((m) =>
              m.pendingConfirmation?.id === conf.id ? { ...m, pendingConfirmation: null } : m
            ),
          })),
        };
      });
      fetchStore();
    },
    [handlePcAction, fetchStore]
  );

  const handleCreateTask = async (task: Omit<TaskItem, 'id' | 'completed' | 'createdAt'>) => {
    await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(task),
    });
    await fetchStore();
  };

  const handleUpdateTask = async (id: string, patch: Partial<TaskItem>) => {
    await fetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    await fetchStore();
  };

  const handleDeleteTask = async (id: string) => {
    await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    await fetchStore();
  };

  const handleCreateMemory = async (item: Omit<MemoryItem, 'id' | 'createdAt' | 'updatedAt'>) => {
    const res = await fetch('/api/memories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await fetchStore();
    return { ok: true };
  };

  const handleUpdateMemory = async (id: string, patch: Partial<MemoryItem>) => {
    const res = await fetch(`/api/memories/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) return { ok: false, error: data.error };
    await fetchStore();
    return { ok: true };
  };

  const handleDeleteMemory = async (id: string) => {
    await fetch(`/api/memories/${id}`, { method: 'DELETE' });
    await fetchStore();
  };

  const handleCreateRule = async (rule: Omit<AutomationRule, 'id' | 'enabled' | 'lastRun' | 'runCount'>) => {
    await fetch('/api/automations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rule),
    });
    await fetchStore();
  };

  const handleToggleRule = async (id: string, enabled: boolean) => {
    await fetch(`/api/automations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    await fetchStore();
  };

  const handleRunRule = async (id: string, confirmed = false) => {
    const res = await fetch(`/api/automations/${id}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmed }),
    });
    const data = await res.json();
    await fetchStore();
    return data;
  };

  const handleDeleteRule = async (id: string) => {
    await fetch(`/api/automations/${id}`, { method: 'DELETE' });
    await fetchStore();
  };

  const handleClearLogs = async () => {
    await fetch('/api/activities', { method: 'DELETE' });
    await fetchStore();
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];

  if (!store) {
    return (
      <div className="min-h-screen janan-canvas flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-2xl font-semibold text-white tracking-wide">JANAN AI</p>
          <p className="text-xs font-mono text-cyan-300/80">Initializing workspace…</p>
        </div>
      </div>
    );
  }

  const statusText =
    status === 'listening'
      ? 'Listening'
      : status === 'thinking'
      ? 'Thinking'
      : status === 'speaking'
      ? 'Speaking'
      : status === 'offline'
      ? 'Offline'
      : 'Online';

  const statusColor =
    status === 'listening'
      ? 'text-teal-300'
      : status === 'thinking'
      ? 'text-blue-300'
      : status === 'speaking'
      ? 'text-cyan-300'
      : status === 'offline'
      ? 'text-slate-400'
      : 'text-emerald-400';

  return (
    <div className="min-h-screen janan-canvas flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/65 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (11 Requested Sections) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#050b17]/95 border-r border-slate-800/80 flex flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-800/80 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              setSection('dashboard');
              setSidebarOpen(false);
            }}
            className="font-display text-lg font-semibold tracking-wider text-white whitespace-nowrap shrink-0"
          >
            JANAN AI
          </button>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/30'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-300' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/80 text-xs text-slate-400 space-y-3 shrink-0">
          <PWAInstallButton compact fullWidth />
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span>Persona</span>
              <span className="font-mono text-cyan-300">{store.settings.persona}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Pending Tasks</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {store.tasks.filter((t) => !t.completed).length}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Top Bar (Clean 3-zone SaaS Dashboard Contract, compact on mobile) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 px-4 lg:px-8 bg-[#040812]/85 backdrop-blur-md border-b border-slate-800/80 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800/70"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">JANAN AI</span>
              <span className="text-slate-600 hidden sm:inline">/</span>
              <span className="font-medium text-white truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs shrink-0">
            {/* Live Mic Privacy Indicator (ONLY shown during active recording/listening) */}
            {status === 'listening' && (
              <span className="flex items-center gap-2 text-teal-300 font-medium whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-teal-400 animate-pulse" aria-hidden="true" />
                <span className="hidden sm:inline">Microphone Live</span>
                <span className="sm:hidden">Live</span>
              </span>
            )}
            <span className={`font-mono whitespace-nowrap hidden sm:inline ${statusColor}`}>{statusText}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact label="Install" />
            <button
              type="button"
              onClick={handleEmergencyStop}
              className="px-3 py-1.5 rounded-lg border border-rose-500/40 hover:bg-rose-500/15 text-rose-300 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
            >
              <OctagonX className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Stop</span>
            </button>
          </div>
        </header>

        {/* Reminder Toast Banner */}
        {reminderBanner && (
          <div className="mx-4 lg:mx-8 mt-4 rounded-xl bg-cyan-500/15 border border-cyan-400/50 px-4 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Bell className="w-4 h-4 text-cyan-300 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  Reminder: {reminderBanner.title}
                </p>
                <p className="text-xs text-cyan-200 font-mono tabular-nums">
                  Scheduled for {reminderBanner.dueTime}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReminderBanner(null)}
              className="text-xs text-cyan-200 hover:text-white whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Offline Banner */}
        {!isNetworkOnline && (
          <div className="mx-4 lg:mx-8 mt-3 rounded-lg bg-amber-500/15 border border-amber-500/40 px-4 py-2 text-xs text-amber-200">
            Offline — Using cached app shell and local tools. Reconnect for voice transcription and AI replies.
          </div>
        )}

        {/* Voice Error Banner (visible from Dashboard / Chat / any view) */}
        {voiceError && section !== 'voice' && (
          <div className="mx-4 lg:mx-8 mt-3 rounded-lg bg-rose-500/15 border border-rose-500/40 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-200">
            <span>{voiceError}</span>
            <button
              type="button"
              onClick={() => setVoiceError(null)}
              className="text-rose-300 hover:text-white whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1380px] w-full mx-auto">
          {section === 'dashboard' && (
            <DashboardView
              store={store}
              metrics={metrics}
              status={status}
              analyser={analyser}
              audioLevel={audioLevel}
              onToggleListen={handleToggleListen}
              onQuickCommand={(text) => {
                setSection('chat');
                handleSendMessage(text, false);
              }}
              onNavigate={setSection}
              onToggleTask={(id, completed) => handleUpdateTask(id, { completed })}
            />
          )}

          {section === 'chat' && (
            <ChatView
              store={store}
              activeConvId={activeConvId}
              onSelectConv={setActiveConvId}
              onNewConv={handleNewConv}
              onDeleteConv={handleDeleteConv}
              onSendMessage={(text) => handleSendMessage(text, false)}
              onSpeakMessage={(text) => handleSpeakText(text)}
              onStopSpeaking={handleStopSpeaking}
              onToggleListen={handleToggleListen}
              onResolveConfirmation={handleResolveConfirmation}
              status={status}
              draftError={chatError}
            />
          )}

          {section === 'voice' && (
            <VoiceAssistantView
              store={store}
              status={status}
              analyser={analyser}
              audioLevel={audioLevel}
              liveTranscript={liveTranscript}
              lastVoiceReply={lastVoiceReply}
              voiceError={voiceError}
              micSupported={micSupported}
              onToggleListen={handleToggleListen}
              onStopSpeaking={handleStopSpeaking}
              onEmergencyStop={handleEmergencyStop}
              onSwitchPersona={(persona) => handleUpdateSettings({ persona })}
              onUpdateWakeWord={(wakeWordEnabled, wakeWord) =>
                handleUpdateSettings({ wakeWordEnabled, wakeWord })
              }
              onTestVoice={(persona) => {
                unlockAudioPlayback();
                handleSpeakText(
                  persona === 'JANA'
                    ? 'Assalam-o-Alaikum. I am Jana, your personal AI assistant. How can I help you today?'
                    : 'Assalam-o-Alaikum. I am Janan, online and ready to assist you.',
                  persona
                );
              }}
            />
          )}

          {section === 'pc' && (
            <PcControlView store={store} onPcAction={handlePcAction} />
          )}

          {section === 'tasks' && (
            <TasksView
              store={store}
              onCreateTask={handleCreateTask}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
            />
          )}

          {section === 'automation' && (
            <AutomationView
              store={store}
              onCreateRule={handleCreateRule}
              onToggleRule={handleToggleRule}
              onRunRule={handleRunRule}
              onDeleteRule={handleDeleteRule}
            />
          )}

          {section === 'files' && <FileManagerView onRefreshStore={fetchStore} />}

          {section === 'web' && <WebIntelView store={store} onRefreshStore={fetchStore} />}

          {section === 'memory' && (
            <MemoryView
              store={store}
              onCreateMemory={handleCreateMemory}
              onUpdateMemory={handleUpdateMemory}
              onDeleteMemory={handleDeleteMemory}
            />
          )}

          {section === 'history' && (
            <ActivityHistoryView store={store} onClearLogs={handleClearLogs} />
          )}

          {section === 'settings' && (
            <SettingsView
              store={store}
              onUpdateSettings={handleUpdateSettings}
              onTestVoice={(persona) => {
                unlockAudioPlayback();
                handleSpeakText(
                  persona === 'JANA'
                    ? 'Jana voice channel is active and ready.'
                    : 'Janan voice channel is active and ready.',
                  persona
                );
              }}
            />
          )}
        </main>

        {/* Thumb-friendly Mobile Bottom Navigation (compact <= 56px) */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 pb-[env(safe-area-inset-bottom)] bg-[#050b17]/95 backdrop-blur-md border-t border-slate-800/90 grid grid-cols-5 items-center"
        >
          {(
            [
              { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
              { id: 'chat', label: 'Chat', icon: MessageSquare },
              { id: 'voice', label: 'Voice', icon: Mic },
              { id: 'tasks', label: 'Tasks', icon: CheckSquare },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 h-full min-h-[44px] transition-colors ${
                  active ? 'text-cyan-300' : 'text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 h-full min-h-[44px] text-slate-400"
          >
            <Menu className="w-4 h-4" />
            <span className="text-[10px] font-medium leading-none">More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
