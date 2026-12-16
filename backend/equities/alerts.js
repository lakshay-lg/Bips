import { DEFAULT_THRESHOLDS } from "./constants.js";

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Judge a symbol's latest trading session against its trailing N-session median volume & move %.
 */
export function evaluateSymbol(history = [], thresholds = {}) {
  const t = { ...DEFAULT_THRESHOLDS, ...thresholds };
  const n = Number(t.baseline_sessions || 20);
  if (history.length < n + 1) return null;

  const last = history[history.length - 1];
  const prior = history.slice(-1 - n, -1);
  const vols = prior.map((r) => r.volume).filter((v) => v != null && v > 0);

  if (!vols.length || !last.volume || !last.prev_close || last.close == null) {
    return null;
  }

  const base = median(vols);
  const volX = base ? last.volume / base : null;
  const move = (last.close / last.prev_close - 1) * 100;

  const reasons = [];
  if (volX != null && volX > Number(t.volume_multiple)) reasons.push("volume");
  if (Math.abs(move) > Number(t.price_move_pct)) reasons.push("price");

  return {
    symbol: last.symbol,
    date: last.date,
    close: last.close,
    move_pct: Math.round(move * 100) / 100,
    volume: last.volume,
    volume_multiple: volX != null ? Math.round(volX * 100) / 100 : null,
    baseline_volume: Math.trunc(base),
    delivery_pct: last.delivery_pct,
    triggered: reasons.length > 0,
    reasons,
    move_pct_raw: move,
    volume_multiple_raw: volX,
  };
}

export function scanPortfolio(pricesBySymbol = {}, symbols = [], thresholds = {}, onDate = null) {
  const out = [];
  for (const sym of symbols) {
    let hist = pricesBySymbol[sym] || [];
    if (onDate) hist = hist.filter((r) => r.date <= onDate);
    const res = evaluateSymbol(hist, thresholds);
    if (res) out.push(res);
  }
  return out.sort((a, b) => {
    if (a.triggered !== b.triggered) return a.triggered ? -1 : 1;
    return Math.abs(b.move_pct) - Math.abs(a.move_pct);
  });
}
