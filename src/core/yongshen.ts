import type { BaZi } from "./bazi.ts";
import type { Pillar } from "../models/pillar.ts";
import type { DiZhi } from "../models/dizhi.ts";
import type { TianGan } from "../models/tiangan.ts";
import { chineseOf as zhiChinese } from "../models/dizhi.ts";
import { wuxingOf as ganWuXing } from "../models/tiangan.ts";
import { WUXING_CODES, chineseOf as wxChinese, controller, generates, generator, overcomes } from "../models/wuxing.ts";
import type { WuXing } from "../models/wuxing.ts";
import { hiddenStemWeights } from "./bazi-tables.ts";
import { determineStrength, type StrengthLevel, type StrengthResult } from "./strength.ts";
import { PatternEngine, type Pattern } from "../schools/pattern-engine.ts";
import { compositeYongText, patternYongText } from "./yongshen-text.ts";
import { dayRootGrade } from "../derived/fortune-helpers.ts";
import { deriveXiJiChou, explainXiJiChou, shiShenRoleLabel, type YongShenBranch } from "./yongshen-helpers.ts";

/** 主引擎的判断顺序，先满足的先用。 */
export const YONGSHEN_STAGES = ["调候", "格局", "顺势", "病药扶抑"] as const;
export type YongShenStage = (typeof YONGSHEN_STAGES)[number];

export interface YongShenResult {
  /** 用神在哪一步定下 */
  stage: YongShenStage;
  /** 在此之前的步骤为什么没有采用。只记录实际判断过的步骤。 */
  notTaken: Partial<Record<YongShenStage, string>>;
  yongShen: WuXing;
  xiShen: WuXing;
  jiShen: WuXing;
  chouShen: WuXing;
  isStrong: boolean;
  isSpecial: boolean;
  method: string;
  disease: string;
  medicine: string;
  reasoning: string;
}

export interface TiaoHouResult {
  primary: TianGan;
  secondary: TianGan | null;
}

export function elementScores(args: {
  allPillars: readonly Pillar[];
  monthBranch: DiZhi;
}): Record<WuXing, number> {
  const { allPillars, monthBranch } = args;
  const scores: Record<WuXing, number> = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  for (const pillar of allPillars) scores[ganWuXing(pillar.tianGan)] += 5;
  for (const pillar of allPillars) {
    for (const { stem, weight } of hiddenStemWeights(pillar.diZhi)) scores[ganWuXing(stem)] += weight;
  }
  for (const { stem, weight } of hiddenStemWeights(monthBranch)) scores[ganWuXing(stem)] += weight;
  return scores;
}

export function analyzeYongShenFromBaZi(bazi: BaZi): YongShenResult {
  return analyzeYongShen({
    dayMaster: bazi.dayPillar.tianGan,
    monthBranch: bazi.monthPillar.diZhi,
    allPillars: [bazi.yearPillar, bazi.monthPillar, bazi.dayPillar, bazi.hourPillar],
    resolvedLevel: bazi.manual.strengthLevelOverride,
    bazi,
  });
}

