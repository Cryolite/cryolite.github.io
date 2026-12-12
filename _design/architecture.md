# cryolite.net 出版基盤 アーキテクチャ設計書

| 項目 | 内容 |
| --- | --- |
| 状態 | 承認済み（2026-12-10 に著者が承認） |
| 作成日 | 2026-12-10 |
| 対象リポジトリ | Cryolite/cryolite.github.io |
| 公開先 | https://cryolite.net/（GitHub Pages） |
| 前提ツールチェーン | Quarto 1.11.9（2026-10-30 公開の最新安定版．Pandoc 3.10 を同梱），PDF は LuaLaTeX（TeX Live 2025，Ubuntu 26.04 のパッケージ） |

本書は出版基盤の設計仕様である．設計は段階的に実装しており，実装の状況は §19 に示す．記述の根拠を次の記号で示す．

- 【文書】公式ドキュメントで確認した事項（確認日 2026-12-10．出典は §20）．
- 【実験】Quarto 1.11.9（Ubuntu 26.04 / WSL 2）で使い捨ての試験サイトを構築し，挙動を確認した事項（2026-12-10）．
- 【未検証】実装前の検証（PoC）が必要な事項．

---

## 1. 目的と範囲

### 1.1 目的

Cryolite 個人による継続的な学術的・知的出版のための基盤を，Quarto と GitHub Pages で構築する．単なる個人ブログではなく，次の性質を備えた「個人の出版所」として設計する．

1. 文献としての同一性：どの文献のどの版のどの箇所を指しているかを，恒久的に特定できる．
2. 学術的な体裁と，一般読者にとっての読みやすさを両立する．
3. 同一の原稿から HTML 版と PDF 版を生成する．
4. 原稿を Git で管理し，ビルドを再現できる．

### 1.2 範囲

本書で定めるもの：全体構成，コンテンツ分類，URL 設計，ディレクトリ構成，メタデータ仕様，執筆機能と出力形式，版管理，ビルド・デプロイ方式，独自実装の範囲，ライセンス，トレードオフ，未確定事項，実装計画．

本書で定めないもの：視覚デザインの詳細，個々のコンテンツの内容．GitHub と DNS の設定は手順の概要を示すにとどめ，実施は著者が行う．

---

## 2. 要件と設計の対応

| # | 要件 | 主な設計要素 | 節 |
| --- | --- | --- | --- |
| 1 | 学術的な体裁と読みやすさの両立 | 文書種別ごとの体裁，Bootstrap テーマ＋最小限の SCSS，日本語 UI 文字列の調整 | §5, §9, §10 |
| 2 | 数式，定理，定義，証明，脚注，引用，相互参照 | Quarto 標準の定理環境・相互参照・citeproc，Chicago 第 18 版（著者・年方式）の CSL，日本語原稿の記法規約 | §9 |
| 3 | 同一原稿から HTML 版と日本語 PDF 版 | 同じ `.qmd` から HTML と PDF（LuaLaTeX，LuaTeX-ja）を生成 | §9.5 |
| 4 | 書誌情報の管理 | front matter の仕様，`citation` メタデータ，Google Scholar 用メタタグ，引用欄 | §8, §9.6 |
| 5 | 最新版の恒久 URL と版の固定 URL | `/articles/<slug>/` と `/articles/<slug>/v<版>/`，版管理規約（`MAJOR.MINOR`） | §6, §11 |
| 6 | 公開済みの版の同一性 | 版スナップショット（原稿の完全な複製と固定 PDF），Git タグ，不変条件，版の検査（`scripts/check-versions.ts`） | §11 |
| 7 | 検索，RSS，SNS 用メタデータ，レスポンシブ | Quarto 組込み機能 | §10 |
| 8 | Quarto 標準機能の最大活用 | 独自実装を template partial と小規模な検査に限定 | §14 |
| 9 | ローカルと CI の再現性 | Quarto の版の固定，Actions の SHA 固定，ランナーの固定，日付の明示，PDF の固定 | §12 |
| 10 | AI による無断改変と捏造の防止 | CLAUDE.md，作業区分，CI での参照検査 | §16 |
| 11 | ライセンス（2026-12-10 に追加） | `LICENSES/` と `REUSE.toml`（REUSE 仕様），Quarto 標準の `license` と `copyright`，PDF 用の template partial，フッター，方針ページ | §15 |

---

## 3. 前提とした公式仕様と検証結果

### 3.1 Quarto

- Web サイトプロジェクトでは，`.` または `_` で始まるファイルとディレクトリ，`README.md`，`README.qmd`，`CLAUDE.md`，`AGENTS.md` はレンダリング対象外である【文書】【実験】．このため `_design/` はサイトに出力されない．
- Typst は Quarto に同梱されている【文書】．Quarto の版を固定すれば Typst の版も固定される（1.11.9 では Typst 0.15.1）【実験】．PDF の生成には，最終的に Typst ではなく LuaLaTeX を採用した（§9.5）．
- TinyTeX を使う LaTeX 経路では，不足している TeX パッケージがレンダリング時に自動で導入される【文書】．自動導入はビルドの再現性を損なう．
- `date: today`，`now`，`last-modified` は，それぞれ現在日付，現在時刻，入力ファイルの最終更新日時を表す【文書】．ブログ機能の文書は，動的な日付を使うと並び順がレンダリングのたびに変わると警告している【文書】．
- `draft: true` の文書は，ナビゲーション，一覧，検索，サイトマップから除外される．既定の `draft-mode: gone` では本文も空になる【文書】．
- `search: false` を指定したページは検索対象から除外される【文書】．ディレクトリの `_metadata.yml` に書けば，そのディレクトリ以下に適用される【実験】．
- RSS には `site-url` と `website.description` が必要である【文書】．
- `aliases` を指定すると，旧 URL の位置にリダイレクト用の HTML ページが生成される【文書】．
- `quarto-required` は semver の範囲指定として解釈される．`"1.11.9"` と書けば完全一致で固定できる．`"==1.11.9"` は不正である【実験】．
- `/` で始まるサイト内リンクは，ページの深さに応じた相対リンクに変換される【実験】．
- `format-links` は他形式へのリンクを制御し，`other-links` は任意のリンクを追加する【文書】．`other-links` に `/` 始まりのパスを書くと，そのまま出力される【実験】．
- `project.resources` の glob（例：`articles/*/v*/*.pdf`）に一致するファイルは出力にそのまま複製される【文書】【実験】．
- `citation` メタデータを書くと，付録に整形済みの引用と BibTeX が出力される．`google-scholar: true` では `citation_*` メタタグが出力される【文書】【実験】．
- 定理型は thm，lem，cor，prp，cnj，def，exm，exr，sol，rem，alg である．証明は `.proof` で書き，番号は付かない【文書】．独自の相互参照型は `kind: float` に限られる【文書】．
- Quarto 1.11.9 の組込み検索は Fuse.js による曖昧一致で，設定は `threshold: 0.1`，`ignoreLocation: true`，`minMatchCharLength: 2` である【実験：生成物の確認】．

### 3.2 GitHub Pages

- ユーザーサイトは `<owner>.github.io` という名前のリポジトリに置き，1 アカウントにつき 1 つである【文書】．
- 公開元は「ブランチからのデプロイ」と「GitHub Actions」から選べる【文書】．
- 独自の Actions ワークフローで公開する場合，`CNAME` ファイルは作られず，既存の `CNAME` ファイルも無視される．独自ドメインはリポジトリ設定（または API）で指定する【文書】．
- apex ドメインの A レコードは `185.199.108.153`，`185.199.109.153`，`185.199.110.153`，`185.199.111.153` である．AAAA レコードは `2606:50c0:8000::153`，`2606:50c0:8001::153`，`2606:50c0:8002::153`，`2606:50c0:8003::153` である【文書】．
- GitHub は apex ドメインを使う場合も `www` サブドメインの併設を推奨している．両方の DNS レコードがあれば，GitHub Pages が両者の間のリダイレクトを自動で設定する【文書】．
- ドメインの検証はプロフィール単位で行い，TXT レコード `_github-pages-challenge-<ユーザー名>.<ドメイン>` を使う．検証後も TXT レコードは残す【文書】．
- HTTPS 証明書は Let's Encrypt から発行される．「Enforce HTTPS」が選べるようになるまで最大 24 時間かかる．余分な A，AAAA，ALIAS，ANAME，CNAME レコードがあると証明書を発行できないことがある【文書】．
- 公開サイトは 1 GB 以下に収める．帯域の目安（ソフトリミット）は月 100 GB，デプロイのタイムアウトは 10 分である【文書】．
- Pages 用の環境 `github-pages` には，既定ブランチだけがデプロイできるよう保護規則を設けることが推奨されている【文書】．デプロイジョブには `pages: write` と `id-token: write` の権限が必要である【文書】．
- GitHub Free では，Pages は公開リポジトリでのみ利用できる．
- サーバー側リダイレクトや HTTP ヘッダの設定方法は，公式文書に記載がない．
- 2026-12-10 時点の最新リリース：`actions/checkout` v7.0.1，`quarto-dev/quarto-actions` v2.2.0，`actions/upload-pages-artifact` v5.0.0，`actions/deploy-pages` v5.0.1．GitHub の文書の例はこれより古いメジャー版を使っている．
- ランナー `ubuntu-26.04` が提供されており，`ubuntu-latest` も 26.04 に移行しつつある【文書】．

### 3.3 実験で判明した制約

設計に影響する次の事項は，公式文書に記載がなく，実験で判明した．

1. **子ディレクトリで出力形式を外せない．** 親ディレクトリの `_metadata.yml` で指定した typst 形式は，子ディレクトリの `_metadata.yml` で `format: html` だけを指定しても残る．`typst: false` などはメタデータの検証エラーになる．一方，`quarto render --to html` でサイト全体を HTML だけでビルドできる．→ §11.4，T3．
2. **著者名の書式．**
   - 一語の筆名を `name: Cryolite` と文字列で書くと，BibTeX が `author = {, Cryolite}` となり，引用キーも `2026` のように著者名を欠く．`name.literal: Cryolite` と書けば，HTML の表題部，引用欄，BibTeX（`author = {{Cryolite}}`），`citation_author` メタタグ，Typst の表題部のすべてで正しく出力される．`name.family: Cryolite` だけを書いた場合も正しい．
   - 日本語の姓名を `name: 試験 太郎` のような文字列で書くと，CSL は「太郎試験」の順に整形する．`family`／`given` に分けると，HTML と BibTeX（`author = {試験, 太郎}`）では正しくなるが，Typst の表題部は「太郎 試験」の順になる．姓名を持つ人物を `literal` で書くと，表示は正しいが BibTeX で姓と名の区別が失われる．
   - → T10．
3. **Typst の既定の文献処理は HTML と食い違う．** Typst 形式の既定では Typst 独自の文献処理が使われ，HTML の Chicago 著者年方式に対して，PDF は番号方式になった．`citeproc: true` を指定すると同じ CSL で処理される．→ §9.4．（Typst は採用しなかった．§9.5）
4. **日本語に続けた相互参照は壊れる．** `@thm-qを参照` と書くと「を参照」までがキーとして読まれ，警告付きで未解決になる．`[@thm-q]を参照` なら正しく「定理 1を参照」となる．→ §9.3．
5. **`citation.version` は使える．** `citation.version` は文書化されていないが，CSL の `version` 変数として整形済み引用（「Version 1.0.」）と BibTeX（`version = {1.0}`）に出力される．文書化されていない挙動なので，Quarto 更新時の確認項目とする．
6. **出力のバイト列は毎回変わる．** `sitemap.xml` の `lastmod` にはビルド時刻が入り，PDF には生成日時が埋め込まれる．
7. **同梱の日本語 UI 文字列．** Quarto 同梱の `_language-ja.yml` では，著者の見出しが「作者」，節参照の接頭辞が「セクション」，Exercise が「練習」である．
8. **Typst PDF で確認できたこと．** IPAex 明朝を指定すると本文に埋め込まれる．定理見出し（「定義 1 (同値関係).」），証明，脚注，数式番号，citeproc による文献表も日本語で出力された．`X/{\sim}` では数式の間隔が崩れた．表題部には版番号と改訂日が出力されない．（Typst は採用しなかった．§9.5）
9. **ロケールは文書全体に適用される．** `lang: ja` の文書では，英語文献の出版年にも「2020年」のように日本語の語が付く．
10. **引用符のない版番号は数値になる．** YAML では `1.10` は 1.1 に，`1.0` は 1 になる．`citation.version` に数値を書くと，引用の処理が失敗してページのレンダリングが止まる．→ §11.3．
11. **ディレクトリのメタデータでのパスの扱い．** `_metadata.yml` の `include-before-body` に `/` 始まりのパスを書くと，エラーも警告もなく無視される．`template-partials` では `/` 始まりのパスが機能する．→ §11.4．
12. **独自の UI 文字列．** `_language.yml` に言語ごとの下位キー（`ja:`，`en:`）で独自のキーを書くと，HTML，Typst，LaTeX の template partial から `$quarto.language.<キー>$` で参照でき，文書の `lang` に応じて切り替わる．→ §11.8．
13. **`csl` の `/` 始まりのパスは解決されない．** ファイルシステムの絶対パスとして Pandoc に渡され，レンダリングが失敗する．→ §9.4.3．
14. **BibLaTeX の `@standard` は法令として整形される．** Chicago の CSL では「Pub. L. Nos.」（日本語の文書では「Legislation Nos.」）が付く．→ §9.4.4．
15. **引用のロケールは文書の `lang` で決まる．** 日本語の文書では，英語の文献にも「2019年a」「Doe と Roe」「「…」」などの日本語ロケールの表記が付く．Pandoc の `locale` の併記や，CSL の `default-locale` では変えられない．→ ロケールだけを改変した CSL で解消した（§9.4.6）．
16. **Typst の PDF の参考文献表には見出しが付かない．** `reference-section-title` を Typst 形式に指定すると，番号のない見出しが付く．HTML 版には影響しない．→ §9.4.5．（Typst は採用しなかった．§9.5）
17. **同じ姓の日本人著者の区別で，名の後にピリオドが付く．** 「(試験太郎. 2020; 試験一郎. 2021)」となる．英語の名では「(Jane Smith 2019; John Smith 2018)」と正しい．→ §9.4.5，U23．
18. **IPAex 明朝だけでは，PDF の欧文に斜体が出ず，引用符が全角の字形になる．** → §9.4.5，U5．（書体の決定と LuaLaTeX の採用で解消した．§9.5）
19. **参考文献表の並び順は文書の `lang` で変わる．** 日本語の文献は読みの順にならず，仮名で表記された姓の位置が，日本語の原稿と英語の原稿とで異なる．→ §9.4.7．
20. **LuaTeX-ja は強調の和文をゴシックにする．** LuaTeX-ja は LaTeX の `\em` を書き換え，`\emph` の和文をゴシック体の斜体にする．`\em` を定義し直して避けた．→ §9.5.4．
21. **Quarto の `classoption` は `_` をエスケープする．** jlreq の版面の指定（`line_length` など）は渡せない．→ §9.5.3．
22. **PDF 形式では，`template-partials` と `include-in-header` の `/` 始まりのパスが解決されない．** HTML 形式では `template-partials` の `/` 始まりのパスが機能する．`_metadata.yml` からの相対パスは機能する．→ §9.5.3．
23. **Quarto は PDF の `reference-section-title` を平文として出力する．** Pandoc 単体では `\section*` になる．→ §9.5.7．
24. **Libertinus Math には太字版がない．** `\boldsymbol` は太字でない字形に代替される．`\mathcal` と `\mathscr` は同じ字形になる．→ §9.5.5．
25. **Quarto の PDF のコールアウトは Font Awesome を埋め込む．** `callout-icon: false` で避けられる．→ §9.5.3．
26. **Quarto の PDF は既定で段落の先頭を字下げしない（parskip）．** `indent: true` で和文の慣行に合わせられる．→ §9.5.3．
27. **`\tracinglostchars=3` で，欠けたグリフをエラーにできる．** → §9.5.3．
28. **LaTeX の強調の順序（`\DeclareEmphSequence`）は，欧文の字形だけで判断し，和文と欧文を同時に切り替える．** 欧文が斜体で和文が正体の文脈（定理の本文）では，強調の和文も正体になり，周囲と区別できない．→ §9.5.4．
29. **等幅の文脈の和文は，LuaTeX-ja の既定では欧文 2 字分の幅にならない．** 11pt の本文では，和文 1 字は 11pt，等幅の欧文 1 字は 5.195pt（Quarto の LaTeX テンプレートが小文字の高さで合わせるため）で，全角の括弧は半角幅になり，和文と欧文の間に空きが入る．→ §9.5.2．
30. **Quarto は，利用者の Lua フィルタを実行する前に，定理を独自の AST の要素に変換する．** 既定の位置のフィルタでは，定理の `Div` を受け取れない．`filters: [quarto, <フィルタ>]` として Quarto の処理の後に実行すると，`<div id="thm-…" class="theorem">` に当たる `Div` を受け取れる．→ §9.5.4，§14．
31. **GitHub の SHA-256 形式のリポジトリには，SHA-1 形式のローカルのリポジトリを push できない．** GitHub は空のリポジトリでも `object-format=sha256` を通知し，push は `the receiving end does not support this repository's hash algorithm` で失敗する．→ §12.6．
32. **GitHub は，`LICENSES/` だけに置いたライセンス文を，リポジトリのライセンスとして表示しない．** 本リポジトリと `fsfe/reuse-tool` では，リポジトリのページにライセンスが表示されず，API でもライセンスは未検出だった．ルートに 2 つのライセンスファイルを置いた `serde-rs/serde`（`LICENSE-APACHE`，`LICENSE-MIT`）と `github/docs`（`LICENSE` に CC BY 4.0，`LICENSE-CODE` に MIT）では，「… licenses found」と両方が表示された．本リポジトリも，ルートに `LICENSE` と `LICENSE-CODE` を置いた後は「CC-BY-4.0, MIT licenses found」と表示された（いずれも 2026-12-10 に確認）．→ §15.3，T16．
33. **Quarto は，citeproc をすべての Lua フィルタの後に実行する．** `filters` で `quarto` の後に置いたフィルタも，`at: post-quarto` や `at: post-render` のフィルタも，整形前の引用（`[@key]`）を受け取る．`filters` に `citeproc` を書くと，Quarto のフィルタがエラーで止まる．Quarto のソースにも「citeproc at the very end」とある【実験】．→ §9.4.5，U23．
34. **節の参照の語を `_language.yml` で空にすると，番号の前に改行しない空白が残る．** `crossref.sec-prefix: ""` で空にすると残らない．語は常に番号の前に置かれ，後に置く設定はない．ディレクトリの `_metadata.yml` の `language` に `ja:` を付けると，日本語の文書の語だけを上書きできる【実験】．→ §9.2，§9.3，§11.8．
35. **Pandoc は，「……」と「——」を LaTeX の `\ldots` と `---` に変換する．** PDF では欧文の書体（Libertinus Serif）の省略記号とダッシュになり，和文の三点リーダーと二倍ダーシにならない．文字のまま LaTeX に渡せば，LuaTeX-ja が和文の書体で組む【実験】．→ P1，U27．
36. **Quarto の PDF は，コードの長い行を折り返さない．** 行は右の余白にはみ出し，LaTeX のログにも警告が出ない．`code-overflow: wrap` は HTML だけに効く【実験】．→ P1，U28．
37. **図表の見出しの区切りは，既定では半角のコロン（「図 1: 見出し」）である．** `crossref.title-delim` は HTML だけに効き，区切りの後に半角の空白が加わる．PDF の区切りは caption パッケージの設定による【実験】．→ P1，U29．
38. **Quarto は，定理などの番号を HTML では通し番号，PDF では節ごとの番号にする．** 同じ定理が HTML で「定理 2」，PDF で「定理 6.1」となる．Quarto が LaTeX で `\newtheorem{theorem}{定理}[section]` のように宣言するためである．プリアンブルで `\counterwithout{theorem}{section}` とすると，PDF も通し番号になる．図，表，式の番号は一致する【実験】．→ U32．
39. **姓と名を分けて書いた著者名は，HTML の表題部，`citation_author` メタタグ，PDF の `\author` で「名 姓」の順になる．** 日本語の名前では「太郎 試験」となる．`literal` も併せて書くと表示は直るが，Quarto が生成する BibTeX では姓と名の区別がなくなる【実験】．→ P2，U31．
40. **Quarto の組込み検索は，空白で区切った複数の語の検索（AND 検索）に対応しない．** 連続した文字列は，日本語でも 2 文字から長い句まで，部分文字列として見つかる．読み（かな）では漢字の語は見つからない【実験】．→ P5，U34．
41. **Quarto のフィードの項目の日付は `date` から作られる．** 版スナップショットを対象とするフィードでは，この版の公開日（`date-modified`）ではなく初版の公開日になる．日付の時刻は，ビルドする計算機のタイムゾーンの 0 時になる（JST では前日の 15:00 GMT）【実験】．→ P6，U35．
42. **ルートに置いた `robots.txt` は，Quarto が生成するものに代わってそのまま出力される．** Quarto が生成する `Sitemap` の行は加わらない【実験】．→ P8，U8．
43. **日付の表示形式は出力ごとに異なる．** 既定では，HTML の表題部は「2027年1月15日」，一覧は「2027/03/01」，PDF は front matter の値のまま（「2027-01-15」）になる．`date-format: iso` とすると HTML も「2027-01-15」になる【実験】．→ P7，U36．
44. **コールアウトの相互参照の語は，日本語の文書でも英語になる．** `#imp-` の参照は「Important 1」となる．見出しの語は `_language.yml` で変えられる【実験】．→ P4．
45. **Quarto の HTML は，MathJax を `https://cdn.jsdelivr.net/npm/mathjax@4/tex-chtml.js` から読み込む．** 4 系の中の版は固定されない【実験：生成物の確認】．→ T12，P18．
46. **Quarto が読み込む microtype は，行末の約物をわずかに余白へ突き出す（character protrusion）．** 参考文献表の行末の「.」が，版面の右端を約 1.6pt 越えた．LaTeX は警告を出さない．tcolorbox（コールアウト）は verbatim パッケージを読み込み，`verbatim` 環境を定義し直す【実験】．→ §9.5.3，§9.5.6．
47. **一覧の `contents` のパターンが `*` で始まると，どの深さのディレクトリにも一致する．** `articles/index.qmd` の `contents: "*/index.qmd"` は，各論考の最新版に加えて版スナップショット（`articles/<slug>/v<版>/index.qmd`）にも一致した．`"./*/index.qmd"` と書くと直下のディレクトリだけに一致する．ホームの `"articles/*/index.qmd"` のようにディレクトリ名で始まるパターンは，そのディレクトリの直下だけに一致する【実験】．→ §10.1．
48. **フィードはページ単位で作られ，ページ内のすべての一覧の項目を含む．** `feed` を 1 つ目の一覧だけに指定しても，同じページの 2 つ目の一覧の項目もフィードに入った．フィードには `website.title`（または `feed.title`）が必要で，ないと警告を出してフィードを作らない【実験】【Quarto 1.11.9 のソース】．→ §10.1，U38，U39．
49. **種別のディレクトリの `_metadata.yml` で与えた著者は，そのディレクトリの一覧ページ（`index.qmd`）にも継承され，表題部に「著者」欄が出る．** 一覧ページの front matter で `author: []` や `author: ""` としても消えず，`null` と `false` はメタデータの検証エラーになる【実験】．→ U40．
50. **一覧の対象の文書がないと，Quarto は警告を出す（`WARN: The listing in '…' using the following contents: … doesn't match any files or folders.`）．** サイトのビルドは成功する．また Quarto は，サイトをレンダリングすると `.gitignore` に `**/*.quarto_ipynb` を加える【実験】．→ §13.3．
51. **HTML 版の定理の本文の欧文は，欧文の字形を斜体を持つフォントから取る場合だけ斜体になる．** 定理の本文には `font-synthesis-style: none` を指定している（和文の疑似斜体を防ぐため．§9.5.4）．Windows 11 の Chrome（2026-12-10）では，Quarto の既定の書体の指定（Bootstrap の `system-ui` 始まり）と，和文フォントを先頭に置いた指定のどちらでも，定理の本文の欧文が正体になった．欧文フォント（Segoe UI，Times New Roman）を先頭に置くと斜体になった．その場合，和文に接する「……」は欧文の字形（ベースラインの点）になる【実験】．→ U5．
52. **サイト名の ASCII のアポストロフィは，HTML では組版用の引用符になり，フィードではそのまま残る．** `website.title: "Cryolite's Miscellany"` は，HTML の `<title>`，ナビゲーションバー，`og:title` と `og:site_name` では Pandoc の smart 拡張で `Cryolite’s`（U+2019）になり，フィードの `<title>` では `Cryolite's` のままだった．`\'` でエスケープすると HTML は `'` になるが，フィードの題名に `\` が残る．設定に `’` を直接書くと，どちらも `’` になる【実験】．→ U38（設定に `’` を書くことにした）．
53. **GitHub Pages は，公開元の設定の前から「ブランチからのデプロイ」で動いていた．** push のたびに組込みのワークフロー「pages build and deployment」が Jekyll でリポジトリの中身を組み，https://cryolite.github.io/ で公開していた．README がトップページになり，`CLAUDE.md` や `.qmd` の原稿はそのまま公開され，`_` で始まるディレクトリは出なかった．公開元を GitHub Actions に切り替えた直後も，この Jekyll 版の公開は続いていた．公式文書は，公開元を切り替えたときに既存のデプロイがどうなるかを述べていない【実験：2026-12-10．GitHub の公開 API と，サイトへの HTTP の要求で確認】．切り替えた後の最初の push（`622b83d`）では，組込みのワークフローは動かず，独自のワークフロー（Publish）だけが動いた．公開中のサイトは，切り替えの前の最後の組み立て（`3efb83c` を組んだもの．ページの中のスタイルシートの URL に付く版の値で確認）のままだった【実験：2026-12-10】．→ §13.4．
54. **`reference-location: margin` は，HTML の文書の配置を変え，余白の注が重なることがある．** 幅の広い画面（1400 px）では，注が本文の右の余白に置かれ，ページ全体が左に寄る．幅 1000 px では本文の幅が狭くなる（1 行約 43 字が約 35 字になった）．狭い画面（540 px）では，注は参照した段落の直後に挟まる．長い注の近くに次の注があると，余白で 2 つの注が重なった（1400 px）．脚注（既定）では，番号にポインタを重ねると注の内容が浮かんで表示される（`footnotes-hover` の既定は `true`）【実験：Windows 11 の Chrome．2026-12-10】．→ U37．
55. **`reference-location: margin` を PDF にも効かせると，本サイトの版面では傍注が崩れる．** Quarto は `sidenotes` パッケージで注を余白に置く．本文 41 字を左右中央に置く版面（§9.5.3）では余白が狭く，注が 1 字ずつ縦に並んでページからはみ出し，長い注の一部はページの下端から外れて見えなくなった（LaTeX のログに行のはみ出しが 177 件）．`format: html: reference-location: margin` と HTML だけに指定すると，PDF は脚注のままになる【実験：2026-12-10】．→ U37．
56. **Quarto は，404 ページ（`404.qmd`）のサイト内のリンクと資源を，サイトの根からの絶対パスで出力する．** 本文のリンクは `/./articles/index.html`，スタイルシートとスクリプトは `/site_libs/…` となり，`quarto:offset` は `/` になる．存在しない深い階層の URL（`/articles/no-such-work/v9.9/`）に 404 ページを返す試験用のサーバーで，表示とリンクが正しいことを確かめた．404 ページは，検索の索引（`search.json`）とサイトマップに含まれない【実験：2026-12-10】．サイトをドメインの根（`https://cryolite.net/`）で公開する前提で成り立つ．→ §10.4．
57. **GitHub Pages は，デプロイが 1 つもない状態でも，独自ドメインの設定と HTTPS の証明書の発行ができた．** 公開元を GitHub Actions にし，以前の Jekyll 版を取り下げ，ワークフローのデプロイを止めた状態で，独自ドメイン `cryolite.net` を設定し，DNS のレコードを加えると，Let's Encrypt の証明書（`cryolite.net` と `www.cryolite.net`）が発行された．`https://cryolite.net/` は 404 を返し，`www` からは `https://cryolite.net/` に転送された．Enforce HTTPS を有効にしても，`http://cryolite.net/` は転送されずに 404 を返した【実験：2026-12-11】．同じ日に，デプロイを有効にして最初のデプロイが済んだ後には，`http://cryolite.net/` は `https://cryolite.net/` に 301 で転送された．デプロイがなかったためか，設定の反映に時間がかかったためかは分からない【実験：2026-12-11】．→ §13.4．
58. **Quarto が生成する Bootstrap のスタイルシートは，ローカルのビルドと CI のビルドとで規則の並び順が違った．** 同じコミットを，ローカル（Ubuntu 26.04 / WSL 2）と CI（`ubuntu-26.04` のランナー）で `quarto render --to html` でビルドすると，`site_libs/bootstrap/bootstrap-<ハッシュ>.min.css` の大きさと規則の集合は同じだったが，bslib の規則（`.bslib-…`，`.tab-content>….html-fill-container` など）の位置が違い，このためファイル名のハッシュも違った．HTML は，このファイル名を除いて一致した．原因は調べていない．サイトマップの日時（`lastmod`），検索の索引（`search.json`）の項目の並び順，フィードの生成日時（`lastBuildDate`）も，ビルドのたびに変わる【実験：2026-12-11】．→ §13.4．
59. **要旨（`abstract`）の見出しは，日本語の文書では HTML も PDF も「概要」になる．** HTML は Quarto の日本語の語（`section-title-abstract`）による．PDF は jlreq の `\abstractname` による．front matter の `abstract-title` で変わるのは HTML だけだった．プリアンブルで `\abstractname` を定義し直しても，Quarto が読み込む babel（`provide=*`）が文書の開始時に日本語の見出しの語を設定し直すので，「概要」のままだった．babel の `\setlocalecaption{japanese}{abstract}{…}` なら変えられたが，英語の文書（`lang: en`）では日本語の言語が読み込まれないためエラーになり，`\captionsjapanese` が定義されている場合に限ると，日本語の文書は「要旨」，英語の文書は「Abstract」になった【実験：2026-12-11】．→ §9.2，§9.5.3，U44．
60. **Unicode の上付き・下付きの文字（₁ など）は，PDF 版で和文として扱われ，生成が止まる．** LuaTeX-ja は既定で U+2070〜U+209F（Superscripts and Subscripts）を和文の文字（文字の範囲 3）として扱う．和文のフォント（Noto Serif CJK JP，Noto Sans CJK JP）にはこれらの字形がないので，`\tracinglostchars=3` によって `Missing character: There is no ₂ (U+2082)` で止まる．欧文のフォントのうち Libertinus Serif と DejaVu Sans Mono にはあり，TeX Gyre Heros にはない．ギリシャ文字も既定で和文として扱われるので，本文の「ΔU₁」のような書き方では「Δ」と「U」の間に和欧文間の空きが入る．どちらも，プリアンブルで文字の範囲を欧文に変えれば避けられた（`\ltjdefcharrange` と `jacharrange`）．しかし今後のすべての文献の組版が変わるので採らず，数式は TeX の記法で書くことにした（2026-12-11．既存の文献の移行で判明）【実験：2026-12-11】．→ §9.5.2．

---

## 4. 全体構成

```text
 著者の環境（WSL 2 / Ubuntu / VS Code）             GitHub                              閲覧者
 ┌──────────────────────────────┐   git push   ┌─────────────────────────────────┐
 │ 原稿 .qmd / 図 / 文献 .bib      │ ───────────▶ │ Cryolite/cryolite.github.io      │
 │ quarto preview（確認）          │  （著者が実施）│  main ブランチ ＝ 公開状態         │
 │ 版の公開時のみ:                 │              │  版タグ articles/<slug>/v<版>      │
 │  quarto render … --to pdf     │              └──────────────┬──────────────────┘
 │  → PDF を版ディレクトリに固定     │                             │ push（main）
 └──────────────────────────────┘              ┌──────────────▼──────────────────┐
                                               │ GitHub Actions                   │
                                               │  quarto render --to html         │
                                               │  参照の警告を検査                   │
                                               │  upload-pages-artifact           │
                                               │  deploy-pages                    │
                                               └──────────────┬──────────────────┘
                                                              ▼
                                               GitHub Pages ── https://cryolite.net/ ──▶ ブラウザ，RSS リーダー，
                                                                                       検索エンジン，文献管理ソフト
```

