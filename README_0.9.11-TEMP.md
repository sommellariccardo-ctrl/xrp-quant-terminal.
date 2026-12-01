# XRP Quant Terminal 0.9.11-TEMP

Temporary PAPER/SHADOW build for structural-entry observation. Based on the 0.9.10-TEMP package; it does not place exchange orders and does not change automatic Variant C authorization.

## Changes in this build

- Structural diagnostics now evaluate confirmed XRP 1h context, 15m channel/range location, and the latest confirmed 5m reaction candle.
- A structural candidate is reported only when price is at the appropriate structural edge and the 5m candle confirms rejection plus follow-through.
- Flat ranges permit LONG observation at the lower edge and SHORT observation at the upper edge; the 1h drift does not veto the opposite edge. The 1h/15m conflict rule remains for directional channels.
- Channel boundaries are projected fractionally from the last closed 15m candle to the decision timestamp.
- Signal Log export includes 5m trigger status and structural-candidate fields.
- The structural candidate remains `OBSERVE_ONLY`: automatic paper entries still follow the existing Variant C path.

## Safety and limitations

- Public market data only. No private Bybit API keys, account access, or exchange order routing.
- Existing shadow entries, stop management, and exit logic are unchanged.
- A structural candidate is a diagnostic label, not a validated trading edge or a probability.
- Existing Signal Journal and Trade Journal files predate the 5m structural candidate fields. They can be used for regression checks of Variant C and prior outcomes, but cannot retrospectively validate the new structural classifier without aligned historical OHLC candles.
- Synthetic unit tests validate deterministic behavior and no-lookahead handling, not profitability.

## Deployment

Use `xrp-quant-terminal-0.9.11-TEMP-deploy.zip` for GitHub Pages. Replace the previous runtime files at the deployment root; keep a rollback copy first. The service worker cache is `xrp-quant-v0911-temp`. After deployment, reload the PWA and verify the footer, feed status, 1h/15m structure, 5m trigger, and Signal Log export.
