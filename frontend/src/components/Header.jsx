import React from 'react';
import { Menu, RefreshCw, Radio, Sparkles } from 'lucide-react';

export default function Header({ title, subtitle, health, socketConnected, onToggleMobile, onRefresh }) {
  const ollamaReady = health?.ollama?.available && health?.ollama?.modelInstalled && !health?.runtimeConfig?.demoModePreferred;

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onToggleMobile}
          aria-label="Toggle Navigation Menu"
        >
          <Menu size={18} />
        </button>
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
      </div>

      <div className="topbar-right">
        <span className={`badge ${socketConnected ? 'green' : 'orange'}`}>
          <Radio size={12} />
          {socketConnected ? 'Live Stream' : 'Connecting'}
        </span>
        <span className={`badge ${ollamaReady ? 'green' : 'orange'}`}>
          <Sparkles size={12} />
          {ollamaReady
            ? `AI Ready: ${health?.runtimeConfig?.ollamaModel}`
            : health?.runtimeConfig?.demoModePreferred
              ? 'Demo Mode Forced'
              : 'Demo Fallback Active'}
        </span>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRefresh}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>
    </header>
  );
}
