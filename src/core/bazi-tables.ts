/**
 * BaZi lookup tables — port of BaZiCalculator.swift static tables.
 *
 * These are pure data: hidden stems per branch, seasonal element per month branch,
 * and the 旺相休囚死 multiplier. No business logic; just查表.
 */
import type { DiZhi } from "../models/dizhi.ts";
import type { TianGan } from "../models/tiangan.ts";
import { generates as wxGenerates, overcomes as wxOvercomes, type WuXing } from "../models/wuxing.ts";

export interface HiddenStemEntry {
  stem: TianGan;
  weight: number;
}

/** 藏干权重（本气5/中气2-3/余气1，单支取8分满）— 子平真诠口径. */
export function hiddenStemWeights(branch: DiZhi): readonly HiddenStemEntry[] {
  switch (branch) {
    case "zi":    return [{ stem: "gui", weight: 8 }];
    case "chou":  return [{ stem: "ji", weight: 5 }, { stem: "gui", weight: 2 }, { stem: "xin", weight: 1 }];
    case "yin":   return [{ stem: "jia", weight: 5 }, { stem: "bing", weight: 2 }, { stem: "wu", weight: 1 }];
    case "mao":   return [{ stem: "yi", weight: 8 }];
    case "chen":  return [{ stem: "wu", weight: 5 }, { stem: "yi", weight: 2 }, { stem: "gui", weight: 1 }];
    case "si":    return [{ stem: "bing", weight: 5 }, { stem: "wu", weight: 2 }, { stem: "geng", weight: 1 }];
    case "wu_dz": return [{ stem: "ding", weight: 5 }, { stem: "ji", weight: 3 }];
    case "wei":   return [{ stem: "ji", weight: 5 }, { stem: "ding", weight: 2 }, { stem: "yi", weight: 1 }];
    case "shen":  return [{ stem: "geng", weight: 5 }, { stem: "ren", weight: 2 }, { stem: "wu", weight: 1 }];
    case "you":   return [{ stem: "xin", weight: 8 }];
    case "xu":    return [{ stem: "wu", weight: 5 }, { stem: "xin", weight: 2 }, { stem: "ding", weight: 1 }];
    case "hai":   return [{ stem: "ren", weight: 5 }, { stem: "jia", weight: 3 }];
  }
}

/** 月支当令五行：春木 / 夏火 / 秋金 / 冬水 / 四库土. */
export function seasonalElement(monthBranch: DiZhi): WuXing {
  switch (monthBranch) {
    case "yin": case "mao":           return "wood";
    case "si":  case "wu_dz":         return "fire";
    case "shen": case "you":          return "metal";
    case "hai": case "zi":            return "water";
    case "chen": case "xu":
    case "chou": case "wei":          return "earth";
  }
}

/**
 * 旺相休囚死 multiplier — 标准值：旺=1.0, 相=0.8, 休=0.6, 囚=0.4, 死=0.2.
 * - 旺：当令本气
 * - 相：令生我（季节生五行）
 * - 休：我生令（五行生季节）
 * - 囚：我克令（五行克季节）
 * - 死：令克我（季节克五行）
 */
export function seasonalMultiplier(element: WuXing, monthBranch: DiZhi): number {
  const seasonal = seasonalElement(monthBranch);
  if (element === seasonal) return 1.0;            // 旺
  if (wxGenerates(seasonal) === element) return 0.8; // 相
  if (wxGenerates(element) === seasonal) return 0.6; // 休
  if (wxOvercomes(element) === seasonal) return 0.4; // 囚
  return 0.2;                                       // 死
}
