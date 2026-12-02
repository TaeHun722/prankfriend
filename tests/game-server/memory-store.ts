import { emptyProgress } from "@/features/game-engine/constants";
import type { ActionRecord, PlayerRecord, ResolutionRecord, SessionRecord } from "@/features/game-server/records";
import type { ResolutionStore } from "@/features/game-server/resolution-service";
import type { ActionType, MissionId } from "@/features/game-engine/types";

class Conflict extends Error {}
const tick = () => new Promise((r) => setTimeout(r, Math.random() * 3));
const clone = <T>(v: T): T => structuredClone(v);

/** In-memory DB with the (session_id, round) unique index, async yields and crash injection. */
export class MemoryStore implements ResolutionStore {
  sessions = new Map<string, SessionRecord>();
  players = new Map<string, PlayerRecord>();
  actions: ActionRecord[] = [];
  resolutions: ResolutionRecord[] = [];
  roomStatus = "PLAYING";
  playerWrites = 0;
  /** throw on the Nth updatePlayer call (1-based), simulating a crash mid-settlement */
  crashOnPlayerWrite: number | null = null;

  static game(acts: Record<string, ActionType | [ActionType, string] | null>, missions: Record<string, MissionId> = {}) {
    const s = new MemoryStore();
    s.sessions.set("s1", {
      id: "s1",
      room_id: "r1",
      round: 1,
      phase: "ACTION",
      phase_ends_at: "2026-01-01 00:00:00.000Z",
      city_integrity: 100,
      public_logs: [],
      public_action_counts: null,
      outcome: "ONGOING",
    });
    let seat = 1;
    for (const [id, a] of Object.entries(acts)) {
      s.players.set(id, {
        id,
        room_id: "r1",
        nickname: id,
        nickname_key: id,
        seat_number: seat++,
        token_hash: "",
        is_ready: true,
        is_host: false,
        mission_id: missions[id] ?? "CITIZEN",
        score: 0,
        mission_score: 0,
        mission_progress: emptyProgress(),
        last_sabotage_round: 0,
      });
      if (a) s.submit(id, a);
    }
    return s;
  }

  submit(playerId: string, a: ActionType | [ActionType, string]) {
    const round = this.sessions.get("s1")!.round;
    this.actions.push({
      id: `a${this.actions.length}`,
      session_id: "s1",
      round,
      player_id: playerId,
      action_type: Array.isArray(a) ? a[0] : a,
      target_player_id: Array.isArray(a) ? a[1] : "",
      submitted_at: "",
    });
  }

  async getSession(id: string) {
    await tick();
    return clone(this.sessions.get(id)!);
  }
  async listPlayers(roomId: string) {
    await tick();
    return clone([...this.players.values()].filter((p) => p.room_id === roomId));
  }
  async listActions(sessionId: string, round: number) {
    await tick();
    return clone(this.actions.filter((a) => a.session_id === sessionId && a.round === round));
  }
  async findResolution(sessionId: string, round: number) {
    await tick();
    const r = this.resolutions.find((x) => x.session_id === sessionId && x.round === round);
    return r ? clone(r) : null;
  }
  async createResolution(data: Pick<ResolutionRecord, "session_id" | "round" | "status" | "input_snapshot">) {
    await tick();
    if (this.resolutions.some((x) => x.session_id === data.session_id && x.round === data.round)) throw new Conflict();
    const rec: ResolutionRecord = { id: `res${this.resolutions.length}`, result_snapshot: null, completed_at: "", ...clone(data) };
    this.resolutions.push(rec);
    return clone(rec);
  }
  isConflict(e: unknown) {
    return e instanceof Conflict;
  }
  async updateResolution(id: string, patch: Partial<ResolutionRecord>) {
    await tick();
    Object.assign(this.resolutions.find((r) => r.id === id)!, clone(patch));
  }
  async updatePlayer(id: string, patch: Partial<PlayerRecord>) {
    await tick();
    this.playerWrites++;
    if (this.crashOnPlayerWrite !== null && this.playerWrites === this.crashOnPlayerWrite) throw new Error("simulated crash");
    Object.assign(this.players.get(id)!, clone(patch));
  }
  async updateSession(id: string, patch: Partial<SessionRecord>) {
    await tick();
    Object.assign(this.sessions.get(id)!, clone(patch));
  }
  async updateRoom(_id: string, patch: { status: "FINISHED" }) {
    await tick();
    this.roomStatus = patch.status;
  }

  /** everything except write counters, for state comparison */
  snapshot() {
    return JSON.stringify({
      session: this.sessions.get("s1"),
      players: [...this.players.values()],
      res: this.resolutions.map((r) => ({ ...r, id: undefined })),
      room: this.roomStatus,
    });
  }
}
