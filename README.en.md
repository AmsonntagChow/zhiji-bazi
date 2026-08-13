# zhiji-bazi

Core algorithms for BaZi (Chinese Four Pillars) charting, written in TypeScript. You give it a birth datetime, and it returns the four pillars, day-master strength, chart structure, and the useful god.

[中文文档](README.md)

This is the calculation engine behind [知己排盘 (Zhiji Paipan)](https://zhijipaipan.com), extracted from production. It only computes. It does not write interpretations, and it does not predict anything.

```bash
npm install zhiji-bazi     # or bun add zhiji-bazi
```

The package ships compiled ESM JavaScript and type declarations, so Node and Bun can both use it directly. The TypeScript source is included as well.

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

## Four layers, and you should trust them differently

The four layers in this repository are not the same kind of thing, so it helps to keep them apart.

**Layer one is the calendar and the four pillars.** Gregorian dates, lunar dates, solar terms, and the sexagenary cycle. There is one correct answer here and you can check it against astronomical data. The year pillar turns over at 立春 (start of spring) rather than on January 1st, the month pillar is bounded by solar terms rather than by lunar months, and three rules are offered for which day a late 子時 (23:00 to 01:00) belongs to.

**Layer two is true solar time**, which is longitude correction plus the equation of time. There is one correct answer here too.

Many implementations do the longitude correction and skip the equation of time. That term swings between -14 and +16 minutes across the year, and since each hour pillar covers two hours, those minutes are enough to move the chart into the neighboring pillar.

```ts
import { correctToTrueSolarTime, equationOfTime } from "zhiji-bazi";

// Ürümqi runs on Beijing time, so true solar time is more than two hours earlier
const corrected = correctToTrueSolarTime({
  date: new Date("2000-01-01T04:00:00Z"),
  longitude: 87.6,
  tzOffsetMinutesStandard: 480,  // standard offset, with DST already stripped
});
// The hour pillar moves from 戊午 to 丁巳, a full pillar apart
```

`tzOffsetMinutesStandard` must have daylight saving stripped out first. Daylight saving moves the clock, not the sun, so an offset that includes it puts the standard meridian a whole time zone off.

**Layer three is day-master strength**, scored from the three classical factors: the month branch, the roots in the branches, and the allies among the stems. From here on the code takes a position.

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

If you would rather not run anything, there is a hosted endpoint with the full engine behind it:

```
https://zhijipaipan.com/bazi-api/mcp
```

## Known limitations

**Structure detection has known false positives.** An internal audit found that 从格 (the follower structures) were being detected too readily, so some charts that should be read as ordinary structures came back as followers. Six root causes were identified, and the `R1`, `R2严`, and `R5` comments in the code are what that round of corrections left behind. It is tighter than it was, but it is not solved.

**Day-master strength, chart structure, and the useful god are contested judgments.** Give the same chart to the 格局 school, the 旺衰 school, and the 盲派 school and you can get different or even opposite conclusions. This repository implements one reading, not the correct one. If you relay its output to a user, say so.

**The thresholds were tuned, not derived.** The strength bands and the boundaries between a formed and a broken structure come from calibration against practice. Retune them against a different set of charts and the results move.

**Nothing here guarantees agreement with other implementations.** Disagreeing with other BaZi software is normal, especially around late 子時, leap months, and solar term boundaries. The reasoning behind each choice is in the code comments.

## What is not in this repository

神煞 (symbolic stars), luck pillars and annual cycles, relationship charts, 纳音, geographic five elements, and any AI-written interpretation. For the full result, use [zhijipaipan.com](https://zhijipaipan.com) or the hosted MCP endpoint above.

## Disclaimer

BaZi belongs to traditional culture. It is not a basis for any decision. This repository computes a symbolic system. It does not predict events, and it gives no financial, medical, or legal advice.

Birth times are personal data. Every test and example in this repository uses a synthetic chart or a calendar boundary date, with no real personal information in it, and you should do the same.

## Development

```bash
bun install
bun test          # 15 tests: calendar, spring boundary, late 子時, equation of time, end to end
bun run typecheck
bun run build
```

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
