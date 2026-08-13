/**
 * zhiji-bazi 的 MCP server，走 HTTP（无状态 Streamable HTTP），用 Bun 跑。
 *
 * 跑起来：bun run mcp/server.ts
 * 监听端口用环境变量 PORT，默认 8787；限频用 MCP_CALLS_PER_MIN，默认每 IP 每分钟 60 次。
 *
 * 要标准输入输出而不是 HTTP（Claude Desktop 这类客户端），用 mcp/stdio.ts，那个跑在 Node 上。
 *
 * 它只返回这个仓库能算的东西：四柱、身强弱、格局、用神。
 * 神煞、大运流年、关系合盘这些不在这个仓库里，要完整结果去 https://zhijipaipan.com。
 */
import { handleMessage, rpcError, SERVER_INFO } from "./shared.ts";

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

    // tools/call 才计入限频，握手类是静态 JSON
    if (msg?.method === "tools/call") {
      const ip = req.headers.get("x-real-ip") ?? server.requestIP(req)?.address ?? "unknown";
      const retryAfter = hitLimit(ip);
      if (retryAfter > 0) {
        return json(
          rpcError(msg?.id ?? null, -32029, `Rate limit exceeded: ${CALLS_PER_MIN} calls/min per IP. Retry in ${retryAfter}s.`),
          429,
          { "Retry-After": String(retryAfter) },
        );
      }
    }

    const res = handleMessage(msg);
    if (!res) return new Response(null, { status: 202, headers: CORS });
    return json(res);
  },
});

console.log(`${SERVER_INFO.name} ${SERVER_INFO.version} MCP server 已启动：http://localhost:${port}（限频 ${CALLS_PER_MIN} 次/分钟/IP）`);
