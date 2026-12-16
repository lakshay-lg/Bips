import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { classifyFiling } from "./classifier.js";
import { PORTFOLIO } from "./constants.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEED_DIR = path.join(__dirname, "..", "data", "equities");
const STATE_DIR = path.join(__dirname, "..", "data", "state");
const STATE_SCREENER_DIR = path.join(STATE_DIR, "equities_screener");

const USER_AGENT = "Mozilla/5.0 (compatible; bips-equities/1.0)";
const NSE_BHAVCOPY_URL = "https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_{d}.csv";
const SCREENER_URL = "https://www.screener.in/company/{sym}/{variant}";

const MONTHS_MAP = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};

const ALL_PRICE_SYMBOLS = new Set([...PORTFOLIO, "ASIANPAINT"]);

let _refreshLock = null;
const _refreshStatus = {
  running: false,
  lastRun: null,
  lastSuccess: null,
  lastError: null,
  lastStats: null,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function decodeHtml(str = "") {
  return String(str)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

function cleanText(htmlFrag = "") {
  return decodeHtml(String(htmlFrag).replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function toNum(raw = "") {
  const s = String(raw).replace(/[,%₹\s]/g, "").trim();
  if (!s || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseNseDate(raw = "") {
  const m = String(raw).trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (!m) return null;
  const mm = MONTHS_MAP[m[2].slice(0, 1).toUpperCase() + m[2].slice(1, 3).toLowerCase()];
  if (!mm) return null;
  return `${m[3]}-${mm}-${String(m[1]).padStart(2, "0")}`;
}

/**
 * Parse official NSE full bhavcopy CSV (SERIES === 'EQ', session date from DATE1 column).
 */
export function parseBhavcopy(csvText = "") {
  const lines = String(csvText).replace(/\r\n/g, "\n").split("\n").filter(Boolean);
  if (!lines.length) return { sessionDate: null, rows: [] };
  const header = lines[0].split(",").map((s) => s.trim());
  if (header.length < 15 || header[0] !== "SYMBOL") {
    return { sessionDate: null, rows: [] };
  }

  const dates = new Set();
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    if (cols.length < 15 || cols[1].trim() !== "EQ") continue;
    const d = parseNseDate(cols[2]);
    if (!d) continue;
    dates.add(d);
    const vol = toNum(cols[10]);
    rows.push({
      symbol: cols[0].trim(),
      date: d,
      prev_close: toNum(cols[3]),
      open: toNum(cols[4]),
      high: toNum(cols[5]),
      low: toNum(cols[6]),
      close: toNum(cols[8]),
      volume: vol != null ? Math.trunc(vol) : null,
      delivery_pct: toNum(cols[14]),
    });
  }

  if (dates.size !== 1) return { sessionDate: null, rows: [] };
  return { sessionDate: [...dates][0], rows };
}

function extractSection(page, id) {
  const rx = new RegExp(`<section[^>]*\\bid="${id}"[\\s\\S]*?</section>`, "i");
  const m = page.match(rx);
  return m ? m[0] : null;
}

function parseTable(sectionHtml) {
  if (!sectionHtml) return null;
  const tb = sectionHtml.match(/<table[\s\S]*?<\/table>/i);
  if (!tb) return null;
  const trs = tb[0].match(/<tr[\s\S]*?<\/tr>/gi) || [];
  const rows = trs.map((tr) => {
    const cells = [...tr.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)];
    return cells.map((c) => cleanText(c[1]));
  });
  if (!rows.length || rows[0].length < 2) return null;
  const periods = rows[0].slice(1);
  const out = {};
  for (let i = 1; i < rows.length; i++) {
    const label = rows[i][0].replace(/\+$/, "").trim();
    if (!label || label === "Raw PDF") continue;
    const vals = rows[i].slice(1).map((v) => toNum(v));
    while (vals.length < periods.length) vals.push(null);
    out[label] = vals;
  }
  return { periods, rows: out };
}

function parseDocuments(page) {
  const doc = extractSection(page, "documents") || "";
  const parts = {};
  const chunks = doc.split(/<h3[^>]*>/i).slice(1);
  for (const ch of chunks) {
    const idx = ch.indexOf("</h3>");
    if (idx < 0) continue;
    const heading = cleanText(ch.slice(0, idx)).toLowerCase();
    parts[heading] = ch.slice(idx + 5);
  }

  const announcements = [];
  for (const li of (parts.announcements || "").match(/<li[\s\S]*?<\/li>/gi) || []) {
    const hrefMatch = li.match(/<a[^>]*href="([^"]+)"/i);
    const timeMatch = li.match(/<time[^>]*datetime="([^"]+)"/i);
    if (!hrefMatch || !timeMatch) continue;
    const divIdx = li.indexOf("<div");
    const title = cleanText(divIdx >= 0 ? li.slice(0, divIdx) : li);
    let note = "";
    if (divIdx >= 0) {
      note = cleanText(li.slice(divIdx).replace(/<time[\s\S]*?<\/time>/i, ""))
        .replace(/^[-\s]+/, "")
        .trim();
    }
    announcements.push({
      title,
      ts: timeMatch[1],
      url: decodeHtml(hrefMatch[1]),
      note,
    });
  }

  const annual_reports = [];
  for (const li of (parts["annual reports"] || "").match(/<li[\s\S]*?<\/li>/gi) || []) {
    const m = li.match(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!m) continue;
    const yMatch = cleanText(m[2]).match(/Annual Report (\d{4})/i);
    if (yMatch) {
      annual_reports.push({ year: Number(yMatch[1]), url: decodeHtml(m[1]) });
    }
  }

  const concalls = [];
  for (const li of (parts.concalls || "").match(/<li[\s\S]*?<\/li>/gi) || []) {
    const lbl = li.match(/<div[^>]*>([^<]+)<\/div>/i);
    if (!lbl) continue;
    const links = {};
    for (const am of li.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      links[cleanText(am[2]).toLowerCase()] = decodeHtml(am[1]);
    }
    concalls.push({
      label: lbl[1].trim(),
      transcript: links.transcript || null,
      ppt: links.ppt || null,
    });
  }

  return { announcements, annual_reports, concalls };
}

export function parseScreenerCompany(html) {
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const info =
    html.match(/<div[^>]*id="company-info"[^>]*>/i) ||
    html.match(/<div[^>]*data-consolidated[^>]*>/i);

  const top_ratios = {};
  const topSec = html.match(/<ul id="top-ratios">[\s\S]*?<\/ul>/i);
  if (topSec) {
    for (const li of topSec[0].match(/<li[\s\S]*?<\/li>/gi) || []) {
      const nm = li.match(/<span class="name">([\s\S]*?)<\/span>/i);
      const nums = [...li.matchAll(/<span class="number">([\s\S]*?)<\/span>/gi)];
      if (nm && nums.length) {
        const vals = nums.map((n) => toNum(cleanText(n[1])));
        top_ratios[cleanText(nm[1])] = vals.length === 1 ? vals[0] : vals;
      }
    }
  }

  const sections = {
    quarters: "quarters",
    profit_loss: "profit-loss",
    balance_sheet: "balance-sheet",
    cash_flow: "cash-flow",
    ratios: "ratios",
  };
  const tables = {};
  for (const [k, sid] of Object.entries(sections)) {
    tables[k] = parseTable(extractSection(html, sid));
  }

  return {
    name: h1 ? cleanText(h1[1]) : null,
    consolidated: Boolean(info && /data-consolidated="true"/i.test(info[0])),
    top_ratios,
    tables,
    documents: parseDocuments(html),
  };
}

function hasNumbers(c) {
  const q = c?.tables?.quarters;
  if (!q?.periods?.length || !q.rows) return false;
  return Object.values(q.rows).some((row) => row.some((v) => v != null));
}

export async function fetchScreenerCompany(symbol) {
  const sym = String(symbol || "").toUpperCase().trim();
  let lastData = null;

  for (const variant of ["consolidated/", ""]) {
    const url = SCREENER_URL.replace("{sym}", encodeURIComponent(sym)).replace("{variant}", variant);
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(20000),
    });
    if (res.status === 404) {
      throw new Error(`${sym} not found on screener.in`);
    }
    if (!res.ok) {
      throw new Error(`screener.in HTTP ${res.status}`);
    }
    const html = await res.text();
    lastData = parseScreenerCompany(html);
    if (hasNumbers(lastData)) break;
    await sleep(450);
  }

  if (!lastData) throw new Error(`Failed to parse ${sym}`);
  lastData.symbol = sym;
  lastData.fetched_at = Math.floor(Date.now() / 1000);
  return lastData;
}

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    // ignore corrupt state
  }
  return fallback;
}

