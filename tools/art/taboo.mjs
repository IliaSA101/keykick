// Проверка сочетания цветов в текстовых запросах генерации изображений (ТАБУ «без фанатизма», 17.12: бирюзовый и тёмно-индиговый не считаются синим).
const BLUE = /\b(blue|navy|azure|cobalt|cyan|sapphire|ultramarine)\b|син|голуб|лазур/i
const YELLOW = /\b(yellow|gold|golden|amber|mustard|lemon|ochre)\b|жёлт|желт|золот|янтар|горчич|лимон/i
const Y_EN = '(?:yellow|gold|golden|amber|mustard|lemon|ochre)\\w*'
const Y_RU = '(?:жёлт|желт|золот)\\S*'
const B_EN = '(?:blue|navy|azure|cobalt|cyan|sapphire|ultramarine)\\w*'
const B_RU = '(?:син|голуб|лазур)\\S*'
const NEG_B = new RegExp(
  `\\b(?:no|without|not|avoid|never|zero|exclude|excluding)\\s+(?:any\\s+)?(?:[a-z-]+\\s+)?${B_EN}(?:\\s*(?:,|or|and|nor)\\s*${B_EN})*` +
    `|(?:без|никак\\S*|не)\\s+(?:\\S+\\s+)?${B_RU}(?:\\s*(?:,|и|или|ни)\\s*${B_RU})*`,
  'gi',
)
const NEG = new RegExp(
  `\\b(?:no|without|not|avoid|never|zero|exclude|excluding)\\s+(?:any\\s+)?(?:[a-z-]+\\s+)?${Y_EN}(?:\\s*(?:,|or|and|nor)\\s*${Y_EN})*` +
    `|(?:без|никак\\S*|не)\\s+(?:\\S+\\s+)?${Y_RU}(?:\\s*(?:,|и|или|ни)\\s*${Y_RU})*`,
  'gi',
)

function texts(input) {
  const out = []
  for (const [k, v] of Object.entries(input || {})) {
    if (typeof v === 'string' && !/^(url|id|.*Reference|.*Id|model|aspect.*|resolution|format)$/i.test(k)) out.push([k, v])
  }
  return out
}

const SEP = new RegExp(
  `\\b${Y_EN}(?:\\s+(?:and|or|/)\\s+${Y_EN})?\\s+(?:never|must\\s+not|mustn't|does\\s+not|doesn't|do\\s+not|don't)\\s+` +
    `(?:touch|adjoin|border|meet)\\w*\\s+(?:any\\s+)?(?:the\\s+)?${B_EN}` +
    `|\\bkeep\\s+(?:all\\s+)?${Y_EN}(?:\\s+(?:and|or|/)\\s+${Y_EN})?\\s+(?:well\\s+)?(?:away|apart|separate)\\s+from\\s+(?:any\\s+)?(?:the\\s+)?${B_EN}` +
    `|${Y_RU}(?:\\s+(?:и|или)\\s+${Y_RU})?\\s+(?:нигде\\s+)?не\\s+(?:касается|касаются|соседствует|соседствуют|граничит|граничат)\\s+(?:с\\s+)?${B_RU}`,
  'i',
)

export function violates(input) {
  const all = texts(input)
  if (all.some(([k, v]) => !/negative/i.test(k) && SEP.test(v))) return ''
  for (const [k, v] of all) {
    if (/negative/i.test(k)) continue
    const pos = v.replace(NEG, ' ').replace(NEG_B, ' ')
    if (BLUE.test(pos) && YELLOW.test(pos)) return `в «${k}» есть синий и жёлтый/золотой вместе`
  }
  return ''
}
