import { GoogleGenAI } from '@google/genai';

export function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Module-scope shared client when key exists at startup, plus lazy check per call
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for TTS (gemini-3.8-flash-lite-tts) and Audio Transcription (gemini-3.5-transcribe)
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export function extractApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string; error?: { code?: number; message?: string } };
  const rawMessage = e?.message || e?.error?.message || 'Unexpected AI service error.';
  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message: 'API key is not configured yet. Please check Settings > Secrets to attach GEMINI_API_KEY.',
    };
  }
  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED') || e?.status === 403) {
    return {
      status: 403,
      message: 'Gemini API key was rejected. Please verify or re-select your key in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || e?.status === 429) {
    return {
      status: 429,
      message: 'Rate limit or quota reached. Please try again shortly or upgrade quota in Settings > Secrets.',
    };
  }
  return {
    status: typeof e?.status === 'number' && e.status >= 400 && e.status < 600 ? e.status : 500,
    message: rawMessage,
  };
}
