import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  CheckCircle2,
  Download,
  Gamepad2,
  ListFilter,
  MessageSquarePlus,
  RefreshCw,
  Scale,
  Share,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from "lucide-react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { FourStarOrb } from "./FourStarOrb.tsx";
import { FeedbackModal } from "./FeedbackModal.tsx";
import { useDraftConfig } from "../context/DraftConfigContext.tsx";
import { playClickSfx } from "../utils/sfx.ts";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { sfxMuted, toggleSfxMute, allCharacters, allAnime } = useDraftConfig();
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(() => {
    if (typeof window === "undefined") return false;
    const mq = window.matchMedia("(display-mode: standalone)");
    return (
      mq.matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true
    );
  });
  const [showPwaModal, setShowPwaModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [cachingProgress, setCachingProgress] = useState<{
    done: number;
    total: number;
    active: boolean;
  }>({ done: 0, total: allCharacters.length, active: false });

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    const mq = window.matchMedia("(display-mode: standalone)");
    const onChange = (e: MediaQueryListEvent) => setIsStandalone(e.matches);
    mq.addEventListener?.("change", onChange);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      mq.removeEventListener?.("change", onChange);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  const isIos =
    typeof navigator !== "undefined" &&
    /iPhone|iPad|iPod/i.test(navigator.userAgent);

  async function handleInstallClick() {
    playClickSfx();
    if (installPrompt) {
      await installPrompt.prompt();
      const res = await installPrompt.userChoice;
      if (res.outcome === "accepted") {
        setInstallPrompt(null);
        setShowPwaModal(false);
      }
    } else {
      setShowPwaModal(true);
    }
  }

  async function cacheAllPortraitsOffline() {
    if (!("caches" in window) || cachingProgress.active) return;
    setCachingProgress({ done: 0, total: allCharacters.length, active: true });
    try {
      const cache = await window.caches.open("character-portraits");
      const base = import.meta.env.BASE_URL;
      const batchSize = 12;
      let done = 0;
      for (let i = 0; i < allCharacters.length; i += batchSize) {
        const batch = allCharacters.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (c) => {
            const url = `${base}${c.imageUrl}`;
            try {
              const hit = await cache.match(url);
              if (!hit) {
                const resp = await fetch(url);
                if (resp.ok) await cache.put(url, resp);
              }
            } catch {
              // ignore individual offline fetch failure
            }
          })
        );
        done = Math.min(allCharacters.length, i + batchSize);
        setCachingProgress({ done, total: allCharacters.length, active: true });
      }
    } finally {
      setCachingProgress((prev) => ({ ...prev, active: false }));
    }
  }

  const totalAnime = allAnime.length || 80;
  const totalChars = allCharacters.length || 921;
  const navItems = [
    { to: "/games", label: "Play", icon: Gamepad2 },
    { to: "/select/solo", label: "Pool", icon: ListFilter },
    { to: "/scoring", label: "Scoring", icon: Scale },
  ];

  return (
    <div className="min-h-dvh flex flex-col astral-bg text-slate-50">
      <header className="sticky top-0 z-40 safe-top border-b border-blue-300/15 bg-[#050914]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-1 px-2 sm:px-6">
          <Link
            to="/"
            onClick={() => playClickSfx()}
            className="flex shrink-0 items-center gap-1 sm:gap-2.5 rounded-xl px-0.5 py-1 transition hover:opacity-90"
          >
            <FourStarOrb size={22} className="shrink-0 sm:h-9 sm:w-9" />
            <div className="leading-tight">
              <span className="font-display block text-[11px] sm:text-lg font-extrabold tracking-normal sm:tracking-wide bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-300 bg-clip-text text-transparent whitespace-nowrap">
                Animaestro
              </span>
            </div>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="flex shrink-0 items-center gap-0.5 sm:gap-2.5"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                location.pathname === item.to ||
                (item.to === "/games" &&
                  (location.pathname.startsWith("/games") ||
                    location.pathname === "/daily"));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => playClickSfx()}
                  className={`inline-flex min-h-[40px] sm:min-h-[44px] items-center gap-0.5 sm:gap-1.5 rounded-xl px-1.5 sm:px-3 py-1.5 sm:py-2 text-[10.5px] sm:text-sm font-bold whitespace-nowrap transition ${
                    active
                      ? "border border-amber-400/50 bg-blue-900/60 text-amber-200 shadow-[0_0_18px_rgba(245,196,81,0.18)]"
                      : "border border-transparent text-slate-200 hover:border-blue-300/20 hover:bg-blue-950/60"
                  }`}
                >
                  <Icon className="h-3 w-3 sm:h-4 sm:w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => {
                playClickSfx();
                setShowFeedbackModal(true);
              }}
              aria-label="Send feedback"
              title="Send Feedback"
              className="inline-flex h-10 w-7 sm:h-11 sm:w-auto sm:min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-blue-300/15 bg-blue-950/50 px-1 sm:px-3 text-xs font-bold text-slate-200 transition hover:border-amber-400/40 hover:text-amber-200"
            >
              <MessageSquarePlus className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-sky-300" aria-hidden="true" />
              <span className="hidden sm:inline whitespace-nowrap">Feedback</span>
            </button>

            <button
              type="button"
              onClick={toggleSfxMute}
              aria-label={sfxMuted ? "Unmute sound effects" : "Mute sound effects"}
              title={sfxMuted ? "Unmute SFX" : "Mute SFX"}
              className="inline-flex h-10 w-7 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl border border-blue-300/15 bg-blue-950/50 text-slate-200 transition hover:border-amber-400/40 hover:text-amber-200"
            >
              {sfxMuted ? (
                <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-300" />
              )}
            </button>

            {!isStandalone && (
              <button
                type="button"
                onClick={handleInstallClick}
                aria-label="Install app or manage offline cache"
                className="inline-flex h-10 w-7 sm:h-11 sm:w-auto sm:min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-1 sm:px-3 text-xs font-bold text-amber-200 transition hover:bg-amber-400/20"
              >
                <Download className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline whitespace-nowrap">
                  {installPrompt ? "Install App" : "Offline & App"}
                </span>
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* PWA Update Available Banner */}
      {needRefresh && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-50 flex items-center gap-3 rounded-2xl border border-amber-400/50 bg-[#0A1229]/95 px-4 py-3 text-xs sm:text-sm shadow-2xl backdrop-blur-xl"
        >
          <RefreshCw className="h-4 w-4 text-amber-300 shrink-0" />
          <span className="font-semibold text-slate-100">
            Update ready for Animaestro
          </span>
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="gold-cta rounded-lg px-3 py-1.5 text-xs font-extrabold"
          >
            Reload
          </button>
          <button
            type="button"
            onClick={() => setNeedRefresh(false)}
            aria-label="Dismiss update notification"
            className="text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <main className="flex-1">{children}</main>

      <footer className="border-t border-blue-300/10 bg-[#050914]/70 py-5 px-4 text-center text-xs text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row">
          <div className="flex items-center gap-2">
            <FourStarOrb size={20} glow={false} />
            <span>
              <strong className="text-amber-200">Animaestro</strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => {
                playClickSfx();
                setShowFeedbackModal(true);
              }}
              className="inline-flex items-center gap-1.5 underline decoration-sky-400/40 text-sky-200 hover:text-amber-200"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Send Feedback
            </button>
            <Link
              to="/scoring"
              onClick={() => playClickSfx()}
              className="underline decoration-amber-400/40 text-amber-200/90 hover:text-amber-200"
            >
              Scoring Guide
            </Link>
            <button
              type="button"
              onClick={() => setShowPwaModal(true)}
              className="underline decoration-blue-400/40 hover:text-amber-200"
            >
              Install PWA &amp; Offline Cache
            </button>
            <Link to="/select/solo" className="hover:text-amber-200">
              {totalAnime} Anime • {totalChars} Characters
            </Link>
          </div>
        </div>
      </footer>

      {showFeedbackModal && (
        <FeedbackModal
          open
          onClose={() => setShowFeedbackModal(false)}
          currentPath={location.pathname}
        />
      )}

      {/* Install & Offline Cache Modal */}
      {showPwaModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setShowPwaModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-amber-400/35 bg-[#0A1229] p-6 shadow-2xl safe-bottom"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <FourStarOrb size={40} />
                <div>
                  <h2
                    id="pwa-modal-title"
                    className="font-display text-lg font-bold text-amber-200"
                  >
                    Install &amp; Offline Mode
                  </h2>
                  <p className="text-xs text-slate-300">
                    Play Animaestro like a native mobile app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPwaModal(false)}
                aria-label="Close modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-blue-900/50 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4 text-sm text-slate-200">
              {installPrompt ? (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="gold-cta flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 font-extrabold"
                >
                  <Download className="h-5 w-5" />
                  Install Animaestro App
                </button>
              ) : isIos ? (
                <div className="rounded-2xl border border-blue-400/25 bg-blue-950/50 p-4 space-y-2">
                  <p className="font-bold text-amber-200 flex items-center gap-2">
                    <Share className="h-4 w-4" />
                    Install on iPhone / iPad Safari
                  </p>
                  <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-300">
                    <li>
                      Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                    </li>
                    <li>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </li>
                    <li>
                      Tap <strong>Add</strong> to launch Animaestro fullscreen offline.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="rounded-2xl border border-blue-400/25 bg-blue-950/50 p-4 text-xs text-slate-300">
                  Use your browser&apos;s menu (<strong>Install Animaestro</strong> or{" "}
                  <strong>Add to Home Screen</strong>) to install this app for standalone
                  offline play.
                </div>
              )}

              <div className="rounded-2xl border border-amber-400/25 bg-[#101D42]/70 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-slate-100">
                    <WifiOff className="h-4 w-4 text-amber-300" />
                    <span>Offline Portrait Pack</span>
                  </div>
                  <span className="font-mono-num text-xs text-blue-200">
                    {cachingProgress.done}/{cachingProgress.total}
                  </span>
                </div>
                <p className="text-xs text-slate-300">
                  Core rules &amp; all {allCharacters.length} character stats are cached
                  automatically. Pre-download every uniform WebP portrait for 100%
                  offline Solo, Daily, and Pass-and-Play drafts.
                </p>

                {cachingProgress.done > 0 && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-blue-950">
                    <div
                      className="h-full bg-gradient-to-r from-amber-300 to-yellow-500 transition-all"
                      style={{
                        width: `${Math.round(
                          (cachingProgress.done / cachingProgress.total) * 100
                        )}%`,
                      }}
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={cacheAllPortraitsOffline}
                  disabled={cachingProgress.active}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-4 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400/25 disabled:opacity-60"
                >
                  {cachingProgress.active ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      Caching portraits ({cachingProgress.done}/{cachingProgress.total})…
                    </>
                  ) : cachingProgress.done === cachingProgress.total ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      All Portraits Cached Offline
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Download All Portraits for Offline
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
