// A birth whose 时辰 is not known, on every page it changes (lib/hourUnknown)
export const HOUR: Record<string, string> = {
  不知道时辰: 'I don’t know the time',
  时辰不详: 'time unknown',
  不详: 'Unknown',
  或: ' or ',
  要有时辰: 'needs the time',
  要看时辰: 'depends on the time',
  '没关系。八字照样能看，只少一根时柱；星盘不画上升和宫位；紫微要有时辰，会列出十二种给你对照。':
    'That is fine. 八字 still works, only without its hour pillar; the star chart has no Ascendant or houses; 紫微 needs the time, so it lists the twelve possible charts to compare.',

  // 八字
  旺衰要看时辰: 'strength depends on the time',
  旺衰看时辰: 'strength depends on the time',
  '。顺不顺手，要看时辰': '. How smoothly depends on the time',
  这天换月: 'The month changed that day',
  缺了时辰: 'Without the time',
  '子女、晚年要看时柱，先不说；换大运的日子可能差两个月': 'Children and later life are left out; the 大运 may be two months off',
  '北京时间 {time} 交{term}，在那之后出生，就是{other}。换大运的年份也会变': '{term} began at {time}, Beijing time. Born after it: {other}, and the 大运 begin in other years',
  '北京时间 {time} 交{term}，在那之前出生，就是{other}。换大运的年份也会变': '{term} began at {time}, Beijing time. Born before it: {other}, and the 大运 begin in other years',
  '这天 {time}（北京时间）交{term}，之前出生是{before}，之后是{after}，这里先按之前排。':
    '{term} began at {time} that day (Beijing time): born before it, {before}; after it, {after}. Shown here as born before.',
  '这天 {time}（北京时间）交{term}，之前出生是{before}，之后是{after}，这里先按之后排。':
    '{term} began at {time} that day (Beijing time): born before it, {before}; after it, {after}. Shown here as born after.',
  '不知道时辰，只排三柱。时柱、命宫和身宫排不出；五行个数和刑冲合会只按三柱算。':
    'With the time unknown there are three pillars only. The hour pillar, 命宫 and 身宫 cannot be worked out, and the elements and 刑冲合会 count the three pillars alone.',
  '如果生在 23 点以后，按现在的子时设置，日柱要换成第二天的。': 'If the birth was after 23:00, the day pillar would be the next day’s under the 子时 setting in use.',
  '时辰不详，交运的年份也可能变': 'Time unknown: even the year it begins may differ',
  '时辰不详，按中午估算，前后可能差两个月': 'Time unknown: worked out from noon, so it may be up to two months off either way',
  '时辰不详，只按三柱算：': 'Time unknown, from three pillars only: ',
  '时辰不详，只数三柱的六个字，不算藏干。时柱或藏干里可能有这些五行，「缺」不等于不好。':
    'Time unknown: counted over the six characters of three pillars, without the hidden stems. The hour pillar or the hidden stems may hold these elements, and lacking one is not in itself bad.',
  '在其余两个天干和三个地支的本气里出现 {count} 次，是分量最重的类别之一。':
    'Appears {count} times among the other two stems and the main hidden stems of the three branches: one of the weightiest groups.',
  '第三重 · 三柱 {pillars}': 'Third · three pillars {pillars}',
  '三柱无{elements}': 'no {elements} (3 pillars)',

  // 紫微
  '假设生在{branch}时': 'Supposing a birth in the {branch} hour',
  '假设{branch}时': 'supposed {branch} hour',
  看别的时辰: 'Other times',
  紫微要有时辰: '紫微 needs the time of birth',
  '差一个时辰，就是另一张盘。下面按时辰列出这一天的每一种，点一种看整张盘。': 'Two hours apart is another chart. Here is each one the day could give; choose one to see it in full.',
  '0–1点': '0:00–1:00',
  '23–24点': '23:00–24:00',
  '{a}–{b}点': '{a}:00–{b}:00',
  没有主星: 'No principal star',
  看对面的宫: 'Read from the palace opposite',
  '性格像不像只能当参考，不能用来断定时辰。出生证明、家里老人的记忆更可靠。':
    'Whether a character sounds like you is only a hint and cannot settle the time. A birth certificate or an older relative’s memory is more reliable.',
  '有主见，爱自己拿主意': 'Sure of themselves, likes to decide',
  '脑子快，想得多': 'Quick-minded, thinks a lot',
  '热心，爱照顾人': 'Warm, looks after others',
  '做事干脆，讲实际': 'Decisive and practical',
  '随和，不爱争': 'Easy-going, avoids quarrels',
  '要强，爱憎分明': 'Driven, clear likes and dislikes',
  '稳当，会守成': 'Steady, keeps what is built',
  '细腻，心思重': 'Sensitive, keeps much inside',
  '兴趣多，会交际': 'Many interests, sociable',
  '会说，爱较真': 'Well-spoken, particular',
  '周到，讲体面': 'Considerate, minds appearances',
  '老成，爱操心': 'Mature, worries for others',
  '敢闯，说做就做': 'Bold, acts at once',
  不怕推倒重来: 'Not afraid to start over',

  // 星盘 and 七政四余
  月亮看时辰: 'Moon by the time',
  '月亮{sign}': 'Moon in {sign}',
  '月亮这天换座，没算进去': 'The Moon changes sign that day and is not counted',
  '月亮这天换座，是哪一个要看时辰。': 'The Moon changes sign that day; which one depends on the time.',
  '要有时辰才算得出，宫位也是。': 'Needs the time of birth, as the houses do.',
  '第三重 · 上升要有时辰才算得出': 'Third · the Ascendant needs the time of birth',
  '第四重 · 另外 {count} 颗行星': 'Fourth · the other {count} planets',
  '时辰不详，行星按中午算，上升、天顶和宫位不排': 'time unknown: planets at noon, no Ascendant, Midheaven or houses',
  '时辰不详，只列一整天都成立的相位。': 'Time unknown: only the aspects in force all day.',
  '时辰不详的一方没有上升和宫位，月亮也不算相位。': 'With a time of birth unknown, that chart has no Ascendant or houses, and its Moon is left out of the aspects. ',
  命宫要有时辰: '命宫 needs the time',
  '要有时辰才排得出，大限也是。': 'Needs the time of birth, as the 大限 do.',
  '不知道时辰，命宫、十二宫和大限排不出；星曜按中午算，只有月亮一天会走出十几度。':
    'With the time unknown, the 命宫, the twelve palaces and the 大限 cannot be worked out. The bodies are at noon; only the Moon moves far in a day, by some 13°.',
  '十二次按黄道从春分点起每 30° 一次（清代《时宪历》的分法）。': 'The twelve 次 are 30° each along the ecliptic from the equinox (as in the Qing calendar 《时宪历》).',

  // 人生时间轴
  '第三重 · 大限要有时辰': 'Third · the 大限 need the time of birth',
  '第三重 · 还没进大限': 'Third · before the first 大限',
  换运约差两月: '大运 within two months',
  '不知道时辰，紫微的大限排不出，重合只按大运和行星算；换大运的时间按中午估算。':
    'With the time unknown there are no 紫微 大限, so only the 大运 and the planets are compared; the 大运 are worked out from noon.',

  // Posters
  当晚九点: '9 pm that night',
  出生那晚的星空: 'The sky on the night of birth',
  '时辰不详，画的是当晚九点': 'Time unknown: drawn for 9 pm that night',
}
