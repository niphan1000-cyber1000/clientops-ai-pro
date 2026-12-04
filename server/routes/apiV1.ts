import crypto from 'crypto';
import express from 'express';
import {
  createRequireAuthMiddleware,
  isBootstrapAvailable,
  revokeSessionToken,
  signSessionToken,
  verifyProvisioningSecret,
} from '../core/auth.ts';
import {
  createRateLimiter,
  getTrustedClientIp,
  sanitizeProviderError,
} from '../core/middleware.ts';
import { clientOpsStore } from '../core/store.ts';
import { userRegistry } from '../core/users.ts';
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

// Public Authentication & Provisioning Status Endpoints
apiV1Router.get('/auth/status', authRateLimiter, (_req, res) => {
  const hasUsers = userRegistry.hasAnyUsers();
  res.json({
    apiVersion: 'v1',
    data: {
      hasProvisionedUsers: hasUsers,
      requiresProvisioning: !hasUsers,
      bootstrapEnabled: !hasUsers && isBootstrapAvailable(),
      tenants: clientOpsStore.tenants,
    },
  });
});

// P0-02 Fix: Bootstrap is permanently locked after initial provisioning AND requires CLIENTOPS_PROVISIONING_SECRET
apiV1Router.post('/auth/bootstrap', authRateLimiter, (req, res) => {
  if (userRegistry.hasAnyUsers()) {
    res.status(409).json({
      error: 'Initial provisioning is already complete and bootstrap is locked.',
    });
    return;
  }

  if (!isBootstrapAvailable()) {
    res.status(403).json({
      error:
        'Web bootstrap is disabled because CLIENTOPS_PROVISIONING_SECRET is not configured on the server.',
    });
    return;
  }

  const { provisioningSecret, email, password, tenantId } = req.body ?? {};
  if (!verifyProvisioningSecret(provisioningSecret)) {
    res.status(403).json({
      error: 'Invalid or missing provisioning secret.',
    });
    return;
  }

  const validEmail = validateEmail(email);
  if (!validEmail) {
    res.status(400).json({ error: 'A valid administrator email is required.' });
    return;
  }

  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be 8 to 128 characters.' });
    return;
  }

  const resolvedTenantId =
    typeof tenantId === 'string' && tenantId.trim()
      ? tenantId.trim()
      : 'tenant-acme-global';
  const tenant = clientOpsStore.getTenant(resolvedTenantId);
  if (!tenant) {
    res.status(400).json({ error: 'Invalid tenant selection.' });
    return;
  }

  const createdAdmin = userRegistry.createUser({
    email: validEmail,
    password,
    roleId: 'sys_admin',
    tenantId: tenant.id,
  });

  const roleDef = clientOpsStore.getRole(createdAdmin.roleId);
  const { token, claims } = signSessionToken({
    sub: createdAdmin.userId,
    email: createdAdmin.email,
    displayName: createdAdmin.displayName,
    roleId: createdAdmin.roleId,
    tenantId: createdAdmin.tenantId,
    authMode: 'Account Session (R0.1)',
  });

  clientOpsStore.addAuditEvent({
    tenantId: tenant.id,
    actor: createdAdmin.email,
    actorUserId: createdAdmin.userId,
    role: roleDef.name,
    action: 'Completed Secret-Verified Initial Admin Provisioning',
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

// P0-01 Fix: Login accepts ONLY email & password. Role & Tenant are strictly bound from TrustedUserRegistry.
apiV1Router.post('/auth/login', authRateLimiter, (req, res) => {
  const body = req.body ?? {};
  if (body.roleId !== undefined || body.tenantId !== undefined) {
    res.status(400).json({
      error:
        'Client-supplied roleId or tenantId fields are rejected. Permissions are derived from your server account.',
    });
    return;
  }

  const validEmail = validateEmail(body.email);
  if (!validEmail || typeof body.password !== 'string' || body.password.length === 0) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const account = userRegistry.authenticate(validEmail, body.password);
  if (!account) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const tenant = clientOpsStore.getTenant(account.tenantId);
  if (!tenant) {
    res.status(403).json({ error: 'Account tenant binding is invalid.' });
    return;
  }

  const roleDef = clientOpsStore.getRole(account.roleId);
  const { token, claims } = signSessionToken({
    sub: account.userId,
    email: account.email,
    displayName: account.displayName,
    roleId: account.roleId,
    tenantId: account.tenantId,
    authMode: 'Account Session (R0.1)',
  });

  clientOpsStore.addAuditEvent({
    tenantId: account.tenantId,
    actor: account.email,
    actorUserId: account.userId,
    role: roleDef.name,
    action: 'Authenticated Account Session (R0.1)',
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

  const adapter = clientOpsStore.findAdapterForTenant(auth.tenantId, req.params.id);
  if (!adapter) {
    res.status(404).json({ error: 'Integration adapter not found in current tenant scope.' });
    return;
  }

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
      clusterNodes: clientOpsStore.getClusterNodesForTenant(auth.tenantId),
      auditLogs: clientOpsStore.getAuditLogsForTenant(auth.tenantId),
      users: auth.roleId === 'sys_admin' ? userRegistry.listUsersForTenant(auth.tenantId) : [],
    },
  });
});

// Tenant-scoped User Provisioning (System Administrator only)
apiV1Router.post('/iam/users', (req, res) => {
  const auth = req.authContext!;
  if (auth.roleId !== 'sys_admin') {
    clientOpsStore.addAuditEvent({
      tenantId: auth.tenantId,
      actor: auth.email,
      actorUserId: auth.userId,
      role: auth.roleName,
      action: 'Denied User Provisioning Attempt',
      targetResource: 'IAM User Registry',
      outcome: 'Denied',
      sourceIp: getTrustedClientIp(req),
    });
    res.status(403).json({ error: 'Only System Administrator can provision user accounts.' });
    return;
  }

  const { email, password, roleId, displayName, tenantId } = req.body ?? {};
  // Prevent cross-tenant account creation by a tenant-scoped admin
  if (tenantId !== undefined && tenantId !== auth.tenantId) {
    res.status(403).json({
      error: 'Tenant administrators cannot provision accounts outside their assigned tenant.',
    });
    return;
  }

  const validEmail = validateEmail(email);
  if (!validEmail) {
    res.status(400).json({ error: 'Valid email is required.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    return;
  }
  if (!VALID_ROLES.includes(roleId)) {
    res.status(400).json({ error: 'Invalid RBAC roleId.' });
    return;
  }

  try {
    const created = userRegistry.createUser({
      email: validEmail,
      displayName: typeof displayName === 'string' ? displayName : undefined,
      password,
      roleId,
      tenantId: auth.tenantId,
    });

    clientOpsStore.addAuditEvent({
      tenantId: auth.tenantId,
      actor: auth.email,
      actorUserId: auth.userId,
      role: auth.roleName,
      action: `Provisioned User Account (${created.roleId})`,
      targetResource: created.email,
      outcome: 'Allowed',
      sourceIp: getTrustedClientIp(req),
    });

    res.status(201).json({ apiVersion: 'v1', data: created });
  } catch (err: any) {
    res.status(409).json({ error: err?.message || 'Unable to provision user.' });
  }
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
    console.error('[AI Operations Error]', err);
    const sanitized = sanitizeProviderError(err);
    res.status(sanitized.status).json({ error: sanitized.message });
  }
});
