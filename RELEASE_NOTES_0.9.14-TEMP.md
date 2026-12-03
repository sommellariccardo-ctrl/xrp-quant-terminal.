# XRP Quant Terminal 0.9.14-TEMP — H1/M15/M5 Context and Feed Recovery

## Changed: structural entry hierarchy
- H1 now supplies directional context rather than a second exact entry-location filter.
- M15 owns channel/range classification and boundary location.
- M5 confirms the rejection/follow-through on a closed candle.
- Explicit H1 trend/channel conflict veto and H1/M15 outside-envelope checks.
- `authorizeSignal()` rebuilds the H1 context from raw snapshot fields and rechecks the M15 location, regime, and M5 trigger.

## Changed: signal history and feed recovery
- XRP and BTC REST recovery run independently through `Promise.allSettled`.
- XRP can continue recording signals when the secondary BTC feed is unavailable; BTC score contribution becomes neutral until 22 contiguous closed 15m bars exist.
- XRP requires 60 contiguous closed 5m bars for normal scoring. Warm-up/gap candles are recorded as `WAIT_DATA_WARMUP` with an explicit reason.
- REST backfill validation now checks minimum count, freshness, future timestamps, and contiguous recent history.
- Recovered REST candles can repair missed journal rows but cannot open PAPER positions retroactively.
- WebSocket reconnect, close reason/code, errors, offline/online, background/foreground resume, and feed ages are recorded in Cockpit Audit and surfaced in feed diagnostics.

## Preserved
- Session reset and backup, signal/trade journal metadata, chart drawings, trade markers, manual PAPER flow, and existing position management.
- PAPER/SHADOW only; no real orders.

## Operator note
Deploy as a separate TEMP build. Start a clean session using the existing backup/reset control before collecting a new test sample. Keep 0.9.13-TEMP available as rollback. Do not compare sessions across builds without filtering by build/session metadata.
