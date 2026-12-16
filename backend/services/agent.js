import { Type } from "@google/genai";
import { CATEGORIES, formatMoney, normalizeMarket } from "../engine/categories.js";
import {
  analyzePortfolio,
  optimizeWallet,
  recommendPurchase,
} from "../engine/rulesEngine.js";
import {
  formatModelDisplayName,
  getClient,
  getModelName,
  lookupLiveCardTermsWithSearch,
  withTimeout,
} from "./gemini.js";

const FUNCTION_DECLARATIONS = [
  {
    name: "get_portfolio_summary",
    description:
      "Get deterministic portfolio-level spend, rewards earned, optimal rewards, missed leakage, yield in basis points (bps), monthly trends, and category leakage breakdown.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        month: {
          type: Type.STRING,
          description: "Optional YYYY-MM filter (e.g. 2026-12). Omit for full period.",
        },
      },
    },
  },
  {
    name: "query_transactions",
    description:
      "Query audited transactions with filters and return exact amounts, rewards earned, optimal card, missed savings, and formula traces.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        merchant: { type: Type.STRING, description: "Substring match on merchant name." },
        category: { type: Type.STRING, enum: CATEGORIES },
        cardUsed: { type: Type.STRING, description: "Substring match on card used." },
        month: { type: Type.STRING, description: "YYYY-MM month filter." },
        onlyMissed: { type: Type.BOOLEAN, description: "If true, return only suboptimal transactions." },
        limit: { type: Type.NUMBER, description: "Max rows to return (default 10)." },
      },
    },
  },
  {
    name: "simulate_purchase",
    description:
      "Deterministically rank all owned cards for a prospective purchase, accounting for merchant overrides, exclusions, and live monthly cap headroom.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        merchant: { type: Type.STRING },
        amount: { type: Type.NUMBER },
        category: { type: Type.STRING, enum: CATEGORIES },
        month: { type: Type.STRING, description: "Optional YYYY-MM billing month." },
      },
      required: ["merchant", "amount"],
    },
  },
  {
    name: "inspect_card_rules_and_caps",
    description:
      "Inspect reward rules, exclusions, current-month cap utilization, and milestone/fee-waiver progress for owned and catalog cards.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        cardName: { type: Type.STRING, description: "Optional card name filter." },
      },
    },
  },
  {
    name: "optimize_wallet_what_if",
    description:
      "Run a full deterministic What-If simulation across historical spend to rank candidate new cards by net annual gain (after annual fees) and flag underperforming fee cards.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "lookup_live_card_terms",
    description:
      "Search the live web via Google Search grounding for current real-world card terms, reward caps, exclusions, or recent policy changes.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        cardName: { type: Type.STRING },
        question: { type: Type.STRING },
      },
      required: ["cardName"],
    },
  },
];

