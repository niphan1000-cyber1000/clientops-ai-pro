import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  RefreshCw,
  Server,
  ShieldCheck,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type { EstateSummary, IntegrationAdapter, OsFamily } from '../types/clientops';
import { EstateGlobeSvg } from './charts/EstateGlobeSvg';
import { ConcentricRingGauge } from './charts/ConcentricRingGauge';
import { TagCoverageTreemap } from './charts/TagCoverageTreemap';
import { OverallHealthChart } from './charts/OverallHealthChart';

interface ControlPlaneViewProps {
  estate: EstateSummary;
  adapters: IntegrationAdapter[];
  onSyncAdapter: (id: string) => Promise<void>;
  onNavigateToDevicesByTag: (tag: string) => void;
  onNavigateToDevicesByOs: (os: OsFamily) => void;
  onNavigateToAutomation: () => void;
}

type RangeKey = '7D' | '1M' | '3M' | '1Y';
type AdapterFilterMode = 'All' | 'Health Status' | 'Connectors' | 'Needs Attention';

export const ControlPlaneView: React.FC<ControlPlaneViewProps> = ({
  estate,
  adapters,
  onSyncAdapter,
  onNavigateToDevicesByTag,
  onNavigateToDevicesByOs,
  onNavigateToAutomation,
}) => {
  const [chartRange, setChartRange] = useState<RangeKey>('7D');
  const [integrationRange, setIntegrationRange] = useState<'NOW' | RangeKey>('NOW');
  const [adapterFilter, setAdapterFilter] = useState<AdapterFilterMode>('All');
  const [osFilter, setOsFilter] = useState<'All' | OsFamily>('All');
  const [selectedAdapter, setSelectedAdapter] = useState<IntegrationAdapter | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const rangeBoost = useMemo(() => {
    if (integrationRange === 'NOW') return 0;
    if (integrationRange === '7D') return -1;
    if (integrationRange === '1M') return -3;
    if (integrationRange === '3M') return -5;
    return -7;
  }, [integrationRange]);

  const filteredAdapters = useMemo(() => {
    return adapters.filter((a) => {
      if (osFilter !== 'All' && !a.osSupport.includes(osFilter)) return false;
      if (adapterFilter === 'Health Status') return a.featuredHealth;
      if (adapterFilter === 'Connectors') return !a.featuredHealth;
      if (adapterFilter === 'Needs Attention') {
        return a.status === 'degraded' || a.status === 'warning' || (a.healthPercent !== null && a.healthPercent < 70);
      }
      return true;
    });
  }, [adapters, osFilter, adapterFilter]);

  const featuredAdapters = filteredAdapters.filter((a) => a.featuredHealth);
  const connectorAdapters = filteredAdapters.filter((a) => !a.featuredHealth);

  const handleSync = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSyncingId(id);
    try {
      await onSyncAdapter(id);
      if (selectedAdapter?.id === id) {
        const updated = adapters.find((a) => a.id === id);
        if (updated) setSelectedAdapter(updated);
      }
    } finally {
      setSyncingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top 4 Summary Cards matching reference layout */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Estate Summary */}
        <div className="ops-card rounded-xl p-5 flex flex-col justify-between min-h-[250px] overflow-hidden">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold tracking-wider uppercase text-slate-400">
                Estate Summary · {estate.dataMode}
              </h2>
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                {estate.reportingRatePct}% reporting
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="text-3xl font-bold tracking-tight text-white tabular-nums">
                {estate.totalDevices.toLocaleString()}
              </span>
              <span className="text-xs font-medium text-cyan-400 tabular-nums">
                ↑ {estate.growthDelta}
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-400 mt-0.5 tabular-nums">
              Simulated Fleet ({estate.seededSampleDevices} seeded samples)
            </p>

            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
              {estate.osBreakdown.slice(0, 4).map((item) => (
                <button
                  key={item.os}
                  type="button"
                  onClick={() => onNavigateToDevicesByOs(item.os)}
                  className="hover:text-cyan-300 transition-colors tabular-nums whitespace-nowrap"
                >
                  {item.os} {item.count.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          <div className="-mx-5 -mb-5 mt-2">
            <EstateGlobeSvg />
          </div>
        </div>

        {/* 2. Actions Summary */}
        <div className="ops-card rounded-xl p-5 flex flex-col justify-between min-h-[250px]">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold tracking-wider uppercase text-slate-400">
              Actions Summary · SIMULATED
            </h2>
            <button
              type="button"
              onClick={onNavigateToAutomation}
              className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0"
            >
              View Playbooks →
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 divide-x divide-white/[0.07] flex-1">
            <div className="pr-4 flex flex-col justify-between py-1">
              <div className="text-xs font-medium text-cyan-300">Continuous</div>
              <div className="space-y-2.5 mt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Total Jobs</span>
                  <span className="font-mono tabular-nums text-slate-100 font-semibold">
                    {estate.actionsContinuous.totalJobs}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Unresolved</span>
                  <span className="font-mono tabular-nums text-slate-100 font-semibold">
                    {estate.actionsContinuous.unresolvedDevices.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Demo Rate</span>
                  <span className="font-mono tabular-nums text-emerald-400 font-semibold">
                    {estate.actionsContinuous.successRate}%
                  </span>
                </div>
              </div>
            </div>

            <div className="pl-4 flex flex-col justify-between py-1">
              <div className="text-xs font-medium text-indigo-300">One-Time</div>
              <div className="space-y-2.5 mt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Total Jobs</span>
                  <span className="font-mono tabular-nums text-slate-100 font-semibold">
                    {estate.actionsOneTime.totalJobs}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Due Soon</span>
                  <span className="font-mono tabular-nums text-slate-100 font-semibold">
                    {estate.actionsOneTime.dueSoon}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Progress</span>
                  <span className="font-mono tabular-nums text-cyan-300 font-semibold">
                    {estate.actionsOneTime.progress}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
            <span>MTTD {estate.mttdMinutes}m · MTTR {estate.mttrMinutes}m</span>
            <span>Prototype Simulation Mode</span>
          </div>
        </div>

        {/* 3. Tag Coverage Map */}
        <div className="ops-card rounded-xl p-5 flex flex-col justify-between min-h-[250px]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[11px] font-semibold tracking-wider uppercase text-slate-400">
              Tag Coverage Map
            </h2>
            <span className="text-[11px] text-slate-400">Click tile to filter fleet</span>
          </div>

          <TagCoverageTreemap
            nodes={estate.tagCoverage}
            onSelectTag={onNavigateToDevicesByTag}
          />

          <div className="mt-3 pt-3 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
            <span>Inventory Coverage {estate.inventoryCoveragePct}%</span>
            <span>6 Active Segments</span>
          </div>
        </div>

        {/* 4. Overall Control Health */}
        <div className="ops-card rounded-xl p-5 flex flex-col justify-between min-h-[250px]">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[11px] font-semibold tracking-wider uppercase text-slate-400">
              Overall Control Health
            </h2>
            <div className="flex items-center gap-1">
              {(['7D', '1M', '3M', '1Y'] as RangeKey[]).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => setChartRange(range)}
                  className={`px-2 py-0.5 text-[11px] font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
                    chartRange === range
                      ? 'bg-slate-700/80 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>

          <OverallHealthChart series={estate.healthSeriesByRange[chartRange]} />
        </div>
      </section>

      {/* Integration Control Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.07] pb-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xs font-semibold tracking-wider uppercase text-slate-200">
              Integration Control
            </h2>
            <span className="text-slate-600" aria-hidden="true">·</span>

            <div className="flex items-center gap-1 bg-slate-900/80 border border-white/[0.07] rounded-lg p-0.5">
              {(['All', 'Health Status', 'Connectors', 'Needs Attention'] as AdapterFilterMode[]).map(
                (mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setAdapterFilter(mode)}
                    className={`px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      adapterFilter === mode
                        ? 'bg-slate-800 text-cyan-300 font-medium'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode}
                  </button>
                )
              )}
            </div>

            <select
              aria-label="Filter adapters by operating system"
              value={osFilter}
              onChange={(e) => setOsFilter(e.target.value as 'All' | OsFamily)}
              className="bg-slate-900/90 border border-white/[0.08] rounded-lg px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-400"
            >
              <option value="All">All Platforms</option>
              <option value="Windows">Windows</option>
              <option value="Linux">Linux</option>
              <option value="macOS">macOS</option>
              <option value="iOS">iOS</option>
              <option value="Android">Android</option>
              <option value="Cloud VM">Cloud VM</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              {(['NOW', '7D', '1M', '3M', '1Y'] as const).map((win) => (
                <button
                  key={win}
                  type="button"
                  onClick={() => setIntegrationRange(win)}
                  className={`px-2 py-1 text-[11px] font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
                    integrationRange === win
                      ? 'bg-slate-800 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {win}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Featured Health Adapters with Concentric Ring Gauges */}
        {featuredAdapters.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featuredAdapters.map((adapter) => {
              const displayPct = Math.max(
                10,
                Math.min(100, (adapter.healthPercent ?? 0) + rangeBoost)
              );
              const isHealthy = displayPct >= 70;
              const isWarning = displayPct >= 50 && displayPct < 70;
              const rings: [number, number, number] = [
                Math.max(10, Math.min(100, adapter.ringBreakdown[0] + rangeBoost)),
                Math.max(10, Math.min(100, adapter.ringBreakdown[1] + rangeBoost)),
                Math.max(10, Math.min(100, adapter.ringBreakdown[2] + rangeBoost)),
              ];

              return (
                <div
                  key={adapter.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedAdapter(adapter)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedAdapter(adapter);
                    }
                  }}
                  className="ops-card-interactive rounded-xl p-5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100 leading-tight">
                        {adapter.name}
                      </h3>
                      <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-400">
                        {adapter.healthyCount.toLocaleString()} / {adapter.totalCount.toLocaleString()} · {adapter.osSupport.slice(0, 3).join('/')}
                      </p>
                    </div>
                    {adapter.trendDelta !== null && (
                      <span className="inline-flex items-center gap-0.5 text-xs font-mono tabular-nums text-emerald-400 shrink-0">
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        {adapter.trendDelta}%
                      </span>
                    )}
                  </div>

                  <div className="mt-5 flex items-end justify-between gap-3">
                    <div>
                      <div className="text-3xl font-bold tracking-tight text-white tabular-nums">
                        {displayPct}%
                      </div>
                      <div
                        className={`mt-0.5 text-xs font-medium ${
                          isHealthy
                            ? 'text-emerald-400'
                            : isWarning
                            ? 'text-amber-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {isHealthy ? 'Healthy' : isWarning ? 'Needs Review' : 'Degraded'}
                      </div>
                    </div>

                    <ConcentricRingGauge rings={rings} size={64} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Directory, Discovery & ITSM Connectors Row */}
        {connectorAdapters.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {connectorAdapters.map((adapter) => (
              <div
                key={adapter.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedAdapter(adapter)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedAdapter(adapter);
                  }
                }}
                className="ops-card-interactive rounded-xl p-4 cursor-pointer flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">{adapter.name}</h3>
                    <p className="mt-1 text-xs font-mono tabular-nums text-emerald-400">
                      {adapter.healthyCount.toLocaleString()} synced
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Sync ${adapter.name}`}
                    onClick={(e) => handleSync(adapter.id, e)}
                    className="p-1.5 rounded-md text-slate-400 hover:text-cyan-300 hover:bg-white/[0.05] transition-colors"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncingId === adapter.id ? 'animate-spin text-cyan-400' : ''}`}
                    />
                  </button>
                </div>

                <div className="mt-3 pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-[11px] font-mono text-slate-400">
                  <span>{adapter.adapterVersion}</span>
                  <span>{adapter.latencyMs}ms</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {filteredAdapters.length === 0 && (
          <div className="ops-card rounded-xl p-8 text-center">
            <p className="text-sm text-slate-300">No integration adapters match the selected filters.</p>
            <button
              type="button"
              onClick={() => {
                setAdapterFilter('All');
                setOsFilter('All');
              }}
              className="mt-3 px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors"
            >
              Reset Filters
            </button>
          </div>
        )}
      </section>

      {/* Adapter Detail Drawer */}
      {selectedAdapter && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#0e131d] border-l border-white/[0.08] h-full p-6 overflow-y-auto flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-cyan-400">
                    {selectedAdapter.apiContract} · {selectedAdapter.adapterVersion}
                  </p>
                  <h3 className="mt-1 text-xl font-bold text-white">{selectedAdapter.name}</h3>
                  <p className="mt-1 text-xs text-slate-400">{selectedAdapter.vendor}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAdapter(null)}
                  aria-label="Close adapter details"
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                {selectedAdapter.description}
              </p>

              <div className="grid grid-cols-2 gap-3 border-y border-white/[0.07] py-4 text-xs">
                <div>
                  <span className="text-slate-400">Covered Endpoints</span>
                  <div className="mt-1 text-base font-mono font-semibold text-white tabular-nums">
                    {selectedAdapter.healthyCount.toLocaleString()} / {selectedAdapter.totalCount.toLocaleString()}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">HA Region & Latency</span>
                  <div className="mt-1 text-base font-mono font-semibold text-cyan-300 tabular-nums">
                    {selectedAdapter.cloudRegion} · {selectedAdapter.latencyMs}ms
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Supported Operating Systems
                </h4>
                <div className="flex flex-wrap gap-2 text-xs text-slate-200">
                  {selectedAdapter.osSupport.map((os) => (
                    <span
                      key={os}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.04] border border-white/[0.07]"
                    >
                      <Server className="w-3 h-3 text-cyan-400" />
                      {os}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Versioned Adapter Capabilities
                </h4>
                <ul className="space-y-2 text-xs text-slate-300">
                  {selectedAdapter.capabilities.map((cap) => (
                    <li key={cap} className="flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{cap}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {selectedAdapter.status === 'degraded' && (
                <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>
                    Health ratio is below 50% threshold. Review correlated incident telemetry in Proactive Incidents or run AI root-cause diagnosis.
                  </span>
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-white/[0.07] flex items-center justify-between gap-3">
              <div className="text-[11px] font-mono text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 inline mr-1 text-emerald-400" />
                Decoupled Core Adapter
              </div>
              <button
                type="button"
                disabled={syncingId === selectedAdapter.id}
                onClick={() => handleSync(selectedAdapter.id)}
                className="px-4 py-2 text-xs font-medium bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg transition-colors inline-flex items-center gap-2 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingId === selectedAdapter.id ? 'animate-spin' : ''}`} />
                {syncingId === selectedAdapter.id ? 'Syncing Telemetry...' : 'Trigger Adapter Sync'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
