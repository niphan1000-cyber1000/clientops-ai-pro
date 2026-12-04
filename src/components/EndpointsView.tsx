import React, { useMemo, useState } from 'react';
import {
  Search,
  Laptop,
  Server,
  Smartphone,
  Cloud,
  X,
  AlertTriangle,
  Shield,
} from 'lucide-react';
import type { EndpointAsset, OsFamily } from '../types/clientops';

interface EndpointsViewProps {
  devices: EndpointAsset[];
  initialOsFilter?: string;
  initialTagFilter?: string;
  onAskAiAboutDevice: (device: EndpointAsset) => void;
}

export const EndpointsView: React.FC<EndpointsViewProps> = ({
  devices,
  initialOsFilter = 'All',
  initialTagFilter = 'All',
  onAskAiAboutDevice,
}) => {
  const [search, setSearch] = useState('');
  const [osFilter, setOsFilter] = useState<string>(initialOsFilter);
  const [tagFilter, setTagFilter] = useState<string>(initialTagFilter);
  const [selectedDevice, setSelectedDevice] = useState<EndpointAsset | null>(null);

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((d) => {
      if (osFilter !== 'All' && d.osFamily !== osFilter) return false;
      if (tagFilter !== 'All' && d.locationTag.toLowerCase() !== tagFilter.toLowerCase()) return false;
      if (q) {
        return (
          d.hostname.toLowerCase().includes(q) ||
          d.assignedUser.toLowerCase().includes(q) ||
          d.department.toLowerCase().includes(q) ||
          d.osVersion.toLowerCase().includes(q) ||
          d.serialNumber.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [devices, search, osFilter, tagFilter]);

  const getOsIcon = (os: OsFamily) => {
    if (os === 'iOS' || os === 'Android') return <Smartphone className="w-3.5 h-3.5 text-purple-400" />;
    if (os === 'Cloud VM') return <Cloud className="w-3.5 h-3.5 text-emerald-400" />;
    if (os === 'Linux') return <Server className="w-3.5 h-3.5 text-cyan-400" />;
    return <Laptop className="w-3.5 h-3.5 text-blue-400" />;
  };

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="ops-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hostname, user, serial, OS..."
              className="w-full bg-slate-900/90 border border-white/[0.08] rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-400"
            />
          </div>

          <select
            aria-label="Filter by OS"
            value={osFilter}
            onChange={(e) => setOsFilter(e.target.value)}
            className="bg-slate-900/90 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-400"
          >
            <option value="All">All Operating Systems</option>
            <option value="Windows">Windows</option>
            <option value="macOS">macOS</option>
            <option value="Linux">Linux</option>
            <option value="iOS">iOS</option>
            <option value="Android">Android</option>
            <option value="Cloud VM">Cloud VM</option>
          </select>

          <select
            aria-label="Filter by tag segment"
            value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)}
            className="bg-slate-900/90 border border-white/[0.08] rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-400"
          >
            <option value="All">All Tag Segments</option>
            <option value="End-User">End-User</option>
            <option value="Mac">Mac</option>
            <option value="Japan">Japan</option>
            <option value="Server">Server</option>
            <option value="Spain">Spain</option>
            <option value="BYOD">BYOD</option>
          </select>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-400">
          Showing {filteredDevices.length} of {devices.length} representative telemetry nodes
        </div>
      </div>

      {/* Multi-OS Fleet Inventory Table */}
      <div className="ops-card rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-wider text-slate-400 bg-white/[0.015]">
                <th className="py-3 px-4 font-semibold">Endpoint</th>
                <th className="py-3 px-4 font-semibold">Platform & OS</th>
                <th className="py-3 px-4 font-semibold">Assigned User / Dept</th>
                <th className="py-3 px-4 font-semibold">State</th>
                <th className="py-3 px-4 font-semibold text-right">CPU / RAM / Disk</th>
                <th className="py-3 px-4 font-semibold">Security Posture</th>
                <th className="py-3 px-4 font-semibold text-right">Risk Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-xs">
              {filteredDevices.map((d) => (
                <tr
                  key={d.id}
                  onClick={() => setSelectedDevice(d)}
                  className="hover:bg-white/[0.03] cursor-pointer transition-colors"
                >
                  <td className="py-3 px-4">
                    <div className="font-mono font-semibold text-slate-100">{d.hostname}</div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {d.serialNumber} · {d.locationTag}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2 text-slate-200">
                      {getOsIcon(d.osFamily)}
                      <span>{d.osVersion}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {d.ownership} · {d.architecture}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-slate-200">{d.assignedUser}</div>
                    <div className="text-[11px] text-slate-400">{d.department}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div
                      className={`font-medium ${
                        d.status === 'Online'
                          ? 'text-emerald-400'
                          : d.status === 'Degraded'
                          ? 'text-amber-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {d.status}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">{d.lastCheckIn}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">
                    {d.cpuPct}% / {d.ramPct}% /{' '}
                    <span className={d.diskPct >= 85 ? 'text-amber-400 font-semibold' : ''}>
                      {d.diskPct}%
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div
                      className={
                        d.complianceState === 'Compliant'
                          ? 'text-emerald-400 font-medium'
                          : d.complianceState === 'Grace Period'
                          ? 'text-amber-400 font-medium'
                          : 'text-rose-400 font-medium'
                      }
                    >
                      {d.complianceState}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      EDR {d.edrStatus} · {d.diskEncrypted ? 'Encrypted' : 'Unencrypted'} · {d.missingPatches} patches
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    <span
                      className={`font-semibold ${
                        d.predictiveRiskScore >= 70
                          ? 'text-rose-400'
                          : d.predictiveRiskScore >= 40
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {d.predictiveRiskScore}/100
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredDevices.length === 0 && (
          <div className="p-8 text-center">
            <p className="text-sm text-slate-300">No endpoints match the current filter.</p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setOsFilter('All');
                setTagFilter('All');
              }}
              className="mt-3 px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg"
            >
              Reset Device Filters
            </button>
          </div>
        )}
      </div>

      {/* Endpoint Inspector Drawer */}
      {selectedDevice && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-[#0e131d] border-l border-white/[0.08] h-full p-6 overflow-y-auto flex flex-col justify-between">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-cyan-400">
                    {selectedDevice.id} · {selectedDevice.serialNumber}
                  </p>
                  <h3 className="mt-1 text-xl font-bold font-mono text-white">
                    {selectedDevice.hostname}
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    {selectedDevice.osVersion} · {selectedDevice.architecture}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDevice(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {selectedDevice.predictiveSignal && (
                <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-amber-300">Proactive Risk Signal</div>
                    <p className="mt-0.5">{selectedDevice.predictiveSignal}</p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3 border-y border-white/[0.07] py-4 text-xs">
                <div>
                  <span className="text-slate-400">CPU Load</span>
                  <div className="mt-1 text-lg font-mono font-semibold text-white tabular-nums">
                    {selectedDevice.cpuPct}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Memory</span>
                  <div className="mt-1 text-lg font-mono font-semibold text-white tabular-nums">
                    {selectedDevice.ramPct}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-400">Disk Usage</span>
                  <div className="mt-1 text-lg font-mono font-semibold text-white tabular-nums">
                    {selectedDevice.diskPct}%
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
                  <span className="text-slate-400">Assigned User</span>
                  <span className="text-slate-100">{selectedDevice.assignedUser} ({selectedDevice.department})</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
                  <span className="text-slate-400">Lifecycle & Warranty</span>
                  <span className="text-slate-100 font-mono">{selectedDevice.lifecycleStage} · {selectedDevice.warrantyExpires}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
                  <span className="text-slate-400">Antivirus / EDR</span>
                  <span className="text-emerald-400 font-medium">{selectedDevice.edrStatus}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
                  <span className="text-slate-400">Firewall / Disk Encryption</span>
                  <span className="text-slate-100">
                    {selectedDevice.firewallEnabled ? 'Firewall On' : 'Firewall Off'} ·{' '}
                    {selectedDevice.diskEncrypted ? 'Encrypted' : 'Unencrypted'}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-400">Correlated Adapters</span>
                  <span className="text-cyan-300 text-right">{selectedDevice.managedByAdapters.join(' · ')}</span>
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-white/[0.07] flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-400 inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-cyan-400" />
                Read-Only Telemetry View
              </span>
              <button
                type="button"
                onClick={() => {
                  const target = selectedDevice;
                  setSelectedDevice(null);
                  onAskAiAboutDevice(target);
                }}
                className="px-4 py-2 text-xs font-medium bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Analyze Device with AI
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
