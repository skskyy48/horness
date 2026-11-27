# 게임 상세 화면 설계

계약 리비전 `game-detail-v1` · 요구사항 [requirements.json](requirements.json) · 상세 계약 [API.openapi.yaml](API.openapi.yaml)

## 진입과 이동

| 요구사항 | 동작 |
| --- | --- |
| `game-detail-002`, `game-list-005` | 홈의 공개 카드 링크, 주소 직접 입력, 새로고침 모두 기존 `/games/{id}`로 진입한다. 페이지는 경로의 `id`로 공개 상세를 조회한다. 상세는 로그인 없이 열리며 조회와 로그인 복귀만으로는 브라우저 위치를 요청하지 않는다. 브라우저 뒤로 가기는 기존 카드에서 진입한 기록을 따른다. |
| `game-detail-002`, `game-detail-004`, `game-detail-005`, `game-detail-006` | 상세, 조회 대기, 찾을 수 없음, 조회 실패, 상세 준비 중에 `게임 목록으로 돌아가기` 링크를 제공한다. 기존 목적지 `/#games`를 사용한다. |
| `game-detail-003` | 완성 상세에서 로그인하지 않은 사용자가 `게임 시작`을 누르면 `/login?returnTo=…`로 이동한다. 값은 현재의 정규 상세 경로 `/games/{id}`를 `URLSearchParams`로 인코딩해 만든다. 로그인 화면의 기존 `safeReturnTo` 검증과 로그인 성공 시 `router.replace(returnTo)`, 소셜 로그인 복귀를 그대로 사용한다. 복귀한 상세에는 위치 확인 전 상태를 표시하며, 사용자가 버튼을 다시 누를 때 브라우저 위치를 요청한다. |

## 컴포넌트와 상태 소유권

```text
app/games/[id]/page.tsx  (Server Component, 경로 id를 페이지에 전달)
└─ _pages/game-detail의 GameDetailPage  (공통 main, 목록 복귀 링크)
   └─ GameDetailContent  (Client Component, 상세 쿼리 상태 조합)
      ├─ 대기 / 찾을 수 없음 / 조회 실패
      ├─ 작품 소개 + 상세 준비 안내  (detail === null)
      └─ 작품 소개 + 시작 장소  (완성 상세)
         └─ GameStartAction  (세션, 위치 사용 안내, 시작/다시 확인, 위치 결과)
```

- `game-detail-001`, `game-detail-002`, `game-detail-005`, `game-detail-006` 상세 조회 훅은 기존 `entities/game/model/`에 두고 `@/entities/game`의 공개 진입점에서 내보낸다. `@/shared/api`의 `api.games.detail`로 `GET /api/games/{id}`를 호출한다. 경로 ID는 API 경로 한 세그먼트로 인코딩하고 쿼리의 `AbortSignal`을 요청에 전달한다. 응답의 카드 형태는 기존 `PublicGameCard` 검증을 재사용하고, 응답 ID가 요청 ID와 같은지와 `detail`이 명시적인 `null` 또는 계약에 맞는 완성 상세인지 확인한다. 계약을 어긴 성공 응답은 조회 실패로 처리한다.
- `game-detail-002`, `game-detail-004`, `game-detail-005`, `game-detail-006` 상세 쿼리 키는 `['games', 'detail', id]`로 목록 키와 분리한다. 상세 진입 시 같은 ID도 새로 조회하고, 비활성 상세 데이터와 이전 ID의 자리 표시 데이터를 보관하지 않는다. 진행 중 응답이 도착하기 전에는 상세 콘텐츠보다 대기를 우선하고, 오류 응답이 오면 오류 상태를 우선한다. 라우트 전환 대기는 세그먼트 `loading.tsx`에서 같은 대기 안내로 표시한다. `useQuery`에서 자동 재시도와 포커스·재연결 자동 재조회를 끄고 네트워크 오류도 실패로 받을 수 있도록 목록과 같은 `networkMode: 'always'`를 사용한다. 다시 시도 버튼은 현재 ID의 쿼리를 재호출한다.
- `game-detail-003` `GameStartAction`은 `@/entities/auth`의 `useAuthSession()`을 읽는다. 세션은 기존 React Query 캐시가 소유하고, 위치 요청 진행 상태, 결과 종류와 취소 컨트롤러는 시작 동작 컴포넌트에서만 소유한다. 작품이 바뀌거나 화면을 벗어날 때 진행 중인 시도를 취소하고 결과를 정리한다. 비동기 결과는 해당 작품과 시도가 계속 유효한 동안에만 반영한다.
- `game-detail-002`, `game-detail-003`, `game-detail-004`, `game-detail-005`, `game-detail-006` 소개, 시작 장소, 안내와 동작을 모바일에서 한 열로 읽을 수 있게 배치한다. 작품 제목은 `h1`, 시작 장소와 위치 사용 안내는 읽기 순서를 따르는 하위 제목으로 표현한다. 대표 이미지는 홈에서 쓰는 이미지 경로와 Next `Image` 방식을 재사용한다. 같은 텍스트가 있는 장식 이미지는 빈 대체 텍스트를 쓴다. 공용 `Button`과 SEED 토큰, 기존 목록 복귀 링크 스타일을 사용한다. 시작과 재시도 버튼은 `large`, 링크는 최소 44×44 CSS px 터치 영역, 키보드 포커스와 명확한 접근 가능한 이름을 제공한다. 한국어 제목과 현장 안내는 좁은 너비와 확대 상태에서 줄바꿈하고, 동적으로 바뀐 상태는 `role="status"`로 전달한다.

