import { describe, expect, it } from "bun:test";
import {
  fourPillars,
  ganZhiYear,
  effectiveDateForZishiBoundary,
  dateFromLocalTZ,
  equationOfTime,
  trueSolarTimeOffset,
  computeChart,
  displayString,
} from "../src/index.ts";

const CST = "Asia/Shanghai";

describe("干支纪年", () => {
  it("1984 年是甲子年（六十甲子的起点）", () => {
    const d = dateFromLocalTZ({ year: 1984, month: 6, day: 1, hour: 12, minute: 0 }, CST);
    expect(ganZhiYear(d, CST)).toBe(1984);
    expect(fourPillars(d, CST).year.tianGan).toBe("jia");
    expect(fourPillars(d, CST).year.diZhi).toBe("zi");
  });

  it("2024 年是甲辰年", () => {
    const d = dateFromLocalTZ({ year: 2024, month: 6, day: 1, hour: 12, minute: 0 }, CST);
    expect(fourPillars(d, CST).year.tianGan).toBe("jia");
    expect(fourPillars(d, CST).year.diZhi).toBe("chen");
  });
});

describe("年柱以立春换年，不是以元旦", () => {
  it("1989 立春前仍是戊辰年，立春后才是己巳年", () => {
    const before = dateFromLocalTZ({ year: 1989, month: 2, day: 1, hour: 12, minute: 0 }, CST);
    const after = dateFromLocalTZ({ year: 1989, month: 2, day: 10, hour: 12, minute: 0 }, CST);
    expect(ganZhiYear(before, CST)).toBe(1988);
    expect(ganZhiYear(after, CST)).toBe(1989);
  });

  it("元旦当天还算上一个干支年", () => {
    const d = dateFromLocalTZ({ year: 2024, month: 1, day: 1, hour: 12, minute: 0 }, CST);
    expect(ganZhiYear(d, CST)).toBe(2023);
  });
});

describe("晚子时换日规则", () => {
  const late = dateFromLocalTZ({ year: 2000, month: 3, day: 15, hour: 23, minute: 30 }, CST);

  it("sameDay 不跨日，nextDay 跨到次日，两者日柱差一位", () => {
    const same = fourPillars(late, CST, "sameDay");
    const next = fourPillars(late, CST, "nextDay");
    expect(same.day.tianGan).not.toBe(next.day.tianGan);
    expect(same.day.diZhi).not.toBe(next.day.diZhi);
  });

  it("两种规则的时柱都落在子时", () => {
    expect(fourPillars(late, CST, "sameDay").hour.diZhi).toBe("zi");
    expect(fourPillars(late, CST, "nextDay").hour.diZhi).toBe("zi");
  });

  it("23 点之前不受换日规则影响", () => {
    const noon = dateFromLocalTZ({ year: 2000, month: 3, day: 15, hour: 12, minute: 0 }, CST);
    expect(effectiveDateForZishiBoundary(noon, CST, "nextDay").getTime()).toBe(noon.getTime());
  });
});

describe("时差方程", () => {
  it("2 月 11 日前后取全年最小值，约 -14 分钟", () => {
    const d = new Date(Date.UTC(2024, 1, 11, 4, 0, 0));
    expect(equationOfTime(d)).toBeLessThan(-13);
    expect(equationOfTime(d)).toBeGreaterThan(-16);
  });

  it("11 月初取全年最大值，约 +16 分钟", () => {
    const d = new Date(Date.UTC(2024, 10, 3, 4, 0, 0));
    expect(equationOfTime(d)).toBeGreaterThan(15);
    expect(equationOfTime(d)).toBeLessThan(18);
  });

  it("全年波动落在 -14 到 +16 分钟之间", () => {
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 365; i++) {
      const v = equationOfTime(new Date(Date.UTC(2024, 0, 1 + i)));
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    expect(min).toBeGreaterThan(-15);
    expect(max).toBeLessThan(17);
  });
});

describe("真太阳时", () => {
  it("东经 120 度是 UTC+8 的中央经线，经度校正为零", () => {
    const d = new Date(Date.UTC(2024, 5, 21, 4, 0, 0));
    const offset = trueSolarTimeOffset({ longitude: 120, tzOffsetMinutesStandard: 480, date: d });
    expect(Math.abs(offset - equationOfTime(d))).toBeLessThan(0.001);
  });

  it("乌鲁木齐用北京时间，真太阳时早两小时以上", () => {
    const d = new Date(Date.UTC(2024, 5, 21, 4, 0, 0));
    const offset = trueSolarTimeOffset({ longitude: 87.6, tzOffsetMinutesStandard: 480, date: d });
    expect(offset).toBeLessThan(-120);
  });

  it("每差一度经度是四分钟", () => {
    const d = new Date(Date.UTC(2024, 5, 21, 4, 0, 0));
    const a = trueSolarTimeOffset({ longitude: 120, tzOffsetMinutesStandard: 480, date: d });
    const b = trueSolarTimeOffset({ longitude: 121, tzOffsetMinutesStandard: 480, date: d });
    expect(b - a).toBeCloseTo(4, 6);
  });
});

describe("端到端", () => {
  it("合成盘能算出四柱、强弱、格局、用神", () => {
    const d = dateFromLocalTZ({ year: 2000, month: 1, day: 1, hour: 12, minute: 0 }, CST);
    const r = computeChart({ birthDate: d, timeZone: CST, isMale: true });
    expect(displayString(r.bazi).split(" ")).toHaveLength(4);
    expect(r.strength.level).toBeTruthy();
    expect(r.pattern.pattern).toBeTruthy();
    expect(r.yongShen.yongShen).toBeTruthy();
  });

  it("同一输入重复计算结果一致", () => {
    const d = dateFromLocalTZ({ year: 1990, month: 7, day: 15, hour: 8, minute: 30 }, CST);
    const a = computeChart({ birthDate: d, timeZone: CST, isMale: false });
    const b = computeChart({ birthDate: d, timeZone: CST, isMale: false });
    expect(displayString(a.bazi)).toBe(displayString(b.bazi));
    expect(a.strength.level).toBe(b.strength.level);
    expect(a.pattern.pattern).toBe(b.pattern.pattern);
  });
});
