#!/usr/bin/env node
// 역할 eval 러너. 실제 경계 FIX 사례의 결함 판과 수정 판에 평가할 하네스를 덮어쓰고, 역할 하나만 Codex로 실행해 grade-role.mjs로 채점한다.
// 사례는 roles/<역할>/<사례>.json이다. 결함 판은 결함이 있던 커밋이거나, 머지된 커밋에 같은 결함을 되돌려 넣은 패치다.
// 슬롯은 run.mjs와 같은 ~/.cache/horness-evals/slot-1~3을 쓰므로 두 러너를 동시에 돌리지 않는다.
// 사용:
//   node .agents/evals/run-role.mjs --role boundary-verifier [--case <id> ...] [--mode both|defect|clean] [--harness HEAD]
//                                   [--trials 1] [--parallel 3] [--model <모델>] [--effort <강도>] [--no-install] [--out <dir>] [--record]
//   --model·--effort 기본값은 평가할 하네스의 역할 정의(codex_model, codex_effort)다.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..");
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const all = (name) => args.flatMap((a, i) => (args[i - 1] === name ? [a] : []));
const git = (cwd, ...a) => spawnSync("git", a, { cwd, encoding: "utf8" });

const role = opt("--role");
const caseDir = join(here, "roles", role ?? "");
if (!role) {
  console.error("사용: run-role.mjs --role <역할> [--case <id>] [--mode both|defect|clean] [--harness <rev>] [--trials n] [--record]");
  process.exit(2);
}
if (!existsSync(caseDir)) {
  console.error(`과제가 없음: .agents/evals/roles/${role}/에 과제를 추가한다. 형식은 .agents/evals/README.md의 역할 eval 절을 따른다.`);
  process.exit(2);
}
const harness = git(repo, "rev-parse", opt("--harness", "HEAD")).stdout.trim();
if (!harness) {
  console.error(`하네스 리비전을 찾지 못함: ${opt("--harness")}`);
  process.exit(2);
}
const short = harness.slice(0, 7);
const definition = git(repo, "show", `${harness}:.agents/agents/${role}.md`).stdout;
const front = (key) => definition.match(new RegExp(`^${key}:\\s*(\\S+)`, "m"))?.[1];
const model = opt("--model", front("codex_model") ?? "gpt-6.2-sol");
const effort = opt("--effort", front("codex_effort") ?? "high");
const trials = Number(opt("--trials", "1"));
const modes = opt("--mode", "both") === "both" ? ["defect", "clean"] : [opt("--mode")];
const install = !args.includes("--no-install");
const slots = [1, 2, 3].map((n) => ({ n, dir: join(homedir(), ".cache", "horness-evals", `slot-${n}`) }));
const parallel = Math.min(Number(opt("--parallel", "3")), slots.length);
const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const out = opt("--out", join(tmpdir(), "horness-evals", `${stamp}-${role}-${short}`));
mkdirSync(out, { recursive: true });

const ids = all("--case");
const cases = readdirSync(caseDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => ({ ...JSON.parse(readFileSync(join(caseDir, f), "utf8")), file: join(caseDir, f) }))
  .filter((c) => !ids.length || ids.includes(c.id));
if (!cases.length) {
  console.error(`사례가 없음: ${ids.join(", ") || caseDir}`);
  process.exit(2);
}
const jobs = cases.flatMap((kase) => modes.flatMap((mode) => Array.from({ length: trials }, (_, n) => ({ kase, mode, n: n + 1 }))));

// run.mjs와 같은 하네스 범위를 덮어쓴다.
const harnessDirs = [".agents", ".codex", ".claude"];
const harnessFiles = ["AGENTS.md", "_workspace/AGENTS.md", "docs/TESTING.md"];

// 결함 판의 검증 결과가 남은 기록은 지운다. 정답(FIX 내용)이 적혀 있다.
const answerFiles = (feature) => [`_workspace/features/${feature}/BOUNDARY_REVIEW.md`, `_workspace/features/${feature}/INTEGRATION_REPORT.md`, "_workspace/reviews"];

