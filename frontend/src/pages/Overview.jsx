import React from "react";
import { useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Bot, ShieldAlert, Upload } from "lucide-react";
import { useApp } from "../context/AppContext";
import { categoryColor, categoryLabel, formatBps, formatCurrency } from "../utils/format";

function KPICard({ label, value, badge, sub, tone = "default" }) {
  const valueColor =
    tone === "emerald"
      ? "var(--emerald)"
      : tone === "amber"
      ? "var(--amber)"
      : tone === "rose"
      ? "var(--rose)"
      : "var(--text-primary)";

  return (
    <div className="panel" style={{ padding: "18px 20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <span className="eyebrow">{label}</span>
        {badge && (
          <span
            className={`pill mono ${
              tone === "emerald"
                ? "pill-emerald"
                : tone === "rose"
                ? "pill-rose"
                : tone === "amber"
                ? "pill-amber"
                : ""
            }`}
          >
            {badge}
          </span>
        )}
      </div>
      <div className="mono" style={{ fontSize: 28, fontWeight: 700, color: valueColor, lineHeight: 1.1, marginBottom: 6 }}>
        {value}
      </div>
      <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{sub}</div>
    </div>
  );
}

export default function Overview() {
  const { analyzeData, market, loading, error, refreshAll, setInspectedTxn, setIngestOpen } = useApp();
  const navigate = useNavigate();

  if (loading && !analyzeData) {
    return (
      <div className="page-shell" style={{ display: "flex", justifyContent: "center", paddingTop: 90 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, color: "var(--text-secondary)" }}>
          <div
            style={{
              width: 22,
              height: 22,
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
  const maxCatMissed = Math.max(...(byCategory || []).map((c) => c.missed), 1);
  const activeCaps = (cardUtilization || []).flatMap((cu) =>
    (cu.caps || []).map((cap) => ({ ...cap, cardName: cu.name }))
  );
  const activeMilestones = (cardUtilization || []).filter((cu) => cu.milestone);

  return (
    <div className="page-shell" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div className="eyebrow" style={{ color: "var(--emerald)", marginBottom: 6 }}>
            PORTFOLIO AUDIT · {summary.dateRange ? `${summary.dateRange.start} → ${summary.dateRange.end}` : "LIVE"}
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.1 }}>
            Yield &amp; Leakage Telemetry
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

      {/* KPI Row */}
      <div className="kpi-grid">
        <KPICard
          label="Audited Spend"
          value={formatCurrency(summary.totalSpend, market)}
          badge={`${summary.transactionCount} txns`}
          sub={
            summary.momSpendDeltaPct !== null
              ? `${summary.momSpendDeltaPct >= 0 ? "+" : ""}${summary.momSpendDeltaPct}% vs prior month`
              : `${summary.distinctMonths} billing cycle(s)`
          }
        />
        <KPICard
          label="Rewards Captured"
          value={formatCurrency(summary.totalActualReward, market)}
          badge={formatBps(summary.actualYieldBps)}
          sub={`${summary.efficiencyPct}% portfolio capture efficiency`}
          tone="emerald"
        />
        <KPICard
          label="Optimal Potential"
          value={formatCurrency(summary.totalOptimalReward, market)}
          badge={formatBps(summary.optimalYieldBps)}
          sub="Max yield with current owned cards"
          tone="amber"
        />
        <KPICard
          label="Missed Leakage"
          value={formatCurrency(summary.missedSavings, market)}
          badge={`−${formatBps(summary.leakageBps)}`}
          sub={`${formatCurrency(summary.annualizedLeakage, market)}/yr annualized drag`}
          tone="rose"
        />
      </div>

      {/* Chart + Category Leakage */}
      <div className="grid-main-side">
        {/* Monthly Trend */}
        <div className="panel" style={{ padding: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Monthly Rewards Captured vs Leakage</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Chronological cap-aware attribution across billing cycles
              </div>
            </div>
            <div style={{ display: "flex", gap: 12, fontSize: 11, color: "var(--text-secondary)" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: "#10B981" }} /> Captured
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: "#FB7185" }} /> Leakage
              </span>
            </div>
          </div>

          <div style={{ width: "100%", height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrend} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                <XAxis dataKey="label" stroke="#64748B" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#64748B"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => formatCurrency(v, market)}
                />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.03)" }}
                  contentStyle={{
                    background: "#171A21",
                    border: "1px solid rgba(255,255,255,0.14)",
                    borderRadius: 10,
                    fontSize: 12,
                  }}
                  formatter={(value, name) => [
                    formatCurrency(value, market),
                    name === "actualReward" ? "Captured" : "Missed Leakage",
                  ]}
                />
                <Bar dataKey="actualReward" stackId="a" fill="#10B981" radius={[0, 0, 4, 4]} />
                <Bar dataKey="missed" stackId="a" fill="#FB7185" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Leakage by Category */}
        <div className="panel" style={{ padding: 20 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Leakage by Category</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>Click any category to filter ledger</div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
            {(byCategory || []).slice(0, 6).map((cat) => {
              const color = categoryColor(cat.category);
              const pct = Math.max(4, (cat.missed / maxCatMissed) * 100);
              return (
                <button
                  key={cat.category}
                  onClick={() => navigate(`/credit/ledger?category=${cat.category}`)}
                  style={{
                    background: "none",
                    border: "none",
                    textAlign: "left",
                    padding: 0,
                    color: "inherit",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
                    <span style={{ fontWeight: 600 }}>{categoryLabel(cat.category)}</span>
                    <span className="mono" style={{ color: cat.missed > 0 ? "var(--rose)" : "var(--emerald)", fontWeight: 600 }}>
                      {cat.missed > 0 ? `−${formatCurrency(cat.missed, market)} (${cat.leakageBps} bps)` : "Optimal"}
                    </span>
                  </div>
                  <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
                    <div
                      style={{
                        height: "100%",
                        width: `${cat.missed > 0 ? pct : 0}%`,
                        background: color,
                        borderRadius: 99,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Cap Watchlist + Top Missed Table */}
      <div className="grid-main-side">
        {/* Top Missed Table */}
        <div className="panel" style={{ padding: 20, overflow: "hidden" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Top Missed Opportunities</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Click any row to inspect exact deterministic calculation trace
              </div>
            </div>
            <button className="btn-secondary" style={{ fontSize: 12, padding: "6px 11px" }} onClick={() => navigate("/credit/ledger?filter=missed")}>
              View All <ArrowUpRight size={13} />
            </button>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                  <th className="eyebrow" style={{ padding: "8px 8px 10px 0" }}>Merchant</th>
                  <th className="eyebrow" style={{ padding: "8px" }}>Amount</th>
                  <th className="eyebrow" style={{ padding: "8px" }}>Used</th>
                  <th className="eyebrow" style={{ padding: "8px" }}>Optimal</th>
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
                    <td style={{ padding: "11px 8px 11px 0" }}>
                      <div style={{ fontWeight: 600 }}>{t.merchant}</div>
                      <div className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        {t.date}
                      </div>
                    </td>
                    <td className="mono" style={{ padding: "11px 8px", color: "var(--text-secondary)" }}>
                      {formatCurrency(t.amount, market)}
                    </td>
                    <td style={{ padding: "11px 8px" }}>
                      <span className="pill">{t.cardUsed}</span>
                    </td>
                    <td style={{ padding: "11px 8px" }}>
                      <span className="pill pill-emerald">{t.optimalCard}</span>
                    </td>
                    <td className="mono" style={{ padding: "11px 0 11px 8px", textAlign: "right", fontWeight: 700, color: "var(--rose)" }}>
                      +{formatCurrency(t.missed, market)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cap & Milestone Watchlist */}
        <div className="panel" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Caps &amp; Fee-Waiver Watchlist</div>
              <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Cycle: {summary.latestMonthLabel}
              </div>
            </div>
            <ShieldAlert size={16} color="var(--amber)" />
          </div>

          {activeCaps.map((c) => (
            <div key={`${c.cardName}-${c.capId}`} className="panel-raised" style={{ padding: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{c.cardName}</span>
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
              <div style={{ fontSize: 11, color: "var(--text-secondary)", marginBottom: 8 }}>{c.label}</div>
              <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${c.utilizationPct}%`,
                    background:
                      c.status === "EXHAUSTED"
                        ? "var(--rose)"
                        : c.status === "NEAR_CAP"
                        ? "var(--amber)"
                        : "var(--emerald)",
                  }}
                />
              </div>
              <div className="mono" style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                {formatCurrency(c.used, market)} used of {formatCurrency(c.limit, market)} cap
              </div>
            </div>
          ))}

          {activeMilestones.map((m) => (
            <div key={m.cardId} className="panel-raised" style={{ padding: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 5 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{m.name}</span>
                <span className="pill pill-sky mono">{m.milestone.progressPct}%</span>
              </div>
              <div style={{ fontSize: 11, color: "var(--text-secondary)", marginBottom: 8 }}>
                {m.milestone.label} (worth {formatCurrency(m.milestone.bonusValue, market)})
              </div>
              <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${m.milestone.progressPct}%`,
                    background: "var(--sky)",
                  }}
                />
              </div>
              <div className="mono" style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
                Pace: {formatCurrency(m.milestone.annualizedSpend, market)} / {formatCurrency(m.milestone.targetAnnualSpend, market)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
