/**
 * Multi-school 用神分析：每个派给出 yong 候选，再由 pickPrimary 选默认主推。
 * 扶抑派的首选直接取自主引擎 yongshen.ts，不是独立意见，别把各派当投票来数。
 *
 * 5 个流派 analyzer，每个返回 Optional<SchoolCandidate>:
 *   - 扶抑派 (FuYi): 看身强身弱，强则克泄弱则扶持
 *   - 格局派 (GeJu): 月令为格本，成格用格神
 *   - 调候派 (TiaoHou): 寒月用火，夏月用水
 *   - 病药派 (BingYao): 找命局之病，配药为用
 *   - 顺势派 (ShunShi): 极旺顺其势，从格/化气/一气
 */
import type { Pillar } from "../models/pillar.ts";
import type { TianGan } from "../models/tiangan.ts";
import type { DiZhi } from "../models/dizhi.ts";
import type { WuXing } from "../models/wuxing.ts";
import { wuxingOf as ganWuXing } from "../models/tiangan.ts";
import { generates, generator, overcomes, controller, chineseOf as wxChinese } from "../models/wuxing.ts";
import { hiddenStemWeights } from "./bazi-tables.ts";
import { dayRootGrade } from "../derived/fortune-helpers.ts";
import {
  elementScores, analyzeYongShen, YONGSHEN_STAGES, type YongShenResult, type YongShenStage,
} from "./yongshen.ts";
import { QTBJ_YONGSHEN } from "../data/qtbj-yongshen.ts";

export type School = "扶抑" | "格局" | "调候" | "病药" | "顺势";

export interface SchoolCandidate {
  school: School;
  yong: WuXing;
  xi: WuXing | null;
  ji: WuXing | null;
  /** 0-1，本派内部的把握程度。各派打分规则不同，不能跨派比大小，也不是准确率。 */
  confidence: number;
  reason: string;
  conditions: string[]; // 触发的条件，便于审计
}

export interface MultiSchoolResult {
  candidates: SchoolCandidate[]; // 所有触发的派
  primary: SchoolCandidate | null; // 默认主推，规则见 pickPrimary
  rationale: string; // 为什么 primary 是这个
}

// ======================================================
// 扶抑派 (FuYi) — primary delegate 到原 yongshen.ts + 2 个 alternatives
// ======================================================
export function analyzeFuYi(args: {
  dayMaster: TianGan;
  monthBranch: DiZhi;
  allPillars: readonly Pillar[];
  scores: Record<WuXing, number>;
  totalScore: number;
  isStrong: boolean;
}): SchoolCandidate[] {
  const { dayMaster, monthBranch, allPillars, scores, isStrong } = args;
  const dayElement = ganWuXing(dayMaster);
  const printElement = generator(dayElement);
  const foodElement = generates(dayElement);
  const wealthElement = overcomes(dayElement);
  const officerElement = controller(dayElement);

  const result = analyzeYongShen({ dayMaster, monthBranch, allPillars });
  const out: SchoolCandidate[] = [];
  // Primary
  out.push({
    school: "扶抑", yong: result.yongShen, xi: result.xiShen, ji: result.jiShen,
    confidence: 0.7, reason: result.method || "扶抑主推",
    conditions: ["primary_from_yongshen.ts"],
  });
  // 全 5 五行 ranked 作为扶抑 alternatives — 命理上每派都可能有不同合理取用
  const altsRanked: { wx: WuXing; conf: number; reason: string }[] = [];
  if (isStrong) {
    // 身强：克泄优先
    altsRanked.push(
      { wx: foodElement, conf: 0.55, reason: "alt: 食伤泄秀" },
      { wx: wealthElement, conf: 0.50, reason: "alt: 财耗" },
      { wx: officerElement, conf: 0.48, reason: "alt: 官杀克" },
      { wx: printElement, conf: 0.30, reason: "alt: 印化（少用）" },
      { wx: dayElement, conf: 0.25, reason: "alt: 比劫（少用）" },
    );
  } else {
    // 身弱：扶持优先
    altsRanked.push(
      { wx: printElement, conf: 0.55, reason: "alt: 印生扶" },
      { wx: dayElement, conf: 0.50, reason: "alt: 比劫帮身" },
      { wx: foodElement, conf: 0.40, reason: "alt: 食伤替代" },
      { wx: wealthElement, conf: 0.30, reason: "alt: 财（少用，需食伤通关）" },
      { wx: officerElement, conf: 0.28, reason: "alt: 官杀（少用，需印化）" },
    );
  }
  for (const a of altsRanked) {
    if (a.wx === result.yongShen) continue; // 跳过 primary
    out.push({
      school: "扶抑", yong: a.wx, xi: null, ji: null,
      confidence: a.conf, reason: a.reason, conditions: ["fuyi_alt_ranked"],
    });
  }
  return out;
}

