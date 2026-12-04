# ClientOps AI Pro

**Enterprise Client System Operations & Endpoint Management — Prototype**

ClientOps AI Pro is a web-based operations console concept for Client System Management Engineers (CSMEs), IT Operations teams, and Security Engineers. It brings endpoint visibility, incident management, patch compliance, automation governance, and AI-assisted operational analysis into a single interface.

> **Project status: R0.1 — Security-corrected prototype**
>
> This repository is not production-ready. It currently uses in-memory data stores and simulated endpoint telemetry. It does not yet provide persistent enterprise storage, enterprise SSO, or a real endpoint agent.

---

## Overview

ClientOps AI Pro is designed to provide a unified operational view across a multi-platform endpoint environment.

The current prototype includes:

- Endpoint estate overview and operational health dashboard
- Endpoint inventory and filtering
- Integration adapter registry
- Patch and compliance visibility
- Incident creation and status management
- Automation playbook governance
- Role-based access control (RBAC)
- Tenant-scoped operational views
- Audit event tracking
- AI-assisted operational analysis using Google Gemini

The interface is built with React and TypeScript, with an Express-based API server.

## Current Capabilities

| Module | Description | Current implementation |
|---|---|---|
| Control Plane | Endpoint estate overview and operational metrics | Demo telemetry |
| Endpoints | Endpoint inventory, OS and asset visibility | Seeded sample data |
| Integrations | Adapter registry and synchronization view | Simulated adapter operations |
| Compliance & Patches | Patch status and approval workflow | Demo data and simulated approval |
| Incidents | Incident creation, investigation and status updates | In-memory records |
| Automation | Playbook governance and execution history | Simulation only |
| Governance | RBAC, tenant-scoped views and audit records | Prototype implementation |
| AI Assistant | Operational analysis and recommendations | Google Gemini API |

### Important operational distinction

The current prototype does not remotely manage real endpoints.

- Adapter synchronization updates simulated adapter state.
- Automation execution creates a `SIMULATED` execution record.
- Patch approval updates prototype workflow state.
- Endpoint metrics and inventory are seeded demonstration data.
- AI analysis is advisory and does not execute remediation actions.

Do not interpret demo metrics as live enterprise infrastructure telemetry.

---

## Architecture

### Current R0.1 architecture

```text
                 ClientOps AI Pro
                        |
              React 19 + TypeScript
                        |
                  API Client
                        |
                Express API Server
                        |
             /api/v1 REST Endpoints
                        |
       +----------------+----------------+
       |                |                |
   Auth / RBAC      Operations       AI Service
       |             Services            |
   User Registry   In-memory Store   Google Gemini
       |
   Signed Bearer
     Sessions
```

### Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 |
| Language | TypeScript |
| Build Tool | Vite |
| Backend | Node.js + Express |
| Authentication | Signed HMAC-SHA256 Bearer Sessions |
| Password Hashing | Node.js `scrypt` |
| AI Integration | Google GenAI SDK |
| UI | Tailwind CSS, Motion, Lucide React |
| Testing | Node.js Test Runner + `tsx` |

### Repository Structure

```text
clientops-ai-pro/
├── docs/
│   └── ADR-0001-r0-stabilization.md
├── public/
│   └── assets/
├── server/
│   ├── adapters/
│   │   └── registry.ts
│   ├── cli/
│   │   └── provision.ts
│   ├── core/
│   │   ├── auth.ts
│   │   ├── middleware.ts
│   │   ├── store.ts
│   │   └── users.ts
│   ├── routes/
│   │   └── apiV1.ts
│   └── services/
│       └── geminiOps.ts
├── src/
│   ├── components/
│   ├── services/
│   ├── types/
│   ├── App.tsx
│   └── main.tsx
├── tests/
│   └── security.test.ts
├── .env.example
├── package.json
├── tsconfig.json
├── vite.config.ts
└── server.ts
```

---

## Getting Started

### Prerequisites

- Node.js 22 or a compatible version for the project toolchain
- npm
- Google Gemini API key (optional; required for AI analysis)

### 1. Clone the repository

