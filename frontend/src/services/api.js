const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  testAi: (prompt) =>
    request('/ai/test', { method: 'POST', body: JSON.stringify(prompt ? { prompt } : {}) }),
  getHealth: () => request('/health'),
  getOverview: () => request('/overview'),
  getRequests: () => request('/requests'),
  createAndRunRequest: (payload) =>
    request('/requests', { method: 'POST', body: JSON.stringify(payload) }),
  runAgents: (payload) =>
    request('/agents/run', { method: 'POST', body: JSON.stringify(payload) }),
  getAgents: () => request('/agents'),
  getAgentLogs: (params = {}) => {
    const query = new URLSearchParams();
    if (params.requestId) query.set('requestId', params.requestId);
    if (params.agentName) query.set('agentName', params.agentName);
    if (params.limit) query.set('limit', String(params.limit));
    const qs = query.toString();
    return request(`/agents/logs${qs ? `?${qs}` : ''}`);
  },
  runSimulation: (payload) =>
    request('/simulation/run', { method: 'POST', body: JSON.stringify(payload) }),
  getSimulations: () => request('/simulations'),
  runComparison: (payload) =>
    request('/comparison/run', { method: 'POST', body: JSON.stringify(payload) }),
  getFailures: () => request('/failures'),
  getAnalytics: () => request('/analytics'),
  getAlerts: () => request('/alerts'),
  resolveAlert: (id) =>
    request(`/alerts/${encodeURIComponent(id)}/resolve`, { method: 'POST' }),
  validateWorkflow: (payload) =>
    request('/workflow/validate', { method: 'POST', body: JSON.stringify(payload) }),
  getSettings: () => request('/settings'),
  updateSettings: (payload) =>
    request('/settings', { method: 'POST', body: JSON.stringify(payload) }),
};
