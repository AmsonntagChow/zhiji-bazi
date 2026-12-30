import type { BaZi } from "../core/bazi.ts";
import { hiddenStemWeights, seasonalElement } from "../core/bazi-tables.ts";
import type { StrengthResult } from "../core/strength.ts";
import { dayRootGrade, rootStrength } from "../derived/fortune-helpers.ts";
import { isClash } from "../derived/branch-relation-tables.ts";
import {
  type Distribution, type Evidence, distribution as shiShenDistribution,
} from "../derived/shishen-distribution.ts";
import type { DiZhi } from "../models/dizhi.ts";
import { chineseOf as zhiChinese } from "../models/dizhi.ts";
import type { TianGan } from "../models/tiangan.ts";
import { chineseOf as ganChinese, wuxingOf as ganWuXing } from "../models/tiangan.ts";
import type { ShiShen } from "../models/shishen.ts";
import { shiShenChinese, shiShenOf } from "../models/shishen.ts";
import {
  type WuXing, chineseOf as wxChinese, controller, generates, generator, overcomes,
} from "../models/wuxing.ts";

export const PATTERN_CODES = [
  "zhengGuan", "qiSha", "zhengCai", "pianCai", "zhengYin", "pianYin", "shiShen", "shangGuan",
  "jianLu", "yangRen",
  "congCai", "congSha", "congEr", "congShi",
  "quZhi", "yanShang", "jiaSe", "congGe", "runXia",
  "huaTu", "huaJin", "huaShui", "huaMu", "huaHuo",
  "shangGuanPeiYin", "shiShenZhiSha", "shaYinXiangSheng", "guanYinXiangSheng", "caiGuanXiangSheng",
  "caiZiRuoSha", "muWuTongXin", "quGuanLiuSha", "shangGuanShangJin",
  "none",
] as const;
export type Pattern = (typeof PATTERN_CODES)[number];

export const FORMATION_STATE_CODES = [
  "clean", "formedWithFlaw", "brokenButRescued", "broken", "special", "geShenNotRevealed",
] as const;
export type FormationState = (typeof FORMATION_STATE_CODES)[number];

export type BreakReason =
  | { type: "monthBranchClashed"; with: DiZhi }
  | { type: "monthBranchCombined"; to: WuXing }
  | { type: "monthBranchIntoLocal"; element: WuXing }
  | { type: "tabooStemTransparent"; role: ShiShen }
  | { type: "geShenStemBound"; by: TianGan }
  | { type: "guanShaMixed" }
  | { type: "dayWeakOverloaded" }
  | { type: "dayStrongNoOutlet" }
  | { type: "other"; text: string };

export type RescuePath =
  | { type: "yinResolvesOfficer" }
  | { type: "foodControlsKill" }
  | { type: "yinProtectsGod" }
  | { type: "stemCombinesTaboo"; stem: TianGan }
  | { type: "branchCombineResolvesClash"; branches: DiZhi[] }
  | { type: "elementBridge"; via: WuXing };

export interface PatternResult {
  pattern: Pattern;
  isFormed: boolean;
  breakReason: string | null;
  patternGod: WuXing | null;
  favorableElements: WuXing[];
  unfavorableElements: WuXing[];
  description: string;
  isComposite: boolean;
  compositeEvidence: Evidence[];
  primaryYongSuggestion: WuXing | null;
  formationState: FormationState;
  breakReasons: BreakReason[];
  rescuePaths: RescuePath[];
  /** 副格特征 tag — e.g. "归禄"、"日禄归时" */
  secondaryTags?: string[];
}

const PATTERN_LABEL: Record<Pattern, string> = {
  zhengGuan: "正官格",
  qiSha: "七杀格",
  zhengCai: "正财格",
  pianCai: "偏财格",
  zhengYin: "正印格",
  pianYin: "偏印格",
  shiShen: "食神格",
  shangGuan: "伤官格",
  jianLu: "建禄格",
  yangRen: "阳刃格",
  congCai: "从财格",
  congSha: "从杀格",
  congEr: "从儿格",
  congShi: "从势格",
  quZhi: "曲直格",
  yanShang: "炎上格",
  jiaSe: "稼穑格",
  congGe: "从革格",
  runXia: "润下格",
  huaTu: "甲己化土格",
  huaJin: "乙庚化金格",
  huaShui: "丙辛化水格",
  huaMu: "丁壬化木格",
  huaHuo: "戊癸化火格",
  shangGuanPeiYin: "伤官配印格",
  shiShenZhiSha: "食神制杀格",
  shaYinXiangSheng: "杀印相生格",
  guanYinXiangSheng: "官印相生格",
  caiGuanXiangSheng: "财官相生格",
  caiZiRuoSha: "财滋弱杀格",
  muWuTongXin: "母吾同心格",
  quGuanLiuSha: "去官留杀格",
  shangGuanShangJin: "伤官伤尽格",
  none: "无明显格局",
};

const FORMATION_STATE_LABEL: Record<FormationState, string> = {
  clean: "格局清纯",
  formedWithFlaw: "格成有瑕",
  brokenButRescued: "偏格有救",
  broken: "偏格待调",
  special: "特殊格",
  geShenNotRevealed: "格神未透",
};

const LIN_GUAN_MAP: Partial<Record<TianGan, DiZhi>> = {
  jia: "yin", yi: "mao", bing: "si", ding: "wu_dz", wu: "si",
  ji: "wu_dz", geng: "shen", xin: "you", ren: "hai", gui: "zi",
};

const DI_WANG_MAP: Partial<Record<TianGan, DiZhi>> = {
  jia: "mao", bing: "wu_dz", wu: "wu_dz", geng: "you", ren: "zi",
};

// 十二长生·起长生支（甲长生亥/乙午/丙戊寅/丁己酉/庚巳/辛子/壬申/癸卯）。R1 根质地分档用。
const CHANG_SHENG_MAP: Partial<Record<TianGan, DiZhi>> = {
  jia: "hai", yi: "wu_dz", bing: "yin", ding: "you", wu: "yin",
  ji: "you", geng: "si", xin: "zi", ren: "shen", gui: "mao",
};

// 三刑组（完整三刑=三支齐到）：寅巳申 无恩之刑 / 丑戌未 恃势之刑。子卯相刑、自刑力微，不计入"夺根"。
const SAN_XING_GROUPS: readonly DiZhi[][] = [
  ["yin", "si", "shen"],
  ["chou", "xu", "wei"],
];

// 帝旺支（根质地用，含阴干：乙寅/丁巳/己巳/辛申/癸亥）。与羊刃专用的 DI_WANG_MAP 分开 —— 后者只阳干、不可污染。
const DI_WANG_ROOT_MAP: Partial<Record<TianGan, DiZhi>> = {
  jia: "mao", yi: "yin", bing: "wu_dz", ding: "si", wu: "wu_dz",
  ji: "si", geng: "you", xin: "shen", ren: "zi", gui: "hai",
};

function includesBranch(branches: readonly DiZhi[], branch: DiZhi): boolean {
  return branches.includes(branch);
}

