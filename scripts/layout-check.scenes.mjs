// Scene table for the layout check in docs/DESIGN.md (「截图检查」): frontend-verification's layout-check.mjs
//   node <frontend-verification>/scripts/layout-check.mjs --config scripts/layout-check.scenes.mjs --wait 1500
// Needs a running dev server (BASE, default http://127.0.0.1:5199/). SET=plain checks the pages outside 天书's
// realm (天象, 观月, 太阳系 in light and dark; 问事, always dark, in dark); by default the 天书 pages, always dark.
// Each scene's URL carries ?p=<page>&full=on|off&lang=zh|en; init seeds the storage from it before the app runs.
const base = process.env.BASE || 'http://127.0.0.1:5199/'
const plainSet = process.env.SET === 'plain'
const pages = plainSet ? ['sky', 'moon', 'solar', 'oracle'] : ['today', 'calendar', 'bazi', 'ziwei', 'qizheng', 'star', 'timeline']
const charts = ['bazi', 'ziwei', 'qizheng', 'star']
// wait for the loading screen to go (问事 loads the 周易 text first) and the page to be drawn
const steps = async (p) => p.waitFor('!!(!document.getElementById("splash") && !document.querySelector(".splash") && document.querySelector("main, section"))', 20000)
const scenes = {}
for (const p of pages) {
  scenes[charts.includes(p) ? `${p}-简洁` : p] = { url: `?p=${p}&full=off&lang=zh`, steps }
  if (charts.includes(p)) scenes[`${p}-详细`] = { url: `?p=${p}&full=on&lang=zh`, steps }
}
// 问事 is a table at night whatever the setting (RFC-oracle-3d, decision H)
if (plainSet) scenes.oracle.themes = ['dark']
// 梅花 on the same table (RFC-oracle-lab §3): cast by this moment, laid at once (reduced motion), the
// result open. Which hexagram comes out moves with the clock, like the 天象 page's star names
const meihua = async (p) => {
  await steps(p)
  await p.waitFor('!!document.querySelector(".o3-mh-in .o3-toss") && !document.querySelector(".o3-mh-in .o3-toss").disabled', 20000)
  await p.click('.o3-mh-in .o3-toss')
  await p.waitFor('!!document.querySelector(".o3.done")', 15000)
}
if (plainSet) scenes['oracle-梅花'] = { url: '?p=oracle&full=off&lang=zh&sys=meihua', steps: meihua, themes: ['dark'] }
// 小六壬 the same way: counted by this moment, the result open
if (plainSet) scenes['oracle-六壬'] = { url: '?p=oracle&full=off&lang=zh&sys=liuren', steps: meihua, themes: ['dark'] }
if (plainSet) scenes['oracle-小六壬'] = { url: '?p=oracle&full=off&lang=zh&sys=xiaoliuren', steps: meihua, themes: ['dark'] }
if (!plainSet) scenes['bazi-简洁-en'] = { url: '?p=bazi&full=off&lang=en', steps }
// The 解读 drawer open: on a wide screen the page moves left for it, and 一幕一屏 must still hold
const drawer = async (p) => {
  await steps(p)
  await p.click('.right-drawer-handle')
  await p.sleep(600)
}
// At half (the default, docs/rfc/RFC-ai-followup.md §2) and full, which lies over the page
if (!plainSet) {
  for (const p of ['bazi', 'star']) scenes[`${p}-简洁-解读`] = { url: `?p=${p}&full=off&lang=zh`, steps: drawer }
  scenes['bazi-详细-解读'] = { url: '?p=bazi&full=on&lang=zh', steps: drawer }
  scenes['bazi-简洁-解读全屏'] = { url: '?p=bazi&full=off&lang=zh&w=full', steps: drawer }
}

export default {
  setup: async () => ({ base, close: async () => {} }),
  // The checker emulates reduced motion by default, so 起盘 (useCasting) shows its last stage at once.
  // The demo chart is the one docs/screenshots.md uses.
  init: ({ theme }) => `(() => {
    const q = new URLSearchParams(location.search)
    sessionStorage.setItem('chroniq-page', q.get('p') || 'calendar')
    localStorage.setItem('chroniq-chart-full', q.get('full') || 'off')
    localStorage.setItem('chroniq-ai-drawer-width', q.get('w') || 'half')
    localStorage.setItem('chroniq-settings', JSON.stringify({ language: q.get('lang') || 'zh', theme: '${theme}', sound: 'off' }))
    if (q.get('sys')) localStorage.setItem('chroniq.oracleSystem', q.get('sys'))
    localStorage.setItem('chroniq-bazi-last', JSON.stringify({ year: 1990, month: 5, day: 15, hour: 22, minute: 30, gender: 1 }))
  })()`,
  scenes,
  // 一幕一屏's three screens (docs/development.md), and a phone
  sizes: ['1440x900', '1440x780', '1536x730', '390x844'],
  themes: plainSet ? ['light', 'dark'] : ['dark'],
  // Meant to be there; why each one, in docs/DESIGN.md「截图检查」
  ignore: [
    '.bz-ink', '.tl-ink', '.birth-sky', '.splash', '#splash',
    'spill:.star-wheel', 'under:.page-nav', 'small:.foot-sep',
    // 星盘: the ring's words are drawn to the wheel's scale (12px and up on a wide screen), and the Latin
    // labels (SOL, IGNIS…) are engraving, not words to read (DESIGN.md L1, 2026-12-10)
    'small:.star-wheel text', 'small:.st-light i', 'small:.sa-el i', 'small:.st-motto',
    // Each page's motto, faint by design: decoration, never content, only on a wide screen (L2)
    'low:.bz-note', 'low:.zw-motto', 'low:.td-hou', 'low:.st-motto',
    // 八字 dial: 「相冲」 and the other link names sit on a 3.2px dark stroke (paint-order: stroke), which the
    // checker does not see; it measures them against the lit dial behind the stroke
    'low:.bd-link-name',
    // Faint on purpose, so the eye skips them (user, 2026-12-19): 日历's days of the next and last month,
    // 紫微's palaces outside the lit 三方四正 (the 命宫's by default in the 一幕) or 格局, and 星盘's element with
    // no planet in it
    'low:.day.out', 'low:.zw-wheel.sf-on .zw-sector:not(.sf-self, .sf-opposite, .sf-trine)',
    'low:.zw-wheel.pt-on .zw-sector:not(.lit)', 'low:.sa-el.none',
    // The 穹顶 (the phone's first view of 天象) is a window on a sky that goes on past the screen:
    // a name half past its edge is cut as a star there is
    'off:canvas.sky-dome',
  ],
}
