import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ChevronDown, ExternalLink, FileText, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";

const WINDOWS = [
  { hours: 24, label: "24 hours" },
  { hours: 72, label: "3 days" },
  { hours: 168, label: "7 days" },
  { hours: 720, label: "30 days" },
];

const CAT_LABELS = {
  "M&A": "M&A",
  fund_raise: "Fund raise",
  management_change: "Management change",
  results: "Results",
  litigation: "Legal",
  credit_rating: "Credit rating",
  earnings_call: "Earnings call",
  press_release: "Update",
  capex: "Capex",
  dividend: "Dividend",
  bonus_split: "Bonus or split",
  insider_trading: "Insider trade",
  pledging: "Pledge",
  investor_meetings: "Investor meeting",
  postal_ballot: "Postal ballot",
  agm_egm: "AGM or EGM",
  unclassified: "Paperwork",
};

const inr = (v) => (v == null ? "n/a" : Number(v).toLocaleString("en-IN", { maximumFractionDigits: 0 }));
const signed = (v, d = 2) => (v == null ? "n/a" : `${v >= 0 ? "+" : ""}${Number(v).toFixed(d)}%`);
const formatDay = (ts) => new Date(ts).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const formatTime = (ts) => new Date(ts).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });

function shortTitle(t = "") {
  return t
    .replace(/^Announcement under Regulation 30 \(LODR\)\s*-?\s*/i, "")
    .replace(/^Disclosure Under Regulation 30.*$/i, "Regulation 30 disclosure");
}

function groupFilings(items = []) {
  const map = new Map();
  for (const it of items) {
    const k = `${it.symbol}|${it.category}|${String(it.ts).slice(0, 10)}`;
    if (map.has(k)) map.get(k).related.push(it);
    else map.set(k, { ...it, related: [] });
  }
  return [...map.values()];
}

function loadThresholds() {
  try {
    const saved = JSON.parse(localStorage.getItem("finn.thresholds") || "null");
    if (saved) return { vol: Number(saved.vol) || 2.0, move: Number(saved.move) || 4.0 };
  } catch {
    // ignore
  }
  return { vol: 2.0, move: 4.0 };
}

function ResultsCard({ numbers }) {
  if (!numbers) return null;
  if (numbers.status !== "ok") {
    return (
      <div className="panel-raised" style={{ padding: "10px 12px", marginTop: 8, fontSize: 13, color: "var(--text-secondary)" }}>
        Results for <strong>{numbers.expected_period}</strong> are not in the standardised table yet
        {numbers.have_period ? ` (latest cached: ${numbers.have_period})` : ""}. Open filing for raw figures.
      </div>
    );
  }
  const h = numbers.headline;
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(125px, 1fr))", gap: 8 }}>
        {h.lines.map((l) => (
          <div key={l.label} className="panel-raised" style={{ padding: "9px 11px" }}>
            <div className="eyebrow">{l.label}</div>
            <div className="mono" style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{inr(l.value)}</div>
            <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 2 }}>
              <span style={{ color: l.qoq_pct >= 0 ? "var(--emerald)" : "var(--rose)" }}>
                {l.qoq_pct != null ? `${l.qoq_pct >= 0 ? "+" : ""}${l.qoq_pct}%` : "n/a"}
              </span>{" "}
              QoQ ·{" "}
              <span style={{ color: l.yoy_pct >= 0 ? "var(--emerald)" : "var(--rose)" }}>
                {l.yoy_pct != null ? `${l.yoy_pct >= 0 ? "+" : ""}${l.yoy_pct}%` : "n/a"}
              </span>{" "}
              YoY
            </div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
        {h.period}, Rs crore{h.consolidated ? ", consolidated" : ""}. Standardised table, not parsed from filing.
      </div>
    </div>
  );
}

