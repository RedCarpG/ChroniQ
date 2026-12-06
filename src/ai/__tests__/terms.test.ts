import { describe, expect, it } from 'vitest'
import { EN } from '../../i18n/en'
import { CONCEPTS, TEN_GODS, TERM_RE, termInfo } from '../terms'

describe('术语标签', () => {
  it('reads a 干支 against the 日主, and only a real one', () => {
    expect(termInfo('丙午', '癸')).toEqual({
      element: '火',
      lines: [
        { text: '{stem}是阳{el}；{branch}里主要是{main}（{mainEl}）。', vars: { stem: '丙', el: '火', branch: '午', main: '丁', mainEl: '火' } },
        { text: '对日主{me}来说，{stem}是{a}，{main}是{m}。', vars: { me: '癸', stem: '丙', a: '正财', main: '丁', m: '偏财' } },
        { text: TEN_GODS['正财'], label: '正财' },
      ],
    })
    // 紫微 and 今日: no 日主, the 干支 alone
    expect(termInfo('己亥')!.lines).toHaveLength(1)
    expect(termInfo('甲丑')).toBeUndefined()
    expect(termInfo('化忌')!.lines[0].text).toBe(CONCEPTS['化忌'])
  })

  it('finds the words in an answer, the longer first', () => {
    const found = [...'本命年遇丙午，七杀透出，化忌入财帛。'.matchAll(TERM_RE)].map((m) => m[0])
    expect(found).toEqual(['本命年', '丙午', '七杀', '化忌'])
  })

  it('has English for every line', () => {
    const texts = [...Object.values(TEN_GODS), ...Object.values(CONCEPTS), ...termInfo('丙午', '癸')!.lines.map((l) => l.text), termInfo('乙丑')!.lines[0].text]
    for (const x of texts) expect(EN[x], x).toBeTruthy()
  })
})
