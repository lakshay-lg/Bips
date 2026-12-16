import { formatMoney, inferCategoryLocal, VALID_CATEGORIES } from "./categories.js";

export function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

export function getMonthKey(dateStr) {
  if (typeof dateStr === "string" && /^\d{4}-\d{2}/.test(dateStr)) {
    return dateStr.slice(0, 7);
  }
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function formatMonthLabel(monthKey) {
  const [y, m] = String(monthKey).split("-").map(Number);
  if (!y || !m) return monthKey;
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

function findMatchingOverride(card, merchantLower) {
  const overrides = card.merchantOverrides || [];
  let best = null;
  for (const ov of overrides) {
    const matched = (ov.merchants || []).some((kw) => merchantLower.includes(kw.toLowerCase()));
    if (matched && (!best || ov.rate > best.rate)) {
      best = ov;
    }
  }
  return best;
}

function findMatchingCap(card, category, merchantLower) {
  const caps = card.caps || [];
  // Prefer merchant-specific cap when merchant matches
  for (const cap of caps) {
    if (cap.merchants?.length) {
      const mHit = cap.merchants.some((kw) => merchantLower.includes(kw.toLowerCase()));
      if (mHit) return cap;
    }
  }
  // Fall back to category-scoped cap
  for (const cap of caps) {
    if (cap.categories?.includes(category)) {
      return cap;
    }
  }
  return null;
}

/**
 * Deterministically evaluate a single card for a single transaction against current monthly cap state.
 * Pure function — does NOT mutate `cycleSpendMap`.
 */
export function evaluateCardForTransaction(card, txn, cycleSpendMap = {}, market = "US") {
  const amount = Math.max(0, Number(txn.amount || 0));
  const category = VALID_CATEGORIES.has(txn.category) ? txn.category : "others";
  const merchant = String(txn.merchant || "Unknown");
  const merchantLower = merchant.toLowerCase();
  const monthKey = getMonthKey(txn.date);

  const exclusions = card.exclusions || [];
  if (exclusions.includes(category)) {
    return {
      cardId: card.id,
      cardName: card.name,
      issuer: card.issuer || "",
      network: card.network || "",
      annualFee: Number(card.annualFee || 0),
      rewardAmount: 0,
      nominalRatePct: 0,
      effectiveRatePct: 0,
      effectiveBps: 0,
      isExcluded: true,
      matchedRule: `Excluded category (${category.replace(/_/g, " ")})`,
      formula: `${formatMoney(amount, market)} × 0.0% (Excluded) = ${formatMoney(0, market)}`,
      capApplied: null,
      capKey: null,
      eligibleSpendCharged: 0,
    };
  }

  const override = findMatchingOverride(card, merchantLower);
  const categoryRate = card.categoryRates?.[category];
  const baseRate = Number(card.baseRate ?? 1);

  let nominalRate = baseRate;
  let matchedRule = `Base rate (${baseRate}%)`;

  if (override && override.rate >= (categoryRate ?? baseRate)) {
    nominalRate = Number(override.rate);
    matchedRule = override.label || `Merchant partner (${nominalRate}%)`;
  } else if (typeof categoryRate === "number") {
    nominalRate = categoryRate;
    matchedRule = `Category rate: ${category.replace(/_/g, " ")} (${nominalRate}%)`;
  }

  const cap = findMatchingCap(card, category, merchantLower);
  let rewardAmount = round2((nominalRate / 100) * amount);
  let formula = `${formatMoney(amount, market)} × ${nominalRate}% = ${formatMoney(rewardAmount, market)}`;
  let capApplied = null;
  let capKey = null;
  let eligibleSpendCharged = 0;

  // Apply monthly cap splitting when nominalRate exceeds fallbackRate
  if (cap && nominalRate > Number(cap.fallbackRate ?? baseRate)) {
    capKey = `${card.id}:${cap.id}:${monthKey}`;
    const priorSpend = Number(cycleSpendMap[capKey] || 0);
    const maxSpend = Number(cap.maxSpend);
    const fallbackRate = Number(cap.fallbackRate ?? baseRate);
    const remainingCap = Math.max(0, round2(maxSpend - priorSpend));
    const eligibleSpend = Math.min(amount, remainingCap);
    const overflowSpend = round2(Math.max(0, amount - eligibleSpend));
    const newSpend = round2(priorSpend + eligibleSpend);

    rewardAmount = round2(
      (eligibleSpend * nominalRate) / 100 + (overflowSpend * fallbackRate) / 100
    );
    eligibleSpendCharged = eligibleSpend;

    let status = "OK";
    if (eligibleSpend === 0) status = "CAP_EXHAUSTED";
    else if (overflowSpend > 0) status = "PARTIAL_CAP";
    else if (newSpend / maxSpend >= 0.75) status = "NEAR_CAP";

    if (overflowSpend > 0 && eligibleSpend > 0) {
      formula = `${formatMoney(eligibleSpend, market)} × ${nominalRate}% + ${formatMoney(overflowSpend, market)} × ${fallbackRate}% (cap spillover) = ${formatMoney(rewardAmount, market)}`;
    } else if (eligibleSpend === 0) {
      formula = `${formatMoney(amount, market)} × ${fallbackRate}% (monthly cap exhausted) = ${formatMoney(rewardAmount, market)}`;
    } else {
      formula = `${formatMoney(amount, market)} × ${nominalRate}% (${formatMoney(Math.max(0, maxSpend - newSpend), market)} cap left) = ${formatMoney(rewardAmount, market)}`;
    }

    capApplied = {
      capId: cap.id,
      label: cap.label,
      capLimit: maxSpend,
      priorSpend: round2(priorSpend),
      newSpend,
      remainingAfter: round2(Math.max(0, maxSpend - newSpend)),
      eligibleSpend: round2(eligibleSpend),
      overflowSpend,
      fallbackRate,
      utilizationPct: round2(Math.min(100, (newSpend / maxSpend) * 100)),
      status,
    };
  }

  const effectiveRatePct = amount > 0 ? round2((rewardAmount / amount) * 100) : 0;
  const effectiveBps = Math.round(effectiveRatePct * 100);

  return {
    cardId: card.id,
    cardName: card.name,
    issuer: card.issuer || "",
    network: card.network || "",
    annualFee: Number(card.annualFee || 0),
    rewardAmount,
    nominalRatePct: nominalRate,
    effectiveRatePct,
    effectiveBps,
    isExcluded: false,
    matchedRule,
    formula,
    capApplied,
    capKey,
    eligibleSpendCharged,
  };
}

export function commitTraceCap(cycleSpendMap, trace) {
  if (trace?.capKey && trace.eligibleSpendCharged > 0) {
    cycleSpendMap[trace.capKey] = round2(
      Number(cycleSpendMap[trace.capKey] || 0) + trace.eligibleSpendCharged
    );
  }
}

function resolveCardByNameOrId(cards, cardUsed) {
  if (!cardUsed) return null;
  const needle = String(cardUsed).trim().toLowerCase();
  return (
    cards.find((c) => c.id.toLowerCase() === needle) ||
    cards.find((c) => c.name.toLowerCase() === needle) ||
    cards.find((c) => c.name.toLowerCase().includes(needle) || needle.includes(c.name.toLowerCase())) ||
    null
  );
}

/**
 * Full deterministic audit across a portfolio's transaction history.
 */
export function analyzePortfolio({ transactions = [], cards = [], market = "US" }) {
  const ownedCards = cards.filter((c) => c.owned !== false);
  const chronological = [...transactions].sort((a, b) => {
    const da = String(a.date || "");
    const db = String(b.date || "");
    if (da !== db) return da.localeCompare(db);
    return String(a.id || "").localeCompare(String(b.id || ""));
  });

  const actualCycleSpend = {};
  const optimalCycleSpend = {};
  const actualSpendByCard = {};
  const actualRewardsByCard = {};

  const enrichedAsc = chronological.map((txn) => {
    const category = VALID_CATEGORIES.has(txn.category)
      ? txn.category
      : inferCategoryLocal(txn.merchant);
    const normalizedTxn = { ...txn, category, amount: Number(txn.amount || 0) };

    const actualCard = resolveCardByNameOrId(cards, txn.cardUsed);
    let actualTrace;
    if (actualCard) {
      actualTrace = evaluateCardForTransaction(actualCard, normalizedTxn, actualCycleSpend, market);
      commitTraceCap(actualCycleSpend, actualTrace);
    } else {
      const loggedReward = round2(Number(txn.cashbackEarned || 0));
      const ratePct = normalizedTxn.amount > 0 ? round2((loggedReward / normalizedTxn.amount) * 100) : 0;
      actualTrace = {
        cardId: "unmatched",
        cardName: txn.cardUsed || "Unknown Card",
        issuer: "",
        network: "",
        annualFee: 0,
        rewardAmount: loggedReward,
        nominalRatePct: ratePct,
        effectiveRatePct: ratePct,
        effectiveBps: Math.round(ratePct * 100),
        isExcluded: false,
        matchedRule: "Logged card rate",
        formula: `${formatMoney(normalizedTxn.amount, market)} × ${ratePct}% = ${formatMoney(loggedReward, market)}`,
        capApplied: null,
        capKey: null,
        eligibleSpendCharged: 0,
      };
    }

    const actualReward =
      typeof txn.cashbackEarned === "number" && !Number.isNaN(txn.cashbackEarned)
        ? round2(txn.cashbackEarned)
        : actualTrace.rewardAmount;

    if (actualReward !== actualTrace.rewardAmount && normalizedTxn.amount > 0) {
      actualTrace = {
        ...actualTrace,
        rewardAmount: actualReward,
        effectiveRatePct: round2((actualReward / normalizedTxn.amount) * 100),
        effectiveBps: Math.round(((actualReward / normalizedTxn.amount) * 100) * 100),
      };
    }

    if (actualCard) {
      actualSpendByCard[actualCard.id] = round2((actualSpendByCard[actualCard.id] || 0) + normalizedTxn.amount);
      actualRewardsByCard[actualCard.id] = round2((actualRewardsByCard[actualCard.id] || 0) + actualReward);
    }

    // Find optimal owned card
    let optimalTrace = null;
    for (const card of ownedCards) {
      const candidate = evaluateCardForTransaction(card, normalizedTxn, optimalCycleSpend, market);
      if (
        !optimalTrace ||
        candidate.rewardAmount > optimalTrace.rewardAmount ||
        (candidate.rewardAmount === optimalTrace.rewardAmount &&
          candidate.annualFee < optimalTrace.annualFee)
      ) {
        optimalTrace = candidate;
      }
    }

    if (!optimalTrace) {
      optimalTrace = { ...actualTrace };
    } else {
      commitTraceCap(optimalCycleSpend, optimalTrace);
    }

    const missed = round2(Math.max(0, optimalTrace.rewardAmount - actualReward));
    const leakageBps = Math.max(0, optimalTrace.effectiveBps - actualTrace.effectiveBps);

    return {
      ...normalizedTxn,
      month: getMonthKey(normalizedTxn.date),
      actualCardId: actualCard?.id || null,
      actualReward,
      optimalCard: optimalTrace.cardName,
      optimalCardId: optimalTrace.cardId,
      optimalReward: optimalTrace.rewardAmount,
      missed,
      leakageBps,
      isOptimal: missed <= 0.01,
      actualTrace,
      optimalTrace,
    };
  });

  // Aggregations
  const totalSpend = round2(enrichedAsc.reduce((s, t) => s + t.amount, 0));
  const totalActualReward = round2(enrichedAsc.reduce((s, t) => s + t.actualReward, 0));
  const totalOptimalReward = round2(enrichedAsc.reduce((s, t) => s + t.optimalReward, 0));
  const missedSavings = round2(Math.max(0, totalOptimalReward - totalActualReward));

  const actualYieldBps = totalSpend > 0 ? Math.round((totalActualReward / totalSpend) * 10000) : 0;
  const optimalYieldBps = totalSpend > 0 ? Math.round((totalOptimalReward / totalSpend) * 10000) : 0;
  const leakageBps = Math.max(0, optimalYieldBps - actualYieldBps);
  const efficiencyPct = totalOptimalReward > 0 ? round2((totalActualReward / totalOptimalReward) * 100) : 100;

  // Monthly breakdown
  const monthMap = {};
  for (const t of enrichedAsc) {
    if (!monthMap[t.month]) {
      monthMap[t.month] = {
        month: t.month,
        label: formatMonthLabel(t.month),
        spend: 0,
        actualReward: 0,
        optimalReward: 0,
        missed: 0,
        txnCount: 0,
      };
    }
    const m = monthMap[t.month];
    m.spend = round2(m.spend + t.amount);
    m.actualReward = round2(m.actualReward + t.actualReward);
    m.optimalReward = round2(m.optimalReward + t.optimalReward);
    m.missed = round2(m.missed + t.missed);
    m.txnCount += 1;
  }

  const monthlyTrend = Object.values(monthMap)
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      ...m,
      actualYieldBps: m.spend > 0 ? Math.round((m.actualReward / m.spend) * 10000) : 0,
      optimalYieldBps: m.spend > 0 ? Math.round((m.optimalReward / m.spend) * 10000) : 0,
      efficiencyPct: m.optimalReward > 0 ? round2((m.actualReward / m.optimalReward) * 100) : 100,
    }));

  const distinctMonths = Math.max(1, monthlyTrend.length);
  const annualizedLeakage = round2((missedSavings / distinctMonths) * 12);
  const latestMonth = monthlyTrend.length > 0 ? monthlyTrend[monthlyTrend.length - 1].month : getMonthKey();
  const prevMonth = monthlyTrend.length > 1 ? monthlyTrend[monthlyTrend.length - 2] : null;
  const latestMonthObj = monthlyTrend.length > 0 ? monthlyTrend[monthlyTrend.length - 1] : null;

  const momSpendDeltaPct =
    prevMonth && prevMonth.spend > 0 && latestMonthObj
      ? round2(((latestMonthObj.spend - prevMonth.spend) / prevMonth.spend) * 100)
      : null;

  // By category
  const catMap = {};
  for (const t of enrichedAsc) {
    if (!catMap[t.category]) {
      catMap[t.category] = {
        category: t.category,
        spend: 0,
        actualReward: 0,
        optimalReward: 0,
        missed: 0,
        txnCount: 0,
      };
    }
    const c = catMap[t.category];
    c.spend = round2(c.spend + t.amount);
    c.actualReward = round2(c.actualReward + t.actualReward);
    c.optimalReward = round2(c.optimalReward + t.optimalReward);
    c.missed = round2(c.missed + t.missed);
    c.txnCount += 1;
  }

  const byCategory = Object.values(catMap)
    .map((c) => ({
      ...c,
      actualYieldBps: c.spend > 0 ? Math.round((c.actualReward / c.spend) * 10000) : 0,
      optimalYieldBps: c.spend > 0 ? Math.round((c.optimalReward / c.spend) * 10000) : 0,
      leakageBps: c.spend > 0 ? Math.max(0, Math.round(((c.optimalReward - c.actualReward) / c.spend) * 10000)) : 0,
    }))
    .sort((a, b) => b.missed - a.missed);

  // Card utilization (caps in latestMonth + milestones)
  const cardUtilization = ownedCards.map((card) => {
    const spend = round2(actualSpendByCard[card.id] || 0);
    const rewards = round2(actualRewardsByCard[card.id] || 0);
    const caps = (card.caps || []).map((cap) => {
      const capKey = `${card.id}:${cap.id}:${latestMonth}`;
      const used = round2(actualCycleSpend[capKey] || 0);
      const limit = Number(cap.maxSpend);
      const utilizationPct = round2(Math.min(100, (used / limit) * 100));
      let status = "OK";
      if (used >= limit) status = "EXHAUSTED";
      else if (utilizationPct >= 75) status = "NEAR_CAP";
      return {
        capId: cap.id,
        label: cap.label,
        month: latestMonth,
        used,
        limit,
        remaining: round2(Math.max(0, limit - used)),
        utilizationPct,
        status,
      };
    });

    let milestone = null;
    if (card.milestone?.targetAnnualSpend) {
      const annualizedSpend = round2((spend / distinctMonths) * 12);
      const target = Number(card.milestone.targetAnnualSpend);
      milestone = {
        label: card.milestone.label,
        annualizedSpend,
        targetAnnualSpend: target,
        bonusValue: Number(card.milestone.bonusValue || 0),
        progressPct: round2(Math.min(100, (annualizedSpend / target) * 100)),
        remainingSpend: round2(Math.max(0, target - annualizedSpend)),
      };
    }

    return {
      cardId: card.id,
      name: card.name,
      network: card.network,
      annualFee: Number(card.annualFee || 0),
      spend,
      rewards,
      effectiveBps: spend > 0 ? Math.round((rewards / spend) * 10000) : 0,
      caps,
      milestone,
    };
  });

  const enrichedTransactions = [...enrichedAsc].reverse();
  const topMissedTransactions = [...enrichedAsc]
    .filter((t) => t.missed > 0.01 && t.optimalCard !== t.cardUsed)
    .sort((a, b) => b.missed - a.missed);

  // Dynamic alerts
  const alerts = [];
  for (const cu of cardUtilization) {
    for (const cap of cu.caps) {
      if (cap.utilizationPct >= 75) {
        alerts.push({
          id: `cap-${cu.cardId}-${cap.capId}`,
          severity: cap.status === "EXHAUSTED" ? "critical" : "warning",
          title: `${cu.name}: ${cap.label} ${cap.status === "EXHAUSTED" ? "exhausted" : `at ${cap.utilizationPct}%`}`,
          detail: `${formatMoney(cap.used, market)} / ${formatMoney(cap.limit, market)} used in ${formatMonthLabel(cap.month)}. Route additional spend to avoid fallback rate.`,
        });
      }
    }
  }
  if (byCategory[0]?.missed > 0) {
    alerts.push({
      id: `cat-${byCategory[0].category}`,
      severity: "opportunity",
      title: `Top leakage in ${byCategory[0].category.replace(/_/g, " ")}`,
      detail: `${formatMoney(byCategory[0].missed, market)} missed across ${byCategory[0].txnCount} transactions (-${byCategory[0].leakageBps} bps).`,
    });
  }
  if (topMissedTransactions[0]) {
    const t = topMissedTransactions[0];
    alerts.push({
      id: `txn-${t.id}`,
      severity: "info",
      title: `Switch ${t.merchant} to ${t.optimalCard}`,
      detail: `Last ${formatMoney(t.amount, market)} purchase lost ${formatMoney(t.missed, market)} by using ${t.cardUsed}.`,
    });
  }

  return {
    market,
    summary: {
      totalSpend,
      totalActualReward,
      totalOptimalReward,
      missedSavings,
      actualYieldBps,
      optimalYieldBps,
      leakageBps,
      efficiencyPct,
      annualizedLeakage,
      momSpendDeltaPct,
      transactionCount: enrichedAsc.length,
      distinctMonths,
      latestMonth,
      latestMonthLabel: formatMonthLabel(latestMonth),
      latestMonthRewards: latestMonthObj?.actualReward || 0,
      dateRange:
        enrichedAsc.length > 0
          ? { start: enrichedAsc[0].date, end: enrichedAsc[enrichedAsc.length - 1].date }
          : null,
    },
    monthlyTrend,
    byCategory,
    cardUtilization,
    enrichedTransactions,
    topMissedTransactions,
    alerts,
  };
}

