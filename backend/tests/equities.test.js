import test from "node:test";
import assert from "node:assert/strict";
import { evaluateSymbol } from "../equities/alerts.js";
import { classifyFiling } from "../equities/classifier.js";
import {
  getAlerts,
  getAllSymbols,
  getBrief,
  getCachedCompanyResearch,
  getPriceSeries,
} from "../equities/equitiesService.js";
import { parseBhavcopy } from "../equities/liveIngest.js";

test("KAYNES Promise Ledger scores FY26 revenue cut and miss accurately", () => {
  const kaynes = getCachedCompanyResearch("KAYNES");
  assert.equal(kaynes.cached, true);
  assert.equal(kaynes.ledger.status, "ready");
  const fy26Rev = kaynes.ledger.rows.find((r) => r.metric === "revenue" && r.period === "FY26");
  assert.ok(fy26Rev, "Expected FY26 revenue row for KAYNES");
  assert.equal(fy26Rev.verdict, "missed");
  assert.ok(fy26Rev.revisions >= 1);
  assert.equal(fy26Rev.reported.value, 3626);
});

test("INFY Promise Ledger scores FY26 margin as delivered and constant-currency growth as not comparable", () => {
  const infy = getCachedCompanyResearch("INFY");
  assert.equal(infy.cached, true);
  assert.equal(infy.ledger.status, "ready");

  const opMargin = infy.ledger.rows.find((r) => r.metric === "operating_margin" && r.period === "FY26");
  assert.ok(opMargin, "Expected FY26 operating_margin row for INFY");
  assert.equal(opMargin.verdict, "delivered");

  const ccGrowth = infy.ledger.rows.find((r) => r.metric === "revenue_growth" && r.verdict === "not comparable");
  assert.ok(ccGrowth, "Expected constant-currency revenue_growth marked not comparable");
});

test("HDFCBANK is treated as a bank (NII instead of EBITDA, no D/E or CFO conversion)", () => {
  const hdfc = getCachedCompanyResearch("HDFCBANK");
  assert.equal(hdfc.cached, true);
  assert.ok(hdfc.headline.lines.some((l) => l.label === "Net interest income"));
  assert.ok(!hdfc.headline.lines.some((l) => l.label === "EBITDA"));
  assert.equal(hdfc.cash_quality.bank, true);
  assert.equal(hdfc.balance_sheet.bank, true);
  assert.equal(hdfc.balance_sheet.debt_to_equity, null);
});

test("evaluateSymbol triggers on volume spike or large price move", () => {
  const baseRows = Array.from({ length: 20 }, (_, i) => ({
    symbol: "TEST",
    date: `2026-10-${String(i + 1).padStart(2, "0")}`,
    close: 100,
    prev_close: 100,
    volume: 1000,
    delivery_pct: 55,
  }));
  const spike = [
    ...baseRows,
    {
      symbol: "TEST",
      date: "2026-10-21",
      close: 105.5,
      prev_close: 100,
      volume: 2800,
      delivery_pct: 62,
    },
  ];
  const res = evaluateSymbol(spike, { volume_multiple: 2.0, price_move_pct: 4.0 });
  assert.equal(res.triggered, true);
  assert.deepEqual(res.reasons.sort(), ["price", "volume"]);
  assert.equal(res.move_pct, 5.5);
  assert.equal(res.volume_multiple, 2.8);
});

test("Equities brief, alerts, symbol master (2000+ NSE stocks), and price series load cleanly", () => {
  const brief = getBrief(720);
  assert.ok(brief.counts.total > 0);
  assert.ok(brief.coverage.items >= 100);
  assert.ok(brief.price_session >= "2026-12-15", `Expected Dec 2026 session, got ${brief.price_session}`);
  assert.ok(brief.coverage.newest >= "2026-12-01", `Expected Dec 2026 filings, got ${brief.coverage.newest}`);

  const alerts = getAlerts();
  assert.equal(alerts.results.length, 20);

  const syms = getAllSymbols();
  assert.ok(syms.symbols.length > 2000);
  assert.equal(syms.portfolio.length, 20);

  const mm = getCachedCompanyResearch("M&M");
  assert.equal(mm.cached, true);
  assert.equal(mm.symbol, "M&M");

  const series = getPriceSeries("INFY", 30);
  assert.equal(series.series.length, 30);
});

test("classifyFiling and parseBhavcopy handle live NSE & screener rules accurately", () => {
  const c1 = classifyFiling("Unaudited financial results for Q3 FY27", "");
  assert.equal(c1.category, "results");
  assert.equal(c1.tier, "high");

  const c2 = classifyFiling("Credit Rating Reaffirmed by CRISIL", "");
  assert.equal(c2.category, "credit_rating");
  assert.equal(c2.tier, "routine");

  const csv = [
    "SYMBOL, SERIES, DATE1, PREV_CLOSE, OPEN_PRICE, HIGH_PRICE, LOW_PRICE, LAST_PRICE, CLOSE_PRICE, AVG_PRICE, TTL_TRD_QNTY, TURNOVER_LACS, NO_OF_TRADES, DELIV_QTY, DELIV_PER",
    "INFY, EQ, 16-Dec-2026, 1500, 1510, 1525, 1495, 1520, 1521.5, 1512, 4200000, 63504, 82000, 2400000, 57.14",
    "INFY, BE, 16-Dec-2026, 1500, 1500, 1500, 1500, 1500, 1500, 1500, 100, 1, 1, 100, 100",
  ].join("\n");
  const parsed = parseBhavcopy(csv);
  assert.equal(parsed.sessionDate, "2026-12-16");
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.rows[0].close, 1521.5);
});