```bash
git clone https://github.com/niphan1000-cyber1000/clientops-ai-pro.git
cd clientops-ai-pro
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a local environment file:

**Windows PowerShell**

```powershell
Copy-Item .env.example .env
```

Configure the values in `.env`:

```dotenv
GEMINI_API_KEY=your_gemini_api_key
APP_URL=http://localhost:3000

SESSION_SECRET=

CLIENTOPS_PROVISIONING_SECRET=

CLIENTOPS_ADMIN_EMAIL=
CLIENTOPS_ADMIN_PASSWORD=

TRUSTED_PROXY_HOPS=0
```

Environment variable reference:

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | Server-side Gemini API authentication |
| `APP_URL` | Application URL configuration |
| `SESSION_SECRET` | HMAC session signing secret; mandatory in production |
| `CLIENTOPS_PROVISIONING_SECRET` | Secret required for initial web bootstrap |
| `CLIENTOPS_ADMIN_EMAIL` | Optional startup administrator account |
| `CLIENTOPS_ADMIN_PASSWORD` | Optional startup administrator password |
| `TRUSTED_PROXY_HOPS` | Number of trusted reverse-proxy hops |

**Security requirements**

- Never commit `.env` or expose API keys in frontend code.
- Use a strong, randomly generated `SESSION_SECRET` of at least 32 characters in production.
- Keep the provisioning secret private and do not expose it to browsers or client-side applications.
- Configure trusted proxy hops only when the application is behind a known and controlled reverse-proxy chain.

### 4. Start the development server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

The development server runs Express with Vite middleware.

---

## Available Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Build the frontend using Vite |
| `npm run preview` | Preview the Vite build |
| `npm run lint` | Run TypeScript type checking |
| `npm test` | Run security tests |
| `npm run provision` | Run the prototype CLI provisioning utility |
| `npm run start` | Start the server |

The provisioning CLI currently uses an in-memory user registry. Accounts created through it are not persisted after the process exits. Do not rely on it for durable account provisioning.

---

## API Overview

All application API routes use the `/api/v1` prefix.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/auth/status` | Check provisioning status |
| POST | `/auth/bootstrap` | Secret-protected initial administrator provisioning |
| POST | `/auth/login` | Authenticate an account |
| GET | `/auth/me` | Retrieve the authenticated user |
| POST | `/auth/logout` | Revoke the current session |
| GET | `/estate/summary` | Retrieve tenant estate summary |
| GET | `/adapters` | List tenant integration adapters |
| POST | `/adapters/:id/sync` | Simulate adapter synchronization |
| GET | `/devices` | List tenant endpoints |
| GET | `/patches` | Retrieve patch compliance data |
| POST | `/patches/:id/approve` | Update simulated patch approval |
| GET | `/incidents` | List tenant incidents |
| POST | `/incidents` | Create an incident |
| PATCH | `/incidents/:id/status` | Update incident status |
| GET | `/automation` | Retrieve playbooks and execution logs |
| POST | `/automation/:id/execute` | Create a simulated execution record |
| GET | `/iam/governance` | Retrieve governance and audit information |
| POST | `/iam/users` | Provision a tenant-scoped user |
| GET | `/reports/export` | Export demo compliance and audit data |
| POST | `/ai/analyze` | Request AI-assisted operational analysis |

Protected endpoints require a Bearer session token.

Example:

```http
Authorization: Bearer <session_token>
```

Health endpoint:

```http
GET /api/health
```

---

## Security & Governance

R0.1 includes prototype-level security hardening.

### Implemented controls

- Default-deny authentication for protected API routes
- Signed HMAC-SHA256 session tokens
- Password hashing using `scrypt` with per-user salts
- Server-side role and tenant binding
- Rejection of client-supplied `roleId` and `tenantId` during login
- Rejection of the untrusted `x-clientops-role` header
- Secret-protected initial administrator bootstrap
- Bootstrap lock after initial provisioning within the running process
- Production validation for `SESSION_SECRET`
- Tenant-scoped operational data access
- Tenant-scoped user provisioning
- Rate limiting for authentication and API routes
- Configurable trusted reverse-proxy handling
- Sanitized AI provider errors
- Audit event recording
- Explicit `DEMO` and `SIMULATED` data classification

