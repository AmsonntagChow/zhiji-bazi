/**
 * 真太阳时校正。
 *
 * 钟表上的时间是法定时间，一个时区里所有人共用同一条标准子午线的时刻。
 * 太阳的位置跟行政区划无关，所以要还原「太阳真正走到头顶那一刻」，得做两步修正：
 *
 *   真太阳时 = 法定时间 + 经度校正 + 时差方程
 *
 * 经度校正解决的是「你离时区中央经线有多远」，时差方程解决的是地球公转轨道为椭圆、
 * 自转轴又有倾角，导致真太阳日长度全年不均的问题。只做第一步是常见错误。
 *
 * 时柱以两小时为一界，时差方程本身就有正负 16 分钟，单独一项就足以跨过时柱边界。
 */

/**
 * 时差方程（Equation of Time，单位分钟）。
 *
 * 地球椭圆轨道加黄赤交角引起的真太阳时与地方平时之差，全年在 -14 到 +16 分钟之间波动。
 * 采用 Spencer 1971 简化式，精度约正负 15 秒，对排盘足够。
 */
export function equationOfTime(date: Date): number {
  const dayOfYear = computeDayOfYear(date);
  const B = (2.0 * Math.PI * (dayOfYear - 1 - 81)) / 365.0;
  return 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
}

/** UTC 日序（1 到 366）。 */
function computeDayOfYear(date: Date): number {
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 1);
  const diffMs = date.getTime() - yearStart;
  return Math.floor(diffMs / (24 * 60 * 60 * 1000)) + 1;
}

/**
 * 真太阳时减法定标准时，单位分钟。正值表示真太阳时更晚，负值表示更早。
 *
 * `tzOffsetMinutesStandard` 是该地的标准时区相对 UTC 的偏移（分钟，东正西负），
 * **必须先剥离夏令时**。夏令时只是把钟拨快了，并不改变太阳的位置，
 * 用带夏令时的偏移会让标准子午线整体算错一个时区。
 */
export function trueSolarTimeOffset(args: {
  longitude: number;
  tzOffsetMinutesStandard: number;
  date: Date;
}): number {
  const standardMeridian = (args.tzOffsetMinutesStandard / 60.0) * 15.0;
  const longitudeCorrection = (args.longitude - standardMeridian) * 4.0;
  return longitudeCorrection + equationOfTime(args.date);
}

/** 把当地法定时间校正为真太阳时，返回新的 Date。 */
export function correctToTrueSolarTime(args: {
  date: Date;
  longitude: number;
  tzOffsetMinutesStandard: number;
}): Date {
  const offsetMinutes = trueSolarTimeOffset({
    longitude: args.longitude,
    tzOffsetMinutesStandard: args.tzOffsetMinutesStandard,
    date: args.date,
  });
  return new Date(args.date.getTime() + offsetMinutes * 60 * 1000);
}
