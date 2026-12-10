// 論考の版スナップショットを作る（_design/architecture.md §11.4，§11.6 の手順 4）．
//
// 使い方（リポジトリのルートで実行する．Quarto に同梱の Deno で動くため，追加の導入は要らない）：
//   quarto run scripts/make-snapshot.ts <slug>
//
// 前提（§11.6 の手順 1〜3）：
//   - 著者が articles/<slug>/index.qmd の版番号と日付（citation.*，date-modified，other-links）と
//     改訂履歴を更新し，draft: true を外してある．
//   - quarto render articles/<slug>/index.qmd --to pdf で PDF を生成してある．
//     PDF は _site/articles/<slug>/index.pdf に出力される．
//
// すること：
//   1. 前提を確かめる．問題があれば，何も書き込まずに終える．
//      - citation.version が MAJOR.MINOR の文字列で，articles/<slug>/v<版番号>/ がまだない．
//      - 公開済みの版があれば，新しい版はその次の版である（V5）．
//      - draft: true でない．論考ディレクトリの直下に _metadata.yml がない（V8）．
//      - 論考ディレクトリに，レンダリングの中間ファイルや出力（index.tex など）と，
//        版ディレクトリと紛れる名前のファイル（v で始まり数字が続く名前）がない．
//      - PDF があり，原稿一式のどのファイルよりも新しい（古い PDF の取り違えを防ぐ）．
//   2. 原稿一式を articles/<slug>/v<版番号>/ に複製する．範囲は版の検査の V6 と同じで，
//      版ディレクトリとドットで始まるものを除く（scripts/check-versions.ts の manuscriptFiles）．
//   3. PDF を v<版番号>/<slug>-v<版番号>.pdf として置く．
//   4. 付帯設定 v<版番号>/_metadata.yml を書く（§11.4）．
//   5. 版の検査（scripts/check-versions.ts）を実行する．不合格なら，作ったディレクトリを削除する．
//   6. PDF の SHA-256 を表示する（版タグのメッセージに記録する．§11.6 の手順 7）．
//
// しないこと：版番号，日付，改訂履歴を決めたり書き換えたりすること，PDF の生成，
// 既存の版ディレクトリの変更や削除，コミット，タグ，push．

import {
  compareVersions,
  get,
  isFile,
  isNextVersion,
  manuscriptFiles,
  parseFrontMatter,
  parseVersion,
  parseVersionValue,
  sha256,
  SLUG_RE,
  SNAPSHOT_DIR_RE,
  SNAPSHOT_LIKE_RE,
  subdirectories,
  type Version,
} from "./check-versions.ts";

const USAGE = "使い方: quarto run scripts/make-snapshot.ts <slug>";

// 付帯設定の内容（_design/architecture.md §11.4 のとおり）．
const SNAPSHOT_METADATA = `# 版スナップショットの付帯設定（本文の同一性には含めない）
search: false        # 検索の対象から外す
cryolite:
  snapshot: true     # 表題部に版スナップショットの告知を出す（§11.8）
`;

// レンダリングの中間ファイルや出力とみなす，論考ディレクトリの直下の名前．
// keep-tex や latex-clean: false で PDF を生成すると，index.tex，index.aux，index.log などが残る．
function isRenderArtifact(name: string): boolean {
  return (name.startsWith("index.") && name !== "index.qmd") || name === "index_files";
}

function fail(problems: string[]): never {
  for (const p of problems) console.error(`エラー: ${p}`);
  console.error("版スナップショットは作らなかった．");
  Deno.exit(1);
}

async function exists(path: string): Promise<boolean> {
  try {
    await Deno.lstat(path);
    return true;
  } catch {
    return false;
  }
}

async function topLevelNames(dir: string): Promise<string[]> {
  const names: string[] = [];
  for await (const entry of Deno.readDir(dir)) names.push(entry.name);
  return names.sort();
}

// Git で追跡していないファイル（無視するものを除く）．Git が使えなければ null．
async function untrackedFiles(workDir: string): Promise<Set<string> | null> {
  try {
    const out = await new Deno.Command("git", {
      args: ["ls-files", "--others", "--exclude-standard", "-z", "--", workDir],
      stdout: "piped",
      stderr: "null",
    }).output();
    if (!out.success) return null;
    const prefix = `${workDir}/`;
    return new Set(
      new TextDecoder().decode(out.stdout).split("\0").filter((p) => p.startsWith(prefix)).map((p) =>
        p.slice(prefix.length)
      ),
    );
  } catch {
    return null;
  }
}

