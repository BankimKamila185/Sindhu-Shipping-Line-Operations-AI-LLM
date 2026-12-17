import { FAILURE_MODES } from '../config/constants.js';
import { executeShippingWorkflow } from './workflowEngine.js';
import { dataStore } from '../store/dataStore.js';

const SIMULATION_SCENARIOS = {
  DELEGATION_PING_PONG: {
    customer: 'Apex Textiles Ltd',
    containerNumber: 'CONT-3142',
    containerType: '40ft-HC',
    cargo: 'Textiles',
    origin: 'Chennai',
    destination: 'Dubai (Jebel Ali)',
    amendment: 'Change container from 20ft to 40ft-HC and update multi-carton tariff.',
  },
  CONFLICTING_OUTPUTS: {
    customer: 'ABC Logistics',
    containerNumber: 'CONT-1024',
    containerType: '40ft',
    cargo: 'Electronics',
    origin: 'Mumbai',
    destination: 'Singapore',
    amendment: 'Change container from 20ft to 40ft.',
  },
  STALE_SHARED_STATE: {
    customer: 'Indus Marine Exports',
    containerNumber: 'CONT-4091',
    containerType: '40ft',
    cargo: 'Automotive Parts',
    origin: 'Mumbai',
    destination: 'Singapore',
    amendment: 'Upgrade booking from 20ft to 40ft before vessel cut-off.',
  },
  TOOL_ERRORS_NOT_PASSED_ON: {
    customer: 'Deccan Pharma Corp',
    containerNumber: 'CONT-5518',
    containerType: '40ft-Reefer',
    cargo: 'Pharmaceuticals',
    origin: 'Nhava Sheva',
    destination: 'Rotterdam',
    amendment: 'Recalculate reefer bunker surcharge for 40ft-Reefer slot.',
  },
  ROLE_DRIFT: {
    customer: 'VoltEdge Energy',
    containerNumber: 'CONT-6620',
    containerType: '20ft',
    cargo: 'Lithium Batteries (DG)',
    origin: 'Mundra',
    destination: 'Hamburg',
    amendment: 'Add 20ft lithium battery pack shipment to existing booking.',
  },
  PREMATURE_TERMINATION: {
    customer: 'Meridian Petrochem',
    containerNumber: 'CONT-2088',
    containerType: '20ft',
    cargo: 'Industrial Solvents (DG)',
    origin: 'Nhava Sheva',
    destination: 'Rotterdam',
    amendment: 'Expedite departure slot for industrial solvent container.',
  },
};

export async function runFailureSimulation({ failureType, variant = 'both', customRequest = null }, { io = null } = {}) {
  const failureMeta = FAILURE_MODES.find((f) => f.id === failureType);
  if (!failureMeta) {
    throw new Error(`Unsupported failureType: ${failureType}`);
  }

  const baseScenario = customRequest || SIMULATION_SCENARIOS[failureType] || SIMULATION_SCENARIOS.CONFLICTING_OUTPUTS;
  const simulationId = dataStore.genId('SIM');

  let originalRun = null;
  let improvedRun = null;

  if (variant === 'original' || variant === 'both') {
    originalRun = await executeShippingWorkflow(
      {
        ...baseScenario,
        requestId: `${simulationId}-ORIG`,
        mode: 'original',
        injectedFailure: failureType,
      },
      { io, persist: true, source: 'simulation' }
    );
  }

  if (variant === 'improved' || variant === 'both') {
    improvedRun = await executeShippingWorkflow(
      {
        ...baseScenario,
        requestId: `${simulationId}-CTRL`,
        mode: 'controlled',
        injectedFailure: failureType,
      },
      { io, persist: true, source: 'simulation' }
    );
  }

  const result = {
    simulationId,
    failureType,
    failureMeta,
    isSimulated: true,
    scenario: baseScenario,
    variant,
    originalRun,
    improvedRun,
    comparison:
      originalRun && improvedRun
        ? {
            originalOutcome: originalRun.request.status,
            improvedOutcome: improvedRun.request.status,
            originalFailuresDetected: originalRun.detectedFailures.length,
            improvedFailuresDetected: improvedRun.detectedFailures.length,
            originalHandoffs: originalRun.handoffs,
            improvedHandoffs: improvedRun.handoffs,
            originalTokens: originalRun.tokenUsage,
            improvedTokens: improvedRun.tokenUsage,
            tokenDelta: originalRun.tokenUsage - improvedRun.tokenUsage,
            prevented: originalRun.detectedFailures.length > 0 && improvedRun.detectedFailures.length === 0,
          }
        : null,
    executedAt: new Date().toISOString(),
  };

  dataStore.saveSimulation(result);
  if (result.comparison) {
    dataStore.saveComparison(result);
  }

  if (io) {
    io.emit('simulation:completed', {
      simulationId,
      failureType,
      variant,
      comparison: result.comparison,
    });
  }

  return result;
}
