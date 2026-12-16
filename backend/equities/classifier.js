const RULES = [
  [
    "unclassified",
    /esop|esos|employee.{0,12}stock|stock option|newspaper|trading window|loss of share|duplicate share|compliance certificate|certificate under|reg(ulation)?\.? ?74|investor complaints|esg|business responsibility|secretarial|statement of deviation|monitoring agency|change in registrar|prize|awards? 20\d\d|award ceremony|csr|code of conduct/i,
  ],
  [
    "results",
    /financial results?|results? for the (quarter|half|year|period)|unaudited|audited results|shareholders?.? letter|q[1-4] ?(and h1 ?)?fy ?\d\d (unaudited |audited )?results|approved q[1-4]/i,
  ],
  ["earnings_call", /earnings call|con(ference)? ?call|transcript|audio recording|video recording/i],
  ["investor_meetings", /analyst ?\/ ?investor meet|investor meet|investor conference|institutional investor|one-on-one/i],
  [
    "management_change",
    /change in director|change in management|appoint|resign|cessation|retire|key managerial|chief (executive|financial|operating)|managing director|\bceo\b|\bcfo\b/i,
  ],
  [
    "M&A",
    /acqui|merger|amalgamation|demerger|joint venture|\bjv\b|term sheet|scheme of arrangement|stake (sale|purchase)|divest|slump sale|subsidiary|restructuring/i,
  ],
  [
    "credit_rating",
    /credit rating|rating (action|update|reaffirm|upgrade|downgrade)|\b(crisil|icra|care ratings|india ratings|s&p|moody)/i,
  ],
  [
    "litigation",
    /litigation|penalt|show cause|tax demand|gst (order|demand)|income tax order|\bsebi order|nclt|insolvency|arbitration|court|dispute|regulatory (action|order)|fine imposed/i,
  ],
  [
    "fund_raise",
    /\bqip\b|qualified institution|preferential|rights issue|buy-?back|commercial paper|non-convertible|\bncd|debenture|fund ?rais|warrants?|allotment of (equity|shares|securities)/i,
  ],
  ["pledging", /pledge|encumbrance/i],
  ["insider_trading", /insider|sast|regulation 29|reg\.? ?7\(2\)|acquisition of shares by promoter/i],
  ["dividend", /dividend/i],
  ["bonus_split", /bonus|stock split|sub-?division/i],
  [
    "capex",
    /capex|capacity (expansion|addition)|new plant|greenfield|brownfield|commission(ed|ing)|capital expenditure|expansion of|investment in|\bmw\b/i,
  ],
  ["postal_ballot", /postal ballot/i],
  ["agm_egm", /annual general meeting|extra-?ordinary general|\bagm\b|\begm\b|voting results/i],
  [
    "press_release",
    /press release|media release|order (win|received|inflow)|bags|contract|launch|partnership|collaborat|clarification|rumour|award of|report for the month|monthly (sales|business|volume)/i,
  ],
];

const HIGH = new Set(["results", "M&A", "management_change", "litigation", "fund_raise", "pledging"]);
const MEDIUM = new Set([
  "capex",
  "press_release",
  "dividend",
  "bonus_split",
  "credit_rating",
  "insider_trading",
  "earnings_call",
]);

/**
 * Port of FINN's rules-first filing classifier and materiality tiering.
 */
export function classifyFiling(title = "", note = "") {
  const text = `${title} ${note}`;
  let cat = "unclassified";

  if (/board meeting outcome|outcome of (the )?(board )?meeting/i.test(title)) {
    if (/results/i.test(text)) {
      cat = "results";
    } else {
      const hit = RULES.find(([c, rx]) => c !== "unclassified" && rx.test(note));
      cat = hit ? hit[0] : "unclassified";
    }
  } else {
    const hitTitle = RULES.find(([, rx]) => rx.test(title));
    const hitNote = hitTitle ? null : RULES.find(([, rx]) => rx.test(note));
    cat = (hitTitle || hitNote)?.[0] || "unclassified";
  }

  let tier = HIGH.has(cat) ? "high" : MEDIUM.has(cat) ? "medium" : "routine";
  let why =
    tier === "high"
      ? `${cat} is a category that can move the stock`
      : tier === "medium"
      ? `${cat}: worth a look`
      : "routine disclosure";

  const low = text.toLowerCase();

  if (
    cat === "management_change" &&
    /independent director|re-?appoint|company secretary|compliance officer/i.test(low) &&
    !/\bceo\b|\bcfo\b|chief (executive|financial)|managing director/i.test(low)
  ) {
    tier = "medium";
    why = "board-level change that does not involve the CEO, CFO or MD";
  }
  if (cat === "credit_rating") {
    if (/downgrad|upgrad|negative|watch/i.test(low)) {
      tier = "high";
      why = "rating changed or placed on watch";
    } else if (/reaffirm|affirm/i.test(low)) {
      tier = "routine";
      why = "rating reaffirmed, no change";
    }
  }
  if (cat === "results" && /intimation|notice of board meeting|to consider/i.test(low) && !low.includes("outcome")) {
    tier = "medium";
    why = "notice that results are coming, not the results themselves";
  }
  if (cat === "investor_meetings" && /transcript|recording|earnings (call|discussion|conference)/i.test(low)) {
    cat = "earnings_call";
    tier = "medium";
    why = "earnings-call material filed under the investor-meet heading";
  }
  if (cat === "fund_raise" && /repay|redeem|redemption|maturity/i.test(low)) {
    tier = "routine";
    why = "repayment of existing borrowing, not a new raise";
  }
  if (cat === "litigation" && /lakh/i.test(low) && !/crore|insolvency|nclt|nclat/i.test(low)) {
    tier = "routine";
    why = "penalty stated in lakhs, immaterial at this size";
  }
  if (cat === "earnings_call" && !/transcript/i.test(low)) {
    tier = "routine";
    why = "call logistics or recording link";
  }

  return { category: cat, tier, why };
}
