// Vite plugin for the preview build (CHRONIQ_CHANNEL=dev, vite.config.ts): the next release as it
// stands, served from dev/ under the site for checking before it goes out. It says so in the tab's
// title and in a small mark in a corner, and asks search engines to leave it out.
import type { Plugin } from 'vite'

const MARK_STYLE = [
  'position:fixed', 'left:6px', 'bottom:6px', 'z-index:1000', 'pointer-events:none',
  'padding:1px 7px', 'border-radius:999px', 'font:600 11px/1.6 system-ui,sans-serif', 'letter-spacing:0.08em',
  'color:#fff', 'background:rgb(196 92 62 / 0.85)', 'opacity:0.85',
].join(';')

export function previewMarks(): Plugin {
  return {
    name: 'chroniq-preview-marks',
    transformIndexHtml(html) {
      return html
        .replace(/<title>/, '<title>[预览] ')
        .replace(/(<meta name="apple-mobile-web-app-title" content=")/, '$1预览·')
        .replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>')
        .replace('</body>', `    <div class="preview-mark" style="${MARK_STYLE}" title="预览版：下一版发布前的样子，不是正式站">预览 DEV</div>\n  </body>`)
    },
  }
}
