#!/usr/bin/env node
/**
 * zhiji-bazi 的 MCP server，走标准输入输出，用 Node 跑。
 *
 * 这是给 Claude Desktop、Cursor 这类客户端用的入口，它们启动子进程、
 * 用换行分隔的 JSON-RPC 通信。装好之后配置里写：
 *
 *   { "mcpServers": { "zhiji-bazi": { "command": "npx", "args": ["-y", "zhiji-bazi-mcp"] } } }
 *
 * 要 HTTP 而不是标准输入输出，用 mcp/server.ts（那个需要 Bun）。
 *
 * 注意：标准输出只能写 JSON-RPC 消息，其它输出一律走标准错误，
 * 否则客户端会把日志当成协议消息，连接直接断。
 */
import { createInterface } from "node:readline";
import { handleMessage, SERVER_INFO } from "./shared.ts";

const rl = createInterface({ input: process.stdin, terminal: false });

rl.on("line", (line) => {
  const text = line.trim();
  if (!text) return;

  let msg: unknown;
  try {
    msg = JSON.parse(text);
  } catch {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }) + "\n");
    return;
  }

  if (Array.isArray(msg)) {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Batch not supported" } }) + "\n");
    return;
  }

  try {
    const res = handleMessage(msg);
    if (res) process.stdout.write(JSON.stringify(res) + "\n");
  } catch (err) {
    const id = (msg as any)?.id ?? null;
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32603, message: String((err as Error)?.message ?? err) } }) + "\n");
  }
});

rl.on("close", () => process.exit(0));

process.stderr.write(`${SERVER_INFO.name} ${SERVER_INFO.version} MCP server 已就绪（stdio）\n`);