export function analyzeYongShen(args: {
  dayMaster: TianGan;
  monthBranch: DiZhi;
  allPillars: readonly Pillar[];
  resolvedLevel?: StrengthLevel | null;
  bazi?: BaZi;
}): YongShenResult {
  const { dayMaster, monthBranch, allPillars, resolvedLevel = null } = args;
  const dayElement = ganWuXing(dayMaster);
  const scores = elementScores({ allPillars, monthBranch });
  const totalScore = WUXING_CODES.reduce((sum, wx) => sum + scores[wx], 0);

  const printElement = generator(dayElement);
  const foodElement = generates(dayElement);
  const wealthElement = overcomes(dayElement);
  const officerElement = controller(dayElement);

  const dayScore = scores[dayElement];
  const printScore = scores[printElement];
  const foodScore = scores[foodElement];
  const wealthScore = scores[wealthElement];
  const officerScore = scores[officerElement];
  const sameClassScore = dayScore + printScore;

  const baseBazi = args.bazi ?? {
    yearPillar: allPillars[0]!,
    monthPillar: allPillars[1]!,
    dayPillar: allPillars[2]!,
    hourPillar: allPillars[3]!,
    birthDate: null,
    birthTimeZoneID: "Asia/Shanghai",
    birthDateInputMode: "pillar",
    birthCity: null,
    isMale: null,
    manual: {
      yongManuallySet: false,
      xiManuallySet: false,
      jiManuallySet: false,
      chouManuallySet: false,
      isStrongOverride: null,
      strengthLevelOverride: resolvedLevel,
    },
  };
  const rawStrength = determineStrength({ dayMaster, monthBranch, allPillars, bazi: baseBazi });
  let strength: StrengthResult;
  if (resolvedLevel !== null && resolvedLevel !== rawStrength.level) {
    strength = {
      isStrong: resolvedLevel === "strong" || resolvedLevel === "slightlyStrong",
      level: resolvedLevel,
      deLing: rawStrength.deLing,
      deDi: rawStrength.deDi,
      deShi: rawStrength.deShi,
      rootStrength: rawStrength.rootStrength,
      alliedRatio: rawStrength.alliedRatio,
      description: rawStrength.description,
    };
  } else {
    strength = rawStrength;
  }

  const tiaohou = tiaohouElement(dayMaster, monthBranch);
  // 以下两项只供文案用，不参与取用
  const revealed = (wx: WuXing): boolean => allPillars.some((p, i) => i !== 2 && ganWuXing(p.tianGan) === wx);
  const rootGrade = dayRootGrade(dayMaster, allPillars.map((p) => p.diZhi));

  const oversaturated = (() => {
    const primary: Record<WuXing, number> = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    for (const p of allPillars) {
      primary[ganWuXing(p.tianGan)] += 1;
      const bench = hiddenStemWeights(p.diZhi)[0];
      if (bench) primary[ganWuXing(bench.stem)] += 1;
    }
    const sorted = [...WUXING_CODES].map((wx) => ({ wx, value: primary[wx] })).sort((a, b) => b.value - a.value);
    const top = sorted[0];
    if (!top || top.value < 3) return null;
    if ((sorted[1]?.value ?? 0) >= top.value) return null;
    return top.wx;
  })();

  // 取用过程记录，只供解释用，不参与判定
  let stage: YongShenStage = "调候";
  const notTaken: YongShenResult["notTaken"] = {};
  const percent = (value: number): string => `${((value / Math.max(totalScore, 1)) * 100).toFixed(1)}%`;

  // 中和盘文案口径(D40,用户定):level=balanced 时所有输出文案里的「身弱/身强」
  // 统一改「中和偏弱/中和偏强」——强弱标是中和、注解却自称身弱的术语打架(E2E 抓出)到此收口。
  const softenNeutral = (t: string): string =>
    strength.level === "balanced"
      ? t.replace(/身强/g, "中和偏强").replace(/身弱/g, "中和偏弱")
      : t;

  function result(
    yong: WuXing,
    branch: YongShenBranch,
    special = false,
    method = "",
    disease = "",
    medicine = "",
    reasoning = "",
  ): YongShenResult {
    method = softenNeutral(method);
    disease = softenNeutral(disease);
    medicine = softenNeutral(medicine);
    reasoning = softenNeutral(reasoning);
    const { xi, ji, chou } = deriveXiJiChou({
      yong,
      dayMaster,
      branch,
      oversaturated,
      dayMasterIsStrong: strength.isStrong,
    });
    const xiJiChouNote = explainXiJiChou({
      yong,
      xi,
      ji,
      chou,
      dayMaster,
      branch,
      oversaturated,
    });
    return {
      stage,
      notTaken,
      yongShen: yong,
      xiShen: xi,
      jiShen: ji,
      chouShen: chou,
      isStrong: strength.isStrong,
      isSpecial: special,
      method,
      disease,
      medicine,
      reasoning: reasoning === "" ? xiJiChouNote : `${reasoning}；${xiJiChouNote}`,
    };
  }

  const fireScore = scores.fire;
  const waterScore = scores.water;
  const earthScore = scores.earth;
  const isWinterMonth = monthBranch === "zi" || monthBranch === "hai" || monthBranch === "chou";
  const isSummerMonth = monthBranch === "si" || monthBranch === "wu_dz" || monthBranch === "wei";
  const isDayMasterWater = dayElement === "water";
  const isDayMasterFire = dayElement === "fire";
  const printHeavyPseudoStrong = printScore >= dayScore * 2;
  const strengthPermitsTiaohou =
    dayScore < totalScore * 0.35
    && (strength.level === "weak" || printHeavyPseudoStrong);
  const isDayMasterEarthOrMetal = dayElement === "earth" || dayElement === "metal";
  const wetColdRatio = (waterScore + earthScore) / Math.max(totalScore, 1);
  const earlyPattern = PatternEngine.analyze({ bazi: baseBazi, strength });
  const hasValidCompositePattern = earlyPattern.pattern !== "none"
    && (earlyPattern.formationState === "clean"
      || earlyPattern.formationState === "formedWithFlaw"
      || earlyPattern.formationState === "special");
  const isWinterWetColdDayMaster =
    isWinterMonth
    && isDayMasterEarthOrMetal
    && fireScore < totalScore * 0.15
    && wetColdRatio >= 0.50
    && strength.level !== "strong"
    && !hasValidCompositePattern;
  // 调候触发：月令寒/热 + 调候五行弱 (< 20% of total)，不再要求身弱
  const fireRatio = fireScore / Math.max(totalScore, 1);
  const waterRatio = waterScore / Math.max(totalScore, 1);
  const isExtremeCold = isWinterWetColdDayMaster
    || (isWinterMonth && fireRatio < 0.20 && !isDayMasterFire);
  const isExtremeHot = isSummerMonth && waterRatio < 0.20 && !isDayMasterWater;

  if (tiaohou !== null && ((isExtremeCold && tiaohou === "fire") || (isExtremeHot && tiaohou === "water"))) {
    const yong = tiaohou;
    const { xi, ji, chou } = deriveXiJiChou({
      yong,
      dayMaster,
      branch: { type: "tiaohou" },
      oversaturated: null,
      dayMasterIsStrong: strength.isStrong,
    });
    const climate = `${zhiChinese(monthBranch)}月${isExtremeCold ? "寒极" : "燥极"}`;
    const effect = isExtremeCold ? "难以展动" : "难以滋润";
    const isAbsent = scores[yong] === 0;
    const disease = isAbsent
      ? `${climate}，原局无${wxChinese(yong)}${effect}`
      : `${climate}，原局有${wxChinese(yong)}而不足，${effect}`;
    const share = isAbsent
      ? ""
      : `（${wxChinese(yong)}占 ${((scores[yong] / Math.max(totalScore, 1)) * 100).toFixed(1)}%，低于 20% 的调候线）`;
    return {
      stage,
      notTaken,
      yongShen: yong,
      xiShen: xi,
      jiShen: ji,
      chouShen: chou,
      isStrong: strength.isStrong,
      isSpecial: false,
      method: `调候优先（${isExtremeCold ? "极寒" : "极热"}）`,
      disease,
      medicine: `${wxChinese(yong)}调候，优先于一切扶抑`,
      reasoning: `用神${wxChinese(yong)}：${disease}${share}，${wxChinese(yong)}调候压过扶抑`,
    };
  }

  notTaken["调候"] = (() => {
    const month = zhiChinese(monthBranch);
    if (!isWinterMonth && !isSummerMonth) return `${month}月不在寒暑月（巳午未、亥子丑）之列`;
    const need: WuXing = isWinterMonth ? "fire" : "water";
    if (dayElement === need) return `日主本身属${wxChinese(need)}，不再单独用${wxChinese(need)}调候`;
    if (scores[need] >= totalScore * 0.20) return `${wxChinese(need)}占 ${percent(scores[need])}，没有低于 20% 的调候线`;
    return `调候表在${month}月取${tiaohou === null ? "不出用神" : wxChinese(tiaohou)}，不按${wxChinese(need)}调候`;
  })();
  stage = "格局";

  const pat = PatternEngine.analyze({ bazi: baseBazi, strength });
  const maxElementRatio = Math.max(...WUXING_CODES.map((wx) => scores[wx])) / Math.max(totalScore, 1);
  const extremeImbalance = maxElementRatio > 0.35;

  if (pat.isFormed && !pat.isComposite && pat.pattern !== "jianLu" && pat.favorableElements.length > 0 && !extremeImbalance) {
    let patYong = pat.favorableElements[0]!;
    if (pat.pattern === "shangGuan") {
      const isJinShuiShangGuan =
        (dayMaster === "geng" || dayMaster === "xin")
        && (monthBranch === "zi" || monthBranch === "hai" || monthBranch === "chou");
      patYong = isJinShuiShangGuan ? officerElement : printElement;
    }

    const forbidden = strength.isStrong
      ? new Set<WuXing>([printElement, dayElement])
      : new Set<WuXing>([officerElement, wealthElement]);

    const imbalanceSkip = (() => {
      if (strength.isStrong) {
        if (patYong === printElement && printScore >= dayScore * 1.2) return true;
        return false;
      }
      if (pat.pattern === "zhengGuan" && officerScore >= dayScore * 1.3) return true;
      if ((pat.pattern === "zhengYin" || pat.pattern === "pianYin") && wealthScore >= dayScore && wealthScore >= printScore) return true;
      if (patYong === foodElement && foodScore >= dayScore) return true;
      if (patYong === wealthElement && wealthScore >= dayScore) return true;
      if (patYong === officerElement && officerScore >= dayScore * 1.2) return true;
      return false;
    })();

    if (forbidden.has(patYong)) {
      notTaken["格局"] = `按格局可取${wxChinese(patYong)}（${shiShenRoleLabel(patYong, dayElement)}），但日主按偏${strength.isStrong ? "强" : "弱"}论，不宜再${strength.isStrong ? "生扶" : "克耗"}`;
    } else if (imbalanceSkip) {
      notTaken["格局"] = `按格局可取${wxChinese(patYong)}（${shiShenRoleLabel(patYong, dayElement)}），但盘中各五行的力量对比不支持`;
    }

    if (!forbidden.has(patYong) && !imbalanceSkip) {
      const text = patternYongText({
        pattern: pat.pattern,
        isStrong: strength.isStrong,
        yong: patYong,
        dayWX: dayElement,
        foodWX: foodElement,
        wealthWX: wealthElement,
        officerWX: officerElement,
        printWX: printElement,
        godRevealed: pat.patternGod === null || revealed(pat.patternGod as WuXing),
      });
      return result(
        patYong,
        { type: "pattern", payload: PatternEngine.patternLabel(pat.pattern) },
        false,
        text.method,
        text.disease,
        text.medicine,
        text.reasoning,
      );
    }
  }

  if (pat.isComposite && pat.primaryYongSuggestion !== null) {
    const branch = compositeBranch(pat.pattern);
    const text = compositeYongText({
      pattern: pat.pattern,
      yong: pat.primaryYongSuggestion,
      dayMaster,
    });
    return result(
      pat.primaryYongSuggestion,
      branch,
      false,
      `配合格·${PatternEngine.patternLabel(pat.pattern)}`,
      text.disease,
      text.medicine,
      text.reasoning,
    );
  }

  notTaken["格局"] ??= !pat.isFormed
    ? `格局未成${pat.breakReason ? `（${pat.breakReason}）` : ""}`
    : pat.pattern === "jianLu"
      ? "建禄格不直接从格局取用"
      : extremeImbalance
        ? `单一五行占 ${percent(maxElementRatio * totalScore)}，超过 35%，先处理偏重`
        : "格局没有给出可用的五行";
  stage = "顺势";

  const supportRatio = (dayScore + printScore) / Math.max(totalScore, 1);
  // R5(2026-05-29 从格审计): 从弱/从强 一律以格局层(pat, 已按子平根质地修正)为准，
  // 不再独立用 supportRatio/根 重判 —— 彻底消除「格局 vs 用神」术语打架。
  // congShi 二义:patternGod=日主元素=从强(loose从强); patternGod=异党=从势(从弱)。
  const patCongWeak = pat.isFormed && (
    pat.pattern === "congCai" || pat.pattern === "congSha" || pat.pattern === "congEr"
    || (pat.pattern === "congShi" && pat.patternGod != null && pat.patternGod !== dayElement));
  const patCongStrong = pat.isFormed && (
    (pat.pattern === "congShi" && pat.patternGod === dayElement)
    || pat.pattern === "quZhi" || pat.pattern === "yanShang" || pat.pattern === "jiaSe"
    || pat.pattern === "congGe" || pat.pattern === "runXia");

  if (patCongWeak) {
    const strongest = (pat.patternGod as WuXing | null) ?? strongestElement(scores);
    const jia = supportRatio >= 0.15; // 日主微透气 → 假从弱(标签更稳); 否则真从弱
    return result(
      strongest,
      { type: "congWeak" },
      true,
      jia ? "假从弱格" : "从弱格",
      rootGrade === "solid"
        ? `日主虽有本气根，仍不足以自立，局势归向${wxChinese(strongest)}`
        : jia
          ? `日主虚透无本气根，局势归向${wxChinese(strongest)}`
          : rootGrade === "weak" ? "日主极弱，只有弱根，无法自立" : "日主极弱无根，无法自立",
      `顺势从${wxChinese(strongest)}，不逆其势`,
      `用神${wxChinese(strongest)}：日主无力自立，顺从命局最旺的${wxChinese(strongest)}${jia ? "（假从）" : ""}`,
    );
  }
  if (patCongStrong) {
    const yong = dayScore >= printScore ? dayElement : printElement;
    return result(
      yong,
      { type: "congStrong" },
      true,
      "从强格",
      "日主+印成势，旺极无制",
      `顺势从强，${wxChinese(yong)}越旺越好`,
      `用神${wxChinese(yong)}：日主极旺，顺其旺势`,
    );
  }

  // 格局名的「（从强）」后缀只看日主加印够不够七成,真正的从强格另有条件。两者会同时出现在页面上,这里要说清
  notTaken["顺势"] = pat.secondaryTags?.includes("从强")
    ? "日主和印合占七成以上，所以格局名带「从强」，但没有达到从强格的条件"
    : "没有判为从格或专旺格";
  stage = "病药扶抑";

  if (!strength.isStrong && (pat.pattern === "zhengYin" || pat.pattern === "pianYin") && wealthScore >= dayScore && wealthScore >= printScore) {
    const yong = dayElement;
    return result(
      yong,
      { type: "wealthBurdensWeakSelf" },
      false,
      "病药·财多身弱",
      `财星（${wxChinese(wealthElement)}）压过印星与日主，身弱难承财、且财破印`,
      `${wxChinese(dayElement)}（比劫）帮身扛财，先稳住自身再承接资源`,
      `用神${wxChinese(yong)}：印格遇财旺破印，改取比劫扶身担财`,
    );
  }

  const sortedScores = [...WUXING_CODES].map((wx) => ({ key: wx, value: scores[wx] })).sort((a, b) => b.value - a.value);
  if (sortedScores.length >= 2) {
    const top1 = sortedScores[0]!;
    const top2 = sortedScores[1]!;
    const areClashing = overcomes(top1.key) === top2.key || overcomes(top2.key) === top1.key;
    const areSimilar = top2.value > top1.value * 0.7;
    const bothStrong = top1.value > totalScore * 0.28 && top2.value > totalScore * 0.25;
    if (areClashing && areSimilar && bothStrong) {
      const attacker = overcomes(top1.key) === top2.key ? top1.key : top2.key;
      const defender = attacker === top1.key ? top2.key : top1.key;
      const mediator = generates(attacker);
      if (mediator !== dayElement && mediator !== printElement) {
        return result(
          mediator,
          { type: "tongguan" },
          false,
          "通关取用",
          `${wxChinese(attacker)}与${wxChinese(defender)}对峙相战，力量相当`,
          `引${wxChinese(mediator)}通关，泄${wxChinese(attacker)}之气生${wxChinese(defender)}`,
          `用神${wxChinese(mediator)}：两强对峙时取中间五行疏通，${wxChinese(mediator)}能泄${wxChinese(attacker)}生${wxChinese(defender)}化解僵局`,
        );
      }
    }
  }

  if (pat.isFormed && !pat.isComposite && pat.pattern === "shangGuan") {
    const isJinShuiShangGuan =
      (dayMaster === "geng" || dayMaster === "xin")
      && (monthBranch === "zi" || monthBranch === "hai" || monthBranch === "chou");
    if (isJinShuiShangGuan) {
      stage = "格局";
      delete notTaken["格局"];
      return result(
        officerElement,
        { type: "pattern", payload: PatternEngine.patternLabel(pat.pattern) },
        false,
        "格局取用·金水伤官",
        "金水伤官身寒需暖，一般取用不适用",
        `${wxChinese(officerElement)}（官）克金兼调候暖身`,
        `用神${wxChinese(officerElement)}：金水伤官专用官火`,
      );
    }
  }

  if (strength.isStrong) {
    if (pat.pattern === "jianLu" || pat.pattern === "yangRen") {
      let yong: WuXing;
      let methodText: string;
      let diseaseText: string;
      let medicineText: string;
      // 食伤/财 透干检测（不含日干本身）
      const stemsExceptDay = [allPillars[0]!.tianGan, allPillars[1]!.tianGan, allPillars[3]!.tianGan];
      const foodTransparent = stemsExceptDay.some((s) => ganWuXing(s) === foodElement);
      const wealthTransparent = stemsExceptDay.some((s) => ganWuXing(s) === wealthElement);
      const sameClassRatio = sameClassScore / Math.max(totalScore, 1);
      // 旺极宜泄 / 食伤秀气：食伤透干 + 财不透干 + 食伤 >= 10%
      const xiuQi = foodTransparent && !wealthTransparent && foodScore >= totalScore * 0.10;
      if (xiuQi) {
        yong = foodElement;
        methodText = "病药·禄劫格食伤秀气";
        diseaseText = `${PatternEngine.patternLabel(pat.pattern)}比劫印旺极（占 ${(sameClassRatio*100).toFixed(0)}%），宜泄不宜克`;
        medicineText = `${wxChinese(foodElement)}（食伤）泄秀，顺其旺势`;
      } else if (wealthScore >= totalScore * 0.10 && foodScore >= totalScore * 0.05) {
        yong = wealthElement;
        methodText = "病药·禄劫格用财";
        diseaseText = `${PatternEngine.patternLabel(pat.pattern)}身强，比劫成势`;
        medicineText = `${wxChinese(wealthElement)}（财）为用，${wxChinese(foodElement)}（食伤）通关，避免比劫夺财`;
      } else if (wealthScore >= totalScore * 0.10) {
        yong = foodElement;
        methodText = "病药·禄劫格食伤通关";
        diseaseText = `${PatternEngine.patternLabel(pat.pattern)}身强，${wealthTransparent ? "财透但" : "财星藏而未透，且"}${foodScore === 0 ? "无食伤通关" : "食伤太弱难以通关"}，直接用财易被比劫夺`;
        medicineText = `${wxChinese(foodElement)}（食伤）通关，化比劫为才华再生财`;
      } else if (officerScore >= totalScore * 0.10) {
        yong = officerElement;
        methodText = "病药·禄劫格用官杀";
        diseaseText = `${PatternEngine.patternLabel(pat.pattern)}身强，以官杀制伏旺气`;
        medicineText = `${wxChinese(officerElement)}（官杀）立规矩，化旺气为秩序`;
      } else {
        yong = foodElement;
        methodText = "病药·禄劫格用食伤";
        diseaseText = `${PatternEngine.patternLabel(pat.pattern)}身强，官杀财皆弱，只得泄秀`;
        medicineText = `${wxChinese(foodElement)}（食伤）泄秀，把比劫能量转为才华输出`;
      }
      return result(yong, { type: "bijiHeavy" }, false, methodText, diseaseText, medicineText, `用神${wxChinese(yong)}：${medicineText}`);
    }

    if (officerScore >= totalScore * 0.22 && printScore > 0 && officerScore >= printScore * 0.7 && printScore >= officerScore * 0.3) {
      const yong = printElement;
      return result(
        yong,
        { type: "officerHeavy" },
        false,
        "病药·官印相生",
        `身强而官杀（${wxChinese(officerElement)}）成势，原局又有印可承接压力`,
        `${wxChinese(printElement)}（印）化官杀生身，把约束转成资质与名誉`,
        `用神${wxChinese(yong)}：官杀旺且有印，先取印成官印相生`,
      );
    }

    const printDominant = printScore > dayScore || (printScore >= dayScore * 0.9 && printScore > wealthScore);
    const bijDominant = dayScore > printScore && dayScore > totalScore * 0.35;

    if (printDominant && printScore >= foodScore) {
      let yong: WuXing;
      let med: string;
      if (wealthScore >= totalScore * 0.10) {
        yong = wealthElement;
        med = `${wxChinese(wealthElement)}（财）克印，打破过度保护，激发独立性和行动力`;
      } else {
        yong = foodElement;
        med = `${wxChinese(foodElement)}（食伤）泄身，原局财弱，先用食伤释放旺气再生财`;
      }
      return result(
        yong,
        wealthScore >= totalScore * 0.10 ? { type: "printControlFood" } : { type: "unknown" },
        false,
        "病药·印重",
        `印星（${wxChinese(printElement)}）过旺，身强源于被过度保护，想多做少、依赖心重`,
        med,
        `用神${wxChinese(yong)}：${wealthScore >= totalScore * 0.10 ? "财克印，从依赖走向独立" : "原局财弱，食伤泄秀更实际"}`,
      );
    }
    if (bijDominant) {
      let yong: WuXing;
      let med: string;
      let reasonText: string;
      const xuWang = (dayScore + printScore) >= totalScore * 0.65;
      if (xuWang) {
        yong = foodElement;
        med = `${wxChinese(foodElement)}（食伤）泄秀，旺极顺势，化比劫能量为产出`;
        reasonText = `比劫+印占总分 ${Math.trunc((dayScore + printScore) / totalScore * 100)}%，旺极宜泄不宜克`;
      } else if (officerScore >= totalScore * 0.10) {
        yong = officerElement;
        med = `${wxChinese(officerElement)}（官杀）制比劫，引入纪律和约束`;
        reasonText = "官杀制比劫";
      } else {
        yong = foodElement;
        med = `${wxChinese(foodElement)}（食伤）泄秀，把旺盛比劫的能量转化为才华和产出`;
        reasonText = "原局官杀太弱，改用食伤泄秀更实际";
      }
      return result(
        yong,
        { type: "bijiHeavy" },
        false,
        xuWang ? "病药·比劫旺极泄秀" : "病药·比劫重",
        `比劫（${wxChinese(dayElement)}）过旺，争强好胜、固执独断、不聚财`,
        med,
        `用神${wxChinese(yong)}：${reasonText}`,
      );
    }

    let yong = foodElement;
    let method: string;
    let med: string;
    let reasonText: string;
    let diseaseText: string;
    if (foodScore > totalScore * 0.28) {
      yong = wealthElement;
      method = "病药·身强食伤过旺";
      med = `${wxChinese(wealthElement)}（财）化泄过旺的食伤，同时耗日主之气`;
      diseaseText = `日主身强且食伤（${wxChinese(foodElement)}）过旺，能量泄出太多无处收`;
      reasonText = "食伤过旺不宜再加，用财化泄";
    } else if (tiaohou !== null && (tiaohou === foodElement || tiaohou === wealthElement || tiaohou === officerElement)) {
      yong = tiaohou;
      let role: string;
      let action: string;
      if (tiaohou === foodElement) {
        role = "食伤";
        action = "泄秀";
        diseaseText = "日主身强，能量充沛但需要出口释放";
        reasonText = "泄身之气，精力变价值，兼顾调候";
      } else if (tiaohou === wealthElement) {
        role = "财";
        action = "耗身";
        diseaseText = "日主身强，需要财星耗日主旺气并调候";
        reasonText = "身强能任财，财耗日主旺气，兼顾调候";
      } else {
        role = "官杀";
        action = "制身";
        diseaseText = "日主身强（土厚/比劫旺），需要官杀制身兼调候";
        reasonText = "官杀制身疏土，兼顾调候需求";
      }
      method = `扶抑·身强${action}（调候）`;
      med = `${wxChinese(yong)}（${role}）${action}，兼顾调候需求`;
    } else {
      method = "扶抑·身强泄秀";
      med = `${wxChinese(yong)}泄秀，把旺盛精力转化为才华和成果`;
      diseaseText = "日主身强，能量充沛但需要出口释放";
      reasonText = "泄身之气，精力变价值";
    }
    return result(
      yong,
      tiaohou !== null && tiaohou === yong ? { type: "tiaohou" } : { type: "unknown" },
      false,
      method,
      diseaseText,
      med,
      `用神${wxChinese(yong)}：${reasonText}`,
    );
  }

  if (officerScore > wealthScore && officerScore > foodScore && officerScore > totalScore * 0.25) {
    const useFoodAttackSha = foodScore >= totalScore * 0.18 && printScore < totalScore * 0.10;
    const yong = useFoodAttackSha ? foodElement : printElement;
    const role = yong === foodElement ? "食伤" : "印";
    const med = useFoodAttackSha
      ? `${wxChinese(yong)}（${role}）制杀夺权，化压力为表达和才华`
      : `${wxChinese(yong)}（${role}）化杀生身，把压力转化为资源和保护`;
    const reasonText = useFoodAttackSha
      ? `用神${wxChinese(yong)}：食伤制杀，借才艺规则化压力`
      : `用神${wxChinese(yong)}：印化杀生身，化敌为友`;
    return result(
      yong,
      { type: "officerHeavy" },
      false,
      useFoodAttackSha ? "病药·食神制杀" : "病药·官杀重",
      `官杀（${wxChinese(officerElement)}）过旺压身，胆小怕事、精神压力大、总被人管`,
      med,
      reasonText,
    );
  }
  if (wealthScore > officerScore && wealthScore > foodScore && wealthScore > totalScore * 0.25) {
    const yong = dayElement;
    return result(
      yong,
      { type: "wealthBurdensWeakSelf" },
      false,
      "病药·财多身弱",
      `财星（${wxChinese(wealthElement)}）过旺耗身，疲于奔命、留不住钱、被欲望驱使`,
      `${wxChinese(dayElement)}（比劫）帮身扛财，增强自身实力`,
      `用神${wxChinese(yong)}：比劫帮身扛财`,
    );
  }
  if (foodScore > officerScore && foodScore > wealthScore && foodScore > totalScore * 0.25) {
    const yong = printElement;
    return result(
      yong,
      { type: "foodExcessStrong" },
      false,
      "病药·食伤泄过",
      `食伤（${wxChinese(foodElement)}）过旺泄身，精力被大量消耗在表达/创作上，身体跟不上思想`,
      `${wxChinese(printElement)}（印）克食伤，收住泄气，回归正轨`,
      `用神${wxChinese(yong)}：印克食伤，收住泄气蓄积力量`,
    );
  }

  let yong: WuXing;
  let selectedBranch: YongShenBranch = { type: "bijieSupport" };
  let pickMethod = "扶抑·身弱补益";
  let pickDisease = "日主身弱，整体缺少生扶，需要充电和支持";
  let pickMedicine = "";
  if (tiaohou !== null && (tiaohou === printElement || tiaohou === dayElement)) {
    yong = tiaohou;
    selectedBranch = { type: "tiaohou" };
    pickMedicine = `${wxChinese(yong)}生扶身主，增强自身力量`;
  } else if (printScore >= dayScore * 1.2 && (foodScore >= dayScore * 1.3 || officerScore >= dayScore * 1.3)) {
    yong = printElement;
    if (foodScore >= officerScore) {
      selectedBranch = { type: "foodExcessStrong" };
      pickMethod = "扶抑·食伤过旺（印克食伤）";
      pickDisease = `食伤（${wxChinese(foodElement)}）过旺反泄身主，${wxChinese(foodElement)}多${wxChinese(dayElement)}沉`;
      pickMedicine = `${wxChinese(printElement)}（印）克${wxChinese(foodElement)}护${wxChinese(dayElement)}，同时化${wxChinese(officerElement)}为资源`;
    } else {
      selectedBranch = { type: "officerHeavy" };
      pickMethod = "扶抑·官杀重（印化杀）";
      pickDisease = `官杀（${wxChinese(officerElement)}）压身，${wxChinese(dayElement)}弱难当`;
      pickMedicine = `${wxChinese(printElement)}（印）化杀生身，化敌为友`;
    }
  } else {
    yong = printScore <= dayScore ? printElement : dayElement;
    pickMedicine = `${wxChinese(yong)}生扶身主，增强自身力量`;
  }

  return result(
    yong,
    selectedBranch,
    false,
    pickMethod,
    pickDisease,
    pickMedicine,
    `用神${wxChinese(yong)}：${pickMedicine}`,
  );
}

