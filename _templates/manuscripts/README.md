# 原稿テンプレート

新しい原稿を書き始めるためのテンプレートである．`_` で始まるディレクトリにあるので，Quarto はこれらをレンダリングしない．規約の詳細は [_design/architecture.md](../../_design/architecture.md) を参照すること．

| テンプレート | 用途 | 版番号 | 引用スタイル |
| --- | --- | --- | --- |
| [article/](article/) | 論考（方法論，科学哲学，研究報告，技術文献） | あり（§11） | 論考のディレクトリに置いた CSL の複製 |
| [essay/](essay/) | エッセイ | なし | サイトの既定値 |
| [note/](note/) | 研究ノート | なし | サイトの既定値 |

## 論考を始める

1. テンプレートを複製する．

   ```sh
   cp -r _templates/manuscripts/article articles/<slug>
   ```

2. 標準の CSL を，論考のディレクトリに複製する．標準の CSL の場所は `_quarto.yml` の `csl` に書いてある（2026-12-10 時点では，ロケールだけを改変した改変版 `assets/csl/derived/1aaf551f864d-938c09c164a6/chicago-author-date-cryolite.csl`）．

   ```sh
   cp assets/csl/derived/1aaf551f864d-938c09c164a6/chicago-author-date-cryolite.csl articles/<slug>/
   ```

3. `index.qmd` の「<」と「>」で囲んだ部分をすべて置き換える．`references.bib` には，雛形を参考に書誌データを書く．
4. 最初の版を公開するまでは `draft: true` のままにする．公開の手順は設計書 §11.6 に従う．版スナップショットは `quarto run scripts/make-snapshot.ts <slug>` で作る（PDF を生成した後に実行する）．
5. `quarto run scripts/check-versions.ts` で検査する．

## エッセイと研究ノートを始める

```sh
cp -r _templates/manuscripts/essay essays/<slug>   # エッセイ
cp -r _templates/manuscripts/note notes/<slug>     # 研究ノート
```

文献を引用する場合は，`article/references.bib` の雛形を参考に `references.bib` を置き，front matter の `bibliography` を有効にする．

## 文献単位で引用スタイルを変える

特定の投稿先が別の引用スタイルを求める場合は，その論考だけ別の CSL を使える（設計書 §9.4）．

1. CSL Project の配布する CSL を，取得元の URL とコミット ID を記録したうえで `assets/csl/upstream/styles/<コミット ID の先頭 12 文字>/` に置く（著者の判断で行う）．日本語の文書で使う場合は，`scripts/build-csl.ts` に手順を加えて，ロケールだけを改変した改変版を生成する（設計書 §9.4.6）．
2. その複製を論考のディレクトリに置き，front matter の `csl` でファイル名を指定する．
3. 公開済みの論考で引用スタイルを変える場合は，新しい版として公開する．
