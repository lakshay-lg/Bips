import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CreditCard, ShieldCheck, Sparkles, TrendingUp } from "lucide-react";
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
    <div className="page-shell" style={{ maxWidth: 1120, paddingTop: 34 }}>
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <span className="pill pill-emerald">
            <ShieldCheck size={12} /> Deterministic Math + Audited Lineage
          </span>
          <span className="pill pill-sky">
            <Sparkles size={12} /> {aiStatus?.displayName || "Gemini 4 Hydrogen"}
          </span>
        </div>

        <h1 style={{ fontSize: "clamp(28px, 4vw, 38px)", fontWeight: 700, letterSpacing: "-0.025em", lineHeight: 1.15, marginBottom: 8 }}>
          Choose Your Bips Workspace
        </h1>
        <p style={{ fontSize: 14, color: "var(--text-secondary)", maxWidth: 720, lineHeight: 1.6 }}>
          Two focused financial intelligence workspaces built on one principle: deterministic code owns every
          number, cap, and accounting rule, while Gemini handles unstructured documents, quotes, and tool-called research.
          Switch anytime from the top bar.
        </p>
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
            gap: 18,
          }}
        >
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: "var(--emerald-dim)",
                  border: "1px solid var(--emerald-border)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--emerald)",
                }}
              >
                <CreditCard size={20} />
              </div>
              <span className="pill pill-emerald mono">US $ · IN ₹</span>
            </div>

            <div className="eyebrow" style={{ color: "var(--emerald)", marginBottom: 4 }}>
              WORKSPACE 01 · CONSUMER CREDIT
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Bips Credit</h2>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 16 }}>
              Audit card spend across billing cycles, split monthly bonus caps deterministically, ingest PDF/Excel/CSV/receipt statements, and query a tool-calling agent.
            </p>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
              {["Cap-Splitting Engine", "PDF / Excel / PNG Ingest", "What-If Simulator", "Tool-Calling Agent"].map((tag) => (
                <span key={tag} className="pill">{tag}</span>
              ))}
            </div>

            {creditSummary && (
              <div className="panel-raised" style={{ padding: "12px 14px", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                <div>
                  <div className="eyebrow" style={{ fontSize: 10 }}>Audited</div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>
                    {formatCurrency(creditSummary.totalSpend, market)}
                  </div>
                </div>
                <div>
                  <div className="eyebrow" style={{ fontSize: 10 }}>Yield</div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "var(--emerald)" }}>
                    {formatBps(creditSummary.actualYieldBps)}
                  </div>
                </div>
                <div>
                  <div className="eyebrow" style={{ fontSize: 10 }}>Leakage</div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "var(--rose)" }}>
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
            borderColor: "rgba(56, 189, 248, 0.28)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            gap: 18,
          }}
        >
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 10,
                  background: "var(--sky-dim)",
                  border: "1px solid rgba(56, 189, 248, 0.28)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--sky)",
                }}
              >
                <TrendingUp size={20} />
              </div>
              <span className="pill pill-sky mono">NSE · 2,635 STOCKS</span>
            </div>

            <div className="eyebrow" style={{ color: "var(--sky)", marginBottom: 4 }}>
              WORKSPACE 02 · PUBLIC EQUITIES (FINN)
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Bips Equities</h2>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 16 }}>
              Track 20 NSE holdings across filings and unusual price/volume moves, audit management guidance word-for-word in the Promise Ledger, and generate grounded IC briefs.
            </p>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
              {["Filing Triage Brief", "Earnings Promise Ledger", "2,635-Stock Research", "Anomaly Thresholds"].map((tag) => (
                <span key={tag} className="pill">{tag}</span>
              ))}
            </div>

            <div className="panel-raised" style={{ padding: "12px 14px", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              <div>
                <div className="eyebrow" style={{ fontSize: 10 }}>Holdings</div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>20 NSE</div>
              </div>
              <div>
                <div className="eyebrow" style={{ fontSize: 10 }}>30d Filings</div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "var(--sky)" }}>
                  {eqBrief ? eqBrief.counts?.total : "100"}
                </div>
              </div>
              <div>
                <div className="eyebrow" style={{ fontSize: 10 }}>Attention</div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "var(--amber)" }}>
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
              borderColor: "rgba(56, 189, 248, 0.38)",
              background: "rgba(56, 189, 248, 0.12)",
              color: "#E0F2FE",
              fontWeight: 700,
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
