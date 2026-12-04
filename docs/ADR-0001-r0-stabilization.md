# ADR-0001: R0 Prototype Stabilization & Path to R1–R4 Enterprise Foundation

- **Status**: Accepted (R0 Implemented)
- **Product**: ClientOps AI Pro (`v0.1.0-r0`)
- **Scope**: Security hardening, tenant scoping, and operational data honesty on the React + Express prototype prior to R1 backend/storage migration.

## Context

Initial prototype review identified critical P0/P1 gaps before advancing to PostgreSQL, FastAPI, OIDC, and Go Endpoint Agent development:
1. Client-supplied `x-clientops-role` header trust allowed privilege escalation.
2. Global in-memory arrays lacked `tenant_id` scoping at the data access layer.
3. Simulated automation runs returned `Succeeded` and mutated unresolved counts without invoking real endpoint agents.
4. Audit logs used a hardcoded actor identity, and dashboard metrics lacked explicit `DEMO` / `SIMULATED` classification.

## Decisions Implemented in R0

1. **Signed Session Authentication & Default Deny (`server/core/auth.ts`)**:
   - All `/api/v1/*` business endpoints enforce HMAC-SHA256 signed `Authorization: Bearer` tokens verified on the server.
   - Any request containing `x-clientops-role` is explicitly rejected (`400 Bad Request`).
   - Workspace passcode verification uses `CLIENTOPS_ADMIN_PASSCODE` or a one-time `scrypt`-hashed first-run claim stored only on the server.
2. **Mandatory Tenant Isolation (`server/core/store.ts`, `server/services/geminiOps.ts`)**:
   - Every device, adapter, incident, patch, playbook, execution log, and audit event carries `tenantId`.
   - All repository lookups and AI telemetry snapshots are strictly scoped by `req.authContext.tenantId`.
3. **Honest Operational Evidence (`DEMO` / `SIMULATED`)**:
   - Automation execution emits `status: "SIMULATED"` with a UUID-derived `jobId` and does not fabricate remediation progress.
   - UI headers and cards explicitly distinguish seeded sample devices from simulated fleet aggregates.
4. **Input & Proxy Hardening (`server/core/middleware.ts`, `server.ts`)**:
   - Removed unconditional `trust proxy = true`.
   - Added sliding-window rate limiting and sanitized upstream Gemini API errors.

## Planned Roadmap (R1–R4)

- **R1 (Architecture Foundation)**: FastAPI control-plane service, PostgreSQL schema with `tenant_id` Row-Level Security, OpenAPI contract, and ADR-0002..0005.
- **R2 (Identity & Asset Persistence)**: Enterprise OIDC/SAML integration, persistent RBAC policy engine, organization management, and immutable audit persistence.
- **R3 (Endpoint Foundation)**: Go Endpoint Agent with mTLS enrollment, signed job dispatch, heartbeat ingestion, and normalized cross-OS telemetry.
- **R4 (Quality Gates)**: Automated unit/integration/tenant-isolation test suites, SAST, dependency scanning, and CI/CD pipelines.
