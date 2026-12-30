import { describe, expect, it } from "bun:test";
import { computeChart, displayString, elementScores } from "../src/index.ts";
import { hiddenStemWeights } from "../src/core/bazi-tables.ts";
import { analyzeMultiSchool, explainSelection } from "../src/core/yongshen-multi.ts";
import { wuxingOf } from "../src/models/tiangan.ts";
import { controller, generates, generator, overcomes, chineseOf } from "../src/models/wuxing.ts";
import { PatternEngine } from "../src/schools/pattern-engine.ts";

// 全部是合成时刻。事实从盘面直接算，再核对文案有没有说错。
function chart(y: number, m: number, d: number, h: number) {
  const r = computeChart({
    birthDate: new Date(Date.UTC(y, m - 1, d, h - 8)),
    timeZone: "Asia/Shanghai", isMale: true, zishiRule: "sameDay",
  });
  const b = r.bazi;
  const pillars = [b.yearPillar, b.monthPillar, b.dayPillar, b.hourPillar];
  const day = wuxingOf(b.dayPillar.tianGan);
  const stems = [pillars[0]!, pillars[1]!, pillars[3]!].map((p) => wuxingOf(p.tianGan));
  const roots = pillars.flatMap((p) => hiddenStemWeights(p.diZhi))
    .filter((x) => wuxingOf(x.stem) === day).map((x) => x.weight);
  const multi = analyzeMultiSchool({
    dayMaster: b.dayPillar.tianGan, monthBranch: b.monthPillar.diZhi, allPillars: pillars,
    isStrong: r.strength.isStrong, patternName: PatternEngine.patternLabel(r.pattern.pattern),
    patternFormed: r.pattern.isFormed,
  });
  return {
    ...r, name: displayString(b), day, stems, maxRoot: Math.max(0, ...roots), multi,
    scores: elementScores({ allPillars: pillars, monthBranch: b.monthPillar.diZhi }),
  };
}
type Chart = ReturnType<typeof chart>;

function wrongClaims(c: Chart): string[] {
  const { disease, reasoning } = c.yongShen;
  const text = `${disease}；${reasoning}`;
  const errors: string[] = [];
  const gods = {
    财: overcomes(c.day), 正官: controller(c.day), 七杀: controller(c.day),
    食神: generates(c.day), 伤官: generates(c.day), 印: generator(c.day),
  };
  for (const [god, wx] of Object.entries(gods)) {
    const visible = c.stems.includes(wx);
    if (new RegExp(`${god}星?(纯)?透`).test(text) && !visible) errors.push(`${god}未透却说透`);
    if (new RegExp(`${god}星?藏`).test(text) && visible) errors.push(`${god}已透却说藏`);
  }
  if (c.yongShen.method.startsWith("调候优先")) {
    const wx = c.yongShen.yongShen;
    const saysAbsent = disease.includes(`原局无${chineseOf(wx)}`);
    const saysLow = disease.includes(`原局有${chineseOf(wx)}而不足`);
    // 两种说法必须恰好出现一种，且与分数一致。文案换说法时这里会失败，不会静默通过。
    if (saysAbsent === saysLow) errors.push("调候没有说清有无");
    if (saysAbsent !== (c.scores[wx] === 0)) errors.push("调候有无说错");
  }
  const all = [text, c.pattern.description, ...c.multi.candidates.map((x) => x.reason)].join("；");
  if (/日主无根|极弱无根/.test(all) && c.maxRoot > 0) errors.push("有根却说无根");
  if (all.includes("无本气根") && c.maxRoot >= 5) errors.push("有本气根却说没有");
  return errors;
}

describe("取用文案不能和盘面矛盾", () => {
  it("合成样本逐张核对", () => {
    const bad: string[] = [];
    let climate = 0;
    let overridden = 0;
    for (let y = 2000; y <= 2024; y += 6)
      for (let m = 1; m <= 12; m++)
        for (const d of [1, 8, 15, 22])
          for (let h = 0; h < 24; h += 4) {
            const c = chart(y, m, d, h);
            if (c.yongShen.method.startsWith("调候优先")) climate++;
            const { primary, rationale } = c.multi;
            if (primary?.school === "顺势") overridden++;
            else if (primary?.yong !== c.yongShen.yongShen) bad.push(`${c.name} 主推没有沿用主引擎`);
            if (rationale.includes("以顺势派为主推") !== (primary?.school === "顺势")) bad.push(`${c.name} 主推理由与实际不符`);
            const note = explainSelection(c.multi.candidates, c.yongShen);
            for (const x of note.schools) {
              if (x.agrees !== (x.yong === c.yongShen.yongShen)) bad.push(`${c.name} ${x.school}是否一致标错`);
              if (!x.view) bad.push(`${c.name} ${x.school}没有写本派的理由`);
              if ((x.whyNot === null) !== x.agrees) bad.push(`${c.name} ${x.school}没采用的原因跟是否一致对不上`);
              if (x.whyNot === "本盘没有采用这一步") bad.push(`${c.name} ${x.school}没有给出具体原因`);
            }
            for (const e of wrongClaims(c)) bad.push(`${c.name} ${e}`);
          }
    expect(climate).toBeGreaterThan(100);
    expect(overridden).toBeGreaterThan(0);
    expect(bad).toEqual([]);
  }, 30_000);

  it("火只有一成多时说不足，并给出占比", () => {
    const { yongShen } = chart(2000, 1, 1, 18); // 己卯 丙子 戊午 辛酉
    expect(yongShen.disease).toBe("子月寒极，原局有火而不足，难以展动");
    expect(yongShen.reasoning).toContain("火占 16.7%，低于 20% 的调候线");
  });

  it("财星未透时说藏", () => {
    const { yongShen } = chart(2000, 1, 1, 12); // 己卯 丙子 戊午 戊午
    expect(yongShen.disease).toBe("财星藏而未透，身强以食伤为源");
  });

  it("有弱根时，从弱候选写明本派标准", () => {
    const { multi } = chart(2000, 4, 16, 8); // 庚辰 庚辰 甲辰 戊辰
    const cong = multi.candidates.find((c) => c.conditions.includes("congRuo"));
    expect(cong?.reason).toContain("只有弱根，未达本派强根标准");
  });

  it("说明其他流派为什么没采用", () => {
    const c = chart(2000, 1, 1, 12); // 己卯 丙子 戊午 戊午
    const note = explainSelection(c.multi.candidates, c.yongShen);
    expect(note.stage).toBe("格局");
    expect(note.school).toBe("格局");
    expect(note.schools.find((x) => x.school === "调候")).toMatchObject({
      yong: "fire", agrees: false, whyNot: "火占 25.0%，没有低于 20% 的调候线",
    });
    expect(note.confidenceNote).toContain("不能跨派比较");
  });
});
