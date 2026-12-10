#!/usr/bin/env bash
# 組版テスト（_design/architecture.md §9.5.6）．
# _tests/typesetting/ の試験用の文献を，論考の共通設定（articles/_metadata.yml）で PDF にして，次を検査する．
#   1. LaTeX のログ：グリフの欠落，フォントの代替，フォントの警告，エラー
#   2. pdffonts：すべてのフォントが埋め込まれていること，指定外のフォントがないこと，
#      指定した 17 のフォントファイルがすべて使われていること
#   3. pdftotext：等幅の和文 1 字が欧文 2 字分の幅であること（ソースコードの桁位置がそろうこと）
#   4. HTML 版：plain 様式の定理の本文の和文が <span class="cjk"> で囲まれること（Lua フィルタ theorem-cjk.lua）
#   5. 和文に接する「…」「—」が，文字のまま LaTeX に渡され，HTML 版では <span class="cjk"> で囲まれること
#      （Lua フィルタ ja-punct.lua）
#   6. pdftotext：版面の右端を越える文字がないこと（コードの長い行の折り返しを含む）
#   7. PDF の 1 ページ目（表題部）に，版番号，初版公開日，この版の公開日が表示されること（title.tex）
#   8. PDF の定理などの番号が，HTML と同じ通し番号であること
# 生成した PDF の視覚的な確認は，人が行う（最後に PDF の場所を表示する）．
#
# 使い方：scripts/setup-fonts.sh を実行して CRYOLITE_FONT_DIR を設定したうえで，
#   scripts/test-typesetting.sh [作業ディレクトリ（空のディレクトリ．省略時は新しく作る）]
# リポジトリ自体は変更しない（作業ディレクトリに複製して試験する）．
set -euo pipefail

: "${CRYOLITE_FONT_DIR:?CRYOLITE_FONT_DIR が設定されていない．scripts/setup-fonts.sh を実行すること．}"
root="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:-$(mktemp -d)}"
mkdir -p "$out"

# リポジトリの作業ツリーを複製し，試験用の文献を論考として置く．
tar -C "$root" --exclude=./.git --exclude=./_site --exclude=./.quarto -cf - . | tar -C "$out" -xf -
test_dir="$out/articles/typesetting-test"
mkdir -p "$test_dir"
cp "$root"/_tests/typesetting/* "$test_dir/"
csl="$(sed -n 's/^csl: *//p' "$root/_quarto.yml")"
cp "$root/$csl" "$test_dir/"

cd "$out"
log="articles/typesetting-test/index.log"
pdf="_site/articles/typesetting-test/index.pdf"
status=0
if ! quarto render articles/typesetting-test/index.qmd --to pdf -M latex-clean:false -M keep-tex:true; then
  echo "不合格: PDF の生成に失敗した．LaTeX のログの該当箇所："
  grep -n -E "Missing character|^! " "$log" || true
  exit 1
fi

# 1. LaTeX のログ
if grep -n -E "Missing character|LaTeX Font Warning|Font shape .* undefined|Some font shapes were not available|^! " "$log"; then
  echo "不合格: LaTeX のログに，グリフの欠落，フォントの代替またはエラーがある（上記）．"
  status=1
fi

# 2. フォントの埋め込み
expected=(
  NotoSerifCJKjp-Regular NotoSerifCJKjp-Bold NotoSansCJKjp-Regular NotoSansCJKjp-Bold
  LibertinusSerif-Regular LibertinusSerif-Bold LibertinusSerif-Italic LibertinusSerif-BoldItalic LibertinusMath-Regular
  TeXGyreHeros-Regular TeXGyreHeros-Bold TeXGyreHeros-Italic TeXGyreHeros-BoldItalic
  DejaVuSansMono DejaVuSansMono-Bold DejaVuSansMono-Oblique DejaVuSansMono-BoldOblique
)
fonts="$(pdffonts "$pdf" | tail -n +3)"
if awk '$(NF-4) != "yes" { bad = 1; print "埋め込まれていない: " $1 } END { exit !bad }' <<<"$fonts"; then
  status=1
fi
used="$(awk '{ sub(/^[A-Z]+\+/, "", $1); print $1 }' <<<"$fonts" | sort -u)"
for name in $used; do
  if [[ ! " ${expected[*]} " =~ " $name " ]]; then
    echo "不合格: 指定外のフォントが使われている：$name"
    status=1
  fi
done
for name in "${expected[@]}"; do
  if ! grep -qx "$name" <<<"$used"; then
    echo "不合格: 指定したフォントが使われていない：$name"
    status=1
  fi
done

# 3. 等幅の桁位置
# 試験用の文献のソースコードの各行は，和文と欧文の混ざり方が異なるが，欧文の等幅で同じ桁数になる．
# 行末の目印 @END の左端の位置がすべての行で一致すれば，和文 1 字が欧文 2 字分の幅である．
# PDF のグリフの幅の表現（1/1000 em 単位）の丸めによる 0.01pt 以下の差は許容する．
marks="$(pdftotext -bbox "$pdf" - | sed -n 's/.*xMin="\([0-9.]*\)".*>@END<\/word>.*/\1/p')"
if ! awk 'NR == 1 { min = max = $1 } { if ($1 < min) min = $1; if ($1 > max) max = $1 }
          END { if (NR < 5 || max - min > 0.01) { printf "不合格: 等幅の桁位置がそろわない（目印 %d 個，左端 %s〜%s pt）．\n", NR, min, max; exit 1 } }' <<<"$marks"; then
  status=1
