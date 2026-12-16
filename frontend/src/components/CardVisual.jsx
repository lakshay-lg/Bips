import React from "react";

const CARD_FINISHES = [
  {
    bg: "linear-gradient(135deg, #10241F 0%, #0A1512 52%, #132A24 100%)",
    edge: "rgba(52, 211, 153, 0.28)",
    chip: "#D6C5A3",
  },
  {
    bg: "linear-gradient(135deg, #151F33 0%, #0B101C 52%, #1A2740 100%)",
    edge: "rgba(92, 200, 255, 0.28)",
    chip: "#CBD5E1",
  },
  {
    bg: "linear-gradient(135deg, #271E16 0%, #130E0A 52%, #2F241A 100%)",
    edge: "rgba(251, 191, 36, 0.28)",
    chip: "#E2C792",
  },
  {
    bg: "linear-gradient(135deg, #211B2E 0%, #100D18 52%, #29213B 100%)",
    edge: "rgba(165, 180, 252, 0.28)",
    chip: "#D4D4D8",
  },
  {
    bg: "linear-gradient(135deg, #1A2026 0%, #0E1115 52%, #232B33 100%)",
    edge: "rgba(255, 255, 255, 0.22)",
    chip: "#CBD5E1",
  },
];

export default function CardVisual({ name = "Card", network = "Visa", issuer = "", compact = false }) {
  const hash = [...name].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const finish = CARD_FINISHES[hash % CARD_FINISHES.length];

  return (
    <div
      style={{
        width: compact ? 164 : 220,
        height: compact ? 102 : 136,
        borderRadius: compact ? 9 : 11,
        background: finish.bg,
        border: `1px solid ${finish.edge}`,
        boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 10px 24px rgba(0, 0, 0, 0.45)",
        padding: compact ? "10px 12px" : "14px 16px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        position: "relative",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      {/* Subtle brushed diagonal sheen */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "repeating-linear-gradient(115deg, rgba(255,255,255,0.018) 0px, rgba(255,255,255,0.018) 1px, transparent 1px, transparent 4px)",
          pointerEvents: "none",
        }}
      />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, position: "relative" }}>
        <span
          className="mono"
          style={{
            fontSize: 12,
            letterSpacing: "0.05em",
            color: "rgba(248, 250, 252, 0.84)",
            textTransform: "uppercase",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {issuer || "BIPS"}
        </span>
        {/* Minimalist EMV metallic chip */}
        <svg width={compact ? 22 : 26} height={compact ? 16 : 19} viewBox="0 0 26 19" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
          <rect x="0.75" y="0.75" width="24.5" height="17.5" rx="3" stroke={finish.chip} strokeOpacity="0.65" strokeWidth="1.1" fill={finish.chip} fillOpacity="0.14" />
          <line x1="8.5" y1="1" x2="8.5" y2="18" stroke={finish.chip} strokeOpacity="0.45" strokeWidth="0.9" />
          <line x1="17.5" y1="1" x2="17.5" y2="18" stroke={finish.chip} strokeOpacity="0.45" strokeWidth="0.9" />
          <line x1="1" y1="9.5" x2="25" y2="9.5" stroke={finish.chip} strokeOpacity="0.45" strokeWidth="0.9" />
        </svg>
      </div>

      <div style={{ position: "relative" }}>
        <div
          style={{
            fontSize: compact ? 12 : 14,
            fontWeight: 600,
            color: "#F8FAFC",
            lineHeight: 1.25,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {name}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: 4,
            gap: 6,
          }}
        >
          <span
            className="mono"
            style={{
              fontSize: 12,
              color: "rgba(248, 250, 252, 0.80)",
              letterSpacing: "0.06em",
            }}
          >
            •••• {(1000 + (hash % 8999)).toString()}
          </span>
          <span
            className="mono"
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "rgba(248, 250, 252, 0.88)",
              letterSpacing: "0.04em",
            }}
          >
            {network.slice(0, 4).toUpperCase()}
          </span>
        </div>
      </div>
    </div>
  );
}
