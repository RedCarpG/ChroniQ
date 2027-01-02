// 今日's subtitles (电影感 B): the scene takes the first screen, and says at its foot, in a line, what the
// sections under it hold. Here, the bodies up tonight: from when, or till when, or all night.
import type { Tonight } from '../lib/tonight'

export const BODY_NAME: Record<string, string> = { moon: '月亮', mercury: '水星', venus: '金星', mars: '火星', jupiter: '木星', saturn: '土星' }
/** Up within this of sunset or sunrise counts as from dusk, or till dawn */
const NEAR = 3600_000

/** The first three bodies up tonight, in a line: 今夜　金星 04:34 起，木星整夜 */
export function tonightLine(tonight: Tonight, time: (ms: number) => string, t: (text: string, vars?: Record<string, string | number>) => string, en: boolean) {
  const bodies = [...(tonight.moon ? [tonight.moon] : []), ...tonight.planets].slice(0, 3).map((b) => {
    const name = t(BODY_NAME[b.key])
    const fromDusk = b.from - tonight.sunset < NEAR
    if (fromDusk && tonight.sunrise - b.to < NEAR) return t('{name}整夜', { name })
    return fromDusk ? t('{name} {time} 前', { name, time: time(b.to) }) : t('{name} {time} 起', { name, time: time(b.from) })
  })
  return bodies.length > 0 ? t('今夜　{bodies}', { bodies: bodies.join(en ? ', ' : '，') }) : t('今晚这里看不到月亮和行星。')
}
