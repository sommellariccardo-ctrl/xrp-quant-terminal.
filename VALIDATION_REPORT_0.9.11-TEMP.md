# Validation Report — XRP Quant Terminal 0.9.11-TEMP

## Build and regression tests

- All 11 JavaScript test programs passed.
- Structural Entry Engine: **11/11** tests.
- Application/chart integration: **20/20** checks.
- Cockpit leverage/risk: **12/12** tests.
- Manual PAPER controls: **5/5** tests.
- Position metrics: **3/3** tests.
- Trade journal/recovery: **7/7** tests.
- Trade reconciliation: **12/12** tests.
- Operator markup importer: **6/6** Python tests.
- All standalone JavaScript files and the inline runtime application script passed `node --check`.

## New structural tests

- Rising channel with a lower-edge LONG advisory.
- Falling channel with an upper-edge SHORT advisory.
- Range center waits; range lower edge observes LONG and upper edge observes SHORT, independent of 1h drift.
- Directional 1h/15m conflict remains non-actionable.
- Diverging wedge is not classified as a flat range.
- Forming and future 1h/15m/5m candles are excluded relative to the decision close.
- LONG and SHORT candidates require a recent boundary contact plus a confirmed directional rejection wick and follow-through.
- The structural candidate remains `OBSERVE_ONLY`.

## Historical sample regression

Inputs: the uploaded Signal Journal (10,530 rows / 702 distinct snapshots) and Trade Journal (202 trades).

- The Signal Journal contains only the 12 legacy fields (`timestamp`, `candle_time`, entry/score/variant fields, horizon, and `gross_bps`). It has no raw OHLC bars and no new 1h/15m/5m structural fields.
- All 202 historical PAPER trade directions match Variant C at the associated signal timestamp (maximum time difference 2.621 seconds; median 0.4005 seconds). Variant B also matches 202/202; Variant A matches 197/202.
- Existing PAPER trade-journal baseline: 202/202 trades have a recorded net result; 23 winners and 179 losers (11.4% win rate), total net P&L -1.02534 USDT, profit factor 0.068. This is the old Variant C plus old exit-management path, not a result of the new structural diagnostics.
- Variant C outcome baseline, direction-adjusted gross movement (not net P&L): 5m mean -0.141 bps / win 46.7%; 10m -0.294 / 47.0%; 15m -0.210 / 48.1%; 30m -0.591 / 45.4%; 60m -0.189 / 44.4%. Effective observation counts are 606, 606, 605, 604, and 601 respectively.
- The 18.06 bps threshold used in supplementary distribution checks is only a prior model assumption, not a verified round-trip exchange cost.
- These horizon observations overlap in time and are not independent trade outcomes.

## Interpretation and limitations

The historical files confirm that the old BOT PAPER entries followed Variant C. They do **not** contain the historical 5m/15m/1h OHLC stream required to replay the new structural classifier at each of the 702 timestamps. Consequently, this build is regression-tested and its synthetic structure/trigger behavior is verified, but a historical improvement in win rate, net P&L, or trade selection is **not yet demonstrated**.

No end-to-end Safari/iPhone or GitHub Pages browser session was run. Structural thresholds and the trigger rule remain experimental; observe new logs before considering any effect on automatic authorization.
