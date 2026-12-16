const MONTHS = {
  Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6,
  Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12,
};
const Q_END = { 1: "Jun", 2: "Sep", 3: "Dec", 4: "Mar" };

function ym(label) {
  const [m, y] = String(label).split(" ");
  return Number(y) * 12 + (MONTHS[m] || 0);
}

export function parsePeriod(text) {
  const t = String(text || "")
    .toUpperCase()
    .replace(/FISCAL YEAR/g, "FY")
    .replace(/FISCAL/g, "FY");
  const fy = t.match(/FY\s*'?(20)?(\d{2})\b/);
  if (!fy) return null;
  const year = 2000 + Number(fy[2]);
  const q = t.match(/\bQ([1-4])\b/);
  if (q) {
    const n = Number(q[1]);
    return { kind: "quarter", key: `${Q_END[n]} ${n === 4 ? year : year - 1}` };
  }
  return { kind: "year", key: year };
}

function getRow(table, name) {
  return table?.rows?.[name] ?? null;
}

function getAt(table, name, period) {
  const row = getRow(table, name);
  if (!row || !table?.periods) return null;
  const idx = table.periods.indexOf(period);
  return idx >= 0 ? row[idx] : null;
}

function fyQuarters(q, year) {
  const want = [`Jun ${year - 1}`, `Sep ${year - 1}`, `Dec ${year - 1}`, `Mar ${year}`];
  return q?.periods ? want.filter((p) => q.periods.includes(p)) : [];
}

export function actual(company, metric, period) {
  const pl = company?.tables?.profit_loss;
  const q = company?.tables?.quarters;
  const { kind, key } = period;
  const rev = getRow(q, "Sales") || getRow(pl, "Sales") ? "Sales" : "Revenue";

  const margin = (s, op, dep, ebit) => {
    if (s == null || op == null || !s || (ebit && dep == null)) return null;
    return Math.round((((ebit ? op - dep : op) / s) * 100) * 10) / 10;
  };

  if (metric === "operating_margin" || metric === "ebitda_margin") {
    const ebit = metric === "operating_margin";
    const how = ebit ? "(operating profit - depreciation) / revenue" : "operating profit / revenue";
    if (kind === "quarter") {
      const v = margin(getAt(q, rev, key), getAt(q, "Operating Profit", key), getAt(q, "Depreciation", key), ebit);
      return v != null ? { value: v, unit: "%", basis: `${key} quarter, ${how}`, partial: false } : null;
    }
    const fy = `Mar ${key}`;
    if (pl?.periods?.includes(fy)) {
      const v = margin(getAt(pl, rev, fy), getAt(pl, "Operating Profit", fy), getAt(pl, "Depreciation", fy), ebit);
      return v != null ? { value: v, unit: "%", basis: `FY${key % 100} full year, ${how}`, partial: false } : null;
    }
    const qs = fyQuarters(q, key);
    if (!qs.length) return null;
    const s = qs.reduce((acc, p) => acc + (getAt(q, rev, p) || 0), 0);
    const op = qs.reduce((acc, p) => acc + (getAt(q, "Operating Profit", p) || 0), 0);
    const dep = qs.reduce((acc, p) => acc + (getAt(q, "Depreciation", p) || 0), 0);
    const v = margin(s, op, dep, ebit);
    return v != null
      ? { value: v, unit: "%", basis: `FY${key % 100} first ${qs.length} quarter${qs.length === 1 ? "" : "s"}, ${how}`, partial: true }
      : null;
  }

  if (metric === "revenue") {
    if (kind === "quarter") {
      const v = getAt(q, rev, key);
      return v != null ? { value: v, unit: "Rs crore", basis: `${key} quarter revenue`, partial: false } : null;
    }
    const fy = `Mar ${key}`;
    if (pl?.periods?.includes(fy) && getAt(pl, rev, fy) != null) {
      return { value: getAt(pl, rev, fy), unit: "Rs crore", basis: `FY${key % 100} full-year revenue`, partial: false };
    }
    const qs = fyQuarters(q, key);
    if (!qs.length || qs.some((p) => getAt(q, rev, p) == null)) return null;
    const sum = Math.round(qs.reduce((acc, p) => acc + getAt(q, rev, p), 0));
    return {
      value: sum,
      unit: "Rs crore",
      basis: `FY${key % 100} revenue after ${qs.length} quarter${qs.length === 1 ? "" : "s"}`,
      partial: true,
      quarters: qs.length,
    };
  }

  if (metric === "revenue_growth") {
    if (kind === "quarter") {
      const [m, yStr] = String(key).split(" ");
      const now = getAt(q, rev, key);
      const prev = getAt(q, rev, `${m} ${Number(yStr) - 1}`);
      if (now == null || prev == null || !prev) return null;
      return {
        value: Math.round(((now / prev - 1) * 100) * 10) / 10,
        unit: "%",
        basis: `${key} quarter vs a year earlier, reported rupees`,
        partial: false,
      };
    }
    const fy = `Mar ${key}`;
    const last = `Mar ${key - 1}`;
    if (pl?.periods?.includes(fy) && pl?.periods?.includes(last)) {
      const a = getAt(pl, rev, fy);
      const b = getAt(pl, rev, last);
      if (a == null || b == null || !b) return null;
      return {
        value: Math.round(((a / b - 1) * 100) * 10) / 10,
        unit: "%",
        basis: `FY${key % 100} vs FY${(key - 1) % 100}, reported rupees`,
        partial: false,
      };
    }
    const qs = fyQuarters(q, key);
    const prior = qs.map((p) => `${p.split(" ")[0]} ${Number(p.split(" ")[1]) - 1}`);
    if (!qs.length || [...qs, ...prior].some((p) => getAt(q, rev, p) == null)) return null;
    const a = qs.reduce((acc, p) => acc + getAt(q, rev, p), 0);
    const b = prior.reduce((acc, p) => acc + getAt(q, rev, p), 0);
    return {
      value: Math.round(((a / b - 1) * 100) * 10) / 10,
      unit: "%",
      basis: `FY${key % 100} first ${qs.length} quarter${qs.length === 1 ? "" : "s"} vs same quarters a year earlier, reported rupees`,
      partial: true,
    };
  }

  return null;
}

const PLAUSIBLE = {
  operating_margin: [0, 80],
  ebitda_margin: [0, 80],
  revenue_growth: [-50, 200],
  revenue: [1, 10_000_000],
};

const FORWARD = /guid|expect|target|aim|aspir|looking (to|at)|plan|outlook|commit|anticipat|project|\bwill\b|\bshould\b|going to|confident|visibility|estimate/i;
const CC = /constant currency|\bcc\b|organic|dollar|usd/i;

export function toCrore(value, unit = "") {
  if (value == null) return null;
  const u = String(unit).toLowerCase();
  if (u.includes("crore") || ["cr", "rs cr", "inr cr"].includes(u)) return value;
  if (u.includes("billion") || u.endsWith("bn")) return value * 100;
  if (u.includes("million") || u.endsWith("mn")) return value / 10;
  return null;
}

function isCc(it) {
  return it.basis === "constant_currency" || CC.test(`${it.quote || ""} ${it.summary || ""}`);
}

function rankKey(it) {
  const hasGuid = /guid/i.test(it.quote || "") ? 1 : 0;
  const isRange = it.low !== it.high ? 1 : 0;
  return [hasGuid, isRange];
}

function isHigherRank(a, b) {
  const ra = rankKey(a);
  const rb = rankKey(b);
  return ra[0] > rb[0] || (ra[0] === rb[0] && ra[1] > rb[1]);
}

function isScoreable(it) {
  let lo = it.low;
  let hi = it.high;
  if (it.kind !== "explicit_guidance" || (it.scope || "company") !== "company" || !(it.metric in PLAUSIBLE)) {
    return false;
  }
  if (lo == null || parsePeriod(String(it.target_period || "")) == null) return false;
  if (hi == null) hi = Infinity;
  if (!FORWARD.test(it.quote || "")) return false;
  if (it.metric === "revenue") {
    lo = toCrore(lo, it.unit || "");
    hi = hi === Infinity ? Infinity : toCrore(hi, it.unit || "");
    if (lo == null || hi == null) return false;
  }
  const [a, b] = PLAUSIBLE[it.metric];
  return a <= Math.min(lo, hi) && (hi === Infinity || Math.max(lo, hi) <= b);
}

export function verdict(item, act, constantCurrency = false) {
  let lo = item.low;
  let hi = item.high == null ? Infinity : item.high;
  if (act == null || lo == null) {
    return ["no reported figure", "No matching reported number, or no numeric target was given."];
  }
  if (item.metric === "revenue_growth" && (constantCurrency || isCc(item))) {
    return [
      "not comparable",
      "Guided in constant currency or dollars; the reported figure is rupee growth, which also includes currency moves.",
    ];
  }
  if (item.metric === "revenue") {
    lo = toCrore(lo, item.unit || "");
    hi = hi === Infinity ? Infinity : toCrore(hi, item.unit || "");
    if (act.partial) {
      return ["in progress", `A full-year target; ${act.quarters} of 4 quarters reported so far.`];
    }
  }

  const lowBound = Math.min(lo, hi);
  const highBound = Math.max(lo, hi);
  const v = act.value;

  if (highBound === Infinity) {
    if (v >= lowBound) {
      return [act.partial ? "on track" : "delivered", "Reported figure meets the minimum management promised."];
    }
    return [act.partial ? "behind" : "missed", "Reported figure is below the minimum management promised."];
  }

  const point = lowBound === highBound;
  let tolLo = lowBound;
  let tolHi = highBound;
  if (point) {
    const tol = item.metric === "revenue" ? Math.abs(lowBound) * 0.02 : 0.5;
    tolLo = lowBound - tol;
    tolHi = highBound + tol;
  }

  if (tolLo <= v && v <= tolHi) {
    const near = item.metric === "revenue" ? "within 2% of" : "within half a point of";
    return [
      act.partial ? "on track" : "delivered",
      point ? `Reported figure is ${near} the single number guided.` : "Reported figure is inside the guided range.",
    ];
  }
  if (v > tolHi) {
    return [act.partial ? "on track" : "beat", "Reported figure is above the guided range."];
  }
  return [act.partial ? "behind" : "missed", "Reported figure is below the guided range."];
}

function lastFullYearRevenue(company) {
  const pl = company?.tables?.profit_loss;
  if (!pl) return null;
  const rev = "Sales" in pl.rows ? "Sales" : "Revenue";
  const vals = pl.periods
    .map((p, idx) => (p !== "TTM" ? pl.rows[rev]?.[idx] : null))
    .filter((v) => v != null && v !== 0);
  return vals.length ? vals[vals.length - 1] : null;
}

function companySized(company, it) {
  if (it.metric !== "revenue") return true;
  const base = lastFullYearRevenue(company);
  const top = it.high == null ? it.low : Math.max(it.low, it.high);
  const hi = toCrore(top, it.unit || "");
  return base == null || hi == null || (0.5 * base <= hi && hi <= 4 * base);
}

export function buildLedger(company, guidanceCalls = []) {
  const sortedCalls = [...guidanceCalls].sort((a, b) => ym(a.call) - ym(b.call));
  const groups = new Map();

  for (const call of sortedCalls) {
    const perCall = new Map();
    for (const it of call.items || []) {
      if (!isScoreable(it) || !companySized(company, it)) continue;
      const p = parsePeriod(String(it.target_period || ""));
      const key = `${it.metric}|${p.kind}|${p.key}`;
      const existing = perCall.get(key);
      if (!existing || isHigherRank(it, existing)) {
        perCall.set(key, { it, metric: it.metric, period: p });
      }
    }
    for (const [k, entry] of perCall.entries()) {
      if (!groups.has(k)) groups.set(k, { metric: entry.metric, period: entry.period, items: [] });
      groups.get(k).items.push(entry.it);
    }
  }

  const rows = [];
  for (const { metric, period, items } of groups.values()) {
    const act = actual(company, metric, period);
    const [verdictStr, why] = verdict(items[items.length - 1], act, items.some(isCc));
    const hist = [];
    for (const it of items) {
      const prev = hist[hist.length - 1];
      if (!prev || prev.low !== it.low || prev.high !== it.high) {
        hist.push({
          call: it.call,
          low: it.low ?? null,
          high: it.high ?? null,
          unit: it.unit || "",
          quote: String(it.quote || "").replace(/^["\u201c\u201d ]+|["\u201c\u201d ]+$/g, ""),
          speaker: it.speaker || "",
        });
      }
    }
    if (metric === "revenue") {
      for (const h of hist) {
        h.low = toCrore(h.low, h.unit);
        h.high = toCrore(h.high, h.unit);
        h.unit = " Rs crore";
      }
    }
    rows.push({
      metric,
      period: period.kind === "year" ? `FY${period.key % 100}` : period.key,
      guided: hist,
      reported: act,
      verdict: verdictStr,
      why,
      revisions: hist.length - 1,
      _sort: period.kind === "year" ? period.key : ym(period.key) / 12,
    });
  }

  rows.sort((a, b) => a._sort - b._sort || a.metric.localeCompare(b.metric));
  for (const r of rows) delete r._sort;

  const otherStatements = [];
  for (const c of guidanceCalls) {
    for (const it of c.items || []) {
      if (!(isScoreable(it) && companySized(company, it)) && FORWARD.test(it.quote || "")) {
        otherStatements.push(it);
      }
    }
  }

  const scored = rows.filter((r) => ["delivered", "beat", "missed"].includes(r.verdict));
  return {
    rows,
    other_statements: otherStatements,
    calls_read: sortedCalls.map((c) => c.call),
    scored: scored.length,
    kept: scored.filter((r) => r.verdict !== "missed").length,
    dropped_unverified: guidanceCalls.reduce((s, c) => s + Number(c.dropped_unverified || 0), 0),
  };
}
