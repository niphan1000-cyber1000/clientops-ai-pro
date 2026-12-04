import React from 'react';

interface ConcentricRingGaugeProps {
  rings: [number, number, number];
  size?: number;
}

export const ConcentricRingGauge: React.FC<ConcentricRingGaugeProps> = ({
  rings,
  size = 64,
}) => {
  const center = size / 2;
  const ringConfigs = [
    { radius: 26, stroke: '#22d3ee', value: rings[0] },
    { radius: 20, stroke: '#10b981', value: rings[1] },
    { radius: 14, stroke: '#818cf8', value: rings[2] },
  ];

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0"
      aria-hidden="true"
    >
      {ringConfigs.map((ring, idx) => {
        const circumference = 2 * Math.PI * ring.radius;
        const clamped = Math.max(0, Math.min(100, ring.value));
        const offset = circumference - (clamped / 100) * circumference;

        return (
          <g key={idx}>
            <circle
              cx={center}
              cy={center}
              r={ring.radius}
              fill="none"
              stroke="rgba(255, 255, 255, 0.08)"
              strokeWidth={3.5}
            />
            <circle
              cx={center}
              cy={center}
              r={ring.radius}
              fill="none"
              stroke={ring.stroke}
              strokeWidth={3.5}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              transform={`rotate(-90 ${center} ${center})`}
              style={{
                transition: 'stroke-dashoffset 400ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
          </g>
        );
      })}
    </svg>
  );
};
