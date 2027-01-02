// Vite plugin: writes sw.js into the build, precaching every emitted file and
// every file in public/. The cache name hashes that list (built files carry
// content hashes in their names), so each deploy that changes anything gets a
// fresh cache and the old one is dropped.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/** Large files only some need, not precached but cached when first fetched like any other: the 观月
 *  page's 2K and 4K colour maps, for a large Moon (offline, the page makes do with the 1K map), the 天象 and
 *  太阳系 and the 天书 pages' Milky Way map (1.6 MB; until it is fetched they draw their own Milky Way), and the slices
 *  of the titles' 思源宋体 and of 天书 八字's 站酷小薇, of which a page needs a few (offline, a slice not
 *  yet fetched falls back to a system serif) */
const ON_DEMAND = [/^assets\/lroc_color_2k-/, /^assets\/milkyway_2020_4k-/, /^assets\/lroc_color_4k-/, /^assets\/noto-serif-sc-/, /^assets\/zcool-xiaowei-/, /^assets\/ma-shan-zheng-/, /^assets\/cn2t-/]

/** `preview`: the build for dev/ (vite.config.ts), whose caches are kept apart from the release's (sw-template.js) */
export function serviceWorker({ preview = false } = {}): Plugin {
  return {
    name: 'chroniq-service-worker',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const publicDir = join(process.cwd(), 'public')
        // Every file in public/, in its folders too (the loading screen's fonts are in public/fonts)
        const publicFiles = (readdirSync(publicDir, { recursive: true }) as string[])
          .map((f) => f.split('\\').join('/'))
          .filter((f) => statSync(join(publicDir, f)).isFile())
          .sort()
        const built = Object.keys(bundle).filter((f) => !f.endsWith('.map')).sort()
        const hash = createHash('sha256')
        for (const f of built) {
          const item = bundle[f]
          hash.update(f).update(item.type === 'chunk' ? item.code : item.source)
        }
        const template = readFileSync(join(process.cwd(), 'scripts/sw-template.js'), 'utf8')
        hash.update(template)
        for (const f of publicFiles) hash.update(f).update(readFileSync(join(publicDir, f)))
        // og.jpg is the picture a shared link's preview shows: only link scrapers fetch it; the
        // subscribed calendars (scripts/feed.ts) are fetched by the phones' calendars, not the page
        const precache = ['./', ...built.filter((f) => f !== 'index.html' && !f.startsWith('calendar/') && !ON_DEMAND.some((re) => re.test(f))), ...publicFiles.filter((f) => f !== 'og.jpg')]
        const source = template
          .replace('__CACHE__', `chroniq-${preview ? 'dev-' : ''}${hash.digest('hex').slice(0, 12)}`)
          .replace('__PRECACHE__', JSON.stringify(precache, null, 2))
        this.emitFile({ type: 'asset', fileName: 'sw.js', source })
      },
    },
  }
}
