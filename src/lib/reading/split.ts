// A written layer cut into what is read first and what is opened for the reasons
// (docs/rfc/RFC-ai-steps.md §7.4): the fixed opening (「方向：…」「旺衰：…」「命宫：…」「结论：…」) and the
// 「小结：」 line are the layer's conclusion, what lies between is the reasoning. Since rules version 3 a
// layer written out also has a 「要留意：」 and a 「能做的：」 line before its 小结; older layers have
// neither, and show as before.
import type { Steps } from '../stepsText'

export interface SplitLayer {
  /** The opening sentence, as written (「方向：偏阻力。」) */
  lead: string
  /** The words after the opening's 方向 / band, up to the end of the first sentence */
  leadRest: string
  /** Between the opening sentence and 小结 */
  reasons: string
  /** The 小结 sentence without its label, or '' while not written yet */
  summary: string
  /** The 「要留意：」 line without its label, when written */
  watch?: string
  /** The 「能做的：」 line without its label, when written */
  todo?: string
}

/** A labelled line (「要留意：」「能做的：」) on its own line, bold or listed or not; `label` may be alternatives */
const labelled = (label: string) => new RegExp(String.raw`(?:^|\n)[\s>*_-]*(?:${label})\**[：:]\**\s*([^\n]*)`)

const OPENING = /^[\s#>*_]*(?:方向|旺衰|命宫|结论)\**[：:]/

/**
 * Cuts a layer's text, or null when it has no fixed opening (an old one-piece answer, a pasted one,
 * one the model wrote its own way): those are shown whole. While a layer is still streaming the
 * 小结 may not be there yet; `summary` is then ''.
 */
export function splitLayer(text: string): SplitLayer | null {
  if (!OPENING.test(text)) return null
  const body = text.replace(/^[\s>]+/, '')
  // the opening runs to the first 。 or line end
  const end = body.search(/[。\n]/)
  const lead = (end < 0 ? body : body.slice(0, end + (body[end] === '。' ? 1 : 0))).trim()
  const rest = end < 0 ? '' : body.slice(end + 1)
  // 小结 is the last sentence: on its own line, or after the last 。 of a paragraph
  const marks = [...rest.matchAll(/(?:^|\n|(?<=[。！？]))[\s>*_]*小结\**[：:]/g)]
  const at = marks.length ? marks[marks.length - 1].index! : -1
  let reasons = (at < 0 ? rest : rest.slice(0, at)).trim()
  const take = (label: string) => {
    const m = labelled(label).exec(reasons)
    if (!m) return undefined
    reasons = (reasons.slice(0, m.index) + reasons.slice(m.index + m[0].length)).trim()
    return m[1].replace(/[*_]+$/, '').trim() || undefined
  }
  // an English answer may put the labels in English, though the rules keep them in Chinese
  const watch = take('要留意|Watch out')
  const todo = take('能做的|What to do')
  const summary = at < 0 ? '' : rest.slice(at).replace(/^[\s>*_]*小结\**[：:]\s*/, '').split('\n')[0].trim()
  const leadRest = lead.replace(OPENING, '').replace(/^\s*\**[^。，,\s*]*\**[。，,]?\s*/, '').replace(/。$/, '')
  return { lead, leadRest, reasons, summary, ...(watch ? { watch } : {}), ...(todo ? { todo } : {}) }
}

/** Where each part of a layer's program basis comes from (docs/schools.md, with its A / B / C) */
export function layerSources(s: Steps, i: number, lang: 'zh' | 'en' = 'zh'): string[] {
  const zh = lang === 'zh'
  const l = s.layers[i]
  const schools = 'docs/schools.md'
  const rfc = 'docs/rfc/RFC-ai-steps.md'
  if (s.system === 'bazi') {
    if (l.kind === '本命') {
      const f = s.basis.favor
      const school = f.school === 'tiaohou' ? (zh ? '调候为主' : '调候 first') : zh ? '扶抑为主，冬夏调候优先' : '扶抑 first, 调候 first in winter and summer'
      const out = zh
        ? [
            `旺衰：本站的加权藏干打分，档位按《滴天髓阐微》的命例校过（${schools} 第 8 节，B）`,
            `喜用：${school}；这一盘的用神按${f.method}取（${schools} 第 8 节，B）`,
            `调候：${f.tiaohou.source}`,
          ]
        : [
            `Strength: this site's weighted score of the hidden stems, its bands set against the cases in 《滴天髓阐微》 (${schools} §8, B)`,
            `喜用: ${school}; this chart's 用神 is taken by ${f.method} (${schools} §8, B)`,
            `调候: ${f.tiaohou.source}`,
          ]
      if (f.bridge) out.push(zh ? `通关：两神相战取中间的五行（${schools} 第 8 节）` : `通关: two elements at war take the one between (${schools} §8)`)
      return out
    }
    return zh
      ? [`刑冲合会：按通行口诀列，合化按本站的设置（${schools}）`, `帮还是坏：按本命的喜忌判，大运重地支（${rfc} 1.2）`]
      : [`Clashes and combinations: the usual rules, 合化 as set on this site (${schools})`, `Helps or harms: by the 本命 喜忌, a 大运 by its branch first (${rfc} 1.2)`]
  }
  if (l.kind === '本命') {
    return zh
      ? [
          `安星、四化：iztro，按紫微页的流派设置（${schools}「紫微斗数流派」，多为 C）`,
          '星曜亮度：《紫微斗数全书》表（B）',
          `宫位分：三合派宫位加四化叠宫，飞化只列不算（${rfc} 1.3）`,
        ]
      : [
          `Stars and 四化: iztro, as set on the 紫微 page (${schools}, 紫微 schools, mostly C)`,
          'Star brightness: the table in 《紫微斗数全书》 (B)',
          `Palace scores: 三合 palaces plus stacked 四化; 飞化 listed, not scored (${rfc} 1.3)`,
        ]
  }
  return zh ? [`运限四化、宫位分：同本命的规则，四化按运限天干（${rfc} 1.3）`] : [`The period's 四化 and palace scores: as for the 本命, 四化 by the period's stem (${rfc} 1.3)`]
}
