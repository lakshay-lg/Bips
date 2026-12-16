import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [market, setMarket] = useState(() => localStorage.getItem("bips_market") || "US");
  const [analyzeData, setAnalyzeData] = useState(null);
  const [cards, setCards] = useState([]);
  const [settings, setSettings] = useState({ monthlyGoal: 120, showAnnualFees: true, compactView: false });
  const [aiStatus, setAiStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [inspectedTxn, setInspectedTxn] = useState(null);
  const [ingestOpen, setIngestOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, tone = "emerald") => {
    setToast({ message, tone, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3200 ? null : prev));
    }, 3400);
  }, []);

  const refreshAll = useCallback(async (targetMarket = market) => {
    setLoading(true);
    setError(null);
    try {
      const [analyzeRes, cardsRes, healthRes] = await Promise.all([
        fetch(`/api/analyze?market=${targetMarket}`, { method: "POST" }),
        fetch(`/api/cards?market=${targetMarket}`),
        fetch("/api/health"),
      ]);
      if (!analyzeRes.ok) throw new Error("Failed to analyze portfolio");
      if (!cardsRes.ok) throw new Error("Failed to fetch cards");

      const [analyzeJson, cardsJson, healthJson] = await Promise.all([
        analyzeRes.json(),
        cardsRes.json(),
        healthRes.ok ? healthRes.json() : Promise.resolve(null),
      ]);

      setAnalyzeData(analyzeJson);
      setCards(cardsJson.cards || []);
      if (analyzeJson.settings) setSettings(analyzeJson.settings);
      if (healthJson?.ai) setAiStatus(healthJson.ai);
    } catch (e) {
      setError(e.message || "Unable to connect to Bips backend");
    } finally {
      setLoading(false);
    }
  }, [market]);

  useEffect(() => {
    localStorage.setItem("bips_market", market);
    refreshAll(market);
  }, [market, refreshAll]);

  const updateSettingsPatch = useCallback(
    async (patch) => {
      const next = { ...settings, ...patch };
      setSettings(next);
      try {
        const res = await fetch(`/api/settings?market=${market}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (res.ok) {
          const json = await res.json();
          setSettings(json.settings);
        }
      } catch {
        // ignore network blip
      }
    },
    [market, settings]
  );

  const resetDemoData = useCallback(async () => {
    await fetch(`/api/reset?market=${market}`, { method: "POST" });
    await refreshAll(market);
    notify(`Reset ${market} demo portfolio to baseline`);
  }, [market, refreshAll, notify]);

  return (
    <AppContext.Provider
      value={{
        market,
        setMarket,
        analyzeData,
        cards,
        settings,
        aiStatus,
        loading,
        error,
        refreshAll,
        updateSettingsPatch,
        resetDemoData,
        inspectedTxn,
        setInspectedTxn,
        ingestOpen,
        setIngestOpen,
        notify,
      }}
    >
      {children}
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: 22,
            right: 22,
            zIndex: 999,
            padding: "10px 16px",
            borderRadius: 10,
            background: "#171A21",
            border: `1px solid ${toast.tone === "rose" ? "var(--rose-border)" : "var(--emerald-border)"}`,
            color: toast.tone === "rose" ? "var(--rose)" : "var(--emerald)",
            fontSize: 13,
            fontWeight: 600,
            boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
          }}
        >
          {toast.message}
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
