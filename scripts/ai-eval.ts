// Offline eval of AI 解读 (docs/ai-evals.md). Not run in CI: it can call a model, and its answers are
// not committed.
//
//   npm run ai-eval -- render --out <dir>            write each web case's prompt (system + first message)
//   npm run ai-eval -- call   --out <dir> [--case id] [--model claude-opus-5-5] [--runs n]
//                                                      ask Claude (ANTHROPIC_API_KEY) and write answer-<n>.md
//   npm run ai-eval -- render --out <dir> --layered  the 分步推演 instead: for each case, layered/system.md
//                                                      and layered/layer-<i>.md, one request per layer
//   npm run ai-eval -- conclude --out <dir>          (layered) once layer-<i>-<n>.answer.md are there: check
//                                                      each, write layer-<i>-<n>.retry.md for those that fail,
//                                                      and conclusion-<n>.md from that run's 小结
//   npm run ai-eval -- assemble --out <dir>          (layered) once conclusion-<n>.answer.md are there:
//                                                      answer-<n>.md = 结论 + the layers (a retry answer where
//                                                      there is one), and layered/check.md: pass rates, sizes
//   npm run ai-eval -- score  --out <dir>            run the program checks on every answer-<n>.md, write
//                                                      judge-<n>.prompt.md for the LLM rubric, and print
//                                                      (and write scores.md) the table, with judge-<n>.json
//                                                      scores folded in where they are there
//   npm run ai-eval -- pick-render --out <dir>       the 择日 cases: <dir>/<case>/input.md (system + the pick
//                                                      request) and picks.md (what the program picked)
//   npm run ai-eval -- pick-score --out <dir>        check each answer-<n>.md (P14 and the rest of the 择日
//                                                      check) and whether the runs recommend the same days;
//                                                      prints and writes pick-scores.md
//
// <dir>/<case>/ holds input.md (what the model was given: the web prompt, or for a skill case the
// chart script's output), meta.json (question, aspect, uncovered, runs), answer-<n>.md, judge-<n>.json.
// Skill cases are scored the same way once a run's input.md, meta.json and answers are put there.

import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { CHECKS, checkAnswer, checkConsistency, weighted, type CaseMeta, type CheckResult } from './ai-eval-checks'
import { PICK_CASES, RUBRIC, SYSTEM, WEB_CASES, firstMessage, focusOf, pickOf, stepsOf } from './ai-eval-cases'
import { datesIn } from '../src/lib/pickDays'
import { conclusionLead, conclusionRequest, favorSets, layerRequest, leadOf, noteOf } from '../src/lib/reading/requests'
import { readingRules } from '../src/lib/reading/rules'
import { retryNote, verifyLayer } from '../src/lib/reading/verify'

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

const layered = args.includes('--layered')

function render() {
  for (const c of WEB_CASES) {
    const dir = join(out!, c.id)
    mkdirSync(dir, { recursive: true })
    const steps = stepsOf(c)
    const focus = focusOf(c)
    const ask = { question: c.question, chartText: c.build.chartText(), extra: c.build.extra?.(focus) }
    const lead = steps.when.kind !== 'natal' || c.question ? conclusionLead(steps) : undefined
    const meta: Meta = { id: c.id, about: `${c.page}｜${c.about}`, runs: c.runs, question: c.question, aspect: c.aspect, uncovered: c.uncovered, lead, favor: favorSets(steps) }
    writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
    if (!layered) {
      writeFileSync(join(dir, 'input.md'), `=== SYSTEM ===\n${SYSTEM}\n\n=== USER ===\n${firstMessage(c)}\n`)
      continue
    }
    const ldir = join(dir, 'layered')
    mkdirSync(ldir, { recursive: true })
    writeFileSync(join(ldir, 'system.md'), readingRules('zh') + '\n')
    steps.layers.forEach((_, i) => writeFileSync(join(ldir, `layer-${i}.md`), layerRequest(steps, i, ask) + '\n'))
    // What the checks read as the input: every layer request (the 依据 they gave)
    writeFileSync(join(dir, 'input.md'), steps.layers.map((_, i) => layerRequest(steps, i, ask)).join('\n\n'))
  }
  console.log(`写好了 ${WEB_CASES.length} 个网页用例${layered ? '（分层）' : ''}：${out}`)
}

