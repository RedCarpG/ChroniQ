// The 分步依据 of either system, for the prompts and the skill
import { baziStepsText, type BaziSteps } from './baziSteps'
import { ziweiStepsText, type ZiweiSteps } from './ziweiSteps'

export type Steps = BaziSteps | ZiweiSteps

export const stepsText = (s: Steps) => (s.system === 'bazi' ? baziStepsText(s) : ziweiStepsText(s))
