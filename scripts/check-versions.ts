// 版管理規約のうち，機械的に確かめられる規則を検査する（_design/architecture.md §11.7）．
//
// 使い方（リポジトリのルートで実行する．Quarto に同梱の Deno で動くため，追加の導入は要らない）：
//   quarto run scripts/check-versions.ts               # HEAD と作業ツリーを比べる
//   quarto run scripts/check-versions.ts --base <ref>  # <ref> と作業ツリーを比べる（CI など）
//
// 検査する規則：
//   V1  版番号は引用符で囲んだ文字列で，MAJOR.MINOR の形式である．
//       各構成要素は，先頭に不要なゼロのない非負整数である．
//   V2  版ディレクトリの名前は v<版番号> である．
//   V3  版スナップショットの原稿の版番号，固定 URL，PDF の URL がディレクトリ名と一致し，
//       date-modified と citation.issued が一致する（不変条件 I5）．
//   V4  版スナップショットに，PDF と付帯設定（_metadata.yml）がある．
//   V5  公開済みの版は，MINOR を 1 繰り上げるか，MAJOR を 1 繰り上げて MINOR を 0 にする順に並ぶ．
//   V6  最新版の原稿は，最新の版スナップショットと一致する（不変条件 I3．draft: true の文書を除く）．
//   V7  公開済みの版のファイルは，変更も削除もされていない（不変条件 I1．付帯設定を除く）．
//   V8  論考ディレクトリの直下に _metadata.yml を置かない（版スナップショットに継承されるため）．
//   V9  論考の原稿（最新版と各版スナップショット）は，自分のディレクトリにある CSL の複製を
//       csl で指定し，その複製は assets/csl/ のいずれかの CSL とバイト単位で一致する．
//       bibliography も，自分のディレクトリにあるファイルを指す（_design/architecture.md §9.4）．
//   V10 assets/csl/ のファイル（上流の CSL とロケール，改変版）は，変更も削除もされていない．
//   V11 assets/csl/derived/ の改変版は，scripts/build-csl.ts の手順で上流のファイルから
//       生成した結果と一致する（手で編集されていない）．
//
// MAJOR と MINOR のどちらを繰り上げるべきかは，変更の意味による著者の判断であり，検査しない．
//
// 版スナップショットを作るスクリプト（scripts/make-snapshot.ts）も，この中の関数を使う．
// 複製する原稿一式の範囲（manuscriptFiles）は，V6 で比べる範囲と同じでなければならない．

import { parse } from "stdlib/yaml";
import { checkAll as checkDerivedCsl } from "./build-csl.ts";

const VERSION_RE = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
export const SNAPSHOT_DIR_RE = /^v((?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*))$/;
export const SNAPSHOT_LIKE_RE = /^v[0-9]/;
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type Version = { text: string; major: bigint; minor: bigint };
export type Meta = Record<string, unknown>;

const errors: string[] = [];
const notes: string[] = [];
const error = (where: string, message: string) => errors.push(`${where}: ${message}`);

export function parseVersion(text: string): Version | null {
  const m = VERSION_RE.exec(text);
  return m ? { text, major: BigInt(m[1]), minor: BigInt(m[2]) } : null;
}

// 各構成要素を非負整数として比較する（1.9 < 1.10）．
export function compareVersions(a: Version, b: Version): number {
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  return 0;
}

export function isNextVersion(prev: Version, next: Version): boolean {
  return (next.major === prev.major && next.minor === prev.minor + 1n) ||
    (next.major === prev.major + 1n && next.minor === 0n);
}

export function get(obj: unknown, ...keys: string[]): unknown {
  let cur = obj;
  for (const key of keys) {
    if (cur === null || typeof cur !== "object" || !(key in (cur as Meta))) return undefined;
    cur = (cur as Meta)[key];
  }
  return cur;
}

function dateText(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string") return value;
  return null;
}

async function readText(path: string): Promise<string | null> {
  try {
    return await Deno.readTextFile(path);
  } catch {
    return null;
  }
}