// ======================================================
// 格局派 (GeJu)
// 规则：月令格神 → 用格神（财官印食 用本气）or 制神（杀伤刃用制者）
// ======================================================
export function analyzeGeJu(args: {
  dayMaster: TianGan;
  monthBranch: DiZhi;
  allPillars: readonly Pillar[];
  scores: Record<WuXing, number>;
  totalScore: number;
  patternName: string | null; // 已识别的格局
  patternFormed: boolean;
}): SchoolCandidate[] {
  const { dayMaster, allPillars, scores, totalScore, patternName, patternFormed } = args;
  if (!patternFormed || !patternName) return [];

  const dayElement = ganWuXing(dayMaster);
  const printElement = generator(dayElement);
  const foodElement = generates(dayElement);
  const wealthElement = overcomes(dayElement);
  const officerElement = controller(dayElement);

  let yong: WuXing | null = null;
  let reason = "";
  const conditions: string[] = [`pattern:${patternName}`];

  // 沈孝瞻原则：4 吉神格 (财官印食) 用本气；4 凶神格 (杀伤刃枭) 用制者
  if (patternName.includes("正财") || patternName.includes("偏财")) {
    yong = wealthElement;
    reason = `${patternName}成格，用财本气`;
  } else if (patternName.includes("正官")) {
    yong = officerElement;
    reason = `正官格成格，用官本气`;
  } else if (patternName.includes("正印") || patternName.includes("偏印")) {
    yong = printElement;
    reason = `${patternName}成格，用印本气`;
  } else if (patternName.includes("食神")) {
    yong = foodElement;
    reason = `食神格成格，用食神本气`;
  } else if (patternName.includes("七杀")) {
    // 杀格用印化或食制
    yong = scores[printElement] >= scores[foodElement] ? printElement : foodElement;
    reason = `七杀格用${yong === printElement ? "印化" : "食制"}`;
  } else if (patternName.includes("伤官")) {
    // 伤官格用财泄秀或印克
    if (scores[wealthElement] >= totalScore * 0.10) {
      yong = wealthElement;
      reason = `伤官格用财泄秀生财`;
    } else {
      yong = printElement;
      reason = `伤官格用印佩印护身`;
    }
  } else if (patternName.includes("阳刃") || patternName.includes("建禄")) {
    // 禄劫格用财官杀食
    if (scores[wealthElement] >= totalScore * 0.10) {
      yong = wealthElement;
      reason = `${patternName}用财`;
    } else if (scores[officerElement] >= totalScore * 0.10) {
      yong = officerElement;
      reason = `${patternName}用官杀制旺气`;
    } else {
      yong = foodElement;
      reason = `${patternName}用食伤泄`;
    }
  } else {
    return [];
  }

  if (yong === null) return [];

  const out: SchoolCandidate[] = [];
  out.push({
    school: "格局", yong, xi: null, ji: null,
    confidence: patternFormed ? 0.75 : 0.4, reason, conditions,
  });
  // 格局派 alt：
  //   4 吉神格 (财官印食): alt = 生神（生格神的元素），如财格→食伤生财
  //   4 凶神格 (杀伤刃枭): primary 已经是制神，不再重复加 alt
  const isJiShenGe = /正财|偏财|正官|正印|偏印|食神/.test(patternName);
  if (isJiShenGe) {
    const altYong = generator(yong);
    if (altYong !== yong) {
      out.push({
        school: "格局", yong: altYong, xi: null, ji: null,
        confidence: 0.45, reason: `alt: 生${wxChinese(yong)}的${wxChinese(altYong)}`,
        conditions: ["geju_generator_alt"],
      });
    }
  }
  return out;
}

