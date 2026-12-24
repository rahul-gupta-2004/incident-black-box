/**
 * Demo seed scenario.
 *
 * Times are relative to "now" so the demo always shows a fresh incident.
 * Expected ranking: checkout deployment first, payments config change second.
 * The notification-worker flag change is outside the relevant services
 * (not checkout-api and not one of its dependencies), so it stays out of
 * the investigation window on purpose.
 */
function buildSeed(now = new Date()) {
  const at = (minutesAgo) => new Date(now.getTime() - minutesAgo * 60 * 1000);
  const incidentStart = at(10);

  return {
    services: [
      {
        key: 'checkout',
        name: 'checkout-api',
        owner: 'Rahul',
        backupOwner: 'Amogh',
        health: 'down',
        dependencyKeys: ['payments', 'inventory'],
      },
      {
        key: 'payments',
        name: 'payments-api',
        owner: 'Priya',
        backupOwner: 'Rahul',
        health: 'degraded',
        dependencyKeys: [],
      },
      {
        key: 'inventory',
        name: 'inventory-api',
        owner: 'Kiran',
        backupOwner: 'Priya',
        health: 'healthy',
        dependencyKeys: [],
      },
      {
        key: 'notifications',
        name: 'notification-worker',
        owner: 'Sneha',
        backupOwner: 'Kiran',
        health: 'healthy',
        dependencyKeys: [],
      },
    ],
    changes: [
      {
        serviceKey: 'checkout',
        type: 'deployment',
        title: 'checkout-api v2.4.1 deployed',
        description: 'New payment retry logic shipped to production.',
        actor: 'Rahul',
        occurredAt: new Date(incidentStart.getTime() - 25 * 60 * 1000),
        rollbackStep: 'Redeploy checkout-api v2.4.0',
      },
      {
        serviceKey: 'payments',
        type: 'config',
        title: 'Payment timeout changed from 2000ms to 500ms',
        description: 'Timeout lowered during a latency tuning change.',
        actor: 'Priya',
        occurredAt: new Date(incidentStart.getTime() - 50 * 60 * 1000),
        rollbackStep: 'Restore payment timeout to 2000ms',
      },
      {
        serviceKey: 'notifications',
        type: 'feature-flag',
        title: 'New email template flag enabled',
        description: 'Unrelated flag change on the notification worker.',
        actor: 'Sneha',
        occurredAt: new Date(incidentStart.getTime() - 3 * 60 * 60 * 1000),
        rollbackStep: 'Disable the new email template flag',
      },
      {
        serviceKey: 'inventory',
        type: 'alert',
        title: 'Inventory latency alert fired briefly',
        description: 'Short latency spike that recovered on its own.',
        actor: 'monitoring',
        occurredAt: new Date(incidentStart.getTime() - 4 * 60 * 60 * 1000),
        rollbackStep: '',
      },
    ],
    incidents: [
      {
        title: 'Checkout payments failing',
        severity: 'critical',
        serviceKey: 'checkout',
        startedAt: incidentStart,
        status: 'investigating',
        checklist: [
          { label: 'Redeploy checkout-api v2.4.0', done: false },
          { label: 'Restore payment timeout to 2000ms', done: false },
          { label: 'Watch checkout success rate for 10 minutes', done: false },
        ],
      },
      {
        title: 'Inventory API latency above normal',
        severity: 'medium',
        serviceKey: 'inventory',
        startedAt: at(180),
        status: 'open',
        checklist: [{ label: 'Check inventory database slow queries', done: false }],
      },
    ],
  };
}

module.exports = { buildSeed };
