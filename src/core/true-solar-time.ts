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
import { dateFromLocalTZ, localComponents } from "./time-utils.ts";

/**
 * 时差方程（Equation of Time，单位分钟）。
 *
 * 地球椭圆轨道加黄赤交角引起的真太阳时与地方平时之差，全年在 -14 到 +16 分钟之间波动。
 * 采用三角函数近似式。跟天文历表比，1930 到 2030 年最大差约 1 分钟，
 * 所以离时辰交界不到 1 分钟的出生时间，两边都有可能。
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

/**
 * 把当地法定时间校正为真太阳时，返回新的 Date。
 *
 * 传 `timeZone`：返回的 Date 按这个时区读，钟面就是真太阳时。夏令时在内部处理，推荐用这个。
 *
 * 传 `tzOffsetMinutesStandard`：返回的 Date 要按这个固定偏移读。出生在夏令时期间，又拿去按
 * IANA 时区读（computeChart 就是这样读的），钟面会多出一小时。
 */
export function correctToTrueSolarTime(
  args: { date: Date; longitude: number } & ({ timeZone: string } | { tzOffsetMinutesStandard: number }),
): Date {
  if ("timeZone" in args) {
    // 真太阳时 = 世界时 + 经度 × 4 分钟 + 时差方程，跟当地用什么钟没有关系
    const t = new Date(args.date.getTime() + (args.longitude * 4 + equationOfTime(args.date)) * 60_000);
    const day = t.getUTCDate(), hour = t.getUTCHours();
    const at = (h: number) => dateFromLocalTZ(
      { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day, hour: h, minute: t.getUTCMinutes(), second: t.getUTCSeconds() },
      args.timeZone,
    );
    // 夏令时起拨那天，钟面少一个小时，真太阳时可能正好落在里面，换算会往前或往后跳一小时。
    // 前后各试一次，取同一天、同一个时辰的那个。从零点起拨的那天（中国 1940 年代、巴西），
    // 零点到一点在钟面上没有替身，这一种还排不对。
    const branch = (h: number) => Math.floor((h + 1) / 2) % 12;
    const same = (d: Date) => {
      const c = localComponents(d, args.timeZone);
      return c.day === day && branch(c.hour) === branch(hour);
    };
    return [hour, hour - 1, hour + 1].map(at).find(same) ?? at(hour);
  }
  const offsetMinutes = trueSolarTimeOffset({
    longitude: args.longitude,
    tzOffsetMinutesStandard: args.tzOffsetMinutesStandard,
    date: args.date,
  });
  return new Date(args.date.getTime() + offsetMinutes * 60 * 1000);
}