// ======================================================
// 调候派 (TiaoHou)
// 规则：穷通宝鉴 10 干 × 12 月用神精要
// ======================================================
function monthIdxFromBranch(branch: DiZhi): number {
  const idx: Record<DiZhi, number> = {
    yin: 1,
    mao: 2,
    chen: 3,
    si: 4,
    wu_dz: 5,
    wei: 6,
    shen: 7,
    you: 8,
    xu: 9,
    hai: 10,
    zi: 11,
    chou: 12,
  };
  return idx[branch];
}

function computeTiaoHouConfidence(args: {
  scores: Record<WuXing, number>;
  totalScore: number;
  yong: WuXing;
}): number {
  const ratio = args.scores[args.yong] / Math.max(args.totalScore, 1);
  if (ratio < 0.10) return 0.85;
  if (ratio < 0.20) return 0.65;
  return 0.40;
}

export function analyzeTiaoHou(args: {
  dayMaster: TianGan;
  monthBranch: DiZhi;
  scores: Record<WuXing, number>;
  totalScore: number;
}): SchoolCandidate[] {
  const { dayMaster, monthBranch, scores, totalScore } = args;
  const monthIdx = monthIdxFromBranch(monthBranch);
  const entry = QTBJ_YONGSHEN[dayMaster]?.[monthIdx];
  if (!entry) return [];

  const primaryConfidence = computeTiaoHouConfidence({ scores, totalScore, yong: entry.yong });
  const out: SchoolCandidate[] = [{
    school: "调候",
    yong: entry.yong,
    xi: null,
    ji: null,
    confidence: primaryConfidence,
    reason: entry.reason,
    conditions: ["qtbj_primary"],
  }];

  if (entry.alt) {
    const altConfidence = computeTiaoHouConfidence({ scores, totalScore, yong: entry.alt }) * 0.7;
    const altReason = entry.reason.split("，").slice(1).join("，") || entry.reason;
    out.push({
      school: "调候",
      yong: entry.alt,
      xi: null,
      ji: null,
      confidence: altConfidence,
      reason: `alt: ${altReason}`,
      conditions: ["qtbj_alt"],
    });
  }

  return out;
}

// ======================================================
// 病药派 (BingYao)
// 规则：找命局最大"病"（破日主用神/格神 的元素），药为克它的元素
// ======================================================
export function analyzeBingYao(args: {
  dayElement: WuXing;
  scores: Record<WuXing, number>;
  totalScore: number;
  isStrong: boolean;
  allPillars: readonly Pillar[];
}): SchoolCandidate[] {
  const { dayElement, scores, totalScore, isStrong } = args;
  const printElement = generator(dayElement);
  const foodElement = generates(dayElement);
  const wealthElement = overcomes(dayElement);
  const officerElement = controller(dayElement);

  // 找"病"：身强时财官食伤太重，身弱时官杀食伤太重 OR 印太重 (印重)
  let bing: WuXing | null = null;
  let bingReason = "";

  if (!isStrong) {
    // 身弱：官杀过重 / 食伤过重 / 财太多 都是病
    const candidates: { wx: WuXing; score: number; label: string }[] = [
      { wx: officerElement, score: scores[officerElement], label: "官杀" },
      { wx: foodElement, score: scores[foodElement], label: "食伤" },
      { wx: wealthElement, score: scores[wealthElement], label: "财" },
    ];
    candidates.sort((a, b) => b.score - a.score);
    if (candidates[0]!.score >= totalScore * 0.30) {
      bing = candidates[0]!.wx;
      bingReason = `身弱${candidates[0]!.label}(${wxChinese(candidates[0]!.wx)})${(candidates[0]!.score/totalScore*100).toFixed(0)}%过重为病`;
    }
  } else {
    // 身强：印旺为枭神病 OR 比劫太重
    if (scores[printElement] >= totalScore * 0.35) {
      bing = printElement;
      bingReason = `身强印${wxChinese(printElement)}过重(${(scores[printElement]/totalScore*100).toFixed(0)}%)，印为病`;
    }
  }

  if (bing === null) return [];

  // 药 = 克病者
  const yao = controller(bing);
  const out: SchoolCandidate[] = [];
  out.push({
    school: "病药", yong: yao, xi: null, ji: bing,
    confidence: 0.6, reason: `${bingReason}，药取${wxChinese(yao)}克之`,
    conditions: [`病:${wxChinese(bing)}`, `药:${wxChinese(yao)}`],
  });
  // alt: 药的生者 (扶药)
  const yaoSrc = generator(yao);
  out.push({
    school: "病药", yong: yaoSrc, xi: null, ji: bing,
    confidence: 0.4, reason: `alt: ${wxChinese(yaoSrc)}生${wxChinese(yao)}扶药`,
    conditions: ["bingyao_alt_helper"],
  });
  return out;
}

