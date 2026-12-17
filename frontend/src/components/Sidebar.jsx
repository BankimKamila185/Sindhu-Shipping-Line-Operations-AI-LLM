import React from 'react';
import {
  LayoutDashboard,
  Cpu,
  Ship,
  AlertTriangle,
  FlaskConical,
  IndianRupee,
  BellRing,
  ShieldCheck,
  Settings,
  Anchor,
} from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'agents', label: 'Agent Monitoring', icon: Cpu },
  { id: 'requests', label: 'Shipping Requests', icon: Ship },
  { id: 'failures', label: 'Failure Analysis', icon: AlertTriangle },
  { id: 'simulation', label: 'Simulation Lab', icon: FlaskConical },
  { id: 'cost', label: 'Cost Analytics', icon: IndianRupee },
  { id: 'warnings', label: 'Early Warning System', icon: BellRing },
  { id: 'improvements', label: 'System Improvements', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ activePage, onSelectPage, unresolvedAlertCount, health, openMobile, onCloseMobile }) {
  return (
    <aside className={`sidebar ${openMobile ? 'open' : ''}`} aria-label="Primary Navigation">
      <div className="sidebar-brand">
        <div className="brand-mark" aria-hidden="true">
          <Anchor size={20} />
        </div>
        <div>
          <div className="brand-title">SINDHU SHIPPING LINE</div>
          <div className="brand-subtitle">Multi-Agent AI Diagnosis</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => {
                onSelectPage(item.id);
                onCloseMobile();
              }}
            >
              <span className="nav-item-left">
                <Icon size={17} />
                <span>{item.label}</span>
              </span>
              {item.id === 'warnings' && unresolvedAlertCount > 0 && (
                <span className="nav-badge tabular-nums">{unresolvedAlertCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="sidebar-status-row">
          <span>Local Ollama</span>
          <span style={{ color: health?.ollama?.available ? '#4ade80' : '#fbbf24', fontWeight: 600 }}>
            {health?.ollama?.available ? 'Connected' : 'Demo Fallback'}
          </span>
        </div>
        <div className="sidebar-status-row">
          <span>Database</span>
          <span style={{ color: health?.database?.connected ? '#4ade80' : '#93c5fd', fontWeight: 600 }}>
            {health?.database?.connected ? 'MongoDB' : 'Demo Store'}
          </span>
        </div>
        <div style={{ marginTop: 8, fontSize: 11, color: '#64748b' }}>
          Model: {health?.runtimeConfig?.ollamaModel || 'qwen2.5:3b-instruct'}
        </div>
      </div>
    </aside>
  );
}
