import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Calculator, FileCheck2, FileSpreadsheet } from "lucide-react";
import { MiniSparkline } from "../components/Charts";
import { useApp } from "../context/AppContext";
import { formatBps, formatCurrency } from "../utils/format";

export default function WorkspaceLauncher() {
  const { analyzeData, market } = useApp();
  const [eqBrief, setEqBrief] = useState(null);
  const [eqAlerts, setEqAlerts] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([
      fetch("/api/equities/brief?hours=720").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/equities/alerts").then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([b, a]) => {
        setEqBrief(b);
        setEqAlerts(a?.results || []);
      })
      .catch(() => {});
  }, []);

  const creditSummary = analyzeData?.summary;
  const trendValues = useMemo(
    () => (analyzeData?.monthlyTrend || []).map((m) => m.actualReward),
    [analyzeData]
  );

  const breadth = useMemo(() => {
    let up = 0;
    let flat = 0;
    let down = 0;
    for (const r of eqAlerts) {
      if (r.move_pct > 0.35) up += 1;
      else if (r.move_pct < -0.35) down += 1;
      else flat += 1;
    }
    const total = Math.max(1, up + flat + down);
    return {
      up,
      flat,
      down,
      total: up + flat + down,
      upPct: (up / total) * 100,
      flatPct: (flat / total) * 100,
      downPct: (down / total) * 100,
    };
  }, [eqAlerts]);

  const attentionCount = eqBrief
    ? (eqBrief.counts?.high || 0) + (eqBrief.moves_in_window ? (eqBrief.moves?.length || 0) : 0)
    : null;

  const effPct = creditSummary ? Math.round(creditSummary.efficiencyPct || 0) : 0;

  return (
    <div style={{ position: "relative" }}>
      {/* Subtle architectural dot backdrop behind masthead */}
      <div
        aria-hidden="true"
        className="hero-dot-bg"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 260,
          pointerEvents: "none",
        }}
      />

      <div className="page-shell" style={{ maxWidth: 1160, paddingTop: 28, paddingBottom: 40, position: "relative" }}>
        {/* Editorial Masthead */}
        <div
          style={{
            marginBottom: 22,
            paddingBottom: 18,
            borderBottom: "1px solid var(--border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            flexWrap: "wrap",
            gap: 18,
          }}
        >
          <div style={{ maxWidth: 720 }}>
            <div className="eyebrow mono" style={{ marginBottom: 10 }}>
              TWO LEDGERS · DETERMINISTIC MATH · ZERO ESTIMATES
            </div>
            <h1
              className="display-title"
              style={{
                fontSize: "clamp(34px, 5vw, 54px)",
                lineHeight: 1.06,
                marginBottom: 12,
              }}
            >
              Every basis point,{" "}
              <span className="display-italic" style={{ color: "#D6DCE5" }}>
                accounted for.
              </span>
            </h1>
            <p style={{ fontSize: 16, color: "var(--text-secondary)", lineHeight: 1.6, maxWidth: 640 }}>
              Two focused financial workspaces on one verifiable core: deterministic code computes every
              cap split, yield, and filing ratio, while Gemini handles unstructured statements, PDFs, and citations.
            </p>
          </div>
        </div>

        {/* Unified Split Broadsheet Workspace Selector */}
        <div className="ledger-split">
          {/* Column 01: Bips Credit */}
          <div className="ledger-col ledger-col-emerald">
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 18,
                  gap: 10,
                }}
              >
                <span className="eyebrow mono" style={{ color: "var(--emerald)" }}>
                  01 / Consumer Credit
                </span>
                <span className="pill pill-emerald mono">US $ · IN ₹</span>
              </div>

              <h2 className="display-title" style={{ fontSize: 32, lineHeight: 1.12, marginBottom: 10 }}>
                Bips Credit
              </h2>
              <p style={{ fontSize: 15, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 22 }}>
                Audit card spend across billing cycles, split monthly bonus caps deterministically,
                ingest PDF, Excel, CSV, or receipt statements, and inspect every routing formula.
              </p>

              {/* Live Capture Ratio Preview */}
              <div className="panel-raised" style={{ padding: "16px 18px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, gap: 10 }}>
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 2 }}>Capture Efficiency</div>
                    <div className="mono" style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                      <strong style={{ color: "var(--emerald)" }}>{effPct}%</strong> captured ·{" "}
                      <strong style={{ color: "var(--rose)" }}>{Math.max(0, 100 - effPct)}%</strong> uncaptured
                    </div>
                  </div>
                  <MiniSparkline values={trendValues} width={86} height={28} color="#34D399" id="launcher-credit-spark" />
                </div>

                {/* Proportional Captured vs Hatched Leakage Bar */}
                <div
                  style={{
                    height: 8,
                    borderRadius: 4,
                    overflow: "hidden",
                    display: "flex",
                    background: "rgba(255, 255, 255, 0.06)",
                    marginBottom: 16,
                  }}
                >
                  <div
                    style={{
                      width: `${effPct}%`,
                      background: "linear-gradient(90deg, #10B981, #34D399)",
                    }}
                  />
                  <div
                    style={{
                      flex: 1,
                      backgroundImage:
                        "repeating-linear-gradient(45deg, rgba(244,63,94,0.52) 0px, rgba(244,63,94,0.52) 3px, rgba(244,63,94,0.16) 3px, rgba(244,63,94,0.16) 6px)",
                    }}
                  />
                </div>

                {creditSummary && (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                      gap: 10,
                      paddingTop: 12,
                      borderTop: "1px solid var(--border)",
                    }}
                  >
                    <div>
                      <div className="eyebrow" style={{ marginBottom: 2 }}>Audited</div>
                      <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>
                        {formatCurrency(creditSummary.totalSpend, market)}
                      </div>
                    </div>
                    <div>
                      <div className="eyebrow" style={{ marginBottom: 2 }}>Yield</div>
                      <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "var(--emerald)" }}>
                        {formatBps(creditSummary.actualYieldBps)}
                      </div>
                    </div>
                    <div>
                      <div className="eyebrow" style={{ marginBottom: 2 }}>Leakage</div>
                      <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "var(--rose)" }}>
                        {formatCurrency(creditSummary.missedSavings, market)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              className="btn-primary"
              style={{ width: "100%", padding: "12px 18px", justifyContent: "space-between" }}
              onClick={() => navigate("/credit")}
            >
              <span>Open Bips Credit</span>
              <ArrowRight size={16} />
            </button>
          </div>

          {/* Column 02: Bips Equities */}
          <div className="ledger-col ledger-col-sky">
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 18,
                  gap: 10,
                }}
              >
                <span className="eyebrow mono" style={{ color: "var(--sky-text)" }}>
                  02 / Public Equities (FINN)
                </span>
                <span className="pill pill-sky mono">NSE · 2,635 STOCKS</span>
              </div>

              <h2 className="display-title" style={{ fontSize: 32, lineHeight: 1.12, marginBottom: 10 }}>
                Bips Equities
              </h2>
              <p style={{ fontSize: 15, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 22 }}>
                Monitor 20 NSE holdings for material filings and volume-verified price breaks, compare
                management guidance word-for-word against reported results, and generate grounded IC briefs.
              </p>

              {/* Live Session Breadth Preview */}
              <div className="panel-raised" style={{ padding: "16px 18px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, gap: 10 }}>
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 2 }}>Session Breadth</div>
                    <div className="mono" style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                      <strong style={{ color: "var(--emerald)" }}>{breadth.up} up</strong> ·{" "}
                      <span>{breadth.flat} flat</span> ·{" "}
                      <strong style={{ color: "var(--rose)" }}>{breadth.down} down</strong>
                    </div>
                  </div>
                  <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {eqBrief?.price_session || "Latest"}
                  </span>
                </div>

                {/* Proportional Advance / Flat / Decline Bar */}
                <div
                  style={{
                    height: 8,
                    borderRadius: 4,
                    overflow: "hidden",
                    display: "flex",
                    gap: 2,
                    background: "rgba(255, 255, 255, 0.05)",
                    marginBottom: 16,
                  }}
                >
                  <div style={{ width: `${breadth.upPct}%`, background: "#34D399" }} />
                  <div style={{ width: `${breadth.flatPct}%`, background: "#4B5563" }} />
                  <div style={{ width: `${breadth.downPct}%`, background: "#F43F5E" }} />
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                    gap: 10,
                    paddingTop: 12,
                    borderTop: "1px solid var(--border)",
                  }}
                >
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 2 }}>Holdings</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>20 NSE</div>
                  </div>
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 2 }}>30d Filings</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "var(--sky-text)" }}>
                      {eqBrief ? eqBrief.counts?.total : "—"}
                    </div>
                  </div>
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 2 }}>Attention</div>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "var(--amber)" }}>
                      {attentionCount ?? "—"}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <button
              className="btn-primary"
              style={{ width: "100%", padding: "12px 18px", justifyContent: "space-between" }}
              onClick={() => navigate("/equities")}
            >
              <span>Open Bips Equities</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>

        {/* Architectural Colophon Strip */}
        <div
          className="grid-3"
          style={{
            marginTop: 20,
            paddingTop: 18,
            borderTop: "1px solid var(--border)",
            gap: 20,
          }}
        >
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <Calculator size={17} color="var(--emerald)" style={{ marginTop: 3, flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 3 }}>Deterministic Engine</div>
              <p style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.55 }}>
                Every cap split, exclusion, and valuation ratio runs in audited Node.js — never guessed by a model.
              </p>
            </div>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <FileSpreadsheet size={17} color="var(--sky-text)" style={{ marginTop: 3, flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 3 }}>Multimodal Ingestion</div>
              <p style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.55 }}>
                Reconcile PDF statements, Excel workbooks, CSV exports, receipt images, and live exchange filings.
              </p>
            </div>
          </div>
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
            <FileCheck2 size={17} color="var(--amber-text)" style={{ marginTop: 3, flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 3 }}>Inspectable Lineage</div>
              <p style={{ fontSize: 14, color: "var(--text-muted)", lineHeight: 1.55 }}>
                Click any transaction for its exact math trace, or trace earnings-call guidance verbatim to transcripts.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
