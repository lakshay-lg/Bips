import ExcelJS from "exceljs";
import { inferCategoryLocal, VALID_CATEGORIES } from "./categories.js";
import { flagDuplicates } from "./csvParser.js";
import { round2 } from "./rulesEngine.js";

function unwrapCellValue(val) {
  if (val == null) return "";
  if (val instanceof Date) return val;
  if (typeof val === "object") {
    if ("result" in val && val.result != null) return unwrapCellValue(val.result);
    if (Array.isArray(val.richText)) return val.richText.map((r) => r.text || "").join("");
    if ("text" in val && val.text != null) return String(val.text);
  }
  return val;
}

function normalizeExcelDate(val) {
  const raw = unwrapCellValue(val);
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  const s = String(raw || "").trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = m[3];
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    return `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function parseExcelAmount(val) {
  const raw = unwrapCellValue(val);
  if (typeof raw === "number") {
    return { value: round2(Math.abs(raw)), isNegative: raw < 0, isCreditText: false };
  }
  const s = String(raw || "").trim();
  const isCreditText = /\bCR\b/i.test(s) || s.startsWith("-") || s.startsWith("(");
  const cleaned = s
    .replace(/[$₹,()]/g, "")
    .replace(/\b(INR|USD|DR|CR)\b/gi, "")
    .trim();
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num)) {
    return { value: 0, isNegative: false, isCreditText };
  }
  return {
    value: round2(Math.abs(num)),
    isNegative: num < 0 || s.startsWith("-"),
    isCreditText,
  };
}

function findColumnIndex(headers, candidates) {
  return headers.findIndex((h) => candidates.some((c) => h.includes(c)));
}

/**
 * Deterministically parse an Excel (.xlsx) bank/credit-card statement workbook.
 * Skips top bank banner/summary rows, filters out CR payment rows, and flags ledger duplicates.
 */
export async function parseExcelTransactions(buffer, existingTransactions = [], defaultCard = "") {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const sheet = workbook.worksheets.find((ws) => ws.rowCount > 0);
  if (!sheet) return [];

  let headerRowIdx = -1;
  let colMap = null;

  for (let r = 1; r <= Math.min(sheet.rowCount, 25); r++) {
    const row = sheet.getRow(r);
    const cells = [];
    for (let c = 1; c <= row.cellCount; c++) {
      cells.push(String(unwrapCellValue(row.getCell(c).value) || "").toLowerCase().trim());
    }
    const dateIdx = findColumnIndex(cells, ["date", "posted", "txn"]);
    const merchantIdx = findColumnIndex(cells, ["merchant", "narration", "description", "payee", "details"]);
    const amountIdx = findColumnIndex(cells, ["amount", "debit", "spend", "value"]);

    if (dateIdx >= 0 && merchantIdx >= 0 && amountIdx >= 0) {
      headerRowIdx = r;
      colMap = {
        dateIdx: dateIdx + 1,
        merchantIdx: merchantIdx + 1,
        amountIdx: amountIdx + 1,
        cardIdx: (() => {
          const i = findColumnIndex(cells, ["card", "account"]);
          return i >= 0 ? i + 1 : -1;
        })(),
        categoryIdx: (() => {
          const i = findColumnIndex(cells, ["category"]);
          return i >= 0 ? i + 1 : -1;
        })(),
        typeIdx: (() => {
          const i = findColumnIndex(cells, ["type", "dr/cr", "cr/dr"]);
          return i >= 0 ? i + 1 : -1;
        })(),
      };
      break;
    }
  }

  if (headerRowIdx < 0 || !colMap) {
    return [];
  }

  const parsed = [];
  for (let r = headerRowIdx + 1; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const date = normalizeExcelDate(row.getCell(colMap.dateIdx).value);
    const merchant = String(unwrapCellValue(row.getCell(colMap.merchantIdx).value) || "").trim();
    if (!date || !merchant) continue;

    const merchantUpper = merchant.toUpperCase();
    if (
      merchantUpper.includes("PAYMENT THANK YOU") ||
      merchantUpper.includes("NEFT PAYMENT RECEIVED") ||
      merchantUpper.includes("AUTOPAY") ||
      merchantUpper.startsWith("TOTAL ")
    ) {
      continue;
    }

    const typeStr =
      colMap.typeIdx > 0
        ? String(unwrapCellValue(row.getCell(colMap.typeIdx).value) || "").trim().toUpperCase()
        : "";
    if (typeStr === "CR" || typeStr === "CREDIT") continue;

    const amt = parseExcelAmount(row.getCell(colMap.amountIdx).value);
    if (amt.value <= 0 || amt.isNegative || amt.isCreditText) continue;

    const rawCat =
      colMap.categoryIdx > 0
        ? String(unwrapCellValue(row.getCell(colMap.categoryIdx).value) || "")
            .toLowerCase()
            .replace(/\s+/g, "_")
        : "";
    const category = VALID_CATEGORIES.has(rawCat) ? rawCat : inferCategoryLocal(merchant);

    const cardCell =
      colMap.cardIdx > 0
        ? String(unwrapCellValue(row.getCell(colMap.cardIdx).value) || "").trim()
        : "";
    const cardUsed = cardCell || defaultCard;

    parsed.push({
      date,
      merchant,
      category,
      amount: amt.value,
      cardUsed,
      confidence: 1,
      rawNote: `Parsed from Excel (${sheet.name})`,
    });
  }

  return flagDuplicates(parsed, existingTransactions);
}
