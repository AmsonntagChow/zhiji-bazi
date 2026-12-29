/**
 * zhiji-bazi —— 八字排盘核心算法。
 *
 * 四层，从确定的算到有立场的判断：
 *
 *   1. 历法：公历、农历、节气、干支，输入时间输出四柱。有唯一正确答案。
 *   2. 真太阳时：经度校正加时差方程。有唯一正确答案。
 *   3. 身强弱：得令、得地、得势三要素打分。有立场。
 *   4. 格局与用神：定格、判成败、取用神。有立场，各流派口径不同。
 *
 * 第一二层可以跟天文数据对答案。第三四层是一种算法口径，不是标准答案，
 * 详见 README 的「已知局限」。
 */

// ── 数据模型 ──────────────────────────────────────────────────────────────
export type { TianGan } from "./models/tiangan.ts";
export type { DiZhi } from "./models/dizhi.ts";
export type { WuXing } from "./models/wuxing.ts";
export type { Pillar } from "./models/pillar.ts";
export type { ShiShen } from "./models/shishen.ts";

export type { BaZi, BirthDateInputMode, ManualOverrides, StrengthLevelCode } from "./core/bazi.ts";
export { dayMaster, displayString, DEFAULT_MANUAL } from "./core/bazi.ts";

// ── 第一层：历法与四柱 ────────────────────────────────────────────────────
export type { ZishiRule } from "./core/ganzhi-calendar.ts";
export {
  fourPillars,
  yearPillar,
  monthPillar,
  solarTermDate,
  ganZhiYear,
  effectiveDateForZishiBoundary,
} from "./core/ganzhi-calendar.ts";

export type { BuildBaZiArgs } from "./core/bazi-calculator.ts";
export { buildBaZiFromDate, buildBaZiFromPillars } from "./core/bazi-calculator.ts";

export type { LunarComponents } from "./core/lunar-date-helper.ts";
export { lunarComponents, monthName, jieMonthName, displayMonthName } from "./core/lunar-date-helper.ts";

// ── 第二层：真太阳时 ──────────────────────────────────────────────────────
export { equationOfTime, trueSolarTimeOffset, correctToTrueSolarTime } from "./core/true-solar-time.ts";

export type { LocalComponents } from "./core/time-utils.ts";
export { localComponents, dateFromLocalTZ, formatLocalISO } from "./core/time-utils.ts";

// ── 第三层：身强弱 ────────────────────────────────────────────────────────
export type { StrengthLevel, StrengthResult } from "./core/strength.ts";
export { determineStrength, isStrongLevel, STRENGTH_LEVEL_LABEL } from "./core/strength.ts";

// ── 第四层：格局与用神 ────────────────────────────────────────────────────
export type { Pattern, PatternResult, FormationState, BreakReason, RescuePath } from "./schools/pattern-engine.ts";
export {
  analyze as analyzePattern,
  preciseName,
  formationTag,
  patternLabel,
  formationStateLabel,
  breakReasonLabel,
  rescuePathLabel,
  PATTERN_CODES,
  FORMATION_STATE_CODES,
} from "./schools/pattern-engine.ts";

export type { YongShenResult, TiaoHouResult } from "./core/yongshen.ts";
export {
  analyzeYongShen,
  analyzeYongShenFromBaZi,
  elementScores,
  tiaohouPair,
  tiaohouElement,
} from "./core/yongshen.ts";

// ── 一次算完 ──────────────────────────────────────────────────────────────
import { buildBaZiFromDate } from "./core/bazi-calculator.ts";
import { determineStrength, type StrengthResult } from "./core/strength.ts";
import { analyze as analyzePatternImpl, type PatternResult } from "./schools/pattern-engine.ts";
import { analyzeYongShenFromBaZi, type YongShenResult } from "./core/yongshen.ts";
import type { BaZi } from "./core/bazi.ts";
import type { ZishiRule } from "./core/ganzhi-calendar.ts";

export interface ChartResult {
  bazi: BaZi;
  strength: StrengthResult;
  pattern: PatternResult;
  yongShen: YongShenResult;
}

/**
 * 从出生时间一次算出四柱、身强弱、格局、用神。
 *
 * 要用真太阳时：birthDate 传 correctToTrueSolarTime 换算过的时刻，birthInstant 传换算前的。
 * 节气是绝对时刻，年柱、月柱要拿真实出生的那一刻去比；不传 birthInstant 就当两者相同，
 * 节气前后几小时出生的人，月柱会排错。
 */
export function computeChart(args: {
  birthDate: Date;
  birthInstant?: Date;
  timeZone?: string;
  zishiRule?: ZishiRule;
  isMale?: boolean | null;
  birthCity?: string | null;
}): ChartResult {
  const bazi = buildBaZiFromDate({
    birthDate: args.birthDate,
    birthInstant: args.birthInstant,
    timeZone: args.timeZone ?? "Asia/Shanghai",
    zishiRule: args.zishiRule ?? "sameDay",
    isMale: args.isMale ?? null,
    birthCity: args.birthCity ?? null,
  });
  const strength = determineStrength({
    dayMaster: bazi.dayPillar.tianGan,
    monthBranch: bazi.monthPillar.diZhi,
    allPillars: [bazi.yearPillar, bazi.monthPillar, bazi.dayPillar, bazi.hourPillar],
    bazi,
  });
  const pattern = analyzePatternImpl({ bazi, strength });
  const yongShen = analyzeYongShenFromBaZi(bazi);
  return { bazi, strength, pattern, yongShen };
}