export async function isFile(path: string): Promise<boolean> {
  try {
    return (await Deno.stat(path)).isFile;
  } catch {
    return false;
  }
}

export async function subdirectories(path: string): Promise<string[]> {
  const names: string[] = [];
  for await (const entry of Deno.readDir(path)) {
    if (entry.isDirectory) names.push(entry.name);
  }
  return names.sort();
}

// ドットで始まるファイルとディレクトリは比較の対象にしない．
export async function listFiles(dir: string, prefix = ""): Promise<string[]> {
  const files: string[] = [];
  for await (const entry of Deno.readDir(dir)) {
    if (entry.name.startsWith(".")) continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory) files.push(...await listFiles(`${dir}/${entry.name}`, rel));
    else if (entry.isFile) files.push(rel);
  }
  return files.sort();
}

// 最新版の原稿一式：論考ディレクトリのファイルのうち，版ディレクトリ（v で始まり数字が続く名前）と，
// ドットで始まるものを除いたもの．V6 で比べる範囲であり，版スナップショットに複製する範囲である．
export async function manuscriptFiles(workDir: string): Promise<string[]> {
  return (await listFiles(workDir)).filter((f) => !SNAPSHOT_LIKE_RE.test(f.split("/")[0]));
}

// front matter を取り出して解釈する．問題があれば，その説明を返す．
export function parseFrontMatter(text: string): { meta: Meta } | { problem: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text);
  if (!m) return { problem: "YAML の front matter がない．" };
  try {
    const value = parse(m[1]);
    if (value !== null && typeof value === "object") return { meta: value as Meta };
  } catch (e) {
    return { problem: `front matter を YAML として解釈できない（${(e as Error).message}）．` };
  }
  return { problem: "front matter が YAML のマッピングでない．" };
}

function frontMatter(where: string, text: string): Meta | null {
  const result = parseFrontMatter(text);
  if ("problem" in result) {
    error(where, result.problem);
    return null;
  }
  return result.meta;
}

// V1．citation.version の値を解釈する．問題があれば，その説明を返す．
export function parseVersionValue(value: unknown): { version: Version } | { problem: string } {
  if (value === undefined || value === null) return { problem: "citation.version がない．" };
  if (typeof value !== "string") {
    return {
      problem: `citation.version は引用符で囲んだ文字列で書くこと（例："1.10"）．` +
        `YAML では引用符のない 1.10 は数値 1.1 と解釈される（現在の値：${String(value)}）．`,
    };
  }
  const version = parseVersion(value);
  if (!version) {
    return {
      problem: `citation.version "${value}" は MAJOR.MINOR の形式でない` +
        `（各構成要素は，先頭に不要なゼロのない非負整数）．`,
    };
  }
  return { version };
}

function checkVersionValue(where: string, value: unknown): Version | null {
  const result = parseVersionValue(value);
  if ("problem" in result) {
    error(where, result.problem);
    return null;
  }
  return result.version;
}

export async function sha256(path: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await Deno.readFile(path));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// assets/csl/ 以下の CSL（上流のファイルと改変版）の SHA-256 の集合．
async function canonicalCslHashes(): Promise<Set<string>> {
  const hashes = new Set<string>();
  try {
    for (const f of await listFiles("assets/csl")) {
      if (f.endsWith(".csl")) hashes.add(await sha256(`assets/csl/${f}`));
    }
  } catch {
    // assets/csl/ がない場合は空集合とし，V9 で報告する．
  }
  return hashes;
}

// 文書のディレクトリ内のファイルを指す相対パスか（/ 始まり，..，URL を認めない）．
function isLocalRelativePath(path: string): boolean {
  return !path.startsWith("/") && !/^[a-z][a-z0-9+.-]*:/i.test(path) &&
    !path.split("/").includes("..");
}

