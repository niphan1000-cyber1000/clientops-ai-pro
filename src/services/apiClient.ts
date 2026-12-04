import type {
  AiAnalysisResult,
  AuditEvent,
  AuthBootstrapStatus,
  AuthSessionUser,
  AutomationExecutionLog,
  AutomationPlaybook,
  EndpointAsset,
  EstateSummary,
  HybridClusterNode,
  IncidentRecord,
  IntegrationAdapter,
  PatchItem,
  RoleDefinition,
  UserAccountSummary,
  UserRoleId,
} from '../types/clientops';

let inMemoryBearerToken: string | null = null;

export function setInMemoryToken(token: string | null): void {
  inMemoryBearerToken = token;
}

export function getInMemoryToken(): string | null {
  return inMemoryBearerToken;
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  requireToken = true
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (requireToken) {
    if (!inMemoryBearerToken) {
      throw new Error('Authentication required. Please sign in.');
    }
    headers['Authorization'] = `Bearer ${inMemoryBearerToken}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }
  return payload.data !== undefined ? (payload.data as T) : (payload as T);
}

export const clientOpsApi = {
  getAuthStatus: () =>
    requestJson<AuthBootstrapStatus>('/api/v1/auth/status', {}, false),

  bootstrapAdmin: async (body: {
    provisioningSecret: string;
    email: string;
    password: string;
    tenantId: string;
  }) => {
    const res = await requestJson<{ token: string; user: AuthSessionUser }>(
      '/api/v1/auth/bootstrap',
      { method: 'POST', body: JSON.stringify(body) },
      false
    );
    setInMemoryToken(res.token);
    return res.user;
  },

  login: async (body: { email: string; password: string }) => {
    const res = await requestJson<{ token: string; user: AuthSessionUser }>(
      '/api/v1/auth/login',
      { method: 'POST', body: JSON.stringify(body) },
      false
    );
    setInMemoryToken(res.token);
    return res.user;
  },

  logout: async () => {
    try {
      if (inMemoryBearerToken) {
        await requestJson<{ signedOut: boolean }>('/api/v1/auth/logout', { method: 'POST' });
      }
    } finally {
      setInMemoryToken(null);
    }
  },

  getEstateSummary: () => requestJson<EstateSummary>('/api/v1/estate/summary'),

  getAdapters: (os = 'All', category = 'All') =>
    requestJson<IntegrationAdapter[]>(
      `/api/v1/adapters?os=${encodeURIComponent(os)}&category=${encodeURIComponent(category)}`
    ),

  syncAdapter: (id: string) =>
    requestJson<IntegrationAdapter>(`/api/v1/adapters/${encodeURIComponent(id)}/sync`, {
      method: 'POST',
    }),

  getDevices: (params?: { q?: string; os?: string; tag?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.os) qs.set('os', params.os);
    if (params?.tag) qs.set('tag', params.tag);
    return requestJson<EndpointAsset[]>(`/api/v1/devices?${qs.toString()}`);
  },

  getPatches: () => requestJson<PatchItem[]>('/api/v1/patches'),

  approvePatch: (id: string) =>
    requestJson<PatchItem>(`/api/v1/patches/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
    }),

  getIncidents: () => requestJson<IncidentRecord[]>('/api/v1/incidents'),

  createIncident: (body: {
    title: string;
    description: string;
    severity: string;
    osFamily: string;
  }) =>
    requestJson<IncidentRecord>('/api/v1/incidents', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateIncidentStatus: (id: string, status: IncidentRecord['status']) =>
    requestJson<IncidentRecord>(`/api/v1/incidents/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  getAutomation: () =>
    requestJson<{ playbooks: AutomationPlaybook[]; logs: AutomationExecutionLog[] }>(
      '/api/v1/automation'
    ),

  executePlaybook: (id: string) =>
    requestJson<{ playbook: AutomationPlaybook; logEntry: AutomationExecutionLog }>(
      `/api/v1/automation/${encodeURIComponent(id)}/execute`,
      { method: 'POST' }
    ),

  getGovernance: () =>
    requestJson<{
      roles: RoleDefinition[];
      clusterNodes: HybridClusterNode[];
      auditLogs: AuditEvent[];
      users: UserAccountSummary[];
    }>('/api/v1/iam/governance'),

  createTenantUser: (body: {
    email: string;
    password: string;
    roleId: UserRoleId;
    displayName?: string;
  }) =>
    requestJson<UserAccountSummary>('/api/v1/iam/users', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  exportAuditBundle: () => requestJson<Record<string, unknown>>('/api/v1/reports/export'),

  analyzeWithAi: (query: string, incidentId?: string) =>
    requestJson<AiAnalysisResult>('/api/v1/ai/analyze', {
      method: 'POST',
      body: JSON.stringify({ query, incidentId }),
    }),
};