// ======================================================
// 顺势派 (ShunShi) — v2 加入两气成象 + 化气格 + 放宽阈值
// 规则：从强 / 从弱 / 一气专旺 / 两气成象 / 化气
// ======================================================
export function analyzeShunShi(args: {
  dayElement: WuXing;
  scores: Record<WuXing, number>;
  totalScore: number;
  hasDayRoot: boolean;
  /** 日主有中气或余气根，但没达到本派的强根标准。只影响文案。 */
  hasWeakRoot?: boolean;
}): SchoolCandidate[] {
  const { dayElement, scores, totalScore, hasDayRoot, hasWeakRoot = false } = args;

  const sortedScores = Object.entries(scores).sort(([, a], [, b]) => b - a);
  const top = sortedScores[0]!;
  const top2 = sortedScores[1]!;
  const topRatio = top[1] / totalScore;
  const top2Ratio = top2[1] / totalScore;

  if (topRatio < 0.40) return []; // 没有任何特别旺的元素

  const topWx = top[0] as WuXing;
  const top2Wx = top2[0] as WuXing;
  const printElement = generator(dayElement);
  const foodElement = generates(dayElement);

  const out: SchoolCandidate[] = [];

  // === 1. 两气成象 (top1+top2 ≥ 80%, top2 ≥ 25%) ===
  if (topRatio + top2Ratio >= 0.80 && top2Ratio >= 0.25) {
    const isWoodFire = (topWx === "wood" && top2Wx === "fire") || (topWx === "fire" && top2Wx === "wood");
    const isFireEarth = (topWx === "fire" && top2Wx === "earth") || (topWx === "earth" && top2Wx === "fire");
    const isEarthMetal = (topWx === "earth" && top2Wx === "metal") || (topWx === "metal" && top2Wx === "earth");
    const isMetalWater = (topWx === "metal" && top2Wx === "water") || (topWx === "water" && top2Wx === "metal");
    const isWaterWood = (topWx === "water" && top2Wx === "wood") || (topWx === "wood" && top2Wx === "water");
    const isAdjacent = isWoodFire || isFireEarth || isEarthMetal || isMetalWater || isWaterWood;
    if (isAdjacent) {
      // 两气相生 = 顺势成象，取后行（食伤）为秀气
      const isSrcDayMaster = topWx === dayElement || top2Wx === dayElement;
      // 取生出的那一方为 yong
      const downstream = generates(topWx) === top2Wx ? top2Wx : topWx;
      out.push({
        school: "顺势", yong: downstream, xi: null, ji: null,
        confidence: 0.85,
        reason: `两气成象 ${wxChinese(topWx)}+${wxChinese(top2Wx)} 占 ${((topRatio+top2Ratio)*100).toFixed(0)}%，取下游 ${wxChinese(downstream)} 泄秀`,
        conditions: ["liangQiChengXiang"],
      });
      // alt: 上游也可
      const upstream = downstream === topWx ? top2Wx : topWx;
      out.push({
        school: "顺势", yong: upstream, xi: null, ji: null,
        confidence: 0.55, reason: `alt: 上游 ${wxChinese(upstream)} 也是顺势`,
        conditions: ["liangQiChengXiang_alt"],
      });
      return out;
    }
  }

  // === 2. 从强格 (日主+印 ≥ 60%) — 阈值从 70% 放宽到 60% ===
  // R2严(2026-05-29 从格审计): 加日主自身占比下限 —— 否则印重身弱(印堆出来的)被误判从强。
  // 与 pattern-engine / yongshen.ts 的从强护栏同口径。0.60 阈值本身待 R6 统一。
  if (topWx === dayElement || topWx === printElement) {
    const sameClass = scores[dayElement] + scores[printElement];
    const sameRatio = sameClass / totalScore;
    if (sameRatio >= 0.60 && scores[dayElement] / totalScore >= 0.30) {
      const yong = scores[dayElement] >= scores[printElement] ? dayElement : printElement;
      const conf = sameRatio >= 0.75 ? 0.85 : 0.78;  // 越极端越自信
      out.push({
        school: "顺势", yong, xi: null, ji: null,
        confidence: conf, reason: `从强格：日主+印占 ${(sameRatio*100).toFixed(0)}%，顺势用旺`,
        conditions: ["congQiang", `sameRatio:${sameRatio.toFixed(2)}`],
      });
      out.push({
        school: "顺势", yong: foodElement, xi: null, ji: null,
        confidence: 0.50, reason: `alt: 食伤 ${wxChinese(foodElement)} 泄旺秀气`,
        conditions: ["congQiang_food_alt"],
      });
      return out;
    }
  } else if (!hasDayRoot && topRatio >= 0.50) {
    out.push({
      school: "顺势", yong: topWx, xi: null, ji: null,
      confidence: 0.75, reason: `从弱格：${hasWeakRoot ? "日主只有弱根，未达本派强根标准" : "日主无根"}，${wxChinese(topWx)}占${(topRatio*100).toFixed(0)}%顺其势`,
      conditions: ["congRuo"],
    });
    out.push({
      school: "顺势", yong: generator(topWx), xi: null, ji: null,
      confidence: 0.45, reason: `alt: ${wxChinese(generator(topWx))}生最旺神`,
      conditions: ["congRuo_helper_alt"],
    });
  } else if (topRatio >= 0.60) {
    out.push({
      school: "顺势", yong: topWx, xi: null, ji: null,
      confidence: 0.65, reason: `${wxChinese(topWx)}占${(topRatio*100).toFixed(0)}%极旺，顺势用之`,
      conditions: ["yiQiCheng"],
    });
    out.push({
      school: "顺势", yong: generates(topWx), xi: null, ji: null,
      confidence: 0.45, reason: `alt: ${wxChinese(generates(topWx))}泄旺`,
      conditions: ["yiQiCheng_food_alt"],
    });
  }
  return out;
}

