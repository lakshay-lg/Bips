export const MARKETS = {
  US: {
    code: "US",
    currency: "USD",
    symbol: "$",
    locale: "en-US",
    label: "United States",
  },
  IN: {
    code: "IN",
    currency: "INR",
    symbol: "₹",
    locale: "en-IN",
    label: "India",
  },
};

export function normalizeMarket(market) {
  return String(market || "US").toUpperCase() === "IN" ? "IN" : "US";
}

export function formatMoney(amount, market = "US") {
  const m = MARKETS[normalizeMarket(market)];
  const val = Number(amount || 0);
  return `${m.symbol}${val.toLocaleString(m.locale, {
    minimumFractionDigits: market === "US" && val % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export const CATEGORIES = [
  "dining",
  "groceries",
  "travel",
  "online_shopping",
  "transit",
  "fuel",
  "entertainment",
  "utilities",
  "rent",
  "wallet_load",
  "others",
];

export const VALID_CATEGORIES = new Set(CATEGORIES);

export const CATEGORY_LABELS = {
  dining: "Dining & Delivery",
  groceries: "Groceries & Supermarkets",
  travel: "Flights & Hotels",
  online_shopping: "Online Shopping",
  transit: "Transit & Rideshare",
  fuel: "Fuel & EV Charging",
  entertainment: "Streaming & Cinema",
  utilities: "Bills & Utilities",
  rent: "Rent & Housing",
  wallet_load: "Wallet & Transfers",
  others: "General / Other",
};

export const CATEGORY_COLORS = {
  dining: "#10B981",
  groceries: "#38BDF8",
  travel: "#818CF8",
  online_shopping: "#F59E0B",
  transit: "#2DD4BF",
  fuel: "#FB923C",
  entertainment: "#F472B6",
  utilities: "#A78BFA",
  rent: "#FB7185",
  wallet_load: "#94A3B8",
  others: "#64748B",
};

export const CATEGORY_KEYWORDS = {
  dining: [
    "swiggy", "zomato", "ubereats", "uber eats", "doordash", "grubhub", "sweetgreen",
    "starbucks", "blue bottle", "chipotle", "shake shack", "nobu", "carbone", "resy",
    "restaurant", "cafe", "bistro", "pizza", "burger", "dining",
  ],
  groceries: [
    "whole foods", "trader joe", "sprouts", "costco", "kroger", "safeway", "wegmans",
    "bigbasket", "blinkit", "zepto", "instamart", "dmart", "jiomart", "grocery",
    "supermarket", "fresh", "nature's basket",
  ],
  travel: [
    "delta", "united", "american airlines", "jetblue", "indigo", "air india", "vistara",
    "makemytrip", "cleartrip", "yatra", "marriott", "hilton", "hyatt", "airbnb",
    "expedia", "irctc", "flight", "hotel", "airlines",
  ],
  online_shopping: [
    "amazon", "flipkart", "myntra", "nykaa", "meesho", "ajio", "target", "best buy",
    "apple.com", "walmart", "croma", "tata cliq", "sephora", "nike",
  ],
  transit: [
    "uber", "ola", "lyft", "rapido", "mta", "subway", "metro", "citi bike", "toll",
    "parking", "redbus", "transit",
  ],
  fuel: [
    "shell", "chevron", "exxon", "mobil", "bp ", "indian oil", "bharat petroleum",
    "hp petrol", "hpcl", "petrol", "diesel", "gas station", "fuel", "supercharger",
  ],
  entertainment: [
    "netflix", "spotify", "hulu", "disney", "hotstar", "prime video", "amc",
    "bookmyshow", "pvr", "inox", "ticketmaster", "audible", "cinema", "concert",
  ],
  utilities: [
    "conedison", "pg&e", "at&t", "verizon", "t-mobile", "airtel", "jio", "bescom",
    "tata power", "broadband", "fiber", "electric", "water bill", "postpaid", "utility",
  ],
  rent: [
    "rent", "apartments", "avalon", "equity residential", "greystar", "nobroker",
    "housing", "lease",
  ],
  wallet_load: [
    "paytm wallet", "mobikwik", "amazon pay load", "venmo", "cash app", "wallet load",
  ],
};

/**
 * Infer canonical category from merchant name using keyword matching.
 * Note: "swiggy instamart" matches groceries before "swiggy" matches dining.
 */
export function inferCategoryLocal(merchant = "") {
  const lower = String(merchant).toLowerCase();
  if (lower.includes("instamart")) return "groceries";
  if (lower.includes("uber eats") || lower.includes("ubereats")) return "dining";

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return category;
    }
  }
  return "others";
}
