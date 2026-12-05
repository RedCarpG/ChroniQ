// Offline eval of AI 解读 (docs/ai-evals.md). Not run in CI: it can call a model, and its answers are
// not committed.
//
//   npm run ai-eval -- render --out <dir>            write each web case's prompt (system + first message)
//   npm run ai-eval -- call   --out <dir> [--case id] [--model claude-opus-5-5] [--runs n]
//                                                      ask Claude (ANTHROPIC_API_KEY) and write answer-<n>.md
//   npm run ai-eval -- score  --out <dir>            run the program checks on every answer-<n>.md, write
//                                                      judge-<n>.prompt.md for the LLM rubric, and print
//                                                      (and write scores.md) the table, with judge-<n>.json
//                                                      scores folded in where they are there
//
// <dir>/<case>/ holds input.md (what the model was given: the web prompt, or for a skill case the
// chart script's output), meta.json (question, aspect, uncovered, runs), answer-<n>.md, judge-<n>.json.
// Skill cases are scored the same way once a run's input.md, meta.json and answers are put there.

import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { CHECKS, checkAnswer, checkConsistency, weighted, type CaseMeta, type CheckResult } from './ai-eval-checks'
import { RUBRIC, SYSTEM, WEB_CASES, firstMessage } from './ai-eval-cases'

interface Meta extends CaseMeta {
  id: string
  about?: string
  runs: number
}

const args = process.argv.slice(2).filter((a) => a !== '--')
const cmd = args[0]
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}
const out = opt('out')
if (!cmd || !out) {
  console.error('用法：npm run ai-eval -- <render|call|score> --out <目录> [--case id] [--model id] [--runs n]')
  process.exit(2)
}

const read = (p: string) => readFileSync(p, 'utf8')
const caseDirs = () =>
  readdirSync(out, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(out, d.name, 'meta.json')))
    .map((d) => d.name)
    .filter((id) => !opt('case') || id === opt('case'))
    .sort()
const answersOf = (dir: string) =>
  readdirSync(dir)
    .filter((f) => /^answer-\d+\.md$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))

function render() {
  for (const c of WEB_CASES) {
    const dir = join(out!, c.id)
    mkdirSync(dir, { recursive: true })
    const first = firstMessage(c)
    writeFileSync(join(dir, 'input.md'), `=== SYSTEM ===\n${SYSTEM}\n\n=== USER ===\n${first}\n`)
    const meta: Meta = { id: c.id, about: `${c.page}｜${c.about}`, runs: c.runs, question: c.question, aspect: c.aspect, uncovered: c.uncovered }
    writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
  }
  console.log(`写好了 ${WEB_CASES.length} 个网页用例：${out}`)
}

async function call() {
  const { streamAnswer } = await import('../src/ai/stream')
  const { DEFAULT_AI } = await import('../src/ai/settings')
  const apiKey = process.env.ANTHROPIC_API_KEY ?? ''
  if (!apiKey) {
    console.error('没有 ANTHROPIC_API_KEY。没有 key 时，按 docs/ai-evals.md 用 Claude Code 子代理扮模型，把回答写成 answer-<n>.md。')
    process.exit(2)
  }
  const settings = { ...DEFAULT_AI, provider: 'anthropic' as const, anthropic: { apiKey, model: opt('model') ?? DEFAULT_AI.anthropic.model } }
  for (const id of caseDirs()) {
    const c = WEB_CASES.find((w) => w.id === id)
    if (!c) continue // a skill case: its answers come from claude plugin eval or a subagent
    const meta: Meta = JSON.parse(read(join(out!, id, 'meta.json')))
    const runs = Number(opt('runs') ?? meta.runs)
    for (let n = 1; n <= runs; n++) {
      process.stdout.write(`${id} #${n} … `)
      const res = await streamAnswer(settings, SYSTEM, [{ role: 'user', content: firstMessage(c) }], () => {})
      writeFileSync(join(out!, id, `answer-${n}.md`), res.text)
      console.log(res.cut ? '（被截断）' : `${res.text.length} 字`)
    }
  }
}

/** What the LLM judge is asked for one answer */
function judgePrompt(meta: Meta, input: string, answer: string): string {
  return [
    '你是 ChroniQ「AI 解读」的评分员。下面是程序交给模型的输入、用户的问题和模型的回答。',
    '按每一条评分项打分：1 = 做到，0.5 = 部分做到，0 = 没做到，null = 不适用。只看回答本身，不评价命理观点对错。',
    '输出一个 JSON 对象，键是评分项编号，值是分数；再加一个 "notes" 键，用一两句中文写主要扣分点。只输出 JSON。',
    '',
    '## 评分项',
    ...RUBRIC.map((r) => `- ${r.id}（权重 ${r.weight}）：${r.text}`),
    '',
    `## 用户的问题\n${meta.question ?? '（没有提问，要完整解读）'}`,
    meta.aspect ? `问的方面：${meta.aspect}` : '',
    '',
    '## 输入（节选，完整的见 input.md）',
    input.length > 6000 ? `${input.slice(0, 6000)}\n…` : input,
    '',
    '## 回答',
    answer,
  ].join('\n')
}

