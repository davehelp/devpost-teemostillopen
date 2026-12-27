import type { WinRateSnapshot } from "@/lib/types";

export function WinRateSparkline({
  points,
  activeStep,
  onHover,
}: {
  points: WinRateSnapshot[];
  activeStep: number;
  onHover?: (step: number) => void;
}) {
  const width = 640;
  const height = 148;
  const padX = 28;
  const padY = 16;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const values = points.map((point) => point.blueWinRate);
  const min = Math.min(...values, 0.5);
  const max = Math.max(...values, 0.5);
  const span = Math.max(0.08, max - min);
  const floor = Math.max(0.05, min - span * 0.35);
  const ceil = Math.min(0.95, max + span * 0.35);
  const range = Math.max(0.08, ceil - floor);

  const coords = points.map((point, index) => {
    const x = padX + (index / Math.max(1, points.length - 1)) * innerW;
    const y = padY + (1 - (point.blueWinRate - floor) / range) * innerH;
    return { x, y, point };
  });

  const line = coords.map((coord, index) => `${index === 0 ? "M" : "L"} ${coord.x} ${coord.y}`).join(" ");
  const area = `${line} L ${coords[coords.length - 1]?.x ?? padX} ${height - padY} L ${padX} ${height - padY} Z`;

  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Blue win-rate momentum across the 20-step draft">
      <defs>
        <linearGradient id="sparkFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[floor, (floor + ceil) / 2, ceil].map((tick) => {
        const y = padY + (1 - (tick - floor) / range) * innerH;
        return (
          <g key={tick}>
            <line x1={padX} x2={width - padX} y1={y} y2={y} stroke="rgba(148,163,184,0.18)" />
            <text x={2} y={y + 3} className="spark-tick">
              {Math.round(tick * 100)}
            </text>
          </g>
        );
      })}
      <path d={area} fill="url(#sparkFill)" />
      <path d={line} fill="none" stroke="#38bdf8" strokeWidth="2.5" />
      {coords.map((coord) => (
        <circle
          key={coord.point.step}
          cx={coord.x}
          cy={coord.y}
          r={coord.point.step === activeStep ? 5.5 : 3.2}
          fill={coord.point.step === activeStep ? "#f8fafc" : "#7dd3fc"}
          stroke="#0b1220"
          strokeWidth="1.5"
          onMouseEnter={() => onHover?.(coord.point.step)}
        >
          <title>
            Step {coord.point.step}: Blue {(coord.point.blueWinRate * 100).toFixed(1)}% · {coord.point.label}
          </title>
        </circle>
      ))}
    </svg>
  );
}
