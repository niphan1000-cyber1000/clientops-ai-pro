import express from 'express';
import { clientOpsStore } from '../core/store.ts';
import { analyzeOperationalContext } from '../services/geminiOps.ts';
import type { IncidentRecord, OsFamily, UserRoleId } from '../../src/types/clientops.ts';

export const apiV1Router = express.Router();

function resolveRole(req: express.Request): UserRoleId {
  const headerRole = req.header('x-clientops-role') as UserRoleId | undefined;
  const validIds: UserRoleId[] = [
    'sys_admin',
    'client_engineer',
    'security_engineer',
    'it_support',
    'it_manager',
    'auditor',
  ];
  return headerRole && validIds.includes(headerRole) ? headerRole : 'sys_admin';
}

apiV1Router.get('/estate/summary', (_req, res) => {
  res.json({
    apiVersion: 'v1',
    data: clientOpsStore.getEstateSummary(),
  });
});

apiV1Router.get('/adapters', (req, res) => {
  const osFilter = typeof req.query.os === 'string' ? req.query.os : 'All';
  const categoryFilter = typeof req.query.category === 'string' ? req.query.category : 'All';

  let list = clientOpsStore.adapters;
  if (osFilter !== 'All') {
    list = list.filter((a) => a.osSupport.includes(osFilter as any));
  }
  if (categoryFilter !== 'All') {
    list = list.filter((a) => a.category === categoryFilter);
  }

  res.json({ apiVersion: 'v1', data: list });
});

apiV1Router.post('/adapters/:id/sync', (req, res) => {
  const role = clientOpsStore.getRole(resolveRole(req));
  if (role.id === 'auditor') {
    res.status(403).json({ error: 'Auditor role is read-only and cannot trigger adapter sync.' });
    return;
  }

  const adapter = clientOpsStore.adapters.find((a) => a.id === req.params.id);
  if (!adapter) {
    res.status(404).json({ error: 'Integration adapter not found.' });
    return;
  }

  adapter.lastSyncAt = new Date().toISOString();
  adapter.latencyMs = Math.max(55, Math.min(220, adapter.latencyMs + Math.round((Math.random() - 0.5) * 24)));
  if (adapter.healthPercent !== null) {
    const bumped = Math.min(99, adapter.healthPercent + 1);
    adapter.healthPercent = bumped;
    adapter.healthyCount = Math.round((bumped / 100) * adapter.totalCount);
    adapter.status = bumped >= 70 ? 'healthy' : bumped >= 50 ? 'warning' : 'degraded';
  }

  clientOpsStore.addAuditEvent({
    actor: 'niphan1000@gmail.com',
    role: role.name,
    action: `Triggered Integration Adapter Sync (${adapter.apiContract})`,
    targetResource: adapter.name,
    outcome: 'Allowed',
    sourceIp: req.ip || '127.0.0.1',
  });

  res.json({ apiVersion: 'v1', data: adapter });
});

apiV1Router.get('/devices', (req, res) => {
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const os = typeof req.query.os === 'string' ? req.query.os : 'All';
  const tag = typeof req.query.tag === 'string' ? req.query.tag : 'All';

  let list = clientOpsStore.devices;
  if (os !== 'All') {
    list = list.filter((d) => d.osFamily === os);
  }
  if (tag !== 'All') {
    list = list.filter((d) => d.locationTag.toLowerCase() === tag.toLowerCase());
  }
  if (search) {
    list = list.filter(
      (d) =>
        d.hostname.toLowerCase().includes(search) ||
        d.assignedUser.toLowerCase().includes(search) ||
        d.department.toLowerCase().includes(search) ||
        d.osVersion.toLowerCase().includes(search) ||
        d.serialNumber.toLowerCase().includes(search)
    );
  }

  res.json({ apiVersion: 'v1', data: list });
});

apiV1Router.get('/patches', (_req, res) => {
  res.json({ apiVersion: 'v1', data: clientOpsStore.patches });
});

apiV1Router.post('/patches/:id/approve', (req, res) => {
  const role = clientOpsStore.getRole(resolveRole(req));
  if (!role.canManagePolicies) {
    res.status(403).json({ error: `${role.name} does not have patch policy approval permissions.` });
    return;
  }
  const patch = clientOpsStore.patches.find((p) => p.id === req.params.id);
  if (!patch) {
    res.status(404).json({ error: 'Patch policy item not found.' });
    return;
  }

  patch.approvalStatus = 'Scheduled';
  clientOpsStore.addAuditEvent({
    actor: 'niphan1000@gmail.com',
    role: role.name,
    action: `Approved Maintenance Rollout (${patch.cveOrKb})`,
    targetResource: `${patch.osFamily} Fleet (${patch.maintenanceWindow})`,
    outcome: 'Allowed',
    sourceIp: req.ip || '127.0.0.1',
  });

  res.json({ apiVersion: 'v1', data: patch });
});

