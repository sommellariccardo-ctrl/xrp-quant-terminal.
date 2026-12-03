/* XRP Quant Terminal — confirmed market-data buffer recovery.
 * REST backfill fills gaps after reconnect; historical bars are never traded retroactively.
 */
(function (root) {
  'use strict';

  function fromBybitRestKlines(rawList, intervalMs, nowMs = Date.now(), closeSafetyMs = 5000) {
    if (!Array.isArray(rawList)) throw new TypeError('Bybit kline result must be an array');
    const parsed = rawList.map(raw => {
      if (!Array.isArray(raw) || raw.length < 6) return null;
      const start = Number(raw[0]);
      const open = Number(raw[1]), high = Number(raw[2]), low = Number(raw[3]);
      const close = Number(raw[4]), volume = Number(raw[5]);
      if (![start, open, high, low, close, volume].every(Number.isFinite) ||
          !(open > 0 && low > 0 && close > 0 && high >= low && volume >= 0) ||
          high < Math.max(open, close) || low > Math.min(open, close)) return null;
      const confirmed = start + intervalMs <= nowMs - closeSafetyMs;
      return [start, start, high, low, close, volume, confirmed, 'REST_BACKFILL'];
    }).filter(Boolean).sort((a, b) => a[0] - b[0]);
    const dedup = new Map();
    for (const row of parsed) dedup.set(row[0], row);
    return [...dedup.values()];
  }

  function mergeRows(existing, incoming, maxRows = 220) {
    const map = new Map();
    for (const row of Array.isArray(existing) ? existing : []) {
      if (Array.isArray(row) && Number.isFinite(Number(row[0]))) map.set(Number(row[0]), row.slice());
    }
    for (const row of Array.isArray(incoming) ? incoming : []) {
      if (!Array.isArray(row) || !Number.isFinite(Number(row[0]))) continue;
      const time = Number(row[0]), previous = map.get(time);
      const previousSource = previous?.[7] || 'UNKNOWN';
      const incomingSource = row[7] || 'UNKNOWN';
      // Confirmed WebSocket candles are authoritative. REST fills missing bars
      // but never overwrites a WebSocket close. A later confirmed WebSocket bar
      // may replace an earlier REST backfill row for the same timestamp.
      if (previous?.[6] === true && previousSource === 'WEBSOCKET') continue;
      if (previous?.[6] === true && (incomingSource !== 'WEBSOCKET' || row[6] !== true)) continue;
      map.set(time, row.slice());
    }
    return [...map.values()].sort((a, b) => a[0] - b[0]).slice(-Math.max(1, Number(maxRows) || 220));
  }


  function getUnloggedClosedRows(rows, loggedTimestamps = [], sessionStartMs = 0) {
    const logged = loggedTimestamps instanceof Set ? loggedTimestamps : new Set(Array.isArray(loggedTimestamps) ? loggedTimestamps.map(Number) : []);
    const sessionStart = Number(sessionStartMs) || 0;
    return (Array.isArray(rows) ? rows : [])
      .filter(row => Array.isArray(row) && row[6] === true && Number.isFinite(Number(row[0])) && Number(row[0]) >= sessionStart && !logged.has(Number(row[0])))
      .sort((a, b) => Number(a[0]) - Number(b[0]));
  }

  function latestConfirmedStart(rows) {
    const closed = (Array.isArray(rows) ? rows : []).filter(row => Array.isArray(row) && row[6] === true && Number.isFinite(Number(row[0])));
    return closed.length ? Number(closed.reduce((latest, row) => Number(row[0]) > latest ? Number(row[0]) : latest, -Infinity)) : null;
  }

  function validateBackfill(rows, options = {}) {
    const intervalMs = Number(options.intervalMs);
    const nowMs = Number(options.nowMs ?? Date.now());
    const minConfirmed = Math.max(1, Number(options.minConfirmed) || 1);
    const contiguousRequired = Math.max(0, Number(options.contiguousRequired) || 0);
    const maxAgeMs = Number(options.maxAgeMs ?? intervalMs * 2.5);
    const confirmedRows = (Array.isArray(rows) ? rows : [])
      .filter(row => Array.isArray(row) && row[6] === true && Number.isFinite(Number(row[0])))
      .sort((a, b) => Number(a[0]) - Number(b[0]));
    const latestStart = confirmedRows.length ? Number(confirmedRows[confirmedRows.length - 1][0]) : null;
    const latestCloseMs = latestStart === null ? null : latestStart + intervalMs;
    const ageMs = latestCloseMs === null ? Infinity : nowMs - latestCloseMs;
    const reasons = [];
    if (!(Number.isFinite(intervalMs) && intervalMs > 0)) reasons.push('INVALID_INTERVAL');
    if (!(Number.isFinite(nowMs) && nowMs > 0)) reasons.push('INVALID_NOW');
    if (confirmedRows.length < minConfirmed) reasons.push('INSUFFICIENT_CONFIRMED_BARS');
    if (contiguousRequired > 0 && !hasContiguousClosedRows(confirmedRows, intervalMs, contiguousRequired)) {
      reasons.push('NON_CONTIGUOUS_CONFIRMED_BARS');
    }
    if (latestCloseMs === null) reasons.push('NO_CONFIRMED_BARS');
    else if (ageMs < -5000) reasons.push('LATEST_BAR_CLOSES_IN_FUTURE');
    else if (ageMs > maxAgeMs) reasons.push('LATEST_CONFIRMED_BAR_STALE');
    return {
      valid: reasons.length === 0,
      confirmedCount: confirmedRows.length,
      minConfirmed,
      contiguousRequired,
      contiguous: contiguousRequired > 0 ? hasContiguousClosedRows(confirmedRows, intervalMs, contiguousRequired) : null,
      latestStart,
      latestCloseMs,
      ageMs: Number.isFinite(ageMs) ? ageMs : null,
      maxAgeMs,
      reasons
    };
  }

  function hasContiguousClosedRows(rows, intervalMs, required = 1) {
    const interval = Number(intervalMs), count = Math.max(1, Number(required) || 1);
    if (!(Number.isFinite(interval) && interval > 0)) return false;
    const closed = (Array.isArray(rows) ? rows : [])
      .filter(row => Array.isArray(row) && row[6] === true && Number.isFinite(Number(row[0])))
      .sort((a, b) => Number(a[0]) - Number(b[0]));
    if (closed.length < count) return false;
    const recent = closed.slice(-count);
    for (let i = 1; i < recent.length; i++) {
      if (Number(recent[i][0]) - Number(recent[i - 1][0]) !== interval) return false;
    }
    return true;
  }

  function countGaps(rows, intervalMs, lookbackMs = 6 * 60 * 60 * 1000) {
    const closed = (Array.isArray(rows) ? rows : [])
      .filter(row => Array.isArray(row) && row[6] === true && Number.isFinite(Number(row[0])))
      .map(row => Number(row[0])).sort((a, b) => a - b);
    if (closed.length < 2) return 0;
    const cutoff = closed.at(-1) - lookbackMs;
    let gaps = 0;
    for (let i = 1; i < closed.length; i++) {
      if (closed[i] < cutoff) continue;
      const delta = closed[i] - closed[i - 1];
      if (delta > intervalMs) gaps += Math.max(0, Math.round(delta / intervalMs) - 1);
    }
    return gaps;
  }

  function classifyExecution(candleStartMs, nowMs = Date.now(), intervalMs = 300000, liveGraceMs = 90000, candleSource = 'UNKNOWN') {
    const start = Number(candleStartMs), now = Number(nowMs), interval = Number(intervalMs), grace = Number(liveGraceMs);
    if (![start, now, interval, grace].every(Number.isFinite) || interval <= 0 || grace < 0) {
      return { closed: false, executionEligible: false, source: 'INVALID', reason: 'INVALID_TIME_INPUT' };
    }
    const closeMs = start + interval;
    if (now < closeMs) return { closed: false, executionEligible: false, source: 'FORMING', reason: 'CANDLE_NOT_CLOSED', closeMs, ageMs: now - closeMs };
    const ageMs = now - closeMs;
    if (candleSource !== 'WEBSOCKET') {
      return { closed: true, executionEligible: false, source: 'RECOVERED_HISTORY', reason: 'REST_OR_UNKNOWN_CANDLE_NOT_EXECUTED_RETROACTIVELY', closeMs, ageMs };
    }
    const eligible = ageMs <= grace;
    return {
      closed: true,
      executionEligible: eligible,
      source: eligible ? 'LIVE_CLOSE' : 'RECOVERED_HISTORY',
      reason: eligible ? 'CLOSED_WEBSOCKET_CANDLE_WITHIN_LIVE_WINDOW' : 'LATE_WEBSOCKET_CANDLE_NOT_EXECUTED_RETROACTIVELY',
      closeMs,
      ageMs
    };
  }

  root.MarketDataRecovery = Object.freeze({ fromBybitRestKlines, mergeRows, getUnloggedClosedRows, latestConfirmedStart, validateBackfill, hasContiguousClosedRows, countGaps, classifyExecution });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MarketDataRecovery;
})(typeof window !== 'undefined' ? window : globalThis);
