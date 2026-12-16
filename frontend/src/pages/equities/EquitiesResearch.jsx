import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ExternalLink, FileCheck2, Search } from "lucide-react";
import { ChartTooltip, PromiseRangeBar } from "../../components/Charts";

const METRIC_LABELS = {
  revenue: "Revenue",
  revenue_growth: "Revenue growth",
  operating_margin: "Operating margin",
  ebitda_margin: "EBITDA margin",
};

const inr = (v) => (v == null ? "n/a" : Number(v).toLocaleString("en-IN", { maximumFractionDigits: 0 }));
const inrDec = (v) => (v == null ? "n/a" : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 2 }));
const isCr = (u) => /crore/i.test(u || "");
const fmtAmt = (v, u) => (v == null ? "n/a" : isCr(u) ? `Rs ${inr(v)} cr` : `${v}${u || ""}`);
const fmtVol = (v) => {
  if (v == null) return "n/a";
  if (v >= 1e7) return `${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `${(v / 1e5).toFixed(1)} L`;
  return Number(v).toLocaleString("en-IN");
};
const fmtShortDate = (iso) => {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};
const fmtRange = (g) => {
  if (!g || g.low == null) return "no number";
  if (g.high == null) return `at least ${fmtAmt(g.low, g.unit)}`;
  if (g.low === g.high) return fmtAmt(g.low, g.unit);
  return isCr(g.unit) ? `Rs ${inr(g.low)} to ${inr(g.high)} cr` : `${g.low} to ${g.high}${g.unit || ""}`;
};

function verdictPillClass(v) {
  if (v === "delivered" || v === "beat" || v === "on track") return "pill-emerald";
  if (v === "missed" || v === "behind") return "pill-rose";
  if (v === "not comparable") return "pill-amber";
  return "";
}

function renderMd(text) {
  return String(text || "").split("\n").map((line, i, arr) => (
    <span key={i}>
      {line.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
        part.startsWith("**") && part.endsWith("**") ? <strong key={j}>{part.slice(2, -2)}</strong> : part
      )}
      {i < arr.length - 1 && <br />}
    </span>
  ));
}

export default function EquitiesResearch() {
  const { symbol: routeSymbol } = useParams();
  const navigate = useNavigate();

  const [symbolData, setSymbolData] = useState(null);
  const [query, setQuery] = useState(routeSymbol || "");
  const [research, setResearch] = useState(null);
  const [prices, setPrices] = useState([]);
  const [range, setRange] = useState("ALL"); // "1M" | "3M" | "ALL"
  const [finMode, setFinMode] = useState("margin"); // "margin" | "pat"
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [memo, setMemo] = useState(null);
  const [memoQuestion, setMemoQuestion] = useState("");
  const [memoLoading, setMemoLoading] = useState(false);

  useEffect(() => {
    fetch("/api/equities/symbols")
      .then((r) => r.json())
      .then(setSymbolData)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!routeSymbol) {
      setResearch(null);
      setPrices([]);
      setMemo(null);
      return;
    }
    const sym = routeSymbol.toUpperCase();
    setQuery(sym);
    setLoading(true);
    setError(null);
    setMemo(null);
    setRange("ALL");

    Promise.all([
      fetch(`/api/equities/research/${encodeURIComponent(sym)}`).then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Company lookup failed");
        return j;
      }),
      fetch(`/api/equities/prices/${encodeURIComponent(sym)}?sessions=120`)
        .then((r) => (r.ok ? r.json() : { series: [] }))
        .catch(() => ({ series: [] })),
    ])
      .then(([co, pr]) => {
        setResearch(co);
        setPrices(pr.series || []);
        if (!co?.trajectory?.margin_pct?.length) setFinMode("pat");
        else setFinMode("margin");
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [routeSymbol]);

  const matches = useMemo(() => {
    if (!symbolData?.symbols) return [];
    const q = query.trim().toUpperCase();
    if (!q) {
      const set = new Set(symbolData.portfolio || []);
      return symbolData.symbols.filter(([s]) => set.has(s));
    }
    const starts = symbolData.symbols.filter(([s]) => s.startsWith(q));
    const contains = symbolData.symbols.filter(([s, n]) => !s.startsWith(q) && n.toUpperCase().includes(q));
    return [...starts, ...contains].slice(0, 12);
  }, [symbolData, query]);

  const visiblePrices = useMemo(() => {
    if (!prices.length) return [];
    if (range === "1M") return prices.slice(-22);
    if (range === "3M") return prices.slice(-65);
    return prices;
  }, [prices, range]);

  const priceStats = useMemo(() => {
    if (visiblePrices.length < 2) return null;
    const first = visiblePrices[0];
    const last = visiblePrices[visiblePrices.length - 1];
    const closes = visiblePrices.map((p) => p.close);
    const highs = visiblePrices.map((p) => p.high ?? p.close);
    const lows = visiblePrices.map((p) => p.low ?? p.close);
    const minC = Math.min(...closes);
    const maxC = Math.max(...closes);
    const pad = Math.max((maxC - minC) * 0.14, first.close * 0.01);
    const maxVol = Math.max(...visiblePrices.map((p) => p.volume || 0), 1);
    const dels = visiblePrices.map((p) => p.delivery_pct).filter((v) => v != null);
    const avgDel = dels.length ? dels.reduce((a, b) => a + b, 0) / dels.length : null;
    const delta = last.close - first.close;
    const deltaPct = first.close ? (delta / first.close) * 100 : 0;
    return {
      firstClose: first.close,
      lastClose: last.close,
      delta,
      deltaPct,
      up: delta >= 0,
      periodHigh: Math.max(...highs),
      periodLow: Math.min(...lows),
      domMin: Math.max(0, minC - pad),
      domMax: maxC + pad * 0.6,
      maxVol,
      avgDel,
      sessions: visiblePrices.length,
    };
  }, [visiblePrices]);

  const h = research?.headline;
  const t = research?.trajectory;
  const cq = research?.cash_quality;
  const bs = research?.balance_sheet;
  const ledger = research?.ledger;
  const hasMargin = Boolean(t?.margin_pct?.length);

  const finSeries = useMemo(() => {
    if (!t?.revenue?.length) return [];
    const patMap = Object.fromEntries((t.pat || []).map((p) => [p.period, p.value]));
    const opmMap = Object.fromEntries((t.margin_pct || []).map((p) => [p.period, p.value]));
    return t.revenue.slice(-8).map((r) => ({
      period: r.period.replace(/^Mar\s+/, "FY"),
      rawPeriod: r.period,
      revenue: r.value,
      pat: patMap[r.period] ?? null,
      opm: opmMap[r.period] ?? null,
    }));
  }, [t]);

  async function runMemo(customQ = "") {
    if (!research?.symbol) return;
    setMemoLoading(true);
    try {
      const res = await fetch("/api/equities/memo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: research.symbol, question: customQ || undefined }),
      });
      if (res.ok) setMemo(await res.json());
    } finally {
      setMemoLoading(false);
    }
  }

  return (
    <div className="page-shell" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div>
        <div className="eyebrow mono" style={{ color: "var(--sky-text)", marginBottom: 4 }}>
          NSE EQUITY RESEARCH · {symbolData?.symbols?.length || 2635} SYMBOLS
        </div>
        <h1 className="display-title" style={{ fontSize: "clamp(26px, 3.2vw, 36px)", lineHeight: 1.12, marginBottom: 12 }}>
          Fundamentals, Filings &amp;{" "}
          <span className="display-italic" style={{ color: "#D6DCE5" }}>
            Promise Ledger
          </span>
        </h1>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ flex: "1 1 260px", position: "relative", display: "flex", alignItems: "center" }}>
            <Search size={14} color="var(--text-muted)" style={{ position: "absolute", left: 11 }} />
            <input
              className="input-field"
              style={{ paddingLeft: 32 }}
              placeholder="Search any NSE symbol or company (e.g. INFY, KAYNES, HDFCBANK, TCS)…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {["INFY", "KAYNES", "HDFCBANK", "RELIANCE", "DIXON", "ASIANPAINT"].map((sym) => (
            <button
              key={sym}
              className={`btn-secondary mono ${routeSymbol?.toUpperCase() === sym ? "pill-sky" : ""}`}
              style={{ padding: "7px 12px", fontSize: 13 }}
              onClick={() => navigate(`/equities/research/${encodeURIComponent(sym)}`)}
            >
              {sym}
            </button>
          ))}
        </div>
      </div>

      {/* Search Suggestions */}
      {(!routeSymbol || (query.trim().toUpperCase() !== routeSymbol?.toUpperCase() && matches.length > 0)) && (
        <div className="panel" style={{ padding: 14 }}>
          <div className="eyebrow" style={{ marginBottom: 8 }}>
            {query.trim() ? "Matching NSE Equities" : "Portfolio Holdings (Promise Ledgers Ready: INFY & KAYNES)"}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 8 }}>
            {matches.map(([sym, name]) => (
              <button
                key={sym}
                className="panel-raised table-row-hover"
                onClick={() => navigate(`/equities/research/${encodeURIComponent(sym)}`)}
                style={{
                  padding: "10px 12px",
                  textAlign: "left",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  color: "var(--text-primary)",
                }}
              >
                <div style={{ overflow: "hidden" }}>
                  <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: "var(--sky-text)" }}>{sym}</div>
                  <div style={{ fontSize: 12, color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {name}
                  </div>
                </div>
                {(sym === "INFY" || sym === "KAYNES") && (
                  <span className="pill pill-emerald" style={{ flexShrink: 0 }}>Ledger</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && (
        <div className="panel" style={{ padding: 28, textAlign: "center", color: "var(--text-secondary)" }}>
          Loading {routeSymbol?.toUpperCase()} dossier…
        </div>
      )}

      {error && (
        <div className="panel" style={{ padding: 18, borderColor: "var(--rose-border)", color: "var(--rose)" }}>
          {error}
        </div>
      )}

      {/* Uncached NSE ticker live Gemini Google Search Dossier */}
      {research && !research.cached && !loading && (
        <div className="panel" style={{ padding: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            <div>
              <div className="eyebrow mono" style={{ color: "var(--sky-text)" }}>LIVE GOOGLE SEARCH RESEARCH · NSE:{research.symbol}</div>
              <h2 className="display-title" style={{ fontSize: 28 }}>{research.name}</h2>
            </div>
            <span className="pill pill-sky">{research.modelDisplayName || "Gemini 4 Hydrogen"}</span>
          </div>

          <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.65 }}>
            {research.liveResearch ? renderMd(research.liveResearch) : research.message}
          </div>

          {research.sources?.length > 0 && (
            <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {research.sources.map((s, idx) => (
                <a key={idx} href={s.uri} target="_blank" rel="noreferrer" className="pill" style={{ textDecoration: "none", color: "var(--sky-text)" }}>
                  <ExternalLink size={12} /> {s.title}
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Cached Company Full Dossier */}
      {research && research.cached && !loading && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Company Header + Institutional Price & Volume Chart */}
          <div className="panel" style={{ padding: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14, paddingBottom: 16, borderBottom: "1px solid var(--border)" }}>
              <div>
                <div className="eyebrow mono" style={{ color: "var(--sky-text)", marginBottom: 4 }}>NSE:{research.symbol}</div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
                  <h2 className="display-title" style={{ fontSize: 30, lineHeight: 1.1 }}>{research.name}</h2>
                  {priceStats && (
                    <span className="mono" style={{ fontSize: 20, fontWeight: 700 }}>
                      ₹{inrDec(priceStats.lastClose)}
                    </span>
                  )}
                  {priceStats && (
                    <span className={`pill mono ${priceStats.up ? "pill-emerald" : "pill-rose"}`}>
                      {priceStats.up ? "+" : ""}
                      {priceStats.deltaPct.toFixed(2)}% ({priceStats.sessions}d)
                    </span>
                  )}
                </div>
                <div className="mono" style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 6 }}>
                  MCap ₹{inr(research.top_ratios?.["Market Cap"])} cr · P/E {research.top_ratios?.["Stock P/E"] ?? "n/a"} · ROCE{" "}
                  {research.top_ratios?.ROCE ?? "n/a"}%
                </div>
              </div>

              <button className="btn-primary" onClick={() => runMemo("")} disabled={memoLoading}>
                <FileCheck2 size={15} /> {memoLoading ? "Synthesizing…" : "Generate IC Brief"}
              </button>
            </div>

            {visiblePrices.length > 1 && priceStats && (
              <div style={{ marginTop: 16 }}>
                {/* Range stats + Timeframe selector */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
                  <div className="mono" style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12, color: "var(--text-secondary)" }}>
                    <span>High <strong style={{ color: "var(--text-primary)" }}>₹{inrDec(priceStats.periodHigh)}</strong></span>
                    <span>Low <strong style={{ color: "var(--text-primary)" }}>₹{inrDec(priceStats.periodLow)}</strong></span>
                    <span>Start <strong style={{ color: "var(--text-primary)" }}>₹{inrDec(priceStats.firstClose)}</strong></span>
                    {priceStats.avgDel != null && (
                      <span>Avg Delivery <strong style={{ color: "var(--text-primary)" }}>{priceStats.avgDel.toFixed(1)}%</strong></span>
                    )}
                  </div>

                  <div className="seg-group" role="group" aria-label="Price timeframe">
                    {["1M", "3M", "ALL"].map((tf) => (
                      <button
                        key={tf}
                        className={`seg-btn mono ${range === tf ? "active-sky" : ""}`}
                        onClick={() => setRange(tf)}
                      >
                        {tf}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ width: "100%", height: 256 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={visiblePrices} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={priceStats.up ? "#22C58B" : "#F43F5E"} stopOpacity={0.30} />
                          <stop offset="80%" stopColor={priceStats.up ? "#22C58B" : "#F43F5E"} stopOpacity={0.03} />
                          <stop offset="100%" stopColor={priceStats.up ? "#22C58B" : "#F43F5E"} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 4" stroke="rgba(255,255,255,0.055)" vertical={false} />
                      <XAxis
                        dataKey="date"
                        stroke="#95A0B0"
                        fontSize={12}
                        tickLine={false}
                        axisLine={{ stroke: "rgba(255,255,255,0.09)" }}
                        minTickGap={34}
                        tickFormatter={fmtShortDate}
                        dy={5}
                      />
                      <YAxis
                        yAxisId="price"
                        orientation="right"
                        domain={[priceStats.domMin, priceStats.domMax]}
                        stroke="#95A0B0"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => `₹${Math.round(v)}`}
                        width={62}
                      />
                      <YAxis
                        yAxisId="vol"
                        domain={[0, priceStats.maxVol * 4.6]}
                        hide
                      />
                      <ReferenceLine
                        yAxisId="price"
                        y={priceStats.firstClose}
                        stroke="rgba(255,255,255,0.28)"
                        strokeDasharray="4 4"
                      />
                      <Tooltip
                        cursor={{ stroke: "rgba(255,255,255,0.22)", strokeDasharray: "3 3" }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0].payload;
                          const dayPct = d.prev_close ? ((d.close - d.prev_close) / d.prev_close) * 100 : null;
                          const dayUp = dayPct == null || dayPct >= 0;
                          return (
                            <ChartTooltip
                              title={`${fmtShortDate(d.date)} · ${d.date}`}
                              rows={[
                                { label: "Close", value: `₹${inrDec(d.close)}`, valueColor: "#F3F4F6" },
                                ...(dayPct != null
                                  ? [{ label: "Day Change", value: `${dayUp ? "+" : ""}${dayPct.toFixed(2)}%`, valueColor: dayUp ? "#34D399" : "#FDA4AF" }]
                                  : []),
                                ...(d.high != null && d.low != null
                                  ? [{ label: "Day Range", value: `₹${inr(d.low)} – ₹${inr(d.high)}` }]
                                  : []),
                                { label: "Volume", value: fmtVol(d.volume), color: dayUp ? "rgba(52,211,153,0.45)" : "rgba(244,63,94,0.45)" },
                                ...(d.delivery_pct != null
                                  ? [{ label: "Delivery", value: `${d.delivery_pct.toFixed(1)}%` }]
                                  : []),
                              ]}
                            />
                          );
                        }}
                      />
                      {/* Bottom volume histogram */}
                      <Bar yAxisId="vol" dataKey="volume" barSize={6} isAnimationActive={false}>
                        {visiblePrices.map((entry, idx) => (
                          <Cell
                            key={`vol-${idx}`}
                            fill={entry.close >= (entry.open ?? entry.close) ? "rgba(52, 211, 153, 0.28)" : "rgba(244, 63, 94, 0.28)"}
                          />
                        ))}
                      </Bar>
                      <Area
                        yAxisId="price"
                        type="monotone"
                        dataKey="close"
                        stroke={priceStats.up ? "#34D399" : "#FB7185"}
                        strokeWidth={2}
                        fill="url(#priceAreaGrad)"
                        dot={false}
                        activeDot={{ r: 5, fill: priceStats.up ? "#34D399" : "#FB7185", stroke: "#08090C", strokeWidth: 2 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          {/* Gemini Cited IC Brief */}
          {(memo || memoLoading) && (
            <div className="panel" style={{ padding: 20, borderLeft: "3px solid var(--emerald)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                <div style={{ fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", gap: 7 }}>
                  <FileCheck2 size={16} color="var(--emerald)" /> Grounded Investment Committee Brief
                </div>
                {memo && <span className="pill pill-emerald">{memo.modelDisplayName}</span>}
              </div>

              {memoLoading ? (
                <div style={{ fontSize: 14, color: "var(--text-secondary)" }}>Synthesizing deterministic tables &amp; Promise Ledger…</div>
              ) : (
                <div style={{ fontSize: 15, lineHeight: 1.65, color: "var(--text-primary)" }}>{renderMd(memo.memo)}</div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (memoQuestion.trim()) runMemo(memoQuestion);
                }}
                style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}
              >
                <input
                  className="input-field"
                  style={{ flex: "1 1 220px" }}
                  placeholder={`Ask a grounded question about ${research.symbol}…`}
                  value={memoQuestion}
                  onChange={(e) => setMemoQuestion(e.target.value)}
                />
                <button type="submit" className="btn-secondary" disabled={memoLoading || !memoQuestion.trim()}>
                  Ask Analyst
                </button>
              </form>
            </div>
          )}

          {/* Promise Ledger (Promised vs Delivered) */}
          <div className="panel" style={{ padding: 22 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              <div style={{ fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
                <FileCheck2 size={17} color="var(--emerald)" /> Promised vs Delivered (Earnings Promise Ledger)
              </div>
              {ledger?.status === "ready" && (
                <span className="pill pill-emerald mono">
                  Kept {ledger.kept} of {ledger.scored} scored
                </span>
              )}
            </div>

            {ledger?.status !== "ready" ? (
              <div style={{ fontSize: 14, color: "var(--text-secondary)" }}>{ledger?.message}</div>
            ) : (
              <>
                <p style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 16, lineHeight: 1.55 }}>
                  Read {ledger.calls_read.length} earnings calls ({ledger.calls_read[0]} to {ledger.calls_read[ledger.calls_read.length - 1]}). Every quote is verified word-for-word against the transcript in code
                  {ledger.dropped_unverified ? `; ${ledger.dropped_unverified} unverified quotes discarded` : ""}.
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  {ledger.rows.map((r, idx) => {
                    const last = r.guided[r.guided.length - 1];
                    return (
                      <div key={idx} className="panel-raised" style={{ padding: 16 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                          <strong style={{ fontSize: 15 }}>{METRIC_LABELS[r.metric] || r.metric}, {r.period}</strong>
                          <span className={`pill ${verdictPillClass(r.verdict)}`}>{r.verdict}</span>
                        </div>

                        <div className="grid-2" style={{ gap: 10 }}>
                          <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--bg)", border: "1px solid var(--border)" }}>
                            <div className="eyebrow">Promised</div>
                            <div className="mono" style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{fmtRange(last)}</div>
                          </div>
                          <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--bg)", border: "1px solid var(--border)" }}>
                            <div className="eyebrow">Reported</div>
                            <div className="mono" style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>
                              {r.reported ? fmtAmt(r.reported.value, r.reported.unit) : "n/a"}
                            </div>
                          </div>
                        </div>

                        {/* Visual Guided vs Reported range gauge */}
                        {r.verdict !== "not comparable" && (
                          <PromiseRangeBar
                            low={last?.low}
                            high={last?.high}
                            reported={r.reported?.value}
                            verdict={r.verdict}
                          />
                        )}

                        {r.revisions > 0 && (
                          <div style={{ fontSize: 13, color: "var(--amber-text)", marginBottom: 10 }}>
                            <strong>Guidance revised {r.revisions}x:</strong>{" "}
                            {r.guided.map((g) => `${g.call} (${fmtRange(g)})`).join(" → ")}
                          </div>
                        )}

                        <blockquote
                          style={{
                            borderLeft: "2px solid var(--emerald)",
                            paddingLeft: 14,
                            fontFamily: "var(--font-serif)",
                            fontSize: 16,
                            color: "var(--text-primary)",
                            fontStyle: "italic",
                            lineHeight: 1.55,
                            marginBottom: 8,
                          }}
                        >
                          "{last.quote}"{" "}
                          <span style={{ fontFamily: "var(--font-sans)", fontStyle: "normal", fontSize: 13, color: "var(--text-muted)" }}>
                            — {last.speaker ? `${last.speaker}, ` : ""}{last.call} call
                          </span>
                        </blockquote>

                        <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                          {r.why} {r.reported ? `Reported basis: ${r.reported.basis}.` : ""}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Trajectory + Cash Quality + Balance Sheet */}
          <div className="grid-2">
            <div className="panel" style={{ padding: 20 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>Multi-Year Financial Trajectory</div>
                  <div style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 2 }}>
                    3Y Rev CAGR <strong className="mono">{t?.revenue_cagr_3y ?? "n/a"}%</strong> · PAT CAGR{" "}
                    <strong className="mono">{t?.pat_cagr_3y ?? "n/a"}%</strong>
                  </div>
                </div>
                {hasMargin && (
                  <div className="seg-group" role="group" aria-label="Financial chart mode">
                    <button
                      className={`seg-btn ${finMode === "margin" ? "active-sky" : ""}`}
                      onClick={() => setFinMode("margin")}
                    >
                      Rev &amp; OPM %
                    </button>
                    <button
                      className={`seg-btn ${finMode === "pat" ? "active-sky" : ""}`}
                      onClick={() => setFinMode("pat")}
                    >
                      Rev vs PAT
                    </button>
                  </div>
                )}
              </div>

              <div style={{ width: "100%", height: 224 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={finSeries} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="revBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#5CC8FF" stopOpacity={0.88} />
                        <stop offset="100%" stopColor="#1D4ED8" stopOpacity={0.34} />
                      </linearGradient>
                      <linearGradient id="patBarGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#34D399" stopOpacity={0.92} />
                        <stop offset="100%" stopColor="#047857" stopOpacity={0.40} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 4" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="period" stroke="#95A0B0" fontSize={12} tickLine={false} axisLine={{ stroke: "rgba(255,255,255,0.09)" }} dy={4} />
                    <YAxis
                      yAxisId="amt"
                      stroke="#95A0B0"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)}
                    />
                    {finMode === "margin" && hasMargin && (
                      <YAxis
                        yAxisId="pct"
                        orientation="right"
                        stroke="#95A0B0"
                        fontSize={12}
                        tickLine={false}
                        axisLine={false}
                        tickFormatter={(v) => `${v}%`}
                        width={42}
                      />
                    )}
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.025)" }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload;
                        return (
                          <ChartTooltip
                            title={d.rawPeriod}
                            rows={[
                              { label: "Revenue", value: `₹${inr(d.revenue)} cr`, color: "#5CC8FF", valueColor: "#7DD3FC" },
                              ...(d.pat != null ? [{ label: "Net Profit (PAT)", value: `₹${inr(d.pat)} cr`, color: "#34D399", valueColor: "#34D399" }] : []),
                              ...(d.opm != null ? [{ label: "OPM %", value: `${d.opm}%`, color: "#FBBF24", round: true, valueColor: "#FCD34D" }] : []),
                            ]}
                          />
                        );
                      }}
                    />
                    <Bar yAxisId="amt" dataKey="revenue" fill="url(#revBarGrad)" stroke="rgba(92,200,255,0.65)" strokeWidth={0.7} radius={[4, 4, 0, 0]} maxBarSize={30} />
                    {finMode === "pat" || !hasMargin ? (
                      <Bar yAxisId="amt" dataKey="pat" fill="url(#patBarGrad)" stroke="rgba(52,211,153,0.7)" strokeWidth={0.7} radius={[4, 4, 0, 0]} maxBarSize={30} />
                    ) : (
                      <Line
                        yAxisId="pct"
                        type="monotone"
                        dataKey="opm"
                        stroke="#FBBF24"
                        strokeWidth={2.2}
                        isAnimationActive={false}
                        dot={{ r: 4, fill: "#101216", stroke: "#FBBF24", strokeWidth: 2 }}
                        activeDot={{ r: 5.5, fill: "#FBBF24", stroke: "#08090C", strokeWidth: 2 }}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel" style={{ padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>Cash Quality &amp; Balance Sheet ({bs?.period || "Latest"})</div>
                <div style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 14 }}>
                  {cq?.bank
                    ? cq.note
                    : `3Y CFO/PAT conversion: ${cq?.cfo_to_pat_3y_pct ?? "n/a"}% · 3Y Free Cash Flow: ₹${inr(cq?.fcf_3y)} cr`}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                  <div className="panel-raised" style={{ padding: 12 }}>
                    <div className="eyebrow">Borrowings</div>
                    <div className="mono" style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>₹{inr(bs?.borrowings)} cr</div>
                  </div>
                  <div className="panel-raised" style={{ padding: 12 }}>
                    <div className="eyebrow">Equity</div>
                    <div className="mono" style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>₹{inr(bs?.equity)} cr</div>
                  </div>
                  <div className="panel-raised" style={{ padding: 12 }}>
                    <div className="eyebrow">Debt / Equity</div>
                    <div className="mono" style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>
                      {bs?.bank ? "n/a (Bank)" : bs?.debt_to_equity ?? "n/a"}
                    </div>
                  </div>
                </div>
              </div>

              {h && (
                <div className="panel-raised" style={{ padding: 14 }}>
                  <div className="eyebrow" style={{ marginBottom: 8 }}>Latest Quarter ({h.period}, ₹ cr)</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))", gap: 10 }}>
                    {h.lines.map((l) => (
                      <div key={l.label}>
                        <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{l.label}</div>
                        <div className="mono" style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{inr(l.value)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Primary Documents */}
          {(research.documents?.transcripts?.length > 0 || research.documents?.annual_reports?.length > 0) && (
            <div className="panel" style={{ padding: 18 }}>
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>Primary BSE Documents</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {research.documents.transcripts.map((d, idx) => (
                  <a key={`t-${idx}`} href={d.transcript} target="_blank" rel="noreferrer" className="pill" style={{ textDecoration: "none", color: "var(--sky-text)" }}>
                    <ExternalLink size={12} /> Transcript · {d.label}
                  </a>
                ))}
                {research.documents.annual_reports.map((d, idx) => (
                  <a key={`ar-${idx}`} href={d.url} target="_blank" rel="noreferrer" className="pill" style={{ textDecoration: "none" }}>
                    <ExternalLink size={12} /> Annual Report {d.year}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
