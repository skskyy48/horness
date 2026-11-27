# 공개 게임 상세 통합 검증

**승인한 요구사항 6개가 모두 통과했다.** 공개 작품의 소개와 시작 장소를 실제 API에서 읽고, 로그인 후 사용자가 선택하면 현재 위치를 한 번 확인한다. 기존 목록 전용 작품은 같은 상세 주소에서 준비 중 안내를 제공한다.

| 항목 | 결과 |
| --- | --- |
| 승인 계약 · 구현 | `game-detail-v1` · `game-detail-impl-2` |
| 검증 커밋 | `a7dfa6b9e6805f64eaccea05dbc3293a0cffc89c` |
| 소스·테스트·계약·빌드 설정 목록 SHA-256 | `8245a80a55f1df3ee60b8ff7246131dbe79433234dd9d279f5956ffb5e7bff5a`. 테스트 전후 동일 |
| 전체 경계 | `full_boundary` 8/8 PASS. 201·202 및 잘못된 미디어 타입을 성공으로 처리한 FIX 1건을 수정·재검증했다. `redo_count=0`, 미해결 MANUAL 0건. [경계 검토와 TDD 기록](BOUNDARY_REVIEW.md) |

사용자가 Phase 1 설계를 확인한 뒤 Phase 2 구현을 시작했다. 이후 통합 검증까지 추가 사용자 결정이나 MANUAL 판정이 필요한 항목은 없었다.

## 요구사항별 판정

| 요구사항 ID | 판정 | 근거 |
| --- | --- | --- |
| `game-detail-001` | 통과 | 실제 상세 E2E 2건이 세션 없이 두 작품을 조회해 응답 헤더와 기존 카드·상세 필드를 확인했다. Spring·PostgreSQL 테스트 2건은 로그인 전후 응답, 저장한 좌표의 갱신, 8개 상세 값의 완전성, 문자열·분·좌표 제약과 변경 거부 후 값 보존을 검증했다. |
| `game-detail-002` | 통과 | MSW E2E 4건과 실제 상세 E2E 2건에서 작품 선택·직접 진입·새로고침 후 제목·이미지·사건 도입부·예상 시간, 카드 장소와 다른 공원명·지점·현장 안내를 확인했다. 320px 화면과 글자 확대, 키보드 이동·목록 복귀, 터치 영역, 지도·위치 요청 0회도 확인했다. |
| `game-detail-003` | 통과 | MSW E2E 14건에서 세션 조회 대기·실패·재시도, 로그인 복귀, 위치 사용 안내, 중복 방지, 권한 거부·수신 실패·시간 초과·환경 제약과 이탈 후 늦은 결과 처리를 검증했다. 실제 인증과 연결한 브라우저에서도 복귀까지 위치 요청 0회, 다음 버튼 조작 시 1회였으며 위치 전송·회차 생성 없이 수신 결과를 표시했다. 좌표는 브라우저에서 모의했다. |
| `game-detail-004` | 통과 | Spring·PostgreSQL 1건, MSW 8건, 실제 상세 E2E 2건이 비공개·미등록·형식 오류 ID의 404, `NOT_FOUND`, 요청 식별자와 `no-store`를 확인했다. 인증 상태로 비공개 작품을 구분할 수 없었다. 실제 DB에서 작품을 비공개로 바꾼 뒤 재진입했을 때 대기 중과 404 확정 뒤 모두 이전 제목과 시작 버튼이 숨겨졌다. |
| `game-detail-005` | 통과 | Spring·PostgreSQL 1건이 조회 실패의 `500 INTERNAL_ERROR`와 복구를 확인했다. MSW 28건이 지연·다른 ID의 늦은 응답, 네트워크·본문·상태·미디어 타입 불일치, 자동 재조회 억제와 수동 재시도를 검증했다. 실제 DB 조회 장애와 복원 뒤에도 같은 ID를 재조회해 실패 화면에서 완성 상세로 복귀했다. |
| `game-detail-006` | 통과 | Spring·PostgreSQL 2건이 빈 DB의 V1→V3와 기존 카드가 있는 V2→V3를 검증했다. 기존 필드·공개 상태·목록 정렬·구형 등록이 유지됐다. 실제 상세 E2E 2건, MSW 2건과 실제 DB 보충 전후 비교에서 `detail: null`의 준비 중 안내가 같은 URL의 완성 상세로 바뀌고 목록 본문은 동일했다. |

실제 상세 E2E의 공개 작품 조회는 `001`과 `002` 태그를 함께 사용한다. 양쪽 브라우저 프로필을 합쳐 상세 E2E는 MSW 56건, 실제 API 6건이다.