function makePatternResult(input: {
  pattern: Pattern;
  isFormed: boolean;
  breakReason: string | null;
  patternGod: WuXing | null;
  favorableElements: WuXing[];
  unfavorableElements: WuXing[];
  description: string;
  isComposite?: boolean;
  compositeEvidence?: Evidence[];
  primaryYongSuggestion?: WuXing | null;
  formationState?: FormationState | null;
  breakReasons?: BreakReason[];
  rescuePaths?: RescuePath[];
}): PatternResult {
  const rescuePaths = input.rescuePaths ?? [];
  const breakReasons = input.breakReasons ?? [];
  let formationState: FormationState;
  if (input.formationState) formationState = input.formationState;
  else if (!input.isFormed) formationState = rescuePaths.length === 0 ? "broken" : "brokenButRescued";
  else formationState = breakReasons.length === 0 ? "clean" : "formedWithFlaw";

  return {
    pattern: input.pattern,
    isFormed: input.isFormed,
    breakReason: input.breakReason,
    patternGod: input.patternGod,
    favorableElements: input.favorableElements,
    unfavorableElements: input.unfavorableElements,
    description: input.description,
    isComposite: input.isComposite ?? false,
    compositeEvidence: input.compositeEvidence ?? [],
    primaryYongSuggestion: input.primaryYongSuggestion ?? null,
    formationState,
    breakReasons,
    rescuePaths,
  };
}

function patternCategory(pattern: Pattern): string {
  switch (pattern) {
    case "zhengGuan":
    case "qiSha":
    case "zhengCai":
    case "pianCai":
    case "zhengYin":
    case "pianYin":
    case "shiShen":
    case "shangGuan":
      return "正格";
    case "jianLu":
    case "yangRen":
      return "月劫格";
    case "congCai":
    case "congSha":
    case "congEr":
    case "congShi":
      return "从格";
    case "quZhi":
    case "yanShang":
    case "jiaSe":
    case "congGe":
    case "runXia":
      return "专旺格";
    case "huaTu":
    case "huaJin":
    case "huaShui":
    case "huaMu":
    case "huaHuo":
      return "化气格";
    case "shangGuanPeiYin":
    case "shiShenZhiSha":
    case "shaYinXiangSheng":
    case "guanYinXiangSheng":
    case "caiGuanXiangSheng":
    case "caiZiRuoSha":
    case "muWuTongXin":
    case "quGuanLiuSha":
    case "shangGuanShangJin":
      return "配合格";
    case "none":
      return "";
  }
}

function sameEvidence(lhs: Evidence, rhs: Evidence): boolean {
  return lhs.pillarLabel === rhs.pillarLabel
    && lhs.tianGan === rhs.tianGan
    && lhs.diZhi === rhs.diZhi
    && lhs.role === rhs.role;
}

function score(gods: ShiShen[], dist: Distribution): number {
  return gods.reduce((sum, god) => sum + (dist.scores[god] ?? 0), 0);
}

function rootScore(gods: ShiShen[], dist: Distribution): number {
  return gods.reduce((sum, god) => sum + (dist.branchRootScores[god] ?? 0), 0);
}

function stemCount(gods: ShiShen[], dist: Distribution): number {
  return gods.reduce((sum, god) => sum + (dist.stemCounts[god] ?? 0), 0);
}

function evidenceFor(gods: ShiShen[], dist: Distribution): Evidence[] {
  const direct = gods.flatMap((god) => dist.evidence[god] ?? []);
  const result: Evidence[] = [];
  for (const item of direct) {
    if (!result.some((value) => sameEvidence(value, item))) result.push(item);
  }
  return result;
}

function buildZhengGeResult(args: {
  pattern: Pattern;
  bazi: BaZi;
  dayMaster: TianGan;
  isStrong: boolean;
  natalStems: TianGan[];
  natalBranches: DiZhi[];
  isZaQi?: boolean;
}): PatternResult {
  const { pattern, dayMaster, isStrong, natalStems } = args;
  const dayWX = ganWuXing(dayMaster);
  const printWX = generator(dayWX);
  const foodWX = generates(dayWX);
  const wealthWX = overcomes(dayWX);
  const officerWX = controller(dayWX);

  let favorable: WuXing[] = [];
  let unfavorable: WuXing[] = [];
  let isFormed = true;
  let breakReason: string | null = null;
  const prefix = args.isZaQi ? "杂气" : "";
  let desc = "";
  let patternGod: WuXing | null = null;

  switch (pattern) {
    case "zhengGuan":
      desc = `${prefix}月令正官透出`;
      patternGod = officerWX;
      favorable = isStrong ? [wealthWX, officerWX] : [printWX, dayWX];
      unfavorable = [foodWX];
      if (natalStems.some((stem) => shiShenOf(dayMaster, stem) === "shangGuan")) {
        isFormed = false; breakReason = "伤官见官·破格";
      }
      if (natalStems.some((stem) => shiShenOf(dayMaster, stem) === "qiSha")) {
        isFormed = false; breakReason = "官杀混杂·破格";
      }
      break;

    case "qiSha": {
      desc = `${prefix}月令七杀透出`;
      patternGod = officerWX;
      const hasFood = natalStems.some((stem) => ganWuXing(stem) === foodWX);
      const hasPrint = natalStems.some((stem) => ganWuXing(stem) === printWX);
      if (hasFood) {
        desc += "·食神制杀";
        favorable = [foodWX, dayWX];
        unfavorable = [wealthWX, printWX];
      } else if (hasPrint) {
        desc += "·印化杀";
        favorable = [printWX, dayWX];
        unfavorable = [wealthWX];
      } else {
        favorable = [foodWX, printWX];
        unfavorable = [wealthWX];
        if (!isStrong) { isFormed = false; breakReason = "七杀无制无化·身弱"; }
      }
      break;
    }

    case "zhengCai":
    case "pianCai": {
      desc = `${prefix}月令${pattern === "zhengCai" ? "正" : "偏"}财透出`;
      patternGod = wealthWX;
      const biCount = natalStems.filter((stem) => ganWuXing(stem) === dayWX && stem !== dayMaster).length;
      if (isStrong) {
        favorable = biCount >= 2 ? [foodWX, officerWX] : [foodWX, wealthWX];
        unfavorable = [dayWX];
      } else {
        favorable = [printWX, dayWX];
        unfavorable = [officerWX];
      }
      if (biCount >= 2) { isFormed = false; breakReason = "比劫重重夺财·破格"; }
      break;
    }

    case "zhengYin":
    case "pianYin":
      desc = `${prefix}月令${pattern === "zhengYin" ? "正" : "偏"}印透出`;
      patternGod = printWX;
      favorable = isStrong ? [foodWX, wealthWX] : [officerWX, printWX];
      unfavorable = isStrong ? [printWX] : [wealthWX];
      if (pattern === "pianYin" && natalStems.some((stem) => ganWuXing(stem) === foodWX)) {
        isFormed = false; breakReason = "枭神夺食·破格";
      }
      break;

    case "shiShen":
      desc = `${prefix}月令食神透出`;
      patternGod = foodWX;
      favorable = [wealthWX, dayWX];
      unfavorable = [printWX];
      if (natalStems.some((stem) => shiShenOf(dayMaster, stem) === "pianYin")) {
        isFormed = false; breakReason = "偏印夺食·破格";
      }
      break;

    case "shangGuan":
      desc = `${prefix}月令伤官透出`;
      patternGod = foodWX;
      favorable = [wealthWX, printWX];
      unfavorable = [officerWX];
      if (natalStems.some((stem) => shiShenOf(dayMaster, stem) === "zhengGuan")) {
        isFormed = false; breakReason = "伤官见官·为祸百端";
      }
      break;

    default:
      desc = "格局不明";
      break;
  }

  return makePatternResult({
    pattern,
    isFormed,
    breakReason,
    patternGod,
    favorableElements: favorable,
    unfavorableElements: unfavorable,
    description: desc,
  });
}

