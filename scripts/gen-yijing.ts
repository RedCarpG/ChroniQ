// Generates src/lib/oracle/yijingText.ts: the 卦辞 and 爻辞 (with 用九, 用六) of the 64 hexagrams of
// the 周易, from Wikisource's pages 周易/乾 … 周易/未濟 (https://zh.wikisource.org/wiki/周易). The text
// is in the public domain; Wikisource's transcription is CC BY-SA 4.0, so the generated file is too
// (listed in src/lib/DATA_SOURCES.md).
//
// Only the 經 is kept: the blue "易經" block of each page. 彖, 象 and 文言 are left out.
// Every page is checked against the hexagram's own lines: its trigrams ("震下坎上") and the
// 九 / 六 of each 爻 must agree with the bits this project computes, or the script stops.
//
// Run: npm run gen:yijing          (fetches 64 pages from the Wikisource API)
//      npm run gen:yijing -- cache  (also keeps the raw wikitext in .tmp/yijing-raw.json)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import * as OpenCC from 'opencc-js'

/** King Wen order, as Wikisource names the pages (繁體) */
const NAMES = [
  '乾', '坤', '屯', '蒙', '需', '訟', '師', '比', '小畜', '履',
  '泰', '否', '同人', '大有', '謙', '豫', '隨', '蠱', '臨', '觀',
  '噬嗑', '賁', '剝', '復', '无妄', '大畜', '頤', '大過', '坎', '離',
  '咸', '恒', '遯', '大壯', '晉', '明夷', '家人', '睽', '蹇', '解',
  '損', '益', '夬', '姤', '萃', '升', '困', '井', '革', '鼎',
  '震', '艮', '漸', '歸妹', '豐', '旅', '巽', '兌', '渙', '節',
  '中孚', '小過', '既濟', '未濟',
]

/** Trigram bits, 初爻 first (bit 0 = the bottom line, 1 = 陽) */
const TRIGRAM_BITS: Record<string, number> = { 乾: 0b111, 兌: 0b011, 離: 0b101, 震: 0b001, 巽: 0b110, 坎: 0b010, 艮: 0b100, 坤: 0b000 }
const POSITIONS = ['初', '二', '三', '四', '五', '上']

const cachePath = '.tmp/yijing-raw.json'
const keepCache = process.argv.includes('cache')

async function fetchPages(): Promise<Record<string, string>> {
  if (existsSync(cachePath)) return JSON.parse(readFileSync(cachePath, 'utf8'))
  const pages: Record<string, string> = {}
  for (let i = 0; i < NAMES.length; i += 32) {
    const titles = NAMES.slice(i, i + 32).map((n) => `周易/${n}`)
    const url =
      'https://zh.wikisource.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main' +
      `&format=json&formatversion=2&titles=${encodeURIComponent(titles.join('|'))}`
    const res = await fetch(url, { headers: { 'User-Agent': 'ChroniQ gen-yijing (https://github.com/RedCarpG/ChroniQ)' } })
    if (!res.ok) throw new Error(`Wikisource: HTTP ${res.status}`)
    const json = (await res.json()) as {
      query: { pages: { title: string; missing?: boolean; revisions?: { slots: { main: { content: string } } }[] }[] }
    }
    for (const p of json.query.pages) {
      if (p.missing || !p.revisions) throw new Error(`Wikisource: no page ${p.title}`)
      pages[p.title.replace('周易/', '')] = p.revisions[0].slots.main.content
    }
  }
  if (keepCache) {
    mkdirSync('.tmp', { recursive: true })
    writeFileSync(cachePath, JSON.stringify(pages))
  }
  return pages
}

