import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CreditCard, TrendingUp } from "lucide-react";
import { useApp } from "../context/AppContext";
import { formatBps, formatCurrency } from "../utils/format";

export default function WorkspaceLauncher() {
  const { analyzeData, market, aiStatus } = useApp();
  const [eqBrief, setEqBrief] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetch("/api/equities/brief?hours=720")
      .then((r) => (r.ok ? r.json() : null))
      .then(setEqBrief)
      .catch(() => {});
  }, []);

  const creditSummary = analyzeData?.summary;
  const attentionCount = eqBrief
    ? (eqBrief.counts?.high || 0) + (eqBrief.moves_in_window ? (eqBrief.moves?.length || 0) : 0)
    : null;

  return (
    <div className="page-shell" style={{ maxWidth: 1120, paddingTop: 40 }}>
      <div
        style={{
          marginBottom: 28,
          paddingBottom: 22,
          borderBottom: "1px solid var(--border)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div style={{ maxWidth: 680 }}>
          <h1
            className="display-title"
            style={{
              fontSize: "clamp(30px, 4.2vw, 44px)",
              lineHeight: 1.12,
              marginBottom: 10,
            }}
          >
            Choose Your Bips Workspace
          </h1>
          <p style={{ fontSize: 15, color: "var(--text-secondary)", lineHeight: 1.6 }}>
            Two focused financial ledgers sharing one architecture: deterministic code computes every basis point,
            cap split, and valuation figure, while Gemini handles unstructured filings, statements, and web citations.
          </p>
        </div>

        <div
          className="mono"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12,
            color: "var(--text-secondary)",
            padding: "6px 10px",
            borderRadius: 6,
            border: "1px solid var(--border)",
            background: "var(--surface)",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: aiStatus?.configured ? "var(--emerald)" : "var(--sky)",
            }}
          />
          {aiStatus?.configured ? (aiStatus.displayName || "Gemini 4 Hydrogen") : "Deterministic Engine"}
        </div>
      </div>

      <div className="launcher-grid">
        {/* Workspace 1: Bips Credit */}
        <div
          className="panel"
          style={{
            padding: 24,
            borderColor: "var(--emerald-border)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 20,
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingBottom: 14,
                marginBottom: 16,
                borderBottom: "1px solid var(--border)",
              }}
            >
              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "var(--emerald)", fontSize: 13, fontWeight: 600 }}>
                <CreditCard size={16} />
                Consumer Credit
              </div>
              <span className="pill pill-emerald mono">US $ · IN ₹</span>
            </div>

            <h2 className="display-title" style={{ fontSize: 28, marginBottom: 8 }}>
              Bips Credit
            </h2>
            <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 18 }}>
              Audit card spend across billing cycles, split monthly bonus caps deterministically, ingest PDF, Excel, CSV,
              or receipt statements, and inspect every routing formula line by line.
            </p>

            {creditSummary && (
              <div
                className="panel-raised"
                style={{ padding: "14px 16px", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}
              >
                <div>
                  <div className="eyebrow" style={{ marginBottom: 3 }}>Audited</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>
                    {formatCurrency(creditSummary.totalSpend, market)}
                  </div>
                </div>
                <div>
                  <div className="eyebrow" style={{ marginBottom: 3 }}>Yield</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: "var(--emerald)" }}>
                    {formatBps(creditSummary.actualYieldBps)}
                  </div>
                </div>
                <div>
                  <div className="eyebrow" style={{ marginBottom: 3 }}>Leakage</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: "var(--rose)" }}>
                    {formatCurrency(creditSummary.missedSavings, market)}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button className="btn-primary" style={{ width: "100%", padding: "11px 16px" }} onClick={() => navigate("/credit")}>
            Open Bips Credit <ArrowRight size={15} />
          </button>
        </div>

        {/* Workspace 2: Bips Equities (FINN) */}
        <div
          className="panel"
          style={{
            padding: 24,
            borderColor: "var(--sky-border)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 20,
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingBottom: 14,
                marginBottom: 16,
                borderBottom: "1px solid var(--border)",
              }}
            >
              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, color: "var(--sky-text)", fontSize: 13, fontWeight: 600 }}>
                <TrendingUp size={16} />
                Public Equities (FINN)
              </div>
              <span className="pill pill-sky mono">NSE · 2,635 STOCKS</span>
            </div>

            <h2 className="display-title" style={{ fontSize: 28, marginBottom: 8 }}>
              Bips Equities
            </h2>
            <p style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 18 }}>
              Monitor 20 NSE holdings for material filings and volume-verified price breaks, compare management guidance
              word-for-word against reported results, and generate grounded IC briefs.
            </p>

            <div
              className="panel-raised"
              style={{ padding: "14px 16px", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}
            >
              <div>
                <div className="eyebrow" style={{ marginBottom: 3 }}>Holdings</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700 }}>20 NSE</div>
              </div>
              <div>
                <div className="eyebrow" style={{ marginBottom: 3 }}>30d Filings</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: "var(--sky-text)" }}>
                  {eqBrief ? eqBrief.counts?.total : "100"}
                </div>
              </div>
              <div>
                <div className="eyebrow" style={{ marginBottom: 3 }}>Attention</div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: "var(--amber)" }}>
                  {attentionCount ?? "—"}
                </div>
              </div>
            </div>
          </div>

          <button
            className="btn-secondary"
            style={{
              width: "100%",
              padding: "11px 16px",
              borderColor: "var(--sky-border)",
              background: "#38BDF8",
              color: "#061826",
              fontWeight: 600,
            }}
            onClick={() => navigate("/equities")}
          >
            Open Bips Equities <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
