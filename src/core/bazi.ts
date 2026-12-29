/**
 * BaZi struct — port of BaZi.swift (data layer only, no resolved* properties).
 *
 * 派生层（resolvedStrength / resolvedYongShen）由 Phase B2/B3 的 strength.ts / yongshen.ts 处理.
 * 这里只放数据 + 简单 helper.
 */
import { type Pillar, pillarChinese } from "../models/pillar.ts";
import type { TianGan } from "../models/tiangan.ts";
import type { DiZhi } from "../models/dizhi.ts";
import type { WuXing } from "../models/wuxing.ts";

export type BirthDateInputMode = "solar" | "lunar" | "pillar";
export type StrengthLevelCode = "strong" | "slightlyStrong" | "balanced" | "slightlyWeak" | "weak";

/** Manual overrides — same shape as Swift. */
export interface ManualOverrides {
  yongManuallySet: boolean;
  xiManuallySet: boolean;
  jiManuallySet: boolean;
  chouManuallySet: boolean;
  isStrongOverride: boolean | null;
  strengthLevelOverride: StrengthLevelCode | null;
  /** 若 manual yong/xi/ji/chou，存其 WuXing — 算法路径不用，dump 路径用. */
  yongElement?: WuXing;
  xiElement?: WuXing;
  jiElement?: WuXing;
  chouElement?: WuXing;
}

/** Pure data: 4 柱 + 出生信息 + manual override flags. 不含派生量. */
export interface BaZi {
  yearPillar: Pillar;
  monthPillar: Pillar;
  dayPillar: Pillar;
  hourPillar: Pillar;

  /** 钟面出生时刻;开了真太阳时就是校正后的。用于显示、日柱、时柱。 */
  birthDate: Date | null;
  /** 真实出生的那一刻。跟节气比(年柱、月柱、起运)用它;没填时等于 birthDate。 */
  birthInstant?: Date | null;
  birthTimeZoneID: string;
  birthDateInputMode: BirthDateInputMode;
  birthCity: string | null;
  isMale: boolean | null;

  manual: ManualOverrides;
}

export function dayMaster(b: BaZi): TianGan {
  return b.dayPillar.tianGan;
}

export function displayString(b: BaZi): string {
  return [b.yearPillar, b.monthPillar, b.dayPillar, b.hourPillar].map(pillarChinese).join(" ");
}

export const DEFAULT_MANUAL: ManualOverrides = {
  yongManuallySet: false,
  xiManuallySet: false,
  jiManuallySet: false,
  chouManuallySet: false,
  isStrongOverride: null,
  strengthLevelOverride: null,
};

// Re-export types so callers don't need to dig into models/.
export type { Pillar, TianGan, DiZhi, WuXing };