function determineZhengGe(args: {
  bazi: BaZi;
  dayMaster: TianGan;
  monthBranch: DiZhi;
  natalStems: TianGan[];
  natalBranches: DiZhi[];
  strength: StrengthResult;
}): PatternResult {
  const { bazi, dayMaster, monthBranch, natalStems, natalBranches, strength } = args;
  const dayWX = ganWuXing(dayMaster);

  let patternStem: TianGan | null = null;
  let patternWeight = 0;
  const otherStems = natalStems.filter((stem) => stem !== dayMaster);
  const monthWeights = hiddenStemWeights(monthBranch);

  for (const item of monthWeights) {
    if (ganWuXing(item.stem) !== dayWX) {
      const exact = otherStems.find((stem) => stem === item.stem);
      const sameWuxing = otherStems.find((stem) => ganWuXing(stem) === ganWuXing(item.stem));
      const actualStem = exact ?? sameWuxing;
      if (actualStem) {
        patternStem = actualStem;
        patternWeight = item.weight;
        break;
      }
    }
  }

  // 格神未透：月令藏干透不出天干，但月令本气本身是可取格的十神（非比劫）
  // 子平正法 —— 月令本气不透，仍以月令本气论格，只是处于「格神未透」状态（非「无格」）
  let geShenNotRevealed = false;
  if (!patternStem) {
    const benQi = monthWeights.find((item) => ganWuXing(item.stem) !== dayWX);
    if (benQi) {
      patternStem = benQi.stem;
      patternWeight = benQi.weight;
      geShenNotRevealed = true;
    }
  }

  if (!patternStem) {
    // 月令藏干全是比劫（建禄 / 月刃）—— 交给特殊格逻辑
    return makePatternResult({
      pattern: "none",
      isFormed: false,
      breakReason: null,
      patternGod: null,
      favorableElements: [],
      unfavorableElements: [],
      description: "月令藏干未透出，无明显格局",
    });
  }

  const ss = shiShenOf(dayMaster, patternStem);
  const isStrong = strength.isStrong;
  const isZaQi = includesBranch(["chen", "xu", "chou", "wei"], monthBranch);
  const patternRootStrength = rootStrength(patternStem, natalBranches);
  const isWeakRoot = patternWeight <= 1 && patternRootStrength < 3.0;

  let pattern: Pattern;
  switch (ss) {
    case "zhengGuan": pattern = "zhengGuan"; break;
    case "qiSha": pattern = "qiSha"; break;
    case "zhengCai": pattern = "zhengCai"; break;
    case "pianCai": pattern = "pianCai"; break;
    case "zhengYin": pattern = "zhengYin"; break;
    case "pianYin": pattern = "pianYin"; break;
    case "shiShen": pattern = "shiShen"; break;
    case "shangGuan": pattern = "shangGuan"; break;
    default: pattern = "none"; break;
  }

  let result = buildZhengGeResult({
    pattern, bazi, dayMaster, isStrong, natalStems, natalBranches, isZaQi,
  });
  if (isWeakRoot && result.isFormed) {
    result = makePatternResult({
      pattern: result.pattern,
      isFormed: false,
      breakReason: "余气虚透·格局力量不足",
      patternGod: result.patternGod,
      favorableElements: result.favorableElements,
      unfavorableElements: result.unfavorableElements,
      description: `${result.description}（余气虚透）`,
    });
  }
  // 格神未透 —— 月令本气论格但格神不透干，标记此态（盖过 clean/flaw 的常规判定）
  if (geShenNotRevealed && result.pattern !== "none") {
    // buildZhengGeResult 的 desc 默认写「月令X透出」，与「未透」矛盾 → 改成「藏而未透」
    const desc = result.description.replace(/透出/, "藏而未透");
    result = makePatternResult({
      pattern: result.pattern,
      isFormed: result.isFormed,
      formationState: "geShenNotRevealed",
      breakReason: result.breakReason,
      patternGod: result.patternGod,
      favorableElements: result.favorableElements,
      unfavorableElements: result.unfavorableElements,
      description: desc.includes("藏而未透") ? desc : `${desc}（格神未透）`,
    });
  }
  return result;
}

function determineCongPattern(bazi: BaZi, dayWX: WuXing, natalStems: TianGan[]): PatternResult {
  const dayMaster = bazi.dayPillar.tianGan;
  let caiCount = 0, guanCount = 0, shiCount = 0;
  for (const stem of natalStems) {
    if (stem === dayMaster) continue;
    const wx = ganWuXing(stem);
    if (wx === overcomes(dayWX)) caiCount += 1;
    if (controller(dayWX) === wx) guanCount += 1;
    if (wx === generates(dayWX)) shiCount += 1;
  }

  const printWX = generator(dayWX);
  const wealthWX = overcomes(dayWX);
  const foodWX = generates(dayWX);
  const officerWX = controller(dayWX);
  const branches = [bazi.yearPillar, bazi.monthPillar, bazi.dayPillar, bazi.hourPillar].map((p) => p.diZhi);
  const rootLabel = dayRootGrade(dayMaster, branches) === "none" ? "日主无根" : "日主根弱";

  if (caiCount >= 2) {
    return makePatternResult({
      pattern: "congCai", isFormed: true, breakReason: null, patternGod: wealthWX,
      favorableElements: [wealthWX, foodWX], unfavorableElements: [printWX, dayWX],
      description: `${rootLabel}·从财`,
    });
  }
  if (guanCount >= 2) {
    return makePatternResult({
      pattern: "congSha", isFormed: true, breakReason: null, patternGod: officerWX,
      favorableElements: [officerWX, wealthWX], unfavorableElements: [foodWX, printWX, dayWX],
      description: `${rootLabel}·从杀`,
    });
  }
  if (shiCount >= 2) {
    return makePatternResult({
      pattern: "congEr", isFormed: true, breakReason: null, patternGod: foodWX,
      favorableElements: [foodWX, wealthWX], unfavorableElements: [printWX, officerWX],
      description: `${rootLabel}·从儿`,
    });
  }

  const strongest = ([
    [wealthWX, "财"],
    [officerWX, "官杀"],
    [foodWX, "食伤"],
  ] as const).reduce((best, item) => {
    const count = natalStems.filter((stem) => ganWuXing(stem) === item[0]).length;
    if (!best) return { wx: item[0], label: item[1], count };
    return count > best.count ? { wx: item[0], label: item[1], count } : best;
  }, null as { wx: WuXing; label: string; count: number } | null)!;

  return makePatternResult({
    pattern: "congShi", isFormed: true, breakReason: null, patternGod: strongest.wx,
    favorableElements: [strongest.wx, generates(strongest.wx)], unfavorableElements: [printWX, dayWX],
    description: `${rootLabel}·从势（从${strongest.label}）`,
  });
}

