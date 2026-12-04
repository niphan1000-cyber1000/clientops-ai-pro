import React, { useState } from 'react';
import { Download, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import type { EstateSummary, PatchItem } from '../types/clientops';

interface CompliancePatchesViewProps {
  estate: EstateSummary;
  patches: PatchItem[];
  onApprovePatch: (id: string) => Promise<void>;
  onExportEvidence: () => Promise<void>;
}

export const CompliancePatchesView: React.FC<CompliancePatchesViewProps> = ({
  estate,
  patches,
  onApprovePatch,
  onExportEvidence,
}) => {
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const handleApprove = async (id: string) => {
    setApprovingId(id);
    try {
      await onApprovePatch(id);
    } finally {
      setApprovingId(null);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await onExportEvidence();
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Overview Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ops-card rounded-xl p-5">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Patch Compliance Rate
          </div>
          <div className="mt-2 text-3xl font-bold text-white tabular-nums">
            {estate.patchCompliancePct}%
          </div>
          <p className="mt-1 text-xs text-slate-400">Across Windows, macOS, Linux, Mobile</p>
        </div>

        <div className="ops-card rounded-xl p-5">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Security Policy Compliance
          </div>
          <div className="mt-2 text-3xl font-bold text-emerald-400 tabular-nums">
            {estate.securityPolicyCompliancePct}%
          </div>
          <p className="mt-1 text-xs text-slate-400">EDR + Firewall + Disk Encryption checks</p>
        </div>

        <div className="ops-card rounded-xl p-5">
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
            Mean Time to Detect (MTTD)
          </div>
          <div className="mt-2 text-3xl font-bold text-cyan-300 tabular-nums">
            {estate.mttdMinutes}m
          </div>
          <p className="mt-1 text-xs text-slate-400">Proactive telemetry correlation</p>
        </div>

        <div className="ops-card rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Audit Evidence Export
            </div>
            <p className="mt-1.5 text-xs text-slate-300">
              Generate signed JSON bundle for compliance auditors.
            </p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="mt-3 px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-white/[0.08] text-white rounded-lg inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            {exporting ? 'Preparing Bundle...' : 'Export Audit Evidence'}
          </button>
        </div>
      </div>

      {/* Patch & Update Matrix */}
      <div className="ops-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Cross-Platform Patch Management & Maintenance Windows
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Staged rollout governance — autonomous fleet-wide production patching disabled by policy.
            </p>
          </div>
          <span className="text-xs font-mono text-emerald-400 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            Human-Gated Rollouts
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.015]">
                <th className="py-3 px-4 font-semibold">Advisory / KB</th>
                <th className="py-3 px-4 font-semibold">OS</th>
                <th className="py-3 px-4 font-semibold">Severity</th>
                <th className="py-3 px-4 font-semibold text-right">Coverage</th>
                <th className="py-3 px-4 font-semibold">Maintenance Window</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-xs">
              {patches.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.02]">
                  <td className="py-3.5 px-4">
                    <div className="font-mono font-semibold text-cyan-300">{p.cveOrKb}</div>
                    <div className="text-slate-200 mt-0.5">{p.title}</div>
                  </td>
                  <td className="py-3.5 px-4 text-slate-200">{p.osFamily}</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`font-medium ${
                        p.severity === 'Critical'
                          ? 'text-rose-400'
                          : p.severity === 'High'
                          ? 'text-amber-400'
                          : 'text-slate-300'
                      }`}
                    >
                      {p.severity}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                    <div className="text-white font-semibold">{p.compliancePct.toFixed(1)}%</div>
                    <div className="text-[11px] text-slate-400">
                      {p.patchedDevices.toLocaleString()} / {p.affectedDevices.toLocaleString()}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-slate-300">{p.maintenanceWindow}</td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        p.approvalStatus === 'Completed'
                          ? 'text-emerald-400'
                          : p.approvalStatus === 'Pending Approval'
                          ? 'text-amber-400'
                          : 'text-cyan-300'
                      }`}
                    >
                      {p.approvalStatus === 'Completed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {p.approvalStatus}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {p.approvalStatus === 'Pending Approval' ? (
                      <button
                        type="button"
                        disabled={approvingId === p.id}
                        onClick={() => handleApprove(p.id)}
                        className="px-3 py-1.5 text-xs font-medium bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-md transition-colors whitespace-nowrap"
                      >
                        {approvingId === p.id ? 'Scheduling...' : 'Approve Window'}
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-500 font-mono">Verified</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