async function executeTool(name, args = {}, { transactions, cards, market }) {
  const started = Date.now();
  let result;
  let sources = [];
  let summary = "";

  if (name === "get_portfolio_summary") {
    const filteredTxns = args.month
      ? transactions.filter((t) => String(t.date || "").startsWith(args.month))
      : transactions;
    const audit = analyzePortfolio({ transactions: filteredTxns, cards, market });
    result = {
      scope: args.month || "all_months",
      summary: audit.summary,
      monthlyTrend: audit.monthlyTrend,
      topCategoriesByLeakage: audit.byCategory.slice(0, 5),
      alerts: audit.alerts,
    };
    summary = `Audited ${audit.summary.transactionCount} txns: ${formatMoney(audit.summary.missedSavings, market)} leakage (${audit.summary.leakageBps} bps)`;
  } else if (name === "query_transactions") {
    const audit = analyzePortfolio({ transactions, cards, market });
    let rows = audit.enrichedTransactions;
    if (args.merchant) {
      const m = args.merchant.toLowerCase();
      rows = rows.filter((t) => t.merchant.toLowerCase().includes(m));
    }
    if (args.category) {
      rows = rows.filter((t) => t.category === args.category);
    }
    if (args.cardUsed) {
      const c = args.cardUsed.toLowerCase();
      rows = rows.filter((t) => t.cardUsed.toLowerCase().includes(c));
    }
    if (args.month) {
      rows = rows.filter((t) => t.month === args.month);
    }
    if (args.onlyMissed) {
      rows = rows.filter((t) => !t.isOptimal);
    }
    const limit = Math.min(20, Math.max(1, Number(args.limit || 10)));
    const slice = rows.slice(0, limit).map((t) => ({
      id: t.id,
      date: t.date,
      merchant: t.merchant,
      category: t.category,
      amount: t.amount,
      cardUsed: t.cardUsed,
      actualReward: t.actualReward,
      optimalCard: t.optimalCard,
      optimalReward: t.optimalReward,
      missed: t.missed,
      leakageBps: t.leakageBps,
      optimalFormula: t.optimalTrace.formula,
    }));
    result = { totalMatched: rows.length, rows: slice };
    summary = `Matched ${rows.length} transactions (returned ${slice.length})`;
  } else if (name === "simulate_purchase") {
    const sim = recommendPurchase({
      merchant: args.merchant,
      amount: Number(args.amount || 0),
      category: args.category,
      month: args.month,
      cards,
      transactions,
      market,
    });
    result = sim;
    summary = sim.best
      ? `Best for ${args.merchant}: ${sim.best.cardName} (${formatMoney(sim.best.rewardAmount, market)}, ${sim.best.effectiveBps} bps)`
      : "No cards available";
  } else if (name === "inspect_card_rules_and_caps") {
    const audit = analyzePortfolio({ transactions, cards, market });
    const needle = args.cardName?.toLowerCase();
    const matchedCards = cards.filter((c) => !needle || c.name.toLowerCase().includes(needle));
    const utilization = audit.cardUtilization.filter(
      (u) => !needle || u.name.toLowerCase().includes(needle)
    );
    result = { cards: matchedCards, utilization };
    summary = `Inspected ${matchedCards.length} card rulebooks & live cap gauges`;
  } else if (name === "optimize_wallet_what_if") {
    const opt = optimizeWallet({ transactions, cards, market });
    result = opt;
    const top = opt.recommendations[0];
    summary = top
      ? `Top upgrade: ${top.name} (+${formatMoney(top.netAnnualGain, market)}/yr net, +${top.bpsLift} bps)`
      : "Analyzed wallet net yield";
  } else if (name === "lookup_live_card_terms") {
    const queryText = args.question
      ? `${args.cardName} ${args.question}`
      : args.cardName;
    const live = await lookupLiveCardTermsWithSearch({ query: queryText, market });
    result = live;
    sources = live.sources || [];
    summary = live.grounded
      ? `Grounded web search (${sources.length} sources)`
      : "Web search unavailable without GEMINI_API_KEY";
  } else {
    result = { error: `Unknown tool ${name}` };
    summary = `Unknown tool ${name}`;
  }

  return {
    result,
    traceEntry: {
      name,
      args,
      durationMs: Date.now() - started,
      summary,
      sources,
    },
  };
}

/**
 * Deterministic fallback agent when GEMINI_API_KEY is not configured or an API error occurs.
 * Still executes real deterministic tools and emits an honest toolTrace.
 */
