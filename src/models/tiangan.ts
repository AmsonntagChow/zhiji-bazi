/**
 * 天干 — port of TimingAware/Models/TianGan.swift.
 * 0-indexed canonical ordering: 甲乙丙丁戊己庚辛壬癸.
 */
import type { WuXing } from "./wuxing.ts";

export const TIANGAN_CODES = [
  "jia", "yi", "bing", "ding", "wu", "ji", "geng", "xin", "ren", "gui",
] as const;
export type TianGan = (typeof TIANGAN_CODES)[number];

const CHINESE: Record<TianGan, string> = {
  jia:  "甲", yi:   "乙", bing: "丙", ding: "丁", wu:   "戊",
  ji:   "己", geng: "庚", xin:  "辛", ren:  "壬", gui:  "癸",
};

const WUXING_OF: Record<TianGan, WuXing> = {
  jia: "wood",  yi:   "wood",
  bing: "fire", ding: "fire",
  wu:  "earth", ji:   "earth",
  geng: "metal", xin: "metal",
  ren: "water", gui:  "water",
};

export function tianGanIndex(tg: TianGan): number {
  return TIANGAN_CODES.indexOf(tg);
}

export function tianGanFromIndex(i: number): TianGan {
  const n = ((i % 10) + 10) % 10;
  return TIANGAN_CODES[n] as TianGan;
}

export function chineseOf(tg: TianGan): string {
  return CHINESE[tg];
}

export function wuxingOf(tg: TianGan): WuXing {
  return WUXING_OF[tg];
}

export function isYang(tg: TianGan): boolean {
  return tianGanIndex(tg) % 2 === 0;
}
