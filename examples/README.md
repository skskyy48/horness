# 실행 예시

하네스(`fullstack-feature`)로 기능 하나를 Phase 0부터 Phase 4까지 실제로 진행한 기록이다. 다른 프로젝트(야외 추리 게임 웹 서비스)에서 공개 게임 상세 기능을 만들 때 남은 산출물을 그대로 옮겼다. 코드와 테스트는 원본 저장소에 있으므로 이 폴더의 코드 경로 링크는 `원본 저장소` 표기로 남겼다.

| 파일 | Phase | 내용 |
|---|---|---|
| `requirements.json` | 0 | 요구사항 6개, PRD 수용 기준 연결, 설계 결정을 반영한 `test_steps`, 최종 `Passes` |
| `API.openapi.yaml`, `UI.md`, `DB.md`, `migration.sql` | 1 | 세 설계자의 산출물과 협의 결과 |
| `DESIGN_REVIEW.md` | 1 | 양방향 검토, 승인 파일의 SHA-256 |
| `BOUNDARY_REVIEW.md` | 2~3 | 엔드포인트 인계, 전체 경계 8개 기준, FIX 1회와 재검증, TDD 기록 |
| `FIX_CASE.md` | 3 | FIX 1건의 결함, 먼저 추가한 테스트, 수정 코드, 수정 전후 실행 결과 |
| `INTEGRATION_REPORT.md` | 4 | 요구사항별 판정, 실행 환경과 명령, 남은 검증 범위 |

`_workspace/features/` 밖에 두었기 때문에 요구사항 추적 검사 대상이 아니다.
