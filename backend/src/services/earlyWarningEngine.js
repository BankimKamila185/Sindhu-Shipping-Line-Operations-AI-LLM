import crypto from 'crypto';
import { FAILURE_MODES } from '../config/constants.js';

const RULE_MAP = {
  DELEGATION_PING_PONG: {
    alertName: 'Delegation Ping-Pong Threshold Exceeded (> 3 Hand-offs)',
    agent: 'Supervisor / Pricing',
    severity: 'warning',
    recommendedAction: 'Cap agent pair hand-offs at 3 and route to deterministic escalation.',
  },
  CONFLICTING_OUTPUTS: {
    alertName: 'Critical Canonical Field Conflict Detected',
    agent: 'Pricing / Vessel-Capacity',
    severity: 'warning',
    recommendedAction: 'Enforce single source of truth from Intake canonical booking state.',
  },
  STALE_SHARED_STATE: {
    alertName: 'Stale Shared State Version Mismatch',
    agent: 'Vessel-Capacity',
    severity: 'warning',
    recommendedAction: 'Reject stale snapshot reads using optimistic concurrency version checks.',
  },
  TOOL_ERRORS_NOT_PASSED_ON: {
    alertName: 'Tool Error Rate / Silent Tool Failure Alert (> 2%)',
    agent: 'Pricing',
    severity: 'warning',
    recommendedAction: 'Surface structured tool errors, trigger bounded retry, and block silent "done".',
  },
  ROLE_DRIFT: {
    alertName: 'Critical RBAC Role Drift Violation',
    agent: 'Pricing',
    severity: 'critical',
    recommendedAction: 'Block unauthorized compliance action and enforce per-agent tool allow-lists.',
  },
  PREMATURE_TERMINATION: {
    alertName: 'Critical Premature Termination Attempt',
    agent: 'Supervisor',
    severity: 'critical',
    recommendedAction: 'Require all 4 mandatory checklist gates (Intake, Pricing, Capacity, Compliance) in code.',
  },
};

export function evaluateEarlyWarnings({ requestId, detectedFailures = [], liveMetrics = {}, toolErrorsInRun = 0 }) {
  const alerts = [];

  for (const failure of detectedFailures) {
    const rule = RULE_MAP[failure.failureType] || {
      alertName: failure.failureType,
      agent: 'Supervisor',
      severity: failure.severity === 'critical' ? 'critical' : 'warning',
      recommendedAction: failure.recommendation || 'Inspect agent logs.',
    };

    alerts.push({
      alertId: `ALT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      requestId,
      alertType: failure.failureType,
      alertName: rule.alertName,
      agent: rule.agent,
      severity: rule.severity,
      message: failure.description,
      recommendedAction: rule.recommendedAction,
      timestamp: new Date().toISOString(),
      resolved: false,
      resolvedAt: null,
    });
  }

  // Tool error rate > 2% monitoring rule across session
  const totalTools = Number(liveMetrics.toolCallsTotal || 0);
  const totalToolErrs = Number(liveMetrics.toolErrorsTotal || 0);
  if (toolErrorsInRun > 0 && totalTools >= 1 && (totalToolErrs / totalTools) * 100 > 2) {
    const alreadyAdded = alerts.some((a) => a.alertType === 'TOOL_ERROR_RATE_EXCEEDED');
    if (!alreadyAdded) {
      const rate = ((totalToolErrs / totalTools) * 100).toFixed(2);
      alerts.push({
        alertId: `ALT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        requestId,
        alertType: 'TOOL_ERROR_RATE_EXCEEDED',
        alertName: 'Tool Error Rate Exceeds 2% Threshold',
        agent: 'Pricing',
        severity: 'warning',
        message: `Live session tool error rate reached ${rate}% (${totalToolErrs}/${totalTools} tool calls).`,
        recommendedAction: 'Inspect downstream Pricing/Schedule API health and enable circuit-breaker retries.',
        timestamp: new Date().toISOString(),
        resolved: false,
        resolvedAt: null,
      });
    }
  }

  return alerts;
}

export function getEarlyWarningRulesSpec() {
  return FAILURE_MODES.map((m) => ({
    id: m.id,
    name: m.name,
    severity: m.severity,
    signal: m.earlyWarningSignal,
    threshold: m.threshold,
    recommendedAction: m.recommendedFix,
  }));
}
