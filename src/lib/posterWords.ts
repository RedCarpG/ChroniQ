// The words under a poster's picture, and its signature: one setting for 生辰星空海报 and the 月相海报,
// so that the two read as a set.
const GOLD = '#d8bf8c'
const TITLE_FONT = '"Cormorant Garamond", "Noto Serif SC", "Songti SC", "STSong", serif'
/** For words with figures: the Chinese face first (Cormorant's figures are old-style) */
export const FIGURES_FONT = '"Noto Serif SC", "Songti SC", "STSong", serif'

export interface PosterWords {
  title: string
  /** Under the rule, a line each; empty ones are left out */
  lines: string[]
  /** A smaller, fainter line under them */
  note?: string
}

/** Title, rule, lines and signature, centred on a poster `width` by `height` */
export function drawPosterWords(ctx: CanvasRenderingContext2D, width: number, height: number, words: PosterWords) {
  const cx = width / 2
  const room = width - 120
  ctx.save()
  ctx.globalAlpha = 1
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#f1ead9'
  // A title with figures (a date) in the Chinese face, or its figures would hang below the line
  ctx.font = `600 60px ${/\d/.test(words.title) ? FIGURES_FONT : TITLE_FONT}`
  ctx.fillText(words.title, cx, 1250, room)
  ctx.fillStyle = GOLD
  ctx.fillRect(cx - 60, 1282, 120, 1.5)
  ctx.font = `600 30px ${FIGURES_FONT}`
  ctx.fillStyle = '#e9e5da'
  let y = 1336
  for (const line of words.lines.filter(Boolean)) {
    ctx.fillText(line, cx, y, room)
    y += 46
  }
  if (words.note) {
    ctx.font = `600 21px ${FIGURES_FONT}`
    ctx.fillStyle = 'rgb(233 229 218 / 0.6)'
    ctx.fillText(words.note, cx, y + 2, room)
  }
  ctx.font = `600 21px ${FIGURES_FONT}`
  ctx.fillStyle = 'rgb(216 191 140 / 0.75)'
  ctx.fillText('星曆 ChroniQ · redcarpg.github.io/ChroniQ', cx, height - 44)
  ctx.restore()
}