// ======================================================
// Top-level: 调用所有派的 analyzer 返回候选 list
// ======================================================
export function analyzeMultiSchool(args: {
  dayMaster: TianGan;
  monthBranch: DiZhi;
  allPillars: readonly Pillar[];
  isStrong: boolean;
  patternName: string | null;
  patternFormed: boolean;
}): MultiSchoolResult {
  const { dayMaster, monthBranch, allPillars, isStrong, patternName, patternFormed } = args;
  const dayElement = ganWuXing(dayMaster);
  const scores = elementScores({ allPillars, monthBranch });
  const totalScore = (Object.values(scores) as number[]).reduce((a, b) => a + b, 0);

  // 本派强根标准：任一地支本气(权重 ≥5)为日主同类或印星
  const hasDayRoot = (() => {
    for (const p of allPillars) {
      for (const { stem, weight } of hiddenStemWeights(p.diZhi)) {
        if (weight >= 5 && (ganWuXing(stem) === dayElement || ganWuXing(stem) === generator(dayElement))) return true;
      }
    }
    return false;
  })();

  const candidates: SchoolCandidate[] = [];
  candidates.push(...analyzeFuYi({ dayMaster, monthBranch, allPillars, scores, totalScore, isStrong }));
  candidates.push(...analyzeGeJu({ dayMaster, monthBranch, allPillars, scores, totalScore, patternName, patternFormed }));
  candidates.push(...analyzeTiaoHou({ dayMaster, monthBranch, scores, totalScore }));
  candidates.push(...analyzeBingYao({ dayElement, scores, totalScore, isStrong, allPillars }));
  candidates.push(...analyzeShunShi({ dayElement, scores, totalScore, hasDayRoot, hasWeakRoot: dayRootGrade(dayMaster, allPillars.map((p) => p.diZhi)) !== "none" }));

  const primary = pickPrimary(candidates);
  const rationale = !primary
    ? "无任一派触发"
    : primary.school === "顺势"
      ? `${candidates.length} 个候选，顺势派达到 ${SHUNSHI_OVERRIDE}，以顺势派为主推`
      : `${candidates.length} 个候选，顺势派未达到 ${SHUNSHI_OVERRIDE}，主推沿用主引擎的取用`;

  return { candidates, primary, rationale };
}

