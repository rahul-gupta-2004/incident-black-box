const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { MemoryStore } = require('../src/store/memoryStore');

async function startServer() {
  const store = new MemoryStore();
  await store.init();
  const app = createApp(store);
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

test('API: health, dashboard, seed investigation, checklist, resolve', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());

  const health = await (await fetch(`${base}/api/health`)).json();
  assert.equal(health.status, 'ok');
  assert.equal(health.store, 'memory-demo');
  assert.equal(health.dbConnected, false);

  const dashboard = await (await fetch(`${base}/api/dashboard`)).json();
  assert.equal(dashboard.counts.criticalIncidents, 1);
  assert.ok(dashboard.openIncidents.length >= 1);

  const seedRes = await fetch(`${base}/api/seed`, { method: 'POST' });
  assert.equal(seedRes.status, 200);
  const seedBody = await seedRes.json();
  assert.equal(seedBody.counts.services, 4);

  const incidents = await (await fetch(`${base}/api/incidents`)).json();
  const checkoutIncident = incidents.find((i) => i.title === 'Checkout payments failing');
  assert.ok(checkoutIncident, 'seed incident exists');

  const investigation = await (
    await fetch(`${base}/api/incidents/${checkoutIncident.id}/investigation`)
  ).json();
  assert.equal(investigation.rankedChanges[0].title, 'checkout-api v2.4.1 deployed');
  assert.equal(
    investigation.rankedChanges[1].title,
    'Payment timeout changed from 2000ms to 500ms'
  );
  assert.ok(investigation.mostSuspicious.reasons.length > 0);
  assert.ok(investigation.blastRadius.length >= 3);
  assert.ok(investigation.postmortem.includes('Postmortem draft'));

  // Checklist tick persists
  const checklist = checkoutIncident.checklist.map((item, i) => ({
    label: item.label,
    done: i === 0,
  }));
  const patchRes = await fetch(`${base}/api/incidents/${checkoutIncident.id}/checklist`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ checklist }),
  });
  assert.equal(patchRes.status, 200);
  const patched = await patchRes.json();
  assert.equal(patched.checklist[0].done, true);

  const refetched = await (
    await fetch(`${base}/api/incidents/${checkoutIncident.id}/investigation`)
  ).json();
  assert.equal(refetched.incident.checklist[0].done, true);

  // Resolve persists status, note and time
  const resolveRes = await fetch(`${base}/api/incidents/${checkoutIncident.id}/resolve`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resolutionNote: 'Rolled back to v2.4.0, payments recovered.' }),
  });
  assert.equal(resolveRes.status, 200);
  const resolved = await resolveRes.json();
  assert.equal(resolved.status, 'resolved');
  assert.ok(resolved.resolvedAt);
  assert.match(resolved.resolutionNote, /Rolled back/);
});

test('API: validation errors are clear 400s', async (t) => {
  const { server, base } = await startServer();
  t.after(() => server.close());

  const noOwner = await fetch(`${base}/api/services`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'new-api' }),
  });
  assert.equal(noOwner.status, 400);
  assert.match((await noOwner.json()).error, /owner is required/);

  const duplicate = await fetch(`${base}/api/services`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'checkout-api', owner: 'Someone' }),
  });
  assert.equal(duplicate.status, 400);
  assert.match((await duplicate.json()).error, /already exists/);

  const badChange = await fetch(`${base}/api/changes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ service: 'nope', type: 'deployment', title: 'x', actor: 'y', occurredAt: new Date().toISOString() }),
  });
  assert.equal(badChange.status, 400);

  const missingIncident = await fetch(`${base}/api/incidents/does-not-exist/investigation`);
  assert.equal(missingIncident.status, 404);
});
