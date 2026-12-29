# zhiji-bazi

You give it a birth datetime, and it returns the four pillars, day-master strength, chart structure, and the useful god.

[![npm](https://img.shields.io/npm/v/zhiji-bazi)](https://www.npmjs.com/package/zhiji-bazi)
[![license](https://img.shields.io/npm/l/zhiji-bazi)](LICENSE)
[![types](https://img.shields.io/npm/types/zhiji-bazi)](src/index.ts)

[中文文档](README.md)

This is the calculation engine behind [知己排盘 (Zhiji Paipan)](https://zhijipaipan.com), extracted from production. It only computes. It does not write interpretations, and it does not predict anything.

## Features

- **Calendar and four pillars** — conversion between Gregorian dates, lunar dates, solar terms, and the sexagenary cycle. The year turns over at 立春 (start of spring), months are bounded by solar terms, and three rules are offered for which day a late 子時 (23:00 to 01:00) belongs to
- **True solar time** — longitude correction plus the equation of time. That term swings between -14 and +16 minutes across the year, enough to move the hour pillar, and many implementations skip it
- **Day-master strength** — scored from the three classical factors: the month branch, the roots in the branches, and the allies among the stems
- **Chart structure and useful god** — structure detection, formation and breakage, useful-god selection with climate adjustment
- **MCP server** — stdio and HTTP entry points, so an agent connects with one line of config
- **TypeScript** — type declarations and source included, works in Node and Bun, with lunar-javascript as the only runtime dependency

## Quick start

```bash
npm install zhiji-bazi     # or bun add zhiji-bazi
```

```ts
import { computeChart, displayString } from "zhiji-bazi";

const r = computeChart({
  birthDate: new Date("2000-01-01T04:00:00Z"), // 2000-01-01 12:00 in Asia/Shanghai
  timeZone: "Asia/Shanghai",
  isMale: true,
});

console.log(displayString(r.bazi));   // 己卯 丙子 戊午 戊午
console.log(r.strength.level);        // strong
console.log(r.pattern.pattern);       // zhengCai
console.log(r.yongShen.yongShen);     // metal
```

## API overview

| Function | What it does |
| --- | --- |
| `computeChart` | Everything in one call: four pillars + strength + structure + useful god |
| `buildBaZiFromDate` / `buildBaZiFromPillars` | Four pillars only / build a chart from known pillars |
| `correctToTrueSolarTime` / `equationOfTime` | True solar time correction / the equation of time |
| `determineStrength` | Day-master strength from the three factors |
| `analyzePattern` | Structure detection, formation and breakage |
| `analyzeYongShen` | Useful god and climate adjustment |
| `lunarComponents` | Gregorian to lunar conversion |
| `displayString` / `dayMaster` | Chart as text / the day master |

Type declarations cover everything; the full export list is in [src/index.ts](src/index.ts).

## Four layers, and you should trust them differently

**Layer one is the calendar and the four pillars.** There is one correct answer here and you can check it against astronomical data.

**Layer two is true solar time.** There is one correct answer here too.

Many implementations do the longitude correction and skip the equation of time. Each hour pillar covers two hours, and those -14 to +16 minutes are enough to move the chart into the neighboring pillar.

```ts
import { computeChart, correctToTrueSolarTime } from "zhiji-bazi";

// Ürümqi runs on Beijing time, so true solar time is more than two hours earlier
const birthInstant = new Date("2000-01-01T04:00:00Z");
const birthDate = correctToTrueSolarTime({ date: birthInstant, longitude: 87.6, timeZone: "Asia/Shanghai" });
computeChart({ birthDate, birthInstant, timeZone: "Asia/Shanghai" });
// The hour pillar moves from 戊午 to 丁巳, a full pillar apart
```

Pass the uncorrected moment as `birthInstant`. Solar terms are absolute instants, so the year and month pillars are compared with the real moment of birth, and only the day and hour pillars follow true solar time. Daylight saving is handled inside the function, so do not remove it yourself.

**Layer three is day-master strength.** From here on the code takes a position.

**Layer four is the chart structure and the useful god.** Different schools read these very differently, and what you get here is one school's reading.

## MCP server

The package includes an MCP server, so an agent can compute charts directly.

For Claude Desktop, Cursor, and other clients that launch a subprocess and speak over stdin and stdout:

```json
{
  "mcpServers": {
    "zhiji-bazi": {
      "command": "npx",
      "args": ["-y", "zhiji-bazi-mcp"]
    }
  }
}
```

For an HTTP server instead, run `bun run mcp/server.ts`. It listens on port 8787 by default and rate-limits each IP to 60 calls per minute, which you can change with `MCP_CALLS_PER_MIN`.

Both entry points expose one tool, `bazi_compute`. It takes a Gregorian date, a lunar date, or the four pillars directly, and it applies true solar time when you pass a `longitude`. The `instructions` field returned by `initialize` describes the boundaries an agent should keep when it relays the result, and clients load that into the model's context.

If you would rather not run anything, there are hosted endpoints with the full engine behind them (the second one serves mainland China):

```
https://zhijipaipan.com/bazi-api/mcp
https://api.szxishe.cn/mcp
```

## Known limitations

**Structure detection has known false positives.** An internal audit found that 从格 (the follower structures) were being detected too readily, so some charts that should be read as ordinary structures came back as followers. Six root causes were identified, and the `R1`, `R2严`, and `R5` comments in the code are what that round of corrections left behind. It is tighter than it was, but it is not solved.

**Day-master strength, chart structure, and the useful god are contested judgments.** Give the same chart to the 格局 school, the 旺衰 school, and the 盲派 school and you can get different or even opposite conclusions. This repository implements one reading, not the correct one. If you relay its output to a user, say so.

**The thresholds were tuned, not derived.** The strength bands and the boundaries between a formed and a broken structure come from calibration against practice. Retune them against a different set of charts and the results move.

**Nothing here guarantees agreement with other implementations.** Disagreeing with other BaZi software is normal, especially around late 子時, leap months, and solar term boundaries. The reasoning behind each choice is in the code comments.

## What is not in this repository

神煞 (symbolic stars), luck pillars and annual cycles, relationship charts, 纳音, geographic five elements, and any AI-written interpretation. For the full result, use [zhijipaipan.com](https://zhijipaipan.com) or the hosted MCP endpoints above.

## Disclaimer

BaZi belongs to traditional culture. It is not a basis for any decision. This repository computes a symbolic system. It does not predict events, and it gives no financial, medical, or legal advice.

Birth times are personal data. Every test and example in this repository uses a synthetic chart or a calendar boundary date, with no real personal information in it, and you should do the same.

## Development

```bash
bun install
bun test          # calendar, spring boundary, late 子時, equation of time, end to end
bun run typecheck
bun run build
```

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