// V9
async function checkCitationInputs(where: string, dir: string, fm: Meta, cslHashes: Set<string>) {
  const csl = fm["csl"];
  if (typeof csl !== "string") {
    error(where, "csl がない．論考のディレクトリに CSL の複製を置き，csl でそのファイル名を指定すること．");
  } else if (!isLocalRelativePath(csl)) {
    error(where, `csl "${csl}" は，論考のディレクトリ内のファイルを相対パスで指すこと（/ 始まりのパスは Quarto が解決しない）．`);
  } else if (!(await isFile(`${dir}/${csl}`))) {
    error(where, `csl で指定したファイル ${dir}/${csl} がない．`);
  } else if (!cslHashes.has(await sha256(`${dir}/${csl}`))) {
    error(where, `${dir}/${csl} が assets/csl/ のどの CSL とも一致しない．CSL は手で編集せず，assets/csl/ のファイルをそのまま複製すること．`);
  }
  const bib = fm["bibliography"];
  const bibs = bib === undefined ? [] : Array.isArray(bib) ? bib : [bib];
  for (const b of bibs) {
    if (typeof b !== "string" || !isLocalRelativePath(b)) {
      error(where, `bibliography "${String(b)}" は，論考のディレクトリ内のファイルを相対パスで指すこと．`);
    } else if (!(await isFile(`${dir}/${b}`))) {
      error(where, `bibliography で指定したファイル ${dir}/${b} がない．`);
    }
  }
}

// V3, V4
async function checkSnapshot(siteUrl: string, slug: string, version: Version, cslHashes: Set<string>) {
  const dir = `articles/${slug}/v${version.text}`;
  const pdfName = `${slug}-v${version.text}.pdf`;
  const expectedUrl = `${siteUrl}/articles/${slug}/v${version.text}/`;
  const expectedPdfUrl = `${expectedUrl}${pdfName}`;
  const expectedPdfHref = `/articles/${slug}/v${version.text}/${pdfName}`;

  const text = await readText(`${dir}/index.qmd`);
  if (text === null) {
    error(dir, "index.qmd がない．");
  } else {
    const fm = frontMatter(`${dir}/index.qmd`, text);
    if (fm) {
      const where = `${dir}/index.qmd`;
      const v = checkVersionValue(where, get(fm, "citation", "version"));
      if (v && compareVersions(v, version) !== 0) {
        error(where, `citation.version "${v.text}" がディレクトリ名 v${version.text} と一致しない．`);
      }
      if (get(fm, "citation", "url") !== expectedUrl) {
        error(where, `citation.url は ${expectedUrl} であること（現在の値：${String(get(fm, "citation", "url"))}）．`);
      }
      if (get(fm, "citation", "pdf-url") !== expectedPdfUrl) {
        error(where, `citation.pdf-url は ${expectedPdfUrl} であること（現在の値：${String(get(fm, "citation", "pdf-url"))}）．`);
      }
      const issued = dateText(get(fm, "citation", "issued"));
      const modified = dateText(fm["date-modified"]);
      if (!issued || !modified || issued !== modified) {
        error(where, `date-modified（${modified}）と citation.issued（${issued}）は，どちらもこの版の公開日として一致させること．`);
      }
      const links = get(fm, "format", "html", "other-links");
      const hasPdfLink = Array.isArray(links) &&
        links.some((link) => get(link, "href") === expectedPdfHref);
      if (!hasPdfLink) {
        error(where, `format.html.other-links に，この版の PDF（${expectedPdfHref}）へのリンクがない．`);
      }
      await checkCitationInputs(where, dir, fm, cslHashes);
    }
  }

  if (!(await isFile(`${dir}/${pdfName}`))) {
    error(dir, `この版の PDF（${pdfName}）がない．`);
  }

  const metadataText = await readText(`${dir}/_metadata.yml`);
  if (metadataText === null) {
    error(dir, "付帯設定 _metadata.yml がない．");
  } else {
    let metadata: unknown;
    try {
      metadata = parse(metadataText);
    } catch (e) {
      error(`${dir}/_metadata.yml`, `YAML として解釈できない（${(e as Error).message}）．`);
      return;
    }
    if (get(metadata, "search") !== false) {
      error(`${dir}/_metadata.yml`, "search: false がない（版スナップショットは検索の対象外とする）．");
    }
    if (get(metadata, "cryolite", "snapshot") !== true) {
      error(`${dir}/_metadata.yml`, "cryolite.snapshot: true がない（版スナップショットの告知に使う）．");
    }
  }
}

