import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { WebSocketServer } from "ws";
import {
  enforceRankedTimeout,
  resetRoomToLobby,
  sanitizeRoomForViewer,
  startRankedDraft,
  submitRankedPick,
} from "../shared/rankedCore.mjs";

const PORT = Number(process.env.PORT || 8787);
const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_TTL_MS = 30 * 60 * 1000;
const DISCONNECT_GRACE_MS = 45 * 1000;
const TO_EMAIL = process.env.FEEDBACK_TO_EMAIL || "famfrankai@gmail.com";
const ALLOWED_FEEDBACK_TYPES = new Set(["Suggestion", "Feedback", "Complaint"]);

const POWER_POSITIONS = [
  "Juggernaut",
  "Guardian",
  "Battle Genius",
  "Wildcard",
  "Specialist",
  "Prodigy",
  "Apex",
  "One Man Army",
  "Decoy",
];

const ASCENSIONS = [
  "Comeback Story",
  "Perfect Chemistry",
  "Elite Core",
  "Second Wind",
  "Power Surge",
  "Master Tactician",
  "Balanced Formation",
  "Underdogs",
  "Momentum",
  "Star Player",
  "Chain Reaction",
  "Command Structure",
  "Unstoppable Force",
  "Utility Network",
  "Last Stand",
  "Dynamic Duo",
  "Perfect Fit",
  "Power Through Numbers",
  "Anime Alliance",
  "Anchor Point",
  "Strike Team",
  "Wide Formation",
  "One for All",
  "All for One",
];

const DISRUPTIONS = [
  "Sabotage",
  "Pressure Point",
  "Disrupt Formation",
  "Break the Line",
  "Cut the Supply",
  "Target Lock",
  "Anti-Synergy",
  "Crush Momentum",
  "Expose Weakness",
  "Level the Field",
  "Isolation",
  "Decapitation Strike",
  "Disarm",
  "Fortress Breaker",
];

function generateRoomCode(len = 5) {
  let code = "";
  for (let i = 0; i < len; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

function pickThree(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 3);
}

function createPlayer(uid, name) {
  return {
    uid,
    name,
    ready: false,
    connected: true,
    disconnectedAt: null,
    powerPositionChoices: pickThree(POWER_POSITIONS),
    selectedPowerPosition: null,
    ascensionChoices: pickThree(ASCENSIONS),
    selectedAscension: null,
    disruptionChoices: pickThree(DISRUPTIONS),
    selectedDisruption: null,
    currentCharacterId: null,
    rollLocked: false,
    rerollUsed: false,
    usedCharacterIds: [],
    picks: [],
    submittedRound: 0,
    rematchRequested: false,
  };
}

/** @type {Map<string, any>} */
const rooms = new Map();
/** @type {Map<string, Map<string, import("ws").WebSocket>>} */
const roomSockets = new Map();
/** @type {{ uid: string; ws: import("ws").WebSocket } | null} */
let waitingQueue = null;

// Feedback rate-limiting state
const feedbackIpHits = new Map();
const FB_WINDOW_MS = 10 * 60 * 1000;
const FB_MAX_PER_WINDOW = 5;
const FB_COOLDOWN_MS = 15 * 1000;

function checkFeedbackRateLimit(ip) {
  const now = Date.now();
  const recent = (feedbackIpHits.get(ip) ?? []).filter((t) => now - t < FB_WINDOW_MS);
  if (recent.length > 0) {
    const sinceLast = now - recent[recent.length - 1];
    if (sinceLast < FB_COOLDOWN_MS) {
      return { ok: false, retryAfterSec: Math.ceil((FB_COOLDOWN_MS - sinceLast) / 1000) };
    }
  }
  if (recent.length >= FB_MAX_PER_WINDOW) {
    return {
      ok: false,
      retryAfterSec: Math.ceil((FB_WINDOW_MS - (now - recent[0])) / 1000),
    };
  }
  recent.push(now);
  feedbackIpHits.set(ip, recent);
  return { ok: true };
}

function broadcastRoom(room) {
  const sockets = roomSockets.get(room.code);
  if (!sockets) return;
  for (const [viewerUid, ws] of sockets.entries()) {
    if (ws.readyState === 1) {
      ws.send(
        JSON.stringify({
          type: "state",
          room: sanitizeRoomForViewer(room, viewerUid),
        })
      );
    }
  }
}

function closeRoomWithReason(room, reason) {
  room.closedReason = reason;
  const sockets = roomSockets.get(room.code);
  if (sockets) {
    const payload = JSON.stringify({ type: "room_closed", reason });
    for (const ws of sockets.values()) {
      if (ws.readyState === 1) {
        ws.send(payload);
        ws.close(4010, reason);
      }
    }
    sockets.clear();
  }
}

// Cleanup expired rooms periodically
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (now > room.expiresAt) {
      closeRoomWithReason(room, "Room expired due to inactivity.");
      rooms.delete(code);
      roomSockets.delete(code);
      continue;
    }
    if (
      room.status === "lobby" &&
      room.host &&
      !room.host.connected &&
      room.host.disconnectedAt &&
      now - room.host.disconnectedAt > DISCONNECT_GRACE_MS
    ) {
      closeRoomWithReason(room, "Host disconnected and did not return.");
      rooms.delete(code);
      roomSockets.delete(code);
      continue;
    }
    if (
      room.status === "lobby" &&
      room.guest &&
      !room.guest.connected &&
      room.guest.disconnectedAt &&
      now - room.guest.disconnectedAt > DISCONNECT_GRACE_MS
    ) {
      room.guest = null;
      if (room.host) room.host.ready = false;
      broadcastRoom(room);
    }
    if (enforceRankedTimeout(room, now)) {
      broadcastRoom(room);
    }
  }
}, 2000);

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) reject(new Error("Body too large"));
    });
    req.on("end", () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(data));
}

