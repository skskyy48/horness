# 런타임 도구 대응

이 하네스는 Codex와 Claude Code에서 같은 스킬과 에이전트 원본을 사용한다. 스킬과 에이전트 지침에 적힌 도구 이름은 아래 표에 따라 실행 환경의 도구로 바꿔 읽는다.

## 원본과 생성 위치

| 대상 | 원본 | Codex | Claude Code |
|---|---|---|---|
| 스킬 | `.agents/skills/<name>/` | 같은 경로를 읽는다 | `.claude/skills/<name>` → 원본 심볼릭 링크. 지금은 서브에이전트 없이 진행하는 `single-layer-change`만 연결한다. |
| 에이전트 | `.agents/agents/<name>.md` | `.codex/agents/<name>.toml` (생성) | `.claude/agents/<name>.md` (생성) |
| 훅 스크립트 | `.agents/hooks/` | `.codex/hooks.json` | `.claude/settings.json` |

에이전트는 원본만 고친다. 수정 후 `node .agents/scripts/sync-agents.mjs`로 두 런타임의 정의를 생성하고, `--check`로 동기화 상태를 확인한다. 원본 frontmatter의 `codex_*` 값은 Codex에만, `claude_*` 값은 Claude Code에만 쓰인다. `runtimes`(쉼표로 구분한 `codex`, `claude`)로 생성할 런타임을 제한하며, 생략하면 둘 다 생성한다. 현재 `fullstack-feature`·`code-review`의 역할은 모두 `runtimes: codex`다. Claude Code에서도 쓰려면 `runtimes`를 지우고 `claude_tools`를 지정한 뒤 스킬을 링크한다.

## 도구 대응

| 지침의 이름 | Codex | Claude Code |
|---|---|---|
| 역할 생성 (`AgentTool`, `TeamCreate`) | `collaboration.spawn_agent({agent_type, task_name, fork_turns: "none", message})` | `Agent({subagent_type, description, prompt})`. 대화를 상속하는 `fork`는 쓰지 않는다. |
| 메시지 (`SendMessage`, `send_message`) | `collaboration.send_message({target, message})` | `SendMessage({to, message})`. 대상은 `Agent` 결과의 에이전트 ID다. |
| 유휴 역할 재호출 (`followup_task`) | `collaboration.followup_task` | 같은 에이전트에 `SendMessage`. 새 `Agent` 호출은 맥락 없이 시작한다. |
| 결과 대기 (`wait_agent`) | `collaboration.wait_agent` | 백그라운드 완료 알림을 기다린다. 다음 단계가 결과에 의존하면 `run_in_background: false`로 호출한다. |
| 역할 종료 (`close_agent`, `TeamDelete`) | `close_agent`, `TeamDelete` | 실행 중이면 `TaskStop`. 완료된 역할은 별도 정리가 없다. |
| 결과 반환 (`TaskResult`) | 서브에이전트 최종 응답 | 서브에이전트 최종 응답 |
| 사용자 비동기 알림 (`send_message_to_user_async`) | 해당 도구 | `PushNotification`이 있으면 사용하고, 없으면 최종 응답에 남긴다. |
| 동시 실행 설정 | `features.multi_agent_v2=true`, `agents.max_concurrent_threads_per_session=5` | 설정 없음. 한 응답에서 여러 `Agent`를 호출해 병렬로 실행한다. |

## Claude Code 제약

- 서브에이전트는 다른 서브에이전트를 만들 수 없다. 역할을 배정하는 에이전트는 배정 내용을 리더에게 반환하고, 리더가 그 호출만 수행한다.
- 서브에이전트끼리 메시지가 닿지 않으면 전달할 내용과 대상을 리더에게 반환하고 리더가 중계한다.
- 역할이 세션에 등록되지 않았으면 `general-purpose`에 해당 생성 파일(`.claude/agents/<name>.md`)을 읽고 따르게 한다.
- 도구 제한은 에이전트 frontmatter의 `tools`로 강제한다. Codex는 지침과 `[features]` 설정으로만 제한하며 샌드박스와 승인 정책은 부모 세션에서 상속한다.