function checkZhuanWang(bazi: BaZi, dayMaster: TianGan, natalBranches: DiZhi[]): PatternResult | null {
  const dayWX = ganWuXing(dayMaster);
  const monthBranch = bazi.monthPillar.diZhi;
  const natalStems = [bazi.yearPillar.tianGan, bazi.monthPillar.tianGan, bazi.dayPillar.tianGan, bazi.hourPillar.tianGan];
  const sameCount = natalStems.filter((stem) => ganWuXing(stem) === dayWX).length;
  const printWX = generator(dayWX);
  const printCount = natalStems.filter((stem) => ganWuXing(stem) === printWX).length;
  const officerWX = controller(dayWX);

  if (sameCount + printCount < 3) return null;
  if (natalStems.some((stem) => ganWuXing(stem) === officerWX)) return null;

  let pattern: Pattern | null = null;
  const branchSet = new Set(natalBranches);
  let validMonth = false;
  switch (dayWX) {
    case "wood":
      validMonth = includesBranch(["yin", "mao", "chen", "hai"], monthBranch);
      pattern = validMonth && ((["hai", "mao", "wei"] as const).every((v) => branchSet.has(v))
        || (["yin", "mao", "chen"] as const).every((v) => branchSet.has(v))) ? "quZhi" : null;
      break;
    case "fire":
      validMonth = includesBranch(["si", "wu_dz", "wei"], monthBranch);
      pattern = validMonth && ((["yin", "wu_dz", "xu"] as const).every((v) => branchSet.has(v))
        || (["si", "wu_dz", "wei"] as const).every((v) => branchSet.has(v))) ? "yanShang" : null;
      break;
    case "earth":
      validMonth = includesBranch(["chen", "xu", "chou", "wei"], monthBranch);
      pattern = validMonth && natalBranches.filter((branch) => includesBranch(["chen", "xu", "chou", "wei"], branch)).length >= 3 ? "jiaSe" : null;
      break;
    case "metal":
      validMonth = includesBranch(["shen", "you", "xu"], monthBranch);
      pattern = validMonth && ((["si", "you", "chou"] as const).every((v) => branchSet.has(v))
        || (["shen", "you", "xu"] as const).every((v) => branchSet.has(v))) ? "congGe" : null;
      break;
    case "water":
      validMonth = includesBranch(["hai", "zi", "chou"], monthBranch);
      pattern = validMonth && ((["shen", "zi", "chen"] as const).every((v) => branchSet.has(v))
        || (["hai", "zi", "chou"] as const).every((v) => branchSet.has(v))) ? "runXia" : null;
      break;
  }

  if (!pattern) return null;
  const wealthWX = overcomes(dayWX);
  return makePatternResult({
    pattern, isFormed: true, breakReason: null, patternGod: dayWX,
    favorableElements: [printWX, dayWX], unfavorableElements: [officerWX, wealthWX],
    description: `${PATTERN_LABEL[pattern]}·日主${wxChinese(dayWX)}极旺`,
  });
}

function checkHuaQi(bazi: BaZi, natalStems: TianGan[], natalBranches: DiZhi[]): PatternResult | null {
  const dayMaster = bazi.dayPillar.tianGan;
  const monthBranch = bazi.monthPillar.diZhi;
  const dayRoot = rootStrength(dayMaster, natalBranches);
  if (dayRoot !== 0) return null;

  const huaTable: [TianGan, TianGan, WuXing, Pattern, Set<DiZhi>][] = [
    ["jia", "ji", "earth", "huaTu", new Set(["chen", "xu", "chou", "wei"])],
    ["yi", "geng", "metal", "huaJin", new Set(["si", "you", "chou", "shen"])],
    ["bing", "xin", "water", "huaShui", new Set(["shen", "zi", "chen", "hai"])],
    ["ding", "ren", "wood", "huaMu", new Set(["hai", "mao", "wei", "yin"])],
    ["wu", "gui", "fire", "huaHuo", new Set(["yin", "wu_dz", "xu", "si"])],
  ];

  const adjacent = [bazi.monthPillar.tianGan, bazi.hourPillar.tianGan];
  for (const [a, b, resultWX, pat, validMonths] of huaTable) {
    const otherStem = dayMaster === a ? b : (dayMaster === b ? a : null);
    if (otherStem && natalStems.includes(a) && natalStems.includes(b) && adjacent.includes(otherStem)) {
      if (validMonths.has(monthBranch)) {
        const clashWX = controller(resultWX);
        const hasClash = natalStems.some((stem) => ganWuXing(stem) === clashWX);
        if (!hasClash) {
          const genWX = generator(resultWX);
          return makePatternResult({
            pattern: pat, isFormed: true, breakReason: null, patternGod: resultWX,
            favorableElements: [resultWX, genWX], unfavorableElements: [clashWX],
            description: `${PATTERN_LABEL[pat]}·化神${wxChinese(resultWX)}当令`,
          });
        }
      }
    }
  }
  return null;
}

function makeJianLuResult(bazi: BaZi, dayMaster: TianGan, natalStems: TianGan[]): PatternResult {
  void bazi;
  const dayWX = ganWuXing(dayMaster);
  const foodWX = generates(dayWX);
  const wealthWX = overcomes(dayWX);
  const officerWX = controller(dayWX);
  const printWX = generator(dayWX);
  const favorable = [wealthWX, officerWX, foodWX];
  const unfavorable = [dayWX, printWX];

  let isFormed = true;
  let breakReason: string | null = null;
  const hasDrain = natalStems.some((stem) => {
    const wx = ganWuXing(stem);
    return wx === wealthWX || wx === officerWX || wx === foodWX;
  });
  if (!hasDrain) {
    isFormed = false;
    breakReason = "建禄无财官食伤·格低";
  }

  return makePatternResult({
    pattern: "jianLu", isFormed, breakReason, patternGod: dayWX,
    favorableElements: favorable, unfavorableElements: unfavorable,
    description: "月令建禄·身旺",
  });
}

