#!/usr/bin/env bash
# PDF 版の組版に使うフォントを，配布元の固定した版から取得し，SHA-256 を検証して所定のディレクトリに置く
# （_design/architecture.md §9.5，§12.5）．ローカル環境（WSL）と CI 環境で同じスクリプトを使い，
# 同一のフォントファイルを使う．
#
# 使い方：
#   scripts/setup-fonts.sh                          # 既定のディレクトリに置く
#   CRYOLITE_FONT_DIR=<ディレクトリ> scripts/setup-fonts.sh
# 最後に表示される export の行を実行してから，PDF を生成する（preamble.tex が CRYOLITE_FONT_DIR を読む）．
#
# 必要なコマンド：curl，unzip，sha256sum
# システムのフォントディレクトリには何も置かない（fontconfig にも登録しない）．
# フォントのライセンスは，それぞれの配布元のライセンスに従う．本リポジトリの MIT と CC BY 4.0 は適用されない．
#   Noto Serif CJK JP，Noto Sans CJK JP，Libertinus：SIL Open Font License 1.1
#   TeX Gyre Heros：GUST Font License
#   DejaVu Sans Mono：Bitstream Vera Fonts のライセンス（DejaVu による変更はパブリックドメイン）
set -euo pipefail

# この一覧の版．フォントの版を変えるときは，新しい値にして新しいディレクトリに置く．
FONT_SET="v1"
FONT_DIR="${CRYOLITE_FONT_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/cryolite.net/pdf-fonts/$FONT_SET}"

NOTO_SERIF="https://raw.githubusercontent.com/notofonts/noto-cjk/Serif2.003/Serif/OTF/Japanese"
NOTO_SANS="https://raw.githubusercontent.com/notofonts/noto-cjk/Sans2.004/Sans/OTF/Japanese"

# アーカイブ：名前 → URL，SHA-256
declare -A ARCHIVE_URL=(
  [libertinus]="https://github.com/alerque/libertinus/releases/download/v7.051/Libertinus-7.051.zip"
  [heros]="https://www.gust.org.pl/projects/e-foundry/tex-gyre/heros/qhv2.004otf.zip"
  [dejavu]="https://github.com/dejavu-fonts/dejavu-fonts/releases/download/version_2_37/dejavu-fonts-ttf-2.37.zip"
)
declare -A ARCHIVE_SHA256=(
  [libertinus]="4d9be29b5cb380c35af8ba967abcc752ad1e07be1f738a9789c33e0dd7478c92"
  [heros]="755954b7349b803fc1c3d82fe9d9c4f7cf66467af718eaaf4f78ae1a09bf265d"
  [dejavu]="7576310b219e04159d35ff61dd4a4ec4cdba4f35c00e002a136f00e96a908b0a"
)

