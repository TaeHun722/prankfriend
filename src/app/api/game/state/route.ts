import { getServerPocketBase } from "@/lib/pocketbase";
import { handler, ok } from "@/lib/api-response";
import { requirePlayer } from "@/lib/auth";
import { getPhaseDurations } from "@/lib/game-config";
import { recordIdSchema } from "@/lib/validation";
import { buildGameState, getSessionWithRoom } from "@/features/game-server/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handler(async (req) => {
  const sessionId = recordIdSchema.parse(req.nextUrl.searchParams.get("sessionId") ?? "");
  const pb = await getServerPocketBase();
  const { session, room } = await getSessionWithRoom(pb, sessionId);
  const me = await requirePlayer(pb, req, room);
  return ok(await buildGameState(pb, session, room, me, getPhaseDurations(), Date.now()));
});
