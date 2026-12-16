import { inferCategoryLocal, VALID_CATEGORIES } from "./categories.js";
import { round2 } from "./rulesEngine.js";

function splitCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeDate(raw) {
  const s = String(raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // DD/MM/YYYY or MM/DD/YYYY or DD-MM-YYYY
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = m[3];
    // If first part > 12, it's definitely DD/MM/YYYY
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function parseAmount(raw) {
  if (typeof raw === "number") return Math.abs(raw);
  const cleaned = String(raw || "")
    .replace(/[$₹,]/g, "")
    .replace(/\b(INR|USD|DR|CR)\b/gi, "")
    .trim();
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? round2(Math.abs(num)) : 0;
}

export function flagDuplicates(candidates, existingTransactions = []) {
  return candidates.map((txn, idx) => {
    const mLower = String(txn.merchant || "").toLowerCase().trim();
    const isDuplicate = existingTransactions.some((ex) => {
      if (ex.date !== txn.date) return false;
      if (Math.abs(Number(ex.amount) - Number(txn.amount)) > 0.05) return false;
      const exLower = String(ex.merchant || "").toLowerCase().trim();
      return exLower === mLower || exLower.includes(mLower) || mLower.includes(exLower);
    });
    return {
      ...txn,
      tempId: txn.tempId || `stage_${Date.now()}_${idx}`,
      isDuplicate,
      selected: !isDuplicate,
    };
  });
}

export function parseCsvTransactions(csvText, existingTransactions = [], defaultCard = "") {
  const lines = String(csvText || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return [];
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (candidates) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const dateIdx = findCol(["date", "posted", "txn"]);
  const merchantIdx = findCol(["merchant", "description", "narration", "payee", "details"]);
  const amountIdx = findCol(["amount", "debit", "value", "spend"]);
  const cardIdx = findCol(["card", "account"]);
  const categoryIdx = findCol(["category", "type"]);

  const parsed = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 2) continue;

    const rawMerchant = merchantIdx >= 0 ? cols[merchantIdx] : cols[1] || "Unknown Merchant";
    const rawAmount = amountIdx >= 0 ? cols[amountIdx] : cols[cols.length - 1];
    const amount = parseAmount(rawAmount);
    if (!rawMerchant || amount <= 0) continue;

    const rawCat = categoryIdx >= 0 ? String(cols[categoryIdx] || "").toLowerCase().replace(/\s+/g, "_") : "";
    const category = VALID_CATEGORIES.has(rawCat) ? rawCat : inferCategoryLocal(rawMerchant);
    const cardUsed = (cardIdx >= 0 && cols[cardIdx]) ? cols[cardIdx] : defaultCard;

    parsed.push({
      date: normalizeDate(dateIdx >= 0 ? cols[dateIdx] : cols[0]),
      merchant: rawMerchant,
      category,
      amount,
      cardUsed,
      confidence: 1,
      rawNote: "Parsed via CSV",
    });
  }

  return flagDuplicates(parsed, existingTransactions);
}
