import {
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
    const body = parseBody(req);
    const uid = typeof body.uid === "string" ? body.uid.trim() : "";
    const action = typeof body.action === "string" ? body.action.trim() : "join";

    if (!uid) {
      res.status(400).json({ error: "Player uid is required." });
      return;
    }

    if (action === "cancel") {
      await sql`
        UPDATE animaestro_matchmake_queue
        SET waiting_uid = CASE WHEN waiting_uid = ${uid} THEN NULL ELSE waiting_uid END,
            updated_at = NOW()
        WHERE id = 1
      `;
      res.status(200).json({ ok: true });
      return;
    }

    await sql`
      INSERT INTO animaestro_matchmake_queue (id, waiting_uid, matched_code, matched_for_uid, updated_at)
      VALUES (1, NULL, NULL, NULL, NOW())
      ON CONFLICT (id) DO NOTHING
    `;

    const rows = (await sql`
      SELECT waiting_uid, matched_code, matched_for_uid,
             EXTRACT(EPOCH FROM (NOW() - updated_at)) * 1000 AS age_ms
      FROM animaestro_matchmake_queue
      WHERE id = 1
    `) as Array<{
      waiting_uid: string | null;
      matched_code: string | null;
      matched_for_uid: string | null;
      age_ms: number;
    }>;

    const row = rows[0];
    if (
      row?.matched_for_uid === uid &&
      row.matched_code &&
      Number(row.age_ms) < 25_000
    ) {
      const code = row.matched_code;
      await sql`
        UPDATE animaestro_matchmake_queue
        SET matched_code = NULL, matched_for_uid = NULL, updated_at = NOW()
        WHERE id = 1
      `;
      res.status(200).json({ type: "matched", code });
      return;
    }

    if (
      row?.waiting_uid &&
      row.waiting_uid !== uid &&
      Number(row.age_ms) < 25_000
    ) {
      const code = generateRoomCode(5);
      const now = Date.now();
      const expiresAt = now + ROOM_TTL_MS;
      const room: RoomState = {
        code,
        version: 1,
        initialized: true,
        createdAt: now,
        expiresAt,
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
      };
      await sql`
        INSERT INTO animaestro_rooms (code, state, expires_at, updated_at)
        VALUES (${code}, ${JSON.stringify(room)}::jsonb, to_timestamp(${expiresAt / 1000}), NOW())
      `;
      await sql`
        UPDATE animaestro_matchmake_queue
        SET waiting_uid = NULL,
            matched_code = ${code},
            matched_for_uid = ${row.waiting_uid},
            updated_at = NOW()
        WHERE id = 1
      `;
      res.status(200).json({ type: "matched", code });
      return;
    }

    await sql`
      UPDATE animaestro_matchmake_queue
      SET waiting_uid = ${uid}, updated_at = NOW()
      WHERE id = 1
    `;
    res.status(200).json({ type: "waiting" });
  } catch (err) {
    res.status(500).json({
      error:
        err instanceof Error ? `Matchmaking error: ${err.message}` : "Matchmaking error.",
    });
  }
}
