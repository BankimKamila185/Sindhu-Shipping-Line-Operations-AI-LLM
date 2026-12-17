import React, { useEffect, useState } from 'react';
import { Shield, Lock, Cpu } from 'lucide-react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function AgentMonitoringPage() {
  const [agents, setAgents] = useState([]);
  const [logs, setLogs] = useState([]);
  const [agentFilter, setAgentFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = async (selectedAgent = agentFilter) => {
    setLoading(true);
    try {
      const [agRes, logRes] = await Promise.all([
        api.getAgents(),
        api.getAgentLogs({ agentName: selectedAgent || undefined, limit: 60 }),
      ]);
      setAgents(agRes.agents || []);
      setLogs(logRes.logs || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="section-stack">
      <div className="plain-note">
        <strong>Meet the 5 AI Agents:</strong> Instead of letting one bot do everything, each agent has one clear job and strict rules on what it can and cannot touch.
      </div>

      <div className="grid grid-2">
        {agents.map((ag) => (
          <div key={ag.id} className="metric-card" style={{ gap: 10 }}>
            <div className="metric-top">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Cpu size={17} color="#2563eb" />
                <strong style={{ fontSize: 15 }}>{ag.name}</strong>
              </div>
              <StatusBadge status={ag.status} label={ag.status === 'healthy' ? 'Healthy' : 'Needs Review'} />
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent-blue)' }}>{ag.role}</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{ag.description}</div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--status-success)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Shield size={12} /> Allowed:
              </span>
              {(ag.permissions || []).map((p) => (
                <span key={p} className="badge green">{p.replace(/_/g, ' ')}</span>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--status-danger)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Lock size={12} /> Blocked:
              </span>
              {(ag.forbiddenActions || []).map((f) => (
                <span key={f} className="badge red">{f.replace(/_/g, ' ')}</span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent Agent Activity Log</h2>
            <p className="card-desc">Every step recorded by the 5 agents</p>
          </div>
          <select
            className="form-select"
            style={{ width: 180 }}
            value={agentFilter}
            onChange={(e) => {
              setAgentFilter(e.target.value);
              loadData(e.target.value);
            }}
          >
            <option value="">All Agents</option>
            <option value="Supervisor">Supervisor</option>
            <option value="Intake">Intake</option>
            <option value="Pricing">Pricing</option>
            <option value="Vessel-Capacity">Vessel-Capacity</option>
            <option value="Compliance">Compliance</option>
          </select>
        </div>

        {loading ? (
          <div style={{ padding: 16, color: 'var(--text-muted)' }}>Loading logs...</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Request</th>
                  <th>Agent</th>
                  <th>Status</th>
                  <th>What It Did</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.logId}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="mono-code">{log.requestId}</td>
                    <td><strong>{log.agentName}</strong></td>
                    <td><StatusBadge status={log.status} /></td>
                    <td>{log.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
