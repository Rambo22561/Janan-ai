import React, { useEffect, useRef } from 'react';
import type { AssistantStatus } from '../types/janan';

interface WaveformVisualizerProps {
  status: AssistantStatus;
  analyser?: AnalyserNode | null;
  height?: number;
  className?: string;
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({
  status,
  analyser = null,
  height = 68,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let phase = 0;
    const dataArray = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, height);

      const barCount = Math.max(28, Math.min(64, Math.floor(rect.width / 8)));
      const gap = 3;
      const barWidth = (rect.width - gap * (barCount - 1)) / barCount;
      const midY = height / 2;

      if (analyser && dataArray && status === 'listening') {
        analyser.getByteFrequencyData(dataArray);
      }

      const colorMain =
        status === 'offline'
          ? 'rgba(100, 116, 139, 0.45)'
          : status === 'thinking'
          ? 'rgba(96, 165, 250, 0.85)'
          : status === 'speaking'
          ? 'rgba(34, 211, 238, 0.95)'
          : status === 'listening'
          ? 'rgba(45, 212, 191, 0.92)'
          : 'rgba(56, 189, 248, 0.45)';

      ctx.fillStyle = colorMain;

      for (let i = 0; i < barCount; i++) {
        const norm = i / (barCount - 1);
        const envelope = Math.sin(norm * Math.PI);
        let amp = 0.08;

        if (status === 'offline') {
          amp = 0.05;
        } else if (analyser && dataArray && status === 'listening') {
          const bin = Math.min(dataArray.length - 1, Math.floor(norm * dataArray.length * 0.65));
          amp = Math.max(0.08, (dataArray[bin] / 255) * 0.95);
        } else if (status === 'speaking') {
          amp =
            0.18 +
            0.62 *
              envelope *
              Math.abs(Math.sin(phase * 3.1 + i * 0.34) * Math.cos(phase * 1.4 - i * 0.17));
        } else if (status === 'thinking') {
          amp = 0.14 + 0.38 * envelope * Math.abs(Math.sin(phase * 2.2 + i * 0.45));
        } else if (status === 'listening') {
          amp = 0.15 + 0.32 * envelope * Math.abs(Math.sin(phase * 2.6 + i * 0.28));
        } else {
          amp = 0.08 + 0.14 * envelope * Math.abs(Math.sin(phase * 0.9 + i * 0.22));
        }

        const barH = Math.max(3, amp * (height - 8));
        const x = i * (barWidth + gap);
        const y = midY - barH / 2;
        ctx.beginPath();
        ctx.roundRect(x, y, Math.max(2, barWidth), barH, 2);
        ctx.fill();
      }

      if (!prefersReduced) {
        phase += status === 'speaking' ? 0.055 : status === 'thinking' ? 0.045 : 0.025;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => cancelAnimationFrame(rafId);
  }, [status, analyser, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className={`w-full block ${className}`}
      aria-label={`Audio waveform showing ${status} state`}
    />
  );
};
