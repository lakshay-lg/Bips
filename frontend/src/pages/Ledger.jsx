import React, { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Download, Plus, Search, Trash2, Upload } from "lucide-react";
import { useApp } from "../context/AppContext";
import {
  CATEGORY_KEYS,
  categoryLabel,
  exportTransactionsCSV,
  formatBps,
  formatCurrency,
} from "../utils/format";

export default function Ledger() {
  const { analyzeData, cards, market, setInspectedTxn, setIngestOpen, refreshAll, notify } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState("");
  const [onlyMissed, setOnlyMissed] = useState(() => searchParams.get("filter") === "missed");
  const [catFilter, setCatFilter] = useState(() => searchParams.get("category") || "all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [showAdd, setShowAdd] = useState(false);

  // Manual add form
  const ownedCards = (cards || []).filter((c) => c.owned !== false);
  const [newTxn, setNewTxn] = useState({
    date: new Date().toISOString().slice(0, 10),
    merchant: "",
    amount: "",
    category: "",
    cardUsed: "",
  });

  const allTxns = analyzeData?.enrichedTransactions || [];
  const months = useMemo(
    () => [...new Set(allTxns.map((t) => t.month))].sort().reverse(),
    [allTxns]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTxns.filter((t) => {
      if (onlyMissed && t.isOptimal) return false;
      if (catFilter !== "all" && t.category !== catFilter) return false;
      if (monthFilter !== "all" && t.month !== monthFilter) return false;
      if (q && !t.merchant.toLowerCase().includes(q) && !t.cardUsed.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allTxns, onlyMissed, catFilter, monthFilter, search]);

  async function handleAdd(e) {
    e.preventDefault();
    if (!newTxn.merchant.trim() || !newTxn.amount) return;
    const res = await fetch(`/api/transactions?market=${market}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        market,
        date: newTxn.date,
        merchant: newTxn.merchant.trim(),
        amount: Number(newTxn.amount),
        category: newTxn.category || undefined,
        cardUsed: newTxn.cardUsed || ownedCards[0]?.name,
      }),
    });
    if (res.ok) {
      await refreshAll(market);
      setNewTxn({ date: new Date().toISOString().slice(0, 10), merchant: "", amount: "", category: "", cardUsed: "" });
      setShowAdd(false);
      notify("Transaction added and audited");
    }
  }

  async function handleDelete(e, id) {
    e.stopPropagation();
    const res = await fetch(`/api/transactions/${id}?market=${market}`, { method: "DELETE" });
    if (res.ok) {
      await refreshAll(market);
      notify("Removed transaction");
    }
  }

  const totalShownSpend = filtered.reduce((s, t) => s + t.amount, 0);
  const totalShownMissed = filtered.reduce((s, t) => s + t.missed, 0);

  return (
    <div className="page-shell" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div className="eyebrow" style={{ color: "var(--emerald)", marginBottom: 6 }}>
            AUDITED TRANSACTION LEDGER ({market})
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em" }}>
            Full Spend &amp; Formula Lineage
          </h1>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn-secondary" onClick={() => setIngestOpen(true)}>
            <Upload size={14} /> Import Statement
          </button>
          <button className="btn-secondary" onClick={() => setShowAdd((v) => !v)}>
            <Plus size={14} /> Add Transaction
          </button>
          <button className="btn-primary" onClick={() => exportTransactionsCSV(filtered, market)}>
            <Download size={14} /> Export Audited CSV
          </button>
        </div>
      </div>

      {/* Add Transaction Inline Panel */}
      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="panel"
          style={{
            padding: 16,
            display: "grid",
            gridTemplateColumns: "0.9fr 1.4fr 0.8fr 1fr 1.2fr auto",
            gap: 10,
            alignItems: "center",
          }}
        >
          <input
            type="date"
            className="input-field mono"
            value={newTxn.date}
            onChange={(e) => setNewTxn({ ...newTxn, date: e.target.value })}
          />
          <input
            className="input-field"
            placeholder="Merchant name"
            value={newTxn.merchant}
            onChange={(e) => setNewTxn({ ...newTxn, merchant: e.target.value })}
          />
          <input
            type="number"
            min="1"
            step="any"
            className="input-field mono"
            placeholder={market === "IN" ? "₹ Amount" : "$ Amount"}
            value={newTxn.amount}
            onChange={(e) => setNewTxn({ ...newTxn, amount: e.target.value })}
          />
          <select
            className="input-field"
            value={newTxn.category}
            onChange={(e) => setNewTxn({ ...newTxn, category: e.target.value })}
          >
            <option value="">Auto category</option>
            {CATEGORY_KEYS.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
          <select
            className="input-field"
            value={newTxn.cardUsed || ownedCards[0]?.name || ""}
            onChange={(e) => setNewTxn({ ...newTxn, cardUsed: e.target.value })}
          >
            {ownedCards.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <button type="submit" className="btn-primary">
            Save
          </button>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="panel" style={{ padding: 12, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ flex: "1 1 220px", position: "relative", display: "flex", alignItems: "center" }}>
          <Search size={14} color="var(--text-muted)" style={{ position: "absolute", left: 11 }} />
          <input
            className="input-field"
            style={{ paddingLeft: 32 }}
            placeholder="Filter merchant or card…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="input-field"
          style={{ width: 190 }}
          value={catFilter}
          onChange={(e) => {
            setCatFilter(e.target.value);
            setSearchParams({});
          }}
        >
          <option value="all">All Categories</option>
          {CATEGORY_KEYS.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c)}
            </option>
          ))}
        </select>

        <select className="input-field mono" style={{ width: 140 }} value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
          <option value="all">All Months</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        <button
          className={onlyMissed ? "btn-primary" : "btn-secondary"}
          style={{
            background: onlyMissed ? "var(--rose-dim)" : undefined,
            borderColor: onlyMissed ? "var(--rose-border)" : undefined,
            color: onlyMissed ? "var(--rose)" : undefined,
          }}
          onClick={() => setOnlyMissed((v) => !v)}
        >
          {onlyMissed ? "Showing Missed Only" : "Missed Only"}
        </button>

        <div className="mono" style={{ marginLeft: "auto", fontSize: 12, color: "var(--text-secondary)" }}>
          {filtered.length} rows · {formatCurrency(totalShownSpend, market)} ·{" "}
          <span style={{ color: "var(--rose)" }}>{formatCurrency(totalShownMissed, market)} missed</span>
        </div>
      </div>

      {/* Table */}
      <div className="panel" style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-raised)", textAlign: "left" }}>
              <th className="eyebrow" style={{ padding: "11px 14px" }}>Date</th>
              <th className="eyebrow" style={{ padding: "11px 12px" }}>Merchant</th>
              <th className="eyebrow" style={{ padding: "11px 12px" }}>Category</th>
              <th className="eyebrow" style={{ padding: "11px 12px", textAlign: "right" }}>Amount</th>
              <th className="eyebrow" style={{ padding: "11px 12px" }}>Used Card</th>
              <th className="eyebrow" style={{ padding: "11px 12px" }}>Optimal Card</th>
              <th className="eyebrow" style={{ padding: "11px 12px", textAlign: "right" }}>Earned / Opt</th>
              <th className="eyebrow" style={{ padding: "11px 12px", textAlign: "right" }}>Leakage</th>
              <th style={{ padding: "11px 12px" }} />
            </tr>
          </thead>
          <tbody>
            {filtered.map((t) => (
              <tr
                key={t.id}
                className="table-row-hover"
                onClick={() => setInspectedTxn(t)}
                style={{ borderBottom: "1px solid var(--border)", cursor: "pointer" }}
              >
                <td className="mono" style={{ padding: "11px 14px", fontSize: 12, color: "var(--text-muted)" }}>
                  {t.date}
                </td>
                <td style={{ padding: "11px 12px", fontWeight: 600 }}>{t.merchant}</td>
                <td style={{ padding: "11px 12px", color: "var(--text-secondary)" }}>{categoryLabel(t.category)}</td>
                <td className="mono" style={{ padding: "11px 12px", textAlign: "right", fontWeight: 600 }}>
                  {formatCurrency(t.amount, market)}
                </td>
                <td style={{ padding: "11px 12px" }}>
                  <span className="pill">{t.cardUsed}</span>
                </td>
                <td style={{ padding: "11px 12px" }}>
                  <span className={`pill ${t.isOptimal ? "pill-emerald" : "pill-sky"}`}>{t.optimalCard}</span>
                </td>
                <td className="mono" style={{ padding: "11px 12px", textAlign: "right", fontSize: 12 }}>
                  {formatCurrency(t.actualReward, market)} /{" "}
                  <span style={{ color: "var(--emerald)" }}>{formatCurrency(t.optimalReward, market)}</span>
                </td>
                <td className="mono" style={{ padding: "11px 12px", textAlign: "right", fontWeight: 700 }}>
                  {t.isOptimal ? (
                    <span style={{ color: "var(--emerald)" }}>0 bps</span>
                  ) : (
                    <span style={{ color: "var(--rose)" }}>
                      +{formatCurrency(t.missed, market)} ({formatBps(t.leakageBps)})
                    </span>
                  )}
                </td>
                <td style={{ padding: "11px 12px", textAlign: "right" }}>
                  <button
                    className="btn-ghost"
                    style={{ padding: 5, color: "var(--text-muted)" }}
                    onClick={(e) => handleDelete(e, t.id)}
                    title="Delete transaction"
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
