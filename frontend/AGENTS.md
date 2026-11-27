# 프런트엔드 작업 규칙

공통 원칙은 [최상위 AGENTS.md](../AGENTS.md), 기능 동작은 [PRD](../docs/PRD.md), 데이터 처리와 복구는 [아키텍처](../docs/ARCHITECTURE.md)를 따른다.

## Feature-Sliced Design

`src/app/`은 Next.js 라우팅 진입점이다. `page.tsx`는 FSD 페이지를 연결하고 라우트의 `layout.tsx`, `loading.tsx`, `error.tsx`는 해당 세그먼트에 둔다. FSD의 App과 Pages는 Next.js 라우팅 폴더와 이름이 겹치지 않도록 `_app`, `_pages`를 사용한다.

```text
src/
├── app/          Next.js 라우팅 진입점
├── _app/         전역 설정, 프로바이더, 스타일
├── _pages/       화면 조합과 해당 화면의 로직
├── widgets/      독립적인 화면 영역
├── features/     답안 제출 같은 사용자 동작
├── entities/     사용자와 게시글 같은 도메인 개념
└── shared/       공용 UI, 토큰, API 전송, 브라우저 API 래퍼
```

- 레이어 의존 방향은 `_app → _pages → widgets → features → entities → shared`다. 필요한 하위 레이어를 직접 사용한다. 서로 다른 슬라이스는 같은 레이어에서 직접 참조하지 않는다.
- `_pages`, `widgets`, `features`, `entities`는 `home`처럼 화면이나 기능의 의미를 나타내는 슬라이스로 나눈다. 구현은 필요한 `ui`, `model`, `api` 세그먼트에 두고, 슬라이스의 `index.ts`는 공개할 항목만 다시 내보낸다. `_app`과 `shared`는 역할별 세그먼트를 바로 둔다.
- 슬라이스 밖에서는 공개 진입점으로 가져온다. 예를 들어 홈은 `@/_pages/home`, 공용 버튼은 `@/shared/ui/button`으로 가져온다. `shared/ui`의 컴포넌트끼리도 같은 공개 진입점을 쓴다. 슬라이스 내부에서는 상대 경로를 사용한다.
- 한 화면에서만 사용하는 코드는 페이지 슬라이스에서 시작한다. 역할이나 재사용 범위가 분명해지면 하위 레이어로 분리한다. [프런트엔드 코드 경계](../docs/DESIGN_SYSTEM.md#3-프런트엔드-코드-경계)

## 화면과 컴포넌트

- 모바일 화면부터 설계하고 넓은 화면으로 확장한다. 터치 영역과 글자 크기는 [모바일과 접근성](../docs/DESIGN_SYSTEM.md#4-모바일과-접근성)을 따른다.
- App Router에서는 Server Component를 기본으로 한다. 클라이언트 상태, 이벤트 처리, 브라우저 API가 필요한 범위에만 `'use client'` 경계를 둔다.
- [디자인 시스템](../docs/DESIGN_SYSTEM.md)의 토큰과 공용 원자를 우선 사용한다. 반복되는 UI와 로직은 재사용 범위에 맞춰 분리한다.
- 색·타이포그래피·간격·반경은 디자인 토큰에서 가져오고 값을 직접 쓰지 않는다. 공용 원자를 추가하거나 바꿀 때는 [디자인 시스템 맞추기](../docs/DESIGN_SYSTEM.md#24-디자인-시스템과-공용-원자-맞추기)를 따르고 상태별 예제를 같은 디렉터리에 둔다.
- 스타일 파일은 컴포넌트 옆에 둔다. <스타일링 도구와 파일 규칙>
- UI 아이콘은 한 아이콘 세트에서 필요한 컴포넌트만 이름으로 가져온다. 접근 가능한 이름은 [UI 아이콘 기준](../docs/DESIGN_SYSTEM.md#23-ui-아이콘)을 따른다.

## 상태와 API

- 상태의 종류별 소유 위치는 [아키텍처의 상태 관리](../docs/ARCHITECTURE.md#73-상태-관리)를 따른다. UI 상태는 사용하는 컴포넌트나 가장 가까운 공통 부모에서 시작한다.
- Jotai atom은 사용하는 슬라이스의 `model/`에 둔다. 루트 레이아웃의 `StateProvider`(`src/_app/providers/`)가 요청마다 새 store를 만들므로 모듈 전역 store를 직접 만들지 않는다. 서버 응답은 atom에 복사하지 않고 React Query에서 읽는다.
- 기존 값에서 구할 수 있는 표시 값은 렌더링 중 계산한다. `useEffect`는 외부 시스템 동기화에 쓰고, 브라우저 API 구독은 사용이 끝나면 해제한다.
- 조회·변경 훅과 query key는 해당 도메인의 `entities/<도메인>/model/`에 둔다. query key는 `['posts', 'public']`처럼 도메인 이름으로 시작하고, 무효화와 캐시 갱신에서 재사용할 수 있게 훅과 같은 파일에서 상수나 함수로 내보낸다(예: `usePublicPosts`, `publicPostsKey`). 페이지와 위젯은 훅을 조합하고 표시 상태만 계산한다.
- 브라우저의 서버 조회는 React Query의 `useQuery`, 변경은 `useMutation`을 쓴다. 서버 응답과 요청 상태는 React Query에서 읽는다. 비공개 캐시는 계정별로 분리하고 로그아웃이나 계정 변경 시 이전 계정의 상태를 정리한다.
- 백엔드 API는 `src/shared/api/`의 단일 `api` 객체를 통해 호출한다. 요청 코드를 재사용해 중복을 줄이고, 테스트에서 API 메서드를 쉽게 대체하기 위해서다. `fetch`는 객체 내부 전송 코드에서만 호출한다.
- 브라우저는 같은 출처의 `/api/*`로 요청하고, `next.config.ts`가 이를 `API_BASE_URL`(예: `http://127.0.0.1:8080`)의 백엔드로 전달한다. 세션 쿠키는 같은 출처로만 보낸다.

## 로딩과 오류 경계

- 라우트 전환 중 대기 화면은 해당 세그먼트의 `loading.tsx`에 둔다. 화면 일부의 데이터만 늦게 준비되면 해당 영역을 `<Suspense>`로 감싸 나머지 화면을 먼저 표시한다.
- 일반 `useQuery`와 `useMutation`은 훅 상태로 로딩과 실패를 표시한다. 조회에 성공한 빈 결과는 조회 실패와 구분한다.
- 조회·저장 실패, 브라우저 권한 거부, 외부 SDK 실패는 해당 기능에서 처리한다. 오류 코드별 복구 동작은 [아키텍처의 오류 처리](../docs/ARCHITECTURE.md#113-오류-처리)를 따른다.
- 예상하지 못한 렌더링 예외는 플레이 구간처럼 복구가 필요한 세그먼트의 `error.tsx`에서 처리한다. 중첩 세그먼트의 `layout.tsx`에서 발생한 예외는 상위 경계가 담당한다. [화면 오류와 복구](../docs/ARCHITECTURE.md#76-화면-오류와-복구)

## 변경 요청

- 처리 중에는 중복 제출을 막는다. 실패하면 입력을 보존하고 복구 방법을 안내한다. 같은 시도를 재전송할 때는 기존 입력과 중복 방지에 쓰는 식별자를 재사용한다. [재시도 설계](../docs/ARCHITECTURE.md#83-데이터-접근과-일관성)
- 낙관적 업데이트는 되돌릴 수 있는 변경에 적용한다. 실패하면 해당 변경만 롤백해 더 최근의 변경을 보존한다. 결제, 권한 변경처럼 되돌리기 어려운 변경은 서버 확인 후 확정한다.

## 테스트와 검증

- 기능과 공용 컴포넌트는 [레드 → 그린 → 리팩터링](../AGENTS.md#tdd)으로 변경한다. 오류 경로나 경계를 바꾸면 실패부터 복구까지 검증한다. 변경에 롤백이 있으면 그 결과도 확인한다.
- Playwright는 `getByRole`처럼 사용자가 인식하는 역할과 이름으로 요소를 우선 찾고, 화면 결과는 자동 재시도하는 단언으로 확인한다.
- `pnpm storybook`으로 공용 원자를 미리 보고, `pnpm test:storybook`으로 조작과 접근성을 확인한다. 정적 카탈로그 빌드는 `pnpm build-storybook`으로 확인한다.
- 테스트 코드는 `tests/` 아래에 두고, Storybook 스토리(`*.stories.tsx`)는 컴포넌트 옆에 둔다. `unit/`은 Vitest 단위 테스트(`pnpm test:unit`), `e2e/`는 Playwright E2E(`pnpm test:e2e`), `storybook/`은 공용 원자 검사다.
- E2E는 `mobile`(Pixel 7)과 `desktop` 두 프로젝트에서 실행하고, dev 서버가 아닌 빌드한 서버(`next start`)로 검증한다. `tests/e2e/fixtures/*-mock.ts`의 MSW 서버로 API를 대체한다. 목 응답은 [OpenAPI](../contracts/openapi.yaml)의 형식을 따른다. `*-live.spec.ts`는 실제 백엔드를 대상으로 하며 기능별 환경 플래그(예: `E2E_LIVE_<FEATURE>=1`)가 있을 때만 실행한다.
- 코드 변경 시 `pnpm lint`와 `pnpm typecheck`를 실행한다. 로직을 바꾸면 `pnpm test:unit`, 사용자 흐름을 바꾸면 `pnpm test:e2e`로 해당 동작을 확인한다.
