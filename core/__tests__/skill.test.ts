// The chart script of the skill mingli-chart-reading (core/skill): what it prints for what it is asked
// (run.ts, from the source), and the bundled scripts/chart.mjs the skill ships, run with node alone the
// way Claude runs it. Births here are made up.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { run, UsageError } from '../skill/mingli-chart-reading/scripts/run'
import { readingRulesMarkdown } from '../../src/lib/reading/rules'

const NOW = new Date('2026-11-10T12:00:00+08:00')
const BIRTH = ['--date', '1990-05-17', '--time', '10:30', '--gender', '男', '--place', '北京']
const chart = (...argv: string[]) => run(argv, NOW)
const fails = (argv: string[], message: RegExp) => {
  expect(() => run(argv, NOW)).toThrow(UsageError)
  expect(() => run(argv, NOW)).toThrow(message)
}

describe('the chart script', () => {
  it('casts a 八字 by 真太阳时 at the birthplace, with this year’s 岁运', () => {
    const text = chart('bazi', ...BIRTH)
    expect(text).toMatch(/^【八字】\n排盘依据：公历 1990-05-17 10:30 · 男 · 出生地 北京（39\.90°N 116\.41°E，Asia\/Shanghai）；八字、紫微按真太阳时排$/m)
    expect(text).toMatch(/^流派：晚子时日柱取日柱算当天；/m)
    // May 1990 was summer time in China (UTC+9): 真太阳时 takes it off
    expect(text).toContain('出生时北京实行夏令时（UTC+9）：真太阳时从世界时算起，已扣除夏令时。')
    expect(text).toContain('按真太阳时：1990年5月17日 09:19')
    expect(text).toContain('日主：壬水')
    expect(text).toMatch(/^受流派影响的结果：.+（三合类神煞查法）/m)
    expect(text).toContain('岁运（2026年）：')
    expect(text).toContain('流月（以节为界）：')
  })

  it('takes a 农历 birth, the clock time, several years and a day', () => {
    const text = chart('bazi', '--date', '1990-04-23', '--lunar', '--time', '10:30', '--gender', 'female', '--place', '北京', '--clock', '--year', '2026-2027', '--on', '2026-11-10')
    expect(text).toContain('排盘依据：公历 1990-05-17（农历 1990 年4月23日） 10:30 · 女')
    expect(text).toContain('八字、紫微按钟表时间排（--clock）')
    expect(text).toContain('本盘的日柱、时柱按钟表时间排，没有扣除夏令时的一小时')
    expect(text).not.toContain('按真太阳时：')
    expect(text.match(/^岁运（/gm)).toHaveLength(3)
    expect(text).toContain('岁运（2026年11月10日）：')
  })

  it('casts three pillars when the hour is unknown, and says what that leaves out', () => {
    const text = chart('bazi', '--date', '1990-05-06', '--time', 'unknown', '--gender', '女')
    expect(text).toContain('排盘依据：公历 1990-05-06 时辰不详 · 女 · 没有给出生地')
    expect(text).toContain('时辰不详：只排年、月、日三柱')
    expect(text).toMatch(/交立夏：出生在交节之前为 月柱庚辰，之后为 月柱辛巳/)
    expect(text).not.toMatch(/^ {2}时柱/m)
    expect(text).toContain('命宫 （缺时辰，不排）')
    expect(text).toMatch(/^五行个数：(\S\d ){4}\S\d$/m)
    // Three pillars, six characters
    const counts = /^五行个数：(.+)$/m.exec(text)![1].match(/\d/g)!.map(Number)
    expect(counts.reduce((a, b) => a + b)).toBe(6)
  })

  it('sets the year and month against the 节 by the actual moment, unless asked otherwise', () => {
    const born = ['--date', '1995-02-04', '--time', '06:15', '--gender', 'male', '--place', '多伦多']
    const instant = chart('bazi', ...born)
    expect(instant).toMatch(/交节对照取按实际时刻$/m)
    expect(instant).toMatch(/^ {2}年柱 乙亥：/m)
    expect(instant).toContain('若把真太阳时 1995年2月4日 05:43 直接和北京时间的交节时刻比（等于直接查北京时间的万年历）')
    const local = chart('bazi', ...born, '--school', 'bazi.jie=local')
    expect(local).toMatch(/交节对照取按排盘时间（非默认）$/m)
    expect(local).toMatch(/^ {2}年柱 甲戌：/m)
  })

  it('refuses a time daylight saving skipped, and notes one that came twice', () => {
    fails(['bazi', '--date', '1988-04-17', '--time', '02:30', '--gender', '男', '--place', '上海'], /上海当地没有 1988年4月17日 02:30 这个时刻/)
    expect(chart('bazi', '--date', '1988-09-11', '--time', '01:30', '--gender', '男', '--place', '上海')).toContain('在上海出现过两次')
  })

  it('casts 紫微 with this year’s 大限 and 流年, and a day’s 流月 and 流日', () => {
    const text = chart('ziwei', ...BIRTH)
    expect(text).toMatch(/^【紫微斗数】/)
    expect(text).toMatch(/^流派：安星法取通行版；/m)
    expect(text.split('\n').filter((l) => /^ {2}\S+（[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]）/.test(l))).toHaveLength(12)
    expect(text).toMatch(/^ {2}大限 \S\S，\d+–\d+岁：大限命宫在本命/m)
    expect(text).toMatch(/^ {2}流年 丙午：流年命宫在本命\S+（午）/m)
    const day = chart('ziwei', ...BIRTH, '--on', '2026-11-10')
    expect(day).toMatch(/^ {2}流月 己亥：/m)
    expect(day).toMatch(/^ {2}流日 戊子：/m)
    const zhongzhou = chart('ziwei', ...BIRTH, '--school', 'ziwei.algorithm=中州派')
    expect(zhongzhou).toContain('安星法取中州派（非默认）')
    fails(['ziwei', '--date', '1990-05-17', '--time', 'unknown', '--gender', '男'], /紫微斗数要有出生时辰/)
  })

  it('casts a 星盘 with a 行运, a 推运 or a 合盘 over it', () => {
    const transit = chart('star', '--date', '1990-05-17', '--time', '10:30', '--place', '北京', '--transit', '2026-11-10')
    expect(transit).toContain('出生：1990年5月17日 10:30（当地时间，UTC+9，夏令时）· 北京')
    expect(transit).toMatch(/^行运（2026-11-10，36\.5 岁）/m)
    expect(chart('star', '--date', '1990-05-17', '--time', '10:30', '--place', '北京', '--progress', '2026-11-10')).toMatch(/^次限推运（2026-11-10/m)
    const pair = chart('star', '--date', '1990-05-17', '--time', '10:30', '--place', '北京', '--partner-date', '1992-03-08', '--partner-time', '08:15', '--partner-place', '广州')
    expect(pair).toContain('对方：公历 1992-03-08 08:15 · 出生地 广州')
    expect(pair).toMatch(/^合盘：对方的行星落在这张盘的哪一宫/m)
    expect(chart('star', '--date', '1990-05-17', '--time', '10:30', '--place', '北京', '--school', 'star.houses=whole')).toContain('宫位制：整宫制')
    fails(['star', '--date', '1990-05-17', '--time', '10:30'], /星盘要出生地/)
    fails(['star', ...BIRTH, '--transit', '2026-11-10', '--progress', '2026-11-10'], /一次只排一种/)
  })

  it('takes a place by name or by coordinates and zone', () => {
    const text = chart('star', '--date', '1990-05-17', '--time', '10:30', '--place', 'Vancouver,49.28,-123.12,America/Vancouver')
    expect(text).toContain('出生：1990年5月17日 10:30（当地时间，UTC−7，夏令时）· Vancouver（49.28°N 123.12°W）')
    fails(['star', '--date', '1990-05-17', '--time', '10:30', '--place', '不存在的地方'], /不认识地点「不存在的地方」/)
    fails(['star', '--date', '1990-05-17', '--time', '10:30', '--place', 'X,49,-123,Mars/Base'], /时区「Mars\/Base」不认识/)
  })

  it('casts 七政四余, a day’s 黄历 (with a chart against it) and the sky', () => {
    expect(chart('qizheng', ...BIRTH)).toMatch(/【七政四余】[\s\S]+^命宫：鹑首之次（未宫）/m)
    const day = chart('almanac', '--on', '2026-11-10', ...BIRTH)
    expect(day).toMatch(/^2026年11月10日 星期二 · 农历十月初二 · 丙午年己亥月戊子日/m)
    expect(day).toContain('【这一天与这张八字】')
    expect(day).toMatch(/^ {2}流日 戊子：/m)
    expect(chart('almanac')).toMatch(/^【黄历】\n2026年11月10日/)
    expect(chart('sky', '--on', '2026-11-10', '--days', '45', '--place', '东京')).toMatch(/^12\/1[345] \d\d:\d\d · 双子座流星雨/m)
  })

  it('lists the 流派 and cities, and says what was wrong with what it was asked', () => {
    expect(chart('schools')).toMatch(/^ {4}\* sameDay：日柱算当天。/m)
    expect(chart('cities')).toMatch(/^中国：北京、上海/m)
    // The 方面 table the web AI 解读 uses (src/lib/aspects)
    expect(chart('aspects')).toMatch(/^【事业】\n八字：\n {2}- 正官、七杀/)
    expect(chart('aspects', '感情')).not.toContain('【事业】')
    fails(['aspects', '运势'], /只能写一个方面/)
    expect(chart('--help')).toMatch(/^用法：node chart\.mjs <盘> \[选项\]/)
    expect(chart('--version')).toBe('chroniq-core dev')
    fails(['tarot'], /不认识的盘「tarot」/)
    fails(['bazi', '--date', '1990-05-17', '--time', '10:30'], /要给性别/)
    fails(['bazi', '--date', '1990-02-30', '--time', '10:30', '--gender', '男'], /不是存在的日期/)
    fails(['bazi', ...BIRTH, '--school', 'bazi.ziHour=midnight'], /没有「midnight」，可选：sameDay/)
    fails(['bazi', ...BIRTH, '--school', 'bazi.nope=1'], /没有流派「bazi\.nope」/)
    fails(['bazi', ...BIRTH, '--colour', 'red'], /不认识的选项 --colour/)
  })
})