## 상세 조회 상태와 API 연결

| 요구사항 | 입력 | 화면과 복구 |
| --- | --- | --- |
| `game-detail-005` | 첫 조회, 다른 ID의 조회, 수동 재조회 진행 중 | `게임 상세를 불러오는 중이에요.`를 표시한다. 작품 정보와 시작 버튼이 없는 대기 화면이다. |
| `game-detail-001`, `game-detail-002` | `200` · `detail` 객체 | `game.image`, `game.title`, `detail.genre`, `detail.introduction`, `detail.estimatedMinutes`(예: `20분`)로 소개를 표시한다. 시작 장소는 `detail.parkName`, `detail.startPoint.name`, `detail.startPoint.directions`를 텍스트로 표시한다. 응답의 `detail.startPoint.latitude`와 `longitude`는 시작 지점 기준 좌표다. 이번 화면에서 제공하는 시작 장소 안내는 텍스트이며 지도 SDK와 지도 서비스 요청은 범위 밖이다. |
| `game-detail-006` | `200` · `detail: null` | `game.title` 및 대표 이미지로 카드와 같은 작품임을 알리고 `게임 상세를 준비 중이에요.`를 표시한다. 시작 장소, 위치 사용 안내와 시작 버튼은 완성 상세에서 제공한다. 같은 주소를 다시 열면 현재의 상세 응답을 읽는다. |
| `game-detail-004` | `404 NOT_FOUND` | `게임을 찾을 수 없어요.`와 목록 복귀 링크를 표시한다. 비공개, 미등록, 슬러그 형식에 맞지 않는 라우트 가능한 세그먼트(예: `BAD_ID`)에 같은 안내를 적용한다. 작품 정보와 시작 버튼은 표시하지 않는다. API의 `requestId`는 UI 상태 판정에 쓰지 않는다. |
| `game-detail-005` | `500 INTERNAL_ERROR`, 네트워크 실패, 조합 불가 응답 | `게임 상세를 불러오지 못했어요.`와 `다시 시도`를 표시한다. 다시 시도하면 같은 `id`로 요청하며, 성공·준비 중·찾을 수 없음은 새 응답으로 확정한다. |

헤더 `Cache-Control: no-store`와 실제 상태·오류의 경계는 공개 상세 계약을 따른다(`game-detail-001`, `game-detail-004`, `game-detail-005`). 목록 응답 `GET /api/games`은 기존 계약을 따르며, 목록의 일반 장소 문구 `game.place`는 상세의 실제 공원 이름 `detail.parkName`과 별도로 관리한다(`game-detail-002`, `game-detail-006`).

## 게임 시작 버튼과 위치 확인

완성 상세에서 시작 버튼 앞에 안내를 인라인으로 표시하고 `aria-describedby`로 연결한다(`game-detail-003`). 예시 문구는 “이 화면에서 게임 시작을 누르면 현재 위치를 한 번 확인해요. 실제 게임 시작과 산책 기록은 추후 제공해요. 게임을 시작할 때는 시작 지점 도착 여부를 확인하고, 플레이 중에는 산책 경로와 이동 거리를 기록하는 데 위치를 사용해요.”이다.

