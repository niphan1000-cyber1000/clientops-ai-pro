import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import { createApiApp } from '../server.ts';
import { resetAuthRevocationsForTests, validateRuntimeSecrets } from '../server/core/auth.ts';
import { userRegistry } from '../server/core/users.ts';

let server: http.Server;
let baseUrl = '';
const TEST_PROVISIONING_SECRET = 'prov-secret-r01-trusted-9988';

async function apiFetch(
  path: string,
  options: { method?: string; token?: string; headers?: Record<string, string>; body?: unknown } = {}
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

before(async () => {
  process.env.CLIENTOPS_PROVISIONING_SECRET = TEST_PROVISIONING_SECRET;
  userRegistry.resetForTests();
  resetAuthRevocationsForTests();

  const app = createApiApp();
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind ephemeral test server port');
  }
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

test('R0.1 Security: Default-Deny blocks unauthenticated requests (401)', async () => {
  const devicesRes = await apiFetch('/api/v1/devices');
  assert.equal(devicesRes.status, 401);

  const iamRes = await apiFetch('/api/v1/iam/governance');
  assert.equal(iamRes.status, 401);

  const execRes = await apiFetch('/api/v1/automation/PB-01/execute', { method: 'POST' });
  assert.equal(execRes.status, 401);
});

test('R0.1 Security: Bootstrap rejects missing/wrong provisioning secret and locks after provisioning', async () => {
  const wrongSecret = await apiFetch('/api/v1/auth/bootstrap', {
    method: 'POST',
    body: {
      provisioningSecret: 'wrong-secret',
      email: 'attacker@acme.example',
      password: 'Password123!',
      tenantId: 'tenant-acme-global',
    },
  });
  assert.equal(wrongSecret.status, 403);

  const validBoot = await apiFetch('/api/v1/auth/bootstrap', {
    method: 'POST',
    body: {
      provisioningSecret: TEST_PROVISIONING_SECRET,
      email: 'admin@acme.example',
      password: 'AdminPassword123!',
      tenantId: 'tenant-acme-global',
    },
  });
  assert.equal(validBoot.status, 201);
  assert.equal(validBoot.json.data.user.roleId, 'sys_admin');
  assert.equal(validBoot.json.data.user.tenantId, 'tenant-acme-global');

  // Second bootstrap attempt even with valid secret must be locked (409)
  const secondBoot = await apiFetch('/api/v1/auth/bootstrap', {
    method: 'POST',
    body: {
      provisioningSecret: TEST_PROVISIONING_SECRET,
      email: 'second@acme.example',
      password: 'Password123!',
      tenantId: 'tenant-acme-global',
    },
  });
  assert.equal(secondBoot.status, 409);
});

test('R0.1 Security: Rejects role/tenant self-assignment during login & enforces server-bound claims', async () => {
  // Sign in as admin to provision a read-only auditor account
  const adminLogin = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: {
      email: 'admin@acme.example',
      password: 'AdminPassword123!',
    },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.data.token as string;

  const provAuditor = await apiFetch('/api/v1/iam/users', {
    method: 'POST',
    token: adminToken,
    body: {
      email: 'auditor@acme.example',
      password: 'AuditorPassword123!',
      roleId: 'auditor',
    },
  });
  assert.equal(provAuditor.status, 201);
  assert.equal(provAuditor.json.data.roleId, 'auditor');
  assert.equal(provAuditor.json.data.tenantId, 'tenant-acme-global');

  // P0-01 Test: Attempting to self-assign sys_admin or another tenant during login must be rejected (400)
  const selfAssignRole = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: {
      email: 'auditor@acme.example',
      password: 'AuditorPassword123!',
      roleId: 'sys_admin',
    },
  });
  assert.equal(selfAssignRole.status, 400);

  const selfAssignTenant = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: {
      email: 'auditor@acme.example',
      password: 'AuditorPassword123!',
      tenantId: 'tenant-siam-fin',
    },
  });
  assert.equal(selfAssignTenant.status, 400);

  // Valid login binds strictly to server-assigned roleId='auditor'
  const auditorLogin = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: {
      email: 'auditor@acme.example',
      password: 'AuditorPassword123!',
    },
  });
  assert.equal(auditorLogin.status, 200);
  assert.equal(auditorLogin.json.data.user.roleId, 'auditor');
  assert.equal(auditorLogin.json.data.user.tenantId, 'tenant-acme-global');

  const auditorToken = auditorLogin.json.data.token as string;

  // Auditor cannot escalate via header or mutate privileged resources
  const spoofHeader = await apiFetch('/api/v1/automation/PB-02/execute', {
    method: 'POST',
    token: auditorToken,
    headers: { 'x-clientops-role': 'sys_admin' },
  });
  assert.equal(spoofHeader.status, 400);

  const forbiddenUserCreate = await apiFetch('/api/v1/iam/users', {
    method: 'POST',
    token: auditorToken,
    body: {
      email: 'rogue@acme.example',
      password: 'Password123!',
      roleId: 'sys_admin',
    },
  });
  assert.equal(forbiddenUserCreate.status, 403);

  const forbiddenExec = await apiFetch('/api/v1/automation/PB-02/execute', {
    method: 'POST',
    token: auditorToken,
  });
  assert.equal(forbiddenExec.status, 403);
});

