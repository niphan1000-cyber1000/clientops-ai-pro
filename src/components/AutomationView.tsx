import React, { useState } from 'react';
import { Play, ShieldAlert, CheckCircle2, RotateCcw } from 'lucide-react';
import type { AutomationExecutionLog, AutomationPlaybook } from '../types/clientops';

interface AutomationViewProps {
  playbooks: AutomationPlaybook[];
  logs: AutomationExecutionLog[];
  onExecutePlaybook: (id: string) => Promise<void>;
}

export const AutomationView: React.FC<AutomationViewProps> = ({
  playbooks,
  logs,
  onExecutePlaybook,
}) => {
  const [runningId, setRunningId] = useState<string | null>(null);

  const handleRun = async (id: string) => {
    setRunningId(id);
    try {
      await onExecutePlaybook(id);
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="ops-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Approved Remediation Workflows · SIMULATED (R0 Prototype)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Sensitive playbooks enforce RBAC authorization · R0 runs log SIMULATED job records without invoking live remote endpoint agents.
          </p>
        </div>
        <span className="text-xs font-mono text-amber-300">
          SIMULATED Execution Mode
        </span>
      </div>

      {/* Playbook Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {playbooks.map((pb) => (
          <div key={pb.id} className="ops-card rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono text-cyan-400">
                    {pb.id} · {pb.category} · {pb.triggerType} · {pb.dataMode}
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-white">{pb.name}</h3>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <div className="text-sm font-bold text-slate-200">{pb.successRate}%</div>
                  <div className="text-[11px] text-slate-400">Demo Baseline</div>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">{pb.description}</p>

              <div className="pt-2 space-y-1.5 text-xs">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Target Platforms</span>
                  <span className="text-slate-200 font-mono">{pb.targetOs.join(', ')}</span>
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>Target Cohort Size</span>
                  <span className="text-slate-200 font-mono tabular-nums">
                    {pb.unresolvedDevices.toLocaleString()} devices
                  </span>
                </div>
                <div className="flex items-start gap-2 pt-1 text-[11px] text-slate-400">
                  <RotateCcw className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>Rollback: {pb.rollbackStrategy}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
              <div className="text-xs">
                {pb.requiresHumanApproval ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Human Approval Gate ({pb.approvalState})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Auto-Safe Health Check
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={runningId === pb.id}
                onClick={() => handleRun(pb.id)}
                className="px-3.5 py-1.5 text-xs font-medium bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                {runningId === pb.id
                  ? 'Simulating...'
                  : pb.requiresHumanApproval
                  ? 'Approve & Simulate'
                  : 'Simulate Health Check'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Execution Logs */}
      <div className="ops-card rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">
            Automation Execution Ledger (R0 Simulation Records)
          </h3>
          <span className="text-[11px] font-mono text-amber-300">
            No live Go Agent connected yet
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.015]">
                <th className="py-2.5 px-4 font-semibold">Run / Job ID</th>
                <th className="py-2.5 px-4 font-semibold">Playbook</th>
                <th className="py-2.5 px-4 font-semibold">Initiated / Approved By</th>
                <th className="py-2.5 px-4 font-semibold">Scope & Note</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-xs">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-4 font-mono">
                    <div className="text-cyan-300">{log.id}</div>
                    <div className="text-[10px] text-slate-400">{log.jobId}</div>
                  </td>
                  <td className="py-3 px-4 text-slate-100 font-medium">{log.playbookName}</td>
                  <td className="py-3 px-4 text-slate-300">
                    <div>{log.initiatedBy}</div>
                    <div className="text-[11px] text-slate-400">
                      {log.approvedBy ? `Approved: ${log.approvedBy}` : 'Pending Engineer Sign-off'}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-300">
                    <div>{log.targetScope}</div>
                    <div className="text-[11px] text-amber-300/90">{log.executionNote}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={
                        log.status === 'SIMULATED'
                          ? 'text-cyan-300 font-mono font-medium'
                          : log.status === 'Awaiting Approval'
                          ? 'text-amber-300 font-medium'
                          : 'text-rose-400 font-medium'
                      }
                    >
                      {log.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-400">{log.timestamp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
