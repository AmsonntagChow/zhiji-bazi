/**
 * NatalBranchRelationEngine.analyzeSkeleton — port of Swift version.
 *
 * Lightweight scan that returns kind/involving/element only, used by determineStrength
 * to avoid circular dependency (full analyze reads bazi.resolvedYongShen which calls back here).
 *
 * Full analyze with verdicts/strength/text is Phase C.
 */
import type { DiZhi } from "../models/dizhi.ts";
import type { WuXing } from "../models/wuxing.ts";
import type { BaZi } from "../core/bazi.ts";
import {
  SAN_HE_TABLE, SAN_HUI_TABLE, liuHeElement, halfHeElement, isClash,
} from "./branch-relation-tables.ts";

export type BranchRelationKind = "sanHui" | "sanHe" | "liuHe" | "halfHe" | "anHe" | "liuChong" | "xing" | "chuan";

export interface SkeletonRelation {
  kind: BranchRelationKind;
  involving: DiZhi[];
  element: WuXing | null;
}

export function analyzeSkeleton(bazi: BaZi): SkeletonRelation[] {
  const branches: DiZhi[] = [
    bazi.yearPillar.diZhi  as DiZhi,
    bazi.monthPillar.diZhi as DiZhi,
    bazi.dayPillar.diZhi   as DiZhi,
    bazi.hourPillar.diZhi  as DiZhi,
  ];
  const branchSet = new Set(branches);
  const result: SkeletonRelation[] = [];

  // 三会
  for (const e of SAN_HUI_TABLE) {
    if (e.branches.every((b) => branchSet.has(b))) {
      result.push({ kind: "sanHui", involving: [...e.branches], element: e.element });
    }
  }
  // 三合
  for (const e of SAN_HE_TABLE) {
    if (e.branches.every((b) => branchSet.has(b))) {
      result.push({ kind: "sanHe", involving: [...e.branches], element: e.element });
    }
  }
  // pairwise: 六合 / 半合 / 六冲
  for (let i = 0; i < branches.length; i++) {
    for (let j = i + 1; j < branches.length; j++) {
      const a = branches[i] as DiZhi;
      const b = branches[j] as DiZhi;
      const liu = liuHeElement(a, b);
      if (liu !== undefined) {
        result.push({ kind: "liuHe", involving: [a, b], element: liu });
        continue;
      }
      const half = halfHeElement(a, b);
      if (half !== undefined) {
        result.push({ kind: "halfHe", involving: [a, b], element: half.element });
        continue;
      }
      if (isClash(a, b)) {
        result.push({ kind: "liuChong", involving: [a, b], element: null });
      }
    }
  }
  return result;
}