構成上の原則は次のとおりである．

1. **原稿の正本は Git リポジトリ**である．サイトは原稿から機械的に生成される派生物とする．
2. **main ブランチは常に公開状態を表す．** main へのすべての push がそのままデプロイされる．
3. **版の記録は Git タグと版ディレクトリで行う．** タグは原稿の同一性を，版ディレクトリは固定 URL と固定 PDF を担う．
4. **CI はサイトの HTML だけを生成する．** PDF は版を公開するときに一度だけ生成し，以後は再生成しない（§11，T3）．

---

## 5. コンテンツ分類

### 5.1 分類の考え方

コンテンツは次の 2 つの軸で分類する．

- **文書種別**：文書の性格を表す．URL，版管理の有無，出力形式，書誌情報の扱いを決める．文書ごとに作成時に決め，以後変更しない．
- **主題**：Quarto の `categories` で表す（例：方法論，科学哲学，麻雀 AI，機械学習）．後から追加・変更してよい．

### 5.2 文書種別

| 種別 | URL | 想定する内容 | 版管理 | 出力 | 書誌情報と引用欄 |
| --- | --- | --- | --- | --- | --- |
| 論考（articles） | `/articles/<slug>/` | 体系的な方法論（例：『議論の知的効用原則』），科学哲学の論考（例：『商集合実在論』），研究報告と技術文献（麻雀 AI，機械学習） | 版番号と版ごとの固定 URL | HTML＋PDF | 完全（引用欄，Google Scholar 用メタタグ） |
| エッセイ（essays） | `/essays/<slug>/` | 一般読者向けのエッセイ | 版番号なし（Git の履歴） | HTML | 簡易（任意） |
| 研究ノート（notes） | `/notes/<slug>/` | 研究ノート，未完成の着想 | 版番号なし（Git の履歴）．未完成であることを明示する | HTML | 簡易（任意） |
| プロジェクト（projects） | `/projects/<slug>/` | 研究開発プロジェクトの紹介 | なし | HTML | なし |
| 固定ページ | `/about/` など | 著者紹介，版と引用の方針など | なし | HTML | なし |

- **論考の種別の名前と URL**（U43．2026-12-11 決定）：学術文献の体裁を取る文献の種別を，日本語では「論考」，ディレクトリと URL では `articles` と呼ぶ．当初は「著作」と `works` だったが，対象の範囲が広すぎる．一方，査読付きの学術論文だけを載せるわけではないので，「論文」や `papers` は仰々しい．「論考」は，サイトの説明文（U38）とライセンス方針（U19）ですでにこの種別を指して使っていた語である．「著作」は，同じページに出る「著作権」「第三者の著作物」とも紛れる．`/works/` の下に公開したものはなかったので，URL を変えても公開済みの URL は壊れない．

### 5.3 論考の下位区分

論考は 1 つの種別にまとめる．論証を主とするもの，方法論，技術報告などの区別は，`citation.type`（CSL の文献種別）と `categories` で表す．たとえば論証を主とするものは `article`，技術報告は `report`，書籍規模の体系的著作は `book` とする．どの文献種別を使うかは CSL スタイルの選定（U4）と合わせて決める．

### 5.4 種別の変更と発展

文書種別は文書の同一性の一部として扱い，変更しない．研究ノートが論考に発展した場合は，新しい論考として公開する．元のノートは削除せず，発展先へのリンクを加える．やむを得ず URL を移す場合は `aliases` で旧 URL にリダイレクトページを残す．

---

## 6. URL 設計

### 6.1 原則

1. **恒久性**：公開した URL は変更・削除しない．
2. **変わりうる属性を URL に含めない**：主題，日付，ファイル形式，実装技術は含めない．文書種別は不変の属性なので含める（§5.4，T6）．
3. **可読性**：スラッグは ASCII の小文字，数字，ハイフンだけで構成する．日本語は URL エンコードされて読みにくくなるため使わない．
4. **ディレクトリ形式**：各文書は 1 つのディレクトリと `index.qmd` で構成する．正規の URL は末尾スラッシュ形式とする．

### 6.2 URL 一覧

| URL | 内容 |
| --- | --- |
| `https://cryolite.net/` | ホーム（新着一覧，サイト全体の RSS） |
| `/articles/` | 論考の一覧 |
| `/articles/<slug>/` | 論考の最新版（**恒久 URL**） |
| `/articles/<slug>/v<版>/` | 論考の特定の版（**固定 URL**） |
| `/articles/<slug>/v<版>/<slug>-v<版>.pdf` | 特定の版の PDF（固定） |
| `/versions/` | 版の公開履歴：全論考の版の一覧（フィードなし．U39） |
| `/essays/`，`/essays/<slug>/` | エッセイの一覧と各エッセイ |
| `/notes/`，`/notes/<slug>/` | 研究ノートの一覧と各ノート |
| `/projects/`，`/projects/<slug>/` | プロジェクトの一覧と各プロジェクト |
| `/about/` | 著者について |
| `/policies/` | 版，引用，ライセンスなどの方針の一覧 |
| `/policies/license/` | ライセンス方針（§15） |
| `/policies/versioning/` | 版管理規約（§11） |
| `/index.xml`，`/articles/index.xml`，`/essays/index.xml`，`/notes/index.xml` | RSS |
| `/404.html` | 404 ページ |
| `/search.json`，`/sitemap.xml`，`/robots.txt`，`/listings.json`，`/site_libs/` | Quarto が生成する（予約） |

### 6.3 スラッグの規則

- 正規表現 `^[a-z0-9]+(-[a-z0-9]+)*$` に一致すること．
- 英語の語またはローマ字で書く（例：`quotient-set-realism`．実際のスラッグは著者が決める）．
- 公開後は変更しない．
- 種別をまたいで一意にすることを推奨する．
- 論考ディレクトリの直下では，`v` に版番号を続けた名前（`v1.0` など）と言語コード（`en` など）を予約する．

### 6.4 版の URL と PDF

- 版 `1.2` の固定 URL は `/articles/<slug>/v1.2/` とする．
- PDF は版ごとに置く（例：`/articles/<slug>/v1.2/<slug>-v1.2.pdf`）．ダウンロード後も区別できるよう，ファイル名に版を含める．
- 「常に最新の PDF」を指す固定 URL は設けない．最新版の恒久 URL は HTML ページとし，そこから最新版の PDF にリンクする（T4）．

### 6.5 正規 URL の表記

Quarto は，サイト内リンクとサイトマップに `…/index.html` 形式の URL を出力する【実験】．`/articles/<slug>/` と `/articles/<slug>/index.html` は同じ資源を指す．書誌情報（`citation.url`），引用方法の案内，外部への告知では末尾スラッシュ形式を正とする．

### 6.6 ドメイン

- 正規のドメインは `https://cryolite.net/`（apex）とする．
- `www.cryolite.net` にも DNS レコードを設け，GitHub Pages の自動リダイレクトで apex に転送する（§3.2．U15．2026-12-11 決定）．
- HTTPS を強制する．

### 6.7 言語

- サイトの既定言語は日本語（`lang: ja`）とする．英語の文書は front matter に `lang: en` を書く．Quarto は文書単位で UI 文字列と組版規則を切り替える【文書】．
- Quarto には，言語の切り替えや言語別のナビゲーションを持つ多言語サイトの機能が見当たらない（公式文書で確認できなかった）．このため英語の文書も同じ URL 体系に置く．
- 同一の論考を翻訳した版の URL は未確定である（U10）．案：原著の論考ディレクトリの直下に言語コードのディレクトリ（`/articles/<slug>/en/`）を置き，翻訳には独自の版系列を持たせる．

---

## 7. ディレクトリ構成

```text
cryolite.github.io/
├── _quarto.yml                 # サイト共通設定（quarto-required で Quarto の版を固定）
├── _language.yml               # UI 文字列（実装済み．U6）
├── index.qmd                   # ホーム（新着一覧と RSS．一覧は実装済み）
├── 404.qmd                     # 404 ページ（実装済み．本文は著者が承認した文案．U41）
├── about/index.qmd             # 著者について（本文は著者が書く．U41）
├── versions/index.qmd          # 版の公開履歴（実装済み．フィードは置かない．U39）
├── policies/
│   ├── index.qmd               # 方針の一覧（実装済み）
│   ├── license/index.qmd       # ライセンス方針（実装済み）
│   └── versioning/index.qmd    # 版管理規約（実装済み）
├── articles/
│   ├── index.qmd               # 論考一覧と RSS（対象は ./*/index.qmd ＝ 各論考の最新版のみ．§3.3 の 47）
│   ├── _metadata.yml           # 論考の共通設定（出力形式，引用欄，Google Scholar など）
│   └── <slug>/
│       ├── index.qmd           # 最新版の原稿（main 上では常に最新の公開版と一致）
│       ├── references.bib      # この論考の参考文献データ（BibTeX 形式．§9.4.4）
│       ├── chicago-author-date-cryolite.csl  # 標準の CSL（改変版）の複製（§9.4.3）
│       ├── figures/            # この論考の図
│       └── v<版>/              # 版スナップショット（凍結領域）
│           ├── _metadata.yml   # 付帯設定（検索からの除外，版の告知）
│           ├── index.qmd       # 公開時点の原稿の完全な複製
│           ├── references.bib  # 同上
│           ├── figures/        # 同上
│           └── <slug>-v<版>.pdf # 公開時に一度だけ生成した PDF
├── essays/
│   ├── index.qmd               # エッセイの一覧と RSS（実装済み）
│   └── <slug>/index.qmd
├── notes/
│   ├── index.qmd               # 研究ノートの一覧と RSS（実装済み）
│   ├── _metadata.yml           # 研究ノートの告知（実装済み．文言は _language.yml．U13，U41）
│   └── <slug>/index.qmd
├── projects/
│   ├── index.qmd               # プロジェクトの一覧（実装済み．フィードは置かない）
│   └── <slug>/index.qmd
├── assets/
│   ├── styles.scss             # HTML 版の共通スタイル（強調と定理の本文の字形など．§9.5.4）
│   ├── csl/
│   │   ├── upstream/styles/<コミット ID>/chicago-author-date.csl  # 上流のスタイル（改変しない．§9.4.2）
│   │   ├── upstream/locales/<コミット ID>/locales-en-US.xml       # 上流のロケール（改変しない．§9.4.2）
│   │   └── derived/<スタイルとロケールのコミット ID>/chicago-author-date-cryolite.csl  # 改変版（生成物．§9.4.6）
│   └── images/                 # サイト共通の画像（SNS 用の既定画像など）
├── _templates/                 # template partial，原稿テンプレート，Lua フィルタ
│   ├── manuscripts/            # 原稿テンプレート（article，essay，note．実装済み）
│   ├── html/title-metadata.html  # 表題部の版番号，固定 URL，版の告知（実装済み．§11.8）
│   ├── html/theorem-cjk.lua    # 定理の本文の和文を <span class="cjk"> で囲む Lua フィルタ（実装済み．§9.5.4）
│   └── latex/
│       ├── preamble.tex        # PDF の共通プリアンブル：フォント，版面，強調，数式（実装済み．§9.5）
│       ├── title.tex           # PDF の表題部：版番号，初版公開日，この版の公開日（実装済み．§11.8）
│       ├── ja-punct.lua        # 和文に接する「…」「—」を和文の書体で組ませる Lua フィルタ（PDF 版と HTML 版．実装済み．§9.5.3）
│       └── after-body.tex      # PDF の奥付：版，公開日，固定 URL，著作権，ライセンス（実装済み．§11.8，§15.5）
├── _tests/typesetting/         # 組版テスト用の文献（実装済み．§9.5.6．サイトには出力しない）
├── scripts/                    # 版スナップショット作成と検査の補助（必要最小限）
│   ├── check-versions.ts       # 版の検査（実装済み．§11.7）
│   ├── make-snapshot.ts        # 版スナップショットの作成（実装済み．§11.6）
│   ├── build-csl.ts            # CSL の改変版の生成と検査（実装済み．§9.4.6）
│   ├── setup-fonts.sh          # PDF 用フォントの取得と検証（実装済み．§12.5）
│   └── test-typesetting.sh     # 組版テスト（実装済み．§9.5.6）
├── _freeze/                    # 計算を伴う文書を導入した場合のみ（コミットする）
├── _design/architecture.md     # 本書
├── .github/workflows/publish.yml  # 版の検査，ビルド，デプロイ（実装済み．§13.2）
├── .gitignore                  # _site/，.quarto/ を除外
├── LICENSES/                   # ライセンス文（MIT.txt，CC-BY-4.0.txt．改変しない．§15.3）
├── LICENSE                     # LICENSES/CC-BY-4.0.txt の複製（GitHub での表示用．§15.3）
├── LICENSE-CODE                # LICENSES/MIT.txt の複製（GitHub での表示用．§15.3）
├── REUSE.toml                  # ファイルごとのライセンスの宣言（§15.4）
├── README.md
└── CLAUDE.md
```

### 7.1 配置の規則

1. **文書ディレクトリの自己完結**：本文の内容に影響する入力（原稿，図，文献データ，数式マクロ）は，すべてその文書のディレクトリ内に置く．サイト共通の入力は表示層（テーマ，テンプレート，UI 文字列）に限る．論考では，CSL も標準の CSL の複製を論考のディレクトリに置く（§9.4.3）．これは版スナップショットの完全性のための規則である（§11.4）．
2. **文書間リンク**：他の文書へのリンクは，`/articles/<slug>/index.qmd` のように `/` で始まるパスで書く．Quarto が深さに応じた相対リンクに変換するため，版スナップショットに複製してもリンクが壊れない【実験】．
3. **生成物をコミットしない**：`_site/` と `.quarto/` はコミットしない．例外は版の PDF（固定成果物）と `_freeze/`（Quarto の推奨）だけである．

---

## 8. 文書メタデータ仕様

### 8.1 共通規則

- 日付は `YYYY-MM-DD` の形で直接書く．`today`，`now`，`last-modified` は使わない．これらはビルドした時刻やファイルの更新日時に依存し，CI ではリポジトリを取得した時刻になってしまう（§3.1）．
- 文書中の日付は，`YYYY-MM-DD` の形（例：2026-12-07）か「YYYY 年 M 月 D 日」の形（例：2026 年 12 月 7 日）で書く．後者では，数字と「年」「月」「日」の間に半角の空白を入れ，月と日に 0 を補わない．どちらを使うかは文脈に応じて選ぶ．これ以外の形（2026/12/07，2026年12月7日 など）は使わない．front matter の日付は，前項のとおり `YYYY-MM-DD` で書く．この規則は，原稿の本文と改訂履歴，設計文書，README，CLAUDE.md など，このリポジトリで管理するすべての文書に適用する（U45．2026-12-12 決定）．ただし，次のものは変えない．
  - 公開済みの版スナップショット（§11.4）．そこに残る他の形の日付はそのままとする．
  - 組版テストの例文（`_tests/typesetting/index.qmd` の「和欧混植」の段落）．日付は，数字と和文が接する組み方を確かめるための入力だからである（2026-12-12 著者の判断）．
  - §3.3 の 43 の例（「2027年1月15日」「2027/03/01」）．Quarto の既定の表示形式を説明するための例だからである（2026-12-12 著者の判断）．
- 日付の表示形式は ISO 形式（「2027-01-15」）とする（U36．2026-12-10 決定）．`_quarto.yml` の `date-format: iso` で，HTML の表題部と一覧も PDF（front matter の値をそのまま表示する）と同じ形式になる（§3.3 の 43）【実験】．
- 著者の表記は「Cryolite」とする（U1）．一語の筆名なので `name.literal` で書く．所属と ORCID は記載しない（U1．2026-12-10 決定）．共著者など姓名を持つ人物は `family` と `given` に分けて書く（T10）．
- 日本語名の共著者は，`family` と `given` に加えて，`literal` に「姓 名」の順の表記を書く（U31．2026-12-10 決定）．Quarto は `family` と `given` から「名 姓」の順の表記を作るので，`literal` がないと表題部，`citation_author` メタタグ，PDF の著者名が「太郎 試験」となる（§3.3 の 39）．`literal` を書くと，Quarto が生成するこの文書の BibTeX では姓と名の区別がなくなる．例：

  ```yaml
  author:
    - name:
        literal: Cryolite
    - name:
        literal: 試験 太郎
        family: 試験
        given: 太郎
  ```

- 種別ごとの共通設定は，そのディレクトリの `_metadata.yml` に置く．原稿の front matter には文書固有の情報だけを書く．

### 8.2 論考の front matter

```yaml
---
title: "<題名>"
subtitle: "<副題>"                  # 任意
author:
  - name:
      literal: Cryolite            # 筆名（§8.1）．所属と ORCID は書かない（U1）
date: 2027-01-15                   # 初版（最初に公開した版）の公開日．以後変更しない
date-modified: 2027-03-01          # この版の公開日
abstract: |
  <要旨>
description: "<SNS と一覧に表示する短い説明>"
keywords: ["<語>", "<語>"]
categories: ["<主題>"]
bibliography: references.bib
csl: chicago-author-date-cryolite.csl  # 論考のディレクトリに置いた標準の CSL の複製（§9.4.3）
license:                           # 論考では明記する（§15.5）．単一の値で書き，配列にしない
  text: "特記のない限り，本文と自作の図表等は CC BY 4.0，文中のオリジナルのサンプルコードは MIT License の下で提供する．第三者の著作物を除く．"
  url: "https://cryolite.net/policies/license/"
copyright: "© 2027 Cryolite"       # 初版の公開年と著者名
citation:
  type: article                    # CSL の文献種別（article / report / book など）
  version: "1.1"                   # 版番号の正本
  issued: 2027-03-01               # この版の公開日（date-modified と同じ値）
  url: https://cryolite.net/articles/<slug>/v1.1/
  pdf-url: https://cryolite.net/articles/<slug>/v1.1/<slug>-v1.1.pdf
format:
  html:
    other-links:
      - text: "PDF（第 1.1 版）"
        icon: file-pdf
        href: /articles/<slug>/v1.1/<slug>-v1.1.pdf
---
```

| キー | 必須 | 意味と規則 |
| --- | --- | --- |
| `title`，`subtitle` | `title` は必須 | 題名，副題 |
| `author` | 必須 | `name.literal: Cryolite`．共著者は `name.family` と `name.given`（日本語名の共著者は `name.literal` も書く．§8.1．U31）．Cryolite には所属（`affiliations`）と ORCID（`orcid`）を書かない（U1）．論考では共通設定に頼らず，原稿の front matter に書く（版スナップショットの自己完結性のため） |
| `date` | 必須 | 初版の公開日．以後変更しない |
| `date-modified` | 必須 | この版の公開日 |
| `abstract` | 必須 | 要旨 |
| `description` | 必須 | SNS と一覧に表示する短い説明．書かないとサイト全体の説明で代用される【実験】 |
| `keywords`，`categories` | `categories` は必須 | キーワード，主題 |
| `lang` | 任意 | 既定は `ja`．英語の文書は `en` |
| `bibliography` | 引用する場合 | 論考ディレクトリ内の `references.bib`（相対パス．検査 V9） |
| `csl` | 必須 | 論考ディレクトリに置いた標準の CSL の複製のファイル名（相対パス．検査 V9） |
| `citation.type` | 必須 | CSL の文献種別 |
| `citation.version` | 必須 | 版番号の正本．CSL の `version` として引用欄と BibTeX に出力される（§3.3） |
| `citation.issued` | 必須 | この版の公開日 |
| `citation.url` | 必須 | この版の固定 URL（末尾スラッシュ形式） |
| `citation.pdf-url` | 必須 | この版の PDF の URL（`citation_pdf_url` メタタグになる） |
| `format.html.other-links` | 必須 | この版の PDF へのリンク．`/` で始まるパスで書く |
| `doi` | 任意 | DOI を取得した場合のみ（U9） |
| `license` | 必須 | 単一の文字列かオブジェクト（`text` は平文，`url` は絶対 URL）．既定の内容は §15.5 |
| `copyright` | 必須 | 文字列「© <初版の公開年> Cryolite」 |

最新版の原稿でも，`citation.url` はその版の固定 URL を指す．引用は版を特定して行うべきだからである．同じ値が複数の箇所に現れる（`citation.version` と URL 中の版番号，`date-modified` と `citation.issued`）．これらが一致しているかどうかは検査で確認する（§11.5 の I5）．

### 8.3 論考の共通設定（`articles/_metadata.yml`）の概略

```yaml
# 概略．現在のファイルには，以下のすべてを実装してある（2026-12-10）．
format:
  html:
    template-partials: [/_templates/html/title-metadata.html]
  pdf:
    pdf-engine: lualatex
    documentclass: jlreq
    classoption: [paper=a4, fontsize=11pt]
    indent: true
    callout-icon: false
    latex-auto-install: false
    include-in-header: ../_templates/latex/preamble.tex
    template-partials: [../_templates/latex/after-body.tex]
format-links: false         # 再生成される PDF へのリンクを出さず，other-links で固定 PDF を示す
google-scholar: true        # 論考一覧のページ（articles/index.qmd）では false にする
number-sections: true
```

### 8.4 エッセイ，研究ノート，プロジェクト

- front matter は `title`，`author`，`date`，`date-modified`，`description`，`categories`，任意の `image` とする．
- `author` は，論考と同じく各原稿の front matter に書く（U40．2026-12-10 決定）．種別の `_metadata.yml` で与えると，一覧ページにも「著者」欄が出て，消せないためである（§3.3 の 49）．原稿テンプレートに `name.literal: Cryolite` を書いてある．
- `license` と `copyright` は `_quarto.yml` の既定値に従う．異なるライセンスを適用する場合だけ front matter に書く（§15.7）．
- 研究ノートには，状態（着想，検討中など）を表示しない．全ノートの表題部に，「未完成の着想や検討の記録であり，予告なく改訂される」旨の共通の告知を付ける（U13．2026-12-10 決定）．
  - 告知は，HTML の表題部の部品（`_templates/html/title-metadata.html`）で出す．`notes/_metadata.yml` が `cryolite.note: true` とこの部品を指定する．一覧ページ（`notes/index.qmd`）では `cryolite.note: false` として打ち消す【実験】．
  - 文言は `_language.yml` の `cryolite-note-notice` で与える．与えていない言語では告知を表示しない【実験】．文言は，AI の文案から著者が選んだ（U41．2026-12-10）．日本語は「この研究ノートは，未完成の着想や検討の記録であり，予告なく改訂される．版番号を持たないので，過去の時点の内容は，GitHub 上の原稿の変更履歴で確かめられる．」，英語は「This research note records unfinished ideas and work in progress, and may be revised without notice. It has no version number; earlier states can be found in the change history of its source on GitHub.」である．後半は，次の項目（特定の時点の参照はコミットの固定リンクで代える）に対応する．
  - 当初の案の `include-before-body` は，一覧ページにも継承されて打ち消せず，文言を言語ごとに切り替えられないので，使わない．
- これらの種別の特定時点を参照する必要がある場合は，GitHub 上の原稿のコミット固定リンクで代替する．固定 URL と引用の厳密性が必要な文章は，論考として公開する．

### 8.5 サイト共通設定（`_quarto.yml`）の主な項目

- `project.type: website`，`project.resources: ["articles/*/v*/*.pdf"]`
- `quarto-required: "1.11.9"`（ローカルと CI の両方で Quarto の版を強制する）
- `lang: ja`
- `website`：`title`，`site-url: https://cryolite.net`，`description`，`navbar`，`search`，`open-graph: true`，`twitter-card: true`，`image`（SNS 用の既定画像），`repo-url` と `repo-actions: [source]`（各ページから GitHub 上の原稿を参照できるようにする），`page-footer`（ライセンス表示）
- `license`，`copyright`：ライセンスと著作権の表示の既定値（§15.5）
- `csl`（版を持たない文書の既定の CSL），`link-citations: true`（§9.4）
- `format.html`：Bootstrap テーマと `assets/styles.scss`

現在の `_quarto.yml` には，`project.type`，`project.resources`，`quarto-required`，`lang`，`date-format`（`iso`．§8.1），`csl`，`link-citations`，`license`，`copyright`，`website.site-url`，`website.repo-url`，`website.repo-actions`，`website.open-graph`，`website.twitter-card`，`website.search`（ナビゲーションバーに置く），`website.navbar`，`website.page-footer`，`format.html.theme`（Quarto の既定の Bootstrap テーマ `default` に `assets/styles.scss` を重ねる），`filters`（Quarto の処理の後に `_templates/html/theorem-cjk.lua` を実行する．§9.5.4），`crossref.sec-prefix` と `crossref.eq-prefix`（空にする．§9.3），`crossref.title-delim`（空にする．§9.5.3）を実装してある（段階 2 の途中．2026-12-10）．`website.title`（「Cryolite’s Miscellany」．アポストロフィは U+2019）と `website.description`（「学術文献に近い体裁の論考と，寝転んで読めるエッセイとが同居する，Cryolite の雑録．」）も実装した（U38．2026-12-10 決定）．`website.image` は当面は置かない（U42）．

- ナビゲーションバー：左に「論考」「エッセイ」「研究ノート」「プロジェクト」「著者について」「方針」，右にサイト全体の RSS，GitHub のリポジトリ，検索を置く．
- 各ページの末尾に，GitHub 上の原稿へのリンク（「ソースコード」．Quarto の既定の語．U6 の調査の 69 語に含まれる）が出る．

---

## 9. 執筆機能と出力形式

### 9.1 HTML

- Bootstrap テーマ（Quarto 標準）に，日本語向けの最小限の SCSS（行間，書体の指定順，約物の扱い）を加える．レスポンシブ対応は Bootstrap による．
- 書体は，欧文のサンセリフ体，和文のゴシック体の順に指定する（U5．2026-12-10 決定）．`assets/styles.scss` で Bootstrap の `$font-family-sans-serif` を次のとおりにした．
  - 欧文：`"Segoe UI", "Helvetica Neue", "Arial", "Noto Sans"`
  - 和文：`"Hiragino Sans", "Noto Sans JP", "Noto Sans CJK JP", "Yu Gothic", "YuGothic", "Meiryo"`
  - 欧文のフォントを先に置くのは，欧文の字形を斜体を持つフォントから取り，定理の本文の欧文を斜体にするためである（§3.3 の 51）．Quarto の既定の書体の指定では，Windows の Chrome で定理の本文の欧文が正体になっていた．
  - 見出しも本文と同じ書体とする．等幅は Quarto の既定のままとする．
  - 比べた案：明朝体（欧文のセリフ体，和文の明朝体の順，見出しはゴシック体）は PDF 版に近いが，Times New Roman の欧文が和文に比べて小さく見えた．和文のフォントを先に置く案は，定理の本文の欧文が斜体にならない（Windows 11 の Chrome で確認）．
  - Sass のリストを入れ子にすると，CSS のカスタムプロパティ（`--bs-font-sans-serif` など）に括弧付きの無効な値が出力される．`join` と `append` で 1 つのリストにした【実験】．
- 和文に接する「…」「—」「―」は，和文のフォントで表示する（U5．2026-12-10 決定）．欧文のフォントを先に置くと，欧文の字形（ベースラインの点など）になるためである．Lua フィルタ `_templates/latex/ja-punct.lua`（§9.5.3）が HTML 版ではこれらを `<span class="cjk">` で囲み，`assets/styles.scss` が `.cjk` に和文のフォントを指定する．定理の本文では，`theorem-cjk.lua` が囲む和文と同じ字形の規則が当たる．欧文の中のものは変えない【実験：Windows 11 の Chrome で確認】．
- Web フォントは使わず，閲覧環境のフォントを指定順で使う．日本語の Web フォントは容量が大きく，外部配信サービスへの依存も生じるためである．
- 強調と定理の本文の字形は，PDF 版に揃える（§9.5.4）．`assets/styles.scss` と Lua フィルタ `_templates/html/theorem-cjk.lua` で実装した．
- ソースコードの桁位置は，閲覧環境の等幅フォントに依存する．PDF 版のように和文 1 字を欧文 2 字分の幅にすること（§9.5.2）は，HTML 版では保証しない．
- 数式は MathJax（Quarto の既定）で表示する（T12）．
- 脚注は Quarto の標準の脚注を使い，傍注（余白への表示）は使わない（U37．2026-12-10 決定．同日に判断材料を整理して再確認した）．理由は次のとおりである．
  - PDF では傍注を使えない．本サイトの版面では余白が狭く，傍注が崩れる（§3.3 の 55）．傍注を HTML だけに指定すれば PDF は脚注のままになるが，HTML と PDF で注の体裁が異なる．
  - HTML の傍注には，余白で注が重なることがあり，中くらいの幅の画面では本文が狭くなるという問題がある（§3.3 の 54）．
  - 脚注でも，番号にポインタを重ねれば，その場で注の内容を読める（Quarto の既定）．
  - 比べた案：HTML だけ傍注，PDF のない種別（エッセイと研究ノート）だけ傍注，PDF の版面を変えて HTML と PDF の両方を傍注にする．
  - 傍注の設定を後から `_quarto.yml` や種別の共通設定で変えると，公開済みの版も含めて HTML の見た目が変わる（本文と PDF は変わらない）．

### 9.2 定理，定義，証明，相互参照

- Quarto 標準の定理型（thm，lem，cor，prp，cnj，def，exm，exr，sol，rem，alg）と `.proof` を使う【文書】．`lang: ja` では HTML と PDF の両方で「定理」「定義」「証明」などの日本語の見出しになる【実験】．
- 節を参照するには `number-sections: true` が必要である【文書】．論考の共通設定で有効にする．
- 定理などの番号は，HTML 版と PDF 版で同じ通し番号（「定理 1」「定理 2」）とする（U32．2026-12-10 決定）．Quarto は LaTeX で定理などを節ごとの番号で宣言するので（§3.3 の 38），プリアンブルで文書の開始時に各定理型の番号を節から切り離す（`\counterwithout`）．図，表，式の番号は，もともと両方で一致する【実験】．
- 独自の定理型（例：「原則」）は，標準機能では定理と同等には作れない．独自の相互参照型が `kind: float` に限られるためである【文書】．そこで，その文書で使わない標準の定理型の名前を，文書ごとに `language` で変える（U33．2026-12-10 決定．P4 の比較の結果）．見出しと参照は「原則 1」となり，定理と同じ体裁になる【実験】．
  - 本文を定理と同じ字形（plain 様式．欧文は斜体）にするなら予想（`cnj`）を，定義と同じ正体（definition 様式）にするなら演習（`exr`）を借りる．
  - 借りた型の本来の用途（予想や演習）は，その文書では使えない．アルゴリズム（`alg`）の語は変えられない（§9.2 の語の表）．
  - 英語の文書では `en:` の下に英語の語を書く．
  - 例（原稿の front matter）：

    ```yaml
    language:
      ja:
        crossref-cnj-title: "原則"
    ```

    本文では `::: {#cnj-consistency}` で書き，`[@cnj-consistency]` で参照する．
