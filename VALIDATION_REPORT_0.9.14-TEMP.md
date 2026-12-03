# Validation Report — XRP Quant Terminal 0.9.14-TEMP

## Scope
This TEMP build corrects the entry hierarchy and market-data recovery based on the 0.9.13 test session. It does not claim improved profitability; the included tests validate software behavior, not a statistical trading edge.

## Structural gate
- H1 supplies directional context; price does not need to be at the H1 boundary at the moment of entry.
- M15 determines whether price is at the relevant channel/range boundary.
- M5 requires a confirmed rejection and follow-through.
- H1 direction/channel conflicts and prices outside confirmed envelopes are explicit vetoes.
- Authorization independently revalidates the raw H1/M15/M5 snapshot.
- Unit coverage includes LONG/SHORT on M15 boundaries while H1 price is in the middle, flat range support for both sides, H1 conflict veto, out-of-envelope veto, mid-range WAIT, future/unconfirmed candle exclusion, and M5 rejection/follow-through.

## Feed recovery and journaling
- REST backfills for XRP 5m and BTC 15m are independent; partial success is retained and reported.
- Backfill validation requires the minimum number of confirmed candles, freshness, no future close, and a contiguous recent window (60 XRP 5m; 22 BTC 15m).
- The signal journal records warm-up/gap states as WAIT instead of silently omitting rows.
- Missing BTC history is a neutral secondary score contribution; it does not stop XRP signal journaling.
- REST history is marked `REST_BACKFILL` and may repair journals, but `classifyExecution()` never authorizes retrospective entry. Only fresh confirmed WebSocket close data can be eligible.
- Audit events cover WebSocket open/close/error, browser offline/online, and app background/foreground, with disconnect reason, ages, and reconnect metadata.

## Regression tests executed
All local checks passed:

- All JavaScript files passed `node --check`.
- Inline application script passed syntax compilation.
- `test_bybit_live_feed.js` — passed.
- `test_chart_engine.js` — passed.
- `test_chart_integration.js` — 22/22.
- `test_chart_interactions.js` — passed.
- `test_cockpit_clear_records.js` — passed.
- `test_cockpit_core.js` — 12/12.
- `test_cockpit_idb_mock.js` — passed.
- `test_entry_engine.js` — 16/16.
- `test_journal_reset.js` — 9/9.
- `test_manual_trade_risk.js` — 5/5.
- `test_market_data_recovery.js` — 9/9.
- `test_operator_machine_store.js` — passed.
- `test_position_metrics.js` — 3/3.
- `test_trade_journal.js` — 7/7.
- `test_trade_reconciliation.js` — 12/12.
- Python `test_operator_markup_import.py` — 6/6.

## Not yet verified
- Actual GitHub Pages deployment and service-worker refresh.
- Safari/iPhone and browser IndexedDB behavior in the production origin.
- Live feed continuity across a real network drop/resume.
- Historical profitability or trade selection improvement. New logs from a clean 0.9.14 session are required for that assessment.

## Safety
PAPER/SHADOW only. No private exchange keys and no live-order routing are included or tested.
