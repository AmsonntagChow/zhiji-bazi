/**
 * 真实出生时刻和钟面时刻要分开：节气、真太阳时、夏令时、晚子时、海外时区。
 * 生辰全是合成的。预期四柱用 tyme4ts 独立算过。
 */
import { describe, expect, it } from "bun:test";
import { computeFromArgs } from "../mcp/shared.ts";
import { displayString, solarTermDate } from "../src/index.ts";

const chart = (local: string, more: Record<string, unknown> = {}) => {
  const [year, month, day, hour, minute] = local.split(/[- :]/).map(Number);
  return displayString(computeFromArgs({ inputMode: "solar", year, month, day, hour, minute, isMale: true, ...more }).bazi);
};

describe("节气按真实时刻比", () => {
  it("乌鲁木齐，清明后 1 小时：真太阳时只动日柱时柱，月柱仍是壬辰", () => {
    expect(chart("2001-04-05 02:24", { longitude: 87.6 })).toBe("辛巳 壬辰 戊戌 壬子");
  });
  it("夏令时年份，节气不跟着拨快", () => {
    // 1988 小暑 = 北京标准时 7 月 7 日 05:33 = 夏令时钟面 06:33
    expect(solarTermDate(1988, 6)!.toISOString()).toBe("1988-07-06T21:33:00.000Z");
    expect(chart("1988-07-07 06:03").split(" ")[1]).toBe("戊午");
    expect(chart("1988-07-07 07:03").split(" ")[1]).toBe("己未");
  });
  it("立春前一晚 23:30，子初换日只换日柱和时柱", () => {
    expect(chart("2024-02-03 23:30", { zishiRule: "sameDay" })).toBe("癸卯 乙丑 丁酉 庚子");
    expect(chart("2024-02-03 23:30", { zishiRule: "nextDay" })).toBe("癸卯 乙丑 戊戌 壬子");
    expect(chart("2024-02-03 23:30", { zishiRule: "legacyCompat" })).toBe("癸卯 乙丑 丁酉 壬子");
  });
});

describe("真太阳时和夏令时", () => {
  it("夏令时期间出生，真太阳时不多算一小时", () => {
    expect(chart("1988-07-01 13:30", { longitude: 121.47 })).toBe("戊辰 戊午 丁巳 丙午");
  });
  it("西部、夏令时起拨当天：校正后落在起拨之前，也不差一小时", () => {
    // 1988-04-17 02:00 起拨。喀什钟面 04:30 = 世界时 4 月 16 日 19:30，真太阳时约 00:34
    expect(chart("1988-04-17 04:30", { longitude: 75.99 }).split(" ")[3]!.endsWith("子")).toBe(true);
  });
  it("起拨那天钟面少一个小时，真太阳时落在里面，时辰不变", () => {
    // 1953-04-26 02:00 起拨。纽约钟面 03:03 = 世界时 07:03，真太阳时约 02:09
    expect(chart("1953-04-26 03:03", { timeZone: "America/New_York", longitude: -74 })).toBe("癸巳 丙辰 丁未 辛丑");
    // 2000-03-26 01:00 起拨。伦敦钟面 02:30 = 世界时 01:30，真太阳时约 01:24
    expect(chart("2000-03-26 02:30", { timeZone: "Europe/London", longitude: -0.13 })).toBe("庚辰 己卯 癸未 癸丑");
  });
  it("海外：伦敦、纽约的正午都是午时", () => {
    expect(chart("2000-05-20 12:00", { timeZone: "Europe/London", longitude: -0.1257 })).toBe("庚辰 辛巳 戊寅 戊午");
    expect(chart("2000-05-20 12:00", { timeZone: "America/New_York", longitude: -74.006 })).toBe("庚辰 辛巳 戊寅 戊午");
  });
});

describe("日柱", () => {
  it("夏令时从零点起拨的那天没有零点，日柱不少算一天", () => {
    expect(chart("1949-05-01 12:30").split(" ")[2]).toBe("辛卯");
    expect(chart("1996-10-06 12:30", { timeZone: "America/Sao_Paulo" }).split(" ")[2]).toBe("丙子");
  });
});

describe("输入检查", () => {
  it("不存在的日期和超范围的经度直接报错", () => {
    expect(() => chart("2001-02-30 12:00")).toThrow("没有这一天");
    expect(() => chart("2001-02-03 12:00", { longitude: 999 })).toThrow("经度");
  });
});
