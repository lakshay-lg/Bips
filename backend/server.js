import "dotenv/config";
import express from "express";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { normalizeMarket } from "./engine/categories.js";
import { parseCsvTransactions } from "./engine/csvParser.js";
import { parseExcelTransactions } from "./engine/excelParser.js";
import {
  analyzePortfolio,
  optimizeWallet,
  recommendPurchase,
} from "./engine/rulesEngine.js";
import { runAgentChat } from "./services/agent.js";
import {
  classifyMerchantWithGemini,
  discoverCardRuleWithGemini,
  explainRecommendationWithGemini,
  generateEquityMemoWithGemini,
  getAiStatus,
  ingestDocumentWithGemini,
  researchUncachedEquityWithGemini,
} from "./services/gemini.js";
import {
  formatCompanyResearch,
  getAlerts as getEquitiesAlerts,
  getAllSymbols as getEquitiesSymbols,
  getBrief as getEquitiesBrief,
  getCachedCompanyResearch,
  getPriceSeries as getEquitiesPriceSeries,
  invalidateEquitiesCache,
  loadAnnouncements,
  loadPrices,
  saveRuntimeScreenerCompany,
} from "./equities/equitiesService.js";
import {
  fetchScreenerCompany,
  getRefreshStatus,
  refreshAllEquities,
} from "./equities/liveIngest.js";
import {
  addTransaction,
  addTransactionsBatch,
  deleteCard,
  deleteTransaction,
  getState,
  resetMarket,
  updateCard,
  updateSettings,
  upsertCard,
} from "./services/store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

app.use(express.json({ limit: "4mb" }));

function resolveMarket(req) {
  return normalizeMarket(req.query?.market || req.body?.market || "US");
}

const SAMPLE_STATEMENTS = {
  US: `Date,Merchant,Amount,Card
2026-12-11,Whole Foods Market,$168.00,Amazon Prime Visa
2026-12-17,Equinox Fitness,$260.00,Capital One Quicksilver
2026-12-17,Delta Air Lines,$385.00,Capital One Quicksilver
2026-12-18,Whole Foods Market,$142.50,Capital One Quicksilver
2026-12-18,Sweetgreen,$24.80,Amex Gold`,
  IN: `Date,Merchant,Amount,Card
2026-12-15,BigBasket,₹3950,HDFC MoneyBack+
2026-12-17,IndiGo Airlines,₹9450,HDFC MoneyBack+
2026-12-17,Flipkart,₹7200,ICICI Amazon Pay
2026-12-18,Swiggy Instamart,₹2150,HDFC MoneyBack+
2026-12-18,Zomato,₹1320,HDFC Regalia Gold`,
};

// Serve production React build
if (process.env.NODE_ENV === "production") {
  const staticPath = path.join(__dirname, "../frontend/dist");
  app.use(express.static(staticPath));
}

// ── Health ───────────────────────────────────────────────────────────────────
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    app: "Bips",
    ai: getAiStatus(),
    markets: ["US", "IN"],
  });
});

// ── Cards ────────────────────────────────────────────────────────────────────
app.get("/api/cards", (req, res) => {
  const market = resolveMarket(req);
  const { cards } = getState(market);
  res.json({ market, cards });
});

app.post("/api/cards", (req, res) => {
  const market = resolveMarket(req);
  const cardInput = req.body?.card || req.body;
  if (!cardInput?.name) {
    return res.status(400).json({ error: "Card name is required" });
  }
  const saved = upsertCard(market, cardInput);
  res.json({ market, card: saved });
});

app.patch("/api/cards/:id", (req, res) => {
  const market = resolveMarket(req);
  const updated = updateCard(market, req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: "Card not found" });
  res.json({ market, card: updated });
});

app.delete("/api/cards/:id", (req, res) => {
  const market = resolveMarket(req);
  const deleted = deleteCard(market, req.params.id);
  if (!deleted) return res.status(404).json({ error: "Card not found" });
  res.json({ ok: true, market });
});

