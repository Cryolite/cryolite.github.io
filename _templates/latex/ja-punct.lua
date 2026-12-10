-- PDF 版で，和文に接する「…」「—」「―」を和文の書体で組ませる Lua フィルタ
-- （_design/architecture.md §9.5.4，§14 の 14．U27）．
--
-- Pandoc の LaTeX 出力は，「…」（U+2026）を \ldots に，「—」（U+2014）を ---（欧文の合字）に変換する．
-- そのため PDF では欧文の書体（Libertinus Serif）で組まれ，和文の三点リーダーと二倍ダーシにならない．
-- このフィルタは，和文の文字に接するこれらの記号の連なりを，文字のまま LaTeX に渡す（RawInline）．
-- LuaTeX-ja は，これらを和文の文字として和文の書体で組む．
--
-- - PDF 版（LaTeX）だけを変える．HTML 版は変えない．
-- - 本文の文字列は変えない．LaTeX への渡し方を変えるだけである．
-- - 欧文の中の「…」「—」（前後のどちらにも和文の文字がないもの）は変えない．欧文の書体の字形のまま組まれる．
-- - 前後の判定は，同じ文字列（Str）の中だけで行う．

local TARGET = { [0x2026] = true, [0x2014] = true, [0x2015] = true }

-- 和文の文字：CJK の部首，記号と句読点，かな，漢字，互換文字，全角形と半角形
-- （_templates/html/theorem-cjk.lua と同じ範囲）
local function is_cjk(c)
  return (c >= 0x2E80 and c <= 0x2FDF) or (c >= 0x3000 and c <= 0x33FF)
      or (c >= 0x3400 and c <= 0x4DBF) or (c >= 0x4E00 and c <= 0x9FFF)
      or (c >= 0xF900 and c <= 0xFAFF) or (c >= 0xFE30 and c <= 0xFE4F)
      or (c >= 0xFF00 and c <= 0xFFEF) or (c >= 0x20000 and c <= 0x3FFFF)
end

function Str(el)
  if not quarto.doc.is_format("latex") then return nil end
  local cps = {}
  for _, c in utf8.codes(el.text) do cps[#cps + 1] = c end
  local out, plain, changed = pandoc.Inlines {}, {}, false
  local function flush_plain()
    if #plain > 0 then
      out:insert(pandoc.Str(utf8.char(table.unpack(plain))))
      plain = {}
    end
  end
  local i = 1
  while i <= #cps do
    if TARGET[cps[i]] then
      local j = i
      while j + 1 <= #cps and TARGET[cps[j + 1]] do j = j + 1 end
      local prev, next = cps[i - 1], cps[j + 1]
      if (prev and is_cjk(prev)) or (next and is_cjk(next)) then
        flush_plain()
        out:insert(pandoc.RawInline("latex", utf8.char(table.unpack(cps, i, j))))
        changed = true
      else
        for k = i, j do plain[#plain + 1] = cps[k] end
      end
      i = j + 1
    else
      plain[#plain + 1] = cps[i]
      i = i + 1
    end
  end
  if not changed then return nil end
  flush_plain()
  return out
end
