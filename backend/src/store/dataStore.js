import crypto from 'crypto';
import { isMongoConnected } from '../config/db.js';
import { ASSIGNMENT_BASELINE, FAILURE_MODES } from '../config/constants.js';
import { RequestModel } from '../models/Request.js';
import { AgentLogModel } from '../models/AgentLog.js';
import { FailureModel } from '../models/Failure.js';
import { AlertModel } from '../models/Alert.js';
import { MetricsModel } from '../models/Metrics.js';

function genId(prefix) {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function createInitialDemoState() {
  const now = Date.now();
  const seededRequests = [
    {
      requestId: 'REQ-1001',
      customer: 'ABC Logistics',
      containerNumber: 'CONT-1024',
      containerType: '40ft',
      cargo: 'Electronics',
      origin: 'Mumbai',
      destination: 'Singapore',
      amendment: 'Change container from 20ft to 40ft.',
      mode: 'controlled',
      injectedFailure: 'NONE',
      status: 'completed',
      handoffs: 4,
      tokenUsage: 17420,
      aiSource: 'demo-seeded',
      isDemoGenerated: true,
      canonicalState: {
        version: 2,
        containerNumber: 'CONT-1024',
        containerType: '40ft',
        cargo: 'Electronics',
        origin: 'Mumbai',
        destination: 'Singapore',
        estimatedCostINR: 142500,
        vesselName: 'MV Sindhu Meridian',
        dangerousGoodsFlag: false,
      },
      checklist: {
        intakeCompleted: true,
        pricingCompleted: true,
        capacityCompleted: true,
        complianceCompleted: true,
        supervisorValidated: true,
      },
      errors: [],
      finalSummary: 'Amendment approved: 20ft -> 40ft Electronics Mumbai to Singapore.',
      createdAt: new Date(now - 3600 * 1000 * 3).toISOString(),
    },
    {
      requestId: 'REQ-1002',
      customer: 'Meridian Petrochem',
      containerNumber: 'CONT-2088',
      containerType: '20ft',
      cargo: 'Industrial Solvents (DG)',
      origin: 'Nhava Sheva',
      destination: 'Rotterdam',
      amendment: 'Expedite slot and update cargo weight to 18.4 MT.',
      mode: 'original',
      injectedFailure: 'PREMATURE_TERMINATION',
      status: 'failed',
      handoffs: 3,
      tokenUsage: 39800,
      aiSource: 'demo-seeded',
      isDemoGenerated: true,
      canonicalState: {
        version: 1,
        containerNumber: 'CONT-2088',
        containerType: '20ft',
        cargo: 'Industrial Solvents (DG)',
        origin: 'Nhava Sheva',
        destination: 'Rotterdam',
        dangerousGoodsFlag: true,
      },
      checklist: {
        intakeCompleted: true,
        pricingCompleted: true,
        capacityCompleted: true,
        complianceCompleted: false,
        supervisorValidated: false,
      },
      errors: ['Premature termination: Compliance check skipped before final approval'],
      finalSummary: 'Flagged by failure detector: Premature Termination (F6).',
      createdAt: new Date(now - 3600 * 1000 * 2).toISOString(),
    },
    {
      requestId: 'REQ-1003',
      customer: 'Apex Textiles Ltd',
      containerNumber: 'CONT-3142',
      containerType: '40ft-HC',
      cargo: 'Textiles',
      origin: 'Chennai',
      destination: 'Dubai (Jebel Ali)',
      amendment: 'Switch container type from 40ft to 40ft-HC for high-volume cartons.',
      mode: 'original',
      injectedFailure: 'DELEGATION_PING_PONG',
      status: 'failed',
      handoffs: 7,
      tokenUsage: 43200,
      aiSource: 'demo-seeded',
      isDemoGenerated: true,
      canonicalState: {
        version: 1,
        containerNumber: 'CONT-3142',
        containerType: '40ft-HC',
        cargo: 'Textiles',
        origin: 'Chennai',
        destination: 'Dubai (Jebel Ali)',
      },
      checklist: {
        intakeCompleted: true,
        pricingCompleted: false,
        capacityCompleted: false,
        complianceCompleted: false,
        supervisorValidated: false,
      },
      errors: ['Delegation ping-pong detected: 7 hand-offs between Supervisor and Pricing'],
      finalSummary: 'Stalled in delegation loop between Supervisor and Pricing.',
      createdAt: new Date(now - 3600 * 1000 * 1).toISOString(),
    },
  ];

  const seededLogs = [
    {
      logId: 'LOG-5001',
      requestId: 'REQ-1001',
      agentName: 'Intake',
      action: 'write_canonical_state',
      status: 'success',
      message: 'Canonical booking record initialized at v2 (CONT-1024, 40ft, Electronics).',
      tokenUsage: 3200,
      handoffFrom: 'Supervisor',
      handoffTo: 'Intake',
      stateVersion: 2,
      timestamp: new Date(now - 3600 * 1000 * 3).toISOString(),
    },
    {
      logId: 'LOG-5002',
      requestId: 'REQ-1001',
      agentName: 'Pricing',
      action: 'calculate_tariff',
      status: 'success',
      message: 'Calculated amendment delta: ₹142,500 total tariff for 40ft Mumbai -> Singapore.',
      tokenUsage: 4100,
      handoffFrom: 'Supervisor',
      handoffTo: 'Pricing',
      stateVersion: 2,
      timestamp: new Date(now - 3600 * 1000 * 2.95).toISOString(),
    },
    {
      logId: 'LOG-5003',
      requestId: 'REQ-1002',
      agentName: 'Supervisor',
      action: 'validate_completion',
      status: 'error',
      message: 'Supervisor declared task completed while Compliance check was still pending.',
      tokenUsage: 6400,
      handoffFrom: 'Vessel-Capacity',
      handoffTo: 'Supervisor',
      stateVersion: 1,
      timestamp: new Date(now - 3600 * 1000 * 2).toISOString(),
    },
    {
      logId: 'LOG-5004',
      requestId: 'REQ-1003',
      agentName: 'Pricing',
      action: 'handoff_loop',
      status: 'warning',
      message: 'Hand-off #7 returned to Supervisor due to ambiguous container size in free text.',
      tokenUsage: 5900,
      handoffFrom: 'Pricing',
      handoffTo: 'Supervisor',
      stateVersion: 1,
      timestamp: new Date(now - 3600 * 1000 * 1).toISOString(),
    },
  ];

  const seededFailures = [
    {
      failureId: 'FAIL-SEED-01',
      requestId: 'REQ-1002',
      failureType: 'PREMATURE_TERMINATION',
      severity: 'critical',
      description: 'Supervisor declared success before mandatory Compliance dangerous-goods check completed.',
      recommendation: FAILURE_MODES[5].recommendedFix,
      detectionStatus: 'detected',
      source: 'baseline_seed',
      detectedAt: new Date(now - 3600 * 1000 * 2).toISOString(),
      resolved: false,
    },
    {
      failureId: 'FAIL-SEED-02',
      requestId: 'REQ-1003',
      failureType: 'DELEGATION_PING_PONG',
      severity: 'warning',
      description: '7 hand-offs observed between Supervisor and Pricing (threshold: > 3).',
      recommendation: FAILURE_MODES[0].recommendedFix,
      detectionStatus: 'detected',
      source: 'baseline_seed',
      detectedAt: new Date(now - 3600 * 1000 * 1).toISOString(),
      resolved: false,
    },
  ];

  const seededAlerts = [
    {
      alertId: 'ALT-9001',
      requestId: 'REQ-1002',
      alertType: 'PREMATURE_TERMINATION',
      alertName: 'Premature Termination Gate Violation',
      agent: 'Supervisor',
      severity: 'critical',
      message: 'Critical: Workflow terminated without mandatory Compliance step on DG cargo (Industrial Solvents).',
      recommendedAction: 'Enforce code-level completion checklist before Supervisor final approval.',
      timestamp: new Date(now - 3600 * 1000 * 2).toISOString(),
      resolved: false,
      resolvedAt: null,
    },
    {
      alertId: 'ALT-9002',
      requestId: 'REQ-1003',
      alertType: 'DELEGATION_PING_PONG',
      alertName: 'Delegation Ping-Pong Threshold Exceeded',
      agent: 'Pricing',
      severity: 'warning',
      message: 'Warning: Hand-off count (7) exceeded threshold (> 3) between Supervisor and Pricing.',
      recommendedAction: 'Cap hand-offs at 3 and escalate to deterministic intake review.',
      timestamp: new Date(now - 3600 * 1000 * 1).toISOString(),
      resolved: false,
      resolvedAt: null,
    },
  ];

  return {
    requests: seededRequests,
    logs: seededLogs,
    failures: seededFailures,
    alerts: seededAlerts,
    simulations: [],
    comparisons: [],
    liveMetrics: {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      totalTokens: 0,
      successfulCost: 0,
      failedCost: 0,
      totalCost: 0,
      toolCallsTotal: 0,
      toolErrorsTotal: 0,
      updatedAt: new Date().toISOString(),
    },
    runtimeConfig: {
      ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
      ollamaModel: process.env.OLLAMA_MODEL || 'qwen2.5:3b-instruct',
      ollamaTimeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS || 45000),
      defaultWorkflowMode: 'controlled',
      demoModePreferred: false,
      tokenPricePerMillion: ASSIGNMENT_BASELINE.tokenPricePerMillion,
    },
  };
}

