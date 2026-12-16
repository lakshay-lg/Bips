import React from "react";
import { X, ShieldCheck, AlertTriangle, Calculator } from "lucide-react";
import { categoryLabel, formatBps, formatCurrency } from "../utils/format";

function TraceBlock({ label, trace, market, tone }) {
  if (!trace) return null;
  const accent = tone === "optimal" ? "var(--emerald)" : "var(--rose)";
  const bg = tone === "optimal" ? "var(--emerald-dim)" : "var(--rose-dim)";
  const border = tone === "optimal" ? "var(--emerald-border)" : "var(--rose-border)";

  return (
    <div
      className="panel-raised"
      style={{
        padding: 16,
        borderColor: border,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <span className="eyebrow" style={{ color: accent }}>
          {label}
        </span>
        <span className="pill mono" style={{ background: bg, borderColor: border, color: accent }}>
          {formatBps(trace.effectiveBps)}
        </span>
      </div>

      <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{trace.cardName}</div>
      <div style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 12 }}>
        Rule matched: <span style={{ color: "var(--text-primary)", fontWeight: 500 }}>{trace.matchedRule}</span>
      </div>

      <div
        className="mono"
        style={{
          padding: "10px 12px",
          borderRadius: 8,
          background: "var(--bg)",
          border: "1px solid var(--border)",
          fontSize: 13,
          color: "var(--text-primary)",
          marginBottom: trace.capApplied ? 12 : 0,
          wordBreak: "break-word",
        }}
      >
        {trace.formula}
      </div>

      {trace.capApplied && (
        <div style={{ marginTop: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
            <span style={{ color: "var(--text-secondary)" }}>{trace.capApplied.label}</span>
            <span className="mono" style={{ color: "var(--amber)" }}>
              {formatCurrency(trace.capApplied.newSpend, market)} / {formatCurrency(trace.capApplied.capLimit, market)} (
              {trace.capApplied.utilizationPct}%)
            </span>
          </div>
          <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
            <div
              style={{
                width: `${trace.capApplied.utilizationPct}%`,
                height: "100%",
                background:
                  trace.capApplied.status === "CAP_EXHAUSTED"
                    ? "var(--rose)"
                    : trace.capApplied.status === "PARTIAL_CAP"
                    ? "var(--amber)"
                    : "var(--emerald)",
              }}
            />
          </div>
          {trace.capApplied.overflowSpend > 0 && (
            <div style={{ fontSize: 13, color: "var(--amber)", marginTop: 6 }}>
              Split execution: {formatCurrency(trace.capApplied.eligibleSpend, market)} at bonus rate +{" "}
              {formatCurrency(trace.capApplied.overflowSpend, market)} overflow at {trace.capApplied.fallbackRate}%.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function AuditDrawer({ txn, market, onClose }) {
  if (!txn) return null;

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 350,
          background: "rgba(0,0,0,0.6)",
          backdropFilter: "blur(3px)",
        }}
      />
      <aside
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          width: "min(480px, 100vw)",
          zIndex: 400,
          background: "var(--surface)",
          borderLeft: "1px solid var(--border-strong)",
          display: "flex",
          flexDirection: "column",
          boxShadow: "-24px 0 60px rgba(0,0,0,0.6)",
        }}
      >
        <div
          style={{
            padding: "18px 22px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: "var(--emerald-dim)",
                border: "1px solid var(--emerald-border)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--emerald)",
              }}
            >
              <Calculator size={16} />
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Calculation Audit Lineage</div>
              <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                TXN {txn.id} · {txn.date}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="btn-ghost"
            style={{ padding: 6, border: "1px solid var(--border)" }}
            aria-label="Close audit drawer"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: 22, display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="panel-raised" style={{ padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 18, fontWeight: 700 }}>{txn.merchant}</div>
                <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 2 }}>
                  {categoryLabel(txn.category)}
                </div>
              </div>
              <div className="mono" style={{ fontSize: 20, fontWeight: 700 }}>
                {formatCurrency(txn.amount, market)}
              </div>
            </div>

            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: "1px solid var(--border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              {txn.isOptimal ? (
                <span className="pill pill-emerald">
                  <ShieldCheck size={13} /> Optimal routing verified (0 bps leakage)
                </span>
              ) : (
                <span className="pill pill-rose">
                  <AlertTriangle size={13} /> Leakage: {formatCurrency(txn.missed, market)} (−{formatBps(txn.leakageBps)})
                </span>
              )}
              <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Cycle {txn.month}
              </span>
            </div>
          </div>

          <TraceBlock
            label="Actual Card Used"
            trace={txn.actualTrace}
            market={market}
            tone={txn.isOptimal ? "optimal" : "actual"}
          />

          {!txn.isOptimal && (
            <TraceBlock
              label="Deterministic Optimal Card"
              trace={txn.optimalTrace}
              market={market}
              tone="optimal"
            />
          )}

          <div
            style={{
              padding: "12px 14px",
              borderRadius: 8,
              background: "rgba(255,255,255,0.02)",
              border: "1px solid var(--border)",
              fontSize: 14,
              color: "var(--text-secondary)",
              lineHeight: 1.6,
            }}
          >
            <strong style={{ color: "var(--text-primary)" }}>Deterministic Verification:</strong> All reward math,
            merchant partner overrides, category exclusions, and monthly cycle cap splits are computed in Node.js — never
            estimated by an LLM.
          </div>
        </div>
      </aside>
    </>
  );
}
