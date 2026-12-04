import React, { useState } from 'react';
import { Cloud, Lock, ShieldCheck, Layers, LogOut, UserPlus } from 'lucide-react';
import type {
  AuditEvent,
  AuthSessionUser,
  HybridClusterNode,
  RoleDefinition,
  UserAccountSummary,
  UserRoleId,
} from '../types/clientops';

interface GovernanceViewProps {
  roles: RoleDefinition[];
  sessionUser: AuthSessionUser;
  onSignOut: () => Promise<void>;
  clusterNodes: HybridClusterNode[];
  auditLogs: AuditEvent[];
  users: UserAccountSummary[];
  onCreateUser: (body: {
    email: string;
    password: string;
    roleId: UserRoleId;
    displayName?: string;
  }) => Promise<void>;
}

export const GovernanceView: React.FC<GovernanceViewProps> = ({
  roles,
  sessionUser,
  onSignOut,
  clusterNodes,
  auditLogs,
  users,
  onCreateUser,
}) => {
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRoleId, setNewRoleId] = useState<UserRoleId>('auditor');
  const [creatingUser, setCreatingUser] = useState(false);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || newPassword.length < 8) return;
    setCreatingUser(true);
    try {
      await onCreateUser({
        email: newEmail.trim(),
        password: newPassword,
        roleId: newRoleId,
      });
      setNewEmail('');
      setNewPassword('');
    } finally {
      setCreatingUser(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tenant-Scoped Hybrid HA Topology */}
      <div className="ops-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              Tenant Hybrid HA Allocation ({sessionUser.tenantName}) · DEMO
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Cluster node telemetry filtered strictly to {sessionUser.tenantId} — cross-tenant infrastructure is hidden.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-300">R0.1 Security Corrected</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {clusterNodes.map((node) => (
            <div
              key={node.id}
              className="rounded-lg bg-white/[0.02] border border-white/[0.06] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-cyan-300">{node.cloudProvider}</span>
                <span className="text-[11px] font-mono text-emerald-400">
                  {node.state} · {node.dataMode}
                </span>
              </div>
              <div className="text-sm font-semibold text-white font-mono truncate">
                {node.serviceName}
              </div>
              <div className="text-xs text-slate-400 flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-slate-400" />
                {node.region}
              </div>
              <div className="pt-2 border-t border-white/[0.06] grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                <div>
                  <span className="text-slate-500">Replicas</span>
                  <div className="text-slate-200">{node.replicas}</div>
                </div>
                <div>
                  <span className="text-slate-500">SLA / Load</span>
                  <div className="text-slate-200">
                    {node.availabilityPct}% · {node.cpuLoadPct}%
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Identity & RBAC Matrix */}
      <div className="ops-card rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-cyan-400" />
              Account-Bound Identity & Tenant-Scoped RBAC
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Authenticated via server-signed Bearer token ({sessionUser.authMode}) · Role & tenant bound in server registry.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="px-3.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-white/[0.08] text-slate-100 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 text-cyan-400" />
            Sign Out
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs border-y border-white/[0.07] py-3">
          <div>
            <span className="text-slate-400">Authenticated Actor</span>
            <div className="mt-0.5 font-mono text-white">
              {sessionUser.email} ({sessionUser.userId})
            </div>
          </div>
          <div>
            <span className="text-slate-400">Tenant Scope</span>
            <div className="mt-0.5 font-mono text-cyan-300">
              {sessionUser.tenantName} ({sessionUser.tenantId})
            </div>
          </div>
          <div>
            <span className="text-slate-400">Server-Assigned Role</span>
            <div className="mt-0.5 font-mono text-emerald-400">
              {sessionUser.roleName}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {roles.map((r) => {
            const isSelected = r.id === sessionUser.roleId;
            return (
              <div
                key={r.id}
                className={`rounded-lg p-4 border ${
                  isSelected
                    ? 'bg-cyan-500/10 border-cyan-400/50'
                    : 'bg-white/[0.02] border-white/[0.06]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">{r.name}</span>
                  {isSelected && (
                    <span className="text-[11px] font-mono text-cyan-300">Current Account</span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">{r.scope}</p>
                <div className="mt-3 text-[11px] font-mono text-slate-300">
                  {r.permissions.join(' · ')}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* System Admin Only: Tenant User Provisioning */}
      {sessionUser.roleId === 'sys_admin' && (
        <div className="ops-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-cyan-400" />
                Tenant Operator Provisioning ({sessionUser.tenantName})
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Assign explicit RBAC roles to operators within your tenant. Operators cannot self-assign roles at login.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400">{users.length} tenant accounts</span>
          </div>

          <form onSubmit={handleCreateUser} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">Operator Email</label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="auditor@enterprise.example"
                className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">Initial Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Strong temporary password"
                className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400">Assigned RBAC Role</label>
              <select
                value={newRoleId}
                onChange={(e) => setNewRoleId(e.target.value as UserRoleId)}
                className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white"
              >
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={creatingUser}
              className="py-2 px-4 text-xs font-medium bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap"
            >
              {creatingUser ? 'Provisioning...' : 'Provision Operator'}
            </button>
          </form>

          {users.length > 0 && (
            <div className="border-t border-white/[0.06] pt-3 divide-y divide-white/[0.05] text-xs">
              {users.map((u) => (
                <div key={u.userId} className="py-2 flex items-center justify-between">
                  <div>
                    <span className="font-mono text-white">{u.email}</span>
                    <span className="text-slate-500 ml-2 font-mono">{u.userId}</span>
                  </div>
                  <span className="font-mono text-cyan-300">{u.roleId}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tenant-Scoped Audit Trail */}
      <div className="ops-card rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Tenant-Scoped Privileged Operations & Auth Audit Trail
          </h3>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {auditLogs.length} events in {sessionUser.tenantId}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.015]">
                <th className="py-2.5 px-4 font-semibold">Event ID</th>
                <th className="py-2.5 px-4 font-semibold">Actor & Role</th>
                <th className="py-2.5 px-4 font-semibold">Action</th>
                <th className="py-2.5 px-4 font-semibold">Target Resource</th>
                <th className="py-2.5 px-4 font-semibold">Outcome</th>
                <th className="py-2.5 px-4 font-semibold text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-xs">
              {auditLogs.map((ev) => (
                <tr key={ev.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-4 font-mono text-cyan-300">{ev.id}</td>
                  <td className="py-3 px-4">
                    <div className="text-slate-100">{ev.actor}</div>
                    <div className="text-[11px] text-slate-400">
                      {ev.role} · {ev.actorUserId}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-200">{ev.action}</td>
                  <td className="py-3 px-4 font-mono text-slate-300">{ev.targetResource}</td>
                  <td className="py-3 px-4">
                    <span
                      className={
                        ev.outcome === 'Denied'
                          ? 'text-rose-400 font-medium'
                          : 'text-emerald-400 font-medium'
                      }
                    >
                      {ev.outcome}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-400">{ev.timestamp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
