-- HTML 版の定理の本文の和文を <span class="cjk"> で囲む Lua フィルタ（_design/architecture.md §9.5.4，§14 の 13）．
--
-- plain 様式の定理（定理，補題，系，命題，予想，アルゴリズム）の本文は，欧文を斜体，和文を正体とする（U24）．
-- 強調は，和文と欧文のそれぞれについて周囲の字形を反転させる（P17）．CSS では文字の種類ごとに字形を
-- 指定できないので，このフィルタが和文に印を付け，assets/styles.scss が和文と欧文の字形を別々に指定する．
--
-- - HTML 版だけを変える．PDF 版では LuaTeX-ja が和文と欧文の字形を別々に扱う（_templates/latex/preamble.tex）．
-- - 本文の文字列は変えない．和文の連なりを Span で囲むだけである．
-- - 定理の見出し（.theorem-title），引用（Cite），脚注（Note）の中は変えない．
-- - Quarto は，利用者のフィルタを既定の位置で実行する前に，定理を独自の AST の要素に変換する．
--   そのため _quarto.yml で `filters: [quarto, <このファイル>]` とし，Quarto の処理の後に実行する．
--   このとき定理は <div id="thm-…" class="theorem"> などに当たる Div になっている．

-- plain 様式の定理の相互参照の接頭辞
local PLAIN = { thm = true, lem = true, cor = true, prp = true, cnj = true, alg = true }

-- 和文の文字：CJK の部首，記号と句読点，かな，漢字，互換文字，全角形と半角形
local function is_cjk(c)
  return (c >= 0x2E80 and c <= 0x2FDF) or (c >= 0x3000 and c <= 0x33FF)
      or (c >= 0x3400 and c <= 0x4DBF) or (c >= 0x4E00 and c <= 0x9FFF)
      or (c >= 0xF900 and c <= 0xFAFF) or (c >= 0xFE30 and c <= 0xFE4F)
      or (c >= 0xFF00 and c <= 0xFFEF) or (c >= 0x20000 and c <= 0x3FFFF)
end

-- Str を和文の連なりと，それ以外の連なりに分け，和文の連なりを Span で囲む．
-- 和文を含まない Str は変えない．
local function split_str(el)
  local out, buf, cur, found = pandoc.Inlines {}, {}, nil, false
  local function flush()
    if #buf == 0 then return end
    local s = table.concat(buf)
    if cur then
      out:insert(pandoc.Span(pandoc.Str(s), { class = "cjk" }))
    else
      out:insert(pandoc.Str(s))
    end
    buf = {}
  end
  for _, c in utf8.codes(el.text) do
    local k = is_cjk(c)
    found = found or k
    if cur ~= nil and k ~= cur then flush() end
    cur = k
    buf[#buf + 1] = utf8.char(c)
  end
  if not found then return nil end
  flush()
  return out, false -- 作った Span の中には降りない
end

local function skip(el) return el, false end

local function span(el)
  if el.classes:includes("theorem-title") or el.classes:includes("cjk") then return el, false end
end

local in_theorem = {
  traverse = "topdown",
  Str = split_str,
  Span = span,
  Header = skip,
  Cite = skip,
  Note = skip,
}

function Div(div)
  if not quarto.doc.is_format("html") then return nil end
  local prefix = div.identifier:match("^(%a+)%-")
  if not (prefix and PLAIN[prefix]) then return nil end
  return div:walk(in_theorem)
end
