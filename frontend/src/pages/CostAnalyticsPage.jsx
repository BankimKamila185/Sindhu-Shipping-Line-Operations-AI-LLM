import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Calculator } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell } from 'recharts';
import { api } from '../services/api';

const BASELINE_DEFAULTS = {
  totalRequests: 2400,
  failedRequests: 312,
  tokensPerSuccess: 18000,
  tokensPerFailure: 41000,
  pricePerMillion: 60,
};

export default function CostAnalyticsPage() {
  const [inputs, setInputs] = useState(BASELINE_DEFAULTS);
  const [analytics, setAnalytics] = useState(null);

  useEffect(() => {
    api.getAnalytics().then(setAnalytics).catch(() => {});
  }, []);

  const calc = useMemo(() => {
    const total = Math.max(1, Number(inputs.totalRequests) || 0);
    const failed = Math.min(total, Math.max(0, Number(inputs.failedRequests) || 0));
    const successful = total - failed;
    const tokSucc = Math.max(0, Number(inputs.tokensPerSuccess) || 0);
    const tokFail = Math.max(0, Number(inputs.tokensPerFailure) || 0);
    const price = Math.max(0, Number(inputs.pricePerMillion) || 0);

    const failureRate = (failed / total) * 100;
    const successRate = 100 - failureRate;
    const successfulTokens = successful * tokSucc;
    const failedTokens = failed * tokFail;
    const totalTokens = successfulTokens + failedTokens;

    const successfulCost = (successfulTokens / 1_000_000) * price;
    const failedCost = (failedTokens / 1_000_000) * price;
    const totalCost = successfulCost + failedCost;
    const failureSpendingShare = totalCost > 0 ? (failedCost / totalCost) * 100 : 0;

    return {
      total,
      successful,
      failed,
      failureRate,
      successRate,
      successfulTokens,
      failedTokens,
      totalTokens,
      successfulCost,
      failedCost,
      totalCost,
      failureSpendingShare,
    };
  }, [inputs]);

  const failureModes = analytics?.failureModes || [];
  const modeCostBreakdown = failureModes.map((m) => {
    const modeFailures = (m.baselineShare / 100) * calc.failed;
    const modeTokens = modeFailures * (Number(inputs.tokensPerFailure) || 0);
    const modeCost = (modeTokens / 1_000_000) * (Number(inputs.pricePerMillion) || 0);
    return {
      ...m,
      estimatedFailures: Math.round(modeFailures),
      estimatedTokens: Math.round(modeTokens),
      estimatedCostINR: Number(modeCost.toFixed(2)),
    };
  });

  const chartData = [
    { name: 'Good Requests', cost: Number(calc.successfulCost.toFixed(2)), fill: '#16a34a' },
    { name: 'Wasted on Failures', cost: Number(calc.failedCost.toFixed(2)), fill: '#dc2626' },
    { name: 'Total Bill', cost: Number(calc.totalCost.toFixed(2)), fill: '#2563eb' },
  ];

  const handleNumberChange = (field, raw) => {
    const val = Number(raw);
    setInputs((prev) => ({ ...prev, [field]: Number.isNaN(val) ? 0 : val }));
  };

  return (
    <div className="section-stack">
      <div className="plain-note">
        <strong>Why failed AI runs are expensive:</strong> A normal request uses 18,000 tokens, while a failed request uses 41,000 tokens because agents loop and retry. Change any number below to recalculate the bill.
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Calculator size={17} color="#2563eb" /> Cost Calculator
              </h2>
              <p className="card-desc">Starts with the Week 1 baseline numbers</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setInputs(BASELINE_DEFAULTS)}>
              <RotateCcw size={14} /> Reset
            </button>
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="calc-total">Total Requests</label>
              <input
                id="calc-total"
                type="number"
                min="1"
                className="form-input tabular-nums"
                value={inputs.totalRequests}
                onChange={(e) => handleNumberChange('totalRequests', e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="calc-failed">Failed Requests</label>
              <input
                id="calc-failed"
                type="number"
                min="0"
                max={inputs.totalRequests}
                className="form-input tabular-nums"
                value={inputs.failedRequests}
                onChange={(e) => handleNumberChange('failedRequests', e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="calc-tok-succ">Tokens per Good Request</label>
              <input
                id="calc-tok-succ"
                type="number"
                min="0"
                step="500"
                className="form-input tabular-nums"
                value={inputs.tokensPerSuccess}
                onChange={(e) => handleNumberChange('tokensPerSuccess', e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="calc-tok-fail">Tokens per Failed Request</label>
              <input
                id="calc-tok-fail"
                type="number"
                min="0"
                step="500"
                className="form-input tabular-nums"
                value={inputs.tokensPerFailure}
                onChange={(e) => handleNumberChange('tokensPerFailure', e.target.value)}
              />
            </div>

            <div className="form-field full">
              <label className="form-label" htmlFor="calc-price">Price per 1 Million Tokens (₹)</label>
              <input
                id="calc-price"
                type="number"
                min="0"
                step="1"
                className="form-input tabular-nums"
                value={inputs.pricePerMillion}
                onChange={(e) => handleNumberChange('pricePerMillion', e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Calculated Cost</h2>
          </div>

          <div className="grid grid-2" style={{ gap: 10, marginBottom: 16 }}>
            <div className="metric-card">
              <span className="metric-label">Failure Rate</span>
              <div className="metric-value tabular-nums">{calc.failureRate.toFixed(2)}%</div>
              <span className="metric-foot">{calc.failed} failed out of {calc.total}</span>
            </div>
            <div className="metric-card">
              <span className="metric-label">Wasted Spend Share</span>
              <div className="metric-value tabular-nums" style={{ color: 'var(--status-danger)' }}>
                {calc.failureSpendingShare.toFixed(2)}%
              </div>
              <span className="metric-foot">₹{calc.failedCost.toFixed(2)} wasted</span>
            </div>
            <div className="metric-card">
              <span className="metric-label">Total Tokens</span>
              <div className="metric-value tabular-nums">{(calc.totalTokens / 1e6).toFixed(2)}M</div>
            </div>
            <div className="metric-card">
              <span className="metric-label">Total Cost</span>
              <div className="metric-value tabular-nums" style={{ color: 'var(--accent-blue)' }}>
                ₹{calc.totalCost.toFixed(2)}
              </div>
            </div>
          </div>

          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} unit="₹" />
                <Tooltip formatter={(val) => [`₹${Number(val).toFixed(2)}`, 'Cost']} />
                <Bar dataKey="cost" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Cost Breakdown by Failure Type</h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Failure Type</th>
                <th>Share</th>
                <th>Failures</th>
                <th>Cost Wasted (₹)</th>
              </tr>
            </thead>
            <tbody>
              {modeCostBreakdown.map((m) => (
                <tr key={m.id}>
                  <td><strong>{m.code}: {m.name}</strong></td>
                  <td className="tabular-nums">{m.baselineShare}%</td>
                  <td className="tabular-nums">{m.estimatedFailures}</td>
                  <td className="tabular-nums" style={{ fontWeight: 700 }}>₹{m.estimatedCostINR.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
