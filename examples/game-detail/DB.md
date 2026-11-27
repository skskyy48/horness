# 공개 게임 상세 저장 설계

계약 리비전은 `game-detail-v1`이다. `game-detail-001`과 `game-detail-006`에 따라 V2의 `games`에 한 작품의 상세 정보를 추가한다. [요구사항](requirements.json) · V2 스키마(원본 저장소 `backend/src/main/resources/db/migration/V2__create_games.sql`)

## 기존 스키마와 추가 컬럼

기존 `id`는 `varchar(64) COLLATE "C"` 기본 키이고, 소문자 영숫자 묶음을 단일 하이픈으로 연결한다. `title`, `place`, `description`, `image_path`는 기존 `text NOT NULL` 제약을 유지한다. `visibility`는 `varchar(6) COLLATE "C" NOT NULL`이며 기본값은 `hidden`, 허용값은 `hidden`과 `public`이다. 요약 필드와 공개 필터는 다음처럼 사용한다. 기존 목록 설계(원본 저장소 `game-list/DB.md`)

| 요구사항 ID | 기존 컬럼 | 상세 응답의 요약 필드 |
|---|---|---|
| `game-detail-001`, `game-detail-006` | `id`, `title`, `place`, `description`, `image_path` | `game.id`, `game.title`, `game.place`, `game.description`, `game.image` |
| `game-detail-004`, `game-detail-006` | `visibility` | 공개 상세와 목록의 조회 조건에 사용한다. |

아래 여덟 컬럼은 각각 `NULL`을 허용하며 기본값과 고유성 제약을 두지 않는다. `games_detail_complete` 제약은 모두 `NULL`인 상태와 모두 유효한 값이 있는 상태를 허용한다. 값이 있는 분기에서는 각 컬럼에 `IS NOT NULL`을 명시해 일부만 채운 행을 거부한다. `text` 컬럼의 공백 검사는 V2와 같은 C 로케일 규칙을 쓰며, 공백 범위는 U+0009~U+000D와 U+0020이다. [SQL 초안](migration.sql)

| 요구사항 ID | 추가 컬럼 | 타입과 값 제약 | 상세 응답 필드 |
|---|---|---|---|
| `game-detail-001`, `game-detail-002`, `game-detail-006` | `genre` | `text`, 공백만 있는 값 금지 | `detail.genre` |
| `game-detail-001`, `game-detail-002`, `game-detail-006` | `introduction` | `text`, 공백만 있는 값 금지 | `detail.introduction` |
| `game-detail-001`, `game-detail-002`, `game-detail-006` | `estimated_minutes` | `integer`, 1~2,147,483,647 | `detail.estimatedMinutes` |
| `game-detail-001`, `game-detail-002`, `game-detail-006` | `park_name` | `text`, 공백만 있는 값 금지 | `detail.parkName` |
| `game-detail-001`, `game-detail-002`, `game-detail-006` | `start_point_name` | `text`, 공백만 있는 값 금지 | `detail.startPoint.name` |
| `game-detail-001`, `game-detail-002`, `game-detail-006` | `start_point_directions` | `text`, 공백만 있는 값 금지 | `detail.startPoint.directions` |
| `game-detail-001`, `game-detail-006` | `start_point_latitude` | `double precision`, -90~90 양끝 포함 | `detail.startPoint.latitude` |
| `game-detail-001`, `game-detail-006` | `start_point_longitude` | `double precision`, -180~180 양끝 포함 | `detail.startPoint.longitude` |

`game-detail-001`, `game-detail-002`, `game-detail-006`의 공원 이름은 `park_name`으로 제공한다. 기존 `place`에는 목록의 표시 문구가 저장되므로 상세를 채우는 과정에서 `place`를 수정할 필요가 없다. 목록의 짧은 소개와 상세의 사건 도입부도 독립적으로 관리한다. `game-detail-001`의 시작 지점 이름과 좌표는 같은 `games.id` 행에 한 번 저장한다. 향후 FR-007의 시작 판정도 같은 행의 좌표를 읽는다.

## 공개 조회와 실패 매핑

`game-detail-001`, `game-detail-004`, `game-detail-006`의 공개 상세는 한 SQL 문에서 바인딩한 게임 ID와 공개 상태를 확인하고, 필요한 응답 컬럼을 읽는다. ID는 원문을 그대로 비교한다.

```sql
SELECT id, title, place, description, image_path,
       genre, introduction, estimated_minutes, park_name,
       start_point_name, start_point_directions,
       start_point_latitude, start_point_longitude
FROM games
WHERE id = :id AND visibility = 'public';
```

`games_pkey`로 ID당 행 하나를 보장하며 V2의 `games_public_id_idx`도 공개 ID 조건에 대응한다. 목록은 기존 다섯 컬럼을 공개 행으로 제한해 `id ASC`로 읽는다. 기존 인덱스가 두 조회의 조건을 충족한다. 웹의 `GET /api/games/{id}`는 백엔드의 `GET /games/{id}`로 전달한다. 이 GET 경로를 `AuthSecurity`에서 허용하고, 실제 공개 범위는 익명·로그인 조회 모두 같은 SQL 조건으로 지킨다. 목록 저장소(원본 저장소 `backend/src/main/java/com/taleo/backend/game/repository/GameListRepository.java`) · 인증 설정(원본 저장소 `backend/src/main/java/com/taleo/backend/auth/config/AuthSecurity.java`)

