# cryolite.net

Cryolite による学術的・知的出版のためのリポジトリです．https://cryolite.net/ で公開する Web サイトの原稿とビルド設定を管理します．

> **現状：公開中**
> サイトを https://cryolite.net/ で公開しています．論考 2 件（「議論の知的効用原則」第 0.5 版，「理論の多様性はいつ進歩に寄与するか」第 0.1 版）と，エッセイ「SNS で議論するなら，せめて何か持って帰りたい」を公開しました．研究ノートとプロジェクトはまだありません．ライセンス表示，版の表示と検査，引用，PDF の組版，HTML 版の強調と定理の表示，一覧とナビゲーション，CI（ビルド，検査，デプロイ），版スナップショットを作る補助スクリプトを実装済みです．設計は [_design/architecture.md](_design/architecture.md) にまとめています（2026-12-10 に承認）．

## 目的

個人が継続的に学術的・知的な出版を行うための基盤を整えます．単なる個人ブログではなく，次のことを重視します．

- 学術文献に近い体裁と，一般読者にとっての読みやすさの両立
- 数式，定理，定義，証明，脚注，文献引用，相互参照への対応
- 同じ原稿から HTML 版と PDF 版を生成すること
- 著者，公開日，改訂日，版番号，参考文献，引用方法などの書誌情報の管理
- 最新版を指す恒久的な URL と，特定の版を指す固定 URL
- Git による原稿の管理と，公開済みの版の同一性の維持
- ローカル環境と CI 環境でのビルドの再現性

## 掲載するコンテンツ

| 種別 | URL | 内容 |
| --- | --- | --- |
| 論考 | `/articles/` | 体系的な方法論，科学哲学の論考，研究報告と技術文献．版番号を持ち，HTML 版と PDF 版を公開します |
| エッセイ | `/essays/` | 一般読者向けのエッセイ |
| 研究ノート | `/notes/` | 研究ノートや未完成の着想 |
| プロジェクト | `/projects/` | 研究開発プロジェクトの紹介 |

## 版と引用

- 論考には `MAJOR.MINOR` 形式の版番号を付けます．ソフトウェアの Semantic Versioning とは異なり，文献の知的内容の変化を基準とする独自の体系です．
  - `0.x` は公開草稿，`1.0` は正式な初版です（内容の完成，正しさ，査読済みであることは意味しません）．
  - 中心的なテーゼ，原理・定義，主要な論証，結論などを実質的に変えたときは MAJOR を，知的内容の同一性を保ったままの訂正や補足のときは MINOR を繰り上げます．
