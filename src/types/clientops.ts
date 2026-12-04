export type OsFamily = 'Windows' | 'Linux' | 'macOS' | 'iOS' | 'Android' | 'Cloud VM';

export type AdapterCategory = 'security' | 'uem' | 'identity' | 'discovery' | 'itsm' | 'network';

export type DataClassification = 'DEMO' | 'SIMULATED' | 'LIVE' | 'VERIFIED';

export type UserRoleId =
  | 'sys_admin'
  | 'client_engineer'
  | 'security_engineer'
  | 'it_support'
  | 'it_manager'
  | 'auditor';

export interface TenantDefinition {
  id: string;
  name: string;
  region: string;
  tier: string;
}

export interface AuthSessionUser {
  userId: string;
  email: string;
  displayName: string;
  roleId: UserRoleId;
  roleName: string;
  tenantId: string;
  tenantName: string;
  authMode: 'Account Session (R0.1)';
  expiresAt: string;
}

export interface AuthBootstrapStatus {
  hasProvisionedUsers: boolean;
  requiresProvisioning: boolean;
  bootstrapEnabled: boolean;
  tenants: TenantDefinition[];
}

export interface UserAccountSummary {
  userId: string;
  email: string;
  displayName: string;
  roleId: UserRoleId;
  tenantId: string;
  active: boolean;
  createdAt: string;
}

export interface RoleDefinition {
  id: UserRoleId;
  name: string;
  scope: string;
  permissions: string[];
  canApproveAutomation: boolean;
  canManagePolicies: boolean;
  canResolveIncidents: boolean;
  canExportAudit: boolean;
}

export interface IntegrationAdapter {
  id: string;
  tenantId: string;
  dataMode: DataClassification;
  name: string;
  vendor: string;
  category: AdapterCategory;
  adapterVersion: string;
  apiContract: string;
  osSupport: OsFamily[];
  capabilities: string[];
  featuredHealth: boolean;
  healthPercent: number | null;
  healthyCount: number;
  totalCount: number;
  trendDelta: number | null;
  status: 'healthy' | 'degraded' | 'warning' | 'synced';
  lastSyncAt: string;
  latencyMs: number;
  ringBreakdown: [number, number, number];
  cloudRegion: string;
  description: string;
}

export interface TagCoverageNode {
  id: string;
  label: string;
  count: number;
  healthPct: number;
  accentColor: string;
  bgTint: string;
  osMix: string;
}

export interface HealthTimePoint {
  dateLabel: string;
  windows: number;
  macos: number;
  linux: number;
  mobile: number;
  cloud: number;
}

export interface EstateSummary {
  tenantId: string;
  tenantName: string;
  dataMode: DataClassification;
  seededSampleDevices: number;
  totalDevices: number;
  growthDelta: number;
  reportingRatePct: number;
  inventoryCoveragePct: number;
  patchCompliancePct: number;
  securityPolicyCompliancePct: number;
  mttdMinutes: number;
  mttrMinutes: number;
  incidentRecurrencePct: number;
  automationSuccessPct: number;
  actionsContinuous: {
    totalJobs: number;
    unresolvedDevices: number;
    successRate: number;
  };
  actionsOneTime: {
    totalJobs: number;
    dueSoon: number;
    progress: number;
  };
  osBreakdown: Array<{
    os: OsFamily;
    count: number;
    healthyPct: number;
  }>;
  tagCoverage: TagCoverageNode[];
  healthSeriesByRange: Record<'7D' | '1M' | '3M' | '1Y', HealthTimePoint[]>;
}

