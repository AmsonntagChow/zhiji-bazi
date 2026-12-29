/**
 * BaZiCalculator — entry point for building a BaZi from inputs.
 * Port of BaZiCalculator.swift::calculate(...) but split:
 *
 * - Phase B1 (here): build raw BaZi from Date + tz + isMale + zishiRule. No yong/strength.
 * - Phase B2: determineStrength → strength layer
 * - Phase B3: analyzeYongShen → yongShen layer
 *
 * The Swift `calculate()` calls `analyzeYongShen` to backfill `favorableElement`.
 * In the port we don't fold yong into BaZi — caller computes strength/yong separately and dumps them.
 */
import { fourPillars, type ZishiRule } from "./ganzhi-calendar.ts";
import { type BaZi, DEFAULT_MANUAL } from "./bazi.ts";

export interface BuildBaZiArgs {
  birthDate: Date;
  /** 真实出生的那一刻(没有真太阳时校正),缺省等于 birthDate */
  birthInstant?: Date;
  timeZone: string;
  zishiRule?: ZishiRule;
  isMale?: boolean | null;
  birthCity?: string | null;
  birthDateInputMode?: "solar" | "lunar" | "pillar";
}

/** Build BaZi from solar/lunar (date) input. */
export function buildBaZiFromDate(args: BuildBaZiArgs): BaZi {
  const rule = args.zishiRule ?? "sameDay";
  const pillars = fourPillars(args.birthDate, args.timeZone, rule, args.birthInstant ?? args.birthDate);
  return {
    yearPillar: pillars.year,
    monthPillar: pillars.month,
    dayPillar: pillars.day,
    hourPillar: pillars.hour,
    birthDate: args.birthDate,
    birthInstant: args.birthInstant ?? args.birthDate,
    birthTimeZoneID: args.timeZone,
    birthDateInputMode: args.birthDateInputMode ?? "solar",
    birthCity: args.birthCity ?? null,
    isMale: args.isMale ?? null,
    manual: { ...DEFAULT_MANUAL },
  };
}

/** Build BaZi from direct pillar input (无 birthDate, e.g. XuWang case). */
export function buildBaZiFromPillars(args: {
  yearPillar: BaZi["yearPillar"];
  monthPillar: BaZi["monthPillar"];
  dayPillar: BaZi["dayPillar"];
  hourPillar: BaZi["hourPillar"];
  isMale?: boolean | null;
  birthTimeZoneID?: string;
}): BaZi {
  return {
    yearPillar: args.yearPillar,
    monthPillar: args.monthPillar,
    dayPillar: args.dayPillar,
    hourPillar: args.hourPillar,
    birthDate: null,
    birthTimeZoneID: args.birthTimeZoneID ?? "Asia/Shanghai",
    birthDateInputMode: "pillar",
    birthCity: null,
    isMale: args.isMale ?? null,
    manual: { ...DEFAULT_MANUAL },
  };
}