## 실행 환경과 명령

Temurin Java 21.0.12.1, Spring Boot 4.2.0, Docker 28.2.2, PostgreSQL 17.10, Node 22.17.0, pnpm 12.21.0을 사용했다. Playwright는 빌드한 Next.js를 4173 포트에서 실행하고 Pixel 7 모바일 에뮬레이션과 Desktop Chrome 프로필에서 검사했다. 실제 요청은 같은 출처의 Next.js 프록시를 거쳐 18082 포트의 Spring에 도달했다.

| 검사 | 디렉터리와 실행 명령 | 결과 |
| --- | --- | --- |
| JUnit·Spring·Testcontainers PostgreSQL | `backend/`에서 `./gradlew test --rerun-tasks --console=plain` | 22/22 통과. 신규 상세 태그 6건, 기존 목록·인증 회귀 16건 |
| Playwright 전체 | `frontend/`에서 아래 환경과 명령 사용 | 96/96 통과. MSW·로컬 86건, 실제 서버 10건(상세 6, 목록 2, 인증 2). 건너뜀 0건 |
| Vitest·ESLint·TypeScript | `frontend/`에서 `pnpm test:unit && pnpm lint && pnpm typecheck` | 단위 38/38, 린트·타입 검사 통과. 기존 단위 테스트는 공용 로직의 회귀 근거다. |
| 실제 브라우저의 데이터 변경과 복구 | `frontend/`에서 `node --unhandled-rejections=strict /tmp/taleo-game-detail.SSwzzv/live-browser.cjs` | 최종 코드에서 5/5. 익명 상세, 비공개 전환, 목록 전용 행 보충, DB 장애 재시도, 실제 회원가입 복귀와 단발 위치 요청 |

실제 상세 E2E에는 완성 공개 작품 2개, 목록 전용 공개 작품 1개, 비공개 작품 1개가 필요하다. 재현 시 V3가 적용된 빈 격리 테스트 DB에 저장소 루트에서 다음 픽스처를 한 번 적용한다. 예시는 테스트 DB 접속 문자열을 `TALEO_TEST_DATABASE_URL`로 받는다. 실서버 E2E 픽스처(원본 저장소 `frontend/tests/e2e/fixtures/game-detail-live.sql`)

```sh
psql "$TALEO_TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f frontend/tests/e2e/fixtures/game-detail-live.sql
```

격리 DB에 연결된 Spring을 실행한 뒤 `frontend/`에서 전체 E2E를 실행한다.

```sh
TALEO_API_BASE_URL=http://127.0.0.1:18082 \
TALEO_E2E_LIVE_AUTH=1 TALEO_E2E_LIVE_GAMES=1 TALEO_E2E_LIVE_GAME_DETAIL=1 \
pnpm test:e2e --fully-parallel --workers=5 --reporter=list
```

실행 로그는 `/tmp/taleo-game-detail.SSwzzv/`의 `phase4-e2e.log`, `phase4-backend.log`, `phase4-backend-xml/`, `phase4-frontend-checks.log`, `live-browser-impl-2.log`에 있다.

## FR-002의 남은 검증

| PRD 수용 기준 | 이번에 확인한 부분 | 후속 범위 |
| --- | --- | --- |
| AC-002-01 · 일부 확인 | 시작 지점의 기준 좌표 조회·갱신, 공원·지점명과 현장 안내 표시 | 실제 지도에 지점을 표시하고 FR-007의 서버 판정 지점과 일치하는지 확인 |
| AC-002-02 · 일부 확인 | 지도 서비스 없이 상세 텍스트를 읽고 시작 버튼에서 로그인 후 단발 위치 확인 시도 | 지도 SDK 도입 뒤 실제 로드 실패를 발생시켜 같은 텍스트와 시작 동작이 유지되는지 확인 |

지도 제공 방식과 첫 공개 코스 결정은 OQ-002·007에서 다룬다. 현장 실기기의 GPS·위치 권한과 실제 스크린 리더 음성 출력은 이번 자동 검증 범위 밖이다. 버튼은 브라우저의 위치 수신까지만 확인하며 서버의 시작 가능 판정과 회차 생성은 FR-007·008의 후속 작업이다. [PM의 범위 결정](DESIGN_REVIEW.md)

여섯 항목의 통과 판정에 따라 `Passes`를 갱신했다. 승인 당시 값으로 되돌려 계산한 요구사항 SHA-256은 `83ee0bc0536203bc21c52c2c2e69e57bf7e881917445f1a5d2d7e6d51ec7c466`이다. 요구사항 추적 검사에서 4개 기능의 요구사항 25개와 테스트 태그 25개가 연결됐다.
