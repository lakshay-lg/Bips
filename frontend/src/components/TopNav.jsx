import React from "react";
import { NavLink } from "react-router-dom";
import { Bell, Search, Settings, Sparkles, Upload } from "lucide-react";
import { useApp } from "../context/AppContext";

const NAV_LINKS = [
  { to: "/", label: "Overview", end: true },
  { to: "/router", label: "Router" },
  { to: "/ledger", label: "Ledger" },
  { to: "/wallet", label: "Wallet" },
  { to: "/agent", label: "Agent" },
];

export default function TopNav({ openPanel, setOpenPanel }) {
  const { market, setMarket, aiStatus, analyzeData, setIngestOpen } = useApp();
  const alertCount = analyzeData?.alerts?.length || 0;

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 150,
        height: "var(--nav-h)",
        background: "rgba(10, 11, 14, 0.88)",
        backdropFilter: "blur(18px)",
        WebkitBackdropFilter: "blur(18px)",
        borderBottom: "1px solid var(--border)",
        display: "flex",
        alignItems: "center",
        gap: 18,
        padding: "0 24px",
      }}
    >
      {/* Brand mark */}
      <NavLink to="/" style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 9, flexShrink: 0 }}>
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <rect width="28" height="28" rx="8" fill="#10B981" fillOpacity="0.14" stroke="#10B981" strokeOpacity="0.45" />
          <path d="M8 18L12.5 13.5L15.5 16.5L20 10" stroke="#10B981" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="20" cy="10" r="2" fill="#38BDF8" />
        </svg>
        <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: "-0.02em" }}>Bips</span>
        <span
          className="mono"
          style={{
            fontSize: 10,
            padding: "1px 6px",
            borderRadius: 5,
            background: "var(--emerald-dim)",
            border: "1px solid var(--emerald-border)",
            color: "var(--emerald)",
            fontWeight: 600,
          }}
        >
          bps
        </span>
      </NavLink>

      {/* Primary tabs */}
      <nav style={{ display: "flex", gap: 3 }}>
        {NAV_LINKS.map(({ to, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            style={({ isActive }) => ({
              padding: "6px 12px",
              borderRadius: 8,
              textDecoration: "none",
              fontSize: 13,
              fontWeight: isActive ? 600 : 500,
              color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
              background: isActive ? "var(--surface-raised)" : "transparent",
              border: isActive ? "1px solid var(--border-strong)" : "1px solid transparent",
              transition: "all 0.14s",
            })}
          >
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Quick Search */}
      <button
        onClick={() => setOpenPanel(openPanel === "search" ? null : "search")}
        style={{
          flex: "0 1 240px",
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: 9,
          padding: "6px 11px",
          color: "var(--text-muted)",
          fontSize: 12,
          marginLeft: 6,
        }}
      >
        <Search size={13} />
        <span>Search ledger &amp; cards…</span>
        <span
          className="mono"
          style={{
            marginLeft: "auto",
            fontSize: 10,
            padding: "1px 5px",
            borderRadius: 4,
            background: "var(--surface-raised)",
            border: "1px solid var(--border)",
          }}
        >
          ⌘K
        </span>
      </button>

      {/* Right controls */}
      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
        {/* Market Switcher */}
        <div
          style={{
            display: "inline-flex",
            padding: 2,
            borderRadius: 9,
            background: "var(--surface)",
            border: "1px solid var(--border)",
          }}
        >
          {[
            { code: "US", label: "US $" },
            { code: "IN", label: "IN ₹" },
          ].map((m) => (
            <button
              key={m.code}
              onClick={() => setMarket(m.code)}
              className="mono"
              style={{
                padding: "4px 9px",
                borderRadius: 7,
                border: "none",
                fontSize: 11,
                fontWeight: 600,
                background: market === m.code ? "var(--surface-raised)" : "transparent",
                color: market === m.code ? "var(--emerald)" : "var(--text-muted)",
                transition: "all 0.14s",
              }}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* AI Status pill */}
        <span
          className={`pill ${aiStatus?.configured ? "pill-emerald" : "pill-sky"}`}
          title={
            aiStatus?.configured
              ? `Connected to ${aiStatus.displayName || aiStatus.model}`
              : "Running deterministic rules engine (add GEMINI_API_KEY for live Gemini)"
          }
          style={{ fontSize: 11 }}
        >
          <Sparkles size={11} />
          {aiStatus?.configured ? (aiStatus.displayName || "Gemini 4 Hydrogen") : "Local Engine"}
        </span>

        {/* Import shortcut */}
        <button className="btn-secondary" style={{ padding: "6px 11px", fontSize: 12 }} onClick={() => setIngestOpen(true)}>
          <Upload size={13} />
          Import
        </button>

        {/* Notifications */}
        <button
          onClick={() => setOpenPanel(openPanel === "notifications" ? null : "notifications")}
          aria-label="Notifications"
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            background: openPanel === "notifications" ? "var(--emerald-dim)" : "var(--surface)",
            border: `1px solid ${openPanel === "notifications" ? "var(--emerald-border)" : "var(--border)"}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: openPanel === "notifications" ? "var(--emerald)" : "var(--text-secondary)",
            position: "relative",
          }}
        >
          <Bell size={15} />
          {alertCount > 0 && (
            <span
              style={{
                position: "absolute",
                top: 6,
                right: 7,
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: "var(--rose)",
              }}
            />
          )}
        </button>

        {/* Settings */}
        <button
          onClick={() => setOpenPanel(openPanel === "settings" ? null : "settings")}
          aria-label="Settings"
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            background: openPanel === "settings" ? "var(--emerald-dim)" : "var(--surface)",
            border: `1px solid ${openPanel === "settings" ? "var(--emerald-border)" : "var(--border)"}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: openPanel === "settings" ? "var(--emerald)" : "var(--text-secondary)",
          }}
        >
          <Settings size={15} />
        </button>
      </div>
    </header>
  );
}