const demoState = createInitialDemoState();

export const dataStore = {
  genId,

  getRuntimeConfig() {
    return { ...demoState.runtimeConfig };
  },

  updateRuntimeConfig(patch) {
    Object.assign(demoState.runtimeConfig, patch);
    return { ...demoState.runtimeConfig };
  },

  async saveRequest(doc) {
    const record = { ...doc, createdAt: doc.createdAt || new Date().toISOString() };
    demoState.requests.unshift(record);
    if (demoState.requests.length > 100) demoState.requests.pop();

    if (isMongoConnected()) {
      try {
        await RequestModel.findOneAndUpdate(
          { requestId: record.requestId },
          record,
          { upsert: true, new: true }
        );
      } catch {
        // Fallback already stored in demoState
      }
    }
    return record;
  },

  async getRequests(limit = 50) {
    if (isMongoConnected()) {
      try {
        const docs = await RequestModel.find().sort({ createdAt: -1 }).limit(limit).lean();
        if (docs.length > 0) return docs;
      } catch {
        // Fallback to memory store
      }
    }
    return demoState.requests.slice(0, limit);
  },

  async saveLogs(logs) {
    if (!Array.isArray(logs) || logs.length === 0) return [];
    const normalized = logs.map((l) => ({
      ...l,
      logId: l.logId || genId('LOG'),
      timestamp: l.timestamp || new Date().toISOString(),
    }));
    demoState.logs.unshift(...normalized.slice().reverse());
    if (demoState.logs.length > 300) demoState.logs.length = 300;

    if (isMongoConnected()) {
      try {
        await AgentLogModel.insertMany(normalized, { ordered: false });
      } catch {
        // Ignore duplicate/mongo transient error
      }
    }
    return normalized;
  },

  async getLogs({ requestId, agentName, limit = 100 } = {}) {
    if (isMongoConnected()) {
      try {
        const query = {};
        if (requestId) query.requestId = requestId;
        if (agentName) query.agentName = agentName;
        const docs = await AgentLogModel.find(query).sort({ timestamp: -1 }).limit(limit).lean();
        if (docs.length > 0) return docs;
      } catch {
        // Fallback
      }
    }
    return demoState.logs
      .filter((l) => (!requestId || l.requestId === requestId) && (!agentName || l.agentName === agentName))
      .slice(0, limit);
  },

  async saveFailures(failures) {
    if (!Array.isArray(failures) || failures.length === 0) return [];
    const normalized = failures.map((f) => ({
      ...f,
      failureId: f.failureId || genId('FAIL'),
      detectedAt: f.detectedAt || new Date().toISOString(),
      resolved: Boolean(f.resolved),
    }));
    demoState.failures.unshift(...normalized);
    if (demoState.failures.length > 200) demoState.failures.length = 200;

    if (isMongoConnected()) {
      try {
        await FailureModel.insertMany(normalized, { ordered: false });
      } catch {
        // Fallback
      }
    }
    return normalized;
  },

  async getFailures(limit = 100) {
    if (isMongoConnected()) {
      try {
        const docs = await FailureModel.find().sort({ detectedAt: -1 }).limit(limit).lean();
        if (docs.length > 0) return docs;
      } catch {
        // Fallback
      }
    }
    return demoState.failures.slice(0, limit);
  },

  async saveAlerts(alerts) {
    if (!Array.isArray(alerts) || alerts.length === 0) return [];
    const normalized = alerts.map((a) => ({
      ...a,
      alertId: a.alertId || genId('ALT'),
      timestamp: a.timestamp || new Date().toISOString(),
      resolved: Boolean(a.resolved),
      resolvedAt: a.resolvedAt || null,
    }));
    demoState.alerts.unshift(...normalized);
    if (demoState.alerts.length > 200) demoState.alerts.length = 200;

    if (isMongoConnected()) {
      try {
        await AlertModel.insertMany(normalized, { ordered: false });
      } catch {
        // Fallback
      }
    }
    return normalized;
  },

  async getAlerts(limit = 100) {
    if (isMongoConnected()) {
      try {
        const docs = await AlertModel.find().sort({ timestamp: -1 }).limit(limit).lean();
        if (docs.length > 0) return docs;
      } catch {
        // Fallback
      }
    }
    return demoState.alerts.slice(0, limit);
  },

  async resolveAlert(alertId) {
    const resolvedAt = new Date().toISOString();
    const target = demoState.alerts.find((a) => a.alertId === alertId);
    if (target) {
      target.resolved = true;
      target.resolvedAt = resolvedAt;
    }
    if (isMongoConnected()) {
      try {
        const updated = await AlertModel.findOneAndUpdate(
          { alertId },
          { resolved: true, resolvedAt },
          { new: true }
        ).lean();
        if (updated) return updated;
      } catch {
        // Fallback
      }
    }
    return target || null;
  },

  async recordLiveRunMetrics({ success, tokenUsage, toolCalls = 1, toolErrors = 0 }) {
    const pricePerMillion = demoState.runtimeConfig.tokenPricePerMillion || 60;
    const runCost = Number(((tokenUsage / 1_000_000) * pricePerMillion).toFixed(4));
    const m = demoState.liveMetrics;
    m.totalRequests += 1;
    if (success) {
      m.successfulRequests += 1;
      m.successfulCost = Number((m.successfulCost + runCost).toFixed(4));
    } else {
      m.failedRequests += 1;
      m.failedCost = Number((m.failedCost + runCost).toFixed(4));
    }
    m.totalTokens += tokenUsage;
    m.totalCost = Number((m.successfulCost + m.failedCost).toFixed(4));
    m.toolCallsTotal += toolCalls;
    m.toolErrorsTotal += toolErrors;
    m.updatedAt = new Date().toISOString();

    if (isMongoConnected()) {
      try {
        await MetricsModel.findOneAndUpdate(
          { key: 'live_session' },
          { key: 'live_session', ...m },
          { upsert: true, new: true }
        );
      } catch {
        // Fallback
      }
    }
    return { ...m };
  },

  getLiveMetrics() {
    return { ...demoState.liveMetrics };
  },

  saveSimulation(simResult) {
    demoState.simulations.unshift(simResult);
    if (demoState.simulations.length > 50) demoState.simulations.length = 50;
    return simResult;
  },

  getSimulations(limit = 20) {
    return demoState.simulations.slice(0, limit);
  },

  saveComparison(comp) {
    demoState.comparisons.unshift(comp);
    if (demoState.comparisons.length > 30) demoState.comparisons.length = 30;
    return comp;
  },

  getComparisons(limit = 20) {
    return demoState.comparisons.slice(0, limit);
  },

  getAgentStats() {
    const agentNames = ['Supervisor', 'Intake', 'Pricing', 'Vessel-Capacity', 'Compliance'];
    return agentNames.map((name) => {
      const logs = demoState.logs.filter((l) => l.agentName === name);
      const errors = logs.filter((l) => l.status === 'error' || l.status === 'blocked').length;
      const warnings = logs.filter((l) => l.status === 'warning').length;
      const totalTokens = logs.reduce((acc, l) => acc + (l.tokenUsage || 0), 0);
      return {
        agentName: name,
        totalActions: logs.length,
        errorCount: errors,
        warningCount: warnings,
        totalTokens,
        status: errors > 0 ? 'attention' : 'healthy',
        lastActivity: logs[0]?.timestamp || null,
      };
    });
  },
};
