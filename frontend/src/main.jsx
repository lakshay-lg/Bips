import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AuditDrawer from "./components/AuditDrawer";
import IngestModal from "./components/IngestModal";
import { NotificationsPanel, SearchPanel, SettingsPanel } from "./components/NavPanels";
import TopNav from "./components/TopNav";
import { AppProvider, useApp } from "./context/AppContext";
import Agent from "./pages/Agent";
import Ledger from "./pages/Ledger";
import Overview from "./pages/Overview";
import Router from "./pages/Router";
import Wallet from "./pages/Wallet";
import "./styles.css";

function AppShell() {
  const [openPanel, setOpenPanel] = useState(null);
  const { inspectedTxn, setInspectedTxn, market, ingestOpen, setIngestOpen } = useApp();

  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") {
        setOpenPanel(null);
        setInspectedTxn(null);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpenPanel((p) => (p === "search" ? null : "search"));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setInspectedTxn]);

  return (
    <>
      <TopNav openPanel={openPanel} setOpenPanel={setOpenPanel} />

      <Routes>
        <Route path="/" element={<Overview />} />
        <Route path="/router" element={<Router />} />
        <Route path="/ledger" element={<Ledger />} />
        <Route path="/wallet" element={<Wallet />} />
        <Route path="/agent" element={<Agent />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {openPanel === "search" && <SearchPanel onClose={() => setOpenPanel(null)} />}
      {openPanel === "notifications" && <NotificationsPanel onClose={() => setOpenPanel(null)} />}
      {openPanel === "settings" && <SettingsPanel onClose={() => setOpenPanel(null)} />}

      <AuditDrawer txn={inspectedTxn} market={market} onClose={() => setInspectedTxn(null)} />
      <IngestModal open={ingestOpen} onClose={() => setIngestOpen(false)} />
    </>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <AppProvider>
      <AppShell />
    </AppProvider>
  </BrowserRouter>
);