test('R0.1 Security: Tenant Isolation across devices, incidents, clusterNodes, and cross-tenant provisioning', async () => {
  // Acme admin cannot provision a user inside Siam Financial tenant
  const acmeLogin = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: { email: 'admin@acme.example', password: 'AdminPassword123!' },
  });
  const acmeToken = acmeLogin.json.data.token as string;

  const crossTenantCreate = await apiFetch('/api/v1/iam/users', {
    method: 'POST',
    token: acmeToken,
    body: {
      email: 'pivot@siamfin.example',
      password: 'Password123!',
      roleId: 'sys_admin',
      tenantId: 'tenant-siam-fin',
    },
  });
  assert.equal(crossTenantCreate.status, 403);

  // Trusted server-side provisioning for Siam Financial admin
  userRegistry.createUser({
    email: 'admin@siamfin.example',
    password: 'SiamPassword123!',
    roleId: 'sys_admin',
    tenantId: 'tenant-siam-fin',
  });

  const siamLogin = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: { email: 'admin@siamfin.example', password: 'SiamPassword123!' },
  });
  assert.equal(siamLogin.status, 200);
  const siamToken = siamLogin.json.data.token as string;

  // Devices & Cluster Nodes must strictly belong to tenant-siam-fin
  const siamDevices = await apiFetch('/api/v1/devices', { token: siamToken });
  assert.equal(siamDevices.status, 200);
  assert.ok(siamDevices.json.data.length > 0);
  for (const dev of siamDevices.json.data) {
    assert.equal(dev.tenantId, 'tenant-siam-fin');
  }

  const siamGov = await apiFetch('/api/v1/iam/governance', { token: siamToken });
  assert.equal(siamGov.status, 200);
  assert.ok(siamGov.json.data.clusterNodes.length > 0);
  for (const node of siamGov.json.data.clusterNodes) {
    assert.equal(node.tenantId, 'tenant-siam-fin');
  }

  // Cross-tenant mutations must be blocked (404)
  const crossIncident = await apiFetch('/api/v1/incidents/INC-4821/status', {
    method: 'PATCH',
    token: siamToken,
    body: { status: 'Resolved' },
  });
  assert.equal(crossIncident.status, 404);
});

test('R0.1 Security: Production requires explicit SESSION_SECRET (>= 32 chars)', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevSecret = process.env.SESSION_SECRET;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.SESSION_SECRET;
    assert.throws(() => validateRuntimeSecrets(), /SESSION_SECRET/);

    process.env.SESSION_SECRET = 'too-short';
    assert.throws(() => validateRuntimeSecrets(), /SESSION_SECRET/);

    process.env.SESSION_SECRET = 'a-very-long-production-session-secret-32-plus-chars';
    assert.doesNotThrow(() => validateRuntimeSecrets());
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevSecret === undefined) {
      delete process.env.SESSION_SECRET;
    } else {
      process.env.SESSION_SECRET = prevSecret;
    }
  }
});

test('R0.1 Integrity: Automation execute records SIMULATED status and real authenticated actor', async () => {
  const adminLogin = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: { email: 'admin@acme.example', password: 'AdminPassword123!' },
  });
  const adminToken = adminLogin.json.data.token as string;

  const beforeAuto = await apiFetch('/api/v1/automation', { token: adminToken });
  const pbBefore = beforeAuto.json.data.playbooks.find((p: any) => p.id === 'PB-01');
  const initialUnresolved = pbBefore.unresolvedDevices;

  const simRes = await apiFetch('/api/v1/automation/PB-01/execute', {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(simRes.status, 200);
  assert.equal(simRes.json.data.logEntry.status, 'SIMULATED');
  assert.ok(simRes.json.data.logEntry.jobId.startsWith('SIM-JOB-'));
  assert.match(simRes.json.data.logEntry.initiatedBy, /admin@acme\.example/);
  assert.equal(simRes.json.data.playbook.unresolvedDevices, initialUnresolved);

  const govRes = await apiFetch('/api/v1/iam/governance', { token: adminToken });
  const latestAudit = govRes.json.data.auditLogs[0];
  assert.equal(latestAudit.actor, 'admin@acme.example');
  assert.equal(latestAudit.tenantId, 'tenant-acme-global');
});
