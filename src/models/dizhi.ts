/**
 * 地支 — port of TimingAware/Models/DiZhi.swift.
 * Code naming note: 午 is `wu_dz` to avoid clashing with TianGan.wu (戊).
 */
import type { WuXing } from "./wuxing.ts";
import type { TianGan } from "./tiangan.ts";

export const DIZHI_CODES = [
  "zi", "chou", "yin", "mao", "chen", "si",
  "wu_dz", "wei", "shen", "you", "xu", "hai",
] as const;
export type DiZhi = (typeof DIZHI_CODES)[number];

const CHINESE: Record<DiZhi, string> = {
  zi: "子", chou: "丑", yin: "寅", mao: "卯", chen: "辰", si: "巳",
  wu_dz: "午", wei: "未", shen: "申", you: "酉", xu: "戌", hai: "亥",
};

const START_HOUR: Record<DiZhi, number> = {
  zi:    23, chou:  1, yin:   3, mao:   5, chen:  7, si:    9,
  wu_dz: 11, wei:  13, shen: 15, you:  17, xu:   19, hai:  21,
};

const WUXING_OF: Record<DiZhi, WuXing> = {
  zi:    "water", chou: "earth", yin: "wood",  mao:  "wood",
  chen:  "earth", si:   "fire",  wu_dz: "fire", wei: "earth",
  shen:  "metal", you:  "metal", xu:  "earth", hai: "water",
};

const HIDDEN_STEMS: Record<DiZhi, TianGan[]> = {
  zi:    ["gui"],
  chou:  ["ji", "gui", "xin"],
  yin:   ["jia", "bing", "wu"],
  mao:   ["yi"],
  chen:  ["wu", "yi", "gui"],
  si:    ["bing", "wu", "geng"],
  wu_dz: ["ding", "ji"],
  wei:   ["ji", "ding", "yi"],
  shen:  ["geng", "ren", "wu"],
  you:   ["xin"],
  xu:    ["wu", "xin", "ding"],
  hai:   ["ren", "jia"],
};

export function diZhiIndex(dz: DiZhi): number {
  return DIZHI_CODES.indexOf(dz);
}

export function diZhiFromIndex(i: number): DiZhi {
  const n = ((i % 12) + 12) % 12;
  return DIZHI_CODES[n] as DiZhi;
}

export function chineseOf(dz: DiZhi): string {
  return CHINESE[dz];
}

export function wuxingOf(dz: DiZhi): WuXing {
  return WUXING_OF[dz];
}

export function startHourOf(dz: DiZhi): number {
  return START_HOUR[dz];
}

export function hiddenStems(dz: DiZhi): TianGan[] {
  return HIDDEN_STEMS[dz];
}

/**
 * Hour 0-23 → DiZhi.
 * 子时 = 23:00-00:59 (index 0)；丑时 = 01:00-02:59；…
 * Mirrors Swift's `(hour + 1) % 24 / 2` formula.
 */
export function diZhiFromHour(hour: Int): DiZhi {
  const adjusted = ((hour + 1) % 24);
  const idx = Math.floor(adjusted / 2);
  return DIZHI_CODES[idx] as DiZhi;
}
type Int = number;
