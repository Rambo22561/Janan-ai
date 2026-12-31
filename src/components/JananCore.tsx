import React from 'react';
import type { AssistantStatus, VoicePersona } from '../types/janan';

interface JananCoreProps {
  status: AssistantStatus;
  persona: VoicePersona;
  size?: 'md' | 'lg' | 'xl';
  onClick?: () => void;
  audioLevel?: number; // 0..1 optional real-time mic level
}

const SIZE_MAP = {
  md: 'w-44 h-44',
  lg: 'w-56 h-56',
  xl: 'w-72 h-72',
};

const PALETTE: Record<AssistantStatus, { primary: string; secondary: string; glow: string; label: string }> = {
  online: {
    primary: '#22D3EE',
    secondary: '#3B82F6',
    glow: 'rgba(34, 211, 238, 0.28)',
    label: 'Ready',
  },
  offline: {
    primary: '#64748B',
    secondary: '#475569',
    glow: 'rgba(100, 116, 139, 0.16)',
    label: 'Offline',
  },
  listening: {
    primary: '#38BDF8',
    secondary: '#2DD4BF',
    glow: 'rgba(45, 212, 191, 0.36)',
    label: 'Listening',
  },
  thinking: {
    primary: '#60A5FA',
    secondary: '#818CF8',
    glow: 'rgba(96, 165, 250, 0.38)',
    label: 'Thinking',
  },
  speaking: {
    primary: '#22D3EE',
    secondary: '#06B6D4',
    glow: 'rgba(34, 211, 238, 0.44)',
    label: 'Speaking',
  },
};

export const JananCore: React.FC<JananCoreProps> = ({
  status,
  persona,
  size = 'lg',
  onClick,
  audioLevel = 0,
}) => {
  const palette = PALETTE[status];
  const outerSpin =
    status === 'thinking'
      ? 'animate-spin-fast'
      : status === 'listening' || status === 'speaking'
      ? 'animate-spin-medium'
      : status === 'offline'
      ? ''
      : 'animate-spin-slow';

  const coreAnim =
    status === 'thinking'
      ? 'animate-core-think'
      : status === 'offline'
      ? 'opacity-65'
      : 'animate-core-breathe';

  const dynamicScale = status === 'listening' || status === 'speaking' ? 1 + Math.min(0.14, audioLevel * 0.22) : 1;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${persona} AI core status: ${palette.label}. Click to toggle voice listening.`}
      className={`relative group flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer select-none ${SIZE_MAP[size]}`}
    >
      {/* Ambient radial energy glow */}
      <div
        className="absolute inset-4 rounded-full pointer-events-none transition-transform duration-150"
        style={{
          background: `radial-gradient(circle, ${palette.glow} 0%, transparent 72%)`,
          transform: `scale(${dynamicScale * 1.15})`,
        }}
      />

      <svg
        viewBox="0 0 240 240"
        className="w-full h-full overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="jananCoreInner" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor={palette.primary} stopOpacity="0.92" />
            <stop offset="48%" stopColor={palette.secondary} stopOpacity="0.35" />
            <stop offset="100%" stopColor="#040812" stopOpacity="0.95" />
          </radialGradient>
          <linearGradient id="jananRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={palette.primary} stopOpacity="0.9" />
            <stop offset="50%" stopColor={palette.secondary} stopOpacity="0.25" />
            <stop offset="100%" stopColor={palette.primary} stopOpacity="0.8" />
          </linearGradient>
        </defs>

        {/* Outer calibrated ring */}
        <circle
          cx="120"
          cy="120"
          r="112"
          fill="none"
          stroke={palette.primary}
          strokeOpacity="0.18"
          strokeWidth="1"
        />

        {/* Rotating precision arc segments */}
        <g className={outerSpin} style={{ transformOrigin: '120px 120px' }}>
          <circle
            cx="120"
            cy="120"
            r="102"
            fill="none"
            stroke="url(#jananRingGrad)"
            strokeWidth="2.5"
            strokeDasharray="64 28 18 28 96 42"
            strokeLinecap="round"
          />
          {Array.from({ length: 24 }).map((_, idx) => {
            const angle = (idx * 360) / 24;
            const rad = (angle * Math.PI) / 180;
            const r1 = idx % 3 === 0 ? 86 : 90;
            const r2 = 95;
            return (
              <line
                key={idx}
                x1={120 + r1 * Math.cos(rad)}
                y1={120 + r1 * Math.sin(rad)}
                x2={120 + r2 * Math.cos(rad)}
                y2={120 + r2 * Math.sin(rad)}
                stroke={palette.primary}
                strokeOpacity={idx % 3 === 0 ? 0.65 : 0.25}
                strokeWidth={idx % 3 === 0 ? 1.8 : 1}
              />
            );
          })}
        </g>

        {/* Counter-rotating segmented ring */}
        <g
          className={status === 'offline' ? '' : 'animate-spin-reverse'}
          style={{ transformOrigin: '120px 120px' }}
        >
          <circle
            cx="120"
            cy="120"
            r="76"
            fill="none"
            stroke={palette.secondary}
            strokeOpacity="0.45"
            strokeWidth="1.75"
            strokeDasharray="40 16 12 16"
          />
        </g>

        {/* Inner glowing lens */}
        <g
          className={coreAnim}
          style={{ transformOrigin: '120px 120px' }}
        >
          <circle
            cx="120"
            cy="120"
            r="56"
            fill="url(#jananCoreInner)"
            stroke={palette.primary}
            strokeOpacity="0.65"
            strokeWidth="1.5"
          />
          <circle
            cx="120"
            cy="120"
            r="38"
            fill="none"
            stroke={palette.primary}
            strokeOpacity="0.35"
            strokeWidth="1"
            strokeDasharray="6 6"
          />
        </g>
      </svg>

      {/* Center crisp typography inside core */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="font-display text-lg font-semibold tracking-wider text-white">
          {persona}
        </span>
        <span className="text-[11px] font-mono text-cyan-200/85 mt-0.5 tabular-nums">
          {palette.label}
        </span>
      </div>
    </button>
  );
};
