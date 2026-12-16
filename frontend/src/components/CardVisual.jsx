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
        width: compact ? 132 : 178,
        height: compact ? 82 : 110,
        borderRadius: compact ? 10 : 12,
        background: bg,
        border: "1px solid rgba(255,255,255,0.12)",
        padding: compact ? "10px 12px" : "13px 15px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        position: "relative",
        overflow: "hidden",
        flexShrink: 0,
        boxShadow: "0 10px 26px rgba(0,0,0,0.45)",
      }}
    >
      <div
        style={{
          position: "absolute",
          right: -24,
          top: -24,
          width: 84,
          height: 84,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(255,255,255,0.11), transparent 70%)",
        }}
      />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span
          className="mono"
          style={{
            fontSize: 9,
            letterSpacing: "0.1em",
            color: "rgba(255,255,255,0.55)",
            textTransform: "uppercase",
          }}
        >
          {issuer || "BIPS"}
        </span>
        <span
          className="mono"
          style={{
            fontSize: 9,
            fontWeight: 700,
            color: "rgba(255,255,255,0.7)",
            letterSpacing: "0.06em",
          }}
        >
          {network.toUpperCase()}
        </span>
      </div>

      <div>
        <div
          style={{
            fontSize: compact ? 11 : 13,
            fontWeight: 700,
            color: "#F8FAFC",
            lineHeight: 1.2,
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
            fontSize: 9,
            color: "rgba(255,255,255,0.42)",
            marginTop: 3,
            letterSpacing: "0.08em",
          }}
        >
          •••• {(1000 + (hash % 8999)).toString()}
        </div>
      </div>
    </div>
  );
}
