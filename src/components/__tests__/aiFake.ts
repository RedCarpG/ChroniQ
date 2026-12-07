// A fake OpenAI-compatible model for the component tests of the AI 解读: it streams back the opening
// each request tells it to copy, then a line and a 小结, so the 分步推演 passes its checks.
import { vi } from 'vitest'
import { DEFAULT_AI, saveAi } from '../../ai/settings'

const sse = (...texts: string[]) =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        for (const t of texts) c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`))
        c.close()
      },
    }),
  )

/** Sets up the reader's model (a key given) and puts the fake in place of fetch */
export function fakeModel() {
  saveAi({ ...DEFAULT_AI, provider: 'openai', openai: { baseUrl: 'https://api.example.com/v1', apiKey: 'k', model: 'test-model' } })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string)
      const user = body.messages[body.messages.length - 1].content as string
      const lead = /第一句照抄「([^」]+?)。?」/.exec(user)?.[1] ?? ''
      const which = /只写「([^」]+)」/.exec(user)?.[1] ?? '结论'
      return sse(`${lead}。`, `这里写${which}。\n小结：${which}写完。`)
    }),
  )
}

/** A wide screen (the drawer beside the page) or a narrow one (over it), as dom.ts stands in for it */
export function narrowScreen() {
  const wide = window.matchMedia
  window.matchMedia = ((q: string) => ({ ...wide(q), matches: /prefers-reduced-motion: reduce/.test(q) })) as typeof window.matchMedia
  return () => {
    window.matchMedia = wide
  }
}
