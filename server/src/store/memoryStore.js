const crypto = require('crypto');
const { buildSeed } = require('../services/seedData');

/**
 * In-memory demo store.
 *
 * Used when MONGODB_URI is missing or unreachable so the app still demos
 * end to end. Data resets whenever the server restarts. This is clearly
 * reported by GET /api/health as store: "memory-demo".
 */
class MemoryStore {
  constructor() {
    this.mode = 'memory-demo';
    this.dbConnected = false;
    this.services = [];
    this.changes = [];
    this.incidents = [];
  }

  newId() {
    return crypto.randomUUID();
  }

  async init() {
    if (!this.services.length) await this.seed();
  }

  async listServices() {
    return this.services.map((s) => ({ ...s, dependencies: [...s.dependencies] }));
  }

  async getService(id) {
    return this.services.find((s) => s.id === String(id)) || null;
  }

  async createService(data) {
    const service = { id: this.newId(), createdAt: new Date(), ...data };
    this.services.push(service);
    return service;
  }

  async listChanges() {
    return [...this.changes].sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt));
  }

  async createChange(data) {
    const change = { id: this.newId(), createdAt: new Date(), ...data };
    this.changes.push(change);
    return change;
  }

  async listIncidents() {
    return [...this.incidents].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
  }

  async getIncident(id) {
    return this.incidents.find((i) => i.id === String(id)) || null;
  }

  async createIncident(data) {
    const incident = {
      id: this.newId(),
      createdAt: new Date(),
      resolutionNote: '',
      resolvedAt: null,
      checklist: [],
      ...data,
    };
    this.incidents.push(incident);
    return incident;
  }

  async updateIncident(id, patch) {
    const incident = await this.getIncident(id);
    if (!incident) return null;
    Object.assign(incident, patch);
    return incident;
  }

  async seed() {
    const seed = buildSeed(new Date());
    this.services = [];
    this.changes = [];
    this.incidents = [];

    const idByKey = {};
    for (const svc of seed.services) {
      const { key, dependencyKeys, ...rest } = svc;
      const created = await this.createService({ ...rest, dependencies: [] });
      idByKey[key] = created.id;
      created._dependencyKeys = dependencyKeys;
    }
    for (const svc of this.services) {
      svc.dependencies = (svc._dependencyKeys || []).map((k) => idByKey[k]);
      delete svc._dependencyKeys;
    }
    for (const change of seed.changes) {
      const { serviceKey, ...rest } = change;
      await this.createChange({ ...rest, service: idByKey[serviceKey] });
    }
    for (const incident of seed.incidents) {
      const { serviceKey, ...rest } = incident;
      await this.createIncident({ ...rest, service: idByKey[serviceKey] });
    }
    return {
      services: this.services.length,
      changes: this.changes.length,
      incidents: this.incidents.length,
    };
  }
}

module.exports = { MemoryStore };
