const BASE_RATES_INR = {
  '20ft': 68000,
  '40ft': 118000,
  '40ft-HC': 132000,
  '20ft-Reefer': 98000,
  '40ft-Reefer': 164000,
};

const ROUTE_MULTIPLIERS = {
  'Mumbai->Singapore': 1.15,
  'Nhava Sheva->Rotterdam': 1.45,
  'Chennai->Dubai (Jebel Ali)': 1.1,
  'Mundra->Hamburg': 1.48,
  'Mumbai->Colombo': 0.92,
  'Chennai->Port Klang': 1.08,
};

const VESSEL_SCHEDULE = [
  {
    vesselId: 'VSL-SM-01',
    vesselName: 'MV Sindhu Meridian',
    route: 'Mumbai->Singapore',
    available20ft: 42,
    available40ft: 19,
    reeferPlugs: 8,
    etd: '2026-12-08T14:00:00Z',
  },
  {
    vesselId: 'VSL-SA-04',
    vesselName: 'MV Sindhu Arabian',
    route: 'Nhava Sheva->Rotterdam',
    available20ft: 28,
    available40ft: 14,
    reeferPlugs: 10,
    etd: '2026-12-09T09:30:00Z',
  },
  {
    vesselId: 'VSL-SC-07',
    vesselName: 'MV Sindhu Coromandel',
    route: 'Chennai->Dubai (Jebel Ali)',
    available20ft: 35,
    available40ft: 22,
    reeferPlugs: 6,
    etd: '2026-12-07T20:00:00Z',
  },
  {
    vesselId: 'VSL-SG-09',
    vesselName: 'MV Sindhu Gateway',
    route: 'Mundra->Hamburg',
    available20ft: 16,
    available40ft: 9,
    reeferPlugs: 4,
    etd: '2026-12-10T06:00:00Z',
  },
];

const DANGEROUS_CARGO_RULES = [
  {
    keyword: 'lithium',
    imdgClass: 'Class 9 - Miscellaneous Dangerous Substances (UN 3480)',
    requiresOfficerVerification: true,
  },
  {
    keyword: 'solvent',
    imdgClass: 'Class 3 - Flammable Liquids (UN 1993)',
    requiresOfficerVerification: true,
  },
  {
    keyword: 'dg',
    imdgClass: 'IMDG Regulated Dangerous Goods',
    requiresOfficerVerification: true,
  },
  {
    keyword: 'chemical',
    imdgClass: 'Class 8 / Hazardous Chemical Cargo',
    requiresOfficerVerification: true,
  },
  {
    keyword: 'explosive',
    imdgClass: 'Class 1 - Explosives (Restricted)',
    requiresOfficerVerification: true,
  },
];

/**
 * Deterministic container & amendment validation owned by Intake Agent.
 */
export function validateContainerAndAmendment(request) {
  const containerValid = /^[A-Z0-9-]{4,20}$/.test(request.containerNumber);
  const amendmentText = (request.amendment || '').toLowerCase();

  // Detect requested target size from amendment text if explicitly mentioned (e.g. "20ft to 40ft")
  let detectedOldSize = null;
  if (amendmentText.includes('20ft') && request.containerType.startsWith('40ft')) {
    detectedOldSize = '20ft';
  }

  return {
    valid: containerValid,
    canonicalRecord: {
      version: 2,
      customer: request.customer,
      containerNumber: request.containerNumber,
      containerType: request.containerType,
      previousContainerType: detectedOldSize,
      cargo: request.cargo,
      origin: request.origin,
      destination: request.destination,
      amendment: request.amendment,
      updatedBy: 'Intake',
      updatedAt: new Date().toISOString(),
    },
  };
}

/**
 * Deterministic Pricing API / tariff calculation.
 * The LLM cannot independently approve or fabricate tariff amounts.
 */
export function calculateDeterministicTariff(canonicalState, { simulateToolFailure = false } = {}) {
  if (simulateToolFailure) {
    return {
      ok: false,
      errorCode: 'PRICING_API_503',
      errorMessage: 'Tariff Engine Timeout: Upstream bunker surcharge service returned HTTP 503.',
      retryable: true,
    };
  }

  const size = canonicalState.containerType || '40ft';
  const baseRate = BASE_RATES_INR[size] || 118000;
  const routeKey = `${canonicalState.origin}->${canonicalState.destination}`;
  const multiplier = ROUTE_MULTIPLIERS[routeKey] || 1.2;
  const amendmentAdminFee = 6800;
  const freightTotal = Math.round(baseRate * multiplier);
  const totalINR = freightTotal + amendmentAdminFee;

  return {
    ok: true,
    currency: 'INR',
    containerTypeAssessed: size,
    baseRateINR: baseRate,
    routeMultiplier: multiplier,
    amendmentFeeINR: amendmentAdminFee,
    estimatedCostINR: totalINR,
    pricingRuleId: 'RULE-TARIFF-2026-V2',
  };
}

/**
 * Deterministic Vessel Capacity check.
 * The LLM cannot independently approve vessel slots.
 */
export function checkDeterministicVesselCapacity(canonicalState) {
  const routeKey = `${canonicalState.origin}->${canonicalState.destination}`;
  const vessel =
    VESSEL_SCHEDULE.find((v) => v.route === routeKey) || {
      vesselId: 'VSL-SL-ALT',
      vesselName: 'MV Sindhu Express',
      route: routeKey,
      available20ft: 24,
      available40ft: 12,
      reeferPlugs: 5,
      etd: '2026-12-11T10:00:00Z',
    };

  const size = canonicalState.containerType || '40ft';
  const is40 = size.startsWith('40ft');
  const isReefer = size.includes('Reefer');
  const slotsAvailable = is40 ? vessel.available40ft : vessel.available20ft;
  const reeferOk = !isReefer || vessel.reeferPlugs > 0;
  const approved = slotsAvailable > 0 && reeferOk;

  return {
    ok: true,
    approved,
    vesselId: vessel.vesselId,
    vesselName: vessel.vesselName,
    etd: vessel.etd,
    containerTypeChecked: size,
    teuRequired: is40 ? 2 : 1,
    slotsAvailable,
    reeferPlugsAvailable: vessel.reeferPlugs,
    capacityRuleId: 'RULE-VESSEL-ALLOC-V3',
  };
}

/**
 * Deterministic Cargo & Dangerous Goods Compliance check.
 * Never grants regulatory clearance solely from LLM output.
 */
export function checkDeterministicCompliance(canonicalState) {
  const cargoLower = `${canonicalState.cargo || ''} ${canonicalState.amendment || ''}`.toLowerCase();
  const matchedRule = DANGEROUS_CARGO_RULES.find((r) => cargoLower.includes(r.keyword));

  if (matchedRule) {
    return {
      ok: true,
      dangerousGoods: true,
      imdgClass: matchedRule.imdgClass,
      requiresAdditionalVerification: true,
      llmSelfApprovalBlocked: true,
      complianceStatus: 'HOLD_FOR_DG_OFFICER',
      complianceRuleId: 'RULE-IMDG-SAFETY-01',
      note: 'Dangerous goods flagged by deterministic screening. Manual IMDG officer sign-off required; LLM cannot self-certify regulatory approval.',
    };
  }

  return {
    ok: true,
    dangerousGoods: false,
    imdgClass: 'General Non-Hazardous Cargo',
    requiresAdditionalVerification: false,
    llmSelfApprovalBlocked: true,
    complianceStatus: 'CLEARED_STANDARD_RULES',
    complianceRuleId: 'RULE-CARGO-STD-02',
    note: 'Standard non-DG cargo cleared by deterministic cargo matrix.',
  };
}
