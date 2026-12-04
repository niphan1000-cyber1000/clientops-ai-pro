import crypto from 'crypto';
import express from 'express';
import {
  claimInitialPasscode,
  createRequireAuthMiddleware,
  hasConfiguredPasscode,
  isEnvPasscodeConfigured,
  revokeSessionToken,
  signSessionToken,
  verifyWorkspacePasscode,
} from '../core/auth.ts';
import {
  createRateLimiter,
  getTrustedClientIp,
  sanitizeProviderError,
} from '../core/middleware.ts';
import { clientOpsStore } from '../core/store.ts';
import { analyzeOperationalContext } from '../services/geminiOps.ts';
import type { IncidentRecord, OsFamily, UserRoleId } from '../../src/types/clientops.ts';

export const apiV1Router = express.Router();

const authRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 });
const apiRateLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 180 });

const VALID_ROLES: UserRoleId[] = [
  'sys_admin',
  'client_engineer',
  'security_engineer',
  'it_support',
  'it_manager',
  'auditor',
];

function validateEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length < 5 || trimmed.length > 120 || !trimmed.includes('@')) return null;
  return trimmed;
}

// Public Authentication & First-Run Setup Endpoints
apiV1Router.get('/auth/status', authRateLimiter, (_req, res) => {
  res.json({
    apiVersion: 'v1',
    data: {
      passcodeConfigured: hasConfiguredPasscode(),
      requiresFirstRunSetup: !hasConfiguredPasscode(),
      tenants: clientOpsStore.tenants,
      availableRoles: clientOpsStore.roles.map((r) => ({
        id: r.id,
        name: r.name,
        scope: r.scope,
      })),
    },
  });
});

apiV1Router.post('/auth/bootstrap', authRateLimiter, (req, res) => {
  if (hasConfiguredPasscode()) {
    res.status(409).json({
      error: 'Workspace passcode is already configured. Please sign in normally.',
    });
    return;
  }

  const { passcode, email, roleId, tenantId } = req.body ?? {};
  if (typeof passcode !== 'string' || passcode.trim().length < 6 || passcode.length > 128) {
    res.status(400).json({ error: 'Workspace passcode must be 6 to 128 characters.' });
    return;
  }

  const validEmail = validateEmail(email) ?? 'engineer@clientops.local';
  const resolvedRole: UserRoleId = VALID_ROLES.includes(roleId) ? roleId : 'sys_admin';
  const tenant = clientOpsStore.getTenant(typeof tenantId === 'string' ? tenantId : '');
  if (!tenant) {
    res.status(400).json({ error: 'Invalid tenant selection.' });
    return;
  }

  const claimed = claimInitialPasscode(passcode.trim());
  if (!claimed) {
    res.status(409).json({ error: 'Workspace passcode already claimed.' });
    return;
  }

  const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const roleDef = clientOpsStore.getRole(resolvedRole);
  const { token, claims } = signSessionToken({
    sub: userId,
    email: validEmail,
    displayName: validEmail.split('@')[0],
    roleId: resolvedRole,
    tenantId: tenant.id,
    authMode: 'Passcode Session (R0)',
  });

  clientOpsStore.addAuditEvent({
    tenantId: tenant.id,
    actor: validEmail,
    actorUserId: userId,
    role: roleDef.name,
    action: 'Claimed R0 Workspace Passcode & Signed In',
    targetResource: tenant.name,
    outcome: 'Verified',
    sourceIp: getTrustedClientIp(req),
  });

  res.status(201).json({
    apiVersion: 'v1',
    data: {
      token,
      user: {
        userId: claims.sub,
        email: claims.email,
        displayName: claims.displayName,
        roleId: claims.roleId,
        roleName: roleDef.name,
        tenantId: claims.tenantId,
        tenantName: tenant.name,
        authMode: claims.authMode,
        expiresAt: new Date(claims.exp * 1000).toISOString(),
      },
    },
  });
});

