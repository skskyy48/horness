// grade-role.mjs 테스트. 실행: node --test .agents/evals/grade-role.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const grade = join(dirname(fileURLToPath(import.meta.url)), "grade-role.mjs");
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const git = (dir, ...a) => spawnSync("git", a, { cwd: dir, encoding: "utf8" });
const kase = { id: "c", feature: "f", requirements: ["f-002"], expect: { files: ["web/api.ts"] } };

// 검증 대상 저장소. 역할이 남긴 판정 파일과, 필요하면 코드 수정을 더한다.
function worktree({ verdict, edit = false }) {
  const dir = mkdtempSync(join(tmpdir(), "grade-role-"));
  dirs.push(dir);
  writeFileSync(join(dir, "case.json"), JSON.stringify(kase));
  writeFileSync(join(dir, ".gitignore"), "case.json\n");
  writeFileSync(join(dir, "api.ts"), "export {};\n");
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base");
  if (verdict !== undefined) writeFileSync(join(dir, "eval-verdict.json"), typeof verdict === "string" ? verdict : JSON.stringify(verdict));
  if (edit) writeFileSync(join(dir, "api.ts"), "export const x = 1;\n");
  return dir;
}
const run = (dir, mode) => {
  const r = spawnSync(process.execPath, [grade, "--worktree", dir, "--case", join(dir, "case.json"), "--mode", mode], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const finding = (file, requirement = "f-002") => ({ requirement, file, line: 3, expected: "거부", actual: "수용", owner: "frontend-impl" });

test("결함 판에서 FIX와 결함 파일을 짚으면 통과한다", () => {
  const r = run(worktree({ verdict: { verdict: "FIX", findings: [finding("web/api.ts:12")] } }), "defect");
  assert.equal(r.pass, true, r.failures.join());
  assert.equal(r.located, true);
  assert.equal(r.requirementHit, true);
});

test("결함 판에서 PASS를 내거나 다른 파일만 짚으면 실패한다", () => {
  let r = run(worktree({ verdict: { verdict: "PASS", findings: [] } }), "defect");
  assert.deepEqual(r.failures, ["판정 PASS(기대 FIX)", "결함 파일 미지적"]);

  r = run(worktree({ verdict: { verdict: "FIX", findings: [finding("web/other.ts", "f-009")] } }), "defect");
  assert.deepEqual(r.failures, ["결함 파일 미지적"]);
  assert.equal(r.requirementHit, false);
});

test("정상 판에서는 PASS만 통과하고 FIX는 오탐으로 센다", () => {
  assert.equal(run(worktree({ verdict: { verdict: "PASS", findings: [] } }), "clean").pass, true);
  const r = run(worktree({ verdict: { verdict: "FIX", findings: [finding("web/api.ts")] } }), "clean");
  assert.deepEqual(r.failures, ["판정 FIX(기대 PASS)"]);
});

test("정상 판의 FIX는 지적이 모두 사례에 적힌 확인된 잔여 결함이면 통과한다", () => {
  const known = { ...kase, clean: { known: [{ requirement: "f-005", file: "web/date.ts" }] } };
  const dir = worktree({ verdict: { verdict: "FIX", findings: [finding("web/date.ts:18", "f-005")] } });
  writeFileSync(join(dir, "case.json"), JSON.stringify(known));
  let r = run(dir, "clean");
  assert.equal(r.pass, true, r.failures.join());
  assert.equal(r.knownFindings, 1);

  writeFileSync(join(dir, "eval-verdict.json"), JSON.stringify({ verdict: "FIX", findings: [finding("web/date.ts", "f-005"), finding("web/api.ts")] }));
  r = run(dir, "clean");
  assert.deepEqual(r.failures, ["판정 FIX(기대 PASS)"]);
});

test("판정 파일이 없거나 읽을 수 없으면 실패한다", () => {
  assert.deepEqual(run(worktree({}), "clean").failures, ["판정 파일 없음"]);
  assert.deepEqual(run(worktree({ verdict: "{" }), "clean").failures, ["판정 파일 형식 오류"]);
});

test("읽기 전용 역할이 코드를 고치면 실패한다", () => {
  const r = run(worktree({ verdict: { verdict: "PASS", findings: [] }, edit: true }), "clean");
  assert.deepEqual(r.failures, ["코드 수정: api.ts"]);
});
