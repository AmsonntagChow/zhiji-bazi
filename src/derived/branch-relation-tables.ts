/**
 * Branch relation tables — port of NatalBranchRelationEngine.swift static tables.
 * Used by analyzeSkeleton (and later the full analyze for relations layer).
 */
import type { DiZhi } from "../models/dizhi.ts";
import type { WuXing } from "../models/wuxing.ts";

// MARK: - 三合 / 三会

export interface SanHeEntry {
  branches: readonly DiZhi[];
  name: string;
  element: WuXing;
}

export const SAN_HE_TABLE: readonly SanHeEntry[] = [
  { branches: ["yin",  "wu_dz", "xu"],  name: "寅午戌三合火局", element: "fire"  },
  { branches: ["si",   "you",   "chou"], name: "巳酉丑三合金局", element: "metal" },
  { branches: ["shen", "zi",    "chen"], name: "申子辰三合水局", element: "water" },
  { branches: ["hai",  "mao",   "wei"],  name: "亥卯未三合木局", element: "wood"  },
];

export const SAN_HUI_TABLE: readonly SanHeEntry[] = [
  { branches: ["yin",  "mao", "chen"], name: "寅卯辰三会木局", element: "wood"  },
  { branches: ["si",   "wu_dz","wei"], name: "巳午未三会火局", element: "fire"  },
  { branches: ["shen", "you", "xu"],   name: "申酉戌三会金局", element: "metal" },
  { branches: ["hai",  "zi",  "chou"], name: "亥子丑三会水局", element: "water" },
];

// MARK: - 六合化气

const LIU_HE_PAIRS: readonly [DiZhi, DiZhi, WuXing][] = [
  ["zi",    "chou", "earth"],
  ["yin",   "hai",  "wood" ],
  ["mao",   "xu",   "fire" ],
  ["chen",  "you",  "metal"],
  ["si",    "shen", "water"],
  ["wu_dz", "wei",  "fire" ],
];

export function liuHeElement(a: DiZhi, b: DiZhi): WuXing | undefined {
  for (const [x, y, e] of LIU_HE_PAIRS) {
    if ((x === a && y === b) || (x === b && y === a)) return e;
  }
  return undefined;
}

// MARK: - 半合

const HALF_HE_PAIRS: readonly [DiZhi, DiZhi, WuXing, "前半" | "后半"][] = [
  ["yin",   "wu_dz", "fire",  "前半"],
  ["wu_dz", "xu",    "fire",  "后半"],
  ["shen",  "zi",    "water", "前半"],
  ["zi",    "chen",  "water", "后半"],
  ["hai",   "mao",   "wood",  "前半"],
  ["mao",   "wei",   "wood",  "后半"],
  ["si",    "you",   "metal", "前半"],
  ["you",   "chou",  "metal", "后半"],
];

export function halfHeElement(a: DiZhi, b: DiZhi): { element: WuXing; half: "前半" | "后半" } | undefined {
  for (const [x, y, e, half] of HALF_HE_PAIRS) {
    if ((x === a && y === b) || (x === b && y === a)) return { element: e, half };
  }
  return undefined;
}

// MARK: - 六冲

const CLASH_PAIRS: readonly [DiZhi, DiZhi][] = [
  ["zi",   "wu_dz"],
  ["chou", "wei"],
  ["yin",  "shen"],
  ["mao",  "you"],
  ["chen", "xu"],
  ["si",   "hai"],
];

export function isClash(a: DiZhi, b: DiZhi): boolean {
  for (const [x, y] of CLASH_PAIRS) {
    if ((x === a && y === b) || (x === b && y === a)) return true;
  }
  return false;
}

// MARK: - 六破 (相破)
// 子酉 / 卯午 / 寅亥 / 巳申 / 辰丑 / 戌未
const XIANG_PO_PAIRS: readonly [DiZhi, DiZhi][] = [
  ["zi",   "you"],
  ["mao",  "wu_dz"],
  ["yin",  "hai"],
  ["si",   "shen"],
  ["chen", "chou"],
  ["xu",   "wei"],
];

export function isXiangPo(a: DiZhi, b: DiZhi): boolean {
  for (const [x, y] of XIANG_PO_PAIRS) {
    if ((x === a && y === b) || (x === b && y === a)) return true;
  }
  return false;
}
