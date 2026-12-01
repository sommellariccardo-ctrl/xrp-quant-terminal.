# 0.9.11-TEMP — Temporary Test Checklist

1. Keep the 0.9.10-TEMP deployment as rollback.
2. Replace the root runtime files using the deploy ZIP, including `index.html`, `entry-engine.js`, and `sw.js`.
3. Confirm footer says `BUILD 0.9.11-TEMP STRUCTURE OBSERVE`.
4. Confirm diagnostics show 1h context, 15m structure/location, 5m trigger and structural candidate.
5. Confirm WAIT is shown until a confirmed 5m reaction is present; a forming candle must not create a candidate.
6. Export Signal Log and confirm the columns `structure_5m_trigger`, `structure_candidate`, and `structure_candidate_side` are present.
7. Confirm actual PAPER BOT entries still follow Variant C; structural diagnostics must not authorize or block them.
8. Confirm status remains PAPER/SHADOW and no private API credentials or order endpoints are present.

No end-to-end Safari/iPhone or GitHub Pages browser session is covered by the automated tests.
