# 0.9.14-TEMP — Deployment Checklist

1. Keep 0.9.13-TEMP as rollback.
2. Deploy all files from `xrp-quant-terminal-0.9.14-TEMP-deploy.zip` to the GitHub Pages root.
3. Confirm the footer reads `BUILD 0.9.14-TEMP STRUCTURE CONTEXT + FEED RECOVERY`.
4. Confirm service-worker cache is `xrp-quant-v0914-temp`; perform a hard reload if an older cache remains.
5. In Journal, use `Nuova sessione · Backup e cancella archivi` once before the new test campaign; retain the downloaded backup.
6. Confirm Signal Journal logs one row-set per closed XRP 5m candle. During warm-up, expect explicit `WAIT_DATA_WARMUP` rows until 60 contiguous closed 5m bars are available.
7. Confirm missing BTC 15m history is shown as unavailable/neutral and does not stop XRP signal journaling.
8. Confirm H1 is shown as context, M15 as location, and M5 as the trigger. Test an H1/M15 same-boundary-independent example and an explicit H1 trend/channel conflict.
9. Confirm a REST-backfilled historical candle can be journaled but never opens a PAPER trade. Only a fresh confirmed WebSocket close may be eligible.
10. Confirm Cockpit Audit records WebSocket open/close/error, network offline/online, and app background/foreground events.
11. Verify that a deliberate reconnect repairs gaps without duplicate candle records or duplicate PAPER entries.
12. Verify manual PAPER entry, active trade management, chart entry candle marker, reset backup, capital settings, and session separation remain intact.
13. Confirm mode remains PAPER/SHADOW and no real-order endpoint is called.

Production GitHub Pages, Safari/iPhone, and actual browser IndexedDB behavior have not been verified by the local test suite; complete these checks before relying on live PAPER observation.
