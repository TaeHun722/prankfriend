# PocketBase 스키마

`pb_migrations/1764662400_veil_init.js`가 아래 전부를 생성합니다 (PocketBase v0.23+ JS 마이그레이션, v0.40.6에서 검증). 관리자 화면에서 수동으로 만들 필요는 없지만, 수동 구성 시 이 표를 그대로 따르세요.

## API Rules

| Collection | List | View | Create | Update | Delete |
|---|---|---|---|---|---|
| rooms | 잠금 | 잠금 | 잠금 | 잠금 | 잠금 |
| players | 잠금 | 잠금 | 잠금 | 잠금 | 잠금 |
| sessions | 잠금 | **공개 (`""`)** | 잠금 | 잠금 | 잠금 |
| actions | 잠금 | 잠금 | 잠금 | 잠금 | 잠금 |
| round_resolutions | 잠금 | 잠금 | 잠금 | 잠금 | 잠금 |

"잠금" = 규칙 `null` (superuser만 접근). 브라우저는 `sessions` 단일 레코드 Realtime 구독만 할 수 있습니다. `sessions`에는 공개 정보만 저장합니다.

## rooms
| 필드 | 타입 | 비고 |
|---|---|---|
| code | text | `^[0-9]{4}$`, unique |
| status | select | LOBBY / PLAYING / FINISHED |
| mission_seed | text (hidden) | 미션 배정 결정적 시드 (서버 전용) |
| host_player_id | relation → players | |

`CREATE UNIQUE INDEX idx_rooms_code ON rooms (code)`

## players
| 필드 | 타입 | 비고 |
|---|---|---|
| room_id | relation → rooms | cascade delete |
| nickname / nickname_key | text | key = 소문자·공백 제거 |
| seat_number | number | 1~8 |
| token_hash | text (hidden) | SHA-256 hex. 원본 토큰은 저장하지 않음 |
| is_ready, is_host | bool | |
| mission_id | select | 6종 |
| score | number | 행동 점수만 |
| mission_score | number | 게임 종료 시 확정 |
| mission_progress | json | |
| last_sabotage_round | number | |

```sql
CREATE UNIQUE INDEX idx_players_token_hash ON players (token_hash);
CREATE UNIQUE INDEX idx_players_room_seat ON players (room_id, seat_number);
CREATE UNIQUE INDEX idx_players_room_nickname ON players (room_id, nickname_key);
```

## sessions (공개)
room_id, round, phase(NEGOTIATION/ACTION/RESOLVING/RESULT/ENDED), phase_ends_at, city_integrity, public_logs(json), public_action_counts(json), outcome(ONGOING/SURVIVED/DESTROYED)

`CREATE UNIQUE INDEX idx_sessions_room ON sessions (room_id)`

## actions
session_id, round, player_id, action_type(REPAIR/LOOT/INVESTIGATE/SABOTAGE), target_player_id, submitted_at

`CREATE UNIQUE INDEX idx_actions_session_round_player ON actions (session_id, round, player_id)`

## round_resolutions
session_id, round, status(processing/completed), input_snapshot(json, **생성 시 함께 저장**), result_snapshot(json), completed_at

`CREATE UNIQUE INDEX idx_round_resolutions_session_round ON round_resolutions (session_id, round)`

## 정산 Lock 동작
1. 정산 입력(플레이어 점수·진행도·행동, 미제출은 PASS)을 읽어 `input_snapshot`과 함께 레코드 생성 → unique index가 한 번만 허용.
2. 충돌한 요청은 기존 레코드의 스냅샷을 사용.
3. 모두 같은 스냅샷으로 순수 함수 `resolveRound` 실행 → 결과를 **절대값**으로 플레이어/세션에 기록.
4. 세션을 RESULT/ENDED로 바꾼 뒤 `completed`.
5. 중간에 서버가 죽으면 세션은 `RESOLVING`으로 남고, 다음 `/advance`가 같은 스냅샷으로 다시 적용합니다.
