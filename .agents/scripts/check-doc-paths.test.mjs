// check-doc-paths.mjs 테스트. 실행: node --test .agents/scripts/
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "check-doc-paths.mjs");
const repos = [];
after(() => repos.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), "doc-paths-"));
  repos.push(dir);
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
  spawnSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

function check(dir) {
  const r = spawnSync(process.execPath, [script, "--root", dir], { encoding: "utf8" });
  return { code: r.status, out: r.stdout + r.stderr };
}

const serverCode = { "server/src/main/java/app/api/ApiError.java": "" };

test("링크와 코드 표기의 경로가 모두 있으면 통과한다", () => {
  const dir = repo({
    ...serverCode,
    "docs/PRD.md": "",
    "AGENTS.md": "[PRD](docs/PRD.md#개요) · `docs/PRD.md` · [외부](https://example.com)\n",
  });
  assert.equal(check(dir).code, 0);
});

test("없는 파일을 가리키는 마크다운 링크를 보고한다", () => {
  const dir = repo({ "AGENTS.md": "# 제목\n\n[아키텍처](docs/ARCHITECTURE.md)\n" });
  const r = check(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /AGENTS\.md:3: docs\/ARCHITECTURE\.md/);
});

test("코드 표기 안의 없는 경로를 보고한다", () => {
  const dir = repo({ "AGENTS.md": "`node scripts/missing.mjs`로 검사한다.\n" });
  const r = check(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /scripts\/missing\.mjs/);
});

test("구조 트리의 상대 경로는 문서 폴더 아래 실제 파일로 찾는다", () => {
  const dir = repo({
    ...serverCode,
    "server/AGENTS.md": "```text\nsrc/main/java/app/\n├── api/ApiError.java\n└── auth/Gone.java\n```\n",
  });
  const r = check(dir);
  assert.equal(r.code, 1);
  assert.doesNotMatch(r.out, /ApiError/);
  assert.match(r.out, /server\/AGENTS\.md:4: auth\/Gone\.java/);
});

test("gitignore된 생성 경로와 자리표시자, URL 경로, 미디어 타입은 건너뛴다", () => {
  const dir = repo({
    ".gitignore": "build/\n.env.local\n",
    "AGENTS.md": [
      "`java -jar build/libs/app.jar` · `.env.local`",
      "`docs/<slug>/README.md` · `/posts/abc` · `@/shared/ui/button` · `*.css.ts`",
      "`check | tool/version | status` 형식으로 쓴다.",
      "`text/plain` · `application/json` 응답은 오류로 본다.",
      "",
    ].join("\n"),
  });
  assert.equal(check(dir).code, 0);
});

test("디렉터리 전용 gitignore 패턴은 폴더가 없어도 건너뛴다", () => {
  const dir = repo({
    "web/.gitignore": "/.next/\n",
    "web/AGENTS.md": "`.next/`의 옛 타입은 `.next/dev/types/`에 남는다.\n",
  });
  assert.equal(check(dir).code, 0);
});

test("참고 자료 폴더의 문서는 검사하지 않는다", () => {
  const dir = repo({ "docs/references/vendor/guide.md": "[없음](nope.md)\n" });
  assert.equal(check(dir).code, 0);
});

test("예정 경로는 코드 표기에서만 건너뛰고 링크로 쓰면 보고한다", () => {
  const dir = repo({
    "frontend/AGENTS.md": "`src/shared/api/`와 `tests/e2e/`에 둔다.\n\n[API](src/shared/api/index.ts)\n",
  });
  const r = check(dir);
  assert.equal(r.code, 1);
  assert.doesNotMatch(r.out, /AGENTS\.md:1:/);
  assert.match(r.out, /frontend\/AGENTS\.md:3: src\/shared\/api\/index\.ts/);
});
