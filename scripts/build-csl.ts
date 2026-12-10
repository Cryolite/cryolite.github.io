// CSL の改変版を，上流のファイルから記録した手順で生成する（_design/architecture.md §9.4.6）．
//
// 使い方（リポジトリのルートで実行する．Quarto に同梱の Deno で動く）：
//   quarto run scripts/build-csl.ts           # 改変版を生成する（既存のファイルと異なる場合は中止する）
//   quarto run scripts/build-csl.ts --check   # 改変版が，手順どおりの生成結果と一致するかを検査する
//
// 改変版は手で編集しない．改変の内容を変える場合は，新しい手順（RECIPES の要素）と
// 新しい出力先を追加する．公開済みの論考が使っている改変版は，変更も削除もしない．
//
// 改変の内容は次の 2 つに限る．
//   1. 対象言語（日本語）の <locale> 要素を 1 つ追加する．中身は，上流の en-US ロケールの
//      style-options，date，terms に，スタイル自身の英語向けの上書き（<locale xml:lang="en">）を
//      重ねたものである．これにより，日本語の文書でも，引用と参考文献の表記が英語の文書と同じになる．
//   2. 改変版であることを示すため，<info> の title，id，link，contributor，summary，updated を書き換える．
// マクロ，citation，bibliography など，引用と参考文献の構造の定義には触れない．

export type Recipe = {
  output: string;
  style: { path: string; sha256: string; source: string };
  locale: { path: string; sha256: string; source: string; translators: string[] };
  targetLang: string;
  styleOverrideLang: string;
  info: {
    titleSuffix: string;
    id: string;
    selfLink: string;
    contributor: string;
    updated: string;
    summaryNote: string;
  };
};

const REPO_URL = "https://github.com/Cryolite/cryolite.github.io/blob/main";

export const RECIPES: Recipe[] = [
  {
    output: "assets/csl/derived/1aaf551f864d-938c09c164a6/chicago-author-date-cryolite.csl",
    style: {
      path: "assets/csl/upstream/styles/1aaf551f864d/chicago-author-date.csl",
      sha256: "002fade78d7e4fe9d42936a16b43a8066b097013f6255df40b1bfba6631eff9b",
      source:
        "https://github.com/citation-style-language/styles/blob/1aaf551f864d50e875a617b4faf2bf5da30f3f15/chicago-author-date.csl",
    },
    locale: {
      path: "assets/csl/upstream/locales/938c09c164a6/locales-en-US.xml",
      sha256: "ac864c7c21166b4390d82c31792cdc509400727fa0060b43d8aa17e07f9cb079",
      source:
        "https://github.com/citation-style-language/locales/blob/938c09c164a60b3cfeabe61089f1bf4c3ea6a4ed/locales-en-US.xml",
      translators: ["Andrew Dunning", "Sebastian Karcher", "Rintze M. Zelle", "Denis Meier", "Brenton M. Wiernik"],
    },
    targetLang: "ja",
    styleOverrideLang: "en",
    info: {
      titleSuffix: " (cryolite.net variant: English locale for Japanese-language documents)",
      id: `${REPO_URL}/assets/csl/derived/1aaf551f864d-938c09c164a6/chicago-author-date-cryolite.csl`,
      selfLink: `${REPO_URL}/assets/csl/derived/1aaf551f864d-938c09c164a6/chicago-author-date-cryolite.csl`,
      contributor: "Cryolite",
      updated: "2026-12-10T00:00:00+00:00",
      summaryNote:
        " (Modified by Cryolite for cryolite.net: adds a locale element for Japanese (xml:lang=\"ja\") " +
        "that applies the en-US locale data and this style's English locale overrides, so that " +
        "Japanese-language documents follow the English conventions of this style in citations and " +
        "bibliographies. Citation and bibliography definitions are not changed.)",
    },
  },
];

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function attr(element: string, name: string): string {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(element);
  return m ? m[1] : "";
}

// 用語の同一性：name，form（省略時は long），gender-form の組．
function termKey(term: string): string {
  const open = /^<term\b[^>]*>/.exec(term)?.[0] ?? term;
  return [attr(open, "name"), attr(open, "form") || "long", attr(open, "gender-form")].join("|");
}

