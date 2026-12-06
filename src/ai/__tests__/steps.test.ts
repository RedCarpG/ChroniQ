import { describe, expect, it } from 'vitest'
import { buildBazi } from '../../lib/bazi'
import { DEFAULT_SCHOOLS } from '../../lib/schools'
import { baziStepsFor, runConclusion, runLayer, sendWith } from '../steps'
import type { AiTurn } from '../stream'
import { DEFAULT_AI } from '../settings'

const A = buildBazi({ year: 1992, month: 3, day: 8, hour: 14, minute: 20, gender: 0 })
const S = baziStepsFor(A, { aspect: '事业', when: { kind: 'year', year: 2027 } }, DEFAULT_SCHOOLS, new Date(2026, 11, 6))

/** A fake model: records what it is sent and answers from a list */
function fake(answers: string[]) {
  const sent: { system: string; turns: AiTurn[] }[] = []
  const send = async (system: string, turns: AiTurn[], onText: (d: string) => void) => {
    sent.push({ system, turns })
    const text = answers[Math.min(sent.length - 1, answers.length - 1)]
    onText(text)
    return { text, cut: false }
  }
  return { send, sent }
}

describe('分步推演的请求', () => {
  it('sends each layer as one clean user message with the rules as the system prompt', async () => {
    const f = fake(['旺衰：偏弱。底子偏弱。\n\n要留意：别硬扛。\n能做的：先找帮手。\n\n小结：靠金水。'])
    const r = await runLayer(f.send, S, 0, { chartText: '（盘面）' }, 'zh', () => {})
    expect(f.sent).toHaveLength(1)
    expect(f.sent[0].turns).toHaveLength(1)
    expect(f.sent[0].turns[0].role).toBe('user')
    expect(f.sent[0].system).toMatch(/分步推演/)
    expect(r.check.passed).toBe(true)
    expect(r.note).toBe('小结：靠金水。')
  })

  it('never carries another layer’s AI text: a layer’s request is the same whatever was written above it', async () => {
    const f = fake(['方向：阻力。……\n\n小结：压力为主。'])
    await runLayer(f.send, S, 2, {}, 'zh', () => {})
    const again = fake(['方向：阻力。……'])
    await runLayer(again.send, S, 2, {}, 'zh', () => {})
    expect(f.sent[0].turns[0].content).toBe(again.sent[0].turns[0].content)
    expect(f.sent[0].turns[0].content).not.toContain('靠金水')
  })

  it('re-runs once with what was wrong, then marks it', async () => {
    const f = fake(['方向：偏助力。还不错。', '方向：阻力。改好了。\n\n要留意：钱。\n能做的：理账。\n\n小结：压力为主。'])
    const r = await runLayer(f.send, S, 2, {}, 'zh', () => {})
    expect(f.sent).toHaveLength(2)
    expect(f.sent[1].turns).toHaveLength(1)
    expect(f.sent[1].turns[0].content).toMatch(/上次的回答有这些问题：写成了「方向：偏助力」，程序给的是「阻力」/)
    expect(r).toMatchObject({ retried: true, check: { passed: true } })

    const g = fake(['方向：偏助力。'])
    const bad = await runLayer(g.send, S, 2, {}, 'zh', () => {})
    expect(g.sent).toHaveLength(2)
    expect(bad.check.passed).toBe(false)
  })

  it('does not re-run for a 断语 alone', async () => {
    const f = fake(['方向：阻力。一定会很累。\n\n要留意：累。\n能做的：歇。\n\n小结：累。'])
    const r = await runLayer(f.send, S, 2, {}, 'zh', () => {})
    expect(f.sent).toHaveLength(1)
    expect(r.check.onlyAbsolutes).toBe(true)
  })

  it('writes the 结论 from the 小结 of each layer', async () => {
    const f = fake(['结论：阻力。明年换工作不急。\n\n## 能做的事\n- 先准备证书'])
    const r = await runConclusion(f.send, S, ['小结：靠金水。', undefined, '小结：压力为主。'], { question: '明年适合换工作吗？' }, 'zh', () => {})
    expect(f.sent[0].turns[0].content).toContain('小结：压力为主。')
    expect(r.check.passed).toBe(true)
  })

  it('sends with no tools through the reader’s model', async () => {
    const bodies: unknown[] = []
    const realFetch = globalThis.fetch
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)))
      return new Response('data: {"choices":[{"delta":{"content":"方向：阻力。"}}]}\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } })
    }) as typeof fetch
    try {
      const settings = { ...DEFAULT_AI, provider: 'openai' as const, openai: { ...DEFAULT_AI.openai, baseUrl: 'http://localhost:9/v1', apiKey: 'test', model: 'fake' } }
      await runLayer(sendWith(settings), S, 2, {}, 'zh', () => {})
    } finally {
      globalThis.fetch = realFetch
    }
    const body = bodies[0] as { messages: { role: string; content: string }[]; tools?: unknown }
    expect(body.tools).toBeUndefined()
    expect(body.messages.map((m) => m.role)).toEqual(['system', 'user'])
  })
})
