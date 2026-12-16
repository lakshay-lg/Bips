import React, { useState } from "react";
import { Upload, X, AlertTriangle, CheckCircle2, FileSpreadsheet } from "lucide-react";
import { useApp } from "../context/AppContext";
import { CATEGORY_KEYS, categoryLabel, formatCurrency } from "../utils/format";

export default function IngestModal({ open, onClose }) {
  const { market, cards, refreshAll, notify, aiStatus } = useApp();
  const modelLabel = aiStatus?.displayName || "Gemini 4 Hydrogen";
  const [staged, setStaged] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState(null);

  if (!open) return null;

  const ownedCards = cards.filter((c) => c.owned !== false);

  async function handleFile(file) {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("market", market);
      const res = await fetch(`/api/ingest?market=${market}`, {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to parse statement");
      setStaged(json.transactions || []);
      setMeta({ source: json.source, model: json.model, duplicateCount: json.duplicateCount || 0 });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadSampleStatement() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ingest?market=${market}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sample: true, market }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load sample");
      setStaged(json.transactions || []);
      setMeta({ source: json.source, model: json.model, duplicateCount: json.duplicateCount || 0 });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  function updateRow(idx, patch) {
    setStaged((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  async function commitSelected() {
    const chosen = (staged || []).filter((r) => r.selected);
    if (chosen.length === 0) return;
    setCommitting(true);
    try {
      const res = await fetch(`/api/transactions/batch?market=${market}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ market, transactions: chosen }),
      });
      if (!res.ok) throw new Error("Failed to commit batch");
      await refreshAll(market);
      notify(`Imported ${chosen.length} reconciled transactions into ${market} ledger`);
      setStaged(null);
      setMeta(null);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setCommitting(false);
    }
  }

  const selectedRows = (staged || []).filter((r) => r.selected);
  const selectedTotal = selectedRows.reduce((s, r) => s + Number(r.amount || 0), 0);

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 450,
          background: "rgba(0,0,0,0.68)",
          backdropFilter: "blur(4px)",
        }}
      />
      <div
        className="panel"
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          zIndex: 500,
          width: "min(920px, 94vw)",
          maxHeight: "88vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 24px 80px rgba(0,0,0,0.75)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "18px 22px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div>
            <div style={{ fontSize: 17, fontWeight: 700, display: "flex", alignItems: "center", gap: 8 }}>
              <FileSpreadsheet size={17} color="var(--emerald)" />
              Multimodal Statement &amp; Receipt Ingestion ({market})
            </div>
            <div style={{ fontSize: 14, color: "var(--text-secondary)", marginTop: 4, lineHeight: 1.5 }}>
              Upload a PDF statement, Excel workbook (.xlsx), CSV export, or receipt photo — {modelLabel} and deterministic parsers extract and deduplicate before commit.
            </div>
          </div>
          <button onClick={onClose} className="btn-ghost" style={{ padding: 6 }}>
            <X size={18} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: 22 }}>
          {error && (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                background: "var(--rose-dim)",
                border: "1px solid var(--rose-border)",
                color: "var(--rose)",
                fontSize: 13,
                marginBottom: 16,
              }}
            >
              {error}
            </div>
          )}

          {!staged ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <label
                style={{
                  border: "1.5px dashed var(--border-strong)",
                  borderRadius: 14,
                  padding: "42px 24px",
                  textAlign: "center",
                  background: "rgba(255,255,255,0.015)",
                  cursor: "pointer",
                  display: "block",
                }}
              >
                <input
                  type="file"
                  accept=".pdf,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp"
                  style={{ display: "none" }}
                  onChange={(e) => handleFile(e.target.files?.[0])}
                />
                <div
                  style={{
                    width: 44,
                    height: 44,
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
                  <Upload size={20} />
                </div>
                <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>
                  {loading ? "Extracting transactions..." : "Drop or click to upload PDF, Excel (.xlsx), receipt image, or CSV"}
                </div>
                <div style={{ fontSize: 14, color: "var(--text-muted)" }}>
                  Supports PDF &amp; receipt images via {modelLabel} multimodal + deterministic Excel &amp; CSV parsing
                </div>
              </label>

              <div
                className="panel-raised"
                style={{
                  padding: "14px 16px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <FileSpreadsheet size={18} color="var(--sky)" />
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>Want to test reconciliation right now?</div>
                    <div style={{ fontSize: 14, color: "var(--text-secondary)" }}>
                      Load a realistic {market} sample batch (includes 1 intentional duplicate to test deduping).
                    </div>
                  </div>
                </div>
                <button className="btn-secondary" onClick={loadSampleStatement} disabled={loading}>
                  {loading ? "Loading..." : `Load Sample ${market} Statement`}
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  marginBottom: 14,
                }}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span className="pill pill-emerald">
                    <CheckCircle2 size={12} /> {staged.length} extracted ({meta?.source})
                  </span>
                  {meta?.duplicateCount > 0 && (
                    <span className="pill pill-amber">
                      <AlertTriangle size={12} /> {meta.duplicateCount} duplicate auto-unchecked
                    </span>
                  )}
                </div>
                <button
                  className="btn-ghost"
                  onClick={() => {
                    setStaged(null);
                    setMeta(null);
                    setError(null);
                  }}
                >
                  Upload another file
                </button>
              </div>

              <div style={{ border: "1px solid var(--border)", borderRadius: 10, overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--surface-raised)", textAlign: "left" }}>
                      <th style={{ padding: "10px 12px" }}>Import</th>
                      <th style={{ padding: "10px 12px" }}>Date</th>
                      <th style={{ padding: "10px 12px" }}>Merchant</th>
                      <th style={{ padding: "10px 12px" }}>Category</th>
                      <th style={{ padding: "10px 12px" }}>Card Used</th>
                      <th style={{ padding: "10px 12px", textAlign: "right" }}>Amount</th>
                      <th style={{ padding: "10px 12px" }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staged.map((row, idx) => (
                      <tr key={row.tempId || idx} style={{ borderBottom: "1px solid var(--border)" }}>
                        <td style={{ padding: "10px 12px" }}>
                          <input
                            type="checkbox"
                            checked={Boolean(row.selected)}
                            onChange={(e) => updateRow(idx, { selected: e.target.checked })}
                          />
                        </td>
                        <td className="mono" style={{ padding: "10px 12px", color: "var(--text-secondary)" }}>
                          {row.date}
                        </td>
                        <td style={{ padding: "10px 12px", fontWeight: 600 }}>{row.merchant}</td>
                        <td style={{ padding: "10px 12px" }}>
                          <select
                            className="input-field"
                            style={{ padding: "5px 8px", fontSize: 13 }}
                            value={row.category}
                            onChange={(e) => updateRow(idx, { category: e.target.value })}
                          >
                            {CATEGORY_KEYS.map((c) => (
                              <option key={c} value={c}>
                                {categoryLabel(c)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <select
                            className="input-field"
                            style={{ padding: "5px 8px", fontSize: 13 }}
                            value={row.cardUsed}
                            onChange={(e) => updateRow(idx, { cardUsed: e.target.value })}
                          >
                            {ownedCards.map((c) => (
                              <option key={c.id} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="mono" style={{ padding: "10px 12px", textAlign: "right", fontWeight: 600 }}>
                          {formatCurrency(row.amount, market)}
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          {row.isDuplicate ? (
                            <span className="pill pill-amber">Duplicate</span>
                          ) : (
                            <span className="pill pill-emerald">New</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {staged && (
          <div
            style={{
              padding: "14px 22px",
              borderTop: "1px solid var(--border)",
              background: "var(--surface-raised)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              Selected: <strong className="mono" style={{ color: "var(--text-primary)" }}>{selectedRows.length}</strong> txns ·{" "}
              <strong className="mono" style={{ color: "var(--emerald)" }}>
                {formatCurrency(selectedTotal, market)}
              </strong>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button
                className="btn-primary"
                disabled={selectedRows.length === 0 || committing}
                onClick={commitSelected}
              >
                {committing ? "Committing..." : `Commit ${selectedRows.length} to Ledger`}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
