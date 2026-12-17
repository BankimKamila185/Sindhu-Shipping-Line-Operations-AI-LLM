import express from 'express';
import {
  ASSIGNMENT_BASELINE,
  FAILURE_MODES,
  AGENT_ROLES,
  CONTAINER_SIZES,
  CARGO_TYPES,
  PORTS,
} from '../config/constants.js';
import { isMongoConnected } from '../config/db.js';
import { dataStore } from '../store/dataStore.js';
import { checkOllamaHealth, testOllamaDirect } from '../services/ollamaClient.js';
import { executeShippingWorkflow } from '../services/workflowEngine.js';
import { runFailureSimulation } from '../services/simulationService.js';
import { detectFailuresFromTrace } from '../services/failureDetectionEngine.js';
import { getEarlyWarningRulesSpec } from '../services/earlyWarningEngine.js';
import { validateShippingRequestPayload, validateSimulationPayload } from '../middleware/validation.js';

export function createApiRouter(io) {
  const router = express.Router();

  // Quick AI Ping / Live Proof Endpoint
  router.post('/ai/test', async (req, res) => {
    const prompt =
      typeof req.body?.prompt === 'string' && req.body.prompt.trim().length > 0
        ? req.body.prompt.trim().slice(0, 300)
        : undefined;
    const result = await testOllamaDirect(prompt);
    res.json(result);
  });

  // Health & status check
  router.get('/health', async (_req, res) => {
    const ollama = await checkOllamaHealth();
    const cfg = dataStore.getRuntimeConfig();
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: {
        connected: isMongoConnected(),
        mode: isMongoConnected() ? 'mongodb' : 'demo',
      },
      ollama,
      runtimeConfig: cfg,
    });
  });

  // Overview payload (separates assignment baseline from live session telemetry)
  router.get('/overview', async (_req, res) => {
    const [requests, alerts, failures] = await Promise.all([
      dataStore.getRequests(8),
      dataStore.getAlerts(8),
      dataStore.getFailures(10),
    ]);

    res.json({
      baseline: ASSIGNMENT_BASELINE,
      failureModes: FAILURE_MODES,
      liveMetrics: dataStore.getLiveMetrics(),
      agentStats: dataStore.getAgentStats(),
      recentRequests: requests,
      latestAlerts: alerts,
      recentFailures: failures,
      metadataOptions: {
        containerSizes: CONTAINER_SIZES,
        cargoTypes: CARGO_TYPES,
        ports: PORTS,
      },
    });
  });

  // POST /api/requests — create & execute shipping amendment request through all 5 agents
  router.post('/requests', async (req, res) => {
    const validation = validateShippingRequestPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    try {
      const result = await executeShippingWorkflow(validation.data, {
        io,
        persist: true,
        source: 'live_workflow',
      });
      return res.status(201).json(result);
    } catch (err) {
      return res.status(500).json({ error: `Workflow execution failed: ${err.message}` });
    }
  });

  // GET /api/requests — list processed shipping requests
  router.get('/requests', async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const requests = await dataStore.getRequests(limit);
    res.json({ requests });
  });

  // POST /api/agents/run — run multi-agent pipeline directly (alias/control endpoint)
  router.post('/agents/run', async (req, res) => {
    const validation = validateShippingRequestPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }
    try {
      const result = await executeShippingWorkflow(validation.data, {
        io,
        persist: true,
        source: 'live_workflow',
      });
      return res.status(200).json(result);
    } catch (err) {
      return res.status(500).json({ error: `Agent run failed: ${err.message}` });
    }
  });

  // GET /api/agents — agent definitions + live operational metrics
  router.get('/agents', async (_req, res) => {
    const stats = dataStore.getAgentStats();
    const agents = AGENT_ROLES.map((role) => {
      const stat = stats.find((s) => s.agentName === role.id) || {};
      return { ...role, ...stat };
    });
    res.json({ agents });
  });

  // GET /api/agents/logs — inspect agent execution logs
  router.get('/agents/logs', async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 250);
    const requestId = typeof req.query.requestId === 'string' ? req.query.requestId.trim() : undefined;
    const agentName = typeof req.query.agentName === 'string' ? req.query.agentName.trim() : undefined;
    const logs = await dataStore.getLogs({ requestId, agentName, limit });
    res.json({ logs });
  });

  // POST /api/simulation/run — execute one of the 6 failure simulations (original, improved, or both)
  router.post('/simulation/run', async (req, res) => {
    const validation = validateSimulationPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }
    try {
      const result = await runFailureSimulation(validation.data, { io });
      return res.status(200).json(result);
    } catch (err) {
      return res.status(500).json({ error: `Simulation failed: ${err.message}` });
    }
  });

  // GET /api/simulations — recent simulation runs
  router.get('/simulations', (_req, res) => {
    res.json({ simulations: dataStore.getSimulations(20) });
  });

  // POST /api/comparison/run — run custom shipping request side-by-side in Mode A vs Mode B
  router.post('/comparison/run', async (req, res) => {
    const validation = validateShippingRequestPayload(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }
    try {
      const scenario = validation.data;
      const failureType =
        scenario.injectedFailure && scenario.injectedFailure !== 'NONE'
          ? scenario.injectedFailure
          : 'CONFLICTING_OUTPUTS';
      const result = await runFailureSimulation(
        { failureType, variant: 'both', customRequest: scenario },
        { io }
      );
      return res.status(200).json(result);
    } catch (err) {
      return res.status(500).json({ error: `Comparison failed: ${err.message}` });
    }
  });

  // GET /api/failures — failure catalog + detected failure records
  router.get('/failures', async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 200);
    const detectedFailures = await dataStore.getFailures(limit);
    res.json({
      baselineTotalFailed: ASSIGNMENT_BASELINE.failedRequests,
      failureModes: FAILURE_MODES,
      detectedFailures,
    });
  });

  // GET /api/analytics — baseline + live analytics + dynamic cost formulas
  router.get('/analytics', (_req, res) => {
    const live = dataStore.getLiveMetrics();
    const comparisons = dataStore.getComparisons(20);
    const cfg = dataStore.getRuntimeConfig();

    const calcRate = (failed, total) => (total > 0 ? Number(((failed / total) * 100).toFixed(2)) : 0);

    res.json({
      baseline: ASSIGNMENT_BASELINE,
      failureModes: FAILURE_MODES,
      liveMetrics: {
        ...live,
        failureRate: calcRate(live.failedRequests, live.totalRequests),
        failureSpendingShare:
          live.totalCost > 0 ? Number(((live.failedCost / live.totalCost) * 100).toFixed(2)) : 0,
        toolErrorRate:
          live.toolCallsTotal > 0 ? Number(((live.toolErrorsTotal / live.toolCallsTotal) * 100).toFixed(2)) : 0,
      },
      comparisonsSummary: {
        totalRuns: comparisons.length,
        modeAFailures: comparisons.filter((c) => c.originalRun?.detectedFailures?.length > 0).length,
        modeBFailures: comparisons.filter((c) => c.improvedRun?.detectedFailures?.length > 0).length,
      },
      tokenPricePerMillion: cfg.tokenPricePerMillion,
    });
  });

  // GET /api/alerts — early warning alerts & rule definitions
  router.get('/alerts', async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 200);
    const alerts = await dataStore.getAlerts(limit);
    res.json({
      rules: getEarlyWarningRulesSpec(),
      alerts,
    });
  });

  // POST /api/alerts/:id/resolve — mark an alert resolved
  router.post('/alerts/:id/resolve', async (req, res) => {
    const alertId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!alertId || alertId.length > 40) {
      return res.status(400).json({ error: 'Invalid alert ID.' });
    }
    const updated = await dataStore.resolveAlert(alertId);
    if (!updated) {
      return res.status(404).json({ error: 'Alert not found.' });
    }
    if (io) {
      io.emit('alert:resolved', updated);
    }
    return res.json({ alert: updated });
  });

  // POST /api/workflow/validate — run independent failure detection engine & completion validator on a trace
  router.post('/workflow/validate', (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object') {
      return res.status(400).json({ error: 'Validation payload must be a JSON object.' });
    }
    const requestId = typeof body.requestId === 'string' ? body.requestId.trim() : dataStore.genId('VAL');
    const logs = Array.isArray(body.logs) ? body.logs : [];
    const canonicalState = body.canonicalState && typeof body.canonicalState === 'object' ? body.canonicalState : {};
    const agentOutputs = body.agentOutputs && typeof body.agentOutputs === 'object' ? body.agentOutputs : {};
    const checklist = body.checklist && typeof body.checklist === 'object' ? body.checklist : {};

    const detectedFailures = detectFailuresFromTrace({
      requestId,
      logs,
      canonicalState,
      agentOutputs,
      checklist,
      source: 'live_workflow',
    });

    const mandatorySteps = ['intakeCompleted', 'pricingCompleted', 'capacityCompleted', 'complianceCompleted'];
    const missingSteps = mandatorySteps.filter((s) => !checklist[s]);

    return res.json({
      requestId,
      valid: detectedFailures.length === 0 && missingSteps.length === 0,
      missingMandatorySteps: missingSteps,
      detectedFailures,
    });
  });

  // Settings endpoints
  router.get('/settings', async (_req, res) => {
    const ollama = await checkOllamaHealth();
    res.json({
      config: dataStore.getRuntimeConfig(),
      ollama,
      databaseConnected: isMongoConnected(),
    });
  });

  router.post('/settings', (req, res) => {
    const body = req.body || {};
    const patch = {};
    if (typeof body.ollamaModel === 'string' && body.ollamaModel.trim().length > 0 && body.ollamaModel.length <= 80) {
      patch.ollamaModel = body.ollamaModel.trim();
    }
    if (typeof body.ollamaBaseUrl === 'string' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(body.ollamaBaseUrl.trim())) {
      patch.ollamaBaseUrl = body.ollamaBaseUrl.trim();
    }
    if (body.defaultWorkflowMode === 'original' || body.defaultWorkflowMode === 'controlled') {
      patch.defaultWorkflowMode = body.defaultWorkflowMode;
    }
    if (typeof body.demoModePreferred === 'boolean') {
      patch.demoModePreferred = body.demoModePreferred;
    }
    if (typeof body.tokenPricePerMillion === 'number' && body.tokenPricePerMillion > 0 && body.tokenPricePerMillion <= 10000) {
      patch.tokenPricePerMillion = body.tokenPricePerMillion;
    }
    const updated = dataStore.updateRuntimeConfig(patch);
    res.json({ config: updated });
  });

  return router;
}