app.post("/api/cards/discover", async (req, res) => {
  const market = resolveMarket(req);
  const { query } = req.body || {};
  if (!query || !String(query).trim()) {
    return res.status(400).json({ error: "Card name or query is required" });
  }
  try {
    const discovered = await discoverCardRuleWithGemini({
      query: String(query).trim(),
      market,
    });
    res.json({ market, ...discovered });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message, code: err.code || "DISCOVER_FAILED" });
  }
});

// ── Transactions ─────────────────────────────────────────────────────────────
app.get("/api/transactions", (req, res) => {
  const market = resolveMarket(req);
  const { cards, transactions } = getState(market);
  const audit = analyzePortfolio({ transactions, cards, market });
  res.json({ market, transactions: audit.enrichedTransactions });
});

app.post("/api/transactions", async (req, res) => {
  const market = resolveMarket(req);
  const { merchant, amount, category, date, cardUsed, cashbackEarned } = req.body || {};
  if (!merchant || !amount || Number(amount) <= 0) {
    return res.status(400).json({ error: "merchant and positive amount are required" });
  }
  const resolvedCat =
    category || (await classifyMerchantWithGemini(merchant, market)).category;
  const saved = addTransaction(market, {
    merchant,
    amount: Number(amount),
    category: resolvedCat,
    date,
    cardUsed,
    cashbackEarned,
  });
  res.status(201).json({ market, transaction: saved });
});

app.post("/api/transactions/batch", (req, res) => {
  const market = resolveMarket(req);
  const items = Array.isArray(req.body?.transactions) ? req.body.transactions : [];
  if (items.length === 0) {
    return res.status(400).json({ error: "transactions array is required" });
  }
  const added = addTransactionsBatch(market, items);
  res.status(201).json({ market, count: added.length, transactions: added });
});

app.delete("/api/transactions/:id", (req, res) => {
  const market = resolveMarket(req);
  const removed = deleteTransaction(market, req.params.id);
  if (!removed) return res.status(404).json({ error: "Transaction not found" });
  res.json({ ok: true, market });
});

// ── Multimodal & CSV Ingestion ───────────────────────────────────────────────
app.post("/api/ingest", upload.single("file"), async (req, res) => {
  const market = resolveMarket(req);
  const { cards, transactions: existing } = getState(market);
  const ownedCards = cards.filter((c) => c.owned !== false);
  const defaultCard = ownedCards[0]?.name || "";

  try {
    // 1. Sample statement shortcut
    if (req.body?.sample) {
      const staged = parseCsvTransactions(SAMPLE_STATEMENTS[market], existing, defaultCard);
      return res.json({
        market,
        source: "sample-statement-csv",
        model: "deterministic-csv-parser",
        statementCardHint: defaultCard,
        transactions: staged,
        duplicateCount: staged.filter((t) => t.isDuplicate).length,
      });
    }

    // 2. Raw CSV text
    if (req.body?.csvText) {
      const staged = parseCsvTransactions(req.body.csvText, existing, defaultCard);
      return res.json({
        market,
        source: "csv-text",
        model: "deterministic-csv-parser",
        statementCardHint: defaultCard,
        transactions: staged,
        duplicateCount: staged.filter((t) => t.isDuplicate).length,
      });
    }

    // 3. Uploaded file (CSV or PDF/Image via Gemini 4 Hydrogen)
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: "Provide a PDF, image, CSV file, or sample=true" });
    }

    const isCsv =
      file.mimetype === "text/csv" ||
      file.originalname.toLowerCase().endsWith(".csv") ||
      file.mimetype === "text/plain";

    if (isCsv) {
      const text = file.buffer.toString("utf8");
      const staged = parseCsvTransactions(text, existing, defaultCard);
      return res.json({
        market,
        source: "csv-file",
        model: "deterministic-csv-parser",
        statementCardHint: defaultCard,
        transactions: staged,
        duplicateCount: staged.filter((t) => t.isDuplicate).length,
      });
    }

    const isExcel =
      file.originalname.toLowerCase().endsWith(".xlsx") ||
      file.mimetype.includes("spreadsheetml");

    if (isExcel) {
      const staged = await parseExcelTransactions(file.buffer, existing, defaultCard);
      return res.json({
        market,
        source: "excel-workbook",
        model: "deterministic-excel-parser",
        statementCardHint: defaultCard,
        transactions: staged,
        duplicateCount: staged.filter((t) => t.isDuplicate).length,
      });
    }

    const result = await ingestDocumentWithGemini({
      buffer: file.buffer,
      mimeType: file.mimetype || "application/pdf",
      filename: file.originalname,
      market,
      ownedCards,
      existingTransactions: existing,
    });

    res.json({ market, ...result });
  } catch (err) {
    const status = err.status || 500;
    res.status(status).json({ error: err.message, code: err.code || "INGEST_FAILED" });
  }
});

