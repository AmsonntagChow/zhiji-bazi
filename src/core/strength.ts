/**
 * determineStrength — port of TimingAware/Engine/Core/BaZiCalculator.swift::determineStrength.
 *
 * 这是引擎里最复杂的单个函数。三得+虚旺+双羊刃豁免+合化回流+量化验证 + 17 条 case-law 分支.
 * 任何分支顺序变化都会导致 fixture 漂——port 时不重构、不简化、按 Swift 行为照搬.
 */
import type { TianGan } from "../models/tiangan.ts";
import { tianGanIndex, wuxingOf as ganWuXing } from "../models/tiangan.ts";
import type { DiZhi } from "../models/dizhi.ts";
import { wuxingOf as zhiWuXing, chineseOf } from "../models/dizhi.ts";
import { type WuXing, WUXING_CODES, generator, controller } from "../models/wuxing.ts";
import type { Pillar } from "../models/pillar.ts";
import { hiddenStemWeights, seasonalMultiplier } from "./bazi-tables.ts";
import { rootStrength } from "../derived/fortune-helpers.ts";
import {
  analyzeSkeleton, type SkeletonRelation, type BranchRelationKind,
} from "../derived/natal-branch-skeleton.ts";
import type { BaZi } from "./bazi.ts";

export type StrengthLevel = "strong" | "slightlyStrong" | "balanced" | "slightlyWeak" | "weak";

export const STRENGTH_LEVEL_LABEL: Record<StrengthLevel, string> = {
  strong:         "身强",
  slightlyStrong: "偏强",
  balanced:       "中和",
  slightlyWeak:   "偏弱",
  weak:           "身弱",
};

export function isStrongLevel(level: StrengthLevel): boolean {
  return level === "strong" || level === "slightlyStrong";
}

export interface StrengthResult {
  isStrong: boolean;
  level: StrengthLevel;
  deLing: boolean;
  deDi: boolean;
  deShi: boolean;
  rootStrength: number;
  alliedRatio: number;
  description: string;
}

// 阳干日主羊刃地支
const YANG_REN_MAP: Record<string, DiZhi> = {
  jia:  "mao",
  bing: "wu_dz",
  wu:   "wu_dz",
  geng: "you",
  ren:  "zi",
};

function relationTransferShare(kind: BranchRelationKind): number {
  switch (kind) {
    case "liuHe":  return 0.3;
    case "halfHe": return 0.25;
    case "sanHe":  return 0.5;
    case "sanHui": return 0.6;
    default:       return 0;
  }
}