function makeYangRenResult(bazi: BaZi, dayMaster: TianGan, natalStems: TianGan[]): PatternResult {
  void bazi;
  const dayWX = ganWuXing(dayMaster);
  const officerWX = controller(dayWX);
  const foodWX = generates(dayWX);
  const favorable = [officerWX, generates(foodWX)];
  const unfavorable = [foodWX, dayWX];

  let isFormed = true;
  let breakReason: string | null = null;
  const hasOfficer = natalStems.some((stem) => ganWuXing(stem) === officerWX);
  if (!hasOfficer) {
    isFormed = false;
    breakReason = "阳刃无官杀制·待化解";
  }
  const hasShangGuan = natalStems.some((stem) => shiShenOf(dayMaster, stem) === "shangGuan");
  if (hasShangGuan && hasOfficer) {
    isFormed = false;
    breakReason = "伤官合杀去制·破格";
  }

  return makePatternResult({
    pattern: "yangRen", isFormed, breakReason, patternGod: dayWX,
    favorableElements: favorable, unfavorableElements: unfavorable,
    description: "月令阳刃·身极旺",
  });
}

function computeSecondaryTags(bazi: BaZi, result: PatternResult): string[] {
  const tags: string[] = [];
  const dayMaster = bazi.dayPillar.tianGan;
  const dayWX = ganWuXing(dayMaster);
  const printWX = generator(dayWX);
  const officerWX = controller(dayWX);

  // 归禄: 时支=日主之禄 (e.g. 甲日见时支寅).
  // 月令为禄已是建禄格，时支为禄叫归禄/日禄归时.
  const lu = LIN_GUAN_MAP[dayMaster];
  if (lu && bazi.hourPillar.diZhi === lu && bazi.monthPillar.diZhi !== lu) {
    tags.push("归禄");
  }

  // 从强: 日主+印 ≥ 70% AND 无官杀stem AND 不是 化气/从财从儿从杀
  const skipQiang: Pattern[] = ["huaTu","huaJin","huaShui","huaMu","huaHuo","congCai","congSha","congEr"];
  if (!skipQiang.includes(result.pattern)) {
    const natalStems = [bazi.yearPillar.tianGan, bazi.monthPillar.tianGan, bazi.dayPillar.tianGan, bazi.hourPillar.tianGan];
    const natalBranches = [bazi.yearPillar.diZhi, bazi.monthPillar.diZhi, bazi.dayPillar.diZhi, bazi.hourPillar.diZhi];
    const wxScore: Record<string, number> = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    for (const s of natalStems) wxScore[ganWuXing(s)] = (wxScore[ganWuXing(s)] ?? 0) + 1;
    for (const b of natalBranches) {
      for (const { stem, weight } of hiddenStemWeights(b)) {
        wxScore[ganWuXing(stem)] = (wxScore[ganWuXing(stem)] ?? 0) + weight / 8;
      }
    }
    const totalSc = Object.values(wxScore).reduce((a, b) => a + b, 0);
    const sameClass = ((wxScore[dayWX] ?? 0) + (wxScore[printWX] ?? 0)) / Math.max(totalSc, 1);
    const officerOnStem = natalStems.some((s) => ganWuXing(s) === officerWX);
    if (sameClass >= 0.70 && !officerOnStem) tags.push("从强");
  }

  // 两气成象: 全局只有两种五行占绝对主导 (≥80%) 且二者相生.
  // 排除 化气/从格 (这些已经是 special pattern, 不会和 两气成象 共存).
  // 但 一气专旺 (曲直/炎上 etc) 和 从势 可以同时具有 两气成象 特征 — 允许 tag.
  const skipPat: Pattern[] = [
    "huaTu", "huaJin", "huaShui", "huaMu", "huaHuo",
    "congCai", "congSha", "congEr",
  ];
  if (!skipPat.includes(result.pattern)) {
    const natalStems = [bazi.yearPillar.tianGan, bazi.monthPillar.tianGan, bazi.dayPillar.tianGan, bazi.hourPillar.tianGan];
    const natalBranches = [bazi.yearPillar.diZhi, bazi.monthPillar.diZhi, bazi.dayPillar.diZhi, bazi.hourPillar.diZhi];
    const wxScore: Record<string, number> = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    for (const s of natalStems) wxScore[ganWuXing(s)] = (wxScore[ganWuXing(s)] ?? 0) + 1;
    for (const b of natalBranches) {
      for (const { stem, weight } of hiddenStemWeights(b)) {
        const wx = ganWuXing(stem);
        wxScore[wx] = (wxScore[wx] ?? 0) + weight / 8;
      }
    }
    const total = Object.values(wxScore).reduce((a, b) => a + b, 0);
    const sorted = Object.entries(wxScore).sort((a, b) => b[1] - a[1]);
    if (sorted.length >= 2) {
      const [topWx, topVal] = sorted[0]!;
      const [secWx, secVal] = sorted[1]!;
      const ratio = (topVal + secVal) / Math.max(total, 1);
      const top = topWx as WuXing;
      const sec = secWx as WuXing;
      const adjacent = generates(top) === sec || generates(sec) === top;
      const dayInTop2 = dayWX === top || dayWX === sec;
      if (ratio >= 0.80 && adjacent && dayInTop2) {
        tags.push("两气成象");
      }
    }
  }

  return tags;
}

export function preciseName(result: PatternResult, yongMethod: string | null = null): string {
  const base = PATTERN_LABEL[result.pattern];
  if (yongMethod && result.pattern !== "none") {
    if (yongMethod.includes("伤官佩印") || yongMethod.includes("伤官配印")) {
      const bases: Pattern[] = ["shangGuan", "shiShen", "zhengYin", "pianYin"];
      if (bases.includes(result.pattern)) return "伤官佩印格";
    }
    if (yongMethod.includes("杀印相生")) {
      const bases: Pattern[] = ["qiSha", "zhengYin", "pianYin"];
      if (bases.includes(result.pattern)) return "杀印相生格";
    }
    if (yongMethod.includes("官印相生")) {
      const bases: Pattern[] = ["zhengGuan", "qiSha", "zhengYin", "pianYin"];
      if (bases.includes(result.pattern)) return "官印相生格";
    }
    if (yongMethod.includes("食神制杀")) {
      const bases: Pattern[] = ["qiSha", "shiShen"];
      if (bases.includes(result.pattern)) return "食神制杀格";
    }
    if (yongMethod.includes("食神佩印")) {
      const bases: Pattern[] = ["shiShen", "zhengYin", "pianYin"];
      if (bases.includes(result.pattern)) return "食神佩印格";
    }
    if (yongMethod.includes("食神生财")) {
      const bases: Pattern[] = ["shiShen", "zhengCai", "pianCai"];
      if (bases.includes(result.pattern)) return "食神生财格";
    }
    if (yongMethod.includes("伤官生财")) {
      const bases: Pattern[] = ["shangGuan", "zhengCai", "pianCai"];
      if (bases.includes(result.pattern)) return "伤官生财格";
    }
    if (yongMethod.includes("财官相生") || yongMethod.includes("财官并美")) {
      const bases: Pattern[] = ["zhengGuan", "qiSha", "zhengCai", "pianCai"];
      if (bases.includes(result.pattern)) return "财官相生格";
    }
    if (yongMethod.includes("财损印")) {
      const bases: Pattern[] = ["zhengYin", "pianYin"];
      if (bases.includes(result.pattern)) return "财损印格";
    }
    if (yongMethod.includes("金水用官")) {
      if (result.pattern === "shangGuan") return "金水伤官格";
    }
  }
  let name = base;
  if (result.description.includes("杂气") && !base.includes("杂气")) name = `杂气${base}`;
  // Append 副格 tag suffix — e.g. "正官格(归禄)"、"七杀格(两气成象)"
  const tags = result.secondaryTags ?? [];
  if (tags.length > 0 && result.pattern !== "none") {
    name = `${name}(${tags.join("·")})`;
  }
  return name;
}

