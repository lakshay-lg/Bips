import React from "react";

/**
 * Glassmorphic institutional tooltip shared across Credit and Equities charts.
 */
export function ChartTooltip({ title, rows = [], footer }) {
  return (
    <div
      style={{
        background: "rgba(16, 18, 22, 0.96)",
        border: "1px solid rgba(255, 255, 255, 0.16)",
        borderRadius: 8,
        padding: "10px 12px",
        minWidth: 185,
        boxShadow: "0 16px 40px rgba(0, 0, 0, 0.65)",
        backdropFilter: "blur(12px)",
      }}
    >
      {title && (
        <div
          className="mono"
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: "#F3F4F6",
            paddingBottom: 6,
            marginBottom: 6,
            borderBottom: "1px solid rgba(255, 255, 255, 0.09)",
          }}
        >
          {title}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        {rows.map((row, idx) => (
          <div
            key={idx}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 14,
              fontSize: 12,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "#C5CCD6" }}>
              {row.color && (
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: row.round ? "50%" : 2,
                    background: row.color,
                    border: row.border || "none",
                    flexShrink: 0,
                  }}
                />
              )}
              {row.label}
            </span>
            <span
              className="mono"
              style={{
                fontWeight: 600,
                color: row.valueColor || "#F3F4F6",
              }}
            >
              {row.value}
            </span>
          </div>
        ))}
      </div>
      {footer && (
        <div
          className="mono"
          style={{
            marginTop: 7,
            paddingTop: 6,
            borderTop: "1px solid rgba(255, 255, 255, 0.09)",
            fontSize: 12,
            color: "#95A0B0",
          }}
        >
          {footer}
        </div>
      )}
    </div>
  );
}

/**
 * Precision SVG radial efficiency ring used in KPI header strip.
 */
export function CaptureGauge({ pct = 0, size = 54, stroke = 4.5, color = "#34D399" }) {
  const clamped = Math.max(0, Math.min(100, Number(pct || 0)));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);

  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="rgba(255, 255, 255, 0.08)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div
        className="mono"
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 12,
          fontWeight: 700,
          color: "#F3F4F6",
        }}
      >
        {Math.round(clamped)}%
      </div>
    </div>
  );
}

/**
 * Crisp inline SVG area sparkline for KPI strips and Workspace previews.
 */
export function MiniSparkline({
  values = [],
  width = 88,
  height = 30,
  color = "#34D399",
  id = "spark",
}) {
  if (!values || values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const padX = 3;
  const padY = 4;
  const pts = values.map((v, i) => {
    const x = padX + (i / (values.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (v - min) / span) * (height - padY * 2);
    return [x, y];
  });
  const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${height} L${pts[0][0].toFixed(1)},${height} Z`;
  const last = pts[pts.length - 1];

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2.6" fill="#08090C" stroke={color} strokeWidth="1.75" />
    </svg>
  );
}

/**
 * Segmented precision meter with 25/50/75 tick marks for Caps & Milestones.
 */
export function SegmentedMeter({ pct = 0, color = "#34D399", height = 7 }) {
  const clamped = Math.max(0, Math.min(100, Number(pct || 0)));
  return (
    <div
      style={{
        position: "relative",
        height,
        borderRadius: 4,
        background: "rgba(255, 255, 255, 0.07)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${clamped}%`,
          background: `linear-gradient(90deg, ${color}B8, ${color})`,
          borderRadius: 4,
          transition: "width 0.35s ease",
        }}
      />
      {[25, 50, 75].map((tick) => (
        <span
          key={tick}
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${tick}%`,
            width: 1,
            background: "rgba(8, 9, 12, 0.65)",
          }}
        />
      ))}
    </div>
  );
}

/**
 * Visual Promise vs Reported range track for the Earnings Promise Ledger.
 */
export function PromiseRangeBar({ low, high, reported, verdict }) {
  if (low == null || reported == null) return null;
  const lo = Number(low);
  const hi = high != null ? Number(high) : lo;
  const rep = Number(reported);
  if ([lo, hi, rep].some((v) => Number.isNaN(v))) return null;

  const minVal = Math.min(lo, hi, rep);
  const maxVal = Math.max(lo, hi, rep);
  const pad = Math.max((maxVal - minVal) * 0.25, Math.abs(lo) * 0.08, 1);
  const domMin = minVal - pad;
  const domMax = maxVal + pad;
  const toPct = (v) => Math.max(3, Math.min(97, ((v - domMin) / (domMax - domMin)) * 100));

  const leftPct = toPct(Math.min(lo, hi));
  const rightPct = toPct(Math.max(lo, hi));
  const repPct = toPct(rep);
  const bandW = Math.max(rightPct - leftPct, 2.5);
  const repColor =
    verdict === "delivered" || verdict === "beat" || verdict === "on track"
      ? "#34D399"
      : verdict === "missed" || verdict === "behind"
      ? "#FDA4AF"
      : "#FCD34D";

  return (
    <div style={{ margin: "10px 0 12px" }}>
      <div style={{ position: "relative", height: 14, display: "flex", alignItems: "center" }}>
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 6,
            borderRadius: 99,
            background: "rgba(255, 255, 255, 0.08)",
          }}
        >
          {/* Guided band */}
          <div
            style={{
              position: "absolute",
              left: `${leftPct}%`,
              width: `${bandW}%`,
              top: 0,
              bottom: 0,
              borderRadius: 99,
              background: "rgba(92, 200, 255, 0.45)",
              border: "1px solid #7DD3FC",
            }}
          />
          {/* Reported dot */}
          <div
            style={{
              position: "absolute",
              left: `${repPct}%`,
              top: "50%",
              transform: "translate(-50%, -50%)",
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: repColor,
              border: "2px solid #08090C",
              boxShadow: `0 0 0 1px ${repColor}`,
            }}
          />
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <span style={{ width: 10, height: 5, borderRadius: 2, background: "#7DD3FC" }} /> Guided range
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: repColor }} /> Reported actual
        </span>
      </div>
    </div>
  );
}
