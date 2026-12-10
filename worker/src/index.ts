import { DurableObject } from "cloudflare:workers";

export interface Env {
  DRAFT_ROOM: DurableObjectNamespace<DraftRoom>;
  MATCHMAKER: DurableObjectNamespace<Matchmaker>;
}

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateRoomCode(len = 6): string {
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ ok: true, service: "animaestro-multiplayer" }, { headers: corsHeaders });
    }

    if (url.pathname === "/api/rooms" && request.method === "POST") {
      const code = generateRoomCode();
      const id = env.DRAFT_ROOM.idFromName(code);
      const stub = env.DRAFT_ROOM.get(id);
      const body = await request.json().catch(() => ({}));
      await stub.fetch("https://room/init", {
        method: "POST",
        body: JSON.stringify({ code, ...body }),
      });
      return Response.json({ code }, { headers: corsHeaders });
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
          status: "lobby",
          round: 0,
          gameNumber: 1,
          selectedAnimeIds: [],
          host: null,
          guest: null,
          winnerUid: null,
          forfeitedByUid: null,
          endReason: null,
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

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const room = await this.ensureLoaded();

    if (url.pathname === "/init" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        code?: string;
        selectedAnimeIds?: string[];
      };
      if (body.code) room.code = body.code.toUpperCase();
      if (Array.isArray(body.selectedAnimeIds)) {
        room.selectedAnimeIds = body.selectedAnimeIds;
      }
      await this.ctx.storage.put("room", room);
      return Response.json({ ok: true });
    }

    if (request.headers.get("Upgrade") !== "websocket") {
      return Response.json(room, { headers: corsHeaders });
    }

    const uid = url.searchParams.get("uid") || crypto.randomUUID();
    const name = (url.searchParams.get("name") || "Challenger").slice(0, 24);

    if (!room.host || room.host.uid === uid) {
      if (!room.host) room.host = createPlayer(uid, name);
      else room.host.name = name;
    } else if (!room.guest || room.guest.uid === uid) {
      if (!room.guest) room.guest = createPlayer(uid, name);
      else room.guest.name = name;
    } else {
      return new Response("Room is full", { status: 409 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    this.sockets.set(uid, server);

    server.addEventListener("message", (evt) => {
      void this.handleMessage(uid, String(evt.data));
    });
    server.addEventListener("close", () => {
      this.sockets.delete(uid);
    });

    await this.saveAndBroadcast();
    return new Response(null, { status: 101, webSocket: client });
  }

  private async handleMessage(uid: string, raw: string) {
    const room = await this.ensureLoaded();
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    const me =
      room.host?.uid === uid
        ? room.host
        : room.guest?.uid === uid
        ? room.guest
        : null;
    if (!me) return;

    switch (msg.type) {
      case "set_pool": {
        if (room.status === "lobby" && room.host?.uid === uid && Array.isArray(msg.selectedAnimeIds)) {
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
      const code = generateRoomCode();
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
        // first disconnected; requeue current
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
