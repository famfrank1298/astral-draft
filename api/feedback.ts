const TO_EMAIL = process.env.FEEDBACK_TO_EMAIL || "famfrankai@gmail.com";
const ALLOWED_TYPES = new Set(["Suggestion", "Feedback", "Complaint"]);

// Best-effort per-instance sliding window rate limit
const ipHits = new Map<string, number[]>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const COOLDOWN_MS = 15 * 1000;

interface IncomingRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

interface OutgoingResponse {
  status: (code: number) => OutgoingResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
  end: () => void;
}

function getClientIp(req: IncomingRequest): string {
  const xff = req.headers?.["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    return xff.split(",")[0].trim();
  }
  if (Array.isArray(xff) && xff[0]) {
    return xff[0].split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function checkRateLimit(ip: string): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const recent = (ipHits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length > 0) {
    const sinceLast = now - recent[recent.length - 1];
    if (sinceLast < COOLDOWN_MS) {
      return {
        ok: false,
        retryAfterSec: Math.ceil((COOLDOWN_MS - sinceLast) / 1000),
      };
    }
  }
  if (recent.length >= MAX_PER_WINDOW) {
    const oldest = recent[0];
    return {
      ok: false,
      retryAfterSec: Math.ceil((WINDOW_MS - (now - oldest)) / 1000),
    };
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return { ok: true };
}

export default async function handler(req: IncomingRequest, res: OutgoingResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  let body: Record<string, unknown> = {};
  if (typeof req.body === "string") {
    try {
      body = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      res.status(400).json({ error: "Invalid JSON payload." });
      return;
    }
  } else if (req.body && typeof req.body === "object") {
    body = req.body as Record<string, unknown>;
  }

  // Honeypot spam check
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    res.status(400).json({ error: "Spam check triggered." });
    return;
  }

  // Minimum human interaction time check
  if (typeof body.openedAt === "number" && Date.now() - body.openedAt < 1000) {
    res.status(400).json({ error: "Submitted too quickly. Please try again." });
    return;
  }

  const type = typeof body.type === "string" ? body.type.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const characterName =
    typeof body.characterName === "string" ? body.characterName.trim().slice(0, 80) : "";
  const page = typeof body.page === "string" ? body.page.trim().slice(0, 120) : "/";

  if (!ALLOWED_TYPES.has(type)) {
    res.status(400).json({ error: "Select a valid feedback type." });
    return;
  }
  if (message.length < 5 || message.length > 1500) {
    res
      .status(400)
      .json({ error: "Message must be between 5 and 1500 characters." });
    return;
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit(ip);
  if (!limit.ok) {
    res.status(429).json({
      error: `Please wait ${limit.retryAfterSec}s before sending another message.`,
    });
    return;
  }

  const subject = `[Animaestro ${type}]${characterName ? ` ${characterName}` : ""}`;
  const textBody = [
    `Feedback Type: ${type}`,
    `Character: ${characterName || "(none specified)"}`,
    `Page: ${page}`,
    `Submitted At: ${new Date().toISOString()}`,
    "",
    message,
  ].join("\n");

  try {
    if (process.env.RESEND_API_KEY) {
      const fromAddr =
        process.env.FEEDBACK_FROM_EMAIL || "Animaestro <onboarding@resend.dev>";
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [TO_EMAIL],
          subject,
          text: textBody,
        }),
      });
      if (!r.ok) {
        const errText = await r.text();
        res.status(502).json({ error: `Email delivery failed (${r.status}): ${errText}` });
        return;
      }
      res.status(200).json({ ok: true, provider: "resend" });
      return;
    }

    if (process.env.WEB3FORMS_ACCESS_KEY) {
      const r = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          access_key: process.env.WEB3FORMS_ACCESS_KEY,
          subject,
          from_name: "Animaestro Player Feedback",
          type,
          character_name: characterName || "None",
          page,
          message,
        }),
      });
      const data = (await r.json().catch(() => ({}))) as { success?: boolean; message?: string };
      if (!r.ok || !data.success) {
        res.status(502).json({
          error: data.message || "Email form relay failed. Please try again later.",
        });
        return;
      }
      res.status(200).json({ ok: true, provider: "web3forms" });
      return;
    }

    const originHeader =
      (typeof req.headers?.origin === "string" && req.headers.origin) ||
      "https://animaestro-fun.vercel.app";
    const formTarget = process.env.FORMSUBMIT_TARGET || TO_EMAIL;
    const r = await fetch(
      `https://formsubmit.co/ajax/${encodeURIComponent(formTarget)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Origin: originHeader,
          Referer: `${originHeader}/`,
          "User-Agent": "Mozilla/5.0 (compatible; Animaestro/1.0)",
        },
        body: JSON.stringify({
          _subject: subject,
          _template: "table",
          type,
          characterName: characterName || "(none)",
          page,
          message,
        }),
      }
    );
    const rawText = await r.text();
    let data: { success?: boolean | string; message?: string } = {};
    try {
      data = JSON.parse(rawText) as { success?: boolean | string; message?: string };
    } catch {
      // non-JSON response (e.g. upstream bot block)
    }
    const ok = data.success === true || data.success === "true";
    if (!r.ok || !ok) {
      res.status(503).json({
        error:
          data.message ||
          `Email relay returned HTTP ${r.status}. Please configure RESEND_API_KEY or try again.`,
      });
      return;
    }
    res.status(200).json({ ok: true, provider: "formsubmit" });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? `Unable to reach email service: ${err.message}`
          : "Unable to reach email service.",
    });
  }
}