const caseOf = (id: string) => WEB_CASES.find((w) => w.id === id)!
const askOf = (id: string) => {
  const c = caseOf(id)
  return { question: c.question, chartText: c.build.chartText(), extra: c.build.extra?.(focusOf(c)) }
}
const answerOf = (ldir: string, i: number, n: number) => {
  const retry = join(ldir, `layer-${i}-${n}.retry.answer.md`)
  return existsSync(retry) ? read(retry) : read(join(ldir, `layer-${i}-${n}.answer.md`))
}

/** (layered) check each layer of each run; write the re-run requests and the 结论 requests */
function conclude() {
  for (const id of caseDirs()) {
    const ldir = join(out!, id, 'layered')
    if (!existsSync(ldir)) continue
    const meta: Meta = JSON.parse(read(join(out!, id, 'meta.json')))
    const steps = stepsOf(caseOf(id))
    const ask = askOf(id)
    for (let n = 1; n <= meta.runs; n++) {
      const notes = steps.layers.map((_, i) => {
        const request = layerRequest(steps, i, ask)
        const f = join(ldir, `layer-${i}-${n}.answer.md`)
        if (!existsSync(f)) return undefined
        const check = verifyLayer(request, read(f), { lead: leadOf(steps, i), favor: favorSets(steps) })
        if (!check.passed && !check.onlyAbsolutes) writeFileSync(join(ldir, `layer-${i}-${n}.retry.md`), `${request}\n\n${retryNote(check)}\n`)
        return noteOf(answerOf(ldir, i, n))
      })
      if (steps.when.kind !== 'natal' || ask.question) writeFileSync(join(ldir, `conclusion-${n}.md`), conclusionRequest(steps, notes, ask) + '\n')
    }
  }
  console.log('写好了需要重推的层和结论请求')
}

