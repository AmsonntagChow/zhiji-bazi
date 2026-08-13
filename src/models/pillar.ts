/**
 * 柱 — port of TimingAware/Models/Pillar.swift.
 */
import {
  type TianGan, TIANGAN_CODES, tianGanIndex, tianGanFromIndex, chineseOf as ganChinese,
} from "./tiangan.ts";
import {
  type DiZhi, DIZHI_CODES, diZhiIndex, diZhiFromIndex, chineseOf as zhiChinese,
} from "./dizhi.ts";

export interface Pillar {
  readonly tianGan: TianGan;
  readonly diZhi: DiZhi;
}

export function pillarOf(tianGan: TianGan, diZhi: DiZhi): Pillar {
  return { tianGan, diZhi };
}

export function pillarChinese(p: Pillar): string {
  return ganChinese(p.tianGan) + zhiChinese(p.diZhi);
}

/**
 * 60-甲子 index. Matches Swift's iterative search to handle parity-mismatched
 * combinations gracefully (which shouldn't arise in normal calculation).
 */
export function sexagenaryIndex(p: Pillar): number {
  const ganIdx = tianGanIndex(p.tianGan);
  const zhiIdx = diZhiIndex(p.diZhi);
  let n = ganIdx;
  for (let i = 0; i < 6; i++) {
    if (n % 12 === zhiIdx) return n % 60;
    n += 10;
  }
  return ganIdx;
}

export function pillarFromSexagenaryIndex(index: number): Pillar {
  const idx = ((index % 60) + 60) % 60;
  return pillarOf(tianGanFromIndex(idx % 10), diZhiFromIndex(idx % 12));
}

// Re-exports (curated)
export {
  TIANGAN_CODES,
  DIZHI_CODES,
};
