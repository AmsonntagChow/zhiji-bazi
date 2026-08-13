import type { TianGan } from "../models/tiangan.ts";
import { wuxingOf as ganWuXing } from "../models/tiangan.ts";
import { WUXING_CODES, chineseOf as wxChinese, generator, controller, generates, overcomes } from "../models/wuxing.ts";
import type { WuXing } from "../models/wuxing.ts";

export type YongShenBranch =
  | { type: "bijiHeavy" }
  | { type: "wealthBurdensWeakSelf" }
  | { type: "officerHeavy" }
  | { type: "foodExcessStrong" }
  | { type: "printControlFood" }
  | { type: "bijieSupport" }
  | { type: "congWeak" }
  | { type: "congStrong" }
  | { type: "shangGuanPeiYin" }
  | { type: "shiShenZhiSha" }
  | { type: "shaYinXiangSheng" }
  | { type: "guanYinXiangSheng" }
  | { type: "caiGuanXiangSheng" }
  | { type: "caiZiRuoSha" }
  | { type: "muWuTongXin" }
  | { type: "quGuanLiuSha" }
  | { type: "shangGuanShangJin" }
  | { type: "pattern"; payload: string }
  | { type: "tongguan" }
  | { type: "tiaohou" }
  | { type: "unknown" };

export function explainXiJiChou(args: {
  yong: WuXing;
  xi: WuXing;
  ji: WuXing;
  chou: WuXing;
  dayMaster: TianGan;
  branch: YongShenBranch;
  oversaturated?: WuXing | null;
}): string {
  const { yong, xi, ji, chou, dayMaster, branch, oversaturated = null } = args;
  const dayWX = ganWuXing(dayMaster);
  const printWX = generator(dayWX);
  const wealthWX = overcomes(dayWX);
  const officerWX = controller(dayWX);
  const foodWX = generates(dayWX);

  function role(wx: WuXing): string {
    switch (wx) {
      case dayWX: return "比劫";
      case printWX: return "印星";
      case foodWX: return "食伤";
      case wealthWX: return "财星";
      case officerWX: return "官杀";
      default: return wxChinese(wx);
    }
  }

  let xiReason: string;
  if (xi === yong) {
    xiReason = `喜${wxChinese(xi)}同用神`;
  } else if (yong === foodWX && xi === generates(foodWX)) {
    xiReason = `喜${wxChinese(xi)}(${role(xi)})：食伤生财顺流`;
  } else if (oversaturated !== null && xi === generates(yong) && generator(yong) === oversaturated) {
    xiReason = `喜${wxChinese(xi)}(${role(xi)})：原局${role(oversaturated)}过饱和，改走用神生的${role(xi)}下游`;
  } else if (xi === generator(yong)) {
    xiReason = `喜${wxChinese(xi)}(${role(xi)})：生用神`;
  } else if (xi === generates(yong)) {
    xiReason = `喜${wxChinese(xi)}(${role(xi)})：用神生，顺流`;
  } else {
    xiReason = `喜${wxChinese(xi)}(${role(xi)})`;
  }

  let jiReason: string;
  switch (branch.type) {
    case "bijiHeavy":
      jiReason = ji === dayWX ? `忌${wxChinese(ji)}(比劫)：病根，继续来更旺` : fallbackJiReason();
      break;
    case "wealthBurdensWeakSelf":
      jiReason = ji === wealthWX ? `忌${wxChinese(ji)}(财)：病根，克身耗身` : fallbackJiReason();
      break;
    case "officerHeavy":
      jiReason = ji === officerWX ? `忌${wxChinese(ji)}(官杀)：病根，克身` : fallbackJiReason();
      break;
    case "foodExcessStrong":
      jiReason = ji === foodWX ? `忌${wxChinese(ji)}(食伤)：病根，泄身太过` : fallbackJiReason();
      break;
    case "congWeak":
      jiReason = (ji === dayWX || ji === printWX) ? `忌${wxChinese(ji)}(${role(ji)})：逆从弱之势` : fallbackJiReason();
      break;
    case "congStrong":
      jiReason = (ji === officerWX || ji === wealthWX || ji === foodWX) ? `忌${wxChinese(ji)}(${role(ji)})：逆从强之势` : fallbackJiReason();
      break;
    default:
      jiReason = fallbackJiReason();
      break;
  }

  function fallbackJiReason(): string {
    if (ji === printWX) return `忌${wxChinese(ji)}(印)：克食伤/反生日主`;
    if (ji === dayWX) return `忌${wxChinese(ji)}(比劫)：助日主更旺`;
    if (ji === officerWX) return `忌${wxChinese(ji)}(官杀)：克身`;
    if (ji === wealthWX) return `忌${wxChinese(ji)}(财)：耗身`;
    if (ji === foodWX) return `忌${wxChinese(ji)}(食伤)：泄身`;
    return `忌${wxChinese(ji)}`;
  }

  let chouReason: string;
  if (chou === generator(ji)) {
    chouReason = `仇${wxChinese(chou)}(${role(chou)})：生忌神`;
  } else if (chou === ji) {
    chouReason = `仇${wxChinese(chou)}：与忌神同方向`;
  } else if (oversaturated !== null && chou === oversaturated) {
    chouReason = `仇${wxChinese(chou)}(${role(chou)})：原局已过饱和，再来加重失衡`;
  } else {
    chouReason = `仇${wxChinese(chou)}(${role(chou)})`;
  }

  return [xiReason, jiReason, chouReason].join("；");
}

