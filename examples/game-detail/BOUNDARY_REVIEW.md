# 공개 게임 상세 경계 검토

**최종 판정 PASS** · `verification_scope=full_boundary` · 미해결 경계 0건

계약 `game-detail-v1` · 구현 `game-detail-impl-1` → `game-detail-impl-2` · 엔드포인트 `getPublicGameDetail` · `redo_count=0`

## 회차별 판정

| 단계·회차 | 검증 대상 | 판정 | 근거와 조치 |
| --- | --- | --- | --- |
| Phase 2 · 서버 인계 | 승인 OpenAPI, 동일 계약의 MSW와 Spring/PostgreSQL | PASS | `backend_handoff`. 완성 상세와 `detail: null`이 각각 200으로 응답했다. 비공개·미등록·형식 오류 ID의 404, 저장소 오류의 500, 공통 오류 코드·요청 ID와 `no-store` 헤더를 대조했다. |
| Phase 2 · 실제 연결 | 프로덕션 Next.js → Spring → PostgreSQL | PASS | `endpoint_integration`. MSW를 끈 공개 게임 E2E가 모바일·데스크톱 합계 8/8 통과했다. |
| Phase 3 · 1회차 | `ab9aa2ee65a027bd5fc8493821aed49cfca67118` | FIX | `full_boundary`. 프런트엔드가 201·202에 정상 형태의 JSON을 받거나 200에 `text/plain`으로 같은 JSON을 받아도 화면을 성공으로 처리했다. `game-detail-005` 요구에 따라 승인된 `200 application/json`만 상세 응답으로 소비하도록 프런트엔드에 수정을 배정했다. |
| Phase 3 · 2회차 | `game-detail-impl-2`, 아래 최종 후보 SHA-256 | PASS | `full_boundary`. 경계 검증자가 같은 상태·미디어 타입 오류 3건의 레드와 수정 후 그린을 확인했다. 프로덕션 프런트엔드에서 실제 서버를 사용한 5개 시나리오를 재검증하고 전체 경계 여덟 기준을 통과로 판정했다. |

1회차 소스·테스트·공용 계약과 빌드 설정에 대한 파일별 SHA-256 목록의 해시는 `4f3e4bd40c7732b39988d6c53bd1eded58e0d9ec511af00e8973340a1a012d05`이다. 설계의 SHA-256 다섯 개는 Phase 2 구현 배정 전에 일치를 확인했다.

2회차 최종 후보는 위 커밋에 프런트엔드 응답 검사와 해당 테스트를 반영한 `8245a80a55f1df3ee60b8ff7246131dbe79433234dd9d279f5956ffb5e7bff5a`이다. PM과 경계 검증자가 동일한 파일 목록 해시를 확인했다. 변경은 승인 계약 안의 FIX 1건으로 종결했고 설계 재승인·MANUAL은 없었다.

## 전체 경계 판정

| 기준 | 최종 후보에서 대조한 근거 |
| --- | --- |
| 1. 응답 구조 | 목록의 루트 배열과 상세의 `{game, detail}` 객체를 구분한다. 공개 카드 다섯 필드는 양쪽에서 일치한다. |
| 2. 필드명 변환 | `GameDetailRepository`가 `image_path`, `park_name`, 예상 시간과 시작 지점 컬럼을 공개 JSON에 매핑한다. 화면이 `game.place`와 구분해 실제 `detail.parkName`을 표시하는 것을 확인했다. |
| 3. 경로와 링크 | 홈의 게임 카드에서 `/games/{id}`로 이동한다. 목록 복귀는 `/#games`, 인증 후에는 선택했던 작품의 경로로 돌아간다. |
| 4. 상태 전이 | 상세는 대기·실패·찾을 수 없음·준비 중·완성의 전이와 현재 ID를 따라간다. 실제 공개 상태 변경·상세 보충·DB 오류 복구와 위치 버튼 전이를 확인했다. |
| 5. API와 훅 연결 | 라우트 ID → `useGameDetail`의 `['games', 'detail', id]` → `api.games.detail(id, signal)` → 같은 출처 프록시 → Spring 컨트롤러로 이어진다. 수동 재시도 전 자동 추가 요청을 하지 않는다. |
| 6. 완료 시점 | 상세는 200이고 미디어 타입이 `application/json`일 때 본문을 소비한다. 대소문자와 charset은 허용한다. 201·202와 다른 타입은 오류 안내를 표시한다. 위치 확인은 사용자 조작 뒤 브라우저 콜백에서 완료한다. |
| 7. NULL과 필드 생략 | 명시적인 `detail: null`을 준비 중으로 표시한다. 생략·불완전 상세·추가 키·루트 배열은 실패로 처리한다. V2 행을 보충하면 같은 상세 URL에서 완성 상태로 바뀐다. |
| 8. 레드·그린 추적 | 여섯 요구사항과 1회차 FIX에 대해 동작 단언의 실패와 같은 테스트의 통과를 대조했다. 아래에 테스트 이름, 기준 리비전과 출력 요약을 기록했다. |