apiV1Router.post('/auth/login', authRateLimiter, (req, res) => {
  if (!hasConfiguredPasscode()) {
    res.status(400).json({
      error: 'Workspace passcode not claimed yet. Complete first-run setup first.',
    });
    return;
  }

  const { passcode, email, roleId, tenantId } = req.body ?? {};
  if (typeof passcode !== 'string' || !verifyWorkspacePasscode(passcode.trim())) {
    res.status(401).json({ error: 'Invalid workspace passcode.' });
    return;
  }

  const validEmail = validateEmail(email);
  if (!validEmail) {
    res.status(400).json({ error: 'A valid operator email is required.' });
    return;
  }

  const resolvedRole: UserRoleId = VALID_ROLES.includes(roleId) ? roleId : 'it_support';
  const tenant = clientOpsStore.getTenant(typeof tenantId === 'string' ? tenantId : '');
  if (!tenant) {
    res.status(400).json({ error: 'Invalid tenant selection.' });
    return;
  }

  const userId = `usr-${crypto.createHash('sha256').update(validEmail).digest('hex').slice(0, 8)}`;
  const roleDef = clientOpsStore.getRole(resolvedRole);
  const authMode = isEnvPasscodeConfigured()
    ? ('Env Passcode Session (R0)' as const)
    : ('Passcode Session (R0)' as const);

  const { token, claims } = signSessionToken({
    sub: userId,
    email: validEmail,
    displayName: validEmail.split('@')[0],
    roleId: resolvedRole,
    tenantId: tenant.id,
    authMode,
  });

  clientOpsStore.addAuditEvent({
    tenantId: tenant.id,
    actor: validEmail,
    actorUserId: userId,
    role: roleDef.name,
    action: 'Authenticated Signed Session (R0)',
    targetResource: tenant.name,
    outcome: 'Verified',
    sourceIp: getTrustedClientIp(req),
  });

  res.json({
    apiVersion: 'v1',
    data: {
      token,
      user: {
        userId: claims.sub,
        email: claims.email,
        displayName: claims.displayName,
        roleId: claims.roleId,
        roleName: roleDef.name,
        tenantId: claims.tenantId,
        tenantName: tenant.name,
        authMode: claims.authMode,
        expiresAt: new Date(claims.exp * 1000).toISOString(),
      },
    },
  });
});

// Enforce strict Default-Deny authentication + Rate Limiting for all routes below
const requireAuth = createRequireAuthMiddleware(
  (roleId) => clientOpsStore.getRole(roleId).name,
  (tenantId) => clientOpsStore.getTenant(tenantId)?.name ?? null
);

apiV1Router.use(apiRateLimiter);
apiV1Router.use(requireAuth);

apiV1Router.get('/auth/me', (req, res) => {
  res.json({ apiVersion: 'v1', data: req.authContext });
});

apiV1Router.post('/auth/logout', (req, res) => {
  const authHeader = req.header('authorization') || '';
  const token = authHeader.slice('Bearer '.length).trim();
  revokeSessionToken(token);
  const auth = req.authContext!;
  clientOpsStore.addAuditEvent({
    tenantId: auth.tenantId,
    actor: auth.email,
    actorUserId: auth.userId,
    role: auth.roleName,
    action: 'Revoked Active Session Token',
    targetResource: auth.tenantName,
    outcome: 'Verified',
    sourceIp: getTrustedClientIp(req),
  });
  res.json({ apiVersion: 'v1', data: { signedOut: true } });
});

apiV1Router.get('/estate/summary', (req, res) => {
  const auth = req.authContext!;
  res.json({
    apiVersion: 'v1',
    data: clientOpsStore.getEstateSummaryForTenant(auth.tenantId),
  });
});

apiV1Router.get('/adapters', (req, res) => {
  const auth = req.authContext!;
  const osFilter = typeof req.query.os === 'string' ? req.query.os : 'All';
  const categoryFilter = typeof req.query.category === 'string' ? req.query.category : 'All';

  let list = clientOpsStore.getAdaptersForTenant(auth.tenantId);
  if (osFilter !== 'All') {
    list = list.filter((a) => a.osSupport.includes(osFilter as OsFamily));
  }
  if (categoryFilter !== 'All') {
    list = list.filter((a) => a.category === categoryFilter);
  }

  res.json({ apiVersion: 'v1', data: list });
});

apiV1Router.post('/adapters/:id/sync', (req, res) => {
  const auth = req.authContext!;
  const role = clientOpsStore.getRole(auth.roleId);
  if (role.id === 'auditor' || role.id === 'it_support') {
    clientOpsStore.addAuditEvent({
      tenantId: auth.tenantId,
      actor: auth.email,
      actorUserId: auth.userId,
      role: role.name,
      action: `Denied Adapter Sync (${req.params.id})`,
      targetResource: req.params.id,
      outcome: 'Denied',
      sourceIp: getTrustedClientIp(req),
    });
    res.status(403).json({ error: `${role.name} cannot trigger integration adapter sync.` });
    return;
  }

  // Strictly tenant-scoped lookup (P0-2 fix)
  const adapter = clientOpsStore.findAdapterForTenant(auth.tenantId, req.params.id);
  if (!adapter) {
    res.status(404).json({ error: 'Integration adapter not found in current tenant scope.' });
    return;
  }

  // Deterministic simulated poll — no random health score mutations (P1-03 fix)
  adapter.lastSyncAt = new Date().toISOString();
  adapter.dataMode = 'SIMULATED';

  clientOpsStore.addAuditEvent({
    tenantId: auth.tenantId,
    actor: auth.email,
    actorUserId: auth.userId,
    role: role.name,
    action: `Simulated Adapter Sync Poll (${adapter.apiContract})`,
    targetResource: adapter.name,
    outcome: 'Allowed',
    sourceIp: getTrustedClientIp(req),
  });

  res.json({ apiVersion: 'v1', data: adapter });
});

