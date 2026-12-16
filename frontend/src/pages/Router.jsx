import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, CheckCircle2, PlusCircle, Zap } from "lucide-react";
import CardVisual from "../components/CardVisual";
import { useApp } from "../context/AppContext";
import { CATEGORY_KEYS, categoryLabel, formatBps, formatCurrency } from "../utils/format";

const PRESETS = {
  US: [
    { label: "Whole Foods $185", merchant: "Whole Foods Market", amount: 185, category: "groceries" },
    { label: "Trader Joe's $160 (Cap Test)", merchant: "Trader Joe's", amount: 160, category: "groceries" },
    { label: "Delta Flight $520", merchant: "Delta Airlines", amount: 520, category: "travel" },
    { label: "Amazon $310", merchant: "Amazon.com", amount: 310, category: "online_shopping" },
    { label: "Monthly Rent $2,200", merchant: "Avalon Apartments Rent", amount: 2200, category: "rent" },
  ],
  IN: [
    { label: "Swiggy ₹2,200 (Cap Test)", merchant: "Swiggy", amount: 2200, category: "dining" },
    { label: "Amazon.in ₹14,999", merchant: "Amazon.in", amount: 14999, category: "online_shopping" },
    { label: "Flipkart ₹9,500", merchant: "Flipkart", amount: 9500, category: "online_shopping" },
    { label: "IndiGo Flight ₹11,200", merchant: "IndiGo Airlines", amount: 11200, category: "travel" },
    { label: "BigBasket ₹3,400", merchant: "BigBasket", amount: 3400, category: "groceries" },
  ],
};

