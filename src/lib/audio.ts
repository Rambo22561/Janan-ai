import type { VoicePersona } from '../types/janan';

let currentAudio: HTMLAudioElement | null = null;
let currentSource: AudioBufferSourceNode | null = null;
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!sharedAudioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Unlocks AudioContext & HTMLAudio playback during a direct user tap so
 * subsequent async voice replies play reliably on iOS Safari & Android Chrome.
 */
export function unlockAudioPlayback(): void {
  try {
    const ctx = getAudioContext();
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Non-fatal
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.getVoices();
    } catch {
      // Non-fatal
    }
  }
}

export function stopAllSpeech(): void {
  if (currentSource) {
    try {
      currentSource.stop();
    } catch {
      // Ignore already stopped
    }
    currentSource = null;
  }
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

export function playReminderSound(kind: 'chime' | 'pulse' | 'silent'): void {
  if (kind === 'silent') return;
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;
    const notes = kind === 'chime' ? [523.25, 659.25, 783.99] : [440, 587.33];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'chime' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.5);
    });
  } catch {
    // Browser blocked autoplay before user gesture
  }
}

export function speakWithBrowserFallback(
  text: string,
  persona: VoicePersona,
  onStart?: () => void,
  onEnd?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }
  stopAllSpeech();
  const clean = text.replace(/[*_`#>]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').slice(0, 900);
  const utter = new SpeechSynthesisUtterance(clean);
  const voices = window.speechSynthesis.getVoices();
  const preferred = voices.find((v) =>
    persona === 'JANA'
      ? /female|zira|aria|samantha|victoria|karen|google uk english female/i.test(v.name)
      : /male|david|mark|george|daniel|alex|google uk english male/i.test(v.name)
  );
  if (preferred) utter.voice = preferred;
  utter.rate = persona === 'JANA' ? 1.02 : 0.96;
  utter.pitch = persona === 'JANA' ? 1.08 : 0.92;
  let ended = false;
  const finish = () => {
    if (!ended) {
      ended = true;
      onEnd?.();
    }
  };
  utter.onstart = () => onStart?.();
  utter.onend = finish;
  utter.onerror = finish;
  try {
    window.speechSynthesis.speak(utter);
    // Safety timeout in case a mobile WebView drops onend
    setTimeout(finish, Math.max(4000, clean.length * 90));
  } catch {
    finish();
  }
}

export function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/aac',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // Ignore
    }
  }
  return '';
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export async function speakNeural(
  text: string,
  persona: VoicePersona,
  onlineMode: boolean,
  onStart?: () => void,
  onEnd?: () => void
): Promise<{ usedFallback: boolean }> {
  stopAllSpeech();
  if (!onlineMode) {
    speakWithBrowserFallback(text, persona, onStart, onEnd);
    return { usedFallback: true };
  }
  try {
    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, persona }),
    });
    if (!res.ok) {
      speakWithBrowserFallback(text, persona, onStart, onEnd);
      return { usedFallback: true };
    }
    const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
    if (!data.audioBase64) {
      speakWithBrowserFallback(text, persona, onStart, onEnd);
      return { usedFallback: true };
    }

    // Play through AudioContext first (more reliable on iOS/Android PWAs after async fetch!)
    const binary = atob(data.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    try {
      const ctx = getAudioContext();
      const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
      const src = ctx.createBufferSource();
      src.buffer = decoded;
      src.connect(ctx.destination);
      currentSource = src;
      onStart?.();
      await new Promise<void>((resolve) => {
        src.onended = () => {
          if (currentSource === src) currentSource = null;
          resolve();
        };
        src.start(0);
      });
      onEnd?.();
      return { usedFallback: false };
    } catch {
      // Fallback to HTMLAudioElement
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      currentAudio = audio;
      audio.onplay = () => onStart?.();
      audio.onended = () => {
        URL.revokeObjectURL(url);
        currentAudio = null;
        onEnd?.();
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        currentAudio = null;
        speakWithBrowserFallback(text, persona, onStart, onEnd);
      };
      await audio.play();
      return { usedFallback: false };
    }
  } catch {
    speakWithBrowserFallback(text, persona, onStart, onEnd);
    return { usedFallback: true };
  }
}
