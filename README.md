# Sindhu Shipping Line Operations — Multi-Agent AI Failure Diagnosis & Monitoring System

**Course / Problem Statement:** 118 Sindhu Shipping Line Operations (*Why Did the Agents Get Stuck? Diagnosing Multi-Agent Failure Modes from Logs — Tasks 138.1 to 138.5*)

A full-stack operational monitoring, simulation, and diagnosis application demonstrating how a five-agent AI workflow processes container booking amendments, how six multi-agent coordination failures occur, how an independent detection engine catches them, how their token costs add up, and how a controlled workflow architecture prevents them.

---

## 1. Technology Stack

- **Frontend:** React 19, Vite 6, JavaScript, Custom CSS (with `@media print` invoice support), Recharts, Lucide React, Socket.IO Client
- **Backend:** Node.js, Express.js, REST APIs, Socket.IO, Helmet, CORS, Express Rate Limit
- **Local AI:** Ollama (`http://localhost:11434`, default model `qwen2.5:3b-instruct`) via backend proxy only, with automatic deterministic Demo Mode fallback
- **Database:** MongoDB (`mongoose`) with automatic fallback to a seeded in-memory Demo Store when MongoDB is unavailable

---

## 2. Two-View Application Design

1. **User Page (`http://localhost:5173/#user`)** — [UserPage.jsx](frontend/src/pages/UserPage.jsx)
   - Customer booking change portal with 1-click presets (**Normal Example**, **Dangerous Cargo Example**).
   - Live 4-stage progress bar, **Booking Summary**, itemized **Pricing Breakdown** (Base Freight, Route Multiplier, Amendment Processing Fee, Total in `₹`), **Vessel & Space** details, and **Cargo Safety** classification.
   - **Generate Invoice (`INV-XXXX`)** button opening a printable Freight Amendment Invoice (`Print / Save as PDF`).

2. **Backend & Live AI Monitor (`http://localhost:5173/#backend`)** — [BackendPage.jsx](frontend/src/pages/BackendPage.jsx)
   - Real-time Socket.IO execution stream (`workflow:started`, `workflow:thinking`, `workflow:step`, `request:completed`) showing exact prompts sent to Ollama, raw AI JSON replies, response times (`ms`), and prompt/output token counts.
   - **Quick AI Ping** (`POST /api/ai/test`) and **Run Live 5-Agent Test** / **Run Broken AI Demo**.
   - **Before vs After Simulator** for all 6 failure modes, **312 Weekly Failures Pie Chart**, interactive **Cost Calculator**, **Early Warning Alerts** (**Mark Fixed**), **Tasks 138.3–138.5 Deliverables Table**, and **Ollama Settings**.

---

## 3. Five Specialized Agents & Deterministic Rules

1. **Supervisor Agent** — Coordinates routing, enforces the maximum 3 hand-offs limit, and validates the final completion checklist.
2. **Intake Agent** — Extracts booking amendments, validates container IDs, and owns the versioned canonical booking state.
3. **Pricing Agent** — Computes tariffs via deterministic JS pricing rules (`shippingRules.js`) and reports structured tool errors. Blocked by RBAC from classifying dangerous goods.
4. **Vessel-Capacity Agent** — Validates TEU availability against deterministic vessel schedules using the latest canonical state version.
5. **Compliance Agent** — Screens cargo categories against deterministic IMDG rules and holds dangerous goods for human officer verification.

---

## 4. Six Failure Modes, Fixes & Early Warning Rules

| Code | Failure Mode | Baseline Count (Share) | Detection / Early Warning Rule | Controlled Mode Fix |
| :--- | :--- | :---: | :--- | :--- |
| **F1** | Delegation Ping-Pong | 74 (`23.72%`) | Hand-offs > 3 | Max 3 hand-offs + routing table + escalation |
| **F2** | Conflicting Outputs Not Reconciled | 60 (`19.23%`) | Any critical canonical field conflict | Centralized Intake-owned canonical state |
| **F3** | Stale Shared State | 52 (`16.67%`) | State version mismatch | Versioned state + optimistic concurrency check |
| **F4** | Tool Errors Not Passed On | 47 (`15.06%`) | Tool error hidden or rate > 2% | Typed exceptions, bounded retry, and escalation |
| **F5** | Role Drift | 41 (`13.14%`) | Any unauthorized action (Critical) | Code-enforced RBAC tool allow-lists |
| **F6** | Premature Termination | 38 (`12.18%`) | Any missing mandatory step (Critical) | Hard-coded completion checklist gate |

---

## 5. Baseline Cost Summary (Week 1 Reference)

- **Total Requests:** `2,400` (`2,088` successful = `87%`, `312` failed = `13%`)
- **Tokens:** `37,584,000` (successful @ `18,000` avg) + `12,792,000` (failed @ `41,000` avg) = **`50,376,000` total tokens**
- **Blended Price:** `₹60` per million tokens
- **Weekly Cost:** `₹2,255.04` (successful) + `₹767.52` (failed) = **`₹3,022.56` total**
- **Failure Spending Share:** **`25.39%`**

---

## 6. Setup, Running & Testing

```bash
# Install backend and frontend dependencies
npm run install:all

# Terminal 1 — Start Backend (127.0.0.1:5001)
npm run dev:backend

# Terminal 2 — Start Frontend (127.0.0.1:5173)
npm run dev:frontend

# Run automated backend test suite (12 tests)
npm run test:backend

# Build production frontend bundle
npm run build:frontend
```

### REST API Endpoints

- `GET /api/health` — Backend, MongoDB, and Ollama health diagnostics
- `POST /api/ai/test` — Quick live Ollama prompt diagnostic
- `GET /api/overview` — Assignment baseline metrics, live session telemetry, and recent items
- `POST /api/requests` / `GET /api/requests` — Submit and list shipping amendment requests
- `POST /api/agents/run` / `GET /api/agents` / `GET /api/agents/logs` — Agent execution, RBAC info, and logs
- `POST /api/simulation/run` / `POST /api/comparison/run` — Run failure simulations & Mode A vs Mode B comparisons
- `GET /api/failures` / `GET /api/analytics` — Failure catalog, detector findings, and cost analytics
- `GET /api/alerts` / `POST /api/alerts/:id/resolve` — Early warning alerts and resolution
- `POST /api/workflow/validate` — Independent failure detector & completion checklist validator
- `GET /api/settings` / `POST /api/settings` — Read/update local Ollama and runtime configuration

A formatted PDF copy of the full project documentation is available at `Sindhu_Shipping_Line_Project_Documentation.pdf`.
