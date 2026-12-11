import { useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Send,
  X,
} from "lucide-react";
import { useDraftConfig } from "../context/DraftConfigContext.tsx";
import { playClickSfx } from "../utils/sfx.ts";

export type FeedbackType = "Suggestion" | "Feedback" | "Complaint";

const FEEDBACK_TYPES: FeedbackType[] = ["Suggestion", "Feedback", "Complaint"];
const COOLDOWN_STORAGE_KEY = "animaestro.feedback-last-sent.v1";
const CLIENT_COOLDOWN_MS = 30 * 1000;

function getFeedbackEndpoint(): string {
  const custom = (
    import.meta.env.VITE_FEEDBACK_API_URL as string | undefined
  )?.trim();
  if (custom) return custom.replace(/\/$/, "");
  const workerWs = (
    import.meta.env.VITE_MULTIPLAYER_WS_URL as string | undefined
  )?.trim();
  if (
    workerWs &&
    typeof window !== "undefined" &&
    window.location.hostname.endsWith("github.io")
  ) {
    return `${workerWs.replace(/^ws/, "http").replace(/\/$/, "")}/api/feedback`;
  }
  return "/api/feedback";
}

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
  currentPath?: string;
}

export function FeedbackModal({
  open,
  onClose,
  currentPath = "/",
}: FeedbackModalProps) {
  const { allCharacters } = useDraftConfig();
  const datalistId = useId();
  const [type, setType] = useState<FeedbackType>("Suggestion");
  const [characterName, setCharacterName] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [openedAt, setOpenedAt] = useState<number>(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const uniqueCharacterNames = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const c of allCharacters) {
      if (!seen.has(c.name)) {
        seen.add(c.name);
        names.push(c.name);
      }
    }
    return names.sort((a, b) => a.localeCompare(b));
  }, [allCharacters]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function resetForAnother() {
    playClickSfx();
    setSubmitted(false);
    setError(null);
    setCharacterName("");
    setMessage("");
    setHoneypot("");
    setOpenedAt(Date.now());
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (honeypot.trim().length > 0) {
      setError("Submission blocked by spam protection.");
      return;
    }

    const trimmedMsg = message.trim();
    if (trimmedMsg.length < 5) {
      setError("Please enter at least 5 characters for your message.");
      return;
    }
    if (trimmedMsg.length > 1500) {
      setError("Please keep your message under 1500 characters.");
      return;
    }

    try {
      const last = Number(window.localStorage.getItem(COOLDOWN_STORAGE_KEY) ?? "0");
      if (last && Date.now() - last < CLIENT_COOLDOWN_MS) {
        const waitSec = Math.ceil((CLIENT_COOLDOWN_MS - (Date.now() - last)) / 1000);
        setError(`Please wait ${waitSec}s before submitting again.`);
        return;
      }
    } catch {
      // ignore storage failure
    }

    setSubmitting(true);
    try {
      const endpoint = getFeedbackEndpoint();
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          characterName: characterName.trim(),
          message: trimmedMsg,
          website: honeypot,
          openedAt,
          page: currentPath,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setError(
          data.error ||
            `Could not send feedback (HTTP ${resp.status}). Please try again.`
        );
        return;
      }

      try {
        window.localStorage.setItem(COOLDOWN_STORAGE_KEY, String(Date.now()));
      } catch {
        // ignore
      }
      playClickSfx();
      setSubmitted(true);
    } catch {
      setError(
        "Network error while sending feedback. Check your connection and try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90dvh] w-full sm:max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-amber-400/35 bg-[#0A1229] p-5 sm:p-6 shadow-2xl safe-bottom"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/10 text-amber-300">
              <MessageSquarePlus className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="feedback-modal-title"
                className="font-display text-lg font-extrabold text-amber-200"
              >
                Send Feedback
              </h2>
              <p className="text-xs text-slate-300">
                Suggest stats, balance tweaks, or report issues
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback window"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-blue-900/50 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {submitted ? (
          <div className="mt-5 space-y-4">
            <div
              role="status"
              className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 text-center space-y-2"
            >
              <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-300" />
              <p className="font-display text-base font-extrabold text-emerald-200">
                Feedback Sent!
              </p>
              <p className="text-xs leading-relaxed text-slate-200">
                Thank you for helping improve Animaestro. Your{" "}
                <strong>{type.toLowerCase()}</strong> has been delivered.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={resetForAnother}
                className="min-h-[44px] flex-1 rounded-xl border border-amber-400/40 bg-blue-950/70 px-4 text-xs font-bold text-amber-200 hover:bg-blue-900/70"
              >
                Send Another
              </button>
              <button
                type="button"
                onClick={onClose}
                className="gold-cta min-h-[44px] flex-1 rounded-xl px-4 text-xs font-extrabold"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            {/* Feedback Type */}
            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-amber-200 mb-2">
                Type
              </span>
              <div className="grid grid-cols-3 gap-2">
                {FEEDBACK_TYPES.map((t) => {
                  const active = type === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        playClickSfx();
                        setType(t);
                      }}
                      className={`min-h-[40px] rounded-xl border px-2 text-xs font-extrabold transition ${
                        active
                          ? "border-amber-300 bg-amber-400 text-[#071026] shadow-[0_0_16px_rgba(245,196,81,0.28)]"
                          : "border-blue-300/20 bg-[#071026] text-slate-200 hover:border-amber-400/40"
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Character Name */}
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-200">
                Character Name{" "}
                <span className="font-normal normal-case text-slate-400">
                  (optional)
                </span>
              </span>
              <input
                type="text"
                list={datalistId}
                value={characterName}
                onChange={(e) => setCharacterName(e.target.value)}
                maxLength={80}
                placeholder="e.g. Beerus, Hawks, Gojo..."
                className="min-h-[44px] w-full rounded-xl border border-blue-300/20 bg-[#071026] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <datalist id={datalistId}>
                {uniqueCharacterNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </label>

            {/* Message */}
            <label className="block space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-200">
                  Message
                </span>
                <span className="font-mono-num text-[11px] text-slate-400">
                  {message.length}/1500
                </span>
              </div>
              <textarea
                required
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={1500}
                placeholder='e.g. "Hawks should be rated higher at Scout" or "Beerus should have 98 Power."'
                className="w-full rounded-xl border border-blue-300/20 bg-[#071026] p-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none resize-y"
              />
            </label>

            {/* Honeypot anti-spam field */}
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="feedback-website-field">Website</label>
              <input
                id="feedback-website-field"
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 py-2.5 text-xs font-semibold text-rose-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="gold-cta flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending…</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Send Feedback</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