export interface EndpointAsset {
  id: string;
  tenantId: string;
  dataMode: DataClassification;
  hostname: string;
  serialNumber: string;
  osFamily: OsFamily;
  osVersion: string;
  architecture: string;
  assignedUser: string;
  department: string;
  locationTag: string;
  ownership: 'Corporate' | 'BYOD' | 'Cloud-Managed';
  status: 'Online' | 'Offline' | 'Degraded';
  lastCheckIn: string;
  cpuPct: number;
  ramPct: number;
  diskPct: number;
  edrStatus: 'Protected' | 'Warning' | 'Missing';
  firewallEnabled: boolean;
  diskEncrypted: boolean;
  missingPatches: number;
  complianceState: 'Compliant' | 'Non-Compliant' | 'Grace Period';
  warrantyExpires: string;
  lifecycleStage: 'Active' | 'Refresh Due' | 'Provisioning';
  managedByAdapters: string[];
  predictiveRiskScore: number;
  predictiveSignal: string | null;
}

export interface PatchItem {
  id: string;
  tenantId: string;
  dataMode: DataClassification;
  cveOrKb: string;
  title: string;
  osFamily: OsFamily;
  severity: 'Critical' | 'High' | 'Medium';
  affectedDevices: number;
  patchedDevices: number;
  compliancePct: number;
  releaseDate: string;
  maintenanceWindow: string;
  approvalStatus: 'Scheduled' | 'Pending Approval' | 'In Rollout' | 'Completed';
}

export interface IncidentTimelineEntry {
  timestamp: string;
  actor: string;
  action: string;
}

export interface IncidentRecord {
  id: string;
  tenantId: string;
  dataMode: DataClassification;
  title: string;
  description: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  status: 'Open' | 'Investigating' | 'Pending Verification' | 'Resolved';
  sourceAdapter: string;
  osFamily: OsFamily;
  affectedHostnames: string[];
  affectedCount: number;
  assignee: string;
  slaRemainingMinutes: number;
  detectedMode: 'Proactive Telemetry' | 'Compliance Drift' | 'User Reported';
  repeatedCount30d: number;
  createdAt: string;
  evidenceSignals: string[];
  timeline: IncidentTimelineEntry[];
}

export interface AutomationPlaybook {
  id: string;
  tenantId: string;
  dataMode: DataClassification;
  name: string;
  category: 'Health Check' | 'Remediation' | 'Compliance Enforcement' | 'Patch Prep';
  triggerType: 'Continuous' | 'One-Time' | 'Event-Driven';
  targetOs: OsFamily[];
  requiresHumanApproval: boolean;
  approvalState: 'Approved' | 'Awaiting Approval' | 'Auto-Safe';
  rollbackStrategy: string;
  lastRunAt: string;
  successRate: number;
  totalExecutions: number;
  unresolvedDevices: number;
  description: string;
}

export interface AutomationExecutionLog {
  id: string;
  jobId: string;
  tenantId: string;
  dataMode: DataClassification;
  playbookId: string;
  playbookName: string;
  initiatedBy: string;
  approvedBy: string | null;
  targetScope: string;
  status: 'SIMULATED' | 'Awaiting Approval' | 'Rolled Back';
  executionNote: string;
  timestamp: string;
  affectedCount: number;
}

export interface HybridClusterNode {
  id: string;
  tenantId: string;
  serviceName: string;
  region: string;
  cloudProvider: 'AWS' | 'Azure' | 'GCP' | 'On-Prem Edge';
  replicas: string;
  availabilityPct: number;
  cpuLoadPct: number;
  queueLag: number;
  state: 'Active' | 'Standby';
  dataMode: DataClassification;
}

export interface AuditEvent {
  id: string;
  tenantId: string;
  timestamp: string;
  actor: string;
  actorUserId: string;
  role: string;
  action: string;
  targetResource: string;
  outcome: 'Allowed' | 'Denied' | 'Verified';
  sourceIp: string;
}

export interface AiAnalysisResult {
  dataMode: DataClassification;
  tenantId: string;
  summary: string;
  rootCauseHypotheses: Array<{
    hypothesis: string;
    confidence: 'High' | 'Medium' | 'Low';
    supportingEvidence: string;
  }>;
  repeatedPatternNote: string;
  recommendedActions: Array<{
    action: string;
    requiresHumanApproval: boolean;
    targetPlaybookId?: string;
  }>;
  citations: string[];
}
