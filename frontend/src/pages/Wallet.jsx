import React, { useEffect, useState } from "react";
import { ExternalLink, Globe, Plus, Search, TrendingUp, AlertTriangle, Check } from "lucide-react";
import CardVisual from "../components/CardVisual";
import { useApp } from "../context/AppContext";
import { categoryLabel, formatBps, formatCurrency } from "../utils/format";

export default function Wallet() {
  const { market, cards, analyzeData, refreshAll, notify } = useApp();
  const [optReport, setOptReport] = useState(null);
  const [optLoading, setOptLoading] = useState(false);

  const [discoverQuery, setDiscoverQuery] = useState("");
  const [discoverResult, setDiscoverResult] = useState(null);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverError, setDiscoverError] = useState(null);

  async function loadOptimize() {
    setOptLoading(true);
    try {
      const res = await fetch(`/api/wallet/optimize?market=${market}`, { method: "POST" });
      if (res.ok) setOptReport(await res.json());
    } finally {
      setOptLoading(false);
    }
  }

  useEffect(() => {
    loadOptimize();
    setDiscoverResult(null);
    setDiscoverError(null);
  }, [market, cards.length]);

  async function toggleOwned(card, nextOwned) {
    await fetch(`/api/cards/${card.id}?market=${market}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owned: nextOwned }),
    });
    await refreshAll(market);
    await loadOptimize();
    notify(nextOwned ? `Added ${card.name} to active wallet` : `Moved ${card.name} to catalog`);
  }

  async function handleDiscover(e) {
    e.preventDefault();
    if (!discoverQuery.trim()) return;
    setDiscoverLoading(true);
    setDiscoverError(null);
    setDiscoverResult(null);
    try {
      const res = await fetch(`/api/cards/discover?market=${market}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: discoverQuery.trim(), market }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Discovery failed");
      setDiscoverResult(json);
    } catch (err) {
      setDiscoverError(err.message);
    } finally {
      setDiscoverLoading(false);
    }
  }

  async function importDiscoveredCard() {
    if (!discoverResult?.card) return;
    const res = await fetch(`/api/cards?market=${market}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ market, card: { ...discoverResult.card, owned: true } }),
    });
    if (res.ok) {
      await refreshAll(market);
      await loadOptimize();
      notify(`Imported ${discoverResult.card.name} into ${market} wallet`);
      setDiscoverResult(null);
      setDiscoverQuery("");
    }
  }

  const ownedCards = cards.filter((c) => c.owned !== false);
  const utilById = Object.fromEntries((analyzeData?.cardUtilization || []).map((u) => [u.cardId, u]));

  return (
    <div className="page-shell" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      {/* Header */}
      <div>
        <div className="eyebrow" style={{ color: "var(--emerald)", marginBottom: 4 }}>
          WALLET &amp; UPGRADE SIMULATOR ({market})
        </div>
        <h1 className="display-title" style={{ fontSize: 32, lineHeight: 1.12 }}>
          Wallet Rules, Caps &amp; Upgrade Alpha
        </h1>
      </div>

      {/* Live Card Discovery (Gemini + Google Search Grounding) */}
      <div className="panel" style={{ padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
              <Globe size={16} color="var(--sky)" /> Live Card Rule Discovery
            </div>
            <div style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 2 }}>
              Type any real credit card (e.g. {market === "IN" ? '"HDFC Infinia Metal", "HSBC Live+"' : '"Chase Freedom Unlimited", "Wells Fargo Active Cash"'}) to fetch live terms and generate structured rules.
            </div>
          </div>
        </div>

        <form onSubmit={handleDiscover} style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            className="input-field"
            style={{ flex: "1 1 300px" }}
            placeholder={market === "IN" ? "Search Indian card (e.g. HDFC Infinia, Axis Atlas)…" : "Search US card (e.g. Chase Freedom Flex, Capital One Venture X)…"}
            value={discoverQuery}
            onChange={(e) => setDiscoverQuery(e.target.value)}
          />
          <button type="submit" className="btn-primary" disabled={discoverLoading}>
            <Search size={14} />
            {discoverLoading ? "Researching Web…" : "Fetch & Structure Rules"}
          </button>
        </form>

        {discoverError && (
          <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 8, background: "var(--rose-dim)", color: "var(--rose)", fontSize: 14 }}>
            {discoverError}
          </div>
        )}

        {discoverResult?.card && (
          <div className="panel-raised" style={{ marginTop: 14, padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
              <div>
                <div className="eyebrow" style={{ color: "var(--emerald)", marginBottom: 4 }}>
                  GROUNDED EXTRACTION ({discoverResult.model})
                </div>
                <div style={{ fontSize: 17, fontWeight: 700 }}>{discoverResult.card.name}</div>
                <div className="mono" style={{ fontSize: 13, color: "var(--text-secondary)", marginTop: 2 }}>
                  {discoverResult.card.issuer} · {discoverResult.card.network} · Fee{" "}
                  {formatCurrency(discoverResult.card.annualFee, market)}/yr · Base {discoverResult.card.baseRate}%
                </div>
              </div>
              <button className="btn-primary" onClick={importDiscoveredCard}>
                <Plus size={14} /> Add to Active Wallet
              </button>
            </div>

            <div style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 10, lineHeight: 1.6 }}>
              {discoverResult.card.notes}
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
              {Object.entries(discoverResult.card.categoryRates || {}).map(([cat, rate]) => (
                <span key={cat} className="pill pill-emerald mono">
                  {categoryLabel(cat)}: {rate}%
                </span>
              ))}
            </div>

            {discoverResult.sources?.length > 0 && (
              <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
                {discoverResult.sources.map((s, idx) => (
                  <a
                    key={idx}
                    href={s.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="pill"
                    style={{ textDecoration: "none", color: "var(--sky-text)" }}
                  >
                    <ExternalLink size={12} /> {s.title}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Deterministic What-If Optimizer */}
      <div className="panel" style={{ padding: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
              <TrendingUp size={16} color="var(--emerald)" /> Deterministic Wallet What-If Simulator
            </div>
            <div style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 2 }}>
              Replays your full transaction history against unowned catalog cards to compute net annual gain after annual fees.
            </div>
          </div>

          {optReport && (
            <div className="mono" style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              Current Net Annual Value:{" "}
              <strong style={{ color: "var(--emerald)" }}>
                {formatCurrency(optReport.baseline.netAnnualValue, market)}/yr
              </strong>{" "}
              ({formatBps(optReport.baseline.optimalYieldBps)} · {formatCurrency(optReport.baseline.totalAnnualFees, market)} fees)
            </div>
          )}
        </div>

        {optLoading && !optReport ? (
          <div style={{ fontSize: 14, color: "var(--text-muted)" }}>Simulating portfolio upgrades…</div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 14 }}>
            {(optReport?.recommendations || []).map((rec) => (
              <div key={rec.cardId} className="panel-raised" style={{ padding: 16, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <span style={{ fontSize: 16, fontWeight: 700 }}>{rec.name}</span>
                    <span className={`pill mono ${rec.netAnnualGain > 0 ? "pill-emerald" : "pill-rose"}`}>
                      {rec.netAnnualGain >= 0 ? "+" : ""}
                      {formatCurrency(rec.netAnnualGain, market)}/yr net
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
                    Fee: {formatCurrency(rec.annualFee, market)}/yr · Gross lift: +{formatCurrency(rec.grossAnnualLift, market)} · +{rec.bpsLift} bps
                  </div>
                  <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.55 }}>{rec.notes}</div>
                </div>

                <button
                  className="btn-secondary"
                  style={{ width: "100%" }}
                  onClick={() => toggleOwned({ id: rec.cardId, name: rec.name }, true)}
                >
                  <Plus size={14} /> Add to Wallet &amp; Recalculate
                </button>
              </div>
            ))}
          </div>
        )}

        {optReport?.downgradeCandidates?.length > 0 && (
          <div
            style={{
              marginTop: 14,
              padding: "12px 14px",
              borderRadius: 8,
              background: "var(--amber-dim)",
              border: "1px solid var(--amber-border)",
              display: "flex",
              gap: 10,
              alignItems: "flex-start",
              fontSize: 14,
            }}
          >
            <AlertTriangle size={16} color="var(--amber)" style={{ flexShrink: 0, marginTop: 3 }} />
            <div>
              <strong>Fee-Drag Signal:</strong>{" "}
              {optReport.downgradeCandidates
                .map(
                  (d) =>
                    `${d.name} (${formatCurrency(d.annualFee, market)}/yr fee vs ${formatCurrency(d.marginalGrossContribution, market)}/yr marginal reward${d.effectiveFeeNote ? ` — ${d.effectiveFeeNote}` : ""})`
                )
                .join("; ")}
            </div>
          </div>
        )}
      </div>

      {/* Owned Cards Grid */}
      <div>
        <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>
          Active Wallet ({ownedCards.length} cards)
        </div>
        <div className="grid-2">
          {ownedCards.map((card) => {
            const util = utilById[card.id];
            const bestCategoryRates = Object.entries(card.categoryRates || {}).sort((a, b) => b[1] - a[1]);
            return (
              <div key={card.id} className="panel" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
                  <CardVisual name={card.name} network={card.network} issuer={card.issuer} compact />
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <div style={{ fontSize: 16, fontWeight: 700 }}>{card.name}</div>
                      <button
                        className="btn-ghost"
                        style={{ fontSize: 12, border: "1px solid var(--border)" }}
                        onClick={() => toggleOwned(card, false)}
                      >
                        <Check size={12} /> Owned
                      </button>
                    </div>
                    <div className="mono" style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 3 }}>
                      {card.issuer} · Fee {card.annualFee === 0 ? "Free" : formatCurrency(card.annualFee, market) + "/yr"} · Base {card.baseRate}%
                    </div>
                    {util && (
                      <div className="mono" style={{ fontSize: 13, color: "var(--emerald)", marginTop: 6 }}>
                        {formatCurrency(util.spend, market)} spend · {formatCurrency(util.rewards, market)} earned ({formatBps(util.effectiveBps)})
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {bestCategoryRates.map(([cat, rate]) => (
                    <span key={cat} className="pill pill-emerald mono">
                      {categoryLabel(cat)}: {rate}%
                    </span>
                  ))}
                  {(card.merchantOverrides || []).map((ov, idx) => (
                    <span key={idx} className="pill pill-sky mono">
                      {ov.label}: {ov.rate}%
                    </span>
                  ))}
                  {(card.exclusions || []).length > 0 && (
                    <span className="pill pill-rose">
                      Excl: {card.exclusions.join(", ")}
                    </span>
                  )}
                </div>

                {util?.caps?.map((cap) => (
                  <div key={cap.capId} style={{ fontSize: 12 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                      <span style={{ color: "var(--text-secondary)" }}>{cap.label}</span>
                      <span className="mono">
                        {formatCurrency(cap.used, market)} / {formatCurrency(cap.limit, market)} ({cap.utilizationPct}%)
                      </span>
                    </div>
                    <div style={{ height: 5, borderRadius: 99, background: "rgba(255,255,255,0.08)" }}>
                      <div
                        style={{
                          height: "100%",
                          width: `${cap.utilizationPct}%`,
                          borderRadius: 99,
                          background: cap.status === "EXHAUSTED" ? "var(--rose)" : "var(--amber)",
                        }}
                      />
                    </div>
                  </div>
                ))}

                <div style={{ fontSize: 14, color: "var(--text-secondary)", lineHeight: 1.55 }}>{card.notes}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
