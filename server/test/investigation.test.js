const test = require('node:test');
const assert = require('node:assert/strict');
const { scoreChange, buildInvestigation } = require('../src/services/investigation');
const { buildSeed } = require('../src/services/seedData');

const incidentStart = new Date('2026-12-24T12:00:00Z');
const checkout = { id: 'svc-checkout', name: 'checkout-api', owner: 'Rahul', dependencies: ['svc-payments'] };
const incident = { id: 'inc-1', title: 'Checkout payments failing', severity: 'critical', service: 'svc-checkout', startedAt: incidentStart, status: 'investigating', checklist: [] };

test('same-service deployment near the incident scores highest', () => {
  const change = {
    service: 'svc-checkout', type: 'deployment', title: 'v2.4.1',
    occurredAt: new Date(incidentStart.getTime() - 25 * 60000), rollbackStep: 'redeploy v2.4.0',
  };
  const { score, reasons } = scoreChange(change, incident, checkout);
  assert.equal(score, 90); // 40 same service + 25 deployment + 25 within 30m
  assert.ok(reasons.some((r) => r.includes('Same service')));
});

test('dependency config change scores below the deployment', () => {
  const change = {
    service: 'svc-payments', type: 'config', title: 'timeout',
    occurredAt: new Date(incidentStart.getTime() - 50 * 60000), rollbackStep: 'restore timeout',
  };
  const { score } = scoreChange(change, incident, checkout);
  assert.equal(score, 55); // 20 dependency + 20 config + 15 within 2h
});

test('old alert with no rollback step gets the missing-rollback points', () => {
  const change = {
    service: 'svc-payments', type: 'alert', title: 'latency',
    occurredAt: new Date(incidentStart.getTime() - 4 * 3600000), rollbackStep: '',
  };
  const { score, reasons } = scoreChange(change, incident, checkout);
  assert.equal(score, 40); // 20 dependency + 5 alert + 5 within 6h + 10 no rollback
  assert.ok(reasons.some((r) => r.includes('No rollback step')));
});

test('score is capped at 100', () => {
  const change = {
    service: 'svc-checkout', type: 'deployment', title: 'v9',
    occurredAt: new Date(incidentStart.getTime() - 5 * 60000), rollbackStep: '',
  };
  assert.equal(scoreChange(change, incident, checkout).score, 100);
});

test('seed scenario ranks checkout deployment first and payments config second', () => {
  const seed = buildSeed(new Date('2026-12-24T12:10:00Z'));
  const idByKey = {};
  const services = seed.services.map((s, i) => {
    idByKey[s.key] = `svc-${i}`;
    return { id: `svc-${i}`, name: s.name, owner: s.owner, health: s.health, dependencies: [], _keys: s.dependencyKeys };
  });
  for (const s of services) s.dependencies = s._keys.map((k) => idByKey[k]);
  const changes = seed.changes.map((c, i) => ({
    id: `chg-${i}`, service: idByKey[c.serviceKey], type: c.type, title: c.title,
    actor: c.actor, occurredAt: c.occurredAt, rollbackStep: c.rollbackStep,
  }));
  const seedIncident = {
    id: 'inc-seed', title: seed.incidents[0].title, severity: 'critical',
    service: idByKey[seed.incidents[0].serviceKey], startedAt: seed.incidents[0].startedAt,
    status: 'investigating', checklist: seed.incidents[0].checklist,
  };
  const affected = services.find((s) => s.id === seedIncident.service);
  const result = buildInvestigation({ incident: seedIncident, affectedService: affected, services, changes });
  assert.equal(result.rankedChanges[0].title, 'checkout-api v2.4.1 deployed');
  assert.equal(result.rankedChanges[1].title, 'Payment timeout changed from 2000ms to 500ms');
  assert.ok(result.blastRadius.some((s) => s.name === 'payments-api'));
  assert.ok(result.postmortem.includes('checkout-api v2.4.1 deployed'));
  // notification-worker flag change is not a dependency, so it is excluded
  assert.ok(!result.rankedChanges.some((c) => c.title.includes('email template')));
});