# フォント：ファイル名，SHA-256，取得方法（url:<URL> または zip:<アーカイブ名>:<アーカイブ内のパス>）
FONTS=(
  "NotoSerifCJKjp-Regular.otf d9854c7a8ef170b5a7932558856fd64eb8de0b007cd823fed6f9f514ad2803d3 url:$NOTO_SERIF/NotoSerifCJKjp-Regular.otf"
  "NotoSerifCJKjp-Bold.otf 861a2b2c0e24b23745c262be8c3fdef63f12628f0492fb120ee51aa55c503af8 url:$NOTO_SERIF/NotoSerifCJKjp-Bold.otf"
  "NotoSansCJKjp-Regular.otf 68a3fc98800b2a27b371f2fb79991daf3633bd89309d4ffaa6946fd587f375b5 url:$NOTO_SANS/NotoSansCJKjp-Regular.otf"
  "NotoSansCJKjp-Bold.otf e53dcb0dcb2922e45d01aae1ebd2f382bb81d4229b18b6b883bd170678af1f76 url:$NOTO_SANS/NotoSansCJKjp-Bold.otf"
  "LibertinusSerif-Regular.otf fcf06307a77367394fcb0ccb241e59eea70dba3d732be309647611224679c733 zip:libertinus:Libertinus-7.051/static/OTF/LibertinusSerif-Regular.otf"
  "LibertinusSerif-Bold.otf 0264914210ed51b3231ebc92ce529e9f2e166ba9eebf0cd4a579558690a27b64 zip:libertinus:Libertinus-7.051/static/OTF/LibertinusSerif-Bold.otf"
  "LibertinusSerif-Italic.otf 9a393d63d6e05f620d3dc0190dfd35a8ede58c0808cf0fc9de7fcb9c723e4c24 zip:libertinus:Libertinus-7.051/static/OTF/LibertinusSerif-Italic.otf"
  "LibertinusSerif-BoldItalic.otf 47a665259f09f554f5d133d7718cdad43ff462c6a6b2328f38023465e62d57ce zip:libertinus:Libertinus-7.051/static/OTF/LibertinusSerif-BoldItalic.otf"
  "LibertinusMath-Regular.otf ded714b0d3808af527438ed7a85f16933133f66a12104c4a83db4cc248888011 zip:libertinus:Libertinus-7.051/static/OTF/LibertinusMath-Regular.otf"
  "texgyreheros-regular.otf 6ae1a09d5a940367b7aaaa91ee8bd8a2c333bfe193e7096e23f931357d62081f zip:heros:texgyreheros-regular.otf"
  "texgyreheros-bold.otf b170162835f4efc288886dd4231406dc47e19b614cf4416836635599d44a7d60 zip:heros:texgyreheros-bold.otf"
  "texgyreheros-italic.otf 6473df7fa107b3fb4be38973710afe22b0640c2ac076d5337cf126bed9aa108c zip:heros:texgyreheros-italic.otf"
  "texgyreheros-bolditalic.otf 166fc6d068d9c9974281555cb3d730365537a9b676ab269bb5163f5a75496505 zip:heros:texgyreheros-bolditalic.otf"
  "DejaVuSansMono.ttf b4a6c3e4faab8773f4ff761d56451646409f29abedd68f05d38c2df667d3c582 zip:dejavu:dejavu-fonts-ttf-2.37/ttf/DejaVuSansMono.ttf"
  "DejaVuSansMono-Bold.ttf bce60f1b4421acd9ea51ba6623d7024ecbe6817a953e3654df62a5e6bdf8f769 zip:dejavu:dejavu-fonts-ttf-2.37/ttf/DejaVuSansMono-Bold.ttf"
  "DejaVuSansMono-Oblique.ttf 742097840c541870e8d6dc5c9b37bb1ceeea6c0dedd1d475faf903ef9df734b0 zip:dejavu:dejavu-fonts-ttf-2.37/ttf/DejaVuSansMono-Oblique.ttf"
  "DejaVuSansMono-BoldOblique.ttf 91713a71d550bba22c2a6b2bb2a9ad8f9a159e12e4e9f0a5b2677998ba21213e zip:dejavu:dejavu-fonts-ttf-2.37/ttf/DejaVuSansMono-BoldOblique.ttf"
)

work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT

verify() { # <ファイル> <SHA-256>
  if ! printf '%s  %s\n' "$2" "$1" | sha256sum --check --quiet - >/dev/null 2>&1; then
    echo "エラー: SHA-256 が記録と一致しない：$1" >&2
    exit 1
  fi
}

archive() { # <アーカイブ名> → 取得して検証したアーカイブのパスを出力する
  local path="$work/$1.zip"
  if [[ ! -f "$path" ]]; then
    curl -fsSL --retry 3 -o "$path" "${ARCHIVE_URL[$1]}"
    verify "$path" "${ARCHIVE_SHA256[$1]}"
  fi
  printf '%s' "$path"
}

mkdir -p "$FONT_DIR"
for entry in "${FONTS[@]}"; do
  read -r name sha source <<<"$entry"
  dest="$FONT_DIR/$name"
  if [[ -f "$dest" ]] && printf '%s  %s\n' "$sha" "$dest" | sha256sum --check --quiet - >/dev/null 2>&1; then
    echo "取得済み：$name"
    continue
  fi
  tmp="$work/$name"
  case "$source" in
    url:*)
      curl -fsSL --retry 3 -o "$tmp" "${source#url:}"
      ;;
    zip:*)
      rest="${source#zip:}"
      path="$(archive "${rest%%:*}")"
      unzip -p "$path" "${rest#*:}" >"$tmp"
      ;;
    *)
      echo "エラー: 取得方法が不正：$source" >&2
      exit 1
      ;;
  esac
  verify "$tmp" "$sha"
  mv -- "$tmp" "$dest"
  echo "取得した：$name"
done

echo
echo "フォントを置いた：$FONT_DIR"
echo "次の行を実行してから PDF を生成すること："
echo "export CRYOLITE_FONT_DIR=\"$FONT_DIR\""
