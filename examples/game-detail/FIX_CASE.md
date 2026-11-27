# 경계 검증 FIX 사례

Phase 3의 `full_boundary`에서 실제로 나온 결함 하나를 처음부터 끝까지 따라간 기록이다. 설명은 [`BOUNDARY_REVIEW.md`](BOUNDARY_REVIEW.md)에 있고, 이 문서는 그 설명이 가리키는 코드, 테스트와 실행 결과를 한곳에 모았다.

## 무엇이 문제였나

승인된 계약은 상세 조회의 성공을 `200 application/json` 하나로 정했다([`API.openapi.yaml`](API.openapi.yaml)). 그런데 첫 구현 후보(원본 저장소 `ab9aa2e`)의 프런트엔드는 상태 코드와 미디어 타입을 보지 않고 본문 형태만 검사했다. 그래서 다음 세 응답을 받아도 상세 화면을 정상으로 그렸다.

- `201`에 정상 형태의 JSON
- `202`에 정상 형태의 JSON
- `200`이지만 `Content-Type: text/plain`

`boundary-verifier`는 이것을 `game-detail-005`(계약에 맞지 않는 성공 응답도 실패로 처리)의 위반으로 보고 `FIX`를 냈다. 승인된 계약 안에서 구현만 고치면 되는 문제였으므로 설계 재승인은 하지 않았다.

## 레드: 실패하는 테스트를 먼저 추가

`frontend-impl`은 구현을 건드리기 전에 기존의 "계약 외 응답" 테스트 표에 세 경우를 추가했다(원본 저장소 `frontend/tests/e2e/game-detail.spec.ts`).

```ts
const validDetail = { game: secondGame, detail: secondDetail };

const invalidResponses = [
  ['201 application/json', validDetail, { status: 201 }],
  ['202 application/json', validDetail, { status: 202 }],
  ['200 text/plain', validDetail, { headers: { 'Content-Type': 'text/plain' } }],
  ['다른 작품 ID', { game: firstGame, detail: secondDetail }],
  // ...
] as const;
```

각 경우는 첫 요청에 해당 응답을 돌려주고, 화면에 조회 실패 안내가 뜨는지, 이전 상세가 남지 않는지 확인한다. 이어서 `다시 시도`를 누르면 같은 ID로 새 요청이 나가고, 이번에는 정상 응답으로 상세가 표시되는지도 확인한다.

## 그린: 상태 코드와 미디어 타입을 확인

`frontend/src/shared/api/index.ts`에서 상세 조회만 응답 객체를 직접 받아 확인하도록 바꿨다. 미디어 타입은 대소문자와 `charset`을 허용한다.

```ts
detail: async (id: string, signal: AbortSignal): Promise<PublicGameDetailResponse> => {
  const response = await requestResponse(`/games/${encodeURIComponent(id)}`, { signal });
  const mediaType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
  if (response.status !== 200 || mediaType !== 'application/json') {
    throw new Error('Invalid public game detail response');
  }

  const data: unknown = await response.json();
  // 이후 형태 검사는 기존과 같다.
```

이 수정은 원본 저장소의 `a7dfa6b`(fix(game-detail): enforce response contract)이고, 경계 검증 2회차에서 `PASS`를 받았다.

## 다시 돌려 본 결과

에이전트가 남긴 기록과 별개로, 같은 테스트를 수정 전과 후의 구현에 직접 돌려 확인했다. 테스트 파일은 두 경우 모두 수정 후 버전이다.

```sh
pnpm test:e2e tests/e2e/game-detail.spec.ts -g '201 application/json|202 application/json|200 text/plain'
```

| 구현 | 결과 |
|---|---|
| 수정 전 (`ab9aa2e`의 `index.ts`), 모바일 | 3건 실패. 조회 실패 안내를 기다렸지만 화면은 상세를 그렸다 |
| 수정 후 (`a7dfa6b`), 모바일·데스크톱 | 6건 통과 |

수정 전 실패 출력의 핵심 부분이다.

```
> 445 |       await expect(page.getByRole('status')).toHaveText(failed);
  3 failed
    [mobile] › [game-detail-005] 201 application/json 응답을 안내하고 동일 ID를 수동 재조회한다
    [mobile] › [game-detail-005] 202 application/json 응답을 안내하고 동일 ID를 수동 재조회한다
    [mobile] › [game-detail-005] 200 text/plain 응답을 안내하고 동일 ID를 수동 재조회한다
```

수정 후에는 같은 명령의 결과가 `6 passed`다.
