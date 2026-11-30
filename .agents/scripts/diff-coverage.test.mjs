// diff-coverage.mjs 테스트. 실행: node --test .agents/scripts/diff-coverage.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "diff-coverage.mjs");
const repos = [];
after(() => repos.forEach((d) => rmSync(d, { recursive: true, force: true })));

const git = (dir, ...a) => spawnSync("git", a, { cwd: dir, encoding: "utf8" });
const write = (dir, files) => {
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
};
const lines = (n) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join("\n") + "\n";

// 기준 커밋 뒤에 프런트 파일의 2~4행, 백엔드 파일의 3행을 바꾼 저장소.
function repo() {
  const dir = mkdtempSync(join(tmpdir(), "diff-cov-"));
  repos.push(dir);
  git(dir, "init", "-q");
  write(dir, {
    "frontend/src/shared/api/play.ts": lines(6),
    "frontend/src/shared/ui/button.stories.tsx": lines(3),
    "backend/src/main/java/com/example/backend/post/Rules.java": lines(5),
    "docs/README.md": "a\n",
  });
  git(dir, "add", "-A");
  git(dir, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base");
  write(dir, {
    "frontend/src/shared/api/play.ts": "line 1\nchanged 2\nchanged 3\nchanged 4\nline 5\nline 6\n",
    "frontend/src/shared/ui/button.stories.tsx": "changed\nline 2\nline 3\n",
    "backend/src/main/java/com/example/backend/post/Rules.java": "line 1\nline 2\nchanged 3\nline 4\nline 5\n",
    "docs/README.md": "b\n",
  });
  return dir;
}

// 2행만 실행됨, 3행은 실행 안 됨, 4행은 실행 줄이 아님(주석 등).
const lcov = (path) => `TN:\nSF:${path}\nDA:1,1\nDA:2,3\nDA:3,0\nDA:5,1\nend_of_record\n`;
const jacoco = `<?xml version="1.0"?><report name="backend"><package name="com/example/backend/post"><sourcefile name="Rules.java"><line nr="3" mi="2" ci="0" mb="0" cb="0"/><line nr="4" mi="0" ci="1" mb="0" cb="0"/></sourcefile></package></report>`;

const run = (dir, ...a) => {
  const r = spawnSync(process.execPath, [script, "--root", dir, "--base", "HEAD", ...a], { encoding: "utf8" });
  return { code: r.status, out: r.stdout + r.stderr };
};

test("프런트 lcov와 백엔드 JaCoCo로 바뀐 실행 줄의 커버리지를 표로 낸다", () => {
  const dir = repo();
  write(dir, {
    "frontend/coverage/lcov.info": lcov("src/shared/api/play.ts"),
    "backend/build/reports/jacoco/test/jacocoTestReport.xml": jacoco,
  });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /\| `frontend\/src\/shared\/api\/play\.ts` \| 2 \| 1 \| 3 \|/);
  assert.match(r.out, /\| `backend\/src\/main\/java\/com\/example\/backend\/post\/Rules\.java` \| 1 \| 0 \| 3 \|/);
  assert.match(r.out, /합계: 바뀐 실행 줄 3개 중 1개 덮임 \(33%\)/);
  assert.doesNotMatch(r.out, /stories|README/);
});

test("절대 경로로 기록된 lcov도 저장소 경로로 맞춘다", () => {
  const dir = repo();
  write(dir, { "frontend/coverage/lcov.info": lcov(join(dir, "frontend/src/shared/api/play.ts")) });
  const r = run(dir, "--area", "frontend");
  assert.match(r.out, /\| `frontend\/src\/shared\/api\/play\.ts` \| 2 \| 1 \| 3 \|/);
});

test("리포트가 없는 영역은 건너뛰었다고 알리고 실패하지 않는다", () => {
  const dir = repo();
  const r = run(dir);
  assert.equal(r.code, 0);
  assert.match(r.out, /frontend: 리포트 없음/);
  assert.match(r.out, /backend: 리포트 없음/);
});

test("리포트에 없는 바뀐 파일은 실행 줄을 알 수 없다고 표시한다", () => {
  const dir = repo();
  write(dir, { "frontend/coverage/lcov.info": "TN:\nend_of_record\n" });
  const r = run(dir, "--area", "frontend");
  assert.match(r.out, /\| `frontend\/src\/shared\/api\/play\.ts` \| 리포트에 없음 \|/);
});

test("--summary 경로에 같은 표를 덧붙인다", () => {
  const dir = repo();
  write(dir, { "frontend/coverage/lcov.info": lcov("src/shared/api/play.ts") });
  const summary = join(dir, "summary.md");
  writeFileSync(summary, "이전 내용\n");
  run(dir, "--area", "frontend", "--summary", summary);
  const text = spawnSync("cat", [summary], { encoding: "utf8" }).stdout;
  assert.match(text, /^이전 내용\n/);
  assert.match(text, /## 바뀐 줄 커버리지 \(frontend\)/);
});
