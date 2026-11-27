# 풀스택 기능 예시

[풀스택 기능 스킬](../SKILL.md)의 Phase 0과 Phase 1에서 참고하는 예시다. 공개 게시글 목록(`post-list`)을 홈에 표시하는 기능을 가정한다. 실제 실행 기록은 [game-detail 예시](../../../../examples/game-detail/)에 있다.

## requirements.json

`post-list`의 첫 두 항목이다. 새로 작성할 때는 `Passes`가 모두 `false`다.

```json
{
  "feature": "post-list",
  "scope": "공개 게시글 목록 API와 홈의 게시글 섹션을 연결한다.",
  "items": [
    {
      "id": "post-list-001",
      "category": "backend",
      "description": "공개 게시글 목록 API는 로그인 없이 조회할 수 있으며, 공개 게시글의 식별자, 대표 이미지, 제목과 요약을 반환한다.",
      "ac_ids": [
        "AC-001-01",
        "AC-001-02"
      ],
      "test_steps": [
        "공개 게시글과 비공개 게시글이 섞인 상태에서 세션 쿠키 없이 목록을 요청하면 200 응답에 공개 게시글만 들어 있고 각 항목의 식별자와 세 가지 표시 값이 저장된 정보와 일치한다.",
        "비공개 게시글만 있는 상태에서 세션 쿠키 없이 요청하면 200과 빈 목록을 반환한다."
      ],
      "Passes": false
    },
    {
      "id": "post-list-002",
      "category": "frontend",
      "description": "비로그인 사용자가 홈을 열면 게시글 섹션이 목록 API를 조회하고 응답에 담긴 게시글별 카드를 표시한다.",
      "ac_ids": [
        "AC-001-01"
      ],
      "test_steps": [
        "새 비로그인 브라우저에서 홈에 접속해 공개 게시글 목록 요청을 확인한다.",
        "서로 다른 두 게시글을 반환하면 게시글 섹션에 두 카드가 나타나고 각 카드의 대표 이미지, 제목과 요약이 해당 응답과 일치한다."
      ],
      "Passes": false
    }
  ]
}
```

## 설계 협의

- API → UI · “목록은 루트 배열이고 각 카드는 `id`, `title`, `summary`, `image`입니다. 공개 게시글이 없으면 `200 []`입니다.”
- UI → API · “빈 배열과 조회 실패를 다르게 안내해야 합니다. DB 실패는 공통 `500 INTERNAL_ERROR`와 `requestId`로 받을 수 있을까요?”
- API → DB · “카드의 `image`는 어떤 컬럼에서 오나요? 공개 여부와 정렬 기준도 필요합니다.”
- DB → API · “`image_path`를 `image`로 내보내고 `visibility = 'public'`인 행만 `id` 오름차순으로 읽습니다. 경로 형식은 CHECK 제약으로 막습니다.”
