/* XRP Quant Terminal — Cockpit Core v0.9.3
 * Local-only IndexedDB event journal, operator feedback, and leverage-aware risk gate.
 * No exchange private API, no order routing, no live strategy mutation.
 */
(function (root) {
  'use strict';

  const DB_NAME = 'xrpQuantCockpitDB';
  const DB_VERSION = 2;
  const EVENT_STORE = 'events';
  const FEEDBACK_STORE = 'feedback';
  const STRUCTURE_STORE = 'operatorStructures';
  const EVENT_FALLBACK_KEY = 'xrpQuantCockpitEventsV091';
  const FEEDBACK_FALLBACK_KEY = 'xrpQuantCockpitFeedbackV091';
  const STRUCTURE_FALLBACK_KEY = 'xrpQuantOperatorStructuresV093';
  let dbPromise = null;
  let storageMode = 'INDEXED_DB';
  let sessionContext = { buildVersion: 'UNKNOWN', sessionId: null, sessionDate: null, sessionStartedAt: null };
  const SEED_SUPPRESSED_KEY = 'xrpQuantFeedbackSeedSuppressed';

  function setSessionContext(context) {
    sessionContext = {
      buildVersion: String(context?.buildVersion || 'UNKNOWN'),
      sessionId: context?.sessionId ? String(context.sessionId) : null,
      sessionDate: context?.sessionDate ? String(context.sessionDate) : null,
      sessionStartedAt: Number(context?.sessionStartedAt) || null
    };
    return { ...sessionContext };
  }

  function sessionFields() { return { ...sessionContext }; }

  function makeId(prefix) {
    let token;
    try {
      token = root.crypto && typeof root.crypto.randomUUID === 'function'
        ? root.crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    } catch (_) {
      token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    }
    return `${prefix}-${token}`;
  }

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!root.indexedDB) return reject(new Error('IndexedDB non disponibile'));
      const request = root.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(EVENT_STORE)) {
          const events = db.createObjectStore(EVENT_STORE, { keyPath: 'eventId' });
          events.createIndex('createdAt', 'createdAt', { unique: false });
          events.createIndex('eventType', 'eventType', { unique: false });
        }
        if (!db.objectStoreNames.contains(FEEDBACK_STORE)) {
          const feedback = db.createObjectStore(FEEDBACK_STORE, { keyPath: 'feedbackId' });
          feedback.createIndex('createdAt', 'createdAt', { unique: false });
          feedback.createIndex('eventId', 'eventId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STRUCTURE_STORE)) {
          const structures = db.createObjectStore(STRUCTURE_STORE, { keyPath: 'annotationId' });
          structures.createIndex('receivedAt', 'receivedAt', { unique: false });
          structures.createIndex('trainingStatus', 'trainingStatus', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Apertura IndexedDB fallita'));
      request.onblocked = () => reject(new Error('IndexedDB bloccato da un’altra versione aperta'));
    });
    return dbPromise;
  }

  function fallbackRead(key) {
    try {
      const value = JSON.parse(root.localStorage.getItem(key) || '[]');
      return Array.isArray(value) ? value : [];
    } catch (_) { return []; }
  }

  function fallbackWrite(key, value, max) {
    try {
      root.localStorage.setItem(key, JSON.stringify(value.slice(-max)));
      storageMode = 'LOCAL_FALLBACK';
      return true;
    } catch (_) {
      storageMode = 'STORAGE_ERROR';
      return false;
    }
  }

  async function putRecord(storeName, record, fallbackKey, max) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(record);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error('Scrittura IndexedDB fallita'));
        tx.onabort = () => reject(tx.error || new Error('Transazione IndexedDB annullata'));
      });
      storageMode = 'INDEXED_DB';
      return true;
    } catch (error) {
      const list = fallbackRead(fallbackKey).filter(x =>
        (x.eventId || x.feedbackId || x.annotationId) !== (record.eventId || record.feedbackId || record.annotationId));
      list.push(record);
      if (!fallbackWrite(fallbackKey, list, max)) throw error;
      return true;
    }
  }

  async function getAllRecords(storeName, fallbackKey) {
    try {
      const db = await openDB();
      const records = await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const request = tx.objectStore(storeName).getAll();
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error || new Error('Lettura IndexedDB fallita'));
      });
      storageMode = 'INDEXED_DB';
      return records;
    } catch (_) {
      storageMode = 'LOCAL_FALLBACK';
      return fallbackRead(fallbackKey);
    }
  }

  async function logEvent(event) {
    const record = {
      schemaVersion: 1,
      eventId: event.eventId || makeId('EVT'),
      createdAt: Number(event.createdAt) || Date.now(),
      eventType: event.eventType || 'UNCLASSIFIED',
      source: event.source || 'xrp-quant-terminal',
      engineVersion: event.engineVersion || '0.9.3-trade-cockpit',
      ...sessionFields(),
      ...event,
      buildVersion: event.buildVersion || sessionContext.buildVersion,
      sessionId: event.sessionId || sessionContext.sessionId,
      sessionDate: event.sessionDate || sessionContext.sessionDate,
      sessionStartedAt: event.sessionStartedAt || sessionContext.sessionStartedAt
    };
    await putRecord(EVENT_STORE, record, EVENT_FALLBACK_KEY, 10000);
    return record;
  }

  async function saveFeedback(feedback) {
    const record = {
      schemaVersion: 1,
      feedbackId: feedback.feedbackId || makeId('FB'),
      createdAt: Number(feedback.createdAt) || Date.now(),
      status: feedback.status || 'PENDING_VALIDATION',
      validationMode: 'OFFLINE_ONLY',
      ...sessionFields(),
      ...feedback,
      buildVersion: feedback.buildVersion || sessionContext.buildVersion,
      sessionId: feedback.sessionId || sessionContext.sessionId,
      sessionDate: feedback.sessionDate || sessionContext.sessionDate,
      sessionStartedAt: feedback.sessionStartedAt || sessionContext.sessionStartedAt
    };
    await putRecord(FEEDBACK_STORE, record, FEEDBACK_FALLBACK_KEY, 5000);
    await logEvent({
      eventType: 'OPERATOR_FEEDBACK',
      feedbackId: record.feedbackId,
      linkedEventId: record.eventId || null,
      category: record.category,
      label: record.label,
      rationale: record.rationale,
      expectedAction: record.expectedAction,
      status: record.status
    });
    return record;
  }

  async function seedInitialFeedback() {
    try { if (root.localStorage?.getItem(SEED_SUPPRESSED_KEY) === '1') return false; } catch (_) {}
    const all = await getAllRecords(FEEDBACK_STORE, FEEDBACK_FALLBACK_KEY);
    if (all.some(x => x.feedbackId === 'FB-000001')) return false;
    await putRecord(FEEDBACK_STORE, {
      schemaVersion: 1,
      feedbackId: 'FB-000001',
      createdAt: Date.now(),
      eventId: null,
      source: 'conversation_seed',
      category: 'entry_location',
      label: 'LONG_TOO_CLOSE_TO_UPPER_EDGE',
      rationale: 'Prezzo troppo vicino al bordo superiore; attendere pullback verso il supporto.',
      expectedAction: 'WAIT_FOR_SUPPORT_PULLBACK',
      status: 'PENDING_VALIDATION',
      validationMode: 'OFFLINE_ONLY',
      validationNote: 'Esempio iniziale non ancora collegato a uno snapshot di mercato specifico.'
    }, FEEDBACK_FALLBACK_KEY, 5000);
    return true;
  }

  async function recentEvents(limit = 50) {
    try {
      const db = await openDB();
      const records = await new Promise((resolve, reject) => {
        const tx = db.transaction(EVENT_STORE, 'readonly');
        const index = tx.objectStore(EVENT_STORE).index('createdAt');
        const result = [];
        const request = index.openCursor(null, 'prev');
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor || result.length >= limit) return resolve(result);
          result.push(cursor.value);
          cursor.continue();
        };
        request.onerror = () => reject(request.error || new Error('Lettura eventi recenti fallita'));
      });
      storageMode = 'INDEXED_DB';
      return records;
    } catch (_) {
      storageMode = 'LOCAL_FALLBACK';
      return fallbackRead(EVENT_FALLBACK_KEY).sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
    }
  }

  async function recordCounts() {
    try {
      const db = await openDB();
      const [events, feedback] = await new Promise((resolve, reject) => {
        const tx = db.transaction([EVENT_STORE, FEEDBACK_STORE], 'readonly');
        const eventReq = tx.objectStore(EVENT_STORE).count();
        const feedbackReq = tx.objectStore(FEEDBACK_STORE).count();
        let a, b;
        const done = () => { if (a !== undefined && b !== undefined) resolve([a, b]); };
        eventReq.onsuccess = () => { a = eventReq.result; done(); };
        feedbackReq.onsuccess = () => { b = feedbackReq.result; done(); };
        eventReq.onerror = feedbackReq.onerror = () => reject(tx.error || new Error('Conteggio audit fallito'));
      });
      storageMode = 'INDEXED_DB';
      return { events, feedback };
    } catch (_) {
      storageMode = 'LOCAL_FALLBACK';
      return { events: fallbackRead(EVENT_FALLBACK_KEY).length, feedback: fallbackRead(FEEDBACK_FALLBACK_KEY).length };
    }
  }

  async function allEvents() {
    const all = await getAllRecords(EVENT_STORE, EVENT_FALLBACK_KEY);
    return all.sort((a, b) => a.createdAt - b.createdAt);
  }

  async function allFeedback() {
    const all = await getAllRecords(FEEDBACK_STORE, FEEDBACK_FALLBACK_KEY);
    return all.sort((a, b) => b.createdAt - a.createdAt);
  }

  function validateOperatorStructure(annotation) {
    if (!annotation || typeof annotation !== 'object') return false;
    if (!annotation.annotation_id || annotation.symbol !== 'XRPUSDT' || annotation.category !== 'linear') return false;
    if (!['ENTRY_MARKER', 'TRENDLINE', 'HORIZONTAL_LEVEL'].includes(annotation.type)) return false;
    if (!['1', '5', '15', '60'].includes(String(annotation.timeframe))) return false;
    if (annotation.execution_authorized !== false || !Array.isArray(annotation.anchors)) return false;
    const expected = annotation.type === 'TRENDLINE' ? 2 : 1;
    if (annotation.anchors.length !== expected) return false;
    if (annotation.type === 'ENTRY_MARKER' && !['LONG', 'SHORT'].includes(annotation.side)) return false;
    return annotation.anchors.every(point => Number.isFinite(Number(point.time)) && Number(point.price) > 0);
  }

  async function getStructureRecord(annotationId) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STRUCTURE_STORE, 'readonly');
        const request = tx.objectStore(STRUCTURE_STORE).get(annotationId);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error || new Error('Lettura struttura operatore fallita'));
      });
    } catch (_) {
      return fallbackRead(STRUCTURE_FALLBACK_KEY).find(x => x.annotationId === annotationId) || null;
    }
  }

  async function registerOperatorStructure(annotation) {
    if (!validateOperatorStructure(annotation)) throw new Error('Annotazione non valida o execution_authorized diverso da false');
    const existing = await getStructureRecord(annotation.annotation_id);
    if (existing) return existing;
    const record = {
      schemaVersion: 1,
      annotationId: annotation.annotation_id,
      receivedAt: Date.now(),
      ...sessionFields(),
      symbol: annotation.symbol,
      category: annotation.category,
      timeframe: String(annotation.timeframe),
      structureType: annotation.type,
      side: annotation.side || null,
      role: annotation.role || 'reference',
      anchors: annotation.anchors.map(p => ({ time: Number(p.time), timeIso: p.time_iso || new Date(Number(p.time) * 1000).toISOString(), price: Number(p.price), candle: p.candle || null })),
      note: String(annotation.note || '').slice(0, 500),
      source: 'OPERATOR_CHART_ANNOTATION',
      machineStatus: 'RECEIVED_CONTEXT',
      trainingStatus: 'PENDING_OPERATOR_APPROVAL',
      trainingMode: 'OFFLINE_VALIDATION_ONLY',
      execution_authorized: false,
      liveStrategyMutation: false
    };
    await putRecord(STRUCTURE_STORE, record, STRUCTURE_FALLBACK_KEY, 5000);
    await logEvent({
      eventType: 'OPERATOR_STRUCTURE_CONTEXT_RECEIVED',
      annotationId: record.annotationId,
      symbol: record.symbol,
      timeframe: record.timeframe,
      structureType: record.structureType,
      role: record.role,
      anchors: record.anchors,
      note: record.note,
      trainingStatus: record.trainingStatus,
      execution_authorized: false,
      liveStrategyMutation: false,
      reason: 'Annotazione operatore registrata come contesto; non modifica la strategia live.'
    });
    return record;
  }

  async function approveOperatorStructure(annotationId) {
    const record = await getStructureRecord(annotationId);
    if (!record) throw new Error('Prima invia il disegno alla macchina.');
    if (record.trainingStatus === 'EXCLUDED') throw new Error('Annotazione esclusa dall’apprendimento.');
    record.trainingStatus = 'APPROVED_FOR_OFFLINE_VALIDATION';
    record.approvedAt = Date.now();
    record.trainingMode = 'OFFLINE_VALIDATION_ONLY';
    record.liveStrategyMutation = false;
    await putRecord(STRUCTURE_STORE, record, STRUCTURE_FALLBACK_KEY, 5000);
    await logEvent({
      eventType: 'OPERATOR_STRUCTURE_APPROVED_FOR_OFFLINE_VALIDATION',
      annotationId,
      structureType: record.structureType,
      timeframe: record.timeframe,
      trainingStatus: record.trainingStatus,
      liveStrategyMutation: false,
      reason: 'Consenso esplicito dell’operatore per valutazione/replay offline; nessun apprendimento live.'
    });
    return record;
  }

  async function excludeOperatorStructure(annotationId) {
    const record = await getStructureRecord(annotationId);
    if (!record) throw new Error('Disegno non ancora inviato alla macchina.');
    record.trainingStatus = 'EXCLUDED';
    record.excludedAt = Date.now();
    record.liveStrategyMutation = false;
    await putRecord(STRUCTURE_STORE, record, STRUCTURE_FALLBACK_KEY, 5000);
    await logEvent({ eventType: 'OPERATOR_STRUCTURE_EXCLUDED_FROM_TRAINING', annotationId, trainingStatus: 'EXCLUDED', liveStrategyMutation: false });
    return record;
  }

  async function allOperatorStructures() {
    const all = await getAllRecords(STRUCTURE_STORE, STRUCTURE_FALLBACK_KEY);
    return all.sort((a, b) => b.receivedAt - a.receivedAt);
  }

  function evaluateManualTradePlan(input) {
    // Manual operator trades are deliberately permissive for offline education.
    // Only valid side, positive entry/margin/leverage and a correctly oriented mandatory SL are required.
    const side = String(input.side || '').toUpperCase();
    const entry = Number(input.entry), stop = Number(input.stop);
    const margin = Number(input.marginUsdt), leverage = Number(input.leverage);
    const target = Number(input.target);
    const directionValid = side === 'LONG' ? stop < entry : side === 'SHORT' ? stop > entry : false;
    const stopDistancePct = entry > 0 ? Math.abs(entry - stop) / entry * 100 : NaN;
    const targetDistancePct = entry > 0 && target > 0 ? Math.abs(entry - target) / entry * 100 : null;
    const notionalUsdt = margin * leverage;
    const quantityXrp = entry > 0 ? notionalUsdt / entry : NaN;
    const estimatedStopLossUsdt = notionalUsdt * stopDistancePct / 100;
    const rewardRiskNet = targetDistancePct !== null && stopDistancePct > 0 ? targetDistancePct / stopDistancePct : null;
    const valid = directionValid && entry > 0 && margin > 0 && leverage > 0 && Number.isFinite(leverage) &&
      Number.isFinite(notionalUsdt) && notionalUsdt > 0 && Number.isFinite(stopDistancePct) && stopDistancePct > 0;
    return {
      accepted: valid,
      reason: valid ? 'MANUAL_PAPER_TRADE_OPERATOR_ACCEPTED' : 'MANUAL_REQUIRES_VALID_ENTRY_MARGIN_LEVERAGE_AND_STOP',
      side, entry, stop, target: target > 0 ? target : null, marginUsdt: margin, leverage,
      notionalUsdt, quantityXrp, stopDistancePct, targetDistancePct,
      estimatedStopLossUsdt, riskOnMarginPct: stopDistancePct * leverage,
      riskBudgetUsdt: null, riskCapPct: null, totalCostBps: null,
      rewardRiskNet, volatilityCap: null, leverageCapByVolatility: null,
      liquidationCheck: 'NOT_VERIFIED_CROSS_MARGIN', executionMode: 'PAPER_ONLY'
    };
  }

  function riskCapForLeverage(leverage) {
    if (leverage <= 30) return 20;
    if (leverage <= 60) return 30;
    return 40;
  }

  function volatilityLeverageCap(atrPct) {
    if (!Number.isFinite(atrPct) || atrPct < 0) return 0;
    if (atrPct <= 0.20) return 100;
    if (atrPct <= 0.35) return 70;
    if (atrPct <= 0.50) return 30;
    return 10;
  }

  function volatilityRiskFactor(atrPct) {
    if (!Number.isFinite(atrPct) || atrPct < 0) return 0;
    if (atrPct > 0.50) return 0.50;
    if (atrPct > 0.35) return 0.75;
    return 1.00;
  }

  function computeLeveragePlan(input) {
    const equity = Number(input.equity);
    const entry = Number(input.entry);
    const stopDistancePct = Number(input.stopDistancePct);
    const atrPct = Number(input.atrPct);
    const requested = Number(input.requestedLeverage);
    const spreadBps = Number(input.spreadBps);
    const slippagePerSideBps = Number(input.slippagePerSideBps);
    const fundingBufferBps = Number(input.fundingBufferBps);
    const feePerSideBps = input.feeType === 'maker' ? 2.0 : 5.5;

    const base = {
      accepted: false,
      reason: 'INVALID_INPUT',
      requestedLeverage: requested,
      selectedLeverage: null,
      leverageCapByVolatility: volatilityLeverageCap(atrPct),
      riskCapPct: null,
      stopDistancePct,
      atrPct,
      volatilityFactor: volatilityRiskFactor(atrPct),
      feeRoundTripBps: feePerSideBps * 2,
      slippageRoundTripBps: Number.isFinite(slippagePerSideBps) ? slippagePerSideBps * 2 : null,
      spreadBps: Number.isFinite(spreadBps) ? spreadBps : null,
      fundingBufferBps: Number.isFinite(fundingBufferBps) ? fundingBufferBps : null,
      totalCostBps: null,
      totalLossPctNotional: null,
      riskOnPositionMarginPct: null,
      riskBudgetUsdt: null,
      positionMarginUsdt: null,
      notionalUsdt: null,
      estimatedLossUsdt: null,
      contractMinimums: 'NOT_VERIFIED',
      liquidationCheck: 'NOT_VERIFIED_CROSS_MARGIN'
    };

    if (!(equity > 0) || !(entry > 0) || !(stopDistancePct > 0) ||
        !(requested >= 10 && requested <= 100) || !Number.isFinite(atrPct)) {
      return { ...base, reason: 'MISSING_OR_INVALID_RISK_INPUT' };
    }
    if (![spreadBps, slippagePerSideBps, fundingBufferBps].every(Number.isFinite) ||
        spreadBps < 0 || slippagePerSideBps < 0 || fundingBufferBps < 0) {
      return { ...base, reason: 'COST_INPUT_UNAVAILABLE' };
    }
    if (spreadBps > 15) {
      return { ...base, reason: 'SPREAD_TOO_WIDE', spreadBps, leverageCapByVolatility: volatilityLeverageCap(atrPct) };
    }

    const agentAllocation = equity * 0.25;
    const volatilityFactor = volatilityRiskFactor(atrPct);
    const riskBudgetUsdt = agentAllocation * 0.01 * volatilityFactor;
    const totalCostBps = feePerSideBps * 2 + slippagePerSideBps * 2 + spreadBps + fundingBufferBps;
    const totalLossPctNotional = stopDistancePct + totalCostBps / 100;
    const volCap = volatilityLeverageCap(atrPct);
    const levels = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10]
      .filter(level => level <= Math.min(requested, volCap));

    let selected = null;
    let riskOnPositionMarginPct = null;
    let riskCapPct = null;
    for (const level of levels) {
      const riskPct = totalLossPctNotional * level;
      const cap = riskCapForLeverage(level);
      if (riskPct <= cap) {
        selected = level;
        riskOnPositionMarginPct = riskPct;
        riskCapPct = cap;
        break;
      }
    }
    if (selected === null) {
      return {
        ...base,
        reason: 'STOP_TOO_WIDE_FOR_LEVERAGE_RISK_CAP',
        leverageCapByVolatility: volCap,
        totalCostBps,
        totalLossPctNotional,
        riskBudgetUsdt,
        agentAllocationUsdt: agentAllocation
      };
    }

    // Fixed sizing: every BOT entry consumes exactly 25% of equity as margin.
    // The caller enforces a maximum aggregate active margin of 50% (two tranches).
    const requiredMarginUsdt = agentAllocation;
    const positionMarginUsdt = agentAllocation;
    const notionalUsdt = positionMarginUsdt * selected;
    const estimatedLossUsdt = notionalUsdt * totalLossPctNotional / 100;
    const actualRiskOnMarginPct = estimatedLossUsdt / positionMarginUsdt * 100;
    return {
      ...base,
      accepted: true,
      reason: selected < requested ? 'LEVERAGE_REDUCED_BY_VOLATILITY_OR_RISK' : 'RISK_GATE_PASSED',
      selectedLeverage: selected,
      riskCapPct,
      leverageCapByVolatility: volCap,
      volatilityFactor,
      feeRoundTripBps: feePerSideBps * 2,
      slippageRoundTripBps: slippagePerSideBps * 2,
      spreadBps,
      fundingBufferBps,
      totalCostBps,
      totalLossPctNotional,
      riskOnPositionMarginPct: actualRiskOnMarginPct,
      requiredMarginUsdt,
      riskBudgetUsdt,
      positionMarginUsdt,
      notionalUsdt,
      estimatedLossUsdt,
      agentAllocationUsdt: agentAllocation,
      quantityXrp: notionalUsdt / entry,
      requestedLeverage: requested,
      selectedLeverage: selected
    };
  }

  async function clearAllRecords() {
    const [events, feedback, structures] = await Promise.all([allEvents(), allFeedback(), allOperatorStructures()]);
    const counts = { events: events.length, feedback: feedback.length, structures: structures.length };
    if (root.indexedDB) {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction([EVENT_STORE, FEEDBACK_STORE, STRUCTURE_STORE], 'readwrite');
        tx.objectStore(EVENT_STORE).clear();
        tx.objectStore(FEEDBACK_STORE).clear();
        tx.objectStore(STRUCTURE_STORE).clear();
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error('Cancellazione IndexedDB fallita'));
        tx.onabort = () => reject(tx.error || new Error('Cancellazione IndexedDB annullata'));
      });
      storageMode = 'INDEXED_DB';
    } else {
      storageMode = 'LOCAL_FALLBACK';
    }
    for (const key of [EVENT_FALLBACK_KEY, FEEDBACK_FALLBACK_KEY, STRUCTURE_FALLBACK_KEY]) {
      try { root.localStorage?.removeItem(key); } catch (error) { throw new Error('Cancellazione archivio locale fallita: ' + error.message); }
    }
    try { root.localStorage?.setItem(SEED_SUPPRESSED_KEY, '1'); } catch (_) {}
    return { ...counts, storageMode, seedFeedbackSuppressed: true };
  }

  async function exportJSONL(options = {}) {
    const [events, feedback, structures] = await Promise.all([allEvents(), allFeedback(), allOperatorStructures()]);
    const sessionId = options?.sessionId ? String(options.sessionId) : null;
    const eventRows = sessionId ? events.filter(item => item.sessionId === sessionId) : events;
    const feedbackRows = sessionId ? feedback.filter(item => item.sessionId === sessionId) : feedback;
    const structureRows = sessionId ? structures.filter(item => item.sessionId === sessionId) : structures;
    const lines = [];
    for (const event of eventRows) lines.push(JSON.stringify({ recordType: 'EVENT', ...event }));
    for (const item of feedbackRows) lines.push(JSON.stringify({ recordType: 'FEEDBACK', ...item }));
    for (const item of structureRows) lines.push(JSON.stringify({ recordType: 'OPERATOR_STRUCTURE', ...item }));
    return lines.join('\n') + (lines.length ? '\n' : '');
  }

  root.CockpitCore = {
    makeId,
    setSessionContext,
    clearAllRecords,
    logEvent,
    saveFeedback,
    seedInitialFeedback,
    recentEvents,
    recordCounts,
    allEvents,
    allFeedback,
    allOperatorStructures,
    registerOperatorStructure,
    approveOperatorStructure,
    excludeOperatorStructure,
    validateOperatorStructure,
    evaluateManualTradePlan,
    exportJSONL,
    computeLeveragePlan,
    riskCapForLeverage,
    volatilityLeverageCap,
    volatilityRiskFactor,
    getStorageMode: () => storageMode
  };
})(window);
