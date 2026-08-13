/**
 * Minimal type declarations for lunar-javascript@1.7.7.
 * Only covers what lunar-date-helper.ts actually uses.
 */
declare module "lunar-javascript" {
  export interface LunarLike {
    getYear(): number;
    getMonth(): number;   // negative = leap (e.g. -4 means 闰四月)
    getDay(): number;
    getHour(): number;
    getMinute(): number;
    getSolar(): SolarLike;
  }
  export interface SolarLike {
    getLunar(): LunarLike;
    getYear(): number;
    getMonth(): number;
    getDay(): number;
  }
  export const Solar: {
    fromYmdHms(year: number, month: number, day: number, hour: number, minute: number, second: number): SolarLike;
  };
  export const Lunar: {
    /** month 为负数表示闰月,例如 -4 是闰四月 */
    fromYmdHms(year: number, month: number, day: number, hour: number, minute: number, second: number): LunarLike;
  };
}
