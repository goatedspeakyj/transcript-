import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  X,
} from 'lucide-react';
import { downloadWindowsShortcut } from '../utils/formatters';

interface WindowsAppModalProps {
  open: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  onInstall: () => Promise<boolean>;
}

export const WindowsAppModal: React.FC<WindowsAppModalProps> = ({
  open,
  onClose,
  isInstallable,
  isInstalled,
  onInstall,
}) => {
  const [appUrl, setAppUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.origin : ''
  );
  const [copied, setCopied] = useState(false);
  const [shortcutSaved, setShortcutSaved] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch('/api/app-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { appUrl?: string } | null) => {
        if (data?.appUrl && /^https?:\/\//i.test(data.appUrl)) {
          setAppUrl(data.appUrl.replace(/\/$/, ''));
        } else if (typeof window !== 'undefined') {
          setAppUrl(window.location.origin);
        }
      })
      .catch(() => {
        if (typeof window !== 'undefined') {
          setAppUrl(window.location.origin);
        }
      });
  }, [open]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback
      const input = document.createElement('input');
      input.value = appUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadShortcut = () => {
    downloadWindowsShortcut(appUrl, 'Scriptline');
    setShortcutSaved(true);
    setTimeout(() => setShortcutSaved(false), 2500);
  };

  const handleInstallClick = async () => {
    await onInstall();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F141C]/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="windows-app-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white border border-[#E2E6EC] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4 border-b border-[#E2E6EC]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F141C] text-white">
              <Monitor className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="windows-app-title"
                className="font-display text-lg font-semibold text-[#0F172A] leading-tight"
              >
                Open Scriptline on Windows
              </h2>
              <p className="text-sm text-[#475569] mt-0.5">
                Use as an installed desktop app or save a shortcut link.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">
          {/* Direct Windows App Link */}
          <div>
            <label
              htmlFor="windows-app-url"
              className="block text-sm font-medium text-[#0F172A] mb-2"
            >
              Windows app link
            </label>
            <div className="flex items-center gap-2">
              <input
                id="windows-app-url"
                type="text"
                readOnly
                value={appUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 rounded-lg border border-[#E2E6EC] bg-[#F7F8FA] px-3 py-2.5 text-sm font-mono text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E6EC] bg-white px-3.5 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-[#F7F8FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-[#0F766E]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Primary desktop actions */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            {isInstalled ? (
              <div className="flex-1 flex items-center justify-center gap-2 rounded-lg border border-[#CBD5E1] bg-[#F7F8FA] px-4 py-2.5 text-sm font-medium text-[#0F766E]">
                <Check className="h-4 w-4" />
                Installed as Desktop App
              </div>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={handleInstallClick}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Install Windows App
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleDownloadShortcut}
              className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                isInstallable && !isInstalled
                  ? 'border border-[#E2E6EC] bg-white text-[#0F172A] hover:bg-[#F7F8FA]'
                  : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
              }`}
            >
              {shortcutSaved ? (
                <>
                  <Check className="h-4 w-4" />
                  Shortcut Saved (.url)
                </>
              ) : (
                <>
                  <ExternalLink className="h-4 w-4" />
                  Download Desktop Shortcut
                </>
              )}
            </button>
          </div>

          {/* Clean Windows install steps */}
          <div className="pt-4 border-t border-[#E2E6EC] space-y-2.5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Pin Scriptline to Windows Taskbar or Start Menu
            </h3>
            <ol className="space-y-2 text-sm text-[#475569] leading-relaxed list-decimal list-inside">
              <li>
                Open the link above in <span className="font-medium text-[#0F172A]">Microsoft Edge</span> or <span className="font-medium text-[#0F172A]">Google Chrome</span> on Windows 10 or 11.
              </li>
              <li>
                In Edge, select <span className="font-medium text-[#0F172A]">Menu → Apps → Install this site as an app</span>. In Chrome, select the install icon in the address bar or <span className="font-medium text-[#0F172A]">Save and share → Install Scriptline</span>.
              </li>
              <li>
                Double-click the downloaded <span className="font-mono text-xs text-[#0F172A]">Scriptline.url</span> file anytime to launch straight from your desktop.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};
