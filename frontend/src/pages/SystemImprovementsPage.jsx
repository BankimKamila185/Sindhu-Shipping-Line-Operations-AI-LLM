import React, { useState } from 'react';
import { GitCompare, ShieldCheck, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function SystemImprovementsPage({ onDataMutated }) {
  const [scenario, setScenario] = useState({
    customer: 'ABC Logistics',
    containerNumber: 'CONT-1024',
    containerType: '40ft',
    cargo: 'Electronics',
    origin: 'Mumbai',
    destination: 'Singapore',
    amendment: 'Change container from 20ft to 40ft.',
    injectedFailure: 'CONFLICTING_OUTPUTS',
  });
  const [running, setRunning] = useState(false);
  const [comparisonRun, setComparisonRun] = useState(null);
  const [error, setError] = useState('');

  const handleRunBothModes = async (e) => {
    e.preventDefault();
    setRunning(true);
    setError('');
    try {
      const res = await api.runComparison({ ...scenario, mode: 'controlled' });
      setComparisonRun(res);
      if (onDataMutated) onDataMutated();
    } catch (err) {
      setError(err.message || 'Comparison run failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="section-stack">
      <div className="plain-note">
        <strong>Old System vs Fixed System:</strong> Test the exact same shipping request in both the old unprotected setup and our new rule-checked workflow to see the difference.
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={17} color="#dc2626" /> Old System (Unprotected)
            </h2>
            <StatusBadge status="failed" label="Prone to Errors" />
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.75 }}>
            <li>Agents can pass tasks back and forth endlessly</li>
            <li>Each agent guesses container size from free text</li>
            <li>Agents can read outdated booking versions</li>
            <li>API errors can be hidden inside normal replies</li>
            <li>Pricing agent can accidentally answer safety questions</li>
            <li>Supervisor can finish without checking Compliance</li>
          </ul>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={17} color="#16a34a" /> Fixed System (Controlled Workflow)
            </h2>
            <StatusBadge status="completed" label="Safe & Verified" />
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.75 }}>
            <li>Maximum 3 hand-offs allowed, then automatic escalation</li>
            <li>Intake owns one official container record for all agents</li>
            <li>Version numbers block reading old snapshots</li>
            <li>Tool errors stop the step, retry once, and alert clearly</li>
            <li>Code rules block Pricing from touching dangerous goods</li>
            <li>Hard checklist blocks approval until Compliance passes</li>
          </ul>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Test Both Side-by-Side</h2>
            <p className="card-desc">Results are measured live from running both workflows</p>
          </div>
        </div>

        <form onSubmit={handleRunBothModes} className="form-grid">
          <div className="form-field">
            <label className="form-label" htmlFor="cmp-customer">Customer</label>
            <input
              id="cmp-customer"
              className="form-input"
              value={scenario.customer}
              onChange={(e) => setScenario({ ...scenario, customer: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="cmp-container">Container #</label>
            <input
              id="cmp-container"
              className="form-input mono-code"
              value={scenario.containerNumber}
              onChange={(e) => setScenario({ ...scenario, containerNumber: e.target.value.toUpperCase() })}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="cmp-size">Container Size</label>
            <select
              id="cmp-size"
              className="form-select"
              value={scenario.containerType}
              onChange={(e) => setScenario({ ...scenario, containerType: e.target.value })}
            >
              <option value="20ft">20ft</option>
              <option value="40ft">40ft</option>
              <option value="40ft-HC">40ft-HC</option>
              <option value="20ft-Reefer">20ft-Reefer</option>
              <option value="40ft-Reefer">40ft-Reefer</option>
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="cmp-failure">Failure to Stress-Test</label>
            <select
              id="cmp-failure"
              className="form-select"
              value={scenario.injectedFailure}
              onChange={(e) => setScenario({ ...scenario, injectedFailure: e.target.value })}
            >
              <option value="DELEGATION_PING_PONG">1. Agents Looping</option>
              <option value="CONFLICTING_OUTPUTS">2. Mismatched Container Size</option>
              <option value="STALE_SHARED_STATE">3. Outdated Info</option>
              <option value="TOOL_ERRORS_NOT_PASSED_ON">4. Hidden Pricing Error</option>
              <option value="ROLE_DRIFT">5. Role Drift</option>
              <option value="PREMATURE_TERMINATION">6. Skipped Safety Check</option>
            </select>
          </div>
          {error && (
            <div className="form-field full"><div className="badge red">{error}</div></div>
          )}
          <div className="form-field full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" disabled={running}>
              <GitCompare size={15} />
              {running ? 'Running Comparison...' : 'Run Comparison'}
            </button>
          </div>
        </form>

        {comparisonRun?.comparison && (
          <div className="table-wrap" style={{ marginTop: 18 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>What We Measured</th>
                  <th>Old System</th>
                  <th>Fixed System</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Final Result</strong></td>
                  <td><StatusBadge status={comparisonRun.originalRun.request.status} /></td>
                  <td><StatusBadge status={comparisonRun.improvedRun.request.status} /></td>
                </tr>
                <tr>
                  <td><strong>Errors Caught</strong></td>
                  <td className="tabular-nums">{comparisonRun.originalRun.detectedFailures.length}</td>
                  <td className="tabular-nums">{comparisonRun.improvedRun.detectedFailures.length}</td>
                </tr>
                <tr>
                  <td><strong>Hand-offs</strong></td>
                  <td className="tabular-nums">{comparisonRun.originalRun.handoffs}</td>
                  <td className="tabular-nums">{comparisonRun.improvedRun.handoffs}</td>
                </tr>
                <tr>
                  <td><strong>Tokens Used</strong></td>
                  <td className="tabular-nums">{comparisonRun.originalRun.tokenUsage.toLocaleString('en-IN')}</td>
                  <td className="tabular-nums">{comparisonRun.improvedRun.tokenUsage.toLocaleString('en-IN')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
