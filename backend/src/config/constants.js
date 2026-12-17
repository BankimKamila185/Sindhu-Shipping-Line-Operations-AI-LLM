export const ASSIGNMENT_BASELINE = {
  label: 'Assignment Baseline Data (Week 1 — Static Reference Dataset)',
  isLiveMeasured: false,
  totalRequests: 2400,
  successfulRequests: 2088,
  failedRequests: 312,
  failureRate: 13.0,
  successRate: 87.0,
  avgTokensPerSuccess: 18000,
  avgTokensPerFailure: 41000,
  successfulRequestTokens: 37584000,
  failedRequestTokens: 12792000,
  totalTokens: 50376000,
  tokenPricePerMillion: 60,
  currency: 'INR',
  currencySymbol: '₹',
  successfulRequestCost: 2255.04,
  failedRequestCost: 767.52,
  totalWeeklyCost: 3022.56,
  failureSpendingShare: 25.39,
};

export const FAILURE_MODES = [
  {
    id: 'DELEGATION_PING_PONG',
    code: 'F1',
    name: 'Delegation Ping-Pong',
    shortName: 'Ping-Pong',
    baselineCount: 74,
    baselineShare: 23.72,
    severity: 'warning',
    typicalLogPattern: 'Six or more hand-offs between Supervisor and Pricing',
    plainExplanation:
      'Supervisor and Pricing repeatedly pass the amendment back and forth without a clear routing limit or escalation rule, burning tokens without converging.',
    rootCause:
      'Unclear ownership boundaries and unbounded retry loops between Supervisor and Pricing.',
    earlyWarningSignal: 'Hand-off count between any agent pair exceeds 3',
    threshold: '> 3 hand-offs',
    recommendedFix:
      'Enforce a hard limit of maximum 3 hand-offs with an explicit routing table and automatic human/supervisor escalation.',
    preventionMechanism: 'Max 3 hand-offs + deterministic routing table',
  },
  {
    id: 'CONFLICTING_OUTPUTS',
    code: 'F2',
    name: 'Conflicting Outputs Not Reconciled',
    shortName: 'Conflicting Outputs',
    baselineCount: 60,
    baselineShare: 19.23,
    severity: 'warning',
    typicalLogPattern: 'Contradictory fields in the final record (e.g., Pricing 20ft vs Capacity 40ft)',
    plainExplanation:
      'Agents interpret unstructured message text differently—Pricing quotes a 20ft container while Vessel-Capacity reserves a 40ft slot—producing an inconsistent booking record.',
    rootCause:
      'No single source of truth; agents parse free-text amendments independently instead of reading a canonical record.',
    earlyWarningSignal: 'Mismatch on any critical canonical field (containerType, cargo, origin, destination)',
    threshold: 'Any critical field conflict',
    recommendedFix:
      'Maintain one centralized authoritative booking state owned by Intake with automated conflict detection before downstream execution.',
    preventionMechanism: 'Canonical booking state owned by Intake + conflict check',
  },
  {
    id: 'STALE_SHARED_STATE',
    code: 'F3',
    name: 'Stale Shared State',
    shortName: 'Stale State',
    baselineCount: 52,
    baselineShare: 16.67,
    severity: 'warning',
    typicalLogPattern: 'Version mismatch in the state store (agent read an older snapshot)',
    plainExplanation:
      'Vessel-Capacity or another downstream agent reads a cached booking snapshot from before Intake updated the amendment, validating outdated container dimensions.',
    rootCause:
      'Unversioned shared state without optimistic concurrency control or snapshot freshness verification.',
    earlyWarningSignal: 'Agent readStateVersion !== currentCanonicalVersion',
    threshold: 'Version mismatch (delta != 0)',
    recommendedFix:
      'Attach monotonically increasing version numbers to canonical booking state and reject stale writes/reads via optimistic concurrency checks.',
    preventionMechanism: 'Versioned state store + optimistic concurrency validation',
  },
  {
    id: 'TOOL_ERRORS_NOT_PASSED_ON',
    code: 'F4',
    name: 'Tool Errors Not Passed On',
    shortName: 'Tool Errors Ignored',
    baselineCount: 47,
    baselineShare: 15.06,
    severity: 'warning',
    typicalLogPattern: 'Error in tool result ignored; agent still reported "done"',
    plainExplanation:
      'A deterministic tool (such as the Pricing Rate API) returns an error or times out, but the agent hides the error in prose and reports task completion.',
    rootCause:
      'Errors buried inside natural-language messages instead of typed exceptions and explicit failure propagation.',
    earlyWarningSignal: 'Tool error rate exceeds 2% or structured tool status !== ok',
    threshold: 'Tool error rate > 2% or unpropagated tool failure',
    recommendedFix:
      'Raise structured tool exceptions, apply bounded retries with backoff, propagate error status explicitly, and escalate failed tasks.',
    preventionMechanism: 'Structured tool error propagation + retry + escalation',
  },
  {
    id: 'ROLE_DRIFT',
    code: 'F5',
    name: 'Role Drift',
    shortName: 'Role Drift',
    baselineCount: 41,
    baselineShare: 13.14,
    severity: 'critical',
    typicalLogPattern: 'Dangerous-goods classification appears in Pricing agent output',
    plainExplanation:
      'An agent steps outside its assigned domain—for example, Pricing attempts to classify hazardous/dangerous goods instead of delegating to Compliance.',
    rootCause:
      'Permissive tool access and prompt-only boundaries without server-side RBAC enforcement.',
    earlyWarningSignal: 'Agent attempts an action or tool call outside its RBAC permission list',
    threshold: 'Any unauthorized action (0 tolerance)',
    recommendedFix:
      'Enforce strict role-based permissions and tool allow-lists in backend code so Pricing cannot invoke or output compliance classifications.',
    preventionMechanism: 'Code-enforced RBAC + per-agent tool allow-lists',
  },
  {
    id: 'PREMATURE_TERMINATION',
    code: 'F6',
    name: 'Premature Termination',
    shortName: 'Premature Termination',
    baselineCount: 38,
    baselineShare: 12.18,
    severity: 'critical',
    typicalLogPattern: 'Supervisor declared task done before Compliance step completed',
    plainExplanation:
      'The Supervisor marks an amendment workflow as completed before all mandatory checks—especially Compliance dangerous-goods verification—have executed.',
    rootCause:
      'Completion determined by LLM conversational judgement rather than an enforced state-machine checklist.',
    earlyWarningSignal: 'Workflow reaches terminal status with any mandatory checklist item incomplete',
    threshold: 'Any missing mandatory step',
    recommendedFix:
      'Enforce an explicit completion checklist in backend code that blocks final approval until Intake, Pricing, Capacity, and Compliance all succeed.',
    preventionMechanism: 'Hard-coded mandatory completion checklist gate',
  },
];