async function handleFeedback(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: "Invalid JSON payload." });
  }

  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return sendJson(res, 400, { error: "Spam check triggered." });
  }
  if (typeof body.openedAt === "number" && Date.now() - body.openedAt < 1000) {
    return sendJson(res, 400, { error: "Submitted too quickly. Please try again." });
  }

  const type = typeof body.type === "string" ? body.type.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const characterName =
    typeof body.characterName === "string" ? body.characterName.trim().slice(0, 80) : "";
  const page = typeof body.page === "string" ? body.page.trim().slice(0, 120) : "/";

  if (!ALLOWED_FEEDBACK_TYPES.has(type)) {
    return sendJson(res, 400, { error: "Select a valid feedback type." });
  }
  if (message.length < 5 || message.length > 1500) {
    return sendJson(res, 400, { error: "Message must be between 5 and 1500 characters." });
  }

  const ip =
    String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
    req.socket.remoteAddress ||
    "unknown";
  const limit = checkFeedbackRateLimit(ip);
  if (!limit.ok) {
    return sendJson(res, 429, {
      error: `Please wait ${limit.retryAfterSec}s before sending another message.`,
    });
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
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.FEEDBACK_FROM_EMAIL || "Animaestro <onboarding@resend.dev>",
          to: [TO_EMAIL],
          subject,
          text: textBody,
        }),
      });
      if (!r.ok) {
        return sendJson(res, 502, { error: `Email delivery failed (${r.status}).` });
      }
      return sendJson(res, 200, { ok: true, provider: "resend" });
    }

    if (process.env.WEB3FORMS_ACCESS_KEY) {
      const r = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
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
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.success) {
        return sendJson(res, 502, { error: data.message || "Form relay failed." });
      }
      return sendJson(res, 200, { ok: true, provider: "web3forms" });
    }

    const origin = req.headers.origin || "https://animaestro-fun.vercel.app";
    const r = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(TO_EMAIL)}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Origin: origin,
        Referer: `${origin}/`,
      },
      body: JSON.stringify({
        _subject: subject,
        _template: "table",
        type,
        characterName: characterName || "(none)",
        page,
        message,
      }),
    });
    const data = await r.json().catch(() => ({}));
    const ok = data.success === true || data.success === "true";
    if (!r.ok || !ok) {
      return sendJson(res, 503, {
        error:
          data.message ||
          "Feedback email service requires one-time activation or server key configuration.",
      });
    }
    return sendJson(res, 200, { ok: true, provider: "formsubmit" });
  } catch (err) {
    return sendJson(res, 502, {
      error: `Unable to reach email service: ${err?.message || "unknown error"}`,
    });
  }
}

