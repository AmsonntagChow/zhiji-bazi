/**
 * 五行 — port of TimingAware/Models/WuXing.swift.
 * Pure data + relation lookups, no UI/Color (which is the only thing the Swift version added on top).
 */
export const WUXING_CODES = ["wood", "fire", "earth", "metal", "water"] as const;
export type WuXing = (typeof WUXING_CODES)[number];

const CHINESE: Record<WuXing, string> = {
  wood:  "木",
  fire:  "火",
  earth: "土",
  metal: "金",
  water: "水",
};

const GENERATES: Record<WuXing, WuXing> = {
  wood:  "fire",
  fire:  "earth",
  earth: "metal",
  metal: "water",
  water: "wood",
};

const OVERCOMES: Record<WuXing, WuXing> = {
  wood:  "earth",
  fire:  "metal",
  earth: "water",
  metal: "wood",
  water: "fire",
};

export function chineseOf(wx: WuXing): string {
  return CHINESE[wx];
}

export function generates(wx: WuXing): WuXing {
  return GENERATES[wx];
}

export function overcomes(wx: WuXing): WuXing {
  return OVERCOMES[wx];
}

/** Element X such that X.generates === target. */
export function generator(target: WuXing): WuXing {
  for (const wx of WUXING_CODES) if (GENERATES[wx] === target) return wx;
  throw new Error(`No generator for ${target}`);
}

/** Element X such that X.overcomes === target. */
export function controller(target: WuXing): WuXing {
  for (const wx of WUXING_CODES) if (OVERCOMES[wx] === target) return wx;
  throw new Error(`No controller for ${target}`);
}