- UI 文字列は，日本語の学術文書の標準的な用語法に合わせて調整する（U6．2026-12-10 決定）．Quarto 1.11.9 の同梱の訳語を，プロジェクト直下の `_language.yml` で上書きする（Quarto 標準機能）．

  | 用途 | Quarto の既定 | 本サイト | 設定 |
  | --- | --- | --- | --- |
  | 表題部と一覧の著者欄 | 作者 | 著者 | `title-block-author-single`，`-plural`，`listing-page-field-author` |
  | 公開日の欄 | 公開 | 公開日（論考では「初版公開日」） | `title-block-published`（論考は `articles/_metadata.yml`．§11.8） |
  | 更新日の欄 | 更新日 | 更新日（論考では「この版の公開日」） | `title-block-modified`（同上） |
  | 演習（Exercise） | 練習 | 演習 | `crossref-exr-title` |
  | 注（Remark） | 注釈 | 注 | `environment-remark-title` |
  | 注記のコールアウト | ノート | 注記 | `callout-note-title` |
  | 一覧の並べ替えの既定 | デフォルト | 既定 | `listing-page-order-by-default` |
  | 検索ボタン | サーチ | 検索 | `search-label` |
  | 検索欄の入力例 | （空） | 調べたい語句を 1 つ入力 | `search-text-placeholder`（§10.2） |
  | 要旨の見出し | 概要 | 要旨（U44．2026-12-11 決定） | `section-title-abstract`（PDF 版はプリアンブル．§9.5.3） |
  | 節の参照 | セクション 1.1 | 1.1 節（語は原稿に書く．§9.3） | `_quarto.yml` の `crossref.sec-prefix: ""` |
  | 式の参照 | 式 1 | 式 (1)（語と括弧は原稿に書く．§9.3） | `_quarto.yml` の `crossref.eq-prefix: ""` |

  - このサイトで表示される語は，Quarto の全 121 語を目印に置き換えた試験サイトで調べた（69 語）【実験】．上の表にない語は Quarto の既定のままとする．
  - アルゴリズムの定理型は，見出しも参照も英語（「Algorithm 1」「alg. 1」）で表示される．Quarto の語ファイルに項目がなく，`_language.yml` では変えられない【実験】．
  - 式の参照は，Quarto の既定では「式 1」と表示され，日本語の論文で一般的な「式 (1)」にならない【実験】．語を空にし，原稿で語と括弧を書く方式にした（2026-12-10 決定）．

### 9.3 日本語原稿の記法規約

- 節や章の参照には，語が自動では付かない（§9.2）．番号の後に語を書く（例：`[@sec-intro] 節`，`第 [@sec-intro] 節`，`[@sec-intro] 章`）．英語の文書でも語を書く（例：`Section [@sec-intro]`）【実験】．
- 式の参照にも，語と括弧が自動では付かない（§9.2）．`式 ([@eq-gauss])` と書く．出力は「式 (1)」で，番号の部分が式へのリンクになる．英語の文書では `Equation ([@eq-gauss])` と書く【実験】．
- 相互参照と引用は角括弧の形式で書く（例：`[@thm-quotient]を参照`，`[@smith2020, p. 3]`）．`@thm-quotientを参照` のように日本語を空白なしで続けると，日本語の部分まで参照キーとして読まれ，参照が解決されない【実験】．
- 叙述形式の引用を日本語の文に空白なしで続けるときは，キーを波括弧で囲む（例：`@{shiken2020}は`．出力は「試験 (2020年)は」）【実験】．
- 数式マクロは各論考の原稿の中で定義する（自己完結性のため）．Pandoc は Markdown 中の LaTeX マクロ定義を展開してから各形式に出力する．
- 他の文書へのリンクは `/` で始まるパスで書く（§7.1）．

### 9.4 文献引用（2026-12-10 決定）

#### 9.4.1 方針

著者が定めた引用・参考文献の管理方針と，それを実現する仕組みは次のとおりである．

| 方針 | 実現する仕組み |
| --- | --- |
| 標準の引用スタイルは Chicago Manual of Style 18th edition（Author–Date）とし，CSL Project の `chicago-author-date.csl` を使う | §9.4.2 の上流のファイルと，§9.4.6 の改変版 |
| 文献本文と UI の言語と，引用・参考文献の表記規約とを区別する．日本語の文献でも，引用と参考文献は Chicago 方式の英語の表記規約で整形する．引用対象の文献の著者名と表題は原語の表記を保つ | ロケールだけを改変した CSL（§9.4.6）．文書の `lang: ja` は保ち，日本語の UI，日本語の組版，アクセシビリティは損なわない |
| CSL ファイルをリポジトリ内に置いて Git で版管理する．取得元の URL とコミット ID を記録し，ビルドのたびに最新版を取得する方式は採らない | `assets/csl/upstream/` に配置する．記録は §9.4.2 と `REUSE.toml` |
| CSL ファイルの著作権表示とライセンスを維持し，本リポジトリの MIT と CC BY 4.0 の対象から除外する | `REUSE.toml` で CC BY-SA 3.0 と宣言し，`LICENSES/CC-BY-SA-3.0.txt` を置く．CSL Project が求める帰属表示を方針ページに置く（§15.8） |
| 書誌データの標準形式は BibTeX とする | 論考ごとの `references.bib`（§9.4.4） |
| 本文中の引用には Pandoc 標準の引用構文を用いる | §9.3，原稿テンプレートの注記 |
| HTML 版と PDF 版の双方で Pandoc の citeproc を使い，引用スタイルを統一する | HTML も PDF（LaTeX）も，Quarto の既定で citeproc を使う（§9.5.7） |
| HTML 版では本文中の引用から参考文献へのリンクを有効にする | `_quarto.yml` の `link-citations: true`．PDF 版でも文書内のリンクになる【実験】 |
| 日本語文献と英語文献の混在に対応し，著者名と表題は原語表記を維持する | `langid` と表記の規則（§9.4.4）．検証は §9.4.5 |
| ページ番号を指定した引用，複数文献の引用，同一著者・同一年の文献の識別に対応する | Pandoc の引用構文と CSL の機能（§9.4.5 で確認） |
| 多様な書誌情報（論文，書籍，翻訳書，プレプリント，技術規格，ソフトウェア，データセット，Web 上の資料など）を扱う | 種類ごとの書き方（§9.4.4） |
| 文献単位で CSL を上書きできる | 論考ごとの `csl`（§9.4.3） |
| 独自の CSL の開発や標準 CSL の改変は，具体的な必要性が認められない限り行わない | 改変はロケールに関するものに限り，その必要性と内容を記録する（§9.4.6）．CLAUDE.md．検査 V9〜V11 |
| CSL の更新によって，公開済みの旧版の参考文献表記が意図せず変更されないようにする | 論考ごとの CSL の複製と版スナップショット（§9.4.3），検査 V9〜V11 |

#### 9.4.2 上流のファイル

上流のファイルは `assets/csl/upstream/` に，配布元から取得したまま置く．改変しない（検査 V10）．

| 項目 | スタイル | ロケール |
| --- | --- | --- |
| ファイル | `assets/csl/upstream/styles/1aaf551f864d/chicago-author-date.csl` | `assets/csl/upstream/locales/938c09c164a6/locales-en-US.xml` |
| 内容 | Chicago Manual of Style 18th edition (author-date)（`<title>` 要素の記載） | 英語（en-US）のロケール |
| 取得元 | https://github.com/citation-style-language/styles/blob/1aaf551f864d50e875a617b4faf2bf5da30f3f15/chicago-author-date.csl | https://github.com/citation-style-language/locales/blob/938c09c164a60b3cfeabe61089f1bf4c3ea6a4ed/locales-en-US.xml |
| コミット ID | `1aaf551f864d50e875a617b4faf2bf5da30f3f15`（2026-04-14．このファイルを最後に変更したコミット） | `938c09c164a60b3cfeabe61089f1bf4c3ea6a4ed`（2026-03-30．同） |
| SHA-256 | `002fade78d7e4fe9d42936a16b43a8066b097013f6255df40b1bfba6631eff9b` | `ac864c7c21166b4390d82c31792cdc509400727fa0060b43d8aa17e07f9cb079` |
| 取得日 | 2026-12-10 | 2026-12-10 |
| 著者・翻訳者（ファイルの記載） | Andrew Dunning | Andrew Dunning，Sebastian Karcher，Rintze M. Zelle，Denis Meier，Brenton M. Wiernik |
| ライセンス | CC BY-SA 3.0【文書】 | CC BY-SA 3.0【文書】 |

- CSL Project の README は，スタイルとロケールを使うソフトウェアに，CSL プロジェクトへの明確な言及と https://citationstyles.org/ へのリンクを求めている．また，再配布するときは，著者，貢献者，翻訳者の記載をそのまま保つよう求めている【文書】．
- このスタイルの `<style>` 要素には `default-locale` がない．そのため，引用のロケールは文書の `lang` によって決まる．

#### 9.4.3 CSL の固定と上書き

- **標準の CSL**：§9.4.6 の改変版 `assets/csl/derived/1aaf551f864d-938c09c164a6/chicago-author-date-cryolite.csl` を標準とする．英語の文書での出力は，上流のスタイルと同じである（§9.4.5）．
- **論考**：論考のディレクトリに標準の CSL の複製を置き，front matter で `csl: chicago-author-date-cryolite.csl` と指定する．
  - 版スナップショットには，この複製もそのまま複製される．そのため，CSL を更新しても公開済みの版の参考文献表記は変わらない．
  - 複製が `assets/csl/` のいずれかのファイルと一致することは，検査 V9 で確かめる．
  - Git は同じ内容のファイルを 1 つのオブジェクトとして保存するので，複製によってリポジトリの容量はほとんど増えない．
- **`/` 始まりのパスは使えない**：`csl` に `/` 始まりのパスを書くと，Quarto はプロジェクトのルートからのパスとして解決せず，ファイルシステムの絶対パスとして Pandoc に渡す．その結果，レンダリングが失敗する【実験】．また相対パスで共有のファイルを指すと，深さの異なる版スナップショットではパスが合わなくなる．このため論考ごとに複製を置く方式を採った（T19）．
- **エッセイ，研究ノートなど**：`_quarto.yml` の `csl`（共有の標準の CSL）に従う．これらは版を持たないので，既定値の更新に追随してよい．
- **文献単位の上書き**：投稿先が別の引用スタイルを求める場合は，CSL Project の配布する CSL を §9.4.2 と同じ手順で `assets/csl/upstream/` に加える．日本語の文書で使う場合は，§9.4.6 と同じ手順を `scripts/build-csl.ts` に加えて改変版を生成する．その複製を論考のディレクトリに置き，`csl` でそのファイル名を指定する．
- **CSL の更新**：新しいコミットのファイルを新しいディレクトリに加え，改変版も新しいディレクトリに生成する．`_quarto.yml` の既定値と原稿テンプレートの説明を切り替える．公開済みの論考の CSL は差し替えない．差し替える場合は，新しい版として公開する．

#### 9.4.4 書誌データ（BibTeX）の書き方

- ファイルは各論考のディレクトリの `references.bib` とする（T9）．
- 拡張子 `.bib` のファイルは，Pandoc が BibLaTeX の方言として読む．そのため，BibTeX の構文で，BibLaTeX のフィールド名（`journaltitle`，`date`，`langid`，`translator`，`origdate` など）を使える．
- 著者名と表題は，原則として原語の表記のまま書く．
  - 人名は `{姓, 名}` と書く．日本語の人名も同じで，参考文献表では「試験太郎」のように姓名の間に空白を入れずに出力される【実験】．
  - 団体名は `{{団体名}}` と二重の波括弧で囲む．
- 言語を `langid` で示す（`english`，`japanese` など）．
  - 英語の表題は title case で書き，大文字を保つ語は `{…}` で囲む（例：`{DNA}`）【実験】．
  - 英語の文書では，`langid` のない文献の表題が title case に変換される【実験】．英語以外の欧文の表題が変換されないよう，`langid` を必ず付ける．
- 版（`edition`）は数字で書く（例：`2`）．日本語の文献でも「2nd ed.」と出力される【実験】．
- 種類ごとの書き方は次のとおりで，Chicago 方式として妥当な表記になることを確かめた【実験】．雛形は `_templates/manuscripts/article/references.bib` に置いた．

| 種類 | エントリ型と主なフィールド | 備考 |
| --- | --- | --- |
| 学術論文 | `@article`：`author`，`title`，`journaltitle`，`volume`，`number`，`pages`，`date`，`doi` | |
| 書籍 | `@book`：`author`，`title`，`edition`，`publisher`，`date` | Chicago 第 18 版の書式では出版地は出力されない |
| 翻訳書 | `@book`：`translator`，`origdate` | 「Smith, Jane. (2005) 2010. 例示理論の基礎. Translated by 試験花子.」のように原著の刊行年も示される |
| 書籍の章 | `@incollection`：`booktitle`，`editor`，`pages` | |
| 会議録の論文 | `@inproceedings`：`booktitle`，`pages` | |
| プレプリント | `@online`：`type = {Preprint}`，`organization = {arXiv}` など，`doi` または `url` | `@misc` に `howpublished` を書く形では表題が斜体になり，`eprinttype` だけでは公開先が出力されない |
| 技術報告 | `@report`：`type`，`number`，`institution` | |
| 技術規格 | `@report`：`type = {Standard}`，`number`，`institution` | `@standard` は法令として整形される（「Pub. L. Nos.」）ので使わない |
| ソフトウェア | `@software`：`version`，`url` | |
| データセット | `@dataset`：`version`，`publisher`，`doi` | |
| Web 上の資料 | `@online`：`url`，`urldate` | Chicago 方式では，公開日があれば参照日は出力されない |
| 博士論文・修士論文 | `@thesis`：`type`（`{PhD diss.}`，`{Master's thesis}`，`{博士論文}` など），`institution` | `type` に biblatex の型の名前（`phdthesis`，`mathesis`）を書いたり，`@phdthesis` を使ったりすると，「Phdthesis」のようにそのまま出力される【実験．P14】 |
| 特許 | `@patent`：`number`，`type = {U.S. Patent}` など，`date` | `type` に biblatex の型の名前（`patentus` など）を書くと，そのまま出力される．`type` を書かないと「Patent」になる．`holder` は出力されない【実験．P14】 |
| 法令 | `@misc`：法令名と法令番号を `title` に書く（例：`{試験法（令和9年法律第1号）}`）か，法令番号を `howpublished` に書く | `@legislation` は米国の法律の形式（「Pub. L. No.」）で整形されるので使わない【実験．P14】．Chicago 方式では，法令は本文中に示し，参考文献表に載せないことも多い |
| 新聞・雑誌の記事 | `@article`：`entrysubtype = {newspaper}` または `{magazine}`，`journaltitle`，`date` | 「The Example Times, January 10.」のように整形される【実験．P14】 |
| 学会などでの発表 | `@unpublished`：`eventtitle`，`venue`，`eventdate`（`date` は書かない）．または `howpublished = {Paper presented at …}` | `date` と `eventdate` の両方を書くと，日付が二重に出力される【実験．P14】 |
| 事典の項目 | `@inreference`：`author`，`title`，`booktitle`，`publisher` | 著者がないと，本文中では「(試験百科事典 2025, under “試験項目”)」と示され，参考文献表には出力されない（Chicago の慣行．citeproc が警告を出す）【実験．P14】 |
| 動画 | `@video`：`author`，`title`，`organization`，`url`，`date` | 【実験．P14】 |

博士論文（`@thesis`）など，上記以外の種類はまだ確かめていない（P14）．

#### 9.4.5 検証結果

試験用の原稿を，日本語の原稿と英語の原稿の 2 つ用意して確かめた【実験】．どちらも，日本語と英語の文献が混在する架空の書誌データ 19 件を引用する．HTML 版と PDF 版の両方にレンダリングした．

**表記規約の一致**：次の 3 つの組み合わせを比べた．

| 比べた組み合わせ | 結果 |
| --- | --- |
| 日本語の原稿 × 改変版 と，英語の原稿 × 上流のスタイル（基準） | HTML 版の本文中の引用と参考文献表は完全に一致した．PDF 版の参考文献表も一致した（差は奥付の見出しの言語だけ）．この試験データでは並び順も一致したが，並び順は文書の `lang` の照合規則に従うため，一般には一致しない（§9.4.7） |
| 英語の原稿 × 改変版 と，基準 | 完全に一致した（改変は英語の文書に影響しない） |
| 日本語の原稿 × 上流のスタイル（改変前）と，基準 | 一致しない（日本語ロケールの表記が出る） |

改変前の日本語の原稿で出ていた日本語ロケールの表記は，改変版ではすべてなくなった．改変前の表記と改変後の表記は次のとおりである．

| 箇所 | 改変前（日本語の原稿 × 上流のスタイル） | 改変後（日本語の原稿 × 改変版） |
| --- | --- | --- |
| 本文中の年 | `(Smith 2019年a)` | `(Smith 2019a)` |
| 著者の連結 | `Doe と Roe`，`Alpha ほか` | `Doe and Roe`，`Alpha et al.` |
| 論文の表題 | `「A Test Article…」.` | `“A Test Article….”` |
| 版 | `2番目 版` | `2nd ed.` |
| 編者・訳者 | `編集者: Dan Green`，`翻訳者: 試験花子` | `edited by Dan Green`，`Translated by 試験花子` |
| 日付 | `3月 10` | `March 10` |

**日本語の著者名と表題**：次のことを確かめた．

- 日本語の人名は，姓名の順で空白を入れずに出力される．不適切に欧文化されることはない．
  - 参考文献表では「試験太郎」，「試験一郎, 試験二郎, 試験三郎, and 試験四郎」．
  - 編者と訳者は「edited by 山田花子」「Translated by 試験花子」．
  - 本文中の引用では姓だけを使う（「(佐藤 2019)」）．
- 日本語の表題は入力したまま出力される．
- 著者名の連結（`and`，`et al.`），論文の表題の引用符（“…”），句読点の位置は，方針どおり英語の表記規約に従う．

**その他の機能**：次のことを確かめた．

- 本文中の引用は，HTML 版でも PDF 版でも参考文献表の項目へのリンクになる（§9.4.7）．
- 頁の指定（`(Smith 2019a, 50)`，`pp.` と `p.` の両方），複数文献，叙述形式，著者名の省略が正しく出力される．
- 同一著者・同一年の文献は，年に a，b が付いて識別される．a，b は表題の順に割り当てられる．
- 参考文献表は著者の姓の順に並び，ラテン文字の文献の後に日本語の文献が来る．日本語の文献は読みの順（五十音順）にはならない（§9.4.7）．
- 文書自身の引用方法の欄も，英語の表記規約で出力される（例：「Cryolite. 2027. “引用の試験（ja-derived）.” Version 0.1. Preprint, January 15. https://…」）．
- 参考文献表の見出しは，原稿の末尾に置いた `## 参考文献 {.appendix .unnumbered}` で付ける（§9.5.7）．

**ロケールの改変では解消できない問題**：次の 3 つは CSL のロケールに由来せず，英語の原稿でも同じように起きる．

1. **同じ姓の日本人著者を区別するときに，名の後にピリオドが付く（U23）．**
   - 同じ姓の別人を引用すると，Chicago のスタイルは本文中の引用に名を補って区別する．英語では「(Jane Smith 2019; John Smith 2018)」と正しく出力される．日本語の名では「(試験太郎. 2020; 試験一郎. 2021)」，叙述形式では「試験太郎. (2020)」，4 名以上では「(試験一郎. et al. 2022)」となり，名の後に余分なピリオドが付く．
   - スタイルの `initialize-with=". "` を，Pandoc の citeproc が日本語の名に当てはめた結果である．ロケールの改変では解消できない．
   - 日本語の文献では，佐藤，鈴木などの同じ姓の別人を引用することが珍しくないので，実用上の影響は小さくない．
   - **扱い**（2026-12-10 決定．U23）：当面は受け入れる．将来の改善を視野に入れる（F10）．
   - **改善の方法の検討**（2026-12-10）【実験】：
     - Lua フィルタでは直せない．Quarto は citeproc をすべてのフィルタの後に実行する（§3.3 の 33）．
     - 改変版の CSL でスタイル全体の `initialize-with` を外すと，日本語の名の後のピリオドはなくなる．試験用の書誌データ（架空の 19 件）では，ほかの出力は参考文献表も含めて変わらなかった．ただし，頭文字で区別できる英語の同姓の著者が「(R. Brown 2015; J. Brown 2014)」から「(Robert Brown 2015; Jane Brown 2014)」に変わる．
     - 出力の後処理では，叙述形式の引用の名前がリンクやマクロの外に出る（「試験太郎. (2020)」）ので，本文の平文を書き換えることになり，危険が大きい．
2. **日本語の書名が斜体になる（HTML 版．P16）．** Chicago 方式は書名を斜体にするので，日本語の書名も `<em>商集合の試験的研究</em>` のように出力される．多くのブラウザは，斜体の字形がない日本語フォントを機械的に傾けて表示する．CSS の `font-synthesis` で日本語の擬似斜体を抑える方法があり，表示層で対処できる見込みである． なお，PDF 版で和文の斜体を明示的な疑似斜体とすることに決めたので（§9.5），HTML 版の擬似斜体もこれと整合する．抑制はしないことにした（P16）．
3. **（解消済み）PDF 版で欧文の斜体が出ず，引用符の空きが不揃いになる．** Typst で IPAex 明朝だけを使っていたときの問題である．書体の決定と LuaLaTeX の採用で解消した（§9.5）．

PDF 版のレイアウトの課題（P15）は，LuaLaTeX の採用と参考文献の区画の明示で解消した（§9.5.7）．

#### 9.4.6 ロケールと CSL の改変（2026-12-10 決定）

**背景**：CSL のロケールは文書の `lang` で決まる．そのため日本語の文書では，日本語ロケールが機械的に適用され，Chicago 方式として不自然な混成表記が生じる（§9.4.5 の改変前の表記）．著者はこれを，標準の CSL に必要最小限の改変を加える具体的な理由として十分と判断した（U21）．

**標準機能による方法の検討**：CSL を改変せずにロケールを独立に指定できるかを，次のとおり確かめた．いずれも効かなかった【実験】．

| 方法 | 結果 |
| --- | --- |
| `lang: ja` のまま，Pandoc の `locale: en-US` を併記する（Pandoc のマニュアルは `locale` を `lang` の非推奨の別名としている【文書】） | `lang` が優先され，日本語ロケールのまま |
| スタイルの `<style>` 要素に `default-locale="en-US"` を加える（属性 1 つの改変） | `lang` が優先され，日本語ロケールのまま |
| 文書の `lang` を `en` にする | 日本語の UI，組版，アクセシビリティを損なうので採らない |

Pandoc のマニュアルには，`lang` と別に引用のロケールを指定する項目も，ロケールのファイルを差し替える項目もない【文書】．

**改変の内容**：改変版は `scripts/build-csl.ts` が上流のファイルから機械的に生成する．内容は次の 2 つに限る．

1. 日本語（`xml:lang="ja"`）の `<locale>` 要素を 1 つ追加する．
   - 中身は，上流の en-US ロケールの `style-options`，`date`，`terms`（384 語）に，スタイル自身の英語向けの上書き（`<locale xml:lang="en">` の 21 語）を重ねたものである．
   - CSL の仕様では，スタイル内の同じ言語の `<locale>` 要素がロケールファイルより優先される．このため，日本語の文書でも英語の文書と同じ用語，引用符，日付，序数，句読点の規則（`punctuation-in-quote`）が使われる．
   - 一部の語だけを上書きすると，上書きし忘れた語が日本語のまま残る．そのため en-US の定義はすべて入れた．英語の文書と完全に一致することを検証の基準とした（§9.4.5）．
2. 改変版であることを示すため，`<info>` を書き換える．
   - 書き換えるのは，`title`（改変版である旨を付記），`id` と `link rel="self"`（本リポジトリのファイルを指す），`link rel="template"`（元のスタイルを指す），`contributor`（Cryolite），`summary`（改変の内容を付記），`updated` である．
   - 著者の記載（`author`）と `rights` は元のまま保つ．
   - これは，CC BY-SA 3.0 が求める改変の表示に従い，CSL の慣行（改変したスタイルには元と異なる ID を付ける）に従うためである．

マクロ，`citation`，`bibliography` など，引用と参考文献の構造の定義は変えない．生成スクリプトの検査（V11）は，改変版がこの手順の生成結果と一致すること，つまり手で編集されていないことを確かめる．上流のファイルとの差分は次のとおりである．

- 追加：日本語のロケール要素 1 つ（770 行）．
- 変更：`<info>` の 5 行を書き換え，4 行を追加（`link rel="template"` と `contributor`）．
- マクロ以降：上流と完全に一致する．

**記録**：

| 項目 | 内容 |
| --- | --- |
| 改変版 | `assets/csl/derived/1aaf551f864d-938c09c164a6/chicago-author-date-cryolite.csl` |
| SHA-256 | `1d5196e80b8c3e1b162ac89af0207e036adc737ed0c180800882cf6944ad0d2a` |
| 入力 | §9.4.2 のスタイルとロケール（SHA-256 を生成時に照合する） |
| 生成手順 | `scripts/build-csl.ts` の `RECIPES`（`quarto run scripts/build-csl.ts`．検査は `--check`） |
| ライセンス | CC BY-SA 3.0（元のスタイルとロケールの条件を継承する）．`REUSE.toml` で，スタイルの著者，ロケールの翻訳者，Cryolite（改変）を著作権表示に挙げた |
| 改変の理由 | 文書の言語と，引用・参考文献の表記規約とを区別するという方針（§9.4.1）を，標準機能では実現できないため |

- 改変版は手で編集しない．改変の内容を変える場合は，具体的な必要性を示して著者の判断を得たうえで，新しい手順と新しい出力先を追加する．公開済みの論考が使っている改変版は，変更も削除もしない（検査 V10）．
- 改変版のディレクトリの名前は，入力にしたスタイルとロケールのコミット ID の先頭 12 文字である．

#### 9.4.7 参考文献の並び順とリンク（2026-12-10 決定）

**決定（U22）**：参考文献表の並び順は，citeproc と CSL の標準の並べ替えに従う．日本語の文献が読みの順（五十音順）に並ばないことは，既知の制約として受け入れる．これは意識的な設計判断である．

**理由**：五十音順に並ばないことは，書誌情報の正確性や文献の検証可能性を損なわない．現段階では，独自の実装と追加の書誌データの管理に伴う費用を正当化するほど重大な問題ではない．

**方針**：

- citeproc と CSL の標準の並べ替えを維持する．
- 五十音順を実現するためだけの独自のフィルターや後処理は導入しない．
- 並べ替えのために，著者名の原語の表記を変更しない．
- 著者名の読みを機械的に推定して，書誌データに追加しない．
- HTML 版と PDF 版で，参考文献表の並び順が一致することを確かめる．
- 本文中の引用から参考文献の項目へのリンクを，標準の機能（`link-citations: true`）で可能な限り有効にする．

**実際の並び順**【実験】：

- 並び順は，文書の `lang` に応じた照合規則で決まる（Pandoc のマニュアルにも，`lang` が並べ替えに影響すると書かれている【文書】）．
- ラテン文字の著者の文献の後に，日本語の著者の文献が並ぶ．
- 漢字の姓は，読みではなく文字の順に並ぶ．仮名で表記された姓の位置は，文書の言語によって変わる．架空の試験データでの例は次のとおりである．

  | 原稿の言語 | 日本語の文献の並び順 |
  | --- | --- |
  | 日本語（`lang: ja`） | 上田，あおき，伊藤，イシイ，加藤，阿部 |
  | 英語（`lang: en`） | あおき，イシイ，上田，伊藤，加藤，阿部 |
  | （参考）五十音順．架空の人物に想定した読み（阿部＝あべ，伊藤＝いとう，上田＝うえだ，加藤＝かとう）による | あおき，阿部，イシイ，伊藤，上田，加藤 |

- このため，同じ書誌データでも，日本語の原稿と英語の原稿とで並び順が異なることがある．各項目の表記は同じである（§9.4.6）．

**一貫性とリンクの検証**【実験】：

- **並び順**：試験用の論考（日本語の原稿，19 件）で，HTML 版と PDF 版の参考文献表の並び順が一致した．上の例のデータでも，日本語と英語のそれぞれの原稿で一致した．HTML 版と PDF 版は同じ citeproc の出力から作られるので，並び順は一致する．
- **HTML 版のリンク**：本文中の引用 24 件（参照 28 件）のすべてが，参考文献表の項目にリンクした．
- **PDF 版のリンク**：LuaLaTeX の PDF で，本文中の引用 28 件がすべて文書内リンクになり，参照先（`cite.ref-…`．19 種）はすべて PDF 内に存在した（§9.5.7）．
- **叙述形式の引用**：「Doe and Roe (2015, 3)」のように，リンクになるのは年と頁の部分だけで，著者名は含まれない．これは Pandoc の標準の出力であり，独自の後処理で広げることはしない．

**再検討の条件**：日本語の文献が増えるなどして，具体的な不便が生じた場合に再検討する（F9）．その際は，著者名の読みを独立したメタデータとして管理する方式も含めて検討する．読みは著者が確認したものだけを使い，機械的に推定しない．

### 9.5 PDF（2026-12-10 決定）

#### 9.5.1 方針

PDF 版は LuaLaTeX で生成する．和文組版には LuaTeX-ja を，書体の指定には fontspec と luatexja-fontspec を，数式には unicode-math を使う．PDF は版を公開するときにだけ生成し，以後は再生成しない（§11.4）．

組版の必須要件と，それを実現する仕組みは次のとおりである．

| 要件 | 実現する仕組み |
| --- | --- |
| 和文と欧文の両方で，Regular，Bold，Italic（Oblique），Bold Italic（Bold Oblique）の 4 つのスタイルを使えるようにする | §9.5.2 の書体の設定 |
| 欧文本文は専用に設計された Italic と Bold Italic を使い，疑似斜体を使わない | Libertinus Serif の Italic と BoldItalic を，ファイル名で明示して読み込む |
| 和文は専用の Bold を使い，疑似太字を使わない | Noto Serif CJK JP と Noto Sans CJK JP の Bold を，ファイル名で明示して読み込む |
| 和文の斜体は，明示的に設定した疑似斜体とする（`FakeSlant=0.25`．約 14°．§9.5.2） | `ItalicFont` を Regular とし，`ItalicFeatures={FakeSlant=0.25}` を指定する |
| 和文の太字斜体も，Bold を基礎とする疑似斜体を明示的に設定する | `BoldItalicFont` を Bold とし，`BoldItalicFeatures={FakeSlant=0.25}` を指定する |
| Markdown の強調，太字，太字斜体を，HTML 版と PDF 版の双方で適切に表現する | HTML は `<em>`，`<strong>`，`<strong><em>`．PDF は `\emph`，`\textbf`，`\textbf{\emph{}}`（§9.5.4） |
| 数式の立体，斜体，太字，太字斜体，黒板太字，筆記体などを組版できる | Libertinus Math と unicode-math（§9.5.5） |
| フォントの暗黙的な代替や，意図しない書体の欠落を許容しない | フォントをファイル名で明示し，欠けたグリフをエラーにし，組版テストで検査する（§9.5.6） |
| 使用するフォントを PDF に埋め込む | LuaLaTeX はフォントを部分的に埋め込む．組版テストで `pdffonts` の結果を検査する |
| ローカルと CI で，同一のフォントと可能な限り同一のバージョンを使う | `scripts/setup-fonts.sh` が配布元の固定した版を取得し，SHA-256 で検証する．TeX Live は同じ Ubuntu の版のパッケージを使う（§12.5） |
| プロプライエタリなフォントや Windows 固有のフォントに依存しない | 6 書体はすべて自由なライセンスのフォントである |
| フォントのライセンスは元のライセンスに従い，本リポジトリの MIT と CC BY 4.0 の対象外とする | フォントファイルはリポジトリに置かない．PDF に埋め込まれたフォントのライセンスは方針ページで示す（§15.8） |

#### 9.5.2 書体

| 用途 | 書体 | 版 | Regular | Bold | Italic | Bold Italic | ライセンス |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 和文本文（明朝） | Noto Serif CJK JP | 2.003 | Regular | Bold | Regular の疑似斜体 | Bold の疑似斜体 | SIL OFL 1.1 |
| 和文の見出し・ゴシック | Noto Sans CJK JP | 2.004 | Regular | Bold | Regular の疑似斜体 | Bold の疑似斜体 | SIL OFL 1.1 |
| 欧文本文 | Libertinus Serif | 7.051 | Regular | Bold | Italic | BoldItalic | SIL OFL 1.1 |
| 欧文サンセリフ | TeX Gyre Heros | 2.004 | regular | bold | italic | bolditalic | GUST Font License |
| 数式 | Libertinus Math | 7.051 | Regular | （§9.5.5） | （§9.5.5） | （§9.5.5） | SIL OFL 1.1 |
| ソースコード・等幅 | DejaVu Sans Mono | 2.37 | Book | Bold | Oblique | BoldOblique | Bitstream Vera Fonts のライセンス（DejaVu による変更はパブリックドメイン） |
| 等幅の文脈の和文 | Noto Sans CJK JP | 2.004 | Regular | Bold | Regular の疑似斜体 | Bold の疑似斜体 | SIL OFL 1.1 |

