#!/usr/bin/env node
// 통합까지 끝난 기능 기록이 풀스택 기능 스킬의 필수 단계를 남겼는지 검사한다.
// 대상: `DESIGN_REVIEW.md`에 `## 수정 대상` 표가 있고 `INTEGRATION_REPORT.md`가 있는 기능.
//   review   — 통합 보고서가 `_workspace/reviews/<review_id>/REVIEW_REPORT.md`를 링크하고 그 파일이 있다.
//   coverage — 통합 보고서에 내용이 있는 `## 수정 범위와 커버리지` 절이 있다.
// 이 검사 이전에 머지된 기능의 누락은 records-baseline.json에 `{ "<slug>": ["review", "coverage"] }`로 적어 경고로만 알린다.
// 사용: node .agents/scripts/check-records.mjs [--root <저장소>]
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const i = args.indexOf("--root");
const root = i >= 0 ? args[i + 1] : join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const featuresDir = join(root, "_workspace", "features");
const read = (p) => (existsSync(p) ? readFileSync(p, "utf8") : null);
const baseline = JSON.parse(read(join(root, ".agents", "scripts", "records-baseline.json")) ?? "{}");

const errors = [];
const warnings = [];
let checked = 0;

for (const slug of existsSync(featuresDir) ? readdirSync(featuresDir).sort() : []) {
  const dir = join(featuresDir, slug);
  const design = read(join(dir, "DESIGN_REVIEW.md"));
  const report = read(join(dir, "INTEGRATION_REPORT.md"));
  if (!design || !report || !/^## 수정 대상\s*$/m.test(design)) continue;
  checked++;
  const exempt = new Set(baseline[slug] ?? []);
  if (exempt.size) warnings.push(`${slug}: 기준 파일 예외 (${[...exempt].join(", ")})`);
  const problem = (kind, msg) => {
    if (!exempt.has(kind)) errors.push(`${slug}: ${msg}`);
  };

  const links = [...report.matchAll(/\]\(([^)\s]*reviews\/[^)\s]+\/REVIEW_REPORT\.md)\)/g)].map((m) => normalize(join("_workspace", "features", slug, m[1])));
  if (!links.length) problem("review", "코드 리뷰 보고서 링크가 없음. `_workspace/reviews/<review_id>/REVIEW_REPORT.md`를 링크한다");
  for (const link of links) if (!existsSync(join(root, link))) problem("review", `리뷰 보고서가 없음: ${link}`);

  const section = report.match(/^## 수정 범위와 커버리지\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  if (!section) problem("coverage", "`## 수정 범위와 커버리지` 절이 없음. 수정 대상 검사 결과와 바뀐 줄 커버리지 표를 붙인다");
  else if (!section[1].trim()) problem("coverage", "`## 수정 범위와 커버리지` 절이 비어 있음");
}

for (const w of warnings) console.log(`경고: ${w}`);
for (const e of errors) console.error(`실패: ${e}`);
if (errors.length) process.exit(1);
console.log(`기능 기록 검사 통과: 대상 ${checked}개, 예외 ${warnings.length}개`);
