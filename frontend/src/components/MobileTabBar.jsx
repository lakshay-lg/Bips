import React from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Activity,
  Bot,
  BookOpen,
  Compass,
  CreditCard,
  LayoutDashboard,
  ListChecks,
  Search,
  SlidersHorizontal,
  TrendingUp,
  Wallet,
} from "lucide-react";

const CREDIT_TABS = [
  { to: "/credit", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/credit/router", label: "Router", icon: Compass },
  { to: "/credit/ledger", label: "Ledger", icon: ListChecks },
  { to: "/credit/wallet", label: "Wallet", icon: Wallet },
  { to: "/credit/agent", label: "Agent", icon: Bot },
];

const EQUITIES_TABS = [
  { to: "/equities", label: "Brief", icon: Activity, end: true },
  { to: "/equities/research", label: "Research", icon: Search },
  { to: "/equities/thresholds", label: "Thresholds", icon: SlidersHorizontal },
];

const LAUNCHER_TABS = [
  { to: "/", label: "Home", icon: BookOpen, end: true },
  { to: "/credit", label: "Credit", icon: CreditCard },
  { to: "/equities", label: "Equities", icon: TrendingUp },
];

export default function MobileTabBar() {
  const { pathname } = useLocation();
  const tabs = pathname.startsWith("/credit")
    ? CREDIT_TABS
    : pathname.startsWith("/equities")
    ? EQUITIES_TABS
    : LAUNCHER_TABS;

  const activeColor = pathname.startsWith("/equities") ? "var(--sky-text)" : "var(--emerald)";

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      {tabs.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          style={({ isActive }) => ({
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 3,
            textDecoration: "none",
            fontSize: 12,
            fontWeight: isActive ? 700 : 500,
            color: isActive ? activeColor : "var(--text-secondary)",
            padding: "4px 4px",
            flex: 1,
            minWidth: 0,
          })}
        >
          <Icon size={17} />
          <span style={{ whiteSpace: "nowrap" }}>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
