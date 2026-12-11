import { DurableObject } from "cloudflare:workers";

export interface Env {
  DRAFT_ROOM: DurableObjectNamespace<DraftRoom>;
  MATCHMAKER: DurableObjectNamespace<Matchmaker>;
  RESEND_API_KEY?: string;
  WEB3FORMS_ACCESS_KEY?: string;
  FEEDBACK_TO_EMAIL?: string;
  FEEDBACK_FROM_EMAIL?: string;
}

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_TTL_MS = 30 * 60 * 1000;
const ALLOWED_FEEDBACK_TYPES = new Set(["Suggestion", "Feedback", "Complaint"]);

function generateRoomCode(len = 5): string {
  let code = "";
  for (let i = 0; i < len; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const feedbackIpHits = new Map<string, number[]>();

async function handleWorkerFeedback(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400, headers: corsHeaders });
  }
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return Response.json({ error: "Spam check triggered." }, { status: 400, headers: corsHeaders });
  }
  if (typeof body.openedAt === "number" && Date.now() - body.openedAt < 1000) {
    return Response.json(
      { error: "Submitted too quickly. Please try again." },
      { status: 400, headers: corsHeaders }
    );
  }

  const type = typeof body.type === "string" ? body.type.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const characterName =
    typeof body.characterName === "string" ? body.characterName.trim().slice(0, 80) : "";
  const page = typeof body.page === "string" ? body.page.trim().slice(0, 120) : "/";

  if (!ALLOWED_FEEDBACK_TYPES.has(type)) {
    return Response.json({ error: "Select a valid feedback type." }, { status: 400, headers: corsHeaders });
  }
  if (message.length < 5 || message.length > 1500) {
    return Response.json(
      { error: "Message must be between 5 and 1500 characters." },
      { status: 400, headers: corsHeaders }
    );
  }

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const recent = (feedbackIpHits.get(ip) ?? []).filter((t) => now - t < 10 * 60 * 1000);
  if (recent.length > 0 && now - recent[recent.length - 1] < 15 * 1000) {
    return Response.json(
      { error: "Please wait a few seconds before sending another message." },
      { status: 429, headers: corsHeaders }
    );
  }
  if (recent.length >= 5) {
    return Response.json(
      { error: "Too many submissions. Please try again later." },
      { status: 429, headers: corsHeaders }
    );
  }
  recent.push(now);
  feedbackIpHits.set(ip, recent);

  const toEmail = env.FEEDBACK_TO_EMAIL || "famfrankai@gmail.com";
  const subject = `[Animaestro ${type}]${characterName ? ` ${characterName}` : ""}`;
  const textBody = [
    `Feedback Type: ${type}`,
    `Character: ${characterName || "(none specified)"}`,
    `Page: ${page}`,
    `Submitted At: ${new Date().toISOString()}`,
    "",
    message,
  ].join("\n");

  if (env.RESEND_API_KEY) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.FEEDBACK_FROM_EMAIL || "Animaestro <onboarding@resend.dev>",
        to: [toEmail],
        subject,
        text: textBody,
      }),
    });
    if (!r.ok) {
      return Response.json(
        { error: `Email delivery failed (${r.status}).` },
        { status: 502, headers: corsHeaders }
      );
    }
    return Response.json({ ok: true, provider: "resend" }, { headers: corsHeaders });
  }

  if (env.WEB3FORMS_ACCESS_KEY) {
    const r = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        access_key: env.WEB3FORMS_ACCESS_KEY,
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
      return Response.json(
        { error: data.message || "Email form relay failed." },
        { status: 502, headers: corsHeaders }
      );
    }
    return Response.json({ ok: true, provider: "web3forms" }, { headers: corsHeaders });
  }

  const origin = request.headers.get("Origin") || "https://animaestro-fun.vercel.app";
  const r = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(toEmail)}`, {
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
  const data = (await r.json().catch(() => ({}))) as {
    success?: boolean | string;
    message?: string;
  };
  const ok = data.success === true || data.success === "true";
  if (!r.ok || !ok) {
    return Response.json(
      {
        error:
          data.message ||
          "Feedback email service requires one-time activation or server key configuration.",
      },
      { status: 503, headers: corsHeaders }
    );
  }
  return Response.json({ ok: true, provider: "formsubmit" }, { headers: corsHeaders });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (url.pathname === "/health" || url.pathname === "/api/health") {
      return Response.json({ ok: true, service: "animaestro-multiplayer" }, { headers: corsHeaders });
    }

    if (url.pathname === "/api/feedback" && request.method === "POST") {
      return handleWorkerFeedback(request, env);
    }

    if (url.pathname === "/api/rooms" && request.method === "POST") {
      const code = generateRoomCode(5);
      const id = env.DRAFT_ROOM.idFromName(code);
      const stub = env.DRAFT_ROOM.get(id);
      const body = await request.json().catch(() => ({}));
      const initRes = await stub.fetch("https://room/init", {
        method: "POST",
        body: JSON.stringify({ code, ...body }),
      });
      const initData = (await initRes.json().catch(() => ({}))) as { expiresAt?: number };
      return Response.json({ code, expiresAt: initData.expiresAt }, { headers: corsHeaders });
    }

    const roomCheckMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{4,8})$/i);
    if (roomCheckMatch && request.method === "GET") {
      const code = roomCheckMatch[1].toUpperCase();
      const id = env.DRAFT_ROOM.idFromName(code);
      const uid = url.searchParams.get("uid") || "";
      return env.DRAFT_ROOM.get(id).fetch(`https://room/check?uid=${encodeURIComponent(uid)}`);
    }

    if (url.pathname === "/ws/matchmake") {
      const id = env.MATCHMAKER.idFromName("global");
      return env.MATCHMAKER.get(id).fetch(request);
    }

    const roomMatch = url.pathname.match(/^\/ws\/room\/([A-Z0-9]{4,8})$/i);
    if (roomMatch) {
      const code = roomMatch[1].toUpperCase();
      const id = env.DRAFT_ROOM.idFromName(code);
      return env.DRAFT_ROOM.get(id).fetch(request);
    }

    return new Response("Not found", { status: 404, headers: corsHeaders });
  },
};

