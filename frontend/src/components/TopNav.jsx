import React from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Bell, CreditCard, Search, Settings, TrendingUp, Upload } from "lucide-react";
import { useApp } from "../context/AppContext";

const CREDIT_LINKS = [
  { to: "/credit", label: "Overview", end: true },
  { to: "/credit/router", label: "Router" },
  { to: "/credit/ledger", label: "Ledger" },
  { to: "/credit/wallet", label: "Wallet" },
  { to: "/credit/agent", label: "Agent" },
];

const EQUITIES_LINKS = [
  { to: "/equities", label: "Brief", end: true },
  { to: "/equities/research", label: "Research" },
  { to: "/equities/thresholds", label: "Thresholds" },
];

export default function TopNav({ openPanel, setOpenPanel }) {
  const { market, setMarket, aiStatus, analyzeData, setIngestOpen } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  const isCredit = location.pathname.startsWith("/credit");
  const isEquities = location.pathname.startsWith("/equities");
  const alertCount = analyzeData?.alerts?.length || 0;

  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 150,
        height: "var(--nav-h)",
        background: "rgba(11, 12, 14, 0.94)",
        backdropFilter: "blur(18px)",
        WebkitBackdropFilter: "blur(18px)",
        borderBottom: "1px solid var(--border)",
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "0 16px",
      }}
    >
      {/* Brand mark -> Workspace Launcher */}
      <NavLink
        to="/"
        style={{ textDecoration: "none", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}
        title="Bips Workspace Launcher"
      >
        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
          <rect width="28" height="28" rx="8" fill="#10B981" fillOpacity="0.14" stroke="#10B981" strokeOpacity="0.45" />
          <path d="M8 18L12.5 13.5L15.5 16.5L20 10" stroke="#10B981" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="20" cy="10" r="2" fill="#38BDF8" />
        </svg>
        <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: "-0.02em" }}>Bips</span>
      </NavLink>

      {/* Always-visible Workspace Switcher */}
      <div
        role="group"
        aria-label="Workspace switcher"
        style={{
          display: "inline-flex",
          padding: 2,
          borderRadius: 7,
          background: "var(--surface)",
          border: "1px solid var(--border-strong)",
          flexShrink: 0,
        }}
      >
        <button
          onClick={() => navigate("/credit")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "4px 10px",
            borderRadius: 5,
            border: "none",
            fontSize: 13,
            fontWeight: 600,
            background: isCredit ? "var(--emerald-dim)" : "transparent",
            color: isCredit ? "var(--emerald)" : "var(--text-secondary)",
          }}
        >
          <CreditCard size={13} />
          Credit
        </button>
        <button
          onClick={() => navigate("/equities")}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "4px 10px",
            borderRadius: 5,
            border: "none",
            fontSize: 13,
            fontWeight: 600,
            background: isEquities ? "var(--sky-dim)" : "transparent",
            color: isEquities ? "var(--sky-text)" : "var(--text-secondary)",
          }}
        >
          <TrendingUp size={13} />
          Equities
        </button>
      </div>

      {/* Active Workspace Tabs (desktop) */}
      {(isCredit || isEquities) && (
        <nav className="desktop-only" style={{ display: "flex", gap: 3, marginLeft: 4 }}>
          {(isCredit ? CREDIT_LINKS : EQUITIES_LINKS).map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              style={({ isActive }) => ({
                padding: "6px 11px",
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
      )}

      {/* Credit Search (desktop) */}
      {isCredit && (
        <button
          className="desktop-only"
          onClick={() => setOpenPanel(openPanel === "search" ? null : "search")}
          style={{
            flex: "0 1 210px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: 7,
            padding: "6px 10px",
            color: "var(--text-secondary)",
            fontSize: 13,
          }}
        >
          <Search size={13} />
          <span>Search…</span>
          <span
            className="mono"
            style={{
              marginLeft: "auto",
              fontSize: 12,
              padding: "1px 6px",
              borderRadius: 4,
              background: "var(--surface-raised)",
              border: "1px solid var(--border)",
              color: "var(--text-secondary)",
            }}
          >
            ⌘K
          </span>
        </button>
      )}

      {/* Equities quick-jump chips (desktop) */}
      {isEquities && (
        <div className="desktop-only" style={{ display: "flex", gap: 6, alignItems: "center", marginLeft: 4 }}>
          <span className="eyebrow" style={{ fontSize: 12 }}>Ledgers:</span>
          {["INFY", "KAYNES"].map((sym) => (
            <button
              key={sym}
              onClick={() => navigate(`/equities/research/${sym}`)}
              className="pill pill-sky mono"
              style={{ border: "1px solid var(--sky-border)", cursor: "pointer" }}
            >
              {sym}
            </button>
          ))}
        </div>
      )}

      {/* Right controls */}
      <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
        {isCredit && (
          <div
            style={{
              display: "inline-flex",
              padding: 2,
              borderRadius: 7,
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
                  borderRadius: 5,
                  border: "none",
                  fontSize: 12,
                  fontWeight: 600,
                  background: market === m.code ? "var(--surface-raised)" : "transparent",
                  color: market === m.code ? "var(--emerald)" : "var(--text-secondary)",
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}

        <span
          className={`pill desktop-only ${aiStatus?.configured ? "pill-emerald" : "pill-sky"}`}
          title={
            aiStatus?.configured
              ? `Connected to ${aiStatus.displayName || aiStatus.model}`
              : "Running deterministic rules engine (add GEMINI_API_KEY for live Gemini)"
          }
          style={{ fontSize: 12 }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: aiStatus?.configured ? "var(--emerald)" : "var(--sky)",
            }}
          />
          {aiStatus?.configured ? (aiStatus.displayName || "Gemini 4 Hydrogen") : "Local Engine"}
        </span>

        {isCredit && (
          <>
            <button
              className="btn-secondary desktop-only"
              style={{ padding: "6px 12px", fontSize: 13 }}
              onClick={() => setIngestOpen(true)}
            >
              <Upload size={13} />
              Import
            </button>

            <button
              onClick={() => setOpenPanel(openPanel === "notifications" ? null : "notifications")}
              aria-label="Notifications"
              style={{
                width: 32,
                height: 32,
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
              <Bell size={14} />
              {alertCount > 0 && (
                <span
                  style={{
                    position: "absolute",
                    top: 5,
                    right: 6,
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "var(--rose)",
                  }}
                />
              )}
            </button>

            <button
              onClick={() => setOpenPanel(openPanel === "settings" ? null : "settings")}
              aria-label="Settings"
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
                background: openPanel === "settings" ? "var(--emerald-dim)" : "var(--surface)",
                border: `1px solid ${openPanel === "settings" ? "var(--emerald-border)" : "var(--border)"}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: openPanel === "settings" ? "var(--emerald)" : "var(--text-secondary)",
              }}
            >
              <Settings size={14} />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
