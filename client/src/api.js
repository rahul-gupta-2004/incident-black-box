const BASE = import.meta.env.VITE_API_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  dashboard: () => request('/api/dashboard'),
  services: () => request('/api/services'),
  createService: (body) =>
    request('/api/services', { method: 'POST', body: JSON.stringify(body) }),
  changes: () => request('/api/changes'),
  createChange: (body) =>
    request('/api/changes', { method: 'POST', body: JSON.stringify(body) }),
  incidents: () => request('/api/incidents'),
  createIncident: (body) =>
    request('/api/incidents', { method: 'POST', body: JSON.stringify(body) }),
  investigation: (id) => request(`/api/incidents/${id}/investigation`),
  updateChecklist: (id, checklist) =>
    request(`/api/incidents/${id}/checklist`, {
      method: 'PATCH',
      body: JSON.stringify({ checklist }),
    }),
  resolveIncident: (id, resolutionNote) =>
    request(`/api/incidents/${id}/resolve`, {
      method: 'PATCH',
      body: JSON.stringify({ resolutionNote }),
    }),
  seed: () => request('/api/seed', { method: 'POST' }),
};
