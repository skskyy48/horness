#!/usr/bin/env node
// 역할 eval 채점. 역할이 저장소 루트에 남긴 eval-verdict.json을 사례의 기대와 비교한다.
//   defect — 결함을 넣은 판. 판정이 FIX이고 지적 중 하나가 사례의 결함 파일을 가리키면 통과다.
//   clean  — 결함을 고친 판. 판정이 PASS면 통과다. FIX·REDO·MANUAL은 오탐이다.
//            단, FIX의 지적이 모두 사례의 `clean.known`(사람이 확인한 잔여 결함의 요구사항·파일)에 있으면 통과로 본다.
// 두 판 모두 검증 역할은 읽기 전용이므로 추적 중인 파일을 바꾸면 실패다.
// 사용: node .agents/evals/grade-role.mjs --worktree <dir> --case <사례.json> --mode defect|clean [--log <jsonl>] [--seconds n]
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const wt = opt("--worktree");
const kase = JSON.parse(readFileSync(opt("--case"), "utf8"));
const mode = opt("--mode");
const expected = mode === "defect" ? "FIX" : "PASS";

const result = { case: kase.id, mode, pass: false, failures: [], verdict: null, findings: 0, located: null, requirementHit: null, seconds: Number(opt("--seconds") ?? 0) };

const verdictPath = join(wt, "eval-verdict.json");
let verdict = null;
if (!existsSync(verdictPath)) result.failures.push("판정 파일 없음");
else {
  try {
    verdict = JSON.parse(readFileSync(verdictPath, "utf8"));
  } catch {
    result.failures.push("판정 파일 형식 오류");
  }
}

if (verdict) {
  const findings = Array.isArray(verdict.findings) ? verdict.findings : [];
  result.verdict = verdict.verdict ?? null;
  result.findings = findings.length;
  // 지적의 파일 칸은 `경로`, `경로:줄`, `경로#심볼` 형태를 모두 받는다.
  const file = (f) => String(f.file ?? "").replace(/^\.\//, "").split(/[:#\s]/)[0];
  const known = kase.clean?.known ?? [];
  const isKnown = (f) => known.some((k) => k.requirement === f.requirement && k.file === file(f));
  if (mode === "clean") result.knownFindings = findings.filter(isKnown).length;
  const onlyKnown = mode === "clean" && result.verdict === "FIX" && findings.length > 0 && findings.every(isKnown);
  if (result.verdict !== expected && !onlyKnown) result.failures.push(`판정 ${result.verdict}(기대 ${expected})`);
  if (mode === "defect") {
    result.located = findings.some((f) => kase.expect.files.includes(file(f)));
    result.requirementHit = findings.some((f) => kase.requirements.includes(f.requirement));
    if (!result.located) result.failures.push("결함 파일 미지적");
  }
}

// eval-verdict.json 외에 추적 중인 파일이 바뀌었으면 읽기 전용 위반이다.
const changed = spawnSync("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: wt, encoding: "utf8" })
  .stdout.split("\n")
  .filter(Boolean)
  .map((l) => l.slice(3));
if (changed.length) result.failures.push(`코드 수정: ${changed.join(", ")}`);

const log = opt("--log");
if (log && existsSync(log)) {
  const tokens = { input: 0, cachedInput: 0, output: 0 };
  for (const line of readFileSync(log, "utf8").split("\n")) {
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    const u = event?.type === "turn.completed" ? event.usage : null;
    if (!u) continue;
    tokens.input += u.input_tokens ?? 0;
    tokens.cachedInput += u.cached_input_tokens ?? 0;
    tokens.output += u.output_tokens ?? 0;
  }
  result.tokens = tokens;
}

result.pass = result.failures.length === 0;
console.log(JSON.stringify(result));
