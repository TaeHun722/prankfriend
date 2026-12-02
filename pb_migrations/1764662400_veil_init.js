/// <reference path="../pb_data/types.d.ts" />
// THE VEIL initial schema. All collections are locked (superuser only) except
// sessions.viewRule = "" so browsers can subscribe to ONE public session record.
migrate(
  (app) => {
    const locked = { listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null };
    const timestamps = [
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ];

    const rooms = new Collection({
      type: "base",
      name: "rooms",
      ...locked,
      fields: [
        { name: "code", type: "text", required: true, min: 4, max: 4, pattern: "^[0-9]{4}$" },
        { name: "status", type: "select", required: true, maxSelect: 1, values: ["LOBBY", "PLAYING", "FINISHED"] },
        // server-only secret seeding deterministic mission assignment
        { name: "mission_seed", type: "text", required: true, hidden: true },
        ...timestamps,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_rooms_code ON rooms (code)"],
    });
    app.save(rooms);

    const players = new Collection({
      type: "base",
      name: "players",
      ...locked,
      fields: [
        { name: "room_id", type: "relation", required: true, collectionId: rooms.id, maxSelect: 1, cascadeDelete: true },
        { name: "nickname", type: "text", required: true, max: 24 },
        { name: "nickname_key", type: "text", required: true, max: 24 },
        { name: "seat_number", type: "number", required: true, onlyInt: true, min: 1, max: 8 },
        { name: "token_hash", type: "text", required: true, hidden: true, min: 64, max: 64 },
        { name: "is_ready", type: "bool" },
        { name: "is_host", type: "bool" },
        { name: "mission_id", type: "select", maxSelect: 1, values: ["CITIZEN", "ALIBI", "DETECTIVE", "IRON_MIND", "OPPORTUNIST", "SNIPER"] },
        { name: "score", type: "number", onlyInt: true },
        { name: "mission_score", type: "number", onlyInt: true },
        { name: "mission_progress", type: "json", maxSize: 4096 },
        { name: "last_sabotage_round", type: "number", onlyInt: true },
        ...timestamps,
      ],
      indexes: [
        "CREATE UNIQUE INDEX idx_players_token_hash ON players (token_hash)",
        "CREATE UNIQUE INDEX idx_players_room_seat ON players (room_id, seat_number)",
        "CREATE UNIQUE INDEX idx_players_room_nickname ON players (room_id, nickname_key)",
      ],
    });
    app.save(players);

    // circular relation: add rooms.host_player_id once players exists
    rooms.fields.add(new RelationField({ name: "host_player_id", collectionId: players.id, maxSelect: 1 }));
    app.save(rooms);

    const sessions = new Collection({
      type: "base",
      name: "sessions",
      ...locked,
      viewRule: "", // public single-record view → realtime. NEVER store secrets here.
      fields: [
        { name: "room_id", type: "relation", required: true, collectionId: rooms.id, maxSelect: 1, cascadeDelete: true },
        { name: "round", type: "number", onlyInt: true },
        { name: "phase", type: "select", required: true, maxSelect: 1, values: ["NEGOTIATION", "ACTION", "RESOLVING", "RESULT", "ENDED"] },
        { name: "phase_ends_at", type: "date" },
        { name: "city_integrity", type: "number", onlyInt: true },
        { name: "public_logs", type: "json", maxSize: 65536 },
        { name: "public_action_counts", type: "json", maxSize: 1024 },
        { name: "outcome", type: "select", required: true, maxSelect: 1, values: ["ONGOING", "SURVIVED", "DESTROYED"] },
        ...timestamps,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_sessions_room ON sessions (room_id)"],
    });
    app.save(sessions);

    const actions = new Collection({
      type: "base",
      name: "actions",
      ...locked,
      fields: [
        { name: "session_id", type: "relation", required: true, collectionId: sessions.id, maxSelect: 1, cascadeDelete: true },
        { name: "round", type: "number", required: true, onlyInt: true, min: 1, max: 5 },
        { name: "player_id", type: "relation", required: true, collectionId: players.id, maxSelect: 1, cascadeDelete: true },
        { name: "action_type", type: "select", required: true, maxSelect: 1, values: ["REPAIR", "LOOT", "INVESTIGATE", "SABOTAGE"] },
        { name: "target_player_id", type: "relation", collectionId: players.id, maxSelect: 1 },
        { name: "submitted_at", type: "date", required: true },
        ...timestamps,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_actions_session_round_player ON actions (session_id, round, player_id)"],
    });
    app.save(actions);

    const resolutions = new Collection({
      type: "base",
      name: "round_resolutions",
      ...locked,
      fields: [
        { name: "session_id", type: "relation", required: true, collectionId: sessions.id, maxSelect: 1, cascadeDelete: true },
        { name: "round", type: "number", required: true, onlyInt: true, min: 1, max: 5 },
        { name: "status", type: "select", required: true, maxSelect: 1, values: ["processing", "completed"] },
        { name: "input_snapshot", type: "json", required: true, maxSize: 65536 },
        { name: "result_snapshot", type: "json", maxSize: 65536 },
        { name: "completed_at", type: "date" },
        ...timestamps,
      ],
      indexes: ["CREATE UNIQUE INDEX idx_round_resolutions_session_round ON round_resolutions (session_id, round)"],
    });
    app.save(resolutions);
  },
  (app) => {
    for (const name of ["round_resolutions", "actions", "sessions", "players", "rooms"]) {
      try {
        app.delete(app.findCollectionByNameOrId(name));
      } catch (_) {}
    }
  },
);