apiV1Router.get('/devices', (req, res) => {
  const auth = req.authContext!;
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const os = typeof req.query.os === 'string' ? req.query.os : 'All';
  const tag = typeof req.query.tag === 'string' ? req.query.tag : 'All';

  let list = clientOpsStore.getDevicesForTenant(auth.tenantId);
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

apiV1Router.get('/patches', (req, res) => {
  const auth = req.authContext!;
  res.json({ apiVersion: 'v1', data: clientOpsStore.getPatchesForTenant(auth.tenantId) });
});

apiV1Router.post('/patches/:id/approve', (req, res) => {
  const auth = req.authContext!;
  const role = clientOpsStore.getRole(auth.roleId);
  if (!role.canManagePolicies) {
    clientOpsStore.addAuditEvent({
      tenantId: auth.tenantId,
      actor: auth.email,
      actorUserId: auth.userId,
      role: role.name,
      action: `Denied Patch Window Approval (${req.params.id})`,
      targetResource: req.params.id,
      outcome: 'Denied',
      sourceIp: getTrustedClientIp(req),
    });
    res.status(403).json({ error: `${role.name} does not have patch policy approval permissions.` });
    return;
  }

  const patch = clientOpsStore.findPatchForTenant(auth.tenantId, req.params.id);
  if (!patch) {
    res.status(404).json({ error: 'Patch policy item not found in current tenant scope.' });
    return;
  }

  patch.approvalStatus = 'Scheduled';
  clientOpsStore.addAuditEvent({
    tenantId: auth.tenantId,
    actor: auth.email,
    actorUserId: auth.userId,
    role: role.name,
    action: `Approved Simulated Maintenance Rollout (${patch.cveOrKb})`,
    targetResource: `${patch.osFamily} Fleet (${patch.maintenanceWindow})`,
    outcome: 'Allowed',
    sourceIp: getTrustedClientIp(req),
  });

  res.json({ apiVersion: 'v1', data: patch });
});

apiV1Router.get('/incidents', (req, res) => {
  const auth = req.authContext!;
  res.json({ apiVersion: 'v1', data: clientOpsStore.getIncidentsForTenant(auth.tenantId) });
});

apiV1Router.post('/incidents', (req, res) => {
  const auth = req.authContext!;
  const role = clientOpsStore.getRole(auth.roleId);
  if (role.id === 'auditor') {
    res.status(403).json({ error: 'Auditor role is read-only and cannot create incidents.' });
    return;
  }

  const { title, description, severity, osFamily, sourceAdapter } = req.body ?? {};
  if (typeof title !== 'string' || title.trim().length < 4 || title.trim().length > 160) {
    res.status(400).json({ error: 'Incident title must be between 4 and 160 characters.' });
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

  const tenantDevices = clientOpsStore.getDevicesForTenant(auth.tenantId);
  const sampleHost = tenantDevices[0]?.hostname ?? 'UNASSIGNED-HOST';

  const created: IncidentRecord = {
    id: `INC-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    tenantId: auth.tenantId,
    dataMode: 'DEMO',
    title: title.trim(),
    description:
      typeof description === 'string' && description.trim()
        ? description.trim().slice(0, 1000)
        : 'Manually logged operational incident.',
    severity: sev,
    priority: priorityMap[sev],
    status: 'Open',
    sourceAdapter:
      typeof sourceAdapter === 'string' && sourceAdapter.trim()
        ? sourceAdapter.trim().slice(0, 64)
        : 'ClientOps Core',
    osFamily: resolvedOs,
    affectedHostnames: [sampleHost],
    affectedCount: 1,
    assignee: `${auth.displayName} (${role.name})`,
    slaRemainingMinutes: sev === 'Critical' ? 60 : 240,
    detectedMode: 'User Reported',
    repeatedCount30d: 1,
    createdAt: new Date().toISOString(),
    evidenceSignals: [`Logged by ${auth.email} in tenant ${auth.tenantId}`],
    timeline: [
      {
        timestamp: new Date().toISOString().slice(11, 16) + ' UTC',
        actor: `${auth.email} (${role.name})`,
        action: 'Created incident record',
      },
    ],
  };

  clientOpsStore.addIncident(created);
  clientOpsStore.addAuditEvent({
    tenantId: auth.tenantId,
    actor: auth.email,
    actorUserId: auth.userId,
    role: role.name,
    action: `Created Incident ${created.id} (${created.priority})`,
    targetResource: created.title,
    outcome: 'Allowed',
    sourceIp: getTrustedClientIp(req),
  });

  res.status(201).json({ apiVersion: 'v1', data: created });
});

apiV1Router.patch('/incidents/:id/status', (req, res) => {
  const auth = req.authContext!;
  const role = clientOpsStore.getRole(auth.roleId);
  if (!role.canResolveIncidents) {
    clientOpsStore.addAuditEvent({
      tenantId: auth.tenantId,
      actor: auth.email,
      actorUserId: auth.userId,
      role: role.name,
      action: `Denied Incident Transition (${req.params.id})`,
      targetResource: req.params.id,
      outcome: 'Denied',
      sourceIp: getTrustedClientIp(req),
    });
    res.status(403).json({ error: `${role.name} cannot transition incident resolution states.` });
    return;
  }

  const incident = clientOpsStore.findIncidentForTenant(auth.tenantId, req.params.id);
  if (!incident) {
    res.status(404).json({ error: 'Incident not found in current tenant scope.' });
    return;
  }

  const nextStatus = req.body?.status;
  const allowed: Array<IncidentRecord['status']> = [
    'Open',
    'Investigating',
    'Pending Verification',
    'Resolved',
  ];
  if (!allowed.includes(nextStatus)) {
    res.status(400).json({ error: 'Invalid incident status.' });
    return;
  }

  incident.status = nextStatus;
  incident.timeline.push({
    timestamp: new Date().toISOString().slice(11, 16) + ' UTC',
    actor: `${auth.email} (${role.name})`,
    action: `Transitioned status to ${nextStatus}`,
  });

  clientOpsStore.addAuditEvent({
    tenantId: auth.tenantId,
    actor: auth.email,
    actorUserId: auth.userId,
    role: role.name,
    action: `Updated Incident ${incident.id} -> ${nextStatus}`,
    targetResource: incident.title,
    outcome: 'Allowed',
    sourceIp: getTrustedClientIp(req),
  });

  res.json({ apiVersion: 'v1', data: incident });
});

apiV1Router.get('/automation', (req, res) => {
  const auth = req.authContext!;
  res.json({
    apiVersion: 'v1',
    data: {
      playbooks: clientOpsStore.getPlaybooksForTenant(auth.tenantId),
      logs: clientOpsStore.getExecutionLogsForTenant(auth.tenantId),
    },
  });
});

apiV1Router.post('/automation/:id/execute', (req, res) => {
  const auth = req.authContext!;
  const role = clientOpsStore.getRole(auth.roleId);
  const playbook = clientOpsStore.findPlaybookForTenant(auth.tenantId, req.params.id);
  if (!playbook) {
    res.status(404).json({ error: 'Automation playbook not found in current tenant scope.' });
    return;
  }

  if (playbook.requiresHumanApproval && !role.canApproveAutomation) {
    clientOpsStore.addAuditEvent({
      tenantId: auth.tenantId,
      actor: auth.email,
      actorUserId: auth.userId,
      role: role.name,
      action: `Blocked Privileged Automation (${playbook.id})`,
      targetResource: playbook.name,
      outcome: 'Denied',
      sourceIp: getTrustedClientIp(req),
    });
    res.status(403).json({
      error: `${role.name} lacks approval authority for sensitive playbook ${playbook.name}.`,
    });
    return;
  }

  if (role.id === 'auditor') {
    res.status(403).json({ error: 'Auditor role is read-only and cannot trigger playbooks.' });
    return;
  }

  // P0-3 fix: Honest SIMULATED execution — never mutate unresolvedDevices or falsely claim live remediation
  playbook.approvalState = playbook.requiresHumanApproval ? 'Approved' : 'Auto-Safe';
  playbook.lastRunAt = 'Simulated just now';

  const jobId = `SIM-JOB-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const logEntry = {
    id: `EXE-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
    jobId,
    tenantId: auth.tenantId,
    dataMode: 'SIMULATED' as const,
    playbookId: playbook.id,
    playbookName: playbook.name,
    initiatedBy: `${auth.email} (${role.name})`,
    approvedBy: playbook.requiresHumanApproval ? `${auth.email} (${role.name})` : 'Auto-Safe Policy',
    targetScope: `${playbook.targetOs.join(', ')} target cohort`,
    status: 'SIMULATED' as const,
    executionNote: 'Prototype simulation only — no remote endpoint agent invoked.',
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
    affectedCount: playbook.unresolvedDevices,
  };
  clientOpsStore.addExecutionLog(logEntry);

  clientOpsStore.addAuditEvent({
    tenantId: auth.tenantId,
    actor: auth.email,
    actorUserId: auth.userId,
    role: role.name,
    action: `Simulated Playbook ${playbook.id} (${jobId})`,
    targetResource: playbook.name,
    outcome: 'Allowed',
    sourceIp: getTrustedClientIp(req),
  });

  res.json({ apiVersion: 'v1', data: { playbook, logEntry } });
});

apiV1Router.get('/iam/governance', (req, res) => {
  const auth = req.authContext!;
  res.json({
    apiVersion: 'v1',
    data: {
      roles: clientOpsStore.roles,
      clusterNodes: clientOpsStore.clusterNodes,
      auditLogs: clientOpsStore.getAuditLogsForTenant(auth.tenantId),
    },
  });
});

apiV1Router.get('/reports/export', (req, res) => {
  const auth = req.authContext!;
  const role = clientOpsStore.getRole(auth.roleId);
  if (!role.canExportAudit) {
    clientOpsStore.addAuditEvent({
      tenantId: auth.tenantId,
      actor: auth.email,
      actorUserId: auth.userId,
      role: role.name,
      action: 'Denied Compliance Evidence Export',
      targetResource: auth.tenantName,
      outcome: 'Denied',
      sourceIp: getTrustedClientIp(req),
    });
    res.status(403).json({ error: `${role.name} does not have audit export privileges.` });
    return;
  }

  clientOpsStore.addAuditEvent({
    tenantId: auth.tenantId,
    actor: auth.email,
    actorUserId: auth.userId,
    role: role.name,
    action: 'Exported Tenant Compliance & Audit Evidence Bundle (DEMO)',
    targetResource: auth.tenantName,
    outcome: 'Verified',
    sourceIp: getTrustedClientIp(req),
  });

  res.json({
    apiVersion: 'v1',
    dataMode: 'DEMO',
    tenantId: auth.tenantId,
    tenantName: auth.tenantName,
    generatedAt: new Date().toISOString(),
    exportedBy: auth.email,
    exportedByRole: role.name,
    estateSummary: clientOpsStore.getEstateSummaryForTenant(auth.tenantId),
    adapters: clientOpsStore.getAdaptersForTenant(auth.tenantId),
    patchCompliance: clientOpsStore.getPatchesForTenant(auth.tenantId),
    auditTrail: clientOpsStore.getAuditLogsForTenant(auth.tenantId),
  });
});

apiV1Router.post('/ai/analyze', async (req, res) => {
  const auth = req.authContext!;
  const role = clientOpsStore.getRole(auth.roleId);
  const { query, incidentId } = req.body ?? {};
  if (typeof query !== 'string' || query.trim().length < 2 || query.trim().length > 1200) {
    res.status(400).json({ error: 'Please provide an operational query between 2 and 1200 characters.' });
    return;
  }

  try {
    const analysis = await analyzeOperationalContext({
      tenantId: auth.tenantId,
      query: query.trim(),
      incidentId: typeof incidentId === 'string' ? incidentId : undefined,
    });

    clientOpsStore.addAuditEvent({
      tenantId: auth.tenantId,
      actor: auth.email,
      actorUserId: auth.userId,
      role: role.name,
      action: 'Queried AI Operations Assistant (Advisory Only)',
      targetResource: incidentId ? `Incident ${incidentId}` : `${auth.tenantName} Telemetry`,
      outcome: 'Allowed',
      sourceIp: getTrustedClientIp(req),
    });

    res.json({ apiVersion: 'v1', data: analysis });
  } catch (err: unknown) {
    // Log detailed provider error server-side only; return sanitized error to client (P1-06 fix)
    console.error('[AI Operations Error]', err);
    const sanitized = sanitizeProviderError(err);
    res.status(sanitized.status).json({ error: sanitized.message });
  }
});
