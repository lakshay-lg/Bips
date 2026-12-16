export const CATEGORY_META = {
  dining: { label: "Dining & Delivery", color: "#10B981" },
  groceries: { label: "Groceries & Supermarkets", color: "#38BDF8" },
  travel: { label: "Flights & Hotels", color: "#818CF8" },
  online_shopping: { label: "Online Shopping", color: "#F59E0B" },
  transit: { label: "Transit & Rideshare", color: "#2DD4BF" },
  fuel: { label: "Fuel & EV Charging", color: "#FB923C" },
  entertainment: { label: "Streaming & Cinema", color: "#F472B6" },
  utilities: { label: "Bills & Utilities", color: "#A78BFA" },
  rent: { label: "Rent & Housing", color: "#FB7185" },
  wallet_load: { label: "Wallet & Transfers", color: "#94A3B8" },
  others: { label: "General / Other", color: "#95A0B0" },
};

export const CATEGORY_KEYS = Object.keys(CATEGORY_META);

export function categoryLabel(cat) {
  return CATEGORY_META[cat]?.label || String(cat || "other").replace(/_/g, " ");
}

export function categoryColor(cat) {
  return CATEGORY_META[cat]?.color || "#95A0B0";
}

export function formatCurrency(amount, market = "US") {
  const num = Number(amount || 0);
  const isIN = market === "IN";
  const symbol = isIN ? "₹" : "$";
  const locale = isIN ? "en-IN" : "en-US";
  const hasDecimals = Math.abs(num % 1) > 0.004;
  return (
    symbol +
    num.toLocaleString(locale, {
      minimumFractionDigits: !isIN && hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}

export function formatBps(bps) {
  return `${Math.round(Number(bps || 0))} bps`;
}

export function exportTransactionsCSV(rows = [], market = "US") {
  const headers = [
    "ID",
    "Date",
    "Merchant",
    "Category",
    "Amount",
    "Currency",
    "Card Used",
    "Actual Reward",
    "Optimal Card",
    "Optimal Reward",
    "Missed Savings",
    "Leakage (bps)",
    "Audit Formula",
  ];

  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const currency = market === "IN" ? "INR" : "USD";
  const lines = [
    headers.join(","),
    ...rows.map((r) =>
      [
        r.id,
        r.date,
        r.merchant,
        r.category,
        r.amount,
        currency,
        r.cardUsed,
        r.actualReward,
        r.optimalCard,
        r.optimalReward,
        r.missed,
        r.leakageBps,
        r.optimalTrace?.formula || "",
      ]
        .map(esc)
        .join(",")
    ),
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bips-audited-ledger-${market.toLowerCase()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
