import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle, Bot, ChevronDown, ExternalLink, Send, Sparkles, Terminal } from "lucide-react";
import { useApp } from "../context/AppContext";
import { formatBps, formatCurrency } from "../utils/format";

const STARTERS = {
  US: [
    "Audit my biggest missed cashback leaks across the portfolio",
    "Which card should I use for $180 at Whole Foods right now?",
    "Check my Citi Custom Cash monthly cap utilization",
    "Should I add Bilt Mastercard to my wallet net of annual fees?",
  ],
  IN: [
    "Audit my biggest missed cashback leaks across the portfolio",
    "Which card should I use for ₹2,200 on Swiggy right now?",
    "Check my HDFC Swiggy monthly bonus cap headroom",
    "Should I add SBI Cashback net of its ₹999 annual fee?",
  ],
};

function renderMarkdown(text) {
  return String(text || "").split("\n").map((line, i, arr) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, j) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={j}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={j}
            className="mono"
            style={{
              padding: "1px 5px",
              borderRadius: 4,
              background: "rgba(255,255,255,0.08)",
              fontSize: 12,
            }}
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });
    return (
      <span key={i}>
        {parts}
        {i < arr.length - 1 && <br />}
      </span>
    );
  });
}

function ToolTraceAccordion({ trace = [], mode, modelDisplayName }) {
  const [open, setOpen] = useState(false);
  if (!trace || trace.length === 0) return null;

  return (
    <div style={{ marginTop: 8 }}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="btn-ghost"
        style={{
          padding: "4px 9px",
          border: "1px solid var(--border)",
          background: "var(--surface-raised)",
          fontSize: 11,
          color: "var(--emerald)",
        }}
      >
        <Terminal size={11} />
        {trace.length} deterministic tool{trace.length > 1 ? "s" : ""} called ·{" "}
        {mode === "gemini-live" ? (modelDisplayName || "Gemini 4 Hydrogen") : "Local Engine"}
        <ChevronDown
          size={12}
          style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}
        />
      </button>

      {open && (
        <div
          className="panel-raised"
          style={{ marginTop: 6, padding: 10, display: "flex", flexDirection: "column", gap: 8, fontSize: 11 }}
        >
          {trace.map((t, idx) => (
            <div key={idx} style={{ borderBottom: idx < trace.length - 1 ? "1px solid var(--border)" : "none", paddingBottom: idx < trace.length - 1 ? 8 : 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                <span className="mono" style={{ fontWeight: 700, color: "var(--sky)" }}>
                  {t.name}({JSON.stringify(t.args || {})})
                </span>
                <span className="mono" style={{ color: "var(--text-muted)" }}>
                  {t.durationMs}ms
                </span>
              </div>
              <div style={{ color: "var(--text-secondary)" }}>{t.summary}</div>
              {t.sources?.length > 0 && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 5 }}>
                  {t.sources.map((s, si) => (
                    <a
                      key={si}
                      href={s.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="pill"
                      style={{ textDecoration: "none", color: "var(--sky)", fontSize: 10 }}
                    >
                      <ExternalLink size={10} /> {s.title}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Agent() {
  const { market, analyzeData, settings, aiStatus } = useApp();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    setMessages([]);
  }, [market]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function sendMessage(text) {
    const clean = String(text || "").trim();
    if (!clean || loading) return;

    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    const nextMessages = [...messages, { role: "user", content: clean }];
    setMessages(nextMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`/api/chat?market=${market}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean, history, market }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Agent request failed");
      setMessages([
        ...nextMessages,
        {
          role: "assistant",
          content: json.reply,
          toolTrace: json.toolTrace || [],
          mode: json.mode,
          modelDisplayName: json.modelDisplayName,
        },
      ]);
    } catch (err) {
      setMessages([
        ...nextMessages,
        { role: "assistant", content: `Error: ${err.message}`, toolTrace: [] },
      ]);
    } finally {
      setLoading(false);
    }
  }

  // Real live context rail data
  const topCard = [...(analyzeData?.cardUtilization || [])].sort((a, b) => b.rewards - a.rewards)[0];
  const topAlert = analyzeData?.alerts?.[0];
  const latestMonthRewards = analyzeData?.summary?.latestMonthRewards || 0;
  const monthlyGoal = Number(settings?.monthlyGoal || (market === "IN" ? 2500 : 120));
  const goalPct = Math.min(100, Math.round((latestMonthRewards / Math.max(1, monthlyGoal)) * 100));
  const totalToolsUsed = messages.reduce((s, m) => s + (m.toolTrace?.length || 0), 0);

  return (
    <div style={{ display: "flex", height: "calc(100vh - var(--nav-h))", overflow: "hidden" }}>
      {/* Main chat pane */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div
          style={{
            padding: "14px 24px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
              <Bot size={17} color="var(--emerald)" /> Bips Tool-Calling Analyst ({market})
            </div>
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              Grounded in your live ledger, deterministic rules engine, and Google Search
            </div>
          </div>
          <span className={`pill ${aiStatus?.configured ? "pill-emerald" : "pill-sky"}`}>
            <Sparkles size={11} />
            {aiStatus?.configured ? `${aiStatus.displayName || aiStatus.model} · Live Tools` : "Deterministic Tool Agent"}
          </span>
        </div>

        {/* Messages */}
        <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: 14 }}>
          {messages.length === 0 && (
            <div style={{ margin: "auto", maxWidth: 580, textAlign: "center", padding: "24px 0" }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: "var(--emerald-dim)",
                  border: "1px solid var(--emerald-border)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--emerald)",
                  marginBottom: 12,
                }}
              >
                <Bot size={22} />
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 6 }}>
                Ask Bips Anything About Your {market} Portfolio
              </div>
              <div style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 18 }}>
                Every number is queried from the deterministic engine and cited with an inspectable tool trace.
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                {(STARTERS[market] || []).map((q) => (
                  <button key={q} className="btn-secondary" style={{ fontSize: 12 }} onClick={() => sendMessage(q)}>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: m.role === "user" ? "flex-end" : "flex-start",
              }}
            >
              <div
                style={{
                  maxWidth: "78%",
                  padding: "12px 16px",
                  borderRadius: m.role === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                  background: m.role === "user" ? "var(--emerald-dim)" : "var(--surface)",
                  border: `1px solid ${m.role === "user" ? "var(--emerald-border)" : "var(--border)"}`,
                  fontSize: 13,
                  lineHeight: 1.65,
                }}
              >
                {m.role === "assistant" ? renderMarkdown(m.content) : m.content}
              </div>
              {m.role === "assistant" && (
                <ToolTraceAccordion trace={m.toolTrace} mode={m.mode} modelDisplayName={m.modelDisplayName} />
              )}
            </div>
          ))}

          {loading && (
            <div className="panel" style={{ alignSelf: "flex-start", padding: "10px 14px", fontSize: 12, color: "var(--text-secondary)" }}>
              Running deterministic tools &amp; synthesizing response…
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          style={{
            padding: "12px 18px",
            borderTop: "1px solid var(--border)",
            background: "var(--surface)",
            display: "flex",
            gap: 10,
          }}
        >
          <input
            className="input-field"
            placeholder={`Ask about ${market} transactions, caps, or card terms…`}
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" className="btn-primary" disabled={loading || !input.trim()}>
            <Send size={14} /> Send
          </button>
        </form>
      </div>

      {/* Live Context Rail (100% real data) */}
      <aside
        style={{
          width: 280,
          flexShrink: 0,
          borderLeft: "1px solid var(--border)",
          background: "var(--surface)",
          padding: 18,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div className="eyebrow">Live Portfolio Context</div>

        {topCard && (
          <div className="panel-raised" style={{ padding: 13 }}>
            <div className="eyebrow" style={{ marginBottom: 4 }}>
              Top Earning Card
            </div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{topCard.name}</div>
            <div className="mono" style={{ fontSize: 12, color: "var(--emerald)", marginTop: 3 }}>
              {formatCurrency(topCard.rewards, market)} earned ({formatBps(topCard.effectiveBps)})
            </div>
          </div>
        )}

        {topAlert && (
          <div
            className="panel-raised"
            style={{
              padding: 13,
              borderColor: "rgba(245,158,11,0.3)",
              background: "var(--amber-dim)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--amber)", fontSize: 11, fontWeight: 700, marginBottom: 4 }}>
              <AlertTriangle size={13} /> LIVE SIGNAL
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 3 }}>{topAlert.title}</div>
            <div style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.5 }}>{topAlert.detail}</div>
          </div>
        )}

        <div className="panel-raised" style={{ padding: 13 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginBottom: 6 }}>
            <span className="eyebrow">{analyzeData?.summary?.latestMonthLabel || "Latest"} Goal</span>
            <span className="mono" style={{ fontWeight: 600 }}>
              {formatCurrency(latestMonthRewards, market)} / {formatCurrency(monthlyGoal, market)}
            </span>
          </div>
          <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.08)", overflow: "hidden", marginBottom: 6 }}>
            <div style={{ height: "100%", width: `${goalPct}%`, background: "var(--emerald)", borderRadius: 99 }} />
          </div>
          <div className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>
            {goalPct}% of monthly reward target
          </div>
        </div>

        <div className="panel-raised" style={{ padding: 13 }}>
          <div className="eyebrow" style={{ marginBottom: 6 }}>Session Telemetry</div>
          <div className="mono" style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Tool calls executed: <strong style={{ color: "var(--sky)" }}>{totalToolsUsed}</strong>
          </div>
        </div>
      </aside>
    </div>
  );
}
