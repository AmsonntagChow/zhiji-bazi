/**
 * FortuneEngine 辅助函数 port — 不含完整 daYun 计算（那是 Phase C 的事）.
 * 当前只 port determineStrength 直接依赖的 rootStrength.
 */
import type { TianGan } from "../models/tiangan.ts";
import { wuxingOf as ganWuXing } from "../models/tiangan.ts";
import type { DiZhi } from "../models/dizhi.ts";
import { hiddenStemWeights } from "../core/bazi-tables.ts";

/** 日主在四支里的根：none=没有同五行藏干，weak=只有中气或余气，solid=至少一个本气根。只供文案用，不参与判定。 */
export function dayRootGrade(dayMaster: TianGan, branches: readonly DiZhi[]): "none" | "weak" | "solid" {
  const dayWX = ganWuXing(dayMaster);
  let grade: "none" | "weak" | "solid" = "none";
  for (const branch of branches) {
    for (const { stem, weight } of hiddenStemWeights(branch)) {
      if (ganWuXing(stem) !== dayWX) continue;
      if (weight >= 5) return "solid";
      grade = "weak";
    }
  }
  return grade;
}

/**
 * 根气强度（任氏滴天髓口径）：
 * 本气根（坐支同气，weight ≥ 5） = 3.0
 * 帝旺中气根（如午中己对戊，weight ≥ 3） = 1.0
 * 中气根（长生位等，weight ≥ 2） = 0.5
 * 余气根（墓库等） = 0.2
 *
 * 中气大幅降权防止"两个长生支凑出 3.0 得地"误判.
 */
export function rootStrength(stem: TianGan, branches: readonly DiZhi[]): number {
  const stemWX = ganWuXing(stem);
  let strength = 0;
  for (const branch of branches) {
    for (const { stem: hidden, weight } of hiddenStemWeights(branch)) {
      if (ganWuXing(hidden) === stemWX) {
        if (weight >= 5) strength += 3.0;
        else if (weight >= 3) strength += 1.0;
        else if (weight >= 2) strength += 0.5;
        else strength += 0.2;
      }
    }
  }
  return strength;
}
