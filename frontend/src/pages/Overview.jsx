import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, ArrowUpRight, Bot, ShieldAlert, Upload } from "lucide-react";
import { CaptureGauge, ChartTooltip, MiniSparkline, SegmentedMeter } from "../components/Charts";
import { useApp } from "../context/AppContext";
import { categoryLabel, formatBps, formatCurrency } from "../utils/format";

const LEAK_SWATCHES = ["#F43F5E", "#FB7185", "#FDA4AF", "#F59E0B", "#94A3B8", "#6B7280"];

export default function Overview() {
  const { analyzeData, market, loading, error, refreshAll, setInspectedTxn, setIngestOpen } = useApp();
  const [chartMode, setChartMode] = useState("rewards"); // "rewards" | "yield"
  const [hoveredCat, setHoveredCat] = useState(null);
  const navigate = useNavigate();

  const spendSpark = useMemo(
    () => (analyzeData?.monthlyTrend || []).map((m) => m.spend),
    [analyzeData]
  );

  if (loading && !analyzeData) {
    return (
      <div className="page-shell" style={{ display: "flex", justifyContent: "center", paddingTop: 90 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, color: "var(--text-secondary)" }}>
          <div
            style={{
              width: 20,
              height: 20,
              border: "2px solid var(--border-strong)",
              borderTopColor: "var(--emerald)",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }}
          />
          Running deterministic portfolio audit…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-shell">
        <div className="panel" style={{ padding: 24, borderColor: "var(--rose-border)" }}>
          <div style={{ color: "var(--rose)", fontWeight: 600, marginBottom: 10 }}>{error}</div>
          <button className="btn-primary" onClick={() => refreshAll(market)}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!analyzeData) return null;

  const { summary, monthlyTrend, byCategory, cardUtilization, topMissedTransactions } = analyzeData;
  const topCats = (byCategory || []).slice(0, 6);
  const maxCatMissed = Math.max(...topCats.map((c) => c.missed), 1);
  const totalCatMissed = Math.max(
    topCats.reduce((s, c) => s + (c.missed || 0), 0),
    0.01
  );
  const activeCaps = (cardUtilization || []).flatMap((cu) =>
    (cu.caps || []).map((cap) => ({ ...cap, cardName: cu.name }))
  );
  const activeMilestones = (cardUtilization || []).filter((cu) => cu.milestone);

  return (
    <div className="page-shell" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Editorial Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 14 }}>
        <div>
          <div className="eyebrow mono" style={{ color: "var(--emerald)", marginBottom: 5 }}>
            CREDIT AUDIT · {summary.dateRange ? `${summary.dateRange.start} → ${summary.dateRange.end}` : "LIVE"}
          </div>
          <h1 className="display-title" style={{ fontSize: "clamp(28px, 3.4vw, 38px)", lineHeight: 1.08 }}>
            Yield &amp; Leakage{" "}
            <span className="display-italic" style={{ color: "#D6DCE5" }}>
              Telemetry
            </span>
          </h1>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="btn-secondary" onClick={() => setIngestOpen(true)}>
            <Upload size={14} /> Import Statement
          </button>
          <button className="btn-primary" onClick={() => navigate("/credit/agent")}>
            <Bot size={14} /> Ask Bips Agent
          </button>
        </div>
      </div>

      {/* Unified Architectural KPI Strip */}
      <div className="kpi-strip">
        {/* 1. Audited Spend */}
        <div className="kpi-cell">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span className="eyebrow">Audited Spend</span>
            <span className="pill mono">{summary.transactionCount} txns</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 10, marginBottom: 6 }}>
            <div className="mono" style={{ fontSize: 27, fontWeight: 700, lineHeight: 1.05, color: "var(--text-primary)" }}>
              {formatCurrency(summary.totalSpend, market)}
            </div>
            <MiniSparkline values={spendSpark} width={64} height={26} color="#95A0B0" id="kpi-spend-spark" />
          </div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            {summary.momSpendDeltaPct !== null
              ? `${summary.momSpendDeltaPct >= 0 ? "+" : ""}${summary.momSpendDeltaPct}% vs prior month`
              : `${summary.distinctMonths} billing cycle(s)`}
          </div>
        </div>

        {/* 2. Rewards Captured + Radial Efficiency Gauge */}
        <div className="kpi-cell">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span className="eyebrow">Rewards Captured</span>
            <span className="pill pill-emerald mono">{formatBps(summary.actualYieldBps)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <div className="mono" style={{ fontSize: 27, fontWeight: 700, lineHeight: 1.05, color: "var(--emerald)" }}>
              {formatCurrency(summary.totalActualReward, market)}
            </div>
            <CaptureGauge pct={summary.efficiencyPct} size={46} stroke={4} color="#34D399" />
          </div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            {summary.efficiencyPct}% capture efficiency
          </div>
        </div>

        {/* 3. Optimal Potential */}
        <div className="kpi-cell">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span className="eyebrow">Optimal Potential</span>
            <span className="pill pill-amber mono">{formatBps(summary.optimalYieldBps)}</span>
          </div>
          <div className="mono" style={{ fontSize: 27, fontWeight: 700, lineHeight: 1.05, color: "var(--text-primary)", marginBottom: 6 }}>
            {formatCurrency(summary.totalOptimalReward, market)}
          </div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            Max yield with owned cards
          </div>
        </div>

        {/* 4. Missed Leakage */}
        <div className="kpi-cell">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <span className="eyebrow">Missed Leakage</span>
            <span className="pill pill-rose mono">−{formatBps(summary.leakageBps)}</span>
          </div>
          <div className="mono" style={{ fontSize: 27, fontWeight: 700, lineHeight: 1.05, color: "var(--rose)", marginBottom: 6 }}>
            {formatCurrency(summary.missedSavings, market)}
          </div>
          <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            {formatCurrency(summary.annualizedLeakage, market)}/yr annualized drag
          </div>
        </div>
      </div>

      {/* Main Analytics Row */}
      <div className="grid-main-side">
        {/* Flagship ComposedChart */}
        <div className="panel" style={{ padding: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>
                {chartMode === "rewards" ? "Monthly Rewards & Capture Rate" : "Spend Volume & Basis-Point Spread"}
              </div>
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
                {chartMode === "rewards"
                  ? "Captured rewards vs uncaptured hatched leakage with efficiency % overlay"
                  : "Monthly card spend overlaid with actual vs optimal effective yield"}
              </div>
            </div>

            <div className="seg-group" role="group" aria-label="Chart mode">
              <button
                className={`seg-btn ${chartMode === "rewards" ? "active-emerald" : ""}`}
                onClick={() => setChartMode("rewards")}
              >
                Rewards &amp; Eff %
              </button>
              <button
                className={`seg-btn ${chartMode === "yield" ? "active-emerald" : ""}`}
                onClick={() => setChartMode("yield")}
              >
                Spend &amp; bps
              </button>
            </div>
          </div>

          {/* Crisp inline legend */}
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12, color: "var(--text-secondary)", marginBottom: 10 }}>
            {chartMode === "rewards" ? (
              <>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: "linear-gradient(180deg, #10B981, #047857)", border: "1px solid #34D399" }} />
                  Captured
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      border: "1px solid #FB7185",
                      backgroundImage:
                        "repeating-linear-gradient(45deg, rgba(244,63,94,0.65) 0 2px, rgba(244,63,94,0.16) 2px 4px)",
                    }}
                  />
                  Uncaptured Leakage
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 14, height: 2, borderTop: "2px dashed #F3F4F6" }} />
                  Capture Efficiency (%)
                </span>
              </>
            ) : (
              <>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 2, background: "rgba(92,200,255,0.34)", border: "1px solid rgba(92,200,255,0.55)" }} />
                  Spend
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 14, height: 2, background: "#34D399" }} />
                  Actual Yield (bps)
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 14, height: 2, borderTop: "2px dashed #FBBF24" }} />
                  Optimal Yield (bps)
                </span>
              </>
            )}
          </div>

          <div style={{ width: "100%", height: 264 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyTrend} margin={{ top: 10, right: 6, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="capturedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#047857" stopOpacity={0.42} />
                  </linearGradient>
                  <pattern id="leakageHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect width="8" height="8" fill="rgba(244, 63, 94, 0.14)" />
                    <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(251, 113, 133, 0.65)" strokeWidth="2.4" />
                  </pattern>
                  <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#5CC8FF" stopOpacity={0.40} />
                    <stop offset="100%" stopColor="#5CC8FF" stopOpacity={0.08} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="3 4" stroke="rgba(255,255,255,0.065)" vertical={false} />
                <XAxis dataKey="label" stroke="#95A0B0" fontSize={12} tickLine={false} axisLine={{ stroke: "rgba(255,255,255,0.09)" }} dy={6} />

                {chartMode === "rewards" ? (
                  <>
                    <YAxis
                      yAxisId="left"
                      stroke="#95A0B0"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => formatCurrency(v, market)}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 100]}
                      stroke="#95A0B0"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${v}%`}
                      width={44}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.025)" }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload;
                        return (
                          <ChartTooltip
                            title={`${d.label} · ${d.txnCount} txns`}
                            rows={[
                              { label: "Captured", value: formatCurrency(d.actualReward, market), color: "#34D399", valueColor: "#34D399" },
                              { label: "Missed Leakage", value: formatCurrency(d.missed, market), color: "rgba(244,63,94,0.5)", border: "1px solid #FB7185", valueColor: "#FDA4AF" },
                              { label: "Optimal Total", value: formatCurrency(d.optimalReward, market) },
                              { label: "Capture Rate", value: `${d.efficiencyPct}%`, color: "#F3F4F6", round: true },
                            ]}
                            footer={`Spend ${formatCurrency(d.spend, market)} · ${formatBps(d.actualYieldBps)}`}
                          />
                        );
                      }}
                    />
                    <Bar yAxisId="left" dataKey="actualReward" stackId="a" fill="url(#capturedGrad)" stroke="#34D399" strokeWidth={0.8} barSize={50} radius={[0, 0, 3, 3]} />
                    <Bar yAxisId="left" dataKey="missed" stackId="a" fill="url(#leakageHatch)" stroke="#FB7185" strokeWidth={1} barSize={50} radius={[4, 4, 0, 0]} />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="efficiencyPct"
                      stroke="#F3F4F6"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      isAnimationActive={false}
                      dot={{ r: 4.5, fill: "#101216", stroke: "#F3F4F6", strokeWidth: 2 }}
                      activeDot={{ r: 6, fill: "#34D399", stroke: "#08090C", strokeWidth: 2 }}
                    />
                  </>
                ) : (
                  <>
                    <YAxis
                      yAxisId="left"
                      stroke="#95A0B0"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => formatCurrency(v, market)}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      stroke="#95A0B0"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${v}`}
                      width={40}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.025)" }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload;
                        return (
                          <ChartTooltip
                            title={`${d.label} · ${d.txnCount} txns`}
                            rows={[
                              { label: "Total Spend", value: formatCurrency(d.spend, market), color: "rgba(92,200,255,0.45)", border: "1px solid #5CC8FF" },
                              { label: "Actual Yield", value: formatBps(d.actualYieldBps), color: "#34D399", round: true, valueColor: "#34D399" },
                              { label: "Optimal Yield", value: formatBps(d.optimalYieldBps), color: "#FBBF24", round: true, valueColor: "#FCD34D" },
                              { label: "Leakage Spread", value: `−${Math.max(0, d.optimalYieldBps - d.actualYieldBps)} bps`, valueColor: "#FDA4AF" },
                            ]}
                            footer={`Captured ${formatCurrency(d.actualReward, market)} of ${formatCurrency(d.optimalReward, market)}`}
                          />
                        );
                      }}
                    />
                    <Bar yAxisId="left" dataKey="spend" fill="url(#spendGrad)" stroke="rgba(92,200,255,0.5)" strokeWidth={0.9} barSize={50} radius={[4, 4, 0, 0]} />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="optimalYieldBps"
                      stroke="#FBBF24"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      isAnimationActive={false}
                      dot={{ r: 4, fill: "#101216", stroke: "#FBBF24", strokeWidth: 2 }}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="actualYieldBps"
                      stroke="#34D399"
                      strokeWidth={2.3}
                      isAnimationActive={false}
                      dot={{ r: 4.5, fill: "#101216", stroke: "#34D399", strokeWidth: 2 }}
                      activeDot={{ r: 6, fill: "#34D399", stroke: "#08090C", strokeWidth: 2 }}
                    />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Cohesive Leakage Attribution Panel */}
        <div className="panel" style={{ padding: 22, display: "flex", flexDirection: "column" }}>
          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>Leakage Attribution</div>
            <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
              Share of missed rewards by category · click to filter ledger
            </div>
          </div>

          {/* Proportional segmented leakage bar */}
          <div
            style={{
              height: 10,
              borderRadius: 5,
              overflow: "hidden",
              display: "flex",
              gap: 2,
              background: "rgba(255,255,255,0.05)",
              marginBottom: 16,
            }}
          >
            {topCats
              .filter((c) => c.missed > 0)
              .map((cat, idx) => {
                const share = (cat.missed / totalCatMissed) * 100;
                const dimmed = hoveredCat && hoveredCat !== cat.category;
                return (
                  <div
                    key={cat.category}
                    title={`${categoryLabel(cat.category)}: ${Math.round(share)}% of leakage`}
                    style={{
                      width: `${Math.max(share, 2)}%`,
                      background: LEAK_SWATCHES[idx % LEAK_SWATCHES.length],
                      opacity: dimmed ? 0.25 : 1,
                      transition: "opacity 0.16s ease",
                    }}
                  />
                );
              })}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
            {topCats.map((cat, idx) => {
              const barColor = cat.missed > 0 ? LEAK_SWATCHES[idx % LEAK_SWATCHES.length] : "#34D399";
              const pct = Math.max(4, (cat.missed / maxCatMissed) * 100);
              const share = Math.round((cat.missed / totalCatMissed) * 100);
              return (
                <button
                  key={cat.category}
                  className="cat-row"
                  onMouseEnter={() => setHoveredCat(cat.category)}
                  onMouseLeave={() => setHoveredCat(null)}
                  onClick={() => navigate(`/credit/ledger?category=${cat.category}`)}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 6 }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                      <span style={{ width: 7, height: 7, borderRadius: 2, background: barColor, flexShrink: 0 }} />
                      <span style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {categoryLabel(cat.category)}
                      </span>
                      <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {formatCurrency(cat.spend, market)}
                      </span>
                    </div>
                    <span className="mono" style={{ fontSize: 13, color: cat.missed > 0 ? "var(--rose)" : "var(--emerald)", fontWeight: 600, whiteSpace: "nowrap" }}>
                      {cat.missed > 0 ? `−${formatCurrency(cat.missed, market)} · ${share}%` : "Optimal"}
                    </span>
                  </div>
                  <div style={{ height: 5, borderRadius: 3, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%",
                        width: `${cat.missed > 0 ? pct : 0}%`,
                        background: barColor,
                        borderRadius: 3,
                        transition: "width 0.3s ease",
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Top Missed Table + Cap Watchlist */}
      <div className="grid-main-side">
        {/* Top Missed Table (Low-chrome routing flow) */}
        <div className="panel" style={{ padding: 22, overflow: "hidden" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 10 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>Top Missed Opportunities</div>
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
                Select any row to open its deterministic calculation trace
              </div>
            </div>
            <button className="btn-secondary" style={{ fontSize: 13, padding: "6px 12px" }} onClick={() => navigate("/credit/ledger?filter=missed")}>
              View All <ArrowUpRight size={13} />
            </button>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                  <th className="eyebrow" style={{ padding: "8px 8px 10px 0" }}>Merchant</th>
                  <th className="eyebrow" style={{ padding: "8px" }}>Amount</th>
                  <th className="eyebrow" style={{ padding: "8px" }}>Routing Shift</th>
                  <th className="eyebrow" style={{ padding: "8px 0 10px 8px", textAlign: "right" }}>Leakage</th>
                </tr>
              </thead>
              <tbody>
                {(topMissedTransactions || []).slice(0, 6).map((t) => (
                  <tr
                    key={t.id}
                    className="table-row-hover"
                    onClick={() => setInspectedTxn(t)}
                    style={{ borderBottom: "1px solid var(--border)", cursor: "pointer" }}
                  >
                    <td style={{ padding: "12px 8px 12px 0" }}>
                      <div style={{ fontWeight: 600 }}>{t.merchant}</div>
                      <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                        {t.date}
                      </div>
                    </td>
                    <td className="mono" style={{ padding: "12px 8px", color: "var(--text-secondary)", whiteSpace: "nowrap" }}>
                      {formatCurrency(t.amount, market)}
                    </td>
                    <td style={{ padding: "12px 8px" }}>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 7, flexWrap: "wrap", fontSize: 13 }}>
                        <span style={{ color: "var(--text-muted)" }}>{t.cardUsed}</span>
                        <ArrowRight size={13} color="var(--text-muted)" aria-hidden="true" />
                        <span style={{ color: "var(--emerald)", fontWeight: 600 }}>{t.optimalCard}</span>
                      </div>
                    </td>
                    <td className="mono" style={{ padding: "12px 0 12px 8px", textAlign: "right", fontWeight: 700, color: "var(--rose)", whiteSpace: "nowrap" }}>
                      +{formatCurrency(t.missed, market)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cap & Milestone Watchlist */}
        <div className="panel" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>Caps &amp; Fee-Waiver Watchlist</div>
              <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
                Cycle: {summary.latestMonthLabel}
              </div>
            </div>
            <ShieldAlert size={16} color="var(--amber)" />
          </div>

          {activeCaps.map((c) => {
            const remaining = Math.max(0, (c.limit || 0) - (c.used || 0));
            const meterColor =
              c.status === "EXHAUSTED" ? "#F43F5E" : c.status === "NEAR_CAP" ? "#FBBF24" : "#34D399";
            return (
              <div key={`${c.cardName}-${c.capId}`} className="panel-raised" style={{ padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4, gap: 8 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{c.cardName}</span>
                  <span
                    className={`pill mono ${
                      c.status === "EXHAUSTED"
                        ? "pill-rose"
                        : c.status === "NEAR_CAP"
                        ? "pill-amber"
                        : "pill-emerald"
                    }`}
                  >
                    {c.utilizationPct}%
                  </span>
                </div>
                <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 10 }}>{c.label}</div>
                <SegmentedMeter pct={c.utilizationPct} color={meterColor} height={7} />
                <div className="mono" style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--text-muted)", marginTop: 7, gap: 8 }}>
                  <span>
                    {formatCurrency(c.used, market)} / {formatCurrency(c.limit, market)}
                  </span>
                  <span style={{ color: remaining === 0 ? "var(--rose)" : "var(--text-secondary)" }}>
                    {remaining === 0 ? "Exhausted" : `${formatCurrency(remaining, market)} left`}
                  </span>
                </div>
              </div>
            );
          })}

          {activeMilestones.map((m) => (
            <div key={m.cardId} className="panel-raised" style={{ padding: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4, gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{m.name}</span>
                <span className="pill pill-sky mono">{m.milestone.progressPct}%</span>
              </div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 10 }}>
                {m.milestone.label} (worth {formatCurrency(m.milestone.bonusValue, market)})
              </div>
              <SegmentedMeter pct={m.milestone.progressPct} color="#5CC8FF" height={7} />
              <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 7 }}>
                Pace: {formatCurrency(m.milestone.annualizedSpend, market)} / {formatCurrency(m.milestone.targetAnnualSpend, market)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
