/* XRP Quant Terminal — Structural Entry Gate v0.3.0
 * Analyses confirmed XRP 1h/15m structure and 5m reaction candles.
 * Returns an authorization verdict for the application; never routes or executes orders.
 */
(function (root) {
  'use strict';

  const VERSION = '0.3.0';
  const MODE = 'OBSERVE_ONLY';
  const TF_1H = '60';
  const TF_15M = '15';
  const TF_5M = '5';

  function asSeconds(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    return n > 1e12 ? n / 1000 : n;
  }

  function normaliseCandles(input, intervalSeconds = 0, asOfTime = null) {
    const asOfSeconds = asOfTime === null || asOfTime === undefined || asOfTime === '' ? null : asSeconds(asOfTime);
    return (Array.isArray(input) ? input : [])
      .map(c => {
        if (!c) return null;
        const time = asSeconds(c.time ?? c.start ?? c[0]);
        const open = Number(c.open ?? c[1]);
        const high = Number(c.high ?? c[2]);
        const low = Number(c.low ?? c[3]);
        const close = Number(c.close ?? c[4]);
        const confirmed = c.confirmed === true || c.confirm === true || c[6] === true;
        if (![time, open, high, low, close].every(Number.isFinite) ||
            !(open > 0 && low > 0 && high >= low && close > 0) ||
            high < Math.max(open, close) || low > Math.min(open, close)) return null;
        return { time, open, high, low, close, confirmed };
      })
      .filter(c => c && c.confirmed && (asOfSeconds === null || !Number.isFinite(asOfSeconds) || intervalSeconds <= 0 || c.time + intervalSeconds <= asOfSeconds))
      .sort((a, b) => a.time - b.time)
      .filter((c, i, all) => i === 0 || c.time !== all[i - 1].time);
  }

  function atr(candles, period = 14) {
    if (candles.length < period + 1) return null;
    const values = [];
    for (let i = candles.length - period; i < candles.length; i++) {
      const c = candles[i], previous = candles[i - 1];
      values.push(Math.max(c.high - c.low, Math.abs(c.high - previous.close), Math.abs(c.low - previous.close)));
    }
    const value = values.reduce((sum, x) => sum + x, 0) / values.length;
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function pivots(candles, radius = 2) {
    const highs = [], lows = [];
    for (let i = radius; i < candles.length - radius; i++) {
      const current = candles[i];
      let isHigh = true, isLow = true;
      for (let j = i - radius; j <= i + radius; j++) {
        if (j === i) continue;
        if (candles[j].high >= current.high) isHigh = false;
        if (candles[j].low <= current.low) isLow = false;
      }
      if (isHigh) highs.push({ index: i, price: current.high, time: current.time });
      if (isLow) lows.push({ index: i, price: current.low, time: current.time });
    }
    return { highs, lows };
  }

  function linearFit(points) {
    if (!Array.isArray(points) || points.length < 2) return null;
    const meanX = points.reduce((s, p) => s + p.index, 0) / points.length;
    const meanY = points.reduce((s, p) => s + p.price, 0) / points.length;
    let numerator = 0, denominator = 0;
    for (const p of points) {
      numerator += (p.index - meanX) * (p.price - meanY);
      denominator += (p.index - meanX) ** 2;
    }
    if (!(denominator > 0)) return null;
    const slope = numerator / denominator;
    return { slope, intercept: meanY - slope * meanX, predict: x => meanY - slope * meanX + slope * x };
  }

  function trendFromHourly(candles) {
    const data = candles.slice(-180);
    if (data.length < 30) return { direction: 'UNKNOWN', status: 'INSUFFICIENT_DATA', swingHighs: 0, swingLows: 0 };
    const swing = pivots(data, 2), highs = swing.highs.slice(-2), lows = swing.lows.slice(-2);
    if (highs.length < 2 || lows.length < 2) {
      return { direction: 'UNKNOWN', status: 'INSUFFICIENT_PIVOTS', swingHighs: swing.highs.length, swingLows: swing.lows.length };
    }
    const tolerance = (atr(data) || data.at(-1).close * 0.001) * 0.15;
    const higherHigh = highs[1].price > highs[0].price + tolerance;
    const higherLow = lows[1].price > lows[0].price + tolerance;
    const lowerHigh = highs[1].price < highs[0].price - tolerance;
    const lowerLow = lows[1].price < lows[0].price - tolerance;
    if (higherHigh && higherLow) return { direction: 'UP', status: 'CONFIRMED_SWING_SEQUENCE', swingHighs: swing.highs.length, swingLows: swing.lows.length };
    if (lowerHigh && lowerLow) return { direction: 'DOWN', status: 'CONFIRMED_SWING_SEQUENCE', swingHighs: swing.highs.length, swingLows: swing.lows.length };
    return { direction: 'MIXED', status: 'NO_COHERENT_HH_HL_OR_LH_LL', swingHighs: swing.highs.length, swingLows: swing.lows.length };
  }

  function analyseStructureEnvelope(candles, price, asOfTime, intervalSeconds, timeframe, minCandles, maxWindow) {
    const data = candles.slice(-maxWindow);
    const unavailable = status => ({ regime: 'UNKNOWN', status, timeframe, sampleCandles: data.length,
      location: 'UNKNOWN', upperTouches: 0, lowerTouches: 0 });
    if (data.length < minCandles) return unavailable('INSUFFICIENT_DATA');
    const rangeAtr = atr(data);
    if (!(rangeAtr > 0)) return unavailable('ATR_UNAVAILABLE');
    const swing = pivots(data, 2);
    const highPoints = swing.highs.slice(-8), lowPoints = swing.lows.slice(-8);
    if (highPoints.length < 3 || lowPoints.length < 3) {
      return { ...unavailable('INSUFFICIENT_SWING_TOUCHES'), swingHighs: swing.highs.length, swingLows: swing.lows.length };
    }
    const upperFit = linearFit(highPoints), lowerFit = linearFit(lowPoints);
    if (!upperFit || !lowerFit) return unavailable('CHANNEL_FIT_FAILED');
    const lastIndex = data.length - 1;
    const asOfSeconds = asOfTime === null || asOfTime === undefined ? null : asSeconds(asOfTime);
    const lastClosedAt = data.at(-1).time + intervalSeconds;
    const projectionBars = asOfSeconds === null ? 0 : Math.max(0, Math.min(1, (asOfSeconds - lastClosedAt) / intervalSeconds));
    const projectionIndex = lastIndex + projectionBars;
    const upper = upperFit.predict(projectionIndex), lower = lowerFit.predict(projectionIndex);
    const width = upper - lower;
    if (!(Number.isFinite(width) && width > rangeAtr * 0.8)) return unavailable('INVALID_OR_NARROW_CHANNEL');

    const tolerance = Math.max(rangeAtr * 0.55, width * 0.12);
    const upperTouches = highPoints.filter(point => Math.abs(point.price - upperFit.predict(point.index)) <= tolerance).length;
    const lowerTouches = lowPoints.filter(point => Math.abs(point.price - lowerFit.predict(point.index)) <= tolerance).length;
    if (upperTouches < 3 || lowerTouches < 3) {
      return { ...unavailable('INSUFFICIENT_BOUNDARY_TOUCHES'), upper, lower, width,
        upperTouches, lowerTouches, swingHighs: swing.highs.length, swingLows: swing.lows.length };
    }

    const meanSlope = (upperFit.slope + lowerFit.slope) / 2;
    const upperMoveAtr = Math.abs(upperFit.slope) * (data.length - 1) / rangeAtr;
    const lowerMoveAtr = Math.abs(lowerFit.slope) * (data.length - 1) / rangeAtr;
    const parallelError = Math.abs(upperFit.slope - lowerFit.slope) /
      Math.max(Math.abs(upperFit.slope), Math.abs(lowerFit.slope), rangeAtr / data.length * 0.05);
    const totalMoveAtr = Math.abs(meanSlope) * (data.length - 1) / rangeAtr;
    const parallel = parallelError <= 0.65;
    let regime = 'COMPLEX';
    if (parallel && meanSlope > 0 && totalMoveAtr >= 1.0) regime = 'RISING_CHANNEL';
    else if (parallel && meanSlope < 0 && totalMoveAtr >= 1.0) regime = 'FALLING_CHANNEL';
    else if (upperMoveAtr <= 0.85 && lowerMoveAtr <= 0.85) regime = 'RANGE';

    const mark = Number(price) > 0 ? Number(price) : data.at(-1).close;
    const locationRatio = (mark - lower) / width;
    let location = 'MIDDLE';
    if (locationRatio < 0) location = 'BELOW_RANGE';
    else if (locationRatio <= 0.25) location = 'LOWER_EDGE';
    else if (locationRatio >= 1) location = 'ABOVE_RANGE';
    else if (locationRatio >= 0.75) location = 'UPPER_EDGE';

    return {
      regime, status: 'STRUCTURE_DETECTED', timeframe, sampleCandles: data.length,
      upper: round(upper), lower: round(lower), width: round(width), atr: round(rangeAtr),
      upperSlope: round(upperFit.slope), lowerSlope: round(lowerFit.slope),
      upperMoveAtr: round(upperMoveAtr), lowerMoveAtr: round(lowerMoveAtr),
      upperTouches, lowerTouches, swingHighs: swing.highs.length, swingLows: swing.lows.length,
      location, locationRatio: round(locationRatio), referencePrice: round(mark),
      lastClosedCandleTime: data.at(-1).time, boundaryProjectionBars: round(projectionBars)
    };
  }

  function analyseFifteenMinute(candles, price, asOfTime = null) {
    return analyseStructureEnvelope(candles, price, asOfTime, 900, TF_15M, 36, 192);
  }

  function analyseHourlyStructure(candles, price, asOfTime = null) {
    return analyseStructureEnvelope(candles, price, asOfTime, 3600, TF_1H, 48, 120);
  }

  function makeAdvisory(hourly, fifteen) {
    const result = { action: 'WAIT', allowedSides: [], reasonCodes: [] };
    if (hourly.status !== 'STRUCTURE_DETECTED') {
      result.reasonCodes.push('H1_STRUCTURE_UNAVAILABLE');
      return result;
    }
    if (fifteen.status !== 'STRUCTURE_DETECTED') {
      result.reasonCodes.push('M15_STRUCTURE_UNAVAILABLE');
      return result;
    }
    if (hourly.regime === 'COMPLEX' || fifteen.regime === 'COMPLEX') {
      result.reasonCodes.push('MULTI_TF_STRUCTURE_COMPLEX');
      return result;
    }

    // A trade must be taken at a real boundary on BOTH timeframes. Being merely
    // bullish/bearish on 5m or sitting outside either channel is never sufficient.
    const longAtBothEdges = hourly.location === 'LOWER_EDGE' && fifteen.location === 'LOWER_EDGE';
    const shortAtBothEdges = hourly.location === 'UPPER_EDGE' && fifteen.location === 'UPPER_EDGE';

    if (hourly.regime === 'RANGE') {
      if (fifteen.regime !== 'RANGE') {
        result.reasonCodes.push('H1_RANGE_M15_NOT_RANGE');
        return result;
      }
      if (longAtBothEdges) {
        result.action = 'LONG_RANGE_EDGE'; result.allowedSides = ['LONG'];
        result.reasonCodes.push('H1_M15_RANGE_LOWER_EDGE');
      } else if (shortAtBothEdges) {
        result.action = 'SHORT_RANGE_EDGE'; result.allowedSides = ['SHORT'];
        result.reasonCodes.push('H1_M15_RANGE_UPPER_EDGE');
      } else {
        if (hourly.location === 'BELOW_RANGE' || hourly.location === 'ABOVE_RANGE' ||
            fifteen.location === 'BELOW_RANGE' || fifteen.location === 'ABOVE_RANGE') result.reasonCodes.push('PRICE_OUTSIDE_CONFIRMED_RANGE');
        else result.reasonCodes.push('WAIT_FOR_SAME_RANGE_EDGE_ON_H1_M15');
      }
      return result;
    }

    if (hourly.regime === 'RISING_CHANNEL') {
      if (hourly.direction !== 'UP') { result.reasonCodes.push('H1_RISING_CHANNEL_NOT_CONFIRMED_BY_SWINGS'); return result; }
      if (!['RISING_CHANNEL', 'RANGE'].includes(fifteen.regime)) { result.reasonCodes.push('M15_DIRECTION_CONFLICT_WITH_H1_UP'); return result; }
      if (longAtBothEdges) {
        result.action = 'LONG_PULLBACK_ZONE'; result.allowedSides = ['LONG'];
        result.reasonCodes.push('H1_M15_ALIGNED_LOWER_EDGE');
      } else {
        if (hourly.location === 'BELOW_RANGE' || hourly.location === 'ABOVE_RANGE' ||
            fifteen.location === 'BELOW_RANGE' || fifteen.location === 'ABOVE_RANGE') result.reasonCodes.push('PRICE_OUTSIDE_H1_OR_M15_CHANNEL');
        else result.reasonCodes.push('WAIT_FOR_H1_AND_M15_LOWER_EDGE');
      }
      return result;
    }

    if (hourly.regime === 'FALLING_CHANNEL') {
      if (hourly.direction !== 'DOWN') { result.reasonCodes.push('H1_FALLING_CHANNEL_NOT_CONFIRMED_BY_SWINGS'); return result; }
      if (!['FALLING_CHANNEL', 'RANGE'].includes(fifteen.regime)) { result.reasonCodes.push('M15_DIRECTION_CONFLICT_WITH_H1_DOWN'); return result; }
      if (shortAtBothEdges) {
        result.action = 'SHORT_REJECTION_ZONE'; result.allowedSides = ['SHORT'];
        result.reasonCodes.push('H1_M15_ALIGNED_UPPER_EDGE');
      } else {
        if (hourly.location === 'BELOW_RANGE' || hourly.location === 'ABOVE_RANGE' ||
            fifteen.location === 'BELOW_RANGE' || fifteen.location === 'ABOVE_RANGE') result.reasonCodes.push('PRICE_OUTSIDE_H1_OR_M15_CHANNEL');
        else result.reasonCodes.push('WAIT_FOR_H1_AND_M15_UPPER_EDGE');
      }
      return result;
    }

    result.reasonCodes.push('H1_REGIME_NOT_ACTIONABLE');
    return result;
  }

  function analyseFiveMinuteTrigger(candles, side, fifteen, asOfTime = null) {
    const data = normaliseCandles(candles, 300, asOfTime).slice(-12);
    const result = { status: 'WAIT', side: side || null, confirmed: false, touchFound: false, reasonCodes: [] };
    if (!['LONG', 'SHORT'].includes(side)) { result.reasonCodes.push('NO_STRUCTURAL_SIDE'); return result; }
    if (fifteen.status !== 'STRUCTURE_DETECTED') { result.reasonCodes.push('M15_BOUNDARY_UNAVAILABLE'); return result; }
    if (data.length < 2) { result.reasonCodes.push('INSUFFICIENT_CLOSED_5M_CANDLES'); return result; }

    const latest = data.at(-1), previous = data.at(-2), recent = data.slice(-3);
    const boundary = side === 'LONG' ? Number(fifteen.lower) : Number(fifteen.upper);
    const buffer = Math.max(Number(fifteen.atr) * 0.20, Number(fifteen.width) * 0.04);
    if (!(Number.isFinite(boundary) && boundary > 0 && Number.isFinite(buffer) && buffer > 0)) {
      result.reasonCodes.push('INVALID_M15_BOUNDARY'); return result;
    }
    const touches = recent.map((c, i) => ({ c, i })).filter(({ c }) => side === 'LONG'
      ? c.low <= boundary + buffer && c.close >= boundary - buffer
      : c.high >= boundary - buffer && c.close <= boundary + buffer);
    result.latestClosedCandleTime = latest.time;
    result.boundary = round(boundary);
    result.touchBuffer = round(buffer);
    result.touchCandles = touches.length;
    result.touchFound = touches.length > 0;
    if (!touches.length) { result.reasonCodes.push(side === 'LONG' ? 'WAIT_FOR_LOWER_BOUNDARY_CONTACT' : 'WAIT_FOR_UPPER_BOUNDARY_CONTACT'); return result; }

    const range = Math.max(latest.high - latest.low, 1e-12);
    const body = Math.abs(latest.close - latest.open);
    const closePosition = (latest.close - latest.low) / range;
    const lowerWick = Math.min(latest.open, latest.close) - latest.low;
    const upperWick = latest.high - Math.max(latest.open, latest.close);
    const touchedEarlier = touches.some(({ c }) => c.time < latest.time);
    let confirmed = false;

    if (side === 'LONG') {
      const bullish = latest.close > latest.open;
      const rejection = closePosition >= 0.65 && lowerWick >= body * 0.35;
      const followThrough = latest.close > previous.close && (!touchedEarlier || latest.close > previous.high);
      const reclaimed = latest.close >= boundary;
      confirmed = bullish && rejection && followThrough && reclaimed;
      if (!bullish) result.reasonCodes.push('5M_CANDLE_NOT_BULLISH');
      if (!rejection) result.reasonCodes.push('5M_LOWER_WICK_REJECTION_NOT_CONFIRMED');
      if (!followThrough) result.reasonCodes.push('5M_BULLISH_FOLLOW_THROUGH_MISSING');
      if (!reclaimed) result.reasonCodes.push('5M_SUPPORT_NOT_RECLAIMED');
    } else {
      const bearish = latest.close < latest.open;
      const rejection = closePosition <= 0.35 && upperWick >= body * 0.35;
      const followThrough = latest.close < previous.close && (!touchedEarlier || latest.close < previous.low);
      const reclaimed = latest.close <= boundary;
      confirmed = bearish && rejection && followThrough && reclaimed;
      if (!bearish) result.reasonCodes.push('5M_CANDLE_NOT_BEARISH');
      if (!rejection) result.reasonCodes.push('5M_UPPER_WICK_REJECTION_NOT_CONFIRMED');
      if (!followThrough) result.reasonCodes.push('5M_BEARISH_FOLLOW_THROUGH_MISSING');
      if (!reclaimed) result.reasonCodes.push('5M_RESISTANCE_NOT_REJECTED');
    }
    result.confirmed = confirmed;
    result.status = confirmed ? 'REACTION_CONFIRMED' : 'WAIT';
    if (confirmed) result.reasonCodes = [side === 'LONG' ? '5M_BULLISH_REJECTION_CONFIRMED' : '5M_BEARISH_REJECTION_CONFIRMED'];
    return result;
  }

  function makeCandidate(advisory, fiveMinuteTrigger) {
    const candidate = { action: 'WAIT', side: null, confirmed: false, mode: MODE, reasonCodes: [] };
    if (!advisory.allowedSides.length) {
      candidate.reasonCodes.push(...(advisory.reasonCodes || ['STRUCTURE_NOT_ACTIONABLE']));
      return candidate;
    }
    const side = advisory.allowedSides[0];
    candidate.side = side;
    if (fiveMinuteTrigger.confirmed && fiveMinuteTrigger.side === side) {
      candidate.action = 'STRUCTURAL_ENTRY_CANDIDATE';
      candidate.confirmed = true;
      candidate.reasonCodes.push('M15_LOCATION_AND_5M_REACTION_CONFIRMED');
    } else {
      candidate.reasonCodes.push('WAIT_FOR_5M_REACTION');
      candidate.reasonCodes.push(...(fiveMinuteTrigger.reasonCodes || []));
    }
    return candidate;
  }

  function authorizeSignal(snapshot, side) {
    const result = { authorized: false, side: side || null, reasonCodes: [] };
    if (!snapshot) { result.reasonCodes.push('STRUCTURE_SNAPSHOT_MISSING'); return result; }
    if (!['LONG', 'SHORT'].includes(side)) { result.reasonCodes.push('SIGNAL_SIDE_WAIT'); return result; }
    const candidate = snapshot.candidate || {};
    const trigger = snapshot.fiveMinuteTrigger || {};
    if (candidate.action !== 'STRUCTURAL_ENTRY_CANDIDATE' || candidate.confirmed !== true) {
      result.reasonCodes.push('STRUCTURAL_CANDIDATE_NOT_CONFIRMED');
      result.reasonCodes.push(...(candidate.reasonCodes || []));
      return result;
    }
    if (candidate.side !== side) { result.reasonCodes.push('VARIANT_C_STRUCTURE_SIDE_MISMATCH'); return result; }
    if (trigger.confirmed !== true || trigger.side !== side) { result.reasonCodes.push('5M_REACTION_NOT_CONFIRMED'); return result; }
    const h1 = snapshot.higherTimeframe || {}, m15 = snapshot.fifteenMinute || {};
    if (h1.status !== 'STRUCTURE_DETECTED' || m15.status !== 'STRUCTURE_DETECTED') {
      result.reasonCodes.push('H1_M15_STRUCTURE_NOT_CONFIRMED'); return result;
    }
    if (side === 'LONG' && (h1.location !== 'LOWER_EDGE' || m15.location !== 'LOWER_EDGE')) {
      result.reasonCodes.push('LONG_NOT_AT_BOTH_LOWER_EDGES'); return result;
    }
    if (side === 'SHORT' && (h1.location !== 'UPPER_EDGE' || m15.location !== 'UPPER_EDGE')) {
      result.reasonCodes.push('SHORT_NOT_AT_BOTH_UPPER_EDGES'); return result;
    }
    result.authorized = true;
    result.reasonCodes.push('H1_M15_EDGE_AND_5M_REACTION_CONFIRMED');
    return result;
  }

  function advanceConfirmedPersistence(state, candle, side, strictSide, spreadOK, required = 3, intervalMs = 300000) {
    const previous = state && typeof state === 'object' ? state : { side: 'WAIT', count: 0, armed: false, lastClosed: 0 };
    const next = { side: previous.side || 'WAIT', count: Number(previous.count) || 0, armed: previous.armed === true, lastClosed: Number(previous.lastClosed) || 0 };
    if (!candle || candle.confirm !== true) return next;
    const timestamp = Number(candle.start ?? candle.time);
    if (!Number.isFinite(timestamp) || timestamp <= next.lastClosed) return next;
    const consecutive = next.lastClosed > 0 && timestamp - next.lastClosed === intervalMs;
    if (strictSide && spreadOK && (side === 'LONG' || side === 'SHORT')) {
      if (next.side === side && consecutive) next.count = Math.min(required, next.count + 1);
      else { next.side = side; next.count = 1; next.armed = false; }
      if (next.count >= required) next.armed = true;
    } else {
      next.side = 'WAIT'; next.count = 0; next.armed = false;
    }
    next.lastClosed = timestamp;
    return next;
  }

  function round(value) { return Number.isFinite(value) ? Number(value.toFixed(8)) : null; }

  function analyze(candles1h, candles15m, referencePrice, asOfTime = null, candles5m = []) {
    const h1 = normaliseCandles(candles1h, 3600, asOfTime);
    const m15 = normaliseCandles(candles15m, 900, asOfTime);
    const m5 = normaliseCandles(candles5m, 300, asOfTime);
    const hourlyTrend = trendFromHourly(h1);
    const hourlyStructure = analyseHourlyStructure(h1, referencePrice, asOfTime);
    const hourly = { ...hourlyTrend, ...hourlyStructure, timeframe: TF_1H,
      direction: hourlyTrend.direction, trendStatus: hourlyTrend.status,
      sampleCandles: h1.length, lastClosedCandleTime: h1.at(-1)?.time ?? null };
    const fifteen = analyseFifteenMinute(m15, referencePrice, asOfTime);
    const advisory = makeAdvisory(hourly, fifteen);
    const side = advisory.allowedSides[0] || null;
    const fiveMinuteTrigger = analyseFiveMinuteTrigger(m5, side, fifteen, asOfTime);
    const candidate = makeCandidate(advisory, fiveMinuteTrigger);
    const snapshot = {
      schema: 'xrp-quant-structure-diagnostics/v3', engineVersion: VERSION, mode: MODE,
      ready: hourly.status === 'STRUCTURE_DETECTED' && fifteen.status === 'STRUCTURE_DETECTED',
      higherTimeframe: hourly, fifteenMinute: fifteen, advisory, fiveMinuteTrigger, candidate,
      dataQuality: {
        confirmed1hCandles: h1.length, confirmed15mCandles: m15.length, confirmed5mCandles: m5.length,
        unconfirmedCandlesExcluded: true, futureCandlesExcluded: true,
        decisionTime: asOfTime === null ? null : asSeconds(asOfTime)
      }
    };
    snapshot.authorization = { LONG: authorizeSignal(snapshot, 'LONG'), SHORT: authorizeSignal(snapshot, 'SHORT') };
    return snapshot;
  }

  root.EntryEngine = Object.freeze({ analyze, normaliseCandles, pivots, authorizeSignal, advanceConfirmedPersistence, version: VERSION, mode: MODE });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.EntryEngine;
})(typeof window !== 'undefined' ? window : globalThis);
