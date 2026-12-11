import {
  createPlayer,
  ensureTables,
  generateRoomCode,
  getSql,
  parseBody,
  ROOM_TTL_MS,
  setCors,
  type RoomState,
  type VercelRequestLike,
  type VercelResponseLike,
} from "./_roomLogic.js";

export default async function handler(
  req: VercelRequestLike,
  res: VercelResponseLike
) {
  setCors(res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed." });
    return;
  }

  try {
    const sql = getSql();
    await ensureTables(sql);
    await sql`DELETE FROM animaestro_rooms WHERE expires_at < NOW()`;

    const body = parseBody(req);
    const mode = body.mode === "ranked" ? "ranked" : "standard";
    const selectedAnimeIds = Array.isArray(body.selectedAnimeIds)
      ? body.selectedAnimeIds.filter((x): x is string => typeof x === "string")
      : [];
    const uid = typeof body.uid === "string" && body.uid.trim() ? body.uid.trim() : null;
    const name =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim().slice(0, 24)
        : "Host";

    let code = generateRoomCode(5);
    for (let attempt = 0; attempt < 6; attempt++) {
      const existing = (await sql`
        SELECT code FROM animaestro_rooms WHERE code = ${code}
      `) as Array<{ code: string }>;
      if (existing.length === 0) break;
      code = generateRoomCode(5);
    }

    const now = Date.now();
    const expiresAt = now + ROOM_TTL_MS;
    const room: RoomState = {
      code,
      version: 1,
      initialized: true,
      createdAt: now,
      expiresAt,
      mode,
      status: "lobby",
      round: 0,
      gameNumber: 1,
      selectedAnimeIds,
      rankedDeckIds: [],
      sharedCharacterId: null,
      roundDeadlineAt: null,
      rankedResult: null,
      host: uid ? createPlayer(uid, name, now) : null,
      guest: null,
      winnerUid: null,
      forfeitedByUid: null,
      endReason: null,
      closedReason: null,
    };

    await sql`
      INSERT INTO animaestro_rooms (code, state, expires_at, updated_at)
      VALUES (${code}, ${JSON.stringify(room)}::jsonb, to_timestamp(${expiresAt / 1000}), NOW())
    `;

    res.status(200).json({ code, expiresAt });
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error
          ? `Unable to create room: ${err.message}`
          : "Unable to create room.",
    });
  }
}