async function runVersionCheck(): Promise<boolean> {
  const binPath = Deno.env.get("QUARTO_BIN_PATH");
  const quarto = binPath ? `${binPath}/quarto` : "quarto";
  try {
    const out = await new Deno.Command(quarto, {
      args: ["run", "scripts/check-versions.ts"],
      stdout: "inherit",
      stderr: "inherit",
    }).output();
    return out.success;
  } catch (e) {
    console.error(`エラー: 版の検査を実行できなかった（${(e as Error).message}）．`);
    return false;
  }
}

async function main() {
  const args = [...Deno.args];
  if (args.length !== 1 || args[0].startsWith("-")) {
    console.error(USAGE);
    Deno.exit(2);
  }
  const slug = args[0];
  if (!(await isFile("_quarto.yml"))) {
    console.error("エラー: _quarto.yml がない．リポジトリのルートで実行すること．");
    Deno.exit(2);
  }
  if (!SLUG_RE.test(slug)) {
    console.error(`エラー: スラッグ "${slug}" は英小文字，数字，ハイフンで構成すること（articles/ は付けない）．`);
    console.error(USAGE);
    Deno.exit(2);
  }

  const workDir = `articles/${slug}`;
  const indexPath = `${workDir}/index.qmd`;
  let text: string;
  try {
    text = await Deno.readTextFile(indexPath);
  } catch {
    fail([`${indexPath} がない．`]);
  }

  // 1. 前提を確かめる（何も書き込まない）．
  const problems: string[] = [];
  const parsed = parseFrontMatter(text);
  if ("problem" in parsed) fail([`${indexPath}: ${parsed.problem}`]);
  const fm = parsed.meta;
  if (fm.draft === true) {
    problems.push(`${indexPath}: draft: true のままである．公開する版では draft: true を外すこと（§11.10）．`);
  }
  const versionResult = parseVersionValue(get(fm, "citation", "version"));
  if ("problem" in versionResult) fail([...problems, `${indexPath}: ${versionResult.problem}`]);
  const version: Version = versionResult.version;
  const snapshotDir = `${workDir}/v${version.text}`;
  const pdfName = `${slug}-v${version.text}.pdf`;

  if (await exists(snapshotDir)) {
    problems.push(
      `${snapshotDir} が既にある．公開済みの版は変更しない．` +
        "新しい版を作るなら，citation.version などを新しい版番号にすること．",
    );
  }

  const dirs = await subdirectories(workDir);
  const published: Version[] = [];
  for (const name of dirs) {
    const m = SNAPSHOT_DIR_RE.exec(name);
    if (m) published.push(parseVersion(m[1])!);
  }
  published.sort(compareVersions);
  const newest = published[published.length - 1];
  if (newest && compareVersions(version, newest) > 0 && !isNextVersion(newest, version)) {
    problems.push(
      `公開済みの最新の版は ${newest.text} なので，次の版は ${newest.major}.${newest.minor + 1n} か ` +
        `${newest.major + 1n}.0 である（citation.version は "${version.text}"）．`,
    );
  } else if (newest && compareVersions(version, newest) < 0) {
    problems.push(`citation.version "${version.text}" が，公開済みの最新の版 ${newest.text} より古い．`);
  }

  if (await exists(`${workDir}/_metadata.yml`)) {
    problems.push(`${workDir}/_metadata.yml がある．論考ディレクトリの直下に _metadata.yml を置かないこと（V8）．`);
  }

  const names = await topLevelNames(workDir);
  const artifacts = names.filter(isRenderArtifact);
  if (artifacts.length > 0) {
    problems.push(
      `${workDir} に，レンダリングの中間ファイルか出力とみられるものがある：${artifacts.join("，")}．` +
        "版スナップショットに複製されないよう，削除してから実行すること．",
    );
  }
  const snapshotLike = names.filter((name) => SNAPSHOT_LIKE_RE.test(name) && !dirs.includes(name));
  if (snapshotLike.length > 0) {
    problems.push(
      `${workDir} に，版ディレクトリと紛れる名前（v で始まり数字が続く名前）のファイルがある：` +
        `${snapshotLike.join("，")}．このようなファイルは原稿一式に含まれず，複製されない．名前を変えること．`,
    );
  }

  const files = await manuscriptFiles(workDir);
  const pdfSource = `_site/articles/${slug}/index.pdf`;
  let pdfStat: Deno.FileInfo | null = null;
  try {
    pdfStat = await Deno.stat(pdfSource);
  } catch {
    problems.push(
      `PDF（${pdfSource}）がない．quarto render ${indexPath} --to pdf で生成すること（§11.6 の手順 3）．`,
    );
  }
  if (pdfStat) {
    const head = new Uint8Array(5);
    const file = await Deno.open(pdfSource);
    const n = await file.read(head);
    file.close();
    if (n !== 5 || new TextDecoder().decode(head) !== "%PDF-") {
      problems.push(`${pdfSource} が PDF のファイルでない．`);
    } else if (!pdfStat.mtime) {
      problems.push(`${pdfSource} の更新日時を読めない．`);
    } else {
      const newer: string[] = [];
      for (const f of files) {
        const mtime = (await Deno.stat(`${workDir}/${f}`)).mtime;
        if (!mtime || mtime > pdfStat.mtime) newer.push(f);
      }
      if (newer.length > 0) {
        problems.push(
          `PDF（${pdfSource}）が原稿より古い．PDF を生成した後に変更されたファイル：${newer.join("，")}．` +
            "PDF を生成し直すこと（§11.6 の手順 3）．",
        );
      }
    }
  }

  if (problems.length > 0) fail(problems);

  const untracked = await untrackedFiles(workDir);

  // 2〜4. 複製と配置．途中で失敗したら，作ったディレクトリを削除する．
  try {
    await Deno.mkdir(snapshotDir); // 既にあれば失敗する（上の確認との間に作られた場合も含む）．
  } catch (e) {
    fail([`${snapshotDir} を作れなかった（${(e as Error).message}）．`]);
  }
  try {
    for (const f of files) {
      const parent = f.includes("/") ? f.slice(0, f.lastIndexOf("/")) : "";
      if (parent) await Deno.mkdir(`${snapshotDir}/${parent}`, { recursive: true });
      await Deno.copyFile(`${workDir}/${f}`, `${snapshotDir}/${f}`);
    }
    await Deno.copyFile(pdfSource, `${snapshotDir}/${pdfName}`);
    await Deno.writeTextFile(`${snapshotDir}/_metadata.yml`, SNAPSHOT_METADATA);
  } catch (e) {
    await Deno.remove(snapshotDir, { recursive: true });
    fail([`複製に失敗したので，${snapshotDir} を削除した（${(e as Error).message}）．`]);
  }

  console.log(`${snapshotDir}/ に複製した：`);
  console.log(`  原稿一式（${files.length} 件）：${files.join("，")}`);
  console.log(`  PDF：${pdfName}（${pdfSource} から）`);
  console.log("  付帯設定：_metadata.yml");
  if (untracked === null) {
    console.log("情報: Git で追跡していないファイルを調べられなかった．");
  } else {
    const fresh = files.filter((f) => untracked.has(f));
    if (fresh.length > 0) {
      console.log(
        `情報: Git で追跡していないファイルも複製した：${fresh.join("，")}．` +
          "意図して加えたファイルか確かめ，コミットに含めること．",
      );
    }
  }

  // 5. 版の検査．
  console.log("版の検査を実行する：quarto run scripts/check-versions.ts");
  if (!(await runVersionCheck())) {
    await Deno.remove(snapshotDir, { recursive: true });
    console.error(
      `エラー: 版の検査に合格しなかったので，作った ${snapshotDir}/ を削除した．` +
        `エラーが ${snapshotDir}/ のファイルを指す場合は，複製元の ${workDir}/ の同じファイルを直し，` +
        "PDF を生成し直してから，もう一度実行すること．",
    );
    Deno.exit(1);
  }

  // 6. PDF の SHA-256．
  console.log("");
  console.log(`版スナップショットを作った：${snapshotDir}/`);
  console.log("PDF の SHA-256（版タグのメッセージに記録する．§11.6 の手順 7）：");
  console.log(`SHA256 (${pdfName}) = ${await sha256(`${snapshotDir}/${pdfName}`)}`);
  console.log("");
  console.log("次の手順（_design/architecture.md §11.6）：");
  console.log("  6. サイト全体をローカルで確認する（quarto render --to html，quarto preview）．");
  console.log(`  7. コミットして main に統合し，注釈付きタグ articles/${slug}/v${version.text} を付ける（著者）．`);
  console.log("  8. push する（著者）．");
}

if (import.meta.main) await main();
