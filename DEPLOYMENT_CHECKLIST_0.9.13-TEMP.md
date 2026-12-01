# 0.9.13-TEMP — Deployment Checklist

1. Keep 0.9.12-TEMP as rollback.
2. Deploy all files from `xrp-quant-terminal-0.9.13-TEMP-deploy.zip`.
3. Confirm footer says `BUILD 0.9.13-TEMP SESSION JOURNAL CONTROL`.
4. Open Journal and verify build/session/date display.
5. Click `Nuova sessione · Backup e cancella archivi` and confirm a JSON backup downloads before any clearing occurs.
6. Verify A/B/C signals, closed PAPER trade history, audit events, feedback, operator structures and manual chart drawings/annotations are cleared.
7. Verify the JSON backup contains `operatorChartAnnotations`; then verify the chart annotation list is empty and the local drawing archive is gone.
8. Verify an active PAPER position, if present, remains open and continues to be managed.
9. Verify capital settings and risk parameters are unchanged.
10. Verify the first new signal/trade/audit exports include build version, session ID and session date.
11. Confirm status remains PAPER/SHADOW and no real-order endpoints or private credentials exist.

Browser/IndexedDB behavior must still be checked in GitHub Pages and Safari/iPhone after deployment.
