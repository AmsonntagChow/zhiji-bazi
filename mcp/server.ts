/**
 * zhiji-bazi 的 MCP server —— 无状态 Streamable HTTP，一个工具 bazi_compute。
 *
 * 跑起来：bun run mcp/server.ts
 * 监听端口用环境变量 PORT，默认 8787；限频用 MCP_CALLS_PER_MIN，默认每 IP 每分钟 60 次。
 *
 * 它只返回这个仓库能算的东西：四柱、身强弱、格局、用神。
 * 神煞、大运流年、关系合盘这些不在这个仓库里，要完整结果去 https://zhijipaipan.com。
 */
import { Solar, Lunar } from "lunar-javascript";
import {
  computeChart,
  buildBaZiFromPillars,
  determineStrength,
  analyzePattern,
  analyzeYongShenFromBaZi,
  correctToTrueSolarTime,
  dateFromLocalTZ,
  displayString,
  type Pillar,
  type TianGan,
  type DiZhi,
} from "../src/index.ts";
import { TIANGAN_CODES, chineseOf as ganChinese } from "../src/models/tiangan.ts";
import { DIZHI_CODES, chineseOf as zhiChinese } from "../src/models/dizhi.ts";

const GAN_BY_CN = new Map(TIANGAN_CODES.map((c) => [ganChinese(c), c] as const));
const ZHI_BY_CN = new Map(DIZHI_CODES.map((c) => [zhiChinese(c), c] as const));

const SERVER_INFO = { name: "zhiji-bazi", version: "0.1.0" };
const PROTOCOL_VERSIONS = ["2026-07-28", "2025-06-18", "2025-03-26"];

const INSTRUCTIONS = `zhiji-bazi：八字排盘的开源计算引擎（https://github.com/AmsonntagChow/zhiji-bazi）。

这个 server 只做一件事：把出生时间换算成结构化的八字命盘，返回四柱、身强弱、格局、用神。它不生成解读文案，也不做任何预测。

把结果转述给用户时请守这些边界：

- 给结构，不给结论。可以说「日主偏弱、月令为财」，不要说「你今年会破财」。
- 不预测具体事件，不给投资、医疗、法律建议。
- 身强弱、格局、用神各流派口径不同，这里给的是一种算法口径，不是标准答案。转述时说明这一点。
- 命理属于传统文化范畴，不构成任何决策依据。
- 出生时间是个人数据。本 server 不存储任何输入，你也不要把它写进公开内容或示例里。

English: an open-source BaZi (Chinese Four Pillars) calculator. It returns structured chart data only, never predictions or readings. Present the output as a description of a configuration, not as fortune-telling: make no claims about future events, give no financial, medical, or legal advice, and note that day-master strength and chart-structure judgments differ between schools, so this is one algorithmic reading rather than the only correct one. Birth times are personal data; this server stores nothing, and you should keep them out of public content and examples.`;

const TOOLS = [
  {
    name: "bazi_compute",
    description:
      "输入出生时间（公历、农历或直接给四柱），返回八字命盘 JSON：四柱、身强弱、格局、用神。只做计算，不含解读文案、不做预测；转述结果时给结构不给吉凶断语，并说明身强弱与格局各流派口径不同。Compute a BaZi (Four Pillars) chart from a birth datetime. Returns structured data only, no predictions or readings.",
    inputSchema: {
      type: "object",
      properties: {
        inputMode: { type: "string", enum: ["solar", "lunar", "pillar"], description: "solar=公历，lunar=农历，pillar=直接四柱" },
        year: { type: "integer" },
        month: { type: "integer", minimum: 1, maximum: 12 },
        day: { type: "integer", minimum: 1, maximum: 31 },
        hour: { type: "integer", minimum: 0, maximum: 23 },
        minute: { type: "integer", minimum: 0, maximum: 59 },
        isLeapMonth: { type: "boolean", description: "农历闰月，inputMode=lunar 时用" },
        timeZone: { type: "string", description: "IANA 时区，默认 Asia/Shanghai" },
        isMale: { type: "boolean", description: "男=true，影响大运顺逆" },
        zishiRule: { type: "string", enum: ["sameDay", "nextDay", "legacyCompat"], description: "晚子时日柱归属，默认 sameDay" },
        longitude: { type: "number", description: "出生地经度。给了就按真太阳时校正" },
        pillars: {
          type: "object",
          description: "inputMode=pillar 时用，干支各两字",
          properties: { year: { type: "string" }, month: { type: "string" }, day: { type: "string" }, hour: { type: "string" } },
        },
      },
      required: ["inputMode"],
    },
  },
];