### Security limitations

The current security implementation is not a substitute for a production identity and persistence architecture.

In particular:

- User accounts are held in memory.
- Session revocation records are held in memory.
- Rate-limit counters are held in memory.
- Operational records are held in memory.
- Bootstrap state is not durable across server restarts.
- The application does not yet integrate enterprise OIDC or SAML.
- The prototype does not yet have a persistent authorization policy engine.

The unauthenticated `/auth/status` endpoint also returns tenant information for the prototype provisioning flow. Review and restrict this information before exposing the service in a production environment.

---

## Current Limitations

The following capabilities are not implemented in R0.1:

| Capability | Status |
|---|---|
| PostgreSQL persistence | Planned |
| Database migrations | Not implemented |
| PostgreSQL Row-Level Security | Planned |
| Enterprise OIDC / SAML | Planned |
| Persistent RBAC policy engine | Planned |
| Durable audit storage | Not implemented |
| Persistent session and revocation storage | Not implemented |
| Go Endpoint Agent | Not implemented |
| mTLS endpoint enrollment | Not implemented |
| Real endpoint telemetry collection | Not implemented |
| Remote endpoint job execution | Not implemented |
| Production CI/CD security gates | Not implemented |

---

## Roadmap

The roadmap follows the stabilization decision recorded in `docs/ADR-0001-r0-stabilization.md`.

### R0 — Prototype Stabilization

- Establish the initial React and Express application structure.
- Add API routes and operational prototype modules.
- Introduce initial authentication and tenant-scoped operations.
- Clearly classify demonstration and simulated data.

### R0.1 — Security Correction

- Bind user roles and tenants to server-side account records.
- Reject client-controlled role and tenant assignment during login.
- Restrict initial administrator bootstrap.
- Require a production session signing secret.
- Improve tenant-scoped views and operational evidence.
- Add security regression tests.

### R1 — Architecture Foundation

- Introduce a FastAPI control-plane service.
- Design PostgreSQL schemas and tenant isolation.
- Add database migrations.
- Establish persistent session, revocation, and rate-limit storage.
- Define and validate OpenAPI contracts.
- Develop ADR-0002 through ADR-0005.

### R2 — Identity & Asset Persistence

- Integrate enterprise OIDC/SAML.
- Establish persistent RBAC and organization management.
- Persist audit records.
- Implement durable identity and asset data models.

### R3 — Endpoint Foundation

- Develop a Go-based Endpoint Agent.
- Implement mTLS enrollment.
- Establish signed job dispatch.
- Implement heartbeat ingestion.
- Normalize endpoint telemetry across supported operating systems.

### R4 — Quality Gates

- Add unit and integration test suites.
- Validate tenant isolation.
- Introduce SAST and dependency scanning.
- Establish CI/CD pipelines and release validation gates.

Roadmap items describe planned work and should not be interpreted as existing functionality.

---

## Architecture Decision Records

| ADR | Document | Purpose |
|---|---|---|
| ADR-0001 | [R0 / R0.1 Prototype Stabilization](docs/ADR-0001-r0-stabilization.md) | Security correction and migration path toward the enterprise foundation |
| ADR-0002 | Planned | Architecture foundation |
| ADR-0003 | Planned | Identity and access architecture |
| ADR-0004 | Planned | Endpoint agent architecture |
| ADR-0005 | Planned | Automation governance |

---

## Development Principles

ClientOps AI Pro follows these principles:

1. **Security First** — Authentication, authorization, and tenant isolation are foundational requirements.
2. **Tenant Isolation** — Operational data must be scoped to the authenticated tenant.
3. **Operational Honesty** — Simulated operations must never be represented as real endpoint actions.
4. **Human Governance** — Privileged automation must respect authorization and approval requirements.
5. **Auditable Operations** — Important administrative and operational actions should produce traceable records.
6. **Incremental Architecture** — Stabilize the prototype before introducing the next enterprise architecture layer.

---

## License

No open-source license has been declared in this repository. All rights are reserved by the repository owner unless a license is added.

---

**ClientOps AI Pro — From Endpoint Visibility to Governed Enterprise Operations.**