function getIstDateStrings(daysBack) {
  const istOffsetMs = 5.5 * 3600_000;
  const nowIst = new Date(Date.now() + istOffsetMs);
  const out = [];
  for (let i = 0; i <= daysBack; i++) {
    const d = new Date(nowIst.getTime() - i * 86400_000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    out.push({ iso: `${yyyy}-${mm}-${dd}`, ddmmyyyy: `${dd}${mm}${yyyy}` });
  }
  return out;
}

/**
 * Fetch missing NSE daily bhavcopy sessions and merge into equities_prices state (and optionally seed).
 */
export async function refreshPrices({ daysBack = 14, persistToSeed = false } = {}) {
  const statePath = path.join(STATE_DIR, "equities_prices.json");
  const seedPath = path.join(SEED_DIR, "prices.json");
  const base = readJsonSafe(statePath, null) || readJsonSafe(seedPath, { latestSession: null, sessionCount: 0, bySymbol: {} });

  const bySymbol = structuredClone(base.bySymbol || {});
  const haveDates = new Set(Object.values(bySymbol).flat().map((r) => r.date));

  let fetched = 0;
  let newSessions = 0;
  let skippedHolidays = 0;

  for (const day of getIstDateStrings(daysBack)) {
    if (haveDates.has(day.iso)) continue;
    const url = NSE_BHAVCOPY_URL.replace("{d}", day.ddmmyyyy);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(15000),
      });
      fetched++;
      await sleep(250);
      if (!res.ok) {
        skippedHolidays++;
        continue;
      }
      const text = await res.text();
      const { sessionDate, rows } = parseBhavcopy(text);
      if (!sessionDate || sessionDate !== day.iso) {
        skippedHolidays++;
        continue;
      }
      for (const row of rows) {
        if (!ALL_PRICE_SYMBOLS.has(row.symbol)) continue;
        if (!bySymbol[row.symbol]) bySymbol[row.symbol] = [];
        const existingIdx = bySymbol[row.symbol].findIndex((r) => r.date === row.date);
        if (existingIdx >= 0) bySymbol[row.symbol][existingIdx] = row;
        else bySymbol[row.symbol].push(row);
      }
      haveDates.add(sessionDate);
      newSessions++;
    } catch {
      // network hiccup for a single day shouldn't abort remaining days
    }
  }

  // Sort chronologically and keep trailing 120 sessions per symbol
  const allDates = new Set();
  for (const sym of Object.keys(bySymbol)) {
    bySymbol[sym].sort((a, b) => a.date.localeCompare(b.date));
    bySymbol[sym] = bySymbol[sym].slice(-120);
    for (const r of bySymbol[sym]) allDates.add(r.date);
  }
  const sortedDates = [...allDates].sort();
  const payload = {
    latestSession: sortedDates[sortedDates.length - 1] || base.latestSession,
    sessionCount: sortedDates.length,
    bySymbol,
  };

  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(payload));
  if (persistToSeed) {
    fs.writeFileSync(seedPath, JSON.stringify(payload));
  }

  return {
    fetched,
    newSessions,
    skippedHolidays,
    latestSession: payload.latestSession,
  };
}

