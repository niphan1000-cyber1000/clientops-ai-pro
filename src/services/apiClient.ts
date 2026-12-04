import type {
  AiAnalysisResult,
  AuditEvent,
  AutomationExecutionLog,
  AutomationPlaybook,
  EndpointAsset,
  EstateSummary,
  HybridClusterNode,
  IncidentRecord,
  IntegrationAdapter,
  PatchItem,
  RoleDefinition,
  UserRoleId,
} from '../types/clientops';

async function requestJson<T>(
  url: string,
  roleId: UserRoleId,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-clientops-role': roleId,
      ...(options.headers || {}),
    },
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `Request failed (${res.status})`);
  }
  return payload.data !== undefined ? (payload.data as T) : (payload as T);
}

export const clientOpsApi = {
  getEstateSummary: (roleId: UserRoleId) =>
    requestJson<EstateSummary>('/api/v1/estate/summary', roleId),

  getAdapters: (roleId: UserRoleId, os = 'All', category = 'All') =>
    requestJson<IntegrationAdapter[]>(
      `/api/v1/adapters?os=${encodeURIComponent(os)}&category=${encodeURIComponent(category)}`,
      roleId
    ),

  syncAdapter: (roleId: UserRoleId, id: string) =>
    requestJson<IntegrationAdapter>(`/api/v1/adapters/${encodeURIComponent(id)}/sync`, roleId, {
      method: 'POST',
    }),

  getDevices: (roleId: UserRoleId, params?: { q?: string; os?: string; tag?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.os) qs.set('os', params.os);
    if (params?.tag) qs.set('tag', params.tag);
    return requestJson<EndpointAsset[]>(`/api/v1/devices?${qs.toString()}`, roleId);
  },

  getPatches: (roleId: UserRoleId) =>
    requestJson<PatchItem[]>('/api/v1/patches', roleId),

  approvePatch: (roleId: UserRoleId, id: string) =>
    requestJson<PatchItem>(`/api/v1/patches/${encodeURIComponent(id)}/approve`, roleId, {
      method: 'POST',
    }),

  getIncidents: (roleId: UserRoleId) =>
    requestJson<IncidentRecord[]>('/api/v1/incidents', roleId),

  createIncident: (
    roleId: UserRoleId,
    body: { title: string; description: string; severity: string; osFamily: string }
  ) =>
    requestJson<IncidentRecord>('/api/v1/incidents', roleId, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateIncidentStatus: (roleId: UserRoleId, id: string, status: IncidentRecord['status']) =>
    requestJson<IncidentRecord>(`/api/v1/incidents/${encodeURIComponent(id)}/status`, roleId, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  getAutomation: (roleId: UserRoleId) =>
    requestJson<{ playbooks: AutomationPlaybook[]; logs: AutomationExecutionLog[] }>(
      '/api/v1/automation',
      roleId
    ),

  executePlaybook: (roleId: UserRoleId, id: string) =>
    requestJson<{ playbook: AutomationPlaybook; logEntry: AutomationExecutionLog }>(
      `/api/v1/automation/${encodeURIComponent(id)}/execute`,
      roleId,
      { method: 'POST' }
    ),

  getGovernance: (roleId: UserRoleId) =>
    requestJson<{
      roles: RoleDefinition[];
      clusterNodes: HybridClusterNode[];
      auditLogs: AuditEvent[];
    }>('/api/v1/iam/governance', roleId),

  exportAuditBundle: (roleId: UserRoleId) =>
    requestJson<Record<string, unknown>>('/api/v1/reports/export', roleId),

  analyzeWithAi: (roleId: UserRoleId, query: string, incidentId?: string) =>
    requestJson<AiAnalysisResult>('/api/v1/ai/analyze', roleId, {
      method: 'POST',
      body: JSON.stringify({ query, incidentId }),
    }),
};