async function runFallbackAgent({ userMessage, transactions, cards, market }) {
  const lower = userMessage.toLowerCase();
  const toolTrace = [];

  // 1. Check if user is simulating a purchase (e.g. "spend 500 on Amazon" / "which card for Zomato ₹850")
  const amountMatch = userMessage.match(/(?:₹|\$|rs\.?|inr|usd)?\s*(\d[\d,]*(?:\.\d+)?)/i);
  const hasSimKeyword = /(which card|best card|about to spend|buy|spend|pay at|use for)/i.test(lower);
  if (hasSimKeyword && amountMatch) {
    const amount = Number(amountMatch[1].replace(/,/g, ""));
    const merchantGuess =
      userMessage
        .replace(/.*?\b(?:at|on|for)\s+/i, "")
        .replace(/(?:₹|\$|rs\.?|inr|usd)?\s*\d[\d,]*(?:\.\d+)?/gi, "")
        .replace(/[?!.]+$/g, "")
        .trim() || "Merchant";
    const { result, traceEntry } = await executeTool(
      "simulate_purchase",
      { merchant: merchantGuess, amount },
      { transactions, cards, market }
    );
    toolTrace.push(traceEntry);
    const best = result.best;
    const runner = result.rankedOwned?.[1];
    const reply = best
      ? `For **${formatMoney(amount, market)}** at **${merchantGuess}** (${result.resolvedCategory.replace(/_/g, " ")}), use **${best.cardName}** — it earns **${formatMoney(best.rewardAmount, market)}** (${best.effectiveBps} bps via *${best.matchedRule}*).${runner ? `\n\n- Runner-up: **${runner.cardName}** at **${formatMoney(runner.rewardAmount, market)}** (${runner.effectiveBps} bps)` : ""}${result.catalogUpgradeHint ? `\n- Catalog upgrade note: **${result.catalogUpgradeHint.cardName}** would earn **${formatMoney(result.catalogUpgradeHint.rewardAmount, market)}** (+${result.catalogUpgradeHint.bpsLift} bps).` : ""}`
      : "No cards found in your active wallet.";
    return { reply, toolTrace, mode: "deterministic-fallback", model: "local-rules-engine" };
  }

  // 2. Wallet upgrade / What-If
  if (/(add|upgrade|new card|what-if|what if|missing card|bilt|sbi cashback|annual fee|optimize wallet)/i.test(lower)) {
    const { result, traceEntry } = await executeTool("optimize_wallet_what_if", {}, { transactions, cards, market });
    toolTrace.push(traceEntry);
    const top = result.recommendations?.[0];
    const lines = [
      `Your current wallet yields **${result.baseline.optimalYieldBps} bps** optimal (**${formatMoney(result.baseline.netAnnualValue, market)}/yr** net after **${formatMoney(result.baseline.totalAnnualFees, market)}** in annual fees).`,
    ];
    if (top) {
      lines.push(
        `\n- **Top What-If Addition:** **${top.name}** adds **+${formatMoney(top.netAnnualGain, market)}/yr net** (+${top.bpsLift} bps, annual fee ${formatMoney(top.annualFee, market)}).`
      );
    }
    if (result.downgradeCandidates?.length) {
      const dg = result.downgradeCandidates[0];
      lines.push(
        `- **Fee Drag Alert:** **${dg.name}** costs ${formatMoney(dg.annualFee, market)}/yr but only contributes ${formatMoney(dg.marginalGrossContribution, market)}/yr in marginal rewards.`
      );
    }
    return { reply: lines.join("\n"), toolTrace, mode: "deterministic-fallback", model: "local-rules-engine" };
  }

  // 3. Caps & rules inspection
  if (/(cap|limit|milestone|waiver|rule|headroom)/i.test(lower)) {
    const { result, traceEntry } = await executeTool("inspect_card_rules_and_caps", {}, { transactions, cards, market });
    toolTrace.push(traceEntry);
    const capLines = result.utilization
      .flatMap((u) =>
        u.caps.map(
          (c) => `- **${u.name}** — ${c.label}: **${formatMoney(c.used, market)} / ${formatMoney(c.limit, market)}** (${c.utilizationPct}%, status: ${c.status})`
        )
      );
    const reply = capLines.length
      ? `Current billing-cycle cap utilization:\n\n${capLines.join("\n")}`
      : "None of your currently owned cards have active monthly cap warnings.";
    return { reply, toolTrace, mode: "deterministic-fallback", model: "local-rules-engine" };
  }

  // 4. Default: Portfolio summary + top missed transactions
  const sumExec = await executeTool("get_portfolio_summary", {}, { transactions, cards, market });
  const txnExec = await executeTool("query_transactions", { onlyMissed: true, limit: 3 }, { transactions, cards, market });
  toolTrace.push(sumExec.traceEntry, txnExec.traceEntry);

  const s = sumExec.result.summary;
  const topTxns = txnExec.result.rows
    .map((t) => `- **${t.merchant}** (${t.date}, ${formatMoney(t.amount, market)}): used **${t.cardUsed}**, optimal was **${t.optimalCard}** (**+${formatMoney(t.missed, market)}** missed)`)
    .join("\n");

  const reply = `Across **${s.transactionCount} transactions** totaling **${formatMoney(s.totalSpend, market)}**, you earned **${formatMoney(s.totalActualReward, market)}** (**${s.actualYieldBps} bps**) vs **${formatMoney(s.totalOptimalReward, market)}** optimal (**${s.optimalYieldBps} bps**) — leaving **${formatMoney(s.missedSavings, market)}** on the table (**${formatMoney(s.annualizedLeakage, market)}/yr** annualized).\n\nTop missed opportunities:\n${topTxns}`;
  return { reply, toolTrace, mode: "deterministic-fallback", model: "local-rules-engine" };
}