export function formationTag(result: PatternResult): string {
  if (result.pattern === "none") return "";
  return FORMATION_STATE_LABEL[result.formationState];
}

export function analyze(args: { bazi: BaZi; strength: StrengthResult }): PatternResult {
  const result = analyzeCore(args);
  const tags = computeSecondaryTags(args.bazi, result);
  if (tags.length > 0) result.secondaryTags = tags;
  return result;
}

// 三合 / 三会 表 — 用于检测 五行成局/成方
const SAN_HE: [DiZhi, DiZhi, DiZhi, WuXing][] = [
  ["yin", "wu_dz", "xu", "fire"],
  ["si", "you", "chou", "metal"],
  ["hai", "mao", "wei", "wood"],
  ["shen", "zi", "chen", "water"],
];
const SAN_HUI: [DiZhi, DiZhi, DiZhi, WuXing][] = [
  ["yin", "mao", "chen", "wood"],
  ["si", "wu_dz", "wei", "fire"],
  ["shen", "you", "xu", "metal"],
  ["hai", "zi", "chou", "water"],
];

/** 检测目标五行是否在地支成局/成方/全同支 (返回原因, null = 未成). */
function detectFormationOf(branches: DiZhi[], targetWX: WuXing): string | null {
  const set = new Set(branches);
  for (const [a, b, c, wx] of SAN_HE) {
    if (wx === targetWX && set.has(a) && set.has(b) && set.has(c)) return `三合${wxChinese(wx)}局`;
  }
  for (const [a, b, c, wx] of SAN_HUI) {
    if (wx === targetWX && set.has(a) && set.has(b) && set.has(c)) return `三会${wxChinese(wx)}方`;
  }
  // 全 4 支 wuxing 一致 (e.g. 全寅/全午)
  const branchWxList = branches.map((b) => {
    // 取本气 (weight ≥ 5 的) 作为支主气
    const primary = hiddenStemWeights(b).find((h) => h.weight >= 5);
    return primary ? ganWuXing(primary.stem) : null;
  });
  if (branchWxList.every((w) => w === targetWX)) return `四支同${wxChinese(targetWX)}`;
  // 半合 (寅午, 午戌, 亥卯, 卯未, 申子, 子辰, 巳酉, 酉丑) + 月令
  const halfMap: Record<string, WuXing> = {
    "yin,wu_dz": "fire", "wu_dz,xu": "fire",
    "hai,mao": "wood", "mao,wei": "wood",
    "shen,zi": "water", "zi,chen": "water",
    "si,you": "metal", "you,chou": "metal",
  };
  const monthBranch = branches[1]!;
  for (const [pair, wx] of Object.entries(halfMap)) {
    const [p1, p2] = pair.split(",") as [DiZhi, DiZhi];
    if (wx === targetWX && set.has(p1) && set.has(p2) && (monthBranch === p1 || monthBranch === p2)) {
      return `半合${wxChinese(wx)}局`;
    }
  }
  return null;
}

/** 本气根 count — 仅算 weight ≥ 5 的本气根. */
function benqiRootCount(stem: TianGan, branches: DiZhi[]): number {
  const stemWX = ganWuXing(stem);
  let n = 0;
  for (const b of branches) {
    const primary = hiddenStemWeights(b).find((h) => h.weight >= 5);
    if (primary && ganWuXing(primary.stem) === stemWX) n++;
  }
  return n;
}

// 四库(辰戌丑未) → 其所属三合局的帝旺支。库支若被对应帝旺拱化，库中本气土被拉向局神，
// 不再视作有效的（土）印根 —— 否则 michael_jordan(辛日 卯寅卯未，未中己土被两卯拱木克废) 之类的真从财盘会被误判。
const KU_WANG: Partial<Record<DiZhi, DiZhi>> = {
  chen: "zi", xu: "wu_dz", chou: "you", wei: "mao",
};

/**
 * 地支里是否存在"有效的印本气根"——本气(weight≥5)是印的五行，
 * 且若该支是四库则未被对应三合帝旺拱化（库中土被克废时不算）。
 */
function printRootedInBranches(branches: DiZhi[], printWX: WuXing): boolean {
  const set = new Set(branches);
  return branches.some((b) => {
    const primary = hiddenStemWeights(b).find((h) => h.weight >= 5);
    if (primary == null || ganWuXing(primary.stem) !== printWX) return false;
    const wang = KU_WANG[b];
    if (wang != null && set.has(wang)) return false; // 库被拱化 → 库土印根失效
    return true;
  });
}

// ===== R1(2026-05-29 从格审计): 子平「根质地」判从框架 =====
// 不再单纯数 rootStrength —— 先认根的质地(禄刃/长生/墓库余气), 再认根有没有被有效冲/完整三刑夺。

type RootTier = "luRen" | "changSheng" | "weak";

/** 日主在四支里的最强根档；无任何同元素藏干 → null。 */
function dayRootTier(dm: TianGan, branches: DiZhi[]): RootTier | null {
  const dayWX = ganWuXing(dm);
  const rank: Record<RootTier, number> = { luRen: 3, changSheng: 2, weak: 1 };
  let best: RootTier | null = null;
  for (const b of branches) {
    if (!hiddenStemWeights(b).some((h) => ganWuXing(h.stem) === dayWX)) continue; // 该支无同元素藏干 = 无根
    const tier: RootTier =
      (b === LIN_GUAN_MAP[dm] || b === DI_WANG_ROOT_MAP[dm]) ? "luRen" // 临官(禄)/帝旺 = 强根(含阴干)
      : (b === CHANG_SHENG_MAP[dm]) ? "changSheng"                     // 长生 = 中根
      : "weak";                                                        // 余气/墓库 = 弱根
    if (best === null || rank[tier] > rank[best]) best = tier;
  }
  return best;
}

/** 根支若入完整三合/三会局，返回该局五行（库气随局走）；否则 null。 */
function branchAbsorbedElement(b: DiZhi, branches: DiZhi[]): WuXing | null {
  const set = new Set(branches);
  for (const [x, y, z, wx] of SAN_HE) {
    if ((b === x || b === y || b === z) && set.has(x) && set.has(y) && set.has(z)) return wx;
  }
  for (const [x, y, z, wx] of SAN_HUI) {
    if ((b === x || b === y || b === z) && set.has(x) && set.has(y) && set.has(z)) return wx;
  }
  return null;
}