- **版とライセンスの確認**：版はフォントファイルの版番号で，ライセンスはフォントの name テーブル（ID 13）と同梱の文書（OFL.txt，LICENSE）で確かめた【実験】．
- **和文の疑似斜体の傾き**（2026-12-10 決定）：`FakeSlant=0.25`（約 14.0°）とする．
  - 当初の暫定値は 0.2（約 11.3°）だった．著者が組版テストの出力を見て，もう少し傾けることにした．
  - 欧文の斜体の傾き（フォントの `post` 表の italicAngle）は，Libertinus Serif と TeX Gyre Heros が 12°，DejaVu Sans Mono が 11° である【実験】．和文の疑似斜体は，これらよりやや大きく傾く．
  - 明朝，ゴシック，等幅の和文の斜体と太字斜体（6 か所）に，同じ値を指定する．
- **見出し**：jlreq クラスの見出しは，和文に Noto Sans CJK JP の Bold を，欧文に TeX Gyre Heros の Bold を使う【実験】．
- **等幅の和文**（U25．2026-12-10 決定）：ソースコードなど，等幅の文脈に現れる和文は Noto Sans CJK JP とする．ソースコードの桁位置をそろえるため，原則として和文 1 字の字送りを等幅の欧文（DejaVu Sans Mono）2 字分にする（T25）．
  - LuaTeX-ja の JFM `mono`（`YokoFeatures={JFM=mono}`）で，全角の約物を含むすべての和文字を同じ幅にし，字間の詰めと空きを入れない．
  - 和文の大きさの倍率（`Scale`）は，プリアンブルで等幅の欧文 1 字の幅を測って求める（欧文の幅 × 2 ÷ 文字の大きさ）．Quarto の LaTeX テンプレートは等幅の欧文の大きさを小文字の高さで合わせる（`Scale=MatchLowercase`）ので，固定値にせず，その結果から求める．
  - 等幅の文脈では，和文と欧文の間の空き（xkanjiskip）と和文の間の空き（kanjiskip）を入れない（`ttfamily` のフックで `autoxspacing` と `autospacing` を無効にする）．
  - 結果【実験】：11pt の本文では，倍率は約 0.9446，和文 1 字は 10.390pt，欧文 1 字は 5.195pt である．太字，斜体，太字斜体と，小さい文字（`\small`）でも 2:1 になった．
  - 例外【実験】：どの文字を和文として組むかは LuaTeX-ja の文字の範囲の既定による．半角カナ，ギリシャ文字，矢印，罫線，省略記号（…），ダッシュ（—），曲がった引用符（“ ”）は和文として 2 字分になり，×，§，° は欧文として 1 字分になる．半角カナが 2 字分になる点は，端末の慣行（1 字分）と異なる．
  - 和文の文字の大きさは本文の約 0.94 倍になる．
- **上付き・下付きの文字とギリシャ文字**（2026-12-11 決定）：LuaTeX-ja の既定のまま，和文として扱う（§3.3 の 60）．Unicode の上付き・下付きの文字（₁ など）は和文のフォントにないので，原稿で使うと PDF の生成が止まる．数式や添字は TeX の記法（`$\Delta U_1$` など）で書く．文字の範囲を欧文に変える案は，今後のすべての文献の組版が変わるので採らなかった．
- **取得元**：配布元と SHA-256 は `scripts/setup-fonts.sh` に記録した．
  - Noto CJK：notofonts/noto-cjk のタグ Serif2.003 と Sans2.004 の OTF ファイル
  - Libertinus：alerque/libertinus のリリース v7.051
  - TeX Gyre Heros：GUST の配布物 qhv2.004otf.zip
  - DejaVu：dejavu-fonts/dejavu-fonts のリリース version_2_37

#### 9.5.3 実装

| ファイル | 役割 |
| --- | --- |
| `articles/_metadata.yml` の `format.pdf` | 共通の PDF 設定：`pdf-engine: lualatex`，`documentclass: jlreq`，`classoption: [paper=a4, fontsize=11pt]`，`indent: true`，`callout-icon: false`，`latex-auto-install: false`，`include-in-header`，`template-partials` |
| `_templates/latex/preamble.tex` | フォント，等幅の和文の字送り，版面，厳格さ，強調と定理の本文，数式，URL の補助，要旨の見出し |
| `_templates/latex/after-body.tex` | 奥付（§11.8，§15.5） |
| `_templates/latex/ja-punct.lua` | 和文に接する「…」「—」を和文の書体で組ませる Lua フィルタ（U27．HTML 版も．U5） |
| `_templates/latex/title.tex` | 表題部（版番号，初版公開日，この版の公開日．§11.8．U30） |
| `scripts/setup-fonts.sh` | フォントの取得と検証（§12.5） |
| `scripts/test-typesetting.sh` と `_tests/typesetting/` | 組版テスト（§9.5.6） |

設定の要点は次のとおりである．

- **フォントの指定**：フォントは，環境変数 `CRYOLITE_FONT_DIR` が指すディレクトリから，fontspec の `Path` とファイル名で明示して読み込む．名前による検索は行わない．システムに同名の別の版があっても混入しない．環境変数がなければエラーで止まる．
- **欠けたグリフ**：`\tracinglostchars=3` で，フォントにないグリフをエラーにする．どの指定書体にもない文字（絵文字）を入れると，`Missing character: There is no 😀 (U+1F600) in font …` で生成が止まることを確かめた【実験】．
- **版面**：A4，本文 11pt，1 段組である．本文の行長は和文の字送りの整数倍（41 字．約 158.5mm）とし，左右中央に置く（左右の余白は約 25.7mm）．天地の余白は 25mm とする．jlreq の版面の指定（`line_length` など）は名前に `_` を含み，Quarto の `classoption` では `\_` にエスケープされて渡せない【実験】．そのため geometry で指定した．
- **段落**：Quarto の既定（parskip）では段落の先頭が字下げされず，段落の間が空く．和文の慣行に合わせて `indent: true` とした【実験】．
- **コールアウト**：Quarto の PDF のコールアウトは，アイコンのために Font Awesome のフォントを埋め込む【実験】．指定外の書体を避けるため，`callout-icon: false` とした．
- **言語**：`lang: ja` から Quarto は babel の日本語設定を読み込む．LuaTeX-ja と同時に読み込まれるが，警告はなく，組版テストで日本語の改行処理（禁則処理）にも問題は見られなかった【実験】．
- **和文の約物**（U27．2026-12-10 決定）：Pandoc は「…」を `\ldots` に，「—」を `---` に変換するので，そのままでは PDF で欧文の書体の省略記号とダッシュになる（§3.3 の 35）．Lua フィルタ `_templates/latex/ja-punct.lua` が，和文の文字に接する「…」「—」「―」の連なりを文字のまま LaTeX に渡し，LuaTeX-ja が和文の書体（三点リーダー，二倍ダーシ）で組む【実験】．
  - 前後のどちらにも和文の文字がないもの（欧文の中の「…」「—」）は変えず，欧文の書体で組まれる．
  - HTML 版でも同じものを和文のフォントで表示する（U5．§9.1）．和文に接するかどうかを元の文字列で判定するため，`_quarto.yml` の `filters` で `theorem-cjk.lua` より前に置く．
  - 二倍ダーシは，U+2014（EM DASH）を 2 つ並べても U+2015（HORIZONTAL BAR）を 2 つ並べても，途切れない線になった【実験】．
  - HTML 版の字形は閲覧環境の書体で決まるので，書体の指定順（U5）と合わせて検討する．
- **コードの長い行**（U28．2026-12-10 決定）：PDF は横にスクロールできないので，fvextra でコードの長い行を折り返す（§3.3 の 36）【実験】．
  - 空白で折り返すことを優先し（`breakpreferspaces`），空白のない長い語（識別子，文字列，和文のコメント）は任意の位置で折り返す（`breakanywhere`）．構文の色分けのマクロの中でも折り返す（`breaknonspaceingroup`）．
  - 言語を指定しないコードブロックは LaTeX の `verbatim` 環境になるので，fancyvrb の `Verbatim` に置き換えて同じように折り返す．tcolorbox が `verbatim` を定義し直すので（§3.3 の 46），置き換えは文書の開始時に行う．
  - 折り返した位置には fvextra の既定の記号が付く．字形は Libertinus Math にあり，指定外のフォントは使わない【実験】．
- **図表の見出しの区切り**（U29．2026-12-10 決定）：番号と見出しを空白で区切る（§3.3 の 37）．PDF は「表 1　見出し」（全角の空白．プリアンブルで caption パッケージの区切りを定義する），HTML は「表 1 見出し」（`crossref.title-delim: ""` による半角の空白）になる【実験】．
  - `title-delim` を空にすると，Quarto は LaTeX で `\captionsetup{labelsep=none}` とするので，プリアンブルで文書の開始時に設定し直す【実験】．
  - 英語の文書の PDF でも，区切りは全角の幅の空白になる．
- **要旨の見出し**（U44．2026-12-11 決定）：日本語の文書の要旨の見出しを「要旨」とする．jlreq と babel の既定は「概要」である（§3.3 の 59）．babel が文書の開始時に見出しの語を設定し直すので，プリアンブルで babel の言語ごとの設定（`\setlocalecaption{japanese}{abstract}{要旨}`）を使う．英語の文書ではこの命令がエラーになるので，日本語の言語が読み込まれている場合（`\captionsjapanese` が定義されている場合）に限る．英語の文書の見出しは「Abstract」のままである【実験】．

#### 9.5.4 強調と定理の本文（P17，U24．2026-12-10 決定）

著者の決定は次のとおりである．

- 強調は，入れ子の深さに応じて正体と斜体を交互に切り替える．太字による強調とは独立に扱う（P17）．
- plain 様式の定理の本文は，和文を正体，欧文を斜体とする．ただし，執筆者による明示的な強調は，和文も含め，周囲の字形と視覚的に区別できるようにする（U24）．
- HTML 版の表示を PDF 版に揃える（P17）．

これを，「強調は，和文と欧文のそれぞれについて，周囲の字形（正体か斜体か）を反転させる」という規則で実現した（T26）．plain 様式の定理は，定理，補題，系，命題，予想，アルゴリズム（相互参照の接頭辞 thm，lem，cor，prp，cnj，alg）である【実験】．

| 文脈 | 和文 | 欧文 |
| --- | --- | --- |
| 本文 | 正体 | 正体 |
| 本文の強調（深さ 1） | 疑似斜体 | Italic |
| 強調の中の強調（深さ 2） | 正体 | 正体 |
| plain 様式の定理の本文 | 正体 | Italic |
| 定理の本文の強調（深さ 1） | 疑似斜体 | 正体 |
| 定理の本文の強調の中の強調（深さ 2） | 正体 | Italic |
| definition 様式の定理（定義，例，練習）と remark 様式の定理，証明の本文 | 本文と同じ | 本文と同じ |

深さ 3 以降も同じように交互に切り替わる．太字（`**…**`）は字の太さだけを変え，字形の切り替えには関わらない．強調の中の太字は太字の斜体に，太字の中の強調は太字の斜体になる．定理の見出し（「定理 6.1 (名前).」）は正体の太字のままである．

**PDF 版**（`_templates/latex/preamble.tex`）：

- **LuaTeX-ja の既定の書き換え**：LuaTeX-ja は，強調（`\emph`）の和文をゴシック体に切り替えるよう，LaTeX の `\em` の定義を書き換えている（`lltjdefs.sty`，`lltjp-fontspec.sty`）．このままでは，Markdown の `*強調*` の和文がゴシックの斜体になり，指定（明朝の疑似斜体）と異なる【実験】．
- **強調**：`\em` を定義し直した．欧文の字形（`\f@shape`）と和文の字形（`\k@shape`）を別々に調べ，斜体（`it` か `sl`）なら正体に，それ以外なら斜体に切り替える（LuaTeX-ja の `\romanshape` と `\kanjishape`）．LaTeX カーネルの標準のインターフェース `\DeclareEmphSequence` は，欧文の字形だけで判断して和文と欧文を同時に切り替えるので，定理の本文では強調の和文が正体のままになり，使えない【実験】（§3.3 の 28）．
- **定理の本文**：Quarto は plain 様式の定理を amsthm の `\theoremstyle{plain}` で定義する【実験】．その本文の書体 `\th@plain`（amsthm の既定は `\itshape`）を，欧文を斜体，和文を正体にするよう定義し直した．定理の見出しは，amsthm が `\normalfont` に戻して組む．
- **結果**【実験】：組版テストの PDF の各文字の書体と変換行列（疑似斜体の傾き）を `mutool trace` で調べ，上の表のとおりであることを確かめた．
  - `*強調*`：和文は明朝の疑似斜体，欧文は Libertinus Serif Italic になる．
  - `**太字**`：Noto Serif CJK JP Bold と Libertinus Serif Bold になる．
  - `***太字斜体***`：明朝の太字の疑似斜体と，Libertinus Serif BoldItalic になる．
  - `*一段 _二段 *三段* 二段_ 一段*`：斜体，正体，斜体，正体，斜体と切り替わる．
  - `**太字と *太字の中の強調* の組み合わせ**`：太字の正体と太字の疑似斜体．
  - 定理の本文：和文は明朝の正体，欧文は Italic．強調の和文は疑似斜体，欧文は正体．行内のコードの欧文は DejaVu Sans Mono Oblique，和文は正体．
  - 定義の本文：和文と欧文とも正体．強調は疑似斜体と Italic．

**HTML 版**（`assets/styles.scss`，`_templates/html/theorem-cjk.lua`）：

- **強調**：CSS では周囲の字形を参照できないので，入れ子の深さごとに字形を指定する（`em` は斜体，`em em` は正体，…．深さ 6 まで）．`<strong>` は字形を変えないので，太字とは独立になる．
- **定理の本文**：Quarto は定理を `<div id="thm-…" class="theorem">` などとして出力する【実験】．plain 様式の定理を ID の接頭辞で選び，本文を斜体（`font-style: italic`）とし，見出し（`.theorem-title`）を正体に戻す．本文の強調は，深さに応じて正体と斜体を反転させる．
- **和文と欧文の区別**（U26．2026-12-10 決定）：CSS では文字の種類（和文か欧文か）ごとに字形を指定できない．そこで Lua フィルタ `_templates/html/theorem-cjk.lua` が，plain 様式の定理の本文の和文の連なりを `<span class="cjk">` で囲み，CSS が `.cjk` の字形を指定する．
  - 定理の本文の和文は正体とし，強調の中では深さに応じて疑似斜体と正体を反転させる（深さが奇数なら疑似斜体）．
  - フィルタは HTML 版だけを変える．本文の文字列は変えず，Span で囲むだけである．定理の見出し（`.theorem-title`），引用，脚注の中は変えない．
  - Quarto は，利用者のフィルタを既定の位置で実行する前に，定理を独自の AST の要素に変換する（§3.3 の 30）．そのため `_quarto.yml` で `filters: [quarto, _templates/html/theorem-cjk.lua]` とし，Quarto の処理の後に実行する．
  - 和文とみなす文字は，CJK の部首，記号と句読点，かな，漢字，互換文字，全角形と半角形である（Unicode の範囲で判定する）．
- **囲まれない和文**：行内のコードの中の和文は，フィルタでは囲めない（コードは 1 つの文字列なので）．定理の本文で `font-synthesis-style: none` とし，ブラウザによる疑似斜体の合成を止めて，正体のままにする．和文の書体は斜体の字形を持たないので正体で表示され，欧文は書体の Italic で表示される．PDF 版でも，定理の本文の行内のコードの和文は正体である．
- **結果**【実験】：組版テストの文献の HTML 版で，次を確かめた．
  - plain 様式の定理の本文の和文が `<span class="cjk">` で囲まれ，強調の中の和文も囲まれる（`<em><span class="cjk">強調</span></em>`）．
  - 定理の見出し，definition 様式の定理（定義）の本文，行内のコード，数式は変わらない．
  - 生成された CSS が，上の規則のとおりである．
  - サイト全体のビルド（`quarto render --to html`）で警告は出ない．
- **確認の範囲**：生成された CSS と HTML の構造を確かめた【実験】．作業環境にブラウザがないので，ブラウザでの表示は確かめていない．

#### 9.5.5 数式

- 数式の書体は Libertinus Math とする．`\mathrm`，`\mathit`，`\mathbf`，`\mathsf`，`\mathtt` の文字用の書体は，`\setmathrm` などで本文と同じ書体にした．
- Libertinus Math には太字版がない．そのため `\boldsymbol` は太字版を探して見つからず，太字でない字形に代替される（`Font shape … /b/n undefined`）【実験】．`\boldsymbol` を unicode-math の `\symbfit`（数式用の太字斜体の字形）に対応させて解決した．
- 組版テストで，次のものを確かめた【実験】．
  - 立体，斜体，太字（`\mathbf`），太字斜体（`\boldsymbol`）
  - 黒板太字（`\mathbb`），筆記体（`\mathcal`，`\mathscr`），フラクトゥール（`\mathfrak`）
  - サンセリフ（`\mathsf`），等幅（`\mathtt`）
  - 別行立ての数式の番号と相互参照
- **制約**：Libertinus Math には筆記体の字形の切り替え（Stylistic Set）がないので，`\mathcal` と `\mathscr` は同じ字形になる．
- **記法の規約**：HTML 版の MathJax と共通に使える記法（`\mathbf`，`\boldsymbol`，`\mathbb`，`\mathcal`，`\mathfrak`）を使う．`\symbf` など unicode-math 固有の命令は，MathJax では使えないので原稿には書かない．`\mathscr` は MathJax でも使え，HTML 版では `\mathcal` と字形が区別される（P18．2026-12-10 に著者がブラウザで確認）．ただし PDF 版では両者が同じ字形になる（上記の制約）ので，原稿で両者を別の意味に使い分けると，PDF 版では区別できない．

#### 9.5.6 組版テスト

`_tests/typesetting/` に組版テスト用の文献を置いた．内容は次のとおりである（書誌データは架空）．

- 和文と欧文の 4 つのスタイル（明朝，ゴシック，セリフ，サンセリフ，等幅），スモールキャピタル，合字，アクセント付きの文字
- 和欧混植（数字，単位，約物，かぎ括弧，引用符，省略記号，ダッシュ）と，禁則処理を確かめる長い段落
- 見出し（第 2 水準から第 4 水準）
- 強調の入れ子と，太字との組み合わせ
- 文献引用と参考文献，数式，定理と証明，定理（plain 様式と definition 様式）の本文と強調，コールアウト，ソースコード（日本語のコメントを含む），脚注
- 等幅の桁位置（和文と欧文の混ざり方が異なり，欧文の等幅で同じ桁数になる行）
- コードの長い行（空白のある長い行，空白のない長い文字列，言語を指定しないコードブロック）
- 見出しのある表（図表の見出しの区切り）
- 奥付（記号を含む URL）

`scripts/test-typesetting.sh` は，リポジトリの複製の `articles/` にこの文献を置き，論考の共通設定で PDF と HTML を生成して，次を検査する．

1. LaTeX のログ：グリフの欠落，フォントの代替，フォントの警告，エラーがないこと．
2. `pdffonts`：すべてのフォントが埋め込まれていること，指定外のフォントがないこと，指定した 17 のフォントファイルがすべて使われていること．
3. `pdftotext -bbox`：等幅の桁位置の試験の各行の末尾の目印（`@END`）の左端の位置が一致すること（和文 1 字が欧文 2 字分の幅であること）．PDF のグリフの幅の表現（1/1000 em 単位）の丸めによる 0.01pt 以下の差は許容する．
4. HTML 版の定理の本文：plain 様式の定理の本文の強調の和文が `<span class="cjk">` で囲まれ，定理の見出しと定義の本文は囲まれないこと（Lua フィルタ `theorem-cjk.lua`．§9.5.4）．
5. 和文の約物：試験用の文献の「……」と「——」が，`\ldots` や `---` に変換されずに LaTeX の原稿に渡され，HTML 版では `<span class="cjk">` で囲まれていること（`ja-punct.lua`）．試験のために HTML 版の囲みを外すと，検査が失敗した【実験】．
6. 版面の右端：どの文字も版面の右端を越えないこと（`pdftotext -bbox`）．試験用の文献には，コードの長い行を含めた．microtype による約物の突き出し（§3.3 の 46）と字形の輪郭による 3pt 以下の差は許容する．試験のために折り返しの設定を外すと，検査が失敗した【実験】．
7. 表題部：PDF の 1 ページ目に，版番号，初版公開日，この版の公開日が表示されること（`title.tex`）．
8. 定理の番号：PDF の定理などの番号が，HTML 版と同じ通し番号であること（節ごとの番号「定理 6.1」などがないこと）．

視覚的な品質と，強調と定理の本文の字形は，生成した PDF を人が見て確かめる．

**検証の結果**（2026-12-10．ローカルの WSL 2 / Ubuntu 26.04，TeX Live 2025，Quarto 1.11.9）【実験】：

- **ログ**：グリフの欠落，フォントの代替の警告，エラーはなかった．残るのは，jlreq クラスの読み込み時（フォントの設定の前）に LuaTeX-ja の既定の書体について出る `Font shape JY3/mc/b/n … not available` の 2 行の情報（Font Info）だけである．これは最終的な出力に使われる書体ではない．
- **埋め込み**：17 のフォントファイルの書体がすべて埋め込まれ，指定外のフォントはなかった．
- **視覚的な確認**：
  - 和文と欧文の 4 つのスタイル，見出しの書体，和欧間の空き，禁則処理，引用と参考文献（2 行目以降の字下げを含む），数式，コールアウト，ソースコード，脚注，奥付が，意図どおりに組まれた．
  - 試験のために，指定書体にない文字を入れた場合と，`CRYOLITE_FONT_DIR` を設定しない場合も確かめた．どちらも検査が失敗として報告した．
- **強調，定理の本文，等幅の桁位置**（2026-12-10 の追加）：
  - 3 つの検査に合格した．等幅の桁位置の目印の左端の位置の差は 0.006pt 以下だった．
  - 試験のために等幅の和文の設定（JFM `mono` と倍率）を外すと，桁位置の検査が失敗した（差は約 18pt）．
  - 強調と定理の本文の字形は，§9.5.4 の結果のとおりだった．
  - Lua フィルタの採用（U26）の後，4 つの検査に合格した．試験のために `_quarto.yml` からフィルタを外すと，HTML 版の検査が失敗した．
- **気付いた点**：
  - 概要のように和文と英単語が混ざる行では，英単語を次の行に送った結果，和文の字間が広がることがある．
  - 参考文献表の項目の間には 1 行分の空きが入る（Chicago のスタイルの `entry-spacing` の既定による）．

#### 9.5.7 引用と参考文献（PDF 版）

- PDF でも Pandoc の citeproc で引用を処理する（LaTeX 形式の既定）．
- 参考文献表は，原稿の末尾に置いた `## 参考文献 {.appendix .unnumbered}` と `::: {#refs}` の区画に出力する．Quarto は PDF の `reference-section-title` を見出しではなく平文として出力するため（Pandoc 単体では `\section*` になる）【実験】，見出しを原稿に明示する方式にした（T24）．
  - これにより，PDF 版でも参考文献表が改訂履歴の前に置かれる．
  - HTML 版では付録に「参考文献」が 1 つだけ出力される【実験】．
- LuaLaTeX で検証した結果【実験】：
  - 日本語と英語の文献が混在する原稿（架空の 19 件）で，PDF の参考文献表は HTML 版と同じ表記と並び順になった．
  - 本文中の引用 28 件は，すべて PDF の文書内リンク（移動先 `cite.ref-…`．19 種）になった．
  - 2 行目以降の字下げ（ぶら下げインデント）も付いた．

### 9.6 書誌情報の表示

- 表題部：著者，公開日（初版），更新日（この版），版番号，この版の固定 URL を表示する．Quarto 標準の表題部は版番号を表示しないので，`title-metadata.html` の template partial で追加した（§11.8）【実験】．
- 引用欄：Quarto の citation 機能により，付録に整形済みの引用（「引用方法」）と BibTeX が出力される【文書】【実験】．
- メタタグ：Google Scholar 用の `citation_*` メタタグを出力する【文書】【実験】．
- 改訂履歴：各論考の原稿の末尾に付録の節 `## 改訂履歴 {.appendix}` を置き，版，公開日，固定 URL，変更の概要を記す．版スナップショットには，その版までの履歴が残る．
- ライセンスと著作権：HTML 版では付録の「ライセンス」欄と「著作権」欄に，PDF 版では文書の末尾に表示する（§15.5）．

---

## 10. サイト機能

### 10.1 一覧と RSS

- 種別ごとに一覧ページ（Quarto の listing）を置く（実装済み）．一覧の対象は `./*/index.qmd`（そのディレクトリの直下の文書）とする．論考一覧では，このパターンは各論考の最新版だけに一致し，版スナップショット（`./*/v*/index.qmd`）には一致しない【実験】．`./` を付けない `*/index.qmd` は，どの深さにも一致し，版スナップショットも一覧に載る（§3.3 の 47．2026-12-10 に訂正）．
- 一覧の並び順は，公開日（`date`）の新しい順とする（Quarto の既定）．一覧の欄も Quarto の既定とする．
- 方針の一覧（`/policies/`）は，題名と説明の表とする．
- 一覧ページ（ホーム，種別ごとの一覧，方針の一覧，版の公開履歴）には，付録の「ライセンス」欄と「著作権」欄を出さない（`appendix-style: none`．U20．2026-12-10 決定）．全ページのフッターにライセンスの表示があるためである．404 ページも同じとする．
- RSS は listing の `feed` で生成する．ホームのフィードはサイト全体の新着とし，種別ごとのフィードも置く．
- 新しい版の公開は RSS で通知されにくい．最新版の URL が変わらないためである．
- 版の公開履歴として，版スナップショットを対象とする一覧（`contents: "articles/*/v*/index.qmd"`，`sort: "date-modified desc"`）を置く．フィードは置かない（U35．2026-12-10 決定）．Quarto のフィードの項目の日付は `date`（初版の公開日）から作られるので，版の公開履歴のフィードでは新しい版が古い日付の項目になり，読者に誤った情報を示すためである（§3.3 の 41．P6）．
  - 同じ論考の版は同じ題名なので，版番号を欄として示す．表形式の一覧（`type: table`）は `citation.version` のような入れ子の項目も欄にでき，`field-display-names` で欄の名前を変えられる【実験】．独自のテンプレートは要らない．
  - フィードを持つページ（論考一覧，ホーム）には置けない．フィードはページ内のすべての一覧の項目を含むので，版スナップショットがフィードに入る（§3.3 の 48）．`articles/` の下にも置けない（論考のスラッグの名前空間と重なり，版の検査が論考として扱う）．
  - `/versions/`（`versions/index.qmd`）に置き，表で「公開日」（`date-modified`），「題名」，「版」（`citation.version`）を示す（U39．2026-12-10 決定．実装済み）．ナビゲーションバーには加えず，論考一覧のページからリンクする．
  - 新しい版の公開を知らせる必要が生じたら，告知のページ（その日付で書く通常のページ）を一覧とフィードに載せる方法を検討する．

### 10.2 サイト内検索

- Quarto 組込みのローカル検索を使う（T11）．連続した語句は，日本語でも 2 文字から長い句まで部分文字列として見つかる．空白で区切った複数の語の検索（AND 検索）と，読み（かな）による検索はできない（§3.3 の 40．P5）．この制約は受け入れる（U34．2026-12-10 決定）．検索の設定は Quarto が生成するスクリプトに固定されており，変えるには独自実装か外部の検索サービスが要るためである．
- 検索欄の入力例（`search-text-placeholder`）は，Quarto の日本語の既定値が空なので，「調べたい語句を 1 つ入力」とする（U34．2026-12-10 決定）．空白で区切った複数の語を入れないよう誘導するためである．英語の文書は Quarto の既定（空）のままとする．
- 版スナップショットは，`_metadata.yml` の `search: false` で検索対象から外す【実験】．

### 10.3 SNS 用メタデータ

- `open-graph: true` と `twitter-card: true` を有効にする．`site-url` を設定すると画像の URL が絶対 URL になる【文書】．
- 各文書に `description` を書く（§8.2）．SNS 用の既定画像とファビコンは，当面は置かない（U42．2026-12-10 決定）．

### 10.4 その他

- `404.qmd` で 404 ページを作る【文書】（実装済み．2026-12-10）．本文は，AI の文案から著者が選んだもの（U41）である．存在しない URL を開いた読者に，版管理規約，論考一覧，版の公開履歴，各種別の一覧，検索を案内し，英語の一文を添える（`lang="en"` を付ける）．リンクは深い階層の URL でも壊れない（§3.3 の 56）．
- `site-url` を設定すると，`sitemap.xml` と，`Sitemap` 行だけを含む `robots.txt` が自動で生成される【実験】．独自の `robots.txt` は置かず，この自動で生成されるものを使う．AI の学習用を含むすべてのクローラーを許す（U8．2026-12-10 決定）．本文を CC BY 4.0 で提供しているためである．
- 各ページに GitHub 上の原稿へのリンクを付ける（`repo-actions: [source]`）．原稿と変更履歴を公開して透明性を確保するためである．
- アクセス解析とコメント欄は設けない（U7．2026-12-10 決定）．

---

## 11. 版管理

### 11.1 方針

1. 版管理の対象は論考である．他の種別は版番号を持たない（§8.4）．
2. main ブランチは常に公開状態を表す．論考の本文を変更したら，必ず新しい版として公開する．
3. 公開済みの版は変更しない．
4. 版番号の体系（§11.2）と運用規約（§11.3）は，2026-12-10 に著者が定めた版管理規約による．閲覧者向けの説明は `/policies/versioning/`（原稿は `policies/versioning/index.qmd`）に置く．

### 11.2 版番号の体系（2026-12-10 決定）

版番号は `MAJOR.MINOR` とする．ソフトウェアの Semantic Versioning とは異なり，文献の知的内容の変化を基準とする独自の体系である．

| 版番号 | 意味 |
| --- | --- |
| `0.x` | 正式な初版として位置づける前の公開草稿．`0.x` の段階では，実質的な変更も MINOR の繰り上げで表す |
| `1.0` | 正式な初版．ただし，内容の完成，正しさ，査読済みであることを意味しない |
| MAJOR の繰り上げ | 中心的なテーゼ，基礎となる原理・定義，主要な論証，適用範囲，研究結果，結論などの実質的な変更．MAJOR を繰り上げたら MINOR を 0 に戻す |
| MINOR の繰り上げ | 知的内容の同一性を維持したまま行う訂正，明確化，説明の追加，論証の補強，具体例や参考文献の追加など |

- MAJOR と MINOR は，変更の規模ではなく変更の意味によって区別する．特に，旧版に対する批判や評価の再検討を必要とするかどうかを判断の基準とする．
- PATCH 番号は導入しない．
- 版番号は著者が決める．MAJOR と MINOR のどちらに当たるかの判断が曖昧な場合，AI は独断で決めず，著者に判断を求める（CLAUDE.md）．
- この体系からの帰結として，節，定理，頁などの番号は MINOR の版でも変わりうる．番号の変更そのものは知的内容の変更ではないからである．そのため，番号で引用する場合は版を特定するよう閲覧者に勧める（`/policies/versioning/`）．
- 版の状態として，**公開草稿**（`0.x`），**公開版**（`1.0` 以降），**撤回**（§11.9）を区別する．

### 11.3 版番号の運用規約（2026-12-10 決定）

著者が定めた運用規約と，本設計でそれを実現する仕組みは次のとおりである．