const DIST_DIR = path.resolve("dist");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
};

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    return res.end();
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/health" || url.pathname === "/api/health") {
    return sendJson(res, 200, { ok: true, service: "animaestro-server", activeRooms: rooms.size });
  }

  if (url.pathname === "/api/feedback" && req.method === "POST") {
    return handleFeedback(req, res);
  }

  if (url.pathname === "/api/rooms" && req.method === "POST") {
    let body = {};
    try {
      body = await readJsonBody(req);
    } catch {
      // use default empty pool when body cannot be parsed
    }
    let code = generateRoomCode(5);
    while (rooms.has(code)) code = generateRoomCode(5);
    const now = Date.now();
    const room = {
      code,
      initialized: true,
      createdAt: now,
      expiresAt: now + ROOM_TTL_MS,
      mode: body.mode === "ranked" ? "ranked" : "standard",
      status: "lobby",
      round: 0,
      gameNumber: 1,
      selectedAnimeIds: Array.isArray(body.selectedAnimeIds) ? body.selectedAnimeIds : [],
      rankedDeckIds: [],
      sharedCharacterId: null,
      roundDeadlineAt: null,
      rankedResult: null,
      host: null,
      guest: null,
      winnerUid: null,
      forfeitedByUid: null,
      endReason: null,
      closedReason: null,
    };
    rooms.set(code, room);
    roomSockets.set(code, new Map());
    return sendJson(res, 200, { code, expiresAt: room.expiresAt });
  }

  const roomInfoMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{4,8})$/i);
  if (roomInfoMatch && req.method === "GET") {
    const code = roomInfoMatch[1].toUpperCase();
    const uid = url.searchParams.get("uid") || "";
    const room = rooms.get(code);
    if (!room || !room.initialized) {
      return sendJson(res, 404, {
        code: "ROOM_NOT_FOUND",
        error: "Room code not found. Double-check the code and try again.",
      });
    }
    if (Date.now() > room.expiresAt || room.closedReason) {
      return sendJson(res, 410, {
        code: "ROOM_EXPIRED",
        error: room.closedReason || "This room has expired or been closed.",
      });
    }
    const isExistingSeat =
      (uid && room.host?.uid === uid) || (uid && room.guest?.uid === uid);
    if (room.host && room.guest && !isExistingSeat) {
      return sendJson(res, 409, {
        code: "ROOM_FULL",
        error: "This room is already full (2/2 players).",
      });
    }
    return sendJson(res, 200, {
      ok: true,
      code: room.code,
      mode: room.mode || "standard",
      status: room.status,
      hasHost: Boolean(room.host),
      hasGuest: Boolean(room.guest),
    });
  }

  // Optional static serving from dist/ if SERVE_STATIC=1
  if (process.env.SERVE_STATIC === "1" && fs.existsSync(DIST_DIR)) {
    const rel = url.pathname === "/" ? "/index.html" : url.pathname;
    let filePath = path.join(DIST_DIR, rel);
    if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, "index.html");
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    return fs.createReadStream(filePath).pipe(res);
  }

  return sendJson(res, 404, { error: "Not found" });
});

const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (url.pathname === "/ws/matchmake") {
    wss.handleUpgrade(req, socket, head, (ws) => handleMatchmake(ws, url));
    return;
  }
  const match = url.pathname.match(/^\/ws\/room\/([A-Z0-9]{4,8})$/i);
  if (match) {
    const code = match[1].toUpperCase();
    wss.handleUpgrade(req, socket, head, (ws) => handleRoomSocket(ws, url, code));
    return;
  }
  socket.destroy();
});

function handleMatchmake(ws, url) {
  const uid = url.searchParams.get("uid") || crypto.randomUUID();
  if (waitingQueue && waitingQueue.uid !== uid && waitingQueue.ws.readyState === 1) {
    const first = waitingQueue;
    waitingQueue = null;
    let code = generateRoomCode(5);
    while (rooms.has(code)) code = generateRoomCode(5);
    const now = Date.now();
    rooms.set(code, {
      code,
      initialized: true,
      createdAt: now,
      expiresAt: now + ROOM_TTL_MS,
      mode: "standard",
      status: "lobby",
      round: 0,
      gameNumber: 1,
      selectedAnimeIds: [],
      rankedDeckIds: [],
      sharedCharacterId: null,
      roundDeadlineAt: null,
      rankedResult: null,
      host: null,
      guest: null,
      winnerUid: null,
      forfeitedByUid: null,
      endReason: null,
      closedReason: null,
    });
    roomSockets.set(code, new Map());
    const msg = JSON.stringify({ type: "matched", code });
    first.ws.send(msg);
    ws.send(msg);
  } else {
    waitingQueue = { uid, ws };
    ws.send(JSON.stringify({ type: "waiting" }));
    ws.on("close", () => {
      if (waitingQueue?.uid === uid) waitingQueue = null;
    });
  }
}