/** rootWX 之根在支 b 是否被夺(失效)：有效冲 / 完整三刑 / 入他元素三合三会局被合化。半刑自刑相穿力微不算。 */
function weakRootBroken(b: DiZhi, branches: DiZhi[], rootWX: WuXing): boolean {
  const idx = branches.indexOf(b);
  if (branches.some((o, i) => i !== idx && isClash(b, o))) return true;     // 有效冲
  for (const g of SAN_XING_GROUPS) {
    if (g.includes(b) && g.every((x) => branches.includes(x))) return true; // 完整三刑
  }
  // 合化夺根:根支入他元素三合/三会局，库中杂气随局走 —— 但只夺中余气根，不夺该支本气根(本气坐实，三合难尽夺)。
  const absorbed = branchAbsorbedElement(b, branches);
  if (absorbed != null && absorbed !== rootWX) {
    const benqi = hiddenStemWeights(b).find((h) => h.weight >= 5);
    const isBenqiRoot = benqi != null && ganWuXing(benqi.stem) === rootWX;
    if (!isBenqiRoot) return true;
  }
  return false;
}

/** 子平前置闸:日主是否「无可恃之气」(可进一步论从弱)。 */
function dayMasterRootlessForCong(dm: TianGan, branches: DiZhi[]): boolean {
  const tier = dayRootTier(dm, branches);
  if (tier === null) return true;                          // 全无根
  if (tier === "luRen" || tier === "changSheng") return false; // 禄刃/长生根 → 否决从
  // weak: 所有墓库余气根都被有效冲/完整三刑夺尽, 才算无气
  const dayWX = ganWuXing(dm);
  const weakBranches = branches.filter((b) => hiddenStemWeights(b).some((h) => ganWuXing(h.stem) === dayWX));
  return weakBranches.every((b) => weakRootBroken(b, branches, dayWX));
}

/** 某五行在四支里是否有「未被夺」之根(中余气也算)。用于「印不绝则不真从」。 */
function elementRootedUnbroken(wx: WuXing, branches: DiZhi[]): boolean {
  return branches.some((b) =>
    hiddenStemWeights(b).some((h) => ganWuXing(h.stem) === wx) && !weakRootBroken(b, branches, wx));
}

const HUO_MONTHS: ReadonlySet<DiZhi> = new Set<DiZhi>(["si", "wu_dz", "wei"]);   // 巳午未 火/燥
const SHUI_MONTHS: ReadonlySet<DiZhi> = new Set<DiZhi>(["hai", "zi", "chou"]);   // 亥子丑 水/寒
/**
 * 印是否为「当令调候之神」：燥局(火月/火极旺)用水印润、寒局(水月/水极旺)用火印暖。
 * 这类印纵虚透无根，亦是命局调候命脉，不可作「绝」弃 —— 故能阻从(归正格论身弱用印)。
 * 注意：仅对 水印(燥局)/火印(寒局) 生效；如金印被火熔(宣统造)不在此列，仍作绝。
 */
function printIsClimateRemedy(printWX: WuXing, monthBranch: DiZhi, fireRatio: number, waterRatio: number): boolean {
  if (printWX === "water" && (HUO_MONTHS.has(monthBranch) || fireRatio >= 0.40)) return true; // 燥局水润
  if (printWX === "fire"  && (SHUI_MONTHS.has(monthBranch) || waterRatio >= 0.40)) return true; // 寒局火暖
  return false;
}