| 運用規約 | 実現する仕組み |
| --- | --- |
| 版番号は文献単位で独立して管理する | 版番号は各論考の front matter の `citation.version` に持つ．版ディレクトリも論考ごとに置く |
| 版番号は文字列として保持し，各構成要素を非負整数として比較する．先頭に不要なゼロを付与しない | `citation.version` は引用符で囲んだ文字列で書く．形式は `^(0\|[1-9][0-9]*)\.(0\|[1-9][0-9]*)$` とし，比較は構成要素ごとに整数として行う（1.9 < 1.10）．検査 V1，V2（§11.7） |
| 一度公開された版の文献内容を後から変更しない．誤字脱字の訂正についても新しい版を発行する | 版スナップショット（§11.4），固定した PDF，検査 V6，V7，版タグの保護 |
| 未公開の編集段階における変更のたびに版番号を更新する必要はない | 版番号は公開するときに付ける．作業ブランチ上の未公開の変更は自由に行える．main に統合する時点で，検査 V6 が新しい版としての公開を求める |
| 出版基盤の実装やスタイルの変更のみを理由として文献の版番号を更新しない．ただし，公開済み PDF の同一性は維持する | HTML は複製した原稿から再生成され，変わるのは表示層だけである．PDF は公開時のファイルを固定し，再生成しない（§11.4） |
| 最新版への恒久的な URL と，各版への固定 URL を提供する | `/articles/<slug>/` と `/articles/<slug>/v<版>/`（§6.4，§11.4） |
| 各版について公開日，改訂内容，版番号，引用情報を管理する | front matter（`date-modified`，`citation.version`，`citation.*`）と，各論考の付録「改訂履歴」．表示は §11.8 |
| 既存文献を移行する際には，従前の稿番号や公開履歴との対応関係を明記する | §11.11 |
| MAJOR と MINOR の判断が曖昧な場合は，AI が独断で決定せず，著者に判断を求める | CLAUDE.md |

YAML では，引用符のない `1.10` は数値の 1.1 に，`1.0` は数値の 1 になる【実験】．引用符のない `version: 1.10` を書くと，Quarto のレンダリングも `Failed to render citation: error code 64` という分かりにくいエラーで失敗する【実験】．検査 V1 はこれを事前に分かりやすく報告する．

規約の「インクリメント」と「MINOR は 0 にリセットする」から，公開済みの版は，MINOR を 1 繰り上げるか，MAJOR を 1 繰り上げて MINOR を 0 にする順に並ぶ（検査 V5）．`0.x` から正式な初版へ移るときは `1.0` になる．最初に公開する版の番号は，規約に定めがないので制約しない（移行した文献が従前の番号を引き継ぐ場合などがある）．

### 11.4 版スナップショット

版 `X.Y` を公開するとき，`articles/<slug>/vX.Y/` を作る．

| 内容 | 性質 |
| --- | --- |
| `index.qmd` と資源（図，`references.bib`，CSL の複製など） | 公開時点の `articles/<slug>/` の原稿一式の完全な複製．以後変更しない |
| `<slug>-vX.Y.pdf` | 公開時に一度だけ生成した PDF．以後再生成しない（バイト列として不変） |
| `_metadata.yml` | 付帯設定．本文の同一性には含めない |

付帯設定 `_metadata.yml` の内容は次のとおりとする．

```yaml
# 版スナップショットの付帯設定（本文の同一性には含めない）
search: false        # 検索の対象から外す
cryolite:
  snapshot: true     # 表題部に版スナップショットの告知を出す（§11.8）
```

- 論考ディレクトリの直下には `_metadata.yml` を置かない（検査 V8）．置くと版スナップショットにも継承され，旧版の表示が変わってしまうためである．
- 告知を `include-before-body` で挿入する方法は採らなかった．ディレクトリの `_metadata.yml` で `/` 始まりのパスを指定すると，エラーも警告もなく無視されるためである【実験】．なお `template-partials` の `/` 始まりのパスは機能する【実験】．

出力のされ方は次のとおりである．

- **HTML**：ビルドのたびに，複製した原稿から再生成される．本文は不変だが，テーマなどの表示層は最新のものに追随する．
- **PDF**：再生成しない．`project.resources`（`articles/*/v*/*.pdf`）によって出力にそのまま複製される【実験】．

このように分けるのは，固定すべきものが HTML と PDF で異なるからである．頁番号を含む PDF は，引用の対象として改ページの位置まで固定する必要がある．HTML は本文が固定されていればよい．

CI は `quarto render --to html` でサイト全体を生成する．論考の共通設定に pdf 形式があっても，CI のビルドでは PDF は生成されない（§3.3 の 1）．このため HTML の他形式へのリンク（`format-links`）は無効にし，固定した PDF には `other-links` でリンクする．`format-links` を有効のままにすると，生成されない `index.pdf` へのリンクができてしまう【実験】．

### 11.5 同一性の定義と不変条件

論考 `<slug>` の版 `X.Y` の同一性を，次の 2 つで定義する．

1. Git タグ `articles/<slug>/vX.Y`（版タグ）の指すコミットにおける `articles/<slug>/` の原稿一式（本文の正本）．コミットとタグの ID は SHA-256 の値である（§12.6）．
2. 版ディレクトリ内の PDF のバイト列．SHA-256 ハッシュ値を注釈付きタグのメッセージに記録する．

次の不変条件を保つ．

| # | 不変条件 | 検査 |
| --- | --- | --- |
| I1 | 版ディレクトリの `index.qmd`，資源，PDF は，追加した後に変更・削除しない | V7（実装済み） |
| I2 | 版ディレクトリの原稿は，タグ `articles/<slug>/vX.Y` の時点の `articles/<slug>/` の原稿一式と一致する（版ディレクトリと `_metadata.yml` を除く） | 未実装（F1） |
| I3 | main 上の `articles/<slug>/` の原稿は，最新の版ディレクトリと一致する（main ＝ 公開状態） | V6（実装済み） |
| I4 | 版タグは移動・削除しない | GitHub の ruleset によるタグの保護（§13.4 の手順 6．U14．2026-12-11 に設定し，試験で確かめた） |
| I5 | front matter の重複値（`citation.version`，URL とファイル名中の版番号，`date-modified` と `citation.issued`）が一致する | V3（実装済み） |

版タグの名前と保護（U14．2026-12-11 決定）：

- 名前は `articles/<slug>/vX.Y` とする（例：`articles/quotient-set-realism/v1.0`）．版ディレクトリのパス（`articles/<slug>/vX.Y/`）と同じ形にして，タグとディレクトリの対応を一目で分かるようにし，ruleset の対象を版タグだけに限るためである．比べた案：`<slug>/vX.Y`（短いが，将来のほかのタグと名前空間を共有し，ruleset の対象のパターン `*/v*` がほかのタグにも当たりうる），`<slug>-vX.Y`（スラッグのハイフンと紛れ，パターンが広すぎる）．
- 注釈付きタグとし，メッセージに PDF の SHA-256 を記録する（§11.6 の手順 7）．署名付きのタグは，鍵の準備が要るので使わない．
- GitHub の tag ruleset で，版タグの更新と削除を誰にも許さない（§13.4 の手順 6）．除外の一覧（bypass list）は空とし，作成は制限しない．版タグを動かす必要が生じたときは，著者が ruleset を一時的に止める．除外の一覧に管理者を入れる案は，誤った強制的な push も通してしまうので採らなかった．

### 11.6 公開の手順（論考）

| # | 工程 | 担当 |
| --- | --- | --- |
| 1 | 作業ブランチで原稿を改訂する．この段階では版番号を更新しなくてよい | 著者 |
| 2 | 版番号（MAJOR と MINOR のどちらを繰り上げるか）と公開日を決め，front matter（`date-modified`，`citation.*`，`other-links`）と改訂履歴を更新する | 著者（値と文言は著者が決める） |
| 3 | PDF を生成して確認する：`quarto render articles/<slug>/index.qmd --to pdf`．事前に `scripts/test-typesetting.sh` で環境を確かめる（§12.5） | 著者，または指示を受けた AI（生成のみ） |
| 4 | 版スナップショットを作る：`quarto run scripts/make-snapshot.ts <slug>`．原稿一式を複製し，PDF を `<slug>-vX.Y.pdf` という名前で置き，§11.4 の `_metadata.yml` を作る（下の「補助スクリプト」） | 著者，または指示を受けた AI（機械的な作業） |
| 5 | 検査する：`quarto run scripts/check-versions.ts`．手順 4 のスクリプトは，最後にこの検査を行う | 著者，または指示を受けた AI |
| 6 | サイト全体をローカルで確認する：`quarto render --to html`，`quarto preview` | 著者，または指示を受けた AI |
| 7 | コミットして main に統合し，注釈付きタグ `articles/<slug>/vX.Y` を付ける（PDF の SHA-256 を記録する） | 著者 |
| 8 | push する．CI がビルドとデプロイを行う | 著者 |

**補助スクリプト `scripts/make-snapshot.ts`**（2026-12-11 実装．§14 の 5）：手順 4 を行う．

1. 前提を確かめる．問題があれば，何も書き込まずに終える．
   - `citation.version` が `MAJOR.MINOR` の文字列で（V1），`v<版番号>/` がまだない．公開済みの版は変更しない．
   - 公開済みの版があれば，新しい版はその次の版である（V5）．
   - `draft: true` でない（§11.10）．論考ディレクトリの直下に `_metadata.yml` がない（V8）．
   - 論考ディレクトリの直下に，レンダリングの中間ファイルや出力（`index.qmd` 以外の `index.*` と `index_files/`）がない．`keep-tex` や `latex-clean: false` で PDF を生成すると，`index.tex`，`index.aux`，`index.log` が論考ディレクトリに残る【実験】．これらは Git で無視されないので，複製されると版スナップショットに入り，V6 でも見つからない．
   - 論考ディレクトリの直下に，版ディレクトリと紛れる名前（`v` で始まり数字が続く名前）のファイルがない．そのようなファイルは原稿一式に含まれず，複製されないからである．
   - PDF（`_site/articles/<slug>/index.pdf`）があり，PDF の形式で，原稿一式のどのファイルよりも更新日時が新しい．古い PDF の取り違えを防ぐためである．Git の操作などで原稿の更新日時が新しくなった場合も，PDF の生成し直しを求める（安全な側に倒す）．
2. 原稿一式を `articles/<slug>/v<版番号>/` に複製する．範囲は版の検査の V6 と同じで，版ディレクトリとドットで始まるものを除く．V6 と同じ関数（`scripts/check-versions.ts` の `manuscriptFiles`）を使い，範囲がずれないようにした．
3. PDF を `<slug>-v<版番号>.pdf` という名前で置き，§11.4 の付帯設定 `_metadata.yml` を書く．
4. 版の検査（§11.7）を実行する．不合格なら，作ったディレクトリを削除する．複製の途中で失敗した場合も同じである．原稿の誤り（固定 URL の誤りなど）は版スナップショットの側のファイルの誤りとして報告されるので，複製元の原稿を直し，PDF を生成し直してから，もう一度実行する．
5. PDF の SHA-256 を，`sha256sum --tag` と同じ形（`SHA256 (<ファイル名>) = <値>`）で表示する（手順 7 で版タグのメッセージに記録する）．Git で追跡していないファイルを複製した場合は，そのことを知らせる．

- **しないこと**：版番号，日付，改訂履歴を決めたり書き換えたりすること，PDF の生成，既存の版ディレクトリの変更や削除，コミット，タグ，push．
- **PDF の出力先**：`quarto render articles/<slug>/index.qmd --to pdf` は，PDF を `_site/articles/<slug>/index.pdf` に出力し，論考ディレクトリには何も残さない（既定の設定の場合）．サイト全体のビルド（`quarto render --to html`）は `_site` を作り直すので，この PDF は消える【実験：2026-12-11】．このため，手順 3 の後，手順 4 の前にサイト全体をビルドした場合は，PDF を生成し直す．
- **実装**：TypeScript で書き，`quarto run` で実行する．版の検査と同じく，追加の依存はない．版の検査は，Quarto が設定する `QUARTO_BIN_PATH` の `quarto`（なければ `PATH` の `quarto`）で実行する．
- **試験**【実験：2026-12-11】：試験用の複製で，テンプレートから作った論考の PDF を実際に生成し，版 0.1 と 0.2 を作った．版の検査に合格し，サイトのビルドで版スナップショットの HTML と PDF が出力され，版の公開履歴に載った．0.2 には過去の版のディレクトリ（`v0.1/`）が複製されなかった．PDF はバイト単位で複製され，表示した SHA-256 は `sha256sum` の値と一致した．次の場合に，何も残さずに止まることを確かめた：同じ版での再実行，PDF を生成し直さない改訂，版の飛び越し，公開済みの版より古い版番号，`draft: true`，引用符のない版番号，PDF の欠落，PDF でないファイル，中間ファイルの残存，論考ディレクトリの直下の `_metadata.yml`，版ディレクトリと紛れる名前のファイル，版の検査の不合格（固定 URL の誤り），複製の途中の失敗（読めないファイル），引数の誤り，リポジトリのルート以外での実行，存在しない論考．Git で追跡していないファイルの通知も確かめた．

### 11.7 版の検査

`scripts/check-versions.ts` は，版管理規約のうち機械的に確かめられる規則を検査する．

```sh
quarto run scripts/check-versions.ts               # HEAD と作業ツリーを比べる
quarto run scripts/check-versions.ts --base <ref>  # <ref> と作業ツリーを比べる
```

| # | 検査する規則 |
| --- | --- |
| V1 | 版番号は引用符で囲んだ文字列で，`MAJOR.MINOR` の形式である（各構成要素は，先頭に不要なゼロのない非負整数） |
| V2 | 版ディレクトリの名前は `v<版番号>` である |
| V3 | 版スナップショットの原稿の版番号，固定 URL，PDF の URL，PDF へのリンクがディレクトリ名と一致し，`date-modified` と `citation.issued` が一致する（I5） |
| V4 | 版スナップショットに，PDF と付帯設定（`search: false`，`cryolite.snapshot: true`）がある |
| V5 | 公開済みの版は，MINOR を 1 繰り上げるか，MAJOR を 1 繰り上げて MINOR を 0 にする順に並ぶ |
| V6 | 最新版の原稿は，最新の版スナップショットとバイト単位で一致する（I3．`draft: true` の文書を除く） |
| V7 | 公開済みの版のファイルは，比較の基準から変更も削除もされていない（I1．付帯設定を除く） |
| V8 | 論考ディレクトリの直下に `_metadata.yml` がない |
| V9 | 論考の原稿（最新版と各版スナップショット）は，自分のディレクトリにある CSL の複製を `csl` で指定し，その複製は `assets/csl/` のいずれかの CSL とバイト単位で一致する．`bibliography` も自分のディレクトリ内のファイルを指す（§9.4.3） |
| V10 | `assets/csl/` のファイル（上流のスタイルとロケール，改変版）は，比較の基準から変更も削除もされていない（§9.4.2，§9.4.6） |
| V11 | `assets/csl/derived/` の改変版は，`scripts/build-csl.ts` の手順で上流のファイルから生成した結果と一致する（§9.4.6） |

- **検査しないもの**：MAJOR と MINOR のどちらを繰り上げるべきか（変更の意味による著者の判断である），I2，I4．
- **実装の選択**：TypeScript で書き，`quarto run` で実行する．Quarto に同梱の Deno で動き，YAML の解析には Quarto が同梱する `stdlib/yaml` を使う．新しい依存は増えず，検査の環境も Quarto の版の固定によって固定される．§14 の方針どおり，Python は使わない．
- **補助スクリプトとの共有**（2026-12-11）：版スナップショットを作るスクリプト（§11.6）は，このスクリプトの関数（原稿一式の範囲 `manuscriptFiles`，front matter と版番号の解釈など）を使う．このため関数を公開し，検査は直接実行したときだけ行うようにした（`import.meta.main`）．変更の前後で，28 の状態（V1〜V11 のそれぞれの違反，比較の基準の誤り，front matter の誤りなど）の出力と終了コードが一致することを確かめた【実験】．
- **検証**：試験用のリポジトリで 15 の事例を確かめた【実験】．引用符のない版番号，先頭のゼロ，版の飛び越し，MINOR を戻さない MAJOR の繰り上げ，版を作らない本文の変更，固定 URL の誤り，付帯設定の欠落，PDF の欠落，公開済みの版の変更などをすべて検出した．付帯設定だけの変更と，版のない下書きは合格した．
- **検証（V9，V10）**：CSL の `/` 始まりの指定，`csl` の欠落，論考の CSL の複製の改変，`assets/csl/` の CSL の改変，ディレクトリ外の `bibliography` をすべて検出した．新しい CSL を別のディレクトリに加えることは許された【実験】．
- **CI への組み込み**（実装済み．§13.2）：PR では `--base` に統合先のブランチを，main への push では push 前のコミット（`github.event.before`）を指定する．比較のため，リポジトリの履歴をすべて取得する．push 前のコミットがない場合（すべて 0 の ID）と手動の実行では，`--base` を付けずに HEAD と比べる．

### 11.8 版の表示

| 表示 | 場所 | 実装 |
| --- | --- | --- |
| 版番号と，この版の固定 URL | HTML の表題部（公開日と更新日の後） | `_templates/html/title-metadata.html` |
| 版スナップショットの告知と，最新版へのリンク（`../`） | HTML の表題部（`cryolite.snapshot: true` のときだけ） | 同上 |
| 版番号，公開日（初版），更新日（この版） | PDF の 1 ページ目（表題部．著者名の後） | `_templates/latex/title.tex`（U30） |
| 版番号，公開日（初版），更新日（この版），この版の固定 URL | PDF の末尾（奥付．著作権とライセンスの前） | `_templates/latex/after-body.tex` |
| 引用情報（「Version X.Y」を含む整形済みの引用と BibTeX） | HTML の付録「引用方法」 | Quarto 標準（§3.3 の 5） |

- 表示の語は `_language.yml` の独自の UI 文字列（`cryolite-` で始まるキー）で与える．文書の `lang` に応じて日本語と英語が切り替わる【実験】．
- 日本語の論考では，HTML の表題部と PDF の奥付の日付の欄を「初版公開日」と「この版の公開日」とする（U6）．`articles/_metadata.yml` の `language` の `ja:` で上書きする．エッセイと研究ノートは「公開日」と「更新日」，英語の文書は Quarto の既定（Published，Modified）である．
- `title-metadata.html` は，Quarto 1.11.9 の部品を複製し，追加部分を目印のコメントで囲んだものである．目印の範囲を除くと複製元と一致することを確かめた．Quarto を更新するときは，複製元との差分を確認する．
- `title.tex` は，Quarto 1.11.9 の部品 `share/formats/pdf/pandoc/title.tex` を複製し，`\date` の行だけを変えたものである（U30．2026-12-10 決定）．変更部分を目印のコメントで囲んだ．目印の範囲を除くと複製元と一致することを確かめた【実験】．Quarto を更新するときは，複製元との差分を確認する．組版テストが，1 ページ目に版番号と 2 つの日付の欄があることを検査する（§9.5.6）．
- 以上の表示は，試験用の論考（0.1，0.2，1.0 と 1.9，1.10，および英語の 1.0）で確かめた【実験】．

### 11.9 撤回と訂正

- 公開済みの版の誤りは，誤字や脱字も含めて，新しい版を出して訂正する．旧版は訂正しない．
- 撤回する場合は，各版の `_metadata.yml`（付帯設定）と最新版のページに撤回の告知を加える．原稿と PDF は変更しない．告知の具体的な表示方法は，撤回が必要になった時点で決める．

### 11.10 下書き

- 新しい論考や改訂の下書きは，公開リポジトリの作業ブランチで扱い，GitHub に push する（U12．2026-12-10 決定）．未公開の編集段階では，変更のたびに版番号を更新しなくてよい．
- `draft: true` は「サイトに出さない」ための機能であり，内容を秘匿する機能ではない．公開リポジトリに push した下書きは誰でも読める（T14，U12）．

### 11.11 既存文献の移行

- 従前の稿番号や公開履歴と，本サイトの版との対応関係を，その文献の付録「改訂履歴」に明記する．たとえば次のように書く．

  | 従前の稿 | 公開先と公開日 | 本サイトの版 |
  | --- | --- | --- |
  | 第 1 稿 | （公開先），（公開日） | 0.1 |
  | 第 2 稿 | （公開先），（公開日） | （収録しない） |

- 従前の稿を版スナップショットとして収録するかどうかは，著者が決める．収録する場合も，版の並びは §11.3 の規則に従う．
- 権利関係の確認は §15.9 に従う．

---

## 12. ビルドと再現性

### 12.1 目標と範囲

- **目標**：同じコミットと同じツールチェーンから，本文の内容が同一の HTML が得られること．ローカル（WSL 2 / Ubuntu 26.04）と CI で同じ結果が得られること．
- **範囲外**：サイト全体のバイト単位の同一性．`sitemap.xml` の `lastmod` にはビルド時刻が入り，PDF には生成日時が埋め込まれる（§3.3 の 6）．版の PDF を再生成せずに固定する理由の 1 つはここにある．

### 12.2 ツールチェーンの固定

| 要素 | 固定の方法 |
| --- | --- |
| Git のリポジトリの形式 | SHA-256 形式（`extensions.objectformat=sha256`）．GitHub のリポジトリも同じ形式である（§12.6） |
| Quarto（Pandoc，Dart Sass，Deno，Bootstrap，検索用 JavaScript を同梱） | `_quarto.yml` の `quarto-required: "1.11.9"`．CI ではこの値を読み取り，`quarto-actions/setup` の `version` に渡す．版の指定を 1 か所にまとめるためである |
| GitHub Actions | 各アクションをコミット SHA で固定する（タグ名はコメントに書く） |
| ランナー | `ubuntu-26.04`（ローカルの Ubuntu 26.04 に合わせる）．`ubuntu-latest` は使わない |
| CSL | CSL Project の配布物（スタイルとロケール）をコミット ID ごとにリポジトリに置き，改変版を記録した手順で生成し，論考ごとに複製を置く．ビルドのたびに取得しない（§9.4） |
| PDF 用フォント | `scripts/setup-fonts.sh` が配布元の固定した版を取得し，SHA-256 で検証する．LaTeX からはファイル名で明示して読み込む（§9.5，§12.5） |
| TeX Live | Ubuntu 26.04 のパッケージ（ローカルの版は `2025.20260124-1`）を使い，`latex-auto-install: false` とする（§12.5） |
| Python などの実行環境 | サイトのビルドでは使わない（§12.3） |
| 日付 | 直接書く（§8.1） |
| 数式表示（MathJax） | 閲覧時に CDN から読み込まれる．ビルドでは固定されない（T12） |

### 12.3 計算を伴う文書

- 原則として，サイトのビルドではコードを実行しない．
- 研究のための実験と計算は，それぞれの研究リポジトリで行う．論考には，結果（図表，数値）と出所（リポジトリとコミット）を記す．
- 文書の中でコードを実行する必要がある場合は，そのディレクトリで `freeze: true` を指定し，`_freeze/` をコミットする．CI は凍結済みの結果を使い，コードを実行しない．これは Quarto が推奨する「ローカルで実行し，CI でレンダリングする」方式である【文書】．実行環境の固定方法は，導入するときに決める（F4）．

### 12.4 Quarto の更新手順

1. `quarto-required` の値を更新する．CI の Quarto の版も同じ値から決まるので，あわせて更新される．
2. サイト全体をレンダリングし，代表的なページの差分を確認する．`citation.version` のように文書化されていない挙動も確認する．
3. 版の PDF は固定してあるので，Quarto の更新の影響を受けない．


### 12.5 環境構築手順

PDF 版の生成に必要な環境である．ローカル（WSL 2 / Ubuntu 26.04）と CI（`ubuntu-26.04` ランナー）で同じ手順を使う．システムへのパッケージの導入は著者が行う（AI は行わない）．

| 要素 | 手順 | 固定の方法 |
| --- | --- | --- |
| Quarto | ローカル：公式配布物を導入する．CI：`quarto-actions/setup` に版を指定する | `quarto-required: "1.11.9"` |
| TeX Live | Ubuntu のパッケージを導入する（下記） | 同じ Ubuntu の版（26.04）の同じパッケージを使う．ローカルの版は `2025.20260124-1` |
| フォント | `scripts/setup-fonts.sh` を実行し，表示された `export CRYOLITE_FONT_DIR=…` を設定する | 配布元の固定した版のファイルを SHA-256 で検証する（§9.5.2）．既定の置き場所は `~/.cache/cryolite.net/pdf-fonts/v1/` で，システムのフォントディレクトリには置かない |
| 検査用のコマンド | `curl`，`unzip`，`sha256sum`，`pdffonts`（poppler-utils） | ― |
| 確認 | `scripts/test-typesetting.sh` | §9.5.6 |

TeX Live の Ubuntu パッケージは，組版テストで実際に読み込まれたファイルから特定した【実験】．

```sh
sudo apt-get install --no-install-recommends \
  texlive-base texlive-luatex texlive-latex-base texlive-latex-recommended \
  texlive-latex-extra texlive-lang-japanese texlive-fonts-extra texlive-pictures \
  lmodern poppler-utils unzip
```

- `texlive-lang-japanese` には LuaTeX-ja と jlreq が含まれる．jlreq の読み込み時に LuaTeX-ja の既定の書体として参照される原ノ味フォントも含まれる（PDF には埋め込まれない）．
- `texlive-fonts-extra` は，Quarto がコールアウトのために読み込む `fontawesome5.sty` に必要である（アイコンは使わない）．`texlive-pictures` は tcolorbox などに必要である．
- ローカルには `texlive-full` が導入されている．CI では上記の最小構成を導入する．どちらも Ubuntu 26.04 の同じ版のパッケージなので，使われるファイルは同じ版になる．CI のログに `dpkg -l` の結果を出し，版の一致を確かめる．版の食い違いが問題になる場合は，`パッケージ名=版` の形で固定する．

ローカルでの手順の例：

```sh
scripts/setup-fonts.sh
export CRYOLITE_FONT_DIR="$HOME/.cache/cryolite.net/pdf-fonts/v1"
scripts/test-typesetting.sh            # 組版テスト（PDF の場所が表示される）
quarto render articles/<slug>/index.qmd --to pdf
```

CI での手順の概略（PDF の検査ジョブを追加するとき．F2）：

```yaml
  pdf-check:
    runs-on: ubuntu-26.04
    steps:
      - uses: actions/checkout@<SHA>
      - uses: quarto-dev/quarto-actions/setup@<SHA>
        with: { version: "1.11.9" }                  # 実際には quarto-required から読む（§13.2）
      - run: sudo apt-get update && sudo apt-get install --no-install-recommends -y <上記のパッケージ>
      - run: dpkg -l 'texlive-*'                     # 版の記録
      - uses: actions/cache@<SHA>
        with:
          path: ~/.cache/cryolite.net/pdf-fonts
          key: pdf-fonts-${{ hashFiles('scripts/setup-fonts.sh') }}
      - run: scripts/setup-fonts.sh && echo "CRYOLITE_FONT_DIR=$HOME/.cache/cryolite.net/pdf-fonts/v1" >> "$GITHUB_ENV"
      - run: scripts/test-typesetting.sh "$RUNNER_TEMP/typesetting"
```

### 12.6 リポジトリのハッシュ関数（2026-12-10 決定）

- **決定**：Git のリポジトリの形式（オブジェクトのハッシュ関数）は SHA-256 とする．著者が GitHub のリポジトリ `Cryolite/cryolite.github.io` を SHA-256 形式で作成し，ローカルのリポジトリもこの形式に揃えた（T28）．
- **版の同一性との関係**：版の同一性は，Git タグが指すコミットで定める（§11.5）．コミット，ツリー，ファイル，タグの ID は SHA-256 の値（16 進数で 64 桁）になる．
- **移行の経緯**：
  - 最初の 11 件のコミットは，SHA-1 形式のローカルのリポジトリで作成した．
  - push の前に，SHA-256 形式のリポジトリを新たに作り，`git fast-export` と `git fast-import` で履歴を移した．
  - 移した後，11 件のコミットのそれぞれで，作成者，コミッター，日時，メッセージの全文と，全ファイルの内容と属性が元のコミットと一致することを確かめた．`git fsck --strict` も通った【実験】．
  - コミット ID はすべて変わった．SHA-1 形式の ID は公開していない．
- **運用の規則**：
  - ローカルの作業用の複製は `git clone` で作る．複製はリモートと同じ形式になる【実験】．
  - 新しいリポジトリを作る場合は，`git init --object-format=sha256` とする．
  - SHA-1 形式のリポジトリとの間では，そのままでは push できない【実験】（§3.3 の 31）．
- **外部のリポジトリの ID**：CSL Project の配布物の取得元（§9.4.2）や GitHub Actions のアクション（§12.2）のコミット ID は，それぞれのリポジトリの形式（SHA-1．16 進数で 40 桁）のまま記録する．本リポジトリの形式とは関係しない．
- **確かめたこと**【実験】（Git 2.53.0）：
  - `scripts/check-versions.ts` は，`git rev-parse` と `git diff` で比較の基準を扱い，ハッシュの長さを仮定しない．
  - SHA-256 形式のリポジトリで，比較の基準（`--base`）に省略した ID や `HEAD~10` を指定して動作した．
  - 試験のために CSL のファイルを変更すると，V10 として検出した．
- **GitHub Actions**（P19 の一部．2026-12-10 確認）：最初の CI の実行（main への push．https://github.com/Cryolite/cryolite.github.io/actions/runs/48563275583 ）が `ubuntu-26.04` のランナーで成功した．リポジトリの取得（`actions/checkout` v7.0.1），Quarto の導入，版の検査，HTML のビルド，警告の検査，Pages 用の成果物の作成（`actions/upload-pages-artifact` v5.0.0）のすべての手順が成功した【実験】．
  - 版の検査は，push 前のコミット（SHA-256 形式の 64 桁の ID）を比較の基準として合格した．取得したリポジトリが SHA-256 形式で，履歴をすべて含んでいたことを示す．
  - ワークフローが出力する Git の版とリポジトリの形式のログは，GitHub の API では認証なしに読めなかった（HTTP 403）．ブラウザでは，実行のページの「Show Git and repository object format」の手順で読める．
- **ruleset によるタグの保護**（P19 の一部．2026-12-11 確認）：tag ruleset が，SHA-256 形式のリポジトリでも，版タグの作成を許し，更新と削除を拒否した（§13.4 の手順 6）【実験】．
- **Pages のデプロイ**（P19 の一部．2026-12-11 確認）：デプロイを有効にした後の最初の実行（main への push．https://github.com/Cryolite/cryolite.github.io/actions/runs/48655565699 ）で，build と deploy（`actions/deploy-pages` v5.0.1）の両方のジョブが成功し，サイトが https://cryolite.net/ で公開された（§13.4）【実験】．
- **`actions/checkout` の仕組み**：v7.0.1 のソースは，GitHub の API でリポジトリの形式を調べ，SHA-256 形式なら `git init --object-format=sha256` で作業用のリポジトリを作る【ソースの確認：`src/git-source-provider.ts`，`src/git-command-manager.ts`．2026-12-10】．ワークフローは，Git の版とリポジトリの形式（`git rev-parse --show-object-format`）をログに出す．
- **未確認**：その他の道具（F1〜F3，F6 で導入を検討するものなど）が SHA-256 形式のリポジトリで動作するか．導入するときに確かめる（P19）．

---

## 13. デプロイ

### 13.1 方式

GitHub Pages の公開元を「GitHub Actions」にする．`actions/upload-pages-artifact` と `actions/deploy-pages` を使い，ビルドの成果物を直接デプロイする（T1）．

### 13.2 ワークフロー（2026-12-10 実装．2026-12-11 にデプロイを有効にした）

ワークフローは `.github/workflows/publish.yml` である．

