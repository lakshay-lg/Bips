import React from "react";

const CARD_THEMES = [
  "linear-gradient(135deg, #132A24 0%, #091512 100%)",
  "linear-gradient(135deg, #18233A 0%, #0D1321 100%)",
  "linear-gradient(135deg, #2B1F14 0%, #150F09 100%)",
  "linear-gradient(135deg, #231B36 0%, #110D1C 100%)",
  "linear-gradient(135deg, #1B2730 0%, #0E151B 100%)",
];

export default function CardVisual({ name = "Card", network = "Visa", issuer = "", compact = false }) {
  const hash = [...name].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const bg = CARD_THEMES[hash % CARD_THEMES.length];

  return (
    <div
      style={{
        width: compact ? 156 : 204,
        height: compact ? 96 : 124,
        borderRadius: compact ? 8 : 10,
        background: bg,
        border: "1px solid rgba(255,255,255,0.14)",
        padding: compact ? "10px 12px" : "13px 15px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        position: "relative",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <span
          className="mono"
          style={{
            fontSize: 12,
            letterSpacing: "0.06em",
            color: "rgba(248, 250, 252, 0.80)",
            textTransform: "uppercase",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {issuer || "BIPS"}
        </span>
        <span
          className="mono"
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: "rgba(248, 250, 252, 0.88)",
            letterSpacing: "0.04em",
            flexShrink: 0,
          }}
        >
          {network.toUpperCase()}
        </span>
      </div>

      <div>
        <div
          style={{
            fontSize: compact ? 12 : 14,
            fontWeight: 700,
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
          className="mono"
          style={{
            fontSize: 12,
            color: "rgba(248, 250, 252, 0.80)",
            marginTop: 4,
            letterSpacing: "0.06em",
          }}
        >
          •••• {(1000 + (hash % 8999)).toString()}
        </div>
      </div>
    </div>
  );
}