function strongestElement(scores: Record<WuXing, number>): WuXing {
  return [...WUXING_CODES].sort((a, b) => scores[b] - scores[a])[0]!;
}

function compositeBranch(pattern: Pattern): YongShenBranch {
  switch (pattern) {
    case "shangGuanPeiYin": return { type: "shangGuanPeiYin" };
    case "shiShenZhiSha": return { type: "shiShenZhiSha" };
    case "shaYinXiangSheng": return { type: "shaYinXiangSheng" };
    case "guanYinXiangSheng": return { type: "guanYinXiangSheng" };
    case "caiGuanXiangSheng": return { type: "caiGuanXiangSheng" };
    case "caiZiRuoSha": return { type: "caiZiRuoSha" };
    case "muWuTongXin": return { type: "muWuTongXin" };
    case "quGuanLiuSha": return { type: "quGuanLiuSha" };
    case "shangGuanShangJin": return { type: "shangGuanShangJin" };
    default: return { type: "unknown" };
  }
}

export function tiaohouPair(dayMaster: TianGan, monthBranch: DiZhi): TiaoHouResult | null {
  const table: Record<TianGan, Partial<Record<DiZhi, [TianGan, TianGan | null]>>> = {
    jia: { yin: ["bing", "gui"], mao: ["geng", "wu"], chen: ["geng", "ren"], si: ["gui", "geng"], wu_dz: ["gui", "ding"], wei: ["gui", "geng"], shen: ["geng", "ding"], you: ["geng", "ding"], xu: ["geng", "ren"], hai: ["geng", "ding"], zi: ["ding", "geng"], chou: ["ding", "geng"] },
    yi: { yin: ["bing", "gui"], mao: ["bing", "gui"], chen: ["gui", "bing"], si: ["gui", null], wu_dz: ["gui", "bing"], wei: ["gui", "bing"], shen: ["bing", "gui"], you: ["gui", "bing"], xu: ["gui", "xin"], hai: ["bing", "wu"], zi: ["bing", null], chou: ["bing", null] },
    bing: { yin: ["ren", "geng"], mao: ["ren", "wu"], chen: ["ren", "jia"], si: ["ren", "geng"], wu_dz: ["ren", "geng"], wei: ["ren", "geng"], shen: ["ren", "wu"], you: ["ren", "gui"], xu: ["jia", "ren"], hai: ["jia", "ren"], zi: ["ren", "wu"], chou: ["ren", "jia"] },
    ding: { yin: ["jia", "geng"], mao: ["geng", "jia"], chen: ["jia", "geng"], si: ["jia", "geng"], wu_dz: ["ren", "geng"], wei: ["jia", "ren"], shen: ["jia", "geng"], you: ["jia", "geng"], xu: ["jia", "geng"], hai: ["jia", "geng"], zi: ["jia", "geng"], chou: ["jia", "geng"] },
    wu: { yin: ["bing", "jia"], mao: ["bing", "gui"], chen: ["jia", "bing"], si: ["jia", "gui"], wu_dz: ["ren", "jia"], wei: ["gui", "bing"], shen: ["bing", "gui"], you: ["bing", "gui"], xu: ["jia", "bing"], hai: ["jia", "bing"], zi: ["bing", "jia"], chou: ["bing", "jia"] },
    ji: { yin: ["bing", "jia"], mao: ["jia", "gui"], chen: ["bing", "gui"], si: ["gui", "bing"], wu_dz: ["gui", "bing"], wei: ["gui", "bing"], shen: ["bing", "gui"], you: ["bing", "gui"], xu: ["jia", "bing"], hai: ["bing", "jia"], zi: ["bing", "jia"], chou: ["bing", "jia"] },
    geng: { yin: ["bing", "jia"], mao: ["ding", "jia"], chen: ["jia", "ding"], si: ["ren", "wu"], wu_dz: ["ren", "gui"], wei: ["ding", "jia"], shen: ["ding", "jia"], you: ["ding", "jia"], xu: ["jia", "ren"], hai: ["ding", "bing"], zi: ["ding", "jia"], chou: ["bing", "ding"] },
    xin: { yin: ["ji", "ren"], mao: ["ren", "jia"], chen: ["ren", "jia"], si: ["ren", "gui"], wu_dz: ["ren", "ji"], wei: ["ren", "geng"], shen: ["ren", "jia"], you: ["ren", "jia"], xu: ["ren", "jia"], hai: ["ren", "bing"], zi: ["ren", "bing"], chou: ["bing", "ren"] },
    ren: { yin: ["geng", "bing"], mao: ["wu", "xin"], chen: ["jia", "geng"], si: ["ren", "xin"], wu_dz: ["gui", "geng"], wei: ["xin", "jia"], shen: ["wu", "ding"], you: ["jia", null], xu: ["jia", "bing"], hai: ["wu", "bing"], zi: ["wu", "bing"], chou: ["bing", "jia"] },
    gui: { yin: ["xin", "bing"], mao: ["geng", "xin"], chen: ["bing", "xin"], si: ["xin", "geng"], wu_dz: ["geng", "xin"], wei: ["gui", "bing"], shen: ["bing", "gui"], you: ["jia", "xin"], xu: ["xin", "jia"], hai: ["geng", "xin"], zi: ["bing", "xin"], chou: ["bing", null] },
  };
  const pair = table[dayMaster][monthBranch];
  return pair ? { primary: pair[0], secondary: pair[1] } : null;
}

export function tiaohouElement(dayMaster: TianGan, monthBranch: DiZhi): WuXing | null {
  const pair = tiaohouPair(dayMaster, monthBranch);
  return pair ? ganWuXing(pair.primary) : null;
}