| 項目 | 内容 |
| --- | --- |
| 起動の条件 | main への push，PR，手動の実行（`workflow_dispatch`） |
| 権限 | 既定は `contents: read`．デプロイのジョブだけ `pages: write` と `id-token: write` |
| ランナー | `ubuntu-26.04`（§12.2） |
| シェル | `defaults.run.shell: bash` とし，`-eo pipefail` で実行させる．`quarto render … \| tee` でもレンダリングの失敗でステップが失敗する |
| 取得 | `actions/checkout` v7.0.1（`fetch-depth: 0`．版の検査で比較の基準のコミットを参照するため．`persist-credentials: false`） |
| Quarto | `_quarto.yml` の `quarto-required` を読み取り，`quarto-dev/quarto-actions/setup` v2.2.0 の `version` に渡す．このアクションは指定した版の配布物を GitHub のリリースから取得する．トークンは要らない【ソースの確認】 |
| 版の検査 | PR では `origin/<統合先のブランチ>` と，main への push では push 前のコミット（`github.event.before`）と比べる．push 前のコミットがない場合（すべて 0 の ID）と手動の実行では，`--base` を付けずに HEAD と比べる（§11.7） |
| ビルド | `quarto render --to html`．ログを保存する |
| 警告の検査 | §13.3 |
| 成果物 | main での PR 以外の実行（main への push と，main での手動の実行）でだけ，`actions/upload-pages-artifact` v5.0.0 で `_site` を Pages 用の成果物にする |
| デプロイ | `actions/deploy-pages` v5.0.1．成果物を作るときと同じ条件で実行する．環境 `github-pages` も，main からのデプロイだけを許す（§13.4 の手順 5）．段階 3（§19）で GitHub と DNS を設定するまではジョブを `if: false` で無効にしておき，2026-12-11 に著者の指示で有効にした |
| 並行の制御 | `concurrency.group: publish-${{ github.ref }}`，`cancel-in-progress: false` |

アクションは，タグが指すコミットの ID で固定した（2026-12-10 に `git ls-remote` で確認．いずれも軽量タグ）．

| アクション | タグ | コミット ID |
| --- | --- | --- |
| `actions/checkout` | v7.0.1 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| `quarto-dev/quarto-actions`（`setup`） | v2.2.0 | `8a96df13519ee81fd526f2dfca5962811136661b` |
| `actions/upload-pages-artifact` | v5.0.0 | `fc324d3547104276b827a68afc52ff2a11cc49c9` |
| `actions/deploy-pages` | v5.0.1 | `368f82528645a54fb793d4d04e342629a3f51346` |

### 13.3 ビルド時の検査

1. レンダリングが失敗したら停止する（既定の動作）．
2. 未解決の相互参照と引用の警告をエラーとして扱う．存在しない文献キーや参照ラベルは，捏造や誤記の兆候でもあるからである（実装済み）．
   - ビルドのログから色の制御文字を除き，`WARN` を含む行があれば失敗にする．未解決の相互参照は `WARNING (…) Unable to resolve crossref @…`，見つからない引用キーは `[WARNING] Citeproc: citation … not found` と出力される【実験】．
   - 対象の文書がまだない一覧の警告（`WARN: The listing in '…' using the following contents:`．§3.3 の 50）だけは許す．
   - 試験：存在しない節，定理，図の参照と引用キーを含む文書で失敗し，それを除くと合格した【実験】．
3. 版の検査（`scripts/check-versions.ts`．§11.7．実装済み）．

### 13.4 GitHub と DNS の設定（著者が実施する．AI は行わない）

1. リポジトリの Settings → Pages → Build and deployment → Source を「GitHub Actions」にする（**実施済み**．2026-12-10．著者）．GitHub が勧めるワークフローの雛形は使わない（`.github/workflows/publish.yml` がある）．
   - 切り替えの前は「ブランチからのデプロイ」で，Jekyll 版が https://cryolite.github.io/ で公開されていた．切り替えた直後も公開は続いていた（§3.3 の 53）．
   - 切り替えた後の push では，Jekyll の組み立て（pages build and deployment）は動かない．デプロイのジョブも段階 3 まで無効なので，新しいデプロイは起きず，公開中のサイトは切り替えの前の最後の組み立てのまま残る（§3.3 の 53）．
   - Jekyll 版を取り下げるには，リポジトリのトップページの「GitHub Pages」の「Your site is live at」の横の「…」から「Unpublish site」を選ぶ．今のデプロイが取り除かれる．リポジトリの設定と中身には影響せず，後でワークフローが成功すれば新しいデプロイが作られる【文書：Unpublishing a GitHub Pages site】．著者が「Unpublish site」で取り下げた（2026-12-10）．取り下げた後，https://cryolite.github.io/ は HTTP 404 を返した【実験】．
手順 2〜4 は，GitHub の文書の求める順序（ドメインの検証 → リポジトリの独自ドメインの設定 → DNS のレコードの追加）で行う．すなわち，2，4 の前半（Custom domain），3，4 の後半（Enforce HTTPS）の順である【文書：Verifying your custom domain for GitHub Pages，Managing a custom domain for your GitHub Pages site，2026-12-11 確認】．手順 2〜5 は 2026-12-11 に著者が実施した．

2. プロフィールの設定（リポジトリの設定ではない）で `cryolite.net` を検証する（**実施済み**．2026-12-11．著者）．Settings → Pages → Add a domain で `cryolite.net` を加え，表示された TXT レコード（`_github-pages-challenge-Cryolite.cryolite.net`）を DNS に加えてから Verify を押す．TXT レコードは検証の後も残す【文書：Verifying your custom domain for GitHub Pages】．
3. DNS を設定する（**実施済み**．2026-12-11．著者）．
   - apex の A レコードと AAAA レコードを §3.2 の値で設定する．
   - `www` に `cryolite.github.io` への CNAME レコードを設定する．
   - ワイルドカードのレコードは使わない．
   - メールなど既存のレコードとの競合を確認する（U16．2026-12-11 確認済み）．
     - DNS は Amazon Route 53 で管理している．既存のレコードは，NS，SOA，メールの受信（Amazon SES）の MX，DMARC の TXT（`_dmarc`），Amazon SES のドメインの検証の TXT（`_amazonses`）である．メールは今後も使うので，これらは変えない．
     - apex には A，AAAA，CNAME，エイリアスのレコードがなく，`www` にはレコードがない．ワイルドカードのレコードと CAA もない．
     - 加えるレコード（apex の A と AAAA，`www` の CNAME，検証用の TXT）は，既存のレコードと名前か種類が違うので，競合しない．apex には MX があるので CNAME は置けないが，A と AAAA を使うので問題ない．
     - Route 53 では，A の 4 つの値を 1 つのレコードにまとめ，AAAA も同じようにする．検証用の TXT の名前と値は，GitHub の画面に示されたものを使う．
     - 確認の方法：公開の DNS への問い合わせ（DNS over HTTPS）と，著者による Route 53 の管理画面のレコードの一覧の確認．
   - Route 53 には，`cryolite.net` のホストゾーンがパブリックとプライベートの 1 つずつある．レコードは，NS の値がドメインの委任と一致するパブリックのゾーンに加えた．プライベートのゾーンは変えていない．プライベートのゾーンに関連付けた VPC の中からの問い合わせはプライベートのゾーンだけで答えられ，名前がなければ NXDOMAIN となり，既定ではパブリックのゾーンを見に行かない【文書：Route 53 Developer Guide の private hosted zone の注意点，2026-12-11 確認】．このため，その VPC の中からは GitHub Pages のレコードが見えないが，GitHub の検証と証明書の発行，閲覧者には影響しない．VPC の中からサイトを開く必要が生じたら，プライベートのゾーンにも同じレコードを加えるか，public DNS fallback を検討する．
   - 加えたレコード（すべて TTL 300 秒）：apex の A（4 つ）と AAAA（4 つ），`www` の CNAME（`cryolite.github.io`），検証用の TXT．Google と Cloudflare の公開 DNS（DNS over HTTPS）で，すべて設定どおりに引けること，メールのレコードが変わっていないことを確かめた【実験：2026-12-11】．
4. Settings → Pages → Custom domain に `cryolite.net` を設定し，証明書が発行されたら「Enforce HTTPS」を有効にする（**実施済み**．2026-12-11．著者）．
   - デプロイが 1 つもない状態でも，独自ドメインを設定でき，証明書が発行された（§3.3 の 57）．証明書は Let's Encrypt が発行したもので，`cryolite.net` と `www.cryolite.net` の両方を含む【実験：2026-12-11】．
   - `http://www.cryolite.net/` と `https://www.cryolite.net/` は，`https://cryolite.net/` に 301 で転送される（U15）．デプロイを有効にする前は，`https://cryolite.net/` は 404 を返した【実験：2026-12-11】．
   - Enforce HTTPS を有効にした後も，`http://cryolite.net/` は HTTPS に転送されず 404 を返した【実験：2026-12-11】．デプロイを有効にして最初のデプロイが済んだ後には，`https://cryolite.net/` に 301 で転送された（下の「デプロイの有効化」）．デプロイがなかったためか，設定の反映に時間がかかったためかは分からない（§3.3 の 57）．
5. 環境 `github-pages` のデプロイを main ブランチに限定する（**設定済み**）．この環境は，リポジトリを作ったときに GitHub が作ったものとみられ（作成日時は 2026-12-10 07:55 UTC），初めから，デプロイできるブランチを選んだものだけに限り，`main`（ブランチ）の 1 件だけを許す設定になっていた（GitHub の公開 API で確認．2026-12-11）．著者の操作は要らなかった．
6. ruleset で版タグの更新と削除を禁止する（I4．U14）（**実施済み**．2026-12-11．著者）．
   - Settings → Rules → Rulesets → New ruleset → New tag ruleset で作る．Ruleset name は `version-tags` などとし，Enforcement status は Active とする．
   - Bypass list は空のままにする．
   - Target tags は Include で `articles/*/v*` とする．fnmatch の `*` は `/` に一致しないので，`articles/<slug>/vX.Y` の形の名前だけに当たる【文書：Creating rulesets for a repository，2026-12-11 確認】．
   - Tag protections では，Restrict updates，Restrict deletions，Block force pushes を選び，Restrict creations は選ばない．Restrict deletions と Block force pushes は既定で選ばれている【文書：Available rules for rulesets，2026-12-11 確認】．
   - 個人アカウントの公開リポジトリ（GitHub Free）で tag ruleset が使えるかは，公式文書に明記がなかったが，作成でき，有効になった（2026-12-11）．GitHub の API で読んだ設定は，名前 `version-tags`，対象 `refs/tags/articles/*/v*`（除外なし），状態 `active`，規則 `deletion`，`non_fast_forward`，`update` で，上の設定と一致した．除外の一覧は，認証なしの API では読めないので，著者が画面で空であることを確かめる．
   - 試験用のタグ `articles/ruleset-test/v0.0`（注釈付き）で動作を確かめた（2026-12-11．タグの push と削除の試みは，著者の許可を得て AI が行った）【実験】．
     1. 作成と push は成功した（作成は制限していない）．
     2. 同じ名前のタグを別のコミットに付け直して強制的に push すると，`GH013: Repository rule violations` で拒否された（「Cannot force-push to this tag」「Cannot update this protected ref.」）．
     3. 削除の push も拒否された（「Cannot delete this tag」）．
     4. 2 と 3 は，リポジトリの管理者である著者の鍵で送った．除外の一覧が空なら，管理者でも版タグを動かしたり消したりできない．
     5. 著者が ruleset を Disabled にすると，削除の push は成功した．試験用のタグを GitHub と手元から消した後，著者が ruleset を Active に戻した．
     - SHA-256 形式のリポジトリでも，以上のとおり設計どおりに働いた（P19）．

**デプロイの有効化**：手順 1〜6 の後に，著者の指示で AI がワークフローのデプロイを有効にした（2026-12-11．§13.2）．最初のデプロイ（https://github.com/Cryolite/cryolite.github.io/actions/runs/48655565699 ．build と deploy の両方のジョブが成功した）の後に，次のことを確かめた【実験：2026-12-11】．

- https://cryolite.net/ のトップ，各種別の一覧，版の公開履歴，方針のページ，著者について，フィード（`index.xml`），サイトマップ，検索の索引（`search.json`）は 200 を返す．
- 存在しない URL は 404 を返し，404 ページ（§10.4）を表示する．`CLAUDE.md` や `_design/` は公開されない（404 を返す）．
- `http://cryolite.net/`，`http://www.cryolite.net/`，`https://www.cryolite.net/`，`https://cryolite.github.io/` は，`https://cryolite.net/` に 301 で転送される．`http://cryolite.net/articles/` と `https://cryolite.github.io/articles/` は `https://cryolite.net/articles/` に転送され，パスは保たれる．
- 配信された HTML は，同じコミットからのローカルのビルドと，Bootstrap のスタイルシートのファイル名を除いて一致した．スタイルシートは規則の並び順だけが違った（§3.3 の 58）．
- 証明書は Let's Encrypt が発行したもので，`cryolite.net` と `www.cryolite.net` を含む（有効期限は 2027-03-10）．
- Windows の Chrome で，ナビゲーション，フッター，404 ページが正しく表示された．文献がまだないので，トップページはナビゲーションとフッターだけである．

リポジトリに `CNAME` ファイルは置かない（独自の Actions ワークフローでは無視される．§3.2）．

リポジトリは SHA-256 形式で作成した（2026-12-10．§12.6）．作り直す場合も同じ形式にする．

### 13.5 容量

- 公開サイトは 1 GB 以下に収める必要がある．サイズを増やす主な要因は，版の PDF と，複製した図の累積である．1 版あたり数百 KB から数 MB と見込めば当面は問題ないが，定期的に確認する．
- サーバー側リダイレクトは使えないので，URL の移動には `aliases` による HTML のリダイレクトページを使う．

---

## 14. 独自実装の範囲

Quarto の標準機能を優先する．独自に実装するのは次のものに限る．追加するときは著者の承認を得て，本書に記録する．

| # | 独自実装 | 理由 | 位置付け |
| --- | --- | --- | --- |
| 1 | `_language.yml`（独自の UI 文字列は**実装済み**） | UI 文字列を学術文書の慣行に合わせる．版の表示の語を与える | Quarto 標準機能 |
| 2 | template partial（HTML の表題部と PDF の表題部は**実装済み**） | 版番号，改訂日，版の告知，研究ノートの告知（§8.4），日本語の著者名順を表示する（§11.8） | Quarto の部品を複製し，追加・変更部分を目印で囲んだもの |
| 3 | `assets/styles.scss`（強調と定理の本文の字形は**実装済み**．§9.5.4） | 日本語の組版を最小限調整する．強調と定理の本文の字形を PDF 版に揃える | Quarto 標準機能（テーマに重ねる SCSS） |
| 4 | CI の警告検出（**実装済み**．§13.3） | 未解決の参照を検出する（要件 2，10） | ワークフローの中の数行のシェル |
| 5 | 版スナップショット作成の補助スクリプト `scripts/make-snapshot.ts`（**実装済み**．§11.6） | 複製と配置の誤りを防ぐ（要件 6） | 前提の確認，複製，配置，検査だけを行う小規模なスクリプト．TypeScript を Quarto 同梱の Deno で実行する（`quarto run`）．追加の依存はない |
| 6 | 版の検査スクリプト `scripts/check-versions.ts`（**実装済み**） | 版管理規約，不変条件 I1，I3，I5，CSL の固定と非改変を確かめる（要件 5，6．§9.4，§11.7） | TypeScript を Quarto 同梱の Deno で実行する（`quarto run`）．追加の依存はない |
| 7 | `_templates/latex/after-body.tex`（**実装済み**） | PDF 版の末尾に奥付（版，公開日，固定 URL，著作権，ライセンス）を出力する（§11.8，§15.5） | Quarto の中身が空の部品 `after-body.tex` を置き換えたもの |
| 8 | `REUSE.toml`（**実装済み**） | ファイルごとのライセンスを機械可読な形で宣言する（§15.4） | REUSE 仕様に従う宣言ファイル．ツールへの依存はない |
| 9 | 原稿テンプレート `_templates/manuscripts/`（**実装済み**） | 論考，エッセイ，研究ノートの front matter と書誌データの書き方を統一する（§8，§9.4） | Quarto がレンダリングしないディレクトリに置く雛形 |
| 10 | CSL の改変版の生成スクリプト `scripts/build-csl.ts`（**実装済み**） | ロケールだけを改変した CSL を，上流のファイルから再現可能な形で生成し，手で編集されていないことを検査する（§9.4.6） | TypeScript を `quarto run` で実行する．追加の依存はない |
| 11 | PDF の共通プリアンブル `_templates/latex/preamble.tex`（**実装済み**） | 書体をファイル名で明示し，版面，強調，数式，欠けたグリフの扱いを定める（§9.5） | `include-in-header` で読み込む LaTeX と Lua |
| 12 | `scripts/setup-fonts.sh`，`scripts/test-typesetting.sh`（**実装済み**） | フォントの固定と検証，組版テスト（§9.5.6，§12.5） | シェルスクリプト（curl，unzip，sha256sum，pdffonts） |
| 13 | Lua フィルタ `_templates/html/theorem-cjk.lua`（**実装済み**．2026-12-10 承認．U26） | HTML 版の定理の本文の和文を `<span class="cjk">` で囲み，和文と欧文の字形を別々に指定できるようにする（§9.5.4）．CSS だけでは，定理の本文の強調の和文を周囲と区別できない（T27） | Pandoc の Lua フィルタ（約 70 行）．`_quarto.yml` の `filters` で，Quarto の処理の後に実行する．HTML 版だけを変える |
| 14 | Lua フィルタ `_templates/latex/ja-punct.lua`（**実装済み**．2026-12-10 承認．U27．HTML 版への拡張は 2026-12-10 承認．U5） | 和文に接する「…」「—」を和文の書体で組ませる（§9.1，§9.5.3）．PDF 版では，Pandoc が欧文の記号に変換するため，プリアンブルだけでは二倍ダーシを直せない（T29）．HTML 版では，欧文のフォントを先に置く書体の指定（U5）で欧文の字形になる | Pandoc の Lua フィルタ（約 70 行）．LaTeX 出力と HTML 出力だけを変える |

採用しないもの：第三者の Quarto 拡張，上の表にない Lua フィルタ（PoC で必要と判明しない限り），Node.js と npm，CI での Python 実行，外部の検索サービス，アクセス解析．

---

## 15. ライセンス

### 15.1 方針（2026-12-10 決定）

| 対象 | ライセンス |
| --- | --- |
| 出版基盤のオリジナルの実装コード，スクリプト，スタイルシート，文献中のオリジナルのサンプルコード | MIT License |
| 論考，エッセイ，研究ノート，その他の文献の本文，自作の図表等 | CC BY 4.0 |
| 実験データ，データセット，AI のモデルウェイト | 個別に決める．上の 2 つによる包括的な許諾の対象としない |
| 第三者の著作物，別途ライセンスが指定されているコンテンツ | それぞれの権利と利用条件に従う |

- 著作権表示における著者名は Cryolite とする．
- 許諾の対象は，Cryolite が許諾する権限を有する権利に限る．
- リポジトリ内の文書（`README.md`，`CLAUDE.md`，設計文書）は，本書では「その他の文献の本文」と解釈して CC BY 4.0 を適用している．この解釈は著者が確認した（2026-12-10．U17）．

### 15.2 構成

ライセンスの表示は，次の 3 つの層で行う．

| 層 | 仕組み | 正本 |
| --- | --- | --- |
| リポジトリ（ファイル単位） | `LICENSES/` のライセンス文，`REUSE.toml`，ファイル内の SPDX ヘッダか `.license` ファイル（REUSE 仕様 3.3） | `REUSE.toml` |
| 文献（HTML 版と PDF 版） | Quarto 標準の `license` と `copyright`，PDF 用の template partial | 各文書の front matter（既定値は `_quarto.yml`） |
| サイト | フッター（`website.page-footer`）と方針ページ（`/policies/license/`） | `_quarto.yml`，`policies/license/index.qmd` |

### 15.3 ライセンス文の配置

| ファイル | 取得元 | SHA-256 |
| --- | --- | --- |
| `LICENSES/MIT.txt` | SPDX License List のデータ（https://raw.githubusercontent.com/spdx/license-list-data/main/text/MIT.txt） | `b05785f9f18e6716bab63424b11454513b9943a222595b70411009202fc592b5` |
| `LICENSES/CC-BY-4.0.txt` | Creative Commons の公式のテキスト版（https://creativecommons.org/licenses/by/4.0/legalcode.txt） | `9ba9550ad48438d0836ddab3da480b3b69ffa0aac7b7878b5a0039e7ab429411` |
| `LICENSE` | `LICENSES/CC-BY-4.0.txt` の複製 | `9ba9550ad48438d0836ddab3da480b3b69ffa0aac7b7878b5a0039e7ab429411` |
| `LICENSE-CODE` | `LICENSES/MIT.txt` の複製 | `b05785f9f18e6716bab63424b11454513b9943a222595b70411009202fc592b5` |

- どちらも 2026-12-10 に配布元から取得したものを，そのまま配置した．手で書き写したものではない．
- `LICENSES/MIT.txt` の `<year> <copyright holders>` は，配布元のまま埋めていない．REUSE 仕様ではライセンス文と著作権表示を分け，著作権表示は `REUSE.toml` かファイル内のヘッダで行うためである（T18）．
- ライセンス文は改変しない．整形，改行，誤記の修正も行わない．新しいライセンス文を加えるときも，公式の配布元から取得する．
- REUSE 仕様では，ライセンス文は `LICENSES/<SPDX 識別子>.txt` にプレーンテキストで置く．どのファイルにも使われていないライセンスの文を置いてはならない【文書】．
- **ルートの複製**（2026-12-10 決定．U18，T16）：GitHub のリポジトリのページにライセンスを表示するため，ルートに `LICENSE`（`LICENSES/CC-BY-4.0.txt` の複製）と `LICENSE-CODE`（`LICENSES/MIT.txt` の複製）を置く．
  - `github/docs` と同じ形である．GitHub は，リポジトリのページに「CC-BY-4.0, MIT licenses found」と表示する【実験：`github/docs` と本リポジトリで確認】．
  - MIT の著作権表示（`<year> <copyright holders>`）を埋めていなくても，GitHub は `LICENSE-CODE` を MIT と判定した【実験】．
  - 内容は `LICENSES/` のファイルとバイト単位で同一に保つ．改変しない．MIT の `<year> <copyright holders>` も埋めない（T18）．
  - どちらのライセンスが何に適用されるかは，README の「ライセンス」節と方針ページで示す．
  - REUSE 仕様では，`LICENSE` と，`LICENSE-MIT` のように区切りと付加情報を続けた名前のファイルは，ライセンス情報を表示すべきファイルから除かれ，REUSE ツールも無視する【文書：REUSE 仕様 3.3】．

### 15.4 ファイル単位の宣言（`REUSE.toml`）

`REUSE.toml` の記述規則は次のとおりである．

1. 同じファイルに一致する表が複数ある場合は，最後の表だけが適用される【文書】．一般的な規則を先に書き，個別の規則を後に書く．
2. `precedence` を省略した表（`closest`）では，ファイル内の SPDX ヘッダか隣接する `<ファイル名>.license` があれば，そちらが優先される【文書】．個別の上書きにはこれを使う．
3. glob の `*` は `/` をまたがず，`**` はまたぐ【文書】．
4. 包括的なライセンスは，列挙した種類のファイルにだけ与える（下表）．どれにも一致しないファイルにはライセンスが付かない．実験データやモデルウェイトのようなファイルが，誤って包括的な許諾の対象になることを防ぐためである．

| 対象のファイル | 宣言されるライセンス |
| --- | --- |
| `**/*.qmd`，`**/*.md`，版の PDF（`articles/*/v*/*.pdf`） | `CC-BY-4.0 AND MIT`（本文と図表は CC BY 4.0，文中のサンプルコードは MIT） |
| `**/figures/**`，`**/references.bib`，`assets/images/**` | `CC-BY-4.0` |
| `**/*.csl`（CSL Project の引用スタイル） | `CC-BY-SA-3.0`（著作権表示は各スタイルの `<info>` 要素に記載された著者と貢献者．本リポジトリの MIT と CC BY 4.0 の対象外．§9.4.2） |
| `assets/csl/upstream/locales/**/locales-*.xml`（CSL Project のロケール） | `CC-BY-SA-3.0`（著作権表示は各ロケールの `<info>` 要素に記載された翻訳者） |
| `**/chicago-author-date-cryolite.csl`（改変版とその複製） | `CC-BY-SA-3.0`（著作権表示は元のスタイルの著者と貢献者，ロケールの翻訳者，Cryolite（改変）．§9.4.6） |
| `_quarto.yml`，`_language.yml`，`**/_metadata.yml`，`_templates/**`，`assets/**/*.scss`，`scripts/**`，`.github/**`，`.gitignore` | `MIT`（著作権表示は `2026 Cryolite`） |
| `_templates/html/title-metadata.html` | `MIT`（著作権表示は Posit Software, PBC と Cryolite の連名．ファイル内のヘッダで宣言） |
| `_templates/latex/title.tex` | `MIT`（著作権表示は Posit Software, PBC と Cryolite の連名．ファイル内のヘッダで宣言） |
| 上記以外（フォント，実験データ，データセット，モデルウェイト，`_freeze/` など） | 宣言しない．追加するときに個別に宣言する |

この対応は，仕様 3.3 の規則を再現した確認用スクリプトで確かめた【実験】．公式の検査ツール（`reuse lint`）による確認は，ツールを導入していないため未実施である（F6）．

### 15.5 文献ごとの表示

- **HTML 版**：Quarto 標準の `license` と `copyright` を使う．付録に「ライセンス」欄と「著作権」欄が出力され，`license.url` へのリンクには `rel="license"` が付く【実験】．
- **PDF 版**：Quarto の LaTeX テンプレートは `license` と `copyright` を表示しない．そこで `_templates/latex/after-body.tex`（Quarto の中身が空の部品を置き換えたもの）で，文書の末尾の奥付に「著作権」と「ライセンス」を出力する【実験】．見出しには Quarto の言語ファイルの語を使うので，英語の文書では「Copyright」「Reuse」になる．
- **既定値**：`_quarto.yml` に次の値を置く．
  - `license.text`：「特記のない限り，本文と自作の図表等は CC BY 4.0，文中のオリジナルのサンプルコードは MIT License の下で提供する．第三者の著作物を除く．」
  - `license.url`：`https://cryolite.net/policies/license/`
  - `copyright`：「© Cryolite」
- **論考**：`license` と `copyright` を共通設定に頼らず，原稿の front matter に書く．版スナップショットの表示が共通設定の変更で変わらないようにするためである（§8.2）．`copyright` は「© <初版の公開年> Cryolite」とする．

メタデータの書き方には，実験で判明した次の制約がある．

1. `license` は単一の値（文字列かオブジェクト）で書く．配列はメタデータの階層の間で連結されるため，文書側で上書きできなくなる．
2. `license.text` には Markdown を使わない．HTML 版の付録は `text` を解釈せず，`[CC BY 4.0](…)` のような文字列のまま表示する．リンクは `url` で与える．
3. URL は絶対 URL で書く．PDF 版では相対 URL が機能しない．
4. `copyright` は文字列で書く．`holder` と `year` を持つオブジェクト形式は，HTML 版の付録に表示されない．
5. `"CC BY-SA 4.0"` のような Creative Commons の略称は，Quarto がライセンスの要約ページへのリンクに変換する．`lang: ja` では日本語版（`deed.ja`）にリンクする．
6. Pandoc はメタデータの値を LaTeX 用にエスケープする（`_` は `\_`，`#` は `\#` になる）．PDF 用の部品では，Lua でエスケープを元に戻してからリンクにしている（`\CryoliteURL`）．`_`，`*`，`#`，`?`，`&`，`%` を含む URL でも，表示とリンク先が正しいことを確かめた【実験】．

### 15.6 フッターと方針ページ

- フッター（全ページ）：「© Cryolite．特記のない限り，本文と図表は CC BY 4.0，コードは MIT License の下で提供する．第三者の著作物を除く．ライセンス方針」．「CC BY 4.0」はライセンスの要約ページに，「ライセンス方針」は `/policies/license/` にリンクする．
- 方針ページ（`/policies/license/`）：§15.1 の方針，各ライセンスの適用範囲，包括的な許諾の対象外のもの，個別の表示の優先，クレジット表示の例を説明する．原稿は著者の確認を待っている．

### 15.7 個別の上書き

| 対象 | 方法 |
| --- | --- |
| 文献の表示 | front matter の `license` と `copyright` を書く（文字列かオブジェクト） |
| リポジトリ内のファイル | `<ファイル名>.license` を隣に置くか，ファイル内に SPDX ヘッダを書く．多数のファイルをまとめて扱う場合は，`REUSE.toml` の末尾に表を追加する |
| 文献の中の素材（第三者の図，引用など） | 図のキャプションなどに出所とライセンスを明記する（Quarto には素材単位のライセンス表示機能がない）．図のファイルには `.license` を置く |

文献の表示とファイル単位の宣言は，一致させる．

### 15.8 第三者の著作物と依存関係

- サイトの出力に含まれる第三者のもの：Quarto が `site_libs/` に出力するライブラリ（それぞれの著作権表示を保持している），閲覧時に CDN から読み込まれる MathJax，PDF に埋め込まれるフォント．これらはリポジトリには含まれない．フッターと方針ページで「第三者の著作物を除く」と明示している．
- リポジトリに第三者のものを加えるときの手順：
  1. 出所とライセンスを一次情報（配布元の LICENSE，ファイル内の表示）で確かめる．確かめられなければ加えない．
  2. ファイル内の SPDX ヘッダか `.license` で，元の著作権者とライセンスを表示する．
  3. 必要なライセンス文を公式の配布元から取得し，`LICENSES/` に加える．
  4. 改変して取り込む場合も，元の著作権表示とライセンス表示を残す（例：`_templates/html/title-metadata.html`）．
- 想定される例：
  - CSL のスタイル（**採用済み**．§9.4.2）：citation-style-language/styles リポジトリのスタイルは CC BY-SA 3.0 で配布されている．このリポジトリのスタイルを使うソフトウェアには，CSL プロジェクトへの言及と https://citationstyles.org/ へのリンクを含めることが求められている【文書】．ライセンス文 `LICENSES/CC-BY-SA-3.0.txt`（Creative Commons 公式のテキスト版．SHA-256 `3f941b3b89cf7b8370ceb83cc76d2120d471b58735d8ca60238a751a48d7f72f`）を置き，方針ページ（`/policies/license/#csl`）で帰属を表示している． ロケール（en-US）も同じ条件で配布されており，これを用いた改変版も CC BY-SA 3.0 とした（§9.4.6）．
  - PDF 用のフォント（**採用済み**．§9.5.2）：Noto Serif CJK JP，Noto Sans CJK JP，Libertinus Serif，Libertinus Math（SIL OFL 1.1），TeX Gyre Heros（GUST Font License），DejaVu Sans Mono（Bitstream Vera Fonts のライセンス．DejaVu による変更はパブリックドメイン）．フォントファイルはリポジトリに置かず，`scripts/setup-fonts.sh` で配布元から取得する．PDF には部分的に埋め込まれる．
  - Quarto のテンプレートの複製：Quarto は MIT License（Copyright (c) 2020-2024 Posit Software, PBC）で配布されている【実験：同梱の `COPYING.md`】．

### 15.9 既存文献の移行

他の場所で公開済みの文献を移すときは，次の点を確かめるまで CC BY 4.0 を表示しない．権利関係の判断は著者が行う．

1. 初出（公開先，公開日，URL）と，当時のライセンスや利用規約．
2. 権利の所在：出版社などへの著作権の譲渡や独占的な許諾，共著者，所属機関の規程，公開先のプラットフォームの規約．
3. 従前の許諾との関係．たとえば CC BY 4.0 の法的条文は，許諾を取り消し不能（irrevocable）としている【文書：`LICENSES/CC-BY-4.0.txt`】．従前に CC ライセンスなどで公開した文献では，新しい表示が従前の許諾と矛盾しないかを確かめる．
4. 文献の中の第三者の素材の利用許諾が，従前の公開先に限られていないか．
5. 確認の結果は，改訂履歴の最初の項目に初出の情報と従前の条件として記録する．

### 15.10 版とライセンス

- 公開済みの版に表示したライセンスは変更しない．ライセンスを変えるときは新しい版に適用する．
- サイト全体の既定値（`_quarto.yml`）を変える場合は，その前に，既定値に頼っている既存の文書の front matter に従前の値を明記する．既存の文書の表示がさかのぼって変わらないようにするためである．

---

## 16. AI エージェントの運用

- 規範は `CLAUDE.md` である．要点は次の 4 つである．
  1. 著者の文章を無断で改変しない．
  2. 文献，書誌情報，研究結果を捏造しない．
  3. 公開済みの版を変更しない．
  4. 外部への操作（GitHub，DNS）と環境の変更をしない．