/**
 * Multi-step Gemini 4 tool-calling financial agent.
 */
export async function runAgentChat({ userMessage, history = [], transactions, cards, market = "US" }) {
  const m = normalizeMarket(market);
  const ai = getClient();
  if (!ai) {
    return runFallbackAgent({ userMessage, transactions, cards, market: m });
  }

  const systemInstruction = `You are Bips, an institutional-grade credit portfolio and spend-routing analyst operating in the ${m === "IN" ? "India (INR ₹)" : "US (USD $)"} market.
CRITICAL RULES:
1. NEVER calculate rewards, totals, bps, or cap headroom in your head. ALWAYS call your deterministic tools first before stating any figure.
2. Quote exact currency amounts (${m === "IN" ? "₹" : "$"}) and basis points (bps) returned by the tools, and cite specific transaction IDs or card rules where relevant.
3. If the user asks about real-world card terms not in their portfolio, call \`lookup_live_card_terms\`.
4. Keep answers concise, structured with crisp bullets, and directly actionable.`;

  const sanitizedHistory = (history || [])
    .filter((h) => h && (h.role === "user" || h.role === "assistant") && h.content)
    .slice(-10)
    .map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: String(h.content) }],
    }));

  const contents = [
    ...sanitizedHistory,
    { role: "user", parts: [{ text: userMessage }] },
  ];

  const toolTrace = [];

  try {
    for (let step = 0; step < 5; step++) {
      const response = await withTimeout(
        ai.models.generateContent({
          model: getModelName(),
          contents,
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: FUNCTION_DECLARATIONS }],
          },
        }),
        30000
      );

      const calls = response.functionCalls;
      if (!calls || calls.length === 0) {
        const model = getModelName();
        return {
          reply: response.text?.trim() || "No response generated.",
          toolTrace,
          mode: "gemini-live",
          model,
          modelDisplayName: formatModelDisplayName(model),
        };
      }

      // Preserve exact model candidate content (including thoughtSignature for Gemini thinking models)
      if (response.candidates?.[0]?.content) {
        contents.push(response.candidates[0].content);
      } else {
        contents.push({
          role: "model",
          parts: calls.map((fc) => ({ functionCall: fc })),
        });
      }

      const responseParts = [];
      for (const fc of calls) {
        const { result, traceEntry } = await executeTool(fc.name, fc.args || {}, {
          transactions,
          cards,
          market: m,
        });
        toolTrace.push(traceEntry);
        responseParts.push({
          functionResponse: {
            name: fc.name,
            ...(fc.id ? { id: fc.id } : {}),
            response: { result },
          },
        });
      }

      contents.push({ role: "user", parts: responseParts });
    }

    const model = getModelName();
    return {
      reply: "Reached maximum tool reasoning steps. Please refine your question.",
      toolTrace,
      mode: "gemini-live",
      model,
      modelDisplayName: formatModelDisplayName(model),
    };
  } catch (err) {
    console.error("[agent.js] Gemini error, falling back to deterministic agent:", err.message);
    const fb = await runFallbackAgent({ userMessage, transactions, cards, market: m });
    return {
      ...fb,
      toolTrace: [...toolTrace, ...fb.toolTrace],
    };
  }
}
