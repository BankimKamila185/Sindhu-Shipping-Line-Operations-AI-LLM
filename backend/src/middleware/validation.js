import { CONTAINER_SIZES, FAILURE_MODES } from '../config/constants.js';

const SAFE_TEXT_REGEX = /^[\w\s.,:;!?()\-/'&+#]+$/;
const CONTAINER_REGEX = /^[A-Z0-9-]{4,20}$/;

function sanitizeText(value, maxLen = 200) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function validateShippingRequestPayload(body) {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const customer = sanitizeText(body.customer, 120);
  const containerNumber = sanitizeText(body.containerNumber, 20).toUpperCase();
  const containerType = sanitizeText(body.containerType, 30);
  const cargo = sanitizeText(body.cargo, 80);
  const origin = sanitizeText(body.origin, 80);
  const destination = sanitizeText(body.destination, 80);
  const amendment = sanitizeText(body.amendment, 500);
  const mode = body.mode === 'original' ? 'original' : 'controlled';
  const injectedFailure = sanitizeText(body.injectedFailure || 'NONE', 40).toUpperCase();

  if (!customer || !SAFE_TEXT_REGEX.test(customer)) {
    return { valid: false, error: 'Valid customer name is required.' };
  }
  if (!containerNumber || !CONTAINER_REGEX.test(containerNumber)) {
    return {
      valid: false,
      error: 'Container number must be 4-20 uppercase alphanumeric characters or hyphens (e.g., CONT-1024).',
    };
  }
  if (!CONTAINER_SIZES.includes(containerType)) {
    return {
      valid: false,
      error: `Container size must be one of: ${CONTAINER_SIZES.join(', ')}`,
    };
  }
  if (!cargo || !SAFE_TEXT_REGEX.test(cargo)) {
    return { valid: false, error: 'Valid cargo type is required.' };
  }
  if (!origin || !SAFE_TEXT_REGEX.test(origin)) {
    return { valid: false, error: 'Valid origin port is required.' };
  }
  if (!destination || !SAFE_TEXT_REGEX.test(destination)) {
    return { valid: false, error: 'Valid destination port is required.' };
  }
  if (!amendment || amendment.length < 5) {
    return { valid: false, error: 'Amendment description must be at least 5 characters.' };
  }

  const allowedFailures = new Set(['NONE', ...FAILURE_MODES.map((f) => f.id)]);
  if (!allowedFailures.has(injectedFailure)) {
    return { valid: false, error: 'Invalid failure injection type.' };
  }

  return {
    valid: true,
    data: {
      customer,
      containerNumber,
      containerType,
      cargo,
      origin,
      destination,
      amendment,
      mode,
      injectedFailure,
    },
  };
}

export function validateSimulationPayload(body) {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Simulation payload must be a JSON object.' };
  }
  const failureType = sanitizeText(body.failureType, 40).toUpperCase();
  const validTypes = new Set(FAILURE_MODES.map((f) => f.id));
  if (!validTypes.has(failureType)) {
    return {
      valid: false,
      error: `failureType must be one of: ${[...validTypes].join(', ')}`,
    };
  }
  const variant = body.variant === 'improved' || body.variant === 'both' ? body.variant : 'original';
  return { valid: true, data: { failureType, variant } };
}