- リポジトリを著者領域，凍結領域，基盤領域に分け，AI に許す操作を区分ごとに定める．
- CI の検査は，存在しない引用キーのような機械的な不整合を検出できる．しかし内容の真正性は保証できない．書誌データを加えるときは，著者が確認する．

---

## 17. 設計上のトレードオフ

### T1 デプロイ方式：GitHub Actions からの直接デプロイ（採用）

- **代替**：(a) `quarto-actions/publish` で `gh-pages` ブランチに公開する（Quarto の公式文書が示す方法）．(b) `docs/` への出力をコミットする．
- **採用理由**：生成物がリポジトリの履歴に混ざらない．デプロイを main に限定できる（環境の保護規則）．独自ドメインをリポジトリ設定で管理でき，`CNAME` ファイルが要らない．
- **代償**：デプロイした生成物そのものの履歴は残らない．`gh-pages` 方式なら残る．版の同一性は原稿，タグ，固定した PDF で担保するので，生成物の履歴は要らないと判断した．Quarto の公式文書の手順からは外れるが，Quarto に頼るのは `quarto render` だけである．

### T2 版の固定方式：原稿の複製と PDF の固定（採用）

- **代替**：(a) レンダリング済みの HTML（自己完結形式）をコミットして固定する．(b) CI がタグごとに旧版を再レンダリングする．
- **採用理由**：
  - (a) では，生成物がリポジトリに入り，容量が増え，サイト共通の資源との整合も問題になる．複製の手順も独自実装になる．
  - (b) では，独自実装が大きくなり，ビルド時間が版の数に比例して増え，ツールチェーンを更新すると旧版の出力が変わる．
  - 採用案では，版スナップショットを Quarto の通常のページとして扱えるので，標準機能の範囲で実現できる．そのうえで，PDF の頁番号のように引用に直結する部分だけをバイト列で固定する．
- **代償**：原稿が重複する．旧版の HTML の見た目はテーマの更新に追随して変わる（本文は不変）．

### T3 CI で PDF を生成しない（採用）

- **代替**：CI でサイトのビルドのたびに PDF を生成する．
- **採用理由**：子ディレクトリでは親の出力形式を外せない（§3.3 の 1）．このため，通常のサイトビルドでは版スナップショットからも PDF が再生成されてしまう．HTML だけのビルドならこれを避けられ，CI に PDF 用のフォントや TeX も要らない．
- **代償**：CI は PDF を生成できるかどうかを検査しない．PDF の再現性は，公開時の環境のツールチェーンの固定に依存する．必要なら，PR の時点で PDF を試験的に生成する任意の検査ジョブを追加する（F2）．

### T4 最新版の PDF に固定 URL を設けない（採用）

- **代替**：`/articles/<slug>/<slug>.pdf` を常に最新版の PDF とする．
- **採用理由**：GitHub Pages では PDF へのサーバー側リダイレクトができない．最新版の PDF に固定 URL を与えるには，同じファイルの複製が必要になる．
- **代償**：「常に最新の PDF」へ直接リンクすることはできない．必要になれば複製で対応できる．

### T5 PDF エンジン：LuaLaTeX（2026-12-10 に著者が決定）

- **代替**：Typst（Quarto に同梱され，依存が増えず，生成も速い）．
- **決定**：LuaLaTeX，LuaTeX-ja，fontspec，unicode-math を使う（§9.5）．和文組版の成熟度，書体の 4 つのスタイルの厳密な指定，数式の書体の扱いを重視した．
- **代償**：
  - TeX Live への依存が増える．ローカルと CI で同じ Ubuntu のパッケージを使うことで再現性を保つ（§12.5）．
  - Quarto の既定の LaTeX テンプレートと LuaTeX-ja の組み合わせには調整が必要だった（強調，参考文献の見出し，版面の指定．§9.5）．

### T6 URL に文書種別を含める（採用）

- **代替**：すべての文書をフラットに置く（`/<slug>/`）．
- **採用理由**：種別によって版管理と出力形式が異なるので，ディレクトリ単位の `_metadata.yml`（Quarto 標準機能）で共通設定を与えられる．一覧と RSS も種別ごとに自然に構成できる．
- **代償**：種別を変えると URL も変わる．そのため種別は不変とし，ノートの発展などは新しい文書として扱う（§5.4）．

### T7 版番号は `MAJOR.MINOR`（2026-12-10 に著者が決定）

- **代替**：整数の版番号（arXiv のような v1，v2），3 階層の Semantic Versioning．
- **決定の内容**：文献の知的内容の変化を基準とする独自の体系とする．MAJOR と MINOR は変更の規模ではなく意味で区別し，旧版に対する批判や評価の再検討を必要とするかどうかを基準とする．PATCH は導入しない（§11.2）．
- **帰結**：誤字の訂正も新しい版になるため，版の数は増えやすい．節や定理の番号は MINOR の版でも変わりうるので，番号で引用するときは版の特定が必要になる（§11.2）．

### T8 main を公開状態とする（採用）

- **代替**：main 上で下書きを進め，公開時にだけ版を作る．
- **理由**：最新版のページの本文と，そこに表示される版番号との一致を保てる．
- **代償**：改訂作業は作業ブランチで行う必要がある．

### T9 文献データを論考ごとに持つ（採用）

- **代替**：サイト共通の文献データベースを 1 つ持つ．
- **理由**：版スナップショットの自己完結性を保てる．共通データを修正しても旧版の文献表は変わらない．
- **代償**：同じ文献を複数の論考で重複して登録することになる．文献管理ソフトからの書き出しで負担を減らせる（任意）．

### T10 著者名の書式：筆名は `literal`，姓名を持つ人物は `family`／`given`（採用）

- **代替**：(a) 文字列で書く．(b) 筆名を `family` だけで書く．(c) 姓名を持つ人物も `literal` で書く．
- **理由**：
  - 文字列で書くと，筆名では BibTeX が壊れ，日本語の姓名では姓と名を取り違える（§3.3 の 2）．
  - 筆名には姓名の区別がない．`literal` なら BibTeX でも `{{Cryolite}}` として保護され，どの引用スタイルでも名前の分解や頭文字化が起きない．(b) も実験では正しく出力されたが，筆名を「姓」として扱うことになる．
  - 姓名を持つ人物を `literal` で書くと，BibTeX で姓と名の区別が失われる．
- **代償**：日本語名の共著者がいる場合，PDF の表題部での姓名の順序は未確認である（Typst では「名 姓」の順になった）．P2 で確かめる．

### T11 検索：Quarto 組込みの検索（採用）

- **代替**：Algolia（外部サービス），Pagefind（依存が増える）．
- **代償**：形態素解析を行わない．実用性は P5 で確かめる．

### T12 数式表示：MathJax（Quarto の既定．採用）

- **代替**：KaTeX，MathML．
- **代償**：閲覧時に CDN に依存する．長期の保存性は固定した PDF で補う．

### T13 PDF 用フォントの固定：配布元の版を取得してファイル名で明示する（採用）

- **代替**：(a) フォントファイルをリポジトリに置く．(b) Ubuntu のパッケージ（fonts-noto-cjk など）や TeX Live に含まれるフォントを，名前で指定する．
- **理由**：
  - (a) はリポジトリが 100 MB 程度大きくなる．
  - (b) は，OS の更新でフォントの版が変わりうる．名前による検索では，同名の別の版が混入するおそれもある．
  - 採用案では，ローカルと CI で同じファイルを使えることを SHA-256 で保証できる．
- **代償**：
  - PDF の生成に，フォントの取得（ネットワーク）と環境変数の設定が要る．
  - 配布元の URL が使えなくなった場合は，取得元を見直す必要がある．

### T14 公開リポジトリと下書き

- GitHub Free では，Pages の公開にリポジトリの公開が必要である．push した下書きは公開されたのと同じことになる．
- 下書きは公開リポジトリの作業ブランチに push する（U12．2026-12-10 決定）．push した下書きは誰でも読める．
- 比べた代替：ローカルの作業ブランチだけに置く（秘匿できるがバックアップがない），非公開リポジトリで管理して公開時に原稿を複製する（秘匿とバックアップを両立できるが，2 つのリポジトリの運用が要る），非公開リポジトリを正本にして公開物だけを反映する（独自の仕組みが要る）．

### T15 ライセンスの既定値：単一のオブジェクトで与える（採用）

- **代替**：(a) 配列で「CC BY 4.0」と「MIT」を別々に与える．(b) 既定値を `"CC BY 4.0"` の略称だけにする．
- **理由**：(a) では，配列がメタデータの階層の間で連結されるため，個々の文書で上書きできない（§15.5）．(b) では，サンプルコードの MIT と第三者の著作物の除外を表示できない．
- **代償**：Quarto は略称を認識したときにだけ Creative Commons のページへ自動でリンクする．そのため既定値では `rel="license"` のリンク先が方針ページになり，Creative Commons のライセンスページにはならない（T17）．

### T16 ライセンス文を `LICENSES/` に置き，GitHub での表示のためにルートに複製を置く（採用．2026-12-10 改訂）

- **代替**：
  - (a) ルートの `LICENSE` に MIT の全文だけを置く．
  - (b) ルートの `LICENSE.md` に適用範囲の要約を置く．
  - (c) `LICENSES/` だけに置き，ルートには置かない（当初の案）．
- **理由**：
  - REUSE 仕様の `LICENSES/` 配置なら，2 つのライセンスを対等に扱える．
  - (c) では，GitHub のリポジトリのページにライセンスが表示されなかった【実験】（§3.3 の 32）．
  - ルートに CC BY 4.0 と MIT の 2 つのファイルを置けば，両方が表示される【実験：`github/docs`】．
  - (a) では，リポジトリ全体が MIT であるかのように表示され，本文の CC BY 4.0 と矛盾する．
  - (b) は，既知のライセンスと判定されない見込みである（GitHub が使う Licensee は，既定で 98% 以上の一致を求める【文書】）．
- **代償**：
  - 同じライセンス文が 2 か所に置かれる．ルートの複製は `LICENSES/` と同一に保つ（§15.3）．
  - GitHub の API は，リポジトリのライセンスを 1 つ（`LICENSE` の CC-BY-4.0）だけ返す【実験】．
  - 適用範囲は GitHub の表示からは分からないので，README の「ライセンス」節で補う．

### T17 既定のライセンスのリンク先：方針ページ（採用）

- **代替**：Creative Commons のライセンスの要約ページ．
- **理由**：既定の表示は CC BY 4.0 と MIT の 2 つのライセンスに言及している．両方の適用範囲を説明しているのは方針ページである．
- **代償**：`rel="license"` から Creative Commons のライセンスを機械的に判別できない．

### T18 MIT のライセンス文の `<year> <copyright holders>` を埋めない（採用）

- **代替**：「Copyright (c) 2026 Cryolite」と埋める．
- **理由**：配布元の文面をそのまま保てる．著作権表示は，REUSE 仕様に従って `REUSE.toml` とファイル内のヘッダで行う．
- **代償**：`LICENSES/MIT.txt` だけを見ても著作権者が分からない．README と `REUSE.toml` で補う．

### T19 CSL の固定方法：論考ごとに標準の CSL の複製を置く（採用）

- **代替**：
  - (a) 共有の CSL を `/` 始まりのパスで指す．`csl` では `/` 始まりのパスが解決されないので，採れない（§3.3 の 13）．
  - (b) 共有の CSL を `articles/_metadata.yml` で指定し，版スナップショットの付帯設定で CSL を固定する．
  - (c) 共有の CSL を常に使い，CSL の更新を全版に反映する．
- **理由**：
  - (b) では，CSL を更新したときに，最新版のページと，同じ版のスナップショットとで参考文献表記が食い違う．
  - (c) は，公開済みの旧版の表記を変えないという方針に反する．
  - 複製なら，論考のディレクトリだけで原稿のレンダリング結果が決まる．版スナップショットにも自然に引き継がれる．
- **代償**：
  - 同じ CSL のファイルが作業ツリーに多数並ぶ．Git の保存容量はほとんど増えない．
  - 公開済みの論考の CSL を更新するには，新しい版の公開が要る．

### T20 日本語の文書のロケール：CSL に日本語のロケール要素を追加する（採用）

- **代替**：
  - (a) 文書の `lang` を `en` にする．日本語の UI，組版，アクセシビリティを損なう．
  - (b) Pandoc の `locale` を併記する，または CSL に `default-locale` を加える．効かない（§9.4.6）．
  - (c) 日本語ロケールの一部の語だけを上書きする．上書きし忘れた語が日本語のまま残るおそれがある．
  - (d) 日本語の文書だけ別のスタイルを使う．Chicago 方式という方針に反する．
- **採用の理由**：ロケールに関する改変だけで，日本語の文書の引用と参考文献を英語の文書と完全に一致させられる（§9.4.5）．英語の文書には影響しない．構造の定義には触れない．
- **代償**：
  - 標準の CSL の改変版を保守する必要がある．改変版の生成を自動化し，上流のファイルと分けて置き，手で編集されていないことを検査することで，負担と誤りを抑える．
  - 上流のスタイルやロケールを更新するときは，改変版も生成し直す．

### T21 参考文献の並び順：citeproc の標準の並べ替えを受け入れる（採用）

- **代替**：
  - (a) 著者名の読みを書誌データに持たせ，それで並べ替える．
  - (b) 独自のフィルターや後処理で五十音順に並べ替える．
  - (c) 日本語の文献と外国語の文献を，別々の文献表に分ける．
- **採用の理由**：並び順は書誌情報の正確性や文献の検証可能性に影響しない．(a) は書誌データの管理の負担が増え，読みの確認も必要になる．(b) は独自実装になる．(c) にも独自の処理が要る．
- **代償**：
  - 日本語の文献は読みの順に並ばない．
  - 同じ書誌データでも，原稿の言語によって並び順が異なることがある（§9.4.7）．

### T22 和文の強調：明朝の疑似斜体（採用）

- **代替**：LuaTeX-ja の既定（強調の和文をゴシックにする）．
- **補足**：周囲が斜体（定理の本文の欧文や強調の中）なら正体に戻す（§9.5.4，T26）．
- **理由**：書体の決定（和文の斜体は明朝の疑似斜体）に従い，HTML 版の `<em>`（斜体）とも対応させる．
- **代償**：日本語の組版の慣行（強調にゴシックを使う）とは異なる．

### T23 PDF の参考文献表の見出し：原稿に明示する（採用）

- **代替**：`reference-section-title` で付ける．
- **理由**：Quarto の PDF では `reference-section-title` が平文になる（§3.3 の 23）．原稿に明示すれば，HTML 版と PDF 版で同じ構成になり，参考文献表の位置も制御できる．
- **代償**：原稿ごとに見出しと `#refs` の区画を書く必要がある．原稿テンプレートに含めて負担を減らす．

### T24 PDF のコールアウト：アイコンを出さない（採用）

- **代替**：アイコンを出す（Font Awesome を埋め込む）．
- **理由**：指定外の書体を PDF に含めない（§9.5.1）．
- **代償**：PDF 版のコールアウトにアイコンが付かない（HTML 版には付く）．

### T25 等幅の和文の字送り：欧文 2 字分（採用）

- **代替**：
  - (a) LuaTeX-ja の既定：和文は本文と同じ大きさで，全角の括弧は半角幅になり，和文と欧文の間に空きが入る．桁位置がそろわない（§3.3 の 29）．
  - (b) 和文と欧文を合成した等幅の書体（第三者による合成フォント）を使う．
  - (c) 和文の倍率を固定値で指定する．
- **理由**：(b) は決定した書体（§9.5.2）と異なり，合成フォントの版とライセンスの管理が要る．(c) は，等幅の欧文の大きさを決める Quarto のテンプレートの設定（`Scale=MatchLowercase`）や欧文の書体が変わると合わなくなる．プリアンブルで測って求めれば，常に 2:1 になる．
- **代償**：
  - 等幅の和文は本文の約 0.94 倍の大きさになる．
  - 半角カナなど一部の文字は端末の慣行と異なる幅になる（§9.5.2）．
  - HTML 版の桁位置は保証しない（§9.1）．

### T26 強調：和文と欧文のそれぞれについて周囲の字形を反転させる（採用）

- **代替**：LaTeX の標準の強調の順序（`\DeclareEmphSequence{\itshape,\upshape}`）．
- **理由**：標準の順序は欧文の字形だけで判断し，和文と欧文を同時に切り替える．定理の本文（欧文が斜体，和文が正体）では強調の和文が正体のままになり，U24 の決定（明示的な強調は和文も含め周囲と区別する）を満たせない（§3.3 の 28）．
- **代償**：`\em` と amsthm の `\th@plain` を定義し直す．LaTeX カーネルの内部のマクロ（`\f@shape`），LuaTeX-ja の内部のマクロ（`\k@shape`），amsthm の内部のマクロ（`\th@plain`）に依存するので，TeX Live を更新したら組版テストの PDF で字形を確かめる．

### T27 HTML 版の定理の本文：Lua フィルタで和文を区別する（採用．U26）

- **代替**：CSS だけで済ませる（定理の本文で `font-synthesis-style: none` とし，和文の書体が斜体の字形を持たないことを利用して和文を正体にする）．
- **理由**：CSS だけでは，定理の本文の強調の和文が周囲と区別されず，U24 の決定（明示的な強調は和文も含め周囲と区別する）を満たせない．また，閲覧環境の書体に依存する．
- **代償**：独自実装（Lua フィルタ）が 1 つ増える（§14 の 13）．Quarto の定理の HTML の出力（`<div id="thm-…" class="theorem">` と `.theorem-title`）と，フィルタの実行順に依存するので，Quarto を更新したら組版テストの HTML 版の検査で確かめる．

### T28 Git のリポジトリの形式：SHA-256（採用）

- **代替**：SHA-1 形式．
- **理由**：著者の決定（2026-12-10）．
- **補足**：版の同一性はコミットとタグで定めるので（§11.5），SHA-1 より衝突に強いハッシュ関数で ID を定めることには意義がある．
- **代償**：
  - SHA-1 形式のリポジトリとの間で，そのままでは push できない（§3.3 の 31）．
  - 道具によっては SHA-256 形式に対応していない可能性がある．CI とデプロイについては P19 で確かめる．

### T29 PDF の和文の約物：Lua フィルタで和文の書体にする（採用．U27）

- **代替**：(a) 受け入れる．(b) プリアンブルで `\ldots` を定義し直す．
- **理由**：三点リーダーと二倍ダーシは日本語の論考に頻出し，欧文の字形（下寄りの小さな点，途切れたダッシュ）は目立つ．(b) では，Pandoc が `---`（欧文の合字）に変換したダッシュを直せない．
- **代償**：独自実装（Lua フィルタ）が 1 つ増える（§14 の 14）．Pandoc の LaTeX 出力の変換規則に依存するので，Quarto を更新したら組版テストで確かめる．
- **HTML 版への拡張**（2026-12-10．U5）：HTML 版の書体の指定で欧文のフォントを先に置くと，同じ記号が欧文の字形になる．同じフィルタで HTML 版も `<span class="cjk">` で囲み，和文のフォントで表示する．CSS の `unicode-range` で記号だけ和文のフォントにする方法は，欧文の中の記号まで変わり，閲覧環境のフォントの名前に依存するので採らなかった．

---

## 18. 未確定事項

### 18.1 著者の判断が必要な事項

| # | 事項 | 本書の提案 |
| --- | --- | --- |
| U1 | 著者の表記，所属，ORCID | **決定（2026-12-10）**：表記は「Cryolite」とする．所属と ORCID は記載しない（§8.1） |
| U2 | ライセンス | **決定（2026-12-10）**：§15.1 |
| U3 | 版番号の体系 | **決定（2026-12-10）**：§11.2，§11.3 |
| U4 | 引用スタイル | **決定（2026-12-10）**：Chicago Manual of Style 18th edition（Author–Date）．§9.4 |
| U5 | 書体 | **決定（2026-12-10）**：PDF の書体は §9.5.2．HTML は，欧文のサンセリフ体，和文のゴシック体の順とし，和文に接する「…」「—」は Lua フィルタ `ja-punct.lua` を HTML 版にも広げて和文のフォントで表示する（§9.1，§14 の 14，T29） |
| U6 | 日本語 UI 文字列の語（「著者」「節」「演習」など．版の表示に使う独自の語「版」「この版の固定 URL」「最新版を見る」なども含む） | **決定（2026-12-10）**：§9.2 の表のとおり．独自の語は `_language.yml` の現在の値とする．式の参照は「式 (1)」とし，語と括弧を原稿に書く（§9.3）．アルゴリズムの定理型の英語の表示は，既知の制約として残る（§9.2） |
| U7 | アクセス解析とコメント欄の有無 | **決定（2026-12-10）**：設けない（§10.4） |
| U8 | クローラー（AI の学習用を含む）への方針と `robots.txt` | **決定（2026-12-10）**：独自の `robots.txt` を置かず，Quarto が生成するもの（`Sitemap` の行だけ）を使う．AI の学習用を含むすべてのクローラーを許す（§10.4）．方針を変えて独自の `robots.txt` を置く場合は，`Sitemap` の行も書く（§3.3 の 42） |
| U9 | DOI の付与と長期保存（Zenodo，Internet Archive，Software Heritage など）．Zenodo の「全版を代表する DOI」と「版ごとの DOI」は，本設計の恒久 URL と固定 URL に対応づけられる | 将来の検討課題 |
| U10 | 翻訳と英語版の構成 | **保留（2026-12-10 決定）**：最初の翻訳を公開するときまで決めない．案は §6.7 |
| U11 | 長大な著作（複数の章を持つ書籍形式）の扱い | 単一の文書で始める．必要になれば，別リポジトリの Quarto book をプロジェクトサイト（`cryolite.net/<リポジトリ名>/`）として公開する案を検討する【未検証】 |
| U12 | 下書きの保管場所（公開リポジトリのブランチ，非公開リポジトリ，ローカルのみ） | **決定（2026-12-10）**：公開リポジトリの作業ブランチに push する（§11.10，T14） |
| U13 | 研究ノートの公開の粒度と，状態（着想，検討中など）の表示 | **決定（2026-12-10）**：状態は表示しない．全ノートに共通の告知を付ける（§8.4）．告知の文言は著者が決める（U41） |
| U14 | 版タグの命名と ruleset による保護 | **決定（2026-12-11）**：名前は `articles/<slug>/vX.Y`（注釈付きタグ）．tag ruleset で更新と削除を誰にも許さない（除外の一覧は空，作成は制限しない）（§11.5，§13.4 の手順 6） |
| U15 | `www` の扱い | **決定（2026-12-11）**：apex を正とし，`www` は GitHub Pages の自動リダイレクトで apex に転送する（§6.6） |
| U16 | `cryolite.net` の DNS の現状（既存のレコード，メールの利用の有無） | **確認済み（2026-12-11）**：DNS は Amazon Route 53．メールの受信（Amazon SES）を今後も使う．GitHub Pages のために加えるレコードは，既存のレコードと競合しない（§13.4 の手順 3） |
| U17 | リポジトリ内の文書（`README.md`，`CLAUDE.md`，設計文書）のライセンス | **確認済み（2026-12-10）**：「その他の文献の本文」として CC BY 4.0（文中のコードは MIT）とする（§15.1） |
| U18 | GitHub での表示のために，ルートにライセンスのファイルを置くか | **決定（2026-12-10）**：ルートに `LICENSE`（CC BY 4.0）と `LICENSE-CODE`（MIT）を `LICENSES/` の複製として置く．MIT の著作権表示は埋めない（§15.3，T16，T18） |
| U19 | 方針ページ（`/policies/license/`）の文言 | **確認済み（2026-12-10）** |
| U20 | 一覧ページやホームにも「ライセンス」欄と「著作権」欄を出すか | **決定（2026-12-10）**：一覧ページ，ホーム，404 では出さない（`appendix-style: none`．§10.1） |
| U21 | 日本語の文書での引用・参考文献の表記 | **決定（2026-12-10）**：文書の言語と表記規約を区別し，日本語の文書でも Chicago 方式の英語の表記規約で整形する．ロケールだけを改変した CSL で実現した（§9.4.6） |
| U22 | 日本語の文献を読みの順（五十音順）に並べる必要があるか | **決定（2026-12-10）**：citeproc の標準の並べ替えを受け入れる．既知の制約として記録した（§9.4.7，T21） |
| U23 | 同じ姓の日本人著者を区別するときに，本文中の引用で名の後に付くピリオド（「(試験太郎. 2020)」）をどう扱うか（§9.4.5 の問題 1） | **決定（2026-12-10）**：当面は受け入れる．将来の改善を視野に入れる（F10） |
| U24 | 定理の本文の書体 | **決定（2026-12-10）**：plain 様式の定理の本文は，和文を正体，欧文を斜体とする．明示的な強調は，和文も含め周囲と区別する（§9.5.4）．HTML 版の強調の和文は U26 |
| U25 | 等幅の文脈（ソースコードなど）の和文の書体 | **決定（2026-12-10）**：Noto Sans CJK JP．原則として和文 1 字の字送りを欧文 2 字分にする（§9.5.2，T25） |
| U26 | HTML 版の定理の本文の強調の和文を周囲と区別するために，Lua フィルタを採用するか（§9.5.4，§14） | **決定（2026-12-10）**：採用する．`_templates/html/theorem-cjk.lua`（§14 の 13，T27） |
| U27 | PDF の和文の約物（「……」「——」）の字形（§3.3 の 35） | **決定（2026-12-10）**：Lua フィルタ `ja-punct.lua` で，和文に接するものを和文の書体で組む（§9.5.3，§14 の 14，T29） |
| U28 | PDF のコードの長い行（§3.3 の 36） | **決定（2026-12-10）**：fvextra で折り返す（§9.5.3） |
| U29 | 図表の見出しの区切り（「図 1: 見出し」の半角コロン．§3.3 の 37） | **決定（2026-12-10）**：空白で区切る．PDF は全角の空白，HTML は半角の空白（§9.5.3） |
| U30 | PDF の表題部に版番号と日付を表示するか（P2） | **決定（2026-12-10）**：表示する．Quarto の部品 `title.tex` を複製して `\date` を変える（§11.8） |
| U31 | 日本語名の共著者の表記（§3.3 の 39） | **決定（2026-12-10）**：`literal` に「姓 名」の順の表記も書く（§8.1）．共著が増えて BibTeX での代償が問題になったら，部品で姓名の順を変える方法を検討する |
| U32 | 定理などの番号の付け方（HTML は通し番号，PDF は節ごと．§3.3 の 38） | **決定（2026-12-10）**：PDF も通し番号にして HTML と揃える（§9.2） |
| U33 | 独自の定理型（「原則」など）の方式（P4） | **決定（2026-12-10）**：使わない標準の定理型の名前を，文書ごとに `language` で変える（§9.2） |
| U34 | サイト内検索の制約（空白区切りの複数語で検索できない．§3.3 の 40）を受け入れるか | **決定（2026-12-10）**：受け入れる．検索欄の入力例を「調べたい語句を 1 つ入力」とする（§10.2） |
| U35 | 版の公開履歴のフィード（フィードの日付が初版の公開日になる．§3.3 の 41） | **決定（2026-12-10）**：一覧だけを置き，フィードは置かない（§10.1） |
| U36 | 日付の表示形式（§3.3 の 43） | **決定（2026-12-10）**：ISO 形式（`date-format: iso`．§8.1） |
| U37 | 傍注を使うか（P12） | **決定（2026-12-10）**：使わない（§9.1）．同日，HTML の画面の幅ごとの表示と PDF での傍注を試験し（§3.3 の 54，55），選択肢を比べたうえで再確認した |
| U38 | サイト名と説明（`website.title`，`website.description`） | **決定（2026-12-10）**：サイト名は「Cryolite’s Miscellany」，説明は「学術文献に近い体裁の論考と，寝転んで読めるエッセイとが同居する，Cryolite の雑録．」とする（§8.5）．サイト名のアポストロフィは，HTML とフィードで表記を揃えるため，`_quarto.yml` に U+2019（’）で書く（§3.3 の 52） |
| U39 | 版の公開履歴のページの置き場所と表示（§10.1） | **決定（2026-12-10）**：`/versions/` に置き，表で「公開日」「題名」「版」を示す．ナビゲーションバーには加えず，論考一覧のページからリンクする |
| U40 | エッセイ，研究ノート，プロジェクトの著者の与え方（§3.3 の 49） | **決定（2026-12-10）**：種別の `_metadata.yml` ではなく，論考と同じく各原稿の front matter に書く（§8.4．原稿テンプレートに加えた） |
| U41 | ホーム，著者について，404 の本文と，研究ノートの告知の文言 | **決定（2026-12-10）**：著者が書く．依頼があれば AI が文案を提案する．404 の本文と研究ノートの告知の文言は，AI の文案から著者が選んだ（2026-12-10．§8.4，§10.4）．「著者について」の本文は後回しにし，空のページのまま公開してよい（2026-12-11 決定）．ホームの本文は任意である |
| U42 | SNS 用の既定画像（`website.image`）とファビコン | **決定（2026-12-10）**：当面は置かない（§10.3） |
| U43 | 学術文献の体裁を取る文献の種別の名前と URL | **決定（2026-12-11）**：日本語の種別名を「著作」から「論考」に，ディレクトリと URL を `works` から `articles` に変える（§5.2）．原稿テンプレートのディレクトリも `work` から `article` に変える |
| U44 | 要旨の見出しの語 | **決定（2026-12-11）**：日本語の文書の要旨（`abstract`）の見出しを，既定の「概要」から「要旨」に変える．原稿テンプレートと §8 の front matter の表も「要旨」と呼んでいる．HTML 版は `_language.yml`，PDF 版はプリアンブルで指定する（§9.2，§9.5.3） |
| U45 | 文書中の日付の書き方 | **決定（2026-12-12）**：`YYYY-MM-DD` か「YYYY 年 M 月 D 日」（数字の前後に半角の空白を入れ，0 を補わない）のどちらかで書き，文脈に応じて選ぶ．その他の形は使わない．front matter は `YYYY-MM-DD` で書く．このリポジトリで管理するすべての文書に適用する（§8.1）．公開済みの版スナップショット，組版テストの例文，§3.3 の 43 の例は変えない |

### 18.2 PoC で検証する事項

