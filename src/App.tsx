import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutGrid,
  Laptop,
  ShieldCheck,
  AlertTriangle,
  Zap,
  Network,
  MessageSquareText,
  RefreshCw,
  LogOut,
} from 'lucide-react';
import { clientOpsApi, setInMemoryToken } from './services/apiClient';
import type {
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
  OsFamily,
  PatchItem,
  RoleDefinition,
  UserAccountSummary,
  UserRoleId,
} from './types/clientops';
import { AuthGateView } from './components/AuthGateView';
import { ControlPlaneView } from './components/ControlPlaneView';
import { EndpointsView } from './components/EndpointsView';
import { CompliancePatchesView } from './components/CompliancePatchesView';
import { IncidentsView } from './components/IncidentsView';
import { AutomationView } from './components/AutomationView';
import { GovernanceView } from './components/GovernanceView';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';

type NavTab =
  | 'control-plane'
  | 'endpoints'
  | 'compliance'
  | 'incidents'
  | 'automation'
  | 'governance';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'control-plane', label: 'Control Plane', icon: LayoutGrid },
  { id: 'endpoints', label: 'Endpoints', icon: Laptop },
  { id: 'compliance', label: 'Patches & Security', icon: ShieldCheck },
  { id: 'incidents', label: 'Incidents', icon: AlertTriangle },
  { id: 'automation', label: 'Automation', icon: Zap },
  { id: 'governance', label: 'Hybrid HA & IAM', icon: Network },
];

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthBootstrapStatus | null>(null);
  const [sessionUser, setSessionUser] = useState<AuthSessionUser | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('control-plane');
  const [loading, setLoading] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const [estate, setEstate] = useState<EstateSummary | null>(null);
  const [adapters, setAdapters] = useState<IntegrationAdapter[]>([]);
  const [devices, setDevices] = useState<EndpointAsset[]>([]);
  const [patches, setPatches] = useState<PatchItem[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [playbooks, setPlaybooks] = useState<AutomationPlaybook[]>([]);
  const [executionLogs, setExecutionLogs] = useState<AutomationExecutionLog[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [clusterNodes, setClusterNodes] = useState<HybridClusterNode[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>([]);
  const [tenantUsers, setTenantUsers] = useState<UserAccountSummary[]>([]);

  const [deviceOsFilter, setDeviceOsFilter] = useState<string>('All');
  const [deviceTagFilter, setDeviceTagFilter] = useState<string>('All');

  const [aiOpen, setAiOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState('');
  const [aiIncidentId, setAiIncidentId] = useState<string | undefined>(undefined);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await clientOpsApi.getAuthStatus();
      setAuthStatus(status);
    } catch (err: any) {
      setBannerError(err?.message || 'Unable to verify authentication configuration.');
    }
  }, []);

  useEffect(() => {
    refreshAuthStatus();
  }, [refreshAuthStatus]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setBannerError(null);
    try {
      const [
        estateData,
        adapterData,
        deviceData,
        patchData,
        incidentData,
        automationData,
        governanceData,
      ] = await Promise.all([
        clientOpsApi.getEstateSummary(),
        clientOpsApi.getAdapters(),
        clientOpsApi.getDevices(),
        clientOpsApi.getPatches(),
        clientOpsApi.getIncidents(),
        clientOpsApi.getAutomation(),
        clientOpsApi.getGovernance(),
      ]);

      setEstate(estateData);
      setAdapters(adapterData);
      setDevices(deviceData);
      setPatches(patchData);
      setIncidents(incidentData);
      setPlaybooks(automationData.playbooks);
      setExecutionLogs(automationData.logs);
      setRoles(governanceData.roles);
      setClusterNodes(governanceData.clusterNodes);
      setAuditLogs(governanceData.auditLogs);
      setTenantUsers(governanceData.users);
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to load ClientOps telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionUser) {
      loadAll();
    }
  }, [sessionUser, loadAll]);

  const showToast = (msg: string) => {
    setBannerNotice(msg);
    setTimeout(() => setBannerNotice(null), 4000);
  };

  const handleSignOut = async () => {
    await clientOpsApi.logout();
    setInMemoryToken(null);
    setSessionUser(null);
    setEstate(null);
    setAdapters([]);
    setDevices([]);
    setPatches([]);
    setIncidents([]);
    setPlaybooks([]);
    setExecutionLogs([]);
    setAuditLogs([]);
    setTenantUsers([]);
    await refreshAuthStatus();
  };

  if (!authStatus) {
    return (
      <div className="min-h-screen ops-dot-canvas text-slate-100 flex items-center justify-center p-6">
        <div className="text-xs font-mono text-slate-400">Initializing ClientOps Security Context...</div>
      </div>
    );
  }

  if (!sessionUser) {
    return (
      <AuthGateView
        status={authStatus}
        onBootstrap={clientOpsApi.bootstrapAdmin}
        onLogin={clientOpsApi.login}
        onAuthenticated={(user) => {
          setSessionUser(user);
          setActiveTab('control-plane');
        }}
      />
    );
  }

  const handleSyncAdapter = async (id: string) => {
    setBannerError(null);
    try {
      const updated = await clientOpsApi.syncAdapter(id);
      setAdapters((prev) => prev.map((a) => (a.id === id ? updated : a)));
      const gov = await clientOpsApi.getGovernance();
      setAuditLogs(gov.auditLogs);
      showToast(`${updated.name} simulated poll completed (${updated.latencyMs}ms).`);
    } catch (err: any) {
      setBannerError(err?.message || 'Adapter sync denied.');
    }
  };

  const handleApprovePatch = async (id: string) => {
    setBannerError(null);
    try {
      const updated = await clientOpsApi.approvePatch(id);
      setPatches((prev) => prev.map((p) => (p.id === id ? updated : p)));
      const gov = await clientOpsApi.getGovernance();
      setAuditLogs(gov.auditLogs);
      showToast(`Maintenance window scheduled for ${updated.cveOrKb} (DEMO).`);
    } catch (err: any) {
      setBannerError(err?.message || 'Patch approval denied.');
    }
  };

  const handleExportEvidence = async () => {
    setBannerError(null);
    try {
      const bundle = await clientOpsApi.exportAuditBundle();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `clientops-${sessionUser.tenantId}-demo-evidence-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      const gov = await clientOpsApi.getGovernance();
      setAuditLogs(gov.auditLogs);
      showToast('Tenant DEMO audit evidence bundle exported.');
    } catch (err: any) {
      setBannerError(err?.message || 'Export denied for active role.');
    }
  };

  const handleCreateIncident = async (body: {
    title: string;
    description: string;
    severity: string;
    osFamily: string;
  }) => {
    setBannerError(null);
    try {
      const created = await clientOpsApi.createIncident(body);
      setIncidents((prev) => [created, ...prev]);
      const gov = await clientOpsApi.getGovernance();
      setAuditLogs(gov.auditLogs);
      showToast(`Incident ${created.id} created.`);
    } catch (err: any) {
      setBannerError(err?.message || 'Unable to create incident.');
    }
  };

  const handleUpdateIncidentStatus = async (id: string, status: IncidentRecord['status']) => {
    setBannerError(null);
    try {
      const updated = await clientOpsApi.updateIncidentStatus(id, status);
      setIncidents((prev) => prev.map((inc) => (inc.id === id ? updated : inc)));
      const gov = await clientOpsApi.getGovernance();
      setAuditLogs(gov.auditLogs);
      showToast(`Incident ${id} transitioned to ${status}.`);
    } catch (err: any) {
      setBannerError(err?.message || 'Status transition denied.');
    }
  };

  const handleExecutePlaybook = async (id: string) => {
    setBannerError(null);
    try {
      const res = await clientOpsApi.executePlaybook(id);
      setPlaybooks((prev) => prev.map((p) => (p.id === id ? res.playbook : p)));
      setExecutionLogs((prev) => [res.logEntry, ...prev]);
      const gov = await clientOpsApi.getGovernance();
      setAuditLogs(gov.auditLogs);
      showToast(`Simulated ${res.playbook.name} (${res.logEntry.jobId}).`);
    } catch (err: any) {
      setBannerError(err?.message || 'Playbook execution blocked by RBAC.');
    }
  };

  const handleCreateTenantUser = async (body: {
    email: string;
    password: string;
    roleId: UserRoleId;
    displayName?: string;
  }) => {
    setBannerError(null);
    try {
      const created = await clientOpsApi.createTenantUser(body);
      const gov = await clientOpsApi.getGovernance();
      setTenantUsers(gov.users);
      setAuditLogs(gov.auditLogs);
      showToast(`Provisioned ${created.email} (${created.roleId}).`);
    } catch (err: any) {
      setBannerError(err?.message || 'Unable to provision operator.');
    }
  };

  const currentTabTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Control Plane';
  const openIncidentCount = incidents.filter((i) => i.status !== 'Resolved').length;

  return (
    <div className="min-h-screen ops-dot-canvas text-slate-100 flex">
      <aside className="w-16 shrink-0 bg-[#0b0f17] border-r border-white/[0.06] flex flex-col items-center py-4 justify-between sticky top-0 h-screen z-30">
        <div className="flex flex-col items-center gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('control-plane')}
            title="ClientOps AI Pro — Control Plane"
            className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center hover:border-emerald-400/60 transition-colors"
          >
            <span className="grid grid-cols-3 gap-0.5" aria-hidden="true">
              {Array.from({ length: 9 }).map((_, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 h-1.5 rounded-[1px] ${
                    idx % 2 === 0 ? 'bg-emerald-400' : 'bg-cyan-400/75'
                  }`}
                />
              ))}
            </span>
          </button>

          <nav aria-label="Primary sections" className="flex flex-col items-center gap-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  onClick={() => {
                    if (item.id === 'endpoints') {
                      setDeviceOsFilter('All');
                      setDeviceTagFilter('All');
                    }
                    setActiveTab(item.id);
                  }}
                  className={`relative w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-white/[0.08] text-cyan-300 border border-white/[0.12]'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                  {item.id === 'incidents' && openIncidentCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          title="Refresh Telemetry"
          aria-label="Refresh Telemetry"
          onClick={loadAll}
          className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-400 hover:text-cyan-300 hover:bg-white/[0.04] transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-6 border-b border-white/[0.06] bg-[#0a0e15]/85 backdrop-blur-md sticky top-0 z-20 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              ClientOps AI Pro
            </span>
            <span className="text-slate-600 hidden sm:inline" aria-hidden="true">/</span>
            <span className="text-xs text-slate-300 hidden sm:inline truncate">
              {currentTabTitle} · {sessionUser.tenantName} · DEMO Mode
            </span>
          </div>

          <nav className="hidden xl:flex items-center gap-6 text-xs font-medium text-slate-400">
            {NAV_ITEMS.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                  activeTab === item.id
                    ? 'text-white border-b border-cyan-400'
                    : 'hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono text-slate-300 hidden md:inline whitespace-nowrap">
              {sessionUser.roleName}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 border border-white/[0.08] text-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 text-cyan-400" />
              Sign Out
            </button>
          </div>
        </header>

        {(bannerError || bannerNotice) && (
          <div className="px-6 pt-4">
            {bannerError && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between">
                <span>{bannerError}</span>
                <button
                  type="button"
                  onClick={() => setBannerError(null)}
                  className="text-rose-300 hover:text-white ml-4"
                >
                  Dismiss
                </button>
              </div>
            )}
            {bannerNotice && (
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-200">
                {bannerNotice}
              </div>
            )}
          </div>
        )}

        <main className="flex-1 p-6 max-w-[1600px] w-full mx-auto">
          {loading || !estate ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="ops-card rounded-xl h-60 animate-pulse p-5" />
              ))}
            </div>
          ) : (
            <>
              {activeTab === 'control-plane' && (
                <ControlPlaneView
                  estate={estate}
                  adapters={adapters}
                  onSyncAdapter={handleSyncAdapter}
                  onNavigateToDevicesByTag={(tag) => {
                    setDeviceOsFilter('All');
                    setDeviceTagFilter(tag);
                    setActiveTab('endpoints');
                  }}
                  onNavigateToDevicesByOs={(os: OsFamily) => {
                    setDeviceTagFilter('All');
                    setDeviceOsFilter(os);
                    setActiveTab('endpoints');
                  }}
                  onNavigateToAutomation={() => setActiveTab('automation')}
                />
              )}

              {activeTab === 'endpoints' && (
                <EndpointsView
                  key={`${deviceOsFilter}-${deviceTagFilter}`}
                  devices={devices}
                  initialOsFilter={deviceOsFilter}
                  initialTagFilter={deviceTagFilter}
                  onAskAiAboutDevice={(dev) => {
                    setAiIncidentId(undefined);
                    setAiInitialPrompt(
                      `Inspect endpoint ${dev.hostname} (${dev.osVersion}) with predictive risk score ${dev.predictiveRiskScore}/100 and recommend safe remediation.`
                    );
                    setAiOpen(true);
                  }}
                />
              )}

              {activeTab === 'compliance' && (
                <CompliancePatchesView
                  estate={estate}
                  patches={patches}
                  onApprovePatch={handleApprovePatch}
                  onExportEvidence={handleExportEvidence}
                />
              )}

              {activeTab === 'incidents' && (
                <IncidentsView
                  incidents={incidents}
                  onCreateIncident={handleCreateIncident}
                  onUpdateStatus={handleUpdateIncidentStatus}
                  onAnalyzeIncident={(inc) => {
                    setAiIncidentId(inc.id);
                    setAiInitialPrompt(
                      `Analyze incident ${inc.id}: "${inc.title}". Provide root-cause hypotheses, repeated pattern insights, and human-approved remediation steps.`
                    );
                    setAiOpen(true);
                  }}
                />
              )}

              {activeTab === 'automation' && (
                <AutomationView
                  playbooks={playbooks}
                  logs={executionLogs}
                  onExecutePlaybook={handleExecutePlaybook}
                />
              )}

              {activeTab === 'governance' && (
                <GovernanceView
                  roles={roles}
                  sessionUser={sessionUser}
                  onSignOut={handleSignOut}
                  clusterNodes={clusterNodes}
                  auditLogs={auditLogs}
                  users={tenantUsers}
                  onCreateUser={handleCreateTenantUser}
                />
              )}
            </>
          )}
        </main>
      </div>

      <button
        type="button"
        onClick={() => {
          setAiIncidentId(undefined);
          setAiInitialPrompt('');
          setAiOpen(true);
        }}
        title="Open AI Operations Assistant"
        aria-label="Open AI Operations Assistant"
        className="fixed bottom-6 right-6 z-40 w-12 h-12 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-950/50 flex items-center justify-center transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
      >
        <MessageSquareText className="w-5 h-5" />
      </button>

      <AiAssistantDrawer
        isOpen={aiOpen}
        onClose={() => setAiOpen(false)}
        initialPrompt={aiInitialPrompt}
        initialIncidentId={aiIncidentId}
        onAnalyze={(q, incId) => clientOpsApi.analyzeWithAi(q, incId)}
        onJumpToPlaybook={() => setActiveTab('automation')}
      />
    </div>
  );
}