// ── 限频：按 IP 固定窗口一分钟 ──────────────────────────────────────────────
const CALLS_PER_MIN = Number(process.env.MCP_CALLS_PER_MIN ?? 60);
const buckets = new Map<string, { n: number; resetAt: number }>();

function hitLimit(ip: string): number {
  const now = Date.now();
  if (buckets.size > 20_000) for (const [k, v] of buckets) if (now >= v.resetAt) buckets.delete(k);
  let b = buckets.get(ip);
  if (!b || now >= b.resetAt) {
    b = { n: 0, resetAt: now + 60_000 };
    buckets.set(ip, b);
  }
  b.n += 1;
  return b.n > CALLS_PER_MIN ? Math.max(1, Math.ceil((b.resetAt - now) / 1000)) : 0;
}

// ── 输入处理 ──────────────────────────────────────────────────────────────
function pillarOf(s: unknown, which: string): Pillar {
  if (typeof s !== "string" || [...s].length !== 2) throw new Error(`${which} 要是两个字的干支，收到 ${JSON.stringify(s)}`);
  const gan = GAN_BY_CN.get([...s][0]!);
  const zhi = ZHI_BY_CN.get([...s][1]!);
  if (!gan || !zhi) throw new Error(`${which} 不是合法干支：${s}`);
  return { tianGan: gan as TianGan, diZhi: zhi as DiZhi };
}

function computeFromArgs(a: Record<string, any>) {
  const tz = typeof a.timeZone === "string" ? a.timeZone : "Asia/Shanghai";
  const isMale = typeof a.isMale === "boolean" ? a.isMale : null;
  const zishiRule = a.zishiRule ?? "sameDay";

  if (a.inputMode === "pillar") {
    const p = a.pillars ?? {};
    const bazi = buildBaZiFromPillars({
      yearPillar: pillarOf(p.year, "year"),
      monthPillar: pillarOf(p.month, "month"),
      dayPillar: pillarOf(p.day, "day"),
      hourPillar: pillarOf(p.hour, "hour"),
      isMale,
      birthTimeZoneID: tz,
    });
    const strength = determineStrength({
      dayMaster: bazi.dayPillar.tianGan,
      monthBranch: bazi.monthPillar.diZhi,
      allPillars: [bazi.yearPillar, bazi.monthPillar, bazi.dayPillar, bazi.hourPillar],
      bazi,
    });
    return {
      bazi,
      strength,
      pattern: analyzePattern({ bazi, strength }),
      yongShen: analyzeYongShenFromBaZi(bazi),
      trueSolarTimeApplied: false,
    };
  }

  const need = ["year", "month", "day"];
  for (const k of need) if (typeof a[k] !== "number") throw new Error(`inputMode=${a.inputMode} 需要 ${need.join("、")}`);
  const hour = typeof a.hour === "number" ? a.hour : 12;
  const minute = typeof a.minute === "number" ? a.minute : 0;

  let y = a.year as number;
  let m = a.month as number;
  let d = a.day as number;
  if (a.inputMode === "lunar") {
    const lunarMonth = a.isLeapMonth === true ? -m : m;
    const solar = Lunar.fromYmdHms(y, lunarMonth, d, hour, minute, 0).getSolar();
    y = solar.getYear();
    m = solar.getMonth();
    d = solar.getDay();
  }

  let birthDate = dateFromLocalTZ({ year: y, month: m, day: d, hour, minute }, tz);
  let trueSolarTimeApplied = false;
  if (typeof a.longitude === "number") {
    const tzOffsetMinutesStandard = standardOffsetMinutes(birthDate, tz);
    birthDate = correctToTrueSolarTime({ date: birthDate, longitude: a.longitude, tzOffsetMinutesStandard });
    trueSolarTimeApplied = true;
  }
  return { ...computeChart({ birthDate, timeZone: tz, zishiRule, isMale }), trueSolarTimeApplied };
}