## TDD 기록

최초 레드는 승인 커밋 `fd2b8f4`의 제품 코드에서 확인했다. 아래의 최초 그린 리비전은 Phase 2 커밋 `ab9aa2e`다. 테스트의 위치는 백엔드 `backend/src/test/java/com/taleo/backend/game/`, 프런트엔드 `frontend/tests/e2e/` 기준이다.

| 요구사항 ID | 테스트 | 레드 리비전·실패 요약 | 그린 리비전 |
| --- | --- | --- | --- |
| `game-detail-001` | `GameDetailApiTest#returnsSelectedPublicCardAndUpdatedCoordinates`, `#enforcesDetailConstraints` | `fd2b8f4`. 두 테스트 모두 익명 상세에서 기대 200, 실제 401 | `ab9aa2e`. 동일 테스트 2건 통과. 작품 필드·갱신한 지점·저장 제약 확인 |
| `game-detail-002` | `game-detail.spec.ts` 두 번째 카드 상세, 좁은 화면·글자 확대 | `fd2b8f4`. 작품 제목이 셸에 없어 가시성 단언 실패. 외부 요청 판정 기준을 바로잡은 최종 테스트도 같은 기준 소스에서 작품 제목 단언에 실패 | `ab9aa2e`. 동일 화면 테스트가 준비한 작품의 내용·키보드 접근·지도 요청 0회를 확인 |
| `game-detail-003` | `game-detail.spec.ts` 로그인 복귀와 단발 요청, 세션·권한·위치 오류, 화면 이탈 | `fd2b8f4`. 시작 동작에 필요한 작품 제목·버튼·결과 안내가 셸에 없어 단언 실패 | `ab9aa2e`. 같은 테스트에서 버튼 조작 전 0회, 로그인 후 조작 시 1회, 중복 방지·오류별 재시도·이탈 후 늦은 결과 무시 확인 |
| `game-detail-004` | `GameDetailApiTest#returnsTheSameNotFoundContractForUnavailableGames`, `game-detail.spec.ts` 세 종류의 404와 재진입 | `fd2b8f4`. 서버는 404 대신 401, 화면에는 찾을 수 없음 안내가 없음 | `ab9aa2e`. 동일 테스트에서 익명·로그인의 404 코드·응답 형태와 비공개 전환 시 재진입 결과 확인 |
| `game-detail-005` | `GameDetailApiTest#returnsCommonErrorAndAllowsRetry`, `game-detail.spec.ts` 늦은 이전 응답과 실패별 재조회 | `fd2b8f4`. DB 오류에서 기대 500, 실제 401. 화면의 대기·조회 실패 안내가 없음 | `ab9aa2e`. 같은 테스트에서 DB 오류 응답, 네트워크·본문 오류와 동일 ID 수동 재조회 확인 |
| `game-detail-005` | `game-detail.spec.ts` 201 JSON, 202 JSON, 200 text/plain 응답 후 동일 ID 재조회 | `ab9aa2e`, 클라이언트 `66159d20`. 세 경우 모두 본문을 상세로 소비해 기대한 실패 안내가 없었다 | `game-detail-impl-2`, 클라이언트 `bb3a9b0c`. 같은 세 테스트가 모바일·데스크톱에서 계약 외 응답 거부와 정상 응답 재시도에 통과 |
| `game-detail-006` | `GameDetailApiTest#migratesFreshDatabaseThroughV3`, `GameDetailMigrationTest#preservesV2CardsAndSupportsFillingInTheDetail`, `game-detail.spec.ts` 준비 중 → 완성 | `fd2b8f4`. 실제 Flyway 이력은 1·2뿐이고 준비 중 화면에 기대한 작품 제목이 없음 | `ab9aa2e`. 동일 테스트에서 V1→V3, 유효한 기존 데이터의 V2→V3, 보충 전후 상세와 목록 보존 확인 |

