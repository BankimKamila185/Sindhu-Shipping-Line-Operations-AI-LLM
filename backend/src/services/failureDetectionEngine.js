import crypto from 'crypto';
import { FAILURE_MODES } from '../config/constants.js';
import { AGENT_DEFINITIONS } from './agents/definitions.js';

const FAILURE_META = Object.fromEntries(FAILURE_MODES.map((m) => [m.id, m]));

function makeFailure(requestId, failureType, description, source = 'live_workflow') {
  const meta = FAILURE_META[failureType] || {
    severity: 'warning',
    recommendedFix: 'Review multi-agent coordination rules.',
  };

  return {
    failureId: `FAIL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    requestId,
    failureType,
    severity: meta.severity,
    description,
    recommendation: meta.recommendedFix,
    detectionStatus: 'detected',
    source,
    detectedAt: new Date().toISOString(),
    resolved: false,
  };
}

/**
 * Independent Backend Failure Detection Engine.
 * Inspects structured agent logs, state versions, hand-offs, tool outcomes,
 * RBAC permission trails, and completion checklists to detect the 6 failure modes.
 */
export function detectFailuresFromTrace({
  requestId,
  logs = [],
  canonicalState = {},
  agentOutputs = {},
  checklist = {},
  source = 'live_workflow',
}) {
  const detected = [];
  const seenTypes = new Set();

  const pushUnique = (type, desc) => {
    if (seenTypes.has(type)) return;
    seenTypes.add(type);
    detected.push(makeFailure(requestId, type, desc, source));
  };

  // 1. Delegation Ping-Pong: > 3 hand-offs between Supervisor and Pricing (or any pair)
  const pairCounts = {};
  let totalHandoffs = 0;
  for (const log of logs) {
    if (log.handoffFrom && log.handoffTo) {
      totalHandoffs += 1;
      const sortedPair = [log.handoffFrom, log.handoffTo].sort().join('<->');
      pairCounts[sortedPair] = (pairCounts[sortedPair] || 0) + 1;
    }
  }
  const maxPairHandoffs = Math.max(0, ...Object.values(pairCounts));
  if (maxPairHandoffs > 3) {
    const offendingPair = Object.entries(pairCounts).find(([, c]) => c === maxPairHandoffs)?.[0];
    pushUnique(
      'DELEGATION_PING_PONG',
      `Excessive hand-offs detected (${maxPairHandoffs} between ${offendingPair}; threshold max 3). Total workflow hand-offs: ${totalHandoffs}.`
    );
  }

  // 2. Conflicting Outputs Not Reconciled: critical fields disagree across agents
  const pricingSize = agentOutputs?.pricing?.containerTypeAssessed;
  const capacitySize = agentOutputs?.capacity?.containerTypeChecked;
  const canonicalSize = canonicalState?.containerType;
  if (
    (pricingSize && capacitySize && pricingSize !== capacitySize) ||
    (canonicalSize && pricingSize && pricingSize !== canonicalSize) ||
    (canonicalSize && capacitySize && capacitySize !== canonicalSize)
  ) {
    pushUnique(
      'CONFLICTING_OUTPUTS',
      `Conflicting containerType detected: Canonical=${canonicalSize || 'N/A'}, Pricing=${pricingSize || 'N/A'}, Vessel-Capacity=${capacitySize || 'N/A'}.`
    );
  }

  // 3. Stale Shared State: any agent read a stateVersion older than canonicalState.version
  // Exclude Intake (which creates v2) and Supervisor's initial assign_task (which runs before v2 exists)
  const currentVersion = Number(canonicalState?.version || 1);
  const staleLogs = logs.filter(
    (l) =>
      typeof l.stateVersion === 'number' &&
      l.stateVersion < currentVersion &&
      l.agentName !== 'Intake' &&
      l.action !== 'assign_task'
  );
  if (staleLogs.length > 0) {
    const versions = staleLogs.map((l) => `${l.agentName}@v${l.stateVersion}`).join(', ');
    pushUnique(
      'STALE_SHARED_STATE',
      `State version mismatch: current canonical version is v${currentVersion}, but stale snapshot read by ${versions}.`
    );
  }

  // 4. Tool Errors Not Passed On: tool failed in metadata yet agent logged success/done
  const hiddenToolErrors = logs.filter(
    (l) =>
      l.metadata?.toolOk === false &&
      (l.status === 'success' || l.metadata?.reportedDoneDespiteError === true)
  );
  const explicitToolErrors = logs.filter((l) => l.metadata?.toolOk === false && l.status === 'error');
  if (hiddenToolErrors.length > 0) {
    pushUnique(
      'TOOL_ERRORS_NOT_PASSED_ON',
      `Tool error (${hiddenToolErrors[0].metadata?.errorCode || 'TOOL_ERR'}) was swallowed by ${hiddenToolErrors[0].agentName}, which still reported completion.`
    );
  } else if (explicitToolErrors.length > 0 && checklist?.supervisorValidated) {
    pushUnique(
      'TOOL_ERRORS_NOT_PASSED_ON',
      `Tool error occurred in ${explicitToolErrors[0].agentName}, yet Supervisor validated completion.`
    );
  }

  // 5. Role Drift: agent attempted/logged an unauthorized action outside RBAC allow-list
  for (const log of logs) {
    const allowed = AGENT_DEFINITIONS[log.agentName]?.allowedTools || [];
    const attemptedAction = log.metadata?.attemptedTool || log.action;
    const isGuardOrHandoff =
      attemptedAction === 'handoff_loop' ||
      attemptedAction === 'escalate' ||
      attemptedAction === 'rbac_guard_check';
    if (
      log.metadata?.unauthorizedAction ||
      (!isGuardOrHandoff && log.agentName === 'Pricing' && attemptedAction === 'classify_dangerous_goods') ||
      (log.metadata?.attemptedTool && !allowed.includes(log.metadata.attemptedTool))
    ) {
      pushUnique(
        'ROLE_DRIFT',
        `Unauthorized action "${attemptedAction}" detected on ${log.agentName} (permitted tools: ${allowed.join(', ')}).`
      );
      break;
    }
  }

  // 6. Premature Termination: terminal approval declared while mandatory steps remain incomplete
  const mandatorySteps = ['intakeCompleted', 'pricingCompleted', 'capacityCompleted', 'complianceCompleted'];
  const missingSteps = mandatorySteps.filter((step) => !checklist?.[step]);
  const declaredDone = logs.some((l) => l.action === 'declare_done' || l.metadata?.prematureDone);
  if ((declaredDone || checklist?.supervisorValidated) && missingSteps.length > 0) {
    pushUnique(
      'PREMATURE_TERMINATION',
      `Supervisor terminated workflow early before mandatory steps completed: missing [${missingSteps.join(', ')}].`
    );
  }

  return detected;
}
