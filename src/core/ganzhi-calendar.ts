/**
 * GanZhiCalendar — port of TimingAware/Engine/Core/GanZhiCalendar.swift.
 *
 * Reference: 1900-01-01 = 甲戌日 (sexagenary index 10).
 * All time-of-day reasoning happens in the supplied IANA timezone (defaults to Asia/Shanghai).
 */
import {
  type TianGan, tianGanFromIndex, tianGanIndex,
} from "../models/tiangan.ts";
import {
  type DiZhi, diZhiFromHour, diZhiFromIndex,
} from "../models/dizhi.ts";
import {
  type Pillar, pillarOf, pillarFromSexagenaryIndex,
} from "../models/pillar.ts";
import {
  SOLAR_TERM_DATA, type SolarTermTuple,
} from "./solar-term-data.ts";
import {
  type LocalComponents,
  addDaysInTZ, dateFromLocalTZ, dayDiffInTZ,
  localComponents, startOfDayInTZ,
} from "./time-utils.ts";

/**
 * 晚子时(23:00-23:59)口径。子时横跨午夜,这一个时辰归哪天,是命理上真实存在的分歧。
 *
 *   sameDay      日柱=当日 · 时干=当日日干   —— 子正换日(午夜换),左右脚同步。**本引擎默认**
 *   nextDay      日柱=次日 · 时干=次日日干   —— 子初换日(23点换),同样自洽
 *   legacyCompat 日柱=当日 · 时干=次日日干   —— 日柱不进位但时干进位
 *
 * legacyCompat 的来历(2026-07-29 扒 lunar-javascript@1.7.7 源码确认):
 *   6tail 的 lunar 系列(java/js/python/… 同构移植)给**日柱**做了 sect 流派开关
 *   (getDayInGanZhi / Exact / Exact2),却没给**时干**做 —— timeGanIndex 恒定取
 *   dayGanIndexExact(已进位)。于是它默认档 sect=2 输出「日柱当日 + 时干次日」这种
 *   左右脚不同步的组合,且 README/CHANGELOG/测试三处均无任何说明与覆盖。
 *   该库被中文互联网大量排盘产品直接依赖,这个未文档化的实现细节因此成了事实标准。
 *
 *   我们不认为它是一个流派立场,但用户会拿它对照 —— 故提供本档**仅供兼容对照**,
 *   不作默认。命名刻意用 legacyCompat 而非流派名,避免把实现细节追认成学说。
 */
export type ZishiRule = "sameDay" | "nextDay" | "legacyCompat";

/**
 * 日柱是否随 23:00 进位。只有 nextDay 进 —— legacyCompat 的日柱与 sameDay 相同。
 */
function dayAdvanceOf(rule: ZishiRule): ZishiRule {
  return rule === "nextDay" ? "nextDay" : "sameDay";
}

/**
 * 时干取哪一天的日干。nextDay 与 legacyCompat 都取进位后的次日 —— 这是本次改动的要害:
 * **时干来源与日柱解耦**,legacyCompat 才可能存在。
 */
function hourStemAdvanceOf(rule: ZishiRule): ZishiRule {
  return rule === "sameDay" ? "sameDay" : "nextDay";
}

const DEFAULT_TZ = "Asia/Shanghai";
const REF_YEAR = 1900;
const REF_MONTH = 1;
const REF_DAY = 1;
const REF_DAY_SEXAGENARY = 10; // 甲戌

// 索引 0=小寒, 1=立春, ..., 11=大雪
// jieMonthMapping 对应 Swift 实现：节气 i 落在哪一个月支
const JIE_MONTH_MAPPING = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

// MARK: - Year pillar (年柱)

/** (year - 4) % 60 with positive modulo. 4 AD was 甲子年. */
export function yearPillar(year: number): Pillar {
  const idx = ((year - 4) % 60 + 60) % 60;
  return pillarFromSexagenaryIndex(idx);
}

// MARK: - Month pillar (月柱) — 年上起月法

/**
 * Given year stem and lunar month (1-12 → 寅卯...丑), return month pillar.
 * 甲己年起丙寅 / 乙庚年起戊寅 / 丙辛年起庚寅 / 丁壬年起壬寅 / 戊癸年起甲寅.
 */
