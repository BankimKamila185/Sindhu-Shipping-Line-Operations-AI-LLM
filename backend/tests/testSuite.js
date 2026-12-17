import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/server.js';
import { createApiRouter } from '../src/routes/api.js';
import { dataStore } from '../src/store/dataStore.js';
import { ASSIGNMENT_BASELINE, FAILURE_MODES } from '../src/config/constants.js';
import { detectFailuresFromTrace } from '../src/services/failureDetectionEngine.js';

let server;
let baseUrl;

before(async () => {
  // Ensure tests run deterministically in demo mode without blocking on external Ollama latency
  dataStore.updateRuntimeConfig({ demoModePreferred: true });
  server = http.createServer(app);
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function apiFetch(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, body };
}

test('POST /api/ai/test returns structured AI diagnostic response', async () => {
  const res = await apiFetch('/api/ai/test', {
    method: 'POST',
    body: JSON.stringify({ prompt: 'Confirm container CONT-1024 upgrade.' }),
  });
  assert.equal(res.status, 200);
  assert.ok(res.body.model);
  assert.equal(typeof res.body.latencyMs, 'number');
  assert.ok(res.body.content);
});

test('GET /api/health returns service status and security headers', async () => {
  const res = await apiFetch('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('GET /api/overview returns exact assignment baseline metrics', async () => {
  const res = await apiFetch('/api/overview');
  assert.equal(res.status, 200);
  assert.equal(res.body.baseline.totalRequests, 2400);
  assert.equal(res.body.baseline.successfulRequests, 2088);
  assert.equal(res.body.baseline.failedRequests, 312);
  assert.equal(res.body.baseline.failureRate, 13);
  assert.equal(res.body.baseline.totalTokens, 50376000);
  assert.equal(res.body.baseline.totalWeeklyCost, 3022.56);
  assert.equal(res.body.baseline.failureSpendingShare, 25.39);
  assert.equal(res.body.baseline.isLiveMeasured, false);
});

test('GET /api/agents lists all 5 specialized agents', async () => {
  const res = await apiFetch('/api/agents');
  assert.equal(res.status, 200);
  const names = res.body.agents.map((a) => a.id);
  assert.deepEqual(names, ['Supervisor', 'Intake', 'Pricing', 'Vessel-Capacity', 'Compliance']);
});

test('POST /api/requests runs normal ABC Logistics amendment through all 5 agents cleanly', async () => {
  const res = await apiFetch('/api/requests', {
    method: 'POST',
    body: JSON.stringify({
      customer: 'ABC Logistics',
      containerNumber: 'CONT-1024',
      containerType: '40ft',
      cargo: 'Electronics',
      origin: 'Mumbai',
      destination: 'Singapore',
      amendment: 'Change container from 20ft to 40ft.',
      mode: 'controlled',
      injectedFailure: 'NONE',
    }),
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.request.status, 'completed');
  assert.equal(res.body.detectedFailures.length, 0);
  assert.equal(res.body.checklist.intakeCompleted, true);
  assert.equal(res.body.checklist.pricingCompleted, true);
  assert.equal(res.body.checklist.capacityCompleted, true);
  assert.equal(res.body.checklist.complianceCompleted, true);
  assert.equal(res.body.checklist.supervisorValidated, true);
});

test('POST /api/requests flags dangerous goods for mandatory human verification', async () => {
  const res = await apiFetch('/api/requests', {
    method: 'POST',
    body: JSON.stringify({
      customer: 'VoltEdge Energy',
      containerNumber: 'CONT-8899',
      containerType: '20ft',
      cargo: 'Lithium Batteries (DG)',
      origin: 'Mundra',
      destination: 'Hamburg',
      amendment: 'Add UN 3480 lithium battery packs.',
      mode: 'controlled',
      injectedFailure: 'NONE',
    }),
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.request.status, 'requires_verification');
  assert.equal(res.body.agentOutputs.compliance.dangerousGoods, true);
  assert.equal(res.body.agentOutputs.compliance.llmSelfApprovalBlocked, true);
});

test('All 6 failure simulations are detected in Mode A and prevented in Mode B', async () => {
  for (const mode of FAILURE_MODES) {
    const res = await apiFetch('/api/simulation/run', {
      method: 'POST',
      body: JSON.stringify({ failureType: mode.id, variant: 'both' }),
    });

    assert.equal(res.status, 200, `Simulation failed for ${mode.id}`);
    assert.ok(
      res.body.originalRun.detectedFailures.some((f) => f.failureType === mode.id),
      `Mode A should detect ${mode.id}`
    );
    assert.equal(
      res.body.improvedRun.detectedFailures.length,
      0,
      `Mode B should prevent ${mode.id}`
    );
    assert.equal(res.body.comparison.prevented, true, `Comparison should show ${mode.id} prevented`);
  }
});

test('POST /api/workflow/validate detects premature termination and missing checklist steps', async () => {
  const res = await apiFetch('/api/workflow/validate', {
    method: 'POST',
    body: JSON.stringify({
      requestId: 'VAL-TEST-01',
      logs: [{ agentName: 'Supervisor', action: 'declare_done', status: 'success', message: 'Done', stateVersion: 1 }],
      canonicalState: { version: 1, containerType: '40ft' },
      checklist: {
        intakeCompleted: true,
        pricingCompleted: true,
        capacityCompleted: true,
        complianceCompleted: false,
        supervisorValidated: true,
      },
    }),
  });

  assert.equal(res.status, 200);
  assert.equal(res.body.valid, false);
  assert.ok(res.body.missingMandatorySteps.includes('complianceCompleted'));
  assert.ok(res.body.detectedFailures.some((f) => f.failureType === 'PREMATURE_TERMINATION'));
});

test('GET /api/alerts & POST /api/alerts/:id/resolve manage alert lifecycle', async () => {
  const listRes = await apiFetch('/api/alerts');
  assert.equal(listRes.status, 200);
  const openAlert = listRes.body.alerts.find((a) => !a.resolved);
  assert.ok(openAlert, 'Expected at least one unresolved alert from previous failure tests');

  const resolveRes = await apiFetch(`/api/alerts/${openAlert.alertId}/resolve`, {
    method: 'POST',
  });
  assert.equal(resolveRes.status, 200);
  assert.equal(resolveRes.body.alert.resolved, true);

  const notFoundRes = await apiFetch('/api/alerts/NON_EXISTENT_ID/resolve', { method: 'POST' });
  assert.equal(notFoundRes.status, 404);
});

test('Input validation and HTTP method allow-list reject invalid requests', async () => {
  const badContainer = await apiFetch('/api/requests', {
    method: 'POST',
    body: JSON.stringify({
      customer: 'Test',
      containerNumber: 'invalid container!@#',
      containerType: '40ft',
      cargo: 'Electronics',
      origin: 'Mumbai',
      destination: 'Singapore',
      amendment: 'Valid amendment text',
    }),
  });
  assert.equal(badContainer.status, 400);

  const badSim = await apiFetch('/api/simulation/run', {
    method: 'POST',
    body: JSON.stringify({ failureType: 'UNKNOWN_FAILURE' }),
  });
  assert.equal(badSim.status, 400);

  const methodNotAllowed = await fetch(`${baseUrl}/api/health`, { method: 'DELETE' });
  assert.equal(methodNotAllowed.status, 405);
});

test('Cost baseline formulas match assignment Task 138.2 values', () => {
  const failureRate = (ASSIGNMENT_BASELINE.failedRequests / ASSIGNMENT_BASELINE.totalRequests) * 100;
  const totalTokens =
    ASSIGNMENT_BASELINE.successfulRequests * ASSIGNMENT_BASELINE.avgTokensPerSuccess +
    ASSIGNMENT_BASELINE.failedRequests * ASSIGNMENT_BASELINE.avgTokensPerFailure;
  const totalCost = (totalTokens / 1_000_000) * ASSIGNMENT_BASELINE.tokenPricePerMillion;
  const failCost = (ASSIGNMENT_BASELINE.failedRequestTokens / 1_000_000) * ASSIGNMENT_BASELINE.tokenPricePerMillion;
  const failShare = (failCost / totalCost) * 100;

  assert.equal(Number(failureRate.toFixed(2)), 13);
  assert.equal(totalTokens, 50376000);
  assert.equal(Number(totalCost.toFixed(2)), 3022.56);
  assert.equal(Number(failShare.toFixed(2)), 25.39);
});

test('Independent failure detector unit check covers all 6 detection rules', () => {
  const failures = detectFailuresFromTrace({
    requestId: 'UNIT-1',
    canonicalState: { version: 2, containerType: '40ft' },
    agentOutputs: {
      pricing: { containerTypeAssessed: '20ft' },
      capacity: { containerTypeChecked: '40ft' },
    },
    checklist: {
      intakeCompleted: true,
      pricingCompleted: true,
      capacityCompleted: true,
      complianceCompleted: false,
      supervisorValidated: true,
    },
    logs: [
      { agentName: 'Supervisor', action: 'handoff', status: 'info', handoffFrom: 'Supervisor', handoffTo: 'Pricing', stateVersion: 2 },
      { agentName: 'Pricing', action: 'handoff', status: 'info', handoffFrom: 'Pricing', handoffTo: 'Supervisor', stateVersion: 2 },
      { agentName: 'Supervisor', action: 'handoff', status: 'info', handoffFrom: 'Supervisor', handoffTo: 'Pricing', stateVersion: 2 },
      { agentName: 'Pricing', action: 'handoff', status: 'info', handoffFrom: 'Pricing', handoffTo: 'Supervisor', stateVersion: 2 },
      { agentName: 'Vessel-Capacity', action: 'check_teu', status: 'warning', stateVersion: 1 },
      { agentName: 'Pricing', action: 'calculate_tariff', status: 'success', stateVersion: 2, metadata: { toolOk: false, errorCode: '503' } },
      { agentName: 'Pricing', action: 'classify_dangerous_goods', status: 'warning', stateVersion: 2, metadata: { attemptedTool: 'classify_dangerous_goods' } },
      { agentName: 'Supervisor', action: 'declare_done', status: 'error', stateVersion: 2 },
    ],
  });

  const detectedTypes = new Set(failures.map((f) => f.failureType));
  assert.equal(detectedTypes.size, 6);
});