| # | 事項 |
| --- | --- |
| P1 | ~~PDF の日本語組版の品質~~ 確かめた（2026-12-10）．20 頁の試験文書で，行の溢れと不足はなく，頁をまたぐ表（見出し行を繰り返す），長い文を含む表，図，40 の脚注（長い URL を含む）は意図どおりに組まれた．図の頁で 3pt 以下の縦の溢れが 2 か所あった．問題：和文の約物（§3.3 の 35．U27），コードの長い行（§3.3 の 36．U28），図表の見出しの区切り（§3.3 の 37．U29） |
| P2 | ~~PDF の表題部への版番号と改訂日の表示，日本語名の共著者の姓名の順序~~ 確かめた（2026-12-10）．PDF の表題部には `date` だけが出る．Quarto の部品 `title.tex` を複製して `\date` を変えれば，版番号，初版公開日，この版の公開日を表示できることを試作で確かめた（U30）．日本語名の共著者は「名 姓」の順になる（§3.3 の 39．U31） |
| P3 | ~~HTML の表題部の template partial~~ 実装済み（§11.8） |
| P4 | ~~独自の定理型の実現方法~~ 比べた（2026-12-10）．(a) 標準の型（例：`cnj`）の名前を文書ごとに `language` で変える方式は，定理と同じ見出しと参照（「原則 1」）になり，plain 様式の本文の字形も効く．(b) コールアウトは，参照の語が英語（「Important 1」）になる（§3.3 の 44）．(c) float 型は図と同じく中央揃えの浮動体になり，PDF では位置が動きうる．(a) を推奨する（U33） |
| P5 | ~~日本語でのサイト内検索の実用性~~ 確かめた（2026-12-10）．Quarto の検索処理を，生成された `fuse.min.js` と同じ設定で再現して調べた．連続した語句は見つかるが，空白で区切った複数の語は見つからない（§3.3 の 40．U34） |
| P6 | ~~版の公開履歴の一覧とフィード~~ 確かめた（2026-12-10）．`articles/*/v*/index.qmd` を対象とする一覧は作れる（版スナップショットは検索と論考一覧から除かれる）．ただし，フィードの項目の日付は初版の公開日になる（§3.3 の 41．U35）．同じ論考の版は同じ題名なので，一覧で版を示すには説明文などに版番号を書く必要がある |
| P7 | ~~`_language.yml` の効く範囲~~ 確かめた（2026-12-10）．U6 の試験（§9.2）で，HTML の 69 語と PDF の 23 語が `_language.yml` で変わることを確かめた．変えられないもの：アルゴリズムの定理型の語，PDF の要旨の見出し（jlreq の語），コールアウトの相互参照の語（§3.3 の 44），日付の表示形式（§3.3 の 43．U36） |
| P8 | ~~独自の `robots.txt` を置いたときの Quarto の挙動~~ 確かめた（2026-12-10．§3.3 の 42）．内容は U8 で決める |
| P9 | ~~LuaLaTeX と jlreq による PDF との比較~~ LuaLaTeX を採用したので不要（T5） |
| P10 | ~~一覧の並び順~~ 確かめた（2026-12-10）．`sort: "date-modified desc"` で並べられ，一覧の欄に `date-modified` を出せる【実験】 |
| P11 | ~~Google Scholar での扱い~~ メタタグを確かめた（2026-12-10）．最新版と最新の版スナップショットは同じ `citation_*` メタタグを持つ．`citation_publication_date` は `citation.issued`（この版の公開日），`citation_online_date` は `date`（初版の公開日）になる．`citation_fulltext_html_url` と `citation_pdf_url` は，この版の固定 URL を指す．canonical の指定は出力されない．Google Scholar での実際の扱いは，公開後でなければ確かめられない |
| P12 | ~~傍注が日本語の本文で読みやすいか~~ 試験用のページを作った（`reference-location: margin`．2026-12-10）．HTML では脚注が右の余白に置かれる．傍注は使わないことにした（U37）．U37 の再確認のために，HTML の画面の幅ごとの表示と PDF での傍注も試験した（§3.3 の 54，55） |
| P13 | ~~push 後に GitHub がリポジトリのライセンスをどう表示するか~~ 確かめた（2026-12-10）．`LICENSES/` だけでは表示されない（§3.3 の 32）．ルートに `LICENSE` と `LICENSE-CODE` を置いた後は，リポジトリのページに「CC-BY-4.0, MIT licenses found」と表示され，API はリポジトリのライセンスを CC-BY-4.0 と返した．MIT の著作権表示を埋めていなくても MIT と判定された（§15.3，T16，U18） |
| P14 | ~~まだ確かめていない種類の書誌データの表記~~ 確かめた（2026-12-10）．書き方を §9.4.4 に加えた．HTML 版と PDF 版の参考文献表は一致した（和欧間の空きを除く） |
| P15 | ~~PDF 版の参考文献表の位置と，2 行目以降の字下げ~~ 解消した（§9.5.7） |
| P16 | ~~HTML 版で日本語の書名が擬似斜体で表示されることの抑制~~ 和文の斜体を疑似斜体とする決定（§9.5）と整合するので，抑制しない |
| P17 | ~~HTML 版の入れ子の強調の表示~~ **決定（2026-12-10）**：PDF 版に揃え，入れ子の深さに応じて正体と斜体を交互に切り替える．太字とは独立に扱う（§9.5.4） |
| P18 | ~~MathJax での `\mathscr` の表示~~ 確かめた（2026-12-10）．MathJax の文書では，`\mathscr` は base パッケージにあり，追加の拡張なしで使える【文書：https://docs.mathjax.org/en/latest/input/tex/macros/index.html，2026-12-10 確認】．試験用のページで，HTML 版では `\mathcal` と字形が区別されることを著者がブラウザで確かめた．PDF 版では同じ字形になる（§9.5.5） |
| P19 | SHA-256 形式のリポジトリでの GitHub Actions（`actions/checkout` など），Pages のデプロイ，ruleset によるタグの保護，その他の道具の動作（§12.6）．GitHub Actions のビルドと検査（2026-12-10），ruleset によるタグの保護（2026-12-11），Pages のデプロイ（2026-12-11）は確かめた（§12.6，§13.4）．その他の道具は，導入するときに確かめる |

### 18.3 将来の検討事項

| # | 事項 |
| --- | --- |
| F1 | 不変条件 I2（版タグとの一致）の検査の追加．CI での版の検査（`scripts/check-versions.ts` の組み込み）は実装済み（§13.2） |
| F2 | PR の時点で PDF の組版テスト（`scripts/test-typesetting.sh`）を実行する CI のジョブ（§12.5） |
| F3 | リンク切れの検査 |
| F4 | 計算を伴う文書の実行環境の管理 |
| F5 | Quarto 1.12 以降への更新 |
| F6 | 公式の REUSE ツール（`reuse lint`）による検査．ローカルへの導入と CI への組み込みには著者の承認が必要 |
| F7 | `_freeze/` を導入するときのライセンスの宣言（計算結果をどう扱うか．F4 と合わせて決める） |
| F8 | 引用の回帰試験：架空の書誌データによる試験用原稿（§9.4.5）を `_tests/` などに保存し，Quarto や CSL の更新時に表記の差分を確かめる |
| F9 | 日本語の文献の並び順の再検討：日本語の文献が増えるなどして具体的な不便が生じた場合に，著者名の読みを独立したメタデータとして管理する方式を含めて検討する（§9.4.7） |
| F10 | 同じ姓の日本人著者を区別するときのピリオド（U23）の改善．候補は，(a) Pandoc の citeproc への報告と，修正を含む Quarto への更新（F5），(b) 改変版の CSL でスタイル全体の `initialize-with` を外す（英語の同姓の著者が頭文字ではなく名で区別されるようになる．ロケールの範囲を超える改変なので，§9.4.6 の方針の見直しが要る），(c) 出力の後処理（推奨しない）．検討の結果は §9.4.5 |

---

## 19. 実装計画

| 段階 | 内容 | 担当 |
| --- | --- | --- |
| 0 | 本設計の承認（**実施済み**．2026-12-10）．段階 0 で決める事項（U1〜U6，U12，U17〜U19，U21〜U26）は決定済み．ほかの未確定事項は後の段階で決める | 著者 |
| 0.5 | ライセンス表示の実装（**実施済み**．§15） | AI（著者の指示による） |
| 0.6 | 版の表示と検査の実装（**実施済み**．§11.7，§11.8） | AI（著者の指示による） |
| 0.7 | 引用スタイルと書誌データの管理の実装（**実施済み**．§9.4） | AI（著者の指示による） |
| 0.8 | 日本語の文書の引用表記のための CSL の改変（**実施済み**．§9.4.6） | AI（著者の指示による） |
| 0.9 | PDF の書体と組版の実装（LuaLaTeX．**実施済み**．§9.5，§12.5） | AI（著者の指示による） |
| 0.10 | 強調，定理の本文，等幅の和文の実装（PDF 版と HTML 版．**実施済み**．§9.5.2，§9.5.4） | AI（著者の指示による） |
| 1 | PoC（**実施済み**．2026-12-10．結果は §18.2，判断が必要な事項は U27〜U37）：使い捨ての試験サイトで，未解決の事項（P1，P2，P4〜P8，P10〜P12，P14，P18）を検証する（P3 は実装済み，P9 は不要．PDF エンジンは LuaLaTeX に決定済み．T5） | AI（著者の指示による） |
| 2 | 骨格の実装：`_quarto.yml`，種別ディレクトリ，一覧，about，policies，404，テーマ，`_language.yml`，template partial，CI（ビルドと検査のみ．デプロイは無効にしておく．SHA-256 形式での動作を確かめる．P19）（**実施済み**．2026-12-10〜11．一覧，ナビゲーション，論考の共通設定，書体，版の公開履歴，研究ノートの告知，404 ページ，CI を実装した．CI を push し，SHA-256 形式のリポジトリでのビルドと検査を確かめた（P19 の一部）．「著者について」の本文は後回しにし，空のページのまま進める（U41）） | AI（著者の指示による） |
| 3 | 公開の準備：GitHub と DNS の設定（§13.4），デプロイの有効化（**実施済み**．2026-12-10〜11．§13.4 の手順 1〜6 は著者が行い，デプロイは著者の指示で AI が有効にした（2026-12-11）．最初のデプロイで，サイトが https://cryolite.net/ で公開されたことを確かめた（§13.4，P19）） | 著者 |
| 4 | 最初のコンテンツの公開（**実施済み**．2026-12-11．論考「議論の知的効用原則」を GitHub Gist から移し（§11.11，§15.9），第 0.5 版として公開した．版スナップショットは補助スクリプトで作り（§11.6），版タグ `articles/intellectual-utility-principle/v0.5` を付けた） | 著者 |
| 5 | 検査の自動化（F1 から F3） | AI（著者の指示による） |

---

## 20. 参考資料（確認日 2026-12-10）

Quarto

- Publishing to GitHub Pages：https://quarto.org/docs/publishing/github-pages.html
- Publishing with CI：https://quarto.org/docs/publishing/ci.html
- quarto-actions：https://github.com/quarto-dev/quarto-actions
- Project Basics（render targets）：https://quarto.org/docs/projects/quarto-projects.html
- Code Execution（freeze）：https://quarto.org/docs/projects/code-execution.html
- Project Profiles：https://quarto.org/docs/projects/profiles.html
- Website Listings：https://quarto.org/docs/websites/website-listings.html
- Creating a Blog：https://quarto.org/docs/websites/website-blog.html
- Website Search：https://quarto.org/docs/websites/website-search.html
- Website Tools：https://quarto.org/docs/websites/website-tools.html
- Website Navigation：https://quarto.org/docs/websites/website-navigation.html
- Website Drafts：https://quarto.org/docs/websites/website-drafts.html
- Document Language：https://quarto.org/docs/authoring/language.html
- HTML Multi-format：https://quarto.org/docs/output-formats/html-multi-format.html
- Cross References：https://quarto.org/docs/authoring/cross-references.html
- Custom Cross Reference Types：https://quarto.org/docs/authoring/cross-references-custom.html
- Cross Reference Options：https://quarto.org/docs/authoring/cross-reference-options.html
- Citations：https://quarto.org/docs/authoring/citations.html
- Creating Citeable Articles：https://quarto.org/docs/authoring/create-citeable-articles.html
- Front Matter：https://quarto.org/docs/authoring/front-matter.html
- Appendices：https://quarto.org/docs/authoring/appendices.html
- Dates：https://quarto.org/docs/reference/dates.html
- Typst Basics：https://quarto.org/docs/output-formats/typst.html
- Typst Options：https://quarto.org/docs/reference/formats/typst.html
- PDF Engines：https://quarto.org/docs/output-formats/pdf-engine.html

フォント（取得元．§9.5.2）

- Noto CJK（Serif2.003，Sans2.004）：https://github.com/notofonts/noto-cjk
- Libertinus 7.051：https://github.com/alerque/libertinus/releases/tag/v7.051
- TeX Gyre Heros 2.004：https://www.gust.org.pl/projects/e-foundry/tex-gyre/heros
- DejaVu 2.37：https://github.com/dejavu-fonts/dejavu-fonts/releases/tag/version_2_37
- PDF Engines：https://quarto.org/docs/output-formats/pdf-engine.html
- Quarto CLI Releases：https://github.com/quarto-dev/quarto-cli/releases

GitHub

- About GitHub Pages：https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages
- GitHub Pages limits：https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- Configuring a publishing source：https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- Using custom workflows with GitHub Pages：https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- About custom domains：https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages
- Managing a custom domain：https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site
- Verifying your custom domain：https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages
- Securing your site with HTTPS：https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https
- Creating a custom 404 page：https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site
- actions/deploy-pages：https://github.com/actions/deploy-pages
- actions/upload-pages-artifact：https://github.com/actions/upload-pages-artifact
- actions/runner-images：https://github.com/actions/runner-images
- Licensing a repository：https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository

ライセンス

- REUSE Specification 3.3：https://reuse.software/spec-3.3/
- REUSE FAQ：https://reuse.software/faq/
- SPDX License List data（MIT）：https://github.com/spdx/license-list-data/blob/main/text/MIT.txt
- CC BY 4.0（要約）：https://creativecommons.org/licenses/by/4.0/deed.ja
- CC BY 4.0（法的条文のテキスト版）：https://creativecommons.org/licenses/by/4.0/legalcode.txt
- Recommended practices for attribution：https://wiki.creativecommons.org/wiki/Recommended_practices_for_attribution
- CSL styles repository（Licensing）：https://github.com/citation-style-language/styles
- chicago-author-date.csl（取得したコミット）：https://github.com/citation-style-language/styles/blob/1aaf551f864d50e875a617b4faf2bf5da30f3f15/chicago-author-date.csl
- CC BY-SA 3.0（法的条文のテキスト版）：https://creativecommons.org/licenses/by-sa/3.0/legalcode.txt
- CSL locales repository（Licensing）：https://github.com/citation-style-language/locales
- locales-en-US.xml（取得したコミット）：https://github.com/citation-style-language/locales/blob/938c09c164a60b3cfeabe61089f1bf4c3ea6a4ed/locales-en-US.xml
- Pandoc User's Guide 3.10（Citation rendering，`lang`）：https://raw.githubusercontent.com/jgm/pandoc/3.10/MANUAL.txt

---

## 21. 本書の改訂履歴

| 日付 | 内容 |
| --- | --- |
| 2026-12-10 | 初版草案 |
| 2026-12-10 | 著者の表記を「Cryolite」に決定（U1）．著者名の書式を `name.literal` とし，§3.3，§8，§9.5，T10，P2 を更新 |
| 2026-12-10 | ライセンス方針を決定（U2）．§15「ライセンス」を新設し，旧 §15〜§20 を §16〜§21 に繰り下げた．あわせて §2，§6.2，§7，§8，§9.6，§14，T15〜T18，U17〜U20，P13，F6，F7，§19，§20 を更新した．ライセンス表示を実装した（`LICENSES/`，`REUSE.toml`，`_quarto.yml`，`works/_metadata.yml`，`_templates/typst/biblio.typ`，`policies/license/index.qmd`） |
| 2026-12-10 | 版番号の体系と運用規約を決定（U3）．§11 を全面的に改訂し（§11.2，§11.3，§11.7〜§11.11 を新設），版の表示（HTML の表題部，PDF の奥付，版スナップショットの告知）と版の検査（`scripts/check-versions.ts`）を実装した．あわせて §2，§3.3，§6.2，§7，§9.6，§13.2，§13.3，§14，T7，U3，U6，P2，P3，F1，§19 を更新した．閲覧者向けの版管理規約（`policies/versioning/index.qmd`）を作成した |
| 2026-12-10 | 引用スタイルと書誌データの管理方針を決定（U4）．§9.3，§9.4 を改訂し（§9.4.1〜§9.4.5 を新設），CSL の正本と複製，CC BY-SA 3.0 のライセンス文，`REUSE.toml` の宣言，`csl` と `link-citations` の既定値，Typst の citeproc と参考文献の見出し，検査 V9 と V10，原稿テンプレート（`_templates/manuscripts/`）を実装した．あわせて §2，§3.3，§7，§7.1，§8.2，§8.3，§8.5，§11.4，§11.7，§12.2，§14，§15.4，§15.8，T19，U4，U21，U22，P14，P15，F8，§19 を更新した |
| 2026-12-10 | 日本語の文書の引用表記を決定（U21）．文書の言語と引用・参考文献の表記規約を区別し，ロケールだけを改変した CSL を導入した．§9.4 を改訂し（§9.4.6 を新設），上流のファイルの配置を `assets/csl/upstream/` に改め，en-US ロケール，改変版，生成スクリプト `scripts/build-csl.ts`，検査 V11 を追加した．あわせて §3.3，§7，§7.1，§8.2，§11.7，§12.2，§14，§15.4，§15.8，T20，U5，U21，U23，P16，§19，§20 を更新した |
| 2026-12-10 | 参考文献の並び順を決定（U22）．§9.4.7 を新設し，citeproc の標準の並べ替えを受け入れることと，並び順が文書の `lang` で変わることを既知の制約として記録した．HTML 版と PDF 版の並び順の一致と，引用のリンクを検証した．§9.4.5 の並び順に関する記述を訂正した．あわせて §3.3，T21，U22，F9 を更新した |
| 2026-12-10 | PDF の書体と組版を決定（U5，T5）．PDF の生成方式を Typst から LuaLaTeX に変え，§9.5 を全面的に改訂し，§12.5「環境構築手順」を新設した．共通の PDF 設定（`works/_metadata.yml`），プリアンブル（`_templates/latex/preamble.tex`），奥付（`_templates/latex/after-body.tex`），フォントの取得（`scripts/setup-fonts.sh`），組版テスト（`scripts/test-typesetting.sh`，`_tests/typesetting/`）を実装し，Typst の部品（`_templates/typst/biblio.typ`）を削除した．あわせて §2，§3.1，§3.3，§4，§7，§8.3，§9.2，§9.4，§11.4，§11.6，§11.8，§12.2，§14，§15.4，§15.5，§15.8，T5，T10，T13，T22〜T24，U5，U24，U25，P1，P2，P7，P9，P15〜P18，F2，§19，§20 を更新した |
| 2026-12-10 | 定理の本文の書体（U24），等幅の文脈の和文（U25），HTML 版の強調の表示（P17）を決定．PDF 版では，強調を和文と欧文のそれぞれについて周囲の字形を反転させるものとし，plain 様式の定理の本文を欧文は斜体，和文は正体とし，等幅の和文の字送りを欧文 2 字分にした．HTML 版の共通スタイル（`assets/styles.scss`）を新設し，`_quarto.yml` に `format.html.theme` を加えた．組版テストに強調，定理の本文，等幅の桁位置の試験と検査を加えた．HTML 版の定理の本文の強調の和文のための Lua フィルタを試作し，採否を U26 とした．あわせて §3.3，§7，§8.5，§9.1，§9.5.2〜§9.5.4，§9.5.6，§14，T22，T25〜T27，U24〜U26，P17，§19 を更新した |
| 2026-12-10 | HTML 版の定理の本文のための Lua フィルタの採用を決定（U26）．`_templates/html/theorem-cjk.lua` を追加し，`_quarto.yml` の `filters` で Quarto の処理の後に実行するようにした．`assets/styles.scss` に和文（`.cjk`）の字形の規則を加え，組版テストに HTML 版の検査を加えた．あわせて §3.3，§7，§8.5，§9.1，§9.5.4，§9.5.6，§14，T27，U26，§19 を更新した |
| 2026-12-10 | Git のリポジトリの形式を SHA-256 に決定（T28）．§12.6 を新設し，SHA-1 形式から SHA-256 形式への移行の経緯と運用の規則を記録した．あわせて §3.3，§11.5，§12.2，§13.4，P19，§19 を更新した |
| 2026-12-10 | リポジトリ内の文書のライセンス（U17）と方針ページの文言（U19）の確認を記録し，GitHub でのライセンスの表示を決定（U18）．ルートに `LICENSE`（CC BY 4.0）と `LICENSE-CODE`（MIT）を `LICENSES/` の複製として置いた．あわせて §3.3，§7，§15.1，§15.3，T16，U17〜U19，P13 を更新した |
| 2026-12-10 | GitHub でのライセンスの表示を確かめた結果を記録した（P13）．あわせて §3.3，§15.3，T16 を更新した |
| 2026-12-10 | §19 の段階 1 の記述を直した（PDF エンジンは決定済みであり，P3 と P9 は検証の対象でないため） |
| 2026-12-10 | 和文の疑似斜体の傾きを決定（`FakeSlant=0.25`．約 14°．暫定値 0.2 から変更）．§9.5.1 と §9.5.2 を更新した |
| 2026-12-10 | 著者の所属と ORCID を記載しないことを決定（U1）．§8.1，§8.2 を更新した |
| 2026-12-10 | 下書きの保管場所を決定（U12．公開リポジトリの作業ブランチに push する）．§11.10，T14 を更新した |
| 2026-12-10 | 同じ姓の日本人著者を区別するときのピリオドの扱いを決定（U23．当面は受け入れる）．改善の方法の検討結果を記録し，F10 を加えた．あわせて §3.3，§9.4.5 を更新した |
| 2026-12-10 | UI の語を決定（U6）．著者，公開日（著作では初版公開日とこの版の公開日），演習，注，注記，既定，検索とし，節の参照の語を原稿に書く方式にした．`_language.yml`，`_quarto.yml` の `crossref`，`works/_metadata.yml` の `language`，原稿テンプレート，組版テストの文献に反映した．あわせて §3.3，§8.5，§9.2，§9.3，§11.8，U6 を更新した |
| 2026-12-10 | P14 と P18 を段階 1 の PoC の対象に加えた（§19） |
| 2026-12-10 | 式の参照の形を決定（「式 (1)」．U6）．`crossref.eq-prefix` を空にし，原稿で語と括弧を書く方式にした．§8.5，§9.2，§9.3，U6 を更新した |
| 2026-12-10 | 著者が本設計を承認した．状態を「承認済み」とし，§19 の段階 0 を実施済みとした |
| 2026-12-10 | 段階 1 の PoC を実施した．P1，P2，P4〜P8，P10〜P12，P14，P18 の結果を記録し，判断が必要な事項を U27〜U37 として加えた．あわせて §3.3，§9.4.4，§19 を更新した |
| 2026-12-10 | PDF の和文の約物の扱いを決定（U27）．Lua フィルタ `_templates/latex/ja-punct.lua` を追加し，組版テストに検査を加えた．あわせて §9.5.3，§9.5.6，§14，T29，U27 を更新した |
| 2026-12-10 | PDF のコードの長い行の扱いを決定（U28）．プリアンブルで fvextra の折り返しを有効にし，組版テストに版面の右端の検査を加えた．あわせて §3.3，§9.5.3，§9.5.6，U28 を更新した |
| 2026-12-10 | 図表の見出しの区切りを決定（U29．空白で区切る）．`_quarto.yml` の `crossref.title-delim` とプリアンブルに反映し，組版テストの文献に見出しのある表を加えた．あわせて §8.5，§9.5.3，U29 を更新した |
| 2026-12-10 | PDF の表題部に版番号と日付を表示することを決定（U30）．Quarto の部品を複製した `_templates/latex/title.tex` を追加し，組版テストに検査を加えた．あわせて §7，§9.5.3，§9.5.6，§11.8，§14，§15，U30 を更新した |
| 2026-12-10 | 日本語名の共著者の表記を決定（U31．`literal` も書く）．§8.1，§8.2，U31 と原稿テンプレートを更新した |
| 2026-12-10 | 定理などの番号を HTML 版と PDF 版で揃えることを決定（U32．通し番号）．プリアンブルに反映し，組版テストに検査を加えた．あわせて §9.2，§9.5.6，U32 を更新した |
| 2026-12-10 | 独自の定理型の方式を決定（U33）．§9.2，U33 と原稿テンプレートを更新した |
| 2026-12-10 | サイト内検索の制約を受け入れることを決定（U34）．§10.2，U34 を更新した |
| 2026-12-10 | 版の公開履歴の扱いを決定（U35．一覧だけを置き，フィードは置かない）．§10.1，U35 を更新した |
| 2026-12-10 | 日付の表示形式を決定（U36．ISO 形式）．`_quarto.yml` に反映した．あわせて §8.1，§8.5，U36 を更新した |
| 2026-12-10 | 傍注を使わないことを決定（U37）．§9.1，U37，P12 を更新した |
| 2026-12-10 | 検索欄の入力例の文言を決定（U34．「調べたい語句を 1 つ入力」）．`_language.yml` に反映した．あわせて §9.2，§10.2，U34 を更新した |
| 2026-12-10 | 段階 2（骨格の実装）を始めた．種別ごとの一覧ページ，ホームの新着の一覧，方針の一覧，著者についてのページ，ナビゲーションバー，SNS 用のメタデータ，原稿へのリンク，著作の `google-scholar` と `number-sections` を実装した．§10.1 の著作一覧のパターンの記述の誤りを訂正した（`*/index.qmd` は版スナップショットにも一致する．`./*/index.qmd` とした）．判断が必要な事項を U38〜U42 として加えた．あわせて §3.3，§7，§8.3〜§8.5，§10.1，U5，U8，U10，U13，U20，§19 を更新した |
| 2026-12-10 | CI のワークフロー（`.github/workflows/publish.yml`．版の検査，HTML のビルド，警告の検査．デプロイは段階 3 まで無効）を実装した．あわせて §3.3，§7，§11.7，§12.6，§13.2，§13.3，§14，F1，§19 を更新した |
| 2026-12-10 | HTML の書体を決定（U5．欧文のサンセリフ体，和文のゴシック体の順）．`assets/styles.scss` に書体の指定と `.cjk` の書体を加え，`ja-punct.lua` を HTML 版に広げて `filters` で `theorem-cjk.lua` より前に置いた．組版テストに HTML 版の約物の検査を加えた．あわせて §7，§9.1，§9.5.3，§9.5.6，§14，T29，U5 を更新した |
| 2026-12-10 | 一覧ページに付録の「ライセンス」欄と「著作権」欄を出さないことを決定（U20）．一覧ページに `appendix-style: none` を加えた．あわせて §10.1，U20 を更新した |
| 2026-12-10 | 版の公開履歴のページを決定（U39．`/versions/` に表で置く）．`versions/index.qmd` を追加し，著作一覧のページからリンクした．あわせて §6.2，§7，§10.1，U39 を更新した |
| 2026-12-10 | エッセイ，研究ノート，プロジェクトの著者を各原稿に書くことを決定（U40）．原稿テンプレートに著者を加えた．あわせて §8.4，U40 を更新した |
| 2026-12-10 | 研究ノートの告知の扱いを決定（U13．状態は表示せず，共通の告知を付ける）．`title-metadata.html` と `notes/_metadata.yml` で告知の仕組みを実装した（文言は著者が決める）．あわせて §7，§8.4，§14，U13 を更新した |
| 2026-12-10 | アクセス解析とコメント欄（U7．設けない），クローラーへの方針（U8．すべて許す），翻訳の構成（U10．保留），本文の書き手（U41．著者が書く），SNS 用の画像とファビコン（U42．当面は置かない）を決定した．あわせて §7，§8.5，§10.3，§10.4，U7，U8，U10，U41，U42，§19 を更新した |
| 2026-12-10 | サイト名と説明を決定（U38．「Cryolite’s Miscellany」）．`_quarto.yml` に反映した．サイト名のアポストロフィを U+2019 で書くことにし，その理由を §3.3 の 52 に記録した．あわせて §8.5，U38，§19 を更新した |
| 2026-12-10 | GitHub Pages の公開元を GitHub Actions に切り替えたこと（§13.4 の手順 1．著者が実施）と，切り替えの前後の Pages の状態を記録した．最初の CI の実行の結果（SHA-256 形式のリポジトリでのビルドと検査．P19 の一部）を記録した．あわせて §3.3，§12.6，§13.4，P19，§19 を更新した |
| 2026-12-10 | 公開元の切り替えの後の最初の push で，Jekyll の組み立てが動かず，切り替えの前の最後の組み立てが公開されたまま残ったことを記録した．あわせて §3.3，§13.4 を更新した |
| 2026-12-10 | 著者が Jekyll 版を取り下げたこと（§13.4）と，HTML 版で `\mathscr` と `\mathcal` の字形が区別されることの確認（P18）を記録した．あわせて §9.5.5 を更新した |
| 2026-12-10 | 傍注を使わない決定を再確認した（U37）．HTML の画面の幅ごとの傍注の表示と，PDF での傍注を試験した結果を記録し，§9.1 の決定の理由の記述（「PDF では脚注のままになり」）を正した．あわせて §3.3，§9.1，U37，P12 を更新した |
| 2026-12-10 | 404 ページを作った（`404.qmd`．本文は著者が選んだ文案．U41）．Quarto が 404 ページのリンクを絶対パスで出力することを確かめた．あわせて §3.3，§7，§10.4，U41，§19 を更新した |
| 2026-12-10 | 研究ノートの告知の文言を決定した（U13，U41．日本語と英語）．`_language.yml` に反映した．あわせて §7，§8.4，U41，§19 を更新した |
| 2026-12-11 | 学術文献の体裁を取る文献の種別の名前と URL を変えた（U43）．種別名を「著作」から「論考」に，ディレクトリと URL を `works/` から `articles/` に，原稿テンプレートのディレクトリを `work/` から `article/` に変え，設定，スクリプト，テンプレート，試験用の文献，ページ（ホーム，版の公開履歴，404，版管理規約とライセンス方針の URL の例），CLAUDE.md，README を合わせた．本書は改訂履歴を除くすべての節で語と URL を改めた（一般の意味の「著作」は残した）．§5.2 に命名の理由を加え，§5.3 の記述を整えた |
| 2026-12-11 | 「著者について」の本文を後回しにし，空のページのまま公開してよいことを決定した（U41）．これにより段階 2 を実施済みとした（§19） |
| 2026-12-11 | `cryolite.net` の DNS の現状の確認の結果を記録し（U16），`www` の扱いを決定した（U15．apex に転送する）．あわせて §6.6，§13.4 を更新した |
| 2026-12-11 | 版タグの名前と保護を決定した（U14．`articles/<slug>/vX.Y`，tag ruleset で更新と削除を禁止する）．あわせて §4，§11.5，§11.6，§13.4 を更新した |
| 2026-12-11 | §13.4 の手順 2〜5 の結果を記録した（著者が実施．ドメインの検証，DNS のレコードの追加，独自ドメイン，Enforce HTTPS．手順 5 は初めから設定済みだった）．実施の順序を GitHub の文書に合わせて注記し，Route 53 のホストゾーンの構成，DNS と証明書と転送の確認結果を記録した．あわせて §3.3，§13.4，§19 を更新した |
| 2026-12-11 | 版タグの ruleset を作成し（§13.4 の手順 6．著者），試験用のタグで，作成は通り，更新と削除は管理者でも拒否され，ruleset を止めれば削除できることを確かめた（SHA-256 形式のリポジトリでの動作を含む．P19 の一部）．あわせて §11.5，§12.6，§13.4，P19，§19 を更新した |
| 2026-12-11 | デプロイを有効にした（著者の指示による）．ワークフローの `deploy` ジョブを，成果物を作るときと同じ条件（main への push と，main での手動の実行）で実行するようにした．これにより段階 3 を実施済みとした．あわせて §7，§13.2，§19 を更新した |
| 2026-12-11 | 最初のデプロイの結果を記録した（Pages のデプロイの成功，`http://cryolite.net/` から HTTPS への転送，配信された内容とローカルのビルドとの比較）．P19 のうち Pages のデプロイを確かめた（その他の道具は導入するときに確かめる）．あわせて §3.3，§12.6，§13.4，P19，§19 を更新した |
| 2026-12-11 | 版スナップショットを作る補助スクリプト（`scripts/make-snapshot.ts`）を実装した（§14 の 5．著者の指示による）．版の検査スクリプトの関数を共有するため，その関数を公開した（検査の動作は変えていない）．PDF の出力先と，サイト全体のビルドで PDF が消えること，中間ファイルが論考ディレクトリに残る場合があることを記録した．あわせて §7，§11.6，§11.7，§14，§19 を更新した |
| 2026-12-11 | 日本語の文書の要旨の見出しを「概要」から「要旨」に変えることを決定し（U44），HTML 版（`_language.yml`）と PDF 版（プリアンブル）に実装した．あわせて §3.3，§9.2，§9.5.3，§18.1 を更新した |
| 2026-12-11 | Unicode の上付き・下付きの文字で PDF の生成が止まることと，ギリシャ文字の扱いを記録した．文字の範囲は変えず，数式は TeX の記法で書くことにした（著者の判断）．あわせて §3.3，§9.5.2，CLAUDE.md を更新した |
| 2026-12-11 | 最初の論考「議論の知的効用原則」を第 0.5 版として公開したことを記録した（段階 4．GitHub Gist からの移行）．冒頭の実装の状況の記述を改めた．あわせて §19 を更新した |
| 2026-12-12 | 文書中の日付の書き方を決定した（U45．著者の決定）．`YYYY-MM-DD` か「YYYY 年 M 月 D 日」のどちらかで書き，文脈に応じて選ぶ．このリポジトリで管理するすべての文書に適用する．あわせて §8.1，CLAUDE.md を更新した |