fi

# 4. HTML 版の定理の本文
# Lua フィルタ（_templates/html/theorem-cjk.lua）が，plain 様式の定理の本文の和文を <span class="cjk"> で囲み，
# 定理の見出しと definition 様式の定理（定義）の本文を変えないこと．字形は assets/styles.scss が指定する．
html="_site/articles/typesetting-test/index.html"
if quarto render articles/typesetting-test/index.qmd --to html; then
  thm="$(sed -n '/<div id="thm-body"/,/<\/div>/p' "$html")"
  def="$(sed -n '/<div id="def-body"/,/<\/div>/p' "$html")"
  if ! grep -q '<em><span class="cjk">強調</span></em>' <<<"$thm"; then
    echo "不合格: HTML 版の定理の本文の強調の和文が <span class=\"cjk\"> で囲まれていない．"
    status=1
  fi
  if ! grep -q '<span class="theorem-title"><strong>[^<]*</strong></span>' <<<"$thm"; then
    echo "不合格: HTML 版の定理の見出しが変わっている．"
    status=1
  fi
  if grep -q 'class="cjk"' <<<"$def"; then
    echo "不合格: HTML 版の定義の本文の和文が <span class=\"cjk\"> で囲まれている．"
    status=1
  fi
else
  echo "不合格: HTML 版の生成に失敗した．"
  status=1
fi

# 5. 和文の約物
# 試験用の文献の「……」と「——」が，\ldots や --- に変換されずに LaTeX に渡されていること．
tex="$(find articles/typesetting-test _site/articles/typesetting-test -name index.tex 2>/dev/null | head -n 1)"
if [[ -z "$tex" ]] || ! grep -q '……' "$tex" || ! grep -q '——' "$tex" || grep -q '\\ldots\\ldots' "$tex"; then
  echo "不合格: 和文に接する「……」「——」が，文字のまま LaTeX に渡されていない（${tex:-LaTeX の原稿が見つからない}）．"
  status=1
fi
# HTML 版では，<span class="cjk"> で囲まれ，assets/styles.scss の指定で和文のフォントで表示されること．
if [[ ! -f "$html" ]] || ! grep -q '<span class="cjk">……</span>' "$html" || ! grep -q '<span class="cjk">——</span>' "$html"; then
  echo "不合格: HTML 版で，和文に接する「……」「——」が <span class=\"cjk\"> で囲まれていない．"
  status=1
fi

# 6. 版面の右端
# 本文の行長は 41 字（41\zw = 451pt．_templates/latex/preamble.tex）で，左右中央に置く．
# どの文字も版面の右端を越えないこと（コードの長い行が折り返されることを含む）．
# microtype（Quarto が読み込む）は行末の約物をわずかに余白へ突き出す（character protrusion）．
# この突き出しと字形の輪郭による 3pt 以下の差は許容する．コードの行のはみ出しは，これよりはるかに大きい．
width="$(pdfinfo "$pdf" | sed -n 's/^Page size: *\([0-9.]*\) x.*/\1/p')"
right="$(awk -v w="$width" 'BEGIN { printf "%.3f", (w + 41 * 11 * 72 / 72.27) / 2 + 3 }')"
over="$(pdftotext -bbox "$pdf" - | sed -n 's/.*xMax="\([0-9.]*\)".*>\(.*\)<\/word>.*/\1 \2/p' | awk -v r="$right" '$1 > r')"
if [[ -n "$over" ]]; then
  echo "不合格: 版面の右端（${right}pt）を越える文字がある："
  echo "$over" | head -n 5
  status=1
fi

# 7. PDF の表題部
# 試験用の文献の版番号（0.1）と 2 つの日付の欄が，1 ページ目に表示されること．
page1="$(pdftotext -f 1 -l 1 "$pdf" -)"
if ! grep -q '版 0\.1' <<<"$page1" || ! grep -q '初版公開日' <<<"$page1" || ! grep -q 'この版の公開日' <<<"$page1"; then
  echo "不合格: PDF の 1 ページ目に，版番号または日付の欄がない．"
  status=1
fi

# 8. 定理などの番号
# HTML 版は通し番号（定理 1，定理 2）である．PDF にも節ごとの番号（定理 6.1 など）がなく，
# 試験用の文献の 2 つ目の定理が「定理 2」となること．
all_text="$(pdftotext "$pdf" -)"
if grep -q -E '(定理|補題|系|命題|予想|定義|例|演習) [0-9]+\.[0-9]+' <<<"$all_text" || ! grep -q '定理 2' <<<"$all_text"; then
  echo "不合格: PDF の定理などの番号が，HTML 版と同じ通し番号になっていない．"
  status=1
fi

echo
echo "埋め込まれたフォント："
pdffonts "$pdf"
echo
echo "PDF：$out/$pdf"
if [[ $status -eq 0 ]]; then
  echo "組版テストに合格した（ログ，フォント，等幅の桁位置，HTML 版の定理の本文，和文の約物，版面の右端，表題部，定理の番号の検査）．視覚的な品質は PDF を見て確かめること．"
else
  echo "組版テストに不合格．"
fi
exit "$status"
