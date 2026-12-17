import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Clock,
  Activity,
  XCircle,
  Cpu,
  IndianRupee,
  Save,
  Terminal,
} from 'lucide-react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from 'recharts';
import { api } from '../services/api';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';

const PIE_COLORS = ['#2563eb', '#dc2626', '#d97706', '#0ea5e9', '#7c3aed', '#16a34a'];

const PIPELINE_AGENTS = [
  { id: 'Intake', hint: 'Extracts state' },
  { id: 'Pricing', hint: 'Tariff rule' },
  { id: 'Vessel-Capacity', hint: 'TEU slot' },
  { id: 'Compliance', hint: 'IMDG rule' },
  { id: 'Supervisor', hint: 'Checklist gate' },
];

const FRIENDLY_FAILURES = {
  DELEGATION_PING_PONG: '1. Agents Looping Back & Forth',
  CONFLICTING_OUTPUTS: '2. Mismatched Container Sizes',
  STALE_SHARED_STATE: '3. Using Outdated Booking Info',
  TOOL_ERRORS_NOT_PASSED_ON: '4. Hidden Pricing API Error',
  ROLE_DRIFT: '5. Pricing Doing Safety’s Job',
  PREMATURE_TERMINATION: '6. Skipping Safety Check',
};

export default function BackendPage({
  health,
  overview,
  alerts,
  liveWorkflow,
  onClearLiveWorkflow,
  onDataMutated,
}) {
  const [aiTesting, setAiTesting] = useState(false);
  const [aiPing, setAiPing] = useState(null);
  const [runningSample, setRunningSample] = useState(false);

  const [selectedFailure, setSelectedFailure] = useState('DELEGATION_PING_PONG');
  const [simRunning, setSimRunning] = useState(false);
  const [simResult, setSimResult] = useState(null);

  const [calcInputs, setCalcInputs] = useState({
    totalRequests: 2400,
    failedRequests: 312,
    tokensPerSuccess: 18000,
    tokensPerFailure: 41000,
    pricePerMillion: 60,
  });

  const [settingsForm, setSettingsForm] = useState({
    ollamaModel: health?.runtimeConfig?.ollamaModel || 'qwen2.5:3b-instruct',
    demoModePreferred: Boolean(health?.runtimeConfig?.demoModePreferred),
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  const handleTestAi = async () => {
    setAiTesting(true);
    try {
      const res = await api.testAi(
        'Explain in 1 short sentence how you validate container CONT-1024 upgrade from 20ft to 40ft.'
      );
      setAiPing(res);
    } finally {
      setAiTesting(false);
    }
  };

  const handleTriggerLiveRun = async (broken = false) => {
    setRunningSample(true);
    if (onClearLiveWorkflow) onClearLiveWorkflow();
    try {
      await api.createAndRunRequest({
        customer: 'ABC Logistics',
        containerNumber: 'CONT-1024',
        containerType: '40ft',
        cargo: 'Electronics',
        origin: 'Mumbai',
        destination: 'Singapore',
        amendment: 'Change container from 20ft to 40ft.',
        mode: broken ? 'original' : 'controlled',
        injectedFailure: broken ? 'CONFLICTING_OUTPUTS' : 'NONE',
      });
      if (onDataMutated) onDataMutated();
    } finally {
      setRunningSample(false);
    }
  };

  const handleRunSim = async () => {
    setSimRunning(true);
    try {
      const res = await api.runSimulation({ failureType: selectedFailure, variant: 'both' });
      setSimResult(res);
      if (onDataMutated) onDataMutated();
    } finally {
      setSimRunning(false);
    }
  };

  const handleResolveAlert = async (alertId) => {
    await api.resolveAlert(alertId);
    if (onDataMutated) onDataMutated();
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setSavedNotice('');
    try {
      await api.updateSettings(settingsForm);
      if (onDataMutated) onDataMutated();
      setSavedNotice('Saved!');
    } finally {
      setSavingSettings(false);
    }
  };

  const { activeRequest, thinking, steps, finished } = liveWorkflow;

  const getPipelineState = (agentId) => {
    if (!finished && thinking?.agent === agentId) return 'thinking';
    const agSteps = steps.filter((s) => s.agent === agentId);
    if (agSteps.length === 0) return '';
    const last = agSteps[agSteps.length - 1];
    if (last.status === 'error' || last.status === 'blocked') return 'err';
    if (last.status === 'warning') return 'warn';
    return 'done';
  };

  const completedAgentsCount = PIPELINE_AGENTS.filter((a) =>
    steps.some((s) => s.agent === a.id)
  ).length;
  const progressPct = finished ? 100 : Math.round((completedAgentsCount / PIPELINE_AGENTS.length) * 100);

  const calc = useMemo(() => {
    const total = Math.max(1, Number(calcInputs.totalRequests) || 0);
    const failed = Math.min(total, Math.max(0, Number(calcInputs.failedRequests) || 0));
    const succ = total - failed;
    const succCost = ((succ * calcInputs.tokensPerSuccess) / 1_000_000) * calcInputs.pricePerMillion;
    const failCost = ((failed * calcInputs.tokensPerFailure) / 1_000_000) * calcInputs.pricePerMillion;
    const totalCost = succCost + failCost;
    return {
      failureRate: (failed / total) * 100,
      totalCost,
      wastedShare: totalCost > 0 ? (failCost / totalCost) * 100 : 0,
    };
  }, [calcInputs]);

  const failureModes = overview?.failureModes || [];
  const pieData = failureModes.map((m) => ({
    name: m.shortName,
    value: m.baselineCount,
    share: m.baselineShare,
  }));
  const openAlerts = (alerts || []).filter((a) => !a.resolved);

  return (
    <div className="page-container">
      {/* 1. REAL-TIME AI MONITOR (AUTO-STREAMS FROM USER PAGE OR BUTTONS BELOW) */}
      <section className="section-block">
        <div className="card">
          <div className="card-header">
            <div>
              <h1 style={{ margin: 0, fontSize: 21, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Terminal size={21} color="#2563eb" /> Real-Time Backend &amp; AI Execution Monitor
              </h1>
              <p className="card-desc" style={{ fontSize: 13.5, marginTop: 3 }}>
                Watch live prompts sent to Ollama (<strong>{health?.runtimeConfig?.ollamaModel || 'qwen2.5:3b-instruct'}</strong>), raw AI JSON replies, response times, and failure checks — including requests submitted from the <strong>User Page</strong>.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleTestAi} disabled={aiTesting}>
                <Sparkles size={14} /> {aiTesting ? 'Asking Ollama...' : 'Quick AI Ping'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleTriggerLiveRun(false)}
                disabled={runningSample}
              >
                <Play size={14} /> {runningSample ? 'Running...' : 'Run Live 5-Agent Test'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleTriggerLiveRun(true)}
                disabled={runningSample}
              >
                Run Broken AI Demo
              </button>
            </div>
          </div>

          {aiPing && (
            <div className={`timeline-item ${aiPing.ollamaUsed ? 'success' : 'warning'}`} style={{ marginBottom: 14 }}>
              <div className="timeline-head">
                <strong>
                  {aiPing.ollamaUsed ? `Live Ollama Ping (${aiPing.model})` : 'Demo Fallback Ping'}
                </strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span className="badge slate tabular-nums">{aiPing.latencyMs} ms</span>
                  <span className="badge blue tabular-nums">
                    {aiPing.promptTokens} + {aiPing.evalTokens} = {aiPing.tokenUsage} tokens
                  </span>
                </div>
              </div>
              <div style={{ fontSize: 13 }}>{aiPing.content?.reply}</div>
              <div className="ai-json-box">{aiPing.rawText}</div>
            </div>
          )}

          {/* Live Socket.IO Pipeline */}
          <div style={{ padding: 14, borderRadius: 12, backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-default)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                {activeRequest
                  ? `Live Trace: ${activeRequest.requestId} — ${activeRequest.customer} (${activeRequest.containerNumber}, ${activeRequest.containerType})`
                  : 'Waiting for a booking request (submit on User Page or click "Run Live 5-Agent Test")...'}
              </div>
              {finished && (
                <StatusBadge
                  status={finished.request.status}
                  label={`${finished.request.status.toUpperCase()} · ${finished.tokenUsage.toLocaleString('en-IN')} tokens`}
                />
              )}
            </div>

            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progressPct}%` }} />
            </div>

            <div className="pipeline-strip">
              {PIPELINE_AGENTS.map((ag) => {
                const st = getPipelineState(ag.id);
                const step = [...steps].reverse().find((s) => s.agent === ag.id);
                return (
                  <div key={ag.id} className={`pipeline-node ${st}`}>
                    <div style={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>{ag.id}</span>
                      {st === 'thinking' && <span className="pulse-dot" style={{ color: '#2563eb' }} />}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {st === 'thinking'
                        ? 'Ollama thinking...'
                        : step
                          ? `${step.latencyMs ?? 0}ms · ${step.tokenUsage} tok`
                          : ag.hint}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Real-Time Prompt Being Processed Right Now */}
            {thinking && !finished && (
              <div className="prompt-live-box" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#60a5fa', marginBottom: 4 }}>
                  <span className="pulse-dot" />
                  <strong>{thinking.agent} Agent is calling Ollama ({health?.runtimeConfig?.ollamaModel})...</strong>
                </div>
                {thinking.promptPreview && (
                  <div style={{ color: '#cbd5e1' }}>Prompt: {thinking.promptPreview}</div>
                )}
              </div>
            )}

            {/* Live Steps Stream with Exact Prompt + Ollama Raw JSON */}
            {steps.length > 0 && (
              <div className="timeline-list" style={{ maxHeight: 380, overflowY: 'auto' }}>
                {steps.map((s, idx) => (
                  <div key={`${s.step}-${idx}`} className={`timeline-item ${s.status}`}>
                    <div className="timeline-head">
                      <strong style={{ fontSize: 13 }}>
                        Step {s.step}: {s.agent} — {s.label}
                      </strong>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {s.aiSource === 'ollama-local' ? (
                          <span className="badge green">Ollama · {s.model}</span>
                        ) : (
                          <span className="badge slate">{s.aiSource}</span>
                        )}
                        {s.latencyMs != null && (
                          <span className="badge slate tabular-nums">
                            <Clock size={11} /> {s.latencyMs} ms
                          </span>
                        )}
                        <span className="badge blue tabular-nums">
                          {s.promptTokens != null && s.evalTokens != null
                            ? `${s.promptTokens}p + ${s.evalTokens}o = ${s.tokenUsage} tok`
                            : `${s.tokenUsage} tok`}
                        </span>
                      </div>
                    </div>

                    <div style={{ fontSize: 13 }}>{s.message}</div>

                    {s.promptPreview && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>
                        <strong>Prompt sent:</strong> {s.promptPreview}
                      </div>
                    )}

                    {s.rawText && (
                      <div className="ai-json-box">
                        <div style={{ color: '#94a3b8', fontSize: 10.5, marginBottom: 3 }}>RAW AI OUTPUT:</div>
                        {s.rawText}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {finished?.detectedFailures?.length > 0 && (
              <div className="timeline-item error" style={{ marginTop: 12 }}>
                <strong>Failure Detection Engine Caught ({finished.detectedFailures.length}):</strong>{' '}
                {finished.detectedFailures.map((f) => `${f.failureType} — ${f.description}`).join(' | ')}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. BASELINE METRICS & 6 FAILURES SIMULATOR */}
      <section className="section-block">
        <div className="grid grid-4">
          <MetricCard label="Baseline Requests" value="2,400" foot="2,088 succeeded (87%)" icon={Activity} tone="blue" />
          <MetricCard label="Failed Requests" value="312" foot="13% failure rate" icon={XCircle} tone="red" />
          <MetricCard label="Weekly Tokens" value="50.38M" foot="18k ok / 41k fail avg" icon={Cpu} tone="orange" />
          <MetricCard label="Weekly Bill" value="₹3,022.56" foot="₹767.52 (25.39%) wasted" icon={IndianRupee} tone="green" />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">6 Failure Modes — Before vs After Simulator</h2>
              <p className="card-desc">Pick a failure mode and compare Old Unprotected vs Fixed Controlled execution</p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleRunSim} disabled={simRunning}>
                <Play size={14} /> {simRunning ? 'Simulating...' : 'Run Before & After Demo'}
              </button>
              {simResult && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSimResult(null)}>
                  <RotateCcw size={14} /> Reset
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-3">
            {failureModes.map((m) => {
              const active = selectedFailure === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedFailure(m.id)}
                  className="metric-card"
                  style={{
                    textAlign: 'left',
                    cursor: 'pointer',
                    borderColor: active ? 'var(--accent-blue)' : 'var(--border-default)',
                    backgroundColor: active ? 'var(--accent-blue-soft)' : 'var(--bg-surface)',
                  }}
                >
                  <div className="metric-top">
                    <strong style={{ fontSize: 13 }}>{FRIENDLY_FAILURES[m.id] || m.name}</strong>
                    <StatusBadge status={m.severity} label={`${m.baselineCount} (${m.baselineShare}%)`} />
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{m.plainExplanation}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--status-success)' }}>
                    <strong>Fix:</strong> {m.preventionMechanism}
                  </div>
                </button>
              );
            })}
          </div>

          {simResult && (
            <div className="grid grid-2" style={{ marginTop: 16 }}>
              <div className="timeline-item error">
                <div className="timeline-head">
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <AlertTriangle size={15} /> Before (Old Broken)
                  </strong>
                  <StatusBadge status={simResult.originalRun.request.status} />
                </div>
                <div style={{ fontSize: 12.5, marginBottom: 8 }}>
                  <strong>Detected:</strong> {simResult.originalRun.detectedFailures[0]?.description}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Hand-offs: {simResult.originalRun.handoffs} · Tokens: {simResult.originalRun.tokenUsage.toLocaleString('en-IN')}
                </div>
              </div>

              <div className="timeline-item success">
                <div className="timeline-head">
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ShieldCheck size={15} /> After (Fixed Controlled)
                  </strong>
                  <StatusBadge status={simResult.improvedRun.request.status} />
                </div>
                <div style={{ fontSize: 12.5, marginBottom: 8 }}>
                  {simResult.improvedRun.request.finalSummary}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Hand-offs: {simResult.improvedRun.handoffs} · Tokens: {simResult.improvedRun.tokenUsage.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 3. CHARTS, COST CALCULATOR, ALERTS & SETTINGS */}
      <section className="section-block">
        <div className="grid grid-2">
          <div className="card">
            <h2 className="card-title" style={{ marginBottom: 6 }}>312 Weekly Failures Breakdown</h2>
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={80}>
                    {pieData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val, name, p) => [`${val} (${p.payload.share}%)`, name]} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <div className="card-header" style={{ marginBottom: 10 }}>
              <h2 className="card-title">Cost Calculator</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setCalcInputs({
                    totalRequests: 2400,
                    failedRequests: 312,
                    tokensPerSuccess: 18000,
                    tokensPerFailure: 41000,
                    pricePerMillion: 60,
                  })
                }
              >
                Reset
              </button>
            </div>
            <div className="form-grid" style={{ marginBottom: 12 }}>
              <div className="form-field">
                <label className="form-label" htmlFor="bc-tot">Total Requests</label>
                <input
                  id="bc-tot"
                  type="number"
                  className="form-input tabular-nums"
                  value={calcInputs.totalRequests}
                  onChange={(e) => setCalcInputs({ ...calcInputs, totalRequests: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="bc-fail">Failed Requests</label>
                <input
                  id="bc-fail"
                  type="number"
                  className="form-input tabular-nums"
                  value={calcInputs.failedRequests}
                  onChange={(e) => setCalcInputs({ ...calcInputs, failedRequests: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="form-field full">
                <label className="form-label" htmlFor="bc-price">₹ per 1M Tokens</label>
                <input
                  id="bc-price"
                  type="number"
                  className="form-input tabular-nums"
                  value={calcInputs.pricePerMillion}
                  onChange={(e) => setCalcInputs({ ...calcInputs, pricePerMillion: Number(e.target.value) || 0 })}
                />
              </div>
            </div>
            <div className="grid grid-3" style={{ gap: 8 }}>
              <div className="metric-card" style={{ padding: 10 }}>
                <span className="metric-label">Failure Rate</span>
                <strong className="tabular-nums" style={{ fontSize: 18 }}>{calc.failureRate.toFixed(1)}%</strong>
              </div>
              <div className="metric-card" style={{ padding: 10 }}>
                <span className="metric-label">Total Cost</span>
                <strong className="tabular-nums" style={{ fontSize: 18, color: 'var(--accent-blue)' }}>
                  ₹{calc.totalCost.toFixed(2)}
                </strong>
              </div>
              <div className="metric-card" style={{ padding: 10 }}>
                <span className="metric-label">Wasted</span>
                <strong className="tabular-nums" style={{ fontSize: 18, color: 'var(--status-danger)' }}>
                  {calc.wastedShare.toFixed(1)}%
                </strong>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-2">
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Early Warning Alerts</h2>
              <span className="badge red">{openAlerts.length} open</span>
            </div>
            <div className="timeline-list" style={{ maxHeight: 240, overflowY: 'auto' }}>
              {(alerts || []).slice(0, 8).map((a) => (
                <div key={a.alertId} className={`timeline-item ${a.resolved ? 'success' : a.severity === 'critical' ? 'error' : 'warning'}`}>
                  <div className="timeline-head">
                    <strong style={{ fontSize: 12.5 }}>{a.alertName}</strong>
                    {a.resolved ? (
                      <span className="badge green"><CheckCircle2 size={12} /> Fixed</span>
                    ) : (
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => handleResolveAlert(a.alertId)}>
                        Mark Fixed
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: 12 }}>{a.message}</div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleSaveSettings} className="card">
            <div className="card-header">
              <h2 className="card-title">Ollama AI &amp; Storage Settings</h2>
              <StatusBadge
                status={health?.database?.connected ? 'healthy' : 'info'}
                label={health?.database?.connected ? 'MongoDB' : 'Demo Store'}
              />
            </div>
            <div className="form-field" style={{ marginBottom: 12 }}>
              <label className="form-label" htmlFor="bset-model">Local Ollama Model</label>
              <input
                id="bset-model"
                className="form-input mono-code"
                value={settingsForm.ollamaModel}
                onChange={(e) => setSettingsForm({ ...settingsForm, ollamaModel: e.target.value })}
              />
              {health?.ollama?.models?.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  {health.ollama.models.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className="btn btn-secondary btn-sm mono-code"
                      onClick={() => setSettingsForm({ ...settingsForm, ollamaModel: m })}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, marginBottom: 14, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={settingsForm.demoModePreferred}
                onChange={(e) => setSettingsForm({ ...settingsForm, demoModePreferred: e.target.checked })}
              />
              Fast Demo Mode (skip live Ollama)
            </label>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              {savedNotice ? <span className="badge green">{savedNotice}</span> : <span />}
              <button type="submit" className="btn btn-primary btn-sm" disabled={savingSettings}>
                <Save size={14} /> {savingSettings ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        </div>

        {/* Assignment Deliverables: Task 138.4 & Task 138.5 */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Tasks 138.3 – 138.5: Fix Table, Architecture &amp; Early Warning Signals</h2>
              <p className="card-desc">Complete assignment deliverables mapped directly to your live system</p>
            </div>
          </div>

          <div className="table-wrap" style={{ marginBottom: 18 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Failure Mode</th>
                  <th>Count (Share)</th>
                  <th>Why Multi-Agent Fails (138.1b)</th>
                  <th>Code Fix (138.3)</th>
                  <th>Early Warning Signal &amp; Threshold (138.5)</th>
                </tr>
              </thead>
              <tbody>
                {failureModes.map((m) => (
                  <tr key={m.id}>
                    <td><strong>{m.code}: {m.name}</strong></td>
                    <td className="tabular-nums">{m.baselineCount} ({m.baselineShare}%)</td>
                    <td style={{ fontSize: 12.5 }}>{m.rootCause}</td>
                    <td style={{ fontSize: 12.5, color: 'var(--status-success)' }}>{m.recommendedFix}</td>
                    <td><span className="badge orange">{m.threshold}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
            Task 138.4 — Is Multi-Agent the Right Design?
          </div>
          <div className="grid grid-3">
            <div className="metric-card">
              <strong style={{ fontSize: 13 }}>Free-Form Multi-Agent (Avoid)</strong>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Unclear ownership, no single source of truth, and errors hidden in prose caused 312 failures (25.39% wasted spend).
              </div>
            </div>
            <div className="metric-card">
              <strong style={{ fontSize: 13 }}>Single Agent + Tools</strong>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                Removes inter-agent hand-offs and stale shared state completely, ideal when one context window can hold all booking rules.
              </div>
            </div>
            <div className="metric-card" style={{ borderColor: '#bfdbfe', backgroundColor: 'var(--accent-blue-soft)' }}>
              <strong style={{ fontSize: 13, color: '#1e3a8a' }}>Fixed Workflow Graph (Recommended)</strong>
              <div style={{ fontSize: 12.5, color: '#1e3a8a' }}>
                Best for regulated shipping: fixed Intake → Pricing → Capacity → Compliance → Gate edges with versioned state, RBAC, and code-enforced checklists.
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
