import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

/**
 * Monochrome Obsidian Chalk install affordance.
 * Suppresses itself completely when already launched from the iOS/Android Home Screen
 * (standalone mode), preserving a 100% pure zero-UI full-bleed stage.
 */
export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // Zero UI once saved to Home Screen / running in standalone PWA mode
  if (isInstalled || dismissed) {
    return null;
  }

  // Only show when natively installable (Chromium/Android/Desktop) or in iOS Safari browser
  if (!isInstallable && !isIOS) {
    return null;
  }

  const stopStageEvent = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <>
      <div
        className="safe-top-inset fixed right-3 z-40 flex items-center gap-1"
        onTouchStart={stopStageEvent}
        onTouchMove={stopStageEvent}
        onTouchEnd={stopStageEvent}
        onClick={stopStageEvent}
      >
        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              void install();
            } else {
              setShowIOSGuide(true);
            }
          }}
          className="flex min-h-[44px] items-center gap-2 border border-white/25 bg-black/80 px-3.5 text-xs font-medium tracking-wide text-white backdrop-blur-sm transition-colors hover:border-white/60 hover:bg-black active:scale-[0.98] whitespace-nowrap shrink-0"
          aria-label={isInstallable ? 'Install Auralis app' : 'Add Auralis to iPhone Home Screen'}
        >
          <svg
            className="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3v12" />
            <path d="m7 8 5-5 5 5" />
            <path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
          </svg>
          <span>{isInstallable ? 'Install App' : 'Add to Home Screen'}</span>
        </button>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-white/20 bg-black/80 text-white/70 backdrop-blur-sm transition-colors hover:border-white/50 hover:text-white"
          aria-label="Hide install prompt"
        >
          <svg
            className="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:items-center"
          onTouchStart={stopStageEvent}
          onTouchMove={stopStageEvent}
          onTouchEnd={stopStageEvent}
          onClick={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) setShowIOSGuide(false);
          }}
        >
          <div className="w-full max-w-sm border border-white/25 bg-black p-6 text-white">
            <div className="flex items-center gap-3">
              <img
                src="/apple-touch-icon.png"
                alt="Auralis icon"
                className="h-11 w-11 shrink-0 border border-white/20"
              />
              <div>
                <h2 className="text-base font-semibold tracking-tight text-white">
                  Save Auralis to Home Screen
                </h2>
                <p className="text-xs text-white/60">
                  Full-bleed OLED · Zero Safari chrome
                </p>
              </div>
            </div>

            <ol className="mt-5 space-y-3 text-sm text-white/85">
              <li className="flex items-start gap-3">
                <span className="font-mono-tabular text-xs text-white/50 pt-0.5">01</span>
                <span>
                  Tap Safari&apos;s <strong className="font-semibold text-white">Share</strong>{' '}
                  button in the bottom toolbar.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono-tabular text-xs text-white/50 pt-0.5">02</span>
                <span>
                  Scroll down and tap{' '}
                  <strong className="font-semibold text-white">Add to Home Screen</strong>, then{' '}
                  <strong className="font-semibold text-white">Add</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="font-mono-tabular text-xs text-white/50 pt-0.5">03</span>
                <span>
                  Open <strong className="font-semibold text-white">Auralis</strong> from your Home
                  Screen for edge-to-edge zero-UI playback.
                </span>
              </li>
            </ol>

            <div className="mt-5 border-t border-white/15 pt-4 text-xs text-white/65 space-y-1.5">
              <p className="text-white/90 font-medium">Touch Controls</p>
              <p>1 finger: Tap play/pause · Swipe left/right track · Swipe up/down scene</p>
              <p>2 fingers: Pan horizontal scrub · Pan vertical zoom · Tap reset</p>
              <p>3 fingers: Pan horizontal reactivity · Pan vertical volume · Tap lock scene</p>
              <p>Bottom corners: Tap to upload &amp; replace playlist</p>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 flex min-h-[44px] w-full items-center justify-center bg-white text-sm font-semibold text-black transition-opacity hover:opacity-90 active:scale-[0.99]"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};
