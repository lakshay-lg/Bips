import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ExternalLink, FileCheck2, Search, Sparkles } from "lucide-react";

const METRIC_LABELS = {
  revenue: "Revenue",
  revenue_growth: "Revenue growth",
  operating_margin: "Operating margin",
  ebitda_margin: "EBITDA margin",
};

const inr = (v) => (v == null ? "n/a" : Number(v).toLocaleString("en-IN", { maximumFractionDigits: 0 }));
const isCr = (u) => /crore/i.test(u || "");
const fmtAmt = (v, u) => (v == null ? "n/a" : isCr(u) ? `Rs ${inr(v)} cr` : `${v}${u || ""}`);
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

    Promise.all([
      fetch(`/api/equities/research/${encodeURIComponent(sym)}`).then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Company lookup failed");
        return j;
      }),
      fetch(`/api/equities/prices/${encodeURIComponent(sym)}?sessions=60`)
        .then((r) => (r.ok ? r.json() : { series: [] }))
        .catch(() => ({ series: [] })),
    ])
      .then(([co, pr]) => {
        setResearch(co);
        setPrices(pr.series || []);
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

  const h = research?.headline;
  const t = research?.trajectory;
  const cq = research?.cash_quality;
  const bs = research?.balance_sheet;
  const ledger = research?.ledger;

  return (
    <div className="page-shell" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div>
        <div className="eyebrow" style={{ color: "var(--sky)", marginBottom: 6 }}>
          NSE EQUITY RESEARCH · {symbolData?.symbols?.length || 2635} SYMBOLS
        </div>
        <h1 style={{ fontSize: "clamp(22px, 3vw, 28px)", fontWeight: 700, letterSpacing: "-0.02em", marginBottom: 8 }}>
          Fundamentals, Filings &amp; Promise Ledger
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
              style={{ padding: "7px 11px", fontSize: 12 }}
              onClick={() => navigate(`/equities/research/${encodeURIComponent(sym)}`)}
            >
              {sym}
            </button>
          ))}
        </div>
      </div>

      {/* Search Suggestions when no symbol selected or user is typing */}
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
                  <div className="mono" style={{ fontSize: 13, fontWeight: 700, color: "var(--sky)" }}>{sym}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {name}
                  </div>
                </div>
                {(sym === "INFY" || sym === "KAYNES") && (
                  <span className="pill pill-emerald" style={{ fontSize: 10, flexShrink: 0 }}>Ledger</span>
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
              <div className="eyebrow" style={{ color: "var(--sky)" }}>LIVE GOOGLE SEARCH RESEARCH · NSE:{research.symbol}</div>
              <h2 style={{ fontSize: 22, fontWeight: 700 }}>{research.name}</h2>
            </div>
            <span className="pill pill-sky">
              <Sparkles size={11} /> {research.modelDisplayName || "Gemini 4 Hydrogen"}
            </span>
          </div>

          <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.65 }}>
            {research.liveResearch ? renderMd(research.liveResearch) : research.message}
          </div>

          {research.sources?.length > 0 && (
            <div style={{ marginTop: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {research.sources.map((s, idx) => (
                <a key={idx} href={s.uri} target="_blank" rel="noreferrer" className="pill" style={{ textDecoration: "none", color: "var(--sky)" }}>
                  <ExternalLink size={11} /> {s.title}
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Cached Company Full Dossier */}
      {research && research.cached && !loading && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Company Header + Price Sparkline */}
          <div className="panel" style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 14 }}>
              <div>
                <div className="eyebrow" style={{ color: "var(--sky)", marginBottom: 4 }}>NSE:{research.symbol}</div>
                <h2 style={{ fontSize: 24, fontWeight: 700 }}>{research.name}</h2>
                <div className="mono" style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4 }}>
                  MCap Rs {inr(research.top_ratios?.["Market Cap"])} cr · P/E {research.top_ratios?.["Stock P/E"] ?? "n/a"} · ROCE{" "}
                  {research.top_ratios?.ROCE ?? "n/a"}% · Price Rs {inr(research.top_ratios?.["Current Price"])}
                </div>
              </div>

              <button className="btn-primary" onClick={() => runMemo("")} disabled={memoLoading}>
                <Sparkles size={14} /> {memoLoading ? "Synthesizing…" : "Generate Gemini IC Brief"}
              </button>
            </div>

            {prices.length > 1 && (
              <div style={{ width: "100%", height: 110, marginTop: 14 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={prices}>
                    <Tooltip
                      contentStyle={{ background: "#171A21", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 8, fontSize: 12 }}
                      formatter={(v) => [`Rs ${inr(v)}`, "Close"]}
                    />
                    <Line
                      type="monotone"
                      dataKey="close"
                      stroke={prices[prices.length - 1].close >= prices[0].close ? "#10B981" : "#FB7185"}
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Gemini Cited IC Brief */}
          {(memo || memoLoading) && (
            <div className="panel" style={{ padding: 18, borderColor: "var(--emerald-border)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                <div style={{ fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 7 }}>
                  <Sparkles size={15} color="var(--emerald)" /> Grounded Investment Committee Brief
                </div>
                {memo && <span className="pill pill-emerald">{memo.modelDisplayName}</span>}
              </div>

              {memoLoading ? (
                <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>Synthesizing deterministic tables &amp; Promise Ledger…</div>
              ) : (
                <div style={{ fontSize: 13, lineHeight: 1.65, color: "var(--text-primary)" }}>{renderMd(memo.memo)}</div>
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
          <div className="panel" style={{ padding: 20 }}>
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
              <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>{ledger?.message}</div>
            ) : (
              <>
                <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 14 }}>
                  Read {ledger.calls_read.length} earnings calls ({ledger.calls_read[0]} to {ledger.calls_read[ledger.calls_read.length - 1]}). Every quote is verified word-for-word against the transcript in code
                  {ledger.dropped_unverified ? `; ${ledger.dropped_unverified} unverified quotes discarded` : ""}.
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {ledger.rows.map((r, idx) => {
                    const last = r.guided[r.guided.length - 1];
                    return (
                      <div key={idx} className="panel-raised" style={{ padding: 14 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                          <strong>{METRIC_LABELS[r.metric] || r.metric}, {r.period}</strong>
                          <span className={`pill ${verdictPillClass(r.verdict)}`}>{r.verdict}</span>
                        </div>

                        <div className="grid-2" style={{ gap: 10, marginBottom: 10 }}>
                          <div style={{ padding: "8px 10px", borderRadius: 8, background: "var(--bg)", border: "1px solid var(--border)" }}>
                            <div className="eyebrow" style={{ fontSize: 10 }}>Promised</div>
                            <div className="mono" style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{fmtRange(last)}</div>
                          </div>
                          <div style={{ padding: "8px 10px", borderRadius: 8, background: "var(--bg)", border: "1px solid var(--border)" }}>
                            <div className="eyebrow" style={{ fontSize: 10 }}>Reported</div>
                            <div className="mono" style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>
                              {r.reported ? fmtAmt(r.reported.value, r.reported.unit) : "n/a"}
                            </div>
                          </div>
                        </div>

                        {r.revisions > 0 && (
                          <div style={{ fontSize: 12, color: "var(--amber)", marginBottom: 8 }}>
                            <strong>Guidance revised {r.revisions}x:</strong>{" "}
                            {r.guided.map((g) => `${g.call} (${fmtRange(g)})`).join(" → ")}
                          </div>
                        )}

                        <blockquote
                          style={{
                            borderLeft: "2px solid var(--emerald)",
                            paddingLeft: 10,
                            fontSize: 12,
                            color: "var(--text-secondary)",
                            fontStyle: "italic",
                            marginBottom: 8,
                          }}
                        >
                          "{last.quote}" — <span style={{ fontStyle: "normal", color: "var(--text-muted)" }}>{last.speaker ? `${last.speaker}, ` : ""}{last.call} call</span>
                        </blockquote>

                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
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
            <div className="panel" style={{ padding: 18 }}>
              <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Multi-Year Revenue Trajectory</div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 12 }}>
                3Y Revenue CAGR: <strong className="mono">{t?.revenue_cagr_3y ?? "n/a"}%</strong> · PAT CAGR:{" "}
                <strong className="mono">{t?.pat_cagr_3y ?? "n/a"}%</strong>
              </div>
              <div style={{ width: "100%", height: 190 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={(t?.revenue || []).slice(-8)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                    <XAxis dataKey="period" stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="#64748B" fontSize={10} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{ background: "#171A21", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 8, fontSize: 12 }}
                      formatter={(v) => [`Rs ${inr(v)} cr`, "Revenue"]}
                    />
                    <Bar dataKey="value" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="panel" style={{ padding: 18, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>Cash Quality &amp; Balance Sheet ({bs?.period || "Latest"})</div>
                <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 12 }}>
                  {cq?.bank
                    ? cq.note
                    : `3Y CFO/PAT conversion: ${cq?.cfo_to_pat_3y_pct ?? "n/a"}% · 3Y Free Cash Flow: Rs ${inr(cq?.fcf_3y)} cr`}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                  <div className="panel-raised" style={{ padding: 10 }}>
                    <div className="eyebrow" style={{ fontSize: 10 }}>Borrowings</div>
                    <div className="mono" style={{ fontSize: 14, fontWeight: 700 }}>Rs {inr(bs?.borrowings)} cr</div>
                  </div>
                  <div className="panel-raised" style={{ padding: 10 }}>
                    <div className="eyebrow" style={{ fontSize: 10 }}>Equity</div>
                    <div className="mono" style={{ fontSize: 14, fontWeight: 700 }}>Rs {inr(bs?.equity)} cr</div>
                  </div>
                  <div className="panel-raised" style={{ padding: 10 }}>
                    <div className="eyebrow" style={{ fontSize: 10 }}>Debt / Equity</div>
                    <div className="mono" style={{ fontSize: 14, fontWeight: 700 }}>
                      {bs?.bank ? "n/a (Bank)" : bs?.debt_to_equity ?? "n/a"}
                    </div>
                  </div>
                </div>
              </div>

              {h && (
                <div className="panel-raised" style={{ padding: 12 }}>
                  <div className="eyebrow" style={{ fontSize: 10, marginBottom: 6 }}>Latest Quarter ({h.period})</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(95px, 1fr))", gap: 8 }}>
                    {h.lines.map((l) => (
                      <div key={l.label}>
                        <div style={{ fontSize: 11, color: "var(--text-muted)" }}>{l.label}</div>
                        <div className="mono" style={{ fontSize: 13, fontWeight: 700 }}>{inr(l.value)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Primary Documents */}
          {(research.documents?.transcripts?.length > 0 || research.documents?.annual_reports?.length > 0) && (
            <div className="panel" style={{ padding: 16 }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Primary BSE Documents</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {research.documents.transcripts.map((d, idx) => (
                  <a key={`t-${idx}`} href={d.transcript} target="_blank" rel="noreferrer" className="pill" style={{ textDecoration: "none", color: "var(--sky)" }}>
                    <ExternalLink size={11} /> Transcript · {d.label}
                  </a>
                ))}
                {research.documents.annual_reports.map((d, idx) => (
                  <a key={`ar-${idx}`} href={d.url} target="_blank" rel="noreferrer" className="pill" style={{ textDecoration: "none" }}>
                    <ExternalLink size={11} /> Annual Report {d.year}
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
