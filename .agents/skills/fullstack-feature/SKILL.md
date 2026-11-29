---
name: fullstack-feature
description: 기능의 요구사항 분석, API·UI·DB 설계 승인, 목 우선 구현, 경계 검증과 E2E 통합 보고를 수행한다. “기능 추가”, “요구사항 정리”, “풀스택 기능 설계”, “설계 재검토”, “기능 구현”, “경계 검증”, “통합 테스트” 요청에 사용한다.
---

# 풀스택 기능

리더와 PM은 `.agents/agents/`에 정의한 역할을 호출한다. 역할이 함께 쓰는 입력·메시지·판정·반복 한도는 [공통 프로토콜](../../PROTOCOL.md), 도구 이름은 [런타임 도구 대응](../../RUNTIME.md)을 따른다. 실제 기능의 예시는 [예시](references/examples.md)에 있다.

API 계약·UI·DB 중 둘 이상을 함께 바꾸는 기능에 전체 절차를 적용한다. 한쪽만 바꾸는 작은 수정과 버그 수정은 이 스킬 대신 루트 `AGENTS.md`의 TDD와 `code-review`로 진행하고, 그렇게 판단한 이유를 사용자에게 알린다.

## Phase 0. 요구사항 분석

1. 사용자가 지정한 slug를 우선하고, 없으면 기능 이름에서 정한다. slug는 소문자 영문·숫자·하이픈이며 기능 폴더는 `_workspace/features/<slug>/`다.
2. 리더는 [공통 입력](../../PROTOCOL.md#공통-입력)에 따라 사용자 요청과 범위 근거를 전달하고 `feature-pm`을 `phase=0`으로 한 번 호출한다. PM만 `requirements.json`을 쓰고 경로와 미결정 사항을 반환한다.
3. 리더는 JSON 형식, slug 일치, 항목별 필수 필드와 고유 ID를 확인하고 각 요구사항을 사용자 요청과 기존 합의에 대조한다. 요구사항 분석만 요청됐으면 여기서 끝낸다. 설계나 구현 요청이면 확정된 범위부터 Phase 1로 넘기고, 미결정 사항에 의존하는 작업은 확인 후 배정한다.

`requirements.json`은 `feature`(slug), `scope`(범위 설명), `items` 배열이다. 각 항목은 다음 필드를 가진다.

- `id` — `<slug>-001` 형식
- `category`, `description`
- `ac_ids` — 항목이 충족하는 `docs/PRD.md`의 수용 기준 ID. PRD에 없으면 빈 배열로 두고 `description`에 근거를 적는다.
- `test_steps` — 관찰할 수 있는 검증 단계
- `Passes` — 불리언. 새 항목과 바뀐 항목은 `false`다. Phase 4에서 `통과`로 판정된 항목만 `true`가 된다.

형식과 추적은 `node .agents/scripts/check-traceability.mjs`가 검사하며 CI에서도 실행한다.

## Phase 1. 설계

1. PM이 설계 팀을 만들고 같은 `requirements.json`과 `contract_rev`로 세 역할을 병렬 배정한다. PM이 역할을 생성할 수 없는 런타임이면 리더가 PM의 배정대로 호출만 한다.
   - `api-designer` → `API.openapi.yaml`
   - `ui-designer` → `UI.md`
   - `db-migrator` → `DB.md`, 스키마가 바뀌면 `migration.sql`
2. 설계의 모든 동작에 요구사항 ID를 붙인다. ID를 붙일 수 없는 동작은 넣지 않고 PM에게 범위 쟁점으로 보고한다.
3. 설계자끼리 직접 협의한다. API↔UI는 응답 필드·오류·화면 복구를, API↔DB는 컬럼·제약·실패 매핑을 맞추고 합의를 각자 산출물에 반영한다.
4. PM은 세 방향을 검토하고 `DESIGN_REVIEW.md`에 회차, `contract_rev`, 파일·섹션별 의견, 담당자, 통과 조건과 판정을 남긴다.
   - **요구사항 → 설계** — 모든 요구사항 ID가 설계에 있다.
   - **설계 → 요구사항** — 모든 설계 동작에 요구사항 ID가 있고 해당 요구사항의 범위에 속한다. 범위를 벗어나면 `CHANGES_REQUESTED`다. Phase 0과 같은 기준으로 범위를 확인한 뒤 요구사항을 추가하거나 갱신한다.
   - **정합성** — API↔UI, API↔DB, 기존 계약 호환성이 맞는다.
5. `CHANGES_REQUESTED`이면 해당 설계자만 재호출한다. [검토 한도](../../PROTOCOL.md#반복-한도)(초안 포함 3회)에 도달하면 `HUMAN_REVIEW_REQUIRED`를 기록하고 구현을 열지 않는다. 리더는 미해결 항목과 검토 파일 경로를 사용자에게 알린다.
6. 승인 전에 설계에서 확정한 검증 가능한 결정(정렬, 응답 헤더, 실패 상태 코드와 오류 형식 등)을 `test_steps`에 반영한다. 설계 문서에만 있는 확인 항목을 남기지 않는다.
7. 승인하면 `DESIGN_REVIEW.md`를 `APPROVED`로 바꾸고 확정 `contract_rev`와 승인 파일의 경로·SHA-256을 기록한다. 현재 파일이 이 기록과 일치할 때만 구현을 연다. 설계를 다시 열면 먼저 `PENDING`으로 바꾼다.

## Phase 2. 구현과 엔드포인트 검증

PM은 설계 팀을 해체하고 같은 `contract_rev`로 `backend-impl`, `frontend-impl`, `boundary-verifier`를 동시에 배정한다.

### 레드 먼저

구현자는 요구사항 항목마다 [TDD](../../../AGENTS.md#tdd)를 따르고 근거를 검증자에게 직접 보낸다.

1. **레드** — `test_steps`를 검증하는 테스트를 먼저 쓰고 이름에 `[<요구사항 ID>]`를 붙인다(Java는 `@DisplayName`). 구현을 바꾸기 전에 실행해 기대한 동작이 없어서 단언이 실패하는지 확인한다. 설정·import 오류 같은 다른 실패는 레드가 아니다. `red_evidence`를 보낸다.
2. **그린** — 최소 구현 후 같은 테스트를 다시 실행하고 `green_evidence`를 보낸다.
3. **리팩터링** — 그린 뒤에는 바꾼 파일을 해당 모듈의 "가독성과 재사용" 기준([프런트엔드](../../../frontend/AGENTS.md#가독성과-재사용), [백엔드](../../../backend/AGENTS.md#가독성과-재사용))으로 점검한다. 정리했으면 같은 테스트를 다시 실행해 정리 내용과 함께 `green_evidence`를 갱신하고, 정리할 것이 없으면 그 이유를 남긴다.

레드 근거가 없거나 그린이 다른 테스트를 가리키면 검증자는 `FIX`로 판정한다. PM은 `BOUNDARY_REVIEW.md`의 `## TDD 기록`에 `요구사항 ID | 테스트 | 레드 리비전·실패 요약 | 그린 리비전` 표를 남긴다.

### 목 우선 구현

1. 프런트는 백엔드를 기다리지 않고 승인된 `API.openapi.yaml`을 MSW로 모킹해 페이지·훅·상태를 연결하고, 엔드포인트별로 `mock_ready`를 보낸다. 백엔드는 엔드포인트가 실행되면 `backend_ready`를 보낸다.
2. 검증자는 두 근거가 모인 엔드포인트부터 승인 계약·MSW 응답·실제 응답의 상태 코드, 필드, 오류 형식, 필요한 헤더를 대조한다(`backend_handoff`).
3. 일치하면 `boundary_ready`를 보낸다. 프런트는 그 엔드포인트의 목을 끄고 실제 API와 화면 상태를 확인해 `frontend_ready`를 보낸다(`endpoint_integration`). 불일치면 검증자가 담당 구현자에게 `boundary_verdict`로 차이와 수정 위치를 보낸다.
4. 관련 구현이 바뀌면 이전 판정을 다시 쓰기 전에 해당 엔드포인트를 재검증한다. 기술 메시지는 세 역할이 직접 주고받고, PM은 상태와 차단만 받는다.

## Phase 3. 후보 전체 검증

구현 후보가 모이면 `boundary-verifier`가 같은 `contract_rev`·`implementation_rev`에서 승인 계약, 목, 실제 응답, 프런트 동작을 한 번에 비교한다(`full_boundary`). [경계 검증 기준](references/boundary-checks.md) 여덟 가지를 적용하고 항목별 요구사항 ID, 기대·실제 값, 재현 조건이나 파일·행, 수정 담당자를 남긴다. 실행 근거가 부족한 범위는 `partial` 또는 `blocked`로 보고한다.

- **`PASS`** — 다음 단계로 넘긴다.
- **`FIX`** — 승인 계약 안에서 고칠 수 있다. 검증자가 구현자에게 직접 보내고, 새 리비전에서 해당 경계와 연관 회귀를 다시 확인한다.
- **`REDO`** — 설계를 바꿔야 한다(예: 비동기 완료가 필요한데 계약이 동기 완료를 전제함). PM이 Phase 1을 다시 열고, 새 설계가 승인되면 영향받는 구현과 목을 갱신해 다시 검증한다.
- **`MANUAL`** — `REDO` 한도에 도달했다. 원래 판정 `REDO`, 미해결 근거, 사람이 결정할 내용을 함께 반환한다.

PM은 `BOUNDARY_REVIEW.md`에 회차·판정·리비전과 `redo_count`를 기록한다. `redo_count`는 Phase 1 재승인과 구현 재생성을 마칠 때마다 1씩 오르고 리비전이 바뀌어도 유지된다. `MANUAL`이면 Phase 4로 넘기되 경계를 미해결로 보고하고, `Passes`와 설계 승인 기록은 바꾸지 않는다. 한도는 [반복 한도](../../PROTOCOL.md#반복-한도)를 따른다.

## Phase 4. 코드 리뷰, 통합과 테스트

1. **코드 리뷰** — 리더는 Phase 3 판정을 받은 후보에 [`code-review`](../code-review/SKILL.md)를 실행한다. 기준은 구현을 시작하기 전 커밋, head는 후보의 `implementation_rev`다. 리뷰어는 해당 모듈 `AGENTS.md`의 구현 규칙(가독성과 재사용 포함)을 기준으로 보고, 수정안은 요청하지 않는다. 판정은 [리뷰 최종 판정](../../PROTOCOL.md#판정)에 따라 처리한다.
   - **승인** — 테스트로 넘어간다.
   - **수정 권장** — 막지 않는다. 확정 발견을 `INTEGRATION_REPORT.md`의 후속 과제로 남긴다.
   - **수정 필요** — PM이 `high`·`critical` 확정 발견을 담당 구현자에게 `FIX`로 배정한다. 동작을 바꾸는 수정은 레드부터, 구조만 바꾸는 수정은 기존 테스트 재실행으로 근거를 남긴다. API·화면 동작이 바뀐 경계는 `boundary-verifier`가 다시 확인하고, 리뷰는 이전 `review_id`와 발견 ID를 연결해 다시 받는다. 같은 발견의 `FIX`는 [반복 한도](../../PROTOCOL.md#반복-한도)를 따르고, 한도에 도달하면 미해결 발견을 보고서에 남기고 사람이 결정한다.
   - **검토 미완료** — 마치지 못한 범위를 보고서에 남긴다.
2. PM은 Phase 3 판정, 리뷰 판정과 후보 리비전을 확인하고 `test-suite`를 단일 서브에이전트로 호출한다.
3. `test-suite`는 항목마다 `[ID]` 태그가 붙은 단위·API·E2E 테스트를 찾아 `test_steps`와 대조하고 같은 후보에서 실행한다. 요구사항 ID별 통과·실패·미실행, 환경, 명령, 근거와 목 사용 여부를 반환한다.
4. PM은 `INTEGRATION_REPORT.md`에 승인 계약·구현 리비전, 구현 범위, Phase 3 판정, 코드 리뷰의 `review_id`·최종 판정·후속 과제, 요구사항별 결과와 남은 문제를 쓴다. 요구사항별 결과는 `| \`<ID>\` | 통과·일부 확인·실패·미실행 | 근거 |` 표다. `MANUAL`은 근거와 함께 첨부하고 해당 경계를 미해결로 표시한다. 미해결 `high`·`critical` 발견이 걸린 요구사항은 `통과`로 판정하지 않는다.
5. PM은 `통과` 항목만 `Passes=true`로 바꾸고 `node .agents/scripts/check-traceability.mjs`를 실행한다. 실패하면 원인을 보고서에 남기고 `partial`로 반환한다.
