import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { normalizeMarket } from "../engine/categories.js";
import { evaluateCardForTransaction } from "../engine/rulesEngine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SEEDS_DIR = path.join(__dirname, "..", "data", "seeds");
const STATE_DIR = path.join(__dirname, "..", "data", "state");

function defaultSettings(market) {
  return {
    monthlyGoal: market === "IN" ? 2500 : 120,
    showAnnualFees: true,
    compactView: false,
  };
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function loadSeed(market) {
  const m = normalizeMarket(market).toLowerCase();
  const cards = readJson(path.join(SEEDS_DIR, `cards_${m}.json`));
  const transactions = readJson(path.join(SEEDS_DIR, `transactions_${m}.json`));
  return {
    cards,
    transactions,
    settings: defaultSettings(normalizeMarket(market)),
  };
}

function stateFilePath(market) {
  return path.join(STATE_DIR, `${normalizeMarket(market).toLowerCase()}.json`);
}

export function getState(market = "US") {
  const m = normalizeMarket(market);
  const filePath = stateFilePath(m);
  if (!fs.existsSync(filePath)) {
    const seed = loadSeed(m);
    saveState(m, seed);
    return seed;
  }
  return readJson(filePath);
}

export function saveState(market, state) {
  const m = normalizeMarket(market);
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(stateFilePath(m), JSON.stringify(state, null, 2), "utf8");
  return state;
}

export function resetMarket(market = "US") {
  const m = normalizeMarket(market);
  const seed = loadSeed(m);
  return saveState(m, seed);
}

export function addTransaction(market, txn) {
  const m = normalizeMarket(market);
  const state = getState(m);
  const id = txn.id || `txn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const card = state.cards.find(
    (c) => c.name.toLowerCase() === String(txn.cardUsed || "").toLowerCase() || c.id === txn.cardUsed
  );

  let cashbackEarned = txn.cashbackEarned;
  if (typeof cashbackEarned !== "number" || Number.isNaN(cashbackEarned)) {
    if (card) {
      const trace = evaluateCardForTransaction(card, txn, {}, m);
      cashbackEarned = trace.rewardAmount;
    } else {
      cashbackEarned = Number(((Number(txn.amount || 0) * 1) / 100).toFixed(2));
    }
  }

  const newTxn = {
    id,
    date: txn.date || new Date().toISOString().slice(0, 10),
    merchant: String(txn.merchant || "Unknown").trim(),
    category: txn.category || "others",
    amount: Number(txn.amount || 0),
    cardUsed: card ? card.name : (txn.cardUsed || state.cards.find((c) => c.owned !== false)?.name || "Unknown"),
    cashbackEarned: Number(cashbackEarned),
  };

  state.transactions.push(newTxn);
  saveState(m, state);
  return newTxn;
}

export function addTransactionsBatch(market, txns = []) {
  const m = normalizeMarket(market);
  const added = [];
  for (const txn of txns) {
    added.push(addTransaction(m, txn));
  }
  return added;
}

export function deleteTransaction(market, id) {
  const m = normalizeMarket(market);
  const state = getState(m);
  const before = state.transactions.length;
  state.transactions = state.transactions.filter((t) => t.id !== id);
  saveState(m, state);
  return state.transactions.length < before;
}

export function upsertCard(market, cardInput) {
  const m = normalizeMarket(market);
  const state = getState(m);
  const id =
    cardInput.id ||
    String(cardInput.name || "custom-card")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  const existingIdx = state.cards.findIndex((c) => c.id === id);
  const normalizedCard = {
    id,
    name: cardInput.name,
    issuer: cardInput.issuer || "Custom",
    network: cardInput.network || "Visa",
    owned: cardInput.owned !== undefined ? Boolean(cardInput.owned) : true,
    annualFee: Number(cardInput.annualFee || 0),
    baseRate: Number(cardInput.baseRate ?? 1),
    categoryRates: cardInput.categoryRates || {},
    merchantOverrides: cardInput.merchantOverrides || [],
    caps: cardInput.caps || [],
    exclusions: cardInput.exclusions || [],
    milestone: cardInput.milestone || null,
    notes: cardInput.notes || "",
    sourceUrl: cardInput.sourceUrl || null,
  };

  if (existingIdx >= 0) {
    state.cards[existingIdx] = { ...state.cards[existingIdx], ...normalizedCard };
  } else {
    state.cards.push(normalizedCard);
  }
  saveState(m, state);
  return normalizedCard;
}

export function updateCard(market, cardId, patch) {
  const m = normalizeMarket(market);
  const state = getState(m);
  const idx = state.cards.findIndex((c) => c.id === cardId);
  if (idx < 0) return null;
  state.cards[idx] = { ...state.cards[idx], ...patch };
  saveState(m, state);
  return state.cards[idx];
}

export function deleteCard(market, cardId) {
  const m = normalizeMarket(market);
  const state = getState(m);
  const before = state.cards.length;
  state.cards = state.cards.filter((c) => c.id !== cardId);
  saveState(m, state);
  return state.cards.length < before;
}

export function updateSettings(market, patch) {
  const m = normalizeMarket(market);
  const state = getState(m);
  state.settings = { ...defaultSettings(m), ...(state.settings || {}), ...patch };
  saveState(m, state);
  return state.settings;
}
