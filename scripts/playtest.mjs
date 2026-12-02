// End-to-end multiplayer playtest against a running Next.js server + PocketBase.
// Each simulated player has its own cookie jar, like a separate phone.
// Usage: BASE_URL=http://localhost:3000 node scripts/playtest.mjs
// Use short VEIL_*_SECONDS on the server so this finishes quickly.
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (cond, msg) => {
  console.log(`${cond ? "  ✔" : "  ✘"} ${msg}`);
  if (!cond) failures++;
};

class Client {
  constructor(name) {
    this.name = name;
    this.cookies = new Map();
  }
  async call(path, body, headers = {}) {
    const res = await fetch(BASE + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json", Origin: BASE }),
        Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      this.cookies.set(kv.slice(0, i), kv.slice(i + 1));
      this.lastSetCookie = c;
    }
    return { status: res.status, body: await res.json().catch(() => null) };
  }
}

async function main() {
  console.log("lobby");
  const host = new Client("태훈");
  const c = await host.call("/api/game/create", { nickname: "태훈" });
  check(c.status === 200 && /^\d{4}$/.test(c.body.roomCode), `create room ${c.body?.roomCode}`);
  check(!JSON.stringify(c.body).match(/[0-9a-f]{64}/), "create response has no token");
  check(/HttpOnly/i.test(host.lastSetCookie) && /SameSite=lax/i.test(host.lastSetCookie), "guest cookie is HttpOnly + SameSite=Lax");
  const code = c.body.roomCode;

  const noOrigin = await new Client("x").call("/api/game/create", { nickname: "x" }, { Origin: "https://evil.example" });
  check(noOrigin.status === 403, "foreign Origin rejected");

  const players = [host, ...["P2", "P3", "P4", "P5", "P6"].map((n) => new Client(n))];
  const joins = await Promise.all(players.slice(1).map((p) => p.call("/api/game/join", { roomCode: code, nickname: p.name })));
  check(joins.every((j) => j.status === 200), "5 concurrent joins succeed");
  const dup = await new Client("dup").call("/api/game/join", { roomCode: code, nickname: "p2" });
  check(dup.status === 409, "duplicate nickname (case-insensitive) rejected");

  const lobby = await players[1].call(`/api/game/lobby?roomCode=${code}`);
  check(lobby.body.players.length === 6, "lobby shows 6 players");
  check(new Set(lobby.body.players.map((p) => p.seatNumber)).size === 6, "unique seat numbers");
  check(!/mission|score|token/.test(JSON.stringify(lobby.body)), "lobby leaks no mission/score/token");

  const early = await host.call("/api/game/start", { roomCode: code });
  check(early.status === 409, "start blocked until all ready");
  const notHost = await players[1].call("/api/game/start", { roomCode: code });
  check(notHost.status === 403, "non-host cannot start");
  await Promise.all(players.slice(1).map((p) => p.call("/api/game/ready", { roomCode: code, ready: true })));
  const starts = await Promise.all([1, 2, 3].map(() => host.call("/api/game/start", { roomCode: code })));
  const ids = new Set(starts.map((s) => s.body?.sessionId));
  check(starts.every((s) => s.status === 200) && ids.size === 1, "3 concurrent starts → one session");
  const sessionId = [...ids][0];
  const late = await new Client("late").call("/api/game/join", { roomCode: code, nickname: "late" });
  check(late.status === 409, "join after start rejected");

  // capacity: 8 seats under a 12-way concurrent join burst
  const cap = new Client("caphost");
  const capRoom = (await cap.call("/api/game/create", { nickname: "cap" })).body.roomCode;
  const burst = await Promise.all(
    Array.from({ length: 12 }, (_, i) => new Client(`c${i}`).call("/api/game/join", { roomCode: capRoom, nickname: `c${i}` })),
  );
  check(burst.filter((b) => b.status === 200).length === 7, "12 concurrent joins into a 1-player room → exactly 7 accepted (8 max)");
  check(burst.filter((b) => b.body?.error?.code === "ROOM_FULL").length === 5, "the other 5 get ROOM_FULL");

  console.log("privacy");
  const outsider = new Client("outsider");
  check((await outsider.call(`/api/game/state?sessionId=${sessionId}`)).status === 401, "state without cookie → 401");
  const states = await Promise.all(players.map((p) => p.call(`/api/game/state?sessionId=${sessionId}`)));
  const missions = states.map((s) => s.body.me.mission.id);
  check(new Set(missions).size === 6, `6 unique missions assigned (${missions.join(",")})`);
  const s0 = JSON.stringify(states[0].body);
  check(states.slice(1).every((s) => !s0.includes(`"${s.body.me.mission.name}"`) || s.body.me.mission.id === missions[0]), "a player's state contains only their own mission");
  check(!/token_hash|tokenHash/.test(s0), "state never contains token hashes");

  const byName = Object.fromEntries(states[0].body.players.map((p) => [p.nickname, p.id]));

  // round plans: survive with 4 repairers, exercise investigate/sabotage
  const plan = [
    { 태훈: ["REPAIR"], P2: ["LOOT"], P3: ["INVESTIGATE", "P2"], P4: ["SABOTAGE", "P2"], P5: ["REPAIR"], P6: ["REPAIR"] },
    { 태훈: ["REPAIR"], P2: ["LOOT"], P3: ["INVESTIGATE", "P2"], P4: ["REPAIR"], P5: ["REPAIR"], P6: null }, // P6 times out → PASS
    { 태훈: ["REPAIR"], P2: ["REPAIR"], P3: ["REPAIR"], P4: ["SABOTAGE", "P3"], P5: ["REPAIR"], P6: ["LOOT"] },
    { 태훈: ["REPAIR"], P2: ["LOOT"], P3: ["REPAIR"], P4: ["REPAIR"], P5: ["REPAIR"], P6: ["REPAIR"] },
    { 태훈: ["REPAIR"], P2: ["REPAIR"], P3: ["REPAIR"], P4: ["REPAIR"], P5: ["LOOT"], P6: ["REPAIR"] },
  ];

  const spamAdvance = () => Promise.all(players.map((p) => p.call("/api/game/advance", { sessionId })));
  const waitPhase = async (want, round) => {
    for (let i = 0; i < 200; i++) {
      const st = (await host.call(`/api/game/state?sessionId=${sessionId}`)).body.session;
      if ((st.phase === want && st.round === round) || st.phase === "ENDED") return st;
      await spamAdvance(); // every client calls advance concurrently; server must dedupe
      await sleep(250);
    }
    throw new Error(`timeout waiting for ${want} r${round}`);
  };

  for (let r = 1; r <= 5; r++) {
    console.log(`round ${r}`);
    let st = await waitPhase("ACTION", r);
    if (st.phase === "ENDED") break;
    if (r === 1) {
      const self = await players[2].call("/api/game/action", { sessionId, actionType: "INVESTIGATE", targetPlayerId: byName.P3 });
      check(self.status === 400 && self.body.error.code === "SELF_TARGET", "self-investigation rejected");
      const foreign = await players[2].call("/api/game/action", { sessionId, actionType: "SABOTAGE", targetPlayerId: "aaaaaaaaaaaaaaa" });
      check(foreign.status === 400 && foreign.body.error.code === "INVALID_TARGET", "foreign/unknown target rejected");
    }
    if (r === 2) {
      const again = await players[3].call("/api/game/action", { sessionId, actionType: "SABOTAGE", targetPlayerId: byName.P2 });
      check(again.status === 400 && again.body.error.code === "SABOTAGE_COOLDOWN", "consecutive sabotage rejected");
    }
    const sends = players.map((p) => {
      const a = plan[r - 1][p.name];
      if (!a) return null;
      return p.call("/api/game/action", { sessionId, actionType: a[0], targetPlayerId: a[1] ? byName[a[1]] : null });
    });
    const res = await Promise.all(sends.filter(Boolean));
    check(res.every((x) => x.status === 200), `round ${r}: submissions accepted`);
    check(res.every((x) => !/REPAIR|LOOT|INVESTIGATE|SABOTAGE/.test(JSON.stringify(x.body))), `round ${r}: response does not echo action`);
    if (r === 1) {
      const a = plan[0].태훈;
      const same = await host.call("/api/game/action", { sessionId, actionType: a[0], targetPlayerId: null });
      check(same.status === 200 || same.body?.error?.code === "NOT_ACTION_PHASE", "identical resubmission is idempotent");
    }
    st = await waitPhase("RESULT", r);
    const all = await Promise.all(players.map((p) => p.call(`/api/game/state?sessionId=${sessionId}`)));
    const log = all[0].body.public.publicLogs.at(-1);
    check(log && log.round === r, `round ${r}: public log ${JSON.stringify(log?.actionCounts)} integrity ${log?.integrityBefore}→${log?.integrityAfter}`);
    if (r === 1) {
      const p3 = all[2].body.me.investigationResults;
      check(p3.length === 1 && p3[0].observedAction === "LOOT", "investigator alone sees target's original action (LOOT)");
      check(all.filter((_, i) => i !== 2).every((s) => s.body.me.investigationResults.length === 0), "nobody else sees that result");
      check(all[3].body.me.score === 2, "saboteur of a LOOT got +2");
      check(all[1].body.me.score === 0, "sabotaged looter got nothing");
    }
    if (r === 2) {
      check(log.actionCounts.PASS === 1, "timed-out player counted as PASS");
      check(all[2].body.me.score === 3, "detective +3 for catching successful loot");
    }
  }
  const final = (await host.call(`/api/game/state?sessionId=${sessionId}`)).body;
  check(final.session.phase === "ENDED", `game ended: ${final.session.outcome}, integrity ${final.session.cityIntegrity}`);
  check(final.finalStandings?.length === 6, "final standings reveal all 6 players");
  for (const s of final.finalStandings) console.log(`     ${s.isWinner ? "🏆" : "  "} ${s.nickname}: ${s.score} + ${s.missionScore} (${s.mission.id}) = ${s.totalScore}`);
  check(final.public.publicLogs.length === final.session.round && new Set(final.public.publicLogs.map((l) => l.round)).size === final.public.publicLogs.length, "one public log per round (no double settlement)");
  console.log(failures ? `\n${failures} FAILED` : "\nALL CHECKS PASSED");
  process.exit(failures ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