- 最新版は `https://cryolite.net/articles/<slug>/` で，特定の版は `https://cryolite.net/articles/<slug>/v<版>/` で参照できます．
- 公開した版は変更しません．誤字の訂正も含めて，新しい版として公開します．全論考の版の一覧は `https://cryolite.net/versions/` に掲載します．
- 特定の箇所（頁，定理番号など）を引用する場合は，版番号と版の固定 URL を示してください．各論考のページには，引用方法と BibTeX を掲載します．
- 詳しくはサイトの[版管理規約](https://cryolite.net/policies/versioning/)（原稿は [policies/versioning/index.qmd](policies/versioning/index.qmd)）を参照してください．

## 技術構成

| 項目 | 内容 |
| --- | --- |
| 出版システム | [Quarto](https://quarto.org/) 1.11.9（版を固定して使用） |
| PDF 生成 | LuaLaTeX（LuaTeX-ja，fontspec，unicode-math）．A4，本文 11pt，1 段組 |
| HTML の書体 | 閲覧環境のフォント（欧文のサンセリフ体，和文のゴシック体の順．Web フォントは使いません） |
| PDF の書体 | 和文：Noto Serif CJK JP，Noto Sans CJK JP．欧文：Libertinus Serif，TeX Gyre Heros．数式：Libertinus Math．等幅：DejaVu Sans Mono（等幅の文脈の和文は Noto Sans CJK JP で，1 字を欧文 2 字分の幅にします） |
| 引用スタイル | Chicago Manual of Style 18th edition (author-date)（[CSL Project](https://citationstyles.org/) の `chicago-author-date.csl`）．日本語の文書でも英語の表記規約で整形するため，ロケールだけを改変した改変版を使います．HTML 版と PDF 版の両方で Pandoc の citeproc を使います |
| 書誌データ | BibTeX 形式（`.bib`） |
| ビルドとデプロイ | GitHub Actions |
| 公開先 | GitHub Pages（独自ドメイン `cryolite.net`） |
| 開発環境 | WSL 2 / Ubuntu / VS Code |

## ローカルでのビルド

Quarto 1.11.9 が必要です．

```sh
quarto preview              # プレビュー
quarto render --to html     # サイト全体のビルド（CI と同じ）
quarto run scripts/check-versions.ts   # 版の検査
```

PDF 版の生成には，TeX Live（Ubuntu 26.04 のパッケージ）と，固定した版のフォントが必要です（詳しくは設計書 §12.5）．

```sh
sudo apt-get install --no-install-recommends \
  texlive-base texlive-luatex texlive-latex-base texlive-latex-recommended \
  texlive-latex-extra texlive-lang-japanese texlive-fonts-extra texlive-pictures \
  lmodern poppler-utils unzip
scripts/setup-fonts.sh                 # フォントを取得し，SHA-256 で検証する
export CRYOLITE_FONT_DIR="$HOME/.cache/cryolite.net/pdf-fonts/v1"
scripts/test-typesetting.sh            # 組版テスト
quarto render articles/<slug>/index.qmd --to pdf
quarto run scripts/make-snapshot.ts <slug>   # 版スナップショットの作成（設計書 §11.6）
```

## リポジトリの構成（予定）

```text
_quarto.yml        サイト共通の設定
articles/          論考（版ごとの固定スナップショットを含む）
essays/            エッセイ
notes/             研究ノート
projects/          プロジェクト
versions/          版の公開履歴（全論考の版の一覧）
about/             著者について
policies/          版，引用，ライセンスなどの方針
assets/            スタイル，引用スタイル（CSL の上流のファイルと改変版），画像
_templates/        Quarto の template partial，PDF のプリアンブル，HTML 版の Lua フィルタ，原稿テンプレート
_tests/            組版テスト用の文献（サイトには出力しません）
scripts/           検査，版スナップショットの作成，CSL の生成，フォントの取得，組版テストのスクリプト
_design/           設計文書（サイトには出力しません）
.github/workflows/ 版の検査，ビルド，デプロイ
LICENSES/          ライセンス文（MIT，CC BY 4.0，CC BY-SA 3.0）
LICENSE            CC BY 4.0 のライセンス文（LICENSES/CC-BY-4.0.txt の複製．GitHub での表示用）
LICENSE-CODE       MIT License のライセンス文（LICENSES/MIT.txt の複製．GitHub での表示用）
REUSE.toml         ファイルごとのライセンスの宣言
```

詳しくは [_design/architecture.md](_design/architecture.md) を参照してください．

## AI エージェントによる作業

このリポジトリで作業する AI エージェントは [CLAUDE.md](CLAUDE.md) の規約に従います．AI が著者の文章を無断で改変したり，文献，書誌情報，研究結果を捏造したりすることは禁止しています．

## ライセンス

特記のない限り，次のライセンスを適用します．

| 対象 | ライセンス |
| --- | --- |
| 出版基盤のオリジナルの実装コード，スクリプト，スタイルシート，および文献中のオリジナルのサンプルコード | [MIT License](LICENSES/MIT.txt) |
| 論考，エッセイ，研究ノート，その他の文献の本文，および自作の図表等 | [CC BY 4.0](LICENSES/CC-BY-4.0.txt) |
| 実験データ，データセット，AI のモデルウェイト | 個別に定めます（上記の包括的な許諾の対象外） |
| 第三者の著作物，および別途ライセンスが指定されているコンテンツ | それぞれの権利者の権利と利用条件に従います |
| 引用スタイルとロケール（`assets/csl/` と各論考の `*.csl`．[Citation Style Language](https://citationstyles.org/) プロジェクトの配布物と，その改変版） | [CC BY-SA 3.0](LICENSES/CC-BY-SA-3.0.txt)（配布元の表示のまま．本リポジトリの MIT と CC BY 4.0 の対象外） |

- 著作権表示における著者名は Cryolite です．
- 許諾の対象は，Cryolite が許諾する権限を有する権利に限ります．
- このリポジトリ内の文書（README.md，CLAUDE.md，設計文書）は文献の本文として扱い，CC BY 4.0 を適用します．
- ルートの `LICENSE`（CC BY 4.0）と `LICENSE-CODE`（MIT License）は，GitHub のリポジトリのページにライセンスを表示するための，`LICENSES/` のライセンス文の複製です．どちらのライセンスが何に適用されるかは，上の表のとおりです．
- PDF 版に埋め込まれたフォントは，それぞれのライセンス（SIL Open Font License 1.1，GUST Font License，Bitstream Vera Fonts のライセンス）に従います．フォントファイルはこのリポジトリに含めていません．
- ファイルごとのライセンスは，[REUSE 仕様](https://reuse.software/)に基づいて [REUSE.toml](REUSE.toml) とファイル内の SPDX 形式の表示で示しています．個別の表示がある場合は，そちらが優先します．
- ライセンス文は [LICENSES/](LICENSES/) に，配布元の原文のまま収めています（MIT，CC BY 4.0，CC BY-SA 3.0）．
- 詳しくはサイトの[ライセンス方針](https://cryolite.net/policies/license/)（原稿は [policies/license/index.qmd](policies/license/index.qmd)）を参照してください．
