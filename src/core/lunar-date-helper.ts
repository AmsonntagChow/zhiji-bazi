/**
 * LunarDateHelper — port of TimingAware/Models/LunarDateHelper.swift.
 *
 * Foundation `.chinese` calendar 的 JS 等价物：lunar-javascript 包。
 * 验证：5/5 fixture (user_1999 / Rotus / 闰4月 / 常规4月 / Lincoln 1809) 跟 Swift 一致。
 *
 * Lunar 月份 representation：
 * - 我们 dump 用 {month: 1-12 positive, isLeap: boolean}
 * - lunar-javascript 用 negative month 表闰月 (-4 = 闰四月)
 * 这层适配在 lunarComponents 里做。
 */
import { Solar } from "lunar-javascript";
import { type DiZhi, diZhiIndex } from "../models/dizhi.ts";
import { localComponents } from "./time-utils.ts";

const SUPPORTED_YEAR_MIN = 1900;
const SUPPORTED_YEAR_MAX = 2100;

const MONTH_NAMES = [
  "正", "二", "三", "四", "五", "六",
  "七", "八", "九", "十", "冬", "腊",
];

const JIE_MONTH_NAMES = [
  "正月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "十一月", "十二月",
];

export interface LunarComponents {
  year: number;
  month: number;       // 1-12 positive
  isLeap: boolean;
  day: number;
  hour: number;
  minute: number;
}

export function isLunarYearSupported(year: number): boolean {
  return year >= SUPPORTED_YEAR_MIN && year <= SUPPORTED_YEAR_MAX;
}

/**
 * Date + IANA timezone → 农历组件.
 * lunar-javascript 不接受 timezone，所以先在 tz 里提取墙钟时间再喂进去.
 */
export function lunarComponents(date: Date, tz: string): LunarComponents {
  const c = localComponents(date, tz);
  // lunar-javascript 不限定年份范围（Lincoln 1809 也能跑），不做 supportedYearRange 守门.
  const solar = Solar.fromYmdHms(c.year, c.month, c.day, c.hour, c.minute, c.second);
  const lunar = solar.getLunar();
  const rawMonth = lunar.getMonth() as number;
  return {
    year: lunar.getYear() as number,
    month: Math.abs(rawMonth),
    isLeap: rawMonth < 0,
    day: lunar.getDay() as number,
    hour: c.hour,
    minute: c.minute,
  };
}

/** 农历月份名 e.g. "三", "腊", "闰四"（Swift 里加 "月" 是 displayMonthName 干的）. */
export function monthName(month: number, isLeap: boolean): string {
  const idx = Math.min(Math.max(month, 1), MONTH_NAMES.length) - 1;
  return (isLeap ? "闰" : "") + (MONTH_NAMES[idx] as string);
}

/** 节气月名（带"月"后缀）。寅=正月、卯=二月…子=十一月、丑=十二月. */
export function jieMonthName(branch: DiZhi): string {
  // Swift formula: monthNames[(branch.rawValue + 10) % 12]
  // branch index: 0=zi/子, 1=chou/丑, 2=yin/寅, ...
  // 寅(idx 2) → 正月 (array[0]); 子(idx 0) → 十一月 (array[10])
  const idx = (diZhiIndex(branch) + 10) % 12;
  return JIE_MONTH_NAMES[idx] as string;
}

/**
 * displayMonthName — port of Swift `LunarDateHelper.displayMonthName(for:)`.
 *
 * Birth-date 模式：返回 `monthName(lunar.month, lunar.isLeap) + "月"`，例如 "三月" / "闰四月" / "腊月".
 * Pillar-only 模式 (无 birthDate)：返回 `jieMonthName(monthBranch)`，例如 "正月" / "十二月".
 */
export function displayMonthName(args: {
  birthDate: Date | null;
  timeZone: string;
  monthBranch: DiZhi;
}): string {
  if (args.birthDate) {
    const lunar = lunarComponents(args.birthDate, args.timeZone);
    return monthName(lunar.month, lunar.isLeap) + "月";
  }
  return jieMonthName(args.monthBranch);
}
