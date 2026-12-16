import { GoogleGenAI, Type } from "@google/genai";
import { CATEGORIES, formatMoney, inferCategoryLocal, VALID_CATEGORIES } from "../engine/categories.js";
import { flagDuplicates } from "../engine/csvParser.js";
import { round2 } from "../engine/rulesEngine.js";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-4-hydrogen";

export function getModelName() {
  return process.env.GEMINI_MODEL || DEFAULT_MODEL;
}

export function formatModelDisplayName(modelId = getModelName()) {
  const clean = String(modelId || "").replace(/^models\//, "");
  return clean
    .split("-")
    .map((part) => (/^\d/.test(part) ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(" ");
}

export function isGeminiConfigured() {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && !key.startsWith("AIza..."));
}

export function getClient() {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });
}

export function getAiStatus() {
  const configured = isGeminiConfigured();
  const model = getModelName();
  return {
    configured,
    provider: "google-gemini",
    model,
    displayName: formatModelDisplayName(model),
    mode: configured ? "gemini-live" : "deterministic-fallback",
    features: {
      multimodalIngest: configured,
      functionCalling: true,
      searchGrounding: configured,
    },
  };
}

export async function withTimeout(promise, ms = 30000) {
  const timeout = new Promise((_, reject) =>
    setTimeout(() => reject(new Error("Gemini API timeout")), ms)
  );
  return Promise.race([promise, timeout]);
}

function safeParseJson(text) {
  const cleaned = String(text || "").replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned);
}

/**
 * Classify an unknown merchant into one of our canonical categories using Gemini structured JSON.
 * Falls back cleanly to local keyword classification.
 */