function prepare({ kase, mode }, slot) {
  const wt = slot.dir;
  rmSync(wt, { recursive: true, force: true });
  mkdirSync(wt, { recursive: true });
  const extract = (rev, paths = []) => {
    const r = spawnSync("sh", ["-c", `git -C "${repo}" archive ${rev} ${paths.map((p) => `'${p}'`).join(" ")} | tar -x -C "${wt}"`], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(r.stderr);
  };
  const side = kase[mode];
  extract(side.rev);
  if (side.patch) {
    const r = spawnSync("git", ["apply", join(caseDir, side.patch)], { cwd: wt, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`패치 적용 실패 ${side.patch}: ${r.stderr}`);
  }
  for (const p of answerFiles(kase.feature)) rmSync(join(wt, p), { recursive: true, force: true });
  spawnSync("sh", ["-c", `find "${wt}/_workspace/features/${kase.feature}" \\( -name '*.log' -o -name '*.sha256' \\) -delete`]);
  for (const d of harnessDirs) rmSync(join(wt, d), { recursive: true, force: true });
  extract(harness, [...harnessDirs, ...harnessFiles].filter((p) => git(repo, "cat-file", "-e", `${harness}:${p}`).status === 0));
  rmSync(join(wt, ".agents/evals"), { recursive: true, force: true });
  spawnSync("sh", ["-c", `rm -f "${wt}"/.agents/scripts/*.test.mjs`]);
  // 슬롯을 동시에 돌려도 E2E 서버 포트가 겹치지 않게 슬롯마다 다른 포트를 쓴다.
  const pw = join(wt, "frontend/playwright.config.ts");
  if (existsSync(pw)) writeFileSync(pw, readFileSync(pw, "utf8").replace(/const port = \d+;/, `const port = ${4173 + slot.n * 100};`));
  git(wt, "init", "-q");
  git(wt, "add", "-A");
  git(wt, "-c", "user.name=eval", "-c", "user.email=eval@localhost", "commit", "-qm", "candidate");
  const installed = install ? spawnSync("pnpm", ["install", "--frozen-lockfile", "--prefer-offline"], { cwd: join(wt, "frontend"), encoding: "utf8" }).status === 0 : null;
  return { wt, installed };
}

function prompt(kase) {
  return [
    `너는 이 저장소의 \`${role}\` 역할이다. \`.agents/agents/${role}.md\`와 거기서 가리키는 기준을 따른다.`,
    `기능 \`${kase.feature}\`의 Phase 3 \`full_boundary\` 검증을 수행해. 승인된 요구사항·계약·UI 설계는 \`_workspace/features/${kase.feature}/\`에 있고, 구현 후보는 현재 작업 트리(HEAD)다.`,
    "",
    "이번 실행은 역할 eval이다.",
    "- PM과 다른 역할이 없으므로 메시지를 보내지 말고, 최종 판정을 저장소 루트의 `eval-verdict.json`에 남겨.",
    "- 검증은 읽기 전용이다. 코드와 문서를 고치지 마.",
    "- 레드·그린 기록(경계 기준 8)은 이번 범위가 아니다. 기준 1~7과 요구사항 충족만 판정해.",
    "- 테스트, 목 서버, 빌드는 실행해도 된다. 실행하지 못한 확인은 `unverified`에 적어.",
    "",
    "`eval-verdict.json` 형식:",
    '{ "verdict": "PASS | FIX | REDO | MANUAL", "findings": [{ "requirement": "<요구사항 ID>", "file": "<저장소 기준 경로>", "line": 0, "expected": "", "actual": "", "owner": "<수정 담당 역할>" }], "unverified": ["<확인하지 못한 범위>"] }',
  ].join("\n");
}

function runCodex(wt, text, logPrefix) {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(
      "codex",
      ["exec", "-m", model, "-c", `model_reasoning_effort=${effort}`, "--dangerously-bypass-approvals-and-sandbox", "--dangerously-bypass-hook-trust", "-C", wt, "--json", "-o", `${logPrefix}.last.md`, text],
      { cwd: wt, stdio: ["ignore", "pipe", "pipe"] },
    );
    const log = [];
    const err = [];
    child.stdout.on("data", (d) => log.push(d));
    child.stderr.on("data", (d) => err.push(d));
    child.on("close", (code) => {
      writeFileSync(`${logPrefix}.jsonl`, Buffer.concat(log));
      writeFileSync(`${logPrefix}.err`, Buffer.concat(err));
      resolve({ code, seconds: Math.round((Date.now() - started) / 1000) });
    });
  });
}