// 要素を，行頭の字下げとともに取り出す（入れ子の相対的な字下げを保つため）．
type Piece = { indent: string; text: string };

function extract(src: string, pattern: string): Piece[] {
  const re = new RegExp(`^([ \\t]*)(${pattern})`, "gm");
  return [...src.matchAll(re)].map((m) => ({ indent: m[1], text: m[2] }));
}

function termsOf(xml: string): Piece[] {
  return extract(xml, "<term\\b[^>]*?(?:\\/>|>[\\s\\S]*?<\\/term>)");
}

// 取り出した要素の字下げを target 個の空白に揃える．2 行目以降は，元の相対的な字下げを保つ．
function rebase(piece: Piece, target: number): string {
  const pad = " ".repeat(target);
  return piece.text.split("\n").map((line, i) =>
    i === 0 ? pad + line : pad + (line.startsWith(piece.indent) ? line.slice(piece.indent.length) : line.trimStart())
  ).join("\n");
}

function exactlyOne(text: string, pattern: string, what: string): void {
  const count = text.split(pattern).length - 1;
  if (count !== 1) throw new Error(`${what} が ${count} 箇所ある（1 箇所であること）：${pattern}`);
}

function replaceOnce(text: string, from: string, to: string, what: string): string {
  exactlyOne(text, from, what);
  return text.replace(from, to);
}


export async function build(recipe: Recipe): Promise<string> {
  const style = await Deno.readTextFile(recipe.style.path);
  const locale = await Deno.readTextFile(recipe.locale.path);
  if (await sha256(style) !== recipe.style.sha256) throw new Error(`${recipe.style.path} の SHA-256 が記録と異なる．`);
  if (await sha256(locale) !== recipe.locale.sha256) throw new Error(`${recipe.locale.path} の SHA-256 が記録と異なる．`);

  // 上流の en-US ロケールの style-options，date，terms．
  const styleOptions = extract(locale, "<style-options\\b[^>]*\\/>");
  const dates = extract(locale, '<date form="[^"]+">[\\s\\S]*?<\\/date>');
  const terms = termsOf(/<terms>([\s\S]*?)<\/terms>/.exec(locale)?.[1] ?? "");
  if (styleOptions.length !== 1 || dates.length !== 2 || terms.length === 0) {
    throw new Error(`${recipe.locale.path} の構造が想定と異なる．`);
  }

  // スタイル自身の英語向けの上書きを重ねる．
  const overrideOpen = `<locale xml:lang="${recipe.styleOverrideLang}">`;
  exactlyOne(style, overrideOpen, "スタイルの上書き用の locale 要素");
  const overrideBlock = style.slice(style.indexOf(overrideOpen), style.indexOf("</locale>", style.indexOf(overrideOpen)));
  if (/<style-options\b|<date\b/.test(overrideBlock)) {
    throw new Error("スタイルの英語向けの locale 要素に style-options か date がある．手順を見直すこと．");
  }
  const merged = new Map<string, Piece>();
  for (const t of terms) merged.set(termKey(t.text), t);
  for (const t of termsOf(overrideBlock)) merged.set(termKey(t.text), t);

  const comment = [
    `<!-- Added by Cryolite for cryolite.net (locale-only modification).`,
    `     Japanese-language documents (lang: ja) use the en-US locale data below, so that citations and`,
    `     bibliographies follow the English conventions of this style, while author names and titles`,
    `     keep their original scripts. The data is taken from ${recipe.locale.source}`,
    `     (translators: ${recipe.locale.translators.join(", ")}; CC BY-SA 3.0), with the terms of this`,
    `     style's <locale xml:lang="${recipe.styleOverrideLang}"> element applied on top. -->`,
  ].join("\n");
  const block = [
    `  <locale xml:lang="${recipe.targetLang}">`,
    comment.split("\n").map((line) => "    " + line).join("\n"),
    rebase(styleOptions[0], 4),
    ...dates.map((d) => rebase(d, 4)),
    "    <terms>",
    ...[...merged.values()].map((t) => rebase(t, 6)),
    "    </terms>",
    "  </locale>",
  ].join("\n");

  // 追加位置：スタイルの既存の locale 要素の最後の直後（最初の macro より前）．
  const firstMacro = style.indexOf("<macro ");
  const lastLocaleEnd = style.lastIndexOf("</locale>", firstMacro);
  if (firstMacro < 0 || lastLocaleEnd < 0) throw new Error("locale 要素の追加位置が見つからない．");
  const insertAt = lastLocaleEnd + "</locale>".length;
  let out = style.slice(0, insertAt) + "\n" + block + style.slice(insertAt);

  // <info> の書き換え．
  const title = /<title>([^<]*)<\/title>/.exec(out)?.[1];
  if (!title) throw new Error("title がない．");
  out = replaceOnce(out, `<title>${title}</title>`, `<title>${title}${recipe.info.titleSuffix}</title>`, "title");
  const id = /<id>([^<]*)<\/id>/.exec(out)?.[1];
  if (!id) throw new Error("id がない．");
  out = replaceOnce(out, `<id>${id}</id>`, `<id>${recipe.info.id}</id>`, "id");
  out = replaceOnce(
    out,
    `<link href="${id}" rel="self"/>`,
    `<link href="${recipe.info.selfLink}" rel="self"/>\n    <link href="${id}" rel="template"/>`,
    "self link",
  );
  out = replaceOnce(
    out,
    "</author>",
    `</author>\n    <contributor>\n      <name>${recipe.info.contributor}</name>\n    </contributor>`,
    "author",
  );
  const summary = /<summary>([^<]*)<\/summary>/.exec(out)?.[1];
  if (!summary) throw new Error("summary がない．");
  out = replaceOnce(out, `<summary>${summary}</summary>`, `<summary>${summary}${recipe.info.summaryNote}</summary>`, "summary");
  const updated = /<updated>([^<]*)<\/updated>/.exec(out)?.[1];
  if (!updated) throw new Error("updated がない．");
  out = replaceOnce(out, `<updated>${updated}</updated>`, `<updated>${recipe.info.updated}</updated>`, "updated");
  return out;
}

