import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import type {
  AuthBootstrapStatus,
  AuthSessionUser,
  UserRoleId,
} from '../types/clientops';

interface AuthGateViewProps {
  status: AuthBootstrapStatus;
  onBootstrap: (body: {
    passcode: string;
    email: string;
    roleId: UserRoleId;
    tenantId: string;
  }) => Promise<AuthSessionUser>;
  onLogin: (body: {
    passcode: string;
    email: string;
    roleId: UserRoleId;
    tenantId: string;
  }) => Promise<AuthSessionUser>;
  onAuthenticated: (user: AuthSessionUser) => void;
}

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  status,
  onBootstrap,
  onLogin,
  onAuthenticated,
}) => {
  const [email, setEmail] = useState('engineer@acme.example');
  const [passcode, setPasscode] = useState('');
  const [roleId, setRoleId] = useState<UserRoleId>('sys_admin');
  const [tenantId, setTenantId] = useState<string>(
    status.tenants[0]?.id ?? 'tenant-acme-global'
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = status.requiresFirstRunSetup
        ? await onBootstrap({ passcode, email, roleId, tenantId })
        : await onLogin({ passcode, email, roleId, tenantId });
      onAuthenticated(user);
    } catch (err: any) {
      setError(err?.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen ops-dot-canvas text-slate-100 flex items-center justify-center p-6">
      <div className="ops-card rounded-2xl w-full max-w-md p-7 space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center">
              <Lock className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">
                ClientOps AI Pro
              </h1>
              <p className="text-xs text-slate-400">
                R0 Stabilized Prototype · Signed Session & Tenant-Scoped RBAC
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed pt-1">
            {status.requiresFirstRunSetup
              ? 'First-run setup: claim a workspace passcode (stored hashed on the server) and select your initial operator persona and tenant.'
              : 'Enter the workspace passcode to obtain a server-signed Bearer session token scoped to your tenant and role.'}
          </p>
        </div>

        {error && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="text-xs text-slate-300">
              Operator Identity Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-400"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="auth-passcode" className="text-xs text-slate-300">
              {status.requiresFirstRunSetup
                ? 'Claim Workspace Passcode (min 6 characters)'
                : 'Workspace Passcode'}
            </label>
            <input
              id="auth-passcode"
              type="password"
              required
              minLength={6}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={
                status.requiresFirstRunSetup
                  ? 'Create a session passcode for this preview'
                  : 'Enter workspace passcode'
              }
              className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="auth-tenant" className="text-xs text-slate-300">
                Tenant Scope
              </label>
              <select
                id="auth-tenant"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-400"
              >
                {status.tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-role" className="text-xs text-slate-300">
                RBAC Role
              </label>
              <select
                id="auth-role"
                value={roleId}
                onChange={(e) => setRoleId(e.target.value as UserRoleId)}
                className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-400"
              >
                {status.availableRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg transition-colors disabled:opacity-60"
          >
            {submitting
              ? 'Verifying...'
              : status.requiresFirstRunSetup
              ? 'Claim Passcode & Start Signed Session'
              : 'Sign In to Control Plane'}
          </button>
        </form>

        <div className="pt-4 border-t border-white/[0.07] text-[11px] text-slate-400 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Dashboard metrics and remediation workflows in R0 are explicitly labeled DEMO / SIMULATED. Client-supplied role headers are rejected by the backend.
          </span>
        </div>
      </div>
    </div>
  );
};
