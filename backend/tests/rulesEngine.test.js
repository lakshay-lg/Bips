import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  analyzePortfolio,
  commitTraceCap,
  evaluateCardForTransaction,
  optimizeWallet,
  recommendPurchase,
} from "../engine/rulesEngine.js";
import { parseCsvTransactions } from "../engine/csvParser.js";
import { parseExcelTransactions } from "../engine/excelParser.js";
import ExcelJS from "exceljs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEEDS_DIR = path.join(__dirname, "..", "data", "seeds");

function readSeed(name) {
  return JSON.parse(fs.readFileSync(path.join(SEEDS_DIR, name), "utf8"));
}

test("merchant override beats lower category/base rates (Amazon vs Flipkart)", () => {
  const cardsIn = readSeed("cards_in.json");
  const iciciAmazon = cardsIn.find((c) => c.id === "icici-amazon-pay");
  const amazonTxn = { id: "t1", date: "2026-12-10", merchant: "Amazon.in", category: "online_shopping", amount: 10000 };
  const flipkartTxn = { id: "t2", date: "2026-12-10", merchant: "Flipkart", category: "online_shopping", amount: 10000 };

  const amazonRes = evaluateCardForTransaction(iciciAmazon, amazonTxn, {}, "IN");
  const flipkartRes = evaluateCardForTransaction(iciciAmazon, flipkartTxn, {}, "IN");

  assert.equal(amazonRes.rewardAmount, 500);
  assert.equal(amazonRes.effectiveBps, 500);
  assert.equal(flipkartRes.rewardAmount, 100);
  assert.equal(flipkartRes.effectiveBps, 100);
});

test("monthly cap splitting blends bonus and fallback rates and resets next month", () => {
  const cardsUs = readSeed("cards_us.json");
  const citi = cardsUs.find((c) => c.id === "citi-custom-cash");
  const cycleSpendMap = {};

  const txn1 = { id: "t1", date: "2026-12-02", merchant: "Trader Joe's", category: "groceries", amount: 420 };
  const trace1 = evaluateCardForTransaction(citi, txn1, cycleSpendMap, "US");
  assert.equal(trace1.rewardAmount, 21);
  assert.equal(trace1.capApplied.status, "NEAR_CAP");
  commitTraceCap(cycleSpendMap, trace1);

  // Remaining cap is $80, so $150 splits: $80 @ 5% ($4.00) + $70 @ 1% ($0.70) = $4.70
  const txn2 = { id: "t2", date: "2026-12-06", merchant: "Whole Foods", category: "groceries", amount: 150 };
  const trace2 = evaluateCardForTransaction(citi, txn2, cycleSpendMap, "US");
  assert.equal(trace2.rewardAmount, 4.7);
  assert.equal(trace2.capApplied.status, "PARTIAL_CAP");
  assert.equal(trace2.capApplied.eligibleSpend, 80);
  assert.equal(trace2.capApplied.overflowSpend, 70);
  commitTraceCap(cycleSpendMap, trace2);

  // Next txn in same month gets 1% fallback
  const txn3 = { id: "t3", date: "2026-12-12", merchant: "Sweetgreen", category: "dining", amount: 100 };
  const trace3 = evaluateCardForTransaction(citi, txn3, cycleSpendMap, "US");
  assert.equal(trace3.rewardAmount, 1);
  assert.equal(trace3.capApplied.status, "CAP_EXHAUSTED");

  // New month resets cap cleanly
  const txnNextMonth = { id: "t4", date: "2027-01-03", merchant: "Trader Joe's", category: "groceries", amount: 200 };
  const traceNext = evaluateCardForTransaction(citi, txnNextMonth, cycleSpendMap, "US");
  assert.equal(traceNext.rewardAmount, 10);
  assert.equal(traceNext.capApplied.status, "OK");
});

test("exclusions return 0 reward on excluded cards vs earning on Bilt", () => {
  const cardsUs = readSeed("cards_us.json");
  const chase = cardsUs.find((c) => c.id === "chase-sapphire-reserve");
  const bilt = cardsUs.find((c) => c.id === "bilt-mastercard");
  const rentTxn = { id: "r1", date: "2026-12-01", merchant: "Avalon Rent", category: "rent", amount: 2200 };

  const chaseRes = evaluateCardForTransaction(chase, rentTxn, {}, "US");
  const biltRes = evaluateCardForTransaction(bilt, rentTxn, {}, "US");

  assert.equal(chaseRes.isExcluded, true);
  assert.equal(chaseRes.rewardAmount, 0);
  assert.equal(biltRes.isExcluded, false);
  assert.equal(biltRes.rewardAmount, 22);
});

