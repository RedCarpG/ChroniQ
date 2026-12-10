// 掉帧保护 (RFC-oracle-3d §14, S5-2): a machine that cannot keep the table drawn smoothly gets a still
// candle and still smoke, so it no longer draws every frame. Fed each frame's interval (in seconds,
// unclamped); answers true once, when the usual frame (the median) over `span` seconds running, and
// at least `count` frames, is slower than `limit`. The median of enough frames, not the average: while
// the page loads (the 周易's text, the fonts) the page can stall for a second or more even on a fast
// machine, and one such frame alone filled a two-second window. The first `warmup` seconds are not
// counted at all: shaders compile, textures upload, and in software GL the first frames run slow.
export function frameGuard({ limit = 0.04, span = 2, count = 20, warmup = 2 } = {}) {
  let seen = 0
  let sum = 0
  let frames: number[] = []
  let tripped = false
  return (dt: number): boolean => {
    if (tripped || !(dt >= 0)) return false
    seen += dt
    if (seen <= warmup) return false
    frames.push(dt)
    sum += dt
    if (sum < span || frames.length < count) return false
    const sorted = frames.sort((a, b) => a - b)
    tripped = sorted[sorted.length >> 1] > limit
    frames = []
    sum = 0
    return tripped
  }
}