export function determineStrength(args: {
  dayMaster: TianGan;
  monthBranch: DiZhi;
  allPillars: readonly Pillar[];
  /** 提供完整 BaZi 让 analyzeSkeleton 跑——必须包括 4 柱 + isMale (skeleton 不读 isMale 但接口要求) */
  bazi: BaZi;
}): StrengthResult {
  const { dayMaster, monthBranch, allPillars } = args;
  const dayWX: WuXing = ganWuXing(dayMaster);
  const printWX: WuXing = generator(dayWX);
  const officerWX: WuXing = controller(dayWX);

  const natalBranches: DiZhi[] = allPillars.map((p) => p.diZhi as DiZhi);
  const natalStems: TianGan[] = allPillars.map((p) => p.tianGan as TianGan);

  // 用 skeleton 模式避免循环依赖
  const branchRelations: SkeletonRelation[] = analyzeSkeleton(args.bazi);

  // ── 得令 ──（月支本气 ∈ {日主, 印}）
  const monthMainWX: WuXing = zhiWuXing(monthBranch);
  const deLing = (monthMainWX === dayWX || monthMainWX === printWX);

  // ── 得地 ──（日主在地支有根，被冲支根气 ×0.7；众寡之辨:被冲方同支数多于冲方
  //   → 旺神发,不折 —— 滴天髓「旺者冲衰衰者拔」原注即以子午冲为例,D106 三票裁定）
  const CHONG_PAIR: Record<string, string> = {
    zi: "wu_dz", wu_dz: "zi", chou: "wei", wei: "chou", yin: "shen", shen: "yin",
    mao: "you", you: "mao", chen: "xu", xu: "chen", si: "hai", hai: "si",
  };
  const branchTally = new Map<string, number>();
  for (const b of natalBranches) branchTally.set(b as string, (branchTally.get(b as string) ?? 0) + 1);
  let rootStr = 0;
  const rootSources: { label: string; tier: string }[] = [];   // 判定依据写实用(D106续)
  for (const branch of natalBranches) {
    const branchRoot = rootStrength(dayMaster, [branch]);
    const isClashed = branchRelations.some((rel) => rel.kind === "liuChong" && rel.involving.includes(branch));
    let clashFactor = 1;
    if (isClashed) {
      const mine = branchTally.get(branch as string) ?? 1;
      const theirs = branchTally.get(CHONG_PAIR[branch as string] ?? "") ?? 0;
      clashFactor = mine > theirs ? 1.0 : 0.7;   // 旺神发,不折
    }
    rootStr += branchRoot * clashFactor;
    if (branchRoot > 0) {
      let best = 0;
      for (const { stem: hidden, weight } of hiddenStemWeights(branch)) {
        if (ganWuXing(hidden) === dayWX && weight > best) best = weight;
      }
      const tier = best >= 5 ? "本气" : best >= 2 ? "中气" : "余气";
      rootSources.push({ label: chineseOf(branch as DiZhi), tier });
    }
  }
  const deDi = rootStr >= 2.0;

  // ── 得势 ──（天干印比 + 藏干印比，按权重累计 ≥ 2.5）
  let supportCount = 0;
  let stemBijiPrintCount = 0;
  let stemOfficerCount = 0;
  for (let index = 0; index < natalStems.length; index++) {
    if (index === 2) continue; // 跳过日干本身（按 index 不按 enum ==）
    const stem = natalStems[index] as TianGan;
    if (ganWuXing(stem) === dayWX) {
      supportCount += 1;
      stemBijiPrintCount += 1;
    }
    if (ganWuXing(stem) === printWX) {
      supportCount += 1;
      stemBijiPrintCount += 1;
    }
    if (ganWuXing(stem) === officerWX) {
      stemOfficerCount += 1;
    }
  }
  // 地支官杀支数
  const branchOfficerCount = natalBranches.filter((branch) => {
    return hiddenStemWeights(branch).some(({ stem, weight }) => ganWuXing(stem) === officerWX && weight >= 2);
  }).length;
  const totalOfficerLoad = stemOfficerCount + branchOfficerCount;
  // 藏干印比累计
  for (const branch of natalBranches) {
    for (const { stem: hidden, weight } of hiddenStemWeights(branch)) {
      const hWX = ganWuXing(hidden);
      if (hWX === dayWX || hWX === printWX) {
        if (weight >= 3) supportCount += 0.5;
        else if (weight >= 2) supportCount += 0.3;
        else supportCount += 0.15;
      }
    }
  }
  const deShi = supportCount >= 2.5;

  // ── 三者得二 = 身强 ──
  const conditionsMet = (deLing ? 1 : 0) + (deDi ? 1 : 0) + (deShi ? 1 : 0);
  let isStrong = conditionsMet >= 2;

  // ── 量化验证：elementScores 加入合化回流 ──
  const scores: Record<WuXing, number> = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  for (const pillar of allPillars) {
    scores[ganWuXing(pillar.tianGan as TianGan)] += 5;
  }
  for (let i = 0; i < allPillars.length; i++) {
    const pillar = allPillars[i] as Pillar;
    const isMonthBranch = i === 1;
    const weights = hiddenStemWeights(pillar.diZhi as DiZhi);
    for (const { stem, weight } of weights) {
      let pts = weight;
      if (isMonthBranch) {
        const branchCombos = branchRelations.filter((rel) => {
          return rel.involving.includes(pillar.diZhi as DiZhi)
            && rel.element !== null
            && (["liuHe", "halfHe", "sanHe", "sanHui"] as const).some((k) => k === rel.kind);
        });
        const transferShare = branchCombos.reduce((acc, rel) => acc + relationTransferShare(rel.kind), 0);
        const cappedTransfer = Math.min(transferShare, 0.6);
        const mult = seasonalMultiplier(ganWuXing(stem), monthBranch);
        pts = weight * 2.0 * mult * (1 - cappedTransfer);
        const target = branchCombos[0]?.element;
        if (target && cappedTransfer > 0) {
          scores[target] += weight * 2.0 * cappedTransfer;
        }
      }
      scores[ganWuXing(stem)] += pts;
    }
  }

  const totalScore = WUXING_CODES.reduce((a, w) => a + scores[w], 0);
  // 印重身轻识别: 印 stems + 印为本气 branches 数量 ≥ 4 且 比劫 stems 数量 ≤ 1
  // → 印过多反压日主，alliedScore 中的 印 contribution 折半 (古典共识)
  let printCountTotal = 0;
  let bijiStemCount = 0;
  for (let i = 0; i < natalStems.length; i++) {
    if (i === 2) continue;
    const wx = ganWuXing(natalStems[i] as TianGan);
    if (wx === printWX) printCountTotal++;
    if (wx === dayWX) bijiStemCount++;
  }
  for (const b of natalBranches) {
    const primary = hiddenStemWeights(b).find((h) => h.weight >= 5);
    if (primary && ganWuXing(primary.stem) === printWX) printCountTotal++;
  }
  const isPrintOverload = printCountTotal >= 4 && bijiStemCount <= 1;
  const alliedScoreRaw = scores[dayWX] + scores[printWX];
  const alliedScore = isPrintOverload ? scores[dayWX] + scores[printWX] * 0.5 : alliedScoreRaw;
  const ratio = totalScore > 0 ? alliedScore / totalScore : 0.5;
  const adjustedRatio = ratio
    + (deLing ? 0.06 : 0)
    + (deDi ? 0.03 : 0)
    + (deShi ? 0.03 : 0);

  // 中和 + 均衡分布判定
  const allRatios: number[] = totalScore > 0
    ? WUXING_CODES.map((w) => scores[w] / totalScore).sort((a, b) => a - b)
    : [0, 0, 0, 0, 0];
  const maxElementRatio: number = allRatios[allRatios.length - 1] ?? 0;
  const lowRatios = allRatios.filter((x) => x < 0.08);
  const isBalancedDistribution = maxElementRatio <= 0.38 && lowRatios.length <= 1;
  const hasReasonableRoot = rootStr >= 1.5;

  let level: StrengthLevel;
  if (adjustedRatio >= 0.65) {
    const canBeStrong = deLing
      || rootStr >= 2.0
      || supportCount >= 3.5
      || adjustedRatio >= 0.75;
    const virtuallyRooted = rootStr < 1.0 && adjustedRatio < 0.75;
    if (!canBeStrong) {
      level = "slightlyStrong";
    } else if (virtuallyRooted) {
      level = "slightlyStrong";
    } else {
      level = "strong";
    }
  } else if (adjustedRatio >= 0.60 && conditionsMet >= 1 && rootStr >= 3.0 && stemBijiPrintCount >= 1) {
    level = "strong";
  } else if (adjustedRatio >= 0.45) {
    if (adjustedRatio <= 0.55 && isBalancedDistribution && hasReasonableRoot && ratio >= 0.45) {
      level = "balanced";
    } else if (rootStr >= 5 && conditionsMet >= 2 && ratio >= 0.50 && adjustedRatio >= 0.55) {
      level = "strong";
    } else if (adjustedRatio >= 0.55 && rootStr >= 4.0 && supportCount >= 3.0 && !isBalancedDistribution) {
      level = "strong";
    } else if (conditionsMet === 3 && rootStr >= 4.0 && adjustedRatio >= 0.50) {
      level = "strong";
    } else if (conditionsMet >= 2 && adjustedRatio >= 0.60 && rootStr >= 2.5 && supportCount >= 2.5) {
      level = "strong";
    } else if (conditionsMet >= 2 && rootStr >= 2.0 && stemBijiPrintCount >= 2) {
      level = "strong";
    } else if (conditionsMet >= 2 && rootStr >= 5.0 && stemBijiPrintCount >= 1) {
      level = "strong";
    } else if (conditionsMet >= 2 && rootStr >= 3.0 && stemBijiPrintCount >= 1 && adjustedRatio >= 0.55 && totalOfficerLoad <= 1) {
      level = "strong";
    } else if ((!deLing && conditionsMet <= 1 && ratio < 0.55 && rootStr < 3.0 && supportCount < 3.5)
              || (deLing && rootStr < 0.5 && ratio < 0.55)
              || (rootStr < 0.5 && ratio < 0.50)) {
      level = "slightlyWeak";
    } else if (deLing && conditionsMet === 1 && rootStr < 1.0 && supportCount < 2.5 && adjustedRatio < 0.55
               && !natalStems.some((s, idx) => idx !== 2 && (ganWuXing(s) === dayWX || ganWuXing(s) === printWX))) {
      // Fix-105: 仅得令、根弱、stems 无比劫无印，提到 0.55 防默认 slightlyStrong 误判.
      level = "slightlyWeak";
    } else {
      level = "slightlyStrong";
    }
  } else if (adjustedRatio >= 0.35) {
    if (rootStr >= 5 && ratio >= 0.33 && conditionsMet >= 1) {
      level = "slightlyStrong";
    } else if (rootStr >= 2.0 && conditionsMet >= 2 && ratio >= 0.34) {
      level = "balanced";
    } else if (conditionsMet >= 1 && rootStr >= 0.5 && stemBijiPrintCount >= 1 && totalOfficerLoad <= 2 && ratio >= 0.30) {
      level = "balanced";
    } else {
      level = "slightlyWeak";
    }
  } else if (adjustedRatio >= 0.25) {
    if (conditionsMet >= 1 && rootStr >= 2.0 && stemBijiPrintCount >= 1 && totalOfficerLoad <= 2 && ratio >= 0.28) {
      level = "balanced";
    } else {
      level = rootStr >= 2.0 ? "slightlyWeak" : "weak";
    }
  } else {
    level = "weak";
  }

  // 兜底：彻底虚旺 (无根 + 同党极低)
  if (rootStr < 0.5 && ratio <= 0.40) {
    level = "weak";
  }

  // 三得法硬规则: 加 alliedRatio >= 0.30 下限
  // (防 shenfeng_099 类: 同盟仅 0.15 但 deLing+rootStr 撑起 → 误判强)
  if (deLing && conditionsMet >= 2 && rootStr >= 1.0 && ratio >= 0.30
      && (level === "weak" || level === "slightlyWeak")) {
    level = "slightlyStrong";
  }
  if (conditionsMet === 0 && (level === "strong" || level === "slightlyStrong")) {
    level = "slightlyWeak";
  }

  // ── 虚旺后置识别（任氏《滴天髓》衰旺章 旺极似衰 / 衰极似旺）──
  const hasPrintInStems = natalStems.some((stem, idx) => idx !== 2 && ganWuXing(stem) === printWX);
  const hasPrintInBranches = natalBranches.some((branch) => {
    return hiddenStemWeights(branch).some(({ stem, weight }) => ganWuXing(stem) === printWX && weight >= 2);
  });
  // 双羊刃豁免：阳干日主 + 双羊刃地支
  const yangRen = YANG_REN_MAP[dayMaster];
  const yangRenCount = yangRen ? natalBranches.filter((b) => b === yangRen).length : 0;
  const isXuWang = !deLing
    && !hasPrintInStems
    && !hasPrintInBranches
    && ratio < 0.65
    && yangRenCount < 2;
  if (isXuWang && (level === "strong" || level === "slightlyStrong" || level === "balanced")) {
    level = "slightlyWeak";
  }

  isStrong = isStrongLevel(level);

  // 描述用 round-half-to-even 匹配 Swift `String(format:"%.1f")`.
  // toFixed(1) 用 half-away-from-zero (5.25 → 5.3) 跟 Swift 不一致.
  let desc = "";
  desc += deLing ? "得令·" : "失令·";
  // 根的写实描述:同支合并计数(双午/三卯),根浅时带成色(D106续,用户定稿三档)
  const tallyLabel = new Map<string, { n: number; tier: string }>();
  for (const src of rootSources) {
    const cur = tallyLabel.get(src.label);
    if (cur) cur.n += 1;
    else tallyLabel.set(src.label, { n: 1, tier: src.tier });
  }
  const NUM_CN = ["", "", "双", "三", "四"];
  const branchPhrase = [...tallyLabel.entries()]
    .map(([lb, v]) => (v.n >= 2 ? `${NUM_CN[v.n]}${lb}` : lb)).join("、");
  const tiers = [...new Set(rootSources.map((x) => x.tier))];
  if (deDi) {
    desc += `得地（通根${branchPhrase}）·`;
  } else if (rootStr > 0) {
    const tierNote = tiers.length === 1 ? `${branchPhrase}中${tiers[0]}` : `${branchPhrase}`;
    desc += `根浅（仅${tierNote}）·`;
  } else {
    desc += "失地·";
  }
  desc += deShi ? `得势（帮扶${formatHalfEven1(supportCount)}）` : "失势";
  if (isXuWang) desc += "·虚旺(无印失令)";
  desc += ` → ${STRENGTH_LEVEL_LABEL[level]}`;

  return {
    isStrong,
    level,
    deLing, deDi, deShi,
    rootStrength: rootStr,
    alliedRatio: ratio,
    description: desc,
  };
}