describe('分步推演', () => {
  const A = ['--date', '1992-03-08', '--time', '14:20', '--gender', '女']
  const NOW2 = new Date('2026-12-06T12:00:00+08:00')
  const steps = (...argv: string[]) => run(['steps', ...argv], NOW2)

  it('prints the 分步依据 of a year, each layer’s opening to copy and the 结论', () => {
    const text = steps('bazi', ...A, '--year', '2027', '--aspect', '事业')
    expect(text).toMatch(/^【分步推演·八字】/)
    expect(text).toContain('盘面（程序排的，引用时照抄）：')
    expect(text).toMatch(/^结论：阻力（2027 年，事业）$/m)
    expect(text).toMatch(/^① 本命：日主癸水，偏弱/m)
    expect(text).toMatch(/^③ 流年 丁未（2027）：阻力。/m)
    expect(text).toMatch(/^每层第一句照抄：① 旺衰：偏弱；② 方向：\S+；③ 方向：阻力；结论那段第一句「结论：阻力」。$/m)
  })

  it('gives only summaries above the layer --from names', () => {
    const text = steps('bazi', ...A, '--year', '2028', '--from', '流年')
    expect(text).not.toContain('盘面（程序排的')
    expect(text).toContain('本命、大运沿用前面的推演，这里只给摘要：')
    expect(text).toMatch(/^① 本命：日主癸水偏弱，食神格；喜 金、水/m)
    expect(text).not.toMatch(/^① 本命：日主癸水，偏弱（生扶/m)
    expect(text).toMatch(/^③ 流年 戊申（2028）/m)
  })

  it('prints one layer’s 依据 and its sources when asked to show that layer’s reasons', () => {
    const text = steps('bazi', ...A, '--year', '2028', '--layer', '本命')
    expect(text).toMatch(/^① 本命：日主癸水，偏弱/)
    expect(text).not.toContain('盘面（程序排的')
    expect(text).toMatch(/^出处：\n- 旺衰：/m)
    expect(text).toContain('穷通宝鉴')
    expect(text).toContain('references/schools.md')
    expect(() => steps('bazi', ...A, '--year', '2028', '--layer', '流日')).toThrow(/没有「流日」/)
  })

  it('reads 紫微 too, and a month or a day', () => {
    expect(steps('ziwei', ...A, '--year', '2027', '--aspect', '事业')).toMatch(/^② 大限 \S\S（\d+–\d+岁，命宫在本命\S+宫）：/m)
    expect(steps('bazi', ...A, '--month', '2027-03')).toMatch(/^④ 流月 癸卯/m)
    expect(steps('bazi', ...A, '--on', '2027-03-15')).toMatch(/^⑤ 流日 癸巳/m)
  })

  it('checks a layer as written against the 依据 it was written from', () => {
    const basis = steps('bazi', ...A, '--year', '2027', '--aspect', '事业')
    const files: Record<string, string> = { b: basis, good: '方向：阻力。丁火是财，对偏弱的日主是耗。\n\n小结：压力为主。', bad: '方向：偏助力。喜用神是火。' }
    const verify = (answer: string, layer: string) => run(['verify', '--basis', 'b', '--answer', answer, '--layer', layer], NOW2, (p) => files[p])
    expect(verify('good', '流年')).toBe('核对通过（流年，第一句「方向：阻力」）。')
    const bad = verify('bad', '流年')
    expect(bad).toMatch(/^核对没通过（流年）/)
    expect(bad).toContain('写成了「方向：偏助力」，程序给的是「阻力」')
    expect(bad).toContain('把忌的五行说成了喜用：火')
    expect(() => run(['verify', '--basis', 'b'], NOW2)).toThrow(/verify 要三样/)
  })

  it('picks days for a matter (择日) and checks an answer against them', () => {
    const text = run(['pick-days', '--on', '2026-12-07', '--to', '2026-12-13', '--matter', '签合同', ...BIRTH], NOW2)
    expect(text).toMatch(/问的事：签约（黄历看 立券、交易）/)
    const lead = text.match(/^结论：[^\n]*/m)![0]
    const files: Record<string, string> = { b: text, good: `${lead}\n这几天……`, bad: '结论：较好的是 12月20日。' }
    const verify = (answer: string) => run(['verify', '--basis', 'b', '--answer', answer, '--layer', '择日'], NOW2, (p) => files[p])
    expect(verify('good')).toMatch(/核对通过/)
    expect(verify('bad')).toMatch(/核对没通过/)
    // Without a birth: by the 黄历 alone; a week from today by default; a stretch past a month refused
    expect(run(['pick-days', '--matter', '搬家'], NOW2)).toMatch(/只按黄历挑/)
    expect(() => run(['pick-days', '--days', '40'], NOW2)).toThrow(UsageError)
    expect(() => run(['pick-days', '--on', '2026-12-01', '--to', '2027-02-01'], NOW2)).toThrow(/范围超过 31 天/)
  })

  it('prints a saved layer word for word', () => {
    const saved = '## ① 本命 癸未日\r\n旺衰：偏弱。……\r\n\r\n小结：喜金水。\r\n\r\n## ③ 流年 丙午（2026）\n方向：阻力。壬丙相冲，冲到喜用的壬水。\n\n小结：宜守不宜攻。\n\n## 结论\n结论：阻力。……\n'
    const recall = (layer: string) => run(['recall', '--file', 'f', '--layer', layer], NOW2, () => saved)
    expect(recall('流年')).toBe('## ③ 流年 丙午（2026）\n方向：阻力。壬丙相冲，冲到喜用的壬水。\n\n小结：宜守不宜攻。')
    expect(recall('本命')).toBe('## ① 本命 癸未日\n旺衰：偏弱。……\n\n小结：喜金水。')
    expect(recall('结论')).toBe('## 结论\n结论：阻力。……')
    expect(() => recall('大运')).toThrow(/找不到「大运」这一层/)
    expect(() => run(['recall', '--layer', '流年'], NOW2)).toThrow(/recall 要两样/)
  })

  it('refuses what it cannot read', () => {
    expect(() => steps('qizheng', ...A)).toThrow(/steps 后面写 bazi 或 ziwei/)
    expect(() => steps('bazi', ...A, '--year', '2027', '--from', '流日')).toThrow(/没有「流日」这一层/)
    expect(() => steps('bazi', '--date', '1992-03-08', '--time', 'unknown', '--gender', '女')).toThrow(/要有出生时辰/)
  })

  it('keeps the rules in the repository as rules.ts writes them (npm run build:skill)', () => {
    const copy = readFileSync(fileURLToPath(new URL('../skill/mingli-chart-reading/references/reading-rules.md', import.meta.url)), 'utf8')
    // Line endings aside (.gitattributes keeps the copy LF; an older checkout may still have CRLF)
    const lf = (text: string) => text.replace(/\r\n/g, '\n')
    expect(lf(copy)).toBe(lf(readingRulesMarkdown()))
  })
})

