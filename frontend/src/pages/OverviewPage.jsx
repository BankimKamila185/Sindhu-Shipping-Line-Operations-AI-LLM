import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  Activity,
  XCircle,
  Cpu,
  IndianRupee,
  Sparkles,
  Play,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../services/api';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';

const PIE_COLORS = ['#2563eb', '#dc2626', '#d97706', '#0ea5e9', '#7c3aed', '#16a34a'];

export default function OverviewPage({ overview, health, onNavigate }) {
  const [aiTesting, setAiTesting] = useState(false);
  const [aiPing, setAiPing] = useState(null);
  const [aiError, setAiError] = useState('');
  const [showTech, setShowTech] = useState(false);

  if (!overview) {
    return <div className="card">Loading dashboard...</div>;
  }

  const { baseline, failureModes, liveMetrics, agentStats, latestAlerts } = overview;

  const handleTestAi = async () => {
    setAiTesting(true);
    setAiError('');
    try {
      const res = await api.testAi(
        'In one simple sentence, explain what you do for Sindhu Shipping Line when a customer changes a container from 20ft to 40ft.'
      );
      setAiPing(res);
    } catch (err) {
      setAiError(err.message || 'Could not reach AI test endpoint');
    } finally {
      setAiTesting(false);
    }
  };

  const successVsFailureData = [
    { name: 'Worked (87%)', requests: baseline.successfulRequests },
    { name: 'Failed (13%)', requests: baseline.failedRequests },
  ];

  const pieData = failureModes.map((m) => ({
    name: m.shortName,
    value: m.baselineCount,
    share: m.baselineShare,
  }));

  const weeklyCostData = [
    { category: 'Worked', costINR: baseline.successfulRequestCost },
    { category: 'Wasted on Failures', costINR: baseline.failedRequestCost },
    { category: 'Total Spend', costINR: baseline.totalWeeklyCost },
  ];

  const modelReady =
    health?.ollama?.available &&
    health?.ollama?.modelInstalled &&
    !health?.runtimeConfig?.demoModePreferred;

  return (
    <div className="section-stack">
      {/* 1. Simple Plain-English Welcome & 3-Step Guide */}
      <div className="card">
        <div className="card-header" style={{ marginBottom: 14 }}>
          <div>
            <h2 className="card-title">Welcome to Sindhu Shipping Line AI Monitor</h2>
            <p className="card-desc">
              This tool shows how 5 AI helpers process container change requests, why they sometimes fail, and how we fix them.
            </p>
          </div>
          <span className={`badge ${modelReady ? 'green' : 'orange'}`}>
            <Sparkles size={12} />
            {modelReady
              ? `Local AI Ready (${health?.runtimeConfig?.ollamaModel})`
              : 'Demo AI Mode Active'}
          </span>
        </div>

        <div className="guide-steps">
          <div className="guide-step">
            <span className="guide-step-num">1</span>
            <strong>Test the Local AI</strong>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Ask your local Ollama AI a quick question below to prove it is running on your Mac.
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ marginTop: 'auto', alignSelf: 'flex-start' }}
              onClick={handleTestAi}
              disabled={aiTesting}
            >
              <Play size={13} />
              {aiTesting ? 'Asking AI...' : 'Test AI Now'}
            </button>
          </div>

          <div className="guide-step">
            <span className="guide-step-num">2</span>
            <strong>Send a Shipping Request</strong>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Watch all 5 AI agents check pricing, ship space, and dangerous goods step by step.
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: 'auto', alignSelf: 'flex-start' }}
              onClick={() => onNavigate('requests')}
            >
              Try a Request <ArrowRight size={13} />
            </button>
          </div>

          <div className="guide-step">
            <span className="guide-step-num">3</span>
            <strong>See a Failure & Fix</strong>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Trigger any of the 6 common AI mistakes and compare the broken version vs the fixed version.
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: 'auto', alignSelf: 'flex-start' }}
              onClick={() => onNavigate('simulation')}
            >
              Open Simulation Lab <ArrowRight size={13} />
            </button>
          </div>
        </div>

        {aiError && (
          <div className="badge red" style={{ marginTop: 12 }}>
            {aiError}
          </div>
        )}

        {aiPing && (
          <div
            style={{
              marginTop: 14,
              padding: 14,
              borderRadius: 10,
              backgroundColor: aiPing.ollamaUsed ? '#f0fdf4' : 'var(--bg-subtle)',
              border: `1px solid ${aiPing.ollamaUsed ? '#bbf7d0' : 'var(--border-default)'}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={16} color={aiPing.ollamaUsed ? '#16a34a' : '#d97706'} />
                <strong>
                  {aiPing.ollamaUsed ? `AI Answered Live (${aiPing.model})` : 'Demo Fallback Answered'}
                </strong>
                <span className="badge slate tabular-nums">{aiPing.latencyMs} ms</span>
                <span className="badge blue tabular-nums">{aiPing.tokenUsage} tokens</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowTech((s) => !s)}
              >
                {showTech ? 'Hide Raw JSON' : 'Show Raw JSON'}
              </button>
            </div>
            <div style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>
              {aiPing.content?.reply || JSON.stringify(aiPing.content)}
            </div>
            {showTech && <div className="ai-json-box">{aiPing.rawText}</div>}
          </div>
        )}
      </div>

      {/* 2. Baseline Numbers in Simple Words */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <strong style={{ fontSize: 14 }}>1-Week Problem Report (Assignment Baseline Data)</strong>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Static baseline from the problem statement — separate from your live tests ({liveMetrics.totalRequests} run today)
            </div>
          </div>
        </div>

        <div className="grid grid-kpi">
          <MetricCard
            label="Total Requests"
            value="2,400"
            foot="2,088 succeeded (87%)"
            icon={Activity}
            tone="blue"
          />
          <MetricCard
            label="Failed Requests"
            value="312"
            foot="13% failed across 6 error types"
            icon={XCircle}
            tone="red"
          />
          <MetricCard
            label="Tokens Used"
            value="50.38M"
            foot="Failed runs use 2.3x more tokens"
            icon={Cpu}
            tone="orange"
          />
          <MetricCard
            label="Total Weekly Cost"
            value="₹3,022.56"
            foot="₹767.52 (25.39%) wasted on failures"
            icon={IndianRupee}
            tone="green"
          />
        </div>
      </div>

      {/* 3. Two Clean Charts Side by Side */}
      <div className="grid grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Why Did 312 Requests Fail?</h2>
              <p className="card-desc">The 6 AI mistakes found in the weekly logs</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('failures')}>
              Explain All 6
            </button>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={80}>
                  {pieData.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val, name, p) => [`${val} failures (${p.payload.share}%)`, name]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">How Much Money Do Failures Waste?</h2>
              <p className="card-desc">13% failed requests eat up 25.39% of the AI bill (₹60 / 1M tokens)</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('cost')}>
              Cost Calculator
            </button>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={weeklyCostData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} unit="₹" />
                <Tooltip formatter={(val) => [`₹${Number(val).toFixed(2)}`, 'Cost']} />
                <Bar dataKey="costINR" radius={[6, 6, 0, 0]}>
                  <Cell fill="#16a34a" />
                  <Cell fill="#dc2626" />
                  <Cell fill="#2563eb" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 4. Success vs Failure + 5 Agents Status */}
      <div className="grid grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Success vs Failure Count</h2>
              <p className="card-desc">2,088 completed smoothly vs 312 failed or stalled</p>
            </div>
          </div>
          <div style={{ width: '100%', height: 210 }}>
            <ResponsiveContainer>
              <BarChart data={successVsFailureData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="requests" radius={[6, 6, 0, 0]}>
                  <Cell fill="#16a34a" />
                  <Cell fill="#dc2626" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Our 5 AI Agents & Latest Alerts</h2>
              <p className="card-desc">Current status of each helper agent</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('warnings')}>
              View Alerts ({latestAlerts.filter((a) => !a.resolved).length})
            </button>
          </div>

          <div className="timeline-list">
            {agentStats.map((ag) => (
              <div
                key={ag.agentName}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border-default)',
                }}
              >
                <div>
                  <strong>{ag.agentName}</strong>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 8 }}>
                    {ag.totalActions} tasks · {ag.errorCount} errors
                  </span>
                </div>
                <StatusBadge status={ag.status} label={ag.status === 'healthy' ? 'Healthy' : 'Needs Review'} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