/** (layered) put each run together as answer-<n>.md and count the checks and sizes */
function assemble() {
  for (const id of caseDirs()) {
    const ldir = join(out!, id, 'layered')
    if (!existsSync(ldir)) continue
    const meta: Meta = JSON.parse(read(join(out!, id, 'meta.json')))
    const steps = stepsOf(caseOf(id))
    const ask = askOf(id)
    let first = 0
    let after = 0
    let total = 0
    let chars = 0
    const system = read(join(ldir, 'system.md')).length
    for (let n = 1; n <= meta.runs; n++) {
      const parts: string[] = []
      steps.layers.forEach((l, i) => {
        const request = layerRequest(steps, i, ask)
        const f = join(ldir, `layer-${i}-${n}.answer.md`)
        if (!existsSync(f)) return
        const expected = { lead: leadOf(steps, i), favor: favorSets(steps) }
        total++
        const once = verifyLayer(request, read(f), expected)
        const final = verifyLayer(request, answerOf(ldir, i, n), expected)
        if (once.passed) first++
        if (final.passed) after++
        chars += system + request.length + read(f).length
        if (existsSync(join(ldir, `layer-${i}-${n}.retry.answer.md`))) chars += system + request.length + answerOf(ldir, i, n).length
        parts.push(`## ${'①②③④⑤'[i]} ${l.kind === '本命' ? '本命' : l.label}\n\n${answerOf(ldir, i, n).trim()}`)
      })
      const cf = join(ldir, `conclusion-${n}.answer.md`)
      const conclusion = existsSync(cf) ? read(cf).trim() : ''
      if (conclusion) {
        total++
        const req = read(join(ldir, `conclusion-${n}.md`))
        const c = verifyLayer(req, conclusion, { lead: conclusionLead(steps), favor: favorSets(steps) })
        if (c.passed) (first++, after++)
        chars += system + req.length + conclusion.length
      }
      writeFileSync(join(out!, id, `answer-${n}.md`), [conclusion, ...parts].filter(Boolean).join('\n\n') + '\n')
    }
    const pctOf = (x: number) => (total ? Math.round((x / total) * 100) : 0)
    writeFileSync(join(ldir, 'check.md'), `核对：首次通过 ${first}/${total}（${pctOf(first)}%），重推后 ${after}/${total}（${pctOf(after)}%）\n每次问答的字数（系统提示 + 请求 + 回答，含重推，按 ${meta.runs} 次平均）：${Math.round(chars / meta.runs)}\n`)
  }
  console.log('拼好了每次的回答，见各用例 layered/check.md')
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
      // (layered) the 结论 request gives the 流月 too, so the answer is checked against it as well
      const conclusion = join(dir, 'layered', `conclusion-${n}.md`)
      // (skill) each run is checked against what its own script runs printed
      const own = join(dir, `run-${n}-input.md`)
      const base = existsSync(own) ? read(own) : input
      const given = existsSync(conclusion) ? `${base}\n\n${read(conclusion)}` : base
      const res: CheckResult[] = checkAnswer(given, answer, meta)
      writeFileSync(join(dir, `judge-${n}.prompt.md`), judgePrompt(meta, given, answer))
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
      rows.push(`| ${id}${answers.length > 1 ? ` #${n}` : ''} | ${CHECKS.filter((c) => c.id !== 'P10').map((c) => pct(res.find((r) => r.id === c.id)?.score ?? null)).join(' | ')} | ${prog} | ${llm.map(pct).join(' | ')} | ${lscore ?? '–'} |`)
      for (const r of res) if (r.score !== null && r.score < 1) notes.push(`- ${id} #${n} ${r.id}：${r.detail}`)
      if (typeof judged.notes === 'string') notes.push(`- ${id} #${n} LLM：${judged.notes}`)
    })
    if (answers.length > 1) {
      const c = checkConsistency(answers, !!meta.lead)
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

/** 择日: write each case's request and the program's picks */
function pickRender() {
  for (const c of PICK_CASES) {
    const dir = join(out!, c.id)
    mkdirSync(dir, { recursive: true })
    const { ask } = pickOf(c)
    writeFileSync(join(dir, 'input.md'), `=== SYSTEM ===\n${SYSTEM}\n\n=== USER ===\n${ask.request}\n`)
    const md = (d: { date: { month: number; day: number } }) => `${d.date.month}月${d.date.day}日`
    writeFileSync(join(dir, 'picks.md'), `${c.about}\n较好：${ask.result.best.map(md).join('、')}\n要避开：${ask.result.avoid.map(md).join('、')}\n`)
  }
  console.log(`写好了 ${PICK_CASES.length} 个择日用例：${out}`)
}

/** 择日: the check on every answer, and whether the runs agree on the days */
function pickScore() {
  const key = (d: { month: number; day: number }) => `${d.month}-${d.day}`
  const rows: string[] = []
  for (const c of PICK_CASES) {
    const dir = join(out!, c.id)
    if (!existsSync(dir)) continue
    const { ask } = pickOf(c)
    const best = new Set(ask.result.best.map((d) => key(d.date)))
    const recs: string[] = []
    for (const f of answersOf(dir)) {
      const answer = read(join(dir, f))
      const v = ask.check(answer)
      const lead = answer.trim().split('\n')[0]
      const good = datesIn(lead.split(/避开|避免|不宜/)[0]).map((d) => d.key)
      recs.push(good.join('、'))
      const inBest = good.length > 0 && good.every((g) => best.has(g))
      rows.push(`| ${c.id} | ${f} | ${v.passed ? '过' : '没过'} | ${good.join('、') || '–'} | ${inBest ? '是' : '否'} | ${v.problems.map((p) => `${p.id}：${p.detail}`).join('；') || '–'} |`)
    }
    rows.push(`| ${c.id} | 三次一致 | | ${new Set(recs).size === 1 ? '一致' : '不一致'} | 程序挑的：${[...best].join('、')} | |`)
  }
  const text = ['| 用例 | 回答 | 核对 | 推荐的日子 | 都在程序挑的里 | 问题 |', '|---|---|---|---|---|---|', ...rows].join('\n')
  writeFileSync(join(out!, 'pick-scores.md'), text + '\n')
  console.log(text)
}

if (cmd === 'render') render()
else if (cmd === 'conclude') conclude()
else if (cmd === 'assemble') assemble()
else if (cmd === 'call') await call()
else if (cmd === 'score') score()
else if (cmd === 'pick-render') pickRender()
else if (cmd === 'pick-score') pickScore()
else {
  console.error(`不认识的命令：${cmd}`)
  process.exit(2)
}
