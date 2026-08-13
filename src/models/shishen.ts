/**
 * 十神 — port of FortuneEngine.ShiShen (Swift defines it inside FortuneEngine namespace).
 * Pulled out as standalone model for clarity.
 */
import { type TianGan, isYang, wuxingOf as ganWuXing } from "./tiangan.ts";

export const SHISHEN_CODES = [
  "biJian", "jieCai", "shiShen", "shangGuan",
  "zhengCai", "pianCai", "zhengGuan", "qiSha",
  "zhengYin", "pianYin",
] as const;
export type ShiShen = (typeof SHISHEN_CODES)[number];

const CHINESE: Record<ShiShen, string> = {
  biJian:    "比肩",
  jieCai:    "劫财",
  shiShen:   "食神",
  shangGuan: "伤官",
  zhengCai:  "正财",
  pianCai:   "偏财",
  zhengGuan: "正官",
  qiSha:     "七杀",
  zhengYin:  "正印",
  pianYin:   "偏印",
};

export function shiShenChinese(ss: ShiShen): string {
  return CHINESE[ss];
}

/**
 * 计算十神：dayStem 的角度看 otherStem 是什么十神。
 * 同我同阴阳=比肩；同我异阴阳=劫财；
 * 我生同=食神；我生异=伤官；
 * 我克异=正财；我克同=偏财；
 * 克我异=正官；克我同=七杀；
 * 生我异=正印；生我同=偏印。
 */
export function shiShenOf(dayStem: TianGan, otherStem: TianGan): ShiShen {
  const dayWX = ganWuXing(dayStem);
  const otherWX = ganWuXing(otherStem);
  const sameYinYang = isYang(dayStem) === isYang(otherStem);

  if (otherWX === dayWX) return sameYinYang ? "biJian" : "jieCai";
  if (generates(dayWX) === otherWX) return sameYinYang ? "shiShen" : "shangGuan";
  if (overcomes(dayWX) === otherWX) return sameYinYang ? "pianCai" : "zhengCai";
  if (overcomes(otherWX) === dayWX) return sameYinYang ? "qiSha" : "zhengGuan";
  if (generates(otherWX) === dayWX) return sameYinYang ? "pianYin" : "zhengYin";
  throw new Error(`Cannot determine shiShen for ${dayStem} vs ${otherStem}`);
}

// Local helpers (avoid circular import)
import { generates, overcomes, type WuXing } from "./wuxing.ts";
type _ = WuXing;
