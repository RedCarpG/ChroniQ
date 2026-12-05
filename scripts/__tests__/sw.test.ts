import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

function worker(version: string, stores: Map<string, Map<string, Response>>) {
  type Event = { request?: { url: string; method: string; mode: string }; waitUntil: (p: Promise<unknown>) => void; respondWith: (p: Promise<Response>) => void }
  const handlers: Record<string, (event: Event) => void> = {}
  const skipWaiting = vi.fn()
  const fetch = vi.fn(async () => new Response('new HTML or missing old module', { status: 404 }))
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (key: string) => stores.delete(key),
    open: async (key: string) => {
      if (!stores.has(key)) stores.set(key, new Map())
      const data = stores.get(key)!
      return { addAll: async () => {}, match: async (url: string) => data.get(url)?.clone(), put: async (url: string, response: Response) => { data.set(url, response) } }
    },
    match: async (request: { url: string }) => {
      for (const data of stores.values()) if (data.has(request.url)) return data.get(request.url)!.clone()
      return undefined
    },
  }
  const self = { addEventListener: (type: string, handler: (e: Event) => void) => { handlers[type] = handler }, skipWaiting, clients: { claim: async () => {} }, location: { origin: 'https://example.test' } }
  const source = readFileSync('scripts/sw-template.js', 'utf8').replace('__CACHE__', version).replace('__PRECACHE__', '[]')
  runInNewContext(source, { self, caches, fetch, Response, URL, setTimeout, clearTimeout })
  return {
    skipWaiting, fetch,
    lifecycle: async (type: string) => {
      let promise: Promise<unknown> | undefined
      handlers[type]({ waitUntil: (p) => { promise = p }, respondWith: () => {} })
      await promise
    },
    request: async (url: string, mode: string) => {
      let response: Promise<Response> | undefined
      handlers.fetch({ request: { url, mode, method: 'GET' }, respondWith: (p) => { response = p }, waitUntil: () => {} })
      return response!
    },
  }
}

describe('build-consistent service worker updates', () => {
  it('keeps old lazy modules available while a new build is waiting', async () => {
    const url = 'https://example.test/assets/ziwei-old.js'
    const stores = new Map([['chroniq-old', new Map([[url, new Response('old module')], ['./', new Response('old HTML')]])]])
    const old = worker('chroniq-old', stores)
    const next = worker('chroniq-new', stores)
    await next.lifecycle('install')
    expect(next.skipWaiting).not.toHaveBeenCalled()
    expect(stores.has('chroniq-old')).toBe(true)
    expect(await (await old.request(url, 'cors')).text()).toBe('old module')
    expect(await (await old.request('https://example.test/', 'navigate')).text()).toBe('old HTML')
    expect(old.fetch).not.toHaveBeenCalled()
  })
  it('serves the cached page offline when the address has a query string (?lang=en)', async () => {
    const stores = new Map([['chroniq-v', new Map([['./', new Response('cached HTML')]])]])
    const sw = worker('chroniq-v', stores)
    sw.fetch.mockRejectedValue(new Error('offline'))
    expect(await (await sw.request('https://example.test/?lang=en', 'navigate')).text()).toBe('cached HTML')
    expect(await (await sw.request('https://example.test/?lang=en#t=bazi&d=1990-01-01T08:00&g=m', 'navigate')).text()).toBe('cached HTML')
    expect(sw.fetch).not.toHaveBeenCalled()
  })
  it('cleans old caches once activation is safe', async () => {
    const stores = new Map([['chroniq-old', new Map()], ['chroniq-new', new Map()], ['other-app', new Map()]])
    await worker('chroniq-new', stores).lifecycle('activate')
    expect([...stores.keys()]).toEqual(['chroniq-new', 'other-app'])
  })
})

describe('the release and its preview (dev/) on one origin', () => {
  it('each drops only its own old caches', async () => {
    const stores = new Map([['chroniq-old', new Map()], ['chroniq-new', new Map()], ['chroniq-dev-old', new Map()], ['chroniq-dev-new', new Map()]])
    await worker('chroniq-dev-new', stores).lifecycle('activate')
    expect([...stores.keys()]).toEqual(['chroniq-old', 'chroniq-new', 'chroniq-dev-new'])
    await worker('chroniq-new', stores).lifecycle('activate')
    expect([...stores.keys()]).toEqual(['chroniq-new', 'chroniq-dev-new'])
  })
  it("the release's worker leaves the preview's pages and files to the network", async () => {
    const stores = new Map([['chroniq-v', new Map([['./', new Response('release HTML')]])]])
    const sw = worker('chroniq-v', stores)
    expect(await sw.request('https://example.test/dev/', 'navigate')).toBeUndefined()
    expect(await sw.request('https://example.test/dev/assets/index-abc.js', 'cors')).toBeUndefined()
    expect(await (await sw.request('https://example.test/', 'navigate')).text()).toBe('release HTML')
  })
  it("the preview's worker serves its own pages", async () => {
    const stores = new Map([['chroniq-dev-v', new Map([['./', new Response('preview HTML')]])]])
    expect(await (await worker('chroniq-dev-v', stores).request('https://example.test/dev/', 'navigate')).text()).toBe('preview HTML')
  })
})