export default function Router() {
  const { market, refreshAll, notify, analyzeData } = useApp();
  const navigate = useNavigate();

  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [logging, setLogging] = useState(false);
  const [loggedDone, setLoggedDone] = useState(false);
  const [error, setError] = useState(null);

  const billingMonth = analyzeData?.summary?.latestMonth || new Date().toISOString().slice(0, 7);

  async function evaluate(m = merchant, a = amount, c = category) {
    if (!String(m).trim() || !a || Number(a) <= 0) return;
    setLoading(true);
    setError(null);
    setLoggedDone(false);
    try {
      const res = await fetch(`/api/recommend?market=${market}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          market,
          merchant: String(m).trim(),
          amount: Number(a),
          category: c || undefined,
          month: billingMonth,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Routing evaluation failed");
      setResult(json);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function logToLedger() {
    if (!result?.best) return;
    setLogging(true);
    try {
      const res = await fetch(`/api/transactions?market=${market}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          market,
          merchant: result.merchant,
          amount: result.amount,
          category: result.resolvedCategory,
          cardUsed: result.best.cardName,
          cashbackEarned: result.best.rewardAmount,
          date: `${billingMonth}-18`,
        }),
      });
      if (!res.ok) throw new Error("Failed to log transaction");
      await refreshAll(market);
      setLoggedDone(true);
      notify(`Logged ${result.merchant} on ${result.best.cardName} to ${market} ledger`);
    } catch (e) {
      notify(e.message, "rose");
    } finally {
      setLogging(false);
    }
  }

  return (
    <div className="page-shell" style={{ maxWidth: 1040 }}>
      <div style={{ marginBottom: 22 }}>
        <div className="eyebrow" style={{ color: "var(--emerald)", marginBottom: 4 }}>
          SPEND ROUTER · CYCLE {billingMonth}
        </div>
        <h1 className="display-title" style={{ fontSize: 32, lineHeight: 1.12, marginBottom: 8 }}>
          Route Every Purchase at Checkout
        </h1>
        <p style={{ fontSize: 15, color: "var(--text-secondary)", maxWidth: 680 }}>
          Evaluates merchant overrides, category exclusions, and remaining monthly bonus cap headroom in{" "}
          <span className="mono">{billingMonth}</span> before recommending a card.
        </p>
      </div>

      {/* Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          evaluate();
        }}
        className="panel router-form"
        style={{
          padding: 14,
          marginBottom: 14,
        }}
      >
        <input
          className="input-field"
          placeholder={market === "IN" ? "Merchant (e.g. Swiggy, Flipkart, IndiGo)" : "Merchant (e.g. Whole Foods, Delta, Amazon)"}
          value={merchant}
          onChange={(e) => setMerchant(e.target.value)}
        />
        <input
          type="number"
          min="1"
          step="any"
          className="input-field mono"
          placeholder={market === "IN" ? "₹ Amount" : "$ Amount"}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <select
          className="input-field"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">Auto-detect category</option>
          {CATEGORY_KEYS.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c)}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-primary" disabled={loading} style={{ height: 39 }}>
          <Zap size={14} />
          {loading ? "Routing…" : "Route Spend"}
        </button>
      </form>

      {/* Presets */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 24, alignItems: "center" }}>
        <span className="eyebrow">Test Traps:</span>
        {(PRESETS[market] || []).map((p) => (
          <button
            key={p.label}
            type="button"
            className="btn-secondary"
            style={{ padding: "5px 11px", fontSize: 13 }}
            onClick={() => {
              setMerchant(p.merchant);
              setAmount(String(p.amount));
              setCategory(p.category);
              evaluate(p.merchant, p.amount, p.category);
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          style={{
            padding: "12px 14px",
            borderRadius: 10,
            background: "var(--rose-dim)",
            border: "1px solid var(--rose-border)",
            color: "var(--rose)",
            marginBottom: 18,
          }}
        >
          {error}
        </div>
      )}

      {result?.best && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Hero Winner */}
          <div className="panel" style={{ padding: 22, borderColor: "var(--emerald-border)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="pill pill-emerald">OPTIMAL OWNED CARD</span>
                <span className="pill">{categoryLabel(result.resolvedCategory)}</span>
                <span className="pill mono">{result.classificationSource}</span>
              </div>
              <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: "var(--emerald)" }}>
                +{formatBps(result.best.effectiveBps)} effective yield
                {result.rankedOwned?.[1] && result.best.rewardAmount > result.rankedOwned[1].rewardAmount
                  ? ` · +${formatCurrency(result.best.rewardAmount - result.rankedOwned[1].rewardAmount, market)} vs runner-up`
                  : ""}
              </span>
            </div>

            <div style={{ display: "flex", gap: 22, alignItems: "center", flexWrap: "wrap" }}>
              <CardVisual name={result.best.cardName} network={result.best.network} issuer={result.best.issuer} />

              <div style={{ flex: 1, minWidth: 260 }}>
                <div style={{ fontSize: 24, fontWeight: 700, marginBottom: 4 }}>{result.best.cardName}</div>
                <div style={{ fontSize: 14, color: "var(--text-secondary)", marginBottom: 10 }}>
                  Earns{" "}
                  <strong className="mono" style={{ color: "var(--emerald)", fontSize: 16 }}>
                    {formatCurrency(result.best.rewardAmount, market)}
                  </strong>{" "}
                  ({result.best.effectiveRatePct}%) via{" "}
                  <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>{result.best.matchedRule}</span>
                </div>

                <div
                  className="mono"
                  style={{
                    padding: "9px 12px",
                    borderRadius: 8,
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                    fontSize: 12,
                    color: "var(--text-secondary)",
                    marginBottom: 12,
                  }}
                >
                  {result.best.formula}
                </div>

                <div style={{ fontSize: 14, color: "var(--text-primary)", lineHeight: 1.6, marginBottom: 14 }}>
                  {result.reasoning}
                </div>

                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <button
                    className="btn-primary"
                    disabled={logging || loggedDone}
                    onClick={logToLedger}
                  >
                    {loggedDone ? (
                      <>
                        <CheckCircle2 size={14} /> Logged to Ledger
                      </>
                    ) : (
                      <>
                        <PlusCircle size={14} /> {logging ? "Logging…" : "Log Purchase to Ledger"}
                      </>
                    )}
                  </button>
                  {loggedDone && (
                    <button className="btn-secondary" onClick={() => navigate("/credit/ledger")}>
                      View in Ledger <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Catalog Upgrade Hint */}
          {result.catalogUpgradeHint && (
            <div
              className="panel-raised"
              style={{
                padding: "14px 18px",
                borderColor: "rgba(56, 189, 248, 0.3)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
              }}
            >
              <div>
                <div className="eyebrow" style={{ color: "var(--sky-text)", marginBottom: 4 }}>
                  UNOWNED CATALOG UPGRADE SIGNAL
                </div>
                <div style={{ fontSize: 14 }}>
                  <strong>{result.catalogUpgradeHint.cardName}</strong> would earn{" "}
                  <strong className="mono" style={{ color: "var(--sky-text)" }}>
                    {formatCurrency(result.catalogUpgradeHint.rewardAmount, market)}
                  </strong>{" "}
                  (+{formatBps(result.catalogUpgradeHint.bpsLift)} higher than your wallet).
                </div>
              </div>
              <button className="btn-secondary" onClick={() => navigate("/credit/wallet")}>
                Simulate in Wallet <ArrowRight size={13} />
              </button>
            </div>
          )}

          {/* Full Ranked Owned Table */}
          <div className="panel" style={{ padding: 20 }}>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>
              All Owned Cards Comparison ({result.rankedOwned.length} cards)
            </div>
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                    <th className="eyebrow" style={{ padding: "8px 8px 10px 0" }}>Card</th>
                    <th className="eyebrow" style={{ padding: "8px" }}>Matched Rule</th>
                    <th className="eyebrow" style={{ padding: "8px" }}>Formula</th>
                    <th className="eyebrow" style={{ padding: "8px", minWidth: 140 }}>Yield</th>
                    <th className="eyebrow" style={{ padding: "8px 0 10px 8px", textAlign: "right" }}>Reward</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rankedOwned.map((c, idx) => {
                    const maxBps = Math.max(...result.rankedOwned.map((x) => x.effectiveBps || 0), 1);
                    const barPct = Math.max(c.effectiveBps > 0 ? 6 : 0, (c.effectiveBps / maxBps) * 100);
                    return (
                    <tr key={c.cardId} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ padding: "12px 8px 12px 0", fontWeight: 600 }}>
                        {idx === 0 && <span style={{ color: "var(--emerald)", marginRight: 6 }}>★</span>}
                        {c.cardName}
                      </td>
                      <td style={{ padding: "12px 8px", color: c.isExcluded ? "var(--rose)" : "var(--text-secondary)" }}>
                        {c.matchedRule}
                      </td>
                      <td className="mono" style={{ padding: "12px 8px", fontSize: 12, color: "var(--text-secondary)" }}>
                        {c.formula}
                      </td>
                      <td style={{ padding: "12px 8px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div style={{ flex: 1, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.07)", overflow: "hidden" }}>
                            <div
                              style={{
                                width: `${barPct}%`,
                                height: "100%",
                                borderRadius: 3,
                                background: idx === 0 ? "#34D399" : c.isExcluded ? "#F43F5E" : "#5CC8FF",
                              }}
                            />
                          </div>
                          <span className="mono" style={{ fontSize: 12, minWidth: 56, textAlign: "right", color: idx === 0 ? "var(--emerald)" : "var(--text-secondary)" }}>
                            {formatBps(c.effectiveBps)}
                          </span>
                        </div>
                      </td>
                      <td
                        className="mono"
                        style={{
                          padding: "12px 0 12px 8px",
                          textAlign: "right",
                          fontWeight: 700,
                          color: idx === 0 ? "var(--emerald)" : c.isExcluded ? "var(--rose)" : "var(--text-primary)",
                        }}
                      >
                        {formatCurrency(c.rewardAmount, market)}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
