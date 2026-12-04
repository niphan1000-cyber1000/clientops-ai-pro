import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';
import { createApiApp } from '../server.ts';
import { resetAuthForTests } from '../server/core/auth.ts';

let server: http.Server;
let baseUrl = '';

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
  resetAuthForTests();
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

test('R0 Security: Default-Deny blocks unauthenticated requests (401)', async () => {
  const devicesRes = await apiFetch('/api/v1/devices');
  assert.equal(devicesRes.status, 401);

  const incidentsRes = await apiFetch('/api/v1/incidents');
  assert.equal(incidentsRes.status, 401);

  const execRes = await apiFetch('/api/v1/automation/PB-01/execute', { method: 'POST' });
  assert.equal(execRes.status, 401);
});

test('R0 Security: First-run bootstrap & signed Bearer session enforcement', async () => {
  const statusBefore = await apiFetch('/api/v1/auth/status');
  assert.equal(statusBefore.status, 200);
  assert.equal(statusBefore.json.data.requiresFirstRunSetup, true);

  const boot = await apiFetch('/api/v1/auth/bootstrap', {
    method: 'POST',
    body: {
      passcode: 'SecureR0Pass!',
      email: 'admin@acme.example',
      roleId: 'sys_admin',
      tenantId: 'tenant-acme-global',
    },
  });
  assert.equal(boot.status, 201);
  assert.ok(boot.json.data.token);

  // Second bootstrap must fail (409)
  const secondBoot = await apiFetch('/api/v1/auth/bootstrap', {
    method: 'POST',
    body: {
      passcode: 'AttackerPass!',
      email: 'attacker@acme.example',
      roleId: 'sys_admin',
      tenantId: 'tenant-acme-global',
    },
  });
  assert.equal(secondBoot.status, 409);

  // Tampered token must be rejected (401)
  const tamperedToken = `${boot.json.data.token}tamper`;
  const tamperedRes = await apiFetch('/api/v1/devices', { token: tamperedToken });
  assert.equal(tamperedRes.status, 401);
});

test('R0 Security: Rejects spoofed x-clientops-role header & blocks privilege escalation', async () => {
  // Sign in as read-only Auditor
  const loginRes = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: {
      passcode: 'SecureR0Pass!',
      email: 'auditor@acme.example',
      roleId: 'auditor',
      tenantId: 'tenant-acme-global',
    },
  });
  assert.equal(loginRes.status, 200);
  const auditorToken = loginRes.json.data.token as string;

  // Attempt to spoof sys_admin via header
  const spoofAttempt = await apiFetch('/api/v1/automation/PB-02/execute', {
    method: 'POST',
    token: auditorToken,
    headers: { 'x-clientops-role': 'sys_admin' },
  });
  assert.equal(spoofAttempt.status, 400);

  // Attempt privileged mutation as auditor without spoofed header -> 403 Forbidden
  const forbiddenExec = await apiFetch('/api/v1/automation/PB-02/execute', {
    method: 'POST',
    token: auditorToken,
  });
  assert.equal(forbiddenExec.status, 403);

  const forbiddenPatch = await apiFetch('/api/v1/patches/PAT-2026-02/approve', {
    method: 'POST',
    token: auditorToken,
  });
  assert.equal(forbiddenPatch.status, 403);
});

test('R0 Security: Strict Tenant Isolation prevents cross-tenant data access', async () => {
  const siamLogin = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: {
      passcode: 'SecureR0Pass!',
      email: 'sec@siamfin.example',
      roleId: 'sys_admin',
      tenantId: 'tenant-siam-fin',
    },
  });
  assert.equal(siamLogin.status, 200);
  const siamToken = siamLogin.json.data.token as string;

  const siamDevices = await apiFetch('/api/v1/devices', { token: siamToken });
  assert.equal(siamDevices.status, 200);
  assert.ok(siamDevices.json.data.length > 0);
  for (const dev of siamDevices.json.data) {
    assert.equal(dev.tenantId, 'tenant-siam-fin');
  }

  // Attempting to mutate Acme's incident INC-4821 from Siam Financial session must return 404
  const crossTenantIncident = await apiFetch('/api/v1/incidents/INC-4821/status', {
    method: 'PATCH',
    token: siamToken,
    body: { status: 'Resolved' },
  });
  assert.equal(crossTenantIncident.status, 404);

  // Attempting to sync Acme's adapter from Siam session must return 404
  const crossTenantAdapter = await apiFetch('/api/v1/adapters/zscaler/sync', {
    method: 'POST',
    token: siamToken,
  });
  assert.equal(crossTenantAdapter.status, 404);
});

test('R0 Integrity: Automation execute records SIMULATED status and real authenticated actor', async () => {
  const adminLogin = await apiFetch('/api/v1/auth/login', {
    method: 'POST',
    body: {
      passcode: 'SecureR0Pass!',
      email: 'lead.sre@acme.example',
      roleId: 'sys_admin',
      tenantId: 'tenant-acme-global',
    },
  });
  assert.equal(adminLogin.status, 200);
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
  assert.match(simRes.json.data.logEntry.initiatedBy, /lead\.sre@acme\.example/);
  // Unresolved device count must NOT be faked downward
  assert.equal(simRes.json.data.playbook.unresolvedDevices, initialUnresolved);

  // Audit log must record real authenticated actor (lead.sre@acme.example), never hardcoded email
  const govRes = await apiFetch('/api/v1/iam/governance', { token: adminToken });
  const latestAudit = govRes.json.data.auditLogs[0];
  assert.equal(latestAudit.actor, 'lead.sre@acme.example');
  assert.equal(latestAudit.tenantId, 'tenant-acme-global');
});
