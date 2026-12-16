export const PORTFOLIO = [
  "RELIANCE",
  "HDFCBANK",
  "INFY",
  "BHARTIARTL",
  "ITC",
  "LT",
  "SUNPHARMA",
  "M&M",
  "BAJFINANCE",
  "TITAN",
  "DIXON",
  "POLYCAB",
  "PERSISTENT",
  "ETERNAL",
  "TATAPOWER",
  "INDIGO",
  "KAYNES",
  "IEX",
  "HAL",
  "TATASTEEL",
];

export const DEFAULT_THRESHOLDS = {
  volume_multiple: 2.0,
  price_move_pct: 4.0,
  baseline_sessions: 20,
};

export const CAT_LABELS = {
  "M&A": "M&A",
  fund_raise: "Fund raise",
  management_change: "Management change",
  results: "Results",
  litigation: "Legal",
  credit_rating: "Credit rating",
  earnings_call: "Earnings call",
  press_release: "Update",
  capex: "Capex",
  dividend: "Dividend",
  bonus_split: "Bonus or split",
  insider_trading: "Insider trade",
  pledging: "Pledge",
  investor_meetings: "Investor meeting",
  postal_ballot: "Postal ballot",
  agm_egm: "AGM or EGM",
  unclassified: "Paperwork",
};

/**
 * The quarter a results filing made at `ts` reports: the latest quarter that had ended.
 */
export function reportedQuarter(ts) {
  const m = String(ts || "").match(/^(\d{4})-(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const month = Number(m[2]);
  for (const [qm, name] of [
    [12, "Dec"],
    [9, "Sep"],
    [6, "Jun"],
    [3, "Mar"],
  ]) {
    if (month > qm) return `${name} ${y}`;
  }
  return `Dec ${y - 1}`;
}
