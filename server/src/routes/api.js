const express = require('express');
const { buildInvestigation } = require('../services/investigation');

const HEALTH_VALUES = ['healthy', 'degraded', 'down'];
const CHANGE_TYPES = ['deployment', 'config', 'feature-flag', 'alert'];
const SEVERITIES = ['critical', 'high', 'medium', 'low'];

function badRequest(res, message) {
  return res.status(400).json({ error: message });
}

function requireFields(body, fields) {
  for (const field of fields) {
    if (body[field] === undefined || body[field] === null || String(body[field]).trim() === '') {
      return `${field} is required`;
    }
  }
  return null;
}

function validDate(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function createApiRouter(store) {
  const router = express.Router();

  router.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      dbConnected: Boolean(store.dbConnected),
      store: store.mode,
      time: new Date().toISOString(),
    });
  });

  router.get('/dashboard', async (req, res, next) => {
    try {
      const [services, changes, incidents] = await Promise.all([
        store.listServices(),
        store.listChanges(),
        store.listIncidents(),
      ]);
      const serviceById = new Map(services.map((s) => [String(s.id), s]));
      const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
      const openIncidents = incidents.filter((i) => i.status !== 'resolved');
      res.json({
        counts: {
          openIncidents: openIncidents.length,
          criticalIncidents: openIncidents.filter((i) => i.severity === 'critical').length,
          servicesAtRisk: services.filter((s) => s.health !== 'healthy').length,
          changesLast24h: changes.filter((c) => new Date(c.occurredAt).getTime() >= dayAgo)
            .length,
          totalServices: services.length,
        },
        openIncidents: openIncidents.map((incident) => {
          const svc = serviceById.get(String(incident.service));
          return {
            ...incident,
            serviceName: svc ? svc.name : 'unknown service',
            serviceOwner: svc ? svc.owner : '',
          };
        }),
        recentChanges: changes.slice(0, 8).map((change) => {
          const svc = serviceById.get(String(change.service));
          return { ...change, serviceName: svc ? svc.name : 'unknown service' };
        }),
        store: store.mode,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/services', async (req, res, next) => {
    try {
      const services = await store.listServices();
      const byId = new Map(services.map((s) => [String(s.id), s]));
      res.json(
        services.map((s) => ({
          ...s,
          dependencyNames: (s.dependencies || [])
            .map((id) => byId.get(String(id)))
            .filter(Boolean)
            .map((d) => d.name),
        }))
      );
    } catch (err) {
      next(err);
    }
  });

  router.post('/services', async (req, res, next) => {
    try {
      const missing = requireFields(req.body || {}, ['name', 'owner']);
      if (missing) return badRequest(res, missing);
      const { name, owner, backupOwner = '', health = 'healthy', dependencies = [] } = req.body;
      if (!HEALTH_VALUES.includes(health)) {
        return badRequest(res, `health must be one of: ${HEALTH_VALUES.join(', ')}`);
      }
      if (!Array.isArray(dependencies)) return badRequest(res, 'dependencies must be an array');
      const existing = await store.listServices();
      if (existing.some((s) => s.name.toLowerCase() === String(name).trim().toLowerCase())) {
        return badRequest(res, `A service named "${name}" already exists`);
      }
      for (const depId of dependencies) {
        if (!(await store.getService(depId))) {
          return badRequest(res, `Dependency service not found: ${depId}`);
        }
      }
      const service = await store.createService({
        name: String(name).trim(),
        owner: String(owner).trim(),
        backupOwner: String(backupOwner).trim(),
        health,
        dependencies,
      });
      res.status(201).json(service);
    } catch (err) {
      next(err);
    }
  });

  router.get('/changes', async (req, res, next) => {
    try {
      const [changes, services] = await Promise.all([store.listChanges(), store.listServices()]);
      const byId = new Map(services.map((s) => [String(s.id), s]));
      res.json(
        changes.map((c) => ({
          ...c,
          serviceName: byId.get(String(c.service))?.name || 'unknown service',
        }))
      );
    } catch (err) {
      next(err);
    }
  });

  router.post('/changes', async (req, res, next) => {
    try {
      const missing = requireFields(req.body || {}, ['service', 'type', 'title', 'actor', 'occurredAt']);
      if (missing) return badRequest(res, missing);
      const { service, type, title, description = '', actor, occurredAt, rollbackStep = '' } = req.body;
      if (!CHANGE_TYPES.includes(type)) {
        return badRequest(res, `type must be one of: ${CHANGE_TYPES.join(', ')}`);
      }
      if (!(await store.getService(service))) return badRequest(res, 'service not found');
      const when = validDate(occurredAt);
      if (!when) return badRequest(res, 'occurredAt must be a valid date');
      const change = await store.createChange({
        service,
        type,
        title: String(title).trim(),
        description: String(description).trim(),
        actor: String(actor).trim(),
        occurredAt: when,
        rollbackStep: String(rollbackStep).trim(),
      });
      res.status(201).json(change);
    } catch (err) {
      next(err);
    }
  });

  router.get('/incidents', async (req, res, next) => {
    try {
      const [incidents, services] = await Promise.all([
        store.listIncidents(),
        store.listServices(),
      ]);
      const byId = new Map(services.map((s) => [String(s.id), s]));
      res.json(
        incidents.map((i) => ({
          ...i,
          serviceName: byId.get(String(i.service))?.name || 'unknown service',
          serviceOwner: byId.get(String(i.service))?.owner || '',
        }))
      );
    } catch (err) {
      next(err);
    }
  });

  router.post('/incidents', async (req, res, next) => {
    try {
      const missing = requireFields(req.body || {}, ['title', 'service']);
      if (missing) return badRequest(res, missing);
      const { title, service, severity = 'high', startedAt, checklist } = req.body;
      if (!SEVERITIES.includes(severity)) {
        return badRequest(res, `severity must be one of: ${SEVERITIES.join(', ')}`);
      }
      if (!(await store.getService(service))) return badRequest(res, 'service not found');
      const start = startedAt ? validDate(startedAt) : new Date();
      if (!start) return badRequest(res, 'startedAt must be a valid date');
      let cleanChecklist = [];
      if (checklist !== undefined) {
        if (!Array.isArray(checklist)) return badRequest(res, 'checklist must be an array');
        cleanChecklist = checklist
          .filter((item) => item && String(item.label || '').trim())
          .map((item) => ({ label: String(item.label).trim(), done: Boolean(item.done) }));
      }
      const incident = await store.createIncident({
        title: String(title).trim(),
        service,
        severity,
        startedAt: start,
        status: 'open',
        checklist: cleanChecklist,
      });
      res.status(201).json(incident);
    } catch (err) {
      next(err);
    }
  });

  router.get('/incidents/:id/investigation', async (req, res, next) => {
    try {
      const incident = await store.getIncident(req.params.id);
      if (!incident) return res.status(404).json({ error: 'Incident not found' });
      const [services, changes] = await Promise.all([store.listServices(), store.listChanges()]);
      const affectedService = services.find((s) => String(s.id) === String(incident.service));
      if (!affectedService) return res.status(404).json({ error: 'Affected service not found' });
      res.json(buildInvestigation({ incident, affectedService, services, changes }));
    } catch (err) {
      next(err);
    }
  });

  router.patch('/incidents/:id/checklist', async (req, res, next) => {
    try {
      const incident = await store.getIncident(req.params.id);
      if (!incident) return res.status(404).json({ error: 'Incident not found' });
      const { checklist } = req.body || {};
      if (!Array.isArray(checklist)) return badRequest(res, 'checklist must be an array');
      const clean = checklist.map((item) => {
        if (!item || !String(item.label || '').trim()) {
          throw Object.assign(new Error('each checklist item needs a label'), { status: 400 });
        }
        return { label: String(item.label).trim(), done: Boolean(item.done) };
      });
      const updated = await store.updateIncident(req.params.id, { checklist: clean });
      res.json(updated);
    } catch (err) {
      if (err.status === 400) return badRequest(res, err.message);
      next(err);
    }
  });

  router.patch('/incidents/:id/resolve', async (req, res, next) => {
    try {
      const incident = await store.getIncident(req.params.id);
      if (!incident) return res.status(404).json({ error: 'Incident not found' });
      const { resolutionNote = '' } = req.body || {};
      const updated = await store.updateIncident(req.params.id, {
        status: 'resolved',
        resolutionNote: String(resolutionNote).trim(),
        resolvedAt: new Date(),
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.post('/seed', async (req, res, next) => {
    try {
      const counts = await store.seed();
      res.json({ seeded: true, counts, store: store.mode });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createApiRouter };
