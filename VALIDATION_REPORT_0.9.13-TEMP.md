# Validation Report — XRP Quant Terminal 0.9.13-TEMP

## Scope
Adds session labeling and a controlled all-journal reset to 0.9.12-TEMP. No strategy/entry/exit behavior is intended to change.

## Reset behavior
- Backup is assembled and downloaded before clearing.
- IndexedDB stores `events`, `feedback`, and `operatorStructures` are cleared transactionally.
- Local fallback keys for the three stores are removed when IndexedDB is unavailable.
- `xrpQuantSignalLog_v06` is reset to an empty list.
- Chart annotations (`xrpQuantOperatorMarkupV1`) are included in backup as `operatorChartAnnotations`, then cleared from in-memory chart state and localStorage.
- Closed shadow trade history is reset; an active PAPER position is retained.
- Capital settings remain untouched.
- Example seed feedback is suppressed after an explicit reset.
- A clean `DATA_SESSION_STARTED` event is written after the new session context is applied.

## Data separation
- New signal, trade and cockpit audit rows carry `buildVersion`, `sessionId`, `sessionDate`, and where applicable `sessionStartedAt`.
- Session ID is reused on reload for the same build and UTC date; a new one is created on build/date rollover or manual reset.
- CSV/JSONL exports include session metadata.

## Test status
Executed JavaScript/Python regression suite: all tests passed (details below).

- `test_bybit_live_feed.js`: passed.
- `test_chart_engine.js`: passed, including loading and clearing saved annotations and verifying localStorage removal.
- `test_chart_integration.js`: 21/21.
- `test_chart_interactions.js`: passed.
- `test_cockpit_clear_records.js`: passed (localStorage fallback).
- `test_cockpit_core.js`: 12/12.
- `test_cockpit_idb_mock.js`: passed (mock IndexedDB transaction path).
- `test_entry_engine.js`: 16/16.
- `test_journal_reset.js`: 9/9, including backup-before-clear and chart annotation reset.
- `test_manual_trade_risk.js`: 5/5.
- `test_operator_machine_store.js`: passed.
- `test_position_metrics.js`: 3/3.
- `test_trade_journal.js`: 7/7.
- `test_trade_reconciliation.js`: 12/12.
- Python `test_operator_markup_import.py`: 6/6.

Browser UI, actual IndexedDB behavior in a production browser, GitHub Pages cache refresh and Safari/iPhone still require deployment verification.