export async function classifyMerchantWithGemini(merchant, market = "US") {
  const local = inferCategoryLocal(merchant);
  if (local !== "others") {
    return { category: local, normalizedMerchant: merchant, confidence: 1, source: "local-rules" };
  }

  const ai = getClient();
  if (!ai) {
    return { category: "others", normalizedMerchant: merchant, confidence: 0.5, source: "local-fallback" };
  }

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: getModelName(),
        contents: `Classify the ${market === "IN" ? "Indian" : "US"} credit card merchant "${merchant}" into one canonical spending category.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING, enum: CATEGORIES },
              normalizedMerchant: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
            },
            required: ["category", "normalizedMerchant", "confidence"],
          },
        },
      }),
      8000
    );
    const parsed = safeParseJson(response.text);
    const cat = VALID_CATEGORIES.has(parsed.category) ? parsed.category : "others";
    return {
      category: cat,
      normalizedMerchant: parsed.normalizedMerchant || merchant,
      confidence: Number(parsed.confidence ?? 0.85),
      source: "gemini",
    };
  } catch {
    return { category: "others", normalizedMerchant: merchant, confidence: 0.5, source: "local-fallback" };
  }
}

/**
 * Generate a crisp 1-2 sentence explanation for an already-computed deterministic recommendation.
 * Gemini never touches or alters the numbers.
 */
export async function explainRecommendationWithGemini({ merchant, amount, market, recommendation }) {
  const best = recommendation.best;
  const runnerUp = recommendation.rankedOwned?.[1];
  if (!best) return "No owned cards available to route this purchase.";

  const fallbackText = () => {
    const delta = runnerUp ? round2(best.rewardAmount - runnerUp.rewardAmount) : 0;
    const capNote =
      best.capApplied?.status === "PARTIAL_CAP"
        ? ` Note: this splits across your remaining ${best.capApplied.label} headroom before dropping to ${best.capApplied.fallbackRate}%.`
        : best.capApplied?.status === "CAP_EXHAUSTED"
        ? ` Your monthly bonus cap is exhausted, so this earns the ${best.capApplied.fallbackRate}% fallback rate.`
        : "";
    const runnerNote = runnerUp
      ? ` Beats ${runnerUp.cardName} by ${formatMoney(delta, market)} (+${best.effectiveBps - runnerUp.effectiveBps} bps).`
      : "";
    return `${best.cardName} wins via ${best.matchedRule}, earning ${formatMoney(best.rewardAmount, market)} (${best.effectiveBps} bps).${runnerNote}${capNote}`;
  };

  const ai = getClient();
  if (!ai) return fallbackText();

  try {
    const prompt = `Market: ${market}. Purchase: ${formatMoney(amount, market)} at ${merchant} (category: ${recommendation.resolvedCategory}).
Deterministic winner: ${best.cardName}, reward ${formatMoney(best.rewardAmount, market)}, effective rate ${best.effectiveRatePct}% (${best.effectiveBps} bps), rule: "${best.matchedRule}", formula: "${best.formula}".
${runnerUp ? `Runner-up: ${runnerUp.cardName} earning ${formatMoney(runnerUp.rewardAmount, market)} (${runnerUp.effectiveBps} bps).` : ""}
Write 1-2 sharp sentences explaining why ${best.cardName} is optimal, citing the exact reward amount, basis points, and any cap impact. Do not invent numbers.`;

    const response = await withTimeout(
      ai.models.generateContent({
        model: getModelName(),
        contents: prompt,
        config: {
          systemInstruction:
            "You are Bips, a precise institutional credit analyst. Return plain prose only (1-2 sentences, no markdown fences).",
        },
      }),
      12000
    );
    return response.text?.trim() || fallbackText();
  } catch {
    return fallbackText();
  }
}

/**
 * Extract structured transactions from an uploaded PDF statement or receipt image using Gemini 4 Hydrogen multimodal.
 */
export async function ingestDocumentWithGemini({
  buffer,
  mimeType,
  filename,
  market = "US",
  ownedCards = [],
  existingTransactions = [],
}) {
  const ai = getClient();
  if (!ai) {
    const err = new Error(
      "GEMINI_API_KEY is not configured. Add your Google AI Studio key in backend/.env to parse PDFs & receipt images, or upload a CSV / load the sample statement."
    );
    err.code = "GEMINI_KEY_REQUIRED";
    err.status = 400;
    throw err;
  }

  const cardNames = ownedCards.map((c) => c.name).join(", ");
  const prompt = `Extract all purchase transactions from this ${market === "IN" ? "Indian (INR ₹)" : "US (USD $)"} credit card statement or receipt (${filename}).
Ignore payment credits, interest reversals, or statement balance totals—extract only spend debits.
Match cardUsed to one of the user's owned cards if recognizable (${cardNames}), otherwise use the card name shown on the document.
Map each merchant to one canonical category: ${CATEGORIES.join(", ")}.
Normalize dates to YYYY-MM-DD and amounts as positive numbers.`;

  const response = await withTimeout(
    ai.models.generateContent({
      model: getModelName(),
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType,
                data: buffer.toString("base64"),
              },
            },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            statementCardHint: { type: Type.STRING },
            transactions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  date: { type: Type.STRING },
                  merchant: { type: Type.STRING },
                  category: { type: Type.STRING, enum: CATEGORIES },
                  amount: { type: Type.NUMBER },
                  cardUsed: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                  rawNote: { type: Type.STRING },
                },
                required: ["date", "merchant", "category", "amount", "confidence"],
              },
            },
          },
          required: ["transactions"],
        },
      },
    }),
    45000
  );

  const parsed = safeParseJson(response.text);
  const defaultCard = parsed.statementCardHint || ownedCards[0]?.name || "";
  const normalized = (parsed.transactions || [])
    .filter((t) => t.merchant && Number(t.amount) > 0)
    .map((t) => ({
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(t.date || ""))
        ? t.date
        : new Date().toISOString().slice(0, 10),
      merchant: String(t.merchant).trim(),
      category: VALID_CATEGORIES.has(t.category) ? t.category : inferCategoryLocal(t.merchant),
      amount: round2(Math.abs(Number(t.amount))),
      cardUsed: t.cardUsed || defaultCard,
      confidence: Number(t.confidence ?? 0.9),
      rawNote: t.rawNote || `Extracted from ${filename}`,
    }));

  const staged = flagDuplicates(normalized, existingTransactions);
  return {
    statementCardHint: parsed.statementCardHint || defaultCard,
    transactions: staged,
    duplicateCount: staged.filter((t) => t.isDuplicate).length,
    source: "gemini-multimodal",
    model: getModelName(),
  };
}

/**
 * Grounded live lookup of credit card terms using Gemini + Google Search tool.
 * Kept isolated from custom functionDeclarations so tools never conflict.
 */
export async function lookupLiveCardTermsWithSearch({ query, market = "US" }) {
  const ai = getClient();
  if (!ai) {
    return {
      summary:
        "Live Google Search grounding requires GEMINI_API_KEY in backend/.env. Using local portfolio rules only.",
      sources: [],
      grounded: false,
    };
  }

  const response = await withTimeout(
    ai.models.generateContent({
      model: getModelName(),
      contents: `Find the current official reward rates, merchant partner accelerators, monthly/quarterly cashback caps, annual fee (in ${market === "IN" ? "INR" : "USD"}), fee waiver milestones, and reward exclusions (like rent, fuel, utilities, wallet loads) for the ${market === "IN" ? "Indian" : "US"} credit card: "${query}". Provide concise factual bullets.`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    }),
    30000
  );

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const sources = chunks
    .filter((c) => c.web?.uri)
    .map((c) => ({
      title: c.web.title || c.web.uri,
      uri: c.web.uri,
    }))
    .filter((s, idx, arr) => arr.findIndex((x) => x.uri === s.uri) === idx)
    .slice(0, 5);

  return {
    summary: response.text?.trim() || "No grounded summary returned.",
    sources,
    grounded: true,
  };
}

/**
 * Two-stage card discovery:
 * 1) Search Google for live card terms & official sources
 * 2) Structure grounded facts into a strict CardRule schema ready for Wallet import
 */
export async function discoverCardRuleWithGemini({ query, market = "US" }) {
  const ai = getClient();
  if (!ai) {
    const err = new Error(
      "GEMINI_API_KEY is required for live Google Search card discovery. You can still simulate or add cards from the built-in catalog."
    );
    err.code = "GEMINI_KEY_REQUIRED";
    err.status = 400;
    throw err;
  }

  const searchResult = await lookupLiveCardTermsWithSearch({ query, market });

  const structurePrompt = `Convert these live grounded credit card terms into a structured JSON rule object for Bips (${market} market, currency ${market === "IN" ? "INR" : "USD"}).
Card query: "${query}"
Grounded notes:
${searchResult.summary}

Rules:
- Convert point multipliers cleanly into approximate % cashback value (e.g., 1% = 1, 5% = 5).
- Category keys must be from: ${CATEGORIES.join(", ")}.
- If there is a monthly spend cap on a bonus rate, include an entry in caps with maxSpend as monthly spend limit in ${market === "IN" ? "INR" : "USD"} and fallbackRate (usually 1).
- Set owned to true if user wants to add it, or leave boolean.`;

  const structured = await withTimeout(
    ai.models.generateContent({
      model: getModelName(),
      contents: structurePrompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            issuer: { type: Type.STRING },
            network: { type: Type.STRING },
            annualFee: { type: Type.NUMBER },
            baseRate: { type: Type.NUMBER },
            categoryRates: {
              type: Type.OBJECT,
              properties: {
                dining: { type: Type.NUMBER },
                groceries: { type: Type.NUMBER },
                travel: { type: Type.NUMBER },
                online_shopping: { type: Type.NUMBER },
                transit: { type: Type.NUMBER },
                fuel: { type: Type.NUMBER },
                entertainment: { type: Type.NUMBER },
                utilities: { type: Type.NUMBER },
                rent: { type: Type.NUMBER },
              },
            },
            merchantOverrides: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  merchants: { type: Type.ARRAY, items: { type: Type.STRING } },
                  rate: { type: Type.NUMBER },
                  label: { type: Type.STRING },
                },
                required: ["merchants", "rate", "label"],
              },
            },
            caps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  label: { type: Type.STRING },
                  categories: { type: Type.ARRAY, items: { type: Type.STRING } },
                  maxSpend: { type: Type.NUMBER },
                  fallbackRate: { type: Type.NUMBER },
                },
                required: ["id", "label", "maxSpend", "fallbackRate"],
              },
            },
            exclusions: { type: Type.ARRAY, items: { type: Type.STRING } },
            notes: { type: Type.STRING },
          },
          required: ["name", "issuer", "network", "annualFee", "baseRate", "notes"],
        },
      },
    }),
    30000
  );

  const card = safeParseJson(structured.text);
  card.id = String(card.name || query)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  card.owned = true;
  card.sourceUrl = searchResult.sources[0]?.uri || null;

  return {
    card,
    sources: searchResult.sources,
    groundedSummary: searchResult.summary,
    model: getModelName(),
  };
}
