import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { RollupOutput } from 'rollup'
import { build } from 'vite'
import { expect, it } from 'vitest'
import config from '../../vite.config'

it('precaches only final assets and versions HTML-only changes', async () => {
  async function bundled(changeHtml: boolean) {
    const result = await build({
      ...config,
      configFile: false,
      logLevel: 'silent',
      plugins: [...(config.plugins ?? []), { name: 'html-only-test', transformIndexHtml: (html) => changeHtml ? html.replace('<title>', '<title>Updated ') : html }],
      build: { ...config.build, write: false },
    }) as RollupOutput
    const entry = result.output.find((f) => f.type === 'chunk' && f.isEntry)
    if (!entry || entry.type !== 'chunk') throw new Error('Missing app entry')
    // Follow every static import: moving the same eager code into a vendor
    // chunk would not make chart pages lazy.
    const collectModules = (root: string) => {
      const modules = new Set<string>()
      const visited = new Set<string>()
      const collect = (file: string) => {
        if (visited.has(file)) return
        visited.add(file)
        const chunk = result.output.find((f) => f.fileName === file)
        if (!chunk || chunk.type !== 'chunk') return
        Object.keys(chunk.modules).forEach((id) => modules.add(id))
        chunk.imports.forEach(collect)
      }
      collect(root)
      return [...modules]
    }
    expect(collectModules(entry.fileName).some((id) => id.endsWith('/src/components/BaziView.tsx'))).toBe(false)
    expect(result.output.some((f) => f.type === 'chunk' && Object.keys(f.modules).some((id) => id.endsWith('/src/components/BaziView.tsx')))).toBe(true)
    const solar = result.output.find((f) => f.type === 'chunk' && Object.keys(f.modules).some((id) => id.endsWith('/src/components/SolarSystemView.tsx')))
    if (!solar) throw new Error('Missing solar-system page')
    expect(collectModules(solar.fileName).some((id) => id.endsWith('/src/components/SkyView.tsx'))).toBe(false)
    // The release build leaves the 3D 问事 page and three.js out altogether (RFC-oracle-3d, until S5)
    if (config.define?.__ORACLE_3D__ === 'false') expect(result.output.some((f) => f.type === 'chunk' && Object.keys(f.modules).some((id) => /[\/]node_modules[\/]three[\/]/.test(id)))).toBe(false)
    const sw = result.output.find((f) => f.fileName === 'sw.js')!
    if (sw.type !== 'asset') throw new Error('Missing worker output')
    const source = String(sw.source)
    const files = new Set(result.output.map((f) => f.fileName))
    const precache = JSON.parse(/const PRECACHE = (\[[\s\S]*?\])/.exec(source)![1]) as string[]
    expect(precache.filter((f) => f !== './' && !files.has(f) && !existsSync(join('public', f)))).toEqual([])
    expect(precache.some((f) => /chartWestern.worker.*\.js$/.test(f))).toBe(true)
    return /const CACHE = '([^']+)'/.exec(source)![1]
  }
  const before = await bundled(false)
  const after = await bundled(true)
  expect(after).not.toBe(before)
// two full builds: about 30 s alone, past 60 s with the whole suite running beside them
}, 120_000)

// The 3D 问事 page (RFC-oracle-3d §1.3), as the preview build has it: three.js only in chunks of its
// own, never in the entry or anything the entry loads up front (the calendar opens without it), and
// all of it in the offline precache, so a cast can be made offline. In this file, after the test
// above, so the two builds run one after the other rather than side by side.
const isThree = (id: string) => /[\\/]node_modules[\\/]three[\\/]/.test(id)

it('keeps three.js out of the entry and precaches it with the scene', async () => {
  const result = (await build({
    ...config,
    configFile: false,
    logLevel: 'silent',
    define: { ...config.define, __ORACLE_3D__: 'true' },
    build: { ...config.build, write: false },
  })) as RollupOutput
  const chunks = result.output.filter((f) => f.type === 'chunk')
  const entry = chunks.find((f) => f.isEntry)!
  const eager = new Set<string>()
  const follow = (file: string) => {
    if (eager.has(file)) return
    eager.add(file)
    chunks.find((f) => f.fileName === file)?.imports.forEach(follow)
  }
  follow(entry.fileName)
  for (const file of eager) expect(Object.keys(chunks.find((f) => f.fileName === file)!.modules).some(isThree), file).toBe(false)

  const three = chunks.filter((f) => Object.keys(f.modules).some(isThree))
  expect(three.map((f) => f.name)).toEqual(['three'])
  // only three.js in it, and the scene loads it
  expect(Object.keys(three[0].modules).every(isThree)).toBe(true)
  const scene = chunks.find((f) => Object.keys(f.modules).some((id) => id.endsWith('/src/components/oracle/scene/tableScene.ts')))!
  expect(scene.imports).toContain(three[0].fileName)

  const sw = result.output.find((f) => f.fileName === 'sw.js')!
  if (sw.type !== 'asset') throw new Error('Missing worker output')
  const precache = JSON.parse(/const PRECACHE = (\[[\s\S]*?\])/.exec(String(sw.source))![1]) as string[]
  expect(precache).toContain(three[0].fileName)
  expect(precache).toContain(scene.fileName)
}, 90_000)