export function deriveXiJiChou(args: {
  yong: WuXing;
  dayMaster: TianGan;
  branch: YongShenBranch;
  oversaturated?: WuXing | null;
  dayMasterIsStrong?: boolean | null;
}): { xi: WuXing; ji: WuXing; chou: WuXing } {
  const {
    yong,
    dayMaster,
    branch,
    oversaturated = null,
    dayMasterIsStrong = null,
  } = args;
  const dayWX = ganWuXing(dayMaster);
  const printWX = generator(dayWX);
  const wealthWX = overcomes(dayWX);
  const officerWX = controller(dayWX);
  const foodWX = generates(dayWX);

  const isYongSupporting = yong === dayWX || yong === printWX;

  function originalJiCandidates(): WuXing[] {
    return isYongSupporting ? [officerWX, wealthWX, foodWX] : [printWX, dayWX];
  }

  let jiCandidates: WuXing[];
  let preferredChouCandidates: WuXing[];
  switch (branch.type) {
    case "wealthBurdensWeakSelf":
      jiCandidates = [wealthWX, officerWX, foodWX];
      preferredChouCandidates = [foodWX, generator(wealthWX), officerWX];
      break;
    case "officerHeavy":
      jiCandidates = [wealthWX, foodWX, officerWX];
      preferredChouCandidates = [foodWX, generates(wealthWX), dayWX];
      break;
    case "foodExcessStrong":
      jiCandidates = [foodWX, wealthWX, officerWX];
      preferredChouCandidates = [wealthWX, generator(foodWX), officerWX];
      break;
    case "bijiHeavy":
      jiCandidates = [dayWX, printWX, foodWX];
      preferredChouCandidates = [printWX, officerWX];
      break;
    case "printControlFood":
    case "bijieSupport":
      jiCandidates = originalJiCandidates();
      preferredChouCandidates = [controller(yong)];
      break;
    case "congWeak":
      jiCandidates = [dayWX, printWX, officerWX, wealthWX, foodWX];
      preferredChouCandidates = [];
      break;
    case "congStrong":
      jiCandidates = [officerWX, wealthWX, foodWX, printWX, dayWX];
      preferredChouCandidates = [];
      break;
    case "shangGuanPeiYin":
      jiCandidates = [foodWX, wealthWX, officerWX];
      preferredChouCandidates = [wealthWX, dayWX, officerWX];
      break;
    case "shiShenZhiSha":
      jiCandidates = [officerWX, printWX, wealthWX];
      preferredChouCandidates = [printWX, wealthWX, dayWX];
      break;
    case "shaYinXiangSheng":
      jiCandidates = [wealthWX, foodWX, officerWX];
      preferredChouCandidates = [foodWX, dayWX, officerWX];
      break;
    case "guanYinXiangSheng":
      jiCandidates = [foodWX, wealthWX, officerWX];
      preferredChouCandidates = [wealthWX, dayWX, officerWX];
      break;
    case "caiGuanXiangSheng":
      jiCandidates = [foodWX, dayWX, printWX];
      preferredChouCandidates = [dayWX, printWX, wealthWX];
      break;
    case "caiZiRuoSha":
      jiCandidates = [dayWX, printWX, foodWX];
      preferredChouCandidates = [printWX, foodWX, officerWX];
      break;
    case "muWuTongXin":
      if (yong === foodWX) {
        jiCandidates = [printWX, officerWX, wealthWX];
        preferredChouCandidates = [officerWX, wealthWX, dayWX];
      } else {
        jiCandidates = [officerWX, wealthWX, foodWX];
        preferredChouCandidates = [wealthWX, foodWX, printWX];
      }
      break;
    case "quGuanLiuSha":
      jiCandidates = [printWX, wealthWX, officerWX];
      preferredChouCandidates = [wealthWX, officerWX, dayWX];
      break;
    case "shangGuanShangJin":
      if (yong === printWX) {
        jiCandidates = [foodWX, wealthWX, officerWX];
        preferredChouCandidates = [wealthWX, dayWX, officerWX];
      } else {
        jiCandidates = [officerWX, printWX, dayWX];
        preferredChouCandidates = [printWX, dayWX, wealthWX];
      }
      break;
    case "pattern":
    case "tongguan":
    case "tiaohou":
    case "unknown": {
      const yongOvercomer = controller(yong);
      if (yongOvercomer === dayWX) {
        jiCandidates = [printWX, foodWX, officerWX].filter((wx) => wx !== yong && wx !== dayWX);
        preferredChouCandidates = [dayWX];
      } else {
        jiCandidates = [yongOvercomer, ...originalJiCandidates()];
        preferredChouCandidates = [generator(yongOvercomer)];
      }
      break;
    }
  }

  function firstDistinct(candidates: readonly WuXing[], excluded: Set<WuXing>): WuXing {
    const hit = candidates.find((value) => !excluded.has(value));
    if (hit) return hit;
    return WUXING_CODES.find((value) => !excluded.has(value)) ?? yong;
  }

  const ji = firstDistinct(jiCandidates, new Set([yong]));

  const xiGenerates = generator(yong);
  const xiFlow = generates(yong);
  const preferXiFlow = yong === foodWX || (oversaturated !== null && xiGenerates === oversaturated);
  const branchIsFoodExcess = branch.type === "foodExcessStrong";
  let xiCandidates: WuXing[];
  if (branchIsFoodExcess && yong === printWX) {
    xiCandidates = [dayWX, printWX, wealthWX, foodWX, officerWX];
  } else if (preferXiFlow) {
    xiCandidates = [xiFlow, xiGenerates, wealthWX, officerWX, foodWX, printWX, dayWX];
  } else if (isYongSupporting && dayMasterIsStrong === false) {
    xiCandidates = [dayWX, xiGenerates, printWX, foodWX, wealthWX, officerWX];
  } else {
    xiCandidates = [xiGenerates, xiFlow, printWX, dayWX, foodWX, wealthWX, officerWX];
  }
  const xi = firstDistinct(xiCandidates, new Set([yong, ji]));

  const chouIdeal = generator(ji);
  const roleOrderedFallback: WuXing[] = [foodWX, dayWX, officerWX, wealthWX, printWX];
  const chou = firstDistinct(
    [...preferredChouCandidates, chouIdeal, ...roleOrderedFallback],
    new Set([yong, xi, ji]),
  );

  return { xi, ji, chou };
}

export function shiShenRoleLabel(yong: WuXing, dayMaster: WuXing): string {
  const dayWX = dayMaster;
  if (yong === dayWX) return "比劫";
  if (generator(dayWX) === yong) return "印";
  if (generates(dayWX) === yong) return "食伤";
  if (overcomes(dayWX) === yong) return "财";
  if (controller(dayWX) === yong) return "官杀";
  return "用神";
}