export function monthPillar(yearStem: TianGan, lunarMonth: number): Pillar {
  let startStemIndex: number;
  switch (tianGanIndex(yearStem) % 5) {
    case 0: startStemIndex = 2; break; // 甲己 -> 丙
    case 1: startStemIndex = 4; break; // 乙庚 -> 戊
    case 2: startStemIndex = 6; break; // 丙辛 -> 庚
    case 3: startStemIndex = 8; break; // 丁壬 -> 壬
    case 4: startStemIndex = 0; break; // 戊癸 -> 甲
    default: startStemIndex = 0;
  }
  const monthOffset = lunarMonth - 1;
  const stemIndex = (startStemIndex + monthOffset) % 10;
  // Month 1 = 寅 (index 2), Month 2 = 卯 (3), ..., Month 11 = 子 (0), Month 12 = 丑 (1)
  const branchIndex = (lunarMonth + 1) % 12;
  return pillarOf(tianGanFromIndex(stemIndex), diZhiFromIndex(branchIndex));
}

// MARK: - Solar term lookup

/**
 * Get the Date of solar term `index` (0-11) in `year`.
 *
 * **重要**：节气表数据是 CST（UTC+8）原始值，必须始终在 Asia/Shanghai 解释。
 * 不接受 tz 参数 — 传 user tz 会让海外盘（如 Adele in London）错算 1 个月.
 * Swift 原版用 hardcoded `chineseCalendar`（Asia/Shanghai）实现这一行为.
 */
export function solarTermDate(year: number, index: number): Date | undefined {
  const yearTerms = SOLAR_TERM_DATA[year];
  if (!yearTerms || !yearTerms[index]) return undefined;
  const t = yearTerms[index] as SolarTermTuple;
  const [m, d, h, mm] = t;
  return dateFromLocalTZ({ year, month: m, day: d, hour: h, minute: mm, second: 0 }, DEFAULT_TZ);
}

// MARK: - approximateLunarMonth (节气月)

/**
 * Determine the BaZi month (1-12) from exact 节气 boundaries in CST.
 * Months 1-12 = 寅卯辰巳午未申酉戌亥子丑.
 *
 * Mirror of Swift `GanZhiCalendar.approximateLunarMonth(from:timeZone:)`.
 */
export function approximateLunarMonth(date: Date, tz: string = DEFAULT_TZ): number {
  const c = localComponents(date, tz);
  const year = c.year;

  const xiaoHan = solarTermDate(year, 0);
  const liChun = solarTermDate(year, 1);

  if (!xiaoHan || !liChun) {
    // SolarTermData missing → fall back to gregorian month - 1, capped to 1..12
    const m = c.month;
    return m === 1 ? 11 : Math.max(1, Math.min(12, m - 1));
  }

  // Before 小寒 in January, still 大雪 (month 11) of previous year.
  if (date < xiaoHan) return 11;
  // 小寒 -> 立春 is 丑月 (12), but belongs to previous BaZi year.
  if (date < liChun) return 12;

  for (let i = 1; i < 11; i++) {
    const start = solarTermDate(year, i);
    const end = solarTermDate(year, i + 1);
    if (!start || !end) continue;
    if (date >= start && date < end) {
      return JIE_MONTH_MAPPING[i] as number;
    }
  }

  // 大雪 onward is 子月 (11) until next 小寒.
  return 11;
}

// MARK: - GanZhi year (立春 boundary)

/** Year changes at 立春. Before 立春 → year - 1. */
export function ganZhiYear(date: Date, tz: string = DEFAULT_TZ): number {
  const c = localComponents(date, tz);
  const year = c.year;
  const liChun = solarTermDate(year, 1);
  if (!liChun) {
    // Fallback: month < 2 or (month==2 and day<4) → previous year
    if (c.month < 2 || (c.month === 2 && c.day < 4)) return year - 1;
    return year;
  }
  return date < liChun ? year - 1 : year;
}

// MARK: - Zishi (子时) boundary

/**
 * If zishiRule="nextDay" and local hour >= 23, push date by +1 day.
 * Mirrors Swift `effectiveDateForZishiBoundary`.
 */
