import { useTheme } from "@emotion/react";

type MeterChartProps = {
  p1Samples: number[];
  p2Samples: number[];
  height?: number;
  p1Color?: string;
  p2Color?: string;
};

export function MeterChart({
  p1Samples,
  p2Samples,
  height = 56,
  p1Color,
  p2Color,
}: MeterChartProps) {
  const { colors } = useTheme();
  const W = 400;
  const H = height;
  const PAD = 4;

  const cumulative = (samples: number[]) => {
    let total = 0;
    return samples.map((v) => (total += v));
  };

  const p1Cum = cumulative(p1Samples);
  const p2Cum = cumulative(p2Samples);

  if (p1Cum.length < 2 && p2Cum.length < 2) return null;

  const maxVal = Math.max(...p1Cum, ...p2Cum, 1);
  const totalPoints = Math.max(p1Cum.length, p2Cum.length, 2);

  const toPoints = (data: number[]) =>
    data
      .map((v, i) => {
        const x = PAD + (i / (totalPoints - 1)) * (W - PAD * 2);
        const y = H - PAD - (v / maxVal) * (H - PAD * 2);
        return `${x},${y}`;
      })
      .join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height }}>
      {p2Cum.length >= 2 && (
        <polyline
          points={toPoints(p2Cum)}
          fill="none"
          stroke={p2Color ?? colors.muted}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.6"
        />
      )}
      {p1Cum.length >= 2 && (
        <polyline
          points={toPoints(p1Cum)}
          fill="none"
          stroke={p1Color ?? colors.accent}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
