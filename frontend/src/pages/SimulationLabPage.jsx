import React, { useEffect, useState } from 'react';
import { Play, RotateCcw, ShieldCheck, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';

const FRIENDLY_NAMES = {
  DELEGATION_PING_PONG: '1. Agents Looping Back & Forth',
  CONFLICTING_OUTPUTS: '2. Agents Using Different Container Sizes',
  STALE_SHARED_STATE: '3. Agent Using Outdated Booking Info',
  TOOL_ERRORS_NOT_PASSED_ON: '4. Pricing Error Hidden Inside Text',
  ROLE_DRIFT: '5. Pricing Agent Doing Safety’s Job',
  PREMATURE_TERMINATION: '6. Finishing Before Safety Check',
};

export default function SimulationLabPage({ onDataMutated }) {
  const [failureModes, setFailureModes] = useState([]);
  const [selectedFailure, setSelectedFailure] = useState('DELEGATION_PING_PONG');
  const [running, setRunning] = useState(false);
  const [simResult, setSimResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getFailures().then((res) => setFailureModes(res.failureModes || [])).catch(() => {});
  }, []);

  const selectedMeta = failureModes.find((m) => m.id === selectedFailure);

  const handleRunSimulation = async (variant = 'both') => {
    setRunning(true);
    setError('');
    try {
      const res = await api.runSimulation({ failureType: selectedFailure, variant });
      setSimResult(res);
      if (onDataMutated) onDataMutated();
    } catch (err) {
      setError(err.message || 'Simulation failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="section-stack">
      <div className="plain-note">
        <strong>How to use Simulation Lab:</strong> Pick one of the 6 AI mistakes below, then click <strong>Run Before & After Demo</strong>. You will see the broken old system on the left and our fixed system on the right.
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">1. Pick a Mistake to Simulate</h2>
            <p className="card-desc">Each card tests a real multi-agent failure using your local AI</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={running}
              onClick={() => handleRunSimulation('both')}
            >
              <Play size={15} /> {running ? 'Running Demo...' : 'Run Before & After Demo'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => { setSimResult(null); setError(''); }}
              disabled={running}
            >
              <RotateCcw size={15} /> Reset
            </button>
          </div>
        </div>

        <div className="grid grid-3" style={{ gap: 10 }}>
          {failureModes.map((mode) => {
            const active = selectedFailure === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setSelectedFailure(mode.id)}
                className="metric-card"
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: active ? 'var(--accent-blue)' : 'var(--border-default)',
                  backgroundColor: active ? 'var(--accent-blue-soft)' : 'var(--bg-surface)',
                }}
              >
                <div className="metric-top">
                  <strong style={{ fontSize: 13.5 }}>{FRIENDLY_NAMES[mode.id] || mode.name}</strong>
                  <StatusBadge status={mode.severity} />
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{mode.plainExplanation}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Seen {mode.baselineCount} times ({mode.baselineShare}% of failures)
                </div>
              </button>
            );
          })}
        </div>

        {selectedMeta && (
          <div style={{ marginTop: 14, padding: 12, borderRadius: 8, backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border-default)', fontSize: 13 }}>
            <div><strong>How our fix stops it:</strong> {selectedMeta.recommendedFix}</div>
          </div>
        )}

        {error && <div className="badge red" style={{ marginTop: 12 }}>{error}</div>}
      </div>

      {simResult && (
        <div className="section-stack">
          {simResult.comparison && (
            <div className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">2. Result Summary (Simulated Run)</h2>
                  <p className="card-desc">Comparing the Old Broken System vs our New Fixed System</p>
                </div>
                <StatusBadge
                  status={simResult.comparison.prevented ? 'success' : 'warning'}
                  label={simResult.comparison.prevented ? 'Problem Prevented!' : 'Review'}
                />
              </div>

              <div className="grid grid-kpi">
                <div className="metric-card">
                  <span className="metric-label">Old System Result</span>
                  <StatusBadge status={simResult.comparison.originalOutcome} />
                  <span className="metric-foot">Errors caught: {simResult.comparison.originalFailuresDetected}</span>
                </div>
                <div className="metric-card">
                  <span className="metric-label">Fixed System Result</span>
                  <StatusBadge status={simResult.comparison.improvedOutcome} />
                  <span className="metric-foot">Errors: {simResult.comparison.improvedFailuresDetected}</span>
                </div>
                <div className="metric-card">
                  <span className="metric-label">Agent Hand-offs</span>
                  <div className="metric-value tabular-nums">
                    {simResult.comparison.originalHandoffs} → {simResult.comparison.improvedHandoffs}
                  </div>
                </div>
                <div className="metric-card">
                  <span className="metric-label">Tokens Used</span>
                  <div className="metric-value tabular-nums" style={{ fontSize: 18 }}>
                    {simResult.comparison.originalTokens.toLocaleString('en-IN')} →{' '}
                    {simResult.comparison.improvedTokens.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-2">
            {simResult.originalRun && (
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title" style={{ color: 'var(--status-danger)' }}>
                      Before: Old Broken System
                    </h2>
                    <p className="card-desc">No limits, no shared state lock, no checklist</p>
                  </div>
                  <StatusBadge status={simResult.originalRun.request.status} />
                </div>

                {simResult.originalRun.detectedFailures.length > 0 && (
                  <div className="timeline-item error" style={{ marginBottom: 10 }}>
                    <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <AlertTriangle size={14} /> Failure Detected:
                    </strong>
                    <div style={{ fontSize: 12.5, marginTop: 4 }}>
                      {simResult.originalRun.detectedFailures[0].description}
                    </div>
                  </div>
                )}

                <div className="timeline-list">
                  {simResult.originalRun.timeline.map((step) => (
                    <div key={step.step} className={`timeline-item ${step.status}`}>
                      <div className="timeline-head">
                        <strong style={{ fontSize: 12.5 }}>Step {step.step}: {step.agent}</strong>
                        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                          {step.aiSource === 'ollama-local' && (
                            <span className="badge green">Ollama · {step.latencyMs}ms</span>
                          )}
                          <StatusBadge status={step.status} />
                        </div>
                      </div>
                      <div style={{ fontSize: 12.5 }}>{step.message}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {simResult.improvedRun && (
              <div className="card">
                <div className="card-header">
                  <div>
                    <h2 className="card-title" style={{ color: 'var(--status-success)' }}>
                      After: Fixed Protected System
                    </h2>
                    <p className="card-desc">Enforced rules in code prevent the failure</p>
                  </div>
                  <StatusBadge status={simResult.improvedRun.request.status} />
                </div>

                <div className="timeline-item success" style={{ marginBottom: 10 }}>
                  <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <ShieldCheck size={14} /> Safe Outcome:
                  </strong>
                  <div style={{ fontSize: 12.5, marginTop: 4 }}>
                    {simResult.improvedRun.request.finalSummary}
                  </div>
                </div>

                <div className="timeline-list">
                  {simResult.improvedRun.timeline.map((step) => (
                    <div key={step.step} className={`timeline-item ${step.status}`}>
                      <div className="timeline-head">
                        <strong style={{ fontSize: 12.5 }}>Step {step.step}: {step.agent}</strong>
                        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                          {step.aiSource === 'ollama-local' && (
                            <span className="badge green">Ollama · {step.latencyMs}ms</span>
                          )}
                          <StatusBadge status={step.status} />
                        </div>
                      </div>
                      <div style={{ fontSize: 12.5 }}>{step.message}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
