# prankfriend

이 저장소에는 두 가지가 있습니다.

- `index.html` — 졸업전시회 방명록 페이지 (기존, 변경 없음)
- **THE VEIL** — 4~8인 스마트폰 심리전 파티 게임 (Phase 1 그레이박스 MVP, Next.js + PocketBase)

---

# THE VEIL

각자 폰으로 접속해 5라운드 동안 도시를 지키거나(복구) 훔치고(약탈), 서로를 조사·방해합니다. 협상은 실제 대화로 합니다(인앱 채팅 없음). 규칙: [docs/game-rules.md](docs/game-rules.md) · DB: [docs/pocketbase-schema.md](docs/pocketbase-schema.md)

## 구조
```
src/features/game-engine/   순수 판정 엔진 (DB/HTTP 의존 없음)
src/features/game-server/   PocketBase 서비스 (방, 좌석, 시작, 행동, 정산)
src/features/authentication 게스트 토큰 (HttpOnly 쿠키, DB에는 SHA-256만)
src/app/api/game/*          create, join, lobby, ready, start, state, action, advance
src/app, src/components     홈 / 로비 / 게임 화면
pb_migrations/              컬렉션·인덱스·API 규칙
tests/                      Vitest (엔진 + 정산 멱등성/복구)
scripts/playtest.mjs        6인 5라운드 실제 서버 대상 E2E
```

## 로컬 실행

1. PocketBase 실행 파일 준비 (v0.23 이상, v0.40.6에서 검증): https://pocketbase.io/docs/ 에서 OS에 맞는 파일을 받아 `./bin/pocketbase`에 둡니다 (git에는 올리지 않음).
   Go가 있다면: `GOBIN=$PWD/bin go install github.com/pocketbase/pocketbase/examples/base@v0.40.6 && mv bin/base bin/pocketbase`

2. 의존성 설치

```bash
npm install
```

3. 슈퍼유저 생성 (첫 실행 시 마이그레이션도 적용됨)

```bash
npm run pb:superuser -- admin@example.com 'a-long-password'
```

4. 환경 변수: `.env.example`을 `.env.local`로 복사하고 위 이메일/비밀번호를 넣습니다.

```bash
cp .env.example .env.local
```

5. 터미널 1 — PocketBase

```bash
npm run pb
```

6. 터미널 2 — Next.js

```bash
npm run dev
```

같은 Wi-Fi의 폰에서 접속하려면 `NEXT_PUBLIC_POCKETBASE_URL`을 PC의 LAN 주소(예: `http://192.168.0.10:8090`)로 바꾸고 `npm run pb -- --http 0.0.0.0:8090`, `npm run dev -- -H 0.0.0.0`로 실행하세요.

## 테스트

```bash
npm run test
```

```bash
npm run typecheck
```

```bash
npm run build
```

실제 서버 대상 6인 플레이테스트 (서버를 짧은 타이머로 띄운 뒤, 예: `VEIL_NEGOTIATION_SECONDS=3 VEIL_ACTION_SECONDS=4 VEIL_RESULT_SECONDS=2`):

```bash
npm run playtest
```

## 배포 메모
- PocketBase는 영속 디스크가 있는 별도 서버(VM, Fly.io volume 등)에서 운영하세요. Vercel 파일시스템에 `pb_data`를 두면 안 됩니다.
- Next.js는 Node.js 런타임. `PB_SUPERUSER_*`는 서버 환경 변수로만 설정합니다.
- 레이트 리밋은 프로세스 메모리 기반이라 여러 인스턴스에서는 인스턴스별로 동작합니다.