// 改変版が手順どおりの生成結果と一致するかを調べ，不一致の一覧を返す．
export async function checkAll(): Promise<string[]> {
  const problems: string[] = [];
  for (const recipe of RECIPES) {
    let expected: string;
    try {
      expected = await build(recipe);
    } catch (e) {
      problems.push(`${recipe.output}: 生成できない（${(e as Error).message}）`);
      continue;
    }
    let actual: string | null = null;
    try {
      actual = await Deno.readTextFile(recipe.output);
    } catch {
      // ない場合は下で報告する．
    }
    if (actual === null) problems.push(`${recipe.output}: ファイルがない．`);
    else if (actual !== expected) problems.push(`${recipe.output}: 手順どおりの生成結果と一致しない（手で編集されたか，手順が変わった）．`);
  }
  return problems;
}

async function main() {
  if (Deno.args.includes("--check")) {
    const problems = await checkAll();
    for (const p of problems) console.error(`エラー: ${p}`);
    if (problems.length > 0) Deno.exit(1);
    console.log(`CSL の改変版の検査に合格した（${RECIPES.length} 件）．`);
    return;
  }
  for (const recipe of RECIPES) {
    const content = await build(recipe);
    let existing: string | null = null;
    try {
      existing = await Deno.readTextFile(recipe.output);
    } catch {
      // 新規に作る．
    }
    if (existing !== null && existing !== content) {
      console.error(`エラー: ${recipe.output} は既にあり，生成結果と異なる．公開済みの改変版は上書きしない．`);
      Deno.exit(1);
    }
    await Deno.mkdir(recipe.output.slice(0, recipe.output.lastIndexOf("/")), { recursive: true });
    await Deno.writeTextFile(recipe.output, content);
    console.log(`${existing === null ? "生成した" : "変更なし"}：${recipe.output}`);
  }
}

if (import.meta.main) await main();