// V6
async function compareLatestWithSnapshot(slug: string, version: Version) {
  const workDir = `articles/${slug}`;
  const snapshotDir = `${workDir}/v${version.text}`;
  const pdfName = `${slug}-v${version.text}.pdf`;
  const latest = await manuscriptFiles(workDir);
  const snapshot = (await listFiles(snapshotDir)).filter((f) => f !== "_metadata.yml" && f !== pdfName);

  const latestSet = new Set(latest);
  const snapshotSet = new Set(snapshot);
  const differences: string[] = [];
  for (const f of latest) if (!snapshotSet.has(f)) differences.push(`${f}（版スナップショットにない）`);
  for (const f of snapshot) if (!latestSet.has(f)) differences.push(`${f}（最新版にない）`);
  for (const f of latest) {
    if (!snapshotSet.has(f)) continue;
    const a = await Deno.readFile(`${workDir}/${f}`);
    const b = await Deno.readFile(`${snapshotDir}/${f}`);
    if (a.length !== b.length || a.some((byte, i) => byte !== b[i])) differences.push(`${f}（内容が異なる）`);
  }
  if (differences.length > 0) {
    error(
      workDir,
      `最新版の原稿が，公開済みの版 ${version.text} と異なる：${differences.join("，")}．` +
        "公開済みの版の内容は変更できない．新しい版として公開するか，変更を取り消すこと．" +
        "下書きの段階なら draft: true を指定する．",
    );
  }
}

async function git(args: string[]): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  try {
    const out = await new Deno.Command("git", { args, stdout: "piped", stderr: "piped" }).output();
    const decoder = new TextDecoder();
    return { ok: out.success, stdout: decoder.decode(out.stdout), stderr: decoder.decode(out.stderr) };
  } catch (e) {
    return { ok: false, stdout: "", stderr: (e as Error).message };
  }
}

// V7
async function checkImmutability(base: string, baseGiven: boolean) {
  const resolved = await git(["rev-parse", "--verify", "--quiet", `${base}^{commit}`]);
  if (!resolved.ok) {
    if (baseGiven) error("git", `比較の基準 ${base} が見つからない．`);
    else notes.push("比較できるコミットがないため，公開済みの版と CSL のファイルの変更の検査（V7，V10）を省略した．");
    return;
  }
  const diff = await git(["diff", "--name-status", "--no-renames", base, "--", "articles", "assets/csl"]);
  if (!diff.ok) {
    error("git", `git diff に失敗した：${diff.stderr.trim()}`);
    return;
  }
  for (const line of diff.stdout.split("\n")) {
    if (!line) continue;
    const [status, path] = line.split("\t");
    if (status === "A") continue;
    const parts = path.split("/");
    if (path.startsWith("assets/csl/")) {
      // V10
      error(path, `CSL のファイルが ${base} から変更または削除された（${status}）．公開済みの論考が使う CSL は変更しない．新しい CSL は別のディレクトリに追加すること．`);
    } else if (parts.length >= 4 && SNAPSHOT_DIR_RE.test(parts[2]) && parts.slice(3).join("/") !== "_metadata.yml") {
      error(path, `公開済みの版のファイルが ${base} から変更または削除された（${status}）．公開済みの版は変更できない．`);
    }
  }
}

