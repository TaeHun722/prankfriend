import { getServerPocketBase } from "@/lib/pocketbase";
import { handler, ok, readJson } from "@/lib/api-response";
import { assertSameOrigin, requirePlayer } from "@/lib/auth";
import { getPhaseDurations } from "@/lib/game-config";
import { actionBodySchema } from "@/lib/validation";
import { submitAction } from "@/features/game-server/action-service";
import { getSessionWithRoom } from "@/features/game-server/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = handler(async (req) => {
  const now = Date.now(); // judge the deadline by arrival time
  assertSameOrigin(req);
  const body = actionBodySchema.parse(await readJson(req));
  const pb = await getServerPocketBase();
  const { session, room } = await getSessionWithRoom(pb, body.sessionId);
  const me = await requirePlayer(pb, req, room);
  await submitAction(pb, session, me, body, getPhaseDurations(), now);
  return ok({ submitted: true }); // never echo the action type
});