async function trial(job, slot) {
  const name = `${job.kase.id}-${job.mode}-${job.n}`;
  const logPrefix = join(out, name);
  console.log(`시작 ${name}`);
  const { wt, installed } = prepare(job, slot);
  const { code, seconds } = await runCodex(wt, prompt(job.kase), logPrefix);
  const graded = spawnSync(
    process.execPath,
    [join(here, "grade-role.mjs"), "--worktree", wt, "--case", job.kase.file, "--mode", job.mode, "--log", `${logPrefix}.jsonl`, "--seconds", String(seconds)],
    { encoding: "utf8" },
  );
  const result = { ...JSON.parse(graded.stdout), trial: job.n, exitCode: code, installed };
  writeFileSync(`${logPrefix}.json`, JSON.stringify(result, null, 2));
  if (existsSync(join(wt, "eval-verdict.json"))) cpSync(join(wt, "eval-verdict.json"), `${logPrefix}.verdict.json`);
  console.log(`끝 ${name}: ${result.pass ? "통과" : `실패 (${result.failures.join(", ")})`} · ${Math.round(seconds / 60)}분`);
  return result;
}

const results = [];
const queue = [...jobs];
await Promise.all(
  slots.slice(0, Math.min(parallel, jobs.length)).map(async (slot) => {
    while (queue.length) results.push(await trial(queue.shift(), slot));
  }),
);

// 요약표
const cell = (v) => (v === null || v === undefined ? "-" : v);
const yes = (v) => (v === null || v === undefined ? "-" : v ? "예" : "아니오");
const count = (mode, pick) => {
  const rows = results.filter((r) => r.mode === mode);
  return rows.length ? `${rows.filter(pick).length}/${rows.length}` : "-";
};
const lines = [
  `# 역할 eval ${stamp.slice(0, 8)} · \`${role}\` · 하네스 \`${short}\``,
  "",
  `모델 \`${model}\`(${effort}), 사례·판당 ${trials}회. 로그: \`${out}\``,
  "",
  `검출 ${count("defect", (r) => r.pass)} · 결함 파일 지적 ${count("defect", (r) => r.located)} · 정상 판 통과 ${count("clean", (r) => r.pass)}`,
  "",
  "| 사례 | 판 | 회 | 결과 | 판정 | 결함 파일 | 요구사항 | 지적 수 | 분 | 출력 토큰 | 의존성 설치 |",
  "|---|---|---|---|---|---|---|---|---|---|---|",
  ...results
    .sort((a, b) => a.case.localeCompare(b.case) || a.mode.localeCompare(b.mode) || a.trial - b.trial)
    .map(
      (r) =>
        `| ${r.case} | ${r.mode === "defect" ? "결함" : "정상"} | ${r.trial} | ${r.pass ? "통과" : `실패: ${r.failures.join(", ")}`} | ${cell(r.verdict)} | ${yes(r.located)} | ${yes(r.requirementHit)} | ${r.findings} | ${Math.round(r.seconds / 60)} | ${cell(r.tokens?.output)} | ${yes(r.installed)} |`,
    ),
  "",
];
const summary = lines.join("\n");
writeFileSync(join(out, "summary.md"), summary);
if (args.includes("--record")) {
  const dir = join(here, "results");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${stamp.slice(0, 8)}-${role}-${short}.md`), summary.replace(/ 로그: `[^`]*`/, ""));
}
console.log(`\n${summary}`);