export default function EquitiesBrief() {
  const [brief, setBrief] = useState(null);
  const [alerts, setAlerts] = useState(null);
  const [hours, setHours] = useState(168);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNote, setRefreshNote] = useState("");
  const [routineOpen, setRoutineOpen] = useState(false);
  const [pulseSort, setPulseSort] = useState("alpha"); // "alpha" | "move"
  const navigate = useNavigate();

  const thresholds = useMemo(() => loadThresholds(), []);

  function loadData() {
    setLoading(true);
    return Promise.all([
      fetch("/api/equities/brief?hours=720").then((r) => r.json()),
      fetch("/api/equities/alerts").then((r) => r.json()),
    ])
      .then(([b, a]) => {
        setBrief(b);
        setAlerts(a.results || []);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleRefreshLive() {
    setRefreshing(true);
    setRefreshNote("");
    try {
      const res = await fetch("/api/equities/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ daysBack: 10 }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Refresh failed");
      await loadData();
      setRefreshNote(
        `Synced · Session ${json.stats?.prices?.latestSession || "live"} · +${json.stats?.filings?.newFilings || 0} new filings`
      );
    } catch (e) {
      setRefreshNote(e.message);
    } finally {
      setRefreshing(false);
    }
  }

  const judged = useMemo(() => {
    return (alerts || [])
      .map((r) => {
        const reasons = [];
        if (r.volume_multiple_raw != null && r.volume_multiple_raw > thresholds.vol) reasons.push("volume");
        if (Math.abs(r.move_pct_raw) > thresholds.move) reasons.push("price");
        return { ...r, reasons, triggered: reasons.length > 0 };
      })
      .sort((a, b) => Number(b.triggered) - Number(a.triggered) || Math.abs(b.move_pct_raw) - Math.abs(a.move_pct_raw));
  }, [alerts, thresholds]);

  const pulseSorted = useMemo(() => {
    const list = [...judged];
    if (pulseSort === "move") {
      return list.sort((a, b) => (b.move_pct || 0) - (a.move_pct || 0));
    }
    return list.sort((a, b) => a.symbol.localeCompare(b.symbol));
  }, [judged, pulseSort]);

  const maxAbsMove = useMemo(
    () => Math.max(...pulseSorted.map((r) => Math.abs(r.move_pct || 0)), 1),
    [pulseSorted]
  );

  const breadth = useMemo(() => {
    let up = 0;
    let flat = 0;
    let down = 0;
    let sum = 0;
    for (const r of judged) {
      const m = Number(r.move_pct || 0);
      sum += m;
      if (m > 0.35) up += 1;
      else if (m < -0.35) down += 1;
      else flat += 1;
    }
    const n = Math.max(1, judged.length);
    return {
      up,
      flat,
      down,
      avg: sum / n,
      upPct: (up / n) * 100,
      flatPct: (flat / n) * 100,
      downPct: (down / n) * 100,
    };
  }, [judged]);

  if (loading && !brief) {
    return (
      <div className="page-shell" style={{ paddingTop: 60, textAlign: "center", color: "var(--text-secondary)" }}>
        Reading latest NSE filings &amp; bhavcopy prices…
      </div>
    );
  }
  if (!brief) return null;

  const sinceMs = Date.parse(brief.generated_at) - hours * 3600_000;
  const keep = (it) => Date.parse(it.ts) >= sinceMs;
  const sinceDay = new Date(sinceMs + 5.5 * 3600_000).toISOString().slice(0, 10);

  const high = groupFilings(brief.high.filter(keep));
  const medium = groupFilings(brief.medium.filter(keep));
  const routine = brief.routine.filter(keep);
  const totalFilings = brief.high.filter(keep).length + brief.medium.filter(keep).length + routine.length;

  const movesInWindow = Boolean(brief.price_session && brief.price_session >= sinceDay);
  const triggeredMoves = judged.filter((m) => m.triggered);
  const movesIn = movesInWindow ? triggeredMoves : [];
  const movesOut = movesInWindow ? [] : triggeredMoves;
  const attentionCount = high.length + movesIn.length;

  return (
    <div className="page-shell" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div className="eyebrow" style={{ color: "var(--sky-text)", marginBottom: 4 }}>
            EQUITY SURVEILLANCE · SESSION {brief.price_session} · AS OF {formatDay(brief.generated_at)}, {formatTime(brief.generated_at)} IST
          </div>
          <h1 className="display-title" style={{ fontSize: "clamp(24px, 3.2vw, 34px)", lineHeight: 1.15 }}>
            {totalFilings} filing{totalFilings === 1 ? "" : "s"} in the last{" "}
            {WINDOWS.find((w) => w.hours === hours)?.label}.{" "}
            <span style={{ color: attentionCount ? "var(--amber)" : "var(--emerald)" }}>
              {attentionCount} {attentionCount === 1 ? "needs" : "need"} attention.
            </span>
          </h1>
          {refreshNote && (
            <div className="mono" style={{ fontSize: 12, color: "var(--emerald)", marginTop: 4 }}>
              {refreshNote}
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button
            className="btn-secondary"
            style={{ padding: "6px 12px", fontSize: 13 }}
            onClick={handleRefreshLive}
            disabled={refreshing}
          >
            <RefreshCw size={13} style={{ animation: refreshing ? "spin 0.8s linear infinite" : "none" }} />
            {refreshing ? "Syncing NSE & Filings…" : "Refresh Live"}
          </button>

          <div
            style={{
              display: "inline-flex",
              padding: 3,
              borderRadius: 8,
              background: "var(--surface)",
              border: "1px solid var(--border)",
              flexWrap: "wrap",
            }}
          >
            {WINDOWS.map((w) => (
              <button
                key={w.hours}
                onClick={() => setHours(w.hours)}
                style={{
                  padding: "5px 11px",
                  borderRadius: 6,
                  border: "none",
                  fontSize: 13,
                  fontWeight: 600,
                  background: hours === w.hours ? "var(--sky-dim)" : "transparent",
                  color: hours === w.hours ? "var(--sky-text)" : "var(--text-secondary)",
                }}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 20-Stock Portfolio Pulse Heatmap */}
      <div className="panel" style={{ padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>
              Portfolio Pulse ({pulseSorted.length} NSE Holdings · Session {brief.price_session})
            </div>
            <div className="mono" style={{ fontSize: 12, color: "var(--text-secondary)", marginTop: 4, display: "flex", gap: 12, flexWrap: "wrap" }}>
              <span><strong style={{ color: "var(--emerald)" }}>{breadth.up}</strong> advancing</span>
              <span><strong>{breadth.flat}</strong> flat</span>
              <span><strong style={{ color: "var(--rose)" }}>{breadth.down}</strong> declining</span>
              <span style={{ color: "var(--text-muted)" }}>
                Avg{" "}
                <strong style={{ color: breadth.avg >= 0 ? "var(--emerald)" : "var(--rose)" }}>
                  {signed(breadth.avg, 2)}
                </strong>
              </span>
            </div>
          </div>

          <div className="seg-group" role="group" aria-label="Sort holdings">
            <button
              className={`seg-btn ${pulseSort === "alpha" ? "active-sky" : ""}`}
              onClick={() => setPulseSort("alpha")}
            >
              A–Z
            </button>
            <button
              className={`seg-btn ${pulseSort === "move" ? "active-sky" : ""}`}
              onClick={() => setPulseSort("move")}
            >
              By Move
            </button>
          </div>
        </div>

        {/* Session breadth proportional bar */}
        <div
          style={{
            height: 6,
            borderRadius: 4,
            overflow: "hidden",
            display: "flex",
            gap: 2,
            background: "rgba(255,255,255,0.05)",
            marginBottom: 14,
          }}
        >
          <div style={{ width: `${breadth.upPct}%`, background: "#34D399" }} />
          <div style={{ width: `${breadth.flatPct}%`, background: "#4B5563" }} />
          <div style={{ width: `${breadth.downPct}%`, background: "#F43F5E" }} />
        </div>

        <div className="pulse-grid">
          {pulseSorted.map((r) => {
            const mv = Number(r.move_pct || 0);
            const up = mv > 0.35;
            const down = mv < -0.35;
            const intensity = Math.min(1, Math.abs(mv) / maxAbsMove);
            const washAlpha = (0.045 + intensity * 0.105).toFixed(3);
            const tileBg = r.triggered
              ? "rgba(245, 158, 11, 0.13)"
              : up
              ? `rgba(16, 185, 129, ${washAlpha})`
              : down
              ? `rgba(244, 63, 94, ${washAlpha})`
              : "var(--surface-raised)";
            const barColor = r.triggered ? "#FBBF24" : up ? "#34D399" : down ? "#F43F5E" : "#4B5563";
            const barWidth = Math.max(up || down ? 10 : 4, intensity * 100);

            return (
              <button
                key={r.symbol}
                className="pulse-tile"
                onClick={() => navigate(`/equities/research/${encodeURIComponent(r.symbol)}`)}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: 6,
                  padding: "10px 12px 11px",
                  background: tileBg,
                  border: `1px solid ${r.triggered ? "var(--amber-border)" : "var(--border)"}`,
                  borderLeft: r.triggered ? "3px solid var(--amber)" : undefined,
                  color: "var(--text-primary)",
                  textAlign: "left",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 6, width: "100%" }}>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {r.symbol}
                  </span>
                  <span
                    className="mono"
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: up ? "var(--emerald)" : down ? "var(--rose)" : "var(--text-secondary)",
                      flexShrink: 0,
                    }}
                  >
                    {signed(mv, 1)}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%", fontSize: 12 }}>
                  <span className="mono" style={{ color: r.triggered ? "var(--amber-text)" : "var(--text-muted)", lineHeight: 1.1 }}>
                    {r.volume_multiple != null ? `${r.volume_multiple}x vol` : "—"}
                  </span>
                  {r.triggered && (
                    <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: "var(--amber-text)", lineHeight: 1.1 }}>
                      Alert
                    </span>
                  )}
                </div>

                {/* Proportional magnitude bar along bottom */}
                <span
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    left: 0,
                    bottom: 0,
                    height: 2.5,
                    width: `${barWidth}%`,
                    background: barColor,
                    opacity: 0.9,
                  }}
                />
              </button>
            );
          })}
        </div>

        <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 12 }}>
          Amber rail = volume &gt; {thresholds.vol}x median or move &gt; {thresholds.move}% · Bottom bar scales to session's largest move · Click any holding to open dossier
        </div>
      </div>

      {/* Needs Attention */}
      {attentionCount > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <AlertTriangle size={15} color="var(--amber)" />
            <span style={{ fontSize: 16, fontWeight: 700 }}>Needs Your Attention</span>
            <span className="pill pill-amber mono">{attentionCount}</span>
          </div>

          {movesIn.map((m) => (
            <div key={`mv-${m.symbol}`} className="panel" style={{ padding: "16px 18px", borderLeft: "3px solid var(--amber)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 6 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <button
                    onClick={() => navigate(`/equities/research/${encodeURIComponent(m.symbol)}`)}
                    className="pill pill-sky mono"
                    style={{ border: "1px solid var(--sky-border)", cursor: "pointer", fontWeight: 700 }}
                  >
                    {m.symbol}
                  </button>
                  <span className="pill pill-amber">Unusual Session Move</span>
                </div>
                <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>{m.date} close</span>
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                {m.move_pct >= 0 ? <TrendingUp size={15} color="var(--emerald)" /> : <TrendingDown size={15} color="var(--rose)" />}
                Closed at Rs {inr(m.close)} ({signed(m.move_pct)}) · Volume {m.volume_multiple}x 20-session median · Delivery {m.delivery_pct ?? "n/a"}%
              </div>
            </div>
          ))}

          {high.map((it) => (
            <div key={it.url} className="panel" style={{ padding: "16px 18px", borderLeft: "3px solid var(--rose-solid)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 6 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <button
                    onClick={() => navigate(`/equities/research/${encodeURIComponent(it.symbol)}`)}
                    className="pill pill-sky mono"
                    style={{ border: "1px solid var(--sky-border)", cursor: "pointer", fontWeight: 700 }}
                  >
                    {it.symbol}
                  </button>
                  <span className="pill pill-rose">{CAT_LABELS[it.category] || it.category}</span>
                </div>
                <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {formatDay(it.ts)}, {formatTime(it.ts)} IST
                </span>
              </div>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{shortTitle(it.title)}</div>
              {it.note && <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.55 }}>{it.note}</div>}
              <ResultsCard numbers={it.numbers} />
              <div style={{ marginTop: 10, display: "flex", gap: 12, alignItems: "center" }}>
                <a href={it.url} target="_blank" rel="noreferrer" className="pill" style={{ textDecoration: "none", color: "var(--sky-text)" }}>
                  <ExternalLink size={12} /> Open Filing PDF
                </a>
                {it.related.length > 0 && (
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>+{it.related.length} more on same day</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Moves before window */}
      {movesOut.length > 0 && (
        <div className="panel" style={{ padding: 14 }}>
          <div className="eyebrow" style={{ marginBottom: 8 }}>
            Session Alerts Prior to Selected Window ({brief.price_session})
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {movesOut.map((m) => (
              <button
                key={m.symbol}
                className="btn-secondary"
                style={{ fontSize: 13 }}
                onClick={() => navigate(`/equities/research/${encodeURIComponent(m.symbol)}`)}
              >
                <span className="mono" style={{ fontWeight: 700 }}>{m.symbol}</span>
                <span className="mono" style={{ color: m.move_pct >= 0 ? "var(--emerald)" : "var(--rose)" }}>
                  {signed(m.move_pct)}
                </span>
                <span className="mono" style={{ color: "var(--text-muted)" }}>{m.volume_multiple}x vol</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Worth a look */}
      {medium.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <FileText size={15} color="var(--sky)" />
            <span style={{ fontSize: 16, fontWeight: 700 }}>Worth a Look</span>
            <span className="pill pill-sky mono">{medium.length}</span>
          </div>
          <div className="grid-2">
            {medium.map((it) => (
              <div key={it.url} className="panel" style={{ padding: 15 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <button
                      onClick={() => navigate(`/equities/research/${encodeURIComponent(it.symbol)}`)}
                      className="pill pill-sky mono"
                      style={{ border: "1px solid var(--sky-border)", cursor: "pointer", fontWeight: 700 }}
                    >
                      {it.symbol}
                    </button>
                    <span className="pill">{CAT_LABELS[it.category] || it.category}</span>
                  </div>
                  <span className="mono" style={{ fontSize: 12, color: "var(--text-muted)" }}>{formatDay(it.ts)}</span>
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{shortTitle(it.title)}</div>
                {it.note && <div style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 8, lineHeight: 1.5 }}>{it.note}</div>}
                <a href={it.url} target="_blank" rel="noreferrer" className="pill" style={{ textDecoration: "none", color: "var(--sky-text)" }}>
                  <ExternalLink size={12} /> Filing
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Routine filings collapsible */}
      {routine.length > 0 && (
        <div className="panel" style={{ padding: 14 }}>
          <button
            onClick={() => setRoutineOpen((v) => !v)}
            className="btn-ghost"
            style={{ width: "100%", justifyContent: "space-between", padding: "4px 6px", fontSize: 14 }}
          >
            <span>{routine.length} routine filing{routine.length > 1 ? "s" : ""}, collapsed</span>
            <ChevronDown size={15} style={{ transform: routineOpen ? "rotate(180deg)" : "none" }} />
          </button>
          {routineOpen && (
            <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
              {routine.map((r) => (
                <div key={r.url} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "6px 8px", borderBottom: "1px solid var(--border)" }}>
                  <div>
                    <strong className="mono">{r.symbol}</strong>{" "}
                    <span style={{ color: "var(--text-muted)" }}>({CAT_LABELS[r.category] || r.category})</span>:{" "}
                    <span style={{ color: "var(--text-secondary)" }}>{shortTitle(r.title)}</span>
                  </div>
                  <a href={r.url} target="_blank" rel="noreferrer" style={{ color: "var(--sky-text)", flexShrink: 0 }}>
                    PDF
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
        Coverage: {brief.coverage.statement} Holding {brief.coverage.items} filings across {brief.coverage.companies} companies.
      </div>
    </div>
  );
}
