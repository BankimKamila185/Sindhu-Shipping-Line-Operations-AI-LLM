import React from 'react';

const VARIANT_MAP = {
  completed: 'green',
  success: 'green',
  healthy: 'green',
  resolved: 'green',
  requires_verification: 'orange',
  warning: 'orange',
  attention: 'orange',
  escalated: 'orange',
  failed: 'red',
  error: 'red',
  critical: 'red',
  blocked: 'red',
  unresolved: 'red',
  running: 'blue',
  info: 'blue',
  pending: 'slate',
};

export default function StatusBadge({ status, label }) {
  const key = String(status || 'pending').toLowerCase();
  const variant = VARIANT_MAP[key] || 'slate';
  return <span className={`badge ${variant}`}>{label || status}</span>;
}
