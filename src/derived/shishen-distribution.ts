import type { BaZi } from "../core/bazi.ts";
import { hiddenStemWeights } from "../core/bazi-tables.ts";
import type { DiZhi } from "../models/dizhi.ts";
import type { TianGan } from "../models/tiangan.ts";
import { chineseOf as ganChinese } from "../models/tiangan.ts";
import { type ShiShen, shiShenOf } from "../models/shishen.ts";

export interface Evidence {
  pillarLabel: string;
  tianGan: TianGan | null;
  diZhi: DiZhi | null;
  role: ShiShen;
}

export interface Distribution {
  scores: Partial<Record<ShiShen, number>>;
  totalScore: number;
  stemCounts: Partial<Record<ShiShen, number>>;
  branchRootScores: Partial<Record<ShiShen, number>>;
  positions: Partial<Record<ShiShen, string[]>>;
  evidence: Partial<Record<ShiShen, Evidence[]>>;
  dayMasterSelfContribution: number;
  dayMasterSelfEvidence: Evidence;
}

function sameEvidence(lhs: Evidence, rhs: Evidence): boolean {
  return lhs.pillarLabel === rhs.pillarLabel
    && lhs.tianGan === rhs.tianGan
    && lhs.diZhi === rhs.diZhi
    && lhs.role === rhs.role;
}

function add(
  god: ShiShen,
  score: number,
  position: string,
  item: Evidence,
  scores: Partial<Record<ShiShen, number>>,
  positions: Partial<Record<ShiShen, string[]>>,
  evidences: Partial<Record<ShiShen, Evidence[]>>,
): void {
  scores[god] = (scores[god] ?? 0) + score;
  if (positions[god]?.includes(position) !== true) {
    positions[god] = [...(positions[god] ?? []), position];
  }
  if (evidences[god]?.some((value) => sameEvidence(value, item)) !== true) {
    evidences[god] = [...(evidences[god] ?? []), item];
  }
}

export function distribution(bazi: BaZi): Distribution {
  const pillars: [string, BaZi["yearPillar"] | BaZi["monthPillar"] | BaZi["dayPillar"] | BaZi["hourPillar"]][] = [
    ["年", bazi.yearPillar],
    ["月", bazi.monthPillar],
    ["日", bazi.dayPillar],
    ["时", bazi.hourPillar],
  ];
  const dayMaster = bazi.dayPillar.tianGan;
  const scores: Partial<Record<ShiShen, number>> = {};
  const stemCounts: Partial<Record<ShiShen, number>> = {};
  const branchRootScores: Partial<Record<ShiShen, number>> = {};
  const positions: Partial<Record<ShiShen, string[]>> = {};
  const evidenceMap: Partial<Record<ShiShen, Evidence[]>> = {};
  const dayMasterSelfEvidence: Evidence = {
    pillarLabel: "日主",
    tianGan: bazi.dayPillar.tianGan,
    diZhi: null,
    role: shiShenOf(dayMaster, bazi.dayPillar.tianGan),
  };

  for (const [label, pillar] of pillars) {
    if (label !== "日") {
      const stemGod = shiShenOf(dayMaster, pillar.tianGan);
      const item: Evidence = {
        pillarLabel: `${label}干`,
        tianGan: pillar.tianGan,
        diZhi: null,
        role: stemGod,
      };
      add(stemGod, 1.3, `${label}干`, item, scores, positions, evidenceMap);
      stemCounts[stemGod] = (stemCounts[stemGod] ?? 0) + 1;
    }

    const hidden = hiddenStemWeights(pillar.diZhi);
    for (let index = 0; index < hidden.length; index++) {
      const item = hidden[index]!;
      const god = shiShenOf(dayMaster, item.stem);
      let factor: number;
      switch (index) {
        case 0: factor = 0.8; break;
        case 1: factor = 0.45; break;
        default: factor = 0.25; break;
      }
      const score = factor * item.weight / 5.0;
      const hiddenEvidence: Evidence = {
        pillarLabel: `${label}支`,
        tianGan: item.stem,
        diZhi: pillar.diZhi,
        role: god,
      };
      add(god, score, `${label}支${ganChinese(item.stem)}`, hiddenEvidence, scores, positions, evidenceMap);
      branchRootScores[god] = (branchRootScores[god] ?? 0) + score;
    }
  }

  return {
    scores,
    totalScore: Math.max(Object.values(scores).reduce((sum, value) => sum + (value ?? 0), 0), 0.1),
    stemCounts,
    branchRootScores,
    positions,
    evidence: evidenceMap,
    dayMasterSelfContribution: 1.0,
    dayMasterSelfEvidence,
  };
}
