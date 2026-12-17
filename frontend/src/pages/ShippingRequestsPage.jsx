import React, { useEffect, useState } from 'react';
import { Play, CheckCircle2, AlertCircle, Sparkles, Clock } from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import StatusBadge from '../components/StatusBadge';

const CONTAINER_OPTIONS = ['20ft', '40ft', '40ft-HC', '20ft-Reefer', '40ft-Reefer'];
const CARGO_OPTIONS = [
  'Electronics',
  'Textiles',
  'Pharmaceuticals',
  'Machinery',
  'Lithium Batteries (DG)',
  'Industrial Solvents (DG)',
  'Perishable Food',
  'Automotive Parts',
];
const PORTS = [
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
const FAILURE_INJECTION_OPTIONS = [
  { value: 'NONE', label: 'No Error (Normal Run)' },
  { value: 'DELEGATION_PING_PONG', label: 'Error 1: Agents Looping Back & Forth' },
  { value: 'CONFLICTING_OUTPUTS', label: 'Error 2: Mismatched Container Sizes' },
  { value: 'STALE_SHARED_STATE', label: 'Error 3: Reading Outdated Info' },
  { value: 'TOOL_ERRORS_NOT_PASSED_ON', label: 'Error 4: Hidden Pricing API Error' },
  { value: 'ROLE_DRIFT', label: 'Error 5: Pricing Doing Safety Job' },
  { value: 'PREMATURE_TERMINATION', label: 'Error 6: Skipping Safety Check' },
];

const PIPELINE_AGENTS = [
  { id: 'Intake', hint: 'Reads form' },
  { id: 'Pricing', hint: 'Calculates price' },
  { id: 'Vessel-Capacity', hint: 'Checks ship space' },
  { id: 'Compliance', hint: 'Safety check' },
  { id: 'Supervisor', hint: 'Final approval' },
];

export default function ShippingRequestsPage({ onDataMutated }) {
  const [form, setForm] = useState({
    customer: 'ABC Logistics',
    containerNumber: 'CONT-1024',
    containerType: '40ft',
    cargo: 'Electronics',
    origin: 'Mumbai',
    destination: 'Singapore',
    amendment: 'Change container from 20ft to 40ft.',
    mode: 'controlled',
    injectedFailure: 'NONE',
  });

  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [thinkingAgent, setThinkingAgent] = useState(null);
  const [liveSteps, setLiveSteps] = useState([]);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [showRawJson, setShowRawJson] = useState(false);

  const loadHistory = async () => {
    try {
      const res = await api.getRequests();
      setHistory(res.requests || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHistory();
    const socket = getSocket();
    const onThinking = (payload) => setThinkingAgent({ agent: payload.agent, label: payload.label });
    const onStep = (payload) => {
      if (payload?.step) {
        setThinkingAgent(null);
        setLiveSteps((prev) => [...prev, payload.step]);
      }
    };
    socket.on('workflow:thinking', onThinking);
    socket.on('workflow:step', onStep);
    return () => {
      socket.off('workflow:thinking', onThinking);
      socket.off('workflow:step', onStep);
    };
  }, []);

  const applyPreset = (preset) => {
    if (preset === 'standard') {
      setForm({
        customer: 'ABC Logistics',
        containerNumber: 'CONT-1024',
        containerType: '40ft',
        cargo: 'Electronics',
        origin: 'Mumbai',
        destination: 'Singapore',
        amendment: 'Change container from 20ft to 40ft.',
        mode: 'controlled',
        injectedFailure: 'NONE',
      });
    } else if (preset === 'dg') {
      setForm({
        customer: 'VoltEdge Energy',
        containerNumber: 'CONT-6620',
        containerType: '20ft',
        cargo: 'Lithium Batteries (DG)',
        origin: 'Mundra',
        destination: 'Hamburg',
        amendment: 'Add UN 3480 lithium battery shipment.',
        mode: 'controlled',
        injectedFailure: 'NONE',
      });
    } else if (preset === 'failure') {
      setForm({
        customer: 'ABC Logistics',
        containerNumber: 'CONT-1024',
        containerType: '40ft',
        cargo: 'Electronics',
        origin: 'Mumbai',
        destination: 'Singapore',
        amendment: 'Change container from 20ft to 40ft.',
        mode: 'original',
        injectedFailure: 'CONFLICTING_OUTPUTS',
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setRunning(true);
    setLiveSteps([]);
    setThinkingAgent(null);
    setResult(null);

    try {
      const res = await api.createAndRunRequest(form);
      setResult(res);
      await loadHistory();
      if (onDataMutated) onDataMutated();
    } catch (err) {
      setError(err.message || 'Could not process request');
    } finally {
      setRunning(false);
      setThinkingAgent(null);
    }
  };

  const displayedSteps = result ? result.timeline : liveSteps;

  const getPipelineNodeState = (agentName) => {
    if (running && thinkingAgent?.agent === agentName) return 'thinking';
    const agentSteps = displayedSteps.filter((s) => s.agent === agentName);
    if (agentSteps.length === 0) return '';
    const last = agentSteps[agentSteps.length - 1];
    if (last.status === 'error' || last.status === 'blocked') return 'err';
    if (last.status === 'warning') return 'warn';
    return 'done';
  };

  return (
    <div className="section-stack">
      <div className="plain-note">
        <strong>How this works:</strong> Fill out (or pick) a shipping change below and click <strong>Run with Local AI</strong>. Watch each of the 5 AI agents think one by one using your local Ollama model.
      </div>

      <div className="grid grid-2">
        {/* Clean Request Form */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">1. Enter Booking Change</h2>
              <p className="card-desc">Pick a quick example or type your own</p>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset('standard')}>
                Normal Booking
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset('dg')}>
                Dangerous Cargo
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => applyPreset('failure')}>
                Broken AI Demo
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="req-customer">Customer Name</label>
              <input
                id="req-customer"
                className="form-input"
                value={form.customer}
                onChange={(e) => setForm({ ...form, customer: e.target.value })}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="req-container">Container Number</label>
              <input
                id="req-container"
                className="form-input mono-code"
                value={form.containerNumber}
                onChange={(e) => setForm({ ...form, containerNumber: e.target.value.toUpperCase() })}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="req-size">New Size</label>
              <select
                id="req-size"
                className="form-select"
                value={form.containerType}
                onChange={(e) => setForm({ ...form, containerType: e.target.value })}
              >
                {CONTAINER_OPTIONS.map((sz) => (
                  <option key={sz} value={sz}>{sz}</option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="req-cargo">Cargo Type</label>
              <select
                id="req-cargo"
                className="form-select"
                value={form.cargo}
                onChange={(e) => setForm({ ...form, cargo: e.target.value })}
              >
                {CARGO_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="req-origin">From Port</label>
              <select
                id="req-origin"
                className="form-select"
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
              >
                {PORTS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="req-dest">To Port</label>
              <select
                id="req-dest"
                className="form-select"
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
              >
                {PORTS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="req-mode">System Protection</label>
              <select
                id="req-mode"
                className="form-select"
                value={form.mode}
                onChange={(e) => setForm({ ...form, mode: e.target.value })}
              >
                <option value="controlled">Fixed System (Protected)</option>
                <option value="original">Old System (Can Break)</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="req-failure">Optional Test Error</label>
              <select
                id="req-failure"
                className="form-select"
                value={form.injectedFailure}
                onChange={(e) => setForm({ ...form, injectedFailure: e.target.value })}
              >
                {FAILURE_INJECTION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div className="form-field full">
              <label className="form-label" htmlFor="req-amendment">What needs to change?</label>
              <textarea
                id="req-amendment"
                rows={2}
                className="form-textarea"
                value={form.amendment}
                onChange={(e) => setForm({ ...form, amendment: e.target.value })}
                required
              />
            </div>

            {error && (
              <div className="form-field full">
                <div className="badge red"><AlertCircle size={14} /> {error}</div>
              </div>
            )}

            <div className="form-field full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={running}>
                <Play size={15} />
                {running ? 'AI Agents Working...' : 'Run with Local AI'}
              </button>
            </div>
          </form>
        </div>

        {/* Live AI Progress & Plain-English Answer */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Sparkles size={16} color="#2563eb" /> 2. Watch the 5 AI Agents Work
              </h2>
              <p className="card-desc">Each box lights up as your local Ollama AI finishes its check</p>
            </div>
            <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={showRawJson}
                onChange={(e) => setShowRawJson(e.target.checked)}
              />
              Technical JSON
            </label>
          </div>

          <div className="pipeline-strip">
            {PIPELINE_AGENTS.map((ag) => {
              const state = getPipelineNodeState(ag.id);
              const isThinking = state === 'thinking';
              const stepForAgent = [...displayedSteps].reverse().find((s) => s.agent === ag.id);
              return (
                <div key={ag.id} className={`pipeline-node ${state}`}>
                  <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>{ag.id}</span>
                    {isThinking && <span className="pulse-dot" style={{ color: '#2563eb' }} />}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {isThinking
                      ? 'Thinking...'
                      : stepForAgent
                        ? `Done (${stepForAgent.latencyMs ?? 0}ms)`
                        : ag.hint}
                  </div>
                </div>
              );
            })}
          </div>

          {running && thinkingAgent && (
            <div className="badge blue" style={{ marginBottom: 12, padding: '6px 12px' }}>
              <span className="pulse-dot" />
              <strong>{thinkingAgent.agent}</strong> is thinking with local Ollama AI...
            </div>
          )}

          {!result && !running && (
            <div style={{ padding: '28px 12px', color: 'var(--text-muted)', textAlign: 'center' }}>
              Press <strong>Run with Local AI</strong> on the left to see the 5 AI agents answer in real time.
            </div>
          )}

          {result && (
            <div
              className={`timeline-item ${result.request.status === 'completed' ? 'success' : result.request.status === 'failed' ? 'error' : 'warning'}`}
              style={{ marginBottom: 12 }}
            >
              <div className="timeline-head">
                <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={15} /> Final Decision: {result.request.status.replace('_', ' ').toUpperCase()}
                </strong>
                <span className={`badge ${result.aiSource === 'ollama-local' ? 'green' : 'orange'}`}>
                  {result.aiSource === 'ollama-local' ? 'Answered by Ollama AI' : result.aiSource}
                </span>
              </div>
              <div style={{ fontSize: 13 }}>{result.request.finalSummary}</div>
              {result.detectedFailures.length > 0 && (
                <div style={{ marginTop: 6, fontSize: 12.5, color: 'var(--status-danger)' }}>
                  <strong>Problem Caught:</strong> {result.detectedFailures[0].description}
                </div>
              )}
            </div>
          )}

          <div className="timeline-list" style={{ maxHeight: 310, overflowY: 'auto' }}>
            {displayedSteps.map((step, idx) => (
              <div key={`${step.step}-${idx}`} className={`timeline-item ${step.status}`}>
                <div className="timeline-head">
                  <strong style={{ fontSize: 13 }}>
                    Step {step.step}: {step.agent}
                  </strong>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {step.aiSource === 'ollama-local' && (
                      <span className="badge green">AI: {step.model}</span>
                    )}
                    {step.latencyMs !== null && step.latencyMs !== undefined && (
                      <span className="badge slate tabular-nums">
                        <Clock size={11} /> {(step.latencyMs / 1000).toFixed(2)}s
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ fontSize: 13 }}>{step.message}</div>
                {showRawJson && step.aiOutput && (
                  <div className="ai-json-box">{JSON.stringify(step.aiOutput, null, 2)}</div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Simple History */}
      <div className="card">
        <div className="card-header" style={{ marginBottom: 10 }}>
          <h2 className="card-title">Past Requests</h2>
          <span className="badge slate">{history.length} saved</span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Booking</th>
                <th>Mode</th>
                <th>AI Engine</th>
                <th>Result</th>
                <th>Summary</th>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 10).map((r) => (
                <tr key={r.requestId}>
                  <td className="mono-code">{r.requestId}</td>
                  <td>
                    <strong>{r.customer}</strong> · {r.containerNumber} ({r.containerType})
                  </td>
                  <td><StatusBadge status={r.mode === 'controlled' ? 'info' : 'warning'} label={r.mode === 'controlled' ? 'Fixed' : 'Old'} /></td>
                  <td>
                    <StatusBadge
                      status={r.aiSource === 'ollama-local' ? 'success' : 'slate'}
                      label={r.aiSource === 'ollama-local' ? 'Ollama AI' : 'Demo'}
                    />
                  </td>
                  <td><StatusBadge status={r.status} /></td>
                  <td style={{ maxWidth: 280, fontSize: 12.5 }}>{r.finalSummary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