export const CONTAINER_SIZES = ['20ft', '40ft', '40ft-HC', '20ft-Reefer', '40ft-Reefer'];

export const CARGO_TYPES = [
  'Electronics',
  'Textiles',
  'Pharmaceuticals',
  'Machinery',
  'Lithium Batteries (DG)',
  'Industrial Solvents (DG)',
  'Perishable Food',
  'Automotive Parts',
];

export const PORTS = [
  'Mumbai',
  'Nhava Sheva',
  'Chennai',
  'Mundra',
  'Singapore',
  'Rotterdam',
  'Dubai (Jebel Ali)',
  'Colombo',
  'Port Klang',
  'Hamburg',
];

export const AGENT_ROLES = [
  {
    id: 'Supervisor',
    name: 'Supervisor Agent',
    role: 'Orchestration & Final Validation',
    permissions: ['assign_task', 'track_progress', 'validate_completion', 'escalate'],
    forbiddenActions: ['calculate_tariff', 'reserve_vessel_slot', 'classify_dangerous_goods'],
    description:
      'Coordinates Intake, Pricing, Vessel-Capacity, and Compliance agents, enforces hand-off limits, and runs final completion checklist validation.',
  },
  {
    id: 'Intake',
    name: 'Intake Agent',
    role: 'Request Extraction & Canonical State Owner',
    permissions: ['parse_amendment', 'validate_container', 'write_canonical_state'],
    forbiddenActions: ['calculate_tariff', 'classify_dangerous_goods', 'finalize_workflow'],
    description:
      'Extracts structured shipping amendment parameters, validates container IDs and formats, and owns the versioned canonical booking state.',
  },
  {
    id: 'Pricing',
    name: 'Pricing Agent',
    role: 'Tariff & Surcharge Calculation',
    permissions: ['calculate_tariff', 'read_canonical_state', 'report_pricing_error'],
    forbiddenActions: ['classify_dangerous_goods', 'approve_compliance', 'override_capacity'],
    description:
      'Calculates amendment fees, freight deltas, and port surcharges via deterministic mock pricing rules while reporting tool errors explicitly.',
  },
  {
    id: 'Vessel-Capacity',
    name: 'Vessel-Capacity Agent',
    role: 'TEU Slot & Vessel Allocation Check',
    permissions: ['query_vessel_schedule', 'check_teu_availability', 'read_canonical_state'],
    forbiddenActions: ['calculate_tariff', 'classify_dangerous_goods', 'modify_canonical_container'],
    description:
      'Queries deterministic vessel schedules and TEU capacity tables for the requested route and container size using the latest state version.',
  },
  {
    id: 'Compliance',
    name: 'Compliance Agent',
    role: 'Cargo & Dangerous Goods Screening',
    permissions: ['check_cargo_rules', 'flag_dangerous_goods', 'read_canonical_state'],
    forbiddenActions: ['calculate_tariff', 'reserve_vessel_slot', 'issue_regulatory_certificate'],
    description:
      'Screens cargo categories against mock IMDG/compliance rules, flags dangerous goods for mandatory human officer verification, and never self-approves regulatory clearance.',
  },
];
