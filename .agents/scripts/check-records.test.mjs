// check-records.mjs 테스트. 실행: node --test .agents/scripts/check-records.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "check-records.mjs");
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const write = (dir, files) => {
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
};
const repo = (files) => {
  const dir = mkdtempSync(join(tmpdir(), "check-records-"));
  dirs.push(dir);
  write(dir, files);
  return dir;
};
const run = (dir) => {
  const r = spawnSync(process.execPath, [script, "--root", dir], { encoding: "utf8" });
  return { code: r.status, out: r.stdout + r.stderr };
};

const design = "# 설계 검토\n\n상태: APPROVED\n\n## 수정 대상\n\n| 요구사항 ID | 파일#심볼 | 구분 | 이유 |\n|---|---|---|---|\n| a-001 | `web/a.ts` | 기존 | - |\n";
const coverage = "## 수정 범위와 커버리지\n\n수정 대상 검사 통과 (diff, 대상 1개, 경고 0건)\n\n| 파일 | 바뀐 실행 줄 | 덮임 | 안 덮인 줄 |\n|---|---|---|---|\n| `web/a.ts` | 2 | 2 | - |\n";
const reviewLink = "코드 리뷰 `a-1234567` · **승인**. [리뷰 결과](../../reviews/a-1234567/REVIEW_REPORT.md)\n";
const feature = (slug, integration, extra = {}) => ({
  [`_workspace/features/${slug}/DESIGN_REVIEW.md`]: design,
  [`_workspace/features/${slug}/INTEGRATION_REPORT.md`]: integration,
  ...extra,
});
const reviewFile = { "_workspace/reviews/a-1234567/REVIEW_REPORT.md": "# 리뷰\n" };

test("리뷰 보고서 링크와 커버리지 절이 있으면 통과한다", () => {
  const dir = repo(feature("a", `# 통합\n\n${reviewLink}\n${coverage}`, reviewFile));
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /기능 기록 검사 통과: 대상 1개/);
});

test("리뷰 보고서 링크가 없거나 가리키는 파일이 없으면 실패한다", () => {
  let r = run(repo(feature("a", `# 통합\n\n코드 리뷰는 리더 자체 검토로 대신했다.\n\n${coverage}`)));
  assert.equal(r.code, 1);
  assert.match(r.out, /a: 코드 리뷰 보고서 링크가 없음/);

  r = run(repo(feature("a", `# 통합\n\n${reviewLink}\n${coverage}`)));
  assert.equal(r.code, 1);
  assert.match(r.out, /a: 리뷰 보고서가 없음: _workspace\/reviews\/a-1234567\/REVIEW_REPORT\.md/);
});

test("수정 범위와 커버리지 절이 없거나 비어 있으면 실패한다", () => {
  let r = run(repo(feature("a", `# 통합\n\n${reviewLink}`, reviewFile)));
  assert.equal(r.code, 1);
  assert.match(r.out, /a: `## 수정 범위와 커버리지` 절이 없음/);

  r = run(repo(feature("a", `# 통합\n\n${reviewLink}\n## 수정 범위와 커버리지\n\n## 요구사항별 결과\n`, reviewFile)));
  assert.equal(r.code, 1);
  assert.match(r.out, /a: `## 수정 범위와 커버리지` 절이 비어 있음/);
});

test("수정 대상 표가 없는 이전 기능과 통합 전 기능은 검사하지 않는다", () => {
  const dir = repo({
    "_workspace/features/old/DESIGN_REVIEW.md": "# 설계 검토\n\n상태: APPROVED\n",
    "_workspace/features/old/INTEGRATION_REPORT.md": "# 통합\n",
    "_workspace/features/wip/DESIGN_REVIEW.md": design,
  });
  const r = run(dir);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /대상 0개/);
});

test("기준 파일에 적힌 항목만 예외로 두고 경고로 알린다", () => {
  const dir = repo({
    ...feature("a", "# 통합\n\n코드 리뷰는 리더 자체 검토로 대신했다.\n"),
    ".agents/scripts/records-baseline.json": JSON.stringify({ a: ["coverage"] }),
  });
  const r = run(dir);
  assert.equal(r.code, 1);
  assert.match(r.out, /경고: a: 기준 파일 예외 \(coverage\)/);
  assert.match(r.out, /a: 코드 리뷰 보고서 링크가 없음/);
  assert.doesNotMatch(r.out, /실패: a: `## 수정 범위와 커버리지`/);
});
