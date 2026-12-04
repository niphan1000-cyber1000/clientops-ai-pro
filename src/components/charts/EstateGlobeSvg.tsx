import React from 'react';

export const EstateGlobeSvg: React.FC = () => {
  const dots: Array<{ cx: number; cy: number; r: number; opacity: number }> = [];
  const centerX = 110;
  const centerY = 92;
  const radius = 82;

  for (let lat = -70; lat <= 75; lat += 11) {
    const phi = (lat * Math.PI) / 180;
    const ringRadius = Math.cos(phi) * radius;
    const y = centerY + Math.sin(phi) * radius * 0.85;
    const count = Math.max(4, Math.round((ringRadius / radius) * 20));
    for (let i = 0; i < count; i++) {
      const theta = ((i / count) * 2 - 1) * Math.PI * 0.55;
      const x = centerX + Math.sin(theta) * ringRadius;
      const z = Math.cos(theta) * Math.cos(phi);
      if (z > 0.05 && y < 108) {
        dots.push({
          cx: Number(x.toFixed(1)),
          cy: Number(y.toFixed(1)),
          r: z > 0.65 ? 1.35 : 0.95,
          opacity: Number((0.18 + z * 0.52).toFixed(2)),
        });
      }
    }
  }

  return (
    <svg
      viewBox="0 0 220 96"
      className="w-full h-24 overflow-hidden select-none pointer-events-none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="globeGlow" cx="50%" cy="85%" r="60%">
          <stop offset="0%" stopColor="rgba(56, 189, 248, 0.22)" />
          <stop offset="100%" stopColor="rgba(56, 189, 248, 0)" />
        </radialGradient>
      </defs>
      <ellipse cx="110" cy="94" rx="92" ry="44" fill="url(#globeGlow)" />
      {dots.map((d, idx) => (
        <circle
          key={idx}
          cx={d.cx}
          cy={d.cy}
          r={d.r}
          fill={idx % 7 === 0 ? '#22d3ee' : '#94a3b8'}
          fillOpacity={d.opacity}
        />
      ))}
    </svg>
  );
};
