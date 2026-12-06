// Scene table for the layout check in docs/DESIGN.md (「截图检查」): frontend-verification's layout-check.mjs
//   node <frontend-verification>/scripts/layout-check.mjs --config scripts/layout-check.scenes.mjs --wait 1500
// Needs a running dev server (BASE, default http://127.0.0.1:5199/). SET=plain checks the pages outside 天书's
// realm (天象, 观月, 太阳系, 问事) in light and dark; by default the 天书 pages, which are always dark.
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
if (!plainSet) scenes['bazi-简洁-en'] = { url: '?p=bazi&full=off&lang=en', steps }

export default {
  setup: async () => ({ base, close: async () => {} }),
  // The checker has no reduced-motion switch: the media query is faked, so 起盘 (useCasting) shows its last
  // stage at once rather than being measured half lit. The demo chart is the one docs/screenshots.md uses.
  init: ({ theme }) => `(() => {
    const mm = window.matchMedia.bind(window)
    window.matchMedia = (m) => /prefers-reduced-motion:\\s*reduce/.test(m)
      ? { matches: true, media: m, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false } }
      : mm(m)
    const q = new URLSearchParams(location.search)
    sessionStorage.setItem('chroniq-page', q.get('p') || 'calendar')
    localStorage.setItem('chroniq-chart-full', q.get('full') || 'off')
    localStorage.setItem('chroniq-settings', JSON.stringify({ language: q.get('lang') || 'zh', theme: '${theme}', sound: 'off' }))
    localStorage.setItem('chroniq-bazi-last', JSON.stringify({ year: 1990, month: 5, day: 15, hour: 22, minute: 30, gender: 1 }))
  })()`,
  scenes,
  // 一幕一屏's three screens (docs/development.md), and a phone
  sizes: ['1440x900', '1440x780', '1536x730', '390x844'],
  themes: plainSet ? ['light', 'dark'] : ['dark'],
  // Meant to be there; why each one, in docs/DESIGN.md「截图检查」
  ignore: [
    '.bz-ink', '.tl-ink', '.birth-sky', '.splash', '#splash',
    'text:.bd-jiazi', 'text:.zodiac-name', 'spill:.star-wheel',
    'under:footer', 'under:.page-nav', 'small:.foot-sep',
  ],
}
