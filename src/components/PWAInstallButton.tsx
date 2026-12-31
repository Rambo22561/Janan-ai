import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileCode2,
  Monitor,
  Package,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
  label?: string;
}

type InstallTab = 'mobile' | 'desktop';

function normalizeHttpsUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname);
    }
  } catch {
    return null;
  }
  return null;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
  label = 'Install App',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showPanel, setShowPanel] = useState(false);
  const [activeTab, setActiveTab] = useState<InstallTab>('mobile');
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [customUrl, setCustomUrl] = useState('');

  const originUrl =
    typeof window !== 'undefined' ? window.location.origin : '';
  const isDevPreview =
    typeof window !== 'undefined' &&
    window.location.hostname.startsWith('ais-dev-');

  const validCustomUrl = normalizeHttpsUrl(customUrl);
  const activeShareUrl = validCustomUrl || originUrl;

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!showPanel) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowPanel(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPanel]);

  useEffect(() => {
    if (!showPanel || activeTab !== 'mobile' || !activeShareUrl) return;
    let cancelled = false;
    QRCode.toDataURL(activeShareUrl, {
      width: 168,
      margin: 1,
      color: { dark: '#040812', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [showPanel, activeTab, activeShareUrl]);

  const handlePrimaryClick = async () => {
    if (isInstallable && !isDevPreview) {
      const accepted = await install();
      if (accepted) return;
    }
    setActiveTab('mobile');
    setShowPanel(true);
  };

  const handleCopyUrl = () => {
    if (!activeShareUrl) return;
    navigator.clipboard
      .writeText(activeShareUrl)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };

  const handleShareUrl = async () => {
    if (!canNativeShare || !activeShareUrl) return;
    try {
      await navigator.share({
        title: 'JANAN AI',
        text: 'Open and install JANAN AI on your phone',
        url: activeShareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        className={`flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          fullWidth ? 'w-full' : ''
        } ${
          compact
            ? 'px-3 py-1.5 text-xs bg-cyan-600 hover:bg-cyan-500 text-white min-h-[34px]'
            : 'px-4 py-2.5 text-sm bg-cyan-600 hover:bg-cyan-500 text-white min-h-[44px]'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{isInstalled ? 'Download' : label}</span>
      </button>

      {showPanel &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-download-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowPanel(false);
            }}
          >
            <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl janan-panel p-5 sm:p-6 border border-cyan-500/30 space-y-4 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 id="install-download-title" className="text-lg font-semibold text-white">
                    Install or Download JANAN AI
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Mobile install, Android APK builder guide, and desktop launchers.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close install panel"
                  onClick={() => setShowPanel(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Warning when opened on private AI Studio dev preview URL */}
              {isDevPreview && !validCustomUrl && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 p-3 flex items-start gap-2.5 text-xs text-amber-100 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold text-amber-200">
                      Publish first to fix the phone cookie error
                    </p>
                    <p className="text-amber-100/90">
                      This private preview link (<code className="font-mono">ais-dev-...</code>) requires a login cookie that phones block. Click <strong>Publish</strong> in AI Studio, then open that public URL on your phone (or paste it below).
                    </p>
                  </div>
                </div>
              )}

              {/* Platform Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#071020] border border-slate-800/90">
                <button
                  type="button"
                  onClick={() => setActiveTab('mobile')}
                  className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-medium transition-colors min-h-[38px] cursor-pointer ${
                    activeTab === 'mobile'
                      ? 'bg-cyan-600/25 text-cyan-100 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Mobile / APK
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('desktop')}
                  className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-medium transition-colors min-h-[38px] cursor-pointer ${
                    activeTab === 'desktop'
                      ? 'bg-cyan-600/25 text-cyan-100 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  Windows / Desktop
                </button>
              </div>

              {/* One-Tap Native PWA Install */}
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    await install();
                    setShowPanel(false);
                  }}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors min-h-[46px] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Install App Now (One-Tap)
                </button>
              )}

              {activeTab === 'mobile' ? (
                <div className="space-y-4">
                  {/* Android APK Builder & Mobile Downloads */}
                  <div className="space-y-2.5">
                    <a
                      href="/api/download/android-apk-guide"
                      download="JANAN_AI_Android_APK_Guide.txt"
                      className="w-full px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium flex items-center justify-between gap-3 transition-colors min-h-[48px]"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Package className="w-4 h-4 shrink-0" />
                        <span className="text-left">
                          <span className="block leading-tight">Download Android APK Guide</span>
                          <span className="block text-[11px] text-emerald-100/90 font-normal">
                            PWABuilder &amp; Capacitor config to build a real .apk
                          </span>
                        </span>
                      </span>
                      <Download className="w-4 h-4 shrink-0" />
                    </a>

                    <a
                      href="/api/download/ios-profile"
                      download="JANAN_AI_iPhone.mobileconfig"
                      className="w-full px-4 py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium flex items-center justify-between gap-3 transition-colors min-h-[48px]"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Smartphone className="w-4 h-4 shrink-0" />
                        <span className="text-left">
                          <span className="block leading-tight">Download iPhone App Profile</span>
                          <span className="block text-[11px] text-cyan-100/80 font-normal">
                            JANAN_AI_iPhone.mobileconfig · Home Screen icon
                          </span>
                        </span>
                      </span>
                      <Download className="w-4 h-4 shrink-0" />
                    </a>

                    <a
                      href="/api/download/android-launcher"
                      download="JANAN_AI_Android.html"
                      className="w-full px-4 py-3 rounded-xl bg-[#071020] border border-slate-700 hover:border-cyan-500/50 text-slate-100 text-sm font-medium flex items-center justify-between gap-3 transition-colors min-h-[48px]"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <Smartphone className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span className="text-left">
                          <span className="block leading-tight">Download Android Launcher</span>
                          <span className="block text-[11px] text-slate-400 font-normal">
                            JANAN_AI_Android.html · Opens app in Chrome
                          </span>
                        </span>
                      </span>
                      <Download className="w-4 h-4 text-cyan-400 shrink-0" />
                    </a>
                  </div>

                  {/* Optional Published URL override for clean QR / Share */}
                  {isDevPreview && (
                    <div className="space-y-1.5">
                      <label htmlFor="published-url-input" className="block text-[11px] font-medium text-slate-300">
                        Paste your Published URL to update the QR code &amp; link
                      </label>
                      <input
                        id="published-url-input"
                        type="url"
                        value={customUrl}
                        onChange={(e) => setCustomUrl(e.target.value)}
                        placeholder="https://your-published-app.run.app"
                        className="janan-input w-full rounded-lg px-3 py-2 text-xs font-mono text-cyan-200 placeholder:text-slate-500"
                      />
                    </div>
                  )}

                  {/* QR Code for instant phone camera open */}
                  <div className="pt-3 border-t border-slate-800/80 flex items-center gap-4">
                    <div className="w-[92px] h-[92px] rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt="Scan to open JANAN AI on phone"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-[10px] text-slate-500 font-mono">QR</span>
                      )}
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <p className="text-xs font-semibold text-white">
                        {validCustomUrl ? 'Scan Published App' : 'Scan on your phone'}
                      </p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {isIOS ? (
                          <>
                            After publishing, open the link in <strong className="text-slate-200">Safari</strong> → <strong className="text-slate-200">Share</strong> → <strong className="text-slate-200">Add to Home Screen</strong>.
                          </>
                        ) : isAndroid ? (
                          <>
                            After publishing, open in <strong className="text-slate-200">Chrome</strong> → menu (<strong className="text-slate-200">⋮</strong>) → <strong className="text-slate-200">Install app</strong>, or package via PWABuilder for an APK.
                          </>
                        ) : (
                          <>
                            Note: APK binaries cannot be compiled inside this web sandbox. Publish first, then paste the URL into <strong className="text-slate-200">pwabuilder.com</strong> to download a signed Android <code className="font-mono">.apk</code>.
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Copy / Share Link */}
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      type="text"
                      value={activeShareUrl}
                      aria-label="App install link"
                      className="janan-input flex-1 min-w-0 rounded-lg px-3 py-2 text-xs font-mono text-cyan-200 truncate"
                    />
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="px-3 py-2 rounded-lg border border-slate-700 hover:border-cyan-500/50 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </>
                      )}
                    </button>
                    {canNativeShare && (
                      <button
                        type="button"
                        onClick={handleShareUrl}
                        aria-label="Share app link"
                        className="px-3 py-2 rounded-lg border border-slate-700 hover:border-cyan-500/50 text-xs font-medium text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        Share
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <a
                    href="/api/download/windows-launcher"
                    download="JANAN_AI_Desktop.bat"
                    className="w-full px-4 py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium flex items-center justify-between gap-3 transition-colors min-h-[48px]"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Monitor className="w-4 h-4 shrink-0" />
                      <span className="text-left">
                        <span className="block leading-tight">Download Windows Launcher</span>
                        <span className="block text-[11px] text-cyan-100/80 font-normal">
                          JANAN_AI_Desktop.bat · Opens as standalone app
                        </span>
                      </span>
                    </span>
                    <Download className="w-4 h-4 shrink-0" />
                  </a>

                  <a
                    href="/api/download/python-starter"
                    download="JANAN_AI_Phase1.py"
                    className="w-full px-4 py-3 rounded-xl bg-[#071020] border border-slate-700 hover:border-cyan-500/50 text-slate-100 text-sm font-medium flex items-center justify-between gap-3 transition-colors min-h-[48px]"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <FileCode2 className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span className="text-left">
                        <span className="block leading-tight">Download Python Starter</span>
                        <span className="block text-[11px] text-slate-400 font-normal">
                          JANAN_AI_Phase1.py · PySide6 desktop code
                        </span>
                      </span>
                    </span>
                    <Download className="w-4 h-4 text-cyan-400 shrink-0" />
                  </a>

                  <p className="text-[11px] text-slate-400 leading-relaxed pt-2">
                    Double-click the launcher on Windows to open JANAN AI in its own app window using Edge or Chrome.
                  </p>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