/**
 * Fetch latest company tables & corporate filings from screener.in for the 20-stock portfolio (+ ASIANPAINT).
 */
export async function refreshFilings({ symbols = [...ALL_PRICE_SYMBOLS], persistToSeed = false } = {}) {
  const stateAnnPath = path.join(STATE_DIR, "equities_announcements.json");
  const seedAnnPath = path.join(SEED_DIR, "announcements.json");
  const existingAnns = readJsonSafe(stateAnnPath, null) || readJsonSafe(seedAnnPath, []);

  const byUrl = new Map(existingAnns.map((a) => [a.url, a]));
  let updatedCompanies = 0;
  let newFilings = 0;
  const failed = [];

  fs.mkdirSync(STATE_SCREENER_DIR, { recursive: true });

  for (const sym of symbols) {
    try {
      const company = await fetchScreenerCompany(sym);
      updatedCompanies++;
      const safe = sym.replace(/&/g, "_");
      fs.writeFileSync(path.join(STATE_SCREENER_DIR, `${safe}.json`), JSON.stringify(company));
      if (persistToSeed) {
        fs.writeFileSync(path.join(SEED_DIR, "screener", `${safe}.json`), JSON.stringify(company));
      }

      for (const a of company.documents?.announcements || []) {
        if (!byUrl.has(a.url)) newFilings++;
        const k = classifyFiling(a.title, a.note);
        byUrl.set(a.url, {
          url: a.url,
          symbol: sym,
          ts: a.ts,
          title: a.title,
          note: a.note,
          category: k.category,
          tier: k.tier,
          why: k.why,
          source: "screener",
        });
      }
      await sleep(450);
    } catch (err) {
      failed.push(`${sym}: ${err.message}`);
    }
  }

  const mergedAnns = [...byUrl.values()].sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(stateAnnPath, JSON.stringify(mergedAnns, null, 2));
  if (persistToSeed) {
    fs.writeFileSync(seedAnnPath, JSON.stringify(mergedAnns, null, 2));
  }

  return {
    updatedCompanies,
    newFilings,
    totalFilings: mergedAnns.length,
    latestFilingTs: mergedAnns[0]?.ts || null,
    failed,
  };
}

export function getRefreshStatus() {
  return { ..._refreshStatus };
}

export async function refreshAllEquities({ daysBack = 14, persistToSeed = false, onComplete } = {}) {
  if (_refreshLock) return _refreshLock;
  _refreshStatus.running = true;
  _refreshStatus.lastRun = new Date().toISOString();
  _refreshStatus.lastError = null;

  _refreshLock = (async () => {
    try {
      const [prices, filings] = await Promise.all([
        refreshPrices({ daysBack, persistToSeed }),
        refreshFilings({ persistToSeed }),
      ]);
      const stats = { prices, filings };
      _refreshStatus.lastSuccess = new Date().toISOString();
      _refreshStatus.lastStats = stats;
      if (typeof onComplete === "function") onComplete();
      return stats;
    } catch (err) {
      _refreshStatus.lastError = err.message;
      throw err;
    } finally {
      _refreshStatus.running = false;
      _refreshLock = null;
    }
  })();

  return _refreshLock;
}
