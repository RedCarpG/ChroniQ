// The four ways of casting on the 问事 table (RFC-oracle-3d §2). `method` is what a kept cast records
// (yijingLog), so it must not change: old records, the 2D page's before S5 among them, open by it.
import type { CastMethod } from '../../lib/oracle/yijingLog'

export const METHODS: { method: CastMethod; short: string; note: string }[] = [
  { method: 'coins', short: '页面掷', note: '点一次抛一爻，三枚硬币，字为 2、背为 3，相加得 6–9。' },
  { method: 'coinsByHand', short: '手里掷', note: '手里抛三枚硬币，每次点选有几个「背」（没有字的一面），从下往上共六次。' },
  { method: 'yarrow', short: '揲蓍', note: '按「大衍之数五十」模拟分蓍、挂一、揲四、归奇，每爻三变。' },
  { method: 'entered', short: '输入六个数', note: '已用蓍草或别的方式起好卦：从初爻到上爻填 6、7、8、9。' },
]
