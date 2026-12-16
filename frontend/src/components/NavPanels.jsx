import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Cpu, RotateCcw, Search, TrendingUp, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import { categoryLabel, formatBps, formatCurrency } from "../utils/format";

function Backdrop({ onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 240,
        background: "rgba(0,0,0,0.55)",
        backdropFilter: "blur(3px)",
      }}
    />
  );
}

function SlidePanel({ title, subtitle, onClose, children }) {
  return (
    <>
      <Backdrop onClick={onClose} />
      <aside
        style={{
          position: "fixed",
          top: "var(--nav-h)",
          right: 0,
          bottom: 0,
          width: "min(390px, 100vw)",
          zIndex: 260,
          background: "var(--surface)",
          borderLeft: "1px solid var(--border-strong)",
          display: "flex",
          flexDirection: "column",
          boxShadow: "-20px 0 60px rgba(0,0,0,0.5)",
        }}
      >
        <div
          style={{
            padding: "18px 20px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{title}</div>
            {subtitle && <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>{subtitle}</div>}
          </div>
          <button onClick={onClose} className="btn-ghost" style={{ padding: 5 }}>
            <X size={16} />
          </button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: 18 }}>{children}</div>
      </aside>
    </>
  );
}

export function SearchPanel({ onClose }) {
  const { analyzeData, cards, market, setInspectedTxn } = useApp();
  const [query, setQuery] = useState("");
  const inputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const q = query.trim().toLowerCase();
  const txns = q
    ? (analyzeData?.enrichedTransactions || [])
        .filter((t) => t.merchant.toLowerCase().includes(q) || t.cardUsed.toLowerCase().includes(q))
        .slice(0, 6)
    : [];
  const cats = q
    ? (analyzeData?.byCategory || []).filter((c) => categoryLabel(c.category).toLowerCase().includes(q))
    : [];
  const matchedCards = q
    ? (cards || []).filter((c) => c.name.toLowerCase().includes(q) || c.issuer?.toLowerCase().includes(q))
    : [];

  return (
    <>
      <Backdrop onClick={onClose} />
      <div
        className="panel"
        style={{
          position: "fixed",
          top: "calc(var(--nav-h) + 12px)",
          left: "50%",
          transform: "translateX(-50%)",
          width: "min(600px, 94vw)",
          zIndex: 280,
          overflow: "hidden",
          boxShadow: "0 24px 64px rgba(0,0,0,0.65)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "13px 16px",
            borderBottom: "1px solid var(--border)",
          }}
        >
          <Search size={16} color="var(--text-muted)" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search merchants, cards, or categories…"
            style={{
              flex: 1,
              background: "none",
              border: "none",
              outline: "none",
              color: "var(--text-primary)",
              fontSize: 14,
            }}
          />
          {query && (
            <button onClick={() => setQuery("")} className="btn-ghost" style={{ padding: 4 }}>
              <X size={14} />
            </button>
          )}
        </div>

        <div style={{ maxHeight: 400, overflowY: "auto", padding: 10 }}>
          {!q && (
            <div style={{ padding: 24, textAlign: "center", fontSize: 14, color: "var(--text-muted)" }}>
              Type a merchant (e.g. Whole Foods, Swiggy), card, or category
            </div>
          )}

          {q && txns.length === 0 && cats.length === 0 && matchedCards.length === 0 && (
            <div style={{ padding: 24, textAlign: "center", fontSize: 14, color: "var(--text-muted)" }}>
              No results matching "{query}"
            </div>
          )}

          {txns.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div className="eyebrow" style={{ padding: "4px 10px 6px" }}>
                Transactions (click to audit)
              </div>
              {txns.map((t) => (
                <div
                  key={t.id}
                  className="table-row-hover"
                  onClick={() => {
                    setInspectedTxn(t);
                    onClose();
                  }}
                  style={{
                    padding: "9px 10px",
                    borderRadius: 8,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    cursor: "pointer",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{t.merchant}</div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {t.date} · {t.cardUsed}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div className="mono" style={{ fontSize: 14, fontWeight: 600 }}>
                      {formatCurrency(t.amount, market)}
                    </div>
                    {!t.isOptimal && (
                      <div className="mono" style={{ fontSize: 12, color: "var(--rose)" }}>
                        +{formatCurrency(t.missed, market)} missed
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {cats.length > 0 && (
            <div style={{ marginBottom: 10 }}>
              <div className="eyebrow" style={{ padding: "4px 10px 6px" }}>
                Categories
              </div>
              {cats.map((c) => (
                <div
                  key={c.category}
                  className="table-row-hover"
                  onClick={() => {
                    navigate(`/credit/ledger?category=${c.category}`);
                    onClose();
                  }}
                  style={{
                    padding: "9px 10px",
                    borderRadius: 8,
                    display: "flex",
                    justifyContent: "space-between",
                    cursor: "pointer",
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{categoryLabel(c.category)}</span>
                  <span className="mono" style={{ fontSize: 13, color: "var(--rose)" }}>
                    {formatCurrency(c.missed, market)} missed
                  </span>
                </div>
              ))}
            </div>
          )}

          {matchedCards.length > 0 && (
            <div>
              <div className="eyebrow" style={{ padding: "4px 10px 6px" }}>
                Cards
              </div>
              {matchedCards.map((c) => (
                <div
                  key={c.id}
                  className="table-row-hover"
                  onClick={() => {
                    navigate("/credit/wallet");
                    onClose();
                  }}
                  style={{
                    padding: "9px 10px",
                    borderRadius: 8,
                    display: "flex",
                    justifyContent: "space-between",
                    cursor: "pointer",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{c.name}</div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      {c.issuer} · {c.owned !== false ? "In Wallet" : "Catalog Candidate"}
                    </div>
                  </div>
                  <span className="mono" style={{ fontSize: 13, color: "var(--emerald)" }}>
                    {c.annualFee === 0 ? "No Fee" : `${formatCurrency(c.annualFee, market)}/yr`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export function NotificationsPanel({ onClose }) {
  const { analyzeData, market, setInspectedTxn } = useApp();
  const alerts = analyzeData?.alerts || [];
  const missed = (analyzeData?.topMissedTransactions || []).slice(0, 4);

  return (
    <SlidePanel title="Portfolio Alerts" subtitle="Live cap, milestone & leakage signals" onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {alerts.map((a) => (
          <div
            key={a.id}
            className="panel-raised"
            style={{
              padding: 13,
              borderColor:
                a.severity === "critical"
                  ? "var(--rose-border)"
                  : a.severity === "warning"
                  ? "rgba(245,158,11,0.3)"
                  : "var(--border)",
            }}
          >
            <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
              {a.severity === "critical" || a.severity === "warning" ? (
                <AlertTriangle
                  size={15}
                  color={a.severity === "critical" ? "var(--rose)" : "var(--amber)"}
                  style={{ flexShrink: 0, marginTop: 2 }}
                />
              ) : (
                <TrendingUp size={15} color="var(--emerald)" style={{ flexShrink: 0, marginTop: 2 }} />
              )}
              <div>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>{a.title}</div>
                <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.55 }}>{a.detail}</div>
              </div>
            </div>
          </div>
        ))}

        {missed.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <div className="eyebrow" style={{ marginBottom: 8 }}>
              Recent Leakage Events (Click to Audit)
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {missed.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setInspectedTxn(t);
                    onClose();
                  }}
                  className="panel-raised table-row-hover"
                  style={{
                    padding: "10px 12px",
                    textAlign: "left",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    color: "var(--text-primary)",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{t.merchant}</div>
                    <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                      Used {t.cardUsed} → Use {t.optimalCard}
                    </div>
                  </div>
                  <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: "var(--rose)" }}>
                    +{formatCurrency(t.missed, market)} ({formatBps(t.leakageBps)})
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </SlidePanel>
  );
}

export function SettingsPanel({ onClose }) {
  const { market, settings, aiStatus, updateSettingsPatch, resetDemoData } = useApp();
  const [goalInput, setGoalInput] = useState(String(settings?.monthlyGoal ?? 120));
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setGoalInput(String(settings?.monthlyGoal ?? (market === "IN" ? 2500 : 120)));
  }, [settings?.monthlyGoal, market]);

  return (
    <SlidePanel title="Workspace Settings" subtitle={`${market} market preferences & AI status`} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div className="panel-raised" style={{ padding: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <Cpu size={15} color={aiStatus?.configured ? "var(--emerald)" : "var(--sky)"} />
            <span style={{ fontSize: 14, fontWeight: 700 }}>
              {aiStatus?.configured ? `${aiStatus.displayName || "Gemini 4 Hydrogen"} Active` : "Deterministic Fallback Mode"}
            </span>
          </div>
          <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.55 }}>
            {aiStatus?.configured
              ? `Using ${aiStatus.displayName || aiStatus.model} for tool-calling chat, multimodal PDF/receipt ingestion, and Google Search card grounding.`
              : "Add GEMINI_API_KEY in backend/.env to enable multimodal PDF/image extraction and Google Search grounding. Deterministic math & tool agent work locally right now."}
          </div>
        </div>

        <div>
          <label className="eyebrow" style={{ display: "block", marginBottom: 8 }}>
            Monthly Reward Target ({market === "IN" ? "INR ₹" : "USD $"})
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              type="number"
              className="input-field mono"
              value={goalInput}
              onChange={(e) => setGoalInput(e.target.value)}
            />
            <button
              className="btn-primary"
              onClick={() => updateSettingsPatch({ monthlyGoal: Math.max(1, Number(goalInput || 100)) })}
            >
              Save
            </button>
          </div>
        </div>

        <div className="panel-raised" style={{ padding: 14 }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Demo State Management</div>
          <div style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 12, lineHeight: 1.5 }}>
            Restore {market} cards, transactions, and settings back to the clean seeded demo state.
          </div>
          <button
            className="btn-secondary"
            disabled={resetting}
            onClick={async () => {
              setResetting(true);
              await resetDemoData();
              setResetting(false);
              onClose();
            }}
            style={{ width: "100%", color: "var(--rose)", borderColor: "var(--rose-border)" }}
          >
            <RotateCcw size={14} />
            {resetting ? "Resetting..." : `Reset ${market} Demo Data`}
          </button>
        </div>
      </div>
    </SlidePanel>
  );
}
