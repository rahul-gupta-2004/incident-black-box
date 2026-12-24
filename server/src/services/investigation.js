/**
 * Explainable suspicious-change scoring.
 *
 * This is a transparent heuristic, not an AI model. Every point comes with a
 * plain-words reason so an on-call engineer can defend the ranking out loud.
 */

const TYPE_POINTS = {
  deployment: 25,
  config: 20,
  'feature-flag': 15,
  alert: 5,
};

const TYPE_LABELS = {
  deployment: 'deployment',
  config: 'config change',
  'feature-flag': 'feature flag change',
  alert: 'alert',
};

function minutesBefore(incidentStart, occurredAt) {
  return (new Date(incidentStart).getTime() - new Date(occurredAt).getTime()) / 60000;
}

/**
 * Score one change against an incident.
 * @returns {{score:number, reasons:string[], minutesBeforeIncident:number}}
 */
function scoreChange(change, incident, affectedService) {
  const reasons = [];
  let score = 0;

  const changeServiceId = String(change.service);
  const affectedId = String(affectedService.id || affectedService._id);
  const dependencyIds = (affectedService.dependencies || []).map(String);

  if (changeServiceId === affectedId) {
    score += 40;
    reasons.push('Same service as the incident (+40)');
  } else if (dependencyIds.includes(changeServiceId)) {
    score += 20;
    reasons.push('Dependency of the affected service (+20)');
  }

  const typePoints = TYPE_POINTS[change.type] || 0;
  if (typePoints) {
    score += typePoints;
    reasons.push(`${TYPE_LABELS[change.type] || change.type} (+${typePoints})`);
  }

  const mins = minutesBefore(incident.startedAt, change.occurredAt);
  if (mins >= 0 && mins <= 30) {
    score += 25;
    reasons.push(`Happened ${Math.round(mins)} minutes before the incident (+25)`);
  } else if (mins > 30 && mins <= 120) {
    score += 15;
    reasons.push(`Happened ${Math.round(mins)} minutes before the incident (+15)`);
  } else if (mins > 120 && mins <= 360) {
    score += 5;
    reasons.push(`Happened ${Math.round(mins)} minutes before the incident (+5)`);
  }

  if (!change.rollbackStep || !String(change.rollbackStep).trim()) {
    score += 10;
    reasons.push('No rollback step recorded (+10)');
  }

  return {
    score: Math.min(score, 100),
    reasons,
    minutesBeforeIncident: Math.round(mins),
  };
}

/**
 * Build the full investigation payload for one incident.
 * Inputs are plain objects (already normalised by the store layer).
 */
function buildInvestigation({ incident, affectedService, services, changes }) {
  const serviceById = new Map(services.map((s) => [String(s.id), s]));
  const affectedId = String(affectedService.id);
  const dependencyIds = (affectedService.dependencies || []).map(String);
  const relevantServiceIds = new Set([affectedId, ...dependencyIds]);

  const windowStart = new Date(incident.startedAt).getTime() - 6 * 60 * 60 * 1000;
  const windowEnd = new Date(incident.startedAt).getTime();

  const inWindow = changes.filter((change) => {
    const t = new Date(change.occurredAt).getTime();
    return relevantServiceIds.has(String(change.service)) && t >= windowStart && t <= windowEnd;
  });

  const ranked = inWindow
    .map((change) => {
      const { score, reasons, minutesBeforeIncident } = scoreChange(
        change,
        incident,
        affectedService
      );
      const svc = serviceById.get(String(change.service));
      return {
        ...change,
        serviceName: svc ? svc.name : 'unknown service',
        serviceOwner: svc ? svc.owner : '',
        score,
        reasons,
        minutesBeforeIncident,
      };
    })
    .sort((a, b) => b.score - a.score || new Date(b.occurredAt) - new Date(a.occurredAt));

  const timeline = [...ranked].sort(
    (a, b) => new Date(b.occurredAt) - new Date(a.occurredAt)
  );

  // Blast radius: the affected service, what it depends on, and what depends on it.
  const blastRadius = [
    { ...affectedService, relation: 'affected service' },
    ...dependencyIds
      .map((id) => serviceById.get(id))
      .filter(Boolean)
      .map((s) => ({ ...s, relation: 'dependency of affected service' })),
    ...services
      .filter(
        (s) =>
          String(s.id) !== affectedId &&
          (s.dependencies || []).map(String).includes(affectedId)
      )
      .map((s) => ({ ...s, relation: 'depends on affected service' })),
  ];

  const rollbackSteps = ranked
    .filter((c) => c.rollbackStep && String(c.rollbackStep).trim())
    .map((c) => ({
      label: c.rollbackStep,
      changeTitle: c.title,
      serviceName: c.serviceName,
      score: c.score,
    }));

  const postmortem = buildPostmortem({
    incident,
    affectedService,
    ranked,
    blastRadius,
  });

  return {
    incident,
    affectedService,
    windowHours: 6,
    timeline,
    rankedChanges: ranked,
    mostSuspicious: ranked[0] || null,
    blastRadius,
    rollbackSteps,
    postmortem,
  };
}

function buildPostmortem({ incident, affectedService, ranked, blastRadius }) {
  const top = ranked[0];
  const doneSteps = (incident.checklist || []).filter((i) => i.done).map((i) => i.label);
  const lines = [
    `# Postmortem draft: ${incident.title}`,
    '',
    `- Severity: ${incident.severity}`,
    `- Affected service: ${affectedService.name} (owner: ${affectedService.owner})`,
    `- Started at: ${new Date(incident.startedAt).toISOString()}`,
    `- Status: ${incident.status}`,
  ];
  if (incident.resolvedAt) {
    lines.push(`- Resolved at: ${new Date(incident.resolvedAt).toISOString()}`);
  }
  lines.push('', '## What changed before the incident');
  if (!ranked.length) {
    lines.push('No changes were recorded for the affected service or its dependencies in the 6 hours before the incident.');
  } else {
    for (const change of ranked) {
      lines.push(
        `- ${change.title} on ${change.serviceName} (${change.type}, ${change.minutesBeforeIncident} minutes before, score ${change.score})`
      );
    }
  }
  lines.push('', '## Most suspicious change');
  if (top) {
    lines.push(
      `${top.title} on ${top.serviceName} scored ${top.score}. Reasons: ${top.reasons.join('; ')}.`
    );
    if (top.rollbackStep) lines.push(`First rollback step: ${top.rollbackStep}.`);
  } else {
    lines.push('No suspicious change identified yet. Check monitoring and deploy logs manually.');
  }
  lines.push('', '## Blast radius');
  lines.push(blastRadius.map((s) => `${s.name} (${s.relation})`).join(', ') || 'Unknown.');
  lines.push('', '## Rollback steps completed');
  lines.push(doneSteps.length ? doneSteps.map((s) => `- ${s}`).join('\n') : 'None ticked off yet.');
  if (incident.resolutionNote) {
    lines.push('', '## Resolution', incident.resolutionNote);
  }
  lines.push(
    '',
    '## Follow-ups',
    '- Confirm the root cause with logs and metrics before closing this postmortem.',
    '- Add an alert or guardrail so this failure is caught earlier next time.'
  );
  return lines.join('\n');
}

module.exports = { scoreChange, buildInvestigation, buildPostmortem, TYPE_POINTS };
