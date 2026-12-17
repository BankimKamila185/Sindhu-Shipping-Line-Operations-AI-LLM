import React from 'react';

export default function MetricCard({ label, value, foot, icon: Icon, tone = 'blue' }) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span className="metric-label">{label}</span>
        {Icon && (
          <div className={`metric-icon ${tone}`} aria-hidden="true">
            <Icon size={17} />
          </div>
        )}
      </div>
      <div className="metric-value tabular-nums">{value}</div>
      {foot && <div className="metric-foot">{foot}</div>}
    </div>
  );
}