function analyzeCore(args: { bazi: BaZi; strength: StrengthResult }): PatternResult {
  const { bazi, strength } = args;
  const dayMaster = bazi.dayPillar.tianGan;
  const dayWX = ganWuXing(dayMaster);
  const monthBranch = bazi.monthPillar.diZhi;
  const natalStems = [bazi.yearPillar.tianGan, bazi.monthPillar.tianGan, bazi.dayPillar.tianGan, bazi.hourPillar.tianGan];
  const natalBranches = [bazi.yearPillar.diZhi, bazi.monthPillar.diZhi, bazi.dayPillar.diZhi, bazi.hourPillar.diZhi];

  const huaResult = checkHuaQi(bazi, natalStems, natalBranches);
  if (huaResult) return huaResult;

  // ===== 从弱(从财/从儿/从杀/从势) 统一前置闸 — 子平 R1(2026-05-29 从格审计) =====
  // 旧逻辑各路径各自数本气根/dayRoot, 漏中余气根、虚透之印、月令、根之受制。
  // 新框架四闸: ① 月令不帮身(印比不当令); ② 日主无可恃之气(根分质地: 禄刃/长生否决,
  //   墓库余气须被有效冲/完整三刑夺尽); ③ 无比劫透干; ④ 印不绝则不真从(印透干 或 印有非破之根)。
  {
    const wealthWX = overcomes(dayWX);
    const printWX = generator(dayWX);
    const foodWX = generates(dayWX);
    const officerWX = controller(dayWX);
    const monthWX = seasonalElement(monthBranch);
    const monthHelpsDay = monthWX === dayWX || monthWX === printWX;                 // ① 月令印比当令 → 日主有气
    // 五行占比(干 +1、支藏干 weight/8)—— 调候判断 + 从神成势共用
    const wxScore: Record<string, number> = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    for (const s of natalStems) wxScore[ganWuXing(s)] = (wxScore[ganWuXing(s)] ?? 0) + 1;
    for (const b of natalBranches) {
      for (const { stem, weight } of hiddenStemWeights(b)) {
        wxScore[ganWuXing(stem)] = (wxScore[ganWuXing(stem)] ?? 0) + weight / 8;
      }
    }
    const totalSc = Object.values(wxScore).reduce((a, b) => a + b, 0);
    const ratio = (wx: WuXing) => (wxScore[wx] ?? 0) / Math.max(totalSc, 1);
    // ④ 印不绝: 印有非破之根; 或 印透干「且」(得生 / 为当令调候之神)。
    //    虚透无根又无生之印=绝(如宣统造庚被火熔); 但「当令调候之印」(夏木见水/寒土见火)虽虚透亦不作绝 —— 调候命脉不可弃。
    const printRooted = elementRootedUnbroken(printWX, natalBranches);
    const printTransparent = natalStems.some((s) => ganWuXing(s) === printWX);
    const printGenWX = generator(printWX);
    const printGenSupported = natalStems.some((s) => ganWuXing(s) === printGenWX)
      || natalBranches.some((b) => hiddenStemWeights(b).some((h) => h.weight >= 5 && ganWuXing(h.stem) === printGenWX));
    const printIsClimate = printIsClimateRemedy(printWX, monthBranch, ratio("fire"), ratio("water"));
    const printSupports = printRooted || (printTransparent && (printGenSupported || printIsClimate));
    // ③ 比劫:比劫透干(按位置排除日干本身)。比劫有根=日主有根，已由 rootless 闸覆盖；
    //    此处只论虚透比劫 —— 孤透不足救(满盘逆之仍可从)，唯印比「双透」有情方破从。
    const biJieTransparent = [natalStems[0], natalStems[1], natalStems[3]]
      .some((s) => s !== undefined && ganWuXing(s) === dayWX);
    const congEligible = !monthHelpsDay                                              // ① 月令不帮身
      && dayMasterRootlessForCong(dayMaster, natalBranches)                          // ② 日主无可恃之气
      && !printSupports                                                              // ④ 印不绝
      && !(biJieTransparent && printTransparent);                                    // ③ 印比双透=有情帮身

    if (congEligible) {
      type CongCfg = { pat: Pattern; god: WuXing; favorable: WuXing[]; unfavorable: WuXing[]; label: string };
      const congCfgs: CongCfg[] = [
        { pat: "congCai", god: wealthWX, favorable: [wealthWX, foodWX], unfavorable: [printWX, dayWX], label: "从财格" },
        { pat: "congEr",  god: foodWX,   favorable: [foodWX, wealthWX], unfavorable: [printWX, officerWX], label: "从儿格" },
        { pat: "congSha", god: officerWX,favorable: [officerWX, wealthWX], unfavorable: [foodWX, printWX, dayWX], label: "从杀格" },
      ];

      // 优先级: 成局 (即使 ratio 低也信成局) > ratio 极高 (≥50%).
      let chosen: { cfg: CongCfg; reason: string; ratio: number } | null = null;
      for (const cfg of congCfgs) {
        const r = ratio(cfg.god);
        const formation = detectFormationOf(natalBranches, cfg.god);
        if (formation) {
          if (!chosen || r > chosen.ratio) chosen = { cfg, reason: formation, ratio: r };
        } else if (r >= 0.50) {
          if (!chosen || r > chosen.ratio) chosen = { cfg, reason: `${wxChinese(cfg.god)}占${(r*100).toFixed(0)}%`, ratio: r };
        }
      }
      if (chosen) {
        return makePatternResult({
          pattern: chosen.cfg.pat, isFormed: true, breakReason: null, patternGod: chosen.cfg.god,
          favorableElements: chosen.cfg.favorable, unfavorableElements: chosen.cfg.unfavorable,
          description: `${chosen.cfg.label}·${chosen.reason}`,
        });
      }
      // 兜底: 无成局、占比不足以分财/儿/杀 → 从势(数天干计对立最旺神)
      return determineCongPattern(bazi, dayWX, natalStems);
    }
  }

  const zhuanWang = checkZhuanWang(bazi, dayMaster, natalBranches);
  if (zhuanWang) return zhuanWang;

  // Loose 从强格 — 日主+印 占绝对优势 AND 无官杀 AND 日主自身够旺 AND 无食伤透干破纯一
  {
    const printWX = generator(dayWX);
    const officerWX = controller(dayWX);
    const foodWX = generates(dayWX);
    const wxCount: Record<string, number> = { [dayWX]: 0, [printWX]: 0, [officerWX]: 0 };
    for (const s of natalStems) wxCount[ganWuXing(s)] = (wxCount[ganWuXing(s)] ?? 0) + 1;
    for (const b of natalBranches) {
      for (const { stem, weight } of hiddenStemWeights(b)) {
        const wx = ganWuXing(stem);
        wxCount[wx] = (wxCount[wx] ?? 0) + weight / 8;
      }
    }
    const totalScore = Object.values(wxCount).reduce((a, b) => a + b, 0);
    const sameClassRatio = ((wxCount[dayWX] ?? 0) + (wxCount[printWX] ?? 0)) / Math.max(totalScore, 1);
    const dayOwnRatio = (wxCount[dayWX] ?? 0) / Math.max(totalScore, 1);
    // R2严(2026-05-29 从格审计): 旧逻辑「日主+印≥70% 且 天干无官杀」过松 —— 印重身弱(母旺子衰/土多埋金)被误判从强。
    // 三道护栏: ① 日主自身须够旺(占比≥30%, 否则是印堆出来的假从强, 日主无力任旺);
    //          ② 官杀连地支本气也查(月令藏杀照样破从强); ③ 食伤透干破「印比纯一」(旺则宜泄, 有吐秀出路即不弃命从强)。
    const officerOnStem = natalStems.some((s) => ganWuXing(s) === officerWX);
    const officerRootedInBranch = natalBranches.some((b) =>
      hiddenStemWeights(b).some((h) => h.weight >= 5 && ganWuXing(h.stem) === officerWX));
    const foodOnStem = natalStems.some((s) => ganWuXing(s) === foodWX);
    if (sameClassRatio >= 0.70 && dayOwnRatio >= 0.30 && !officerOnStem && !officerRootedInBranch && !foodOnStem) {
      // 从强格 (loose) — 日主+印过强，顺势用强
      return makePatternResult({
        pattern: "congShi", isFormed: true, breakReason: null, patternGod: dayWX,
        favorableElements: [dayWX, printWX], unfavorableElements: [overcomes(dayWX), controller(dayWX)],
        description: `从强格（日主+印占 ${(sameClassRatio*100).toFixed(0)}%）`,
      });
    }
  }

  if (monthBranch === LIN_GUAN_MAP[dayMaster]) {
    return makeJianLuResult(bazi, dayMaster, natalStems);
  }
  if (DI_WANG_MAP[dayMaster] && monthBranch === DI_WANG_MAP[dayMaster]) {
    return makeYangRenResult(bazi, dayMaster, natalStems);
  }

  return determineZhengGe({
    bazi, dayMaster, monthBranch, natalStems, natalBranches, strength,
  });
}

export function patternLabel(pattern: Pattern): string {
  return PATTERN_LABEL[pattern];
}

export function formationStateLabel(state: FormationState): string {
  return FORMATION_STATE_LABEL[state];
}

export function breakReasonLabel(reason: BreakReason): string {
  switch (reason.type) {
    case "monthBranchClashed": return `月支被${zhiChinese(reason.with)}冲`;
    case "monthBranchCombined": return `月支合化${wxChinese(reason.to)}`;
    case "monthBranchIntoLocal": return `月支入${wxChinese(reason.element)}局`;
    case "tabooStemTransparent": return `忌神${shiShenChinese(reason.role)}透出`;
    case "geShenStemBound": return `格神天干被${ganChinese(reason.by)}合绊`;
    case "guanShaMixed": return "官杀混杂";
    case "dayWeakOverloaded": return "身弱难任";
    case "dayStrongNoOutlet": return "身旺无泄无制";
    case "other": return reason.text;
  }
}

export function rescuePathLabel(path: RescuePath): string {
  switch (path.type) {
    case "yinResolvesOfficer": return "印化杀";
    case "foodControlsKill": return "食神制杀";
    case "yinProtectsGod": return "印护格神";
    case "stemCombinesTaboo": return `天干合去${ganChinese(path.stem)}`;
    case "branchCombineResolvesClash": return `合解冲（${path.branches.map(zhiChinese).join("")}）`;
    case "elementBridge": return `${wxChinese(path.via)}通关`;
  }
}

export const PatternEngine = {
  analyze,
  preciseName,
  formationTag,
  patternLabel,
  patternCategory,
  formationStateLabel,
  breakReasonLabel,
  rescuePathLabel,
  distribution: shiShenDistribution,
  evidenceFor,
  score,
  rootScore,
  stemCount,
};
