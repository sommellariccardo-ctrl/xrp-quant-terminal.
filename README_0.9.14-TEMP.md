# XRP Quant Terminal 0.9.14-TEMP

Build focused on the H1/M15/M5 entry hierarchy and resilient market-data recovery.

## Entry hierarchy
- **H1 = directional context.** The hourly swing sequence supplies UP/DOWN context; a confirmed H1 envelope can veto a price that has already broken outside it. H1 no longer requires price to be at the same entry boundary as M15.
- **M15 = setup location.** The 15-minute channel/range determines whether price is at the relevant edge. Mid-range and outside-envelope situations remain WAIT.
- **M5 = trigger.** A closed 5-minute candle must show a level rejection and directional follow-through. Forming and future candles are excluded.
- H1 trend/channel contradictions are explicit vetoes (`H1_TREND_CHANNEL_CONFLICT`). A confirmed flat H1 range can support both sides according to the M15 boundary.
- The execution function independently revalidates the structural snapshot. A stale UI/advisory flag cannot authorize a trade.

## Data continuity and recovery
- XRP 5m and BTC 15m backfills are requested independently. One feed failing does not suppress logging of the other.
- A valid backfill must be fresh, contain the minimum confirmed rows, and include a contiguous recent window: 60 XRP 5m bars or 22 BTC 15m bars.
- XRP signals are logged as `WAIT_DATA_WARMUP` while 60 contiguous confirmed 5m bars are unavailable. This is visible in the Signal Journal rather than silently skipped.
- BTC is a secondary score contribution. If 22 contiguous confirmed BTC 15m bars are unavailable, its contribution is neutral and the reason is recorded; XRP signal logging continues.
- REST rows repair history and allow missed signal rows/outcomes to be reconstructed, but they are never eligible to open a retroactive PAPER trade.
- Only a confirmed WebSocket 5m close within the 90-second live window may be considered for automatic PAPER execution.
- The Cockpit Audit records WebSocket open/close/error, browser offline/online, app background/foreground, reconnect timing, and feed ages.

## Preserved behavior
- PAPER/SHADOW only. No private API credentials and no real-order routing.
- Manual PAPER entries remain independent from the automatic structural gate.
- Existing stop/position management, capital tranches, session reset/backup, and directional entry markers are preserved.
- Automatic Variant C entries require a valid structure authorization plus a live execution-eligible candle.

## Test notes
See `VALIDATION_REPORT_0.9.14-TEMP.md`. Local JavaScript and Python regression suites passed. Production GitHub Pages, browser IndexedDB, and Safari/iPhone behavior still require deployment verification.