apiV1Router.get('/incidents', (_req, res) => {
  res.json({ apiVersion: 'v1', data: clientOpsStore.incidents });
});

apiV1Router.post('/incidents', (req, res) => {
  const role = clientOpsStore.getRole(resolveRole(req));
  if (role.id === 'auditor') {
    res.status(403).json({ error: 'Auditor role cannot create incidents.' });
    return;
  }

  const { title, description, severity, osFamily, sourceAdapter } = req.body ?? {};
  if (typeof title !== 'string' || title.trim().length < 4) {
    res.status(400).json({ error: 'Incident title must be at least 4 characters.' });
    return;
  }

  const validSeverities: Array<IncidentRecord['severity']> = ['Critical', 'High', 'Medium', 'Low'];
  const sev: IncidentRecord['severity'] = validSeverities.includes(severity) ? severity : 'Medium';
  const validOs: OsFamily[] = ['Windows', 'Linux', 'macOS', 'iOS', 'Android', 'Cloud VM'];
  const resolvedOs: OsFamily = validOs.includes(osFamily) ? osFamily : 'Windows';
  const priorityMap: Record<IncidentRecord['severity'], IncidentRecord['priority']> = {
    Critical: 'P1',
    High: 'P2',
    Medium: 'P3',
    Low: 'P4',
  };

  const created: IncidentRecord = {
    id: `INC-${Math.floor(4822 + Math.random() * 500)}`,
    title: title.trim(),
    description: typeof description === 'string' && description.trim() ? description.trim() : 'Manually logged operational incident.',
    severity: sev,
    priority: priorityMap[sev],
    status: 'Open',
    sourceAdapter: typeof sourceAdapter === 'string' && sourceAdapter ? sourceAdapter : 'ClientOps Core',
    osFamily: resolvedOs,
    affectedHostnames: ['BKK-ENG-W11-041'],
    affectedCount: 1,
    assignee: role.name,
    slaRemainingMinutes: sev === 'Critical' ? 60 : 240,
    detectedMode: 'User Reported' as const,
    repeatedCount30d: 1,
    createdAt: new Date().toISOString(),
    evidenceSignals: ['Logged via ClientOps Incident Control'],
    timeline: [
      {
        timestamp: new Date().toISOString().slice(11, 16) + ' UTC',
        actor: role.name,
        action: 'Created incident record',
      },
    ],
  };

  clientOpsStore.incidents.unshift(created);
  clientOpsStore.addAuditEvent({
    actor: 'niphan1000@gmail.com',
    role: role.name,
    action: `Created Incident ${created.id} (${created.priority})`,
    targetResource: created.title,
    outcome: 'Allowed',
    sourceIp: req.ip || '127.0.0.1',
  });

  res.status(201).json({ apiVersion: 'v1', data: created });
});

apiV1Router.patch('/incidents/:id/status', (req, res) => {
  const role = clientOpsStore.getRole(resolveRole(req));
  if (!role.canResolveIncidents) {
    res.status(403).json({ error: `${role.name} cannot transition incident resolution states.` });
    return;
  }

  const incident = clientOpsStore.incidents.find((i) => i.id === req.params.id);
  if (!incident) {
    res.status(404).json({ error: 'Incident not found.' });
    return;
  }

  const nextStatus = req.body?.status;
  const allowed = ['Open', 'Investigating', 'Pending Verification', 'Resolved'];
  if (!allowed.includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid incident status.' });
    return;
  }

  incident.status = nextStatus;
  incident.timeline.push({
    timestamp: new Date().toISOString().slice(11, 16) + ' UTC',
    actor: role.name,
    action: `Transitioned status to ${nextStatus}`,
  });

  clientOpsStore.addAuditEvent({
    actor: 'niphan1000@gmail.com',
    role: role.name,
    action: `Updated Incident ${incident.id} -> ${nextStatus}`,
    targetResource: incident.title,
    outcome: 'Allowed',
    sourceIp: req.ip || '127.0.0.1',
  });

  res.json({ apiVersion: 'v1', data: incident });
});

apiV1Router.get('/automation', (_req, res) => {
  res.json({
    apiVersion: 'v1',
    data: {
      playbooks: clientOpsStore.playbooks,
      logs: clientOpsStore.executionLogs,
    },
  });
});