describe('the skill as it ships', () => {
  const build = fileURLToPath(new URL('../skill/build.mjs', import.meta.url))
  const version = JSON.parse(readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8')).version
  let dir: string
  let script: string
  const node = (...argv: string[]) => spawnSync(process.execPath, [script, ...argv], { encoding: 'utf8' })

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'mingli-skill-'))
    const built = spawnSync(process.execPath, [build, dir], { encoding: 'utf8' })
    if (built.status !== 0) throw new Error(built.stderr)
    script = join(dir, 'mingli-chart-reading', 'scripts', 'chart.mjs')
  }, 120_000)
  afterAll(() => rmSync(dir, { recursive: true, force: true }))

  it('is SKILL.md, its references, one bundled script and its licences, without the sources', () => {
    const skill = join(dir, 'mingli-chart-reading')
    expect(readdirSync(skill).sort()).toEqual(['LICENSE', 'SKILL.md', 'THIRD_PARTY_NOTICES.md', 'agents', 'references', 'scripts'])
    expect(readdirSync(join(skill, 'scripts'))).toEqual(['chart.mjs'])
    expect(readdirSync(join(skill, 'references')).sort()).toEqual(['glossary-en.md', 'reading-rules.md', 'schools.md'])
    expect(readdirSync(join(skill, 'agents'))).toEqual(['mingli-reader.md'])
    // The 推演规则 the skill ships are the web's, as rules.ts writes them
    expect(readFileSync(join(skill, 'references', 'reading-rules.md'), 'utf8')).toBe(readingRulesMarkdown().replace(/\r\n/g, '\n'))
    expect(readFileSync(join(skill, 'SKILL.md'), 'utf8')).toMatch(/^---\nname: mingli-chart-reading\ndescription: .+\n---\n/)
    // Every library inside: nothing left for node to find in node_modules
    expect(readFileSync(script, 'utf8')).not.toMatch(/from ["'](tyme4ts|iztro|astronomy-engine)["']/)
  })

  it('carries chroniq-core\'s licence and credits every library bundled into the script', () => {
    const skill = join(dir, 'mingli-chart-reading')
    expect(readFileSync(join(skill, 'LICENSE'), 'utf8')).toMatch(/^MIT License\n\nCopyright \(c\) \d{4} RedCarpG\n/)
    const notices = readFileSync(join(skill, 'THIRD_PARTY_NOTICES.md'), 'utf8')
    for (const lib of ['tyme4ts', 'iztro', 'astronomy-engine'])
      expect(notices).toMatch(new RegExp(`\\| \\[${lib}\\]\\([^)]+\\) \\| [\\d.]+ \\| MIT \\| Copyright `))
    // No row without a copyright line: a library with none needs COPYRIGHT_FALLBACK in build.mjs
    expect(notices).not.toMatch(/\| MIT \|\s*\|/)
    // No machine paths in what ships
    for (const file of ['SKILL.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md'])
      expect(readFileSync(join(skill, file), 'utf8')).not.toMatch(/[A-Za-z]:\\(Users|Project)\\/)
  })

  it('runs with node alone and prints the chart', () => {
    expect(node('--version').stdout.trim()).toBe(`chroniq-core ${version}`)
    const out = node('bazi', ...BIRTH, '--year', '2026')
    expect(out.status).toBe(0)
    expect(out.stdout).toContain('日主：壬水')
    expect(out.stdout).toMatch(/^ {2}流年 丙午/m)
    const ziwei = node('ziwei', ...BIRTH)
    expect(ziwei.status).toBe(0)
    expect(ziwei.stdout).toContain('【紫微斗数】')
  })

  it('exits 2 with the reason when what it is asked is wrong', () => {
    const out = node('bazi', '--date', '1990-05-17')
    expect(out.status).toBe(2)
    expect(out.stdout).toBe('')
    expect(out.stderr).toMatch(/^错误：要给出生时间/)
  })
})