/** Wikitext markup out: -{…}- conversion guards, {{另|甲|乙}} variants (the first kept), {{*|…}} notes */
function clean(text: string): string {
  const out = text
    .replace(/<\/?span[^>]*>/g, '')
    .replace(/'''/g, '')
    .replace(/-\{(?:[A-Za-z]+\|)?([^}]*)\}-/g, '$1')
    .replace(/\{\{另\|([^|}]*)\|[^}]*\}\}/g, '$1')
    .replace(/\{\{\*\|[^}]*\}\}/g, '')
    // 睽 六三「其牛𧤊」: 𧤊 (U+2790A) is in few fonts; the common editions write 掣
    .replace(/\u{2790A}/gu, '掣')
    // 剝卦辭 is one clause, 「不利有攸往」; the page has a stop in the middle that turns it into its opposite
    .replace('不利。有攸往', '不利有攸往')
    .replace(/ /g, '')
    .trim()
  if (/[{}<>[\]|]/.test(out)) throw new Error(`markup left in: ${out}`)
  return out
}

/**
 * Where the page follows another edition (mostly 李鼎祚《周易集解》) or has a slip, put back to the received
 * text (王弼 / 朱熹, which 《日讲易经解义》 and our 大意 follow): by hexagram, what the page has → what it is.
 * A pair that is no longer on the page stops the script.
 */
const RECEIVED: Record<string, [string, string][]> = {
  坤: [['先迷後得主。利西南得朋', '先迷後得主，利。西南得朋'], ['安貞，吉', '安貞吉']],
  師: [['貞丈人吉', '貞，丈人吉']],
  比: [['三敺', '三驅']],
  小畜: [['得載', '德載']],
  履: [['考詳', '考祥']],
  同人: [['其庸', '其墉'], ['無咎', '无咎'], ['無悔', '无悔']],
  大有: [['大轝', '大車'], ['其尫', '其彭'], ['佑之', '祐之']],
  豫: [['盍戠', '盍簪']],
  噬嗑: [['噬昔肉', '噬腊肉']],
  剝: [['德車', '得輿']],
  大畜: [['之告', '之牿']],
  坎: [['尊酒簋，貳用缶。内約自牖', '樽酒，簋貳，用缶，納約自牖'], ['禔', '祗']],
  離: [['之差', '之嗟']],
  大壯: [['大轝之腹', '大輿之輹']],
  晉: [['矢得', '失得']],
  解: [['君子惟', '君子維']],
  損: [['祀事', '已事']],
  姤: [['羸豕，孚，蹢躅', '羸豕孚蹢躅']],
  萃: [['齎資', '齎咨']],
  困: [['荼荼', '徐徐'], ['金轝', '金車'], ['亨祀', '享祀']],
  鼎: [['刑渥', '形渥']],
  艮: [['閽心', '薰心'], ['言有孚', '言有序']],
  豐: [['不觌', '不覿']],
  渙: [['馬壯，吉，悔亡', '馬壯，吉']],
  小過: [['不宜上宜下', '不宜上，宜下']],
  中孚: [['月既望', '月幾望']],
}

function parse(name: string, wikitext: string, index: number) {
  const unused = new Set(RECEIVED[name] ?? [])
  const received = (text: string) => {
    for (const pair of RECEIVED[name] ?? []) {
      if (!text.includes(pair[0])) continue
      text = text.replace(pair[0], pair[1])
      unused.delete(pair)
    }
    return text
  }
  // "震下坎上": the trigrams, checked against the 爻 below
  const tri = clean(wikitext.match(/\[\[(?:File|Image):[^\]]*\]\][ \t]*(.+?)\n/)?.[1] ?? '').match(/^(.)下(.)上$/)
  if (!tri) throw new Error(`${name}: no 下/上 line`)
  const [lower, upper] = [tri[1], tri[2]]
  const bits = TRIGRAM_BITS[lower] | (TRIGRAM_BITS[upper] << 3)
  const blue = wikitext.split('\n').filter((l) => l.includes('color:blue') && !l.includes('易經：'))
  // One line, but 坤's, which goes on over two more ("***…")
  const head = blue.filter((l) => l.startsWith('**'))
  if (!head.length) throw new Error(`${name}: no 卦辭`)
  // "**乾：元亨…"; a few (履, 否, 同人) have no name in front of the words
  const judgment = received(head.map((l) => clean(l.replace(/^\*+/, ''))).join('').replace(/^[^：]+：/, ''))
  const lines: string[] = []
  let extra: { label: string; text: string } | undefined
  for (const l of blue.filter((x) => x.startsWith('*#'))) {
    // 初九, 六二 … 上六, 用九, then a colon (a few pages have a comma there)
    const m = clean(l.slice(2)).match(/^(初[九六]|[九六][二三四五]|上[九六]|用[九六])[：，:,]\s*(.+)$/)
    if (!m) throw new Error(`${name}: cannot read ${l}`)
    const [, label] = m
    const text = received(m[2])
    if (label.startsWith('用')) {
      extra = { label, text }
      continue
    }
    const i = lines.length
    const yang = (bits >> i) & 1
    const want = i === 0 ? `初${yang ? '九' : '六'}` : i === 5 ? `上${yang ? '九' : '六'}` : `${yang ? '九' : '六'}${POSITIONS[i]}`
    if (label !== want) throw new Error(`${name}: line ${i + 1} is ${label}, the bits say ${want}`)
    lines.push(text)
  }
  if (lines.length !== 6) throw new Error(`${name}: ${lines.length} 爻`)
  if ((index < 2) !== !!extra) throw new Error(`${name}: 用九/用六 ${extra ? 'unexpected' : 'missing'}`)
  if (unused.size) throw new Error(`${name}: not on the page: ${[...unused].map(([from]) => from).join(' / ')}`)
  return { name, number: index + 1, bits, judgment, lines, extra }
}

const opencc = OpenCC.Converter({ from: 't', to: 'cn' })
/**
 * Kept as they are: 乾 (OpenCC makes it 干, right for 乾燥, wrong for the hexagram and 乾乾), and the
 * rare characters whose simplified forms lie outside the BMP, which few fonts have (simplified
 * editions of the 周易 keep these too).
 */
const KEEP = /([乾纆餗繻])/
const toSimplified = (s: string) => {
  // split() with a captured group: the kept characters land at the odd indices
  const out = s.split(KEEP).map((p, i) => (i % 2 ? p : opencc(p))).join('')
  const wide = [...out].find((c) => c.codePointAt(0)! > 0xffff && !s.includes(c))
  if (wide) throw new Error(`OpenCC gave ${wide} (outside the BMP) in ${out}: add its source to KEEP`)
  return out
}
const pages = await fetchPages()
const hexagrams = NAMES.map((n, i) => parse(n, pages[n] ?? '', i))
if (new Set(hexagrams.map((h) => h.bits)).size !== 64) throw new Error('two hexagrams share their lines')

const entry = (h: (typeof hexagrams)[number], conv: (s: string) => string) => ({
  name: conv(h.name),
  judgment: conv(h.judgment),
  lines: h.lines.map(conv),
  ...(h.extra ? { extra: { label: conv(h.extra.label), text: conv(h.extra.text) } } : {}),
})
const body = `// Generated by scripts/gen-yijing.ts from Wikisource's 周易 (https://zh.wikisource.org/wiki/周易).
// Do not edit by hand. The 周易 is in the public domain; this transcription is CC BY-SA 4.0
// (https://creativecommons.org/licenses/by-sa/4.0/), so this file is too: see src/lib/DATA_SOURCES.md.

export interface YijingText {
  name: string
  /** 卦辞 */
  judgment: string
  /** 爻辞, 初爻 first, without the 初九 / 六二 … label */
  lines: string[]
  /** 用九 (乾) or 用六 (坤) */
  extra?: { label: string; text: string }
}

/** King Wen order (index 0 = 乾); BITS[i] is the hexagram's lines, bit 0 = 初爻, 1 = 陽 */
export const BITS: readonly number[] = ${JSON.stringify(hexagrams.map((h) => h.bits))}

/** 繁體, as transcribed */
export const TEXT_HANT: readonly YijingText[] = ${JSON.stringify(hexagrams.map((h) => entry(h, (s) => s)), null, 1)}

/** 简体, converted with OpenCC (t → cn) */
export const TEXT_HANS: readonly YijingText[] = ${JSON.stringify(hexagrams.map((h) => entry(h, toSimplified)), null, 1)}
`
mkdirSync('src/lib/oracle', { recursive: true })
writeFileSync('src/lib/oracle/yijingText.ts', body)
console.log(`wrote src/lib/oracle/yijingText.ts: ${hexagrams.length} hexagrams`)
