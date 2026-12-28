// Where 命理/黄历 usage differs from OpenCC's general-purpose conversion.

/** Per-character overrides, applied everywhere. */
export const TRAD_OVERRIDES: Record<string, string> = {
  // 相冲、六冲: 命理写作「沖」, OpenCC 一般转为「衝」
  冲: '沖',
  // 地支「丑」不作「醜」(OpenCC 会把「丑午相害」里的丑转成醜)
  丑: '丑',
  // 天干、藏干的「干」不作「幹」
  干: '干',
  // 上梁、作梁指房梁: 统一作「樑」
  梁: '樑',
  // 斗宿、紫微斗数的「斗」是北斗之斗, 不作「鬥」(OpenCC 会把单字「斗」转成鬥)
  斗: '斗',
  // 「后」按词处理, 见 TRAD_TERMS
  后: '后',
  // 占卜之「占」不作「佔」(OpenCC 会把单字「占」转成佔)
  占: '占',
  // 咸卦、咸池之「咸」不作「鹹」
  咸: '咸',
}

/** Whole-term overrides for characters that depend on the word. */
export const TRAD_TERMS: Record<string, string> = {
  天梁: '天梁', // 紫微的星名, 不是房梁
  益后: '益後', // 益及后代; 「天后」仍作「后」
  历: '曆', // 页面菜单的「历」(历法), 单字时 OpenCC 作「歷」
}
