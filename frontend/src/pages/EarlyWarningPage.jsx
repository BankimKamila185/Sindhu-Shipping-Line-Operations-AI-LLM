import React, { useEffect, useState } from 'react';
import { BellRing, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import StatusBadge from '../components/StatusBadge';

export default function EarlyWarningPage({ onDataMutated }) {
  const [rules, setRules] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [resolvingId, setResolvingId] = useState('');
  const [filter, setFilter] = useState('all');

  const loadAlerts = async () => {
    const res = await api.getAlerts();
    setRules(res.rules || []);
    setAlerts(res.alerts || []);
  };

  useEffect(() => {
    loadAlerts().catch(() => {});
    const socket = getSocket();
    const onNewAlert = (alert) => {
      setAlerts((prev) => [alert, ...prev.filter((a) => a.alertId !== alert.alertId)]);
    };
    const onResolvedAlert = (updated) => {
      setAlerts((prev) => prev.map((a) => (a.alertId === updated.alertId ? updated : a)));
    };
    socket.on('alert:new', onNewAlert);
    socket.on('alert:resolved', onResolvedAlert);
    return () => {
      socket.off('alert:new', onNewAlert);
      socket.off('alert:resolved', onResolvedAlert);
    };
  }, []);

  const handleResolve = async (alertId) => {
    setResolvingId(alertId);
    try {
      await api.resolveAlert(alertId);
      await loadAlerts();
      if (onDataMutated) onDataMutated();
    } finally {
      setResolvingId('');
    }
  };

  const filteredAlerts = alerts.filter((a) => {
    if (filter === 'unresolved') return !a.resolved;
    if (filter === 'resolved') return a.resolved;
    return true;
  });

  return (
    <div className="section-stack">
      <div className="plain-note">
        <strong>What Early Warning System does:</strong> Whenever an agent breaks a rule (like looping too many times or skipping safety checks), an alert appears here right away so an operator can fix it.
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Live Alerts</h2>
            <p className="card-desc">Click Mark Fixed after reviewing an issue</p>
          </div>
          <div className="pill-tabs">
            <button type="button" className={`pill-tab ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
              All ({alerts.length})
            </button>
            <button type="button" className={`pill-tab ${filter === 'unresolved' ? 'active' : ''}`} onClick={() => setFilter('unresolved')}>
              Open ({alerts.filter((a) => !a.resolved).length})
            </button>
            <button type="button" className={`pill-tab ${filter === 'resolved' ? 'active' : ''}`} onClick={() => setFilter('resolved')}>
              Fixed ({alerts.filter((a) => a.resolved).length})
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Alert</th>
                <th>Level</th>
                <th>Agent</th>
                <th>Request</th>
                <th>What Happened</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredAlerts.map((a) => (
                <tr key={a.alertId}>
                  <td><strong>{a.alertName}</strong></td>
                  <td><StatusBadge status={a.severity} /></td>
                  <td>{a.agent}</td>
                  <td className="mono-code">{a.requestId}</td>
                  <td style={{ maxWidth: 280, fontSize: 12.5 }}>{a.message}</td>
                  <td><StatusBadge status={a.resolved ? 'resolved' : 'unresolved'} label={a.resolved ? 'Fixed' : 'Open'} /></td>
                  <td>
                    {a.resolved ? (
                      <span style={{ fontSize: 12, color: 'var(--status-success)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <CheckCircle2 size={14} /> Fixed
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={resolvingId === a.alertId}
                        onClick={() => handleResolve(a.alertId)}
                      >
                        {resolvingId === a.alertId ? 'Saving...' : 'Mark Fixed'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <BellRing size={17} color="#d97706" /> Warning Rules (When Alerts Trigger)
            </h2>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Problem</th>
                <th>Level</th>
                <th>Trigger Rule</th>
                <th>Suggested Fix</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.name}</strong></td>
                  <td><StatusBadge status={r.severity} /></td>
                  <td><span className="badge slate">{r.threshold}</span></td>
                  <td style={{ maxWidth: 340, fontSize: 12.5 }}>{r.recommendedAction}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