/**
 * Format number to 1 decimal matching Swift libc `String(format:"%.1f")`.
 *
 * 不能用 `x*10`+判 fraction：4.45 × 10 在 IEEE 754 会被 round 成 44.5 exactly，
 * 丢失"略大于 4.45"的信息。也不能用减法（差值会被 round 成相等）.
 *
 * 用 toPrecision(17) 拿到十进制完整表示，从字符串看实际位数判定 rounding：
 * - 第 2 位小数 < 5 → 向下 round
 * - 第 2 位小数 > 5 → 向上 round
 * - 第 2 位 = 5：后面全 0 ⇒ halfEven；后面有非 0 ⇒ 向上 round
 *
 * 例：
 * - 4.45 binary 4.4500...01776 → "4.4500000000000002" → 第 2 位 "5" 后面 "0..02" 非零 → 向上 → "4.5" ✓
 * - 3.15 binary 3.1499...99112 → "3.1499999999999999" → 第 2 位 "4" → 向下 → "3.1" ✓
 * - 5.25 binary 5.2500...exact → "5.2500000000000000" → 第 2 位 "5" 后全 0 ⇒ halfEven (2 even) → "5.2" ✓
 */
function formatHalfEven1(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";

  const sign = x < 0 ? "-" : "";
  const abs = Math.abs(x);
  // toPrecision(17) 给 17 sig digits，足够覆盖 IEEE 754 双精度的所有 distinct 值.
  const precise = abs.toPrecision(17);
  const dotIdx = precise.indexOf(".");
  // toPrecision 在 0/integer 上没有小数点
  if (dotIdx < 0) {
    return `${sign}${precise}.0`;
  }
  const intStr = precise.slice(0, dotIdx);
  const fracStr = precise.slice(dotIdx + 1);
  if (fracStr.length === 0) return `${sign}${intStr}.0`;
  // 取 1 位小数
  const firstChar = fracStr.charAt(0);
  const firstDigit = parseInt(firstChar, 10);
  if (fracStr.length === 1) {
    return `${sign}${intStr}.${firstChar}`;
  }
  const secondChar = fracStr.charAt(1);
  const restAfterSecond = fracStr.slice(2);
  let roundUp: boolean;
  if (secondChar < "5") {
    roundUp = false;
  } else if (secondChar > "5") {
    roundUp = true;
  } else {
    // === '5'
    const allZeros = /^0*$/.test(restAfterSecond);
    if (allZeros) {
      // exact half → halfEven
      roundUp = firstDigit % 2 !== 0;
    } else {
      // 5 followed by non-zero → round up
      roundUp = true;
    }
  }
  if (!roundUp) {
    return `${sign}${intStr}.${firstChar}`;
  }
  // round up: increment first decimal, possibly carry into intStr
  if (firstDigit < 9) {
    return `${sign}${intStr}.${firstDigit + 1}`;
  }
  // first digit is 9 → carry to int
  const intNum = parseInt(intStr, 10);
  return `${sign}${intNum + 1}.0`;
}

// silence unused import warning
const _t: number = tianGanIndex("jia");
void _t;
