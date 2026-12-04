import React from 'react';
import type { TagCoverageNode } from '../../types/clientops';

interface TagCoverageTreemapProps {
  nodes: TagCoverageNode[];
  onSelectTag: (tagLabel: string) => void;
}

export const TagCoverageTreemap: React.FC<TagCoverageTreemapProps> = ({
  nodes,
  onSelectTag,
}) => {
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const endUser = byId['end-user'];
  const mac = byId['mac'];
  const japan = byId['japan'];
  const server = byId['server'];
  const spain = byId['spain'];
  const byod = byId['byod'];

  const renderTile = (node: TagCoverageNode | undefined, className: string) => {
    if (!node) return null;
    return (
      <button
        type="button"
        onClick={() => onSelectTag(node.label)}
        title={`${node.label}: ${node.count.toLocaleString()} devices (${node.healthPct}% healthy)`}
        className={`group relative flex flex-col justify-between rounded-md p-2 text-left transition-transform duration-150 hover:scale-[1.015] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${className}`}
        style={{
          backgroundColor: node.bgTint,
          border: `1px solid ${node.accentColor}66`,
        }}
      >
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-100 whitespace-nowrap truncate">
          <span
            className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: node.accentColor }}
          />
          {node.label}
        </span>
        <span className="text-[10px] font-mono tabular-nums text-slate-300/80">
          {node.count.toLocaleString()} · {node.healthPct}%
        </span>
      </button>
    );
  };

  return (
    <div className="grid grid-cols-12 grid-rows-6 gap-1.5 h-36">
      {renderTile(endUser, 'col-span-5 row-span-3')}
      {renderTile(mac, 'col-span-3 row-span-3')}
      {renderTile(byod, 'col-span-4 row-span-2')}
      {renderTile(spain, 'col-span-4 row-span-4')}
      {renderTile(japan, 'col-span-4 row-span-3')}
      {renderTile(server, 'col-span-4 row-span-3')}
    </div>
  );
};
