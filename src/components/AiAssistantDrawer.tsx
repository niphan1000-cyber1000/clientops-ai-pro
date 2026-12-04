import React, { useEffect, useState } from 'react';
import { Bot, Send, ShieldAlert, X, Sparkles, CheckCircle2 } from 'lucide-react';
import type { AiAnalysisResult } from '../types/clientops';

interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialPrompt?: string;
  initialIncidentId?: string;
  onAnalyze: (query: string, incidentId?: string) => Promise<AiAnalysisResult>;
  onJumpToPlaybook: () => void;
}

const PRESET_QUERIES = [
  'Summarize top operational risks across Windows, macOS, and Linux right now.',
  'Why is ZScaler Client health at 44% and what is the evidence-backed root cause?',
  'Which repeated incidents happened in the last 30 days and what preventive playbooks apply?',
];

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  isOpen,
  onClose,
  initialPrompt = '',
  initialIncidentId,
  onAnalyze,
  onJumpToPlaybook,
}) => {
  const [query, setQuery] = useState(initialPrompt);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiAnalysisResult | null>(null);

  useEffect(() => {
    if (isOpen && initialPrompt) {
      setQuery(initialPrompt);
      runQuery(initialPrompt, initialIncidentId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialPrompt, initialIncidentId]);

  const runQuery = async (q: string, incidentId?: string) => {
    if (!q.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await onAnalyze(q, incidentId);
      setResult(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach AI Operations Assistant.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
      <div className="w-full max-w-xl bg-[#0d121c] border-l border-white/[0.09] h-full flex flex-col">
        <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <Bot className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">
                AI Operations Assistant
              </h3>
              <p className="text-[11px] text-slate-400">
                Evidence-backed triage · Advisory only (no autonomous privileged execution)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI assistant"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Quick Prompts */}
          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Operational Queries
            </div>
            <div className="flex flex-col gap-2">
              {PRESET_QUERIES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setQuery(preset);
                    runQuery(preset);
                  }}
                  className="text-left text-xs text-slate-200 hover:text-cyan-300 bg-white/[0.02] hover:bg-white/[0.04] border border-white/[0.06] rounded-lg px-3 py-2 transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {loading && (
            <div className="ops-card rounded-xl p-5 space-y-3 animate-pulse">
              <div className="h-3 w-40 bg-slate-700 rounded" />
              <div className="h-3 w-full bg-slate-800 rounded" />
              <div className="h-3 w-5/6 bg-slate-800 rounded" />
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-rose-300">AI Analysis Error</div>
                <p className="mt-1">{error}</p>
              </div>
            </div>
          )}

          {!loading && result && (
            <div className="space-y-4">
              <div className="ops-card rounded-xl p-4 space-y-2">
                <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Operational Summary
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">{result.summary}</p>
              </div>

              {result.rootCauseHypotheses.length > 0 && (
                <div className="ops-card rounded-xl p-4 space-y-3">
                  <div className="text-xs font-semibold text-cyan-300">
                    Root-Cause Hypotheses
                  </div>
                  <div className="space-y-3">
                    {result.rootCauseHypotheses.map((item, idx) => (
                      <div
                        key={idx}
                        className="pb-3 last:pb-0 border-b last:border-b-0 border-white/[0.06] text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-white">{item.hypothesis}</span>
                          <span className="font-mono text-[11px] text-cyan-400 shrink-0">
                            Confidence: {item.confidence}
                          </span>
                        </div>
                        <p className="text-slate-400">{item.supportingEvidence}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="ops-card rounded-xl p-4 space-y-1.5">
                <div className="text-xs font-semibold text-amber-300">
                  Repeated Incident Pattern Detection
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {result.repeatedPatternNote}
                </p>
              </div>

              {result.recommendedActions.length > 0 && (
                <div className="ops-card rounded-xl p-4 space-y-3">
                  <div className="text-xs font-semibold text-white">
                    Recommended Remediation Actions
                  </div>
                  <div className="space-y-2.5">
                    {result.recommendedActions.map((act, idx) => (
                      <div
                        key={idx}
                        className="flex items-start justify-between gap-3 text-xs bg-white/[0.02] border border-white/[0.06] rounded-lg p-3"
                      >
                        <div className="space-y-1">
                          <div className="text-slate-100 flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{act.action}</span>
                          </div>
                          <div className="text-[11px] font-mono text-amber-300">
                            {act.requiresHumanApproval
                              ? 'Requires Human Engineer Approval'
                              : 'Advisory Health Verification'}
                            {act.targetPlaybookId ? ` · Playbook ${act.targetPlaybookId}` : ''}
                          </div>
                        </div>
                        {act.targetPlaybookId && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onJumpToPlaybook();
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded shrink-0"
                          >
                            Open Playbook
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.citations.length > 0 && (
                <div className="text-[11px] font-mono text-slate-400">
                  Cited Telemetry: {result.citations.join(' · ')}
                </div>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runQuery(query);
          }}
          className="p-4 border-t border-white/[0.07] bg-[#0a0e16]"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask about endpoint drift, incidents, patches, or root causes..."
              className="flex-1 bg-slate-900 border border-white/[0.08] rounded-lg px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-emerald-400"
            />
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="px-4 py-2.5 text-xs font-medium bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Analyze
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