| 요구사항 | 상태 / 트리거 | 표시와 전이 |
| --- | --- | --- |
| `game-detail-003` | 세션 확인 중 | 로그인 여부를 확인할 때 시작 동작을 대기시키고 위치 요청은 시작하지 않는다. |
| `game-detail-003` | 세션이 `null`인 상태에서 시작 버튼 조작 | `useAuthSession()`이 `401 AUTH_REQUIRED`를 `null`로 변환한 경우 기존 로그인 화면으로 이동한다. 돌아온 뒤 `게임 시작`을 명시적으로 조작해야 위치 확인을 시작한다. |
| `game-detail-003` | 세션 조회 실패 | 상세와 위치 안내를 유지하고 `로그인 상태를 확인하지 못했어요.`와 `다시 시도`를 표시한다. 세션만 다시 확인하고 성공 시 사용자가 시작을 선택한다. |
| `game-detail-003` | 유효한 세션에서 `게임 시작` 또는 `위치 다시 확인` 조작 | `@/shared/location`의 `requestCurrentPosition(undefined, signal)`을 한 번 호출한다. 기본 신규 위치(`maximumAge: 0`)와 타임아웃(15초)을 사용한다. `현재 위치를 확인 중이에요.`와 공용 버튼의 `isLoading`을 표시하고 중복 요청을 막는다. |
| `game-detail-003` | `status: 'success'` | 위치 수신 결과로 `현재 위치를 확인했어요.`를 표시하며, 버튼 앞의 안내를 계속 보여준다. 좌표·정확도·시각은 UI에 표시하거나 쿼리·영속 저장소로 복사하지 않는다. |
| `game-detail-003` | `permission_denied` | `브라우저 설정에서 이 사이트의 위치 권한을 허용한 뒤 다시 확인해 주세요.`와 `위치 다시 확인`을 표시한다. |
| `game-detail-003` | `position_unavailable`, `timeout` | `현재 위치를 확인하지 못했어요. 기기의 위치 설정과 주변 환경을 확인한 뒤 다시 시도해 주세요.`와 `위치 다시 확인`을 표시한다. |
| `game-detail-003` | `unsupported`, `insecure_context` | 현재 환경의 제약을 설명하고 각각 `위치 기능을 지원하는 브라우저`와 `보안 연결(HTTPS)`을 안내한다. 같은 작품에서 다시 확인할 수 있다. |
| `game-detail-003` | 상세 이탈, 작품 변경으로 `status: 'cancelled'` | 기존 `AbortSignal`로 결과 반영을 중단한다. 취소는 수신 실패 안내로 표시하지 않는다. |

상세에는 입력 폼이 없으며 로그인 입력 검증은 기존 인증 화면이 소유한다(`game-detail-003`). 브라우저 위치는 단발 수신 상태에만 소비한다. 위치 전송·지속 추적·거리 계산·시작 판정·회차 생성은 후속 범위다(`game-detail-003`).

## 인계 시 검증

- `game-list-005` 목록 E2E의 두 번째 카드 키보드 진입·같은 URL 새로고침·브라우저 뒤로 가기, 직접 진입·목록 링크 복귀를 유지한다. 기존 `게임 상세` 셸 제목 단언은 선택한 작품의 제목을 확인하도록 갱신한다. 기존 목록 목에는 선택한 ID의 상세 핸들러를 추가하고 상세 요청은 목록 요청 횟수와 별도로 센다. 실제 API 목록 테스트는 공개 초기 데이터에 상세가 없어도 작품 제목과 기존 상세 URL을 확인한다.
- `game-detail-001`, `game-detail-002`, `game-detail-004`, `game-detail-005`, `game-detail-006` 서로 다른 공개 상세와 목록 전용 공개 게임, 비공개와 미등록 ID, 지연·네트워크 실패·서버 실패에서 위 상태를 대조한다. 준비 중 공개 카드는 기존 목록 응답을 유지한 채 상세 정보를 채운 다음 같은 상세 URL 재진입으로 완성 화면으로 전이한다.
- `game-detail-003` 위치 목은 버튼 전 및 로그인 복귀 시점에 호출되지 않는 점, 로그인 후 다시 누를 때 한 번 호출되는 점, 확인 중 연속 조작, 수신 성공·권한 거부·수신 실패 후 오류별 안내와 재시도를 확인한다. 모의 좌표가 작동하더라도 화면은 위치 수신만 알리며 시작 판정과 회차 관련 요청이 발생하지 않는다.

## 설계 협의 기록

- `game-detail-002`, `game-detail-006` API 최초안에서 `game.place`를 공원 이름으로 사용했다. UI 검토에서 기존 목록 계약이 장소 문자열만 보장하고 기존 카드 목에도 `공원 코스 미리보기`가 있음을 확인했다. API·DB 설계자와 협의해 기존 카드 값과 별도로 완성된 상세의 `detail.parkName`을 실제 공원 이름으로 사용한다.
