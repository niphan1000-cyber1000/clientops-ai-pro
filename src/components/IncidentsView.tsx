import React, { useState } from 'react';
import {
  AlertOctagon,
  Clock,
  Plus,
  Bot,
  CheckCircle2,
  X,
} from 'lucide-react';
import type { IncidentRecord, OsFamily } from '../types/clientops';

interface IncidentsViewProps {
  incidents: IncidentRecord[];
  onCreateIncident: (body: {
    title: string;
    description: string;
    severity: string;
    osFamily: string;
  }) => Promise<void>;
  onUpdateStatus: (id: string, status: IncidentRecord['status']) => Promise<void>;
  onAnalyzeIncident: (incident: IncidentRecord) => void;
}

export const IncidentsView: React.FC<IncidentsViewProps> = ({
  incidents,
  onCreateIncident,
  onUpdateStatus,
  onAnalyzeIncident,
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [severity, setSeverity] = useState<'Critical' | 'High' | 'Medium' | 'Low'>('High');
  const [osFamily, setOsFamily] = useState<OsFamily>('Windows');
  const [submitting, setSubmitting] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 4) return;
    setSubmitting(true);
    try {
      await onCreateIncident({ title, description, severity, osFamily });
      setTitle('');
      setDescription('');
      setShowCreateModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransition = async (id: string, next: IncidentRecord['status']) => {
    setUpdatingId(id);
    try {
      await onUpdateStatus(id, next);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="ops-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-white">
            Proactive Detection & Incident Lifecycle
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Telemetry anomalies escalated before end-user impact · SLA countdown & resolution verification.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 text-xs font-medium bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Log Incident
        </button>
      </div>

      <div className="space-y-4">
        {incidents.map((inc) => (
          <div key={inc.id} className="ops-card rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className="text-cyan-400 font-semibold">{inc.id}</span>
                  <span className="text-slate-600">·</span>
                  <span
                    className={
                      inc.severity === 'Critical'
                        ? 'text-rose-400 font-semibold'
                        : inc.severity === 'High'
                        ? 'text-amber-400 font-semibold'
                        : 'text-slate-300'
                    }
                  >
                    {inc.severity} ({inc.priority})
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-300">{inc.detectedMode}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">
                    {inc.sourceAdapter} ({inc.osFamily})
                  </span>
                  {inc.repeatedCount30d > 1 && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span className="text-amber-300">
                        Repeated {inc.repeatedCount30d}x in 30d
                      </span>
                    </>
                  )}
                </div>

                <h3 className="text-base font-semibold text-white">{inc.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{inc.description}</p>
              </div>

              <div className="flex flex-col items-end gap-2 shrink-0">
                <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-slate-200">
                    SLA {inc.slaRemainingMinutes}m remaining
                  </span>
                </div>
                <div className="text-xs text-slate-400">
                  {inc.affectedCount.toLocaleString()} devices · Assignee: {inc.assignee}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-white/[0.06] text-xs">
              <div>
                <h4 className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2">
                  Correlated Evidence Signals
                </h4>
                <ul className="space-y-1.5 text-slate-300">
                  {inc.evidenceSignals.map((sig, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertOctagon className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                      <span>{sig}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2">
                  Incident Timeline
                </h4>
                <ul className="space-y-1.5 text-slate-300 font-mono text-[11px]">
                  {inc.timeline.map((entry, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-slate-500 shrink-0">{entry.timestamp}</span>
                      <span className="text-cyan-300 shrink-0">{entry.actor}:</span>
                      <span className="font-sans text-slate-300">{entry.action}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Current State:</span>
                <span
                  className={`font-semibold ${
                    inc.status === 'Resolved'
                      ? 'text-emerald-400'
                      : inc.status === 'Pending Verification'
                      ? 'text-cyan-300'
                      : 'text-amber-300'
                  }`}
                >
                  {inc.status}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onAnalyzeIncident(inc)}
                  className="px-3 py-1.5 text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Bot className="w-3.5 h-3.5" />
                  AI Root-Cause Analysis
                </button>

                {inc.status !== 'Resolved' && (
                  <button
                    type="button"
                    disabled={updatingId === inc.id}
                    onClick={() =>
                      handleTransition(
                        inc.id,
                        inc.status === 'Open'
                          ? 'Investigating'
                          : inc.status === 'Investigating'
                          ? 'Pending Verification'
                          : 'Resolved'
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 border border-white/[0.08] text-white rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400" />
                    {inc.status === 'Open'
                      ? 'Start Investigation'
                      : inc.status === 'Investigating'
                      ? 'Move to Verification'
                      : 'Verify & Resolve'}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleSubmit}
            className="ops-card rounded-xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">Create Operational Incident</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">Incident Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. CrowdStrike sensor high CPU on Ubuntu 24.04 pool"
                className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300">Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as any)}
                  className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="Critical">Critical (P1)</option>
                  <option value="High">High (P2)</option>
                  <option value="Medium">Medium (P3)</option>
                  <option value="Low">Low (P4)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300">Target OS</label>
                <select
                  value={osFamily}
                  onChange={(e) => setOsFamily(e.target.value as OsFamily)}
                  className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white"
                >
                  <option value="Windows">Windows</option>
                  <option value="Linux">Linux</option>
                  <option value="macOS">macOS</option>
                  <option value="iOS">iOS</option>
                  <option value="Android">Android</option>
                  <option value="Cloud VM">Cloud VM</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">Details & Telemetry Notes</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe affected endpoints, adapter alerts, or user impact..."
                className="w-full bg-slate-900 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-cyan-400"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-medium bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg"
              >
                {submitting ? 'Creating...' : 'Create Incident'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