async function main() {
  const args = [...Deno.args];
  let base = "HEAD";
  let baseGiven = false;
  const baseIndex = args.indexOf("--base");
  if (baseIndex >= 0) {
    if (!args[baseIndex + 1]) {
      console.error("エラー: --base には比較の基準（コミット，ブランチ，タグ）を指定すること．");
      Deno.exit(2);
    }
    base = args[baseIndex + 1];
    baseGiven = true;
  }

  const quartoText = await readText("_quarto.yml");
  if (quartoText === null) {
    console.error("エラー: _quarto.yml がない．リポジトリのルートで実行すること．");
    Deno.exit(2);
  }
  const siteUrl = String(get(parse(quartoText), "website", "site-url") ?? "").replace(/\/+$/, "");
  if (!siteUrl) error("_quarto.yml", "website.site-url がない．");

  const cslHashes = await canonicalCslHashes();
  let workCount = 0;
  let versionCount = 0;
  let workDirs: string[] = [];
  try {
    workDirs = (await subdirectories("articles")).filter((d) => !d.startsWith("_") && !d.startsWith("."));
  } catch {
    notes.push("articles/ がないため，版の検査（V1〜V6，V8）を省略した．");
  }

  for (const slug of workDirs) {
    const workDir = `articles/${slug}`;
    workCount++;
    if (!SLUG_RE.test(slug)) error(workDir, "スラッグは英小文字，数字，ハイフンで構成すること．");
    if (await isFile(`${workDir}/_metadata.yml`)) {
      error(workDir, "論考ディレクトリの直下に _metadata.yml を置かないこと（版スナップショットに継承されるため）．"); // V8
    }

    const text = await readText(`${workDir}/index.qmd`);
    if (text === null) {
      error(workDir, "index.qmd がない．");
      continue;
    }
    const fm = frontMatter(`${workDir}/index.qmd`, text);
    if (!fm) continue;
    const draft = fm.draft === true;
    await checkCitationInputs(`${workDir}/index.qmd`, workDir, fm, cslHashes); // V9
    const rawVersion = get(fm, "citation", "version");
    const latestVersion = draft && rawVersion === undefined
      ? null
      : checkVersionValue(`${workDir}/index.qmd`, rawVersion);

    // V2
    const snapshots: Version[] = [];
    for (const name of await subdirectories(workDir)) {
      if (!SNAPSHOT_LIKE_RE.test(name)) continue;
      const m = SNAPSHOT_DIR_RE.exec(name);
      if (!m) {
        error(`${workDir}/${name}`, "版ディレクトリの名前は v<MAJOR>.<MINOR> とすること（先頭に不要なゼロを付けない）．");
        continue;
      }
      const version = parseVersion(m[1])!;
      snapshots.push(version);
      await checkSnapshot(siteUrl, slug, version, cslHashes);
    }
    snapshots.sort(compareVersions);
    versionCount += snapshots.length;

    // V5
    for (let i = 1; i < snapshots.length; i++) {
      const prev = snapshots[i - 1];
      const next = snapshots[i];
      if (!isNextVersion(prev, next)) {
        error(
          workDir,
          `公開済みの版 ${prev.text} の次が ${next.text} になっている．` +
            `${prev.text} の次の版は ${prev.major}.${prev.minor + 1n} か ${prev.major + 1n}.0 である．`,
        );
      }
    }

    // V6
    if (draft) {
      notes.push(`${workDir}: draft: true のため，最新版と版スナップショットの一致の検査（V6）を省略した．`);
    } else if (snapshots.length === 0) {
      error(workDir, "版スナップショットがない．公開する論考には，最新版と同じ内容の版スナップショットが必要である．下書きなら draft: true を指定する．");
    } else {
      const newest = snapshots[snapshots.length - 1];
      if (latestVersion && compareVersions(latestVersion, newest) !== 0) {
        error(`${workDir}/index.qmd`, `citation.version "${latestVersion.text}" が，最新の版スナップショット v${newest.text} と一致しない．`);
      }
      await compareLatestWithSnapshot(slug, newest);
    }
  }

  await checkImmutability(base, baseGiven); // V7, V10
  for (const problem of await checkDerivedCsl()) errors.push(`${problem}（V11）`); // V11

  for (const n of notes) console.log(`情報: ${n}`);
  if (errors.length > 0) {
    for (const e of errors) console.error(`エラー: ${e}`);
    console.error(`${errors.length} 件の問題が見つかった．`);
    Deno.exit(1);
  }
  console.log(`版の検査に合格した（論考 ${workCount} 件，公開済みの版 ${versionCount} 件）．`);
}

if (import.meta.main) await main();
