## 요약

<!-- 무엇을 왜 바꿨는지. 기능 작업이면 기록 폴더(_workspace/features/<slug>/)를 적는다. -->

-

## 검증

<!-- 실행한 명령과 결과를 적는다. 해당 없는 항목은 지우거나 이유를 적는다. -->

- [ ] 변경한 동작의 테스트를 먼저 실패시키고(레드) 통과시켰다(그린). 테스트 이름에 `[요구사항 ID]` 태그가 있다.
- [ ] `node .agents/scripts/check-traceability.mjs` 통과
- [ ] `git diff --check HEAD` 실행, 훅이 보고한 tsc·ESLint·에이전트 동기화·요구사항 추적·기능 기록·문서 경로 결과 확인
- [ ] 프런트엔드: `pnpm lint` · `pnpm typecheck` · `pnpm test:unit` · 필요하면 `pnpm test:e2e` (`frontend/`)
- [ ] 백엔드: `./gradlew test` (`backend/`)

## 문서

- [ ] API를 바꿨으면 `contracts/openapi.yaml`을 맞췄다.
- [ ] 동작·구조가 바뀌었으면 PRD·ARCHITECTURE·해당 AGENTS.md를 맞췄다.
- [ ] 에이전트를 바꿨으면 `.agents/agents/`만 고치고 `node .agents/scripts/sync-agents.mjs`를 실행했다.

## 남은 문제

<!-- 미검증 범위, 후속 작업. 없으면 "없음". -->