/**
 * Recommend the best owned card for a live purchase, accounting for current-month cap utilization.
 */
export function recommendPurchase({
  merchant,
  amount,
  category,
  cards = [],
  transactions = [],
  month,
  market = "US",
}) {
  const numericAmount = Math.max(0, Number(amount || 0));
  const resolvedCategory =
    category && VALID_CATEGORIES.has(category) ? category : inferCategoryLocal(merchant);

  const sortedMonths = [...new Set(transactions.map((t) => getMonthKey(t.date)))].sort();
  const billingMonth = month || sortedMonths[sortedMonths.length - 1] || getMonthKey();

  // Pre-compute cap spend in billingMonth from existing transactions
  const cycleSpendMap = {};
  for (const txn of transactions) {
    if (getMonthKey(txn.date) !== billingMonth) continue;
    const usedCard = resolveCardByNameOrId(cards, txn.cardUsed);
    if (!usedCard) continue;
    const trace = evaluateCardForTransaction(
      usedCard,
      { ...txn, category: VALID_CATEGORIES.has(txn.category) ? txn.category : inferCategoryLocal(txn.merchant) },
      cycleSpendMap,
      market
    );
    commitTraceCap(cycleSpendMap, trace);
  }

  const probeTxn = {
    id: "sim_probe",
    date: `${billingMonth}-28`,
    merchant: String(merchant || "").trim(),
    category: resolvedCategory,
    amount: numericAmount,
  };

  const ownedCards = cards.filter((c) => c.owned !== false);
  const catalogCards = cards.filter((c) => c.owned === false);

  const sortRanked = (list) =>
    list.sort((a, b) => {
      if (b.rewardAmount !== a.rewardAmount) return b.rewardAmount - a.rewardAmount;
      if (a.isExcluded !== b.isExcluded) return a.isExcluded ? 1 : -1;
      return a.annualFee - b.annualFee;
    });

  const rankedOwned = sortRanked(
    ownedCards.map((c) => evaluateCardForTransaction(c, probeTxn, cycleSpendMap, market))
  );
  const rankedCatalog = sortRanked(
    catalogCards.map((c) => evaluateCardForTransaction(c, probeTxn, {}, market))
  );

  const best = rankedOwned[0] || null;
  const topCatalog = rankedCatalog[0] || null;

  let catalogUpgradeHint = null;
  if (best && topCatalog && topCatalog.effectiveBps - best.effectiveBps >= 100) {
    catalogUpgradeHint = {
      cardId: topCatalog.cardId,
      cardName: topCatalog.cardName,
      rewardAmount: topCatalog.rewardAmount,
      effectiveBps: topCatalog.effectiveBps,
      bpsLift: topCatalog.effectiveBps - best.effectiveBps,
      extraReward: round2(topCatalog.rewardAmount - best.rewardAmount),
      matchedRule: topCatalog.matchedRule,
    };
  }

  return {
    market,
    merchant: probeTxn.merchant,
    amount: numericAmount,
    resolvedCategory,
    billingMonth,
    best,
    rankedOwned,
    catalogUpgradeHint,
  };
}

