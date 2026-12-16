import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { scanPortfolio } from "./alerts.js";
import { DEFAULT_THRESHOLDS, PORTFOLIO, reportedQuarter } from "./constants.js";
import { buildLedger } from "./ledger.js";
import { headline, researchNumbers } from "./metrics.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data", "equities");
const STATE_DIR = path.join(__dirname, "..", "data", "state");

let _symbolsCache = null;
let _announcementsCache = null;
let _pricesCache = null;
const _screenerCache = new Map();
const _guidanceCache = new Map();

export function invalidateEquitiesCache() {
  _announcementsCache = null;
  _pricesCache = null;
  _screenerCache.clear();
}

export function saveRuntimeScreenerCompany(symbol, company) {
  const sym = String(symbol || "").toUpperCase();
  const safe = sym.replace(/&/g, "_");
  const dir = path.join(STATE_DIR, "equities_screener");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${safe}.json`), JSON.stringify(company));
  _screenerCache.set(sym, company);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function loadSymbols() {
  if (_symbolsCache) return _symbolsCache;
  const raw = fs.readFileSync(path.join(DATA_DIR, "EQUITY_L.csv"), "utf8");
  const lines = raw.replace(/\r\n/g, "\n").split("\n").filter(Boolean);
  const out = [];
  for (let i = 1; i < lines.length; i++) {
    // Simple CSV split handling quoted company names
    const parts = [];
    let cur = "";
    let inQ = false;
    for (const ch of lines[i]) {
      if (ch === '"') inQ = !inQ;
      else if (ch === "," && !inQ) {
        parts.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    parts.push(cur.trim());
    if (parts.length >= 2 && parts[0]) {
      out.push([parts[0], parts[1]]);
    }
  }
  _symbolsCache = out;
  return out;
}

export function loadAnnouncements() {
  if (!_announcementsCache) {
    const statePath = path.join(STATE_DIR, "equities_announcements.json");
    const filePath = fs.existsSync(statePath) ? statePath : path.join(DATA_DIR, "announcements.json");
    _announcementsCache = readJson(filePath);
  }
  return _announcementsCache;
}

export function loadPrices() {
  if (!_pricesCache) {
    const statePath = path.join(STATE_DIR, "equities_prices.json");
    const filePath = fs.existsSync(statePath) ? statePath : path.join(DATA_DIR, "prices.json");
    _pricesCache = readJson(filePath);
  }
  return _pricesCache;
}

export function loadScreenerCompany(symbol) {
  const sym = String(symbol || "").toUpperCase();
  if (_screenerCache.has(sym)) return _screenerCache.get(sym);
  const safe = sym.replace(/&/g, "_");
  const statePath = path.join(STATE_DIR, "equities_screener", `${safe}.json`);
  const seedPath = path.join(DATA_DIR, "screener", `${safe}.json`);
  const filePath = fs.existsSync(statePath) ? statePath : fs.existsSync(seedPath) ? seedPath : null;
  if (!filePath) return null;
  const data = readJson(filePath);
  _screenerCache.set(sym, data);
  return data;
}

export function loadGuidance(symbol) {
  const sym = String(symbol || "").toUpperCase();
  if (_guidanceCache.has(sym)) return _guidanceCache.get(sym);
  const safe = sym.replace(/&/g, "_");
  const filePath = path.join(DATA_DIR, "guidance", `${safe}.json`);
  if (!fs.existsSync(filePath)) return null;
  const data = readJson(filePath);
  _guidanceCache.set(sym, data);
  return data;
}

function headlineForFiling(symbol, ts) {
  const want = reportedQuarter(ts);
  const company = loadScreenerCompany(symbol);
  const h = company ? headline(company) : null;
  if (h && h.period === want) {
    return { status: "ok", headline: h };
  }
  return {
    status: "pending",
    headline: null,
    expected_period: want,
    have_period: h?.period || null,
  };
}

export function getSnapshotAsOf() {
  const anns = loadAnnouncements();
  const prices = loadPrices();
  const annMax = anns[0]?.ts || "2026-11-13T15:30:00+05:30";
  const priceTs = prices.latestSession ? `${prices.latestSession}T15:30:00+05:30` : annMax;
  return Date.parse(priceTs) > Date.parse(annMax) ? priceTs : annMax;
}

export function getBrief(hours = 720) {
  const anns = loadAnnouncements();
  const prices = loadPrices();
  const snapshotAsOf = getSnapshotAsOf();
  const isFreshLive = Date.now() - Date.parse(snapshotAsOf) <= 7 * 86400_000;
  const asOf = isFreshLive ? new Date().toISOString() : snapshotAsOf;
  const sinceMs = Date.parse(asOf) - Number(hours) * 3600_000;

  const rows = anns
    .filter((a) => Date.parse(a.ts) >= sinceMs)
    .map((r) => {
      if (r.category === "results" && r.tier === "high") {
        return { ...r, numbers: headlineForFiling(r.symbol, r.ts) };
      }
      return { ...r };
    });

  const moves = scanPortfolio(prices.bySymbol, PORTFOLIO, DEFAULT_THRESHOLDS).filter((m) => m.triggered);
  const lastHigh = anns.find((a) => a.tier === "high") || null;

  const distinctSymbols = new Set(anns.map((a) => a.symbol));
  const sinceDay = new Date(sinceMs + 5.5 * 3600_000).toISOString().slice(0, 10);

  return {
    generated_at: asOf,
    window_hours: Number(hours),
    counts: {
      high: rows.filter((r) => r.tier === "high").length,
      medium: rows.filter((r) => r.tier === "medium").length,
      routine: rows.filter((r) => r.tier === "routine").length,
      total: rows.length,
    },
    high: rows.filter((r) => r.tier === "high"),
    medium: rows.filter((r) => r.tier === "medium"),
    routine: rows.filter((r) => r.tier === "routine"),
    moves,
    price_session: prices.latestSession,
    moves_in_window: Boolean(prices.latestSession && prices.latestSession >= sinceDay),
    last_high: lastHigh
      ? { symbol: lastHigh.symbol, ts: lastHigh.ts, title: lastHigh.title, category: lastHigh.category }
      : null,
    coverage: {
      items: anns.length,
      companies: distinctSymbols.size,
      oldest: anns[anns.length - 1]?.ts || null,
      newest: anns[0]?.ts || null,
      complete: false,
      statement: "Partial: the five most recent filings per company. Older filings in a window may be missing.",
    },
  };
}

export function getAlerts(thresholds = {}) {
  const prices = loadPrices();
  const t = {
    volume_multiple: Number(thresholds.volume_multiple ?? DEFAULT_THRESHOLDS.volume_multiple),
    price_move_pct: Number(thresholds.price_move_pct ?? DEFAULT_THRESHOLDS.price_move_pct),
    baseline_sessions: DEFAULT_THRESHOLDS.baseline_sessions,
  };
  return {
    thresholds: { volume_multiple: t.volume_multiple, price_move_pct: t.price_move_pct },
    price_session: prices.latestSession,
    results: scanPortfolio(prices.bySymbol, PORTFOLIO, t),
  };
}

export function getPriceSeries(symbol, sessions = 60) {
  const sym = String(symbol || "").toUpperCase();
  const prices = loadPrices();
  const series = (prices.bySymbol[sym] || []).slice(-Math.max(1, Math.min(400, Number(sessions || 60))));
  return { symbol: sym, series };
}

export function getAllSymbols() {
  const symbols = loadSymbols();
  const guidanceReady = PORTFOLIO.filter((s) => Boolean(loadGuidance(s)));
  return {
    portfolio: PORTFOLIO,
    guidanceReady,
    symbols,
  };
}

export function formatCompanyResearch(company) {
  const sym = company.symbol;
  const out = researchNumbers(company);
  const docs = company.documents || {};
  out.documents = {
    annual_reports: (docs.annual_reports || []).slice(0, 3),
    transcripts: (docs.concalls || []).filter((x) => x.transcript).slice(0, 5),
  };

  const g = loadGuidance(sym);
  if (g) {
    out.ledger = { status: "ready", ...buildLedger(company, g.calls || []) };
  } else {
    out.ledger = {
      status: "not_built",
      message:
        "Promise ledger not pre-extracted for this company. Ready ledgers are available for INFY and KAYNES.",
    };
  }
  out.cached = true;
  return out;
}

export function getCachedCompanyResearch(symbol) {
  const sym = String(symbol || "").toUpperCase();
  const all = loadSymbols();
  const match = all.find((x) => x[0] === sym);
  if (!match) return { error: "UNKNOWN_SYMBOL", symbol: sym };

  const company = loadScreenerCompany(sym);
  if (!company) {
    return { cached: false, symbol: sym, name: match[1] };
  }

  return formatCompanyResearch(company);
}
