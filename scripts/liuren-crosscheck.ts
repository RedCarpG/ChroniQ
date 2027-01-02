// 大六壬 cross-check (docs/rfc/RFC-daliuren.md §7): writes all 720 課 of this engine as JSON, and
// compares them with a reference file of the same shape made by another implementation.
//
//   npx vite-node scripts/liuren-crosscheck.ts -- --write <dir>/ours.json
//   npx vite-node scripts/liuren-crosscheck.ts -- --compare <dir>/ours.json <dir>/theirs.json
//
// The reference is made outside this repository (mingpan, kinliuren…), in a scratch directory, and is
// never committed: running those packages needs the user's go-ahead (2026-12-10: pending). Shape: an
// array of { day: '甲子', shift: 0–11 (月將 − 占時), lessons: ['卯甲', …], chain: ['辰', '巳', '午'], gate: '贼克' }.
import { readFileSync, writeFileSync } from 'node:fs'
import { BRANCHES, DEFAULT_LIUREN_SCHOOLS, liurenChart, STEMS } from '../src/lib/oracle/liuren'

interface Row {
  day: string
  shift: number
  lessons: string[]
  chain: string[]
  gate: string
}

function ours(): Row[] {
  const rows: Row[] = []
  for (let n = 0; n < 60; n++)
    for (let shift = 0; shift < 12; shift++) {
      const c = liurenChart(n % 10, n % 12, shift, 0, DEFAULT_LIUREN_SCHOOLS)
      rows.push({ day: `${STEMS[n % 10]}${BRANCHES[n % 12]}`, shift, lessons: c.lessons.map((l) => `${l.upper}${l.lower}`), chain: c.transmissions.map((t) => t.branch), gate: c.gate })
    }
  return rows
}

const [mode, a, b] = process.argv.slice(2).filter((x) => x !== '--')
if (mode === '--write') {
  writeFileSync(a, JSON.stringify(ours(), null, 1))
  console.log(`720 課 written to ${a}`)
} else if (mode === '--compare') {
  const mine: Row[] = JSON.parse(readFileSync(a, 'utf8'))
  const theirs: Row[] = JSON.parse(readFileSync(b, 'utf8'))
  const key = (r: Row) => `${r.day}/${r.shift}`
  const other = new Map(theirs.map((r) => [key(r), r]))
  let lessons = 0
  let chains = 0
  const diffs: string[] = []
  for (const r of mine) {
    const o = other.get(key(r))
    if (!o) continue
    if (o.lessons.join() !== r.lessons.join()) lessons++
    if (o.chain.join() !== r.chain.join()) {
      chains++
      diffs.push(`${key(r)} ${r.gate} ours ${r.chain.join('')} theirs ${o.chain.join('')} (${o.gate})`)
    }
  }
  console.log(`compared ${mine.length}: lessons differ ${lessons}, 三傳 differ ${chains}`)
  for (const d of diffs) console.log(d)
} else {
  console.log('usage: --write <ours.json> | --compare <ours.json> <theirs.json>')
}
