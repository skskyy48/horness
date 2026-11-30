#!/usr/bin/env node
// 바뀐 줄 커버리지. 기준 커밋과의 diff에서 바뀐 줄을 뽑아 커버리지 리포트에서 실행됐는지 확인한다.
//   frontend — frontend/coverage/lcov.info (`pnpm test:coverage`). 대상 frontend/src의 .ts·.tsx(스토리·선언 파일 제외)
//   backend  — backend/build/reports/jacoco/test/jacocoTestReport.xml (`./gradlew test`). 대상 backend/src/main/java의 .java
// 실행 줄은 리포트가 기록한 줄만 센다. 주석·선언처럼 리포트에 없는 줄은 세지 않는다.
// 표시만 하는 도구라 결과와 상관없이 종료 코드 0을 돌려준다.
// 사용: node .agents/scripts/diff-coverage.mjs [--base origin/main] [--area frontend|backend|all] [--summary <파일>] [--root <저장소>]
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const root = opt("--root", join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const area = opt("--area", "all");
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });

const areas = {
  frontend: {
    report: "frontend/coverage/lcov.info",
    owns: (f) => /^frontend\/src\/.+\.tsx?$/.test(f) && !/\.(stories\.tsx|d\.ts)$/.test(f),
    // lcov: SF:<경로> 다음의 DA:<줄>,<실행 횟수>. 경로는 frontend/ 기준 상대 경로이거나 절대 경로다.
    parse(text) {
      const files = new Map();
      let current = null;
      for (const line of text.split("\n")) {
        if (line.startsWith("SF:")) {
          const path = line.slice(3).trim();
          current = new Map();
          files.set(isAbsolute(path) ? relative(root, path) : join("frontend", path), current);
        } else if (line.startsWith("DA:") && current) {
          const [nr, count] = line.slice(3).split(",").map(Number);
          current.set(nr, count > 0);
        } else if (line.startsWith("end_of_record")) current = null;
      }
      return files;
    },
  },
  backend: {
    report: "backend/build/reports/jacoco/test/jacocoTestReport.xml",
    owns: (f) => /^backend\/src\/main\/java\/.+\.java$/.test(f),
    // JaCoCo XML: <package name="com/..."><sourcefile name="X.java"><line nr= ci= .../>
    parse(text) {
      const files = new Map();
      for (const pkg of text.matchAll(/<package name="([^"]+)">([\s\S]*?)<\/package>/g)) {
        for (const src of pkg[2].matchAll(/<sourcefile name="([^"]+)">([\s\S]*?)<\/sourcefile>/g)) {
          const lines = new Map();
          for (const l of src[2].matchAll(/<line nr="(\d+)" mi="\d+" ci="(\d+)"/g)) lines.set(Number(l[1]), Number(l[2]) > 0);
          files.set(`backend/src/main/java/${pkg[1]}/${src[1]}`, lines);
        }
      }
      return files;
    },
  },
};

// 기준 커밋과 작업 트리의 차이에서 파일별로 바뀐(추가·수정된) 줄 번호를 모은다.
const base = git("merge-base", opt("--base", "origin/main"), "HEAD").stdout.trim() || opt("--base", "origin/main");
const changed = new Map();
let file = null;
for (const line of git("diff", "-U0", "--no-renames", base).stdout.split("\n")) {
  if (line.startsWith("+++ ")) file = line === "+++ /dev/null" ? null : line.slice(6);
  const hunk = line.match(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/);
  if (file && hunk) {
    const start = Number(hunk[1]);
    const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
    const set = changed.get(file) ?? new Set();
    for (let n = start; n < start + count; n++) set.add(n);
    changed.set(file, set);
  }
}

const ranges = (nums) => {
  const out = [];
  for (const n of nums) {
    const last = out.at(-1);
    if (last && n === last[1] + 1) last[1] = n;
    else out.push([n, n]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(", ");
};

const selected = area === "all" ? Object.keys(areas) : [area];
const notes = [];
const rows = [];
let total = 0;
let covered = 0;
for (const name of selected) {
  const { report, owns, parse } = areas[name];
  const files = [...changed.keys()].filter(owns).sort();
  if (!files.length) {
    notes.push(`${name}: 바뀐 파일 없음`);
    continue;
  }
  if (!existsSync(join(root, report))) {
    notes.push(`${name}: 리포트 없음 (${report})`);
    continue;
  }
  const coverage = parse(readFileSync(join(root, report), "utf8"));
  for (const f of files) {
    const lines = coverage.get(f);
    if (!lines) {
      rows.push(`| \`${f}\` | 리포트에 없음 | - | - |`);
      continue;
    }
    const executable = [...changed.get(f)].filter((n) => lines.has(n)).sort((a, b) => a - b);
    const missed = executable.filter((n) => !lines.get(n));
    total += executable.length;
    covered += executable.length - missed.length;
    rows.push(`| \`${f}\` | ${executable.length} | ${executable.length - missed.length} | ${ranges(missed) || "-"} |`);
  }
}

const output = [
  `## 바뀐 줄 커버리지 (${selected.join(", ")})`,
  "",
  `기준 \`${base.slice(0, 7)}\`. 단위·API·DB 테스트가 실행한 줄만 덮인 것으로 센다. E2E로만 검증한 화면 코드는 덮이지 않은 것으로 나온다.`,
  "",
  ...(rows.length
    ? ["| 파일 | 바뀐 실행 줄 | 덮임 | 안 덮인 줄 |", "|---|---|---|---|", ...rows, "", `합계: 바뀐 실행 줄 ${total}개 중 ${covered}개 덮임 (${total ? Math.round((covered / total) * 100) : 0}%)`]
    : []),
  ...notes.map((n) => `- ${n}`),
  "",
].join("\n");

console.log(output);
if (opt("--summary")) appendFileSync(opt("--summary"), output);