apiV1Router.post('/automation/:id/execute', (req, res) => {
  const role = clientOpsStore.getRole(resolveRole(req));
  const playbook = clientOpsStore.playbooks.find((p) => p.id === req.params.id);
  if (!playbook) {
    res.status(404).json({ error: 'Automation playbook not found.' });
    return;
  }

  if (playbook.requiresHumanApproval && !role.canApproveAutomation) {
    clientOpsStore.addAuditEvent({
      actor: 'niphan1000@gmail.com',
      role: role.name,
      action: `Blocked Privileged Automation (${playbook.id})`,
      targetResource: playbook.name,
      outcome: 'Denied',
      sourceIp: req.ip || '127.0.0.1',
    });
    res.status(403).json({
      error: `${role.name} lacks approval authority for sensitive playbook ${playbook.name}.`,
    });
    return;
  }

  playbook.approvalState = playbook.requiresHumanApproval ? 'Approved' : 'Auto-Safe';
  playbook.lastRunAt = 'Just now';
  playbook.totalExecutions += 1;
  playbook.unresolvedDevices = Math.max(0, Math.floor(playbook.unresolvedDevices * 0.35));

  const logEntry = {
    id: `EXE-${Math.floor(905 + Math.random() * 900)}`,
    playbookId: playbook.id,
    playbookName: playbook.name,
    initiatedBy: `${role.name} (Manual Trigger)`,
    approvedBy: playbook.requiresHumanApproval ? `${role.name} (Human Sign-off)` : 'Auto-Safe Policy',
    targetScope: `${playbook.targetOs.join(', ')} target cohort`,
    status: 'Succeeded' as const,
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
    affectedCount: Math.max(6, playbook.unresolvedDevices || 18),
  };
  clientOpsStore.executionLogs.unshift(logEntry);

  clientOpsStore.addAuditEvent({
    actor: 'niphan1000@gmail.com',
    role: role.name,
    action: `Executed Playbook ${playbook.id}`,
    targetResource: playbook.name,
    outcome: 'Allowed',
    sourceIp: req.ip || '127.0.0.1',
  });

  res.json({ apiVersion: 'v1', data: { playbook, logEntry } });
});

apiV1Router.get('/iam/governance', (_req, res) => {
  res.json({
    apiVersion: 'v1',
    data: {
      roles: clientOpsStore.roles,
      clusterNodes: clientOpsStore.clusterNodes,
      auditLogs: clientOpsStore.auditLogs,
    },
  });
});

apiV1Router.get('/reports/export', (req, res) => {
  const role = clientOpsStore.getRole(resolveRole(req));
  if (!role.canExportAudit) {
    res.status(403).json({ error: `${role.name} does not have audit export privileges.` });
    return;
  }

  clientOpsStore.addAuditEvent({
    actor: 'niphan1000@gmail.com',
    role: role.name,
    action: 'Exported Compliance & Audit Evidence Bundle',
    targetResource: 'ClientOps Evidence Archive',
    outcome: 'Verified',
    sourceIp: req.ip || '127.0.0.1',
  });

  res.json({
    apiVersion: 'v1',
    generatedAt: new Date().toISOString(),
    exportedByRole: role.name,
    estateSummary: clientOpsStore.getEstateSummary(),
    adapters: clientOpsStore.adapters,
    patchCompliance: clientOpsStore.patches,
    auditTrail: clientOpsStore.auditLogs,
  });
});

apiV1Router.post('/ai/analyze', async (req, res) => {
  const { query, incidentId } = req.body ?? {};
  if (typeof query !== 'string' || query.trim().length < 2) {
    res.status(400).json({ error: 'Please provide an operational query.' });
    return;
  }

  try {
    const analysis = await analyzeOperationalContext({
      query: query.trim(),
      incidentId: typeof incidentId === 'string' ? incidentId : undefined,
    });

    const role = clientOpsStore.getRole(resolveRole(req));
    clientOpsStore.addAuditEvent({
      actor: 'niphan1000@gmail.com',
      role: role.name,
      action: 'Queried AI Operations Assistant (Advisory Only)',
      targetResource: incidentId ? `Incident ${incidentId}` : 'Fleet Telemetry',
      outcome: 'Allowed',
      sourceIp: req.ip || '127.0.0.1',
    });

    res.json({ apiVersion: 'v1', data: analysis });
  } catch (err: any) {
    const message = err?.message || 'AI Operations Assistant request failed.';
    res.status(500).json({ error: message });
  }
});
