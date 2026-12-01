# XRP Quant Terminal 0.9.11-TEMP — 5m Structural Reaction Diagnostics

## Preserved behavior

- PAPER/SHADOW only; no private API and no exchange orders.
- Fixed 25% equity BOT margin tranche per entry; maximum aggregate BOT margin 50%.
- One-Way same-direction aggregation and opposite-side rejection.
- Manual PAPER controls and their permissive risk path are unchanged.
- Variant C remains the sole existing BOT entry authorization path. Structural diagnostics cannot open, block, or change a trade.
- Position sizing, modeled costs, initial stop, trailing logic, and exits are unchanged.

## Structural diagnostics v0.2.0

- Uses confirmed 1h swing context and confirmed 15m channel/range structure, plus the latest confirmed 5m candle.
- Excludes forming and future candles relative to each 5m decision close.
- Projects fitted 15m boundaries from the last closed 15m bar to the 5m decision time (up to one 15m interval).
- A directional channel retains the 1h conflict check. In a flat 15m range, lower-edge LONG and upper-edge SHORT observations are both permitted regardless of 1h drift.
- The 5m trigger requires a recent contact with the relevant boundary, a rejection wick, a directional close, and follow-through.
- Emits `STRUCTURAL_ENTRY_CANDIDATE` only as an observe-only diagnostic. Otherwise returns WAIT with reason codes.
- Adds trigger and candidate fields to the diagnostics panel, audit event, and Signal Log CSV.

## Validation scope

- Unit tests cover rising/falling channels, range center and edges, hourly/channel conflict, complex wedge, as-of candle filtering, 5m rejection trigger, and exclusion of unconfirmed/future 5m bars.
- The historical Signal Journal and Trade Journal predate these new fields and do not contain raw aligned OHLC candles. Legacy signal/trade consistency can be regression-checked, but the new structural classifier cannot be retrospectively scored on those files alone.