/**
 * Deterministically simulate adding each non-owned catalog card and rank by Net Annual Value (gross lift - annual fee).
 */
export function optimizeWallet({ transactions = [], cards = [], market = "US" }) {
  const ownedCards = cards.filter((c) => c.owned !== false);
  const catalogCards = cards.filter((c) => c.owned === false);

  const baseAudit = analyzePortfolio({ transactions, cards: ownedCards, market });
  const annualFactor = 12 / Math.max(1, baseAudit.summary.distinctMonths);
  const baseAnnualGross = round2(baseAudit.summary.totalOptimalReward * annualFactor);
  const baseAnnualFees = round2(ownedCards.reduce((s, c) => s + Number(c.annualFee || 0), 0));
  const baseNetAnnualValue = round2(baseAnnualGross - baseAnnualFees);

  const recommendations = catalogCards
    .map((candidate) => {
      const simCards = [...ownedCards, { ...candidate, owned: true }];
      const simAudit = analyzePortfolio({ transactions, cards: simCards, market });
      const simAnnualGross = round2(simAudit.summary.totalOptimalReward * annualFactor);
      const grossAnnualLift = round2(simAnnualGross - baseAnnualGross);
      const annualFee = Number(candidate.annualFee || 0);
      const netAnnualGain = round2(grossAnnualLift - annualFee);
      const bpsLift = Math.max(0, simAudit.summary.optimalYieldBps - baseAudit.summary.optimalYieldBps);

      // Categories improved by candidate
      const catDelta = {};
      for (const t of simAudit.enrichedTransactions) {
        if (t.optimalCardId === candidate.id) {
          catDelta[t.category] = round2((catDelta[t.category] || 0) + t.optimalReward);
        }
      }
      const topCategories = Object.entries(catDelta)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([category, capturedReward]) => ({
          category,
          annualizedCaptured: round2(capturedReward * annualFactor),
        }));

      return {
        cardId: candidate.id,
        name: candidate.name,
        issuer: candidate.issuer,
        network: candidate.network,
        annualFee,
        grossAnnualLift,
        netAnnualGain,
        bpsLift,
        newOptimalYieldBps: simAudit.summary.optimalYieldBps,
        topCategories,
        notes: candidate.notes || "",
      };
    })
    .sort((a, b) => b.netAnnualGain - a.netAnnualGain);

  // Check if any owned high-fee card doesn't pay for its annual fee marginally
  const downgradeCandidates = [];
  if (ownedCards.length > 1) {
    for (const card of ownedCards) {
      const fee = Number(card.annualFee || 0);
      if (fee <= 0) continue;
      const withoutCard = ownedCards.filter((c) => c.id !== card.id);
      const simWithout = analyzePortfolio({ transactions, cards: withoutCard, market });
      const grossWithout = round2(simWithout.summary.totalOptimalReward * annualFactor);
      const marginalGrossContribution = round2(baseAnnualGross - grossWithout);
      if (marginalGrossContribution < fee) {
        downgradeCandidates.push({
          cardId: card.id,
          name: card.name,
          annualFee: fee,
          marginalGrossContribution,
          netAnnualDrag: round2(fee - marginalGrossContribution),
          effectiveFeeNote: card.effectiveFeeNote || null,
        });
      }
    }
  }

  return {
    market,
    distinctMonths: baseAudit.summary.distinctMonths,
    annualFactor: round2(annualFactor),
    baseline: {
      ownedCount: ownedCards.length,
      annualizedOptimalGross: baseAnnualGross,
      totalAnnualFees: baseAnnualFees,
      netAnnualValue: baseNetAnnualValue,
      optimalYieldBps: baseAudit.summary.optimalYieldBps,
    },
    recommendations,
    downgradeCandidates,
  };
}