interface PlayerSnapshot {
  uid: string;
  name: string;
  ready: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  powerPositionChoices: string[];
  selectedPowerPosition: string | null;
  ascensionChoices: string[];
  selectedAscension: string | null;
  disruptionChoices: string[];
  selectedDisruption: string | null;
  currentCharacterId: string | null;
  rollLocked: boolean;
  rerollUsed: boolean;
  usedCharacterIds: string[];
  picks: unknown[];
  submittedRound: number;
  rematchRequested: boolean;
}

interface RoomState {
  code: string;
  initialized: boolean;
  createdAt: number;
  expiresAt: number;
  status:
    | "lobby"
    | "power-selection"
    | "drafting"
    | "ascension"
    | "disruption"
    | "complete";
  round: number;
  gameNumber: number;
  selectedAnimeIds: string[];
  host: PlayerSnapshot | null;
  guest: PlayerSnapshot | null;
  winnerUid: string | null;
  forfeitedByUid: string | null;
  endReason: "normal" | "forfeit" | null;
  closedReason: string | null;
}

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

function pickThree(list: string[]): string[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 3);
}

function createPlayer(uid: string, name: string): PlayerSnapshot {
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

export class DraftRoom extends DurableObject<Env> {
  private room: RoomState | null = null;
  private sockets = new Map<string, WebSocket>();

  private async ensureLoaded(): Promise<RoomState> {
    if (!this.room) {
      const stored = await this.ctx.storage.get<RoomState>("room");
      if (stored) {
        this.room = stored;
      } else {
        this.room = {
          code: "ROOM",
          initialized: false,
          createdAt: 0,
          expiresAt: 0,
          status: "lobby",
          round: 0,
          gameNumber: 1,
          selectedAnimeIds: [],
          host: null,
          guest: null,
          winnerUid: null,
          forfeitedByUid: null,
          endReason: null,
          closedReason: null,
        };
      }
    }
    return this.room;
  }

  private async saveAndBroadcast() {
    if (!this.room) return;
    await this.ctx.storage.put("room", this.room);
    const payload = JSON.stringify({ type: "state", room: this.room });
    for (const ws of this.sockets.values()) {
      try {
        ws.send(payload);
      } catch {
        // closed socket
      }
    }
  }

  private async closeAllWithReason(reason: string) {
    if (!this.room) return;
    this.room.closedReason = reason;
    await this.ctx.storage.put("room", this.room);
    const payload = JSON.stringify({ type: "room_closed", reason });
    for (const ws of this.sockets.values()) {
      try {
        ws.send(payload);
        ws.close(4010, reason);
      } catch {
        // ignore
      }
    }
    this.sockets.clear();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const room = await this.ensureLoaded();

    if (url.pathname === "/init" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        code?: string;
        selectedAnimeIds?: string[];
      };
      const now = Date.now();
      room.code = (body.code || room.code).toUpperCase();
      room.initialized = true;
      room.createdAt = now;
      room.expiresAt = now + ROOM_TTL_MS;
      room.status = "lobby";
      room.round = 0;
      room.gameNumber = 1;
      room.host = null;
      room.guest = null;
      room.winnerUid = null;
      room.forfeitedByUid = null;
      room.endReason = null;
      room.closedReason = null;
      room.selectedAnimeIds = Array.isArray(body.selectedAnimeIds)
        ? body.selectedAnimeIds
        : [];
      await this.ctx.storage.put("room", room);
      return Response.json({ ok: true, expiresAt: room.expiresAt });
    }

    if (url.pathname === "/check" && request.method === "GET") {
      const uid = url.searchParams.get("uid") || "";
      if (!room.initialized) {
        return Response.json(
          { code: "ROOM_NOT_FOUND", error: "Room code not found. Double-check and try again." },
          { status: 404, headers: corsHeaders }
        );
      }
      if (Date.now() > room.expiresAt || room.closedReason) {
        return Response.json(
          { code: "ROOM_EXPIRED", error: room.closedReason || "This room has expired or been closed." },
          { status: 410, headers: corsHeaders }
        );
      }
      const isExisting = (uid && room.host?.uid === uid) || (uid && room.guest?.uid === uid);
      if (room.host && room.guest && !isExisting) {
        return Response.json(
          { code: "ROOM_FULL", error: "This room is already full (2/2 players)." },
          { status: 409, headers: corsHeaders }
        );
      }
      return Response.json(
        {
          ok: true,
          code: room.code,
          status: room.status,
          hasHost: Boolean(room.host),
          hasGuest: Boolean(room.guest),
        },
        { headers: corsHeaders }
      );
    }

    if (request.headers.get("Upgrade") !== "websocket") {
      return Response.json(room, { headers: corsHeaders });
    }

    const uid = url.searchParams.get("uid") || crypto.randomUUID();
    const name = (url.searchParams.get("name") || "Challenger").trim().slice(0, 24) || "Challenger";

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    if (!room.initialized) {
      server.send(
        JSON.stringify({
          type: "error",
          code: "ROOM_NOT_FOUND",
          message: "Room code not found. Double-check the code and try again.",
        })
      );
      server.close(4004, "Room not found");
      return new Response(null, { status: 101, webSocket: client });
    }

    if (Date.now() > room.expiresAt || room.closedReason) {
      server.send(
        JSON.stringify({
          type: "error",
          code: "ROOM_EXPIRED",
          message: room.closedReason || "This room has expired or been closed.",
        })
      );
      server.close(4010, "Room expired");
      return new Response(null, { status: 101, webSocket: client });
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
      server.send(
        JSON.stringify({
          type: "error",
          code: "ROOM_FULL",
          message: "This room is already full (2/2 players).",
        })
      );
      server.close(4009, "Room is full");
      return new Response(null, { status: 101, webSocket: client });
    }

    room.expiresAt = Date.now() + ROOM_TTL_MS;
    this.sockets.set(uid, server);

    let explicitlyLeft = false;

    server.addEventListener("message", (evt) => {
      void this.handleMessage(uid, String(evt.data), () => {
        explicitlyLeft = true;
      });
    });
    server.addEventListener("close", () => {
      if (this.sockets.get(uid) === server) {
        this.sockets.delete(uid);
      }
      if (!explicitlyLeft && this.room && !this.room.closedReason) {
        const target =
          this.room.host?.uid === uid
            ? this.room.host
            : this.room.guest?.uid === uid
            ? this.room.guest
            : null;
        if (target) {
          target.connected = false;
          target.disconnectedAt = Date.now();
          void this.saveAndBroadcast();
        }
      }
    });

    await this.saveAndBroadcast();
    return new Response(null, { status: 101, webSocket: client });
  }

  private async handleMessage(uid: string, raw: string, markLeft: () => void) {
    const room = await this.ensureLoaded();
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    room.expiresAt = Date.now() + ROOM_TTL_MS;

    const isHost = room.host?.uid === uid;
    const me = isHost ? room.host : room.guest?.uid === uid ? room.guest : null;
    if (!me) return;

    switch (msg.type) {
      case "leave": {
        markLeft();
        const ws = this.sockets.get(uid);
        this.sockets.delete(uid);
        if (isHost) {
          if (room.status === "lobby" || room.status === "complete") {
            await this.closeAllWithReason("Host left the room.");
          } else {
            room.status = "complete";
            room.endReason = "forfeit";
            room.forfeitedByUid = uid;
            room.winnerUid = room.guest?.uid ?? null;
            me.connected = false;
            await this.saveAndBroadcast();
          }
        } else {
          if (room.status === "lobby") {
            room.guest = null;
            if (room.host) room.host.ready = false;
            await this.saveAndBroadcast();
          } else if (room.status !== "complete") {
            room.status = "complete";
            room.endReason = "forfeit";
            room.forfeitedByUid = uid;
            room.winnerUid = room.host?.uid ?? null;
            me.connected = false;
            await this.saveAndBroadcast();
          } else {
            room.guest = null;
            await this.saveAndBroadcast();
          }
        }
        try {
          ws?.close(1000, "Left room");
        } catch {
          // ignore
        }
        return;
      }
      case "set_pool": {
        if (room.status === "lobby" && isHost && Array.isArray(msg.selectedAnimeIds)) {
          room.selectedAnimeIds = msg.selectedAnimeIds as string[];
        }
        break;
      }
      case "ready": {
        if (room.status !== "lobby") break;
        me.ready = Boolean(msg.ready);
        if (room.host?.ready && room.guest?.ready) {
          room.status = "power-selection";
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
        if (Array.isArray(msg.picks)) {
          me.picks = msg.picks;
        }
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
          if (room.round >= 9) {
            room.status = "ascension";
          } else {
            room.round += 1;
          }
        }
        break;
      }
      case "select_ascension": {
        if (room.status !== "ascension") break;
        const asc = String(msg.ascension || "");
        if (me.ascensionChoices.includes(asc)) {
          me.selectedAscension = asc;
        }
        if (room.host?.selectedAscension && room.guest?.selectedAscension) {
          room.status = "disruption";
        }
        break;
      }
      case "select_disruption": {
        if (room.status !== "disruption") break;
        const dis = String(msg.disruption || "");
        if (me.disruptionChoices.includes(dis)) {
          me.selectedDisruption = dis;
        }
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
        break;
      }
    }

    await this.saveAndBroadcast();
  }
}

export class Matchmaker extends DurableObject<Env> {
  private waiting: { uid: string; ws: WebSocket } | null = null;

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    const url = new URL(request.url);
    const uid = url.searchParams.get("uid") || crypto.randomUUID();

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    if (this.waiting && this.waiting.uid !== uid) {
      const code = generateRoomCode(5);
      const first = this.waiting;
      this.waiting = null;
      const roomId = this.env.DRAFT_ROOM.idFromName(code);
      await this.env.DRAFT_ROOM.get(roomId).fetch("https://room/init", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      const msg = JSON.stringify({ type: "matched", code });
      try {
        first.ws.send(msg);
      } catch {
        this.waiting = { uid, ws: server };
        server.send(JSON.stringify({ type: "waiting" }));
        return new Response(null, { status: 101, webSocket: client });
      }
      server.send(msg);
    } else {
      this.waiting = { uid, ws: server };
      server.send(JSON.stringify({ type: "waiting" }));
      server.addEventListener("close", () => {
        if (this.waiting?.uid === uid) this.waiting = null;
      });
    }

    return new Response(null, { status: 101, webSocket: client });
  }
}
