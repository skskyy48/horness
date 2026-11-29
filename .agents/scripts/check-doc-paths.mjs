#!/usr/bin/env node
// 에이전트와 사람이 읽는 문서(README.md, AGENTS.md, docs/, .agents/)에 적힌 저장소 경로가 실제로 있는지 검사한다.
//   1. 마크다운 링크 `[이름](경로)` — 문서 폴더 기준으로만 찾는다.
//   2. 코드 표기와 코드 블록 속 `/`가 있는 경로 — 문서 폴더, 저장소 루트, 저장소 파일의 끝 경로 순으로 찾는다.
//      구조 트리의 `api/ApiError.java`나 클래스 표기 `api/ApiError`처럼 앞 폴더·확장자를 생략한 표기는
//      끝 경로로 찾는다. `requirements.json`처럼 `/`가 없는 낱말은 파일 종류를 가리키는 경우가 많아 보지 않는다.
// 틀린 경로를 빠짐없이 찾기보다 잘못된 경보 없이 확실히 없는 경로만 잡는 것을 우선한다.
// gitignore된 생성 경로(빌드 산출물, .env.local), `<sid>` 같은 자리표시자, `/posts/…` 같은 URL 경로, `text/plain` 같은 미디어 타입은 건너뛴다.
// docs/references/는 검사하지 않는다.
// 템플릿에는 아직 프런트엔드·백엔드 코드가 없으므로 코드 표기 속 예정 경로(아래 pendingPaths)는 건너뛴다.
// 마크다운 링크는 예정 경로라도 검사한다. 프로젝트 코드를 추가하면 해당 항목을 목록에서 지운다.
// 사용: node .agents/scripts/check-doc-paths.mjs [--root <저장소>]
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const rootArg = process.argv.indexOf("--root");
const root = rootArg > 0 ? process.argv[rootArg + 1] : join(dirname(fileURLToPath(import.meta.url)), "..", "..");

// 템플릿 문서가 설명하지만 아직 없는 경로. 경로 앞부분이 일치하면 건너뛴다.
const pendingPaths = [
  "frontend/", "backend/",    // 프로젝트 코드
  "src/", "shared/", "gradlew", // 역할·디자인 문서가 앞 폴더를 생략해 쓰는 코드 경로
  "_workspace/",               // 기능 작업과 리뷰를 시작하면 생기는 기록 폴더
  ".claude/skills/",           // Claude Code에서 쓸 스킬을 연결하면 생기는 폴더
];
const isPending = (...candidates) => candidates.some((c) => pendingPaths.some((p) => c === p.replace(/\/$/, "") || c.startsWith(p)));
const isTarget = (p) =>
  p.endsWith(".md") &&
  (p === "README.md" || /(^|\/)AGENTS\.md$/.test(p) || (p.startsWith("docs/") && !p.startsWith("docs/references/")) || p.startsWith(".agents/"));

const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });
const files = git("ls-files", "-z", "--cached", "--others", "--exclude-standard").stdout.split("\0").filter(Boolean);
const paths = new Set(files);
for (const f of files) for (let d = dirname(f); d !== "."; d = dirname(d)) paths.add(d);
const all = [...paths];

// `text/plain`, `application/json` 같은 미디어 타입은 경로가 아니다.
const mimeType = /^(application|audio|font|image|multipart|text|video)\/[a-z0-9.+-]+$/;
const looksLikePath = (t) =>
  /^[A-Za-z0-9_.@\-/]+$/.test(t) && !/^[/@\-.]?$/.test(t) && !/^[/@-]/.test(t) && !t.includes("//") &&
  t.includes("/") && /[A-Za-z]/.test(t) && !mimeType.test(t);

const repoName = git("rev-parse", "--show-toplevel").stdout.trim().split("/").pop();
const escape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// 없는 경로는 git이 폴더인지 모르므로 `/.next/` 같은 폴더 전용 패턴을 위해 `/`를 붙여 한 번 더 본다.
const isIgnored = (p) => [p, `${p}/`].some((q) => git("check-ignore", "-q", "--no-index", q).status === 0);
const exists = (p) => paths.has(p);

function resolveLoose(docDir, token) {
  const t = token.replace(/^\.\//, "").replace(/\/$/, "");
  const fromDoc = normalize(join(docDir, t));
  if (isPending(t, fromDoc)) return true;
  if (exists(fromDoc) || exists(normalize(t)) || t === repoName) return true;
  if (!t.startsWith(".") && all.some((p) => `/${p}`.endsWith(`/${t}`) || new RegExp(`(^|/)${escape(t)}\\.[a-z]+$`).test(p))) return true;
  return isIgnored(fromDoc) || isIgnored(normalize(t));
}

function resolveLink(docDir, target) {
  const p = normalize(join(docDir, decodeURIComponent(target)));
  return exists(p.replace(/\/$/, "")) || p === "." || isIgnored(p);
}

const tokensIn = (text) =>
  text.split(/[\s,;()`"'|]+/)
    .map((t) => t.replace(/[.:]+$/, "").replace(/:\d+$/, ""))
    .filter(looksLikePath);

const problems = [];
for (const doc of files.filter(isTarget).sort()) {
  const docDir = dirname(doc);
  let fence = null;
  readFileSync(join(root, doc), "utf8").split("\n").forEach((line, i) => {
    const report = (p) => problems.push(`${doc}:${i + 1}: ${p}`);
    const open = line.match(/^\s*(```+|~~~+)/);
    if (open) {
      fence = fence && line.trim().startsWith(fence) ? null : fence ?? open[1];
      return;
    }
    if (fence) {
      // 구조 트리는 줄마다 첫 항목만, 나머지 코드 블록은 경로처럼 보이는 낱말을 본다.
      const tree = line.match(/^[\s│├└─|`-]*[├└]──\s*(\S+)/) ?? line.match(/^\s*([A-Za-z0-9_.\-/]+\/\S*)\s{2,}/);
      const tokens = tree ? [tree[1]].filter(looksLikePath) : tokensIn(line);
      tokens.filter((t) => !resolveLoose(docDir, t)).forEach(report);
      return;
    }
    const prose = line.replace(/`[^`]*`/g, (span) => {
      // `a | b | c`처럼 칸을 나눈 표기는 기록 형식의 필드 이름이다.
      if (/\s\|\s/.test(span)) return "";
      tokensIn(span).filter((t) => !resolveLoose(docDir, t)).forEach(report);
      return "";
    });
    for (const [, target] of prose.matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/g)) {
      if (/^([a-z][a-z0-9+.-]*:|#)/i.test(target)) continue;
      const path = target.split(/[#?]/)[0];
      if (path && !resolveLink(docDir, path)) report(path);
    }
  });
}

if (problems.length) {
  console.log(`문서 경로 검사 실패: 없는 경로 ${problems.length}건`);
  problems.forEach((p) => console.log(`  ${p}`));
  process.exit(1);
}
console.log("문서 경로 검사 통과");
