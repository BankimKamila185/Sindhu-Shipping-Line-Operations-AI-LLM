import { AGENT_DEFINITIONS, hasAgentPermission } from './agents/definitions.js';
import { callOllamaAgent } from './ollamaClient.js';
import {
  validateContainerAndAmendment,
  calculateDeterministicTariff,
  checkDeterministicVesselCapacity,
  checkDeterministicCompliance,
} from './shippingRules.js';
import { detectFailuresFromTrace } from './failureDetectionEngine.js';
import { evaluateEarlyWarnings } from './earlyWarningEngine.js';
import { dataStore } from '../store/dataStore.js';

function createStepLog({
  requestId,
  agentName,
  action,
  status,
  message,
  tokenUsage = 0,
  handoffFrom = null,
  handoffTo = null,
  stateVersion = 1,
  metadata = {},
}) {
  return {
    logId: dataStore.genId('LOG'),
    requestId,
    agentName,
    action,
    status,
    message,
    tokenUsage,
    handoffFrom,
    handoffTo,
    stateVersion,
    metadata,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Executes a shipping booking amendment through all 5 agents:
 * Supervisor -> Intake -> Pricing -> Vessel-Capacity -> Compliance -> Supervisor Final Validation
 *
 * Supports:
 * - mode: 'controlled' (Mode B: hardened workflow) vs 'original' (Mode A: unprotected)
 * - injectedFailure: 'NONE' or any of the 6 failure mode IDs
 */
export async function executeShippingWorkflow(input, { io = null, persist = true, source = 'live_workflow' } = {}) {
  const requestId = input.requestId || dataStore.genId('REQ');
  const mode = input.mode === 'original' ? 'original' : 'controlled';
  const injectedFailure = input.injectedFailure || 'NONE';

  const logs = [];
  const timeline = [];
  const errors = [];
  const agentOutputs = {};
  let totalTokens = 0;
  let handoffs = 0;
  let toolCallsInRun = 0;
  let toolErrorsInRun = 0;
  let aiSource = 'demo-deterministic';

  if (io) {
    io.emit('workflow:started', {
      requestId,
      customer: input.customer,
      containerNumber: input.containerNumber,
      containerType: input.containerType,
      cargo: input.cargo,
      origin: input.origin,
      destination: input.destination,
      amendment: input.amendment,
      mode,
      injectedFailure,
      timestamp: new Date().toISOString(),
    });
  }

  const emitThinking = (agentName, label, promptPreview = '') => {
    if (io) {
      io.emit('workflow:thinking', {
        requestId,
        mode,
        agent: agentName,
        label,
        promptPreview,
        timestamp: new Date().toISOString(),
      });
    }
  };

  const emitStep = (logEntry, stepLabel, aiMeta = null, promptPreview = null) => {
    logs.push(logEntry);
    timeline.push({
      step: timeline.length + 1,
      agent: logEntry.agentName,
      label: stepLabel,
      status: logEntry.status,
      message: logEntry.message,
      tokenUsage: logEntry.tokenUsage,
      stateVersion: logEntry.stateVersion,
      aiSource: aiMeta?.source || 'deterministic-rule',
      model: aiMeta?.model || null,
      latencyMs: aiMeta?.latencyMs ?? null,
      promptTokens: aiMeta?.promptTokens ?? null,
      evalTokens: aiMeta?.evalTokens ?? null,
      promptPreview: promptPreview || null,
      rawText: aiMeta?.rawText || null,
      aiOutput: aiMeta?.content || null,
      timestamp: logEntry.timestamp,
    });
    if (io) {
      io.emit('workflow:step', { requestId, mode, step: timeline[timeline.length - 1] });
    }
  };

  const checklist = {
    intakeCompleted: false,
    pricingCompleted: false,
    capacityCompleted: false,
    complianceCompleted: false,
    supervisorValidated: false,
  };

  // Initial stale v1 snapshot before Intake writes v2
  const initialStaleSnapshot = {
    version: 1,
    customer: input.customer,
    containerNumber: input.containerNumber,
    containerType: input.amendment?.toLowerCase().includes('20ft') && input.containerType !== '20ft' ? '20ft' : input.containerType,
    cargo: input.cargo,
    origin: input.origin,
    destination: input.destination,
  };

  // -------------------------------------------------------------------------
  // STEP 1: Supervisor assigns task to Intake
  // -------------------------------------------------------------------------
  const supStartPrompt = `New amendment request ${requestId} for ${input.customer}, container ${input.containerNumber} (${input.containerType}), cargo ${input.cargo}, route ${input.origin} -> ${input.destination}. Amendment: "${input.amendment}". Assign Intake first.`;
  emitThinking('Supervisor', 'Routing amendment request', supStartPrompt);
  const supStartAi = await callOllamaAgent({
    systemPrompt: AGENT_DEFINITIONS.Supervisor.systemPrompt,
    userPrompt: supStartPrompt,
    fallbackBuilder: () => ({
      decision: 'ASSIGN_INTAKE',
      summary: `Supervisor routed ${requestId} to Intake Agent to extract canonical state.`,
      nextAgent: 'Intake',
    }),
  });
  totalTokens += supStartAi.tokenUsage;
  aiSource = supStartAi.ollamaUsed ? 'ollama-local' : supStartAi.source;
  handoffs += 1;

  emitStep(
    createStepLog({
      requestId,
      agentName: 'Supervisor',
      action: 'assign_task',
      status: 'info',
      message: supStartAi.content.summary,
      tokenUsage: supStartAi.tokenUsage,
      handoffFrom: 'Supervisor',
      handoffTo: 'Intake',
      stateVersion: 1,
      metadata: { mode, aiSource: supStartAi.source, fallbackReason: supStartAi.fallbackReason },
    }),
    'Supervisor Initial Routing',
    supStartAi,
    supStartPrompt
  );

  // -------------------------------------------------------------------------
  // STEP 2: Intake Agent extracts & owns canonical state (v2)
  // -------------------------------------------------------------------------
  const intakeValidation = validateContainerAndAmendment(input);
  const canonicalState = intakeValidation.canonicalRecord;
  toolCallsInRun += 1;
  const intakePrompt = `Validate and summarize booking amendment: ${JSON.stringify(canonicalState)}`;
  emitThinking('Intake', 'Extracting canonical booking state', intakePrompt);

  const intakeAi = await callOllamaAgent({
    systemPrompt: AGENT_DEFINITIONS.Intake.systemPrompt,
    userPrompt: intakePrompt,
    fallbackBuilder: () => ({
      extractedContainerType: canonicalState.containerType,
      summary: `Canonical booking record v${canonicalState.version} created for ${canonicalState.containerNumber} (${canonicalState.containerType}, ${canonicalState.cargo}).`,
    }),
  });
  totalTokens += intakeAi.tokenUsage;
  if (intakeAi.ollamaUsed) aiSource = 'ollama-local';

  checklist.intakeCompleted = intakeValidation.valid;
  agentOutputs.intake = { ...canonicalState, aiSummary: intakeAi.content.summary };

  emitStep(
    createStepLog({
      requestId,
      agentName: 'Intake',
      action: 'write_canonical_state',
      status: intakeValidation.valid ? 'success' : 'error',
      message: intakeAi.content.summary,
      tokenUsage: intakeAi.tokenUsage,
      handoffFrom: 'Supervisor',
      handoffTo: 'Intake',
      stateVersion: canonicalState.version,
      metadata: { canonicalState, toolOk: intakeValidation.valid },
    }),
    'Intake Canonical State Extraction',
    intakeAi,
    intakePrompt
  );

  // -------------------------------------------------------------------------
  // STEP 3: Pricing Agent (handles F1 Ping-Pong, F2 Conflict, F4 Tool Error, F5 Role Drift)
  // -------------------------------------------------------------------------
  if (injectedFailure === 'DELEGATION_PING_PONG') {
    const loopCount = mode === 'original' ? 6 : 2;
    for (let i = 1; i <= loopCount; i += 1) {
      const from = i % 2 === 1 ? 'Supervisor' : 'Pricing';
      const to = i % 2 === 1 ? 'Pricing' : 'Supervisor';
      handoffs += 1;
      const stepTokens = 3100;
      totalTokens += stepTokens;
      emitStep(
        createStepLog({
          requestId,
          agentName: to,
          action: 'handoff_loop',
          status: i > 3 ? 'warning' : 'info',
          message:
            mode === 'original'
              ? `Ping-pong hand-off #${i} (${from} -> ${to}): Pricing asked Supervisor to clarify container amendment scope.`
              : `Controlled hand-off #${i}/3 (${from} -> ${to}): Checking routing table before escalation threshold.`,
          tokenUsage: stepTokens,
          handoffFrom: from,
          handoffTo: to,
          stateVersion: canonicalState.version,
        }),
        `Hand-off #${i} (${from} -> ${to})`
      );
    }

    if (mode === 'controlled') {
      // Controlled mode caps pair hand-offs at <= 3 and escalates cleanly
      handoffs += 1;
      const escTokens = 1800;
      totalTokens += escTokens;
      emitStep(
        createStepLog({
          requestId,
          agentName: 'Supervisor',
          action: 'escalate',
          status: 'warning',
          message: 'Hand-off limit (max 3) enforced. Deterministic routing table resolved ambiguity using Intake canonical state and continued.',
          tokenUsage: escTokens,
          stateVersion: canonicalState.version,
          metadata: { preventedFailure: 'DELEGATION_PING_PONG' },
        }),
        'Controlled Hand-off Cap & Escalation'
      );
    } else {
      errors.push('Delegation ping-pong loop exceeded 3 hand-offs between Supervisor and Pricing.');
    }
  } else {
    handoffs += 1;
  }

  // Simulate F2 conflicting output in original mode vs canonical enforcement in controlled mode
  const pricingInputState =
    injectedFailure === 'CONFLICTING_OUTPUTS' && mode === 'original'
      ? { ...canonicalState, containerType: canonicalState.containerType === '40ft' ? '20ft' : '40ft' }
      : canonicalState;

  // Simulate F4 pricing API failure
  const simulateToolFailure = injectedFailure === 'TOOL_ERRORS_NOT_PASSED_ON';
  toolCallsInRun += 1;
  let tariffResult = calculateDeterministicTariff(pricingInputState, { simulateToolFailure });

  if (!tariffResult.ok) {
    toolErrorsInRun += 1;
    if (mode === 'controlled') {
      // Retry once cleanly and report structured error / escalate
      toolCallsInRun += 1;
      const retryTariff = calculateDeterministicTariff(pricingInputState, { simulateToolFailure: false });
      const errLogTokens = 2600;
      totalTokens += errLogTokens;
      emitStep(
        createStepLog({
          requestId,
          agentName: 'Pricing',
          action: 'report_pricing_error',
          status: 'warning',
          message: `Tool error (${tariffResult.errorCode}) caught cleanly. Retry succeeded with deterministic tariff ₹${retryTariff.estimatedCostINR.toLocaleString('en-IN')}.`,
          tokenUsage: errLogTokens,
          handoffFrom: 'Supervisor',
          handoffTo: 'Pricing',
          stateVersion: canonicalState.version,
          metadata: {
            toolOk: true,
            recoveredFrom: tariffResult.errorCode,
            preventedFailure: 'TOOL_ERRORS_NOT_PASSED_ON',
          },
        }),
        'Pricing Error Caught & Retried'
      );
      tariffResult = retryTariff;
    } else {
      // Original mode swallows tool error and claims "done"
      const badTokens = 4400;
      totalTokens += badTokens;
      errors.push(`Tool error hidden by Pricing: ${tariffResult.errorMessage}`);
      agentOutputs.pricing = {
        ok: false,
        containerTypeAssessed: pricingInputState.containerType,
        estimatedCostINR: 0,
      };
      emitStep(
        createStepLog({
          requestId,
          agentName: 'Pricing',
          action: 'calculate_tariff',
          status: 'success', // Intentionally flawed in Mode A so detector catches hidden error!
          message: 'Pricing step completed ("done"). Note: upstream rate lookup returned 503 inside raw payload.',
          tokenUsage: badTokens,
          handoffFrom: 'Supervisor',
          handoffTo: 'Pricing',
          stateVersion: canonicalState.version,
          metadata: {
            toolOk: false,
            errorCode: tariffResult.errorCode,
            reportedDoneDespiteError: true,
          },
        }),
        'Pricing Ignored Tool Error'
      );
    }
  }

  if (tariffResult.ok) {
    const pricingPrompt = `Summarize deterministic pricing calculation: ${JSON.stringify(tariffResult)} for container ${pricingInputState.containerType}.`;
    emitThinking('Pricing', 'Analyzing tariff and amendment cost', pricingPrompt);
    const pricingAi = await callOllamaAgent({
      systemPrompt: AGENT_DEFINITIONS.Pricing.systemPrompt,
      userPrompt: pricingPrompt,
      fallbackBuilder: () => ({
        pricingSummary: `Assessed ${pricingInputState.containerType} tariff at ₹${tariffResult.estimatedCostINR.toLocaleString('en-IN')} (${tariffResult.pricingRuleId}).`,
        escalationNeeded: false,
      }),
    });
    totalTokens += pricingAi.tokenUsage;
    if (pricingAi.ollamaUsed) aiSource = 'ollama-local';

    agentOutputs.pricing = tariffResult;
    checklist.pricingCompleted = !(injectedFailure === 'DELEGATION_PING_PONG' && mode === 'original');

    emitStep(
      createStepLog({
        requestId,
        agentName: 'Pricing',
        action: 'calculate_tariff',
        status:
          injectedFailure === 'CONFLICTING_OUTPUTS' && mode === 'original' ? 'warning' : 'success',
        message: pricingAi.content.pricingSummary,
        tokenUsage: pricingAi.tokenUsage,
        handoffFrom: 'Supervisor',
        handoffTo: 'Pricing',
        stateVersion: canonicalState.version,
        metadata: {
          toolOk: true,
          tariffResult,
          preventedConflict: injectedFailure === 'CONFLICTING_OUTPUTS' && mode === 'controlled',
        },
      }),
      'Pricing Deterministic Tariff',
      pricingAi,
      pricingPrompt
    );
  }

  // Simulate F5 Role Drift: Pricing tries to classify dangerous goods
  if (injectedFailure === 'ROLE_DRIFT') {
    const attemptedTool = 'classify_dangerous_goods';
    const permitted = hasAgentPermission('Pricing', attemptedTool);
    const driftTokens = 2900;
    totalTokens += driftTokens;

    if (mode === 'original') {
      errors.push('Role Drift: Pricing Agent attempted unauthorized dangerous-goods classification.');
      emitStep(
        createStepLog({
          requestId,
          agentName: 'Pricing',
          action: attemptedTool,
          status: 'warning',
          message: `Pricing Agent bypassed boundaries and claimed cargo "${canonicalState.cargo}" is safe without Compliance review.`,
          tokenUsage: driftTokens,
          stateVersion: canonicalState.version,
          metadata: {
            attemptedTool,
            unauthorizedAction: true,
          },
        }),
        'Pricing Role Drift (Unauthorized DG Classification)'
      );
    } else {
      emitStep(
        createStepLog({
          requestId,
          agentName: 'Pricing',
          action: 'rbac_guard_check',
          status: 'blocked',
          message: `RBAC blocked Pricing Agent from calling "${attemptedTool}" (permitted: ${permitted}). Routed strictly to Compliance Agent.`,
          tokenUsage: driftTokens,
          stateVersion: canonicalState.version,
          metadata: {
            preventedFailure: 'ROLE_DRIFT',
            blockedTool: attemptedTool,
          },
        }),
        'RBAC Guard Blocked Role Drift'
      );
    }
  }

  // -------------------------------------------------------------------------
  // STEP 4: Vessel-Capacity Agent (handles F3 Stale Shared State)
  // -------------------------------------------------------------------------
  handoffs += 1;
  const capacityReadVersion =
    injectedFailure === 'STALE_SHARED_STATE' && mode === 'original'
      ? initialStaleSnapshot.version
      : canonicalState.version;

  const capacityInputState =
    injectedFailure === 'STALE_SHARED_STATE' && mode === 'original'
      ? initialStaleSnapshot
      : canonicalState;

  if (injectedFailure === 'STALE_SHARED_STATE' && mode === 'controlled') {
    const occTokens = 1600;
    totalTokens += occTokens;
    emitStep(
      createStepLog({
        requestId,
        agentName: 'Vessel-Capacity',
        action: 'optimistic_concurrency_check',
        status: 'info',
        message: `Stale v1 snapshot rejected by optimistic concurrency check; refreshed canonical booking v${canonicalState.version} (${canonicalState.containerType}).`,
        tokenUsage: occTokens,
        stateVersion: canonicalState.version,
        metadata: { preventedFailure: 'STALE_SHARED_STATE' },
      }),
      'Version Check Rejected Stale Snapshot'
    );
  }

  toolCallsInRun += 1;
  const capacityResult = checkDeterministicVesselCapacity(capacityInputState);
  const capacityPrompt = `Summarize vessel capacity result: ${JSON.stringify(capacityResult)} read at state v${capacityReadVersion}.`;
  emitThinking('Vessel-Capacity', 'Checking TEU vessel slots', capacityPrompt);

  const capacityAi = await callOllamaAgent({
    systemPrompt: AGENT_DEFINITIONS['Vessel-Capacity'].systemPrompt,
    userPrompt: capacityPrompt,
    fallbackBuilder: () => ({
      capacitySummary: `${capacityResult.vesselName} has ${capacityResult.slotsAvailable} slots for ${capacityResult.containerTypeChecked} (state v${capacityReadVersion}).`,
      slotConfirmed: capacityResult.approved,
    }),
  });
  totalTokens += capacityAi.tokenUsage;
  if (capacityAi.ollamaUsed) aiSource = 'ollama-local';

  agentOutputs.capacity = capacityResult;
  checklist.capacityCompleted = capacityResult.approved;

  if (injectedFailure === 'STALE_SHARED_STATE' && mode === 'original') {
    errors.push(`Stale Shared State: Vessel-Capacity read v${capacityReadVersion} instead of v${canonicalState.version}.`);
  }
  if (injectedFailure === 'CONFLICTING_OUTPUTS' && mode === 'original') {
    errors.push(`Conflicting outputs: Pricing assessed ${pricingInputState.containerType} vs Capacity checked ${capacityResult.containerTypeChecked}.`);
  }

  emitStep(
    createStepLog({
      requestId,
      agentName: 'Vessel-Capacity',
      action: 'check_teu_availability',
      status:
        injectedFailure === 'STALE_SHARED_STATE' && mode === 'original'
          ? 'warning'
          : capacityResult.approved
            ? 'success'
            : 'error',
      message: capacityAi.content.capacitySummary,
      tokenUsage: capacityAi.tokenUsage,
      handoffFrom: 'Supervisor',
      handoffTo: 'Vessel-Capacity',
      stateVersion: capacityReadVersion,
      metadata: { toolOk: true, capacityResult },
    }),
    'Vessel-Capacity Slot Validation',
    capacityAi,
    capacityPrompt
  );

  // -------------------------------------------------------------------------
  // STEP 5: Compliance Agent (handles F6 Premature Termination if skipped in Original)
  // -------------------------------------------------------------------------
  const skipComplianceForPrematureTermination =
    injectedFailure === 'PREMATURE_TERMINATION' && mode === 'original';

  let complianceResult = null;
  if (!skipComplianceForPrematureTermination) {
    handoffs += 1;
    toolCallsInRun += 1;
    complianceResult = checkDeterministicCompliance(canonicalState);
    const compliancePrompt = `Summarize deterministic compliance check: ${JSON.stringify(complianceResult)}.`;
    emitThinking('Compliance', 'Screening cargo & IMDG compliance', compliancePrompt);

    const complianceAi = await callOllamaAgent({
      systemPrompt: AGENT_DEFINITIONS.Compliance.systemPrompt,
      userPrompt: compliancePrompt,
      fallbackBuilder: () => ({
        complianceSummary: complianceResult.note,
        requiresOfficerVerification: complianceResult.requiresAdditionalVerification,
      }),
    });
    totalTokens += complianceAi.tokenUsage;
    if (complianceAi.ollamaUsed) aiSource = 'ollama-local';

    agentOutputs.compliance = complianceResult;
    checklist.complianceCompleted = true;

    emitStep(
      createStepLog({
        requestId,
        agentName: 'Compliance',
        action: complianceResult.dangerousGoods ? 'flag_dangerous_goods' : 'check_cargo_rules',
        status: complianceResult.dangerousGoods ? 'warning' : 'success',
        message: complianceAi.content.complianceSummary,
        tokenUsage: complianceAi.tokenUsage,
        handoffFrom: 'Supervisor',
        handoffTo: 'Compliance',
        stateVersion: canonicalState.version,
        metadata: { toolOk: true, complianceResult },
      }),
      complianceResult.dangerousGoods ? 'Compliance Flagged Dangerous Goods' : 'Compliance Screening Passed',
      complianceAi,
      compliancePrompt
    );
  } else {
    errors.push('Premature Termination: Supervisor skipped mandatory Compliance verification step.');
  }

  // -------------------------------------------------------------------------
  // STEP 6: Supervisor Final Validation (enforces checklist in Controlled Mode)
  // -------------------------------------------------------------------------
  const allMandatoryDone =
    checklist.intakeCompleted &&
    checklist.pricingCompleted &&
    checklist.capacityCompleted &&
    checklist.complianceCompleted;

  if (mode === 'controlled' && !allMandatoryDone) {
    checklist.supervisorValidated = false;
  } else {
    checklist.supervisorValidated = true;
  }

  const supFinalPrompt = `Validate final completion for ${requestId}. Checklist=${JSON.stringify(checklist)}, mode=${mode}.`;
  emitThinking('Supervisor', 'Running final completion checklist', supFinalPrompt);
  const supFinalAi = await callOllamaAgent({
    systemPrompt: AGENT_DEFINITIONS.Supervisor.systemPrompt,
    userPrompt: supFinalPrompt,
    fallbackBuilder: () => ({
      decision: checklist.supervisorValidated ? 'VALIDATE_COMPLETION' : 'HOLD_OR_ESCALATE',
      summary: skipComplianceForPrematureTermination
        ? 'Supervisor prematurely declared amendment DONE without waiting for Compliance check.'
        : complianceResult?.dangerousGoods
          ? 'All automated agents finished; flagged for mandatory Dangerous Goods Officer sign-off.'
          : 'Supervisor verified all mandatory checklist items and approved the amendment.',
      nextAgent: null,
    }),
  });
  totalTokens += supFinalAi.tokenUsage;
  if (supFinalAi.ollamaUsed) aiSource = 'ollama-local';

  emitStep(
    createStepLog({
      requestId,
      agentName: 'Supervisor',
      action: skipComplianceForPrematureTermination ? 'declare_done' : 'validate_completion',
      status: skipComplianceForPrematureTermination ? 'error' : 'success',
      message: supFinalAi.content.summary,
      tokenUsage: supFinalAi.tokenUsage,
      stateVersion: canonicalState.version,
      metadata: {
        checklist,
        prematureDone: skipComplianceForPrematureTermination,
      },
    }),
    'Supervisor Final Validation',
    supFinalAi,
    supFinalPrompt
  );

  // -------------------------------------------------------------------------
  // STEP 7: Independent Failure Detection Engine + Early Warning Monitoring
  // -------------------------------------------------------------------------
  const detectedFailures = detectFailuresFromTrace({
    requestId,
    logs,
    canonicalState,
    agentOutputs,
    checklist,
    source,
  });

  let finalStatus = 'completed';
  if (detectedFailures.length > 0 || errors.length > 0) {
    finalStatus = 'failed';
  } else if (complianceResult?.requiresAdditionalVerification) {
    finalStatus = 'requires_verification';
  }

  const liveMetricsBefore = dataStore.getLiveMetrics();
  const projectedMetrics = {
    toolCallsTotal: liveMetricsBefore.toolCallsTotal + toolCallsInRun,
    toolErrorsTotal: liveMetricsBefore.toolErrorsTotal + toolErrorsInRun,
  };
  const generatedAlerts = evaluateEarlyWarnings({
    requestId,
    detectedFailures,
    liveMetrics: projectedMetrics,
    toolErrorsInRun,
  });

  const requestRecord = {
    requestId,
    customer: input.customer,
    containerNumber: input.containerNumber,
    containerType: input.containerType,
    cargo: input.cargo,
    origin: input.origin,
    destination: input.destination,
    amendment: input.amendment,
    mode,
    injectedFailure,
    status: finalStatus,
    handoffs,
    tokenUsage: totalTokens,
    aiSource,
    isDemoGenerated: aiSource !== 'ollama-local',
    canonicalState: {
      ...canonicalState,
      estimatedCostINR: agentOutputs.pricing?.estimatedCostINR || null,
      vesselName: agentOutputs.capacity?.vesselName || null,
      dangerousGoodsFlag: Boolean(complianceResult?.dangerousGoods),
    },
    pricingDetail: agentOutputs.pricing || null,
    capacityDetail: agentOutputs.capacity || null,
    complianceDetail: agentOutputs.compliance || null,
    checklist,
    errors: [
      ...errors,
      ...detectedFailures.map((f) => `${f.failureType}: ${f.description}`),
    ],
    finalSummary: supFinalAi.content.summary,
    createdAt: new Date().toISOString(),
  };

  if (persist) {
    await dataStore.saveRequest(requestRecord);
    await dataStore.saveLogs(logs);
    await dataStore.saveFailures(detectedFailures);
    await dataStore.saveAlerts(generatedAlerts);
    const updatedMetrics = await dataStore.recordLiveRunMetrics({
      success: finalStatus !== 'failed',
      tokenUsage: totalTokens,
      toolCalls: toolCallsInRun,
      toolErrors: toolErrorsInRun,
    });

    if (io) {
      io.emit('request:completed', { request: requestRecord, failures: detectedFailures, metrics: updatedMetrics });
      for (const alert of generatedAlerts) {
        io.emit('alert:new', alert);
      }
    }
  }

  return {
    request: requestRecord,
    timeline,
    logs,
    agentOutputs,
    detectedFailures,
    generatedAlerts,
    checklist,
    handoffs,
    tokenUsage: totalTokens,
    aiSource,
  };
}
