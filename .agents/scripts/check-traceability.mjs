#!/usr/bin/env node
// 요구사항 → 수용 기준 → 테스트 → 통합 판정의 추적을 검사한다.
//   1. _workspace/features/<slug>/requirements.json의 형식과 ID
//   2. ac_ids가 docs/PRD.md의 AC를 가리키는지
//   3. 테스트 이름의 [요구사항 ID] 태그가 실제 항목을 가리키는지
//      태그는 test()/it()/describe() 제목이나 @DisplayName 안에 있을 때만 인정한다.
//      .skip/.todo/.fixme와 주석 속 태그는 세지 않는다.
//   4. Passes=true이거나 통합 보고서가 있는 기능의 항목에 태그된 테스트가 있는지
//   5. INTEGRATION_REPORT.md의 판정(통과)과 Passes가 일치하는지
// 이 검사는 ID 연결의 누락을 찾는 보조 검사다. 테스트의 유효성과 실행 성공은
// 테스트 실행 결과로 따로 확인한다.
// 사용: node .agents/scripts/check-traceability.mjs
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const featuresDir = join(root, "_workspace", "features");
const testRoots = ["frontend/tests", "frontend/src", "backend/src/test"];
const testFile = /(\.test\.[cm]?[jt]sx?|\.spec\.[cm]?[jt]sx?|\.stories\.[cm]?[jt]sx?|Test\.java)$/;
const errors = [];
const fail = (msg) => errors.push(msg);
const rel = (p) => relative(root, p);

// PRD의 수용 기준 ID
const prd = readFileSync(join(root, "docs", "PRD.md"), "utf8");
const acIds = new Set([...prd.matchAll(/^#### (AC-\d{3}-\d{2})\./gm)].map((m) => m[1]));

// 테스트 이름 안의 [id] 태그
const tagId = /\[([a-z0-9]+(?:-[a-z0-9]+)*-\d{3})\]/g;
const testTitle = /(?:\b(?:test|it|describe)(?:\.(?:only|serial|parallel|describe))*\(\s*|@DisplayName\(\s*)(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (testFile.test(name)) out.push(p);
  }
  return out;
}
const tags = new Map(); // id -> [file]
for (const file of testRoots.flatMap((d) => walk(join(root, d)))) {
  const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  for (const title of code.matchAll(testTitle)) {
    for (const m of title[2].matchAll(tagId)) {
      if (!tags.has(m[1])) tags.set(m[1], new Set());
      tags.get(m[1]).add(rel(file));
    }
  }
}

// 통합 보고서의 요구사항 행: | `id` | 판정 | ...
function reportVerdicts(file) {
  const verdicts = new Map();
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const cells = line.split("|").map((c) => c.trim().replace(/`/g, ""));
    if (cells.length < 4) continue;
    if (/^[a-z0-9-]+-\d{3}$/.test(cells[1])) verdicts.set(cells[1], cells[2]);
  }
  return verdicts;
}

const known = new Set();
const features = existsSync(featuresDir) ? readdirSync(featuresDir).filter((d) => statSync(join(featuresDir, d)).isDirectory()) : [];
let itemCount = 0;

for (const slug of features) {
  const dir = join(featuresDir, slug);
  const reqPath = join(dir, "requirements.json");
  if (!existsSync(reqPath)) continue;
  const where = rel(reqPath);
  let req;
  try {
    req = JSON.parse(readFileSync(reqPath, "utf8"));
  } catch (e) {
    fail(`${where}: JSON 파싱 실패 (${e.message})`);
    continue;
  }
  if (req.feature !== slug) fail(`${where}: feature "${req.feature}"가 폴더명 "${slug}"와 다르다`);
  if (typeof req.scope !== "string" || !req.scope) fail(`${where}: scope가 없다`);
  if (!Array.isArray(req.items) || !req.items.length) {
    fail(`${where}: items가 비어 있다`);
    continue;
  }

  const reportPath = join(dir, "INTEGRATION_REPORT.md");
  const verdicts = existsSync(reportPath) ? reportVerdicts(reportPath) : null;

  for (const item of req.items) {
    itemCount++;
    const id = item.id;
    const at = `${where} ${id ?? "(id 없음)"}`;
    if (!new RegExp(`^${slug}-\\d{3}$`).test(id ?? "")) fail(`${at}: id는 ${slug}-NNN 형식이어야 한다`);
    if (known.has(id)) fail(`${at}: 중복 id`);
    known.add(id);
    for (const key of ["category", "description"]) if (typeof item[key] !== "string" || !item[key]) fail(`${at}: ${key}가 없다`);
    if (!Array.isArray(item.test_steps) || !item.test_steps.length) fail(`${at}: test_steps가 비어 있다`);
    if (typeof item.Passes !== "boolean") fail(`${at}: Passes는 불리언이어야 한다`);
    if (!Array.isArray(item.ac_ids)) fail(`${at}: ac_ids 배열이 없다 (PRD에 해당 AC가 없으면 빈 배열)`);
    else for (const ac of item.ac_ids) if (!acIds.has(ac)) fail(`${at}: ${ac}가 docs/PRD.md에 없다`);

    const tested = tags.has(id);
    if ((item.Passes || verdicts) && !tested) fail(`${at}: 테스트 이름에 [${id}] 태그가 없다`);
    if (item.Passes && !verdicts) fail(`${at}: Passes=true인데 INTEGRATION_REPORT.md가 없다`);
    if (verdicts) {
      const v = verdicts.get(id);
      if (v === undefined) fail(`${at}: INTEGRATION_REPORT.md에 판정 행이 없다`);
      else if ((v === "통과") !== item.Passes) fail(`${at}: 보고서 판정 "${v}"와 Passes=${item.Passes}가 맞지 않는다`);
    }
  }
}

for (const [id, files] of tags) {
  if (!known.has(id)) fail(`${[...files].join(", ")}: [${id}]는 requirements.json에 없는 항목이다`);
}

if (errors.length) {
  console.error(`추적 검사 실패 ${errors.length}건\n` + errors.map((e) => `- ${e}`).join("\n"));
  process.exit(1);
}
console.log(`추적 검사 통과: 기능 ${features.length}개, 요구사항 ${itemCount}개, 태그된 요구사항 ${[...tags.keys()].filter((t) => known.has(t)).length}개`);