function handleRoomSocket(ws, url, code) {
  const uid = url.searchParams.get("uid") || crypto.randomUUID();
  const name = (url.searchParams.get("name") || "Challenger").trim().slice(0, 24) || "Challenger";
  const room = rooms.get(code);

  if (!room || !room.initialized) {
    ws.send(
      JSON.stringify({
        type: "error",
        code: "ROOM_NOT_FOUND",
        message: "Room code not found. Double-check the code and try again.",
      })
    );
    ws.close(4004, "Room not found");
    return;
  }

  if (Date.now() > room.expiresAt || room.closedReason) {
    ws.send(
      JSON.stringify({
        type: "error",
        code: "ROOM_EXPIRED",
        message: room.closedReason || "This room has expired or been closed.",
      })
    );
    ws.close(4010, "Room expired");
    return;
  }

  if (!room.host || room.host.uid === uid) {
    if (!room.host) room.host = createPlayer(uid, name);
    else {
      room.host.name = name;
      room.host.connected = true;
      room.host.disconnectedAt = null;
    }
  } else if (!room.guest || room.guest.uid === uid) {
    if (!room.guest) room.guest = createPlayer(uid, name);
    else {
      room.guest.name = name;
      room.guest.connected = true;
      room.guest.disconnectedAt = null;
    }
  } else {
    ws.send(
      JSON.stringify({
        type: "error",
        code: "ROOM_FULL",
        message: "This room is already full (2/2 players).",
      })
    );
    ws.close(4009, "Room is full");
    return;
  }

  room.expiresAt = Date.now() + ROOM_TTL_MS;
  let sockets = roomSockets.get(code);
  if (!sockets) {
    sockets = new Map();
    roomSockets.set(code, sockets);
  }
  const prevWs = sockets.get(uid);
  if (prevWs && prevWs !== ws && prevWs.readyState === 1) {
    prevWs.close(4000, "Replaced by new connection");
  }
  sockets.set(uid, ws);

  let explicitlyLeft = false;

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    room.expiresAt = Date.now() + ROOM_TTL_MS;

    const isHost = room.host?.uid === uid;
    const me = isHost ? room.host : room.guest?.uid === uid ? room.guest : null;
    if (!me) return;

    switch (msg.type) {
      case "leave": {
        explicitlyLeft = true;
        sockets.delete(uid);
        if (isHost) {
          if (room.status === "lobby" || room.status === "complete") {
            closeRoomWithReason(room, "Host left the room.");
            rooms.delete(code);
            roomSockets.delete(code);
          } else {
            room.status = "complete";
            room.endReason = "forfeit";
            room.forfeitedByUid = uid;
            room.winnerUid = room.guest?.uid ?? null;
            me.connected = false;
            broadcastRoom(room);
          }
        } else {
          if (room.status === "lobby") {
            room.guest = null;
            if (room.host) room.host.ready = false;
            broadcastRoom(room);
          } else if (room.status !== "complete") {
            room.status = "complete";
            room.endReason = "forfeit";
            room.forfeitedByUid = uid;
            room.winnerUid = room.host?.uid ?? null;
            me.connected = false;
            broadcastRoom(room);
          } else {
            room.guest = null;
            broadcastRoom(room);
          }
        }
        ws.close(1000, "Left room");
        return;
      }
      case "set_mode": {
        if (room.status === "lobby" && isHost) {
          room.mode = msg.mode === "ranked" ? "ranked" : "standard";
          if (room.host) room.host.ready = false;
          if (room.guest) room.guest.ready = false;
        }
        break;
      }
      case "set_pool": {
        if (room.status === "lobby" && isHost && Array.isArray(msg.selectedAnimeIds)) {
          room.selectedAnimeIds = msg.selectedAnimeIds;
          if (room.host) room.host.ready = false;
          if (room.guest) room.guest.ready = false;
        }
        break;
      }
      case "ready": {
        if (room.status !== "lobby") break;
        me.ready = Boolean(msg.ready);
        if (room.host?.ready && room.guest?.ready) {
          if ((room.mode || "standard") === "ranked") {
            startRankedDraft(room, Date.now());
          } else {
            room.status = "power-selection";
          }
        }
        break;
      }
      case "select_power_position": {
        if (room.status !== "power-selection") break;
        const pos = String(msg.position || "");
        if (me.powerPositionChoices.includes(pos)) {
          me.selectedPowerPosition = pos;
        }
        if (room.host?.selectedPowerPosition && room.guest?.selectedPowerPosition) {
          room.status = "drafting";
          room.round = 1;
        }
        break;
      }
      case "sync_draw": {
        if (room.status !== "drafting") break;
        const charId = String(msg.characterId || "");
        if (charId && !me.currentCharacterId) {
          me.currentCharacterId = charId;
        }
        break;
      }
      case "reroll": {
        if (room.status !== "drafting" || me.rerollUsed || me.rollLocked) break;
        const nextId = String(msg.nextCharacterId || "");
        if (!nextId) break;
        if (me.currentCharacterId) {
          me.usedCharacterIds = Array.from(new Set([...me.usedCharacterIds, me.currentCharacterId]));
        }
        me.currentCharacterId = nextId;
        me.rerollUsed = true;
        break;
      }
      case "lock_roll": {
        if (room.status !== "drafting" || !me.currentCharacterId) break;
        me.rollLocked = true;
        break;
      }
      case "submit_pick": {
        if (room.status !== "drafting" || me.submittedRound >= room.round) break;
        if ((room.mode || "standard") === "ranked") {
          const resRanked = submitRankedPick(room, me, String(msg.position || ""), Date.now());
          if (!resRanked.ok) {
            ws.send(JSON.stringify({ type: "error", message: resRanked.error || "Invalid ranked pick" }));
            return;
          }
        } else {
          if (Array.isArray(msg.picks)) me.picks = msg.picks;
          if (me.currentCharacterId) {
            me.usedCharacterIds = Array.from(new Set([...me.usedCharacterIds, me.currentCharacterId]));
          }
          me.currentCharacterId = null;
          me.rollLocked = false;
          me.submittedRound = room.round;
          if (
            room.host &&
            room.guest &&
            room.host.submittedRound >= room.round &&
            room.guest.submittedRound >= room.round
          ) {
            if (room.round >= 9) room.status = "ascension";
            else room.round += 1;
          }
        }
        break;
      }
      case "select_ascension": {
        if (room.status !== "ascension") break;
        const asc = String(msg.ascension || "");
        if (me.ascensionChoices.includes(asc)) me.selectedAscension = asc;
        if (room.host?.selectedAscension && room.guest?.selectedAscension) {
          room.status = "disruption";
        }
        break;
      }
      case "select_disruption": {
        if (room.status !== "disruption") break;
        const dis = String(msg.disruption || "");
        if (me.disruptionChoices.includes(dis)) me.selectedDisruption = dis;
        if (room.host?.selectedDisruption && room.guest?.selectedDisruption) {
          room.status = "complete";
          room.endReason = "normal";
          room.winnerUid = typeof msg.winnerUid === "string" ? msg.winnerUid : null;
        }
        break;
      }
      case "finalize_winner": {
        if (room.status === "complete" && room.endReason === "normal" && !room.winnerUid) {
          room.winnerUid = typeof msg.winnerUid === "string" ? msg.winnerUid : null;
        }
        break;
      }
      case "forfeit": {
        if (room.status === "complete" || !room.host || !room.guest) break;
        room.status = "complete";
        room.endReason = "forfeit";
        room.forfeitedByUid = uid;
        room.winnerUid = room.host.uid === uid ? room.guest.uid : room.host.uid;
        break;
      }
      case "request_rematch": {
        if (room.status !== "complete") break;
        me.rematchRequested = true;
        if (room.host?.rematchRequested && room.guest?.rematchRequested) {
          if ((room.mode || "standard") === "ranked") {
            room.gameNumber += 1;
            startRankedDraft(room, Date.now());
          } else {
            const h = createPlayer(room.host.uid, room.host.name);
            const g = createPlayer(room.guest.uid, room.guest.name);
            h.connected = room.host.connected;
            g.connected = room.guest.connected;
            room.host = h;
            room.guest = g;
            room.status = "power-selection";
            room.round = 0;
            room.gameNumber += 1;
            room.winnerUid = null;
            room.forfeitedByUid = null;
            room.endReason = null;
          }
        }
        break;
      }
      case "return_to_lobby": {
        if (room.status === "complete") {
          resetRoomToLobby(room);
        }
        break;
      }
    }
    broadcastRoom(room);
  });

  ws.on("close", () => {
    if (sockets.get(uid) === ws) {
      sockets.delete(uid);
    }
    if (explicitlyLeft || !rooms.has(code)) return;
    const target =
      room.host?.uid === uid ? room.host : room.guest?.uid === uid ? room.guest : null;
    if (target) {
      target.connected = false;
      target.disconnectedAt = Date.now();
      broadcastRoom(room);
    }
  });

  broadcastRoom(room);
}

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Animaestro server listening on http://localhost:${PORT}`);
});
