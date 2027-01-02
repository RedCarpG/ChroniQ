// 紫微 without the 时辰: no one chart, as the 命宫 goes by it, so the twelve it could be, side by side, each
// by the stars of its 命宫 in plain words. One pressed is charted as a supposition (App).
import { useMemo } from 'react'
import type { BaziInput } from '../lib/bazi'
import { everyHour, HOUR_BRANCHES } from '../lib/hourUnknown'
import { buildZiwei } from '../lib/ziwei'
import type { ZiweiSchoolSettings } from '../lib/ziweiSchools'
import { useT, useTerm } from '../settingsContext'
import { BirthChip } from './BirthForm'

const PLAIN: Record<string, string> = {
  紫微: '有主见，爱自己拿主意', 天机: '脑子快，想得多', 太阳: '热心，爱照顾人', 武曲: '做事干脆，讲实际', 天同: '随和，不爱争',
  廉贞: '要强，爱憎分明', 天府: '稳当，会守成', 太阴: '细腻，心思重', 贪狼: '兴趣多，会交际', 巨门: '会说，爱较真',
  天相: '周到，讲体面', 天梁: '老成，爱操心', 七杀: '敢闯，说做就做', 破军: '不怕推倒重来',
}

export function ZiweiHours({ input, schools, onTry }: { input: BaziInput; schools: ZiweiSchoolSettings; onTry: (input: BaziInput) => void }) {
  const t = useT()
  const term = useTerm()
  const all = useMemo(() => everyHour(input).map((i) => ({ i, soul: Object.values(buildZiwei(i, schools).palaces).find((p) => p.isSoul)! })), [input, schools])
  return (
    <section className="ziwei-hours">
      <BirthChip input={input} trueSolar={false} />
      <h2>{t('紫微要有时辰')}</h2>
      <p>{t('差一个时辰，就是另一张盘。下面是这一天的十二种，点一种看整张盘。')}</p>
      <ol>
        {all.map(({ i, soul }, k) => (
          <li key={k}>
            <button type="button" onClick={() => onTry(i)}>
              <b>{term(HOUR_BRANCHES[k])}</b>
              <small>{k ? t('{a}–{b}点', { a: k * 2 - 1, b: k * 2 + 1 }) : t('0–1点')}</small>
              <strong>{soul.major.length ? soul.major.map((s) => term(s.name)).join(' ') : t('没有主星')}</strong>
              <span>{soul.major.length ? t(PLAIN[soul.major[0].name]) : t('看对面的宫')}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="zh-note">{t('性格像不像只能当参考，不能用来断定时辰。出生证明、家里老人的记忆更可靠。')}</p>
    </section>
  )
}
