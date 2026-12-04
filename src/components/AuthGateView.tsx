import React, { useState } from 'react';
import { Lock, ShieldCheck, KeyRound } from 'lucide-react';
import type { AuthBootstrapStatus, AuthSessionUser } from '../types/clientops';

interface AuthGateViewProps {
  status: AuthBootstrapStatus;
  onBootstrap: (body: {
    provisioningSecret: string;
    email: string;
    password: string;
    tenantId: string;
  }) => Promise<AuthSessionUser>;
  onLogin: (body: { email: string; password: string }) => Promise<AuthSessionUser>;
  onAuthenticated: (user: AuthSessionUser) => void;
}

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  status,
  onBootstrap,
  onLogin,
  onAuthenticated,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [provisioningSecret, setProvisioningSecret] = useState('');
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
      const user =
        status.requiresProvisioning && status.bootstrapEnabled
          ? await onBootstrap({ provisioningSecret, email, password, tenantId })
          : await onLogin({ email, password });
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
                R0.1 Security Correction · Account-Bound RBAC & Tenant Isolation
              </p>
            </div>
          </div>

          {status.requiresProvisioning && !status.bootstrapEnabled ? (
            <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-200 space-y-1.5">
              <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                Trusted Server Provisioning Required
              </div>
              <p className="leading-relaxed">
                Unauthenticated web admin claim is disabled. To provision the first System Administrator, set{' '}
                <code className="font-mono text-amber-100">CLIENTOPS_PROVISIONING_SECRET</code> (min 12 chars) or{' '}
                <code className="font-mono text-amber-100">CLIENTOPS_ADMIN_EMAIL</code> /{' '}
                <code className="font-mono text-amber-100">CLIENTOPS_ADMIN_PASSWORD</code> in Settings &gt; Secrets, or run the server CLI provisioner.
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-300 leading-relaxed pt-1">
              {status.requiresProvisioning
                ? 'Authorized initial provisioning: provide the server CLIENTOPS_PROVISIONING_SECRET to create the first System Administrator.'
                : 'Sign in with your provisioned account credentials. Roles and tenant scope are assigned strictly by the server.'}
            </p>
          )}
        </div>

        {error && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {status.requiresProvisioning && status.bootstrapEnabled && (
            <>
              <div className="space-y-1.5">
                <label htmlFor="prov-secret" className="text-xs text-slate-300">
                  Provisioning Secret (from Server Secrets)
                </label>
                <input
                  id="prov-secret"
                  type="password"
                  required
                  value={provisioningSecret}
                  onChange={(e) => setProvisioningSecret(e.target.value)}
                  placeholder="Enter CLIENTOPS_PROVISIONING_SECRET"
                  className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-400"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="prov-tenant" className="text-xs text-slate-300">
                  Initial Tenant Organization
                </label>
                <select
                  id="prov-tenant"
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
            </>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="text-xs text-slate-300">
              Account Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@enterprise.example"
              className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-400"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="text-xs text-slate-300">
              Password (min 8 characters)
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter account password"
              className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-400"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || (status.requiresProvisioning && !status.bootstrapEnabled)}
            className="w-full py-2.5 px-4 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg transition-colors disabled:opacity-50"
          >
            {submitting
              ? 'Verifying...'
              : status.requiresProvisioning && status.bootstrapEnabled
              ? 'Verify Secret & Provision Admin'
              : 'Sign In'}
          </button>
        </form>

        <div className="pt-4 border-t border-white/[0.07] text-[11px] text-slate-400 flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Roles and tenant bindings cannot be self-assigned during sign-in. Dashboard metrics remain labeled DEMO / SIMULATED in R0.1.
          </span>
        </div>
      </div>
    </div>
  );
};
