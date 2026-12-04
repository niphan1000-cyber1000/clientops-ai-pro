# ADR-0001: R0 / R0.1 Prototype Stabilization & Path to R1–R4 Enterprise Foundation

- **Status**: Accepted (`R0.1 Security Correction` Implemented)
- **Product**: ClientOps AI Pro (`v0.1.0-r0.1`)
- **Scope**: Security hardening, trusted server-side account binding, tenant scoping, and operational data honesty prior to R1 backend/storage migration.

## Context

Prototype security audits identified P0 gaps in R0 that had to be resolved before adding PostgreSQL, FastAPI, OIDC, or Go Endpoint Agents:
1. Client-supplied `x-clientops-role` header trust (resolved in R0).
2. Login endpoint accepting `roleId` and `tenantId` from the request body (resolved in R0.1).
3. Unprotected first-run `/auth/bootstrap` allowing any initial visitor to claim `sys_admin` (resolved in R0.1).
4. Unscoped `clusterNodes` infrastructure view and optional `SESSION_SECRET` in production (resolved in R0.1).

## Decisions Implemented in R0.1

1. **Trusted Server-Side User Registry (`server/core/users.ts`)**:
   - Every account stores per-user salted `scrypt` password hashes and server-bound `roleId` + `tenantId`.
   - `POST /api/v1/auth/login` accepts ONLY `{ email, password }` and rejects (`400 Bad Request`) any request attempting to specify `roleId` or `tenantId`.
   - Tenant-scoped `sys_admin` operators can provision additional operators strictly within their own `tenantId` via `POST /api/v1/iam/users`.
2. **Restricted Bootstrap & Trusted CLI Provisioning (`server/core/auth.ts`, `server/cli/provision.ts`)**:
   - `POST /api/v1/auth/bootstrap` is permanently disabled (`403`) unless `CLIENTOPS_PROVISIONING_SECRET` (>= 12 chars) is configured and matched using constant-time comparison, and locks permanently (`409`) once an admin exists.
   - Supports headless startup provisioning (`CLIENTOPS_ADMIN_EMAIL` / `CLIENTOPS_ADMIN_PASSWORD`) and CLI provisioning (`npm run provision`).
3. **Mandatory Production `SESSION_SECRET`**:
   - `validateRuntimeSecrets()` enforces `SESSION_SECRET` (>= 32 chars) when `NODE_ENV=production`.
4. **Full Tenant Isolation & Honest Evidence**:
   - All devices, adapters, patches, incidents, playbooks, execution logs, audit trails, AI snapshots, AND `clusterNodes` are strictly scoped by `req.authContext.tenantId`.
   - All demo metrics carry `DEMO` / `SIMULATED` classification, and simulated automation runs never fabricate remediation success.

## Planned Roadmap (R1–R4)

- **R1 (Architecture Foundation)**: FastAPI control-plane service, PostgreSQL schema with `tenant_id` Row-Level Security, persistent session/revocation/rate-limit store, OpenAPI contract, and ADR-0002..0005.
- **R2 (Identity & Asset Persistence)**: Enterprise OIDC/SAML integration, persistent RBAC policy engine, organization management, and immutable audit persistence.
- **R3 (Endpoint Foundation)**: Go Endpoint Agent with mTLS enrollment, signed job dispatch, heartbeat ingestion, and normalized cross-OS telemetry.
- **R4 (Quality Gates)**: Automated unit/integration/tenant-isolation test suites, SAST, dependency scanning, and CI/CD pipelines.
