# XRP Quant Terminal 0.9.13-TEMP

Adds explicit session-level journal management to 0.9.12-TEMP.

The Journal tab shows the active build, UTC session date and session ID. `Nuova sessione · Backup e cancella archivi` downloads a JSON backup first, then clears signal records, closed PAPER trades, cockpit audit events, operator feedback and operator structures and manual chart drawings/annotations stored in localStorage. The backup includes those chart annotations. Any active PAPER position is preserved and continues to be managed; capital/risk settings are not cleared.

New signal/trade/audit rows are tagged with `buildVersion`, `sessionId` and `sessionDate`. The session rolls over on a build change or UTC date change, and can be reset manually at the start of a new test campaign.

Mode: PAPER/SHADOW only. No private API or real orders.