/** 顺势派达到这个分数（两气成象或极旺的从强格）才覆盖主引擎。 */
const SHUNSHI_OVERRIDE = 0.80;

/**
 * 选默认主推：顺势派达到 SHUNSHI_OVERRIDE 就用顺势派，否则用扶抑派首选，也就是主引擎的结果。
 *
 * 调候派不在这里覆盖：它的分数只看所需五行的占比，不看月份寒热，春秋月也会给高分。
 * 真正的寒暑盘由主引擎 yongshen.ts 的「调候优先」分支处理。
 */
export function pickPrimary(candidates: SchoolCandidate[]): SchoolCandidate | null {
  const byKind = (k: School) => candidates.find((c) => c.school === k);
  const shunShi = byKind("顺势");
  if (shunShi && shunShi.confidence >= SHUNSHI_OVERRIDE) return shunShi;
  return byKind("扶抑") ?? candidates[0] ?? null;
}

export interface SchoolNote {
  school: School;
  yong: WuXing;
  /** 是否和本盘用神相同 */
  agrees: boolean;
  /** 本派自己的理由 */
  view: string;
  /** 本盘为什么没有采用本派。用神相同时为 null */
  whyNot: string | null;
}

export interface SelectionNote {
  /** 本盘取法属于哪一派（通关不属于五派，单列） */
  school: School | "通关";
  stage: YongShenStage;
  method: string;
  summary: string;
  schools: SchoolNote[];
  confidenceNote: string;
}

const STAGE_LABEL: Record<YongShenStage, string> = {
  调候: "调候", 格局: "格局", 顺势: "从格", 病药扶抑: "病药和扶抑",
};

/** 主引擎的取法属于哪一派。病药和扶抑在同一步里判断，靠 method 的前缀分开。 */
function schoolOf(result: YongShenResult): SelectionNote["school"] {
  if (result.stage !== "病药扶抑") return result.stage;
  if (result.method.startsWith("通关")) return "通关";
  return result.method.startsWith("扶抑") ? "扶抑" : "病药";
}

/**
 * 说明本盘用神在哪一步定下，以及其他流派的首选为什么没有采用。
 * 原因来自主引擎的判断记录，不另行推测。扶抑派首选就是主引擎结果，所以不列为独立一派。
 */
export function explainSelection(candidates: readonly SchoolCandidate[], result: YongShenResult): SelectionNote {
  const order = (stage: YongShenStage): number => YONGSHEN_STAGES.indexOf(stage);
  const schools: SchoolNote[] = [];
  for (const school of ["调候", "格局", "顺势", "病药"] as const) {
    const head = candidates.find((c) => c.school === school && !c.reason.startsWith("alt:"));
    if (!head) continue;
    const stage: YongShenStage = school === "病药" ? "病药扶抑" : school;
    const agrees = head.yong === result.yongShen;
    let whyNot: string | null;
    if (agrees) whyNot = null;
    else if (order(stage) > order(result.stage)) {
      whyNot = `本盘在${STAGE_LABEL[result.stage]}这一步已经定下用神，后面的没有再看`;
    } else if (stage === result.stage) {
      whyNot = `本盘在这一步取的是「${result.method}」，取法不同`;
    } else whyNot = result.notTaken[stage] ?? "本盘没有采用这一步";
    schools.push({ school, yong: head.yong, agrees, view: head.reason, whyNot });
  }
  return {
    school: schoolOf(result),
    stage: result.stage,
    method: result.method,
    summary: `依次看调候、格局、从格、病药和扶抑，先满足的先用。本盘在${STAGE_LABEL[result.stage]}这一步定下，依据是「${result.method}」，用神为${wxChinese(result.yongShen)}。`,
    schools,
    confidenceNote: "confidence 是各派内部的把握程度，各派打分规则不同，不能跨派比较，也不是准确率。分数最高的候选不等于更合适的用神。",
  };
}