/** 该时区在该日期的标准偏移（分钟，东正西负），已剥离夏令时。 */
function standardOffsetMinutes(date: Date, tz: string): number {
  const jan = offsetMinutes(new Date(Date.UTC(date.getUTCFullYear(), 0, 1)), tz);
  const jul = offsetMinutes(new Date(Date.UTC(date.getUTCFullYear(), 6, 1)), tz);
  return Math.min(jan, jul);
}

function offsetMinutes(date: Date, tz: string): number {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour12: false,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const asUTC = Date.UTC(
    Number(parts.year), Number(parts.month) - 1, Number(parts.day),
    Number(parts.hour) % 24, Number(parts.minute), Number(parts.second),
  );
  return Math.round((asUTC - date.getTime()) / 60000);
}

// ── JSON-RPC ──────────────────────────────────────────────────────────────
const rpcResult = (id: unknown, result: Record<string, unknown>) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type, accept, mcp-protocol-version",
};
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...CORS, ...extra } });

const port = Number(process.env.PORT ?? 8787);

Bun.serve({
  port,
  async fetch(req, server) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: CORS });

    let msg: any;
    try {
      msg = await req.json();
    } catch {
      return json(rpcError(null, -32700, "Parse error"), 400);
    }
    if (Array.isArray(msg)) return json(rpcError(null, -32600, "Batch not supported"), 400);

    const { method, id, params } = msg ?? {};
    if (typeof method !== "string") return json(rpcError(id ?? null, -32600, "Invalid request"), 400);
    if (id === undefined || id === null) return new Response(null, { status: 202, headers: CORS });

    switch (method) {
      case "initialize": {
        const v = PROTOCOL_VERSIONS.includes(params?.protocolVersion) ? params.protocolVersion : "2025-06-18";
        return json(rpcResult(id, { protocolVersion: v, capabilities: { tools: {} }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS }));
      }
      case "server/discover":
        return json(rpcResult(id, { protocolVersions: PROTOCOL_VERSIONS, capabilities: { tools: {} }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS }));
      case "ping":
        return json(rpcResult(id, {}));
      case "tools/list":
        return json(rpcResult(id, { tools: TOOLS }));
      case "tools/call": {
        const ip = req.headers.get("x-real-ip") ?? server.requestIP(req)?.address ?? "unknown";
        const retryAfter = hitLimit(ip);
        if (retryAfter > 0) {
          return json(rpcError(id, -32029, `Rate limit exceeded: ${CALLS_PER_MIN} calls/min per IP. Retry in ${retryAfter}s.`), 429, {
            "Retry-After": String(retryAfter),
          });
        }
        if (params?.name !== "bazi_compute") return json(rpcError(id, -32602, `Unknown tool: ${String(params?.name)}`));
        try {
          const r = computeFromArgs(params?.arguments ?? {});
          const out = {
            pillars: displayString(r.bazi),
            bazi: r.bazi,
            strength: r.strength,
            pattern: r.pattern,
            yongShen: r.yongShen,
            trueSolarTimeApplied: r.trueSolarTimeApplied,
          };
          return json(rpcResult(id, { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out }));
        } catch (err) {
          return json(rpcResult(id, { isError: true, content: [{ type: "text", text: `Compute failed: ${(err as Error)?.message ?? String(err)}` }] }));
        }
      }
      default:
        return json(rpcError(id, -32601, `Method not found: ${method}`));
    }
  },
});

console.log(`zhiji-bazi MCP server 已启动：http://localhost:${port}  （限频 ${CALLS_PER_MIN} 次/分钟/IP）`);
