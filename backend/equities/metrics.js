const REVENUE = ["Sales", "Revenue"];
const OPERATING = ["Operating Profit", "Financing Profit"];
const MARGIN = ["OPM %", "Financing Margin %"];

function getRow(table, names) {
  if (!table?.rows) return null;
  const list = Array.isArray(names) ? names : [names];
  for (const n of list) {
    if (n in table.rows) return table.rows[n];
  }
  return null;
}

function pctChange(curr, prev) {
  if (curr == null || prev == null || prev === 0) return null;
  return Math.round(((curr - prev) / Math.abs(prev)) * 1000) / 10;
}

function series(table, names, dropTtm = true) {
  const row = getRow(table, names);
  if (!row || !table?.periods) return [];
  const pts = table.periods.map((period, idx) => ({ period, value: row[idx] }));
  return dropTtm ? pts.filter((p) => p.period !== "TTM") : pts;
}

function cagr(pts, years) {
  const vals = pts.map((p) => p.value);
  if (vals.length <= years) return null;
  const a = vals[vals.length - 1 - years];
  const b = vals[vals.length - 1];
  if (a == null || b == null || a <= 0 || b <= 0) return null;
  return Math.round((Math.pow(b / a, 1 / years) - 1) * 1000) / 10;
}

export function isBank(company) {
  const q = company?.tables?.quarters;
  return Boolean(q?.rows && "Financing Profit" in q.rows);
}

export function headline(company) {
  const q = company?.tables?.quarters;
  if (!q || !q.periods || q.periods.length < 5) return null;

  const bank = isBank(company);
  const items = [
    ["Revenue", REVENUE],
    [bank ? "Net interest income" : "EBITDA", OPERATING],
    ["PBT", "Profit before tax"],
    ["PAT", "Net Profit"],
  ];

  const lines = [];
  for (const [label, names] of items) {
    let row = getRow(q, names);
    if (bank && label === "Net interest income") {
      const rev = getRow(q, REVENUE);
      const intr = getRow(q, "Interest");
      row =
        rev && intr
          ? rev.map((a, idx) => (a == null || intr[idx] == null ? null : Math.round((a - intr[idx]) * 10) / 10))
          : null;
    }
    if (!row) continue;
    const now = row[row.length - 1];
    const prev = row[row.length - 2];
    const yearAgo = row[row.length - 5];
    lines.push({
      label,
      value: now,
      prev,
      year_ago: yearAgo,
      qoq_pct: pctChange(now, prev),
      yoy_pct: pctChange(now, yearAgo),
    });
  }

  const m = bank ? null : getRow(q, MARGIN);
  return {
    period: q.periods[q.periods.length - 1],
    prev_period: q.periods[q.periods.length - 2],
    year_ago_period: q.periods[q.periods.length - 5],
    unit: "Rs crore",
    consolidated: Boolean(company.consolidated),
    lines,
    margin_pct: m
      ? { now: m[m.length - 1], prev: m[m.length - 2], year_ago: m[m.length - 5] }
      : null,
    note: bank
      ? "Banks have no EBITDA; net interest income (interest earned less interest paid) is shown instead."
      : "EBITDA is operating profit before other income, as standardised by screener.in.",
  };
}

export function trajectory(company) {
  const pl = company?.tables?.profit_loss;
  const rev = series(pl, REVENUE);
  const pat = series(pl, "Net Profit");
  const opm = isBank(company) ? [] : series(pl, MARGIN);

  let marginChange3yPts = null;
  if (opm.length >= 4) {
    const latest = opm[opm.length - 1].value;
    const prior = opm[opm.length - 4].value;
    if (latest != null && prior != null) {
      marginChange3yPts = Math.round((latest - prior) * 10) / 10;
    }
  }

  return {
    revenue: rev,
    pat,
    margin_pct: opm,
    revenue_cagr_3y: cagr(rev, 3),
    revenue_cagr_5y: cagr(rev, 5),
    pat_cagr_3y: cagr(pat, 3),
    pat_cagr_5y: cagr(pat, 5),
    margin_change_3y_pts: marginChange3yPts,
  };
}

export function balanceSheet(company) {
  const bs = company?.tables?.balance_sheet;
  const rt = company?.tables?.ratios;
  const cap = getRow(bs, "Equity Capital");
  const res = getRow(bs, "Reserves");
  const debt = getRow(bs, ["Borrowings", "Borrowing"]);
  const bank = isBank(company);

  const out = {
    period: bs?.periods?.[bs.periods.length - 1] || null,
    bank,
  };

  if (cap && res && debt) {
    const cLast = cap[cap.length - 1];
    const rLast = res[res.length - 1];
    const dLast = debt[debt.length - 1];
    if (cLast != null && rLast != null && dLast != null) {
      const equity = cLast + rLast;
      out.equity = equity;
      out.borrowings = dLast;
      out.debt_to_equity = bank ? null : equity ? Math.round((dLast / equity) * 100) / 100 : null;
      out.borrowings_series = series(bs, ["Borrowings", "Borrowing"]);
    }
  }

  const ratioFields = [
    ["debtor_days", "Debtor Days"],
    ["inventory_days", "Inventory Days"],
    ["payable_days", "Days Payable"],
    ["cash_conversion_cycle", "Cash Conversion Cycle"],
    ["working_capital_days", "Working Capital Days"],
    ["roce_pct", ["ROCE %", "ROE %"]],
  ];
  for (const [key, label] of ratioFields) {
    out[key] = series(rt, label).slice(-4);
  }
  return out;
}

export function cashQuality(company) {
  if (isBank(company)) {
    return {
      years: [],
      cfo_to_pat_3y_pct: null,
      fcf_3y: null,
      bank: true,
      note: "Operating cash flow of a bank is driven by deposits and lending, so cash conversion is not assessed.",
    };
  }

  const cf = company?.tables?.cash_flow;
  const pl = company?.tables?.profit_loss;
  const cfo = series(cf, "Cash from Operating Activity");
  const fcf = series(cf, "Free Cash Flow");
  const patMap = Object.fromEntries(series(pl, "Net Profit").map((p) => [p.period, p.value]));

  const years = cfo.map((c) => ({
    period: c.period,
    cfo: c.value,
    pat: patMap[c.period] ?? null,
    fcf: fcf.find((f) => f.period === c.period)?.value ?? null,
  }));

  const last3 = years.slice(-3).filter((y) => y.cfo != null && y.pat != null);
  const sumPat = last3.reduce((s, y) => s + y.pat, 0);
  const sumCfo = last3.reduce((s, y) => s + y.cfo, 0);
  const fcf3y = years.length
    ? Math.round(
        years
          .slice(-3)
          .filter((y) => y.fcf != null)
          .reduce((s, y) => s + y.fcf, 0) * 10
      ) / 10
    : null;

  return {
    years: years.slice(-6),
    cfo_to_pat_3y_pct: last3.length && sumPat > 0 ? Math.round((sumCfo / sumPat) * 100) : null,
    fcf_3y: fcf3y,
    bank: false,
  };
}

export function researchNumbers(company) {
  return {
    symbol: company.symbol,
    name: company.name,
    top_ratios: company.top_ratios || {},
    headline: headline(company),
    trajectory: trajectory(company),
    balance_sheet: balanceSheet(company),
    cash_quality: cashQuality(company),
  };
}
