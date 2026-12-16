import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";

const signed = (v) => (v == null ? "n/a" : `${v >= 0 ? "+" : ""}${Number(v).toFixed(2)}%`);

export default function EquitiesThresholds() {
  const navigate = useNavigate();
  const [results, setResults] = useState([]);
  const [session, setSession] = useState("");
  const [vol, setVol] = useState(() => {
    try {
      return Number(JSON.parse(localStorage.getItem("finn.thresholds") || "null")?.vol) || 2.0;
    } catch {
      return 2.0;
    }
  });
  const [move, setMove] = useState(() => {
    try {
      return Number(JSON.parse(localStorage.getItem("finn.thresholds") || "null")?.move) || 4.0;
    } catch {
      return 4.0;
    }
  });

  useEffect(() => {
    fetch("/api/equities/alerts")
      .then((r) => r.json())
      .then((d) => {
        setResults(d.results || []);
        setSession(d.price_session || "");
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("finn.thresholds", JSON.stringify({ vol, move }));
    } catch {
      // ignore
    }
  }, [vol, move]);

  const judged = useMemo(() => {
    return results
      .map((r) => {
        const reasons = [];
        if (r.volume_multiple_raw != null && r.volume_multiple_raw > vol) reasons.push("volume");
        if (Math.abs(r.move_pct_raw) > move) reasons.push("price");
        return { ...r, reasons, triggered: reasons.length > 0 };
      })
      .sort((a, b) => Number(b.triggered) - Number(a.triggered) || Math.abs(b.move_pct_raw) - Math.abs(a.move_pct_raw));
  }, [results, vol, move]);

  const hitCount = judged.filter((r) => r.triggered).length;
  const volPct = ((vol - 1.2) / (5 - 1.2)) * 100;
  const movePct = ((move - 1) / (10 - 1)) * 100;

  return (
    <div className="page-shell" style={{ maxWidth: 1020, display: "flex", flexDirection: "column", gap: 18 }}>
      <div>
        <div className="eyebrow" style={{ color: "var(--sky-text)", marginBottom: 4 }}>
          ANOMALY SURVEILLANCE · SESSION {session}
        </div>
        <h1 className="display-title" style={{ fontSize: "clamp(24px, 3vw, 32px)", lineHeight: 1.15, marginBottom: 6 }}>
          You Decide What Counts as Unusual
        </h1>
        <p style={{ fontSize: 14, color: "var(--text-secondary)" }}>
          Saved locally on your device and shared directly with the Brief view.
        </p>
      </div>

      {/* Sliders */}
      <div className="grid-2">
        <div className="panel" style={{ padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <label htmlFor="vol-slider" style={{ fontSize: 15, fontWeight: 600 }}>Volume Multiple Threshold</label>
            <span className="pill pill-sky mono">{vol.toFixed(1)}x</span>
          </div>
          <div style={{ fontSize: 14, color: "var(--text-muted)", marginBottom: 12 }}>
            Multiple over stock's 20-session median volume
          </div>
          <input
            id="vol-slider"
            className="range-slider"
            type="range"
            min="1.2"
            max="5"
            step="0.1"
            value={vol}
            onChange={(e) => setVol(Number(e.target.value))}
            style={{ background: `linear-gradient(to right, #5CC8FF ${volPct}%, #1D212B ${volPct}%)` }}
          />
        </div>

        <div className="panel" style={{ padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <label htmlFor="mv-slider" style={{ fontSize: 15, fontWeight: 600 }}>Price Move Threshold</label>
            <span className="pill pill-amber mono">{move.toFixed(1)}%</span>
          </div>
          <div style={{ fontSize: 14, color: "var(--text-muted)", marginBottom: 12 }}>
            Absolute single-session close-to-close move %
          </div>
          <input
            id="mv-slider"
            className="range-slider"
            type="range"
            min="1"
            max="10"
            step="0.5"
            value={move}
            onChange={(e) => setMove(Number(e.target.value))}
            style={{ background: `linear-gradient(to right, #FBBF24 ${movePct}%, #1D212B ${movePct}%)` }}
          />
        </div>
      </div>

      {/* Matrix Table */}
      <div className="panel" style={{ padding: 18, overflowX: "auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <SlidersHorizontal size={15} color="var(--sky)" />
          <span style={{ fontSize: 16, fontWeight: 700 }}>
            {hitCount} of {judged.length} would alert on {session}
          </span>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
              <th className="eyebrow" style={{ padding: "8px 8px 10px 0" }}>Stock</th>
              <th className="eyebrow" style={{ padding: "8px" }}>Move</th>
              <th className="eyebrow" style={{ padding: "8px", minWidth: 160 }}>Volume vs 20d Median</th>
              <th className="eyebrow" style={{ padding: "8px", textAlign: "right" }}>Multiple</th>
              <th className="eyebrow" style={{ padding: "8px 0 10px 8px", textAlign: "right" }}>Delivery</th>
            </tr>
          </thead>
          <tbody>
            {judged.map((r) => {
              const barW = Math.min(100, ((r.volume_multiple || 0) / 5) * 100);
              const markerLeft = Math.min(99, (vol / 5) * 100);
              return (
                <tr
                  key={r.symbol}
                  className="table-row-hover"
                  onClick={() => navigate(`/equities/research/${encodeURIComponent(r.symbol)}`)}
                  style={{
                    borderBottom: "1px solid var(--border)",
                    cursor: "pointer",
                    background: r.triggered ? "rgba(245, 158, 11, 0.06)" : undefined,
                  }}
                >
                  <td className="mono" style={{ padding: "10px 8px 10px 0", fontWeight: 700, color: r.triggered ? "var(--amber-text)" : "var(--text-primary)" }}>
                    {r.symbol}
                  </td>
                  <td className="mono" style={{ padding: "10px 8px", color: r.move_pct >= 0 ? "var(--emerald)" : "var(--rose)" }}>
                    {signed(r.move_pct)}
                  </td>
                  <td style={{ padding: "10px 8px" }}>
                    <div style={{ position: "relative", height: 8, borderRadius: 99, background: "rgba(255,255,255,0.08)" }}>
                      <div
                        style={{
                          width: `${barW}%`,
                          height: "100%",
                          borderRadius: 99,
                          background: r.triggered ? "var(--amber)" : "var(--sky)",
                        }}
                      />
                      <div
                        style={{
                          position: "absolute",
                          top: -3,
                          left: `${markerLeft}%`,
                          width: 2,
                          height: 14,
                          background: "#F8FAFC",
                        }}
                      />
                    </div>
                  </td>
                  <td className="mono" style={{ padding: "10px 8px", textAlign: "right" }}>{r.volume_multiple}x</td>
                  <td style={{ padding: "10px 0 10px 8px", textAlign: "right", minWidth: 110 }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <div style={{ width: 46, height: 5, borderRadius: 3, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                        <div style={{ width: `${Math.min(100, Number(r.delivery_pct || 0))}%`, height: "100%", background: "#95A0B0" }} />
                      </div>
                      <span className="mono" style={{ fontSize: 13, color: "var(--text-secondary)", minWidth: 44, textAlign: "right" }}>
                        {r.delivery_pct ?? "n/a"}%
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
