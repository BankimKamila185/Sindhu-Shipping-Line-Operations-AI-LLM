# How the Five AI Agents Work — Detailed Technical & Operational Guide

**Project:** Sindhu Shipping Line Operations — Multi-Agent AI Failure Diagnosis & Monitoring System  
**Local LLM:** Ollama (`http://localhost:11434`, default model `qwen2.5:3b-instruct`)

---

## 1. Core Design Philosophy: Hybrid LLM + Deterministic Rules

In enterprise shipping logistics, an LLM should **explain, route, and summarize**, while **deterministic code** must enforce money, ship capacity, safety compliance, and permissions.

1. **Local LLM Layer (`backend/src/services/ollamaClient.js`):**
   - Sends each agent's specialized `systemPrompt` and contextual `userPrompt` to local Ollama (`POST http://localhost:11434/api/chat`) with `stream: false`, `format: "json"`, `temperature: 0.15`, `num_predict: 220`, and a `45,000 ms` timeout (`OLLAMA_TIMEOUT_MS`).
   - Extracts real token counts (`prompt_eval_count` + `eval_count`) and measures `latencyMs`.
   - If Ollama or the configured model is unavailable—or if Demo Mode is enabled—it falls back cleanly to `fallbackBuilder()`.
2. **Deterministic Rules Layer (`backend/src/services/shippingRules.js`):**
   - `validateContainerAndAmendment()` validates container IDs (`^[A-Z0-9-]{4,20}$`) and creates the authoritative `version: 2` canonical record.
   - `calculateDeterministicTariff()` computes freight using `BASE_RATES_INR`, `ROUTE_MULTIPLIERS`, and the `₹6,800` amendment fee.
   - `checkDeterministicVesselCapacity()` checks mock vessel schedules (`MV Sindhu Meridian`, `MV Sindhu Arabian`, etc.) and TEU availability (`1 TEU` for 20ft, `2 TEU` for 40ft).
   - `checkDeterministicCompliance()` screens cargo against `DANGEROUS_CARGO_RULES` (`lithium`, `solvent`, `dg`, `chemical`, `explosive`) and sets `llmSelfApprovalBlocked: true`.

---

## 2. Step-by-Step Execution Pipeline (`workflowEngine.js`)

When a request arrives (`POST /api/requests`), `executeShippingWorkflow()` runs 7 stages and streams live Socket.IO events (`workflow:started`, `workflow:thinking`, `workflow:step`, `request:completed`):

1. **Step 1 — Supervisor Initial Routing:** Assigns the request to Intake (`handoffs = 1`, `stateVersion = 1`).
2. **Step 2 — Intake Canonical State Extraction:** Validates the container and creates the single source of truth (`canonicalState`, `version: 2`).
3. **Step 3 — Pricing Agent Tariff Calculation:** Reads `canonicalState`, runs `calculateDeterministicTariff()`, and asks Ollama to summarize the quote.
   - *Mode B Protections:* Caps hand-offs at `<= 3` (`F1`), reads only Intake's canonical `containerType` (`F2`), catches/retries API errors (`F4`), and blocks `classify_dangerous_goods` via RBAC (`F5`).
4. **Step 4 — Vessel-Capacity Agent Slot Validation:** Runs `checkDeterministicVesselCapacity()` against the `v2` state.
   - *Mode B Protection:* Optimistic concurrency check rejects any stale `v1` snapshot (`F3`).
5. **Step 5 — Compliance Agent Cargo Screening:** Runs `checkDeterministicCompliance()` and flags dangerous goods as `HOLD_FOR_DG_OFFICER` (`requires_verification`).
6. **Step 6 — Supervisor Final Validation Gate:** Verifies all 4 mandatory checklist flags (`intakeCompleted`, `pricingCompleted`, `capacityCompleted`, `complianceCompleted`) before approving (`F6`).
7. **Step 7 — Independent Failure Detection & Early Warning Engine:** `detectFailuresFromTrace()` inspects the logs and `evaluateEarlyWarnings()` emits real-time alerts (`alert:new`).

---

## 3. Agent Specifications & RBAC Matrix

Defined in `backend/src/services/agents/definitions.js` and `backend/src/config/constants.js`:

- **Supervisor Agent:** Allowed `assign_task`, `track_progress`, `validate_completion`, `escalate`. Forbidden from calculating tariffs, reserving slots, or classifying dangerous goods.
- **Intake Agent:** Allowed `parse_amendment`, `validate_container`, `write_canonical_state`. Owns canonical state `v2`.
- **Pricing Agent:** Allowed `calculate_tariff`, `read_canonical_state`, `report_pricing_error`. Blocked from `classify_dangerous_goods`.
- **Vessel-Capacity Agent:** Allowed `query_vessel_schedule`, `check_teu_availability`, `read_canonical_state`.
- **Compliance Agent:** Allowed `check_cargo_rules`, `flag_dangerous_goods`, `read_canonical_state`. Never self-approves regulatory clearance.