- **백엔드** — `backend/`에서 `./gradlew test --tests 'com.taleo.backend.game.GameDetail*Test' --tests 'com.taleo.backend.game.GameListApiTest'`를 실행했다. 신규 테스트 6건이 실패하고 기존 목록 3건은 통과했다. 같은 명령으로 그린 9/9를 확인했다. 테스트 파일 SHA-256은 API `fd217a038251fea7e30f450e49faea952c0fce7a68e08ec1ac806e765d1045d4`, 마이그레이션 `d6e98d79a4febb4ce0fcfe9cd74b98b525aea31a6dc3589c13fd24b39006dbe7`이다. 백엔드 전체도 22/22 통과했다.
- **프런트엔드** — `frontend/`에서 `pnpm test:e2e game-detail.spec.ts game-list.spec.ts --project=mobile --fully-parallel --workers=6` 실행 시 27건이 동작 단언에서 실패했고 기존 회귀 5건이 통과했다. 실패에는 상세 셸 제목을 실제 작품 제목으로 바꾼 `game-list-005` 2건이 포함된다. 최초 상세 테스트 파일 SHA-256은 `df5ef73020dc9ee4b701d38f05810bf8c130fed041a054636b3ca6b69c8fa108`이다.
- **테스트 보정** — 첫 그린 시도에서 같은 출처 요청을 외부로 잘못 분류하던 `game-detail-002`의 단언을 Playwright의 `baseURL` 기준으로 고쳤다. 격리한 `fd2b8f4`에 최종 테스트 파일 `d9a5b2e3b4d009923f2df85b4bfeac3f3c677094545eef26d4f9d4ea13929aeb`을 적용해 같은 테스트가 상세 셸에서 다시 실패하는 것을 확인했다. 이 파일로 모바일·데스크톱 일반 E2E 80건이 통과했다. 일반 실행에서 건너뛴 실서버 전용 10건 중 공개 게임 관련 8건은 별도 실행으로 통과했다.
- **경계 FIX** — 프런트에서 `pnpm test:e2e game-detail.spec.ts --project=mobile -g '201 application/json|202 application/json|200 text/plain'`으로 추가 단언 3건의 실패를 확인했다. 레드·그린 양쪽의 테스트 파일 SHA-256은 `aa6d3249df6eefb6d3f7cdf98f84b536fb4ab0b6941a4050dd4a6803237ee8ac`이다. 수정 후 같은 테스트의 양쪽 브라우저 프로필 6건을 포함해 일반 E2E 86건이 통과했다. 실서버 전용 10건은 이 실행에서 건너뛰었다. 실행 근거는 `frontend-response-fix-{red,green}.log`와 같은 이름의 `.sha256` 파일이다.

## 실제 연동과 검증 범위

- **데이터와 응답** — 프로덕션 Next.js의 같은 출처 `GET /api/games/{id}`가 Spring의 `GET /games/{id}`로 연결된다. 실제 격리 PostgreSQL 17.10에서 `game`의 다섯 필드는 기존 카드와 일치하고, 저장한 공원 이름·현장 안내는 `detail.parkName`과 `detail.startPoint.directions`에서 읽었다. V2 업그레이드 전, V3 적용 직후, 상세 보충 후의 목록 본문은 SHA-256 `7aaca66cfe2d29b62e4f710926b2cb1fff3118efb83b0d9a9c96726a5f412750`로 같았다.
- **라우트와 조회 상태** — 실제 카드에서 상세를 열고 목록으로 돌아간 뒤 작품을 비공개로 바꿨다. 같은 카드로 다시 들어가 실제 요청을 지연시키자 대기 상태가 보이고 이전 제목과 시작 버튼은 숨겨졌다. 요청을 진행시키자 404 안내가 나타났다. 실제 목록 전용 공개 게임은 `detail: null`로 준비 중 안내를 표시했고, DB 상세를 채운 뒤 같은 주소를 새로고침하면 시작 버튼이 나타났다.
- **실패 복구** — 격리 DB에서 조회 테이블을 잠시 다른 이름으로 옮겼을 때 HTTP 500, `INTERNAL_ERROR`, 비어 있지 않은 `requestId`와 화면의 재시도 버튼을 확인했다. 테이블 복원 뒤 같은 ID로 재시도하면 200과 원래 제목이 표시됐다.
- **위치 확인** — 실제 인증 서버로 회원가입하고 선택한 게임 상세로 복귀할 때까지 위치 요청 0회, 다음 시작 버튼 조작 후 1회였다. Chromium 모의 위치를 사용했고 조작 뒤 변경 API 호출은 없었다. 실제 모바일 GPS, 지도 마커와 서버 판정 지점의 일치, SDK 로드 실패 복구는 후속 검증이다. AC-002-01·02 전체 충족은 이번 경계 판정의 대상에서 보류한다.

위 실제 경로는 `live-browser.cjs`의 5개 점검을 두 후보에서 각각 실행해 확인했다. 1회차 `live-browser.log`와 최종 `live-browser-impl-2.log` 모두 5/5 통과했다. 최종 응답 검사에 대한 독립 재검증은 `detail-protocol-impl2.log`에 기록했다. 실서버 전용 E2E 8/8은 1회차 결과이며, Phase 4에는 최종 후보 해시를 인계한다.

임시 실행 근거는 `/tmp/taleo-game-detail.SSwzzv/` 아래의 `backend-{red,green,full}-xml/`, `frontend-red-assertions.log`, `frontend-red-corrected-002.log`, `frontend-green-final.log`, `frontend-live.log`, `boundary-{api-anonymous,msw-responses}.json`에 있다.