// ── Portfolio Analysis ───────────────────────────────────────────────────────
app.post("/api/analyze", (req, res) => {
  const market = resolveMarket(req);
  const { cards, transactions, settings } = getState(market);
  const audit = analyzePortfolio({ transactions, cards, market });
  res.json({ ...audit, settings });
});

// ── Live Purchase Router ─────────────────────────────────────────────────────
app.post("/api/recommend", async (req, res) => {
  const market = resolveMarket(req);
  const { merchant, amount, category, month } = req.body || {};
  if (!merchant || !amount || Number(amount) <= 0) {
    return res.status(400).json({ error: "merchant and positive amount are required" });
  }

  try {
    const { cards, transactions } = getState(market);
    let resolvedCat = category;
    let classificationSource = "explicit";
    if (!resolvedCat) {
      const cls = await classifyMerchantWithGemini(merchant, market);
      resolvedCat = cls.category;
      classificationSource = cls.source;
    }

    const recommendation = recommendPurchase({
      merchant: String(merchant).trim(),
      amount: Number(amount),
      category: resolvedCat,
      month,
      cards,
      transactions,
      market,
    });

    const reasoning = await explainRecommendationWithGemini({
      merchant: String(merchant).trim(),
      amount: Number(amount),
      market,
      recommendation,
    });

    res.json({
      ...recommendation,
      classificationSource,
      reasoning,
      // Backward-friendly top-level fields
      bestCard: recommendation.best?.cardName || null,
      cashbackRate: recommendation.best?.effectiveRatePct ?? 0,
      cashbackAmount: recommendation.best?.rewardAmount ?? 0,
      effectiveBps: recommendation.best?.effectiveBps ?? 0,
      alternatives: recommendation.rankedOwned.slice(1),
    });
  } catch (err) {
    console.error("[/api/recommend]", err.message);
    res.status(500).json({ error: err.message || "Failed to evaluate recommendation" });
  }
});

// ── Wallet What-If Optimizer ─────────────────────────────────────────────────
app.post("/api/wallet/optimize", (req, res) => {
  const market = resolveMarket(req);
  const { cards, transactions } = getState(market);
  const report = optimizeWallet({ transactions, cards, market });
  res.json(report);
});

// ── Tool-Calling AI Agent Chat ───────────────────────────────────────────────
app.post("/api/chat", async (req, res) => {
  const market = resolveMarket(req);
  const { message, history } = req.body || {};
  if (!message || !String(message).trim()) {
    return res.status(400).json({ error: "message is required" });
  }

  try {
    const { cards, transactions } = getState(market);
    const result = await runAgentChat({
      userMessage: String(message).trim(),
      history: Array.isArray(history) ? history : [],
      transactions,
      cards,
      market,
    });
    res.json({ market, ...result });
  } catch (err) {
    console.error("[/api/chat]", err.message);
    res.status(500).json({ error: err.message || "Agent execution failed" });
  }
});

// ── Settings & Reset ─────────────────────────────────────────────────────────
app.get("/api/settings", (req, res) => {
  const market = resolveMarket(req);
  const { settings } = getState(market);
  res.json({ market, settings });
});

app.patch("/api/settings", (req, res) => {
  const market = resolveMarket(req);
  const settings = updateSettings(market, req.body || {});
  res.json({ market, settings });
});

app.post("/api/reset", (req, res) => {
  const market = resolveMarket(req);
  const state = resetMarket(market);
  res.json({ ok: true, market, settings: state.settings });
});