| 요구사항 ID | 조회 결과 | API 매핑 |
|---|---|---|
| `game-detail-001`, `game-detail-002` | 공개 행에 모든 상세 값이 있음 | `200`. `game`과 완전한 `detail` 객체를 반환한다. |
| `game-detail-006` | 공개 행의 모든 상세 값이 `NULL` | `200`. `game`과 `detail: null`을 반환한다. SQL NULL을 수치 0으로 읽기 전에 상세 존재 여부를 확인한다. UI는 요약과 상세 준비 안내로 진입을 확인한다. |
| `game-detail-004` | 요청 ID로 공개 행을 찾지 못함 | 비공개, 미등록, 슬러그 형식 불일치(예: `BAD_ID`) 모두 같은 `404`와 `{code: "NOT_FOUND", requestId}` 형식을 반환한다. |
| `game-detail-005` | 저장소 조회 실패 | `500`과 `{code: "INTERNAL_ERROR", requestId}`를 반환하고 요청 식별자로 서버에서 원인을 추적한다. 이후 같은 ID의 조회를 재시도할 수 있다. |

`game-detail-001`, `game-detail-004`, `game-detail-005`, `game-detail-006`의 `200`, `404`, `500` 응답에는 모두 `Cache-Control: no-store`를 적용해 공개 상태, 상세 보충, 좌표 변경과 재시도 결과를 다음 요청에서 읽을 수 있게 한다.

`game-detail-003`은 브라우저에서 단발 위치 확인을 처리한다. 이 동작의 DB 입력은 없다. `game-detail-002`의 텍스트 안내와 `game-detail-005`의 로딩·재시도 상태는 이 조회 결과를 사용한다. [API 설계](API.openapi.yaml)

## 적용, 테스트와 복구

1. `game-detail-001`, `game-detail-006` — 설계 승인 후 `migration.sql`을 `backend/src/main/resources/db/migration/V3__add_game_details.sql`로 반영한다. Flyway의 PostgreSQL 트랜잭션 안에서 한 `ALTER TABLE`로 컬럼과 제약을 적용한다. 기존 행은 추가 필드가 모두 `NULL`로 읽힌다. 기존 데이터 갱신이나 초기 작품 등록 단계는 없다.
2. `game-detail-006` — Testcontainers PostgreSQL에서 빈 DB의 V1→V3 적용과, V2에서 멈춘 별도 테스트 DB에 공개·비공개 카드와 목록 정렬을 확인할 행을 먼저 넣고 V3로 올리는 경로를 테스트한다. 업그레이드 전후에 기존 컬럼 값과 공개 상태가 일치하고, 적용 후 목록 응답이 V2의 다섯 필드와 공개 범위·정렬을 유지하는지 확인한다. V2와 같은 컬럼 지정 방식으로 카드를 추가하고 상세가 비어 있으며 `visibility` 생략 시 `hidden`인지 확인한다. 기존 목록 테스트(원본 저장소 `backend/src/test/java/com/taleo/backend/game/GameListApiTest.java`)
3. `game-detail-001`, `game-detail-002`, `game-detail-006` — 기존 공개 카드에 대한 상세 응답이 `200`과 `detail: null`인지 확인한다. 그 행에 검증용 상세 여덟 값을 한 `UPDATE`로 채우고 동일 ID가 완전한 상세를 반환하며 목록 응답은 전후 동일한지 확인한다. 기존 `place`는 목록 전용 문구, `park_name`은 공원 이름으로 저장하고 목록 소개와 도입부도 다른 값으로 검증한다. 공개 게임 두 편과 서로 다른 좌표를 사용해 정확한 행 매핑을 확인한 뒤 같은 행의 좌표를 수정해 재조회한다.
4. `game-detail-001`, `game-detail-006` — DB 테스트에서 좌표 범위 경계는 저장하고, 범위 초과·`NaN`·`Infinity`·`-Infinity`는 제약 위반으로 거부하는지 확인한다. 각 좌표를 하나씩 `NULL`로 둔 경우, 좌표만 모두 채운 경우, 다른 필수 상세값 하나가 비어 있는 경우, 공백뿐인 상세 문자열, 0이나 음수인 시간도 확인한다. 실패한 보충이나 갱신 뒤에는 직전 상세 상태가 보존된다.
5. `game-detail-004`, `game-detail-005` — 익명·로그인 요청에서 공개 데이터의 조회 가능 여부가 같고, 비공개·미등록·형식 불일치 ID는 같은 `404` 형식을 반환하는지 확인한다. 별도 API 테스트에서 저장소 접근 오류가 `500 INTERNAL_ERROR`로 매핑되는지 확인한다. `200`, `404`, `500`에서 `Cache-Control: no-store`를 확인한다.
6. `game-detail-006` — 적용 실패 시 Flyway 이력과 추가 컬럼·제약의 상태를 확인한다. 실패한 V3는 트랜잭션으로 함께 롤백되므로 원인을 바로잡은 뒤 재실행한다. 적용이 완료된 뒤 앱을 복구할 경우 기존 컬럼을 사용하는 호환 빌드로 되돌리고 V3 스키마와 작성한 상세를 보존한다. 적용 후 스키마 수정이 필요하면 후속 Flyway 버전에 기록한다.