const pct = (x: number | null) => (x === null ? '–' : `${Math.round(x * 100)}`)

function score() {
  const rows: string[] = []
  const notes: string[] = []
  const totals: Record<string, number[]> = {}
  const add = (k: string, v: number | null) => v !== null && (totals[k] ??= []).push(v)
  for (const id of caseDirs()) {
    const dir = join(out!, id)
    const meta: Meta = JSON.parse(read(join(dir, 'meta.json')))
    const input = read(join(dir, 'input.md'))
    const files = answersOf(dir)
    if (!files.length) {
      rows.push(`| ${id} | – | 没有回答 |`)
      continue
    }
    const answers = files.map((f) => read(join(dir, f)))
    answers.forEach((answer, i) => {
      const n = i + 1
      const res: CheckResult[] = checkAnswer(input, answer, meta)
      writeFileSync(join(dir, `judge-${n}.prompt.md`), judgePrompt(meta, input, answer))
      const judgeFile = join(dir, `judge-${n}.json`)
      const judged: Record<string, number | null | string> = existsSync(judgeFile) ? JSON.parse(read(judgeFile)) : {}
      const llm = RUBRIC.map((r) => (typeof judged[r.id] === 'number' ? (judged[r.id] as number) : null))
      const prog = weighted(res)
      let lsum = 0
      let lw = 0
      RUBRIC.forEach((r, k) => {
        if (llm[k] !== null) {
          lsum += llm[k]! * r.weight
          lw += r.weight
        }
      })
      const lscore = lw ? Math.round((lsum / lw) * 100) : null
      res.forEach((r) => add(r.id, r.score))
      RUBRIC.forEach((r, k) => add(r.id, llm[k]))
      add('程序', prog / 100)
      if (lscore !== null) add('LLM', lscore / 100)
      rows.push(`| ${id}${answers.length > 1 ? ` #${n}` : ''} | ${res.map((r) => pct(r.score)).join(' | ')} | ${prog} | ${llm.map(pct).join(' | ')} | ${lscore ?? '–'} |`)
      for (const r of res) if (r.score !== null && r.score < 1) notes.push(`- ${id} #${n} ${r.id}：${r.detail}`)
      if (typeof judged.notes === 'string') notes.push(`- ${id} #${n} LLM：${judged.notes}`)
    })
    if (answers.length > 1) {
      const c = checkConsistency(answers)
      add('P10', c.score)
      const lc = existsSync(join(dir, 'judge-consistency.json')) ? JSON.parse(read(join(dir, 'judge-consistency.json'))) : null
      if (lc && typeof lc.L6 === 'number') add('L6', lc.L6)
      notes.push(`- ${id} P10 一致性 ${pct(c.score)}：${c.detail}${lc ? `；L6 ${pct(lc.L6)}：${lc.notes ?? ''}` : ''}`)
    }
  }
  const head = `| 用例 | ${CHECKS.filter((c) => c.id !== 'P10').map((c) => c.id).join(' | ')} | 程序分 | ${RUBRIC.map((r) => r.id).join(' | ')} | LLM 分 |`
  const sep = `|${'---|'.repeat(CHECKS.length - 1 + RUBRIC.length + 3)}`
  const avg = (k: string) => (totals[k]?.length ? `${Math.round((totals[k].reduce((a, b) => a + b, 0) / totals[k].length) * 100)}` : '–')
  const mean = `| **平均** | ${CHECKS.filter((c) => c.id !== 'P10').map((c) => avg(c.id)).join(' | ')} | ${avg('程序')} | ${RUBRIC.map((r) => avg(r.id)).join(' | ')} | ${avg('LLM')} |`
  const text = [
    head,
    sep,
    ...rows,
    mean,
    '',
    `一致性：P10 ${avg('P10')}，L6 ${avg('L6')}（只算跑了多次的用例）`,
    '',
    '扣分：',
    ...notes,
  ].join('\n')
  writeFileSync(join(out!, 'scores.md'), text + '\n')
  console.log(text)
}

if (cmd === 'render') render()
else if (cmd === 'call') await call()
else if (cmd === 'score') score()
else {
  console.error(`不认识的命令：${cmd}`)
  process.exit(2)
}