// ── Equities Surveillance (FINN Port) ────────────────────────────────────────
app.get("/api/equities/brief", (req, res) => {
  const hours = Math.min(24 * 90, Math.max(1, Number(req.query?.hours || 720)));
  res.json(getEquitiesBrief(hours));
});

app.get("/api/equities/alerts", (req, res) => {
  const volume_multiple = Number(req.query?.volume_multiple || 2.0);
  const price_move_pct = Number(req.query?.price_move_pct || 4.0);
  res.json(getEquitiesAlerts({ volume_multiple, price_move_pct }));
});

app.get("/api/equities/prices/:symbol", (req, res) => {
  const sessions = Number(req.query?.sessions || 60);
  const data = getEquitiesPriceSeries(req.params.symbol, sessions);
  if (!data.series.length) {
    return res.status(404).json({ error: `No price data for ${req.params.symbol}` });
  }
  res.json(data);
});

app.get("/api/equities/symbols", (req, res) => {
  res.json(getEquitiesSymbols());
});

app.get("/api/equities/status", (req, res) => {
  const prices = loadPrices();
  const anns = loadAnnouncements();
  res.json({
    ...getRefreshStatus(),
    latestSession: prices.latestSession,
    sessionCount: prices.sessionCount,
    filingCount: anns.length,
    latestFilingTs: anns[0]?.ts || null,
  });
});

app.post("/api/equities/refresh", async (req, res) => {
  try {
    const daysBack = Math.min(45, Math.max(3, Number(req.body?.daysBack || 10)));
    const stats = await refreshAllEquities({
      daysBack,
      onComplete: invalidateEquitiesCache,
    });
    res.json({ ok: true, stats, status: getRefreshStatus() });
  } catch (err) {
    res.status(500).json({ error: err.message || "Refresh failed" });
  }
});

app.get("/api/equities/research/:symbol", async (req, res) => {
  const data = getCachedCompanyResearch(req.params.symbol);
  if (data.error === "UNKNOWN_SYMBOL") {
    return res.status(404).json({ error: `${req.params.symbol.toUpperCase()} is not an NSE symbol` });
  }
  if (!data.cached) {
    try {
      const fetched = await fetchScreenerCompany(data.symbol);
      saveRuntimeScreenerCompany(data.symbol, fetched);
      return res.json(formatCompanyResearch(fetched));
    } catch {
      const live = await researchUncachedEquityWithGemini({ symbol: data.symbol, name: data.name });
      return res.json(live);
    }
  }
  res.json(data);
});

app.post("/api/equities/memo", async (req, res) => {
  const { symbol, question } = req.body || {};
  if (!symbol) return res.status(400).json({ error: "symbol is required" });
  const data = getCachedCompanyResearch(symbol);
  if (data.error === "UNKNOWN_SYMBOL" || !data.cached) {
    return res.status(404).json({ error: `No cached financial tables for ${symbol}` });
  }
  const filings = loadAnnouncements().filter((a) => a.symbol === data.symbol);
  const result = await generateEquityMemoWithGemini({ research: data, filings, question });
  res.json({ symbol: data.symbol, ...result });
});

// SPA fallback in production
if (process.env.NODE_ENV === "production") {
  app.get("*", (req, res) => {
    res.sendFile(path.join(__dirname, "../frontend/dist/index.html"));
  });
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  const ai = getAiStatus();
  console.log(
    `Bips backend listening on http://localhost:${PORT} [${process.env.NODE_ENV || "development"}] · AI: ${ai.mode} (${ai.model})`
  );

  if (process.env.BIPS_DISABLE_AUTO_REFRESH !== "1") {
    const runBgRefresh = () => {
      refreshAllEquities({ daysBack: 10, onComplete: invalidateEquitiesCache })
        .then((s) =>
          console.log(
            `[equities] Live refresh ok · session=${s.prices.latestSession} (+${s.prices.newSessions}), newFilings=${s.filings.newFilings}`
          )
        )
        .catch((err) => console.warn("[equities] Background refresh skipped:", err.message));
    };
    setTimeout(runBgRefresh, 4000).unref();
    setInterval(runBgRefresh, 3 * 3600_000).unref();
  }
});
