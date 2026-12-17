import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2, Server } from 'lucide-react';
import { api } from '../services/api';
import StatusBadge from '../components/StatusBadge';

export default function SettingsPage({ onDataMutated }) {
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState({
    ollamaBaseUrl: 'http://localhost:11434',
    ollamaModel: 'qwen2.5:3b-instruct',
    defaultWorkflowMode: 'controlled',
    demoModePreferred: false,
    tokenPricePerMillion: 60,
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  const loadSettings = async () => {
    const res = await api.getSettings();
    setSettings(res);
    if (res.config) {
      setForm({
        ollamaBaseUrl: res.config.ollamaBaseUrl,
        ollamaModel: res.config.ollamaModel,
        defaultWorkflowMode: res.config.defaultWorkflowMode,
        demoModePreferred: Boolean(res.config.demoModePreferred),
        tokenPricePerMillion: Number(res.config.tokenPricePerMillion || 60),
      });
    }
  };

  useEffect(() => {
    loadSettings().catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    setError('');
    try {
      await api.updateSettings(form);
      await loadSettings();
      setSavedMsg('Saved!');
      if (onDataMutated) onDataMutated();
    } catch (err) {
      setError(err.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="section-stack">
      <div className="plain-note">
        <strong>Settings:</strong> Choose which local Ollama AI model to use, or switch Demo Mode on if you want instant offline responses during a presentation.
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">AI & App Settings</h2>
          </div>

          <form onSubmit={handleSave} className="form-grid">
            <div className="form-field full">
              <label className="form-label" htmlFor="set-ollama-model">Local AI Model</label>
              <input
                id="set-ollama-model"
                className="form-input mono-code"
                value={form.ollamaModel}
                onChange={(e) => setForm({ ...form, ollamaModel: e.target.value })}
              />
              {settings?.ollama?.models?.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Available on your Mac:</span>
                  {['qwen2.5:3b-instruct', ...settings.ollama.models]
                    .filter((v, i, a) => a.indexOf(v) === i)
                    .map((m) => (
                      <button
                        key={m}
                        type="button"
                        className="btn btn-secondary btn-sm mono-code"
                        onClick={() => setForm({ ...form, ollamaModel: m })}
                      >
                        {m}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="set-mode">Default Mode</label>
              <select
                id="set-mode"
                className="form-select"
                value={form.defaultWorkflowMode}
                onChange={(e) => setForm({ ...form, defaultWorkflowMode: e.target.value })}
              >
                <option value="controlled">Fixed System (Safe)</option>
                <option value="original">Old System (Unprotected)</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="set-price">Token Price (₹ / 1M)</label>
              <input
                id="set-price"
                type="number"
                min="1"
                className="form-input tabular-nums"
                value={form.tokenPricePerMillion}
                onChange={(e) => setForm({ ...form, tokenPricePerMillion: Number(e.target.value) || 60 })}
              />
            </div>

            <div className="form-field full">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={form.demoModePreferred}
                  onChange={(e) => setForm({ ...form, demoModePreferred: e.target.checked })}
                />
                Use Fast Demo Mode instead of waiting for Ollama
              </label>
            </div>

            {savedMsg && (
              <div className="form-field full">
                <span className="badge green"><CheckCircle2 size={14} /> {savedMsg}</span>
              </div>
            )}
            {error && (
              <div className="form-field full"><span className="badge red">{error}</span></div>
            )}

            <div className="form-field full" style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={15} /> {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Server size={17} color="#2563eb" /> Connection Status
            </h2>
          </div>

          <div className="section-stack" style={{ gap: 12 }}>
            <div className="metric-card">
              <div className="metric-top">
                <span className="metric-label">Local Ollama AI</span>
                <StatusBadge
                  status={settings?.ollama?.available ? 'healthy' : 'warning'}
                  label={settings?.ollama?.available ? 'Connected' : 'Offline'}
                />
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Model <strong>{settings?.config?.ollamaModel}</strong>:{' '}
                {settings?.ollama?.modelInstalled ? 'Installed & Ready' : 'Not installed (using Demo fallback)'}
              </div>
            </div>

            <div className="metric-card">
              <div className="metric-top">
                <span className="metric-label">Database</span>
                <StatusBadge
                  status={settings?.databaseConnected ? 'healthy' : 'info'}
                  label={settings?.databaseConnected ? 'MongoDB Connected' : 'Demo Store Active'}
                />
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Saves requests, logs, and alerts automatically even when MongoDB is off.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
