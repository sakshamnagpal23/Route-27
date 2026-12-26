import React, { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallBannerProps {
  dismissed: boolean;
  onDismiss: () => void;
}

export const InstallBanner: React.FC<InstallBannerProps> = ({ dismissed, onDismiss }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      // @ts-expect-error Safari standalone property
      Boolean(window.navigator.standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua) && !/crios|fxios/.test(ua);
    setIsIOS(ios);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  if (dismissed || isStandalone || installed) return null;
  if (!deferredPrompt && !isIOS) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstalled(true);
    }
    setDeferredPrompt(null);
  };

  return (
    <div className="mb-4 animate-fade-in rounded-2xl border border-[#0F766E]/20 bg-[#FFFFFF] px-3.5 py-3 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E]">
          <Smartphone className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-[#111827]">Install Route 27 on your phone</p>
          {deferredPrompt ? (
            <p className="mt-0.5 text-[11.5px] leading-snug text-[#6B7280]">
              Add to your home screen for instant offline access — zero login required.
            </p>
          ) : (
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11.5px] leading-snug text-[#6B7280]">
              Tap <Share className="inline h-3.5 w-3.5 text-[#0F766E]" /> <strong className="text-[#111827]">Share</strong> →{' '}
              <strong className="text-[#111827]">Add to Home Screen</strong> for offline access.
            </p>
          )}
          {deferredPrompt && (
            <button
              type="button"
              onClick={handleInstall}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-[11.5px] font-semibold text-white transition hover:bg-[#115E59]"
            >
              <Download className="h-3.5 w-3.5" />
              Install App
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss install banner"
          className="rounded-lg p-1 text-[#6B7280] transition hover:bg-[#FAF8F5] hover:text-[#111827]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