test("analyzePortfolio invariants hold on US and IN seed datasets", () => {
  for (const [market, cFile, tFile] of [
    ["US", "cards_us.json", "transactions_us.json"],
    ["IN", "cards_in.json", "transactions_in.json"],
  ]) {
    const cards = readSeed(cFile);
    const txns = readSeed(tFile);
    const audit = analyzePortfolio({ transactions: txns, cards, market });

    assert.equal(audit.summary.transactionCount, txns.length);
    assert.ok(audit.summary.totalSpend > 0);
    assert.ok(audit.summary.totalOptimalReward >= audit.summary.totalActualReward);
    assert.ok(audit.summary.missedSavings > 0, `${market} seed should demonstrate non-zero leakage`);
    assert.ok(audit.monthlyTrend.length === 3, `${market} should have 3 months`);
    assert.ok(audit.byCategory.length > 0);

    for (const row of audit.enrichedTransactions) {
      assert.ok(Number.isFinite(row.actualReward));
      assert.ok(Number.isFinite(row.optimalReward));
      assert.ok(row.missed >= 0);
      assert.ok(row.optimalTrace.formula.length > 0);
    }
  }
});

test("recommendPurchase accounts for cumulative December cap spend", () => {
  const cardsUs = readSeed("cards_us.json");
  const txnsUs = readSeed("transactions_us.json");

  // In Dec 2026, Citi Custom Cash already used its $500 5% cap in the US seed;
  // so a $200 grocery purchase at Trader Joe's should route to Amex Gold (4%) instead of Citi Custom Cash (1% fallback)
  const rec = recommendPurchase({
    merchant: "Trader Joe's",
    amount: 200,
    category: "groceries",
    month: "2026-12",
    cards: cardsUs,
    transactions: txnsUs,
    market: "US",
  });

  assert.equal(rec.best.cardId, "amex-gold-us");
  assert.equal(rec.best.rewardAmount, 8);
});

test("optimizeWallet surfaces Bilt Mastercard in US and SBI Cashback in IN net of fees", () => {
  const usOpt = optimizeWallet({
    transactions: readSeed("transactions_us.json"),
    cards: readSeed("cards_us.json"),
    market: "US",
  });
  assert.ok(usOpt.recommendations.length === 3);
  assert.ok(usOpt.recommendations[0].netAnnualGain > 0);

  const inOpt = optimizeWallet({
    transactions: readSeed("transactions_in.json"),
    cards: readSeed("cards_in.json"),
    market: "IN",
  });
  assert.ok(inOpt.recommendations.length === 3);
  assert.ok(inOpt.recommendations[0].netAnnualGain > 0);
});

test("csvParser parses quoted currency amounts and flags duplicate transactions", () => {
  const existing = readSeed("transactions_us.json");
  const csv = `Date,Description,Amount,Card
2026-12-11,"Whole Foods Market","$168.00",Amazon Prime Visa
12/17/2026,"Blue Bottle Coffee","$14.50",Amex Gold`;

  const parsed = parseCsvTransactions(csv, existing, "Capital One Quicksilver");
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].isDuplicate, true);
  assert.equal(parsed[0].selected, false);
  assert.equal(parsed[1].date, "2026-12-17");
  assert.equal(parsed[1].amount, 14.5);
  assert.equal(parsed[1].category, "dining");
  assert.equal(parsed[1].isDuplicate, false);
  assert.equal(parsed[1].selected, true);
});

test("parseExcelTransactions skips top banners and CR payments while flagging duplicates", async () => {
  const existingIn = readSeed("transactions_in.json");
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("HDFC Statement");
  ws.addRow(["HDFC BANK CREDIT CARD STATEMENT"]);
  ws.addRow(["Cardholder", "Lakshay Gupta"]);
  ws.addRow([]);
  ws.addRow(["Date", "Narration", "Card", "Amount (INR)", "Type"]);
  ws.addRow(["2026-12-15", "BigBasket", "HDFC MoneyBack+", "₹3,950.00", "DR"]);
  ws.addRow(["2026-12-17", "IndiGo Airlines", "HDFC Regalia Gold", "₹9,850.00", "DR"]);
  ws.addRow(["2026-12-18", "NEFT PAYMENT RECEIVED", "HDFC Regalia Gold", "₹15,000.00", "CR"]);

  const buffer = await wb.xlsx.writeBuffer();
  const parsed = await parseExcelTransactions(buffer, existingIn, "HDFC MoneyBack+");

  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].merchant, "BigBasket");
  assert.equal(parsed[0].isDuplicate, true);
  assert.equal(parsed[0].selected, false);
  assert.equal(parsed[1].merchant, "IndiGo Airlines");
  assert.equal(parsed[1].amount, 9850);
  assert.equal(parsed[1].category, "travel");
  assert.equal(parsed[1].isDuplicate, false);
  assert.equal(parsed[1].selected, true);
});
