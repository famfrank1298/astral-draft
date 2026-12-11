import {
  createPlayer,
  getSql,
  parseBody,
  refreshPresence,
  ROOM_TTL_MS,
  setCors,
  type RoomState,
  type VercelRequestLike,
  type VercelResponseLike,
} from "../_roomLogic.js";
import {
  enforceRankedTimeout,
  resetRoomToLobby,
  sanitizeRoomForViewer,
  startRankedDraft,
  submitRankedPick,
} from "../../shared/rankedCore.mjs";

function getCodeParam(req: VercelRequestLike): string {
  const raw = req.query?.code;
  const val = Array.isArray(raw) ? raw[0] : raw;
  return (val || "").trim().toUpperCase();
}

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
) {
  setCors(res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  const code = getCodeParam(req);
  if (!/^[A-Z0-9]{4,8}$/.test(code)) {
    res.status(404).json({
      code: "ROOM_NOT_FOUND",
      error: "Room code not found. Double-check the code and try again.",
    });
    return;
  }

  try {
    const sql = getSql();

    if (req.method === "GET") {
      const uidRaw = req.query?.uid;
      const uid = (Array.isArray(uidRaw) ? uidRaw[0] : uidRaw || "").trim();
      const viewRaw = req.query?.view;
      const view = (Array.isArray(viewRaw) ? viewRaw[0] : viewRaw || "").trim();

      const rows = (await sql`
        SELECT state FROM animaestro_rooms WHERE code = ${code}
      `) as Array<{ state: RoomState }>;

      if (rows.length === 0 || !rows[0].state?.initialized) {
        res.status(404).json({
          code: "ROOM_NOT_FOUND",
          error: "Room code not found. Double-check the code and try again.",
        });
        return;
      }

      const room = rows[0].state;
      const now = Date.now();
      const presenceChanged = refreshPresence(room, now);
      const timeoutChanged = enforceRankedTimeout(room, now);

      if (now > room.expiresAt || room.closedReason) {
        if (presenceChanged || timeoutChanged) {
          await sql`
            UPDATE animaestro_rooms
            SET state = ${JSON.stringify(room)}::jsonb, updated_at = NOW()
            WHERE code = ${code}
          `;
        }
        res.status(410).json({
          code: "ROOM_EXPIRED",
          error: room.closedReason || "This room has expired or been closed.",
        });
        return;
      }

      const isHost = Boolean(uid && room.host?.uid === uid);
      const isGuest = Boolean(uid && room.guest?.uid === uid);
      if (room.host && room.guest && !isHost && !isGuest) {
        res.status(409).json({
          code: "ROOM_FULL",
          error: "This room is already full (2/2 players).",
        });
        return;
      }

      let updated = presenceChanged || timeoutChanged;
      const me = isHost ? room.host : isGuest ? room.guest : null;
      if (me && view === "state") {
        if (!me.connected || now - (me.lastSeenAt || 0) > 2500) {
          me.connected = true;
          me.disconnectedAt = null;
          me.lastSeenAt = now;
          updated = true;
        }
      }

      if (updated) {
        room.version = (room.version || 1) + 1;
        await sql`
          UPDATE animaestro_rooms
          SET state = ${JSON.stringify(room)}::jsonb, updated_at = NOW()
          WHERE code = ${code}
        `;
      }

      if (view === "state") {
        res.status(200).json({ ok: true, room: sanitizeRoomForViewer(room, uid) });
      } else {
        res.status(200).json({
          ok: true,
          code: room.code,
          mode: room.mode || "standard",
          status: room.status,
          hasHost: Boolean(room.host),
          hasGuest: Boolean(room.guest),
        });
      }
      return;
    }

    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed." });
      return;
    }

    const body = parseBody(req);
    const uid = typeof body.uid === "string" ? body.uid.trim() : "";
    const name =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim().slice(0, 24)
        : "Challenger";
    const type = typeof body.type === "string" ? body.type.trim() : "";

    if (!uid) {
      res.status(400).json({ error: "Player uid is required." });
      return;
    }

    // Optimistic concurrency loop
    for (let attempt = 0; attempt < 4; attempt++) {
      const rows = (await sql`
        SELECT state FROM animaestro_rooms WHERE code = ${code}
      `) as Array<{ state: RoomState }>;

      if (rows.length === 0 || !rows[0].state?.initialized) {
        res.status(404).json({
          code: "ROOM_NOT_FOUND",
          error: "Room code not found. Double-check the code and try again.",
        });
        return;
      }

      const room = rows[0].state;
      const expectedVersion = room.version || 1;
      const now = Date.now();
      refreshPresence(room, now);
      enforceRankedTimeout(room, now);

      if (now > room.expiresAt || room.closedReason) {
        res.status(410).json({
          code: "ROOM_EXPIRED",
          error: room.closedReason || "This room has expired or been closed.",
        });
        return;
      }

      if (type === "join") {
        if (!room.host || room.host.uid === uid) {
          if (!room.host) room.host = createPlayer(uid, name, now);
          else {
            room.host.name = name;
            room.host.connected = true;
            room.host.disconnectedAt = null;
            room.host.lastSeenAt = now;
          }
        } else if (!room.guest || room.guest.uid === uid) {
          if (!room.guest) room.guest = createPlayer(uid, name, now);
          else {
            room.guest.name = name;
            room.guest.connected = true;
            room.guest.disconnectedAt = null;
            room.guest.lastSeenAt = now;
          }
        } else {
          res.status(409).json({
            code: "ROOM_FULL",
            error: "This room is already full (2/2 players).",
          });
          return;
        }
      } else {
        const isHost = room.host?.uid === uid;
        const me = isHost ? room.host : room.guest?.uid === uid ? room.guest : null;
        if (!me) {
          res.status(403).json({ error: "You are not a participant in this room." });
          return;
        }
        me.connected = true;
        me.disconnectedAt = null;
        me.lastSeenAt = now;

        switch (type) {
          case "leave": {
            if (isHost) {
              if (room.status === "lobby" || room.status === "complete") {
                room.closedReason = "Host left the room.";
              } else {
                room.status = "complete";
                room.endReason = "forfeit";
                room.forfeitedByUid = uid;
                room.winnerUid = room.guest?.uid ?? null;
                me.connected = false;
              }
            } else {
              if (room.status === "lobby") {
                room.guest = null;
                if (room.host) room.host.ready = false;
              } else if (room.status !== "complete") {
                room.status = "complete";
                room.endReason = "forfeit";
                room.forfeitedByUid = uid;
                room.winnerUid = room.host?.uid ?? null;
                me.connected = false;
              } else {
                room.guest = null;
              }
            }
            break;
          }
          case "set_mode": {
            if (room.status === "lobby" && isHost) {
              room.mode = body.mode === "ranked" ? "ranked" : "standard";
              if (room.host) room.host.ready = false;
              if (room.guest) room.guest.ready = false;
            }
            break;
          }
          case "set_pool": {
            if (room.status === "lobby" && isHost && Array.isArray(body.selectedAnimeIds)) {
              room.selectedAnimeIds = body.selectedAnimeIds.filter(
                (x): x is string => typeof x === "string"
              );
              if (room.host) room.host.ready = false;
              if (room.guest) room.guest.ready = false;
            }
            break;
          }
          case "ready": {
            if (room.status === "lobby") {
              me.ready = Boolean(body.ready);
              if (room.host?.ready && room.guest?.ready) {
                if ((room.mode || "standard") === "ranked") {
                  startRankedDraft(room, now);
                } else {
                  room.status = "power-selection";
                }
              }
            }
            break;
          }
          case "select_power_position": {
            if (room.status === "power-selection") {
              const pos = String(body.position || "");
              if (me.powerPositionChoices.includes(pos)) {
                me.selectedPowerPosition = pos;
              }
              if (room.host?.selectedPowerPosition && room.guest?.selectedPowerPosition) {
                room.status = "drafting";
                room.round = 1;
              }
            }
            break;
          }
          case "sync_draw": {
            if (room.status === "drafting") {
              const charId = String(body.characterId || "");
              if (charId && !me.currentCharacterId) {
                me.currentCharacterId = charId;
              }
            }
            break;
          }
          case "reroll": {
            if (room.status === "drafting" && !me.rerollUsed && !me.rollLocked) {
              const nextId = String(body.nextCharacterId || "");
              if (nextId) {
                if (me.currentCharacterId) {
                  me.usedCharacterIds = Array.from(
                    new Set([...me.usedCharacterIds, me.currentCharacterId])
                  );
                }
                me.currentCharacterId = nextId;
                me.rerollUsed = true;
              }
            }
            break;
          }
          case "lock_roll": {
            if (room.status === "drafting" && me.currentCharacterId) {
              me.rollLocked = true;
            }
            break;
          }
          case "submit_pick": {
            if (room.status === "drafting" && me.submittedRound < room.round) {
              if ((room.mode || "standard") === "ranked") {
                const pos = String(body.position || "");
                const rankedRes = submitRankedPick(room, me, pos, now);
                if (!rankedRes.ok) {
                  res.status(400).json({ error: rankedRes.error || "Invalid ranked pick." });
                  return;
                }
              } else {
                if (Array.isArray(body.picks)) me.picks = body.picks;
                if (me.currentCharacterId) {
                  me.usedCharacterIds = Array.from(
                    new Set([...me.usedCharacterIds, me.currentCharacterId])
                  );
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
            }
            break;
          }
          case "select_ascension": {
            if (room.status === "ascension") {
              const asc = String(body.ascension || "");
              if (me.ascensionChoices.includes(asc)) me.selectedAscension = asc;
              if (room.host?.selectedAscension && room.guest?.selectedAscension) {
                room.status = "disruption";
              }
            }
            break;
          }
          case "select_disruption": {
            if (room.status === "disruption") {
              const dis = String(body.disruption || "");
              if (me.disruptionChoices.includes(dis)) me.selectedDisruption = dis;
              if (room.host?.selectedDisruption && room.guest?.selectedDisruption) {
                room.status = "complete";
                room.endReason = "normal";
                room.winnerUid =
                  typeof body.winnerUid === "string" ? body.winnerUid : null;
              }
            }
            break;
          }
          case "finalize_winner": {
            if (
              room.status === "complete" &&
              room.endReason === "normal" &&
              !room.winnerUid
            ) {
              room.winnerUid =
                typeof body.winnerUid === "string" ? body.winnerUid : null;
            }
            break;
          }
          case "forfeit": {
            if (room.status !== "complete" && room.host && room.guest) {
              room.status = "complete";
              room.endReason = "forfeit";
              room.forfeitedByUid = uid;
              room.winnerUid =
                room.host.uid === uid ? room.guest.uid : room.host.uid;
            }
            break;
          }
          case "request_rematch": {
            if (room.status === "complete") {
              me.rematchRequested = true;
              if (room.host?.rematchRequested && room.guest?.rematchRequested) {
                if ((room.mode || "standard") === "ranked") {
                  room.gameNumber += 1;
                  startRankedDraft(room, now);
                } else {
                  const h = createPlayer(room.host.uid, room.host.name, now);
                  const g = createPlayer(room.guest.uid, room.guest.name, now);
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
      }

      room.expiresAt = now + ROOM_TTL_MS;
      room.version = expectedVersion + 1;

      const updatedRows = (await sql`
        UPDATE animaestro_rooms
        SET state = ${JSON.stringify(room)}::jsonb,
            expires_at = to_timestamp(${room.expiresAt / 1000}),
            updated_at = NOW()
        WHERE code = ${code}
          AND COALESCE((state->>'version')::int, 1) = ${expectedVersion}
        RETURNING code
      `) as Array<{ code: string }>;

      if (updatedRows.length > 0) {
        if (room.closedReason) {
          res.status(200).json({ room_closed: true, reason: room.closedReason });
        } else {
          res.status(200).json({ ok: true, room: sanitizeRoomForViewer(room, uid) });
        }
        return;
      }
    }

    res.status(409).json({ error: "Concurrent room update; please retry." });
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error ? `Room error: ${err.message}` : "Room server error.",
    });
  }
}