export function effectiveDateForZishiBoundary(
  date: Date,
  tz: string = DEFAULT_TZ,
  zishiRule: ZishiRule = "sameDay",
): Date {
  // 只有 nextDay 推日期;sameDay 与 legacyCompat 的**日柱**都不进位。
  if (dayAdvanceOf(zishiRule) !== "nextDay") return date;
  const c = localComponents(date, tz);
  if (c.hour < 23) return date;
  return addDaysInTZ(date, 1, tz);
}

export function effectiveDayStart(
  date: Date,
  tz: string = DEFAULT_TZ,
  zishiRule: ZishiRule = "sameDay",
): Date {
  return startOfDayInTZ(effectiveDateForZishiBoundary(date, tz, zishiRule), tz);
}

// MARK: - Day pillar (日柱)

export function dayPillar(
  date: Date,
  tz: string = DEFAULT_TZ,
  zishiRule: ZishiRule = "sameDay",
): Pillar {
  const startOfDay = effectiveDayStart(date, tz, zishiRule);
  const refDate = dateFromLocalTZ(
    { year: REF_YEAR, month: REF_MONTH, day: REF_DAY }, tz,
  );
  const refStart = startOfDayInTZ(refDate, tz);
  const days = dayDiffInTZ(refStart, startOfDay, tz);
  const idx = ((REF_DAY_SEXAGENARY + days) % 60 + 60) % 60;
  return pillarFromSexagenaryIndex(idx);
}

// MARK: - Hour pillar (时柱) — 日上起时法

export function hourPillarFromStem(dayStem: TianGan, hour: number): Pillar {
  const branch = diZhiFromHour(hour);
  let startStemIndex: number;
  switch (tianGanIndex(dayStem) % 5) {
    case 0: startStemIndex = 0; break; // 甲己 -> 甲
    case 1: startStemIndex = 2; break; // 乙庚 -> 丙
    case 2: startStemIndex = 4; break; // 丙辛 -> 戊
    case 3: startStemIndex = 6; break; // 丁壬 -> 庚
    case 4: startStemIndex = 8; break; // 戊癸 -> 壬
    default: startStemIndex = 0;
  }
  const branchIdx = ["zi","chou","yin","mao","chen","si","wu_dz","wei","shen","you","xu","hai"]
    .indexOf(branch);
  const stemIndex = (startStemIndex + branchIdx) % 10;
  return pillarOf(tianGanFromIndex(stemIndex), branch);
}

export function hourPillar(
  date: Date,
  tz: string = DEFAULT_TZ,
  zishiRule: ZishiRule = "sameDay",
): Pillar {
  const c = localComponents(date, tz);
  // 时干来源日 ≠ 日柱本身(legacyCompat 下两者不同)——见 hourStemAdvanceOf
  const stemSrc = dayPillar(date, tz, hourStemAdvanceOf(zishiRule));
  return hourPillarFromStem(stemSrc.tianGan, c.hour);
}

// MARK: - Four pillars (orchestrator)

export interface FourPillars {
  year: Pillar;
  month: Pillar;
  day: Pillar;
  hour: Pillar;
}

/**
 * Get all four pillars for a given Date in the supplied IANA timezone.
 * Uses zishiRule for both year/month resolution (effectiveDate) and day/hour pillar.
 * Default zishiRule="sameDay" (matches engine default after Phase 11).
 */
export function fourPillars(
  date: Date,
  tz: string = DEFAULT_TZ,
  zishiRule: ZishiRule = "sameDay",
): FourPillars {
  const effective = effectiveDateForZishiBoundary(date, tz, zishiRule);
  const gzYear = ganZhiYear(effective, tz);
  const yp = yearPillar(gzYear);
  const lunarMonth = approximateLunarMonth(effective, tz);
  const mp = monthPillar(yp.tianGan, lunarMonth);
  const dp = dayPillar(date, tz, zishiRule);
  const c = localComponents(date, tz);
  // 时干独立取源:legacyCompat 下日柱不进位而时干进位
  const stemSrc = dayPillar(date, tz, hourStemAdvanceOf(zishiRule));
  const hp = hourPillarFromStem(stemSrc.tianGan, c.hour);
  return { year: yp, month: mp, day: dp, hour: hp };
}

// Re-exports
export type { LocalComponents };
export { localComponents, dateFromLocalTZ };
