import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center justify-center gap-2 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
          fullWidth ? 'w-full' : ''
        } ${
          compact
            ? 'px-2.5 py-2 text-xs bg-cyan-600/20 border border-cyan-500/40 text-cyan-200 hover:bg-cyan-600/35 min-h-[38px]'
            : 'px-4 py-2.5 text-sm bg-cyan-600 text-white hover:bg-cyan-500 min-h-[44px]'
        }`}
      >
        {isIOS || isAndroid ? (
          <Smartphone className="w-4 h-4 shrink-0" />
        ) : (
          <Download className="w-4 h-4 shrink-0" />
        )}
        <span>Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-sm rounded-2xl janan-panel p-6 border border-cyan-500/30 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <h3 id="pwa-guide-title" className="text-lg font-semibold text-white">
                Install JANAN AI
              </h3>
              <button
                type="button"
                aria-label="Close install guide"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-slate-300 space-y-2.5 list-decimal pl-5 leading-relaxed">
                <li>Open this link in <strong className="text-white">Safari</strong> on your iPhone or iPad.</li>
                <li>Tap the <strong className="text-white">Share</strong> button at the bottom of Safari.</li>
                <li>Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.</li>
                <li>Tap <strong className="text-white">Add</strong> to launch JANAN AI full screen like a native app.</li>
              </ol>
            ) : (
              <ol className="text-sm text-slate-300 space-y-2.5 list-decimal pl-5 leading-relaxed">
                <li>Open this app link in <strong className="text-white">Chrome</strong> or <strong className="text-white">Edge</strong> on your phone.</li>
                <li>Tap the browser menu (<strong className="text-white">three dots</strong>) in the top right.</li>
                <li>Tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.</li>
                <li>JANAN AI will appear on your home screen with its own icon and full-screen view.</li>
              </ol>
            )}

            <p className="text-xs text-slate-400">
              Tip: If previewing inside a frame, open the shared app link directly in your phone browser first for one-tap install and full microphone access.
            </p>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-sm font-medium text-white min-h-[44px]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
