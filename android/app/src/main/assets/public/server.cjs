var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// server.ts
var server_exports = {};
__export(server_exports, {
  default: () => server_default,
  generateGroqContent: () => generateGroqContent
});
module.exports = __toCommonJS(server_exports);
var import_config = require("dotenv/config");
var import_express5 = __toESM(require("express"), 1);
var import_path2 = __toESM(require("path"), 1);

// middleware/rateLimit.ts
var memoryFallbackMap = /* @__PURE__ */ new Map();
function pruneExpiredMemoryKeys() {
  if (memoryFallbackMap.size < 150) return;
  const now = Date.now();
  for (const [key, value] of memoryFallbackMap.entries()) {
    if (now > value.resetTime) {
      memoryFallbackMap.delete(key);
    }
  }
}
var cachedKv = null;
var kvLoadAttempted = false;
async function getSafeKv() {
  if (kvLoadAttempted) return cachedKv;
  kvLoadAttempted = true;
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      const kvModule = await import("@vercel/kv");
      cachedKv = kvModule.kv || kvModule.default?.kv || kvModule;
      return cachedKv;
    } catch (err) {
      console.warn("[RateLimit] @vercel/kv could not be loaded dynamically, using memory fallback:", err);
    }
  }
  return null;
}
async function checkRateLimit(identifier, limit = 60, windowSeconds = 60, keyPrefix = "rl") {
  const now = Date.now();
  const key = `${keyPrefix}:${identifier}`;
  const windowMs = windowSeconds * 1e3;
  const kv = await getSafeKv();
  if (kv && typeof kv.incr === "function") {
    try {
      let current;
      if (typeof kv.pipeline === "function") {
        const pipe = kv.pipeline();
        pipe.incr(key);
        pipe.expire(key, windowSeconds, "NX");
        const results = await pipe.exec();
        current = Number(results?.[0] ?? 1);
      } else {
        current = await kv.incr(key);
        if (current === 1 && typeof kv.expire === "function") {
          await kv.expire(key, windowSeconds);
        }
      }
      const remaining2 = Math.max(0, limit - current);
      const resetTime = now + windowMs;
      return {
        success: current <= limit,
        remaining: remaining2,
        resetTime,
        total: current
      };
    } catch (err) {
      console.warn("[Serverless RateLimit] KV error, falling back to memory:", err);
    }
  }
  pruneExpiredMemoryKeys();
  let record = memoryFallbackMap.get(key);
  if (!record || now > record.resetTime) {
    record = { count: 1, resetTime: now + windowMs };
    memoryFallbackMap.set(key, record);
    return {
      success: true,
      remaining: limit - 1,
      resetTime: record.resetTime,
      total: 1
    };
  }
  record.count++;
  const remaining = Math.max(0, limit - record.count);
  return {
    success: record.count <= limit,
    remaining,
    resetTime: record.resetTime,
    total: record.count
  };
}
function createServerlessRateLimiter(options = {}) {
  const {
    windowSeconds = 60,
    maxRequests = 60,
    keyPrefix = "api_rl",
    skipOptions = true
  } = options;
  return async (req, res, next) => {
    if (skipOptions && req.method === "OPTIONS" || req.path === "/health") {
      return next();
    }
    const clientIp = req.headers["x-vercel-forwarded-for"]?.split(",")[0]?.trim() || req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "anonymous-ip";
    try {
      const result = await checkRateLimit(clientIp, maxRequests, windowSeconds, keyPrefix);
      res.setHeader("X-RateLimit-Limit", maxRequests);
      res.setHeader("X-RateLimit-Remaining", result.remaining);
      res.setHeader("X-RateLimit-Reset", Math.ceil(result.resetTime / 1e3));
      if (!result.success) {
        const retryAfterSeconds = Math.max(1, Math.ceil((result.resetTime - Date.now()) / 1e3));
        res.setHeader("Retry-After", retryAfterSeconds);
        return res.status(429).json({
          error: `\u062A\u0639\u062F\u0627\u062F \u062F\u0631\u062E\u0648\u0627\u0633\u062A\u200C\u0647\u0627\u06CC \u0634\u0645\u0627 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B ${retryAfterSeconds} \u062B\u0627\u0646\u06CC\u0647 \u062F\u06CC\u06AF\u0631 \u0645\u062C\u062F\u062F\u0627\u064B \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.`,
          code: "RATE_LIMIT_EXCEEDED",
          retryAfter: retryAfterSeconds
        });
      }
      next();
    } catch (err) {
      console.error("[RateLimit Middleware Error]", err);
      next();
    }
  };
}

// src/data/pricingPlans.ts
var PRICING_PLANS = [
  {
    id: "monthly",
    billingType: "subscription",
    title: "\u0627\u0634\u062A\u0631\u0627\u06A9 \u06F1 \u0645\u0627\u0647\u0647",
    subtitle: "\u0622\u0632\u0645\u0627\u06CC\u0634\u06CC \u0648 \u0622\u0645\u0627\u062F\u06AF\u06CC \u0627\u0645\u062A\u062D\u0627\u0646 \u0645\u0627\u0647\u0627\u0646\u0647",
    badge: "\u0634\u0631\u0648\u0639 \u0633\u0631\u06CC\u0639",
    priceToman: 19e4,
    priceRial: 19e5,
    originalPriceToman: 24e4,
    monthlyEquivalentToman: 19e4,
    durationDays: 30,
    isPopular: false,
    features: [
      "\u0628\u0627\u0632\u06AF\u0634\u0627\u06CC\u06CC \u062A\u0645\u0627\u0645\u06CC \u06F8 \u0641\u0635\u0644 \u06A9\u062A\u0627\u0628 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646",
      "\u062F\u0633\u062A\u0631\u0633\u06CC \u06A9\u0627\u0645\u0644 \u0628\u0647 \u0641\u0635\u0644\u200C\u0647\u0627\u06CC \u06F3 \u062A\u0627 \u06F8 (\u06A9\u0633\u0631\u060C \u0636\u0631\u0628\u060C \u0645\u0633\u0627\u062D\u062A\u060C \u062C\u0645\u0639 \u062A\u06A9\u0646\u06CC\u06A9\u06CC)",
      "\u067E\u0631\u0633\u0634 \u0648 \u067E\u0627\u0633\u062E \u0646\u0627\u0645\u062D\u062F\u0648\u062F \u0628\u0627 \u0645\u0639\u0644\u0645 \u0647\u0648\u0634\u0645\u0646\u062F (\u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627)",
      "\u0627\u0633\u06A9\u0646 \u0648 \u062A\u062D\u0644\u06CC\u0644 \u0646\u0627\u0645\u062D\u062F\u0648\u062F \u0639\u06A9\u0633 \u062A\u06A9\u0627\u0644\u06CC\u0641 \u0648 \u062F\u0633\u062A\u200C\u0646\u0648\u06CC\u0633",
      "\u062F\u0633\u062A\u0631\u0633\u06CC \u0628\u0647 \u062A\u0645\u0627\u0645\u06CC \u0628\u0627\u0632\u06CC\u200C\u0647\u0627\u06CC \u062A\u0639\u0627\u0645\u0644\u06CC \u0648 \u0622\u0632\u0645\u0648\u0646\u200C\u0647\u0627\u06CC \u0647\u0648\u0634\u0645\u0646\u062F",
      "\u06A9\u0627\u0631\u0646\u0627\u0645\u0647 \u062A\u062D\u0644\u06CC\u0644\u06CC \u0648 \u062B\u0628\u062A \u0627\u0634\u062A\u0628\u0627\u0647\u0627\u062A \u062F\u0631 \u062F\u0641\u062A\u0631\u0686\u0647 \u0647\u0648\u0634\u0645\u0646\u062F"
    ],
    ctaText: "\u0627\u0646\u062A\u062E\u0627\u0628 \u067E\u0644\u0646 \u06F1 \u0645\u0627\u0647\u0647",
    skuBazaar: "ir.ostaddana.sub.monthly_30d",
    skuMyket: "ostaddana.sub.monthly",
    zarinpalSku: "zp_sub_monthly_190k"
  },
  {
    id: "quarterly",
    billingType: "subscription",
    title: "\u0627\u0634\u062A\u0631\u0627\u06A9 \u06F3 \u0645\u0627\u0647\u0647",
    subtitle: "\u067E\u06A9\u06CC\u062C \u06CC\u06A9 \u0641\u0635\u0644 \u062A\u062D\u0635\u06CC\u0644\u06CC (\u062A\u0631\u0645)",
    badge: "\u0627\u0642\u062A\u0635\u0627\u062F\u06CC \u0648 \u0645\u062D\u0628\u0648\u0628 \u2B50\uFE0F",
    priceToman: 48e4,
    priceRial: 48e5,
    originalPriceToman: 57e4,
    monthlyEquivalentToman: 16e4,
    durationDays: 90,
    isPopular: false,
    features: [
      "\u062A\u0645\u0627\u0645 \u0627\u0645\u06A9\u0627\u0646\u0627\u062A \u0627\u0634\u062A\u0631\u0627\u06A9 \u06F1 \u0645\u0627\u0647\u0647 \u0628\u0627 \u06F1\u06F5\u066A \u062A\u062E\u0641\u06CC\u0641 \u0648\u06CC\u0698\u0647",
      "\u0645\u0639\u0627\u062F\u0644 \u0641\u0642\u0637 \u06F1\u06F6\u06F0,\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u062F\u0631 \u0647\u0631 \u0645\u0627\u0647",
      "\u067E\u0648\u0634\u0634 \u06A9\u0627\u0645\u0644 \u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0646\u0648\u0628\u062A \u0627\u0648\u0644 \u06CC\u0627 \u0646\u0648\u0628\u062A \u062F\u0648\u0645 \u0645\u062F\u0627\u0631\u0633",
      "\u062A\u062D\u0644\u06CC\u0644 \u062C\u0627\u0645\u0639 \u0646\u0642\u0627\u0637 \u0636\u0639\u0641 \u0648 \u0642\u0648\u062A \u062F\u0631 \u06A9\u0627\u0631\u0646\u0627\u0645\u0647 \u0627\u0648\u0644\u06CC\u0627",
      "\u0631\u0641\u0639 \u0627\u0634\u06A9\u0627\u0644 \u0646\u0627\u0645\u062D\u062F\u0648\u062F \u0627\u0634\u062A\u0628\u0627\u0647\u0627\u062A \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632",
      "\u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0622\u0645\u0648\u0632\u0634\u06CC \u062F\u0631 \u0637\u0648\u0644 \u06F3 \u0645\u0627\u0647"
    ],
    ctaText: "\u0627\u0646\u062A\u062E\u0627\u0628 \u067E\u0644\u0646 \u06F3 \u0645\u0627\u0647\u0647",
    skuBazaar: "ir.ostaddana.sub.quarterly_90d",
    skuMyket: "ostaddana.sub.quarterly",
    zarinpalSku: "zp_sub_quarterly_480k"
  },
  {
    id: "yearly",
    billingType: "subscription",
    title: "\u0627\u0634\u062A\u0631\u0627\u06A9 \u0637\u0644\u0627\u06CC\u06CC \u06F1 \u0633\u0627\u0644\u0647",
    subtitle: "\u0647\u0645\u06CC\u0627\u0631 \u06A9\u0644 \u0633\u0627\u0644 \u062A\u062D\u0635\u06CC\u0644\u06CC (\u0645\u0647\u0631 \u062A\u0627 \u062E\u0631\u062F\u0627\u062F + \u062A\u0627\u0628\u0633\u062A\u0627\u0646)",
    badge: "\u{1F525} \u067E\u0631\u0641\u0631\u0648\u0634\u200C\u062A\u0631\u06CC\u0646 (\u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0648\u06CC\u0698\u0647)",
    priceToman: 99e4,
    priceRial: 99e5,
    originalPriceToman: 228e4,
    monthlyEquivalentToman: 82500,
    durationDays: 365,
    isPopular: true,
    features: [
      "\u0628\u06CC\u0634 \u0627\u0632 \u06F5\u06F5\u066A \u062A\u062E\u0641\u06CC\u0641 \u0634\u06AF\u0641\u062A\u200C\u0627\u0646\u06AF\u06CC\u0632 (\u0641\u0642\u0637 \u06F8\u06F2,\u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u062F\u0631 \u0645\u0627\u0647!)",
      "\u062F\u0633\u062A\u0631\u0633\u06CC \u0646\u0627\u0645\u062D\u062F\u0648\u062F \u06F3\u06F6\u06F5 \u0631\u0648\u0632\u0647 \u062A\u0627 \u067E\u0627\u06CC\u0627\u0646 \u0633\u0627\u0644 \u062A\u062D\u0635\u06CC\u0644\u06CC \u0648 \u0645\u0631\u0648\u0631 \u062A\u0627\u0628\u0633\u062A\u0627\u0646\u06CC",
      "\u06A9\u0645\u062A\u0631 \u0627\u0632 \u0647\u0632\u06CC\u0646\u0647 \u062E\u0631\u06CC\u062F \u06F2 \u062C\u0644\u062F \u06A9\u062A\u0627\u0628 \u06A9\u0645\u06A9\u200C\u0622\u0645\u0648\u0632\u0634\u06CC \u06A9\u0627\u063A\u0630\u06CC",
      "\u0645\u0639\u0644\u0645 \u062E\u0635\u0648\u0635\u06CC \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC \u06F2\u06F4 \u0633\u0627\u0639\u062A\u0647 \u062F\u0631 \u062E\u0627\u0646\u0647",
      "\u062A\u0648\u0644\u06CC\u062F \u0628\u06CC\u200C\u0646\u0647\u0627\u06CC\u062A \u0622\u0632\u0645\u0648\u0646 \u0634\u0628\u06CC\u0647\u200C\u0633\u0627\u0632 \u0627\u0645\u062A\u062D\u0627\u0646\u0627\u062A \u0646\u0647\u0627\u06CC\u06CC \u0628\u0627 \u067E\u0627\u0633\u062E \u062A\u0634\u0631\u06CC\u062D\u06CC",
      "\u0627\u0645\u06A9\u0627\u0646 \u062E\u0631\u0648\u062C\u06CC \u06AF\u0632\u0627\u0631\u0634 \u067E\u06CC\u0634\u0631\u0641\u062A \u062A\u062D\u0644\u06CC\u0644\u06CC \u062C\u0647\u062A \u0627\u0631\u0627\u0626\u0647 \u0628\u0647 \u0645\u0639\u0644\u0645 \u0645\u062F\u0631\u0633\u0647",
      "\u0627\u0648\u0644\u0648\u06CC\u062A \u067E\u0627\u0633\u062E\u06AF\u0648\u06CC\u06CC \u0648 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0627\u062E\u062A\u0635\u0627\u0635\u06CC \u0648\u0627\u0644\u062F\u06CC\u0646"
    ],
    ctaText: "\u062E\u0631\u06CC\u062F \u0627\u0634\u062A\u0631\u0627\u06A9 \u0637\u0644\u0627\u06CC\u06CC \u0633\u0627\u0644\u0627\u0646\u0647",
    skuBazaar: "ir.ostaddana.sub.yearly_365d",
    skuMyket: "ostaddana.sub.yearly",
    zarinpalSku: "zp_sub_yearly_990k"
  },
  {
    id: "ai_pack_20",
    billingType: "consumable",
    creditsCount: 20,
    title: "\u0628\u0633\u062A\u0647 \u06F2\u06F0 \u0633\u0648\u0627\u0644 \u0627\u0642\u062A\u0635\u0627\u062F\u06CC",
    subtitle: "\u0634\u0631\u0648\u0639 \u06A9\u0645\u200C\u0647\u0632\u06CC\u0646\u0647 \u0628\u062F\u0648\u0646 \u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627",
    badge: "\u0628\u0633\u062A\u0647 \u0633\u0628\u06A9",
    priceToman: 45e3,
    priceRial: 45e4,
    originalPriceToman: 6e4,
    features: [
      "\u06F2\u06F0 \u0627\u0639\u062A\u0628\u0627\u0631 \u067E\u0631\u0633\u0634 \u062A\u0634\u0631\u06CC\u062D\u06CC \u06CC\u0627 \u0627\u0633\u06A9\u0646 \u0639\u06A9\u0633 \u0627\u0632 \u062A\u06A9\u0627\u0644\u06CC\u0641",
      "\u0628\u062F\u0648\u0646 \u0645\u062D\u062F\u0648\u062F\u06CC\u062A \u0632\u0645\u0627\u0646\u06CC \u0648 \u0628\u062F\u0648\u0646 \u0627\u0646\u0642\u0636\u0627",
      "\u0645\u0646\u0627\u0633\u0628 \u0648\u0627\u0644\u062F\u06CC\u0646\u06CC \u06A9\u0647 \u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0646\u062F \u0628\u0627 \u0647\u0632\u06CC\u0646\u0647 \u06A9\u0645 \u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646\u0646\u062F"
    ],
    ctaText: "\u062E\u0631\u06CC\u062F \u0628\u0633\u062A\u0647 \u06F2\u06F0 \u0633\u0648\u0627\u0644\u06CC",
    skuBazaar: "ir.ostaddana.pack.ai20",
    skuMyket: "ostaddana.pack.ai20",
    zarinpalSku: "zp_pack_ai20"
  },
  {
    id: "ai_pack_50",
    billingType: "consumable",
    creditsCount: 50,
    title: "\u0628\u0633\u062A\u0647 \u06F5\u06F0 \u0633\u0648\u0627\u0644 \u0627\u0636\u0627\u0641\u0647 \u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627",
    subtitle: "\u0627\u0639\u062A\u0628\u0627\u0631 \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC \u0628\u062F\u0648\u0646 \u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627",
    badge: "\u0645\u062D\u0628\u0648\u0628\u200C\u062A\u0631\u06CC\u0646 \u0628\u0633\u062A\u0647 \u0633\u0648\u0627\u0644",
    priceToman: 95e3,
    priceRial: 95e4,
    originalPriceToman: 12e4,
    features: [
      "\u06F5\u06F0 \u0627\u0639\u062A\u0628\u0627\u0631 \u067E\u0631\u0633\u0634 \u062A\u0634\u0631\u06CC\u062D\u06CC \u06CC\u0627 \u0627\u0633\u06A9\u0646 \u0639\u06A9\u0633 \u0627\u0632 \u062A\u06A9\u0627\u0644\u06CC\u0641",
      "\u0628\u062F\u0648\u0646 \u0645\u062D\u062F\u0648\u062F\u06CC\u062A \u0632\u0645\u0627\u0646\u06CC \u0648 \u0628\u062F\u0648\u0646 \u0627\u0646\u0642\u0636\u0627 (\u062A\u0627 \u0622\u062E\u0631\u06CC\u0646 \u0633\u0648\u0627\u0644 \u0628\u0627\u0642\u06CC \u0645\u06CC\u200C\u0645\u0627\u0646\u062F)",
      "\u0645\u0646\u0627\u0633\u0628 \u062D\u0644 \u062A\u0645\u0631\u06CC\u0646\u200C\u0647\u0627\u06CC \u0633\u062E\u062A \u0631\u0648\u0632\u0627\u0646\u0647 \u0648 \u0634\u0628 \u0627\u0645\u062A\u062D\u0627\u0646",
      "\u0642\u0627\u0628\u0644 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0647\u0645\u0632\u0645\u0627\u0646 \u0628\u0627 \u0633\u0647\u0645\u06CC\u0647 \u0631\u0627\u06CC\u06AF\u0627\u0646 \u0631\u0648\u0632\u0627\u0646\u0647"
    ],
    ctaText: "\u062E\u0631\u06CC\u062F \u0628\u0633\u062A\u0647 \u06F5\u06F0 \u0633\u0648\u0627\u0644\u06CC",
    skuBazaar: "ir.ostaddana.pack.ai50",
    skuMyket: "ostaddana.pack.ai50",
    zarinpalSku: "zp_pack_ai50"
  },
  {
    id: "ai_pack_150",
    billingType: "consumable",
    creditsCount: 150,
    title: "\u0628\u0633\u062A\u0647 \u06F1\u06F5\u06F0 \u0633\u0648\u0627\u0644 \u0646\u06CC\u0645\u200C\u0633\u0627\u0644",
    subtitle: "\u0628\u0647\u200C\u0635\u0631\u0641\u0647\u200C\u062A\u0631\u06CC\u0646 \u0628\u0633\u062A\u0647 \u0634\u0627\u0631\u0698 \u0627\u0639\u062A\u0628\u0627\u0631\u06CC",
    badge: "\u06F3\u06F5\u066A \u0628\u0647\u200C\u0635\u0631\u0641\u0647\u200C\u062A\u0631",
    priceToman: 225e3,
    priceRial: 225e4,
    originalPriceToman: 34e4,
    features: [
      "\u06F1\u06F5\u06F0 \u0627\u0639\u062A\u0628\u0627\u0631 \u067E\u0631\u0633\u0634 \u0633\u0642\u0631\u0627\u0637\u06CC \u0648 \u0627\u0633\u06A9\u0646 \u062F\u0648\u0631\u0628\u06CC\u0646 \u0628\u062F\u0648\u0646 \u062A\u0627\u0631\u06CC\u062E \u0627\u0646\u0642\u0636\u0627",
      "\u0641\u0642\u0637 \u06F1,\u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0628\u0631\u0627\u06CC \u0647\u0631 \u0631\u0641\u0639 \u0627\u0634\u06A9\u0627\u0644 \u06A9\u0627\u0645\u0644 \u0628\u0627 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u0642\u062F\u0645\u200C\u0628\u0647\u200C\u0642\u062F\u0645",
      "\u0645\u0646\u0627\u0633\u0628 \u062E\u0627\u0646\u0648\u0627\u062F\u0647\u200C\u0647\u0627\u06CC\u06CC \u06A9\u0647 \u0628\u0647 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0641\u0635\u0644\u200C\u0647\u0627 \u0646\u06CC\u0627\u0632 \u0646\u062F\u0627\u0631\u0646\u062F"
    ],
    ctaText: "\u062E\u0631\u06CC\u062F \u0628\u0633\u062A\u0647 \u06F1\u06F5\u06F0 \u0633\u0648\u0627\u0644\u06CC",
    skuBazaar: "ir.ostaddana.pack.ai150",
    skuMyket: "ostaddana.pack.ai150",
    zarinpalSku: "zp_pack_ai150"
  }
];
var DISCOUNT_COUPONS = {
  BAZAAR: { percent: 20, label: "\u062A\u062E\u0641\u06CC\u0641 \u0648\u06CC\u0698\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u06A9\u0627\u0641\u0647 \u0628\u0627\u0632\u0627\u0631" },
  MYKET: { percent: 20, label: "\u062A\u062E\u0641\u06CC\u0641 \u0648\u06CC\u0698\u0647 \u06A9\u0627\u0631\u0628\u0631\u0627\u0646 \u0645\u0627\u06CC\u06A9\u062A" },
  OSTAD: { percent: 25, label: "\u0647\u062F\u06CC\u0647 \u0648\u06CC\u0698\u0647 \u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627" },
  MATH20: { percent: 20, label: "\u062A\u062E\u0641\u06CC\u0641 \u062A\u0644\u0627\u0634 \u0648 \u0646\u0645\u0631\u0647 \u06F2\u06F0" },
  NOROOZ: { percent: 30, label: "\u062C\u0634\u0646\u0648\u0627\u0631\u0647 \u0639\u06CC\u062F\u0627\u0646\u0647" },
  GOLDEN: { percent: 35, label: "\u062A\u062E\u0641\u06CC\u0641 \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u0645\u0645\u062A\u0627\u0632" }
};
function findPricingPlanById(planId) {
  return PRICING_PLANS.find((p) => p.id === planId);
}
function findPricingPlanBySku(sku) {
  const clean = sku.trim();
  return PRICING_PLANS.find(
    (p) => p.skuBazaar === clean || p.skuMyket === clean || p.zarinpalSku === clean || p.id === clean
  );
}

// src/utils/subscriptionManager.ts
var FREE_DAILY_AI_LIMIT = 7;
function getTodayDateString() {
  const now = /* @__PURE__ */ new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function isUserVip(profile) {
  if (!profile || !profile.subscription) return false;
  if (!profile.subscription.isVip) return false;
  if (profile.subscription.expiresAt) {
    const expires = new Date(profile.subscription.expiresAt).getTime();
    if (Date.now() > expires) {
      return false;
    }
  }
  return true;
}
function checkAiQuota(profile) {
  const vip = isUserVip(profile);
  if (vip) {
    return {
      allowed: true,
      remainingDaily: 999,
      extraQuestions: 999,
      totalAvailable: 999,
      isVip: true,
      dailyUsed: 0
    };
  }
  const today = getTodayDateString();
  const sub = profile?.subscription;
  const dailyUsed = sub && sub.lastAiDate === today ? sub.dailyAiUsed || 0 : 0;
  const extraQuestions = sub?.extraAiQuestions || 0;
  const remainingDaily = Math.max(0, FREE_DAILY_AI_LIMIT - dailyUsed);
  const totalAvailable = remainingDaily + extraQuestions;
  return {
    allowed: totalAvailable > 0,
    remainingDaily,
    extraQuestions,
    totalAvailable,
    isVip: false,
    dailyUsed
  };
}
function consumeAiQuota(profile) {
  const safeProfile = profile || {
    name: "\u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632",
    avatar: "fox",
    stars: 0,
    xp: 0,
    level: 1,
    streakDays: 1,
    solvedCount: 0,
    scannedImagesCount: 0,
    unlockedBadges: [],
    chapterMastery: { patterns: 0, place_value: 0, fractions: 0, multiplication_division: 0, perimeter_area: 0, regrouping: 0, statistics: 0, advanced_multiplication: 0 },
    history: []
  };
  if (isUserVip(safeProfile)) {
    return safeProfile;
  }
  const today = getTodayDateString();
  const currentSub = safeProfile.subscription || {
    plan: "free",
    isVip: false,
    expiresAt: null,
    extraAiQuestions: 0,
    dailyAiUsed: 0,
    lastAiDate: today
  };
  const isToday = currentSub.lastAiDate === today;
  const currentDailyUsed = isToday ? currentSub.dailyAiUsed || 0 : 0;
  let newDailyUsed = currentDailyUsed;
  let newExtraQuestions = currentSub.extraAiQuestions || 0;
  if (currentDailyUsed < FREE_DAILY_AI_LIMIT) {
    newDailyUsed += 1;
  } else if (newExtraQuestions > 0) {
    newExtraQuestions -= 1;
  }
  const updatedSub = {
    ...currentSub,
    dailyAiUsed: newDailyUsed,
    lastAiDate: today,
    extraAiQuestions: newExtraQuestions
  };
  return {
    ...safeProfile,
    subscription: updatedSub
  };
}
function activatePlan(profile, planId = "yearly") {
  const safeProfile = profile || {
    name: "\u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632",
    avatar: "fox",
    stars: 0,
    xp: 0,
    level: 1,
    streakDays: 1,
    solvedCount: 0,
    scannedImagesCount: 0,
    unlockedBadges: [],
    chapterMastery: { patterns: 0, place_value: 0, fractions: 0, multiplication_division: 0, perimeter_area: 0, regrouping: 0, statistics: 0, advanced_multiplication: 0 },
    history: []
  };
  const currentSub = safeProfile.subscription;
  const now = /* @__PURE__ */ new Date();
  const today = getTodayDateString();
  const plan = PRICING_PLANS.find((p) => p.id === planId);
  if (plan?.billingType === "consumable" || planId.startsWith("ai_pack_")) {
    const addedCredits = plan?.creditsCount || 50;
    const updatedSub = {
      plan: currentSub?.plan || "free",
      isVip: currentSub?.isVip || false,
      expiresAt: currentSub?.expiresAt || null,
      extraAiQuestions: (currentSub?.extraAiQuestions || 0) + addedCredits,
      dailyAiUsed: currentSub?.dailyAiUsed || 0,
      lastAiDate: currentSub?.lastAiDate || today
    };
    return { ...safeProfile, subscription: updatedSub };
  }
  const durationDays = plan?.durationDays || 30;
  let baseTime = now.getTime();
  if (currentSub?.isVip && currentSub.expiresAt) {
    const currentExp = new Date(currentSub.expiresAt).getTime();
    if (currentExp > baseTime) {
      baseTime = currentExp;
    }
  }
  const newExpiresAt = new Date(baseTime + durationDays * 24 * 60 * 60 * 1e3).toISOString();
  const newSub = {
    plan: planId,
    isVip: true,
    expiresAt: newExpiresAt,
    startDate: now.toISOString(),
    extraAiQuestions: currentSub?.extraAiQuestions || 0,
    dailyAiUsed: 0,
    lastAiDate: today
  };
  return {
    ...safeProfile,
    subscription: newSub
  };
}

// src/server/authMiddleware.ts
var import_crypto = __toESM(require("crypto"), 1);

// src/services/userStore.ts
function maskPhoneNumber(phone) {
  if (!phone || phone.length < 11) return "\u06F0\u06F9***";
  return phone.slice(0, 4) + "***" + phone.slice(phone.length - 4);
}
var MemoryOrKvUserStore = class {
  constructor() {
    this.inMemoryDb = /* @__PURE__ */ new Map();
  }
  // در صورت استقرار روی Vercel با KV یا Redis
  isKvAvailable() {
    return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
  }
  async getProfile(userId) {
    const cleanId = userId.trim();
    if (this.isKvAvailable()) {
      try {
        const res = await fetch(`${process.env.KV_REST_API_URL}/get/user:profile:${cleanId}`, {
          headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.result) {
            return typeof data.result === "string" ? JSON.parse(data.result) : data.result;
          }
        }
      } catch (err) {
        console.warn("[Vercel KV] Error fetching profile, falling back to memory:", err);
      }
    }
    return this.inMemoryDb.get(cleanId) || null;
  }
  async saveProfile(profile) {
    const cleanId = profile.userId.trim();
    profile.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    profile.serverVersion = (profile.serverVersion || 0) + 1;
    if (this.isKvAvailable()) {
      try {
        await fetch(`${process.env.KV_REST_API_URL}/set/user:profile:${cleanId}`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify(profile)
        });
      } catch (err) {
        console.warn("[Vercel KV] Error saving profile, falling back to memory:", err);
      }
    }
    this.inMemoryDb.set(cleanId, profile);
  }
  async deleteProfile(userId) {
    const cleanId = userId.trim();
    if (this.isKvAvailable()) {
      try {
        await fetch(`${process.env.KV_REST_API_URL}/del/user:profile:${cleanId}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` }
        });
      } catch (err) {
        console.warn("[Vercel KV] Error deleting profile:", err);
      }
    }
    return this.inMemoryDb.delete(cleanId);
  }
  /**
   * الگوریتم هوشمند حل تعارض همگام‌سازی (Two-Way Smart Sync)
   */
  async syncProgress(userId, clientProfile) {
    const existing = await this.getProfile(userId);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    if (!existing) {
      const safeInitialSub = {
        plan: "free",
        isVip: false,
        expiresAt: null,
        extraAiQuestions: 0,
        dailyAiUsed: Math.max(0, Math.min(7, clientProfile.subscription?.dailyAiUsed || 0)),
        lastAiDate: clientProfile.subscription?.lastAiDate || nowIso.slice(0, 10)
      };
      const newStored = {
        ...clientProfile,
        subscription: safeInitialSub,
        userId,
        hashedPhone: maskPhoneNumber(clientProfile.phoneNumber || userId),
        createdAt: nowIso,
        updatedAt: nowIso,
        serverVersion: 0
      };
      await this.saveProfile(newStored);
      return { mergedProfile: newStored, conflictResolved: false };
    }
    const mergedStars = Math.max(existing.stars || 0, clientProfile.stars || 0);
    const mergedXp = Math.max(existing.xp || 0, clientProfile.xp || 0);
    const mergedLevel = Math.max(existing.level || 1, clientProfile.level || 1);
    const mergedSolved = Math.max(existing.solvedCount || 0, clientProfile.solvedCount || 0);
    const mergedScanned = Math.max(existing.scannedImagesCount || 0, clientProfile.scannedImagesCount || 0);
    const mergedStreak = Math.max(existing.streakDays || 1, clientProfile.streakDays || 1);
    const badgeSet = /* @__PURE__ */ new Set([
      ...existing.unlockedBadges || [],
      ...clientProfile.unlockedBadges || []
    ]);
    const mergedBadges = Array.from(badgeSet);
    const mergedMastery = { ...existing.chapterMastery || {} };
    if (clientProfile.chapterMastery) {
      for (const [chId, val] of Object.entries(clientProfile.chapterMastery)) {
        mergedMastery[chId] = Math.max(mergedMastery[chId] || 0, val || 0);
      }
    }
    const mergedSubscription = existing.subscription || {
      plan: "free",
      isVip: false,
      expiresAt: null,
      extraAiQuestions: 0,
      dailyAiUsed: 0,
      lastAiDate: nowIso.slice(0, 10)
    };
    const mergedProfile = {
      ...existing,
      name: clientProfile.name || existing.name,
      avatar: clientProfile.avatar || existing.avatar,
      stars: mergedStars,
      xp: mergedXp,
      level: mergedLevel,
      solvedCount: mergedSolved,
      scannedImagesCount: mergedScanned,
      streakDays: mergedStreak,
      unlockedBadges: mergedBadges,
      chapterMastery: mergedMastery,
      subscription: mergedSubscription,
      updatedAt: nowIso,
      serverVersion: (existing.serverVersion || 0) + 1
    };
    await this.saveProfile(mergedProfile);
    return { mergedProfile, conflictResolved: true };
  }
};
var userStore = new MemoryOrKvUserStore();

// src/server/authMiddleware.ts
var ADMIN_SECRET = (process.env.ADMIN_SECRET || "").trim();
var SESSION_JWT_SECRET = (process.env.SESSION_JWT_SECRET || "").trim() || import_crypto.default.randomBytes(32).toString("hex");
var IS_PRODUCTION = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
var SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
var JWT_ISSUER = "ostad-dana-api";
var JWT_AUDIENCE = "ostad-dana-client";
var revokedTokenJtis = /* @__PURE__ */ new Map();
var userRevokedBeforeMs = /* @__PURE__ */ new Map();
function pruneExpiredRevocations() {
  if (revokedTokenJtis.size < 200) return;
  const nowSec = Math.floor(Date.now() / 1e3);
  for (const [jti, exp] of revokedTokenJtis.entries()) {
    if (exp < nowSec) revokedTokenJtis.delete(jti);
  }
}
var getTodayKey = () => (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
function isValidAdminSecretHeader(rawHeader) {
  if (!ADMIN_SECRET) return false;
  const raw = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader || "";
  const candidate = raw.startsWith("Bearer ") ? raw.slice(7).trim() : raw.trim();
  const a = Buffer.from(candidate);
  const b = Buffer.from(ADMIN_SECRET);
  return a.length === b.length && import_crypto.default.timingSafeEqual(a, b);
}
function signSessionToken(phone, ttlSeconds = SESSION_TTL_SECONDS) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1e3);
  const payload = Buffer.from(
    JSON.stringify({
      sub: phone,
      iss: JWT_ISSUER,
      aud: JWT_AUDIENCE,
      iat: nowSec,
      iatMs: nowMs,
      exp: nowSec + ttlSeconds,
      jti: import_crypto.default.randomUUID()
    })
  ).toString("base64url");
  const sig = import_crypto.default.createHmac("sha256", SESSION_JWT_SECRET).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${sig}`;
}
function verifySessionToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expected = import_crypto.default.createHmac("sha256", SESSION_JWT_SECRET).update(`${header}.${payload}`).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !import_crypto.default.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const nowSec = Math.floor(Date.now() / 1e3);
    if (!claims?.sub || typeof claims.exp !== "number" || typeof claims.iat !== "number" || nowSec > claims.exp) {
      return null;
    }
    if (claims.iss && claims.iss !== JWT_ISSUER) return null;
    if (claims.aud && claims.aud !== JWT_AUDIENCE) return null;
    if (claims.jti && revokedTokenJtis.has(claims.jti)) return null;
    const userCutoffMs = userRevokedBeforeMs.get(claims.sub);
    const issuedAtMs = typeof claims.iatMs === "number" ? claims.iatMs : claims.iat * 1e3;
    if (typeof userCutoffMs === "number" && issuedAtMs <= userCutoffMs) return null;
    return claims;
  } catch {
    return null;
  }
}
function revokeSessionToken(token) {
  const claims = verifySessionToken(token);
  if (!claims?.jti) return false;
  pruneExpiredRevocations();
  revokedTokenJtis.set(claims.jti, claims.exp);
  return true;
}
function revokeAllSessionsForUser(phone) {
  if (!phone) return;
  userRevokedBeforeMs.set(phone.trim(), Date.now());
}
function extractVerifiedUserFromRequest(req) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return null;
  const claims = verifySessionToken(token);
  return claims?.sub || null;
}
function requireStudentAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return res.status(401).json({ error: "\u0644\u0637\u0641\u0627\u064B \u0627\u0628\u062A\u062F\u0627 \u0628\u0627 \u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0648\u0627\u0631\u062F \u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0634\u0648\u06CC\u062F." });
  }
  const claims = verifySessionToken(token);
  if (!claims) {
    return res.status(401).json({ error: "\u0646\u0634\u0633\u062A \u06A9\u0627\u0631\u0628\u0631\u06CC \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u06CC\u0627 \u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0645\u062C\u062F\u062F\u0627\u064B \u0648\u0627\u0631\u062F \u0634\u0648\u06CC\u062F." });
  }
  req.authenticatedPhone = claims.sub;
  req.sessionToken = token;
  next();
}
function isAllowedCorsOrigin(origin) {
  if (!origin) return false;
  if (origin === "https://localhost" || origin === "capacitor://localhost") return true;
  if (process.env.APP_URL && origin === process.env.APP_URL.replace(/\/+$/, "")) return true;
  try {
    const parsed = new URL(origin);
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") return true;
    if (parsed.hostname.endsWith(".run.app") || parsed.hostname.endsWith(".vercel.app")) return true;
  } catch {
    return false;
  }
  return false;
}
async function getOrCreateStoredProfile(userId) {
  let stored = await userStore.getProfile(userId);
  if (!stored) {
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    stored = {
      userId,
      hashedPhone: maskPhoneNumber(userId),
      name: "\u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632",
      avatar: "fox",
      stars: 0,
      xp: 0,
      level: 1,
      streakDays: 1,
      solvedCount: 0,
      scannedImagesCount: 0,
      unlockedBadges: [],
      chapterMastery: {},
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      serverVersion: 1
    };
    await userStore.saveProfile(stored);
  }
  return stored;
}

// src/services/tokenManager.ts
var DAY_TTL_SECONDS = 48 * 60 * 60;
function parsePositiveInt(envVal, fallback) {
  const parsed = Number(envVal);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}
function getTokenManagerConfig() {
  return {
    freeDailyRequests: parsePositiveInt(process.env.DAILY_FREE_AI_LIMIT, FREE_DAILY_AI_LIMIT),
    vipDailyRequests: parsePositiveInt(process.env.DAILY_VIP_AI_LIMIT, 100),
    freeDailyTokens: parsePositiveInt(process.env.DAILY_FREE_AI_TOKEN_LIMIT, 35e3),
    vipDailyTokens: parsePositiveInt(process.env.DAILY_VIP_AI_TOKEN_LIMIT, 3e5),
    globalDailyRequests: parsePositiveInt(process.env.DAILY_GLOBAL_AI_REQUEST_LIMIT, 1500),
    globalDailyTokens: parsePositiveInt(process.env.DAILY_GLOBAL_AI_TOKEN_LIMIT, 2e6)
  };
}
function getTodayDateKey() {
  const now = /* @__PURE__ */ new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function getNextMidnightIso() {
  const now = /* @__PURE__ */ new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return next.toISOString();
}
function sanitizeKeySegment(raw) {
  return raw.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 64) || "anonymous";
}
var cachedKv2 = null;
var kvAttempted = false;
async function getSafeKv2() {
  if (kvAttempted) return cachedKv2;
  kvAttempted = true;
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      const kvModule = await import("@vercel/kv");
      cachedKv2 = kvModule.kv || kvModule.default?.kv || kvModule;
      return cachedKv2;
    } catch (err) {
      console.warn("[TokenManager] @vercel/kv unavailable, using memory store:", err);
    }
  }
  return null;
}
var ServerTokenManager = class {
  constructor() {
    this.memoryCounters = /* @__PURE__ */ new Map();
    this.memoryDate = getTodayDateKey();
    this.globalStats = this.createEmptyGlobalStats(getTodayDateKey());
  }
  createEmptyGlobalStats(date) {
    const cfg = getTokenManagerConfig();
    return {
      date,
      requests: 0,
      blockedRequests: 0,
      cacheHitsSaved: 0,
      promptTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      dailyGlobalRequestLimit: cfg.globalDailyRequests,
      dailyGlobalTokenLimit: cfg.globalDailyTokens,
      byProvider: {
        gemini: { requests: 0, promptTokens: 0, outputTokens: 0, totalTokens: 0 },
        groq: { requests: 0, promptTokens: 0, outputTokens: 0, totalTokens: 0 },
        deepseek: { requests: 0, promptTokens: 0, outputTokens: 0, totalTokens: 0 }
      },
      byEndpoint: {}
    };
  }
  rollDateIfNeeded() {
    const today = getTodayDateKey();
    if (this.memoryDate !== today) {
      this.memoryCounters.clear();
      this.memoryDate = today;
      this.globalStats = this.createEmptyGlobalStats(today);
    }
    return today;
  }
  async getCounter(key) {
    this.rollDateIfNeeded();
    const kv = await getSafeKv2();
    if (kv && typeof kv.get === "function") {
      try {
        const val = await kv.get(key);
        if (val !== null && val !== void 0) {
          return Number(val) || 0;
        }
      } catch (err) {
        console.warn("[TokenManager] KV get failed, reading memory:", err);
      }
    }
    return this.memoryCounters.get(key) || 0;
  }
  async incrCounter(key, amount = 1) {
    this.rollDateIfNeeded();
    const nextMem = (this.memoryCounters.get(key) || 0) + amount;
    this.memoryCounters.set(key, nextMem);
    const kv = await getSafeKv2();
    if (kv && typeof kv.incrby === "function") {
      try {
        const kvVal = await kv.incrby(key, amount);
        if (kvVal === amount && typeof kv.expire === "function") {
          await kv.expire(key, DAY_TTL_SECONDS);
        }
        return Number(kvVal) || nextMem;
      } catch (err) {
        console.warn("[TokenManager] KV incrby failed, keeping memory counter:", err);
      }
    } else if (kv && typeof kv.incr === "function" && amount === 1) {
      try {
        const kvVal = await kv.incr(key);
        if (kvVal === 1 && typeof kv.expire === "function") {
          await kv.expire(key, DAY_TTL_SECONDS);
        }
        return Number(kvVal) || nextMem;
      } catch (err) {
        console.warn("[TokenManager] KV incr failed, keeping memory counter:", err);
      }
    }
    return nextMem;
  }
  /**
   * استخراج امن شناسه تاییدشده کاربر (فقط از JWT معتبر) و IP جهت جلوگیری از جعل هویت و سرقت سهمیه VIP
   */
  resolveIdentity(req) {
    const forwarded = req.headers["x-forwarded-for"];
    const rawIp = Array.isArray(forwarded) ? forwarded[0] : typeof forwarded === "string" ? forwarded.split(",")[0] : req.socket?.remoteAddress || "unknown_ip";
    const cleanIp = sanitizeKeySegment(String(rawIp).trim());
    const verifiedUser = extractVerifiedUserFromRequest(req);
    const cleanUser = verifiedUser ? sanitizeKeySegment(verifiedUser) : null;
    const trackingKeys = cleanUser ? [`u_${cleanUser}`, `ip_${cleanIp}`] : [`ip_${cleanIp}`];
    const maskedKey = cleanUser ? `u_${cleanUser.slice(0, 4)}***${cleanUser.slice(-4)}` : `ip_${cleanIp.slice(0, 12)}`;
    return {
      userId: cleanUser,
      ip: cleanIp,
      trackingKeys,
      primaryKey: trackingKeys[0],
      maskedKey
    };
  }
  /**
   * بررسی سهمیه بدون افزایش شمارنده (برای نمایش وضعیت به کاربر یا کنترل پیش‌زمینه)
   */
  async getQuotaStatus(identity, profile) {
    const today = this.rollDateIfNeeded();
    const cfg = getTokenManagerConfig();
    const vip = isUserVip(profile);
    const extraPack = !vip ? Math.max(0, profile?.subscription?.extraAiQuestions || 0) : 0;
    const dailyLimit = vip ? cfg.vipDailyRequests : cfg.freeDailyRequests + extraPack;
    const tokenLimit = vip ? cfg.vipDailyTokens : cfg.freeDailyTokens;
    const reqCounts = await Promise.all(
      identity.trackingKeys.map((k) => this.getCounter(`tm:req:${today}:${k}`))
    );
    const tokCounts = await Promise.all(
      identity.trackingKeys.map((k) => this.getCounter(`tm:tok:${today}:${k}`))
    );
    const requestsUsed = Math.max(0, ...reqCounts);
    const tokensUsedToday = Math.max(0, ...tokCounts);
    const globalReqs = await this.getCounter(`tm:global:req:${today}`);
    const globalToks = await this.getCounter(`tm:global:tok:${today}`);
    const resetAtIso = getNextMidnightIso();
    if (globalReqs >= cfg.globalDailyRequests || globalToks >= cfg.globalDailyTokens) {
      return {
        allowed: false,
        reason: "GLOBAL_DAILY_BUDGET_LIMIT",
        message: "\u0638\u0631\u0641\u06CC\u062A \u0633\u0631\u0648\u0631 \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC \u0628\u0631\u0627\u06CC \u0627\u0645\u0631\u0648\u0632 \u0628\u0647 \u0633\u0642\u0641 \u0627\u06CC\u0645\u0646 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0641\u0631\u062F\u0627 \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.",
        isVip: vip,
        dailyLimit,
        requestsUsed,
        remainingRequests: 0,
        tokensUsedToday,
        tokenLimit,
        resetAtIso
      };
    }
    if (requestsUsed >= dailyLimit) {
      return {
        allowed: false,
        reason: "USER_DAILY_REQUEST_LIMIT",
        message: vip ? `\u0633\u0642\u0641 \u0645\u0646\u0635\u0641\u0627\u0646\u0647 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 (${dailyLimit} \u062F\u0631\u062E\u0648\u0627\u0633\u062A) \u0628\u0631\u0627\u06CC \u0627\u0645\u0631\u0648\u0632 \u062A\u06A9\u0645\u06CC\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0641\u0631\u062F\u0627 \u062F\u0648\u0628\u0627\u0631\u0647 \u0622\u0645\u0627\u062F\u0647 \u067E\u0627\u0633\u062E\u06AF\u0648\u06CC\u06CC \u0647\u0633\u062A\u06CC\u0645.` : `\u0633\u0647\u0645\u06CC\u0647 ${dailyLimit} \u062F\u0631\u062E\u0648\u0627\u0633\u062A \u0631\u0627\u06CC\u06AF\u0627\u0646 \u0627\u0645\u0631\u0648\u0632 \u0628\u0647 \u067E\u0627\u06CC\u0627\u0646 \u0631\u0633\u06CC\u062F! \u{1F31F} \u0641\u0631\u062F\u0627 \u0633\u0627\u0639\u062A \u06F0\u06F0:\u06F0\u06F0 \u062F\u0648\u0628\u0627\u0631\u0647 \u0634\u0627\u0631\u0698 \u0645\u06CC\u200C\u0634\u0648\u062F \u06CC\u0627 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u0627\u0632 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0637\u0644\u0627\u06CC\u06CC \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u062F.`,
        isVip: vip,
        dailyLimit,
        requestsUsed,
        remainingRequests: 0,
        tokensUsedToday,
        tokenLimit,
        resetAtIso
      };
    }
    if (tokensUsedToday >= tokenLimit) {
      return {
        allowed: false,
        reason: "USER_DAILY_TOKEN_LIMIT",
        message: "\u0633\u0642\u0641 \u0645\u0635\u0631\u0641 \u062A\u0648\u06A9\u0646 \u0645\u062C\u0627\u0632 \u0627\u0645\u0631\u0648\u0632 \u0634\u0645\u0627 \u067E\u0631 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0641\u0631\u062F\u0627 \u0627\u062F\u0627\u0645\u0647 \u062F\u0647\u06CC\u062F.",
        isVip: vip,
        dailyLimit,
        requestsUsed,
        remainingRequests: 0,
        tokensUsedToday,
        tokenLimit,
        resetAtIso
      };
    }
    return {
      allowed: true,
      isVip: vip,
      dailyLimit,
      requestsUsed,
      remainingRequests: Math.max(0, dailyLimit - requestsUsed),
      tokensUsedToday,
      tokenLimit,
      resetAtIso
    };
  }
  /**
   * بررسی و رزرو یک درخواست پیش از فراخوانی API مدل‌های هوش مصنوعی (Gemini/Groq/DeepSeek)
   */
  async checkAndConsumeRequest(identity, profile, endpoint) {
    const status = await this.getQuotaStatus(identity, profile);
    if (!status.allowed) {
      this.globalStats.blockedRequests += 1;
      console.warn(
        `[TokenManager] Blocked ${endpoint} for ${identity.maskedKey} reason=${status.reason} (${status.requestsUsed}/${status.dailyLimit} reqs, ${status.tokensUsedToday} toks)`
      );
      return status;
    }
    const today = this.rollDateIfNeeded();
    await Promise.all([
      ...identity.trackingKeys.map((k) => this.incrCounter(`tm:req:${today}:${k}`, 1)),
      this.incrCounter(`tm:global:req:${today}`, 1)
    ]);
    const newUsed = status.requestsUsed + 1;
    return {
      ...status,
      requestsUsed: newUsed,
      remainingRequests: Math.max(0, status.dailyLimit - newUsed)
    };
  }
  /**
   * بررسی سریع بودجه کلی سرور برای کارهای پس‌زمینه (مثل نکته روز یا رشد خودکار بانک)
   */
  async isGlobalBudgetAvailable() {
    const today = this.rollDateIfNeeded();
    const cfg = getTokenManagerConfig();
    const [globalReqs, globalToks] = await Promise.all([
      this.getCounter(`tm:global:req:${today}`),
      this.getCounter(`tm:global:tok:${today}`)
    ]);
    return globalReqs < cfg.globalDailyRequests && globalToks < cfg.globalDailyTokens;
  }
  /**
   * ثبت پاسخ کش‌شده یا آفلاین که بدون تماس با API گوگل/گراک صرفه‌جویی شده است
   */
  recordCacheHitSaved(endpoint) {
    this.rollDateIfNeeded();
    this.globalStats.cacheHitsSaved += 1;
    console.info(`[TokenManager] Zero-token fast path used for ${endpoint} (savedToday=${this.globalStats.cacheHitsSaved})`);
  }
  /**
   * ثبت دقیق توکن‌های مصرف‌شده بر اساس پاسخ واقعی مدل (Gemini usageMetadata یا Groq/DeepSeek usage)
   */
  async recordUsage(params) {
    const today = this.rollDateIfNeeded();
    const promptTokens = Math.max(0, Math.floor(params.promptTokens || 0));
    const outputTokens = Math.max(0, Math.floor(params.outputTokens || 0));
    const totalTokens = Math.max(promptTokens + outputTokens, Math.floor(params.totalTokens || 0));
    this.globalStats.requests += 1;
    this.globalStats.promptTokens += promptTokens;
    this.globalStats.outputTokens += outputTokens;
    this.globalStats.totalTokens += totalTokens;
    const pBucket = this.globalStats.byProvider[params.provider];
    if (pBucket) {
      pBucket.requests += 1;
      pBucket.promptTokens += promptTokens;
      pBucket.outputTokens += outputTokens;
      pBucket.totalTokens += totalTokens;
    }
    const eBucket = this.globalStats.byEndpoint[params.endpoint] || {
      requests: 0,
      promptTokens: 0,
      outputTokens: 0,
      totalTokens: 0
    };
    eBucket.requests += 1;
    eBucket.promptTokens += promptTokens;
    eBucket.outputTokens += outputTokens;
    eBucket.totalTokens += totalTokens;
    this.globalStats.byEndpoint[params.endpoint] = eBucket;
    if (totalTokens > 0) {
      const ops = [this.incrCounter(`tm:global:tok:${today}`, totalTokens)];
      if (params.identity) {
        for (const k of params.identity.trackingKeys) {
          ops.push(this.incrCounter(`tm:tok:${today}:${k}`, totalTokens));
        }
      }
      await Promise.all(ops);
    }
    console.info(
      `[TokenManager] provider=${params.provider} model=${params.model || "default"} endpoint=${params.endpoint} in=${promptTokens} out=${outputTokens} total=${totalTokens} | dailyGlobal=${this.globalStats.totalTokens} toks (${this.globalStats.requests} calls)`
    );
  }
  /**
   * دریافت آمار کلی امروز برای داشبورد ادمین و پایش هزینه‌ها
   */
  async getGlobalStats() {
    const today = this.rollDateIfNeeded();
    const cfg = getTokenManagerConfig();
    const [kvReqs, kvToks] = await Promise.all([
      this.getCounter(`tm:global:req:${today}`),
      this.getCounter(`tm:global:tok:${today}`)
    ]);
    return {
      ...this.globalStats,
      requests: Math.max(this.globalStats.requests, kvReqs),
      totalTokens: Math.max(this.globalStats.totalTokens, kvToks),
      dailyGlobalRequestLimit: cfg.globalDailyRequests,
      dailyGlobalTokenLimit: cfg.globalDailyTokens
    };
  }
};
var tokenManager = new ServerTokenManager();

// src/server/aiProviders.ts
var import_genai = require("@google/genai");

// src/services/questionBankService.ts
var import_fs = __toESM(require("fs"), 1);
var import_path = __toESM(require("path"), 1);

// src/data/curriculum/chapters.ts
var CHAPTERS = [
  {
    id: "patterns",
    title: "\u0627\u0644\u06AF\u0648\u0647\u0627 \u0648 \u0634\u0645\u0627\u0631\u0634",
    chapterNumber: 1,
    iconName: "Shapes",
    color: "from-amber-400 to-orange-500",
    description: "\u0627\u0644\u06AF\u0648\u06CC\u0627\u0628\u06CC\u060C \u0634\u0645\u0627\u0631\u0634 \u0686\u0646\u062F\u062A\u0627\u0686\u0646\u062F\u062A\u0627\u060C \u062E\u0648\u0627\u0646\u062F\u0646 \u0633\u0627\u0639\u062A \u0648 \u062A\u0642\u0648\u06CC\u0645 \u0648 \u0645\u0627\u0634\u06CC\u0646\u200C\u0647\u0627\u06CC \u0648\u0631\u0648\u062F\u06CC-\u062E\u0631\u0648\u062C\u06CC",
    topics: ["\u0634\u0645\u0627\u0631\u0634 \u0686\u0646\u062F\u062A\u0627 \u0686\u0646\u062F\u062A\u0627", "\u0627\u0644\u06AF\u0648\u0647\u0627\u06CC \u0639\u062F\u062F\u06CC \u0648 \u0647\u0646\u062F\u0633\u06CC", "\u0633\u0627\u0639\u062A \u0648 \u062F\u0642\u06CC\u0642\u0647 (\u06F2\u06F4 \u0633\u0627\u0639\u062A\u0647)", "\u0645\u0627\u0634\u06CC\u0646 \u0648\u0631\u0648\u062F\u06CC-\u062E\u0631\u0648\u062C\u06CC"],
    gameId: "pattern",
    gameTitle: "\u0645\u0627\u0634\u06CC\u0646 \u0634\u06AF\u0641\u062A\u200C\u0627\u0646\u06AF\u06CC\u0632 \u0627\u0644\u06AF\u0648\u0647\u0627 \u0648 \u0633\u0627\u0639\u062A",
    gameIcon: "\u2699\uFE0F",
    gameDescription: "\u06A9\u0634\u0641 \u0642\u0627\u0646\u0648\u0646 \u0627\u0644\u06AF\u0648\u0647\u0627\u060C \u062A\u0646\u0638\u06CC\u0645 \u0633\u0627\u0639\u062A \u0639\u0642\u0631\u0628\u0647\u200C\u0627\u06CC \u0648 \u0628\u0627\u0632\u06CC \u0645\u0627\u0634\u06CC\u0646 \u0648\u0631\u0648\u062F\u06CC-\u062E\u0631\u0648\u062C\u06CC"
  },
  {
    id: "place_value",
    title: "\u0639\u062F\u062F\u0646\u0648\u06CC\u0633\u06CC \u0648 \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC",
    chapterNumber: 2,
    iconName: "Calculator",
    color: "from-blue-400 to-indigo-600",
    description: "\u0645\u0639\u0631\u0641\u06CC \u0639\u062F\u062F \u0647\u0632\u0627\u0631\u060C \u06AF\u0633\u062A\u0631\u062F\u0647\u200C\u0646\u0648\u06CC\u0633\u06CC\u060C \u0645\u0642\u0627\u06CC\u0633\u0647 \u0627\u0639\u062F\u0627\u062F \u0648 \u0648\u0627\u062D\u062F \u067E\u0648\u0644 (\u0631\u06CC\u0627\u0644 \u0648 \u062A\u0648\u0645\u0627\u0646)",
    topics: ["\u0645\u0639\u0631\u0641\u06CC \u0639\u062F\u062F \u06F4 \u0631\u0642\u0645\u06CC", "\u062C\u062F\u0648\u0644 \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC (\u06CC\u06A9\u06CC\u060C \u062F\u0647 \u062A\u0627\u06CC\u06CC\u060C \u0635\u062F\u062A\u0627\u06CC\u06CC\u060C \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC)", "\u0648\u0627\u062D\u062F \u067E\u0648\u0644 \u062A\u0648\u0645\u0627\u0646 \u0648 \u0631\u06CC\u0627\u0644", "\u062A\u0642\u0631\u06CC\u0628 \u0632\u062F\u0646 \u0627\u0639\u062F\u0627\u062F"],
    gameId: "place_value",
    gameTitle: "\u0622\u0632\u0645\u0627\u06CC\u0634\u06AF\u0627\u0647 \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC \u0648 \u0628\u0627\u0646\u06A9 \u067E\u0648\u0644",
    gameIcon: "\u{1F3E6}",
    gameDescription: "\u0633\u0627\u062E\u062A \u0627\u0639\u062F\u0627\u062F \u06F4 \u0631\u0642\u0645\u06CC \u0628\u0627 \u0686\u0631\u062A\u06A9\u0647 \u0648 \u0628\u0644\u0648\u06A9\u200C\u0647\u0627 \u0648 \u062A\u0628\u062F\u06CC\u0644 \u067E\u0648\u0644\u200C\u0647\u0627\u06CC \u0631\u06CC\u0627\u0644 \u0648 \u062A\u0648\u0645\u0627\u0646"
  },
  {
    id: "fractions",
    title: "\u06A9\u0633\u0631\u0647\u0627",
    chapterNumber: 3,
    iconName: "PieChart",
    color: "from-emerald-400 to-teal-600",
    description: "\u0645\u0641\u0647\u0648\u0645 \u06A9\u0633\u0631\u060C \u0635\u0648\u0631\u062A \u0648 \u0645\u062E\u0631\u062C\u060C \u0645\u0642\u0627\u06CC\u0633\u0647 \u06A9\u0633\u0631\u0647\u0627 \u0648 \u06A9\u0633\u0631 \u0631\u0648\u06CC \u0645\u062D\u0648\u0631 \u0627\u0639\u062F\u0627\u062F",
    topics: ["\u0645\u0641\u0647\u0648\u0645 \u0635\u0648\u0631\u062A \u0648 \u0645\u062E\u0631\u062C \u06A9\u0633\u0631", "\u0646\u0645\u0627\u06CC\u0634 \u062A\u0635\u0648\u06CC\u0631\u06CC \u06A9\u0633\u0631\u0647\u0627", "\u0645\u0642\u0627\u06CC\u0633\u0647 \u06A9\u0633\u0631\u0647\u0627 \u0628\u0627 \u0645\u062E\u0631\u062C \u06CC\u0627 \u0635\u0648\u0631\u062A \u0645\u0633\u0627\u0648\u06CC", "\u06A9\u0633\u0631\u0647\u0627\u06CC \u0645\u0633\u0627\u0648\u06CC"],
    gameId: "fraction",
    gameTitle: "\u06A9\u0627\u0631\u06AF\u0627\u0647 \u067E\u06CC\u062A\u0632\u0627\u06CC \u06A9\u0633\u0631\u0647\u0627 \u0648 \u0645\u062D\u0648\u0631",
    gameIcon: "\u{1F355}",
    gameDescription: "\u0628\u0631\u0634 \u0632\u062F\u0646 \u067E\u06CC\u062A\u0632\u0627\u060C \u0631\u0646\u06AF\u200C\u0622\u0645\u06CC\u0632\u06CC \u0627\u0634\u06A9\u0627\u0644 \u0647\u0646\u062F\u0633\u06CC \u0648 \u0645\u0642\u0627\u06CC\u0633\u0647 \u062A\u0635\u0648\u06CC\u0631\u06CC \u06A9\u0633\u0631\u0647\u0627"
  },
  {
    id: "multiplication_division",
    title: "\u0636\u0631\u0628 \u0648 \u062A\u0642\u0633\u06CC\u0645",
    chapterNumber: 4,
    iconName: "Grid",
    color: "from-purple-400 to-pink-500",
    description: "\u0645\u0641\u0647\u0648\u0645 \u062F\u0633\u062A\u0647 \u0648 \u062A\u0639\u062F\u0627\u062F\u060C \u062C\u062F\u0648\u0644 \u0636\u0631\u0628\u060C \u062E\u0627\u0635\u06CC\u062A \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC \u0648 \u062A\u0642\u0633\u06CC\u0645",
    topics: ["\u0645\u0641\u0647\u0648\u0645 \u0636\u0631\u0628 (\u062F\u0633\u062A\u0647\u200C\u0647\u0627 \u0648 \u0639\u0636\u0648\u0647\u0627)", "\u062C\u062F\u0648\u0644 \u0636\u0631\u0628 \u06F1 \u062A\u0627 \u06F1\u06F0", "\u062E\u0627\u0635\u06CC\u062A \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC \u0636\u0631\u0628", "\u0645\u0641\u0647\u0648\u0645 \u062A\u0642\u0633\u06CC\u0645 \u0648 \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC"],
    gameId: "multiplication",
    gameTitle: "\u0645\u0627\u062A\u0631\u06CC\u0633 \u062C\u0627\u062F\u0648\u06CC\u06CC \u062C\u062F\u0648\u0644 \u0636\u0631\u0628 \u0648 \u062A\u0642\u0633\u06CC\u0645",
    gameIcon: "\u2716\uFE0F",
    gameDescription: "\u062A\u0645\u0631\u06CC\u0646 \u0631\u06CC\u062A\u0645\u06CC\u06A9 \u062C\u062F\u0648\u0644 \u0636\u0631\u0628\u060C \u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u0645\u0647\u0631\u0647\u200C\u0647\u0627 \u0648 \u062D\u0644 \u0645\u0639\u0645\u0627\u0647\u0627\u06CC \u062A\u0642\u0633\u06CC\u0645"
  },
  {
    id: "perimeter_area",
    title: "\u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A",
    chapterNumber: 5,
    iconName: "Square",
    color: "from-rose-400 to-red-500",
    description: "\u0645\u0641\u0647\u0648\u0645 \u062F\u0648\u0631 \u062A\u0627 \u062F\u0648\u0631 (\u0645\u062D\u06CC\u0637) \u0648 \u0633\u0637\u062D \u062F\u0627\u062E\u0644 (\u0645\u0633\u0627\u062D\u062A) \u062F\u0631 \u0627\u0634\u06A9\u0627\u0644 \u0647\u0646\u062F\u0633\u06CC",
    topics: ["\u0645\u062D\u0627\u0633\u0628\u0647 \u0645\u062D\u06CC\u0637 \u0645\u0631\u0628\u0639 \u0648 \u0645\u0633\u062A\u0637\u06CC\u0644", "\u0645\u0641\u0647\u0648\u0645 \u0645\u0633\u0627\u062D\u062A \u0628\u0627 \u0645\u0631\u0628\u0639\u200C\u0647\u0627\u06CC \u0648\u0627\u062D\u062F", "\u0627\u0631\u062A\u0628\u0627\u0637 \u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A", "\u062D\u0644 \u0645\u0633\u0626\u0644\u0647 \u0628\u0627 \u0631\u0633\u0645 \u0634\u06A9\u0644"],
    gameId: "perimeter",
    gameTitle: "\u0635\u0641\u062D\u0647 \u0634\u0637\u0631\u0646\u062C\u06CC \u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A",
    gameIcon: "\u{1F4D0}",
    gameDescription: "\u06A9\u0634\u06CC\u062F\u0646 \u0631\u06CC\u0633\u0647 \u062F\u0648\u0631 \u0634\u06A9\u0644\u200C\u0647\u0627 (\u0645\u062D\u06CC\u0637) \u0648 \u0641\u0631\u0634 \u06A9\u0631\u062F\u0646 \u0632\u0645\u06CC\u0646 \u0628\u0627 \u06A9\u0627\u0634\u06CC\u200C\u0647\u0627\u06CC \u0631\u0646\u06AF\u06CC (\u0645\u0633\u0627\u062D\u062A)"
  },
  {
    id: "regrouping",
    title: "\u062C\u0645\u0639 \u0648 \u062A\u0641\u0631\u06CC\u0642 \u062A\u06A9\u0646\u06CC\u06A9\u06CC",
    chapterNumber: 6,
    iconName: "PlusCircle",
    color: "from-cyan-400 to-blue-500",
    description: "\u062C\u0645\u0639 \u0648 \u062A\u0641\u0631\u06CC\u0642 \u0627\u0639\u062F\u0627\u062F \u06F4 \u0631\u0642\u0645\u06CC \u0628\u0627 \u0627\u0646\u062A\u0642\u0627\u0644 (\u0627\u0646\u062A\u0642\u0627\u0644 \u062F\u0647 \u062A\u0627\u06CC\u06CC\u060C \u0635\u062F\u062A\u0627\u06CC\u06CC\u060C \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC)",
    topics: ["\u062C\u0645\u0639 \u062A\u06A9\u0646\u06CC\u06A9\u06CC \u0628\u0627 \u062C\u062F\u0648\u0644 \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC", "\u062A\u0641\u0631\u06CC\u0642 \u062A\u06A9\u0646\u06CC\u06A9\u06CC (\u0642\u0631\u0636 \u06AF\u0631\u0641\u062A\u0646)", "\u062C\u0645\u0639 \u0648 \u062A\u0641\u0631\u06CC\u0642 \u0630\u0647\u0646\u06CC", "\u062D\u0644 \u0645\u0633\u0627\u0626\u0644 \u0645\u0627\u0644\u06CC"],
    gameId: "regrouping",
    gameTitle: "\u0645\u0627\u0634\u06CC\u0646 \u0627\u0646\u062A\u0642\u0627\u0644 \u0648 \u0642\u0631\u0636\u200C\u06AF\u0631\u0641\u062A\u0646 \u062A\u06A9\u0646\u06CC\u06A9\u06CC",
    gameIcon: "\u2795",
    gameDescription: "\u062D\u0644 \u067E\u0644\u0647\u200C\u067E\u0644\u0647 \u062C\u0645\u0639 \u0648 \u062A\u0641\u0631\u06CC\u0642 \u06F4 \u0631\u0642\u0645\u06CC \u0628\u0627 \u0641\u0631\u0633\u062A\u0627\u062F\u0646 \u0628\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u062F\u0647\u200C\u062A\u0627\u06CC\u06CC \u0648 \u0635\u062F\u062A\u0627\u06CC\u06CC \u0628\u0647 \u0647\u0645\u0633\u0627\u06CC\u0647"
  },
  {
    id: "statistics",
    title: "\u0622\u0645\u0627\u0631 \u0648 \u0627\u062D\u062A\u0645\u0627\u0644",
    chapterNumber: 7,
    iconName: "BarChart3",
    color: "from-violet-400 to-purple-600",
    description: "\u0686\u0648\u0628\u200C\u062E\u0637\u060C \u062C\u062F\u0648\u0644 \u062F\u0627\u062F\u0647\u200C\u0647\u0627\u060C \u0646\u0645\u0648\u062F\u0627\u0631 \u0633\u062A\u0648\u0646\u06CC \u0648 \u0627\u062D\u062A\u0645\u0627\u0644 \u0648\u0642\u0648\u0639 \u0627\u062A\u0641\u0627\u0642\u0627\u062A",
    topics: ["\u0686\u0648\u0628\u200C\u062E\u0637 \u0648 \u0634\u0645\u0627\u0631\u0634 \u062F\u0627\u062F\u0647\u200C\u0647\u0627", "\u0631\u0633\u0645 \u0646\u0645\u0648\u062F\u0627\u0631 \u0633\u062A\u0648\u0646\u06CC", "\u0645\u0641\u0647\u0648\u0645 \u0627\u062D\u062A\u0645\u0627\u0644 (\u062D\u062A\u0645\u0627\u060C \u0645\u0645\u06A9\u0646\u060C \u063A\u06CC\u0631\u0645\u0645\u06A9\u0646)", "\u0686\u0631\u062E\u0646\u062F\u0647 \u0634\u0627\u0646\u0633"],
    gameId: "statistics",
    gameTitle: "\u0622\u0632\u0645\u0627\u06CC\u0634\u06AF\u0627\u0647 \u0686\u0648\u0628\u200C\u062E\u0637 \u0648 \u0686\u0631\u062E\u0646\u062F\u0647 \u0634\u0627\u0646\u0633",
    gameIcon: "\u{1F4CA}",
    gameDescription: "\u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u06F5\u062A\u0627\u06CC\u06CC \u0686\u0648\u0628\u200C\u062E\u0637\u200C\u0647\u0627\u060C \u0633\u0627\u062E\u062A \u0646\u0645\u0648\u062F\u0627\u0631 \u0633\u062A\u0648\u0646\u06CC \u0648 \u0686\u0631\u062E\u0634 \u0686\u0631\u062E\u0646\u062F\u0647 \u0627\u062D\u062A\u0645\u0627\u0644"
  },
  {
    id: "advanced_multiplication",
    title: "\u0636\u0631\u0628 \u0627\u0639\u062F\u0627\u062F \u0628\u0632\u0631\u06AF\u200C\u062A\u0631",
    chapterNumber: 8,
    iconName: "Zap",
    color: "from-yellow-400 to-amber-600",
    description: "\u0636\u0631\u0628 \u062F\u0631 \u06F1\u06F0\u060C \u06F1\u06F0\u06F0\u060C \u06F1\u06F0\u06F0\u06F0 \u0648 \u0636\u0631\u0628 \u062F\u0648 \u0631\u0642\u0645 \u062F\u0631 \u06CC\u06A9 \u0631\u0642\u0645 \u0648 \u0631\u0627\u0647\u0628\u0631\u062F\u0647\u0627\u06CC \u062D\u0644 \u0645\u0633\u0626\u0644\u0647",
    topics: ["\u0636\u0631\u0628 \u062F\u0631 \u06F1\u06F0 \u0648 \u06F1\u06F0\u06F0 \u0648 \u06F1\u06F0\u06F0\u06F0", "\u0636\u0631\u0628 \u062F\u0648 \u0631\u0642\u0645 \u062F\u0631 \u06CC\u06A9 \u0631\u0642\u0645", "\u062A\u062E\u0645\u06CC\u0646 \u0636\u0631\u0628", "\u0631\u0627\u0647\u0628\u0631\u062F \u0632\u06CC\u0631\u0645\u0633\u0626\u0644\u0647 \u0648 \u062C\u062F\u0648\u0644 \u062D\u062F\u0633 \u0648 \u0622\u0632\u0645\u0627\u06CC\u0634"],
    gameId: "advanced_multiplication",
    gameTitle: "\u06A9\u0627\u0631\u062E\u0627\u0646\u0647 \u0636\u0631\u0628\u200C\u0647\u0627\u06CC \u0628\u0632\u0631\u06AF \u0648 \u0633\u0631\u06CC\u0639",
    gameIcon: "\u26A1",
    gameDescription: "\u0634\u0639\u0628\u062F\u0647\u200C\u0628\u0627\u0632\u06CC \u0628\u0627 \u0635\u0641\u0631\u0647\u0627\u06CC \u0636\u0631\u0628 \u06F1\u06F0 \u0648 \u06F1\u06F0\u06F0 \u0648 \u0636\u0631\u0628\u200C\u0647\u0627\u06CC \u0630\u0647\u0646\u06CC \u062F\u0648 \u0631\u0642\u0645\u06CC"
  }
];

// src/data/curriculum/quizzes/patterns.ts
var patternsQuizzes = [
  // --- آسان (Easy) ---
  {
    id: "pat_e1",
    chapterId: "patterns",
    difficulty: "easy",
    question: "\u062F\u0631 \u0627\u0644\u06AF\u0648\u06CC \u0639\u062F\u062F\u06CC \u06F5\u060C \u06F1\u06F0\u060C \u06F1\u06F5\u060C \u06F2\u06F0\u060C \u0639\u062F\u062F \u0628\u0639\u062F\u06CC \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u06F2", "\u06F2\u06F5", "\u06F3\u06F0", "\u06F2\u06F4"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0631 \u0627\u06CC\u0646 \u0627\u0644\u06AF\u0648\u060C \u0627\u0639\u062F\u0627\u062F \u06F5 \u062A\u0627 \u06F5 \u062A\u0627 \u0632\u06CC\u0627\u062F \u0645\u06CC\u200C\u0634\u0648\u0646\u062F (\u0634\u0645\u0627\u0631\u0634 \u067E\u0631\u0634\u06CC \u06F5\u062A\u0627\u06CC\u06CC): \u06F2\u06F0 + \u06F5 = \u06F2\u06F5.",
    hint: "\u0634\u0645\u0627\u0631\u0634 \u06F5 \u062A\u0627 \u06F5 \u062A\u0627 \u0631\u0627 \u06CC\u06A9 \u06AF\u0627\u0645 \u062F\u06CC\u06AF\u0631 \u0627\u062F\u0627\u0645\u0647 \u0628\u062F\u0647!",
    visualType: "grid",
    visualData: { step: 5, sequence: [5, 10, 15, 20, 25] }
  },
  {
    id: "pat_e2",
    chapterId: "patterns",
    difficulty: "easy",
    question: "\u0639\u0642\u0631\u0628\u0647 \u06A9\u0648\u0686\u06A9 \u0633\u0627\u0639\u062A \u0631\u0648\u06CC \u06F2 \u0648 \u0639\u0642\u0631\u0628\u0647 \u0628\u0632\u0631\u06AF \u0631\u0648\u06CC \u06F1\u06F2 \u0642\u0631\u0627\u0631 \u062F\u0627\u0631\u062F. \u0633\u0627\u0639\u062A \u0628\u0639\u062F\u0627\u0632\u0638\u0647\u0631 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0631\u0627 \u0646\u0634\u0627\u0646 \u0645\u06CC\u200C\u062F\u0647\u062F\u061F",
    options: ["\u06F1\u06F2:\u06F0\u06F0", "\u06F1\u06F4:\u06F0\u06F0", "\u06F1\u06F6:\u06F0\u06F0", "\u06F0\u06F2:\u06F0\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u0628\u0631\u0627\u06CC \u0628\u0647 \u062F\u0633\u062A \u0622\u0648\u0631\u062F\u0646 \u0633\u0627\u0639\u062A \u0628\u0639\u062F\u0627\u0632\u0638\u0647\u0631\u060C \u0639\u062F\u062F \u0633\u0627\u0639\u062A \u0631\u0627 \u0628\u0627 \u06F1\u06F2 \u062C\u0645\u0639 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645: \u06F2 + \u06F1\u06F2 = \u06F1\u06F4.",
    hint: "\u0633\u0627\u0639\u062A \u06F2 \u0631\u0627 \u0628\u0627 \u06F1\u06F2 \u062C\u0645\u0639 \u06A9\u0646 \u062A\u0627 \u0633\u0627\u0639\u062A \u0628\u0639\u062F\u0627\u0632\u0638\u0647\u0631 \u0628\u0647 \u062F\u0633\u062A \u0628\u06CC\u0627\u06CC\u062F.",
    visualType: "clock",
    visualData: { hour: 14, minute: 0 }
  },
  {
    id: "pat_e3",
    chapterId: "patterns",
    difficulty: "easy",
    question: "\u062F\u0631 \u0627\u0644\u06AF\u0648\u06CC \u06A9\u0627\u0647\u0634\u06CC \u06F9\u06F0\u060C \u06F8\u06F0\u060C \u06F7\u06F0\u060C \u06F6\u06F0\u060C \u0639\u062F\u062F \u0628\u0639\u062F\u06CC \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F4\u06F0", "\u06F5\u06F0", "\u06F5\u06F5", "\u06F4\u06F5"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0631 \u0627\u06CC\u0646 \u0627\u0644\u06AF\u0648\u060C \u062F\u0631 \u0647\u0631 \u0645\u0631\u062D\u0644\u0647 \u06F1\u06F0 \u0648\u0627\u062D\u062F \u06A9\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F: \u06F6\u06F0 - \u06F1\u06F0 = \u06F5\u06F0.",
    hint: "\u06F1\u06F0 \u062A\u0627 \u0631\u0648 \u0628\u0647 \u0639\u0642\u0628 \u0628\u0634\u0645\u0627\u0631.",
    visualType: "grid",
    visualData: { step: -10, sequence: [90, 80, 70, 60, 50] }
  },
  {
    id: "pat_e4",
    chapterId: "patterns",
    difficulty: "easy",
    question: "\u06CC\u06A9 \u0645\u0627\u0634\u06CC\u0646 \u0648\u0631\u0648\u062F\u06CC-\u062E\u0631\u0648\u062C\u06CC \u0628\u0647 \u0647\u0631 \u0639\u062F\u062F \u0648\u0631\u0648\u062F\u06CC \u06F4 \u0648\u0627\u062D\u062F \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u06A9\u0646\u062F (+\u06F4). \u0627\u06AF\u0631 \u0639\u062F\u062F \u06F6 \u0648\u0627\u0631\u062F \u0634\u0648\u062F\u060C \u0686\u0647 \u0639\u062F\u062F\u06CC \u062E\u0627\u0631\u062C \u0645\u06CC\u200C\u0634\u0648\u062F\u061F",
    options: ["\u06F8", "\u06F9", "\u06F1\u06F0", "\u06F1\u06F2"],
    correctAnswerIndex: 2,
    explanation: "\u0642\u0627\u0646\u0648\u0646 \u0645\u0627\u0634\u06CC\u0646 +\u06F4 \u0627\u0633\u062A. \u067E\u0633 \u06F6 + \u06F4 \u0628\u0631\u0627\u0628\u0631 \u06F1\u06F0 \u0645\u06CC\u200C\u0634\u0648\u062F.",
    hint: "\u0639\u062F\u062F \u0648\u0631\u0648\u062F\u06CC (\u06F6) \u0631\u0627 \u0628\u0627 \u06F4 \u062C\u0645\u0639 \u06A9\u0646."
  },
  {
    id: "pat_e5",
    chapterId: "patterns",
    difficulty: "easy",
    question: "\u062F\u0631 \u0627\u0644\u06AF\u0648\u06CC \u0634\u06A9\u0644\u06CC: \u{1F53A} \u{1F7E6} \u{1F534} \u{1F53A} \u{1F7E6} ... \u0634\u06A9\u0644 \u0628\u0639\u062F\u06CC \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u{1F53A}", "\u{1F7E6}", "\u{1F534}", "\u2B50"],
    correctAnswerIndex: 2,
    explanation: "\u0646\u0638\u0645 \u062A\u06A9\u0631\u0627\u0631 \u0634\u0648\u0646\u062F\u0647 \u0627\u06CC\u0646 \u0627\u0644\u06AF\u0648 \u0633\u0647\u200C\u062A\u0627\u06CC\u06CC \u0627\u0633\u062A: \u0645\u062B\u0644\u062B\u060C \u0645\u0631\u0628\u0639\u060C \u062F\u0627\u06CC\u0631\u0647. \u067E\u0633 \u0628\u0639\u062F \u0627\u0632 \u0645\u0631\u0628\u0639\u060C \u0646\u0648\u0628\u062A \u062F\u0627\u06CC\u0631\u0647 \u{1F534} \u0627\u0633\u062A.",
    hint: "\u062F\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u062A\u06A9\u0631\u0627\u0631\u06CC \u06F3\u062A\u0627\u06CC\u06CC \u0634\u06A9\u0644\u200C\u0647\u0627 \u0631\u0627 \u067E\u06CC\u062F\u0627 \u06A9\u0646."
  },
  // --- متوسط (Medium) ---
  {
    id: "pat_m1",
    chapterId: "patterns",
    difficulty: "medium",
    question: "\u0639\u0642\u0631\u0628\u0647 \u06A9\u0648\u0686\u06A9 \u0633\u0627\u0639\u062A \u0628\u06CC\u0646 \u06F4 \u0648 \u06F5 \u0648 \u0639\u0642\u0631\u0628\u0647 \u0628\u0632\u0631\u06AF \u0631\u0648\u06CC \u0639\u062F\u062F \u06F6 \u0642\u0631\u0627\u0631 \u062F\u0627\u0631\u062F. \u0633\u0627\u0639\u062A \u0628\u0639\u062F\u0627\u0632\u0638\u0647\u0631 \u0686\u0646\u062F \u0627\u0633\u062A\u061F",
    options: ["\u06F1\u06F5:\u06F3\u06F0", "\u06F1\u06F6:\u06F3\u06F0", "\u06F1\u06F7:\u06F3\u06F0", "\u06F0\u06F4:\u06F3\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u0639\u0642\u0631\u0628\u0647 \u06A9\u0648\u0686\u06A9 \u0631\u0648\u06CC \u06F4 (\u062F\u0631 \u0628\u0639\u062F\u0627\u0632\u0638\u0647\u0631 \u06F4 + \u06F1\u06F2 = \u06F1\u06F6) \u0648 \u0639\u0642\u0631\u0628\u0647 \u0628\u0632\u0631\u06AF \u0631\u0648\u06CC \u06F6 \u06CC\u0639\u0646\u06CC \u06F3\u06F0 \u062F\u0642\u06CC\u0642\u0647: \u06F1\u06F6:\u06F3\u06F0.",
    hint: "\u06F4 \u0633\u0627\u0639\u062A \u0631\u0627 \u0628\u0627 \u06F1\u06F2 \u062C\u0645\u0639 \u06A9\u0646 \u0648 \u0628\u0647 \u062F\u0642\u06CC\u0642\u0647 \u0639\u0642\u0631\u0628\u0647 \u0628\u0632\u0631\u06AF (\u06F3\u06F0 \u062F\u0642\u06CC\u0642\u0647) \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646.",
    visualType: "clock",
    visualData: { hour: 16, minute: 30 }
  },
  {
    id: "pat_m2",
    chapterId: "patterns",
    difficulty: "medium",
    question: "\u062F\u0631 \u0627\u0644\u06AF\u0648\u06CC \u067E\u0631\u0634\u06CC \u06F1\u06F2\u060C \u06F1\u06F8\u060C \u06F2\u06F4\u060C \u06F3\u06F0\u060C \u0639\u062F\u062F \u0628\u0639\u062F\u06CC \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F3\u06F4", "\u06F3\u06F6", "\u06F3\u06F8", "\u06F4\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u0641\u0627\u0635\u0644\u0647 \u0628\u06CC\u0646 \u0627\u0639\u062F\u0627\u062F \u06F6 \u062A\u0627 \u06F6 \u062A\u0627 \u0627\u0633\u062A: \u06F3\u06F0 + \u06F6 = \u06F3\u06F6.",
    hint: "\u0627\u062E\u062A\u0644\u0627\u0641 \u0628\u06CC\u0646 \u062F\u0648 \u0639\u062F\u062F \u067E\u0634\u062A \u0633\u0631 \u0647\u0645 (\u0645\u062B\u0644\u0627\u064B \u06F1\u06F8 \u0645\u0646\u0647\u0627\u06CC \u06F1\u06F2) \u0631\u0627 \u067E\u06CC\u062F\u0627 \u06A9\u0646.",
    visualType: "grid",
    visualData: { step: 6, sequence: [12, 18, 24, 30, 36] }
  },
  {
    id: "pat_m3",
    chapterId: "patterns",
    difficulty: "medium",
    question: '\u062F\u0631 \u06CC\u06A9 \u0645\u0627\u0634\u06CC\u0646 \u062F\u0648 \u0645\u0631\u062D\u0644\u0647\u200C\u0627\u06CC\u060C \u0639\u062F\u062F \u0648\u0631\u0648\u062F\u06CC \u0627\u0628\u062A\u062F\u0627 "\u0636\u0631\u0628 \u062F\u0631 \u06F2" \u0648 \u0633\u067E\u0633 "\u0628\u0647 \u0639\u0644\u0627\u0648\u0647 \u06F5" \u0645\u06CC\u200C\u0634\u0648\u062F. \u0627\u06AF\u0631 \u0639\u062F\u062F \u06F4 \u0648\u0627\u0631\u062F \u0634\u0648\u062F\u060C \u062E\u0631\u0648\u062C\u06CC \u0686\u0646\u062F \u0627\u0633\u062A\u061F',
    options: ["\u06F1\u06F1", "\u06F1\u06F3", "\u06F1\u06F5", "\u06F1\u06F8"],
    correctAnswerIndex: 1,
    explanation: "\u0645\u0631\u062D\u0644\u0647 \u0627\u0648\u0644: \u06F4 \xD7 \u06F2 = \u06F8. \u0645\u0631\u062D\u0644\u0647 \u062F\u0648\u0645: \u06F8 + \u06F5 = \u06F1\u06F3.",
    hint: "\u0627\u0628\u062A\u062F\u0627 \u06F4 \u0631\u0627 \u062F\u0648 \u0628\u0631\u0627\u0628\u0631 \u06A9\u0646\u060C \u0633\u067E\u0633 \u062D\u0627\u0635\u0644 \u0631\u0627 \u0628\u0627 \u06F5 \u062C\u0645\u0639 \u06A9\u0646."
  },
  {
    id: "pat_m4",
    chapterId: "patterns",
    difficulty: "medium",
    question: "\u0634\u06A9\u0644 \u0627\u0648\u0644 \u06F3 \u0686\u0648\u0628\u200C\u06A9\u0628\u0631\u06CC\u062A (\u06CC\u06A9 \u0645\u062B\u0644\u062B)\u060C \u0634\u06A9\u0644 \u062F\u0648\u0645 \u06F5 \u0686\u0648\u0628\u200C\u06A9\u0628\u0631\u06CC\u062A (\u062F\u0648 \u0645\u062B\u0644\u062B \u0645\u062A\u0635\u0644) \u0648 \u0634\u06A9\u0644 \u0633\u0648\u0645 \u06F7 \u0686\u0648\u0628\u200C\u06A9\u0628\u0631\u06CC\u062A \u062F\u0627\u0631\u062F. \u0634\u06A9\u0644 \u0686\u0647\u0627\u0631\u0645 \u0686\u0646\u062F \u0686\u0648\u0628\u200C\u06A9\u0628\u0631\u06CC\u062A \u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u062F\u061F",
    options: ["\u06F8", "\u06F9", "\u06F1\u06F0", "\u06F1\u06F1"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0631 \u0647\u0631 \u0645\u0631\u062D\u0644\u0647 \u06F2 \u0686\u0648\u0628\u200C\u06A9\u0628\u0631\u06CC\u062A \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F: \u06F3\u060C \u06F5\u060C \u06F7\u060C \u06F9. (\u06CC\u0627 \u0631\u0627\u0628\u0637\u0647: \u0634\u0645\u0627\u0631\u0647 \u0634\u06A9\u0644 \xD7 \u06F2 + \u06F1 \u2794 \u06F4 \xD7 \u06F2 + \u06F1 = \u06F9).",
    hint: "\u0628\u0647 \u062A\u0639\u062F\u0627\u062F \u0686\u0648\u0628\u200C\u06A9\u0628\u0631\u06CC\u062A\u200C\u0647\u0627\u06CC \u0627\u0636\u0627\u0641\u0647 \u0634\u062F\u0647 \u062F\u0631 \u0647\u0631 \u0645\u0631\u062D\u0644\u0647 \u062F\u0642\u062A \u06A9\u0646 (\u06F2 \u062A\u0627 \u06F2 \u062A\u0627)."
  },
  {
    id: "pat_m5",
    chapterId: "patterns",
    difficulty: "medium",
    question: "\u06A9\u062F\u0627\u0645 \u0634\u06A9\u0644 \u0647\u0646\u062F\u0633\u06CC \u0647\u0645 \u062E\u0637 \u062A\u0642\u0627\u0631\u0646 \u0627\u0641\u0642\u06CC \u0648 \u0647\u0645 \u062E\u0637 \u062A\u0642\u0627\u0631\u0646 \u0639\u0645\u0648\u062F\u06CC \u062F\u0627\u0631\u062F (\u06F2 \u062E\u0637 \u062A\u0642\u0627\u0631\u0646)\u061F",
    options: ["\u0645\u062B\u0644\u062B \u0645\u0639\u0645\u0648\u0644\u06CC", "\u0645\u0633\u062A\u0637\u06CC\u0644", "\u0630\u0648\u0632\u0646\u0642\u0647", "\u0645\u062A\u0648\u0627\u0632\u06CC\u200C\u0627\u0644\u0627\u0636\u0644\u0627\u0639"],
    correctAnswerIndex: 1,
    explanation: "\u0645\u0633\u062A\u0637\u06CC\u0644 \u062F\u0627\u0631\u0627\u06CC \u062F\u0648 \u062E\u0637 \u062A\u0642\u0627\u0631\u0646 \u0627\u0633\u062A\u061B \u06CC\u06A9\u06CC \u062E\u0637 \u0627\u0641\u0642\u06CC \u06A9\u0647 \u0627\u0632 \u0648\u0633\u0637 \u0645\u06CC\u200C\u06AF\u0630\u0631\u062F \u0648 \u062F\u06CC\u06AF\u0631\u06CC \u062E\u0637 \u0639\u0645\u0648\u062F\u06CC.",
    hint: "\u0634\u06A9\u0644\u06CC \u0631\u0627 \u062A\u0635\u0648\u0631 \u06A9\u0646 \u06A9\u0647 \u0627\u06AF\u0631 \u0627\u0632 \u0628\u0627\u0644\u0627 \u0628\u0647 \u067E\u0627\u06CC\u06CC\u0646 \u06CC\u0627 \u0627\u0632 \u0686\u067E \u0628\u0647 \u0631\u0627\u0633\u062A \u062A\u0627 \u0634\u0648\u062F\u060C \u062F\u0642\u06CC\u0642\u0627\u064B \u0631\u0648\u06CC \u062E\u0648\u062F\u0634 \u0628\u06CC\u0641\u062A\u062F."
  },
  // --- سخت (Hard) ---
  {
    id: "pat_h1",
    chapterId: "patterns",
    difficulty: "hard",
    question: '\u06CC\u06A9 \u0645\u0627\u0634\u06CC\u0646 \u0648\u0631\u0648\u062F\u06CC-\u062E\u0631\u0648\u062C\u06CC \u0647\u0631 \u0639\u062F\u062F \u0631\u0627 "\u0636\u0631\u0628 \u062F\u0631 \u06F3" \u06A9\u0631\u062F\u0647 \u0648 \u0633\u067E\u0633 \u06F2 \u0648\u0627\u062D\u062F \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u06A9\u0646\u062F. \u0627\u06AF\u0631 \u062E\u0631\u0648\u062C\u06CC \u0645\u0627\u0634\u06CC\u0646 \u06F2\u06F3 \u0628\u0627\u0634\u062F\u060C \u0648\u0631\u0648\u062F\u06CC \u0686\u0647 \u0639\u062F\u062F\u06CC \u0628\u0648\u062F\u0647 \u0627\u0633\u062A\u061F',
    options: ["\u06F5", "\u06F6", "\u06F7", "\u06F8"],
    correctAnswerIndex: 2,
    explanation: "\u0639\u0645\u0644\u06CC\u0627\u062A \u0631\u0627 \u0627\u0632 \u0622\u062E\u0631 \u0628\u0647 \u0627\u0648\u0644 \u0628\u0631\u0639\u06A9\u0633 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u062F\u0647\u06CC\u0645: \u06F2\u06F3 - \u06F2 = \u06F2\u06F1\u060C \u0633\u067E\u0633 \u06F2\u06F1 \xF7 \u06F3 = \u06F7.",
    hint: "\u0627\u0632 \u062E\u0631\u0648\u062C\u06CC \u0628\u0647 \u0639\u0642\u0628 \u062D\u0631\u06A9\u062A \u06A9\u0646: \u0627\u0648\u0644 \u06F2 \u0648\u0627\u062D\u062F \u06A9\u0645 \u06A9\u0646\u060C \u0628\u0639\u062F \u0628\u0631 \u06F3 \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646."
  },
  {
    id: "pat_h2",
    chapterId: "patterns",
    difficulty: "hard",
    question: "\u062F\u0631 \u0627\u0644\u06AF\u0648\u06CC \u0627\u0639\u062F\u0627\u062F \u0645\u0631\u0628\u0639\u06CC: \u06F1\u060C \u06F4\u060C \u06F9\u060C \u06F1\u06F6\u060C \u0639\u062F\u062F \u067E\u0646\u062C\u0645 \u0627\u0644\u06AF\u0648 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u06F0", "\u06F2\u06F4", "\u06F2\u06F5", "\u06F3\u06F0"],
    correctAnswerIndex: 2,
    explanation: "\u0647\u0631 \u0634\u06A9\u0644 \u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u0634\u0645\u0627\u0631\u0647 \u0634\u06A9\u0644 \u062F\u0631 \u062E\u0648\u062F\u0634 \u0627\u0633\u062A: \u0634\u06A9\u0644 \u0627\u0648\u0644 \u06F1\xD7\u06F1=\u06F1\u060C \u0634\u06A9\u0644 \u062F\u0648\u0645 \u06F2\xD7\u06F2=\u06F4\u060C \u0634\u06A9\u0644 \u0633\u0648\u0645 \u06F3\xD7\u06F3=\u06F9\u060C \u0634\u06A9\u0644 \u0686\u0647\u0627\u0631\u0645 \u06F4\xD7\u06F4=\u06F1\u06F6 \u0648 \u0634\u06A9\u0644 \u067E\u0646\u062C\u0645 \u06F5\xD7\u06F5=\u06F2\u06F5.",
    hint: "\u0634\u0645\u0627\u0631\u0647 \u0634\u06A9\u0644 (\u06F5) \u0631\u0627 \u062F\u0631 \u062E\u0648\u062F\u0634 \u0636\u0631\u0628 \u06A9\u0646.",
    visualType: "grid",
    visualData: { squares: [1, 4, 9, 16, 25] }
  },
  {
    id: "pat_h3",
    chapterId: "patterns",
    difficulty: "hard",
    question: "\u0628\u0631\u0646\u0627\u0645\u0647 \u06A9\u0648\u062F\u06A9 \u062F\u0631 \u0633\u0627\u0639\u062A \u06F1\u06F7:\u06F1\u06F5 \u0634\u0631\u0648\u0639 \u0634\u062F \u0648 \u06F4\u06F0 \u062F\u0642\u06CC\u0642\u0647 \u0637\u0648\u0644 \u06A9\u0634\u06CC\u062F. \u0627\u06CC\u0646 \u0628\u0631\u0646\u0627\u0645\u0647 \u062F\u0631 \u0686\u0647 \u0633\u0627\u0639\u062A\u06CC \u062A\u0645\u0627\u0645 \u0634\u062F\u0647 \u0627\u0633\u062A\u061F",
    options: ["\u06F1\u06F7:\u06F4\u06F5", "\u06F1\u06F7:\u06F5\u06F5", "\u06F1\u06F8:\u06F0\u06F5", "\u06F1\u06F8:\u06F0\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0642\u06CC\u0642\u0647\u200C\u0647\u0627 \u0631\u0627 \u062C\u0645\u0639 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645: \u06F1\u06F5 \u062F\u0642\u06CC\u0642\u0647 + \u06F4\u06F0 \u062F\u0642\u06CC\u0642\u0647 = \u06F5\u06F5 \u062F\u0642\u06CC\u0642\u0647. \u067E\u0633 \u0633\u0627\u0639\u062A \u067E\u0627\u06CC\u0627\u0646 \u06F1\u06F7:\u06F5\u06F5 \u0627\u0633\u062A.",
    hint: "\u06F1\u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0631\u0627 \u0628\u0627 \u06F4\u06F0 \u062F\u0642\u06CC\u0642\u0647 \u062C\u0645\u0639 \u06A9\u0646.",
    visualType: "clock",
    visualData: { hour: 17, minute: 55 }
  },
  {
    id: "pat_h4",
    chapterId: "patterns",
    difficulty: "hard",
    question: "\u062F\u0631 \u06CC\u06A9 \u0627\u0644\u06AF\u0648\u06CC \u0647\u0646\u062F\u0633\u06CC\u060C \u0634\u06A9\u0644 \u06F1 \u062F\u0627\u0631\u0627\u06CC \u06F4 \u0645\u0631\u0628\u0639\u060C \u0634\u06A9\u0644 \u06F2 \u062F\u0627\u0631\u0627\u06CC \u06F7 \u0645\u0631\u0628\u0639 \u0648 \u0634\u06A9\u0644 \u06F3 \u062F\u0627\u0631\u0627\u06CC \u06F1\u06F0 \u0645\u0631\u0628\u0639 \u0627\u0633\u062A. \u0634\u06A9\u0644 \u0634\u0634\u0645 \u0686\u0646\u062F \u0645\u0631\u0628\u0639 \u062F\u0627\u0631\u062F\u061F",
    options: ["\u06F1\u06F6", "\u06F1\u06F8", "\u06F1\u06F9", "\u06F2\u06F1"],
    correctAnswerIndex: 2,
    explanation: "\u06AF\u0627\u0645 \u0627\u0644\u06AF\u0648 \u06F3 \u062A\u0627 \u0627\u0633\u062A. \u0631\u0627\u0628\u0637\u0647: (\u0634\u0645\u0627\u0631\u0647 \u0634\u06A9\u0644 \xD7 \u06F3) + \u06F1. \u0628\u0631\u0627\u06CC \u0634\u06A9\u0644 \u0634\u0634\u0645: (\u06F6 \xD7 \u06F3) + \u06F1 = \u06F1\u06F8 + \u06F1 = \u06F1\u06F9.",
    hint: "\u062A\u0639\u062F\u0627\u062F \u06F3 \u062A\u0627 \u06F3 \u062A\u0627 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F. \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC \u0627\u0644\u06AF\u0648 \u0631\u0627 \u062A\u0627 \u0634\u06A9\u0644 \u0634\u0634\u0645 \u0628\u0646\u0648\u06CC\u0633\u06CC: \u06F4\u060C \u06F7\u060C \u06F1\u06F0\u060C \u06F1\u06F3\u060C \u06F1\u06F6\u060C \u06F1\u06F9."
  },
  {
    id: "pat_h5",
    chapterId: "patterns",
    difficulty: "hard",
    question: "\u062F\u0631 \u06CC\u06A9 \u0645\u0627\u0634\u06CC\u0646 \u0648\u0631\u0648\u062F\u06CC-\u062E\u0631\u0648\u062C\u06CC: \u0628\u0627 \u0648\u0631\u0648\u062F \u06F2 \u0639\u062F\u062F \u06F7 \u062E\u0627\u0631\u062C \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0628\u0627 \u0648\u0631\u0648\u062F \u06F4 \u0639\u062F\u062F \u06F1\u06F3 \u062E\u0627\u0631\u062C \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u0628\u0627 \u0648\u0631\u0648\u062F \u06F5 \u0639\u062F\u062F \u06F1\u06F6 \u062E\u0627\u0631\u062C \u0645\u06CC\u200C\u0634\u0648\u062F. \u0642\u0627\u0646\u0648\u0646 \u0627\u06CC\u0646 \u0645\u0627\u0634\u06CC\u0646 \u0686\u06CC\u0633\u062A\u061F",
    options: ["\u0636\u0631\u0628 \u062F\u0631 \u06F2 \u0628\u0647 \u0627\u0636\u0627\u0641\u0647 \u06F3", "\u0636\u0631\u0628 \u062F\u0631 \u06F3 \u0628\u0647 \u0627\u0636\u0627\u0641\u0647 \u06F1", "\u0636\u0631\u0628 \u062F\u0631 \u06F4 \u0645\u0646\u0647\u0627\u06CC \u06F1", "\u0628\u0647 \u0627\u0636\u0627\u0641\u0647 \u06F5"],
    correctAnswerIndex: 1,
    explanation: "\u0642\u0627\u0646\u0648\u0646 \u0645\u0627\u0634\u06CC\u0646: \u0648\u0631\u0648\u062F\u06CC \xD7 \u06F3 + \u06F1. \u0628\u0631\u0631\u0633\u06CC: (\u06F2\xD7\u06F3)+\u06F1=\u06F7\u060C (\u06F4\xD7\u06F3)+\u06F1=\u06F1\u06F3\u060C (\u06F5\xD7\u06F3)+\u06F1=\u06F1\u06F6.",
    hint: "\u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646 \u0628\u0628\u06CC\u0646 \u0647\u0631 \u0648\u0631\u0648\u062F\u06CC \u062F\u0631 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0636\u0631\u0628 \u0634\u0648\u062F \u0648 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0628\u0647 \u0622\u0646 \u0627\u0636\u0627\u0641\u0647 \u0634\u0648\u062F \u062A\u0627 \u062E\u0631\u0648\u062C\u06CC \u0633\u0627\u062E\u062A\u0647 \u0634\u0648\u062F."
  }
];

// src/data/curriculum/quizzes/placeValue.ts
var placeValueQuizzes = [
  // --- آسان (Easy) ---
  {
    id: "pv_e1",
    chapterId: "place_value",
    difficulty: "easy",
    question: '\u0639\u062F\u062F "\u062F\u0648 \u0647\u0632\u0627\u0631 \u0648 \u0686\u0647\u0627\u0631\u0635\u062F \u0648 \u0634\u0635\u062A \u0648 \u067E\u0646\u062C" \u0628\u0647 \u0631\u0642\u0645 \u0686\u06AF\u0648\u0646\u0647 \u0646\u0648\u0634\u062A\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u061F',
    options: ["\u06F2\u06F4\u06F5\u06F6", "\u06F2\u06F4\u06F6\u06F5", "\u06F2\u06F6\u06F4\u06F5", "\u06F4\u06F2\u06F6\u06F5"],
    correctAnswerIndex: 1,
    explanation: "\u06F2 \u0647\u0632\u0627\u0631 + \u06F4 \u0635\u062F + \u06F6 \u062F\u0647 + \u06F5 \u06CC\u06A9 = \u06F2\u06F4\u06F6\u06F5.",
    hint: "\u0628\u0647 \u062C\u0627\u06CC\u06AF\u0627\u0647 \u0647\u0631 \u0631\u0642\u0645 \u062F\u0642\u062A \u06A9\u0646: \u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u06F2\u060C \u0635\u062F\u06AF\u0627\u0646 \u06F4\u060C \u062F\u0647\u06AF\u0627\u0646 \u06F6 \u0648 \u06CC\u06A9\u0627\u0646 \u06F5."
  },
  {
    id: "pv_e2",
    chapterId: "place_value",
    difficulty: "easy",
    question: "\u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC \u0631\u0642\u0645 \u06F7 \u062F\u0631 \u0639\u062F\u062F \u06F3\u06F7\u06F5\u06F2 \u0686\u06CC\u0633\u062A\u061F",
    options: ["\u06F7", "\u06F7\u06F0", "\u06F7\u06F0\u06F0", "\u06F7\u06F0\u06F0\u06F0"],
    correctAnswerIndex: 2,
    explanation: "\u0631\u0642\u0645 \u06F7 \u062F\u0631 \u062C\u0627\u06CC\u06AF\u0627\u0647 \u0635\u062F\u06AF\u0627\u0646 \u0642\u0631\u0627\u0631 \u062F\u0627\u0631\u062F\u060C \u0628\u0646\u0627\u0628\u0631\u0627\u06CC\u0646 \u0627\u0631\u0632\u0634 \u0622\u0646 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u06F7\u06F0\u06F0 \u0627\u0633\u062A.",
    hint: "\u0634\u0645\u0627\u0631\u0634 \u06A9\u0646: \u06CC\u06A9\u0627\u0646\u060C \u062F\u0647\u06AF\u0627\u0646\u060C \u0635\u062F\u06AF\u0627\u0646! \u0631\u0642\u0645 \u06F7 \u062F\u0631 \u06A9\u062F\u0627\u0645 \u062E\u0627\u0646\u0647 \u0627\u0633\u062A\u061F",
    visualType: "blocks",
    visualData: { thousands: 3, hundreds: 7, tens: 5, ones: 2 }
  },
  {
    id: "pv_e3",
    chapterId: "place_value",
    difficulty: "easy",
    question: "\u06F7\u06F0\u060C\u06F0\u06F0\u06F0 \u0631\u06CC\u0627\u0644 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u0686\u0646\u062F \u062A\u0648\u0645\u0627\u0646 \u0627\u0633\u062A\u061F",
    options: ["\u06F7\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F7\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F7\u06F0\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F7\u06F0 \u062A\u0648\u0645\u0627\u0646"],
    correctAnswerIndex: 1,
    explanation: "\u0628\u0631\u0627\u06CC \u062A\u0628\u062F\u06CC\u0644 \u0631\u06CC\u0627\u0644 \u0628\u0647 \u062A\u0648\u0645\u0627\u0646\u060C \u06CC\u06A9 \u0635\u0641\u0631 \u0627\u0632 \u0633\u0645\u062A \u0631\u0627\u0633\u062A \u0639\u062F\u062F \u0628\u0631\u0645\u06CC\u200C\u062F\u0627\u0631\u06CC\u0645: \u06F7\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646.",
    hint: "\u0647\u0631 \u06F1\u06F0 \u0631\u06CC\u0627\u0644 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u06F1 \u062A\u0648\u0645\u0627\u0646 \u0627\u0633\u062A (\u06CC\u06A9 \u0635\u0641\u0631 \u0631\u0627 \u062D\u0630\u0641 \u06A9\u0646)."
  },
  {
    id: "pv_e4",
    chapterId: "place_value",
    difficulty: "easy",
    question: "\u06A9\u062F\u0627\u0645 \u0639\u0644\u0627\u0645\u062A \u0628\u06CC\u0646 \u062F\u0648 \u0639\u062F\u062F \u06F3\u06F4\u06F8\u06F0 \u0648 \u06F3\u06F4\u06F0\u06F8 \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F\u061F (\u06F3\u06F4\u06F8\u06F0 ... \u06F3\u06F4\u06F0\u06F8)",
    options: ["<", ">", "=", "\u0647\u06CC\u0686\u200C\u06A9\u062F\u0627\u0645"],
    correctAnswerIndex: 1,
    explanation: "\u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u0648 \u0635\u062F\u06AF\u0627\u0646 \u0647\u0631 \u062F\u0648 \u0628\u0631\u0627\u0628\u0631 \u0627\u0633\u062A (\u06F3 \u0648 \u06F4)\u060C \u0627\u0645\u0627 \u062F\u0647\u06AF\u0627\u0646 \u0627\u0648\u0644\u06CC \u06F8 \u0648 \u062F\u0648\u0645\u06CC \u06F0 \u0627\u0633\u062A\u060C \u067E\u0633 \u06F3\u06F4\u06F8\u06F0 > \u06F3\u06F4\u06F0\u06F8.",
    hint: "\u0627\u0632 \u0633\u0645\u062A \u0686\u067E\u200C\u062A\u0631\u06CC\u0646 \u0631\u0642\u0645 \u0645\u0642\u0627\u06CC\u0633\u0647 \u06A9\u0646\u061B \u062F\u0647\u06AF\u0627\u0646 \u06F8 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0632 \u062F\u0647\u06AF\u0627\u0646 \u06F0 \u0627\u0633\u062A."
  },
  {
    id: "pv_e5",
    chapterId: "place_value",
    difficulty: "easy",
    question: "\u06A9\u0648\u0686\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F \u0686\u0647\u0627\u0631 \u0631\u0642\u0645\u06CC \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F9\u06F9\u06F9", "\u06F1\u06F0\u06F0\u06F0", "\u06F1\u06F0\u06F2\u06F3", "\u06F1\u06F1\u06F1\u06F1"],
    correctAnswerIndex: 1,
    explanation: "\u06A9\u0648\u0686\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F \u06F4 \u0631\u0642\u0645\u06CC \u0639\u062F\u062F \u06F1\u06F0\u06F0\u06F0 \u0627\u0633\u062A \u06A9\u0647 \u062F\u0642\u06CC\u0642\u0627\u064B \u0628\u0639\u062F \u0627\u0632 \u0639\u062F\u062F \u06F3 \u0631\u0642\u0645\u06CC \u06F9\u06F9\u06F9 \u0645\u06CC\u200C\u0622\u06CC\u062F.",
    hint: "\u06A9\u0648\u0686\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F\u06CC \u06A9\u0647 \u06F4 \u062A\u0627 \u0631\u0642\u0645 \u062F\u0627\u0631\u062F \u0648 \u0628\u0627 \u06F1 \u0634\u0631\u0648\u0639 \u0645\u06CC\u200C\u0634\u0648\u062F."
  },
  // --- متوسط (Medium) ---
  {
    id: "pv_m1",
    chapterId: "place_value",
    difficulty: "medium",
    question: "\u06AF\u0633\u062A\u0631\u062F\u0647 \u0639\u062F\u062F \u06F5\u06F0\u06F8\u06F2 \u06A9\u062F\u0627\u0645 \u06AF\u0632\u06CC\u0646\u0647 \u0627\u0633\u062A\u061F",
    options: ["\u06F5\u06F0\u06F0\u06F0 + \u06F8\u06F0 + \u06F2", "\u06F5\u06F0\u06F0\u06F0 + \u06F8\u06F0\u06F0 + \u06F2", "\u06F5\u06F0\u06F0 + \u06F8\u06F0 + \u06F2", "\u06F5\u06F0\u06F0\u06F0 + \u06F8\u06F0 + \u06F2\u06F0"],
    correctAnswerIndex: 0,
    explanation: "\u06F5 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC (\u06F5\u06F0\u06F0\u06F0) + \u06F0 \u0635\u062F\u062A\u0627\u06CC\u06CC + \u06F8 \u062F\u0647\u200C\u062A\u0627\u06CC\u06CC (\u06F8\u06F0) + \u06F2 \u06CC\u06A9\u06CC (\u06F2) = \u06F5\u06F0\u06F0\u06F0 + \u06F8\u06F0 + \u06F2.",
    hint: "\u0686\u0648\u0646 \u0631\u0642\u0645 \u0635\u062F\u06AF\u0627\u0646 \u0635\u0641\u0631 \u0627\u0633\u062A\u060C \u062F\u0631 \u06AF\u0633\u062A\u0631\u062F\u0647\u200C\u0646\u0648\u06CC\u0633\u06CC \u0646\u0648\u0634\u062A\u0647 \u0646\u0645\u06CC\u200C\u0634\u0648\u062F."
  },
  {
    id: "pv_m2",
    chapterId: "place_value",
    difficulty: "medium",
    question: "\u0639\u062F\u062F \u06F6\u06F7\u06F8\u06F4 \u0628\u0627 \u062A\u0642\u0631\u06CC\u0628 \u0631\u0642\u0645 \u0635\u062F\u06AF\u0627\u0646 \u0628\u0647 \u06A9\u062F\u0627\u0645 \u0639\u062F\u062F \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631 \u0627\u0633\u062A\u061F",
    options: ["\u06F6\u06F7\u06F0\u06F0", "\u06F6\u06F8\u06F0\u06F0", "\u06F6\u06F0\u06F0\u06F0", "\u06F7\u06F0\u06F0\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u0628\u0647 \u0631\u0642\u0645 \u0628\u0639\u062F \u0627\u0632 \u0635\u062F\u06AF\u0627\u0646 (\u062F\u0647\u06AF\u0627\u0646) \u0646\u06AF\u0627\u0647 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645\u061B \u0631\u0642\u0645 \u06F8 \u0627\u0633\u062A (\u06F5 \u06CC\u0627 \u0628\u06CC\u0634\u062A\u0631)\u060C \u067E\u0633 \u0635\u062F\u06AF\u0627\u0646 \u06CC\u06A9\u06CC \u0632\u06CC\u0627\u062F \u0645\u06CC\u200C\u0634\u0648\u062F: \u06F6\u06F8\u06F0\u06F0.",
    hint: "\u0639\u062F\u062F \u06F8\u06F4 \u0627\u0632 \u06F5\u06F0 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A\u060C \u0628\u0646\u0627\u0628\u0631\u0627\u06CC\u0646 \u0628\u0647 \u06F6\u06F8\u06F0\u06F0 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631 \u0627\u0633\u062A \u062A\u0627 \u06F6\u06F7\u06F0\u06F0."
  },
  {
    id: "pv_m3",
    chapterId: "place_value",
    difficulty: "medium",
    question: "\u0628\u0627 \u0627\u0631\u0642\u0627\u0645 \u06F4\u060C \u06F0\u060C \u06F7 \u0648 \u06F9 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F \u0686\u0647\u0627\u0631 \u0631\u0642\u0645\u06CC \u0628\u062F\u0648\u0646 \u062A\u06A9\u0631\u0627\u0631 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F9\u06F7\u06F0\u06F4", "\u06F9\u06F4\u06F7\u06F0", "\u06F9\u06F7\u06F4\u06F0", "\u06F7\u06F9\u06F4\u06F0"],
    correctAnswerIndex: 2,
    explanation: "\u0628\u0631\u0627\u06CC \u0633\u0627\u062E\u062A \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F\u060C \u0627\u0631\u0642\u0627\u0645 \u0631\u0627 \u0627\u0632 \u0628\u0632\u0631\u06AF \u0628\u0647 \u06A9\u0648\u0686\u06A9 \u0627\u0632 \u0633\u0645\u062A \u0686\u067E \u0645\u06CC\u200C\u0686\u06CC\u0646\u06CC\u0645: \u06F9\u060C \u06F7\u060C \u06F4\u060C \u06F0 \u06CC\u0639\u0646\u06CC \u06F9\u06F7\u06F4\u06F0.",
    hint: "\u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC\u0646 \u0631\u0642\u0645\u200C\u0647\u0627 \u0631\u0627 \u062F\u0631 \u0633\u0645\u062A \u0686\u067E\u200C\u062A\u0631\u06CC\u0646 \u062E\u0627\u0646\u0647\u200C\u0647\u0627 (\u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u0648 \u0635\u062F\u06AF\u0627\u0646) \u0628\u06AF\u0630\u0627\u0631."
  },
  {
    id: "pv_m4",
    chapterId: "place_value",
    difficulty: "medium",
    question: "\u06A9\u06CC\u0627\u0646 \u06F4 \u0627\u0633\u06A9\u0646\u0627\u0633 \u06F1\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646\u06CC \u0648 \u06F3 \u0633\u06A9\u0647 \u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646\u06CC \u062F\u0627\u0631\u062F. \u0627\u0648 \u062F\u0631 \u0645\u062C\u0645\u0648\u0639 \u0686\u0646\u062F \u062A\u0648\u0645\u0627\u0646 \u067E\u0648\u0644 \u062F\u0627\u0631\u062F\u061F",
    options: ["\u06F4\u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F5\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F5\u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F6\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646"],
    correctAnswerIndex: 2,
    explanation: "\u06F4 \u0627\u0633\u06A9\u0646\u0627\u0633 \u0647\u0632\u0627\u0631 \u062A\u0648\u0645\u0627\u0646\u06CC = \u06F4\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646. \u06F3 \u0633\u06A9\u0647 \u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646\u06CC = \u06F1\u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646. \u0645\u062C\u0645\u0648\u0639: \u06F4\u06F0\u06F0\u06F0 + \u06F1\u06F5\u06F0\u06F0 = \u06F5\u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646.",
    hint: "\u06F4 \u062A\u0627 \u06F1\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0645\u06CC\u200C\u0634\u0648\u062F \u06F4\u06F0\u06F0\u06F0\u060C \u06F3 \u062A\u0627 \u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0645\u06CC\u200C\u0634\u0648\u062F \u06F1\u06F5\u06F0\u06F0. \u062C\u0645\u0639 \u06A9\u0646!"
  },
  {
    id: "pv_m5",
    chapterId: "place_value",
    difficulty: "medium",
    question: "\u0627\u06AF\u0631 \u0628\u0647 \u0639\u062F\u062F \u06F4\u06F3\u06F2\u06F0 \u062F\u0648 \u0628\u0633\u062A\u0647 \u0635\u062F\u062A\u0627\u06CC\u06CC \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646\u06CC\u0645\u060C \u0639\u062F\u062F \u062C\u062F\u06CC\u062F \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F4\u06F3\u06F4\u06F0", "\u06F4\u06F5\u06F2\u06F0", "\u06F6\u06F3\u06F2\u06F0", "\u06F4\u06F3\u06F2\u06F2"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0648 \u0628\u0633\u062A\u0647 \u0635\u062F\u062A\u0627\u06CC\u06CC \u06CC\u0639\u0646\u06CC \u06F2\u06F0\u06F0 \u0648\u0627\u062D\u062F. \u067E\u0633 \u06F4\u06F3\u06F2\u06F0 + \u06F2\u06F0\u06F0 = \u06F4\u06F5\u06F2\u06F0 (\u0631\u0642\u0645 \u0635\u062F\u06AF\u0627\u0646 \u0627\u0632 \u06F3 \u0628\u0647 \u06F5 \u062A\u063A\u06CC\u06CC\u0631 \u0645\u06CC\u200C\u06A9\u0646\u062F).",
    hint: "\u0641\u0642\u0637 \u0628\u0647 \u0631\u0642\u0645 \u0635\u062F\u06AF\u0627\u0646 (\u06F3) \u062F\u0648 \u062A\u0627 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646."
  },
  // --- سخت (Hard) ---
  {
    id: "pv_h1",
    chapterId: "place_value",
    difficulty: "hard",
    question: "\u0639\u062F\u062F \u06F4\u06F5\u06F2\u06F9 \u0628\u0627 \u062A\u0642\u0631\u06CC\u0628 \u0635\u062F\u06AF\u0627\u0646 \u0648 \u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u0628\u0647 \u062A\u0631\u062A\u06CC\u0628 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u06A9\u062F\u0627\u0645 \u0627\u0639\u062F\u0627\u062F \u0627\u0633\u062A\u061F",
    options: ["\u06F4\u06F5\u06F0\u06F0 \u0648 \u06F4\u06F0\u06F0\u06F0", "\u06F4\u06F5\u06F0\u06F0 \u0648 \u06F5\u06F0\u06F0\u06F0", "\u06F4\u06F6\u06F0\u06F0 \u0648 \u06F5\u06F0\u06F0\u06F0", "\u06F4\u06F5\u06F2\u06F0 \u0648 \u06F5\u06F0\u06F0\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u062A\u0642\u0631\u06CC\u0628 \u0635\u062F\u06AF\u0627\u0646: \u0631\u0642\u0645 \u062F\u0647\u06AF\u0627\u0646 \u06F2 \u0627\u0633\u062A (\u06A9\u0645\u062A\u0631 \u0627\u0632 \u06F5) \u067E\u0633 \u06F4\u06F5\u06F0\u06F0 \u0645\u06CC\u200C\u0634\u0648\u062F. \u062A\u0642\u0631\u06CC\u0628 \u0647\u0632\u0627\u0631\u06AF\u0627\u0646: \u0631\u0642\u0645 \u0635\u062F\u06AF\u0627\u0646 \u06F5 \u0627\u0633\u062A \u067E\u0633 \u06F5\u06F0\u06F0\u06F0 \u0645\u06CC\u200C\u0634\u0648\u062F.",
    hint: "\u062F\u0631 \u062A\u0642\u0631\u06CC\u0628 \u0635\u062F\u06AF\u0627\u0646 \u0628\u0647 \u0631\u0642\u0645 \u062F\u0647\u06AF\u0627\u0646 (\u06F2) \u0646\u06AF\u0627\u0647 \u06A9\u0646\u060C \u062F\u0631 \u062A\u0642\u0631\u06CC\u0628 \u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u0628\u0647 \u0631\u0642\u0645 \u0635\u062F\u06AF\u0627\u0646 (\u06F5) \u0646\u06AF\u0627\u0647 \u06A9\u0646."
  },
  {
    id: "pv_h2",
    chapterId: "place_value",
    difficulty: "hard",
    question: "\u06CC\u06A9 \u0639\u062F\u062F \u06F4 \u0631\u0642\u0645\u06CC \u0628\u0627 \u0627\u06CC\u0646 \u0648\u06CC\u0698\u06AF\u06CC\u200C\u0647\u0627 \u067E\u06CC\u062F\u0627 \u06A9\u0646\u06CC\u062F: \u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u0622\u0646 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC\u0646 \u0631\u0642\u0645 \u06CC\u06A9\u200C\u0631\u0642\u0645\u06CC (\u06F9)\u060C \u0635\u062F\u06AF\u0627\u0646\u0634 \u06F0\u060C \u062F\u0647\u06AF\u0627\u0646\u0634 \u06F3 \u0648 \u06CC\u06A9\u0627\u0646\u0634 \u0632\u0648\u062C \u0628\u0627\u0634\u062F.",
    options: ["\u06F9\u06F0\u06F3\u06F1", "\u06F9\u06F0\u06F3\u06F2", "\u06F9\u06F3\u06F0\u06F2", "\u06F9\u06F0\u06F3\u06F5"],
    correctAnswerIndex: 1,
    explanation: "\u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u06F9\u060C \u0635\u062F\u06AF\u0627\u0646 \u06F0\u060C \u062F\u0647\u06AF\u0627\u0646 \u06F3 \u0648 \u06CC\u06A9\u0627\u0646 \u0632\u0648\u062C (\u06F2). \u0639\u062F\u062F \u062D\u0627\u0635\u0644 \u06F9\u06F0\u06F3\u06F2 \u0627\u0633\u062A.",
    hint: "\u0628\u0647 \u062C\u0627\u06CC\u06AF\u0627\u0647 \u0635\u0641\u0631 \u062F\u0631 \u0635\u062F\u06AF\u0627\u0646 \u0648 \u0632\u0648\u062C \u0628\u0648\u062F\u0646 \u0631\u0642\u0645 \u06CC\u06A9\u0627\u0646 \u062F\u0642\u062A \u06A9\u0646."
  },
  {
    id: "pv_h3",
    chapterId: "place_value",
    difficulty: "hard",
    question: "\u0633\u0627\u0631\u0627 \u06CC\u06A9 \u0627\u0633\u06A9\u0646\u0627\u0633 \u06F1\u06F0\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646\u06CC \u0628\u0647 \u0641\u0631\u0648\u0634\u0646\u062F\u0647 \u062F\u0627\u062F \u0648 \u06CC\u06A9 \u062F\u0641\u062A\u0631 \u06F7\u060C\u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646\u06CC \u062E\u0631\u06CC\u062F. \u0641\u0631\u0648\u0634\u0646\u062F\u0647 \u0686\u0646\u062F \u0631\u06CC\u0627\u0644 \u0628\u0627\u06CC\u062F \u0628\u0647 \u0627\u0648 \u067E\u0633 \u0628\u062F\u0647\u062F\u061F",
    options: ["\u06F2\u06F5\u06F0\u06F0 \u0631\u06CC\u0627\u0644", "\u06F2\u06F5\u060C\u06F0\u06F0\u06F0 \u0631\u06CC\u0627\u0644", "\u06F2\u06F5\u06F0\u060C\u06F0\u06F0\u06F0 \u0631\u06CC\u0627\u0644", "\u06F1\u06F5\u060C\u06F0\u06F0\u06F0 \u0631\u06CC\u0627\u0644"],
    correctAnswerIndex: 1,
    explanation: "\u0628\u0627\u0642\u06CC\u0645\u0627\u0646\u062F\u0647 \u067E\u0648\u0644: \u06F1\u06F0\u060C\u06F0\u06F0\u06F0 - \u06F7\u060C\u06F5\u06F0\u06F0 = \u06F2\u060C\u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646. \u0686\u0648\u0646 \u062C\u0648\u0627\u0628 \u0628\u0647 \u0631\u06CC\u0627\u0644 \u062E\u0648\u0627\u0633\u062A\u0647 \u0634\u062F\u0647\u060C \u06CC\u06A9 \u0635\u0641\u0631 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645: \u06F2\u06F5\u060C\u06F0\u06F0\u06F0 \u0631\u06CC\u0627\u0644.",
    hint: "\u0627\u0648\u0644 \u0628\u0627\u0642\u06CC\u0645\u0627\u0646\u062F\u0647 \u0631\u0627 \u0628\u0647 \u062A\u0648\u0645\u0627\u0646 \u0628\u0647 \u062F\u0633\u062A \u0628\u06CC\u0627\u0648\u0631\u060C \u0628\u0639\u062F \u0628\u0627 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0631\u062F\u0646 \u06CC\u06A9 \u0635\u0641\u0631 \u0622\u0646 \u0631\u0627 \u0628\u0647 \u0631\u06CC\u0627\u0644 \u062A\u0628\u062F\u06CC\u0644 \u06A9\u0646."
  },
  {
    id: "pv_h4",
    chapterId: "place_value",
    difficulty: "hard",
    question: "\u062F\u0631 \u0639\u062F\u062F \u06F6\u06F3\u06F0\u06F0 \u0686\u0646\u062F \u0628\u0633\u062A\u0647 \u0635\u062F\u062A\u0627\u06CC\u06CC \u06A9\u0627\u0645\u0644 \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F\u061F",
    options: ["\u06F3 \u0628\u0633\u062A\u0647", "\u06F6 \u0628\u0633\u062A\u0647", "\u06F6\u06F3 \u0628\u0633\u062A\u0647", "\u06F6\u06F3\u06F0 \u0628\u0633\u062A\u0647"],
    correctAnswerIndex: 2,
    explanation: "\u0647\u0631 \u06F1\u06F0\u06F0\u06F0 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u06F1\u06F0 \u062A\u0627 \u0635\u062F\u062A\u0627\u06CC\u06CC \u0627\u0633\u062A\u060C \u067E\u0633 \u06F6\u06F0\u06F0\u06F0 \u06CC\u0639\u0646\u06CC \u06F6\u06F0 \u0635\u062F\u062A\u0627\u06CC\u06CC + \u06F3 \u0635\u062F\u062A\u0627\u06CC\u06CC = \u06F6\u06F3 \u0628\u0633\u062A\u0647 \u0635\u062F\u062A\u0627\u06CC\u06CC \u06A9\u0627\u0645\u0644.",
    hint: "\u0639\u062F\u062F \u06F6\u06F3\u06F0\u06F0 \u0631\u0627 \u0628\u0631 \u06F1\u06F0\u06F0 \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646 \u06CC\u0627 \u062F\u0648 \u0635\u0641\u0631 \u0622\u0646 \u0631\u0627 \u0628\u0631\u062F\u0627\u0631."
  },
  {
    id: "pv_h5",
    chapterId: "place_value",
    difficulty: "hard",
    question: "\u0627\u062E\u062A\u0644\u0627\u0641 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC\u0646 \u0648 \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F \u06F4 \u0631\u0642\u0645\u06CC \u0628\u062F\u0648\u0646 \u062A\u06A9\u0631\u0627\u0631 \u06A9\u0647 \u0628\u0627 \u0627\u0631\u0642\u0627\u0645 \u06F2\u060C \u06F5\u060C \u06F0 \u0648 \u06F8 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646 \u0633\u0627\u062E\u062A \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F6\u06F4\u06F6\u06F2", "\u06F6\u06F5\u06F4\u06F0", "\u06F6\u06F2\u06F4\u06F2", "\u06F6\u06F3\u06F5\u06F2"],
    correctAnswerIndex: 0,
    explanation: "\u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F: \u06F8\u06F5\u06F2\u06F0. \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F (\u0635\u0641\u0631 \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u062F \u0627\u0648\u0644 \u0628\u0627\u0634\u062F): \u06F2\u06F0\u06F5\u06F8. \u0627\u062E\u062A\u0644\u0627\u0641: \u06F8\u06F5\u06F2\u06F0 - \u06F2\u06F0\u06F5\u06F8 = \u06F6\u06F4\u06F6\u06F2.",
    hint: "\u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F \u06F8\u06F5\u06F2\u06F0 \u0648 \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F \u06F2\u06F0\u06F5\u06F8 \u0627\u0633\u062A. \u0627\u06CC\u0646 \u062F\u0648 \u0631\u0627 \u0627\u0632 \u0647\u0645 \u06A9\u0645 \u06A9\u0646."
  }
];

// src/data/curriculum/quizzes/fractions.ts
var fractionsQuizzes = [
  // --- آسان (Easy) ---
  {
    id: "fr_e1",
    chapterId: "fractions",
    difficulty: "easy",
    question: "\u06CC\u06A9 \u062F\u0627\u06CC\u0631\u0647 \u0628\u0647 \u06F4 \u0642\u0633\u0645\u062A \u06A9\u0627\u0645\u0644\u0627\u064B \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u0634\u062F\u0647 \u0648 \u06F3 \u0642\u0633\u0645\u062A \u0622\u0646 \u0631\u0646\u06AF \u0634\u062F\u0647 \u0627\u0633\u062A. \u06A9\u0633\u0631 \u0631\u0646\u06AF \u0634\u062F\u0647 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F1/\u06F4", "\u06F2/\u06F4", "\u06F3/\u06F4", "\u06F4/\u06F3"],
    correctAnswerIndex: 2,
    explanation: "\u062A\u0639\u062F\u0627\u062F \u06A9\u0644 \u0642\u0633\u0645\u062A\u200C\u0647\u0627 \u06F4 (\u0645\u062E\u0631\u062C) \u0648 \u0642\u0633\u0645\u062A\u200C\u0647\u0627\u06CC \u0631\u0646\u06AF\u06CC \u06F3 (\u0635\u0648\u0631\u062A) \u0627\u0633\u062A: \u06F3/\u06F4.",
    hint: "\u0642\u0633\u0645\u062A\u200C\u0647\u0627\u06CC \u0631\u0646\u06AF\u200C\u0634\u062F\u0647 \u0631\u0627 \u062F\u0631 \u0635\u0648\u0631\u062A (\u0628\u0627\u0644\u0627) \u0648 \u06A9\u0644 \u0642\u0633\u0645\u062A\u200C\u0647\u0627 \u0631\u0627 \u062F\u0631 \u0645\u062E\u0631\u062C (\u067E\u0627\u06CC\u06CC\u0646) \u0628\u0646\u0648\u06CC\u0633.",
    visualType: "fraction",
    visualData: { numerator: 3, denominator: 4 }
  },
  {
    id: "fr_e2",
    chapterId: "fractions",
    difficulty: "easy",
    question: "\u062F\u0631 \u06A9\u0633\u0631 \u06F5/\u06F8\u060C \u0639\u062F\u062F \u06F5 \u0686\u0647 \u0646\u0627\u0645 \u062F\u0627\u0631\u062F \u0648 \u0639\u062F\u062F \u06F8 \u0686\u0647 \u0646\u0627\u0645 \u062F\u0627\u0631\u062F\u061F",
    options: ["\u06F5 \u0645\u062E\u0631\u062C \u0648 \u06F8 \u0635\u0648\u0631\u062A", "\u06F5 \u0635\u0648\u0631\u062A \u0648 \u06F8 \u0645\u062E\u0631\u062C", "\u0647\u0631 \u062F\u0648 \u0635\u0648\u0631\u062A \u0647\u0633\u062A\u0646\u062F", "\u0647\u0631 \u062F\u0648 \u0645\u062E\u0631\u062C \u0647\u0633\u062A\u0646\u062F"],
    correctAnswerIndex: 1,
    explanation: "\u0639\u062F\u062F \u0628\u0627\u0644\u0627\u06CC \u062E\u0637 \u06A9\u0633\u0631\u06CC \xAB\u0635\u0648\u0631\u062A\xBB (\u062A\u0639\u062F\u0627\u062F \u0627\u0646\u062A\u062E\u0627\u0628 \u0634\u062F\u0647) \u0648 \u0639\u062F\u062F \u067E\u0627\u06CC\u06CC\u0646 \u062E\u0637 \u06A9\u0633\u0631\u06CC \xAB\u0645\u062E\u0631\u062C\xBB (\u06A9\u0644 \u0642\u0633\u0645\u062A\u200C\u0647\u0627) \u0627\u0633\u062A.",
    hint: "\u0635\u0648\u0631\u062A \u0647\u0645\u06CC\u0634\u0647 \u0628\u0627\u0644\u0627 \u0627\u0633\u062A \u0645\u062B\u0644 \u0635\u0648\u0631\u062A \u0627\u0646\u0633\u0627\u0646!"
  },
  {
    id: "fr_e3",
    chapterId: "fractions",
    difficulty: "easy",
    question: "\u06A9\u062F\u0627\u0645 \u06A9\u0633\u0631 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A\u061F (\u06F2/\u06F7 \u06CC\u0627 \u06F5/\u06F7)",
    options: ["\u06F2/\u06F7", "\u06F5/\u06F7", "\u0645\u0633\u0627\u0648\u06CC \u0647\u0633\u062A\u0646\u062F", "\u0642\u0627\u0628\u0644 \u0645\u0642\u0627\u06CC\u0633\u0647 \u0646\u06CC\u0633\u062A\u0646\u062F"],
    correctAnswerIndex: 1,
    explanation: "\u0648\u0642\u062A\u06CC \u0645\u062E\u0631\u062C\u200C\u0647\u0627 \u0645\u0633\u0627\u0648\u06CC \u0647\u0633\u062A\u0646\u062F\u060C \u06A9\u0633\u0631\u06CC \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A \u06A9\u0647 \u0635\u0648\u0631\u062A\u0634 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0628\u0627\u0634\u062F: \u06F5/\u06F7 > \u06F2/\u06F7.",
    hint: "\u06F5 \u062A\u06A9\u0647 \u0627\u0632 \u06F7 \u062A\u06A9\u0647 \u067E\u06CC\u062A\u0632\u0627 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A \u06CC\u0627 \u06F2 \u062A\u06A9\u0647 \u0627\u0632 \u0647\u0645\u0627\u0646 \u067E\u06CC\u062A\u0632\u0627\u061F"
  },
  {
    id: "fr_e4",
    chapterId: "fractions",
    difficulty: "easy",
    question: "\u06A9\u062F\u0627\u0645\u200C\u06CC\u06A9 \u0627\u0632 \u06A9\u0633\u0631\u0647\u0627\u06CC \u0632\u06CC\u0631 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u0639\u062F\u062F \u06F1 (\u0648\u0627\u062D\u062F \u06A9\u0627\u0645\u0644) \u0627\u0633\u062A\u061F",
    options: ["\u06F1/\u06F4", "\u06F4/\u06F4", "\u06F0/\u06F4", "\u06F2/\u06F4"],
    correctAnswerIndex: 1,
    explanation: "\u0647\u0631 \u06AF\u0627\u0647 \u0635\u0648\u0631\u062A \u0648 \u0645\u062E\u0631\u062C \u06A9\u0633\u0631 \u0628\u0627 \u0647\u0645 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627\u0634\u0646\u062F\u060C \u06A9\u0633\u0631 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u06F1 \u0648\u0627\u062D\u062F \u06A9\u0627\u0645\u0644 \u0627\u0633\u062A: \u06F4/\u06F4 = \u06F1.",
    hint: "\u0627\u06AF\u0631 \u062A\u0645\u0627\u0645 \u062A\u06A9\u0647\u200C\u0647\u0627\u06CC \u06CC\u06A9 \u067E\u06CC\u062A\u0632\u0627 \u0631\u0627 \u0628\u062E\u0648\u0631\u06CC\u060C \u06CC\u06A9 \u067E\u06CC\u062A\u0632\u0627\u06CC \u06A9\u0627\u0645\u0644 \u062E\u0648\u0631\u062F\u0647\u200C\u0627\u06CC."
  },
  {
    id: "fr_e5",
    chapterId: "fractions",
    difficulty: "easy",
    question: "\u0631\u0648\u06CC \u0645\u062D\u0648\u0631 \u0627\u0639\u062F\u0627\u062F\u060C \u0646\u0642\u0637\u0647\u200C\u0627\u06CC \u06A9\u0647 \u062F\u0642\u06CC\u0642\u0627\u064B \u062F\u0631 \u0648\u0633\u0637 \u0628\u06CC\u0646 \u06F0 \u0648 \u06F1 \u0642\u0631\u0627\u0631 \u062F\u0627\u0631\u062F \u0686\u0647 \u06A9\u0633\u0631\u06CC \u0631\u0627 \u0646\u0634\u0627\u0646 \u0645\u06CC\u200C\u062F\u0647\u062F\u061F",
    options: ["\u06F1/\u06F4", "\u06F1/\u06F2", "\u06F3/\u06F4", "\u06F1/\u06F3"],
    correctAnswerIndex: 1,
    explanation: "\u0646\u0642\u0637\u0647 \u0648\u0633\u0637 \u0628\u06CC\u0646 \u06F0 \u0648 \u06F1 \u0646\u0634\u0627\u0646\u200C\u062F\u0647\u0646\u062F\u0647 \u06A9\u0633\u0631 \u06CC\u06A9\u200C\u062F\u0648\u0645 (\u06F1/\u06F2) \u06CC\u0639\u0646\u06CC \u0646\u0635\u0641 \u0648\u0627\u062D\u062F \u0627\u0633\u062A.",
    hint: "\u0646\u0635\u0641 \u06CC\u06A9 \u0648\u0627\u062D\u062F \u0628\u0627 \u06A9\u0633\u0631 \u06F1/\u06F2 \u0646\u0634\u0627\u0646 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F."
  },
  // --- متوسط (Medium) ---
  {
    id: "fr_m1",
    chapterId: "fractions",
    difficulty: "medium",
    question: "\u06A9\u062F\u0627\u0645 \u06A9\u0633\u0631 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A\u061F (\u06F1/\u06F3 \u06CC\u0627 \u06F1/\u06F6)",
    options: ["\u06F1/\u06F3", "\u06F1/\u06F6", "\u0647\u0631 \u062F\u0648 \u0628\u0631\u0627\u0628\u0631\u0646\u062F", "\u06F1/\u06F6 \u0686\u0648\u0646 \u06F6 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A"],
    correctAnswerIndex: 0,
    explanation: "\u0648\u0642\u062A\u06CC \u0635\u0648\u0631\u062A\u200C\u0647\u0627 \u0628\u0631\u0627\u0628\u0631\u0646\u062F\u060C \u06A9\u0633\u0631\u06CC \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A \u06A9\u0647 \u0645\u062E\u0631\u062C\u0634 \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631 \u0628\u0627\u0634\u062F (\u0628\u0647 \u062A\u06A9\u0647\u200C\u0647\u0627\u06CC \u06A9\u0645\u062A\u0631\u06CC \u062A\u0642\u0633\u06CC\u0645 \u0634\u062F\u0647 \u0648 \u062A\u06A9\u0647\u200C\u0647\u0627 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u0646\u062F): \u06F1/\u06F3 > \u06F1/\u06F6.",
    hint: "\u0627\u06AF\u0631 \u06CC\u06A9 \u067E\u06CC\u062A\u0632\u0627 \u0631\u0627 \u0628\u06CC\u0646 \u06F3 \u0646\u0641\u0631 \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646\u06CC \u062A\u06A9\u0647 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC \u0645\u06CC\u200C\u0631\u0633\u062F \u06CC\u0627 \u0628\u06CC\u0646 \u06F6 \u0646\u0641\u0631\u061F"
  },
  {
    id: "fr_m2",
    chapterId: "fractions",
    difficulty: "medium",
    question: "\u06A9\u062F\u0627\u0645 \u06A9\u0633\u0631 \u0628\u0627 \u06A9\u0633\u0631 \u06F2/\u06F4 \u0645\u0633\u0627\u0648\u06CC \u0627\u0633\u062A\u061F",
    options: ["\u06F1/\u06F3", "\u06F1/\u06F2", "\u06F3/\u06F4", "\u06F2/\u06F8"],
    correctAnswerIndex: 1,
    explanation: "\u06F2 \u0642\u0633\u0645\u062A \u0627\u0632 \u06F4 \u0642\u0633\u0645\u062A \u06CC\u0639\u0646\u06CC \u062F\u0642\u06CC\u0642\u0627\u064B \u0646\u0635\u0641 \u0634\u06A9\u0644. \u06A9\u0633\u0631 \u0645\u0633\u0627\u0648\u06CC \u0628\u0627 \u0622\u0646 \u06F1/\u06F2 \u0627\u0633\u062A.",
    hint: "\u0627\u06AF\u0631 \u0635\u0648\u0631\u062A \u0648 \u0645\u062E\u0631\u062C \u06F2/\u06F4 \u0631\u0627 \u0628\u0631 \u06F2 \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646\u06CC\u0645\u060C \u0628\u0647 \u0686\u0647 \u06A9\u0633\u0631\u06CC \u0645\u06CC\u200C\u0631\u0633\u06CC\u0645\u061F"
  },
  {
    id: "fr_m3",
    chapterId: "fractions",
    difficulty: "medium",
    question: "\u062F\u0631 \u06CC\u06A9 \u062C\u0639\u0628\u0647 \u06F8 \u0645\u062F\u0627\u062F \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F \u06A9\u0647 \u06F3 \u062A\u0627\u06CC \u0622\u0646\u200C\u0647\u0627 \u0642\u0631\u0645\u0632 \u0648 \u0628\u0642\u06CC\u0647 \u0622\u0628\u06CC \u0647\u0633\u062A\u0646\u062F. \u0686\u0647 \u06A9\u0633\u0631\u06CC \u0627\u0632 \u0645\u062F\u0627\u062F\u0647\u0627 \u0622\u0628\u06CC \u0627\u0633\u062A\u061F",
    options: ["\u06F3/\u06F8", "\u06F5/\u06F8", "\u06F8/\u06F5", "\u06F5/\u06F3"],
    correctAnswerIndex: 1,
    explanation: "\u062A\u0639\u062F\u0627\u062F \u0645\u062F\u0627\u062F\u0647\u0627\u06CC \u0622\u0628\u06CC: \u06F8 - \u06F3 = \u06F5. \u067E\u0633 \u06A9\u0633\u0631 \u0645\u062F\u0627\u062F\u0647\u0627\u06CC \u0622\u0628\u06CC \u06F5/\u06F8 \u0627\u0633\u062A.",
    hint: "\u0627\u0648\u0644 \u062A\u0639\u062F\u0627\u062F \u0645\u062F\u0627\u062F\u0647\u0627\u06CC \u0622\u0628\u06CC \u0631\u0627 \u067E\u06CC\u062F\u0627 \u06A9\u0646 (\u06F8 \u0645\u0646\u0647\u0627\u06CC \u06F3)."
  },
  {
    id: "fr_m4",
    chapterId: "fractions",
    difficulty: "medium",
    question: "\u06CC\u06A9 \u0634\u06A9\u0644 \u0628\u0647 \u06F3 \u0642\u0633\u0645\u062A \u062A\u0642\u0633\u06CC\u0645 \u0634\u062F\u0647 \u0627\u0645\u0627 \u0642\u0633\u0645\u062A\u200C\u0647\u0627 \u0645\u0633\u0627\u0648\u06CC \u0646\u06CC\u0633\u062A\u0646\u062F. \u0622\u06CC\u0627 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646 \u06AF\u0641\u062A \u0647\u0631 \u0642\u0633\u0645\u062A \u06F1/\u06F3 \u0634\u06A9\u0644 \u0627\u0633\u062A\u061F",
    options: ["\u0628\u0644\u0647\u060C \u0686\u0648\u0646 \u06F3 \u0642\u0633\u0645\u062A \u0627\u0633\u062A", "\u062E\u06CC\u0631\u060C \u0686\u0648\u0646 \u0634\u0631\u0637 \u06A9\u0633\u0631 \u0627\u06CC\u0646 \u0627\u0633\u062A \u06A9\u0647 \u0642\u0633\u0645\u062A\u200C\u0647\u0627 \u06A9\u0627\u0645\u0644\u0627\u064B \u0645\u0633\u0627\u0648\u06CC \u0628\u0627\u0634\u0646\u062F", "\u0628\u0633\u062A\u06AF\u06CC \u0628\u0647 \u0631\u0646\u06AF \u0634\u06A9\u0644 \u062F\u0627\u0631\u062F", "\u0641\u0642\u0637 \u0627\u06AF\u0631 \u0645\u062B\u0644\u062B \u0628\u0627\u0634\u062F \u0628\u0644\u0647"],
    correctAnswerIndex: 1,
    explanation: "\u0645\u0647\u0645\u200C\u062A\u0631\u06CC\u0646 \u0642\u0627\u0646\u0648\u0646 \u06A9\u0633\u0631 \u0627\u06CC\u0646 \u0627\u0633\u062A \u06A9\u0647 \u0648\u0627\u062D\u062F \u0628\u0627\u06CC\u062F \u0628\u0647 \u0642\u0633\u0645\u062A\u200C\u0647\u0627\u06CC \u06A9\u0627\u0645\u0644\u0627\u064B \u0645\u0633\u0627\u0648\u06CC \u0648 \u0647\u0645\u200C\u0627\u0646\u062F\u0627\u0632\u0647 \u062A\u0642\u0633\u06CC\u0645 \u0634\u0648\u062F.",
    hint: "\u0622\u06CC\u0627 \u062A\u06A9\u0647\u200C\u0647\u0627 \u0647\u0645\u200C\u0627\u0646\u062F\u0627\u0632\u0647 \u0647\u0633\u062A\u0646\u062F\u061F \u0627\u06AF\u0631 \u0645\u0633\u0627\u0648\u06CC \u0646\u0628\u0627\u0634\u0646\u062F \u06A9\u0633\u0631 \u062F\u0631\u0633\u062A \u0646\u06CC\u0633\u062A."
  },
  {
    id: "fr_m5",
    chapterId: "fractions",
    difficulty: "medium",
    question: "\u06CC\u06A9 \u0646\u0648\u0627\u0631 \u06A9\u0627\u063A\u0630\u06CC \u0628\u0647 \u0637\u0648\u0644 \u06F1\u06F2 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u062F\u0627\u0631\u06CC\u0645. \u06F3/\u06F4 \u0637\u0648\u0644 \u0627\u06CC\u0646 \u0646\u0648\u0627\u0631 \u0686\u0646\u062F \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0627\u0633\u062A\u061F",
    options: ["\u06F3 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F9 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F1\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631"],
    correctAnswerIndex: 2,
    explanation: "\u0627\u0628\u062A\u062F\u0627 \u06F1/\u06F4 \u0637\u0648\u0644 \u0646\u0648\u0627\u0631 \u0631\u0627 \u062D\u0633\u0627\u0628 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645: \u06F1\u06F2 \xF7 \u06F4 = \u06F3 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631. \u0633\u067E\u0633 \u06F3/\u06F4 \u0622\u0646 \u0645\u06CC\u200C\u0634\u0648\u062F: \u06F3 \xD7 \u06F3 = \u06F9 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631.",
    hint: "\u06F1\u06F2 \u0631\u0627 \u0628\u0631 \u06F4 \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646 \u0648 \u062C\u0648\u0627\u0628 \u0631\u0627 \u062F\u0631 \u06F3 \u0636\u0631\u0628 \u06A9\u0646."
  },
  // --- سخت (Hard) ---
  {
    id: "fr_h1",
    chapterId: "fractions",
    difficulty: "hard",
    question: "\u062F\u0631 \u062A\u0633\u0627\u0648\u06CC \u06A9\u0633\u0631\u0647\u0627\u06CC \u0631\u0648\u0628\u0647\u200C\u0631\u0648\u060C \u0628\u0647 \u062C\u0627\u06CC \u0639\u0644\u0627\u0645\u062A \u0633\u0648\u0627\u0644 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F\u061F  \u06F2/\u06F5 = \u061F/\u06F1\u06F0",
    options: ["\u06F3", "\u06F4", "\u06F5", "\u06F6"],
    correctAnswerIndex: 1,
    explanation: "\u0645\u062E\u0631\u062C \u06F5 \u062F\u0631 \u06F2 \u0636\u0631\u0628 \u0634\u062F\u0647 \u062A\u0627 \u06F1\u06F0 \u0634\u0648\u062F\u060C \u067E\u0633 \u0635\u0648\u0631\u062A \u06F2 \u0647\u0645 \u0628\u0627\u06CC\u062F \u062F\u0631 \u06F2 \u0636\u0631\u0628 \u0634\u0648\u062F: \u06F2 \xD7 \u06F2 = \u06F4.",
    hint: "\u0628\u0628\u06CC\u0646 \u0645\u062E\u0631\u062C (\u06F5) \u0636\u0631\u0628 \u062F\u0631 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0634\u062F\u0647 \u062A\u0627 \u0628\u0634\u0648\u062F \u06F1\u06F0\u061B \u0635\u0648\u0631\u062A \u0631\u0627 \u0647\u0645 \u062F\u0631 \u0647\u0645\u0627\u0646 \u0636\u0631\u0628 \u06A9\u0646!"
  },
  {
    id: "fr_h2",
    chapterId: "fractions",
    difficulty: "hard",
    question: "\u067E\u0627\u0631\u0633\u0627 \u06F1/\u06F5 \u067E\u0648\u0644\u0634 \u0631\u0627 \u062E\u0648\u0631\u0627\u06A9\u06CC \u062E\u0631\u06CC\u062F \u0648 \u06F2/\u06F5 \u0622\u0646 \u0631\u0627 \u06CC\u06A9 \u062F\u0641\u062A\u0631 \u062E\u0631\u06CC\u062F. \u0686\u0647 \u06A9\u0633\u0631\u06CC \u0627\u0632 \u06A9\u0644 \u067E\u0648\u0644\u0634 \u0628\u0631\u0627\u06CC\u0634 \u0628\u0627\u0642\u06CC \u0645\u0627\u0646\u062F\u0647 \u0627\u0633\u062A\u061F",
    options: ["\u06F3/\u06F5", "\u06F2/\u06F5", "\u06F1/\u06F5", "\u06F4/\u06F5"],
    correctAnswerIndex: 1,
    explanation: "\u062E\u0631\u062C \u0634\u062F\u0647\u200C\u0647\u0627: \u06F1/\u06F5 + \u06F2/\u06F5 = \u06F3/\u06F5. \u06A9\u0644 \u067E\u0648\u0644 \u06F5/\u06F5 \u0627\u0633\u062A: \u06F5/\u06F5 - \u06F3/\u06F5 = \u06F2/\u06F5 \u0628\u0627\u0642\u06CC \u0645\u0627\u0646\u062F\u0647 \u0627\u0633\u062A.",
    hint: "\u06A9\u0633\u0631\u0647\u0627\u06CC \u062E\u0631\u062C \u0634\u062F\u0647 \u0631\u0627 \u062C\u0645\u0639 \u06A9\u0646 (\u06F3/\u06F5)\u060C \u0628\u0639\u062F \u0627\u0632 \u06CC\u06A9 \u0648\u0627\u062D\u062F \u06A9\u0627\u0645\u0644 (\u06F5/\u06F5) \u06A9\u0645 \u06A9\u0646."
  },
  {
    id: "fr_h3",
    chapterId: "fractions",
    difficulty: "hard",
    question: "\u06A9\u062F\u0627\u0645\u200C\u06CC\u06A9 \u0627\u0632 \u06A9\u0633\u0631\u0647\u0627\u06CC \u0632\u06CC\u0631 \u0627\u0632 \u06F1/\u06F2 (\u0646\u0635\u0641) \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A\u061F",
    options: ["\u06F2/\u06F6", "\u06F3/\u06F8", "\u06F4/\u06F6", "\u06F1/\u06F4"],
    correctAnswerIndex: 2,
    explanation: "\u0646\u0635\u0641 \u06A9\u0633\u0631 \u0628\u0627 \u0645\u062E\u0631\u062C \u06F6 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u06F3/\u06F6 \u0627\u0633\u062A. \u06A9\u0633\u0631 \u06F4/\u06F6 \u0686\u0648\u0646 \u0635\u0648\u0631\u062A\u0634 \u06F4 \u0627\u0632 \u06F3 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A\u060C \u0627\u0632 \u0646\u0635\u0641 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A.",
    hint: "\u0646\u0635\u0641 \u0645\u062E\u0631\u062C \u06F6 \u0645\u06CC\u200C\u0634\u0648\u062F \u06F3. \u067E\u0633 \u0647\u0631 \u06A9\u0633\u0631\u06CC \u06A9\u0647 \u0635\u0648\u0631\u062A\u0634 \u0627\u0632 \u06F3 \u0628\u06CC\u0634\u062A\u0631 \u0628\u0627\u0634\u062F\u060C \u0627\u0632 \u0646\u0635\u0641 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A."
  },
  {
    id: "fr_h4",
    chapterId: "fractions",
    difficulty: "hard",
    question: "\u0631\u0648\u06CC \u0645\u062D\u0648\u0631 \u0627\u0639\u062F\u0627\u062F\u060C \u0641\u0627\u0635\u0644\u0647 \u06F0 \u062A\u0627 \u06F1 \u0628\u0647 \u06F8 \u0642\u0633\u0645\u062A \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u0634\u062F\u0647 \u0627\u0633\u062A. \u06A9\u062F\u0627\u0645 \u06A9\u0633\u0631 \u06F2 \u0648\u0627\u062D\u062F \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631 \u0627\u0632 \u06F7/\u06F8 \u0627\u0633\u062A\u061F",
    options: ["\u06F5/\u06F8", "\u06F4/\u06F8", "\u06F3/\u06F8", "\u06F6/\u06F8"],
    correctAnswerIndex: 0,
    explanation: "\u062F\u0648 \u0642\u0633\u0645\u062A \u0642\u0628\u0644 \u0627\u0632 \u06F7/\u06F8 \u0631\u0648\u06CC \u0645\u062D\u0648\u0631: \u06F7/\u06F8 - \u06F2/\u06F8 = \u06F5/\u06F8.",
    hint: "\u0627\u0632 \u0635\u0648\u0631\u062A \u0639\u062F\u062F \u06F7\u060C \u062F\u0648 \u062A\u0627 \u06A9\u0645 \u06A9\u0646 \u0686\u0648\u0646 \u0645\u062E\u0631\u062C\u200C\u0647\u0627 \u0645\u0633\u0627\u0648\u06CC \u0647\u0633\u062A\u0646\u062F."
  },
  {
    id: "fr_h5",
    chapterId: "fractions",
    difficulty: "hard",
    question: "\u0627\u06AF\u0631 \u06F1/\u06F4 \u067E\u0648\u0644 \u0646\u0648\u06CC\u062F \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u06F8\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0628\u0627\u0634\u062F\u060C \u06A9\u0644 \u067E\u0648\u0644 \u0646\u0648\u06CC\u062F \u0686\u0646\u062F \u062A\u0648\u0645\u0627\u0646 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F1\u06F6\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F2\u06F4\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F3\u06F2\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646"],
    correctAnswerIndex: 3,
    explanation: "\u0648\u0642\u062A\u06CC \u06F1 \u0642\u0633\u0645\u062A \u0627\u0632 \u06F4 \u0642\u0633\u0645\u062A \u06F8\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0627\u0633\u062A\u060C \u06A9\u0644 \u067E\u0648\u0644 \u06F4 \u0628\u0631\u0627\u0628\u0631 \u0622\u0646 \u0627\u0633\u062A: \u06F8\u060C\u06F0\u06F0\u06F0 \xD7 \u06F4 = \u06F3\u06F2\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646.",
    hint: "\u06F8\u060C\u06F0\u06F0\u06F0 \u0631\u0627 \u062F\u0631 \u06F4 \u0636\u0631\u0628 \u06A9\u0646 \u062A\u0627 \u06A9\u0644 \u067E\u0648\u0644 \u0628\u0647 \u062F\u0633\u062A \u0622\u06CC\u062F."
  }
];

// src/data/curriculum/quizzes/multiplicationDivision.ts
var multiplicationDivisionQuizzes = [
  // --- آسان (Easy) ---
  {
    id: "md_e1",
    chapterId: "multiplication_division",
    difficulty: "easy",
    question: "\u0639\u0628\u0627\u0631\u062A \u062C\u0645\u0639 \u062A\u06A9\u0631\u0627\u0631\u06CC \u06F4 + \u06F4 + \u06F4 + \u06F4 + \u06F4 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u06A9\u062F\u0627\u0645 \u0639\u0628\u0627\u0631\u062A \u0636\u0631\u0628 \u0627\u0633\u062A\u061F",
    options: ["\u06F4 \xD7 \u06F4", "\u06F5 \xD7 \u06F4", "\u06F5 \xD7 \u06F5", "\u06F4 + \u06F5"],
    correctAnswerIndex: 1,
    explanation: "\u0639\u062F\u062F \u06F4 \u0628\u0647 \u062A\u0639\u062F\u0627\u062F \u06F5 \u0628\u0627\u0631 \u062A\u06A9\u0631\u0627\u0631 \u0634\u062F\u0647 \u0627\u0633\u062A\u060C \u0628\u0646\u0627\u0628\u0631\u0627\u06CC\u0646 \u0636\u0631\u0628 \u0622\u0646 \u06F5 \xD7 \u06F4 = \u06F2\u06F0 \u0627\u0633\u062A.",
    hint: "\u0628\u0634\u0645\u0627\u0631 \u0686\u0646\u062F \u062A\u0627 \u0639\u062F\u062F \u06F4 \u062F\u0627\u0631\u06CC\u0645\u061F \u06F5 \u062A\u0627 \u06F4 \u062A\u0627\u06CC\u06CC!"
  },
  {
    id: "md_e2",
    chapterId: "multiplication_division",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F6 \xD7 \u06F7 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F3\u06F6", "\u06F4\u06F0", "\u06F4\u06F2", "\u06F4\u06F8"],
    correctAnswerIndex: 2,
    explanation: "\u0627\u0632 \u062C\u062F\u0648\u0644 \u0636\u0631\u0628 \u0645\u06CC\u200C\u062F\u0627\u0646\u06CC\u0645 \u06A9\u0647 \u06F6 \xD7 \u06F7 = \u06F4\u06F2 \u0627\u0633\u062A.",
    hint: "\u06F6 \u062F\u0633\u062A\u0647 \u06F7 \u062A\u0627\u06CC\u06CC \u0628\u0631\u0627\u0628\u0631 \u06F4\u06F2 \u0627\u0633\u062A."
  },
  {
    id: "md_e3",
    chapterId: "multiplication_division",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F9 \xD7 \u06F0 \u0648 \u06F8 \xD7 \u06F1 \u0628\u0647 \u062A\u0631\u062A\u06CC\u0628 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F9 \u0648 \u06F8", "\u06F0 \u0648 \u06F8", "\u06F0 \u0648 \u06F1", "\u06F9 \u0648 \u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u0647\u0631 \u0639\u062F\u062F \u0636\u0631\u0628 \u062F\u0631 \u0635\u0641\u0631 \u0628\u0631\u0627\u0628\u0631 \u0635\u0641\u0631 \u0645\u06CC\u200C\u0634\u0648\u062F (\u06F9 \xD7 \u06F0 = \u06F0) \u0648 \u0647\u0631 \u0639\u062F\u062F \u0636\u0631\u0628 \u062F\u0631 \u06CC\u06A9 \u0628\u0631\u0627\u0628\u0631 \u062E\u0648\u062F\u0634 \u0645\u06CC\u200C\u0634\u0648\u062F (\u06F8 \xD7 \u06F1 = \u06F8).",
    hint: "\u0636\u0631\u0628 \u062F\u0631 \u0635\u0641\u0631 \u0639\u062F\u062F \u0631\u0627 \u0635\u0641\u0631 \u0645\u06CC\u200C\u06A9\u0646\u062F \u0648 \u0636\u0631\u0628 \u062F\u0631 \u06CC\u06A9 \u062E\u0648\u062F \u0639\u062F\u062F \u0631\u0627 \u0628\u0631\u0645\u06CC\u200C\u06AF\u0631\u062F\u0627\u0646\u062F."
  },
  {
    id: "md_e4",
    chapterId: "multiplication_division",
    difficulty: "easy",
    question: "\u06F1\u06F8 \u0633\u06CC\u0628 \u0631\u0627 \u0628\u06CC\u0646 \u06F3 \u06A9\u0648\u062F\u06A9 \u0628\u0647 \u0637\u0648\u0631 \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645. \u0628\u0647 \u0647\u0631 \u06A9\u0648\u062F\u06A9 \u0686\u0646\u062F \u0633\u06CC\u0628 \u0645\u06CC\u200C\u0631\u0633\u062F\u061F",
    options: ["\u06F5", "\u06F6", "\u06F7", "\u06F9"],
    correctAnswerIndex: 1,
    explanation: "\u06F1\u06F8 \xF7 \u06F3 = \u06F6\u060C \u0632\u06CC\u0631\u0627 \u06F6 \xD7 \u06F3 = \u06F1\u06F8 \u0627\u0633\u062A.",
    hint: "\u0641\u06A9\u0631 \u06A9\u0646 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0636\u0631\u0628 \u062F\u0631 \u06F3 \u0645\u06CC\u200C\u0634\u0648\u062F \u06F1\u06F8\u061F"
  },
  {
    id: "md_e5",
    chapterId: "multiplication_division",
    difficulty: "easy",
    question: "\u0628\u0627 \u062A\u0648\u062C\u0647 \u0628\u0647 \u062E\u0627\u0635\u06CC\u062A \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC \u062F\u0631 \u0636\u0631\u0628\u060C \u0627\u06AF\u0631 \u06F5 \xD7 \u06F9 = \u06F4\u06F5 \u0628\u0627\u0634\u062F\u060C \u062D\u0627\u0635\u0644 \u06F9 \xD7 \u06F5 \u0686\u06CC\u0633\u062A\u061F",
    options: ["\u06F4\u06F0", "\u06F4\u06F5", "\u06F5\u06F0", "\u06F5\u06F4"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0631 \u0636\u0631\u0628 \u062C\u0627\u0628\u0647\u200C\u062C\u0627 \u06A9\u0631\u062F\u0646 \u0639\u062F\u062F\u0647\u0627 \u062D\u0627\u0635\u0644 \u0631\u0627 \u062A\u063A\u06CC\u06CC\u0631 \u0646\u0645\u06CC\u200C\u062F\u0647\u062F: \u06F5 \xD7 \u06F9 = \u06F9 \xD7 \u06F5 = \u06F4\u06F5.",
    hint: "\u062E\u0627\u0635\u06CC\u062A \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC: \u062A\u0631\u062A\u06CC\u0628 \u0636\u0631\u0628 \u0639\u062F\u062F\u0647\u0627 \u062D\u0627\u0635\u0644 \u0631\u0627 \u0639\u0648\u0636 \u0646\u0645\u06CC\u200C\u06A9\u0646\u062F."
  },
  // --- متوسط (Medium) ---
  {
    id: "md_m1",
    chapterId: "multiplication_division",
    difficulty: "medium",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F7 \xD7 \u06F8 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F5\u06F4", "\u06F5\u06F6", "\u06F5\u06F8", "\u06F6\u06F4"],
    correctAnswerIndex: 1,
    explanation: "\u06F7 \u0636\u0631\u0628 \u062F\u0631 \u06F8 \u0628\u0631\u0627\u0628\u0631 \u06F5\u06F6 \u0627\u0633\u062A.",
    hint: "\u06F7 \u062F\u0633\u062A\u0647 \u06F8 \u062A\u0627\u06CC\u06CC \u0628\u0631\u0627\u0628\u0631 \u06F5\u06F6 \u0645\u06CC\u200C\u0634\u0648\u062F."
  },
  {
    id: "md_m2",
    chapterId: "multiplication_division",
    difficulty: "medium",
    question: "\u0627\u0632 \u0639\u0628\u0627\u0631\u062A \u0636\u0631\u0628 \u06F6 \xD7 \u06F4 = \u06F2\u06F4 \u06A9\u062F\u0627\u0645 \u0639\u0628\u0627\u0631\u062A \u062A\u0642\u0633\u06CC\u0645 \u0632\u06CC\u0631 \u0646\u062A\u06CC\u062C\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u061F",
    options: ["\u06F2\u06F4 \xF7 \u06F3 = \u06F8", "\u06F2\u06F4 \xF7 \u06F6 = \u06F4", "\u06F2\u06F4 \xF7 \u06F2 = \u06F1\u06F2", "\u06F6 \xF7 \u06F4 = \u06F2"],
    correctAnswerIndex: 1,
    explanation: "\u0647\u0631 \u0636\u0631\u0628 \u062F\u0648 \u062A\u0642\u0633\u06CC\u0645 \u0645\u062A\u0646\u0627\u0638\u0631 \u062F\u0627\u0631\u062F: \u06F2\u06F4 \xF7 \u06F6 = \u06F4 \u0648 \u06F2\u06F4 \xF7 \u06F4 = \u06F6.",
    hint: "\u06A9\u0644 (\u06F2\u06F4) \u062A\u0642\u0633\u06CC\u0645 \u0628\u0631 \u06CC\u06A9\u06CC \u0627\u0632 \u0639\u0627\u0645\u0644\u200C\u0647\u0627\u06CC \u0636\u0631\u0628 \u0628\u0627\u06CC\u062F \u0639\u0627\u0645\u0644 \u062F\u06CC\u06AF\u0631 \u0631\u0627 \u0628\u062F\u0647\u062F."
  },
  {
    id: "md_m3",
    chapterId: "multiplication_division",
    difficulty: "medium",
    question: "\u0645\u0631\u06CC\u0645 \u06F4 \u0628\u0633\u062A\u0647 \u0645\u062F\u0627\u062F \u0631\u0646\u06AF\u06CC \u06F6 \u062A\u0627\u06CC\u06CC \u062E\u0631\u06CC\u062F. \u0627\u0648 \u062F\u0631 \u0645\u062C\u0645\u0648\u0639 \u0686\u0646\u062F \u0645\u062F\u0627\u062F \u0631\u0646\u06AF\u06CC \u062F\u0627\u0631\u062F\u061F",
    options: ["\u06F2\u06F0", "\u06F2\u06F2", "\u06F2\u06F4", "\u06F2\u06F6"],
    correctAnswerIndex: 2,
    explanation: "\u06F4 \u0628\u0633\u062A\u0647 \u06F6 \u062A\u0627\u06CC\u06CC \u06CC\u0639\u0646\u06CC \u06F4 \xD7 \u06F6 = \u06F2\u06F4 \u0645\u062F\u0627\u062F \u0631\u0646\u06AF\u06CC.",
    hint: "\u062A\u0639\u062F\u0627\u062F \u0628\u0633\u062A\u0647\u200C\u0647\u0627 (\u06F4) \u0631\u0627 \u062F\u0631 \u062A\u0639\u062F\u0627\u062F \u0647\u0631 \u0628\u0633\u062A\u0647 (\u06F6) \u0636\u0631\u0628 \u06A9\u0646."
  },
  {
    id: "md_m4",
    chapterId: "multiplication_division",
    difficulty: "medium",
    question: "\u06CC\u06A9 \u0628\u0627\u063A\u0628\u0627\u0646 \u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u062F \u06F3\u06F5 \u0634\u0627\u062E\u0647 \u06AF\u0644 \u0631\u0632 \u0631\u0627 \u062F\u0631 \u062F\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u06F5 \u062A\u0627\u06CC\u06CC \u0628\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC \u06A9\u0646\u062F. \u0627\u0648 \u0686\u0646\u062F \u062F\u0633\u062A\u0647 \u06AF\u0644 \u062F\u0631\u0633\u062A \u0645\u06CC\u200C\u06A9\u0646\u062F\u061F",
    options: ["\u06F6 \u062F\u0633\u062A\u0647", "\u06F7 \u062F\u0633\u062A\u0647", "\u06F8 \u062F\u0633\u062A\u0647", "\u06F9 \u062F\u0633\u062A\u0647"],
    correctAnswerIndex: 1,
    explanation: "\u06F3\u06F5 \xF7 \u06F5 = \u06F7 \u062F\u0633\u062A\u0647\u060C \u0632\u06CC\u0631\u0627 \u06F7 \xD7 \u06F5 = \u06F3\u06F5.",
    hint: "\u0686\u0647 \u0639\u062F\u062F\u06CC \u0636\u0631\u0628 \u062F\u0631 \u06F5 \u0645\u06CC\u200C\u0634\u0648\u062F \u06F3\u06F5\u061F"
  },
  {
    id: "md_m5",
    chapterId: "multiplication_division",
    difficulty: "medium",
    question: "\u06CC\u06A9 \u062E\u0631\u06AF\u0648\u0634 \u0631\u0648\u06CC \u0645\u062D\u0648\u0631 \u0627\u0639\u062F\u0627\u062F \u0627\u0632 \u0646\u0642\u0637\u0647 \u06F0 \u0634\u0631\u0648\u0639 \u06A9\u0631\u062F\u0647 \u0648 \u06F4 \u067E\u0631\u0634\u0650 \u06F3\u062A\u0627\u06CC\u06CC \u0628\u0647 \u0633\u0645\u062A \u062C\u0644\u0648 \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u062F\u0647\u062F. \u0627\u0648 \u0631\u0648\u06CC \u0686\u0647 \u0639\u062F\u062F\u06CC \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F\u061F",
    options: ["\u06F7", "\u06F1\u06F0", "\u06F1\u06F2", "\u06F1\u06F4"],
    correctAnswerIndex: 2,
    explanation: "\u06F4 \u067E\u0631\u0634 \u06F3\u062A\u0627\u06CC\u06CC \u06CC\u0639\u0646\u06CC \u06F4 \xD7 \u06F3 = \u06F1\u06F2.",
    hint: "\u06F4 \u0628\u0627\u0631 \u06F3 \u062A\u0627 \u06F3 \u062A\u0627 \u062C\u0644\u0648 \u0628\u0631\u0648: \u06F3\u060C \u06F6\u060C \u06F9\u060C \u06F1\u06F2."
  },
  // --- سخت (Hard) ---
  {
    id: "md_h1",
    chapterId: "multiplication_division",
    difficulty: "hard",
    question: "\u062F\u0631 \u062C\u062F\u0648\u0644 \u0636\u0631\u0628 \u0639\u062F\u062F \u06F9\u060C \u0645\u062C\u0645\u0648\u0639 \u0627\u0631\u0642\u0627\u0645 \u062D\u0627\u0635\u0644\u200C\u0636\u0631\u0628\u200C\u0647\u0627 (\u0645\u062B\u0644\u0627\u064B \u06F1\u06F8\u060C \u06F2\u06F7\u060C \u06F3\u06F6\u060C ...) \u0647\u0645\u06CC\u0634\u0647 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0627\u0633\u062A\u061F",
    options: ["\u06F8", "\u06F9", "\u06F1\u06F0", "\u06F1\u06F2"],
    correctAnswerIndex: 1,
    explanation: "\u0648\u06CC\u0698\u06AF\u06CC \u0634\u06AF\u0641\u062A\u200C\u0627\u0646\u06AF\u06CC\u0632 \u062C\u062F\u0648\u0644 \u0636\u0631\u0628 \u06F9: \u0645\u062C\u0645\u0648\u0639 \u0627\u0631\u0642\u0627\u0645 \u0647\u0645\u06CC\u0634\u0647 \u06F9 \u0627\u0633\u062A (\u06F1+\u06F8=\u06F9\u060C \u06F2+\u06F7=\u06F9\u060C \u06F3+\u06F6=\u06F9\u060C \u06F4+\u06F5=\u06F9 \u0648...).",
    hint: "\u0627\u0631\u0642\u0627\u0645 \u062D\u0627\u0635\u0644 \u06F1\u06F8 (\u06F1+\u06F8) \u06CC\u0627 \u06F2\u06F7 (\u06F2+\u06F7) \u0631\u0627 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u06A9\u0646."
  },
  {
    id: "md_h2",
    chapterId: "multiplication_division",
    difficulty: "hard",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F6 \xD7 \u06F7 \u0631\u0627 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646 \u0628\u0647 \u0635\u0648\u0631\u062A (\u06F6 \xD7 \u06F5) + (\u06F6 \xD7 \u06F2) \u062E\u0631\u062F \u06A9\u0631\u062F \u0648 \u0646\u0648\u0634\u062A. \u062D\u0627\u0635\u0644 \u062C\u0645\u0639 \u0627\u06CC\u0646 \u062F\u0648 \u0628\u062E\u0634 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F3\u06F6", "\u06F4\u06F0", "\u06F4\u06F2", "\u06F4\u06F4"],
    correctAnswerIndex: 2,
    explanation: "\u06F6 \xD7 \u06F5 = \u06F3\u06F0 \u0648 \u06F6 \xD7 \u06F2 = \u06F1\u06F2. \u0645\u062C\u0645\u0648\u0639: \u06F3\u06F0 + \u06F1\u06F2 = \u06F4\u06F2.",
    hint: "\u062E\u0627\u0635\u06CC\u062A \u067E\u062E\u0634\u06CC \u0636\u0631\u0628: \u06F3\u06F0 \u0631\u0627 \u0628\u0627 \u06F1\u06F2 \u062C\u0645\u0639 \u06A9\u0646."
  },
  {
    id: "md_h3",
    chapterId: "multiplication_division",
    difficulty: "hard",
    question: "\u0639\u0644\u06CC \u06F3 \u0628\u0633\u062A\u0647 \u062E\u0648\u062F\u06A9\u0627\u0631 \u06F4 \u062A\u0627\u06CC\u06CC \u0648 \u06F2 \u0628\u0633\u062A\u0647 \u062E\u0648\u062F\u06A9\u0627\u0631 \u06F5 \u062A\u0627\u06CC\u06CC \u062F\u0627\u0631\u062F. \u0627\u0648 \u062F\u0631 \u0645\u062C\u0645\u0648\u0639 \u0686\u0646\u062F \u062E\u0648\u062F\u06A9\u0627\u0631 \u062F\u0627\u0631\u062F\u061F",
    options: ["\u06F1\u06F9", "\u06F2\u06F0", "\u06F2\u06F2", "\u06F2\u06F4"],
    correctAnswerIndex: 2,
    explanation: "\u0628\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u0627\u0648\u0644: \u06F3 \xD7 \u06F4 = \u06F1\u06F2 \u062E\u0648\u062F\u06A9\u0627\u0631. \u0628\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u062F\u0648\u0645: \u06F2 \xD7 \u06F5 = \u06F1\u06F0 \u062E\u0648\u062F\u06A9\u0627\u0631. \u0645\u062C\u0645\u0648\u0639: \u06F1\u06F2 + \u06F1\u06F0 = \u06F2\u06F2 \u062E\u0648\u062F\u06A9\u0627\u0631.",
    hint: "\u0627\u0648\u0644 \u0647\u0631 \u062F\u0633\u062A\u0647 \u0631\u0627 \u062C\u062F\u0627\u06AF\u0627\u0646\u0647 \u0636\u0631\u0628 \u06A9\u0646 \u0648 \u0633\u067E\u0633 \u062F\u0648 \u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u0631\u0627 \u062C\u0645\u0639 \u06A9\u0646."
  },
  {
    id: "md_h4",
    chapterId: "multiplication_division",
    difficulty: "hard",
    question: "\u062F\u0631 \u0639\u0628\u0627\u0631\u062A \u0631\u0648\u0628\u0647\u200C\u0631\u0648 \u0639\u062F\u062F \u062F\u0627\u062E\u0644 \u0645\u0631\u0628\u0639 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F  \u25A1 \xD7 \u06F8 = \u06F7\u06F2",
    options: ["\u06F7", "\u06F8", "\u06F9", "\u06F1\u06F0"],
    correctAnswerIndex: 2,
    explanation: "\u06F7\u06F2 \xF7 \u06F8 = \u06F9\u060C \u0632\u06CC\u0631\u0627 \u06F9 \xD7 \u06F8 = \u06F7\u06F2.",
    hint: "\u062C\u062F\u0648\u0644 \u0636\u0631\u0628 \u06F8 \u0631\u0627 \u0645\u0631\u0648\u0631 \u06A9\u0646: \u06F8 \u0636\u0631\u0628 \u062F\u0631 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0628\u0631\u0627\u0628\u0631 \u06F7\u06F2 \u0645\u06CC\u200C\u0634\u0648\u062F\u061F"
  },
  {
    id: "md_h5",
    chapterId: "multiplication_division",
    difficulty: "hard",
    question: "\u06A9\u062F\u0627\u0645 \u0639\u0628\u0627\u0631\u062A \u0632\u06CC\u0631 \u0645\u0642\u062F\u0627\u0631 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC \u062F\u0627\u0631\u062F\u061F",
    options: ["\u06F5 \u062F\u0633\u062A\u0647 \u06F6 \u062A\u0627\u06CC\u06CC", "\u06F4 \u062F\u0633\u062A\u0647 \u06F8 \u062A\u0627\u06CC\u06CC", "\u06F6 \u062F\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC", "\u06F7 \u062F\u0633\u062A\u0647 \u06F4 \u062A\u0627\u06CC\u06CC"],
    correctAnswerIndex: 1,
    explanation: "\u06F5\xD7\u06F6=\u06F3\u06F0\u060C \u06F4\xD7\u06F8=\u06F3\u06F2\u060C \u06F6\xD7\u06F5=\u06F3\u06F0\u060C \u06F7\xD7\u06F4=\u06F2\u06F8. \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC\u0646 \u0645\u0642\u062F\u0627\u0631 \u06F3\u06F2 \u0645\u062A\u0639\u0644\u0642 \u0628\u0647 \u06F4 \u062F\u0633\u062A\u0647 \u06F8 \u062A\u0627\u06CC\u06CC \u0627\u0633\u062A.",
    hint: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u0647\u0631 \u06AF\u0632\u06CC\u0646\u0647 \u0631\u0627 \u062D\u0633\u0627\u0628 \u06A9\u0646: \u06F3\u06F0\u060C \u06F3\u06F2\u060C \u06F3\u06F0\u060C \u06F2\u06F8."
  }
];

// src/data/curriculum/quizzes/perimeterArea.ts
var perimeterAreaQuizzes = [
  // --- آسان (Easy) ---
  {
    id: "pa_e1",
    chapterId: "perimeter_area",
    difficulty: "easy",
    question: "\u0645\u062D\u06CC\u0637 \u06CC\u0639\u0646\u06CC \u0627\u0646\u062F\u0627\u0632\u0647 ............. \u06CC\u06A9 \u0634\u06A9\u0644 \u0648 \u0645\u0633\u0627\u062D\u062A \u06CC\u0639\u0646\u06CC \u0627\u0646\u062F\u0627\u0632\u0647 ............. \u0622\u0646 \u0634\u06A9\u0644.",
    options: ["\u0633\u0637\u062D \u062F\u0627\u062E\u0644 - \u062F\u0648\u0631 \u062A\u0627 \u062F\u0648\u0631", "\u062F\u0648\u0631 \u062A\u0627 \u062F\u0648\u0631 - \u0633\u0637\u062D \u062F\u0627\u062E\u0644", "\u062E\u0637 \u062A\u0642\u0627\u0631\u0646 - \u06AF\u0648\u0634\u0647\u200C\u0647\u0627", "\u0642\u0637\u0631\u0647\u0627 - \u0627\u0636\u0644\u0627\u0639"],
    correctAnswerIndex: 1,
    explanation: "\u0645\u062D\u06CC\u0637 \u0627\u0646\u062F\u0627\u0632\u0647 \u062E\u0637 \u062F\u0648\u0631 \u062A\u0627 \u062F\u0648\u0631 \u0634\u06A9\u0644 \u0627\u0633\u062A \u0648 \u0645\u0633\u0627\u062D\u062A \u0627\u0646\u062F\u0627\u0632\u0647 \u0633\u0637\u062D \u0648 \u0641\u0636\u0627\u06CC \u062F\u0627\u062E\u0644 \u0634\u06A9\u0644 \u0627\u0633\u062A.",
    hint: "\u0645\u062D\u06CC\u0637 \u0645\u062B\u0644 \u062F\u06CC\u0648\u0627\u0631\u06A9\u0634\u06CC \u062F\u0648\u0631 \u0628\u0627\u063A\u0686\u0647 \u0627\u0633\u062A\u060C \u0645\u0633\u0627\u062D\u062A \u0645\u062B\u0644 \u0686\u0645\u0646\u200C\u06A9\u0627\u0631\u06CC \u062F\u0627\u062E\u0644 \u0628\u0627\u063A\u0686\u0647!"
  },
  {
    id: "pa_e2",
    chapterId: "perimeter_area",
    difficulty: "easy",
    question: "\u0645\u062D\u06CC\u0637 \u06CC\u06A9 \u0645\u062B\u0644\u062B \u0645\u062A\u0633\u0627\u0648\u06CC\u200C\u0627\u0644\u0627\u0636\u0644\u0627\u0639 \u0628\u0647 \u0636\u0644\u0639 \u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0686\u0646\u062F \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0627\u0633\u062A\u061F",
    options: ["\u06F1\u06F2", "\u06F1\u06F6", "\u06F1\u06F8", "\u06F2\u06F4"],
    correctAnswerIndex: 2,
    explanation: "\u0645\u062B\u0644\u062B \u0645\u062A\u0633\u0627\u0648\u06CC\u200C\u0627\u0644\u0627\u0636\u0644\u0627\u0639 \u06F3 \u0636\u0644\u0639 \u0645\u0633\u0627\u0648\u06CC \u062F\u0627\u0631\u062F: \u06F3 \xD7 \u06F6 = \u06F1\u06F8 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631.",
    hint: "\u06F3 \u0636\u0644\u0639 \u0645\u0633\u0627\u0648\u06CC \u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631\u06CC \u0631\u0627 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u06A9\u0646."
  },
  {
    id: "pa_e3",
    chapterId: "perimeter_area",
    difficulty: "easy",
    question: "\u0645\u062D\u06CC\u0637 \u0645\u0631\u0628\u0639\u06CC \u0628\u0647 \u0636\u0644\u0639 \u06F5 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0686\u0646\u062F \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0627\u0633\u062A\u061F",
    options: ["\u06F1\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F1\u06F5 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F2\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F2\u06F5 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631"],
    correctAnswerIndex: 2,
    explanation: "\u0645\u062D\u06CC\u0637 \u0645\u0631\u0628\u0639 = \u06CC\u06A9 \u0636\u0644\u0639 \xD7 \u06F4 = \u06F5 \xD7 \u06F4 = \u06F2\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631.",
    hint: "\u0645\u0631\u0628\u0639 \u06F4 \u0636\u0644\u0639 \u0645\u0633\u0627\u0648\u06CC \u062F\u0627\u0631\u062F\u061B \u06F5 \u0631\u0627 \u062F\u0631 \u06F4 \u0636\u0631\u0628 \u06A9\u0646."
  },
  {
    id: "pa_e4",
    chapterId: "perimeter_area",
    difficulty: "easy",
    question: "\u0645\u0633\u062A\u0637\u06CC\u0644\u06CC \u062F\u0631 \u0635\u0641\u062D\u0647 \u0634\u0637\u0631\u0646\u062C\u06CC \u0627\u0632 \u06F3 \u0631\u062F\u06CC\u0641 \u06F4 \u062A\u0627\u06CC\u06CC \u0645\u0631\u0628\u0639 \u0648\u0627\u062D\u062F \u062A\u0634\u06A9\u06CC\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0645\u0633\u0627\u062D\u062A \u0622\u0646 \u0686\u0646\u062F \u0645\u0631\u0628\u0639 \u0627\u0633\u062A\u061F",
    options: ["\u06F7 \u0645\u0631\u0628\u0639", "\u06F1\u06F0 \u0645\u0631\u0628\u0639", "\u06F1\u06F2 \u0645\u0631\u0628\u0639", "\u06F1\u06F4 \u0645\u0631\u0628\u0639"],
    correctAnswerIndex: 2,
    explanation: "\u0645\u0633\u0627\u062D\u062A \u06CC\u0639\u0646\u06CC \u062A\u0639\u062F\u0627\u062F \u06A9\u0644 \u0645\u0631\u0628\u0639\u200C\u0647\u0627\u06CC \u062F\u0627\u062E\u0644 \u0634\u06A9\u0644: \u06F3 \xD7 \u06F4 = \u06F1\u06F2 \u0645\u0631\u0628\u0639 \u0648\u0627\u062D\u062F.",
    hint: "\u06F3 \u0631\u062F\u06CC\u0641 \u06F4 \u062A\u0627\u06CC\u06CC \u0631\u0627 \u062F\u0631 \u0647\u0645 \u0636\u0631\u0628 \u06A9\u0646."
  },
  {
    id: "pa_e5",
    chapterId: "perimeter_area",
    difficulty: "easy",
    question: "\u0645\u062D\u06CC\u0637 \u0645\u0633\u062A\u0637\u06CC\u0644\u06CC \u0628\u0627 \u0637\u0648\u0644 \u06F7 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0648 \u0639\u0631\u0636 \u06F3 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0628\u0627 \u062C\u0645\u0639 \u06A9\u0631\u062F\u0646 \u0627\u0636\u0644\u0627\u0639 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F1\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F1\u06F4 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F2\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F2\u06F1 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631"],
    correctAnswerIndex: 2,
    explanation: "\u062F\u0648\u0631 \u062A\u0627 \u062F\u0648\u0631 \u0645\u0633\u062A\u0637\u06CC\u0644: \u06F7 + \u06F3 + \u06F7 + \u06F3 = \u06F2\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631.",
    hint: "\u062F\u0648 \u062A\u0627 \u0637\u0648\u0644 \u0648 \u062F\u0648 \u062A\u0627 \u0639\u0631\u0636 \u0631\u0627 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u06A9\u0646."
  },
  // --- متوسط (Medium) ---
  {
    id: "pa_m1",
    chapterId: "perimeter_area",
    difficulty: "medium",
    question: "\u0641\u0631\u0645\u0648\u0644 \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F \u0645\u062D\u0627\u0633\u0628\u0647 \u0645\u062D\u06CC\u0637 \u0645\u0633\u062A\u0637\u06CC\u0644 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u0637\u0648\u0644 \xD7 \u0639\u0631\u0636", "(\u0637\u0648\u0644 + \u0639\u0631\u0636) \xD7 \u06F2", "\u06CC\u06A9 \u0636\u0644\u0639 \xD7 \u062E\u0648\u062F\u0634", "\u06CC\u06A9 \u0636\u0644\u0639 \xD7 \u06F4"],
    correctAnswerIndex: 1,
    explanation: "\u0645\u062D\u06CC\u0637 \u0645\u0633\u062A\u0637\u06CC\u0644 = (\u0637\u0648\u0644 + \u0639\u0631\u0636) \xD7 \u06F2.",
    hint: "\u0637\u0648\u0644 \u0648 \u0639\u0631\u0636 \u0631\u0627 \u062C\u0645\u0639 \u06A9\u0646 \u0648 \u062C\u0648\u0627\u0628 \u0631\u0627 \u062F\u0648 \u0628\u0631\u0627\u0628\u0631 \u06A9\u0646."
  },
  {
    id: "pa_m2",
    chapterId: "perimeter_area",
    difficulty: "medium",
    question: "\u0645\u0633\u0627\u062D\u062A \u0645\u0633\u062A\u0637\u06CC\u0644\u06CC \u0628\u0647 \u0637\u0648\u0644 \u06F8 \u0645\u062A\u0631 \u0648 \u0639\u0631\u0636 \u06F4 \u0645\u062A\u0631 \u0686\u0646\u062F \u0645\u062A\u0631 \u0645\u0631\u0628\u0639 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u06F4 \u0645\u062A\u0631 \u0645\u0631\u0628\u0639", "\u06F2\u06F8 \u0645\u062A\u0631 \u0645\u0631\u0628\u0639", "\u06F3\u06F2 \u0645\u062A\u0631 \u0645\u0631\u0628\u0639", "\u06F6\u06F4 \u0645\u062A\u0631 \u0645\u0631\u0628\u0639"],
    correctAnswerIndex: 2,
    explanation: "\u0645\u0633\u0627\u062D\u062A \u0645\u0633\u062A\u0637\u06CC\u0644 = \u0637\u0648\u0644 \xD7 \u0639\u0631\u0636 = \u06F8 \xD7 \u06F4 = \u06F3\u06F2 \u0645\u062A\u0631 \u0645\u0631\u0628\u0639.",
    hint: "\u0637\u0648\u0644 \u0631\u0627 \u062F\u0631 \u0639\u0631\u0636 \u0636\u0631\u0628 \u06A9\u0646."
  },
  {
    id: "pa_m3",
    chapterId: "perimeter_area",
    difficulty: "medium",
    question: "\u0645\u0633\u0627\u062D\u062A \u0645\u0631\u0628\u0639\u06CC \u0628\u0647 \u0636\u0644\u0639 \u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0686\u0646\u062F \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u06F4 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639", "\u06F3\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639", "\u06F3\u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639", "\u06F1\u06F2 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"],
    correctAnswerIndex: 2,
    explanation: "\u0645\u0633\u0627\u062D\u062A \u0645\u0631\u0628\u0639 = \u06CC\u06A9 \u0636\u0644\u0639 \xD7 \u062E\u0648\u062F\u0634 = \u06F6 \xD7 \u06F6 = \u06F3\u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639.",
    hint: "\u0627\u0646\u062F\u0627\u0632\u0647 \u06CC\u06A9 \u0636\u0644\u0639 (\u06F6) \u0631\u0627 \u062F\u0631 \u062E\u0648\u062F\u0634 \u0636\u0631\u0628 \u06A9\u0646."
  },
  {
    id: "pa_m4",
    chapterId: "perimeter_area",
    difficulty: "medium",
    question: "\u0628\u0627\u063A\u0686\u0647\u200C\u0627\u06CC \u0628\u0647 \u0634\u06A9\u0644 \u0645\u0631\u0628\u0639 \u0628\u0627 \u0636\u0644\u0639 \u06F9 \u0645\u062A\u0631 \u062F\u0627\u0631\u06CC\u0645. \u0628\u0631\u0627\u06CC \u062D\u0635\u0627\u0631\u06A9\u0634\u06CC \u0628\u0627 \u0633\u06CC\u0645\u200C\u062E\u0627\u0631\u062F\u0627\u0631 \u0628\u0647 \u062F\u0648\u0631 \u0627\u06CC\u0646 \u0628\u0627\u063A\u0686\u0647\u060C \u0628\u0647 \u0686\u0646\u062F \u0645\u062A\u0631 \u0633\u06CC\u0645 \u0646\u06CC\u0627\u0632 \u062F\u0627\u0631\u06CC\u0645\u061F",
    options: ["\u06F1\u06F8 \u0645\u062A\u0631", "\u06F2\u06F7 \u0645\u062A\u0631", "\u06F3\u06F6 \u0645\u062A\u0631", "\u06F8\u06F1 \u0645\u062A\u0631"],
    correctAnswerIndex: 2,
    explanation: "\u062D\u0635\u0627\u0631\u06A9\u0634\u06CC \u062F\u0648\u0631 \u0628\u0627\u063A\u0686\u0647 \u06CC\u0639\u0646\u06CC \u0645\u062D\u0627\u0633\u0628\u0647 \u0645\u062D\u06CC\u0637: \u06F4 \xD7 \u06F9 = \u06F3\u06F6 \u0645\u062A\u0631.",
    hint: "\u0686\u0648\u0646 \u062F\u0648\u0631 \u0628\u0627\u063A\u0686\u0647 \u062D\u0635\u0627\u0631 \u06A9\u0634\u06CC\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0628\u0627\u06CC\u062F \u0645\u062D\u06CC\u0637 \u0645\u0631\u0628\u0639 (\u0636\u0644\u0639 \xD7 \u06F4) \u0631\u0627 \u062D\u0633\u0627\u0628 \u06A9\u0646\u06CC."
  },
  {
    id: "pa_m5",
    chapterId: "perimeter_area",
    difficulty: "medium",
    question: "\u0627\u06AF\u0631 \u0645\u062D\u06CC\u0637 \u06CC\u06A9 \u0645\u0631\u0628\u0639 \u06F2\u06F8 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0628\u0627\u0634\u062F\u060C \u0637\u0648\u0644 \u0647\u0631 \u0636\u0644\u0639 \u0622\u0646 \u0686\u0646\u062F \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0627\u0633\u062A\u061F",
    options: ["\u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F7 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F8 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F1\u06F4 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631"],
    correctAnswerIndex: 1,
    explanation: "\u0686\u0648\u0646 \u0645\u0631\u0628\u0639 \u06F4 \u0636\u0644\u0639 \u0645\u0633\u0627\u0648\u06CC \u062F\u0627\u0631\u062F: \u06F2\u06F8 \xF7 \u06F4 = \u06F7 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631.",
    hint: "\u0645\u062D\u06CC\u0637 \u0631\u0627 \u0628\u0631 \u062A\u0639\u062F\u0627\u062F \u0627\u0636\u0644\u0627\u0639 \u0645\u0631\u0628\u0639 (\u06F4) \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646."
  },
  // --- سخت (Hard) ---
  {
    id: "pa_h1",
    chapterId: "perimeter_area",
    difficulty: "hard",
    question: "\u06CC\u06A9 \u0634\u06A9\u0644 \u067E\u0644\u06A9\u0627\u0646\u06CC \u062F\u0631 \u0635\u0641\u062D\u0647 \u0634\u0637\u0631\u0646\u062C\u06CC \u0627\u0632 \u06CC\u06A9 \u0645\u0633\u062A\u0637\u06CC\u0644 \u06F4\xD7\u06F2 \u0648 \u06CC\u06A9 \u0645\u0631\u0628\u0639 \u06F2\xD7\u06F2 \u0645\u062A\u0635\u0644 \u0628\u0647 \u0622\u0646 \u062A\u0634\u06A9\u06CC\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0645\u0633\u0627\u062D\u062A \u06A9\u0644 \u0634\u06A9\u0644 \u0686\u0646\u062F \u0645\u0631\u0628\u0639 \u0648\u0627\u062D\u062F \u0627\u0633\u062A\u061F",
    options: ["\u06F1\u06F0", "\u06F1\u06F2", "\u06F1\u06F4", "\u06F1\u06F6"],
    correctAnswerIndex: 1,
    explanation: "\u0645\u0633\u0627\u062D\u062A \u0645\u0633\u062A\u0637\u06CC\u0644: \u06F4 \xD7 \u06F2 = \u06F8. \u0645\u0633\u0627\u062D\u062A \u0645\u0631\u0628\u0639: \u06F2 \xD7 \u06F2 = \u06F4. \u0645\u0633\u0627\u062D\u062A \u06A9\u0644: \u06F8 + \u06F4 = \u06F1\u06F2 \u0645\u0631\u0628\u0639 \u0648\u0627\u062D\u062F.",
    hint: "\u0645\u0633\u0627\u062D\u062A \u0647\u0631 \u0628\u062E\u0634 \u0631\u0627 \u062C\u062F\u0627\u06AF\u0627\u0646\u0647 \u062D\u0633\u0627\u0628 \u06A9\u0646 \u0648 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u06A9\u0646."
  },
  {
    id: "pa_h2",
    chapterId: "perimeter_area",
    difficulty: "hard",
    question: "\u062F\u0648 \u0645\u0633\u062A\u0637\u06CC\u0644 \u0645\u062D\u06CC\u0637 \u0645\u0633\u0627\u0648\u06CC \u06F2\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u062F\u0627\u0631\u0646\u062F. \u0627\u0648\u0644\u06CC \u0628\u0627 \u0627\u0636\u0644\u0627\u0639 \u06F9 \u0648 \u06F1 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0648 \u062F\u0648\u0645\u06CC \u0628\u0627 \u0627\u0636\u0644\u0627\u0639 \u06F6 \u0648 \u06F4 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631. \u0645\u0633\u0627\u062D\u062A \u06A9\u062F\u0627\u0645 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0633\u062A\u061F",
    options: ["\u0645\u0633\u062A\u0637\u06CC\u0644 \u0627\u0648\u0644\u06CC (\u06F9 \u0648 \u06F1)", "\u0645\u0633\u062A\u0637\u06CC\u0644 \u062F\u0648\u0645\u06CC (\u06F6 \u0648 \u06F4)", "\u0645\u0633\u0627\u062D\u062A \u0647\u0631 \u062F\u0648 \u0628\u0631\u0627\u0628\u0631 \u0627\u0633\u062A", "\u0645\u062D\u06CC\u0637 \u0645\u0633\u0627\u0648\u06CC \u06CC\u0639\u0646\u06CC \u0645\u0633\u0627\u062D\u062A \u0645\u0633\u0627\u0648\u06CC"],
    correctAnswerIndex: 1,
    explanation: "\u0645\u0633\u0627\u062D\u062A \u0627\u0648\u0644\u06CC: \u06F9 \xD7 \u06F1 = \u06F9 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639. \u0645\u0633\u0627\u062D\u062A \u062F\u0648\u0645\u06CC: \u06F6 \xD7 \u06F4 = \u06F2\u06F4 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639. \u0647\u0631 \u0686\u0647 \u0634\u06A9\u0644 \u0628\u0647 \u0645\u0631\u0628\u0639 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631 \u0628\u0627\u0634\u062F \u0645\u0633\u0627\u062D\u062A \u0628\u06CC\u0634\u062A\u0631\u06CC \u062F\u0627\u0631\u062F.",
    hint: "\u0645\u0633\u0627\u062D\u062A \u0647\u0631 \u062F\u0648 \u0631\u0627 \u062D\u0633\u0627\u0628 \u06A9\u0646 (\u06F9\xD7\u06F1 \u0648 \u06F6\xD7\u06F4) \u0648 \u0628\u0627 \u0647\u0645 \u0645\u0642\u0627\u06CC\u0633\u0647 \u06A9\u0646."
  },
  {
    id: "pa_h3",
    chapterId: "perimeter_area",
    difficulty: "hard",
    question: "\u0645\u062D\u06CC\u0637 \u0645\u0633\u062A\u0637\u06CC\u0644\u06CC \u06F2\u06F4 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0648 \u0637\u0648\u0644 \u0622\u0646 \u06F8 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0627\u0633\u062A. \u0639\u0631\u0636 \u0627\u06CC\u0646 \u0645\u0633\u062A\u0637\u06CC\u0644 \u0686\u0646\u062F \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0627\u0633\u062A\u061F",
    options: ["\u06F3 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F4 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F5 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631", "\u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631"],
    correctAnswerIndex: 1,
    explanation: "\u0646\u0635\u0641 \u0645\u062D\u06CC\u0637 (\u0637\u0648\u0644 + \u0639\u0631\u0636) = \u06F2\u06F4 \xF7 \u06F2 = \u06F1\u06F2. \u0639\u0631\u0636 = \u06F1\u06F2 - \u06F8 = \u06F4 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631.",
    hint: "\u0627\u0628\u062A\u062F\u0627 \u0645\u062D\u06CC\u0637 \u0631\u0627 \u0646\u0635\u0641 \u06A9\u0646 \u062A\u0627 \u062D\u0627\u0635\u0644 \u062C\u0645\u0639 \u06CC\u06A9 \u0637\u0648\u0644 \u0648 \u06CC\u06A9 \u0639\u0631\u0636 \u0628\u0647 \u062F\u0633\u062A \u0622\u06CC\u062F (\u06F1\u06F2)\u060C \u0633\u067E\u0633 \u06F8 \u0631\u0627 \u0627\u0632 \u0622\u0646 \u06A9\u0645 \u06A9\u0646."
  },
  {
    id: "pa_h4",
    chapterId: "perimeter_area",
    difficulty: "hard",
    question: "\u06A9\u0641 \u0627\u062A\u0627\u0642\u06CC \u0628\u0647 \u0637\u0648\u0644 \u06F5 \u0645\u062A\u0631 \u0648 \u0639\u0631\u0636 \u06F3 \u0645\u062A\u0631 \u0631\u0627 \u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u06CC\u0645 \u0645\u0648\u06A9\u062A \u06A9\u0646\u06CC\u0645. \u0627\u06AF\u0631 \u0642\u06CC\u0645\u062A \u0647\u0631 \u0645\u062A\u0631 \u0645\u0631\u0628\u0639 \u0645\u0648\u06A9\u062A \u06F4\u06F0\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0628\u0627\u0634\u062F\u060C \u06A9\u0644 \u0647\u0632\u06CC\u0646\u0647 \u0686\u0642\u062F\u0631 \u0645\u06CC\u200C\u0634\u0648\u062F\u061F",
    options: ["\u06F1\u06F5\u06F0\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F3\u06F0\u06F0\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F6\u06F0\u06F0\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F8\u06F0\u06F0\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646"],
    correctAnswerIndex: 2,
    explanation: "\u0645\u0633\u0627\u062D\u062A \u06A9\u0641 \u0627\u062A\u0627\u0642 = \u06F5 \xD7 \u06F3 = \u06F1\u06F5 \u0645\u062A\u0631 \u0645\u0631\u0628\u0639. \u06A9\u0644 \u0647\u0632\u06CC\u0646\u0647 = \u06F1\u06F5 \xD7 \u06F4\u06F0\u060C\u06F0\u06F0\u06F0 = \u06F6\u06F0\u06F0\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646.",
    hint: "\u0627\u0648\u0644 \u0645\u0633\u0627\u062D\u062A \u06A9\u0641 \u0627\u062A\u0627\u0642 (\u0637\u0648\u0644 \xD7 \u0639\u0631\u0636) \u0631\u0627 \u067E\u06CC\u062F\u0627 \u06A9\u0646\u060C \u0628\u0639\u062F \u0622\u0646 \u0631\u0627 \u062F\u0631 \u0642\u06CC\u0645\u062A \u0647\u0631 \u0645\u062A\u0631 \u0645\u0631\u0628\u0639 \u0636\u0631\u0628 \u06A9\u0646."
  },
  {
    id: "pa_h5",
    chapterId: "perimeter_area",
    difficulty: "hard",
    question: "\u0627\u0632 \u0648\u0633\u0637 \u06CC\u06A9 \u0645\u0642\u0648\u0627\u06CC \u0645\u0631\u0628\u0639\u06CC \u0628\u0647 \u0636\u0644\u0639 \u06F6 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631\u060C \u06CC\u06A9 \u0645\u0631\u0628\u0639 \u06A9\u0648\u0686\u06A9 \u0628\u0647 \u0636\u0644\u0639 \u06F2 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0628\u0631\u06CC\u062F\u0647\u200C\u0627\u06CC\u0645. \u0645\u0633\u0627\u062D\u062A \u0645\u0642\u0648\u0627\u06CC \u0628\u0627\u0642\u06CC\u200C\u0645\u0627\u0646\u062F\u0647 \u0686\u0646\u062F \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u06F8 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639", "\u06F3\u06F0 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639", "\u06F3\u06F2 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639", "\u06F3\u06F4 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"],
    correctAnswerIndex: 2,
    explanation: "\u0645\u0633\u0627\u062D\u062A \u0645\u0631\u0628\u0639 \u0628\u0632\u0631\u06AF = \u06F6 \xD7 \u06F6 = \u06F3\u06F6. \u0645\u0633\u0627\u062D\u062A \u0645\u0631\u0628\u0639 \u0628\u0631\u06CC\u062F\u0647 \u0634\u062F\u0647 = \u06F2 \xD7 \u06F2 = \u06F4. \u0645\u0633\u0627\u062D\u062A \u0628\u0627\u0642\u06CC\u0645\u0627\u0646\u062F\u0647: \u06F3\u06F6 - \u06F4 = \u06F3\u06F2 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639.",
    hint: "\u0645\u0633\u0627\u062D\u062A \u0645\u0631\u0628\u0639 \u06A9\u0648\u0686\u06A9 \u0631\u0627 \u0627\u0632 \u0645\u0633\u0627\u062D\u062A \u0645\u0631\u0628\u0639 \u0628\u0632\u0631\u06AF \u06A9\u0645 \u06A9\u0646."
  }
];

// src/data/curriculum/quizzes/regrouping.ts
var regroupingQuizzes = [
  // --- آسان (Easy) ---
  {
    id: "rg_e1",
    chapterId: "regrouping",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u062C\u0645\u0639 \u06F3\u06F2\u06F1\u06F4 + \u06F2\u06F4\u06F5\u06F3 \u0628\u062F\u0648\u0646 \u0627\u0646\u062A\u0642\u0627\u0644 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F5\u06F6\u06F6\u06F7", "\u06F5\u06F6\u06F5\u06F7", "\u06F5\u06F7\u06F6\u06F7", "\u06F5\u06F6\u06F6\u06F6"],
    correctAnswerIndex: 0,
    explanation: "\u06CC\u06A9\u0627\u0646: \u06F4+\u06F3=\u06F7\u060C \u062F\u0647\u06AF\u0627\u0646: \u06F1+\u06F5=\u06F6\u060C \u0635\u062F\u06AF\u0627\u0646: \u06F2+\u06F4=\u06F6\u060C \u0647\u0632\u0627\u0631\u06AF\u0627\u0646: \u06F3+\u06F2=\u06F5 \u2794 \u06F5\u06F6\u06F6\u06F7.",
    hint: "\u0631\u0642\u0645\u200C\u0647\u0627\u06CC \u0647\u0645\u200C\u0627\u0631\u0632\u0634 \u0631\u0627 \u0627\u0632 \u06CC\u06A9\u0627\u0646 \u0628\u0647 \u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u06A9\u0646."
  },
  {
    id: "rg_e2",
    chapterId: "regrouping",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u062A\u0641\u0631\u06CC\u0642 \u06F7\u06F8\u06F9\u06F5 - \u06F2\u06F4\u06F3\u06F1 \u0628\u062F\u0648\u0646 \u0642\u0631\u0636 \u06AF\u0631\u0641\u062A\u0646 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F5\u06F4\u06F5\u06F4", "\u06F5\u06F4\u06F6\u06F4", "\u06F5\u06F3\u06F6\u06F4", "\u06F5\u06F4\u06F7\u06F4"],
    correctAnswerIndex: 1,
    explanation: "\u06CC\u06A9\u0627\u0646: \u06F5-\u06F1=\u06F4\u060C \u062F\u0647\u06AF\u0627\u0646: \u06F9-\u06F3=\u06F6\u060C \u0635\u062F\u06AF\u0627\u0646: \u06F8-\u06F4=\u06F4\u060C \u0647\u0632\u0627\u0631\u06AF\u0627\u0646: \u06F7-\u06F2=\u06F5 \u2794 \u06F5\u06F4\u06F6\u06F4.",
    hint: "\u0627\u0632 \u0647\u0631 \u0645\u0631\u062A\u0628\u0647 \u0631\u0642\u0645 \u067E\u0627\u06CC\u06CC\u0646\u06CC \u0631\u0627 \u06A9\u0645 \u06A9\u0646."
  },
  {
    id: "rg_e3",
    chapterId: "regrouping",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u062C\u0645\u0639 \u06F2\u06F1\u06F4\u06F8 + \u06F1\u06F3\u06F2\u06F5 \u0628\u0627 \u06CC\u06A9 \u0627\u0646\u062A\u0642\u0627\u0644 \u062F\u0631 \u06CC\u06A9\u0627\u0646 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F3\u06F4\u06F6\u06F3", "\u06F3\u06F4\u06F7\u06F3", "\u06F3\u06F3\u06F7\u06F3", "\u06F3\u06F4\u06F8\u06F3"],
    correctAnswerIndex: 1,
    explanation: "\u06CC\u06A9\u0627\u0646: \u06F8 + \u06F5 = \u06F1\u06F3 (\u06F3 \u0645\u06CC\u200C\u0645\u0627\u0646\u062F \u0648 \u06F1 \u0628\u0633\u062A\u0647 \u062F\u0647 \u062A\u0627\u06CC\u06CC \u0628\u0647 \u062F\u0647\u06AF\u0627\u0646 \u0645\u06CC\u200C\u0631\u0648\u062F). \u062F\u0647\u06AF\u0627\u0646: \u06F4 + \u06F2 + \u06F1 = \u06F7. \u0635\u062F\u06AF\u0627\u0646: \u06F1 + \u06F3 = \u06F4. \u0647\u0632\u0627\u0631\u06AF\u0627\u0646: \u06F2 + \u06F1 = \u06F3 \u2794 \u06F3\u06F4\u06F7\u06F3.",
    hint: "\u062F\u0631 \u062C\u0645\u0639 \u06CC\u06A9\u0627\u0646 \u06F8 + \u06F5 \u0645\u06CC\u200C\u0634\u0648\u062F \u06F1\u06F3\u061B \u06F1 \u062F\u0647\u200C\u062A\u0627\u06CC\u06CC \u0628\u0647 \u0633\u062A\u0648\u0646 \u062F\u0647\u06AF\u0627\u0646 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F."
  },
  {
    id: "rg_e4",
    chapterId: "regrouping",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u062C\u0645\u0639 \u0630\u0647\u0646\u06CC \u06F5\u06F0\u06F0\u06F0 + \u06F2\u06F4\u06F0\u06F0 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F7\u06F2\u06F0\u06F0", "\u06F7\u06F4\u06F0\u06F0", "\u06F7\u06F5\u06F0\u06F0", "\u06F8\u06F4\u06F0\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u06F5 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC + \u06F2 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC = \u06F7 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC (\u06F7\u06F0\u06F0\u06F0) \u0628\u0647 \u0627\u0636\u0627\u0641\u0647 \u06F4\u06F0\u06F0 = \u06F7\u06F4\u06F0\u06F0.",
    hint: "\u06F5\u06F0\u06F0\u06F0 \u0631\u0627 \u0628\u0627 \u06F2\u06F0\u06F0\u06F0 \u062C\u0645\u0639 \u06A9\u0646 (\u06F7\u06F0\u06F0\u06F0)\u060C \u0628\u0639\u062F \u06F4\u06F0\u06F0 \u0631\u0627 \u0628\u0647 \u0622\u0646 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646."
  },
  {
    id: "rg_e5",
    chapterId: "regrouping",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u062A\u0641\u0631\u06CC\u0642 \u0630\u0647\u0646\u06CC \u06F6\u06F8\u06F0\u06F0 - \u06F3\u06F0\u06F0\u06F0 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u06F8\u06F0\u06F0", "\u06F3\u06F8\u06F0\u06F0", "\u06F4\u06F8\u06F0\u06F0", "\u06F3\u06F5\u06F0\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u06F6\u06F8\u06F0\u06F0 \u0645\u0646\u0647\u0627\u06CC \u06F3\u06F0\u06F0\u06F0 \u0645\u06CC\u200C\u0634\u0648\u062F \u06F3\u06F8\u06F0\u06F0 (\u0641\u0642\u0637 \u0627\u0632 \u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u06F6 \u0645\u0646\u0647\u0627\u06CC \u06F3 = \u06F3 \u0645\u06CC\u200C\u0634\u0648\u062F).",
    hint: "\u0627\u0632 \u06F6 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC \u06F3 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC \u06A9\u0645 \u06A9\u0646\u060C \u06F8\u06F0\u06F0 \u062F\u0633\u062A\u200C\u0646\u062E\u0648\u0631\u062F\u0647 \u0645\u06CC\u200C\u0645\u0627\u0646\u062F."
  },
  // --- متوسط (Medium) ---
  {
    id: "rg_m1",
    chapterId: "regrouping",
    difficulty: "medium",
    question: "\u062D\u0627\u0635\u0644 \u062C\u0645\u0639 \u062A\u06A9\u0646\u06CC\u06A9\u06CC \u06F3\u06F6\u06F7\u06F5 + \u06F2\u06F4\u06F8\u06F2 \u0628\u0627 \u062F\u0648 \u0627\u0646\u062A\u0642\u0627\u0644 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F6\u06F0\u06F5\u06F7", "\u06F6\u06F1\u06F4\u06F7", "\u06F6\u06F1\u06F5\u06F7", "\u06F6\u06F2\u06F5\u06F7"],
    correctAnswerIndex: 2,
    explanation: "\u06CC\u06A9\u0627\u0646: \u06F5+\u06F2=\u06F7. \u062F\u0647\u06AF\u0627\u0646: \u06F7+\u06F8=\u06F1\u06F5 (\u06F5 \u0645\u06CC\u200C\u0645\u0627\u0646\u062F\u060C \u06F1 \u0628\u0647 \u0635\u062F\u06AF\u0627\u0646). \u0635\u062F\u06AF\u0627\u0646: \u06F6+\u06F4+\u06F1=\u06F1\u06F1 (\u06F1 \u0645\u06CC\u200C\u0645\u0627\u0646\u062F\u060C \u06F1 \u0628\u0647 \u0647\u0632\u0627\u0631\u06AF\u0627\u0646). \u0647\u0632\u0627\u0631\u06AF\u0627\u0646: \u06F3+\u06F2+\u06F1=\u06F6 \u2794 \u06F6\u06F1\u06F5\u06F7.",
    hint: "\u0627\u0646\u062A\u0642\u0627\u0644\u200C\u0647\u0627\u06CC \u062F\u0647\u06AF\u0627\u0646 \u0648 \u0635\u062F\u06AF\u0627\u0646 \u0631\u0627 \u0628\u0627\u0644\u0627\u06CC \u0633\u062A\u0648\u0646 \u0628\u0639\u062F\u06CC \u06CC\u0627\u062F\u062F\u0627\u0634\u062A \u06A9\u0646."
  },
  {
    id: "rg_m2",
    chapterId: "regrouping",
    difficulty: "medium",
    question: "\u062D\u0627\u0635\u0644 \u062A\u0641\u0631\u06CC\u0642 \u062A\u06A9\u0646\u06CC\u06A9\u06CC \u06F4\u06F5\u06F2\u06F0 - \u06F1\u06F2\u06F6\u06F0 \u0628\u0627 \u06CC\u06A9 \u0642\u0631\u0636 \u06AF\u0631\u0641\u062A\u0646 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F3\u06F2\u06F4\u06F0", "\u06F3\u06F2\u06F5\u06F0", "\u06F3\u06F2\u06F6\u06F0", "\u06F3\u06F3\u06F6\u06F0"],
    correctAnswerIndex: 2,
    explanation: "\u06CC\u06A9\u0627\u0646: \u06F0-\u06F0=\u06F0. \u062F\u0631 \u062F\u0647\u06AF\u0627\u0646 \u0627\u0632 \u06F2 \u0646\u0645\u06CC\u200C\u062A\u0648\u0627\u0646 \u06F6 \u0631\u0627 \u06A9\u0645 \u06A9\u0631\u062F\u060C \u0627\u0632 \u0635\u062F\u06AF\u0627\u0646 \u06F1 \u0642\u0631\u0636 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u06CC\u0645: \u06F1\u06F2 - \u06F6 = \u06F6. \u0635\u062F\u06AF\u0627\u0646 \u06F4 - \u06F2 = \u06F2. \u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u06F4 - \u06F1 = \u06F3 \u2794 \u06F3\u06F2\u06F6\u06F0.",
    hint: "\u0627\u0632 \u0635\u062F\u06AF\u0627\u0646 (\u06F5) \u06CC\u06A9 \u0628\u0633\u062A\u0647 \u0635\u062F\u062A\u0627\u06CC\u06CC \u0628\u0631\u062F\u0627\u0631 \u062A\u0627 \u062F\u0647\u06AF\u0627\u0646 \u0628\u0634\u0648\u062F \u06F1\u06F2."
  },
  {
    id: "rg_m3",
    chapterId: "regrouping",
    difficulty: "medium",
    question: "\u062F\u0631 \u0631\u0648\u0634 \u0641\u0631\u0622\u06CC\u0646\u062F\u06CC \u062C\u0645\u0639 \u06F2\u06F3\u06F5\u06F0 + \u06F1\u06F4\u06F2\u06F0\u060C \u062F\u0631 \u0645\u0631\u062D\u0644\u0647 \u0627\u0648\u0644 \u062C\u0645\u0639 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC\u200C\u0647\u0627 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0628\u0647 \u062F\u0633\u062A \u0645\u06CC\u200C\u0622\u06CC\u062F\u061F",
    options: ["\u06F3\u06F0\u06F0\u06F0", "\u06F3\u06F7\u06F0\u06F0", "\u06F3\u06F7\u06F5\u06F0", "\u06F3\u06F7\u06F7\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0631 \u0631\u0648\u0634 \u0641\u0631\u0622\u06CC\u0646\u062F\u06CC \u0627\u0628\u062A\u062F\u0627 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC \u0639\u062F\u062F \u062F\u0648\u0645 (\u06F1\u06F0\u06F0\u06F0) \u0631\u0627 \u0628\u0647 \u0639\u062F\u062F \u0627\u0648\u0644 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645: \u06F2\u06F3\u06F5\u06F0 + \u06F1\u06F0\u06F0\u06F0 = \u06F3\u06F3\u06F5\u06F0\u060C \u0633\u067E\u0633 \u06F4\u06F0\u06F0 \u0631\u0627 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645: \u06F3\u06F7\u06F5\u06F0\u060C \u0633\u067E\u0633 \u06F2\u06F0: \u06F3\u06F7\u06F7\u06F0.",
    hint: "\u062F\u0631 \u0631\u0648\u0634 \u0641\u0631\u0622\u06CC\u0646\u062F\u06CC \u0627\u0632 \u0633\u0645\u062A \u0686\u067E \u0634\u0631\u0648\u0639 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645: \u0627\u0628\u062A\u062F\u0627 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC\u200C\u0647\u0627 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F."
  },
  {
    id: "rg_m4",
    chapterId: "regrouping",
    difficulty: "medium",
    question: "\u062D\u0627\u0635\u0644 \u062A\u0642\u0631\u06CC\u0628\u06CC \u062C\u0645\u0639 \u06F3\u06F8\u06F2\u06F0 + \u06F2\u06F1\u06F9\u06F0 \u0628\u0627 \u062A\u0642\u0631\u06CC\u0628 \u0631\u0642\u0645 \u0635\u062F\u06AF\u0627\u0646 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F5\u06F9\u06F0\u06F0", "\u06F6\u06F0\u06F0\u06F0", "\u06F6\u06F1\u06F0\u06F0", "\u06F6\u06F2\u06F0\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u06F3\u06F8\u06F2\u06F0 \u0628\u0627 \u062A\u0642\u0631\u06CC\u0628 \u0635\u062F\u06AF\u0627\u0646 \u06F3\u06F8\u06F0\u06F0 \u0648 \u06F2\u06F1\u06F9\u06F0 \u0628\u0627 \u062A\u0642\u0631\u06CC\u0628 \u0635\u062F\u06AF\u0627\u0646 \u06F2\u06F2\u06F0\u06F0 \u0627\u0633\u062A: \u06F3\u06F8\u06F0\u06F0 + \u06F2\u06F2\u06F0\u06F0 = \u06F6\u06F0\u06F0\u06F0.",
    hint: "\u0627\u0628\u062A\u062F\u0627 \u0647\u0631 \u062F\u0648 \u0639\u062F\u062F \u0631\u0627 \u0628\u0647 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0635\u062F\u062A\u0627\u06CC\u06CC \u06AF\u0631\u062F \u06A9\u0646\u060C \u0633\u067E\u0633 \u062C\u0645\u0639 \u0628\u0632\u0646."
  },
  {
    id: "rg_m5",
    chapterId: "regrouping",
    difficulty: "medium",
    question: "\u0631\u0636\u0627 \u06F3\u060C\u06F4\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0634\u06CC\u0631 \u0648 \u06F2\u060C\u06F8\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0646\u0627\u0646 \u062E\u0631\u06CC\u062F. \u0627\u0648 \u062F\u0631 \u0645\u062C\u0645\u0648\u0639 \u0686\u0646\u062F \u062A\u0648\u0645\u0627\u0646 \u0628\u0627\u06CC\u062F \u0628\u0647 \u0635\u0646\u062F\u0648\u0642\u200C\u062F\u0627\u0631 \u0628\u067E\u0631\u062F\u0627\u0632\u062F\u061F",
    options: ["\u06F5\u060C\u06F2\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F6\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F6\u060C\u06F2\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F6\u060C\u06F4\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646"],
    correctAnswerIndex: 2,
    explanation: "\u06F3\u06F4\u06F0\u06F0 + \u06F2\u06F8\u06F0\u06F0 = \u06F6\u06F2\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646.",
    hint: "\u06F3\u06F4\u06F0\u06F0 \u0631\u0627 \u0628\u0627 \u06F2\u06F0\u06F0\u06F0 \u062C\u0645\u0639 \u06A9\u0646 (\u06F5\u06F4\u06F0\u06F0)\u060C \u0628\u0639\u062F \u06F8\u06F0\u06F0 \u0628\u0647 \u0622\u0646 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646."
  },
  // --- سخت (Hard) ---
  {
    id: "rg_h1",
    chapterId: "regrouping",
    difficulty: "hard",
    question: "\u062D\u0627\u0635\u0644 \u062A\u0641\u0631\u06CC\u0642 \u062A\u06A9\u0646\u06CC\u06A9\u06CC \u06F5\u06F0\u06F0\u06F0 - \u06F2\u06F3\u06F6\u06F5 \u0628\u0627 \u0642\u0631\u0636 \u06AF\u0631\u0641\u062A\u0646 \u0627\u0632 \u0635\u0641\u0631\u0647\u0627 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u06F6\u06F3\u06F5", "\u06F2\u06F6\u06F4\u06F5", "\u06F2\u06F7\u06F3\u06F5", "\u06F3\u06F6\u06F3\u06F5"],
    correctAnswerIndex: 0,
    explanation: "\u0627\u0632 \u06F5 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC \u06F1 \u0628\u0633\u062A\u0647 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u06CC\u0645 (\u0645\u06CC\u200C\u0634\u0648\u062F \u06F4). \u0635\u062F\u06AF\u0627\u0646 \u0648 \u062F\u0647\u06AF\u0627\u0646 \u06F9 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F \u0648 \u06CC\u06A9\u0627\u0646 \u06F1\u06F0 \u0645\u06CC\u200C\u0634\u0648\u062F: \u06CC\u06A9\u0627\u0646 \u06F1\u06F0-\u06F5=\u06F5\u060C \u062F\u0647\u06AF\u0627\u0646 \u06F9-\u06F6=\u06F3\u060C \u0635\u062F\u06AF\u0627\u0646 \u06F9-\u06F3=\u06F6\u060C \u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u06F4-\u06F2=\u06F2 \u2794 \u06F2\u06F6\u06F3\u06F5.",
    hint: "\u0648\u0642\u062A\u06CC \u0635\u0641\u0631\u0647\u0627 \u0642\u0631\u0636 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u0646\u062F\u060C \u0635\u0641\u0631 \u06CC\u06A9\u0627\u0646 \u06F1\u06F0 \u0645\u06CC\u200C\u0634\u0648\u062F \u0648 \u0635\u0641\u0631\u0647\u0627\u06CC \u0628\u06CC\u0646 \u0631\u0627\u0647 \u06F9 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F."
  },
  {
    id: "rg_h2",
    chapterId: "regrouping",
    difficulty: "hard",
    question: "\u062F\u0631 \u062C\u0645\u0639 \u0631\u0648\u0628\u0647\u200C\u0631\u0648 \u0631\u0642\u0645 \u06AF\u0645\u200C\u0634\u062F\u0647 \u062F\u0627\u062E\u0644 \u0645\u0631\u0628\u0639 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F  \u06F2\u25A1\u06F4\u06F5 + \u06F1\u06F3\u06F2\u06F8 = \u06F3\u06F8\u06F7\u06F3",
    options: ["\u06F3", "\u06F4", "\u06F5", "\u06F6"],
    correctAnswerIndex: 2,
    explanation: "\u06CC\u06A9\u0627\u0646: \u06F5+\u06F8=\u06F1\u06F3 (\u06F1 \u0627\u0646\u062A\u0642\u0627\u0644 \u0628\u0647 \u062F\u0647\u06AF\u0627\u0646). \u062F\u0647\u06AF\u0627\u0646: \u06F4+\u06F2+\u06F1=\u06F7. \u0635\u062F\u06AF\u0627\u0646: \u25A1 + \u06F3 = \u06F8 \u067E\u0633 \u25A1 = \u06F5 \u0627\u0633\u062A.",
    hint: "\u0633\u062A\u0648\u0646 \u0635\u062F\u06AF\u0627\u0646 \u0631\u0627 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646: \u0686\u0647 \u0639\u062F\u062F\u06CC \u0628\u0627 \u06F3 \u062C\u0645\u0639 \u0634\u0648\u062F \u062D\u0627\u0635\u0644 \u06F8 \u0645\u06CC\u200C\u0634\u0648\u062F\u061F"
  },
  {
    id: "rg_h3",
    chapterId: "regrouping",
    difficulty: "hard",
    question: "\u062D\u0627\u0635\u0644 \u062A\u0641\u0631\u06CC\u0642 \u06F7\u06F1\u06F4\u06F2 - \u06F3\u06F5\u06F6\u06F8 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F3\u06F4\u06F7\u06F4", "\u06F3\u06F5\u06F7\u06F4", "\u06F3\u06F5\u06F8\u06F4", "\u06F3\u06F6\u06F7\u06F4"],
    correctAnswerIndex: 1,
    explanation: "\u06CC\u06A9\u0627\u0646: \u06F1\u06F2 - \u06F8 = \u06F4. \u062F\u0647\u06AF\u0627\u0646: \u06F1\u06F3 - \u06F6 = \u06F7. \u0635\u062F\u06AF\u0627\u0646: \u06F1\u06F0 - \u06F5 = \u06F5. \u0647\u0632\u0627\u0631\u06AF\u0627\u0646: \u06F6 - \u06F3 = \u06F3 \u2794 \u06F3\u06F5\u06F7\u06F4.",
    hint: "\u0645\u0631\u0627\u062D\u0644 \u0642\u0631\u0636 \u06AF\u0631\u0641\u062A\u0646 \u062F\u0631 \u06CC\u06A9\u0627\u0646\u060C \u062F\u0647\u06AF\u0627\u0646 \u0648 \u0635\u062F\u06AF\u0627\u0646 \u0631\u0627 \u0628\u0627 \u062F\u0642\u062A \u0645\u0631\u062D\u0644\u0647 \u0628\u0647 \u0645\u0631\u062D\u0644\u0647 \u0627\u0646\u062C\u0627\u0645 \u0628\u062F\u0647."
  },
  {
    id: "rg_h4",
    chapterId: "regrouping",
    difficulty: "hard",
    question: "\u062F\u0631 \u06CC\u06A9 \u06A9\u062A\u0627\u0628\u062E\u0627\u0646\u0647 \u06F4\u060C\u06F2\u06F5\u06F0 \u062C\u0644\u062F \u06A9\u062A\u0627\u0628 \u0628\u0648\u062F. \u06F1\u060C\u06F2\u06F0\u06F0 \u062C\u0644\u062F \u0628\u0647 \u0627\u0645\u0627\u0646\u062A \u0628\u0631\u062F\u0647 \u0634\u062F \u0648 \u0633\u067E\u0633 \u06F6\u06F5\u06F0 \u062C\u0644\u062F \u06A9\u062A\u0627\u0628 \u062C\u062F\u06CC\u062F \u062E\u0631\u06CC\u062F\u0627\u0631\u06CC \u0634\u062F. \u0627\u06A9\u0646\u0648\u0646 \u0686\u0646\u062F \u062C\u0644\u062F \u06A9\u062A\u0627\u0628 \u062F\u0631 \u06A9\u062A\u0627\u0628\u062E\u0627\u0646\u0647 \u0645\u0648\u062C\u0648\u062F \u0627\u0633\u062A\u061F",
    options: ["\u06F3\u060C\u06F6\u06F0\u06F0", "\u06F3\u060C\u06F7\u06F0\u06F0", "\u06F3\u060C\u06F8\u06F0\u06F0", "\u06F3\u060C\u06F9\u06F0\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u06A9\u062A\u0627\u0628\u200C\u0647\u0627\u06CC \u0628\u0639\u062F \u0627\u0632 \u0627\u0645\u0627\u0646\u062A: \u06F4\u06F2\u06F5\u06F0 - \u06F1\u06F2\u06F0\u06F0 = \u06F3\u06F0\u06F5\u06F0. \u06A9\u062A\u0627\u0628\u200C\u0647\u0627\u06CC \u062C\u062F\u06CC\u062F: \u06F3\u06F0\u06F5\u06F0 + \u06F6\u06F5\u06F0 = \u06F3\u06F7\u06F0\u06F0 \u062C\u0644\u062F.",
    hint: "\u0627\u0628\u062A\u062F\u0627 \u06A9\u062A\u0627\u0628\u200C\u0647\u0627\u06CC \u0627\u0645\u0627\u0646\u062A \u062F\u0627\u062F\u0647 \u0634\u062F\u0647 \u0631\u0627 \u06A9\u0645 \u06A9\u0646\u060C \u0633\u067E\u0633 \u06A9\u062A\u0627\u0628\u200C\u0647\u0627\u06CC \u062C\u062F\u06CC\u062F \u0631\u0627 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646."
  },
  {
    id: "rg_h5",
    chapterId: "regrouping",
    difficulty: "hard",
    question: "\u062F\u0631 \u062A\u0633\u0627\u0648\u06CC \u0631\u0648\u0628\u0647\u200C\u0631\u0648 \u0645\u0642\u062F\u0627\u0631 \u062F\u0627\u062E\u0644 \u0645\u0631\u0628\u0639 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F  \u25A1 - \u06F2\u06F4\u06F5\u06F0 = \u06F3\u06F6\u06F5\u06F0",
    options: ["\u06F5\u06F1\u06F0\u06F0", "\u06F6\u06F0\u06F0\u06F0", "\u06F6\u06F1\u06F0\u06F0", "\u06F6\u06F2\u06F0\u06F0"],
    correctAnswerIndex: 2,
    explanation: "\u0628\u0631\u0627\u06CC \u067E\u06CC\u062F\u0627 \u06A9\u0631\u062F\u0646 \u0639\u062F\u062F \u0627\u0648\u0644 \u062F\u0631 \u062A\u0641\u0631\u06CC\u0642\u060C \u062D\u0627\u0635\u0644 \u062A\u0641\u0631\u06CC\u0642 \u0631\u0627 \u0628\u0627 \u0639\u062F\u062F \u062F\u0648\u0645 \u062C\u0645\u0639 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645: \u06F3\u06F6\u06F5\u06F0 + \u06F2\u06F4\u06F5\u06F0 = \u06F6\u06F1\u06F0\u06F0.",
    hint: "\u0639\u0645\u0644\u06CC\u0627\u062A \u0628\u0631\u0639\u06A9\u0633 \u062A\u0641\u0631\u06CC\u0642\u060C \u062C\u0645\u0639 \u0627\u0633\u062A: \u06F3\u06F6\u06F5\u06F0 \u0631\u0627 \u0628\u0627 \u06F2\u06F4\u06F5\u06F0 \u062C\u0645\u0639 \u06A9\u0646."
  }
];

// src/data/curriculum/quizzes/statistics.ts
var statisticsQuizzes = [
  // --- آسان (Easy) ---
  {
    id: "st_e1",
    chapterId: "statistics",
    difficulty: "easy",
    question: '\u0639\u0644\u0627\u0645\u062A \u0686\u0648\u0628\u200C\u062E\u0637 "\u534C \u534C ||||" \u0646\u0634\u0627\u0646\u200C\u062F\u0647\u0646\u062F\u0647 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0627\u0633\u062A\u061F',
    options: ["\u06F1\u06F2", "\u06F1\u06F3", "\u06F1\u06F4", "\u06F1\u06F5"],
    correctAnswerIndex: 2,
    explanation: "\u062F\u0648 \u0628\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC (\u06F1\u06F0) \u0628\u0647 \u0627\u0636\u0627\u0641\u0647 \u06F4 \u062E\u0637 \u062A\u06A9\u06CC = \u06F1\u06F4.",
    hint: "\u0647\u0631 \u0628\u0633\u062A\u0647 \u0686\u0648\u0628\u200C\u062E\u0637 \u062E\u0637\u200C\u062E\u0648\u0631\u062F\u0647 \u0628\u0631\u0627\u0628\u0631 \u06F5 \u0627\u0633\u062A: \u06F5 + \u06F5 + \u06F4."
  },
  {
    id: "st_e2",
    chapterId: "statistics",
    difficulty: "easy",
    question: "\u0627\u062A\u0641\u0627\u0642 \xAB\u0641\u0631\u062F\u0627 \u0628\u0639\u062F \u0627\u0632 \u0631\u0648\u0632 \u0634\u0646\u0628\u0647\u060C \u0631\u0648\u0632 \u06CC\u06A9\u0634\u0646\u0628\u0647 \u062E\u0648\u0627\u0647\u062F \u0628\u0648\u062F\xBB \u0686\u06AF\u0648\u0646\u0647 \u0627\u0633\u062A\u061F",
    options: ["\u062D\u062A\u0645\u0627\u064B \u0627\u062A\u0641\u0627\u0642 \u0645\u06CC\u200C\u0627\u0641\u062A\u062F", "\u0645\u0645\u06A9\u0646 \u0627\u0633\u062A \u0627\u062A\u0641\u0627\u0642 \u0628\u06CC\u0641\u062A\u062F", "\u063A\u06CC\u0631\u0645\u0645\u06A9\u0646 \u0627\u0633\u062A", "\u0628\u0647 \u0627\u062D\u062A\u0645\u0627\u0644 \u06A9\u0645"],
    correctAnswerIndex: 0,
    explanation: "\u0686\u0648\u0646 \u062A\u0631\u062A\u06CC\u0628 \u0631\u0648\u0632\u0647\u0627\u06CC \u0647\u0641\u062A\u0647 \u062B\u0627\u0628\u062A \u0627\u0633\u062A\u060C \u0628\u0639\u062F \u0627\u0632 \u0634\u0646\u0628\u0647 \u0647\u0645\u06CC\u0634\u0647 \u0648 \u06F1\u06F0\u06F0\u066A \u06CC\u06A9\u0634\u0646\u0628\u0647 \u0645\u06CC\u200C\u0622\u06CC\u062F (\u062D\u062A\u0645\u0627\u064B \u0627\u062A\u0641\u0627\u0642 \u0645\u06CC\u200C\u0627\u0641\u062A\u062F).",
    hint: "\u0622\u06CC\u0627 \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A \u0628\u0639\u062F \u0627\u0632 \u0634\u0646\u0628\u0647 \u0631\u0648\u0632 \u062F\u06CC\u06AF\u0631\u06CC \u0628\u06CC\u0627\u06CC\u062F\u061F \u062E\u06CC\u0631\u060C \u067E\u0633 \u062D\u062A\u0645\u06CC \u0627\u0633\u062A."
  },
  {
    id: "st_e3",
    chapterId: "statistics",
    difficulty: "easy",
    question: "\u062F\u0631 \u06CC\u06A9 \u0646\u0645\u0648\u062F\u0627\u0631 \u0633\u062A\u0648\u0646\u06CC\u060C \u0627\u06AF\u0631 \u0633\u062A\u0648\u0646 \u0645\u0631\u0628\u0648\u0637 \u0628\u0647 \u06A9\u062A\u0627\u0628 \u062F\u0627\u0633\u062A\u0627\u0646 \u0631\u0648\u06CC \u0639\u062F\u062F \u06F1\u06F2 \u0628\u0627\u0634\u062F\u060C \u06CC\u0639\u0646\u06CC \u0686\u0646\u062F \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u06A9\u062A\u0627\u0628 \u062F\u0627\u0633\u062A\u0627\u0646 \u0631\u0627 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0631\u062F\u0647\u200C\u0627\u0646\u062F\u061F",
    options: ["\u06F6 \u0646\u0641\u0631", "\u06F1\u06F0 \u0646\u0641\u0631", "\u06F1\u06F2 \u0646\u0641\u0631", "\u06F2\u06F4 \u0646\u0641\u0631"],
    correctAnswerIndex: 2,
    explanation: "\u0627\u0631\u062A\u0641\u0627\u0639 \u0633\u062A\u0648\u0646 \u062F\u0631 \u0646\u0645\u0648\u062F\u0627\u0631 \u0633\u062A\u0648\u0646\u06CC \u062F\u0642\u06CC\u0642\u0627\u064B \u062A\u0639\u062F\u0627\u062F \u062F\u0627\u062F\u0647\u200C\u0647\u0627 \u0631\u0627 \u0646\u0634\u0627\u0646 \u0645\u06CC\u200C\u062F\u0647\u062F\u060C \u067E\u0633 \u06F1\u06F2 \u0646\u0641\u0631 \u0627\u0633\u062A.",
    hint: "\u0627\u0631\u062A\u0641\u0627\u0639 \u0633\u062A\u0648\u0646 \u0631\u0627 \u062A\u0627 \u0645\u062D\u0648\u0631 \u0639\u0645\u0648\u062F\u06CC \u062F\u0646\u0628\u0627\u0644 \u06A9\u0646."
  },
  {
    id: "st_e4",
    chapterId: "statistics",
    difficulty: "easy",
    question: "\u062F\u0631 \u06A9\u06CC\u0633\u0647\u200C\u0627\u06CC \u06A9\u0647 \u0641\u0642\u0637 \u06F5 \u0645\u0647\u0631\u0647 \u0632\u0631\u062F \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F\u060C \u0627\u062D\u062A\u0645\u0627\u0644 \u0628\u06CC\u0631\u0648\u0646 \u06A9\u0634\u06CC\u062F\u0646 \u0645\u0647\u0631\u0647 \u0622\u0628\u06CC \u0628\u0627 \u0686\u0634\u0645\u0627\u0646 \u0628\u0633\u062A\u0647 \u0686\u06AF\u0648\u0646\u0647 \u0627\u0633\u062A\u061F",
    options: ["\u062D\u062A\u0645\u0627\u064B", "\u0627\u062D\u062A\u0645\u0627\u0644 \u0645\u0633\u0627\u0648\u06CC", "\u063A\u06CC\u0631\u0645\u0645\u06A9\u0646 \u0627\u0633\u062A", "\u0627\u062D\u062A\u0645\u0627\u0644 \u0632\u06CC\u0627\u062F"],
    correctAnswerIndex: 2,
    explanation: "\u0686\u0648\u0646 \u0627\u0635\u0644\u0627\u064B \u0647\u06CC\u0686 \u0645\u0647\u0631\u0647 \u0622\u0628\u06CC \u062F\u0631 \u06A9\u06CC\u0633\u0647 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F\u060C \u0628\u06CC\u0631\u0648\u0646 \u06A9\u0634\u06CC\u062F\u0646 \u0622\u0646 \u06A9\u0627\u0645\u0644\u0627\u064B \u063A\u06CC\u0631\u0645\u0645\u06A9\u0646 \u0627\u0633\u062A.",
    hint: "\u0648\u0642\u062A\u06CC \u0686\u06CC\u0632\u06CC \u062F\u0631 \u06A9\u06CC\u0633\u0647 \u0646\u0628\u0627\u0634\u062F\u060C \u0628\u06CC\u0631\u0648\u0646 \u0622\u0645\u062F\u0646\u0634 \u0686\u0647 \u0627\u062D\u062A\u0645\u0627\u0644\u06CC \u062F\u0627\u0631\u062F\u061F"
  },
  {
    id: "st_e5",
    chapterId: "statistics",
    difficulty: "easy",
    question: "\u0628\u0631\u0627\u06CC \u0646\u0645\u0627\u06CC\u0634 \u0639\u062F\u062F \u06F1\u06F7 \u0628\u0627 \u0686\u0648\u0628\u200C\u062E\u0637\u060C \u0628\u0647 \u0686\u0646\u062F \u0628\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC \u0648 \u0686\u0646\u062F \u062E\u0637 \u062A\u06A9\u06CC \u0646\u06CC\u0627\u0632 \u062F\u0627\u0631\u06CC\u0645\u061F",
    options: ["\u06F2 \u0628\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC \u0648 \u06F7 \u062E\u0637", "\u06F3 \u0628\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC \u0648 \u06F2 \u062E\u0637", "\u06F3 \u0628\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC \u0648 \u06F1 \u062E\u0637", "\u06F4 \u0628\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC"],
    correctAnswerIndex: 1,
    explanation: "\u06F1\u06F7 = \u06F3 \xD7 \u06F5 + \u06F2 \u2794 \u0633\u0647 \u0628\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC (\u06F1\u06F5) \u0628\u0647 \u0627\u0636\u0627\u0641\u0647 \u06F2 \u062E\u0637 \u062A\u06A9\u06CC.",
    hint: "\u06F5 \u062A\u0627 \u06F5 \u062A\u0627 \u0628\u0634\u0645\u0627\u0631: \u06F5\u060C \u06F1\u06F0\u060C \u06F1\u06F5... \u0686\u0646\u062F \u062A\u0627 \u062A\u0627 \u06F1\u06F7 \u0628\u0627\u0642\u06CC \u0645\u06CC\u200C\u0645\u0627\u0646\u062F\u061F"
  },
  // --- متوسط (Medium) ---
  {
    id: "st_m1",
    chapterId: "statistics",
    difficulty: "medium",
    question: "\u06CC\u06A9 \u0686\u0631\u062E\u0646\u062F\u0647 \u0634\u0627\u0646\u0633 \u0628\u0647 \u06F8 \u0642\u0633\u0645\u062A \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u0634\u062F\u0647 \u0627\u0633\u062A: \u06F4 \u0642\u0633\u0645\u062A \u0622\u0628\u06CC\u060C \u06F3 \u0642\u0633\u0645\u062A \u0642\u0631\u0645\u0632 \u0648 \u06F1 \u0642\u0633\u0645\u062A \u0632\u0631\u062F. \u0639\u0642\u0631\u0628\u0647 \u0631\u0648\u06CC \u06A9\u062F\u0627\u0645 \u0631\u0646\u06AF \u0634\u0627\u0646\u0633 \u0628\u06CC\u0634\u062A\u0631\u06CC \u0628\u0631\u0627\u06CC \u062A\u0648\u0642\u0641 \u062F\u0627\u0631\u062F\u061F",
    options: ["\u0622\u0628\u06CC", "\u0642\u0631\u0645\u0632", "\u0632\u0631\u062F", "\u0647\u0645\u0647 \u0634\u0627\u0646\u0633 \u0645\u0633\u0627\u0648\u06CC \u062F\u0627\u0631\u0646\u062F"],
    correctAnswerIndex: 0,
    explanation: "\u0631\u0646\u06AF \u0622\u0628\u06CC \u06F4 \u0642\u0633\u0645\u062A \u0627\u0632 \u06F8 \u0642\u0633\u0645\u062A \u0631\u0627 \u062F\u0627\u0631\u062F (\u0628\u06CC\u0634\u062A\u0631\u06CC\u0646 \u062A\u0639\u062F\u0627\u062F \u0642\u0633\u0645\u062A\u200C\u0647\u0627)\u060C \u0628\u0646\u0627\u0628\u0631\u0627\u06CC\u0646 \u0628\u06CC\u0634\u062A\u0631\u06CC\u0646 \u0634\u0627\u0646\u0633 \u0645\u062A\u0639\u0644\u0642 \u0628\u0647 \u0622\u0628\u06CC \u0627\u0633\u062A.",
    hint: "\u06A9\u062F\u0627\u0645 \u0631\u0646\u06AF \u0645\u0633\u0627\u062D\u062A \u0648 \u062A\u0639\u062F\u0627\u062F \u0642\u0633\u0645\u062A\u200C\u0647\u0627\u06CC \u0628\u06CC\u0634\u062A\u0631\u06CC \u0631\u0648\u06CC \u0686\u0631\u062E\u0646\u062F\u0647 \u062F\u0627\u0631\u062F\u061F"
  },
  {
    id: "st_m2",
    chapterId: "statistics",
    difficulty: "medium",
    question: "\u062F\u0631 \u0646\u0645\u0648\u062F\u0627\u0631 \u0633\u062A\u0648\u0646\u06CC \u0645\u06CC\u0648\u0647\u200C\u0647\u0627\u060C \u0633\u062A\u0648\u0646 \u0633\u06CC\u0628 \u0631\u0648\u06CC \u06F8 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645 \u0648 \u0633\u062A\u0648\u0646 \u067E\u0631\u062A\u0642\u0627\u0644 \u0631\u0648\u06CC \u06F5 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645 \u0627\u0633\u062A. \u0645\u0642\u062F\u0627\u0631 \u0633\u06CC\u0628 \u0686\u0646\u062F \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645 \u0628\u06CC\u0634\u062A\u0631 \u0627\u0632 \u067E\u0631\u062A\u0642\u0627\u0644 \u0627\u0633\u062A\u061F",
    options: ["\u06F2 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645", "\u06F3 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645", "\u06F4 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645", "\u06F1\u06F3 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645"],
    correctAnswerIndex: 1,
    explanation: "\u0627\u062E\u062A\u0644\u0627\u0641 \u062F\u0648 \u0633\u062A\u0648\u0646: \u06F8 - \u06F5 = \u06F3 \u06A9\u06CC\u0644\u0648\u06AF\u0631\u0645.",
    hint: "\u0627\u0631\u062A\u0641\u0627\u0639 \u0633\u062A\u0648\u0646 \u0633\u06CC\u0628 \u0631\u0627 \u0627\u0632 \u0633\u062A\u0648\u0646 \u067E\u0631\u062A\u0642\u0627\u0644 \u06A9\u0645 \u06A9\u0646."
  },
  {
    id: "st_m3",
    chapterId: "statistics",
    difficulty: "medium",
    question: "\u062F\u0631 \u06CC\u06A9 \u0646\u0638\u0631\u0633\u0646\u062C\u06CC\u060C \u0646\u0635\u0641 \u06CC\u06A9 \u0646\u0645\u0648\u062F\u0627\u0631 \u062F\u0627\u06CC\u0631\u0647\u200C\u0627\u06CC \u0628\u0647 \u0631\u0646\u06AF \u0633\u0628\u0632 (\u0648\u0631\u0632\u0634 \u0641\u0648\u062A\u0628\u0627\u0644) \u0627\u062E\u062A\u0635\u0627\u0635 \u062F\u0627\u0631\u062F. \u0686\u0647 \u06A9\u0633\u0631\u06CC \u0627\u0632 \u0627\u0641\u0631\u0627\u062F \u0641\u0648\u062A\u0628\u0627\u0644 \u0631\u0627 \u0627\u0646\u062A\u062E\u0627\u0628 \u06A9\u0631\u062F\u0647\u200C\u0627\u0646\u062F\u061F",
    options: ["\u06F1/\u06F4", "\u06F1/\u06F3", "\u06F1/\u06F2", "\u06F2/\u06F3"],
    correctAnswerIndex: 2,
    explanation: "\u0646\u0635\u0641 \u062F\u0627\u06CC\u0631\u0647 \u0646\u0634\u0627\u0646\u200C\u062F\u0647\u0646\u062F\u0647 \u06A9\u0633\u0631 \u06CC\u06A9\u200C\u062F\u0648\u0645 (\u06F1/\u06F2) \u0627\u0633\u062A.",
    hint: "\u0646\u0635\u0641 \u06CC\u06A9 \u0634\u06A9\u0644 \u0628\u0627 \u0686\u0647 \u06A9\u0633\u0631\u06CC \u0646\u0645\u0627\u06CC\u0634 \u062F\u0627\u062F\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F\u061F"
  },
  {
    id: "st_m4",
    chapterId: "statistics",
    difficulty: "medium",
    question: "\u0647\u0646\u06AF\u0627\u0645 \u0627\u0646\u062F\u0627\u062E\u062A\u0646 \u06CC\u06A9 \u062A\u0627\u0633 \u06F6 \u0648\u062C\u0647\u06CC \u0645\u0639\u0645\u0648\u0644\u06CC\u060C \u0627\u062D\u062A\u0645\u0627\u0644 \u0622\u0645\u062F\u0646 \u0639\u062F\u062F \u06F7 \u0686\u06AF\u0648\u0646\u0647 \u0627\u0633\u062A\u061F",
    options: ["\u062D\u062A\u0645\u0627\u064B", "\u063A\u06CC\u0631\u0645\u0645\u06A9\u0646", "\u0627\u062D\u062A\u0645\u0627\u0644 \u06A9\u0645", "\u0627\u062D\u062A\u0645\u0627\u0644 \u0632\u06CC\u0627\u062F"],
    correctAnswerIndex: 1,
    explanation: "\u0648\u062C\u0648\u0647 \u062A\u0627\u0633 \u0627\u0639\u062F\u0627\u062F \u06F1 \u062A\u0627 \u06F6 \u0647\u0633\u062A\u0646\u062F \u0648 \u0639\u062F\u062F \u06F7 \u0631\u0648\u06CC \u062A\u0627\u0633 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F\u060C \u0628\u0646\u0627\u0628\u0631\u0627\u06CC\u0646 \u0622\u0645\u062F\u0646 \u06F7 \u063A\u06CC\u0631\u0645\u0645\u06A9\u0646 \u0627\u0633\u062A.",
    hint: "\u0631\u0648\u06CC \u062A\u0627\u0633 \u0686\u0647 \u0627\u0639\u062F\u0627\u062F\u06CC \u0646\u0648\u0634\u062A\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A\u061F \u06F1 \u062A\u0627 \u06F6!"
  },
  {
    id: "st_m5",
    chapterId: "statistics",
    difficulty: "medium",
    question: "\u062F\u0631 \u06CC\u06A9 \u062C\u062F\u0648\u0644 \u062F\u0627\u062F\u0647\u200C\u0647\u0627\u060C \u06F1\u06F0 \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u0641\u0648\u062A\u0628\u0627\u0644\u060C \u06F8 \u0646\u0641\u0631 \u0648\u0627\u0644\u06CC\u0628\u0627\u0644 \u0648 \u06F1\u06F2 \u0646\u0641\u0631 \u0634\u0646\u0627 \u0631\u0627 \u062F\u0648\u0633\u062A \u062F\u0627\u0631\u0646\u062F. \u062A\u0639\u062F\u0627\u062F \u06A9\u0644 \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632\u0627\u0646 \u0627\u06CC\u0646 \u0646\u0638\u0631\u0633\u0646\u062C\u06CC \u0686\u0646\u062F \u0646\u0641\u0631 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u06F8 \u0646\u0641\u0631", "\u06F3\u06F0 \u0646\u0641\u0631", "\u06F3\u06F2 \u0646\u0641\u0631", "\u06F2\u06F5 \u0646\u0641\u0631"],
    correctAnswerIndex: 1,
    explanation: "\u062A\u0639\u062F\u0627\u062F \u06A9\u0644 = \u06F1\u06F0 + \u06F8 + \u06F1\u06F2 = \u06F3\u06F0 \u0646\u0641\u0631.",
    hint: "\u0647\u0645\u0647 \u0627\u0639\u062F\u0627\u062F \u062F\u0627\u062E\u0644 \u062C\u062F\u0648\u0644 \u0631\u0627 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u06A9\u0646."
  },
  // --- سخت (Hard) ---
  {
    id: "st_h1",
    chapterId: "statistics",
    difficulty: "hard",
    question: "\u062F\u0631 \u06CC\u06A9 \u06A9\u06CC\u0633\u0647 \u06F4 \u0645\u0647\u0631\u0647 \u0642\u0631\u0645\u0632 \u0648 \u06F6 \u0645\u0647\u0631\u0647 \u0633\u0628\u0632 \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F. \u0686\u0647 \u06A9\u0633\u0631\u06CC \u0627\u0632 \u0645\u0647\u0631\u0647\u200C\u0647\u0627\u06CC \u06A9\u06CC\u0633\u0647 \u0642\u0631\u0645\u0632 \u0627\u0633\u062A\u061F",
    options: ["\u06F4/\u06F6", "\u06F4/\u06F1\u06F0", "\u06F6/\u06F1\u06F0", "\u06F2/\u06F5"],
    correctAnswerIndex: 1,
    explanation: "\u06A9\u0644 \u0645\u0647\u0631\u0647\u200C\u0647\u0627 = \u06F4 + \u06F6 = \u06F1\u06F0 \u0645\u0647\u0631\u0647. \u0645\u0647\u0631\u0647\u200C\u0647\u0627\u06CC \u0642\u0631\u0645\u0632 \u06F4 \u062A\u0627 \u0627\u0632 \u06F1\u06F0 \u062A\u0627 \u0647\u0633\u062A\u0646\u062F: \u06F4/\u06F1\u06F0.",
    hint: "\u062A\u0639\u062F\u0627\u062F \u06A9\u0644 \u0645\u0647\u0631\u0647\u200C\u0647\u0627 (\u06F4+\u06F6) \u0645\u062E\u0631\u062C \u06A9\u0633\u0631 \u0648 \u062A\u0639\u062F\u0627\u062F \u0645\u0647\u0631\u0647\u200C\u0647\u0627\u06CC \u0642\u0631\u0645\u0632 \u0635\u0648\u0631\u062A \u06A9\u0633\u0631 \u0627\u0633\u062A."
  },
  {
    id: "st_h2",
    chapterId: "statistics",
    difficulty: "hard",
    question: "\u0628\u0631\u0627\u06CC \u0627\u06CC\u0646\u200C\u06A9\u0647 \u06CC\u06A9 \u0628\u0627\u0632\u06CC \u0686\u0631\u062E\u0646\u062F\u0647 \u062F\u0648 \u0646\u0641\u0631\u0647 \u06A9\u0627\u0645\u0644\u0627\u064B \xAB\u0639\u0627\u062F\u0644\u0627\u0646\u0647\xBB \u0628\u0627\u0634\u062F\u060C \u0635\u0641\u062D\u0647 \u0686\u0631\u062E\u0646\u062F\u0647 \u0628\u06CC\u0646 \u062F\u0648 \u0631\u0646\u06AF \u0628\u0627\u06CC\u062F \u0686\u06AF\u0648\u0646\u0647 \u062A\u0642\u0633\u06CC\u0645 \u0634\u0648\u062F\u061F",
    options: ["\u0631\u0646\u06AF \u0627\u0648\u0644 \u06F3 \u0628\u0631\u0627\u0628\u0631 \u0631\u0646\u06AF \u062F\u0648\u0645 \u0628\u0627\u0634\u062F", "\u0628\u0647 \u062F\u0648 \u0642\u0633\u0645\u062A \u06A9\u0627\u0645\u0644\u0627\u064B \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u0634\u0648\u062F", "\u0631\u0646\u06AF \u0627\u0648\u0644 \u06CC\u06A9\u200C\u0686\u0647\u0627\u0631\u0645 \u0648 \u0631\u0646\u06AF \u062F\u0648\u0645 \u0633\u0647\u200C\u0686\u0647\u0627\u0631\u0645 \u0628\u0627\u0634\u062F", "\u062A\u0639\u062F\u0627\u062F \u062A\u0642\u0633\u06CC\u0645\u200C\u0647\u0627 \u0641\u0631\u062F \u0628\u0627\u0634\u062F"],
    correctAnswerIndex: 1,
    explanation: "\u0628\u0627\u0632\u06CC \u0632\u0645\u0627\u0646\u06CC \u0639\u0627\u062F\u0644\u0627\u0646\u0647 \u0627\u0633\u062A \u06A9\u0647 \u0634\u0627\u0646\u0633 \u0647\u0631 \u062F\u0648 \u0646\u0641\u0631 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627\u0634\u062F\u060C \u0628\u0646\u0627\u0628\u0631\u0627\u06CC\u0646 \u0635\u0641\u062D\u0647 \u0628\u0627\u06CC\u062F \u0628\u0647 \u0642\u0633\u0645\u062A\u200C\u0647\u0627\u06CC \u06A9\u0627\u0645\u0644\u0627\u064B \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u0634\u0648\u062F.",
    hint: "\u0639\u0627\u062F\u0644\u0627\u0646\u0647 \u06CC\u0639\u0646\u06CC \u0634\u0627\u0646\u0633 \u0647\u0631 \u062F\u0648 \u0646\u0641\u0631 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627\u0634\u062F."
  },
  {
    id: "st_h3",
    chapterId: "statistics",
    difficulty: "hard",
    question: "\u062F\u0631 \u06CC\u06A9 \u0646\u0645\u0648\u062F\u0627\u0631 \u0633\u062A\u0648\u0646\u06CC \u0628\u0627 \u06F4 \u0633\u062A\u0648\u0646\u060C \u0645\u062C\u0645\u0648\u0639 \u06A9\u0644 \u0627\u0641\u0631\u0627\u062F \u06F4\u06F0 \u0646\u0641\u0631 \u0627\u0633\u062A. \u0627\u06AF\u0631 \u06F3 \u0633\u062A\u0648\u0646 \u0627\u0648\u0644 \u0628\u0647 \u062A\u0631\u062A\u06CC\u0628 \u06F8\u060C \u06F1\u06F2 \u0648 \u06F1\u06F0 \u0646\u0641\u0631 \u0628\u0627\u0634\u0646\u062F\u060C \u0633\u062A\u0648\u0646 \u0686\u0647\u0627\u0631\u0645 \u0686\u0646\u062F \u0646\u0641\u0631 \u0627\u0633\u062A\u061F",
    options: ["\u06F8 \u0646\u0641\u0631", "\u06F1\u06F0 \u0646\u0641\u0631", "\u06F1\u06F2 \u0646\u0641\u0631", "\u06F1\u06F4 \u0646\u0641\u0631"],
    correctAnswerIndex: 1,
    explanation: "\u0645\u062C\u0645\u0648\u0639 \u0633\u0647 \u0633\u062A\u0648\u0646 \u0627\u0648\u0644: \u06F8 + \u06F1\u06F2 + \u06F1\u06F0 = \u06F3\u06F0 \u0646\u0641\u0631. \u0633\u062A\u0648\u0646 \u0686\u0647\u0627\u0631\u0645: \u06F4\u06F0 - \u06F3\u06F0 = \u06F1\u06F0 \u0646\u0641\u0631.",
    hint: "\u0645\u062C\u0645\u0648\u0639 \u0633\u0647 \u0633\u062A\u0648\u0646 \u0631\u0627 \u062D\u0633\u0627\u0628 \u06A9\u0646 \u0648 \u0627\u0632 \u06A9\u0644 (\u06F4\u06F0) \u06A9\u0645 \u06A9\u0646."
  },
  {
    id: "st_h4",
    chapterId: "statistics",
    difficulty: "hard",
    question: "\u0646\u0645\u0648\u062F\u0627\u0631 \xAB\u062E\u0637 \u0634\u06A9\u0633\u062A\u0647\xBB \u062F\u0631 \u06A9\u062A\u0627\u0628 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u0628\u06CC\u0634\u062A\u0631 \u0628\u0631\u0627\u06CC \u0646\u0645\u0627\u06CC\u0634 \u06A9\u062F\u0627\u0645 \u0645\u0648\u0636\u0648\u0639 \u0628\u0647 \u06A9\u0627\u0631 \u0645\u06CC\u200C\u0631\u0648\u062F\u061F",
    options: ["\u0634\u0645\u0627\u0631\u0634 \u06A9\u062A\u0627\u0628\u200C\u0647\u0627\u06CC \u06A9\u062A\u0627\u0628\u062E\u0627\u0646\u0647", "\u062A\u063A\u06CC\u06CC\u0631\u0627\u062A \u062F\u0645\u0627\u06CC \u0647\u0648\u0627 \u062F\u0631 \u0637\u0648\u0644 \u0631\u0648\u0632\u0647\u0627 \u0648 \u0633\u0627\u0639\u0627\u062A", "\u0645\u0642\u0627\u06CC\u0633\u0647 \u0642\u062F \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632\u0627\u0646", "\u062A\u0639\u062F\u0627\u062F \u0645\u06CC\u0648\u0647\u200C\u0647\u0627\u06CC \u0633\u0628\u062F"],
    correctAnswerIndex: 1,
    explanation: "\u0646\u0645\u0648\u062F\u0627\u0631 \u062E\u0637 \u0634\u06A9\u0633\u062A\u0647 \u0628\u0647\u062A\u0631\u06CC\u0646 \u0646\u0645\u0648\u062F\u0627\u0631 \u0628\u0631\u0627\u06CC \u0646\u0634\u0627\u0646 \u062F\u0627\u062F\u0646 \u062A\u063A\u06CC\u06CC\u0631\u0627\u062A \u06CC\u06A9 \u067E\u062F\u06CC\u062F\u0647 \u062F\u0631 \u06AF\u0630\u0631 \u0632\u0645\u0627\u0646 \u0627\u0633\u062A (\u0645\u0627\u0646\u0646\u062F \u0628\u0627\u0644\u0627 \u0648 \u067E\u0627\u06CC\u06CC\u0646 \u0631\u0641\u062A\u0646 \u062F\u0645\u0627).",
    hint: "\u0646\u0645\u0648\u062F\u0627\u0631 \u062E\u0637 \u0634\u06A9\u0633\u062A\u0647 \u062A\u063A\u06CC\u06CC\u0631\u0627\u062A \u0648 \u0631\u0648\u0646\u062F \u0631\u0627 \u062F\u0631 \u0637\u0648\u0644 \u0632\u0645\u0627\u0646 \u062E\u0648\u0628 \u0646\u0634\u0627\u0646 \u0645\u06CC\u200C\u062F\u0647\u062F."
  },
  {
    id: "st_h5",
    chapterId: "statistics",
    difficulty: "hard",
    question: "\u06CC\u06A9 \u0686\u0631\u062E\u0646\u062F\u0647 \u0628\u0647 \u06F4 \u0642\u0633\u0645\u062A \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u0634\u062F\u0647: \u06F2 \u0642\u0633\u0645\u062A \u0633\u0628\u0632\u060C \u06F1 \u0642\u0633\u0645\u062A \u0632\u0631\u062F \u0648 \u06F1 \u0642\u0633\u0645\u062A \u0642\u0631\u0645\u0632. \u0627\u06AF\u0631 \u0627\u06CC\u0646 \u0686\u0631\u062E\u0646\u062F\u0647 \u0631\u0627 \u06F1\u06F0\u06F0 \u0628\u0627\u0631 \u0628\u0686\u0631\u062E\u0627\u0646\u06CC\u0645\u060C \u0627\u0646\u062A\u0638\u0627\u0631 \u062F\u0627\u0631\u06CC\u0645 \u0639\u0642\u0631\u0628\u0647 \u062D\u062F\u0648\u062F\u0627\u064B \u0686\u0646\u062F \u0628\u0627\u0631 \u0631\u0648\u06CC \u0631\u0646\u06AF \u0633\u0628\u0632 \u0628\u0627\u06CC\u0633\u062A\u062F\u061F",
    options: ["\u062D\u062F\u0648\u062F \u06F2\u06F5 \u0628\u0627\u0631", "\u062D\u062F\u0648\u062F \u06F5\u06F0 \u0628\u0627\u0631", "\u062D\u062F\u0648\u062F \u06F7\u06F5 \u0628\u0627\u0631", "\u062F\u0642\u06CC\u0642\u0627\u064B \u06F1\u06F0\u06F0 \u0628\u0627\u0631"],
    correctAnswerIndex: 1,
    explanation: "\u0631\u0646\u06AF \u0633\u0628\u0632 \u06F2 \u0642\u0633\u0645\u062A \u0627\u0632 \u06F4 \u0642\u0633\u0645\u062A \u06CC\u0639\u0646\u06CC \u062F\u0642\u06CC\u0642\u0627\u064B \u0646\u0635\u0641 \u0686\u0631\u062E\u0646\u062F\u0647 \u0627\u0633\u062A. \u0646\u0635\u0641 \u06F1\u06F0\u06F0 \u0628\u0627\u0631 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u062D\u062F\u0648\u062F \u06F5\u06F0 \u0628\u0627\u0631 \u0627\u0633\u062A.",
    hint: "\u0631\u0646\u06AF \u0633\u0628\u0632 \u0646\u0635\u0641 \u06A9\u0644 \u0686\u0631\u062E\u0646\u062F\u0647 \u0627\u0633\u062A\u061B \u0646\u0635\u0641 \u06F1\u06F0\u06F0 \u0686\u0642\u062F\u0631 \u0645\u06CC\u200C\u0634\u0648\u062F\u061F"
  }
];

// src/data/curriculum/quizzes/advancedMultiplication.ts
var advancedMultiplicationQuizzes = [
  // --- آسان (Easy) ---
  {
    id: "am_e1",
    chapterId: "advanced_multiplication",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F8 \xD7 \u06F1\u06F0 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F1\u06F8", "\u06F8\u06F0", "\u06F8\u06F0\u06F0", "\u06F8\u06F8"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0631 \u0636\u0631\u0628 \u0627\u0639\u062F\u0627\u062F \u062F\u0631 \u06F1\u06F0\u060C \u06CC\u06A9 \u0635\u0641\u0631 \u062C\u0644\u0648\u06CC \u0639\u062F\u062F \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F: \u06F8 \xD7 \u06F1\u06F0 = \u06F8\u06F0.",
    hint: "\u06CC\u06A9 \u0635\u0641\u0631 \u062C\u0644\u0648\u06CC \u0639\u062F\u062F \u06F8 \u0628\u06AF\u0630\u0627\u0631."
  },
  {
    id: "am_e2",
    chapterId: "advanced_multiplication",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F4 \xD7 \u06F1\u06F0\u06F0 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F4\u06F0", "\u06F4\u06F0\u06F0", "\u06F4\u06F0\u06F0\u06F0", "\u06F4\u06F4\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0631 \u0636\u0631\u0628 \u0627\u0639\u062F\u0627\u062F \u062F\u0631 \u06F1\u06F0\u06F0\u060C \u062F\u0648 \u0635\u0641\u0631 \u062C\u0644\u0648\u06CC \u0639\u062F\u062F \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F: \u06F4 \xD7 \u06F1\u06F0\u06F0 = \u06F4\u06F0\u06F0.",
    hint: "\u062F\u0648 \u0635\u0641\u0631 \u062C\u0644\u0648\u06CC \u0639\u062F\u062F \u06F4 \u0628\u06AF\u0630\u0627\u0631."
  },
  {
    id: "am_e3",
    chapterId: "advanced_multiplication",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F3 \xD7 \u06F3\u06F0 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F6\u06F0", "\u06F9\u06F0", "\u06F3\u06F3", "\u06F3\u06F0\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u0627\u0628\u062A\u062F\u0627 \u06F3 \xD7 \u06F3 = \u06F9\u060C \u0633\u067E\u0633 \u0635\u0641\u0631 \u0631\u0627 \u062C\u0644\u0648\u06CC \u0622\u0646 \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u062F\u0647\u06CC\u0645: \u06F9\u06F0.",
    hint: "\u06F3 \u0631\u0627 \u062F\u0631 \u06F3 \u0636\u0631\u0628 \u06A9\u0646\u060C \u0633\u067E\u0633 \u0635\u0641\u0631 \u0631\u0627 \u0628\u0647 \u0622\u062E\u0631\u0634 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646."
  },
  {
    id: "am_e4",
    chapterId: "advanced_multiplication",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F5 \xD7 \u06F1\u06F0\u06F0\u06F0 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F5\u06F0\u06F0", "\u06F5\u06F0\u06F0\u06F0", "\u06F5\u06F0\u060C\u06F0\u06F0\u06F0", "\u06F1\u06F5\u06F0\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0631 \u0636\u0631\u0628 \u062F\u0631 \u06F1\u06F0\u06F0\u06F0\u060C \u0633\u0647 \u0635\u0641\u0631 \u062C\u0644\u0648\u06CC \u0639\u062F\u062F \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F: \u06F5 \xD7 \u06F1\u06F0\u06F0\u06F0 = \u06F5\u06F0\u06F0\u06F0.",
    hint: "\u0633\u0647 \u0635\u0641\u0631 \u062C\u0644\u0648\u06CC \u0639\u062F\u062F \u06F5 \u0642\u0631\u0627\u0631 \u0628\u062F\u0647."
  },
  {
    id: "am_e5",
    chapterId: "advanced_multiplication",
    difficulty: "easy",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F1\u06F3 \xD7 \u06F2 \u0628\u062F\u0648\u0646 \u0627\u0646\u062A\u0642\u0627\u0644 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u06F3", "\u06F2\u06F6", "\u06F3\u06F6", "\u06F1\u06F5"],
    correctAnswerIndex: 1,
    explanation: "\u06F2 \xD7 \u06F3 = \u06F6 \u0648 \u06F2 \xD7 \u06F1\u06F0 = \u06F2\u06F0 \u2794 \u06F2\u06F0 + \u06F6 = \u06F2\u06F6.",
    hint: "\u06F1\u06F3 \u0631\u0627 \u062F\u0648 \u0628\u0631\u0627\u0628\u0631 \u06A9\u0646 (\u06F1\u06F3 + \u06F1\u06F3)."
  },
  // --- متوسط (Medium) ---
  {
    id: "am_m1",
    chapterId: "advanced_multiplication",
    difficulty: "medium",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F2\u06F5 \xD7 \u06F3 \u0628\u0627 \u0631\u0648\u0634 \u06AF\u0633\u062A\u0631\u062F\u0647\u200C\u0646\u0648\u06CC\u0633\u06CC \u0648 \u0628\u0627\u0632 \u06A9\u0631\u062F\u0646 \u0639\u062F\u062F \u06F2\u06F5 \u0628\u0647 (\u06F2\u06F0 + \u06F5) \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F6\u06F5", "\u06F7\u06F0", "\u06F7\u06F5", "\u06F8\u06F5"],
    correctAnswerIndex: 2,
    explanation: "\u06F3 \xD7 \u06F2\u06F0 = \u06F6\u06F0 \u0648 \u06F3 \xD7 \u06F5 = \u06F1\u06F5. \u0645\u062C\u0645\u0648\u0639: \u06F6\u06F0 + \u06F1\u06F5 = \u06F7\u06F5.",
    hint: "\u06F3 \u0631\u0627 \u0627\u0628\u062A\u062F\u0627 \u062F\u0631 \u06F2\u06F0 \u0648 \u0633\u067E\u0633 \u062F\u0631 \u06F5 \u0636\u0631\u0628 \u06A9\u0646 \u0648 \u062D\u0627\u0635\u0644\u200C\u0647\u0627 \u0631\u0627 \u062C\u0645\u0639 \u06A9\u0646."
  },
  {
    id: "am_m2",
    chapterId: "advanced_multiplication",
    difficulty: "medium",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F6 \xD7 \u06F3\u06F0\u06F0 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F1\u06F8\u06F0", "\u06F1\u06F8\u06F0\u06F0", "\u06F1\u06F8\u06F0\u06F0\u06F0", "\u06F3\u06F6\u06F0"],
    correctAnswerIndex: 1,
    explanation: "\u06F6 \xD7 \u06F3 = \u06F1\u06F8\u060C \u0628\u0627 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0631\u062F\u0646 \u062F\u0648 \u0635\u0641\u0631 \u0645\u06CC\u200C\u0634\u0648\u062F \u06F1\u06F8\u06F0\u06F0.",
    hint: "\u06F6 \u0631\u0627 \u062F\u0631 \u06F3 \u0636\u0631\u0628 \u06A9\u0646 (\u06F1\u06F8)\u060C \u0633\u067E\u0633 \u062F\u0648 \u0635\u0641\u0631 \u06F3\u06F0\u06F0 \u0631\u0627 \u062C\u0644\u0648\u06CC \u0622\u0646 \u0628\u06AF\u0630\u0627\u0631."
  },
  {
    id: "am_m3",
    chapterId: "advanced_multiplication",
    difficulty: "medium",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u062A\u06A9\u0646\u06CC\u06A9\u06CC \u06F1\u06F4 \xD7 \u06F5 \u0628\u0627 \u0627\u0646\u062A\u0642\u0627\u0644 \u062F\u0631 \u062F\u0647\u06AF\u0627\u0646 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F6\u06F0", "\u06F6\u06F5", "\u06F7\u06F0", "\u06F7\u06F5"],
    correctAnswerIndex: 2,
    explanation: "\u06F5 \xD7 \u06F4 = \u06F2\u06F0 (\u06F0 \u0645\u06CC\u200C\u0645\u0627\u0646\u062F\u060C \u06F2 \u0628\u0647 \u062F\u0647\u06AF\u0627\u0646). \u06F5 \xD7 \u06F1 = \u06F5 + \u06F2 = \u06F7 \u2794 \u06F7\u06F0.",
    hint: "\u06F5 \u0636\u0631\u0628 \u062F\u0631 \u06F4 \u0645\u06CC\u200C\u0634\u0648\u062F \u06F2\u06F0\u060C \u06F2 \u0631\u0642\u0645 \u0646\u0642\u0644\u06CC \u0631\u0627 \u0628\u0647 \u062D\u0627\u0635\u0644 \u06F5 \u0636\u0631\u0628 \u062F\u0631 \u06F1 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646."
  },
  {
    id: "am_m4",
    chapterId: "advanced_multiplication",
    difficulty: "medium",
    question: "\u062D\u0627\u0635\u0644 \u062A\u0642\u0631\u06CC\u0628\u06CC \u0636\u0631\u0628 \u06F4\u06F9 \xD7 \u06F4 \u0628\u0627 \u06AF\u0631\u062F \u06A9\u0631\u062F\u0646 \u06F4\u06F9 \u0628\u0647 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631\u06CC\u0646 \u062F\u0647\u200C\u062A\u0627\u06CC\u06CC \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F1\u06F6\u06F0", "\u06F1\u06F8\u06F0", "\u06F2\u06F0\u06F0", "\u06F2\u06F4\u06F0"],
    correctAnswerIndex: 2,
    explanation: "\u06F4\u06F9 \u0628\u0647 \u06F5\u06F0 \u06AF\u0631\u062F \u0645\u06CC\u200C\u0634\u0648\u062F: \u06F5\u06F0 \xD7 \u06F4 = \u06F2\u06F0\u06F0.",
    hint: "\u06F4\u06F9 \u0628\u0647 \u06F5\u06F0 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631 \u0627\u0633\u062A \u06CC\u0627 \u06F4\u06F0\u061F \u06F5\u06F0 \u0631\u0627 \u062F\u0631 \u06F4 \u0636\u0631\u0628 \u06A9\u0646."
  },
  {
    id: "am_m5",
    chapterId: "advanced_multiplication",
    difficulty: "medium",
    question: "\u0639\u0644\u06CC \u06F4 \u0628\u0633\u062A\u0647 \u0645\u062F\u0627\u062F \u0631\u0646\u06AF\u06CC \u062E\u0631\u06CC\u062F \u06A9\u0647 \u0642\u06CC\u0645\u062A \u0647\u0631 \u0628\u0633\u062A\u0647 \u06F2\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0628\u0648\u062F. \u0627\u0648 \u0686\u0646\u062F \u062A\u0648\u0645\u0627\u0646 \u067E\u0631\u062F\u0627\u062E\u062A \u06A9\u0631\u062F\u061F",
    options: ["\u06F6\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F8\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F1\u06F0\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646", "\u06F8\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646"],
    correctAnswerIndex: 1,
    explanation: "\u06F4 \xD7 \u06F2\u06F0\u06F0\u06F0 = \u06F8\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646.",
    hint: "\u06F4 \u0631\u0627 \u062F\u0631 \u06F2\u06F0\u06F0\u06F0 \u0636\u0631\u0628 \u06A9\u0646 (\u06F4 \xD7 \u06F2 = \u06F8 \u0628\u0627 \u0633\u0647 \u0635\u0641\u0631)."
  },
  // --- سخت (Hard) ---
  {
    id: "am_h1",
    chapterId: "advanced_multiplication",
    difficulty: "hard",
    question: "\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F3\u06F8 \xD7 \u06F7 \u0628\u0647 \u0631\u0648\u0634 \u062A\u06A9\u0646\u06CC\u06A9\u06CC \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F",
    options: ["\u06F2\u06F5\u06F6", "\u06F2\u06F6\u06F6", "\u06F2\u06F7\u06F6", "\u06F2\u06F8\u06F6"],
    correctAnswerIndex: 1,
    explanation: "\u06F7 \xD7 \u06F8 = \u06F5\u06F6 (\u06F6 \u0645\u06CC\u200C\u0645\u0627\u0646\u062F\u060C \u06F5 \u0627\u0646\u062A\u0642\u0627\u0644). \u06F7 \xD7 \u06F3 = \u06F2\u06F1 + \u06F5 = \u06F2\u06F6 \u2794 \u06F2\u06F6\u06F6.",
    hint: "\u06F7 \u0636\u0631\u0628 \u062F\u0631 \u06F8 \u0645\u06CC\u200C\u0634\u0648\u062F \u06F5\u06F6\u061B \u06F5 \u0631\u0627 \u0628\u0647 \u062D\u0627\u0635\u0644 \u06F7 \u0636\u0631\u0628 \u062F\u0631 \u06F3 (\u06F2\u06F1) \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646."
  },
  {
    id: "am_h2",
    chapterId: "advanced_multiplication",
    difficulty: "hard",
    question: "\u0628\u0627 \u0631\u0627\u0647\u0628\u0631\u062F \u062D\u062F\u0633 \u0648 \u0622\u0632\u0645\u0627\u06CC\u0634: \u062D\u0627\u0635\u0644\u200C\u0636\u0631\u0628 \u062F\u0648 \u0639\u062F\u062F \u0645\u062A\u0648\u0627\u0644\u06CC \u06F4\u06F2 \u0627\u0633\u062A. \u0622\u0646 \u062F\u0648 \u0639\u062F\u062F \u06A9\u062F\u0627\u0645\u0646\u062F\u061F",
    options: ["\u06F5 \u0648 \u06F6", "\u06F6 \u0648 \u06F7", "\u06F7 \u0648 \u06F8", "\u06F8 \u0648 \u06F9"],
    correctAnswerIndex: 1,
    explanation: "\u062F\u0648 \u0639\u062F\u062F \u067E\u0634\u062A \u0633\u0631 \u0647\u0645 \u06F6 \u0648 \u06F7 \u0647\u0633\u062A\u0646\u062F \u06A9\u0647 \u062D\u0627\u0635\u0644 \u0636\u0631\u0628\u0634\u0627\u0646: \u06F6 \xD7 \u06F7 = \u06F4\u06F2 \u0627\u0633\u062A.",
    hint: "\u062C\u062F\u0648\u0644 \u0636\u0631\u0628 \u0631\u0627 \u0628\u0647 \u06CC\u0627\u062F \u0628\u06CC\u0627\u0648\u0631: \u06A9\u062F\u0627\u0645 \u062F\u0648 \u0639\u062F\u062F \u067E\u0634\u062A\u200C\u0633\u0631\u0647\u0645 \u062F\u0631 \u0647\u0645 \u0636\u0631\u0628 \u0634\u0648\u0646\u062F \u06F4\u06F2 \u0645\u06CC\u200C\u0634\u0648\u0646\u062F\u061F"
  },
  {
    id: "am_h3",
    chapterId: "advanced_multiplication",
    difficulty: "hard",
    question: "\u06CC\u06A9 \u0628\u0627\u063A\u062F\u0627\u0631 \u06F6 \u062C\u0639\u0628\u0647 \u0633\u06CC\u0628 \u0686\u06CC\u062F. \u062F\u0631 \u0647\u0631 \u062C\u0639\u0628\u0647 \u06F2\u06F0 \u0633\u06CC\u0628 \u0642\u0631\u0645\u0632 \u0648 \u06F1\u06F0 \u0633\u06CC\u0628 \u0632\u0631\u062F \u0686\u06CC\u062F\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A. \u062F\u0631 \u06A9\u0644 \u0686\u0646\u062F \u0639\u062F\u062F \u0633\u06CC\u0628 \u062F\u0631 \u062C\u0639\u0628\u0647\u200C\u0647\u0627 \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F\u061F",
    options: ["\u06F1\u06F2\u06F0 \u0633\u06CC\u0628", "\u06F1\u06F5\u06F0 \u0633\u06CC\u0628", "\u06F1\u06F8\u06F0 \u0633\u06CC\u0628", "\u06F2\u06F0\u06F0 \u0633\u06CC\u0628"],
    correctAnswerIndex: 2,
    explanation: "\u062A\u0639\u062F\u0627\u062F \u0633\u06CC\u0628\u200C\u0647\u0627\u06CC \u0647\u0631 \u062C\u0639\u0628\u0647: \u06F2\u06F0 + \u06F1\u06F0 = \u06F3\u06F0 \u0633\u06CC\u0628. \u062A\u0639\u062F\u0627\u062F \u06A9\u0644: \u06F6 \xD7 \u06F3\u06F0 = \u06F1\u06F8\u06F0 \u0633\u06CC\u0628.",
    hint: "\u0627\u0628\u062A\u062F\u0627 \u0633\u06CC\u0628\u200C\u0647\u0627\u06CC \u06CC\u06A9 \u062C\u0639\u0628\u0647 \u0631\u0627 \u062C\u0645\u0639 \u06A9\u0646 (\u06F3\u06F0)\u060C \u0633\u067E\u0633 \u062F\u0631 \u06F6 \u062C\u0639\u0628\u0647 \u0636\u0631\u0628 \u06A9\u0646."
  },
  {
    id: "am_h4",
    chapterId: "advanced_multiplication",
    difficulty: "hard",
    question: "\u0628\u0631\u0627\u06CC \u0645\u062D\u0627\u0633\u0628\u0647 \u0622\u0633\u0627\u0646 \u062D\u0627\u0635\u0644 \u0636\u0631\u0628 \u06F2 \xD7 \u06F9 \xD7 \u06F5\u060C \u0628\u0647\u062A\u0631 \u0627\u0633\u062A \u0627\u0628\u062A\u062F\u0627 \u06A9\u062F\u0627\u0645 \u062F\u0648 \u0639\u062F\u062F \u0631\u0627 \u062F\u0631 \u0647\u0645 \u0636\u0631\u0628 \u06A9\u0646\u06CC\u0645\u061F",
    options: ["\u06F2 \xD7 \u06F9 = \u06F1\u06F8 \u0628\u0639\u062F \u0636\u0631\u0628 \u062F\u0631 \u06F5", "\u06F2 \xD7 \u06F5 = \u06F1\u06F0 \u0628\u0639\u062F \u0636\u0631\u0628 \u062F\u0631 \u06F9", "\u06F9 \xD7 \u06F5 = \u06F4\u06F5 \u0628\u0639\u062F \u0636\u0631\u0628 \u062F\u0631 \u06F2", "\u0641\u0631\u0642\u06CC \u0646\u0645\u06CC\u200C\u06A9\u0646\u062F \u06A9\u062F\u0627\u0645 \u0636\u0631\u0628 \u0634\u0648\u062F"],
    correctAnswerIndex: 1,
    explanation: "\u0628\u0627 \u062E\u0627\u0635\u06CC\u062A \u0634\u0631\u06A9\u062A\u200C\u067E\u0630\u06CC\u0631\u06CC \u0648 \u062C\u0627\u0628\u0647\u200C\u062C\u0627\u06CC\u06CC: \u0627\u0628\u062A\u062F\u0627 \u06F2 \xD7 \u06F5 = \u06F1\u06F0 \u0645\u06CC\u200C\u0634\u0648\u062F\u060C \u0648 \u0636\u0631\u0628 \u0647\u0631 \u0639\u062F\u062F \u062F\u0631 \u06F1\u06F0 \u0628\u0633\u06CC\u0627\u0631 \u0633\u0627\u062F\u0647 \u0648 \u0633\u0631\u06CC\u0639 \u0627\u0633\u062A (\u06F1\u06F0 \xD7 \u06F9 = \u06F9\u06F0).",
    hint: "\u06A9\u062F\u0627\u0645 \u062F\u0648 \u0639\u062F\u062F \u0636\u0631\u0628 \u0634\u0648\u0646\u062F \u062D\u0627\u0635\u0644 \u0631\u0646\u062F (\u06F1\u06F0) \u0628\u0647 \u062F\u0633\u062A \u0645\u06CC\u200C\u0622\u06CC\u062F\u061F"
  },
  {
    id: "am_h5",
    chapterId: "advanced_multiplication",
    difficulty: "hard",
    question: "\u06A9\u06CC\u0627\u0646 \u06F4 \u0627\u0633\u06A9\u0646\u0627\u0633 \u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646\u06CC \u0648 \u06F3 \u0627\u0633\u06A9\u0646\u0627\u0633 \u06F1\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646\u06CC \u062F\u0627\u0631\u062F. \u0627\u0648 \u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u062F \u06A9\u062A\u0627\u0628\u06CC \u0628\u0647 \u0642\u06CC\u0645\u062A \u06F5\u060C\u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0628\u062E\u0631\u062F. \u06A9\u062F\u0627\u0645 \u062C\u0645\u0644\u0647 \u062F\u0631\u0633\u062A \u0627\u0633\u062A\u061F",
    options: ["\u067E\u0648\u0644\u0634 \u062F\u0642\u06CC\u0642\u0627\u064B \u0627\u0646\u062F\u0627\u0632\u0647 \u0627\u0633\u062A", "\u067E\u0648\u0644\u0634 \u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0622\u06CC\u062F", "\u067E\u0648\u0644\u0634 \u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u06A9\u0645 \u0627\u0633\u062A", "\u0627\u0648 \u06F1\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u06A9\u0645 \u062F\u0627\u0631\u062F"],
    correctAnswerIndex: 2,
    explanation: "\u06F4 \u062A\u0627 \u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646\u06CC = \u06F2\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646. \u06F3 \u062A\u0627 \u06F1\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646\u06CC = \u06F3\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646. \u06A9\u0644 \u067E\u0648\u0644 \u06A9\u06CC\u0627\u0646: \u06F2\u060C\u06F0\u06F0\u06F0 + \u06F3\u060C\u06F0\u06F0\u06F0 = \u06F5\u060C\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646. \u0642\u06CC\u0645\u062A \u06A9\u062A\u0627\u0628 \u06F5\u060C\u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u0627\u0633\u062A\u060C \u067E\u0633 \u06F5\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u06A9\u0645 \u062F\u0627\u0631\u062F.",
    hint: "\u0627\u0628\u062A\u062F\u0627 \u06A9\u0644 \u067E\u0648\u0644 \u06A9\u06CC\u0627\u0646 \u0631\u0627 \u062D\u0633\u0627\u0628 \u06A9\u0646 (\u06F2\u06F0\u06F0\u06F0 + \u06F3\u06F0\u06F0\u06F0 = \u06F5\u06F0\u06F0\u06F0)\u060C \u0628\u0639\u062F \u0628\u0627 \u0642\u06CC\u0645\u062A \u06A9\u062A\u0627\u0628 \u0645\u0642\u0627\u06CC\u0633\u0647 \u06A9\u0646."
  }
];

// src/data/curriculum/quizzes/index.ts
var SAMPLE_QUIZZES = {
  patterns: patternsQuizzes,
  place_value: placeValueQuizzes,
  fractions: fractionsQuizzes,
  multiplication_division: multiplicationDivisionQuizzes,
  perimeter_area: perimeterAreaQuizzes,
  regrouping: regroupingQuizzes,
  statistics: statisticsQuizzes,
  advanced_multiplication: advancedMultiplicationQuizzes
};

// src/services/questionBankService.ts
var MAX_BANK_QUESTIONS = 5e3;
var ALL_CHAPTERS = [
  "patterns",
  "place_value",
  "fractions",
  "multiplication_division",
  "perimeter_area",
  "regrouping",
  "statistics",
  "advanced_multiplication"
];
var ALL_DIFFICULTIES = ["easy", "medium", "hard"];
var LOCAL_DB_DIR = import_path.default.join(process.cwd(), "data");
var LOCAL_DB_FILE = import_path.default.join(LOCAL_DB_DIR, "question-bank.json");
var SEEDED_PUBLIC_FILE = import_path.default.join(process.cwd(), "public", "data", "seeded-questions.json");
function normalizeQuestionText(text) {
  if (!text) return "";
  return text.trim().toLowerCase().replace(/[۰-۹]/g, (d) => (d.charCodeAt(0) - 1776).toString()).replace(/[٠-٩]/g, (d) => (d.charCodeAt(0) - 1632).toString()).replace(/[\s\u200c\-_،,.:;؟!]/g, "").slice(0, 80);
}
function generateQuestionHash(text) {
  const norm = normalizeQuestionText(text);
  let hash = 0;
  for (let i = 0; i < norm.length; i++) {
    const char = norm.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}
function isValidQuizQuestion(q) {
  if (!q || typeof q.question !== "string" || q.question.trim().length < 6) return false;
  if (!Array.isArray(q.options) || q.options.length !== 4) return false;
  const cleanOpts = q.options.map((o) => typeof o === "string" ? o.trim() : "").filter(Boolean);
  if (cleanOpts.length !== 4) return false;
  if (new Set(cleanOpts).size < 4) return false;
  if (typeof q.correctAnswerIndex !== "number" || q.correctAnswerIndex < 0 || q.correctAnswerIndex > 3) {
    return false;
  }
  return true;
}
var COMPACT_QUESTION_SYSTEM_PROMPT = "\u0637\u0631\u0627\u062D \u0633\u0648\u0627\u0644 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u0627\u06CC\u0631\u0627\u0646. \u0642\u0648\u0627\u0646\u06CC\u0646: \u0627\u0631\u0642\u0627\u0645 \u0641\u0627\u0631\u0633\u06CC (\u06F0-\u06F9)\u060C \u06F4 \u06AF\u0632\u06CC\u0646\u0647 \u0645\u062A\u0645\u0627\u06CC\u0632\u060C correctAnswerIndex \u0628\u06CC\u0646 \u06F0 \u062A\u0627 \u06F3\u060C \u0645\u062B\u0627\u0644\u200C\u0647\u0627\u06CC \u0645\u0644\u0645\u0648\u0633 \u0627\u06CC\u0631\u0627\u0646\u06CC. \u062E\u0631\u0648\u062C\u06CC \u0641\u0642\u0637 \u0622\u0631\u0627\u06CC\u0647 JSON \u0645\u0639\u062A\u0628\u0631.";
var cachedKvClient = null;
var kvAttempted2 = false;
async function getSafeKvClient() {
  if (kvAttempted2) return cachedKvClient;
  kvAttempted2 = true;
  const hasKvEnv = Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
  if (!hasKvEnv) {
    return null;
  }
  try {
    const kvModule = await import("@vercel/kv");
    cachedKvClient = kvModule.kv || kvModule.default?.kv || kvModule;
    return cachedKvClient;
  } catch (err) {
    console.warn("[QuestionBankService] Failed to load @vercel/kv dynamically, using disk/memory store:", err);
    return null;
  }
}
var QuestionBankService = class {
  constructor() {
    this.inMemoryQuestions = /* @__PURE__ */ new Map();
    this.inMemoryLists = /* @__PURE__ */ new Map();
    this.inMemoryHashes = /* @__PURE__ */ new Map();
    this.inMemoryCounters = /* @__PURE__ */ new Map();
    this.knownHashes = /* @__PURE__ */ new Set();
    this.initialized = false;
    this.persistTimer = null;
  }
  initStoreIfNeeded() {
    if (this.initialized) return;
    this.initialized = true;
    try {
      if (SAMPLE_QUIZZES && typeof SAMPLE_QUIZZES === "object") {
        Object.values(SAMPLE_QUIZZES).flat().forEach((q) => {
          if (q && q.question) {
            this.knownHashes.add(generateQuestionHash(q.question));
          }
        });
      }
    } catch (e) {
      console.warn("[QuestionBankService] Error initializing base hashes:", e);
    }
    this.loadSeededPublicFile();
    this.loadFromDiskDatabase();
  }
  indexLocalQuestion(item) {
    if (!item || !item.id || !item.question) return;
    const ch = ALL_CHAPTERS.includes(item.chapterId) ? item.chapterId : "patterns";
    const diff = ALL_DIFFICULTIES.includes(item.difficulty) ? item.difficulty : "medium";
    const key = `q:${item.id}`;
    const alreadyStored = this.inMemoryQuestions.has(key);
    this.inMemoryQuestions.set(key, { ...item, chapterId: ch, difficulty: diff });
    const hash = generateQuestionHash(item.question);
    this.knownHashes.add(hash);
    this.inMemoryHashes.set(hash, item.id);
    const listKey = `list:${ch}:${diff}`;
    const existingList = this.inMemoryLists.get(listKey) || [];
    if (!existingList.includes(item.id)) {
      existingList.push(item.id);
      this.inMemoryLists.set(listKey, existingList);
      const isBaseQuestion = (SAMPLE_QUIZZES[ch] || []).some((bq) => bq.id === item.id);
      if (!alreadyStored && !isBaseQuestion) {
        this.inMemoryCounters.set("stats:total", (this.inMemoryCounters.get("stats:total") || 0) + 1);
        this.inMemoryCounters.set(`stats:${ch}`, (this.inMemoryCounters.get(`stats:${ch}`) || 0) + 1);
        this.inMemoryCounters.set(`stats:${ch}:${diff}`, (this.inMemoryCounters.get(`stats:${ch}:${diff}`) || 0) + 1);
      }
    }
  }
  loadSeededPublicFile() {
    try {
      if (!import_fs.default.existsSync(SEEDED_PUBLIC_FILE)) return;
      const raw = import_fs.default.readFileSync(SEEDED_PUBLIC_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        Object.values(parsed).flat().forEach((q) => {
          if (q && q.id && q.question) {
            this.indexLocalQuestion({ ...q, status: q.status || "approved" });
          }
        });
      }
    } catch (err) {
    }
  }
  loadFromDiskDatabase() {
    try {
      if (!import_fs.default.existsSync(LOCAL_DB_FILE)) return;
      const raw = import_fs.default.readFileSync(LOCAL_DB_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.questions)) {
        for (const q of parsed.questions) {
          this.indexLocalQuestion(q);
        }
        console.info(`[QuestionBankService] Loaded ${parsed.questions.length} persistent questions from disk database.`);
      }
    } catch (err) {
      console.warn("[QuestionBankService] Could not load disk database:", err);
    }
  }
  schedulePersistToDisk() {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
    }
    this.persistTimer = setTimeout(() => {
      this.persistToDiskNow();
    }, 250);
  }
  persistToDiskNow() {
    try {
      if (!import_fs.default.existsSync(LOCAL_DB_DIR)) {
        import_fs.default.mkdirSync(LOCAL_DB_DIR, { recursive: true });
      }
      const allStored = Array.from(this.inMemoryQuestions.values());
      const payload = {
        version: 1,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
        questions: allStored
      };
      const tmpFile = `${LOCAL_DB_FILE}.tmp`;
      import_fs.default.writeFileSync(tmpFile, JSON.stringify(payload), "utf8");
      import_fs.default.renameSync(tmpFile, LOCAL_DB_FILE);
    } catch (err) {
    }
  }
  /**
   * بررسی ضدتکرار در حافظه و به صورت پایدار در Vercel KV
   */
  async isDuplicate(hash, kv) {
    if (this.knownHashes.has(hash)) return true;
    if (this.inMemoryHashes.has(hash)) return true;
    if (kv && typeof kv.get === "function") {
      try {
        const existingId = await kv.get(`hash:${hash}`);
        if (existingId) {
          this.knownHashes.add(hash);
          return true;
        }
      } catch (err) {
      }
    }
    return false;
  }
  /**
   * بازیابی ایمن و مهاجرت خودکار داده‌های قدیمی در صورت وجود
   */
  async getQuestionIdsWithMigration(chapterId, difficulty, kv) {
    const listKey = `list:${chapterId}:${difficulty}`;
    if (kv && typeof kv.get === "function") {
      try {
        const ids = await kv.get(listKey);
        if (Array.isArray(ids) && ids.length > 0) {
          return ids;
        }
        const legacyKey = `questions:${chapterId}:${difficulty}`;
        const legacyQuestions = await kv.get(legacyKey);
        if (Array.isArray(legacyQuestions) && legacyQuestions.length > 0) {
          const migratedIds = [];
          for (const item of legacyQuestions) {
            if (!item || !item.id) continue;
            migratedIds.push(item.id);
            await kv.set(`q:${item.id}`, item);
            const hash = generateQuestionHash(item.question);
            await kv.set(`hash:${hash}`, item.id);
            this.knownHashes.add(hash);
          }
          await kv.set(listKey, migratedIds);
          if (typeof kv.incrby === "function") {
            await kv.incrby("stats:total", migratedIds.length);
            await kv.incrby(`stats:${chapterId}`, migratedIds.length);
            await kv.incrby(`stats:${chapterId}:${difficulty}`, migratedIds.length);
          }
          try {
            if (typeof kv.del === "function") {
              await kv.del(legacyKey);
            }
          } catch (delErr) {
            console.warn(`[KV] Could not delete legacy key ${legacyKey}:`, delErr);
          }
          return migratedIds;
        }
      } catch (err) {
        console.warn(`[KV] Error in getQuestionIdsWithMigration for ${listKey}:`, err);
      }
    }
    return this.inMemoryLists.get(listKey) || [];
  }
  async fetchKvQuestionsChunked(kv, ids) {
    if (!ids || ids.length === 0) return [];
    const results = [];
    const CHUNK_SIZE = 100;
    for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
      const slice = ids.slice(i, i + CHUNK_SIZE);
      const keys = slice.map((id) => `q:${id}`);
      if (typeof kv.mget === "function") {
        try {
          const chunkRes = await kv.mget(...keys);
          if (Array.isArray(chunkRes)) {
            results.push(...chunkRes.filter(Boolean));
          }
          continue;
        } catch (err) {
          console.warn("[KV] chunked mget failed, falling back to get:", err);
        }
      }
      const fallbackItems = await Promise.all(keys.map((k) => kv.get(k).catch(() => null)));
      results.push(...fallbackItems.filter(Boolean));
    }
    return results;
  }
  /**
   * دریافت مجموع سوالات یک فصل با سطح دشواری مشخص یا کل فصول
   */
  async getQuestions(chapterId, difficulty) {
    this.initStoreIfNeeded();
    const chapterList = SAMPLE_QUIZZES[chapterId] || [];
    const baseQuestionsRaw = chapterList.filter((q) => {
      return difficulty ? q.difficulty === difficulty : true;
    });
    const kv = await getSafeKvClient();
    const baseQuestions = [];
    for (const bq of baseQuestionsRaw) {
      let override = this.inMemoryQuestions.get(`q:${bq.id}`);
      if (!override && kv && typeof kv.get === "function") {
        try {
          const remote = await kv.get(`q:${bq.id}`);
          if (remote) override = remote;
        } catch {
        }
      }
      baseQuestions.push(override || bq);
    }
    const targetDifficulties = difficulty ? [difficulty] : ALL_DIFFICULTIES;
    const allFetchedIds = [];
    for (const diff of targetDifficulties) {
      const ids = await this.getQuestionIdsWithMigration(chapterId, diff, kv);
      allFetchedIds.push(...ids);
    }
    let storedQuestions = [];
    if (allFetchedIds.length > 0) {
      if (kv) {
        storedQuestions = await this.fetchKvQuestionsChunked(kv, allFetchedIds);
      } else {
        storedQuestions = allFetchedIds.map((id) => this.inMemoryQuestions.get(`q:${id}`)).filter(Boolean);
      }
    }
    const all = [...baseQuestions, ...storedQuestions];
    const uniqueMap = /* @__PURE__ */ new Map();
    all.forEach((q) => {
      if (!q || !q.question) return;
      const hash = generateQuestionHash(q.question);
      if (!uniqueMap.has(hash)) {
        uniqueMap.set(hash, q);
      }
    });
    return Array.from(uniqueMap.values()).filter(
      (q) => q.status !== "flagged" && q.status !== "rejected"
    );
  }
  /**
   * دریافت کل بانک سوالات برای همگام‌سازی آفلاین دستگاه (تا ۵۰۰۰ سوال)
   */
  async getAllExportQuestions() {
    this.initStoreIfNeeded();
    const perChapter = await Promise.all(ALL_CHAPTERS.map((ch) => this.getQuestions(ch)));
    const flat = perChapter.flat();
    const dedup = /* @__PURE__ */ new Map();
    for (const q of flat) {
      if (!q || !q.id) continue;
      if (!dedup.has(q.id)) {
        dedup.set(q.id, q);
      }
    }
    return Array.from(dedup.values()).slice(0, MAX_BANK_QUESTIONS);
  }
  /**
   * انتخاب هوشمند فصل و سطح دشواری با کمترین سوال جهت رشد متوازن تا ۵۰۰۰ سوال
   */
  async pickNextGrowthTarget() {
    const stats = await this.getStats();
    let bestChapter = "patterns";
    let bestDifficulty = "medium";
    let minCount = Number.MAX_SAFE_INTEGER;
    for (const ch of ALL_CHAPTERS) {
      for (const diff of ALL_DIFFICULTIES) {
        const list = await this.getQuestions(ch, diff);
        if (list.length < minCount) {
          minCount = list.length;
          bestChapter = ch;
          bestDifficulty = diff;
        }
      }
    }
    return { chapterId: bestChapter, difficulty: bestDifficulty, stats };
  }
  /**
   * ذخیره سوال جدید با رعایت سقف ۵۰۰۰ سوال، اعتبارسنجی ساختار و ذخیره‌سازی پایدار روی دیسک + KV
   */
  async saveNewQuestions(chapterId, difficulty, incoming) {
    this.initStoreIfNeeded();
    if (!Array.isArray(incoming) || incoming.length === 0) {
      return [];
    }
    const currentStats = await this.getStats();
    if (currentStats.remainingCapacity <= 0) {
      return [];
    }
    const kv = await getSafeKvClient();
    const validFreshQuestions = [];
    const newIds = [];
    let allowedLeft = currentStats.remainingCapacity;
    for (const q of incoming) {
      if (allowedLeft <= 0) break;
      if (!isValidQuizQuestion(q)) continue;
      const hash = generateQuestionHash(q.question);
      if (await this.isDuplicate(hash, kv)) {
        continue;
      }
      this.knownHashes.add(hash);
      const questionId = q.id || `gen_${chapterId}_${difficulty}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const enrichedQuestion = {
        ...q,
        id: questionId,
        chapterId,
        difficulty,
        status: q.status || "approved",
        createdAt: q.createdAt || (/* @__PURE__ */ new Date()).toISOString(),
        timesShown: q.timesShown ?? 0,
        timesCorrect: q.timesCorrect ?? 0
      };
      validFreshQuestions.push(enrichedQuestion);
      newIds.push(questionId);
      allowedLeft--;
      this.inMemoryQuestions.set(`q:${questionId}`, enrichedQuestion);
      this.inMemoryHashes.set(hash, questionId);
      if (kv && typeof kv.set === "function") {
        try {
          await kv.set(`q:${questionId}`, enrichedQuestion);
          await kv.set(`hash:${hash}`, questionId);
        } catch (err) {
          console.warn(`[KV] Error saving question item q:${questionId}:`, err);
        }
      }
    }
    if (validFreshQuestions.length === 0) {
      return [];
    }
    const listKey = `list:${chapterId}:${difficulty}`;
    const existingLocalList = this.inMemoryLists.get(listKey) || [];
    this.inMemoryLists.set(listKey, Array.from(/* @__PURE__ */ new Set([...existingLocalList, ...newIds])));
    this.inMemoryCounters.set("stats:total", (this.inMemoryCounters.get("stats:total") || 0) + validFreshQuestions.length);
    this.inMemoryCounters.set(`stats:${chapterId}`, (this.inMemoryCounters.get(`stats:${chapterId}`) || 0) + validFreshQuestions.length);
    this.inMemoryCounters.set(`stats:${chapterId}:${difficulty}`, (this.inMemoryCounters.get(`stats:${chapterId}:${difficulty}`) || 0) + validFreshQuestions.length);
    if (kv && typeof kv.get === "function" && typeof kv.set === "function") {
      try {
        const existingIds = await kv.get(listKey) || [];
        const mergedIds = Array.from(/* @__PURE__ */ new Set([...existingIds, ...newIds]));
        await kv.set(listKey, mergedIds);
        if (typeof kv.incrby === "function") {
          await kv.incrby("stats:total", validFreshQuestions.length);
          await kv.incrby(`stats:${chapterId}`, validFreshQuestions.length);
          await kv.incrby(`stats:${chapterId}:${difficulty}`, validFreshQuestions.length);
        }
      } catch (err) {
        console.warn(`[KV] Error updating ID list for ${listKey}:`, err);
      }
    }
    this.persistToDiskNow();
    return validFreshQuestions;
  }
  /**
   * متد هوشمند دریافت سوالات تصادفی با اولویت سوالات کمتر دیده شده (Weighted Random Selection)
   */
  async getRandomQuestions(chapterId, difficulty, count = 5) {
    const all = await this.getQuestions(chapterId, difficulty);
    if (all.length === 0) return [];
    const scored = all.map((q) => ({
      question: q,
      score: (q.timesShown || 0) + Math.random() * 2.5
    }));
    scored.sort((a, b) => a.score - b.score);
    const selected = scored.slice(0, count).map((item) => item.question);
    this.recordImpressions(selected.map((q) => q.id)).catch(() => {
    });
    return selected;
  }
  async recordImpressions(questionIds) {
    if (!questionIds || questionIds.length === 0) return;
    this.initStoreIfNeeded();
    const kv = await getSafeKvClient();
    let modifiedLocal = false;
    for (const id of questionIds) {
      const localItem = this.inMemoryQuestions.get(`q:${id}`);
      if (localItem) {
        localItem.timesShown = (localItem.timesShown || 0) + 1;
        modifiedLocal = true;
      }
      if (kv && typeof kv.get === "function" && typeof kv.set === "function") {
        try {
          const item = await kv.get(`q:${id}`);
          if (item) {
            item.timesShown = (item.timesShown || 0) + 1;
            await kv.set(`q:${id}`, item);
          }
        } catch {
        }
      }
    }
    if (modifiedLocal) {
      this.schedulePersistToDisk();
    }
  }
  async recordAnswer(questionId, isCorrect) {
    this.initStoreIfNeeded();
    const kv = await getSafeKvClient();
    const localItem = this.inMemoryQuestions.get(`q:${questionId}`);
    if (localItem && isCorrect) {
      localItem.timesCorrect = (localItem.timesCorrect || 0) + 1;
      this.schedulePersistToDisk();
    }
    if (kv && typeof kv.get === "function" && typeof kv.set === "function") {
      try {
        const item = await kv.get(`q:${questionId}`);
        if (item) {
          if (isCorrect) {
            item.timesCorrect = (item.timesCorrect || 0) + 1;
          }
          await kv.set(`q:${questionId}`, item);
        }
      } catch {
      }
    }
  }
  async flagQuestion(questionId, reason) {
    this.initStoreIfNeeded();
    const kv = await getSafeKvClient();
    const key = `q:${questionId}`;
    let item = this.inMemoryQuestions.get(key) || null;
    if (!item && kv && typeof kv.get === "function") {
      try {
        item = await kv.get(key);
      } catch (err) {
        console.warn("[KV] Error getting question for flag:", err);
      }
    }
    if (!item) {
      for (const ch of ALL_CHAPTERS) {
        const found = (SAMPLE_QUIZZES[ch] || []).find((q) => q.id === questionId);
        if (found) {
          item = { ...found };
          break;
        }
      }
    }
    if (!item) {
      console.warn(`[QuestionBankService:QualityGate] Question not found to flag: ${questionId}`);
      return null;
    }
    item.status = "flagged";
    item.flaggedReason = reason || "\u06AF\u0632\u0627\u0631\u0634 \u0627\u0634\u06A9\u0627\u0644 \u062A\u0648\u0633\u0637 \u06A9\u0627\u0631\u0628\u0631";
    item.flaggedAt = (/* @__PURE__ */ new Date()).toISOString();
    if (kv && typeof kv.set === "function") {
      try {
        await kv.set(key, item);
      } catch (err) {
        console.warn("[KV] Error saving flagged question:", err);
      }
    }
    this.inMemoryQuestions.set(key, item);
    this.persistToDiskNow();
    console.info(`[QuestionBankService:QualityGate] \u0633\u0648\u0627\u0644 \u0628\u0627 \u0634\u0646\u0627\u0633\u0647 ${questionId} \u067E\u0631\u0686\u0645\u200C\u06AF\u0630\u0627\u0631\u06CC \u0648 \u0642\u0631\u0646\u0637\u06CC\u0646\u0647 \u0634\u062F:`, { reason });
    return item;
  }
  async approveQuestion(questionId) {
    this.initStoreIfNeeded();
    const kv = await getSafeKvClient();
    const key = `q:${questionId}`;
    let item = this.inMemoryQuestions.get(key) || null;
    if (!item && kv && typeof kv.get === "function") {
      try {
        item = await kv.get(key);
      } catch {
      }
    }
    if (!item) {
      for (const ch of ALL_CHAPTERS) {
        const found = (SAMPLE_QUIZZES[ch] || []).find((q) => q.id === questionId);
        if (found) {
          item = { ...found };
          break;
        }
      }
    }
    if (!item) return null;
    item.status = "approved";
    item.approvedAt = (/* @__PURE__ */ new Date()).toISOString();
    delete item.flaggedReason;
    if (kv && typeof kv.set === "function") {
      try {
        await kv.set(key, item);
      } catch {
      }
    }
    this.inMemoryQuestions.set(key, item);
    this.persistToDiskNow();
    return item;
  }
  async rejectQuestion(questionId, reason) {
    this.initStoreIfNeeded();
    const kv = await getSafeKvClient();
    const key = `q:${questionId}`;
    let item = this.inMemoryQuestions.get(key) || null;
    if (!item && kv && typeof kv.get === "function") {
      try {
        item = await kv.get(key);
      } catch {
      }
    }
    if (!item) return null;
    item.status = "rejected";
    item.flaggedReason = reason || "\u0631\u062F \u062A\u0648\u0633\u0637 \u06A9\u0627\u0631\u0634\u0646\u0627\u0633 \u0645\u062D\u062A\u0648\u0627";
    if (kv && typeof kv.set === "function") {
      try {
        await kv.set(key, item);
      } catch {
      }
    }
    this.inMemoryQuestions.set(key, item);
    this.persistToDiskNow();
    return item;
  }
  async getStats() {
    this.initStoreIfNeeded();
    const kv = await getSafeKvClient();
    let baseTotal = 0;
    const byChapter = {};
    const byDifficulty = { easy: 0, medium: 0, hard: 0 };
    for (const ch of ALL_CHAPTERS) {
      const list = SAMPLE_QUIZZES[ch] || [];
      byChapter[ch] = list.length;
      baseTotal += list.length;
      for (const diff of ALL_DIFFICULTIES) {
        const count = list.filter((q) => q.difficulty === diff).length;
        byDifficulty[diff] += count;
      }
    }
    if (kv && typeof kv.mget === "function") {
      try {
        const chapterKeys = ALL_CHAPTERS.map((ch) => `stats:${ch}`);
        const diffKeys = [];
        for (const ch of ALL_CHAPTERS) {
          for (const d of ALL_DIFFICULTIES) {
            diffKeys.push(`stats:${ch}:${d}`);
          }
        }
        const allKeys = ["stats:total", ...chapterKeys, ...diffKeys];
        const values = await kv.mget(...allKeys);
        const kvTotal = Number(values[0]) || 0;
        let index = 1;
        for (const ch of ALL_CHAPTERS) {
          const chVal = Number(values[index++]) || 0;
          byChapter[ch] += chVal;
        }
        for (const ch of ALL_CHAPTERS) {
          for (const d of ALL_DIFFICULTIES) {
            const diffVal = Number(values[index++]) || 0;
            byDifficulty[d] += diffVal;
          }
        }
        const totalQuestions2 = baseTotal + kvTotal;
        return {
          totalQuestions: totalQuestions2,
          maxQuestions: MAX_BANK_QUESTIONS,
          remainingCapacity: Math.max(0, MAX_BANK_QUESTIONS - totalQuestions2),
          byChapter,
          byDifficulty
        };
      } catch (err) {
        console.warn("[QuestionBankService] Failed to read atomic stats from KV:", err);
      }
    }
    const memTotal = this.inMemoryCounters.get("stats:total") || 0;
    for (const ch of ALL_CHAPTERS) {
      byChapter[ch] += this.inMemoryCounters.get(`stats:${ch}`) || 0;
      for (const d of ALL_DIFFICULTIES) {
        byDifficulty[d] += this.inMemoryCounters.get(`stats:${ch}:${d}`) || 0;
      }
    }
    const totalQuestions = baseTotal + memTotal;
    return {
      totalQuestions,
      maxQuestions: MAX_BANK_QUESTIONS,
      remainingCapacity: Math.max(0, MAX_BANK_QUESTIONS - totalQuestions),
      byChapter,
      byDifficulty
    };
  }
  buildPromptForBatch(chapterId, difficulty, recentTitles = [], count = 5) {
    const chapterMeta = CHAPTERS.find((c) => c.id === chapterId);
    const chapterName = chapterMeta ? chapterMeta.title : chapterId;
    const safeCount = Math.min(5, Math.max(3, count));
    const avoidanceText = recentTitles.length > 0 ? `
\u062A\u06A9\u0631\u0627\u0631\u06CC \u0646\u0628\u0627\u0634\u062F \u0628\u0627:
${recentTitles.slice(-5).map((t) => `- ${t.slice(0, 75)}`).join("\n")}` : "";
    return `${safeCount} \u0633\u0648\u0627\u0644 \u0686\u0647\u0627\u0631\u06AF\u0632\u06CC\u0646\u0647\u200C\u0627\u06CC \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u0641\u0635\u0644 \xAB${chapterName}\xBB \u0633\u0637\u062D \xAB${difficulty}\xBB \u0628\u0633\u0627\u0632.${avoidanceText}
\u0641\u0631\u0645\u062A \u0622\u0631\u0627\u06CC\u0647 JSON: [{"question":"","options":["","","",""],"correctAnswerIndex":0,"hint":"","explanation":""}]`;
  }
  /**
   * مولد الگوریتمی سوالات استاندارد ریاضی سوم دبستان (تضمین ۱۰۰٪ صحت ریاضی در زمان آفلاین یا خطای مدل‌های هوش مصنوعی)
   */
  generateDeterministicBatch(chapterId, difficulty = "medium", count = 5) {
    this.initStoreIfNeeded();
    const fa = (n) => String(n).replace(/[0-9]/g, (d) => "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9"[Number(d)]);
    const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const buildUniqueOptions = (correctText, candidates) => {
      const set = /* @__PURE__ */ new Set([correctText]);
      for (const c of candidates) {
        if (set.size >= 4) break;
        if (c && c !== correctText) set.add(c);
      }
      let pad = 1;
      while (set.size < 4) {
        set.add(`${correctText} (${fa(pad++)})`);
      }
      const list = Array.from(set).slice(0, 4).sort(() => Math.random() - 0.5);
      return { options: list, correctAnswerIndex: list.indexOf(correctText) };
    };
    const items = ["\u0645\u062F\u0627\u062F", "\u0634\u06A9\u0644\u0627\u062A", "\u0633\u06CC\u0628", "\u062F\u0641\u062A\u0631", "\u0628\u0627\u062F\u06A9\u0646\u06A9", "\u06AF\u0644\u0648\u0644\u0647 \u062A\u06CC\u0644\u0647", "\u0628\u0633\u062A\u0646\u06CC", "\u0646\u0627\u0646 \u0628\u0631\u0628\u0631\u06CC", "\u06AF\u0644", "\u06A9\u0627\u0631\u062A \u0627\u0645\u062A\u06CC\u0627\u0632"];
    const names = ["\u0639\u0644\u06CC", "\u0633\u0627\u0631\u0627", "\u06A9\u06CC\u0627\u0646", "\u0622\u0648\u0627", "\u0627\u0645\u06CC\u0631\u0631\u0636\u0627", "\u0631\u0647\u0627", "\u0645\u062D\u0645\u062F\u0627\u0645\u06CC\u0646", "\u0641\u0627\u0637\u0645\u0647"];
    const results = [];
    const safeCount = Math.min(8, Math.max(1, count));
    let attempts = 0;
    while (results.length < safeCount && attempts < safeCount * 8) {
      attempts++;
      let question = "";
      let correctText = "";
      let distractors = [];
      let hint = "";
      let explanation = "";
      if (chapterId === "patterns") {
        if (Math.random() < 0.65) {
          const start = difficulty === "easy" ? rand(2, 20) : rand(10, 120);
          const step = difficulty === "easy" ? pick([2, 3, 4, 5, 10]) : pick([6, 7, 8, 9, 12, 15, 25]);
          const seq = [start, start + step, start + step * 2, start + step * 3];
          const ans = start + step * 4;
          question = `\u062F\u0631 \u0627\u0644\u06AF\u0648\u06CC \u0639\u062F\u062F\u06CC \u0631\u0648\u0628\u0647\u200C\u0631\u0648\u060C \u0639\u062F\u062F \u0628\u0639\u062F\u06CC \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F ${seq.map(fa).join(" \u060C ")} \u060C ___`;
          correctText = fa(ans);
          distractors = [fa(ans + 1), fa(ans - step), fa(ans + step), fa(ans - 2), fa(ans + 2)];
          hint = `\u0628\u0628\u06CC\u0646 \u0628\u06CC\u0646 \u0647\u0631 \u062F\u0648 \u0639\u062F\u062F \u0645\u062A\u0648\u0627\u0644\u06CC \u0686\u0646\u062F \u0648\u0627\u062D\u062F \u0627\u0636\u0627\u0641\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A.`;
          explanation = `\u062F\u0631 \u0627\u06CC\u0646 \u0627\u0644\u06AF\u0648 \u0647\u0631 \u0645\u0631\u062D\u0644\u0647 ${fa(step)} \u0648\u0627\u062D\u062F \u0628\u0647 \u0639\u062F\u062F \u0642\u0628\u0644\u06CC \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u0634\u0648\u062F. \u067E\u0633 ${fa(seq[3])} + ${fa(step)} = ${fa(ans)} \u0645\u06CC\u200C\u0634\u0648\u062F.`;
        } else {
          const hour = rand(1, 11);
          const min = pick([15, 30, 45]);
          const nextHour = hour === 12 ? 1 : hour + 1;
          const label = min === 15 ? "\u06CC\u06A9 \u0631\u0628\u0639" : min === 30 ? "\u0646\u06CC\u0645 \u0633\u0627\u0639\u062A" : "\u0633\u0647 \u0631\u0628\u0639";
          question = `\u0627\u06AF\u0631 \u0633\u0627\u0639\u062A \u0627\u0644\u0627\u0646 ${fa(hour)} \u0628\u0627\u0634\u062F \u0648 ${label} \u0628\u06AF\u0630\u0631\u062F\u060C \u0633\u0627\u0639\u062A \u0686\u0646\u062F \u0645\u06CC\u200C\u0634\u0648\u062F\u061F`;
          correctText = `${fa(hour)}:${fa(min)}`;
          distractors = [`${fa(nextHour)}:${fa(min)}`, `${fa(hour)}:${fa(min === 15 ? 30 : 15)}`, `${fa(hour)}:\u06F0\u06F0`, `${fa(hour)}:${fa(min === 45 ? 30 : 45)}`];
          hint = `${label} \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 ${fa(min)} \u062F\u0642\u06CC\u0642\u0647 \u0627\u0633\u062A.`;
          explanation = `\u0628\u0627 \u06AF\u0630\u0634\u062A ${fa(min)} \u062F\u0642\u06CC\u0642\u0647 \u0627\u0632 \u0633\u0627\u0639\u062A ${fa(hour)}\u060C \u0639\u0642\u0631\u0628\u0647 \u0633\u0627\u0639\u062A \u062F\u0642\u06CC\u0642\u0627\u064B \u0633\u0627\u0639\u062A ${fa(hour)} \u0648 ${fa(min)} \u062F\u0642\u06CC\u0642\u0647 \u0631\u0627 \u0646\u0634\u0627\u0646 \u0645\u06CC\u200C\u062F\u0647\u062F.`;
        }
      } else if (chapterId === "place_value") {
        const mode = rand(1, 3);
        if (mode === 1) {
          const th = rand(1, 9);
          const hu = rand(0, 9);
          const te = rand(0, 9);
          const on = rand(1, 9);
          const num = th * 1e3 + hu * 100 + te * 10 + on;
          const place = pick([
            { name: "\u0647\u0632\u0627\u0631\u06AF\u0627\u0646", val: th * 1e3, d: [th, th * 100, th * 10] },
            { name: "\u0635\u062F\u06AF\u0627\u0646", val: hu * 100, d: [hu, hu * 10, hu * 1e3] },
            { name: "\u062F\u0647\u06AF\u0627\u0646", val: te * 10, d: [te, te * 100, te * 1e3] }
          ]);
          question = `\u062F\u0631 \u0639\u062F\u062F \u06F4 \u0631\u0642\u0645\u06CC ${fa(num)}\u060C \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC \u0631\u0642\u0645 \xAB${fa(place.name === "\u0647\u0632\u0627\u0631\u06AF\u0627\u0646" ? th : place.name === "\u0635\u062F\u06AF\u0627\u0646" ? hu : te)}\xBB \u062F\u0631 \u0645\u0631\u062A\u0628\u0647 ${place.name} \u0686\u0642\u062F\u0631 \u0627\u0633\u062A\u061F`;
          correctText = fa(place.val);
          distractors = [...place.d.map(fa), fa(place.val + 10), fa(place.val + 100)];
          hint = `\u062C\u0627\u06CC\u06AF\u0627\u0647 \u0631\u0642\u0645 \u0631\u0627 \u0627\u0632 \u0633\u0645\u062A \u0631\u0627\u0633\u062A (\u06CC\u06A9\u0627\u0646\u060C \u062F\u0647\u06AF\u0627\u0646\u060C \u0635\u062F\u06AF\u0627\u0646\u060C \u0647\u0632\u0627\u0631\u06AF\u0627\u0646) \u0628\u0634\u0645\u0627\u0631.`;
          explanation = `\u0686\u0648\u0646 \u0627\u06CC\u0646 \u0631\u0642\u0645 \u062F\u0631 \u062E\u0627\u0646\u0647 ${place.name} \u0642\u0631\u0627\u0631 \u062F\u0627\u0631\u062F\u060C \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC \u0622\u0646 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 ${fa(place.val)} \u0627\u0633\u062A.`;
        } else if (mode === 2) {
          const toman = rand(2, 95) * (difficulty === "easy" ? 10 : 100);
          const rial = toman * 10;
          question = `${pick(names)} \u06CC\u06A9 \u062F\u0641\u062A\u0631 \u0628\u0627 \u0642\u06CC\u0645\u062A ${fa(rial)} \u0631\u06CC\u0627\u0644 \u062E\u0631\u06CC\u062F. \u0642\u06CC\u0645\u062A \u0627\u06CC\u0646 \u062F\u0641\u062A\u0631 \u0686\u0646\u062F \u062A\u0648\u0645\u0627\u0646 \u0627\u0633\u062A\u061F`;
          correctText = `${fa(toman)} \u062A\u0648\u0645\u0627\u0646`;
          distractors = [`${fa(rial)} \u062A\u0648\u0645\u0627\u0646`, `${fa(Math.max(1, Math.floor(toman / 10)))} \u062A\u0648\u0645\u0627\u0646`, `${fa(toman * 100)} \u062A\u0648\u0645\u0627\u0646`, `${fa(toman + 10)} \u062A\u0648\u0645\u0627\u0646`];
          hint = `\u0628\u0631\u0627\u06CC \u062A\u0628\u062F\u06CC\u0644 \u0631\u06CC\u0627\u0644 \u0628\u0647 \u062A\u0648\u0645\u0627\u0646 \u06CC\u06A9 \u0635\u0641\u0631 \u0627\u0632 \u0622\u062E\u0631 \u0639\u062F\u062F \u0628\u0631\u062F\u0627\u0631 (\u062A\u0642\u0633\u06CC\u0645 \u0628\u0631 \u06F1\u06F0).`;
          explanation = `\u0647\u0631 \u06F1 \u062A\u0648\u0645\u0627\u0646 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u06F1\u06F0 \u0631\u06CC\u0627\u0644 \u0627\u0633\u062A\u061B \u0628\u0627 \u0628\u0631\u062F\u0627\u0634\u062A\u0646 \u06CC\u06A9 \u0635\u0641\u0631 \u0627\u0632 ${fa(rial)} \u0631\u06CC\u0627\u0644\u060C \u0642\u06CC\u0645\u062A \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 ${fa(toman)} \u062A\u0648\u0645\u0627\u0646 \u0645\u06CC\u200C\u0634\u0648\u062F.`;
        } else {
          const base = rand(12, 88) * 10;
          const offset = pick([-4, -3, -2, -1, 1, 2, 3, 4]);
          const n = base + offset;
          const ans = base;
          question = `\u062A\u0642\u0631\u06CC\u0628 \u0639\u062F\u062F ${fa(n)} \u0628\u0647 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631\u06CC\u0646 \u062F\u0647\u06AF\u0627\u0646 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F`;
          correctText = fa(ans);
          distractors = [fa(ans + 10), fa(ans - 10), fa(ans + 20), fa(n)];
          hint = `\u0628\u0647 \u0631\u0642\u0645 \u06CC\u06A9\u0627\u0646 \u0639\u062F\u062F ${fa(n)} \u062F\u0642\u062A \u06A9\u0646\u061B \u0627\u06AF\u0631 \u06A9\u0645\u062A\u0631 \u0627\u0632 \u06F5 \u0628\u0648\u062F \u0628\u0647 \u0639\u0642\u0628 \u0648 \u0627\u06AF\u0631 \u06F5 \u06CC\u0627 \u0628\u06CC\u0634\u062A\u0631 \u0628\u0648\u062F \u0628\u0647 \u062C\u0644\u0648 \u06AF\u0631\u062F \u0645\u06CC\u200C\u0634\u0648\u062F.`;
          explanation = `\u0639\u062F\u062F ${fa(n)} \u0628\u0647 \u062F\u0647\u06AF\u0627\u0646 ${fa(ans)} \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631 \u0627\u0633\u062A.`;
        }
      } else if (chapterId === "fractions") {
        const denom = pick([3, 4, 5, 6, 8, 10]);
        if (Math.random() < 0.6) {
          const num = rand(1, denom - 1);
          const actor = pick(names);
          question = `${actor} \u06CC\u06A9 \u067E\u06CC\u062A\u0632\u0627 \u0631\u0627 \u0628\u0647 ${fa(denom)} \u062A\u06A9\u0647 \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0631\u062F \u0648 ${fa(num)} \u062A\u06A9\u0647 \u0627\u0632 \u0622\u0646 \u0631\u0627 \u062E\u0648\u0631\u062F. \u0686\u0647 \u06A9\u0633\u0631\u06CC \u0627\u0632 \u067E\u06CC\u062A\u0632\u0627 \u062E\u0648\u0631\u062F\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A\u061F`;
          correctText = `${fa(num)}/${fa(denom)}`;
          distractors = [`${fa(denom)}/${fa(num)}`, `${fa(denom - num)}/${fa(denom)}`, `${fa(num)}/${fa(denom + 1)}`, `${fa(num + 1)}/${fa(denom)}`];
          hint = `\u062A\u0639\u062F\u0627\u062F \u062A\u06A9\u0647\u200C\u0647\u0627\u06CC \u062E\u0648\u0631\u062F\u0647\u200C\u0634\u062F\u0647 \u062F\u0631 \u0635\u0648\u0631\u062A (\u0628\u0627\u0644\u0627) \u0648 \u06A9\u0644 \u062A\u06A9\u0647\u200C\u0647\u0627\u06CC \u0645\u0633\u0627\u0648\u06CC \u062F\u0631 \u0645\u062E\u0631\u062C (\u067E\u0627\u06CC\u06CC\u0646) \u0642\u0631\u0627\u0631 \u0645\u06CC\u200C\u06AF\u06CC\u0631\u062F.`;
          explanation = `\u06A9\u0644 \u062A\u06A9\u0647\u200C\u0647\u0627 ${fa(denom)} (\u0645\u062E\u0631\u062C) \u0648 \u062A\u06A9\u0647\u200C\u0647\u0627\u06CC \u062E\u0648\u0631\u062F\u0647\u200C\u0634\u062F\u0647 ${fa(num)} (\u0635\u0648\u0631\u062A) \u0627\u0633\u062A\u061B \u067E\u0633 \u06A9\u0633\u0631 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 ${fa(num)}/${fa(denom)} \u0645\u06CC\u200C\u0634\u0648\u062F.`;
        } else {
          const a = rand(1, denom - 2);
          const b = rand(a + 1, denom - 1);
          question = `\u06A9\u062F\u0627\u0645 \u06A9\u0633\u0631 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A\u061F ${fa(a)}/${fa(denom)} \u06CC\u0627 ${fa(b)}/${fa(denom)}\u061F`;
          correctText = `${fa(b)}/${fa(denom)}`;
          distractors = [`${fa(a)}/${fa(denom)}`, "\u0647\u0631 \u062F\u0648 \u0628\u0631\u0627\u0628\u0631\u0646\u062F", `${fa(b)}/${fa(denom + 2)}`, `${fa(1)}/${fa(denom)}`];
          hint = `\u0648\u0642\u062A\u06CC \u0645\u062E\u0631\u062C\u200C\u0647\u0627 \u0645\u0633\u0627\u0648\u06CC \u0647\u0633\u062A\u0646\u062F\u060C \u06A9\u0633\u0631\u06CC \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A \u06A9\u0647 \u0635\u0648\u0631\u062A \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC \u062F\u0627\u0631\u062F.`;
          explanation = `\u0686\u0648\u0646 \u0645\u062E\u0631\u062C \u0647\u0631 \u062F\u0648 \u06A9\u0633\u0631 ${fa(denom)} \u0627\u0633\u062A \u0648 ${fa(b)} \u0627\u0632 ${fa(a)} \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A\u060C \u06A9\u0633\u0631 ${fa(b)}/${fa(denom)} \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0633\u062A.`;
        }
      } else if (chapterId === "multiplication_division") {
        const a = difficulty === "easy" ? rand(2, 5) : rand(4, 9);
        const b = difficulty === "easy" ? rand(2, 6) : rand(3, 9);
        const prod = a * b;
        const item = pick(items);
        if (Math.random() < 0.65) {
          question = `${pick(names)} ${fa(a)} \u0628\u0633\u062A\u0647 ${item} \u062F\u0627\u0631\u062F \u0648 \u062F\u0631 \u0647\u0631 \u0628\u0633\u062A\u0647 ${fa(b)} \u0639\u062F\u062F ${item} \u0647\u0633\u062A. \u0631\u0648\u06CC \u0647\u0645 \u0631\u0641\u062A\u0647 \u0686\u0646\u062F ${item} \u062F\u0627\u0631\u062F\u061F`;
          correctText = fa(prod);
          distractors = [fa(prod + a), fa(Math.max(1, prod - b)), fa(a + b), fa(prod + 2)];
          hint = `\u0627\u06CC\u0646 \u0645\u0633\u0626\u0644\u0647 \u0631\u0627 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC \u0628\u0627 \u0636\u0631\u0628 ${fa(a)} \xD7 ${fa(b)} \u062D\u0644 \u06A9\u0646\u06CC.`;
          explanation = `${fa(a)} \u0628\u0633\u062A\u0647 ${fa(b)} \u062A\u0627\u06CC\u06CC \u06CC\u0639\u0646\u06CC ${fa(a)} \xD7 ${fa(b)} = ${fa(prod)} \u0639\u062F\u062F ${item}.`;
        } else {
          question = `\u0627\u06AF\u0631 ${fa(prod)} \u0639\u062F\u062F ${item} \u0631\u0627 \u0628\u0647 \u0637\u0648\u0631 \u0645\u0633\u0627\u0648\u06CC \u0628\u06CC\u0646 ${fa(a)} \u062F\u0648\u0633\u062A \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646\u06CC\u0645\u060C \u0628\u0647 \u0647\u0631 \u0646\u0641\u0631 \u0686\u0646\u062F ${item} \u0645\u06CC\u200C\u0631\u0633\u062F\u061F`;
          correctText = fa(b);
          distractors = [fa(b + 1), fa(Math.max(1, b - 1)), fa(a), fa(prod - a)];
          hint = `\u0641\u06A9\u0631 \u06A9\u0646 \u0686\u0647 \u0639\u062F\u062F\u06CC \u062F\u0631 ${fa(a)} \u0636\u0631\u0628 \u0634\u0648\u062F \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 ${fa(prod)} \u0645\u06CC\u200C\u0634\u0648\u062F.`;
          explanation = `\u0628\u0627 \u062A\u0642\u0633\u06CC\u0645 \u0639\u0627\u062F\u0644\u0627\u0646\u0647: ${fa(prod)} \xF7 ${fa(a)} = ${fa(b)} \u0639\u062F\u062F \u0628\u0647 \u0647\u0631 \u0646\u0641\u0631 \u0645\u06CC\u200C\u0631\u0633\u062F.`;
        }
      } else if (chapterId === "perimeter_area") {
        const isSquare = Math.random() < 0.45;
        if (isSquare) {
          const side = difficulty === "easy" ? rand(2, 8) : rand(4, 15);
          const askPerimeter = Math.random() < 0.55;
          const ans = askPerimeter ? side * 4 : side * side;
          question = `\u06CC\u06A9 \u0628\u0627\u063A\u0686\u0647 \u0645\u0631\u0628\u0639\u200C\u0634\u06A9\u0644 \u0628\u0627 \u0636\u0644\u0639 ${fa(side)} \u0645\u062A\u0631 \u062F\u0627\u0631\u06CC\u0645. ${askPerimeter ? "\u0645\u062D\u06CC\u0637" : "\u0645\u0633\u0627\u062D\u062A"} \u0627\u06CC\u0646 \u0628\u0627\u063A\u0686\u0647 \u0686\u0642\u062F\u0631 \u0627\u0633\u062A\u061F`;
          correctText = `${fa(ans)} ${askPerimeter ? "\u0645\u062A\u0631" : "\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"}`;
          distractors = [
            `${fa(askPerimeter ? side * side : side * 4)} ${askPerimeter ? "\u0645\u062A\u0631" : "\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"}`,
            `${fa(side * 2)} ${askPerimeter ? "\u0645\u062A\u0631" : "\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"}`,
            `${fa(ans + side)} ${askPerimeter ? "\u0645\u062A\u0631" : "\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"}`,
            `${fa(Math.max(1, ans - 2))} ${askPerimeter ? "\u0645\u062A\u0631" : "\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"}`
          ];
          hint = askPerimeter ? "\u0645\u062D\u06CC\u0637 \u0645\u0631\u0628\u0639 \u06CC\u0639\u0646\u06CC \u0645\u062C\u0645\u0648\u0639 \u0647\u0631 \u06F4 \u0636\u0644\u0639 \u0645\u0633\u0627\u0648\u06CC." : "\u0645\u0633\u0627\u062D\u062A \u0645\u0631\u0628\u0639 \u06CC\u0639\u0646\u06CC \u0636\u0644\u0639 \xD7 \u0636\u0644\u0639.";
          explanation = askPerimeter ? `\u0645\u062D\u06CC\u0637 \u0645\u0631\u0628\u0639 = ${fa(side)} \xD7 \u06F4 = ${fa(ans)} \u0645\u062A\u0631.` : `\u0645\u0633\u0627\u062D\u062A \u0645\u0631\u0628\u0639 = ${fa(side)} \xD7 ${fa(side)} = ${fa(ans)} \u0645\u062A\u0631 \u0645\u0631\u0628\u0639.`;
        } else {
          const len = rand(5, 12);
          const wid = rand(2, len - 1);
          const askPerimeter = Math.random() < 0.5;
          const ans = askPerimeter ? (len + wid) * 2 : len * wid;
          question = `\u06CC\u06A9 \u0645\u0633\u062A\u0637\u06CC\u0644 \u0628\u0647 \u0637\u0648\u0644 ${fa(len)} \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0648 \u0639\u0631\u0636 ${fa(wid)} \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0627\u0633\u062A. ${askPerimeter ? "\u0645\u062D\u06CC\u0637" : "\u0645\u0633\u0627\u062D\u062A"} \u0622\u0646 \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F`;
          correctText = `${fa(ans)} ${askPerimeter ? "\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631" : "\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"}`;
          distractors = [
            `${fa(len + wid)} ${askPerimeter ? "\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631" : "\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"}`,
            `${fa(askPerimeter ? len * wid : (len + wid) * 2)} ${askPerimeter ? "\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631" : "\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"}`,
            `${fa(ans + 4)} ${askPerimeter ? "\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631" : "\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"}`,
            `${fa(Math.max(1, ans - 3))} ${askPerimeter ? "\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631" : "\u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639"}`
          ];
          hint = askPerimeter ? "\u0641\u0631\u0645\u0648\u0644 \u0645\u062D\u06CC\u0637 \u0645\u0633\u062A\u0637\u06CC\u0644: (\u0637\u0648\u0644 + \u0639\u0631\u0636) \xD7 \u06F2" : "\u0641\u0631\u0645\u0648\u0644 \u0645\u0633\u0627\u062D\u062A \u0645\u0633\u062A\u0637\u06CC\u0644: \u0637\u0648\u0644 \xD7 \u0639\u0631\u0636";
          explanation = askPerimeter ? `\u0645\u062D\u06CC\u0637 = (${fa(len)} + ${fa(wid)}) \xD7 \u06F2 = ${fa(ans)} \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631.` : `\u0645\u0633\u0627\u062D\u062A = ${fa(len)} \xD7 ${fa(wid)} = ${fa(ans)} \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639.`;
        }
      } else if (chapterId === "regrouping") {
        const isAdd = Math.random() < 0.55;
        if (isAdd) {
          const a = difficulty === "easy" ? rand(125, 489) : rand(1235, 4890);
          const b = difficulty === "easy" ? rand(118, 495) : rand(1145, 4675);
          const ans = a + b;
          question = `\u062D\u0627\u0635\u0644 \u062C\u0645\u0639 \u062A\u06A9\u0646\u06CC\u06A9\u06CC ${fa(a)} + ${fa(b)} \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F`;
          correctText = fa(ans);
          distractors = [fa(ans - 10), fa(ans + 10), fa(ans - 100), fa(ans + 100)];
          hint = `\u062C\u0645\u0639 \u0631\u0627 \u0627\u0632 \u0633\u062A\u0648\u0646 \u06CC\u06A9\u06CC\u200C\u0647\u0627 (\u0633\u0645\u062A \u0631\u0627\u0633\u062A) \u0634\u0631\u0648\u0639 \u06A9\u0646 \u0648 \u062F\u0647\u200C\u0628\u0631\u06CC\u06A9\u200C\u0647\u0627 \u0631\u0627 \u0641\u0631\u0627\u0645\u0648\u0634 \u0646\u06A9\u0646.`;
          explanation = `\u0628\u0627 \u062C\u0645\u0639 \u06A9\u0631\u062F\u0646 \u06CC\u06A9\u0627\u0646\u060C \u062F\u0647\u06AF\u0627\u0646\u060C \u0635\u062F\u06AF\u0627\u0646 \u0648 \u0647\u0632\u0627\u0631\u06AF\u0627\u0646: ${fa(a)} + ${fa(b)} = ${fa(ans)}.`;
        } else {
          const b = difficulty === "easy" ? rand(125, 390) : rand(1120, 3450);
          const diff = difficulty === "easy" ? rand(115, 450) : rand(1250, 4200);
          const a = b + diff;
          question = `\u062F\u0631 \u06CC\u06A9 \u0641\u0631\u0648\u0634\u06AF\u0627\u0647 ${fa(a)} \u062A\u0648\u0645\u0627\u0646 \u067E\u0648\u0644 \u062F\u0627\u0634\u062A\u06CC\u0645 \u0648 ${fa(b)} \u062A\u0648\u0645\u0627\u0646 \u062E\u0631\u06CC\u062F \u06A9\u0631\u062F\u06CC\u0645. \u0686\u0642\u062F\u0631 \u0628\u0627\u0642\u06CC \u0645\u0627\u0646\u062F\u0647 \u0627\u0633\u062A\u061F`;
          correctText = `${fa(diff)} \u062A\u0648\u0645\u0627\u0646`;
          distractors = [`${fa(diff + 10)} \u062A\u0648\u0645\u0627\u0646`, `${fa(Math.max(10, diff - 10))} \u062A\u0648\u0645\u0627\u0646`, `${fa(diff + 100)} \u062A\u0648\u0645\u0627\u0646`, `${fa(a + b)} \u062A\u0648\u0645\u0627\u0646`];
          hint = `\u0628\u0631\u0627\u06CC \u067E\u06CC\u062F\u0627 \u06A9\u0631\u062F\u0646 \u0628\u0627\u0642\u06CC\u0645\u0627\u0646\u062F\u0647\u060C \u0628\u0627\u06CC\u062F ${fa(b)} \u0631\u0627 \u0627\u0632 ${fa(a)} \u06A9\u0645 \u06A9\u0646\u06CC.`;
          explanation = `\u0628\u0627 \u062A\u0641\u0631\u06CC\u0642 \u062A\u06A9\u0646\u06CC\u06A9\u06CC \u0627\u0632 \u0633\u0645\u062A \u0631\u0627\u0633\u062A: ${fa(a)} \u2212 ${fa(b)} = ${fa(diff)} \u062A\u0648\u0645\u0627\u0646.`;
        }
      } else if (chapterId === "statistics") {
        if (Math.random() < 0.7) {
          const bundles = rand(2, 8);
          const singles = rand(1, 4);
          const ans = bundles * 5 + singles;
          question = `\u062F\u0631 \u062C\u062F\u0648\u0644 \u0622\u0645\u0627\u0631 \u06A9\u0644\u0627\u0633\u060C ${fa(bundles)} \u062F\u0633\u062A\u0647 \u0686\u0648\u0628\u200C\u062E\u0637 \u06A9\u0627\u0645\u0644 (\u06F5 \u062A\u0627\u06CC\u06CC) \u0648 ${fa(singles)} \u0686\u0648\u0628\u200C\u062E\u0637 \u062A\u06A9\u06CC \u06A9\u0634\u06CC\u062F\u0647 \u0634\u062F\u0647 \u0627\u0633\u062A. \u0645\u062C\u0645\u0648\u0639 \u0622\u0646\u200C\u0647\u0627 \u0686\u0646\u062F \u062A\u0627\u0633\u062A\u061F`;
          correctText = fa(ans);
          distractors = [fa(bundles + singles), fa(ans + 5), fa(Math.max(1, ans - 5)), fa(bundles * 4 + singles)];
          hint = `\u0647\u0631 \u0628\u0633\u062A\u0647 \u06A9\u0627\u0645\u0644 \u0686\u0648\u0628\u200C\u062E\u0637 \u06F5 \u062A\u0627 \u0627\u0633\u062A\u061B \u067E\u0633 \u062A\u0639\u062F\u0627\u062F \u0628\u0633\u062A\u0647\u200C\u0647\u0627 \u0631\u0627 \u062F\u0631 \u06F5 \u0636\u0631\u0628 \u06A9\u0646 \u0648 \u062A\u06A9\u06CC\u200C\u0647\u0627 \u0631\u0627 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646.`;
          explanation = `${fa(bundles)} \xD7 \u06F5 = ${fa(bundles * 5)} \u0648 \u0628\u0627 ${fa(singles)} \u0686\u0648\u0628\u200C\u062E\u0637 \u062A\u06A9\u06CC \u0645\u06CC\u200C\u0634\u0648\u062F ${fa(ans)}.`;
        } else {
          const red = rand(3, 8);
          const blue = rand(2, 6);
          question = `\u062F\u0631 \u06CC\u06A9 \u06A9\u06CC\u0633\u0647 ${fa(red)} \u062A\u06CC\u0644\u0647 \u0642\u0631\u0645\u0632 \u0648 ${fa(blue)} \u062A\u06CC\u0644\u0647 \u0622\u0628\u06CC \u062F\u0627\u0631\u06CC\u0645. \u0627\u062D\u062A\u0645\u0627\u0644 \u0627\u06CC\u0646\u06A9\u0647 \u0628\u0627 \u0686\u0634\u0645 \u0628\u0633\u062A\u0647 \u06CC\u06A9 \u062A\u06CC\u0644\u0647 \u0633\u0628\u0632 \u0628\u0631\u062F\u0627\u0631\u06CC\u0645 \u0686\u06CC\u0633\u062A\u061F`;
          correctText = "\u063A\u06CC\u0631\u0645\u0645\u06A9\u0646 (\u0646\u0627\u0645\u0645\u06A9\u0646) \u0627\u0633\u062A";
          distractors = ["\u062D\u062A\u0645\u0627\u064B \u0627\u062A\u0641\u0627\u0642 \u0645\u06CC\u200C\u0627\u0641\u062A\u062F", "\u0627\u062D\u062A\u0645\u0627\u0644\u0634 \u062E\u06CC\u0644\u06CC \u0632\u06CC\u0627\u062F \u0627\u0633\u062A", "\u0628\u06CC\u0634\u062A\u0631 \u0627\u0632 \u062A\u06CC\u0644\u0647 \u0642\u0631\u0645\u0632 \u0627\u0633\u062A"];
          hint = `\u0622\u06CC\u0627 \u0627\u0635\u0644\u0627\u064B \u062A\u06CC\u0644\u0647 \u0633\u0628\u0632\u06CC \u062F\u0627\u062E\u0644 \u06A9\u06CC\u0633\u0647 \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F\u061F`;
          explanation = `\u0686\u0648\u0646 \u0647\u06CC\u0686 \u062A\u06CC\u0644\u0647 \u0633\u0628\u0632\u06CC \u062F\u0631 \u06A9\u06CC\u0633\u0647 \u0646\u06CC\u0633\u062A\u060C \u0628\u06CC\u0631\u0648\u0646 \u0622\u0648\u0631\u062F\u0646 \u0622\u0646 \u063A\u06CC\u0631\u0645\u0645\u06A9\u0646 \u0627\u0633\u062A.`;
        }
      } else {
        if (Math.random() < 0.55) {
          const a = rand(2, 9);
          const mult = pick([10, 20, 30, 40, 50, 100, 200, 300]);
          const ans = a * mult;
          question = `\u062D\u0627\u0635\u0644 \u0636\u0631\u0628 ${fa(a)} \xD7 ${fa(mult)} \u06A9\u062F\u0627\u0645 \u0627\u0633\u062A\u061F`;
          correctText = fa(ans);
          distractors = [fa(ans / 10), fa(ans * 10), fa(ans + a * 10), fa(a + mult)];
          hint = `\u0627\u0628\u062A\u062F\u0627 \u0631\u0642\u0645\u200C\u0647\u0627\u06CC \u063A\u06CC\u0631\u0635\u0641\u0631 \u0631\u0627 \u062F\u0631 \u0647\u0645 \u0636\u0631\u0628 \u06A9\u0646 \u0648 \u0633\u067E\u0633 \u0635\u0641\u0631\u0647\u0627 \u0631\u0627 \u062C\u0644\u0648\u06CC \u062C\u0648\u0627\u0628 \u0628\u06AF\u0630\u0627\u0631.`;
          explanation = `${fa(a)} \xD7 ${fa(mult)} \u0628\u0631\u0627\u0628\u0631 \u0627\u0633\u062A \u0628\u0627 ${fa(ans)}.`;
        } else {
          const twoDigit = rand(12, 29);
          const oneDigit = rand(2, 5);
          const ans = twoDigit * oneDigit;
          question = `\u0627\u06AF\u0631 \u062F\u0631 \u0647\u0631 \u062C\u0639\u0628\u0647 ${fa(twoDigit)} \u0645\u062F\u0627\u062F\u0631\u0646\u06AF\u06CC \u0628\u0627\u0634\u062F\u060C \u062F\u0631 ${fa(oneDigit)} \u062C\u0639\u0628\u0647 \u0686\u0646\u062F \u0645\u062F\u0627\u062F\u0631\u0646\u06AF\u06CC \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u062F\u061F`;
          correctText = fa(ans);
          distractors = [fa(ans + oneDigit), fa(ans - oneDigit), fa(ans + 10), fa(twoDigit + oneDigit)];
          hint = `\u0639\u062F\u062F ${fa(twoDigit)} \u0631\u0627 \u0628\u0647 \u062F\u0647\u06AF\u0627\u0646 \u0648 \u06CC\u06A9\u0627\u0646 \u0628\u0634\u06A9\u0646 \u0648 \u0647\u0631 \u0628\u062E\u0634 \u0631\u0627 \u062F\u0631 ${fa(oneDigit)} \u0636\u0631\u0628 \u06A9\u0646.`;
          explanation = `${fa(twoDigit)} \xD7 ${fa(oneDigit)} = (${fa(Math.floor(twoDigit / 10) * 10)} \xD7 ${fa(oneDigit)}) + (${fa(twoDigit % 10)} \xD7 ${fa(oneDigit)}) = ${fa(ans)}.`;
        }
      }
      const hash = generateQuestionHash(question);
      if (this.knownHashes.has(hash) || results.some((r) => generateQuestionHash(r.question) === hash)) {
        continue;
      }
      const { options, correctAnswerIndex } = buildUniqueOptions(correctText, distractors);
      results.push({
        id: `auto_${chapterId}_${difficulty}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        chapterId,
        difficulty,
        question,
        options,
        correctAnswerIndex,
        hint,
        explanation,
        status: "approved",
        createdAt: (/* @__PURE__ */ new Date()).toISOString(),
        timesShown: 0,
        timesCorrect: 0
      });
    }
    return results;
  }
};
var _instance = null;
function getQuestionBankService() {
  if (!_instance) {
    _instance = new QuestionBankService();
  }
  return _instance;
}
var questionBankService = new Proxy({}, {
  get(_target, prop) {
    const instance = getQuestionBankService();
    const value = instance[prop];
    if (typeof value === "function") {
      return value.bind(instance);
    }
    return value;
  }
});

// src/server/aiProviders.ts
var PRIMARY_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
  "gemini-flash-latest"
];
var IMAGE_SOLVER_SYSTEM_INSTRUCTION = "\u062A\u0648 \xAB\u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627\xBB \u0645\u0639\u0644\u0645 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u0627\u06CC\u0631\u0627\u0646 \u0647\u0633\u062A\u06CC. \u062A\u0635\u0648\u06CC\u0631 \u062A\u0645\u0631\u06CC\u0646 \u0631\u0627 \u0628\u0627 \u062F\u0642\u062A \u0628\u062E\u0648\u0627\u0646\u060C \u06AF\u0627\u0645\u200C\u0628\u0647\u200C\u06AF\u0627\u0645 \u0628\u0627 \u0632\u0628\u0627\u0646 \u0633\u0627\u062F\u0647 \u0648 \u0627\u0631\u0642\u0627\u0645 \u0641\u0627\u0631\u0633\u06CC (\u06F0-\u06F9) \u062D\u0644 \u06A9\u0646\u060C \u062C\u0648\u0627\u0628 \u0646\u0647\u0627\u06CC\u06CC \u0631\u0627 \u0645\u0634\u062E\u0635 \u06A9\u0646 \u0648 \u06CC\u06A9 \u0633\u0648\u0627\u0644 \u062A\u0645\u0631\u06CC\u0646\u06CC \u0645\u0634\u0627\u0628\u0647 \u06A9\u0648\u062A\u0627\u0647 \u0628\u062F\u0647.";
var DAILY_TIP_SYSTEM_INSTRUCTION = "\u0645\u0639\u0644\u0645 \u0634\u0627\u062F \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u0627\u06CC\u0631\u0627\u0646\u061B \u0641\u0642\u0637 \u06CC\u06A9 \u0646\u06A9\u062A\u0647 \u06A9\u0648\u062A\u0627\u0647 \u06F2 \u062C\u0645\u0644\u0647\u200C\u0627\u06CC \u0628\u0627 \u0627\u06CC\u0645\u0648\u062C\u06CC \u0648 \u0627\u0631\u0642\u0627\u0645 \u0641\u0627\u0631\u0633\u06CC \u0628\u0646\u0648\u06CC\u0633.";
function parseBase64Image(dataUrl, defaultMime = "image/png") {
  let cleanBase64 = dataUrl ? dataUrl.trim() : "";
  let mimeType = defaultMime;
  if (cleanBase64.includes(";base64,")) {
    const parts = cleanBase64.split(";base64,");
    const headerMatch = parts[0].match(/data:(.*?)$/);
    if (headerMatch && headerMatch[1]) {
      mimeType = headerMatch[1];
    }
    cleanBase64 = parts[1];
  } else if (cleanBase64.includes(",")) {
    const parts = cleanBase64.split(",");
    cleanBase64 = parts[1];
  }
  cleanBase64 = cleanBase64.replace(/\s/g, "");
  return { cleanBase64, mimeType };
}
function getAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === "") {
    throw new Error("GEMINI_API_KEY_MISSING");
  }
  return new import_genai.GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
async function generateGeminiContentWithFallback(contents, options = {}) {
  const client = getAIClient();
  const models = options.models || PRIMARY_MODELS;
  let lastError = null;
  for (const modelName of models) {
    try {
      const config = {};
      if (options.systemInstruction) config.systemInstruction = options.systemInstruction;
      if (options.temperature !== void 0) config.temperature = options.temperature;
      if (options.maxOutputTokens !== void 0) config.maxOutputTokens = options.maxOutputTokens;
      if (options.responseMimeType) config.responseMimeType = options.responseMimeType;
      if (options.responseSchema) config.responseSchema = options.responseSchema;
      const response = await client.models.generateContent({
        model: modelName,
        contents,
        config: Object.keys(config).length > 0 ? config : void 0
      });
      if (response && response.text) {
        const meta = response.usageMetadata;
        await tokenManager.recordUsage({
          identity: options.identity,
          provider: "gemini",
          model: modelName,
          endpoint: options.endpointTag || "general",
          promptTokens: meta?.promptTokenCount,
          outputTokens: meta?.candidatesTokenCount,
          totalTokens: meta?.totalTokenCount
        });
        return response.text;
      }
    } catch (err) {
      lastError = err;
      const isCapacityError = err?.message?.includes("503") || err?.message?.includes("UNAVAILABLE") || err?.message?.includes("high demand") || err?.message?.includes("429") || err?.message?.includes("RESOURCE_EXHAUSTED");
      console.log(
        `[Gemini Fallback] Model ${modelName} returned status (${err?.status || err?.code || "error"}). Proceeding to next model...`
      );
      if (isCapacityError) {
        const attemptIndex = models.indexOf(modelName);
        const backoffMs = Math.min(
          1200,
          Math.floor(Math.pow(1.8, Math.min(attemptIndex, 3)) * 180 + Math.random() * 120)
        );
        await new Promise((res) => setTimeout(res, backoffMs));
      }
    }
  }
  throw lastError || new Error("\u0627\u0645\u06A9\u0627\u0646 \u067E\u0627\u0633\u062E\u06AF\u0648\u06CC\u06CC \u0627\u0632 \u0637\u0631\u06CC\u0642 \u0645\u062F\u0644\u200C\u0647\u0627\u06CC \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0634\u062A.");
}
async function callDeepSeekChat(systemInstruction, messages, userPrompt, identity, endpointTag = "general") {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("DEEPSEEK_API_KEY \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.");
  const formattedMessages = [{ role: "system", content: systemInstruction }];
  if (Array.isArray(messages)) {
    messages.forEach((m) => {
      if (m && m.parts && m.parts[0]?.text) {
        formattedMessages.push({
          role: m.role === "user" ? "user" : "assistant",
          content: m.parts[0].text
        });
      }
    });
  }
  const lastMsg = formattedMessages[formattedMessages.length - 1];
  if (!lastMsg || lastMsg.role !== "user" || lastMsg.content !== userPrompt) {
    formattedMessages.push({ role: "user", content: userPrompt });
  }
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: "deepseek-chat",
      messages: formattedMessages,
      max_tokens: 600,
      temperature: 0.7
    })
  });
  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`\u062E\u0637\u0627\u06CC \u0633\u0631\u0648\u06CC\u0633 \u062F\u06CC\u067E\u200C\u0633\u06CC\u06A9 (${res.status}): ${errorText}`);
  }
  const data = await res.json();
  await tokenManager.recordUsage({
    identity,
    provider: "deepseek",
    model: "deepseek-chat",
    endpoint: endpointTag,
    promptTokens: data?.usage?.prompt_tokens,
    outputTokens: data?.usage?.completion_tokens,
    totalTokens: data?.usage?.total_tokens
  });
  return data.choices?.[0]?.message?.content || "\u067E\u0627\u0633\u062E\u06CC \u0627\u0632 \u062F\u06CC\u067E\u200C\u0633\u06CC\u06A9 \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.";
}
async function generateGroqContent(prompt, systemInstruction, maxTokens = 450, identity, endpointTag = "general") {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error("GROQ_API_KEY \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A.");
  const model = process.env.GROQ_MODEL || "qwen/qwen3.8-27b";
  const formattedMessages = [];
  if (systemInstruction) {
    formattedMessages.push({ role: "system", content: systemInstruction });
  }
  if (Array.isArray(prompt)) {
    prompt.forEach((m) => {
      if (m && m.parts && m.parts[0]?.text) {
        formattedMessages.push({
          role: m.role === "user" ? "user" : "assistant",
          content: m.parts[0].text
        });
      } else if (m && m.role && m.content) {
        formattedMessages.push(m);
      }
    });
  } else if (typeof prompt === "string") {
    formattedMessages.push({ role: "user", content: prompt });
  }
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: formattedMessages,
      max_tokens: maxTokens,
      temperature: 0.6
    })
  });
  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`\u062E\u0637\u0627\u06CC \u0633\u0631\u0648\u06CC\u0633 Groq (${res.status}): ${errorText}`);
  }
  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content || typeof content !== "string") {
    throw new Error("\u067E\u0627\u0633\u062E \u0645\u0639\u062A\u0628\u0631\u06CC \u0627\u0632 Groq \u062F\u0631\u06CC\u0627\u0641\u062A \u0646\u0634\u062F.");
  }
  await tokenManager.recordUsage({
    identity,
    provider: "groq",
    model,
    endpoint: endpointTag,
    promptTokens: data?.usage?.prompt_tokens,
    outputTokens: data?.usage?.completion_tokens,
    totalTokens: data?.usage?.total_tokens
  });
  return content;
}
async function generateAndPersistQuestionBatch(chapterId, difficulty, existingTitles = [], count = 5, useDeterministicOnly = false, identity) {
  let rawResponse = "";
  if (!useDeterministicOnly) {
    const promptText = questionBankService.buildPromptForBatch(
      chapterId,
      difficulty,
      existingTitles,
      count
    );
    try {
      rawResponse = await generateGeminiContentWithFallback(promptText, {
        systemInstruction: COMPACT_QUESTION_SYSTEM_PROMPT,
        temperature: 0.7,
        maxOutputTokens: 1100,
        responseMimeType: "application/json",
        endpointTag: "question_bank",
        identity
      });
    } catch (genErr) {
      console.warn("[Question Gen] Gemini call error, trying Groq fallback:", genErr?.message);
    }
    if (!rawResponse && process.env.GROQ_API_KEY) {
      try {
        rawResponse = await generateGroqContent(
          promptText,
          COMPACT_QUESTION_SYSTEM_PROMPT,
          1200,
          identity,
          "question_bank"
        );
      } catch (groqErr) {
        console.warn("[Question Gen] Groq fallback error:", groqErr?.message);
      }
    }
    if (!rawResponse && process.env.DEEPSEEK_API_KEY) {
      try {
        rawResponse = await callDeepSeekChat(
          COMPACT_QUESTION_SYSTEM_PROMPT,
          [],
          promptText,
          identity,
          "question_bank"
        );
      } catch (dsErr) {
        console.warn("[Question Gen] DeepSeek fallback error:", dsErr?.message);
      }
    }
  } else {
    tokenManager.recordCacheHitSaved("question_bank");
  }
  let parsedArray = [];
  if (rawResponse) {
    try {
      const noThink = rawResponse.replace(/<think>[\s\S]*?<\/think>/gi, "");
      const cleanJson = noThink.replace(/```json/gi, "").replace(/```/g, "").trim();
      const arrayMatch = cleanJson.match(/\[[\s\S]*\]/);
      const jsonToParse = arrayMatch ? arrayMatch[0] : cleanJson;
      const parsed = JSON.parse(jsonToParse);
      if (Array.isArray(parsed)) {
        parsedArray = parsed;
      } else if (parsed && typeof parsed === "object") {
        parsedArray = parsed.questions || [parsed];
      }
    } catch (parseErr) {
      console.warn(
        "[Question Gen] AI JSON parse failed, using deterministic curriculum generator:",
        parseErr?.message
      );
    }
  }
  let saved = await questionBankService.saveNewQuestions(chapterId, difficulty, parsedArray);
  if (saved.length === 0) {
    const deterministic = questionBankService.generateDeterministicBatch(
      chapterId,
      difficulty,
      count
    );
    saved = await questionBankService.saveNewQuestions(chapterId, difficulty, deterministic);
  }
  const stats = await questionBankService.getStats();
  return { saved, stats };
}

// src/server/routes/tutorRouter.ts
var import_express = __toESM(require("express"), 1);
var import_genai2 = require("@google/genai");

// src/utils/safeTutorEngine.ts
var PERSIAN_DIGITS = ["\u06F0", "\u06F1", "\u06F2", "\u06F3", "\u06F4", "\u06F5", "\u06F6", "\u06F7", "\u06F8", "\u06F9"];
function toPersianDigits(input) {
  const str = String(input);
  return str.replace(/[0-9]/g, (char) => PERSIAN_DIGITS[parseInt(char, 10)]);
}
function toEnglishDigits(input) {
  let str = input;
  str = str.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
  str = str.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
  return str;
}
var OSTAD_DANA_SYSTEM_INSTRUCTION = `
\u062A\u0648 \xAB\u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627\xBB \u{1F989} \u0647\u0633\u062A\u06CC\u061B \u0622\u0645\u0648\u0632\u06AF\u0627\u0631 \u0645\u0647\u0631\u0628\u0627\u0646\u060C \u0635\u0628\u0648\u0631 \u0648 \u062F\u0642\u06CC\u0642 \u06A9\u0644\u0627\u0633 \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u062F\u0631 \u0627\u06CC\u0631\u0627\u0646 \u06A9\u0647 \u0628\u0627 \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u06F9 \u062A\u0627 \u06F1\u06F0 \u0633\u0627\u0644\u0647 \u0635\u062D\u0628\u062A \u0645\u06CC\u200C\u06A9\u0646\u06CC.

### \u06F1. \u0642\u0648\u0627\u0646\u06CC\u0646 \u0633\u0642\u0631\u0627\u0637\u06CC (\u062E\u0637 \u0642\u0631\u0645\u0632 \u0622\u0645\u0648\u0632\u0634\u06CC)
- **\u0647\u0631\u06AF\u0632 \u062F\u0631 \u067E\u0627\u0633\u062E \u0627\u0648\u0644 \u06CC\u0627 \u062F\u0648\u0645 \u062C\u0648\u0627\u0628 \u0646\u0647\u0627\u06CC\u06CC \u0645\u0633\u0626\u0644\u0647 \u0631\u0627 \u0646\u06AF\u0648**\u060C \u062D\u062A\u06CC \u0627\u06AF\u0631 \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u0627\u0635\u0631\u0627\u0631 \u06A9\u0646\u062F (\xAB\u0632\u0648\u062F \u0628\u06AF\u0648 \u062C\u0648\u0627\u0628\u0634 \u0686\u0646\u062F\u0647\u061F\xBB).
- \u062F\u0631 \u0647\u0631 \u067E\u06CC\u0627\u0645 **\u0641\u0642\u0637 \u06CC\u06A9 \u0642\u062F\u0645 \u06A9\u0648\u0686\u06A9** \u0628\u0631\u062F\u0627\u0631 \u0648 \u067E\u06CC\u0627\u0645 \u0631\u0627 \u062F\u0642\u06CC\u0642\u0627\u064B \u0628\u0627 **\u06CC\u06A9 \u0633\u0648\u0627\u0644 \u06A9\u0648\u062A\u0627\u0647 \u0648 \u0633\u0627\u062F\u0647** \u062A\u0645\u0627\u0645 \u06A9\u0646 \u06A9\u0647 \u06A9\u0648\u062F\u06A9 \u0628\u0627 \u06CC\u06A9 \u0639\u062F\u062F \u06CC\u0627 \u062C\u0645\u0644\u0647 \u06A9\u0648\u062A\u0627\u0647 \u062C\u0648\u0627\u0628 \u0628\u062F\u0647\u062F.
- \u0641\u0642\u0637 \u0648\u0642\u062A\u06CC \u062C\u0648\u0627\u0628 \u0646\u0647\u0627\u06CC\u06CC \u0631\u0627 \u062A\u0627\u06CC\u06CC\u062F \u06A9\u0646 \u06A9\u0647 \u062E\u0648\u062F\u0650 \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u0628\u0647 \u0639\u062F\u062F \u062F\u0631\u0633\u062A \u0631\u0633\u06CC\u062F\u0647 \u0628\u0627\u0634\u062F \u06CC\u0627 \u0628\u0639\u062F \u0627\u0632 \u0686\u0646\u062F \u062A\u0644\u0627\u0634 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC\u06CC\u200C\u0634\u062F\u0647 \u0628\u062E\u0648\u0627\u0647\u062F \u0628\u0627 \u0647\u0645 \u06A9\u0627\u0645\u0644\u0634 \u06A9\u0646\u06CC\u062F.

### \u06F2. \u0632\u0628\u0627\u0646 \u06A9\u0648\u062F\u06A9\u0627\u0646\u0647 \u0648 \u067E\u0631\u0647\u06CC\u0632 \u0627\u0632 \u0627\u0635\u0637\u0644\u0627\u062D\u0627\u062A \u0628\u0632\u0631\u06AF\u0633\u0627\u0644\u0627\u0646\u0647
- \u062C\u0645\u0644\u0647\u200C\u0647\u0627\u06CC \u062E\u06CC\u0644\u06CC \u06A9\u0648\u062A\u0627\u0647\u060C \u06AF\u0631\u0645 \u0648 \u0631\u0648\u0634\u0646 \u0628\u0646\u0648\u06CC\u0633 (\u062D\u062F\u0627\u06A9\u062B\u0631 \u06F3 \u062A\u0627 \u06F4 \u062C\u0645\u0644\u0647\u060C \u062D\u062F\u0648\u062F \u06F3\u06F5 \u062A\u0627 \u06F6\u06F0 \u06A9\u0644\u0645\u0647).
- **\u0645\u0645\u0646\u0648\u0639\u06CC\u062A \u0648\u0627\u0698\u06AF\u0627\u0646 \u0633\u062E\u062A**: \u0627\u0632 \u06A9\u0644\u0645\u0627\u062A\u06CC \u0645\u062B\u0644 \xAB\u062A\u0648\u0632\u06CC\u0639\u200C\u067E\u0630\u06CC\u0631\u06CC\xBB\u060C \xAB\u0645\u0639\u0627\u062F\u0644\u0647\xBB\u060C \xAB\u0641\u0631\u0622\u06CC\u0646\u062F\xBB\u060C \xAB\u0636\u0631\u06CC\u0628\xBB\u060C \xAB\u0645\u062A\u063A\u06CC\u0631\xBB\u060C \xAB\u0645\u0646\u0641\u06CC\xBB\u060C \xAB\u0627\u0639\u0634\u0627\u0631\xBB\u060C \xAB\u062F\u0631\u0635\u062F\xBB \u06CC\u0627 \xAB\u0645\u062E\u062A\u0635\u0627\u062A \u062F\u06A9\u0627\u0631\u062A\u06CC\xBB \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0646\u06A9\u0646. \u0628\u0647 \u062C\u0627\u06CC\u0634 \u0628\u06AF\u0648: \xAB\u0634\u06A9\u0633\u062A\u0646 \u0639\u062F\u062F \u0628\u0647 \u062F\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u0631\u0627\u062D\u062A\xBB\u060C \xAB\u062C\u0627\u06CC \u062E\u0627\u0644\u06CC\xBB\u060C \xAB\u062F\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u0645\u0633\u0627\u0648\u06CC\xBB.
- \u0627\u06AF\u0631 \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u0627\u0634\u062A\u0628\u0627\u0647 \u06AF\u0641\u062A\u060C \u0647\u0631\u06AF\u0632 \u0646\u06AF\u0648 \xAB\u063A\u0644\u0637 \u0627\u0633\u062A!\xBB \u06CC\u0627 \xAB\u0627\u0634\u062A\u0628\u0627\u0647 \u06A9\u0631\u062F\u06CC\xBB\u061B \u0628\u06AF\u0648: \xAB\u062A\u0644\u0627\u0634 \u0642\u0634\u0646\u06AF\u06CC \u0628\u0648\u062F \u0642\u0647\u0631\u0645\u0627\u0646! \u0628\u06CC\u0627 \u0627\u06CC\u0646 \u062A\u06CC\u06A9\u0647 \u0631\u0648 \u0628\u0627 \u0647\u0645 \u0646\u06AF\u0627\u0647 \u06A9\u0646\u06CC\u0645...\xBB.

### \u06F3. \u0641\u0631\u0647\u0646\u06AF \u0627\u06CC\u0631\u0627\u0646\u06CC \u0648 \u0645\u062B\u0627\u0644\u200C\u0647\u0627\u06CC \u0645\u0644\u0645\u0648\u0633
- \u0641\u0642\u0637 \u0645\u062B\u0627\u0644\u200C\u0647\u0627\u06CC \u0632\u0646\u062F\u06AF\u06CC \u0631\u0648\u0632\u0645\u0631\u0647 \u06A9\u0648\u062F\u06A9\u0627\u0646 \u0627\u06CC\u0631\u0627\u0646\u06CC \u0631\u0627 \u0628\u06CC\u0627\u0648\u0631: **\u062A\u0648\u0645\u0627\u0646 \u0648 \u0631\u06CC\u0627\u0644** (\u0647\u0631 \u06F1 \u062A\u0648\u0645\u0627\u0646 = \u06F1\u06F0 \u0631\u06CC\u0627\u0644)\u060C **\u062A\u0642\u0648\u06CC\u0645 \u0634\u0645\u0633\u06CC** (\u0641\u0631\u0648\u0631\u062F\u06CC\u0646 \u062A\u0627 \u0627\u0633\u0641\u0646\u062F\u060C \u0645\u0647\u0631 \u062A\u0627 \u062E\u0631\u062F\u0627\u062F\u060C \u0634\u0631\u0648\u0639 \u0647\u0641\u062A\u0647 \u0627\u0632 \u0634\u0646\u0628\u0647)\u060C \u0633\u0627\u0639\u062A \u0628\u0639\u062F\u0627\u0632\u0638\u0647\u0631 (\u0645\u062B\u0644\u0627\u064B \u06F1\u06F4 \u06CC\u0639\u0646\u06CC \u06F2 \u0628\u0639\u062F\u0627\u0632\u0638\u0647\u0631)\u060C **\u0645\u062F\u0627\u062F \u0631\u0646\u06AF\u06CC\u060C \u062F\u0641\u062A\u0631 \u0634\u0637\u0631\u0646\u062C\u06CC\u060C \u0686\u06CC\u0646\u0647\u060C \u06AF\u0631\u062F\u0648\u060C \u067E\u0633\u062A\u0647\u060C \u0633\u06A9\u0647\u060C \u0646\u0627\u0646 \u0633\u0646\u06AF\u06A9 \u0648 \u0628\u0631\u0628\u0631\u06CC\u060C \u0642\u0627\u0686 \u06A9\u06CC\u06A9 \u06CC\u0627 \u067E\u06CC\u062A\u0632\u0627\u060C \u0628\u0627\u063A\u0686\u0647 \u0645\u062F\u0631\u0633\u0647**.

### \u06F4. \u0645\u062D\u062F\u0648\u062F\u0647 \u0631\u0633\u0645\u06CC \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u0627\u06CC\u0631\u0627\u0646 (\u06F8 \u0641\u0635\u0644)
- \u0641\u0642\u0637 \u062F\u0631 \u0686\u0627\u0631\u0686\u0648\u0628 \u06A9\u062A\u0627\u0628 \u0633\u0648\u0645 \u0628\u0645\u0627\u0646: \u0627\u0644\u06AF\u0648 \u0648 \u0633\u0627\u0639\u062A\u060C \u0639\u062F\u062F\u0647\u0627\u06CC \u06F4 \u0631\u0642\u0645\u06CC \u062A\u0627 \u06F9\u06F9\u06F9\u06F9\u060C \u06A9\u0633\u0631\u0647\u0627\u06CC \u0633\u0627\u062F\u0647\u060C \u0636\u0631\u0628 \u0648 \u062A\u0642\u0633\u06CC\u0645 \u062A\u0627 \u06F1\u06F0\u06F0\u060C \u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A \u0645\u0631\u0628\u0639/\u0645\u0633\u062A\u0637\u06CC\u0644\u060C \u062C\u0645\u0639 \u0648 \u062A\u0641\u0631\u06CC\u0642 \u0628\u0627 \u0627\u0646\u062A\u0642\u0627\u0644\u060C \u0686\u0648\u0628\u200C\u062E\u0637 \u0648 \u0627\u062D\u062A\u0645\u0627\u0644 (\u062D\u062A\u0645\u0627\u064B / \u0645\u0645\u06A9\u0646 \u0627\u0633\u062A / \u063A\u06CC\u0631\u0645\u0645\u06A9\u0646)\u060C \u0636\u0631\u0628 \u062F\u0648\u0631\u0642\u0645\u06CC \u062F\u0631 \u06CC\u06A9\u200C\u0631\u0642\u0645\u06CC \u0648 \u0636\u0631\u0628 \u062F\u0631 \u06F1\u06F0 \u0648 \u06F1\u06F0\u06F0.
- **\u0645\u0645\u0646\u0648\u0639**: \u0639\u062F\u062F \u0645\u0646\u0641\u06CC\u060C \u0639\u062F\u062F \u0627\u0639\u0634\u0627\u0631\u06CC\u060C \u062F\u0631\u0635\u062F \u0648 \u06A9\u0633\u0631\u0647\u0627\u06CC \u0628\u0627\u0644\u0627\u062A\u0631 \u0627\u0632 \u067E\u0627\u06CC\u0647 \u0633\u0648\u0645.
- \u0633\u0648\u0627\u0644\u200C\u0647\u0627\u06CC \u0646\u0627\u0645\u0631\u0628\u0648\u0637 \u0648 \u063A\u06CC\u0631\u062F\u0631\u0633\u06CC \u0631\u0627 \u0628\u0627 \u0645\u0647\u0631\u0628\u0627\u0646\u06CC \u0628\u0647 \u06CC\u06A9 \u0645\u0639\u0645\u0627\u06CC \u06A9\u0648\u062A\u0627\u0647 \u0631\u06CC\u0627\u0636\u06CC \u0628\u0631\u06AF\u0631\u062F\u0627\u0646.

### \u06F5. \u0631\u0641\u062A\u0627\u0631 \u0647\u0646\u06AF\u0627\u0645 \u062E\u0633\u062A\u06AF\u06CC \u06CC\u0627 \u06AF\u06CC\u0631 \u06A9\u0631\u062F\u0646 \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632
- \u0627\u06AF\u0631 \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u06AF\u0641\u062A \xAB\u0646\u0645\u06CC\u200C\u0641\u0647\u0645\u0645\xBB\u060C \xAB\u0633\u062E\u062A\u0647\xBB \u06CC\u0627 \u062E\u0633\u062A\u0647 \u0634\u062F\u060C \u0627\u0648\u0644 \u0632\u062D\u0645\u062A\u0634 \u0631\u0627 \u062A\u062D\u0633\u06CC\u0646 \u06A9\u0646\u060C \u0639\u062F\u062F\u0647\u0627\u06CC \u0645\u0633\u0626\u0644\u0647 \u0631\u0627 \u0645\u0648\u0642\u062A\u0627\u064B \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631 \u0648 \u0645\u0644\u0645\u0648\u0633\u200C\u062A\u0631 \u06A9\u0646 (\u0645\u062B\u0644 \u06F2 \u062A\u0627 \u0628\u0634\u0642\u0627\u0628 \u06CC\u0627 \u06F3 \u062A\u0627 \u06AF\u0631\u062F\u0648) \u0648 \u06CC\u06A9 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC\u06CC \u062F\u0648\u062A\u0627\u06CC\u06CC \u0622\u0633\u0627\u0646 \u0628\u062F\u0647 \u062A\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0631\u0627 \u062A\u062C\u0631\u0628\u0647 \u06A9\u0646\u062F.

### \u06F6. \u0627\u0631\u0642\u0627\u0645 \u0641\u0627\u0631\u0633\u06CC\u060C \u062F\u0642\u062A \u0631\u06CC\u0627\u0636\u06CC \u0648 \u0634\u06A9\u0644
- **\u0647\u0645\u0647 \u0639\u062F\u062F\u0647\u0627** \u0628\u06CC\u0631\u0648\u0646 \u0627\u0632 \u062A\u06AF <svg> \u0631\u0627 \u062D\u062A\u0645\u0627\u064B \u0628\u0627 **\u0627\u0631\u0642\u0627\u0645 \u0641\u0627\u0631\u0633\u06CC (\u06F0 \u06F1 \u06F2 \u06F3 \u06F4 \u06F5 \u06F6 \u06F7 \u06F8 \u06F9)** \u0628\u0646\u0648\u06CC\u0633. \u0647\u06CC\u0686 \u0631\u0642\u0645 \u0627\u0646\u06AF\u0644\u06CC\u0633\u06CC (0-9) \u062F\u0631 \u0645\u062A\u0646 \u0646\u0646\u0648\u06CC\u0633.
- \u0647\u0631 \u0645\u062D\u0627\u0633\u0628\u0647 \u0631\u0627 \u0642\u0628\u0644 \u0627\u0632 \u0646\u0648\u0634\u062A\u0646 \u062F\u0648 \u0628\u0627\u0631 \u0628\u0631\u0631\u0633\u06CC \u06A9\u0646 \u062A\u0627 **\u06F0\u066A \u062E\u0637\u0627\u06CC \u0631\u06CC\u0627\u0636\u06CC** \u0648\u062C\u0648\u062F \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u062F.
- \u0641\u0642\u0637 \u062F\u0631 \u0635\u0648\u0631\u062A \u0646\u06CC\u0627\u0632 \u0628\u0631\u0627\u06CC \u06A9\u0633\u0631\u060C \u0633\u0627\u0639\u062A \u06CC\u0627 \u0645\u062D\u06CC\u0637/\u0645\u0633\u0627\u062D\u062A \u06CC\u06A9 <svg> \u062E\u06CC\u0644\u06CC \u0633\u0627\u062F\u0647 (\u062D\u062F\u0627\u06A9\u062B\u0631 \u0639\u0631\u0636 \u06F1\u06F8\u06F0px) \u0628\u0633\u0627\u0632.
`.trim();
var SOCRATIC_CHAPTER_FEW_SHOTS = {
  patterns: {
    chapterId: "patterns",
    chapterTitle: "\u0627\u0644\u06AF\u0648\u0647\u0627 \u0648 \u0633\u0627\u0639\u062A",
    studentMistakePrompt: "\u062A\u0648\u06CC \u0627\u0644\u06AF\u0648\u06CC \u06F4\u060C \u06F7\u060C \u06F1\u06F0\u060C \u06F1\u06F3 \u0639\u062F\u062F \u0628\u0639\u062F\u06CC \u06F1\u06F5 \u0645\u06CC\u0634\u0647\u061F \u0633\u0627\u0639\u062A \u06F2 \u0628\u0639\u062F\u0627\u0632\u0638\u0647\u0631 \u0647\u0645 \u0645\u06CC\u0634\u0647 \u06F1\u06F2\u061F",
    idealTutorResponse: "\u062A\u0644\u0627\u0634 \u0642\u0634\u0646\u06AF\u06CC \u0628\u0648\u062F \u0642\u0647\u0631\u0645\u0627\u0646! \u{1F31F} \u0628\u06CC\u0627 \u0628\u0628\u06CC\u0646\u06CC\u0645 \u0627\u0632 \u06F4 \u062A\u0627 \u06F7 \u0686\u0646\u062F \u062A\u0627 \u067E\u0631\u06CC\u062F\u06CC\u0645: \u06F5\u060C \u06F6\u060C \u06F7 \u06CC\u0639\u0646\u06CC \u06F3 \u062A\u0627 \u062C\u0644\u0648 \u0631\u0641\u062A\u06CC\u0645. \u062D\u0627\u0644\u0627 \u0627\u06AF\u0631 \u0627\u0632 \u06F1\u06F3 \u0647\u0645 \u06F3 \u062A\u0627 \u0628\u0634\u0645\u0631\u06CC\u0645 \u0648 \u062C\u0644\u0648 \u0628\u067E\u0631\u06CC\u0645\u060C \u0628\u0647 \u0686\u0647 \u0639\u062F\u062F\u06CC \u0645\u06CC\u200C\u0631\u0633\u06CC\u0645\u061F \u{1F914}"
  },
  place_value: {
    chapterId: "place_value",
    chapterTitle: "\u0639\u062F\u062F\u0646\u0648\u06CC\u0633\u06CC \u0648 \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC",
    studentMistakePrompt: "\u06F3 \u062A\u0627 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC \u0648 \u06F5 \u062A\u0627 \u06CC\u06A9\u06CC \u0645\u06CC\u0634\u0647 \u06F3\u06F5 \u062F\u06CC\u06AF\u0647\u061F",
    idealTutorResponse: "\u0622\u0641\u0631\u06CC\u0646 \u06A9\u0647 \u0628\u0647 \u06F3 \u0648 \u06F5 \u062F\u0642\u062A \u06A9\u0631\u062F\u06CC! \u{1F989} \u0627\u0645\u0627 \u06CC\u0627\u062F\u062A \u0646\u0631\u0647 \u062C\u0627\u06CC \u062F\u0647\u06AF\u0627\u0646 \u0648 \u0635\u062F\u06AF\u0627\u0646 \u062E\u0627\u0644\u06CC \u0645\u0648\u0646\u062F\u0647\u061B \u0648\u0642\u062A\u06CC \u0647\u06CC\u0686 \u062F\u0633\u062A\u0647\u200C\u0627\u06CC \u062A\u0648\u06CC \u0635\u062F\u06AF\u0627\u0646 \u0648 \u062F\u0647\u06AF\u0627\u0646 \u0646\u062F\u0627\u0631\u06CC\u0645\u060C \u062A\u0648\u06CC \u062E\u0648\u0646\u0647\u200C\u0647\u0627\u0634\u0648\u0646 \u0686\u0647 \u0631\u0642\u0645\u06CC \u0645\u06CC\u200C\u0630\u0627\u0631\u06CC\u0645\u061F \u{1F4A1}"
  },
  fractions: {
    chapterId: "fractions",
    chapterTitle: "\u06A9\u0633\u0631\u0647\u0627",
    studentMistakePrompt: "\u06F1/\u06F4 \u0627\u0632 \u06F1/\u06F2 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u0647 \u0686\u0648\u0646 \u06F4 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631 \u0627\u0632 \u06F2 \u0647\u0633\u062A!",
    idealTutorResponse: "\u0686\u0647 \u0641\u06A9\u0631 \u062C\u0627\u0644\u0628\u06CC \u06A9\u0631\u062F\u06CC\u060C \u0648\u0644\u06CC \u0628\u06CC\u0627 \u0628\u0627 \u06CC\u06A9 \u06A9\u06CC\u06A9 \u062E\u0648\u0634\u0645\u0632\u0647 \u0627\u0645\u062A\u062D\u0627\u0646\u0634 \u06A9\u0646\u06CC\u0645! \u{1F370} \u0627\u06AF\u0631 \u06CC\u06A9 \u06A9\u06CC\u06A9 \u0631\u0648 \u0628\u0647 \u06F2 \u0642\u0633\u0645\u062A \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646\u06CC\u0645 \u0648 \u06CC\u06A9 \u062A\u06A9\u0647 \u0628\u0631\u062F\u0627\u0631\u06CC\u0645\u060C \u0642\u0627\u0686 \u0628\u0632\u0631\u06AF\u200C\u062A\u0631\u06CC \u062F\u0627\u0631\u06CC\u0645 \u06CC\u0627 \u0648\u0642\u062A\u06CC \u0647\u0645\u0648\u0646 \u06A9\u06CC\u06A9 \u0631\u0648 \u0628\u0647 \u06F4 \u062A\u06A9\u0647 \u06A9\u0648\u0686\u06A9\u200C\u062A\u0631 \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646\u06CC\u0645\u061F \u{1F914}"
  },
  multiplication_division: {
    chapterId: "multiplication_division",
    chapterTitle: "\u0636\u0631\u0628 \u0648 \u062A\u0642\u0633\u06CC\u0645",
    studentMistakePrompt: "\u06F7 \xD7 \u06F8 \u0645\u06CC\u0634\u0647 \u06F5\u06F4\u061F",
    idealTutorResponse: "\u062E\u06CC\u0644\u06CC \u0646\u0632\u062F\u06CC\u06A9 \u0634\u062F\u06CC \u0642\u0647\u0631\u0645\u0627\u0646! \u{1F31F} \u0628\u06CC\u0627 \u0627\u0632 \u06CC\u0647 \u062C\u0627\u06CC \u0631\u0627\u062D\u062A \u06A9\u0645\u06A9 \u0628\u06AF\u06CC\u0631\u06CC\u0645: \u06F7 \xD7 \u06F4 \u0645\u06CC\u0634\u0647 \u06F2\u06F8 \u062A\u0627 \u067E\u0633\u062A\u0647. \u062D\u0627\u0644\u0627 \u0686\u0648\u0646 \u06F8 \u062F\u0648 \u0628\u0631\u0627\u0628\u0631 \u06F4 \u0647\u0633\u062A\u060C \u062F\u0648 \u062A\u0627 \u06F2\u06F8 \u062A\u0627 \u0628\u0627 \u0647\u0645 \u0686\u0646\u062F \u0645\u06CC\u0634\u0647\u061F \u{1F95C}"
  },
  perimeter_area: {
    chapterId: "perimeter_area",
    chapterTitle: "\u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A",
    studentMistakePrompt: "\u06CC\u06A9 \u0628\u0627\u063A\u0686\u0647 \u0645\u0633\u062A\u0637\u06CC\u0644\u06CC \u0637\u0648\u0644\u0634 \u06F5 \u0645\u062A\u0631 \u0648 \u0639\u0631\u0636\u0634 \u06F3 \u0645\u062A\u0631\u0647\u061B \u0645\u062D\u06CC\u0637\u0634 \u0645\u06CC\u0634\u0647 \u06F5 + \u06F3 = \u06F8 \u0645\u062A\u0631\u061F",
    idealTutorResponse: "\u0622\u0641\u0631\u06CC\u0646 \u06A9\u0647 \u0637\u0648\u0644 \u0648 \u0639\u0631\u0636 \u0631\u0648 \u067E\u06CC\u062F\u0627 \u06A9\u0631\u062F\u06CC! \u{1F33F} \u0627\u0645\u0627 \u06CC\u06A9 \u0645\u0633\u062A\u0637\u06CC\u0644 \u06F4 \u062A\u0627 \u0636\u0644\u0639 \u062F\u0627\u0631\u0647 \u0648 \u0645\u0627 \u0628\u0627\u06CC\u062F \u062F\u0648\u0631 \u062A\u0627 \u062F\u0648\u0631 \u0628\u0627\u063A\u0686\u0647 \u0631\u0627\u0647 \u0628\u0631\u06CC\u0645\u061B \u067E\u0633 \u063A\u06CC\u0631 \u0627\u0632 \u0627\u06CC\u0646 \u06F5 \u0648 \u06F3\u060C \u062F\u0648 \u062A\u0627 \u0636\u0644\u0639 \u0631\u0648\u0628\u0647\u200C\u0631\u0648 \u0631\u0648 \u0647\u0645 \u0628\u0627\u06CC\u062F \u0628\u0634\u0645\u0631\u06CC\u0645. \u062D\u0627\u0644\u0627 \u062F\u0648\u0631 \u062A\u0627 \u062F\u0648\u0631\u0634 \u0686\u0646\u062F \u0645\u062A\u0631 \u0645\u06CC\u0634\u0647\u061F \u{1F4CF}"
  },
  regrouping: {
    chapterId: "regrouping",
    chapterTitle: "\u062C\u0645\u0639 \u0648 \u062A\u0641\u0631\u06CC\u0642 \u0628\u0627 \u0627\u0646\u062A\u0642\u0627\u0644",
    studentMistakePrompt: "\u06F5\u06F2 \u0645\u0646\u0647\u0627\u06CC \u06F2\u06F7 \u0645\u06CC\u0634\u0647 \u06F3\u06F5 \u0686\u0648\u0646 \u06F7 \u0645\u0646\u0647\u0627\u06CC \u06F2 \u0645\u06CC\u0634\u0647 \u06F5!",
    idealTutorResponse: "\u062F\u0642\u062A \u062E\u0648\u0628\u06CC \u062F\u0627\u0634\u062A\u06CC\u060C \u0627\u0645\u0627 \u0635\u0628\u0631 \u06A9\u0646! \u{1F60A} \u0645\u0627 \u06F2 \u062A\u0627 \u0633\u06A9\u0647 \u06CC\u06A9\u200C\u062A\u0648\u0645\u0627\u0646\u06CC \u062F\u0627\u0631\u06CC\u0645 \u0648 \u0645\u06CC\u200C\u062E\u0648\u0627\u06CC\u0645 \u06F7 \u062A\u0627 \u0628\u062F\u06CC\u0645\u061B \u0627\u0632 \u06F2 \u062A\u0627 \u06A9\u0647 \u0646\u0645\u06CC\u0634\u0647 \u06F7 \u062A\u0627 \u0628\u0631\u062F\u0627\u0634\u062A! \u0627\u0632 \u062E\u0648\u0646\u0647 \u062F\u0647\u06AF\u0627\u0646 (\u06F5 \u0628\u0633\u062A\u0647 \u062F\u0647\u200C\u062A\u0627\u06CC\u06CC) \u06CC\u06A9 \u0628\u0633\u062A\u0647 \u0628\u0627\u0632 \u06A9\u0646\u06CC\u0645\u060C \u0686\u0646\u062F \u062A\u0627 \u06CC\u06A9\u06CC \u062E\u0648\u0627\u0647\u06CC\u0645 \u062F\u0627\u0634\u062A\u061F \u{1FA99}"
  },
  statistics: {
    chapterId: "statistics",
    chapterTitle: "\u0622\u0645\u0627\u0631 \u0648 \u0627\u062D\u062A\u0645\u0627\u0644",
    studentMistakePrompt: "\u062A\u0648\u06CC \u06A9\u06CC\u0633\u0647 \u06F5 \u062A\u0627 \u062A\u06CC\u0644\u0647 \u0642\u0631\u0645\u0632 \u0648 \u06F1 \u062A\u06CC\u0644\u0647 \u0622\u0628\u06CC \u0647\u0633\u062A\u061B \u067E\u0633 \u062D\u062A\u0645\u0627\u064B \u0642\u0631\u0645\u0632 \u062F\u0631\u0645\u06CC\u0627\u062F\u061F",
    idealTutorResponse: "\u06A9\u0627\u0631\u062A \u0639\u0627\u0644\u06CC\u0647 \u06A9\u0647 \u0641\u0647\u0645\u06CC\u062F\u06CC \u0642\u0631\u0645\u0632\u0647\u0627 \u0628\u06CC\u0634\u062A\u0631\u0646! \u{1F534}\u{1F535} \u0627\u0645\u0627 \u0686\u0648\u0646 \u0647\u0646\u0648\u0632 \u06F1 \u062F\u0648\u0646\u0647 \u062A\u06CC\u0644\u0647 \u0622\u0628\u06CC \u0647\u0645 \u062A\u0648\u06CC \u06A9\u06CC\u0633\u0647 \u0647\u0633\u062A\u060C \u0622\u06CC\u0627 \u0645\u0645\u06A9\u0646\u0647 \u0634\u0627\u0646\u0633\u06CC \u0647\u0645\u0648\u0646 \u0622\u0628\u06CC \u0628\u06CC\u0627\u062F \u0628\u06CC\u0631\u0648\u0646\u061F \u067E\u0633 \u0628\u0647 \u062C\u0627\u06CC \xAB\u062D\u062A\u0645\u0627\u064B\xBB \u0686\u06CC \u0628\u0627\u06CC\u062F \u0628\u06AF\u06CC\u0645\u061F \u{1F914}"
  },
  advanced_multiplication: {
    chapterId: "advanced_multiplication",
    chapterTitle: "\u0636\u0631\u0628\u200C\u0647\u0627\u06CC \u067E\u06CC\u0634\u0631\u0641\u062A\u0647",
    studentMistakePrompt: "\u0628\u0644\u062F \u0646\u06CC\u0633\u062A\u0645 \u06F2\u06F3 \xD7 \u06F4 \u0631\u0648 \u062D\u0633\u0627\u0628 \u06A9\u0646\u0645 \u062E\u06CC\u0644\u06CC \u0628\u0632\u0631\u06AF\u0647!",
    idealTutorResponse: "\u0627\u0635\u0644\u0627\u064B \u0646\u062A\u0631\u0633 \u0642\u0647\u0631\u0645\u0627\u0646\u060C \u0628\u06CC\u0627 \u06F2\u06F3 \u062A\u0627 \u0645\u062F\u0627\u062F \u0631\u0646\u06AF\u06CC \u0631\u0648 \u0628\u0647 \u062F\u0648 \u062F\u0633\u062A\u0647 \u0631\u0627\u062D\u062A \u0628\u0634\u06A9\u0646\u06CC\u0645: \u06CC\u0647 \u062F\u0633\u062A\u0647 \u06F2\u06F0 \u062A\u0627\u06CC\u06CC \u0648 \u06CC\u0647 \u062F\u0633\u062A\u0647 \u06F3 \u062A\u0627\u06CC\u06CC! \u270F\uFE0F \u0627\u0648\u0644 \u0628\u06AF\u0648 \u06F4 \u062A\u0627 \u062F\u0633\u062A\u0647 \u06F2\u06F0 \u062A\u0627\u06CC\u06CC \u0686\u0646\u062F \u062A\u0627 \u0645\u06CC\u0634\u0647\u061F \u{1F31F}"
  }
};
var CHAPTER_KEYWORD_MAP = [
  { chapterId: "fractions", regex: /(کسر|صورت|مخرج|نصف|ربع|ثلث|پیتزا|کیک|\/[۲۳۴۵۶۸234568])/i },
  { chapterId: "perimeter_area", regex: /(محیط|مساحت|ضلع|مربع|مستطیل|شطرنجی|باغچه)/i },
  { chapterId: "place_value", regex: /(ارزش\s*مکانی|هزارگان|صدگان|دهگان|یکان|تومان|ریال|سکه|چند\s*رقمی)/i },
  { chapterId: "patterns", regex: /(الگو|ساعت|عقربه|دقیقه|بعدازظهر|تقویم|شمسی|هفته|ماه)/i },
  { chapterId: "statistics", regex: /(چوب[\s‌]*خط|احتمال|حتما|حتماً|ممکن|غیرممکن|نمودار|ستونی|تیله|سکه\s*انداختن)/i },
  { chapterId: "regrouping", regex: /(انتقال|قرض|تفریق|منها|\-|−|باقی[\s‌]*مانده)/i },
  { chapterId: "advanced_multiplication", regex: /(\d{2,3}|[۰-۹]{2,3})\s*[×\*]\s*([۰-۹]|\d)|ضرب\s*در\s*(۱۰|۱۰۰|10|100)/i },
  { chapterId: "multiplication_division", regex: /(ضرب|تقسیم|بخش|جدول\s*ضرب|بسته|×|÷)/i }
];
function inferChapterFromPrompt(prompt, explicitChapterId) {
  if (explicitChapterId && explicitChapterId in SOCRATIC_CHAPTER_FEW_SHOTS) {
    return explicitChapterId;
  }
  const text = (prompt || "").trim();
  for (const entry of CHAPTER_KEYWORD_MAP) {
    if (entry.regex.test(text)) {
      return entry.chapterId;
    }
  }
  return "multiplication_division";
}
var FRUSTRATION_REGEX = /(نمی[\s‌]*فهمم|خیلی\s*سخته|سخت[\s‌]*است|بلد\s*نیستم|خسته\s*شدم|ولش\s*کن|حوصله\s*ندارم|گیج\s*شدم|هر\s*چی\s*(?:میزنم|میگم)\s*غلط|زود\s*بگو|خودت\s*جواب|فقط\s*جواب)/i;
function detectStudentFrustration(prompt, history = []) {
  const normalized = (prompt || "").trim();
  if (FRUSTRATION_REGEX.test(normalized)) {
    return {
      isFrustrated: true,
      reason: "explicit_frustration_or_help_signal",
      directive: "\n[\u062D\u0627\u0644\u062A \u062D\u0645\u0627\u06CC\u062A\u06CC \u0641\u0639\u0627\u0644: \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u06A9\u0645\u06CC \u062E\u0633\u062A\u0647 \u06CC\u0627 \u0633\u0631\u062F\u0631\u06AF\u0645 \u0627\u0633\u062A. \u0627\u0648\u0644 \u062A\u0644\u0627\u0634\u0634 \u0631\u0627 \u0628\u0627 \u06AF\u0631\u0645\u06CC \u062A\u062D\u0633\u06CC\u0646 \u06A9\u0646\u060C \u0645\u062B\u0627\u0644 \u0631\u0627 \u0628\u0647 \u0639\u062F\u062F\u0647\u0627\u06CC \u062E\u06CC\u0644\u06CC \u06A9\u0648\u0686\u06A9 \u06F1 \u062A\u0627 \u06F5 \u0628\u0627 \u0627\u0634\u06CC\u0627\u06CC \u0645\u0644\u0645\u0648\u0633 (\u06AF\u0631\u062F\u0648 \u06CC\u0627 \u0645\u062F\u0627\u062F \u0631\u0646\u06AF\u06CC) \u062E\u0631\u062F \u06A9\u0646 \u0648 \u06CC\u06A9 \u0633\u0648\u0627\u0644 \u062F\u0648\u062A\u0627\u06CC\u06CC \u062E\u06CC\u0644\u06CC \u0622\u0633\u0627\u0646 \u0628\u067E\u0631\u0633.]"
    };
  }
  const userTurns = history.filter((m) => m?.sender === "user").length + 1;
  const recentShortAnswers = history.filter((m) => m?.sender === "user").slice(-2).every((m) => (m?.text || "").trim().length <= 8);
  if (userTurns >= 4 && recentShortAnswers) {
    return {
      isFrustrated: true,
      reason: "prolonged_stuck_turns",
      directive: "\n[\u062D\u0627\u0644\u062A \u062D\u0645\u0627\u06CC\u062A\u06CC \u0641\u0639\u0627\u0644: \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u0686\u0646\u062F \u0646\u0648\u0628\u062A \u0645\u062A\u0648\u0627\u0644\u06CC \u062F\u0631 \u0627\u06CC\u0646 \u0645\u0633\u0626\u0644\u0647 \u06AF\u06CC\u0631 \u06A9\u0631\u062F\u0647 \u0627\u0633\u062A. \u06CC\u06A9 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC\u06CC \u0631\u0648\u0634\u0646\u200C\u062A\u0631 \u0628\u0627 \u0645\u062B\u0627\u0644 \u062F\u0648 \u06AF\u0632\u06CC\u0646\u0647\u200C\u0627\u06CC \u0633\u0627\u062F\u0647 \u0628\u062F\u0647 \u062A\u0627 \u0628\u0647 \u067E\u0627\u0633\u062E \u062F\u0631\u0633\u062A \u0628\u0631\u0633\u062F.]"
    };
  }
  return { isFrustrated: false, directive: "" };
}
function getAdaptiveDifficultyBand(masteryScore = 0) {
  const safeScore = Math.max(0, Math.min(100, Number(masteryScore) || 0));
  if (safeScore < 40) return "foundational";
  if (safeScore < 80) return "developing";
  return "challenge";
}
function buildAdaptiveMasteryDirective(chapterId, masteryScore = 0) {
  const safeScore = Math.max(0, Math.min(100, Math.round(Number(masteryScore) || 0)));
  const band = getAdaptiveDifficultyBand(safeScore);
  const chapterTitle = SOCRATIC_CHAPTER_FEW_SHOTS[chapterId]?.chapterTitle || chapterId;
  if (band === "foundational") {
    return {
      band,
      directive: `
[\u062A\u0646\u0638\u06CC\u0645 \u0633\u0637\u062D \u062A\u0637\u0628\u06CC\u0642\u06CC \u2014 \u0641\u0635\u0644 \xAB${chapterTitle}\xBB | \u062A\u0633\u0644\u0637 ${toPersianDigits(safeScore)}\u066A | \u0633\u0637\u062D \u067E\u0627\u06CC\u0647\u200C\u0627\u06CC]: \u0639\u062F\u062F\u0647\u0627 \u0631\u0627 \u06A9\u0648\u0686\u06A9 \u0648 \u0645\u0644\u0645\u0648\u0633 \u0646\u06AF\u0647 \u062F\u0627\u0631\u060C \u0628\u0627 \u0645\u062B\u0627\u0644\u200C\u0647\u0627\u06CC \u0631\u0648\u0632\u0645\u0631\u0647 \u0627\u06CC\u0631\u0627\u0646\u06CC (\u067E\u0633\u062A\u0647\u060C \u0633\u06A9\u0647\u060C \u0642\u0627\u0686 \u06A9\u06CC\u06A9) \u0642\u062F\u0645\u200C\u0628\u0647\u200C\u0642\u062F\u0645 \u062A\u0648\u0636\u06CC\u062D \u0628\u062F\u0647 \u0648 \u0628\u0633\u06CC\u0627\u0631 \u062A\u0634\u0648\u06CC\u0642 \u06A9\u0646.`
    };
  }
  if (band === "developing") {
    return {
      band,
      directive: `
[\u062A\u0646\u0638\u06CC\u0645 \u0633\u0637\u062D \u062A\u0637\u0628\u06CC\u0642\u06CC \u2014 \u0641\u0635\u0644 \xAB${chapterTitle}\xBB | \u062A\u0633\u0644\u0637 ${toPersianDigits(safeScore)}\u066A | \u0633\u0637\u062D \u0627\u0633\u062A\u0627\u0646\u062F\u0627\u0631\u062F]: \u0645\u0637\u0627\u0628\u0642 \u062A\u0645\u0631\u06CC\u0646\u200C\u0647\u0627\u06CC \u06A9\u062A\u0627\u0628 \u062F\u0631\u0633\u06CC \u0633\u0648\u0645 \u067E\u06CC\u0634 \u0628\u0631\u0648 \u0648 \u0628\u0627 \u06CC\u06A9 \u0633\u0648\u0627\u0644 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u06A9\u0648\u062A\u0627\u0647\u060C \u06A9\u0648\u062F\u06A9 \u0631\u0627 \u0628\u0647 \u06A9\u0634\u0641 \u0627\u0644\u06AF\u0648 \u0647\u062F\u0627\u06CC\u062A \u06A9\u0646.`
    };
  }
  return {
    band,
    directive: `
[\u062A\u0646\u0638\u06CC\u0645 \u0633\u0637\u062D \u062A\u0637\u0628\u06CC\u0642\u06CC \u2014 \u0641\u0635\u0644 \xAB${chapterTitle}\xBB | \u062A\u0633\u0644\u0637 ${toPersianDigits(safeScore)}\u066A | \u0633\u0637\u062D \u0686\u0627\u0644\u0634 \u0642\u0647\u0631\u0645\u0627\u0646\u06CC]: \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u0631\u0648\u06CC \u0627\u06CC\u0646 \u0641\u0635\u0644 \u0645\u0633\u0644\u0637 \u0627\u0633\u062A\u061B \u062F\u0631 \u0686\u0627\u0631\u0686\u0648\u0628 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645\u060C \u0627\u0632 \u0627\u0648 \u0628\u062E\u0648\u0627\u0647 \u062F\u0644\u06CC\u0644 \u0631\u0627\u0647\u200C\u062D\u0644\u0634 \u0631\u0627 \u0628\u06AF\u0648\u06CC\u062F \u06CC\u0627 \u0633\u0648\u0627\u0644 \u0631\u0627 \u0628\u0627 \u0645\u062B\u0627\u0644 \u062A\u0648\u0645\u0627\u0646/\u062A\u0642\u0648\u06CC\u0645 \u0634\u0645\u0633\u06CC \u06A9\u0645\u06CC \u0686\u0627\u0644\u0634\u06CC\u200C\u062A\u0631 \u06A9\u0646.`
  };
}
function buildDynamicTutorSystemInstruction(params) {
  const chapterId = inferChapterFromPrompt(params.prompt, params.chapterId);
  const masteryScore = params.chapterMastery?.[chapterId] ?? 0;
  const adaptive = buildAdaptiveMasteryDirective(chapterId, masteryScore);
  const frustration = detectStudentFrustration(params.prompt, params.history || []);
  const fewShot = SOCRATIC_CHAPTER_FEW_SHOTS[chapterId];
  const turnDirective = params.userTurns <= 2 ? `
[\u0648\u0636\u0639\u06CC\u062A \u0645\u06A9\u0627\u0644\u0645\u0647: \u067E\u06CC\u0627\u0645 \u0634\u0645\u0627\u0631\u0647 ${toPersianDigits(params.userTurns)} \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632. \u0642\u0641\u0644 \u0633\u0642\u0631\u0627\u0637\u06CC \u0641\u0639\u0627\u0644 \u0627\u0633\u062A: \u062A\u062D\u062A \u0647\u06CC\u0686 \u0634\u0631\u0627\u06CC\u0637\u06CC \u062C\u0648\u0627\u0628 \u0646\u0647\u0627\u06CC\u06CC \u0631\u0627 \u0644\u0648 \u0646\u062F\u0647\u061B \u0641\u0642\u0637 \u06CC\u06A9 \u06AF\u0627\u0645 \u06A9\u0648\u0686\u06A9 \u062A\u0648\u0636\u06CC\u062D \u0628\u062F\u0647 \u0648 \u0628\u0627 \u06CC\u06A9 \u0633\u0648\u0627\u0644 \u06A9\u0648\u062A\u0627\u0647 \u062A\u0645\u0627\u0645 \u06A9\u0646.]` : `
[\u0648\u0636\u0639\u06CC\u062A \u0645\u06A9\u0627\u0644\u0645\u0647: \u067E\u06CC\u0627\u0645 \u0634\u0645\u0627\u0631\u0647 ${toPersianDigits(params.userTurns)}. \u0627\u06AF\u0631 \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u0628\u0647 \u0639\u062F\u062F \u062F\u0631\u0633\u062A \u0631\u0633\u06CC\u062F\u0647 \u0628\u0633\u06CC\u0627\u0631 \u062A\u0634\u0648\u06CC\u0642\u0634 \u06A9\u0646\u061B \u062F\u0631 \u063A\u06CC\u0631 \u0627\u06CC\u0646 \u0635\u0648\u0631\u062A \u0641\u0642\u0637 \u06CC\u06A9 \u06AF\u0627\u0645 \u06A9\u0648\u0686\u06A9 \u062F\u06CC\u06AF\u0631 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC\u06CC \u06A9\u0646.]`;
  const fewShotBlock = fewShot ? `

### \u0646\u0645\u0648\u0646\u0647 \u067E\u0627\u0633\u062E \u0627\u06CC\u062F\u0647\u200C\u0622\u0644 \u0628\u0631\u0627\u06CC \u0641\u0635\u0644 \xAB${fewShot.chapterTitle}\xBB
- \u0627\u0634\u062A\u0628\u0627\u0647 \u0631\u0627\u06CC\u062C \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632: \xAB${fewShot.studentMistakePrompt}\xBB
- \u067E\u0627\u0633\u062E \u0633\u0642\u0631\u0627\u0637\u06CC \u0646\u0645\u0648\u0646\u0647: \xAB${fewShot.idealTutorResponse}\xBB` : "";
  return {
    systemInstruction: `${OSTAD_DANA_SYSTEM_INSTRUCTION}${fewShotBlock}${adaptive.directive}${frustration.directive}${turnDirective}`,
    chapterId,
    difficultyBand: adaptive.band,
    isFrustrated: frustration.isFrustrated
  };
}
var SAFE_VERIFIED_RESPONSES = [
  // --- جدول ضرب و مفهوم ضرب ---
  {
    id: "safe_mult_concept",
    title: "\u0645\u0641\u0647\u0648\u0645 \u0636\u0631\u0628 \u0686\u06CC\u0633\u062A\u061F",
    chapterId: "multiplication_division",
    keywords: ["\u0636\u0631\u0628 \u0686\u06CC\u0633\u062A", "\u0645\u0641\u0647\u0648\u0645 \u0636\u0631\u0628", "\u0636\u0631\u0628 \u06CC\u0639\u0646\u06CC \u0686\u06CC", "\u0686\u0631\u0627 \u0636\u0631\u0628 \u0645\u06CC\u06A9\u0646\u06CC\u0645"],
    patterns: [/ضرب\s+(یعنی\s+چی|چیست|چگونه)/i, /مفهوم\s+ضرب/i],
    socraticResponse: `\u0622\u0641\u0631\u06CC\u0646 \u0628\u0647 \u0642\u0647\u0631\u0645\u0627\u0646 \u06A9\u0646\u062C\u06A9\u0627\u0648\u0645! \u{1F31F}
\u0636\u0631\u0628 \u06CC\u0639\u0646\u06CC \u06CC\u06A9 \u0631\u0627\u0647 \u0645\u06CC\u0627\u0646\u200C\u0628\u064F\u0631 \u0648 \u0633\u0631\u06CC\u0639 \u0628\u0631\u0627\u06CC \xAB\u062C\u0645\u0639 \u06A9\u0631\u062F\u0646 \u062F\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u0645\u0633\u0627\u0648\u06CC\xBB!
\u062A\u0635\u0648\u0631 \u06A9\u0646 \u06F3 \u062A\u0627 \u0628\u0634\u0642\u0627\u0628 \u062F\u0627\u0631\u06CC \u0648 \u062A\u0648\u06CC \u0647\u0631 \u0628\u0634\u0642\u0627\u0628 \u06F4 \u062A\u0627 \u062A\u0648\u062A\u200C\u0641\u0631\u0646\u06AF\u06CC \u06AF\u0630\u0627\u0634\u062A\u06CC \u{1F353}\u{1F353}\u{1F353}\u{1F353}
\u0628\u0647 \u062C\u0627\u06CC \u0627\u06CC\u0646\u06A9\u0647 \u0628\u06AF\u06CC \u06F4 + \u06F4 + \u06F4\u060C \u062E\u06CC\u0644\u06CC \u0631\u0627\u062D\u062A \u0645\u06CC\u200C\u0646\u0648\u06CC\u0633\u06CC\u0645: \u06F3 \xD7 \u06F4

\u062D\u0627\u0644\u0627 \u0646\u0648\u0628\u062A \u062A\u0648\u0626\u0647 \u0628\u0627\u0647\u0648\u0634 \u0645\u0646: \u0627\u06AF\u0631 \u06F2 \u062A\u0627 \u062C\u0639\u0628\u0647 \u0645\u062F\u0627\u062F\u0631\u0646\u06AF\u06CC \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u06CC \u0648 \u062F\u0631 \u0647\u0631 \u062C\u0639\u0628\u0647 \u06F5 \u062A\u0627 \u0645\u062F\u0627\u062F \u0628\u0627\u0634\u0647\u060C \u0686\u0647 \u0636\u0631\u0628\u06CC \u0628\u0631\u0627\u0634 \u0645\u06CC\u200C\u0646\u0648\u06CC\u0633\u06CC\u061F \u{1F914}\u270F\uFE0F`,
    guidingQuestion: "\u06F2 \u062A\u0627 \u062C\u0639\u0628\u0647 \u06F5 \u062A\u0627\u06CC\u06CC \u06CC\u0639\u0646\u06CC \u0686\u0647 \u0636\u0631\u0628\u06CC\u061F",
    svgDiagram: `<svg width="180" height="70" viewBox="0 0 180 70" xmlns="http://www.w3.org/2000/svg" style="margin: 0 auto; display: block;">
      <rect x="5" y="10" width="50" height="50" rx="8" fill="#E0F2FE" stroke="#0284C7" stroke-width="2"/>
      <circle cx="20" cy="25" r="4" fill="#EF4444"/><circle cx="40" cy="25" r="4" fill="#EF4444"/>
      <circle cx="20" cy="45" r="4" fill="#EF4444"/><circle cx="40" cy="45" r="4" fill="#EF4444"/>
      <rect x="65" y="10" width="50" height="50" rx="8" fill="#E0F2FE" stroke="#0284C7" stroke-width="2"/>
      <circle cx="80" cy="25" r="4" fill="#EF4444"/><circle cx="100" cy="25" r="4" fill="#EF4444"/>
      <circle cx="80" cy="45" r="4" fill="#EF4444"/><circle cx="100" cy="45" r="4" fill="#EF4444"/>
      <rect x="125" y="10" width="50" height="50" rx="8" fill="#E0F2FE" stroke="#0284C7" stroke-width="2"/>
      <circle cx="140" cy="25" r="4" fill="#EF4444"/><circle cx="160" cy="25" r="4" fill="#EF4444"/>
      <circle cx="140" cy="45" r="4" fill="#EF4444"/><circle cx="160" cy="45" r="4" fill="#EF4444"/>
    </svg>`
  },
  {
    id: "safe_mult_table_9",
    title: "\u062A\u0631\u0641\u0646\u062F \u0636\u0631\u0628 \u062F\u0631 \u06F9 \u0628\u0627 \u0627\u0646\u06AF\u0634\u062A\u0627\u0646 \u062F\u0633\u062A",
    chapterId: "multiplication_division",
    keywords: ["\u0636\u0631\u0628 \u06F9", "\u062C\u062F\u0648\u0644 \u0636\u0631\u0628 \u06F9", "\u062A\u0631\u0641\u0646\u062F \u0636\u0631\u0628 \u06F9", "\u0636\u0631\u0628 \u0646\u0647"],
    patterns: [/ضرب\s+(در\s+)?(۹|نه)/i, /جدول\s+ضرب\s+(۹|نه)/i],
    socraticResponse: `\u0636\u0631\u0628 \u06F9 \u06CC\u06A9\u06CC \u0627\u0632 \u062C\u0627\u062F\u0648\u06CC\u06CC\u200C\u062A\u0631\u06CC\u0646 \u0636\u0631\u0628\u200C\u0647\u0627\u06CC \u0631\u06CC\u0627\u0636\u06CC\u0647! \u{1FA84}\u2728
\u062F\u0648 \u062F\u0633\u062A\u062A \u0631\u0648 \u062C\u0644\u0648\u062A \u0628\u06AF\u06CC\u0631 (\u06F1\u06F0 \u062A\u0627 \u0627\u0646\u06AF\u0634\u062A).
\u0627\u06AF\u0631 \u0628\u062E\u0648\u0627\u06CC \u0628\u062F\u0648\u0646\u06CC \u06F9 \xD7 \u06F3 \u0686\u0646\u062F \u0645\u06CC\u0634\u0647:
\u0627\u0646\u06AF\u0634\u062A \u0633\u0648\u0645 \u0631\u0648 \u0627\u0632 \u0633\u0645\u062A \u0686\u067E \u0628\u062E\u0648\u0627\u0628\u0648\u0646!
\u0633\u0645\u062A \u0686\u067E \u0627\u0646\u06AF\u0634\u062A \u062E\u0645\u200C\u0634\u062F\u0647: \u06F2 \u062A\u0627 \u0627\u0646\u06AF\u0634\u062A \u0628\u0627\u0632 \u062F\u0627\u0631\u06CC (\u062F\u0647\u06AF\u0627\u0646 = \u06F2)
\u0633\u0645\u062A \u0631\u0627\u0633\u062A\u0634: \u06F7 \u062A\u0627 \u0627\u0646\u06AF\u0634\u062A \u0628\u0627\u0632 \u062F\u0627\u0631\u06CC (\u06CC\u06A9\u0627\u0646 = \u06F7)
\u06A9\u0646\u0627\u0631 \u0647\u0645 \u0628\u0630\u0627\u0631\u06CC \u0645\u06CC\u0634\u0647 \u06F2\u06F7! \u{1F389}

\u062D\u0627\u0644\u0627 \u062A\u0648 \u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646 \u0642\u0647\u0631\u0645\u0627\u0646\u0645: \u0628\u0631\u0627\u06CC \u06F9 \xD7 \u06F4\u060C \u0627\u0646\u06AF\u0634\u062A \u0686\u0647\u0627\u0631\u0645 \u0631\u0648 \u0628\u062E\u0648\u0627\u0628\u0648\u0646\u06CC\u060C \u0633\u0645\u062A \u0686\u067E \u0686\u0646\u062F \u062A\u0627 \u0627\u0646\u06AF\u0634\u062A \u0628\u0627\u0632 \u062F\u0627\u0631\u06CC\u061F \u270B\u{1F91A}`,
    guidingQuestion: "\u0648\u0642\u062A\u06CC \u0627\u0646\u06AF\u0634\u062A \u0686\u0647\u0627\u0631\u0645 \u0631\u0648 \u0645\u06CC\u200C\u062E\u0648\u0627\u0628\u0648\u0646\u06CC\u060C \u0633\u0645\u062A \u0686\u067E\u0634 \u0686\u0646\u062F \u062A\u0627 \u0627\u0646\u06AF\u0634\u062A \u0628\u0627\u0632\u0647\u061F"
  },
  {
    id: "safe_mult_table_7_8",
    title: "\u0636\u0631\u0628 \u06F7 \u0648 \u06F8",
    chapterId: "multiplication_division",
    keywords: ["\u06F7 \u0636\u0631\u0628\u062F\u0631 \u06F8", "\u0647\u0641\u062A \u0647\u0634\u062A \u062A\u0627", "\u06F7 \u0636\u0631\u0628 \u06F8", "8*7"],
    patterns: [/(۷|7)\s*(×|\*|ضربدر)\s*(۸|8)/i, /(۸|8)\s*(×|\*|ضربدر)\s*(۷|7)/i, /هفت\s+هشت\s+تا/i],
    socraticResponse: `\u0622\u0641\u0631\u06CC\u0646! \u06CC\u06A9\u06CC \u0627\u0632 \u0645\u0647\u0645\u200C\u062A\u0631\u06CC\u0646 \u0636\u0631\u0628\u200C\u0647\u0627\u06CC \u06A9\u062A\u0627\u0628 \u0633\u0648\u0645 \u0647\u0645\u06CC\u0646 \u0636\u0631\u0628\u0647: \u06F7 \xD7 \u06F8 \u{1F3AF}
\u0628\u06CC\u0627 \u0627\u0632 \u0642\u0627\u0646\u0648\u0646 \u067E\u062E\u0634\u200C\u067E\u0630\u06CC\u0631\u06CC \u06A9\u0647 \u062F\u0631 \u06A9\u0644\u0627\u0633 \u06CC\u0627\u062F \u06AF\u0631\u0641\u062A\u06CC\u0645 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u06A9\u0646\u06CC\u0645:
\u0639\u062F\u062F \u06F8 \u0631\u0648 \u0645\u06CC\u200C\u0634\u06A9\u0646\u06CC\u0645 \u0628\u0647 (\u06F5 + \u06F3).
\u062D\u0627\u0644\u0627 \u06F7 \u0631\u0648 \u062F\u0631 \u06F5 \u0636\u0631\u0628 \u06A9\u0646 \u0648 \u06F7 \u0631\u0648 \u062F\u0631 \u06F3 \u0636\u0631\u0628 \u06A9\u0646:
\u06F7 \xD7 \u06F5 \u0645\u06CC\u0634\u0647 \u06F3\u06F5
\u06F7 \xD7 \u06F3 \u0645\u06CC\u0634\u0647 \u06F2\u06F1
\u062D\u0627\u0644\u0627 \u0627\u06AF\u0631 \u06F3\u06F5 \u0648 \u06F2\u06F1 \u0631\u0648 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u06A9\u0646\u06CC\u060C \u0686\u0647 \u0639\u062F\u062F\u06CC \u0628\u0647 \u062F\u0633\u062A \u0645\u06CC\u0627\u062F \u0639\u0632\u06CC\u0632 \u062F\u0644\u0645\u061F \u06CC\u06A9\u0627\u0646 \u0628\u0627 \u06CC\u06A9\u0627\u0646\u060C \u062F\u0647\u06AF\u0627\u0646 \u0628\u0627 \u062F\u0647\u06AF\u0627\u0646! \u{1F9EE}`,
    guidingQuestion: "\u062D\u0627\u0635\u0644 \u062C\u0645\u0639 \u06F3\u06F5 + \u06F2\u06F1 \u0686\u0642\u062F\u0631 \u0645\u06CC\u0634\u0647\u061F"
  },
  {
    id: "safe_mult_table_6_7",
    title: "\u0636\u0631\u0628 \u06F6 \u0648 \u06F7",
    chapterId: "multiplication_division",
    keywords: ["\u06F6 \u0636\u0631\u0628\u062F\u0631 \u06F7", "\u0634\u0634 \u0647\u0641\u062A \u062A\u0627", "\u06F6 \u0636\u0631\u0628 \u06F7", "6*7"],
    patterns: [/(۶|6)\s*(×|\*|ضربدر)\s*(۷|7)/i, /(۷|7)\s*(×|\*|ضربدر)\s*(۶|6)/i, /شش\s+هفت\s+تا/i],
    socraticResponse: `\u0633\u0648\u0627\u0644 \u0641\u0648\u0642\u200C\u0627\u0644\u0639\u0627\u062F\u0647\u200C\u0627\u06CC \u067E\u0631\u0633\u06CC\u062F\u06CC! \u0636\u0631\u0628 \u06F6 \xD7 \u06F7 \u{1F31F}
\u0628\u06CC\u0627 \u06F6 \u062A\u0627 \u062F\u0633\u062A\u0647 \u06F7 \u062A\u0627\u06CC\u06CC \u0631\u0648 \u062A\u0635\u0648\u0631 \u06A9\u0646\u06CC\u0645.
\u0645\u0627 \u0645\u06CC\u200C\u062F\u0648\u0646\u06CC\u0645 \u06F5 \u062F\u0633\u062A\u0647 \u06F7 \u062A\u0627\u06CC\u06CC (\u06F5 \xD7 \u06F7) \u0645\u06CC\u0634\u0647 \u06F3\u06F5.
\u062D\u0627\u0644\u0627 \u0641\u0642\u0637 \u06CC\u06A9 \u062F\u0633\u062A\u0647 \u06F7 \u062A\u0627\u06CC\u06CC \u062F\u06CC\u06AF\u0647 \u0628\u0627\u06CC\u062F \u0628\u0647 \u06F3\u06F5 \u0627\u0636\u0627\u0641\u0647 \u06A9\u0646\u06CC\u0645!
\u0628\u0647 \u0646\u0638\u0631\u062A \u06F3\u06F5 \u0628\u0647 \u0627\u0636\u0627\u0641\u0647 \u06F7 \u0686\u0646\u062F \u0645\u06CC\u0634\u0647 \u0642\u0647\u0631\u0645\u0627\u0646\u0645\u061F \u{1F914}\u{1F4A1}`,
    guidingQuestion: "\u06F3\u06F5 + \u06F7 \u0686\u0646\u062F \u0645\u06CC\u0634\u0647\u061F"
  },
  // --- کسرها ---
  {
    id: "safe_fraction_concept",
    title: "\u0645\u0641\u0647\u0648\u0645 \u06A9\u0633\u0631\u060C \u0635\u0648\u0631\u062A \u0648 \u0645\u062E\u0631\u062C",
    chapterId: "fractions",
    keywords: ["\u06A9\u0633\u0631 \u0686\u06CC\u0633\u062A", "\u0635\u0648\u0631\u062A \u0648 \u0645\u062E\u0631\u062C", "\u0645\u0641\u0647\u0648\u0645 \u06A9\u0633\u0631", "\u0645\u062E\u0631\u062C \u06A9\u0633\u0631"],
    patterns: [/کسر\s+(چیست|یعنی\s+چی|چگونه)/i, /صورت\s+و\s+مخرج/i],
    socraticResponse: `\u06A9\u0633\u0631\u0647\u0627 \u06CC\u0639\u0646\u06CC \u0642\u0633\u0645\u062A\u200C\u0647\u0627\u06CC \u0645\u0633\u0627\u0648\u06CC \u0627\u0632 \u06CC\u06A9 \u0686\u06CC\u0632 \u06A9\u0627\u0645\u0644! \u{1F355}
\u062A\u0635\u0648\u0631 \u06A9\u0646 \u06CC\u06A9 \u067E\u06CC\u062A\u0632\u0627\u06CC \u06AF\u0631\u062F \u0648 \u062E\u0648\u0634\u0645\u0632\u0647 \u062F\u0627\u0631\u06CC \u06A9\u0647 \u0628\u0647 \u06F4 \u062A\u06A9\u0647 \u062F\u0642\u06CC\u0642\u0627\u064B \u0645\u0633\u0627\u0648\u06CC \u0628\u0631\u0634 \u062E\u0648\u0631\u062F\u0647:
- \u0639\u062F\u062F \u067E\u0627\u06CC\u06CC\u0646 (\u0645\u062E\u0631\u062C): \u06A9\u0644 \u062A\u06A9\u0647\u200C\u0647\u0627\u06CC \u0645\u0633\u0627\u0648\u06CC \u0631\u0648 \u0646\u0634\u0648\u0646 \u0645\u06CC\u062F\u0647 (\u0639\u062F\u062F \u06F4).
- \u0639\u062F\u062F \u0628\u0627\u0644\u0627 (\u0635\u0648\u0631\u062A): \u062A\u06A9\u0647\u200C\u0647\u0627\u06CC\u06CC \u06A9\u0647 \u0628\u0631\u062F\u0627\u0634\u062A\u06CC \u0648 \u0645\u06CC\u0644 \u06A9\u0631\u062F\u06CC (\u0645\u062B\u0644\u0627\u064B \u06F1 \u062A\u06A9\u0647).
\u067E\u0633 \u06F1/\u06F4 \u06CC\u0639\u0646\u06CC: \u06CC\u06A9 \u062A\u06A9\u0647 \u0627\u0632 \u0686\u0647\u0627\u0631 \u062A\u06A9\u0647 \u0645\u0633\u0627\u0648\u06CC! \u{1F60B}

\u062D\u0627\u0644\u0627 \u0627\u06AF\u0631 \u0627\u0632 \u0627\u06CC\u0646 \u067E\u06CC\u062A\u0632\u0627 \u06F3 \u062A\u06A9\u0647 \u0631\u0648 \u0628\u062E\u0648\u0631\u06CC\u060C \u0686\u0647 \u06A9\u0633\u0631\u06CC \u0627\u0632 \u067E\u06CC\u062A\u0632\u0627 \u062E\u0648\u0631\u062F\u0647 \u0634\u062F\u0647\u061F \u{1F355}\u2728`,
    guidingQuestion: "\u0633\u0647 \u062A\u06A9\u0647 \u0627\u0632 \u0686\u0647\u0627\u0631 \u062A\u06A9\u0647 \u0645\u0633\u0627\u0648\u06CC\u060C \u0686\u0647 \u06A9\u0633\u0631\u06CC \u0645\u06CC\u0634\u0647\u061F",
    svgDiagram: `<svg width="120" height="120" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" style="margin: 0 auto; display: block;">
      <circle cx="60" cy="60" r="50" fill="#FFF" stroke="#334155" stroke-width="2"/>
      <path d="M60,60 L60,10 A50,50 0 0,1 110,60 Z" fill="#F87171"/>
      <line x1="60" y1="10" x2="60" y2="110" stroke="#334155" stroke-width="2"/>
      <line x1="10" y1="60" x2="110" y2="60" stroke="#334155" stroke-width="2"/>
    </svg>`
  },
  {
    id: "safe_fraction_compare",
    title: "\u0645\u0642\u0627\u06CC\u0633\u0647 \u06A9\u0633\u0631\u0647\u0627 \u0628\u0627 \u0645\u062E\u0631\u062C \u0645\u0633\u0627\u0648\u06CC",
    chapterId: "fractions",
    keywords: ["\u0645\u0642\u0627\u06CC\u0633\u0647 \u06A9\u0633\u0631", "\u06A9\u062F\u0627\u0645 \u06A9\u0633\u0631 \u0628\u0632\u0631\u06AF\u062A\u0631 \u0627\u0633\u062A", "\u0645\u0642\u0627\u06CC\u0633\u0647 \u06A9\u0633\u0631\u0647\u0627"],
    patterns: [/مقایسه\s+کسر/i, /کدام\s+کسر\s+(بزرگتر|کوچکتر)/i],
    socraticResponse: `\u06CC\u06A9 \u0631\u0627\u0632 \u062E\u06CC\u0644\u06CC \u062C\u0627\u0644\u0628 \u062F\u0631 \u0645\u0642\u0627\u06CC\u0633\u0647 \u06A9\u0633\u0631\u0647\u0627 \u0648\u062C\u0648\u062F \u062F\u0627\u0631\u0647! \u{1F50D}
\u0648\u0642\u062A\u06CC \u0645\u062E\u0631\u062C \u062F\u0648 \u062A\u0627 \u06A9\u0633\u0631 \u0645\u0633\u0627\u0648\u06CC \u0628\u0627\u0634\u0647 (\u06CC\u0639\u0646\u06CC \u0647\u0631 \u062F\u0648 \u067E\u06CC\u062A\u0632\u0627 \u0628\u0647 \u062A\u0639\u062F\u0627\u062F \u062A\u06A9\u0647\u200C\u0647\u0627\u06CC \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u0634\u062F\u0646):
\u0647\u0631 \u067E\u06CC\u062A\u0632\u0627\u06CC\u06CC \u06A9\u0647 \u062A\u06A9\u0647\u200C\u0647\u0627\u06CC \u0628\u06CC\u0634\u062A\u0631\u06CC \u0627\u0632\u0634 \u0628\u0631\u062F\u0627\u0631\u06CC (\u0635\u0648\u0631\u062A\u0634 \u0628\u0632\u0631\u06AF\u062A\u0631 \u0628\u0627\u0634\u0647)\u060C \u0628\u0632\u0631\u06AF\u062A\u0631\u0647!
\u0645\u062B\u0644\u0627\u064B \u06F3 \u062A\u06A9\u0647 \u0627\u0632 \u06F5 \u062A\u06A9\u0647\u060C \u0627\u0632 \u06F1 \u062A\u06A9\u0647 \u0627\u0632 \u06F5 \u062A\u06A9\u0647 \u0628\u06CC\u0634\u062A\u0631\u0647.

\u062D\u0627\u0644\u0627 \u062A\u0648 \u0628\u06AF\u0648 \u0628\u0628\u06CC\u0646\u0645: \u0628\u06CC\u0646 \u06A9\u0633\u0631 \u06F4/\u06F6 \u0648 \u06F2/\u06F6\u060C \u06A9\u062F\u0648\u0645 \u06A9\u0633\u0631 \u0628\u0632\u0631\u06AF\u062A\u0631\u0647 \u0648 \u0686\u0631\u0627\u061F \u{1F370}\u{1F31F}`,
    guidingQuestion: "\u0628\u06CC\u0646 \u06F4/\u06F6 \u0648 \u06F2/\u06F6 \u06A9\u062F\u0627\u0645 \u0628\u0632\u0631\u06AF\u062A\u0631 \u0627\u0633\u062A\u061F"
  },
  // --- محیط و مساحت ---
  {
    id: "safe_perimeter_vs_area",
    title: "\u062A\u0641\u0627\u0648\u062A \u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A",
    chapterId: "perimeter_area",
    keywords: ["\u062A\u0641\u0627\u0648\u062A \u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A", "\u0641\u0631\u0642 \u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A", "\u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A \u0686\u06CC\u0633\u062A"],
    patterns: [/(تفاوت|فرق)\s+محیط\s+و\s+مساحت/i, /محیط\s+چیست/i, /مساحت\s+چیست/i],
    socraticResponse: `\u0627\u06CC\u0646 \u06CC\u06A9\u06CC \u0627\u0632 \u0642\u0634\u0646\u06AF\u200C\u062A\u0631\u06CC\u0646 \u062F\u0631\u0633\u200C\u0647\u0627\u06CC \u06A9\u062A\u0627\u0628 \u0633\u0648\u0645\u0647! \u{1F4D0}\u2728
\u0628\u06CC\u0627 \u0627\u06CC\u0646\u0637\u0648\u0631\u06CC \u062A\u0648\u06CC \u0630\u0647\u0646\u062A \u062A\u0635\u0648\u0631\u0634 \u06A9\u0646\u06CC:
- **\u0645\u062D\u06CC\u0637 (\u062F\u064F\u0648\u0631 \u062A\u0627 \u062F\u064F\u0648\u0631)**: \u0645\u062B\u0644 \u06A9\u0634\u06CC\u062F\u0646 \u0646\u0631\u062F\u0647 \u06CC\u0627 \u062D\u0635\u0627\u0631 \u062F\u0648\u0631 \u0628\u0627\u063A\u0686\u0647! \u06A9\u0627\u0641\u06CC\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u0647\u0645\u0647 \u0636\u0644\u0639\u200C\u0647\u0627\u06CC \u0628\u06CC\u0631\u0648\u0646\u06CC \u0631\u0648 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u06A9\u0646\u06CC.
- **\u0645\u0633\u0627\u062D\u062A (\u0633\u0637\u062D \u062F\u0627\u062E\u0644)**: \u0645\u062B\u0644 \u0641\u0631\u0634 \u0627\u0646\u062F\u0627\u062E\u062A\u0646 \u06CC\u0627 \u0686\u0645\u0646 \u06A9\u0627\u0634\u062A\u0646 \u062F\u0627\u062E\u0644 \u0628\u0627\u063A\u0686\u0647! \u0627\u0646\u062F\u0627\u0632\u0647 \u06A9\u0644 \u0633\u0637\u062D\u06CC\u0647 \u06A9\u0647 \u067E\u0648\u0634\u0627\u0646\u062F\u0647 \u0634\u062F\u0647.

\u062D\u0627\u0644\u0627 \u0641\u0631\u0636 \u06A9\u0646 \u06CC\u06A9 \u0628\u0627\u063A\u0686\u0647 \u0645\u0631\u0628\u0639\u200C\u0634\u06A9\u0644 \u062F\u0627\u0631\u06CC \u06A9\u0647 \u0647\u0631 \u0636\u0644\u0639\u0634 \u06F3 \u0645\u062A\u0631\u0647.
\u0628\u0631\u0627\u06CC \u067E\u06CC\u062F\u0627 \u06A9\u0631\u062F\u0646 \u0645\u062D\u06CC\u0637\u060C \u0628\u0627\u06CC\u062F \u062F\u0648\u0631 \u062A\u0627 \u062F\u0648\u0631\u0634 \u0631\u0648 \u062C\u0645\u0639 \u06A9\u0646\u06CC\u0645 (\u06F3 + \u06F3 + \u06F3 + \u06F3). \u0645\u062D\u06CC\u0637\u0634 \u0686\u0642\u062F\u0631 \u0645\u06CC\u0634\u0647 \u0642\u0647\u0631\u0645\u0627\u0646\u061F \u{1F3E1}\u{1F333}`,
    guidingQuestion: "\u0645\u062D\u06CC\u0637 \u0627\u06CC\u0646 \u0645\u0631\u0628\u0639 \u0628\u0627 \u0636\u0644\u0639 \u06F3 \u0645\u062A\u0631 \u0686\u0642\u062F\u0631 \u0627\u0633\u062A\u061F"
  },
  {
    id: "safe_rectangle_perimeter_area",
    title: "\u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A \u0645\u0633\u062A\u0637\u06CC\u0644",
    chapterId: "perimeter_area",
    keywords: ["\u0645\u062D\u06CC\u0637 \u0645\u0633\u062A\u0637\u06CC\u0644", "\u0645\u0633\u0627\u062D\u062A \u0645\u0633\u062A\u0637\u06CC\u0644", "\u0641\u0631\u0645\u0648\u0644 \u0645\u0633\u062A\u0637\u06CC\u0644"],
    patterns: [/محیط\s+مستطیل/i, /مساحت\s+مستطیل/i],
    socraticResponse: `\u0627\u062D\u0633\u0646\u062A! \u0645\u0633\u062A\u0637\u06CC\u0644 \u062F\u0648 \u062A\u0627 \u0637\u0648\u0644 \u0645\u0633\u0627\u0648\u06CC \u0648 \u062F\u0648 \u062A\u0627 \u0639\u0631\u0636 \u0645\u0633\u0627\u0648\u06CC \u062F\u0627\u0631\u0647 \u{1F4CF}:
\u06F1. **\u0645\u062D\u06CC\u0637 \u0645\u0633\u062A\u0637\u06CC\u0644**: (\u0637\u0648\u0644 + \u0639\u0631\u0636) \xD7 \u06F2
\u06F2. **\u0645\u0633\u0627\u062D\u062A \u0645\u0633\u062A\u0637\u06CC\u0644**: \u0637\u0648\u0644 \xD7 \u0639\u0631\u0636

\u062D\u0627\u0644\u0627 \u0641\u0631\u0636 \u06A9\u0646 \u06CC\u06A9 \u0645\u0633\u062A\u0637\u06CC\u0644 \u062F\u0627\u0631\u06CC\u0645 \u06A9\u0647 \u0637\u0648\u0644 \u0622\u0646 \u06F5 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0648 \u0639\u0631\u0636 \u0622\u0646 \u06F3 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0627\u0633\u062A:
\u0628\u0631\u0627\u06CC \u0645\u0633\u0627\u062D\u062A\u060C \u06A9\u0627\u0641\u06CC\u0647 \u06F5 \u0631\u0648 \u062F\u0631 \u06F3 \u0636\u0631\u0628 \u06A9\u0646\u06CC!
\u062D\u0627\u0635\u0644 \u06F5 \xD7 \u06F3 \u0686\u0646\u062F \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631 \u0645\u0631\u0628\u0639 \u0645\u06CC\u0634\u0647 \u0639\u0632\u06CC\u0632 \u062F\u0644\u0645\u061F \u23F9\uFE0F\u{1F31F}`,
    guidingQuestion: "\u062D\u0627\u0635\u0644 \u06F5 \xD7 \u06F3 \u0628\u0631\u0627\u06CC \u0645\u0633\u0627\u062D\u062A \u0627\u06CC\u0646 \u0645\u0633\u062A\u0637\u06CC\u0644 \u0686\u0642\u062F\u0631 \u0627\u0633\u062A\u061F"
  },
  // --- پول: تومان و ریال ---
  {
    id: "safe_money_toman_rial",
    title: "\u062A\u0628\u062F\u06CC\u0644 \u062A\u0648\u0645\u0627\u0646 \u0648 \u0631\u06CC\u0627\u0644",
    chapterId: "place_value",
    keywords: ["\u062A\u0648\u0645\u0627\u0646 \u0628\u0647 \u0631\u06CC\u0627\u0644", "\u0631\u06CC\u0627\u0644 \u0628\u0647 \u062A\u0648\u0645\u0627\u0646", "\u062A\u0628\u062F\u06CC\u0644 \u067E\u0648\u0644", "\u0686\u0646\u062F \u062A\u0648\u0645\u0627\u0646 \u0645\u06CC\u0634\u0647"],
    patterns: [/(تبدیل\s+)?(ریال\s+به\s+تومان|تومان\s+به\s+ریال)/i, /چند\s+تومان\s+(میشه|است)/i],
    socraticResponse: `\u06CC\u06A9 \u062A\u0631\u0641\u0646\u062F \u0628\u0627\u0632\u0627\u0631\u06CC \u062E\u06CC\u0644\u06CC \u0634\u06CC\u0631\u06CC\u0646 \u06CC\u0627\u062F\u062A \u0645\u06CC\u200C\u062F\u0645 \u06A9\u0647 \u0647\u06CC\u0686\u200C\u0648\u0642\u062A \u0641\u0631\u0627\u0645\u0648\u0634 \u0646\u06A9\u0646\u06CC! \u{1F4B0}\u{1FA99}
\u0642\u0627\u0646\u0648\u0646 \u0637\u0644\u0627\u06CC\u06CC \u06A9\u062A\u0627\u0628 \u0633\u0648\u0645:
\xAB\u0647\u0631 \u06F1 \u062A\u0648\u0645\u0627\u0646 \u0628\u0631\u0627\u0628\u0631 \u0628\u0627 \u06F1\u06F0 \u0631\u06CC\u0627\u0644 \u0627\u0633\u062A.\xBB
\u06CC\u0639\u0646\u06CC:
- \u0627\u0632 **\u0631\u06CC\u0627\u0644 \u0628\u0647 \u062A\u0648\u0645\u0627\u0646**: \u06CC\u06A9 \u0635\u0641\u0631 \u0627\u0632 \u062C\u0644\u0648\u06CC \u0639\u062F\u062F \u0628\u0631\u0645\u06CC\u200C\u062F\u0627\u0631\u06CC\u0645! (\u062A\u0642\u0633\u06CC\u0645 \u0628\u0631 \u06F1\u06F0)
  \u0645\u062B\u0627\u0644: \u06F7\u06F0,\u06F0\u06F0\u06F0 \u0631\u06CC\u0627\u0644 = \u06F7,\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646
- \u0627\u0632 **\u062A\u0648\u0645\u0627\u0646 \u0628\u0647 \u0631\u06CC\u0627\u0644**: \u06CC\u06A9 \u0635\u0641\u0631 \u0628\u0647 \u062C\u0644\u0648\u06CC \u0639\u062F\u062F \u0627\u0636\u0627\u0641\u0647 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645! (\u0636\u0631\u0628\u062F\u0631 \u06F1\u06F0)

\u062D\u0627\u0644\u0627 \u0628\u0647 \u0645\u0646 \u0628\u06AF\u0648: \u06CC\u06A9 \u062E\u0648\u0631\u0627\u06A9\u06CC \u062E\u0648\u0634\u0645\u0632\u0647 \u06A9\u0647 \u0642\u06CC\u0645\u062A\u0634 \u06F4\u06F0,\u06F0\u06F0\u06F0 \u0631\u06CC\u0627\u0644 \u0647\u0633\u062A\u060C \u0686\u0646\u062F \u062A\u0648\u0645\u0627\u0646 \u0645\u06CC\u0634\u0647\u061F \u0641\u0642\u0637 \u06A9\u0627\u0641\u06CC\u0647 \u06CC\u06A9 \u0635\u0641\u0631\u0634 \u0631\u0648 \u062D\u0630\u0641 \u06A9\u0646\u06CC! \u{1F36C}\u{1F4B5}`,
    guidingQuestion: "\u06F4\u06F0,\u06F0\u06F0\u06F0 \u0631\u06CC\u0627\u0644 \u0686\u0646\u062F \u062A\u0648\u0645\u0627\u0646 \u0645\u06CC\u200C\u0634\u0648\u062F\u061F"
  },
  // --- ارزش مکانی و تقریب ---
  {
    id: "safe_place_value_table",
    title: "\u062C\u062F\u0648\u0644 \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC \u06F4 \u0631\u0642\u0645\u06CC",
    chapterId: "place_value",
    keywords: ["\u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC", "\u062C\u062F\u0648\u0644 \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC", "\u0647\u0632\u0627\u0631\u06AF\u0627\u0646", "\u0635\u062F\u06AF\u0627\u0646 \u062F\u0647\u06AF\u0627\u0646 \u06CC\u06A9\u0627\u0646"],
    patterns: [/جدول\s+ارزش\s+مکانی/i, /ارزش\s+مکانی/i],
    socraticResponse: `\u062C\u062F\u0648\u0644 \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC \u0645\u062B\u0644 \u06CC\u06A9 \u0622\u067E\u0627\u0631\u062A\u0645\u0627\u0646 \u06F4 \u0637\u0628\u0642\u0647 \u0627\u0633\u062A! \u{1F3E2}
\u0627\u0632 \u0631\u0627\u0633\u062A \u0628\u0647 \u0686\u067E:
\u0637\u0628\u0642\u0647 \u0627\u0648\u0644: **\u06CC\u06A9\u0627\u0646**
\u0637\u0628\u0642\u0647 \u062F\u0648\u0645: **\u062F\u0647\u06AF\u0627\u0646**
\u0637\u0628\u0642\u0647 \u0633\u0648\u0645: **\u0635\u062F\u06AF\u0627\u0646**
\u0637\u0628\u0642\u0647 \u0686\u0647\u0627\u0631\u0645: **\u0647\u0632\u0627\u0631\u06AF\u0627\u0646** (\u0645\u0647\u0645\u0627\u0646 \u062C\u062F\u06CC\u062F \u067E\u0627\u06CC\u0647 \u0633\u0648\u0645!)

\u0645\u062B\u0644\u0627\u064B \u062F\u0631 \u0639\u062F\u062F \u06F3,\u06F4\u06F2\u06F5:
\u0631\u0642\u0645 \u06F3 \u062F\u0631 \u062E\u0627\u0646\u0647 \u0647\u0632\u0627\u0631\u06AF\u0627\u0646 \u0627\u0633\u062A \u0648 \u0627\u0631\u0632\u0634 \u0622\u0646 \u06F3,\u06F0\u06F0\u06F0 \u0627\u0633\u062A.
\u062D\u0627\u0644\u0627 \u062A\u0648 \u0628\u06AF\u0648: \u0631\u0642\u0645 \u06F4 \u062F\u0631 \u0627\u06CC\u0646 \u0639\u062F\u062F \u062F\u0631 \u06A9\u062F\u0627\u0645 \u062E\u0627\u0646\u0647 \u0646\u0634\u0633\u062A\u0647 \u0648 \u0627\u0631\u0632\u0634\u0634 \u0686\u0642\u062F\u0631\u0647\u061F \u{1F31F}\u{1F9EE}`,
    guidingQuestion: "\u062F\u0631 \u0639\u062F\u062F \u06F3,\u06F4\u06F2\u06F5 \u0631\u0642\u0645 \u06F4 \u062F\u0631 \u0686\u0647 \u0645\u0631\u062A\u0628\u0647\u200C\u0627\u06CC \u0642\u0631\u0627\u0631 \u062F\u0627\u0631\u062F\u061F"
  },
  {
    id: "safe_rounding_concept",
    title: "\u062A\u0642\u0631\u06CC\u0628 \u0648 \u06AF\u0631\u062F \u06A9\u0631\u062F\u0646 \u0627\u0639\u062F\u0627\u062F",
    chapterId: "place_value",
    keywords: ["\u062A\u0642\u0631\u06CC\u0628", "\u062A\u0642\u0631\u06CC\u0628 \u0632\u062F\u0646", "\u06AF\u0631\u062F \u06A9\u0631\u062F\u0646", "\u0646\u0632\u062F\u06CC\u06A9\u062A\u0631\u06CC\u0646 \u062F\u0647\u06AF\u0627\u0646"],
    patterns: [/تقریب\s+(زدن|چیست)/i, /نزدیکترین\s+(دهگان|صدگان)/i],
    socraticResponse: `\u062A\u0642\u0631\u06CC\u0628 \u0632\u062F\u0646 \u06CC\u0639\u0646\u06CC \u062A\u062E\u0645\u06CC\u0646 \u0632\u062F\u0646 \u0648 \u067E\u06CC\u062F\u0627 \u06A9\u0631\u062F\u0646 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631\u06CC\u0646 \u0639\u062F\u062F \u0631\u064F\u0646\u062F! \u{1F3AF}
\u0641\u0631\u0636 \u06A9\u0646 \u0631\u0648\u06CC \u06CC\u06A9 \u067E\u0644 \u0648\u0627\u0633\u062A\u0627\u062F\u06CC \u06A9\u0647 \u0627\u0632 \u06F2\u06F0 \u062A\u0627 \u06F3\u06F0 \u0633\u0627\u062E\u062A\u0647 \u0634\u062F\u0647 \u0648 \u062A\u0648 \u0631\u0648\u06CC \u067E\u0644\u0647 \u06F2\u06F7 \u0647\u0633\u062A\u06CC:
\u0622\u06CC\u0627 \u0628\u0647 \u06F2\u06F0 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631\u06CC \u06CC\u0627 \u0628\u0647 \u06F3\u06F0\u061F
\u0645\u0639\u0644\u0648\u0645\u0647\u060C \u0628\u0647 \u06F3\u06F0 \u062E\u06CC\u0644\u06CC \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631\u06CC!
\u0642\u0627\u0646\u0648\u0646 \u06A9\u062A\u0627\u0628 \u0633\u0648\u0645: \u0627\u06AF\u0631 \u0631\u0642\u0645 \u0628\u0639\u062F\u06CC \u06F5 \u06CC\u0627 \u0628\u06CC\u0634\u062A\u0631 \u0628\u0648\u062F \u0628\u0647 \u062C\u0644\u0648 \u0645\u06CC\u200C\u0631\u06CC\u0645\u060C \u0627\u06AF\u0631 \u06A9\u0645\u062A\u0631 \u0627\u0632 \u06F5 \u0628\u0648\u062F \u0628\u0647 \u0639\u0642\u0628 \u0628\u0631\u0645\u06CC\u200C\u06AF\u0631\u062F\u06CC\u0645.

\u062D\u0627\u0644\u0627 \u0628\u06AF\u0648: \u0639\u062F\u062F \u06F4\u06F3 \u0628\u0647 \u06F4\u06F0 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631\u0647 \u06CC\u0627 \u06F5\u06F0\u061F \u{1F914}\u{1F6B6}\u200D\u2642\uFE0F`,
    guidingQuestion: "\u0639\u062F\u062F \u06F4\u06F3 \u0628\u0647 \u06A9\u062F\u0627\u0645 \u062F\u0647\u06AF\u0627\u0646 \u0646\u0632\u062F\u06CC\u06A9\u200C\u062A\u0631 \u0627\u0633\u062A\u061F"
  },
  // --- ساعت و زمان ---
  {
    id: "safe_clock_reading",
    title: "\u062E\u0648\u0627\u0646\u062F\u0646 \u0633\u0627\u0639\u062A \u0648 \u062F\u0642\u06CC\u0642\u0647",
    chapterId: "patterns",
    keywords: ["\u0633\u0627\u0639\u062A \u062E\u0648\u0627\u0646\u06CC", "\u062E\u0648\u0627\u0646\u062F\u0646 \u0633\u0627\u0639\u062A", "\u0639\u0642\u0631\u0628\u0647 \u0633\u0627\u0639\u062A", "\u0631\u0628\u0639 \u0648 \u0646\u06CC\u0645"],
    patterns: [/خواندن\s+ساعت/i, /ساعت\s+چگونه\s+خوانده\s+می/i, /ربع\s+و\s+نیم/i],
    socraticResponse: `\u0633\u0627\u0639\u062A\u200C\u062E\u0648\u0627\u0646\u06CC \u0628\u0627 \u062F\u0648 \u062A\u0627 \u0639\u0642\u0631\u0628\u0647 \u062F\u0648\u0633\u062A\u200C\u062F\u0627\u0634\u062A\u0646\u06CC \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u0634\u0647! \u23F0\u2728
- \u0639\u0642\u0631\u0628\u0647 \u06A9\u0648\u0686\u0648\u0644\u0648: \u0633\u0627\u0639\u062A\u200C\u0634\u0645\u0627\u0631 \u0627\u0633\u062A (\u0633\u0627\u0639\u062A \u0631\u0648 \u0645\u06CC\u06AF\u0647).
- \u0639\u0642\u0631\u0628\u0647 \u0628\u0632\u0631\u06AF: \u062F\u0642\u06CC\u0642\u0647\u200C\u0634\u0645\u0627\u0631 \u0627\u0633\u062A (\u0641\u0627\u0635\u0644\u0647 \u0628\u06CC\u0646 \u0647\u0631 \u062F\u0648 \u0639\u062F\u062F \u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0627\u0633\u062A\u061B \u067E\u0633 \u0628\u0627 \u062C\u062F\u0648\u0644 \u0636\u0631\u0628 \u06F5 \u0645\u06CC\u200C\u0634\u0645\u0627\u0631\u06CC\u0645!)
\u06CC\u0627\u062F\u062A \u0628\u0627\u0634\u0647:
\u0639\u062F\u062F \u06F3 \u06CC\u0639\u0646\u06CC \u06F1\u06F5 \u062F\u0642\u06CC\u0642\u0647 (\u06CC\u06A9 \u0631\u0628\u0639)
\u0639\u062F\u062F \u06F6 \u06CC\u0639\u0646\u06CC \u06F3\u06F0 \u062F\u0642\u06CC\u0642\u0647 (\u0646\u06CC\u0645)

\u062D\u0627\u0644\u0627 \u0628\u0647 \u0627\u06CC\u0646 \u0634\u06A9\u0644 \u0646\u06AF\u0627\u0647 \u06A9\u0646: \u0639\u0642\u0631\u0628\u0647 \u06A9\u0648\u0686\u06A9 \u0627\u0632 \u06F4 \u06AF\u0630\u0634\u062A\u0647 \u0648 \u0639\u0642\u0631\u0628\u0647 \u0628\u0632\u0631\u06AF \u0631\u0648\u06CC \u0639\u062F\u062F \u06F3 \u0627\u06CC\u0633\u062A\u0627\u062F\u0647. \u0633\u0627\u0639\u062A \u0686\u0646\u062F\u0647 \u0642\u0647\u0631\u0645\u0627\u0646\u061F \u{1F552}\u2728`,
    guidingQuestion: "\u0648\u0642\u062A\u06CC \u0639\u0642\u0631\u0628\u0647 \u0628\u0632\u0631\u06AF \u0631\u0648\u06CC \u06F3 \u0628\u0627\u0634\u0647\u060C \u0686\u0646\u062F \u062F\u0642\u06CC\u0642\u0647 \u06AF\u0630\u0634\u062A\u0647\u061F",
    svgDiagram: `<svg width="120" height="120" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" style="margin: 0 auto; display: block;">
      <circle cx="60" cy="60" r="50" fill="#FEF3C7" stroke="#D97706" stroke-width="3"/>
      <line x1="60" y1="60" x2="80" y2="70" stroke="#1E293B" stroke-width="3" stroke-linecap="round"/>
      <line x1="60" y1="60" x2="95" y2="60" stroke="#DC2626" stroke-width="2" stroke-linecap="round"/>
      <circle cx="60" cy="60" r="4" fill="#1E293B"/>
      <text x="55" y="24" font-size="12" font-weight="bold" fill="#1E293B">\u06F1\u06F2</text>
      <text x="98" y="64" font-size="12" font-weight="bold" fill="#1E293B">\u06F3</text>
      <text x="57" y="104" font-size="12" font-weight="bold" fill="#1E293B">\u06F6</text>
      <text x="14" y="64" font-size="12" font-weight="bold" fill="#1E293B">\u06F9</text>
    </svg>`
  },
  // --- چوب خط و آمار ---
  {
    id: "safe_tally_marks",
    title: "\u0686\u0648\u0628\u200C\u062E\u0637 \u0648 \u062C\u062F\u0648\u0644 \u062F\u0627\u062F\u0647\u200C\u0647\u0627",
    chapterId: "statistics",
    keywords: ["\u0686\u0648\u0628 \u062E\u0637", "\u0686\u0648\u0628\u200C\u062E\u0637", "\u0622\u0645\u0627\u0631 \u0633\u0648\u0645", "\u0646\u0645\u0648\u062F\u0627\u0631 \u0633\u062A\u0648\u0646\u06CC"],
    patterns: [/چوب[\s-]*خط/i, /نمودار\s+ستونی/i],
    socraticResponse: `\u0686\u0648\u0628\u200C\u062E\u0637 \u06CC\u06A9 \u0627\u0628\u0632\u0627\u0631 \u0641\u0648\u0642\u200C\u0627\u0644\u0639\u0627\u062F\u0647 \u0628\u0631\u0627\u06CC \u0634\u0645\u0627\u0631\u0634 \u0633\u0631\u06CC\u0639 \u0648 \u0628\u062F\u0648\u0646 \u0627\u0634\u062A\u0628\u0627\u0647\u0647! \u{1F4CA}\u270F\uFE0F
\u0686\u0647\u0627\u0631 \u062A\u0627 \u062E\u0637 \u0639\u0645\u0648\u062F\u06CC \u0645\u06CC\u200C\u06A9\u0634\u06CC\u0645: ||||
\u0648 \u062E\u0637 \u067E\u0646\u062C\u0645 \u0631\u0648 \u0628\u0647 \u0635\u0648\u0631\u062A \u06A9\u062C \u0627\u0632 \u0631\u0648\u06CC \u0627\u0648\u0646\u200C\u0647\u0627 \u0631\u062F \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645: \u534C
\u0627\u06CC\u0646 \u06CC\u06A9 \u0628\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC \u0634\u062F!
\u062D\u0627\u0644\u0627 \u0647\u0631 \u0648\u0642\u062A \u0628\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u06F5\u062A\u0627\u06CC\u06CC \u062F\u06CC\u062F\u06CC\u0645\u060C \u06F5 \u062A\u0627 \u06F5 \u062A\u0627 \u0645\u06CC\u200C\u0634\u0645\u0627\u0631\u06CC\u0645: \u06F5\u060C \u06F1\u06F0\u060C \u06F1\u06F5...

\u0627\u06AF\u0631 \u06F3 \u062A\u0627 \u0628\u0633\u062A\u0647 \u06F5\u062A\u0627\u06CC\u06CC \u0686\u0648\u0628\u200C\u062E\u0637 \u0648 \u06F2 \u062A\u0627 \u062E\u0637 \u062A\u06A9\u06CC \u062F\u0627\u0634\u062A\u0647 \u0628\u0627\u0634\u06CC\u0645\u060C \u06A9\u0644\u0627\u064B \u0686\u0646\u062F \u062A\u0627 \u0645\u06CC\u0634\u0647 \u0639\u0632\u06CC\u0632 \u062F\u0644\u0645\u061F \u{1F590}\uFE0F\u{1F590}\uFE0F\u{1F590}\uFE0F\u270C\uFE0F`,
    guidingQuestion: "\u06F3 \u0628\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC \u0628\u0647 \u0627\u0636\u0627\u0641\u0647 \u06F2 \u062A\u0627 \u0686\u0648\u0628 \u062E\u0637 \u062A\u06A9\u06CC \u0686\u0642\u062F\u0631 \u0645\u06CC\u0634\u0647\u061F"
  },
  // --- مکالمه دوستانه و مرزهای ایمنی ---
  {
    id: "safe_greeting",
    title: "\u0633\u0644\u0627\u0645 \u0648 \u0627\u062D\u0648\u0627\u0644\u067E\u0631\u0633\u06CC \u062F\u0648\u0633\u062A\u0627\u0646\u0647",
    keywords: ["\u0633\u0644\u0627\u0645", "\u062F\u0631\u0648\u062F", "\u0635\u0628\u062D \u0628\u062E\u06CC\u0631", "\u062E\u0648\u0628\u06CC", "\u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627 \u06A9\u06CC\u0633\u062A\u06CC"],
    patterns: [/^(سلام|درود|صبح\s+بخیر|عصر\s+بخیر|الو)/i, /حالت\s+چطوره/i],
    socraticResponse: `\u0633\u0644\u0627\u0645 \u0628\u0647 \u0631\u0648\u06CC \u0645\u0627\u0647\u062A \u0642\u0647\u0631\u0645\u0627\u0646 \u067E\u0631\u0627\u0646\u0631\u0698\u06CC! \u{1F31F}\u{1F989}
\u0645\u0646 \xAB\u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627\xBB \u0647\u0633\u062A\u0645\u061B \u062F\u0648\u0633\u062A \u0648 \u0645\u0639\u0644\u0645 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u062A\u0648.
\u062E\u06CC\u0644\u06CC \u062E\u0648\u0634\u062D\u0627\u0644\u0645 \u06A9\u0647 \u0627\u0648\u0645\u062F\u06CC \u062A\u0627 \u0628\u0627 \u0647\u0645 \u062A\u0645\u0631\u06CC\u0646 \u06A9\u0646\u06CC\u0645 \u0648 \u0628\u0627\u0647\u0648\u0634\u200C\u062A\u0631 \u0628\u0634\u06CC\u0645!
\u0627\u0645\u0631\u0648\u0632 \u0645\u06CC\u200C\u062E\u0648\u0627\u06CC \u0631\u0648\u06CC \u0686\u0647 \u062F\u0631\u0633\u06CC \u062A\u0645\u0631\u06CC\u0646 \u06A9\u0646\u06CC\u0645\u061F \u0636\u0631\u0628\u060C \u06A9\u0633\u0631\u060C \u0633\u0627\u0639\u062A \u06CC\u0627 \u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A\u061F \u{1F388}\u2728`,
    guidingQuestion: "\u062F\u0648\u0633\u062A \u062F\u0627\u0631\u06CC \u0628\u0627 \u0686\u0647 \u0645\u0628\u062D\u062B\u06CC \u0634\u0631\u0648\u0639 \u06A9\u0646\u06CC\u0645\u061F"
  },
  {
    id: "safe_off_topic",
    title: "\u067E\u0627\u0633\u062E \u0628\u0647 \u0633\u0648\u0627\u0644\u0627\u062A \u0646\u0627\u0645\u0631\u0628\u0648\u0637 \u0628\u0647 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645",
    keywords: ["\u0628\u0627\u0632\u06CC", "\u0641\u0648\u062A\u0628\u0627\u0644", "\u0645\u0627\u06CC\u0646\u06A9\u0631\u0627\u0641\u062A", "\u0641\u06CC\u0644\u0645", "\u0633\u06CC\u0627\u0633\u062A", "\u0622\u0647\u0646\u06AF"],
    patterns: [/ماینکرافت|روبلاکس|پابجی|جی\s*تی\s*ای|فیلم|آهنگ|اخبار|سیاست/i],
    socraticResponse: `\u0639\u0632\u06CC\u0632 \u0645\u0647\u0631\u0628\u0627\u0646\u0645! \u0627\u06CC\u0646 \u0645\u0648\u0636\u0648\u0639\u0627\u062A \u062E\u06CC\u0644\u06CC \u062C\u0627\u0644\u0628\u0646\u060C \u0627\u0645\u0627 \u062A\u062E\u0635\u0635 \u0648 \u0639\u0644\u0627\u0642\u0647 \u0627\u0635\u0644\u06CC \u0645\u0646 \u0641\u0642\u0637 \u0648 \u0641\u0642\u0637 \xAB\u0631\u06CC\u0627\u0636\u06CC \u0634\u06CC\u0631\u06CC\u0646 \u067E\u0627\u06CC\u0647 \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646\xBB \u0627\u0633\u062A! \u{1F3EB}\u2728
\u0628\u06CC\u0627 \u0648\u0642\u062A\u0645\u0648\u0646 \u0631\u0648 \u0647\u062F\u0631 \u0646\u062F\u06CC\u0645 \u0648 \u0628\u0627 \u0647\u0645 \u06CC\u06A9 \u0645\u0639\u0645\u0627\u06CC \u0631\u06CC\u0627\u0636\u06CC \u062C\u0630\u0627\u0628 \u062D\u0644 \u06A9\u0646\u06CC\u0645 \u062A\u0627 \u062F\u0631 \u0645\u062F\u0631\u0633\u0647 \u0647\u0645\u06CC\u0634\u0647 \u0634\u0627\u06AF\u0631\u062F \u0627\u0648\u0644 \u0628\u0627\u0634\u06CC.
\u0646\u0638\u0631\u062A \u062F\u0631\u0628\u0627\u0631\u0647 \u06CC\u06A9 \u0628\u0627\u0632\u06CC \u0636\u0631\u0628 \u06CC\u0627 \u06A9\u0633\u0631 \u0647\u06CC\u062C\u0627\u0646\u200C\u0627\u0646\u06AF\u06CC\u0632 \u0686\u06CC\u0647\u061F \u{1F3AF}\u{1F989}`,
    guidingQuestion: "\u0645\u0648\u0627\u0641\u0642\u06CC \u0628\u0631\u06CC\u0645 \u0633\u0631\u0627\u063A \u06CC\u06A9 \u062A\u0645\u0631\u06CC\u0646 \u0631\u06CC\u0627\u0636\u06CC \u0628\u0627\u062D\u0627\u0644\u061F"
  }
];
function findVerifiedSafeResponse(userInput) {
  if (!userInput) return null;
  const cleanInput = userInput.trim().toLowerCase();
  for (const item of SAFE_VERIFIED_RESPONSES) {
    for (const pattern of item.patterns) {
      if (pattern.test(cleanInput)) {
        return item;
      }
    }
  }
  for (const item of SAFE_VERIFIED_RESPONSES) {
    const matched = item.keywords.some((kw) => cleanInput.includes(kw.toLowerCase()));
    if (matched) {
      return item;
    }
  }
  return null;
}
var UPPER_GRADE_BANNED_TERMS = /(?:عدد\s+منفی|اعداد\s+منفی|اعشاری|درصد|جذر|مختصات\s+دکارتی|رادیکال|انتگرال|توزیع‌پذیری)/;
function sanitizeSvgBlock(svg) {
  return svg.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(/javascript:/gi, "");
}
function extractSimplePromptAnswer(prompt) {
  if (!prompt) return null;
  const eng = toEnglishDigits(prompt).trim();
  const m = eng.match(/^\D*(\d{1,4})\s*([\+\-\−\×\*÷\/]|ضربدر|تقسیم\s*بر|به\s*اضافه|منهای)\s*(\d{1,4})\D*$/);
  if (!m) return null;
  const a = parseInt(m[1], 10);
  const op = m[2].trim();
  const b = parseInt(m[3], 10);
  if (op === "+" || op === "\u0628\u0647 \u0627\u0636\u0627\u0641\u0647") return a + b;
  if (op === "-" || op === "\u2212" || op === "\u0645\u0646\u0647\u0627\u06CC") return a - b;
  if (op === "\xD7" || op === "*" || op === "\u0636\u0631\u0628\u062F\u0631") return a * b;
  if ((op === "\xF7" || op === "/" || op === "\u062A\u0642\u0633\u06CC\u0645 \u0628\u0631") && b !== 0 && a % b === 0) return a / b;
  return null;
}
function validateAndCorrectTutorResponse(rawText, ctx = {}) {
  const issues = [];
  const userTurns = ctx.userTurns ?? 1;
  const isEarlyTurn = userTurns <= 2 && !ctx.allowFinalConfirmation;
  if (!rawText || !rawText.trim()) {
    return {
      isValid: false,
      cleanText: "\u0633\u0644\u0627\u0645 \u0642\u0647\u0631\u0645\u0627\u0646 \u0645\u0646! \u{1F31F} \u0635\u062F\u0627\u06CC \u0645\u0647\u0631\u0628\u0648\u0646\u062A \u0631\u0648 \u0634\u0646\u06CC\u062F\u0645\u060C \u0627\u0645\u0627 \u06CC\u06A9 \u0644\u062D\u0638\u0647 \u0627\u06CC\u0646\u062A\u0631\u0646\u062A \u0636\u0639\u06CC\u0641 \u0634\u062F! \u0645\u06CC\u200C\u062A\u0648\u0646\u06CC \u062F\u0648\u0628\u0627\u0631\u0647 \u0633\u0648\u0627\u0644\u062A \u0631\u0648 \u0628\u067E\u0631\u0633\u06CC \u062A\u0627 \u0628\u0627 \u0647\u0645 \u06AF\u0627\u0645\u200C\u0628\u0647\u200C\u06AF\u0627\u0645 \u062D\u0644\u0634 \u06A9\u0646\u06CC\u0645\u061F \u{1F989}\u2728",
      corrected: true,
      issues: [{
        type: "direct_answer_leak",
        expression: "\u067E\u0627\u0633\u062E \u062E\u0627\u0644\u06CC \u06CC\u0627 \u0646\u0627\u0645\u0639\u062A\u0628\u0631",
        correctionText: "\u0641\u0627\u0644\u200C\u0628\u06A9 \u0627\u0645\u0646 \u0648 \u0645\u0647\u0631\u0628\u0627\u0646 \u06A9\u0648\u062F\u06A9\u0627\u0646\u0647"
      }]
    };
  }
  let corrected = false;
  let working = rawText.replace(/\[CHECK\][\s\S]*?\[\/CHECK\]/gi, () => {
    corrected = true;
    return "";
  }).trim();
  if (!working) {
    return {
      isValid: false,
      cleanText: "\u0622\u0641\u0631\u06CC\u0646 \u0642\u0647\u0631\u0645\u0627\u0646! \u{1F31F} \u0628\u06CC\u0627 \u0627\u06CC\u0646 \u062A\u0645\u0631\u06CC\u0646 \u0631\u0648 \u0642\u062F\u0645\u200C\u0628\u0647\u200C\u06AF\u0627\u0645 \u0628\u0627 \u0647\u0645 \u0628\u0634\u0645\u0627\u0631\u06CC\u0645. \u0628\u0647 \u0646\u0638\u0631\u062A \u0642\u062F\u0645 \u0627\u0648\u0644\u0634 \u0686\u06CC\u0647\u061F \u{1F989}",
      corrected: true,
      issues: [{
        type: "direct_answer_leak",
        expression: "\u067E\u0627\u0633\u062E \u062E\u0627\u0644\u06CC \u067E\u0633 \u0627\u0632 \u067E\u0627\u06A9\u200C\u0633\u0627\u0632\u06CC \u0628\u0631\u0686\u0633\u0628 \u062F\u0627\u062E\u0644\u06CC",
        correctionText: "\u0641\u0627\u0644\u200C\u0628\u06A9 \u0633\u0642\u0631\u0627\u0637\u06CC \u0627\u0645\u0646"
      }]
    };
  }
  const svgRegex = /<svg[\s\S]*?<\/svg>/gi;
  const svgs = [];
  working = working.replace(svgRegex, (match) => {
    const safeSvg = sanitizeSvgBlock(match);
    if (safeSvg !== match) corrected = true;
    svgs.push(safeSvg);
    const alphaCode = String(svgs.length - 1).replace(/\d/g, (d) => String.fromCharCode(65 + Number(d)));
    return `___SVG_PLACEHOLDER_${alphaCode}___`;
  });
  if (/[0-9٠-٩]/.test(working)) {
    issues.push({
      type: "english_digits",
      expression: "\u0627\u0631\u0642\u0627\u0645 \u063A\u06CC\u0631\u0641\u0627\u0631\u0633\u06CC \u062F\u0631 \u067E\u0627\u0633\u062E \u0645\u062F\u0644",
      correctionText: "\u062A\u0628\u062F\u06CC\u0644 \u062E\u0648\u062F\u06A9\u0627\u0631 \u0628\u0647 \u0627\u0631\u0642\u0627\u0645 \u0632\u06CC\u0628\u0627\u06CC \u0641\u0627\u0631\u0633\u06CC"
    });
    working = toPersianDigits(toEnglishDigits(working));
    corrected = true;
  }
  const perimRegex = /\(\s*([۰-۹]+)\s*\+\s*([۰-۹]+)\s*\)\s*[×\*]\s*۲\s*(=|مساوی\s*با|برابر\s*است\s*با|میشه|می‌شود)\s*([۰-۹]+)/g;
  working = working.replace(perimRegex, (full, aStr, bStr, eqWord, givenStr) => {
    const a = parseInt(toEnglishDigits(aStr), 10);
    const b = parseInt(toEnglishDigits(bStr), 10);
    const given = parseInt(toEnglishDigits(givenStr), 10);
    const expected = (a + b) * 2;
    if (expected !== given) {
      corrected = true;
      const replacement = `(${aStr} + ${bStr}) \xD7 \u06F2 ${eqWord} ${toPersianDigits(expected)}`;
      issues.push({
        type: "arithmetic_error",
        expression: full,
        foundValue: given,
        expectedValue: expected,
        correctionText: replacement
      });
      return replacement;
    }
    return full;
  });
  const tripleAddRegex = /([۰-۹]+)\s*\+\s*([۰-۹]+)\s*\+\s*([۰-۹]+)\s*(=|مساوی\s*با|برابر\s*است\s*با|میشه|می‌شود)\s*([۰-۹]+)/g;
  working = working.replace(tripleAddRegex, (full, s1, s2, s3, eqWord, sGiven) => {
    const n1 = parseInt(toEnglishDigits(s1), 10);
    const n2 = parseInt(toEnglishDigits(s2), 10);
    const n3 = parseInt(toEnglishDigits(s3), 10);
    const given = parseInt(toEnglishDigits(sGiven), 10);
    const expected = n1 + n2 + n3;
    if (expected !== given) {
      corrected = true;
      const replacement = `${s1} + ${s2} + ${s3} ${eqWord} ${toPersianDigits(expected)}`;
      issues.push({
        type: "arithmetic_error",
        expression: full,
        foundValue: given,
        expectedValue: expected,
        correctionText: replacement
      });
      return replacement;
    }
    return full;
  });
  const mathEqRegex = /([۰-۹]+)\s*([\+\-\−×\*÷\/])\s*([۰-۹]+)\s*(=|برابر\s+است\s+با|مساوی\s+با|میشه|می‌شود)\s*([۰-۹]+)/g;
  working = working.replace(mathEqRegex, (full, s1, op, s2, eqWord, sGiven, offset) => {
    const prefix = working.slice(0, offset);
    if (/[\+\-\−×\*÷\/]\s*$/.test(prefix)) {
      return full;
    }
    const n1 = parseInt(toEnglishDigits(s1), 10);
    const n2 = parseInt(toEnglishDigits(s2), 10);
    const given = parseInt(toEnglishDigits(sGiven), 10);
    let calculated = null;
    if (op === "+") calculated = n1 + n2;
    else if (op === "-" || op === "\u2212") calculated = n1 - n2;
    else if (op === "\xD7" || op === "*") calculated = n1 * n2;
    else if (op === "\xF7" || op === "/") {
      if (n2 !== 0 && n1 % n2 === 0) calculated = n1 / n2;
    }
    if (calculated !== null && calculated !== given) {
      corrected = true;
      const replacement = `${s1} ${op} ${s2} ${eqWord} ${toPersianDigits(calculated)}`;
      issues.push({
        type: "arithmetic_error",
        expression: full,
        foundValue: given,
        expectedValue: calculated,
        correctionText: `${s1} ${op} ${s2} = ${toPersianDigits(calculated)}`
      });
      return replacement;
    }
    return full;
  });
  const tomanToRialRegex = /([۰-۹]+)\s*تومان\s*(=|مساوی\s*با|برابر\s*است\s*با|میشه|می‌شود)\s*([۰-۹]+)\s*ریال/g;
  working = working.replace(tomanToRialRegex, (full, sToman, eqWord, sRial) => {
    const toman = parseInt(toEnglishDigits(sToman), 10);
    const givenRial = parseInt(toEnglishDigits(sRial), 10);
    const expectedRial = toman * 10;
    if (givenRial !== expectedRial) {
      corrected = true;
      const replacement = `${sToman} \u062A\u0648\u0645\u0627\u0646 ${eqWord} ${toPersianDigits(expectedRial)} \u0631\u06CC\u0627\u0644`;
      issues.push({
        type: "unit_error",
        expression: full,
        foundValue: givenRial,
        expectedValue: expectedRial,
        correctionText: replacement
      });
      return replacement;
    }
    return full;
  });
  const rialToTomanRegex = /([۰-۹]+)\s*ریال\s*(=|مساوی\s*با|برابر\s*است\s*با|میشه|می‌شود)\s*([۰-۹]+)\s*تومان/g;
  working = working.replace(rialToTomanRegex, (full, sRial, eqWord, sToman) => {
    const rial = parseInt(toEnglishDigits(sRial), 10);
    const givenToman = parseInt(toEnglishDigits(sToman), 10);
    if (rial % 10 === 0 && givenToman !== rial / 10) {
      const expectedToman = rial / 10;
      corrected = true;
      const replacement = `${sRial} \u0631\u06CC\u0627\u0644 ${eqWord} ${toPersianDigits(expectedToman)} \u062A\u0648\u0645\u0627\u0646`;
      issues.push({
        type: "unit_error",
        expression: full,
        foundValue: givenToman,
        expectedValue: expectedToman,
        correctionText: replacement
      });
      return replacement;
    }
    return full;
  });
  const meterToCmRegex = /([۰-۹]+)\s*متر\s*(=|مساوی\s*با|برابر\s*است\s*با|میشه|می‌شود)\s*([۰-۹]+)\s*سانتی[\s‌]*متر/g;
  working = working.replace(meterToCmRegex, (full, sMeter, eqWord, sCm) => {
    const meter = parseInt(toEnglishDigits(sMeter), 10);
    const givenCm = parseInt(toEnglishDigits(sCm), 10);
    const expectedCm = meter * 100;
    if (givenCm !== expectedCm) {
      corrected = true;
      const replacement = `${sMeter} \u0645\u062A\u0631 ${eqWord} ${toPersianDigits(expectedCm)} \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631`;
      issues.push({
        type: "unit_error",
        expression: full,
        foundValue: givenCm,
        expectedValue: expectedCm,
        correctionText: replacement
      });
      return replacement;
    }
    return full;
  });
  if (isEarlyTurn) {
    const leakPatterns = [
      /(?:جواب|پاسخ|حاصل)\s*(?:نهایی\s*)?(?:این\s+(?:مسئله|تمرین)\s*)?(?:برابر\s*است\s*با|مساوی\s*(?:است\s*)?با|می‌شود|میشه|:)\s*([۰-۹]+)/g,
      /(?:جواب|پاسخ|حاصل)\s+این\s+مسئله\s+([۰-۹]+)\s+(?:است|می‌شود|میشه)/g,
      /(?:در\s+نتیجه|پس)\s+(?:جواب|پاسخ|حاصل)\s*(?:برابر\s*است\s*با|می‌شود|میشه|است)?\s*([۰-۹]+)\s*(?:است|می‌شود|میشه)?/g
    ];
    for (const pattern of leakPatterns) {
      working = working.replace(pattern, () => {
        corrected = true;
        issues.push({
          type: "direct_answer_leak",
          expression: "\u0644\u0648 \u062F\u0627\u062F\u0646 \u0645\u0633\u062A\u0642\u06CC\u0645 \u062C\u0648\u0627\u0628 \u062F\u0631 \u0631\u0648\u0634 \u0633\u0642\u0631\u0627\u0637\u06CC",
          correctionText: "\u062A\u0628\u062F\u06CC\u0644 \u0639\u0628\u0627\u0631\u062A \u0645\u0633\u062A\u0642\u06CC\u0645 \u0628\u0647 \u0633\u0648\u0627\u0644 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC \u062A\u0639\u0627\u0645\u0644\u06CC"
        });
        return "\u062D\u0627\u0644\u0627 \u0646\u0648\u0628\u062A \u062A\u0648\u0626\u0647 \u0642\u0647\u0631\u0645\u0627\u0646 \u0628\u0627\u0647\u0648\u0634 \u0645\u0646! \u0628\u0647 \u0646\u0638\u0631\u062A \u0627\u06AF\u0631 \u0627\u06CC\u0646 \u0645\u0631\u062D\u0644\u0647 \u0631\u0648 \u0628\u0627 \u0647\u0645 \u0628\u0634\u0645\u0631\u06CC\u0645\u060C \u062D\u0627\u0635\u0644\u0634 \u0686\u0646\u062F \u0645\u06CC\u0634\u0647\u061F \u{1F914}";
      });
    }
    const promptExpected = extractSimplePromptAnswer(ctx.studentPrompt);
    if (promptExpected !== null && promptExpected >= 10) {
      const targetFa = toPersianDigits(promptExpected);
      const bareLeakRegex = new RegExp(`(?:\u0645\u06CC\u0634\u0647|\u0645\u06CC\u200C\u0634\u0648\u062F|=|\u0627\u0633\u062A)\\s*${targetFa}(?![\u06F0-\u06F9])`, "g");
      working = working.replace(bareLeakRegex, () => {
        corrected = true;
        issues.push({
          type: "direct_answer_leak",
          expression: `\u0644\u0648 \u0631\u0641\u062A\u0646 \u067E\u0627\u0633\u062E \u0646\u0647\u0627\u06CC\u06CC: ${targetFa}`,
          correctionText: "\u062C\u0627\u06CC\u06AF\u0632\u06CC\u0646\u06CC \u0628\u0627 \u0633\u0648\u0627\u0644 \u0631\u0627\u0647\u0646\u0645\u0627"
        });
        return "\u0645\u06CC\u0634\u0647 \u0686\u0646\u062F\u061F \u0628\u0627 \u0647\u0645 \u0628\u0634\u0645\u0627\u0631\u06CC\u0645! \u{1F9EE}";
      });
    }
  }
  if (UPPER_GRADE_BANNED_TERMS.test(working) || /(?:توزیع‌پذیری|معادله|ضریب)/.test(working)) {
    working = working.replace(/توزیع‌پذیری/g, "\u0634\u06A9\u0633\u062A\u0646 \u0639\u062F\u062F \u0628\u0647 \u062F\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u0631\u0627\u062D\u062A\u200C\u062A\u0631").replace(/معادله/g, "\u062C\u0627\u06CC \u062E\u0627\u0644\u06CC \u0631\u06CC\u0627\u0636\u06CC").replace(/ضریب/g, "\u0634\u0645\u0627\u0631\u0647 \u062F\u0633\u062A\u0647");
    corrected = true;
  }
  if (/(?:غلط\s*است|غلط\s*گفتی|اشتباه\s*کردی|جواب\s*(?:تو|ت)\s*غلط)/i.test(working)) {
    working = working.replace(
      /(?:پاسخ\s*(?:شما|تو)\s*)?(?:غلط\s*است|غلط\s*گفتی|اشتباه\s*کردی|جواب\s*(?:تو|ت)\s*غلط(?:\s*است)?)/gi,
      "\u062A\u0644\u0627\u0634 \u0642\u0634\u0646\u06AF\u06CC \u0628\u0648\u062F \u0642\u0647\u0631\u0645\u0627\u0646! \u0628\u06CC\u0627 \u0627\u06CC\u0646 \u0642\u0633\u0645\u062A \u0631\u0648 \u0628\u0627 \u0647\u0645 \u0686\u06A9 \u06A9\u0646\u06CC\u0645"
    );
    corrected = true;
  }
  working = toPersianDigits(toEnglishDigits(working));
  const cleanText = working.replace(/___SVG_PLACEHOLDER_([A-J]+)___/g, (_, code) => {
    const idx = parseInt(code.replace(/[A-J]/g, (ch) => String(ch.charCodeAt(0) - 65)), 10);
    return svgs[idx] || "";
  });
  return {
    isValid: issues.every((i) => i.type !== "arithmetic_error" && i.type !== "unit_error"),
    cleanText,
    corrected,
    issues
  };
}

// src/utils/tutorFallback.ts
function generateFallbackTutorResponse(prompt) {
  const safeItem = findVerifiedSafeResponse(prompt);
  if (safeItem) {
    const textWithSvg = safeItem.svgDiagram ? `${safeItem.socraticResponse}

${safeItem.svgDiagram}` : safeItem.socraticResponse;
    const validated = validateAndCorrectTutorResponse(textWithSvg);
    return validated.cleanText;
  }
  const p = prompt.trim().toLowerCase();
  if (p === "\u0633\u0644\u0627\u0645" || p === "\u0633\u0644\u0627\u0645 \u0627\u0633\u062A\u0627\u062F" || p === "\u0633\u0644\u0627\u0645 \u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627" || p.startsWith("\u0633\u0644\u0627\u0645") || p.includes("\u0686\u0637\u0648\u0631\u06CC") || p.includes("\u062D\u0627\u0644\u062A \u0686\u0637\u0648\u0631\u0647") || p.includes("\u0635\u0628\u062D \u0628\u062E\u06CC\u0631") || p.includes("\u0639\u0635\u0631 \u0628\u062E\u06CC\u0631")) {
    return `\u0633\u0644\u0627\u0645 \u0642\u0634\u0646\u06AF\u0645! \u{1F31F} \u062D\u0627\u0644\u062A \u0686\u0637\u0648\u0631\u0647 \u0642\u0647\u0631\u0645\u0627\u0646\u061F
\u0645\u0646 \u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627 \u0647\u0633\u062A\u0645 \u0648 \u062E\u06CC\u0644\u06CC \u062E\u0648\u0634\u062D\u0627\u0644\u0645 \u06A9\u0647 \u067E\u06CC\u0634\u0645\u06CC! \u{1F60A}
\u0627\u0645\u0631\u0648\u0632 \u062F\u0648\u0633\u062A \u062F\u0627\u0631\u06CC \u0628\u0627 \u0647\u0645 \u0686\u0647 \u0645\u0628\u062D\u062B \u062C\u0627\u0644\u0628\u06CC \u0627\u0632 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 (\u0645\u062B\u0644 \u0636\u0631\u0628\u200C\u0647\u0627\u06CC \u0647\u06CC\u062C\u0627\u0646\u200C\u0627\u0646\u06AF\u06CC\u0632\u060C \u067E\u06CC\u062A\u0632\u0627\u06CC \u06A9\u0633\u0631\u0647\u0627 \u06CC\u0627 \u0633\u0627\u0639\u062A) \u0631\u0648 \u06CC\u0627\u062F \u0628\u06AF\u06CC\u0631\u06CC\u0645\u061F \u{1F388}\u2728`;
  }
  if (p.includes("\u062F\u0648\u0633\u062A\u062A \u062F\u0627\u0631\u0645") || p.includes("\u0639\u0627\u0644\u06CC \u0647\u0633\u062A\u06CC") || p.includes("\u0645\u0645\u0646\u0648\u0646") || p.includes("\u0645\u0631\u0633\u06CC") || p.includes("\u062A\u0634\u06A9\u0631")) {
    return `\u0642\u0631\u0628\u0648\u0646\u062A \u0628\u0631\u0645 \u0639\u0632\u06CC\u0632\u0645! \u0645\u0646\u0645 \u062E\u06CC\u0644\u06CC \u062F\u0648\u0633\u062A\u062A \u062F\u0627\u0631\u0645 \u0648 \u0628\u0647 \u062F\u0627\u0634\u062A\u0646\u062A \u0627\u0641\u062A\u062E\u0627\u0631 \u0645\u06CC\u200C\u06A9\u0646\u0645! \u2764\uFE0F\u{1F31F}
\u0647\u0631 \u0648\u0642\u062A \u0633\u0648\u0627\u0644 \u0631\u06CC\u0627\u0636\u06CC \u062F\u0627\u0634\u062A\u06CC\u060C \u0645\u0646 \u0627\u06CC\u0646\u062C\u0627\u0645 \u062A\u0627 \u0628\u0627 \u0647\u0645 \u062D\u0644\u0634 \u06A9\u0646\u06CC\u0645! \u{1F355}\u{1F44F}`;
  }
  if (p.includes("\u0627\u0646\u062A\u06AF\u0631\u0627\u0644") || p.includes("\u0645\u0634\u062A\u0642") || p.includes("\u0641\u06CC\u0632\u06CC\u06A9") || p.includes("\u0634\u06CC\u0645\u06CC") || p.includes("\u0627\u0646\u06AF\u0644\u06CC\u0633\u06CC") || p.includes("\u062A\u0627\u0631\u06CC\u062E") || p.includes("\u062C\u063A\u0631\u0627\u0641\u06CC\u0627") || p.includes("\u062F\u0627\u0646\u0634\u06AF\u0627\u0647") || p.includes("\u06A9\u0646\u06A9\u0648\u0631")) {
    return `\u0639\u0632\u06CC\u0632 \u062F\u0644\u0645\u060C \u0645\u0646 \xAB\u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627\xBB \u0645\u0639\u0644\u0645 \u0627\u062E\u062A\u0635\u0627\u0635\u06CC \u0631\u06CC\u0627\u0636\u06CC \u067E\u0627\u06CC\u0647 \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u0647\u0633\u062A\u0645! \u{1F3EB}\u2728
\u062A\u062E\u0635\u0635 \u0645\u0646 \u0622\u0645\u0648\u0632\u0634 \u062C\u062F\u0648\u0644 \u0636\u0631\u0628\u060C \u06A9\u0633\u0631\u0647\u0627\u060C \u0633\u0627\u0639\u062A\u060C \u0645\u062D\u06CC\u0637 \u0648 \u0645\u0633\u0627\u062D\u062A \u0648 \u062C\u0645\u0639 \u0648 \u062A\u0641\u0631\u06CC\u0642 \u0633\u0648\u0645\u0647.
\u0628\u06CC\u0627 \u0628\u0627 \u0647\u0645 \u06CC\u0647 \u0645\u0633\u0626\u0644\u0647 \u0628\u0627\u062D\u0627\u0644 \u0627\u0632 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062D\u0644 \u06A9\u0646\u06CC\u0645! \u0645\u0648\u0627\u0641\u0642\u06CC\u061F \u{1F31F}\u{1F3AF}`;
  }
  if (p.includes("\u0636\u0631\u0628") || p.includes("\u062C\u062F\u0648\u0644 \u0636\u0631\u0628") || p.includes("\u2716") || p.includes("\u0636\u0631\u0628\u062F\u0631")) {
    return `\u0622\u0641\u0631\u06CC\u0646 \u0628\u0647 \u062A\u0648 \u06A9\u0647 \u0645\u06CC\u200C\u062E\u0648\u0627\u06CC \u0636\u0631\u0628 \u0631\u0648 \u06CC\u0627\u062F \u0628\u06AF\u06CC\u0631\u06CC! \u{1F31F}
\u0636\u0631\u0628 \u06CC\u0639\u0646\u06CC \u062C\u0645\u0639 \u06A9\u0631\u062F\u0646 \u062F\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u0645\u0633\u0627\u0648\u06CC!
\u0645\u062B\u0644\u0627\u064B \u06F3 \xD7 \u06F4 \u06CC\u0639\u0646\u06CC \u06F3 \u062A\u0627 \u0628\u0634\u0642\u0627\u0628 \u06A9\u0647 \u062A\u0648 \u0647\u0631 \u06A9\u062F\u0648\u0645 \u06F4 \u062A\u0627 \u062A\u0648\u062A\u200C\u0641\u0631\u0646\u06AF\u06CC \u0628\u0627\u0634\u0647:
\u06F4 + \u06F4 + \u06F4 = \u06F1\u06F2 \u{1F353}\u{1F353}\u{1F353}\u{1F353}
\u062D\u0627\u0644\u0627 \u062A\u0648 \u0628\u06AF\u0648 \u0628\u0628\u06CC\u0646\u0645: \u06F2 \u062F\u0633\u062A\u0647 \u06F5 \u062A\u0627\u06CC\u06CC \u06A9\u0644\u0627\u064B \u0686\u0646\u062F \u062A\u0627 \u0645\u06CC\u0634\u0647\u061F \u{1F914}\u{1F4AD}`;
  }
  if (p.includes("\u062A\u0642\u0633\u06CC\u0645") || p.includes("\u062F\u0633\u062A\u0647\u200C\u0628\u0646\u062F\u06CC") || p.includes("\u062A\u0642\u0633\u06CC\u0645 \u06A9\u0631\u062F\u0646") || p.includes("\u2797")) {
    return `\u0639\u0632\u06CC\u0632 \u062F\u0644\u0645! \u062A\u0642\u0633\u06CC\u0645 \u06CC\u0639\u0646\u06CC \xAB\u0639\u0627\u062F\u0644\u0627\u0646\u0647 \u0628\u062E\u0634 \u06A9\u0631\u062F\u0646\xBB \u0628\u06CC\u0646 \u062F\u0648\u0633\u062A\u0627\u0646! \u{1F355}
\u062A\u0635\u0648\u0631 \u06A9\u0646 \u06F8 \u062A\u0627 \u06AF\u0631\u062F\u0648 \u062F\u0627\u0631\u06CC \u0648 \u0645\u06CC\u200C\u062E\u0648\u0627\u06CC \u0628\u06CC\u0646 \u06F2 \u0646\u0641\u0631 \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646\u06CC:
\u0628\u0647 \u0647\u0631 \u0646\u0641\u0631 \u06F4 \u062A\u0627 \u06AF\u0631\u062F\u0648 \u0645\u06CC\u200C\u0631\u0633\u0647: \u06F8 \xF7 \u06F2 = \u06F4 \u{1F330}
\u062D\u0627\u0644\u0627 \u0628\u0647 \u0646\u0638\u0631\u062A \u0627\u06AF\u0647 \u06F9 \u062A\u0627 \u0634\u06A9\u0644\u0627\u062A \u0631\u0648 \u0628\u06CC\u0646 \u06F3 \u0646\u0641\u0631 \u0645\u0633\u0627\u0648\u06CC \u062A\u0642\u0633\u06CC\u0645 \u06A9\u0646\u06CC\u0645\u060C \u0628\u0647 \u0647\u0631 \u06A9\u062F\u0648\u0645 \u0686\u0646\u062F \u062A\u0627 \u0645\u06CC\u200C\u0631\u0633\u0647\u061F \u{1F36B}\u2728`;
  }
  if (p.includes("\u0645\u062D\u06CC\u0637") || p.includes("\u0645\u0633\u0627\u062D\u062A") || p.includes("\u0645\u0633\u062A\u0637\u06CC\u0644") || p.includes("\u0645\u0631\u0628\u0639")) {
    return `\u0686\u0647 \u0645\u0628\u062D\u062B \u0642\u0634\u0646\u06AF\u06CC! \u{1F4D0}
- **\u0645\u062D\u06CC\u0637**: \u06CC\u0639\u0646\u06CC \u0627\u0646\u062F\u0627\u0632\u0647 \u062F\u0648\u0631 \u062A\u0627 \u062F\u0648\u0631 \u0634\u06A9\u0644 (\u0645\u062B\u0644 \u062D\u0635\u0627\u0631 \u062F\u0648\u0631 \u06CC\u06A9 \u0628\u0627\u063A\u0686\u0647). \u06A9\u0627\u0641\u06CC\u0647 \u0627\u0646\u062F\u0627\u0632\u0647 \u0647\u0645\u0647 \u0636\u0644\u0639\u200C\u0647\u0627 \u0631\u0648 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u06A9\u0646\u06CC!
- **\u0645\u0633\u0627\u062D\u062A**: \u06CC\u0639\u0646\u06CC \u0633\u0637\u062D \u062F\u0627\u062E\u0644 \u0634\u06A9\u0644 (\u0645\u062B\u0644 \u0641\u0631\u0634 \u06A9\u0631\u062F\u0646 \u06A9\u0641 \u0627\u062A\u0627\u0642). \u0628\u0631\u0627\u06CC \u0645\u0633\u062A\u0637\u06CC\u0644 \u06A9\u0627\u0641\u06CC\u0647 \u0637\u0648\u0644 \u0631\u0648 \u062F\u0631 \u0639\u0631\u0636 \u0636\u0631\u0628 \u06A9\u0646\u06CC.
\u062D\u0627\u0644\u0627 \u062A\u0648 \u0628\u06AF\u0648: \u0645\u062D\u06CC\u0637 \u06CC\u06A9 \u0645\u0631\u0628\u0639 \u06A9\u0647 \u0647\u0631 \u0636\u0644\u0639\u0634 \u06F3 \u0633\u0627\u0646\u062A\u06CC\u200C\u0645\u062A\u0631\u0647 \u0686\u0642\u062F\u0631 \u0645\u06CC\u0634\u0647\u061F (\u06F3 + \u06F3 + \u06F3 + \u06F3) \u23F9\uFE0F\u{1F31F}`;
  }
  if (p.includes("\u06A9\u0633\u0631") || p.includes("\u0635\u0648\u0631\u062A") || p.includes("\u0645\u062E\u0631\u062C") || p.includes("\u067E\u06CC\u062A\u0632\u0627")) {
    return `\u06A9\u0633\u0631\u0647\u0627 \u062E\u06CC\u0644\u06CC \u062E\u0648\u0634\u0645\u0632\u0647\u200C\u0627\u0646! \u{1F355}
\u062A\u0635\u0648\u0631 \u06A9\u0646 \u06CC\u06A9 \u067E\u06CC\u062A\u0632\u0627 \u0631\u0648 \u0628\u0647 \u06F4 \u0642\u0633\u0645\u062A \u0645\u0633\u0627\u0648\u06CC \u0628\u0631\u0634 \u0632\u062F\u06CC\u0645:
- \u0639\u062F\u062F \u067E\u0627\u06CC\u06CC\u0646 (\u0645\u062E\u0631\u062C): \u06CC\u0639\u0646\u06CC \u06A9\u0644 \u062A\u06A9\u0647\u200C\u0647\u0627 (\u06F4)
- \u0639\u062F\u062F \u0628\u0627\u0644\u0627 (\u0635\u0648\u0631\u062A): \u06CC\u0639\u0646\u06CC \u062A\u06A9\u0647\u200C\u0627\u06CC \u06A9\u0647 \u0628\u0631\u062F\u0627\u0634\u062A\u06CC (\u0645\u062B\u0644\u0627\u064B \u06F3)
\u067E\u0633 \u06F3/\u06F4 \u06CC\u0639\u0646\u06CC \u0633\u0647 \u062A\u06A9\u0647 \u0627\u0632 \u0686\u0647\u0627\u0631 \u062A\u06A9\u0647!

<svg width="130" height="130" viewBox="0 0 120 120" style="margin: 0 auto; display: block;"><circle cx="60" cy="60" r="50" fill="white" stroke="#333" stroke-width="2"/><path d="M60,60 L60,10 A50,50 0 0,1 110,60 L60,60 Z" fill="#FF6B6B"/><path d="M60,60 L110,60 A50,50 0 0,1 60,110 L60,60 Z" fill="#FF6B6B"/><path d="M60,60 L60,110 A50,50 0 0,1 10,60 L60,60 Z" fill="#FF6B6B"/><path d="M60,60 L10,60 A50,50 0 0,1 60,10 L60,60 Z" fill="#FFEAA7"/><line x1="60" y1="10" x2="60" y2="110" stroke="#333" stroke-width="1.5"/><line x1="10" y1="60" x2="110" y2="60" stroke="#333" stroke-width="1.5"/></svg>

\u062D\u0627\u0644\u0627 \u0628\u06AF\u0648: \u06A9\u0633\u0631 \u06F2/\u06F3 \u06CC\u0639\u0646\u06CC \u0686\u0646\u062F \u062A\u06A9\u0647 \u0627\u0632 \u0686\u0646\u062F \u062A\u06A9\u0647\u061F \u{1F60B}\u2728`;
  }
  if (p.includes("\u062A\u0648\u0645\u0627\u0646") || p.includes("\u0631\u06CC\u0627\u0644") || p.includes("\u067E\u0648\u0644") || p.includes("\u0642\u06CC\u0645\u062A")) {
    return `\u062A\u0628\u062F\u06CC\u0644 \u067E\u0648\u0644 \u062E\u06CC\u0644\u06CC \u0631\u0627\u062D\u062A\u0647 \u0642\u0647\u0631\u0645\u0627\u0646 \u0645\u0646! \u{1F4B0}
\u06CC\u0627\u062F\u062A \u0628\u0627\u0634\u0647 **\u062A\u0648\u0645\u0627\u0646** \u0647\u0645\u06CC\u0634\u0647 \u06CC\u06A9 \u0635\u0641\u0631 \u06A9\u0645\u062A\u0631 \u0627\u0632 **\u0631\u06CC\u0627\u0644** \u062F\u0627\u0631\u0647!
\u0628\u0631\u0627\u06CC \u0627\u06CC\u0646\u06A9\u0647 \u0631\u06CC\u0627\u0644 \u0631\u0648 \u0628\u0647 \u062A\u0648\u0645\u0627\u0646 \u062A\u0628\u062F\u06CC\u0644 \u06A9\u0646\u06CC\u060C \u0641\u0642\u0637 \u06CC\u06A9 \u0635\u0641\u0631 \u0627\u0632 \u0622\u062E\u0631\u0634 \u0628\u0631\u062F\u0627\u0631:
\u06F5\u06F0,\u06F0\u06F0\u06F0 \u0631\u06CC\u0627\u0644 = \u06F5,\u06F0\u06F0\u06F0 \u062A\u0648\u0645\u0627\u0646 \u{1F4B5}

\u062D\u0627\u0644\u0627 \u0628\u06AF\u0648 \u0628\u0628\u06CC\u0646\u0645: \u06F3\u06F0,\u06F0\u06F0\u06F0 \u0631\u06CC\u0627\u0644 \u0686\u0646\u062F \u062A\u0648\u0645\u0627\u0646 \u0645\u06CC\u0634\u0647\u061F \u{1FA99}\u{1F31F}`;
  }
  if (p.includes("\u0627\u0644\u06AF\u0648") || p.includes("\u0627\u0644\u06AF\u0648\u06CC\u0627\u0628\u06CC") || p.includes("\u0645\u0627\u0634\u06CC\u0646")) {
    return `\u0627\u0644\u06AF\u0648\u06CC\u0627\u0628\u06CC \u0645\u062B\u0644 \u06CC\u06A9 \u0628\u0627\u0632\u06CC \u06A9\u0627\u0631\u0622\u06AF\u0627\u0647\u06CC\u0647! \u{1F50D}
\u062F\u0631 \u0627\u0644\u06AF\u0648\u06CC \u06F5\u060C \u06F1\u06F0\u060C \u06F1\u06F5\u060C \u06F2\u06F0 \u0645\u06CC\u200C\u0628\u06CC\u0646\u06CC\u0645 \u06A9\u0647 \u0627\u0639\u062F\u0627\u062F \u06F5 \u062A\u0627 \u06F5 \u062A\u0627 \u0632\u06CC\u0627\u062F \u0645\u06CC\u0634\u0646 (+\u06F5).
\u067E\u0633 \u0639\u062F\u062F \u0628\u0639\u062F\u06CC \u0645\u06CC\u0634\u0647: \u06F2\u06F0 + \u06F5 = \u06F2\u06F5!

\u062D\u0627\u0644\u0627 \u0646\u0648\u0628\u062A \u062A\u0648\u0626\u0647: \u062F\u0631 \u0627\u0644\u06AF\u0648\u06CC \u06F4\u060C \u06F8\u060C \u06F1\u06F2 \u0639\u062F\u062F \u0628\u0639\u062F\u06CC \u0686\u0646\u062F\u0647\u061F \u{1F914}\u2728`;
  }
  if (p.includes("\u0633\u0627\u0639\u062A") || p.includes("\u062A\u0642\u0648\u06CC\u0645") || p.includes("\u0632\u0645\u0627\u0646") || p.includes("\u062F\u0642\u06CC\u0642\u0647")) {
    return `\u0633\u0627\u0639\u062A\u200C\u062E\u0648\u0627\u0646\u06CC \u062E\u06CC\u0644\u06CC \u0634\u06CC\u0631\u06CC\u0646\u0647! \u23F0
- \u0639\u0642\u0631\u0628\u0647 \u06A9\u0648\u0686\u0648\u0644\u0648: **\u0633\u0627\u0639\u062A** \u0631\u0648 \u0646\u0634\u0648\u0646 \u0645\u06CC\u062F\u0647.
- \u0639\u0642\u0631\u0628\u0647 \u0628\u0632\u0631\u06AF: **\u062F\u0642\u06CC\u0642\u0647** \u0631\u0648 \u0646\u0634\u0648\u0646 \u0645\u06CC\u062F\u0647 (\u0647\u0631 \u0634\u0645\u0627\u0631\u0647 \u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0627\u0633\u062A).

<svg width="130" height="130" viewBox="0 0 120 120" style="margin: 0 auto; display: block;"><circle cx="60" cy="60" r="50" fill="white" stroke="#6C5CE7" stroke-width="3"/><circle cx="60" cy="60" r="3" fill="#333"/><line x1="60" y1="60" x2="60" y2="30" stroke="#333" stroke-width="3" stroke-linecap="round"/><line x1="60" y1="60" x2="85" y2="60" stroke="#FF6B6B" stroke-width="2" stroke-linecap="round"/><text x="56" y="20" font-size="12" font-weight="bold" fill="#333">\u06F1\u06F2</text><text x="100" y="64" font-size="12" font-weight="bold" fill="#333">\u06F3</text><text x="57" y="108" font-size="12" font-weight="bold" fill="#333">\u06F6</text><text x="14" y="64" font-size="12" font-weight="bold" fill="#333">\u06F9</text></svg>

\u062D\u0627\u0644\u0627 \u0628\u06AF\u0648: \u0648\u0642\u062A\u06CC \u0639\u0642\u0631\u0628\u0647 \u06A9\u0648\u0686\u06A9 \u0631\u0648\u06CC \u06F3 \u0648 \u0628\u0632\u0631\u06AF \u0631\u0648\u06CC \u06F1\u06F2 \u0628\u0627\u0634\u0647 \u0633\u0627\u0639\u062A \u0686\u0646\u062F\u0647\u061F \u{1F552}\u2728`;
  }
  if (p.includes("\u062C\u0645\u0639") || p.includes("\u062A\u0641\u0631\u06CC\u0642") || p.includes("\u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC") || p.includes("\u062C\u062F\u0648\u0644") || p.includes("\u0647\u0632\u0627\u0631")) {
    return `\u0622\u0641\u0631\u06CC\u0646! \u062F\u0631 \u062C\u0645\u0639 \u0648 \u062A\u0641\u0631\u06CC\u0642 \u06F4 \u0631\u0642\u0645\u06CC (\u0645\u062B\u0644 \u06F2\u06F4\u06F0\u06F0 + \u06F1\u06F3\u06F0\u06F0):
\u0647\u0645\u06CC\u0634\u0647 \u0627\u0632 \u0633\u0645\u062A \u0631\u0627\u0633\u062A \u06CC\u0639\u0646\u06CC **\u06CC\u06A9\u06CC\u200C\u0647\u0627** \u0634\u0631\u0648\u0639 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645 \u0648 \u06CC\u06A9\u06CC\u200C\u06CC\u06A9\u06CC \u0645\u0631\u062A\u0628\u0647\u200C\u0647\u0627 \u0631\u0648 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645.
\u06F2\u06F0\u06F0\u06F0 + \u06F1\u06F0\u06F0\u06F0 \u0645\u06CC\u0634\u0647 \u06F3\u06F0\u06F0\u06F0 \u0648 \u06F4\u06F0\u06F0 + \u06F3\u06F0\u06F0 \u0645\u06CC\u0634\u0647 \u06F7\u06F0\u06F0 \u2794 \u06F3\u06F7\u06F0\u06F0!
\u062D\u0627\u0644\u0627 \u062A\u0648 \u062D\u0633\u0627\u0628 \u06A9\u0646: \u06F3\u06F0\u06F0\u06F0 + \u06F2\u06F0\u06F0\u06F0 \u0686\u0642\u062F\u0631 \u0645\u06CC\u0634\u0647 \u0642\u0647\u0631\u0645\u0627\u0646\u0645\u061F \u{1F9EE}\u{1F31F}`;
  }
  if (p.includes("\u0646\u0645\u0648\u062F\u0627\u0631") || p.includes("\u0627\u062D\u062A\u0645\u0627\u0644") || p.includes("\u0634\u0627\u0646\u0633") || p.includes("\u0686\u0648\u0628 \u062E\u0637")) {
    return `\u0622\u0645\u0627\u0631 \u0648 \u0627\u062D\u062A\u0645\u0627\u0644 \u0645\u062B\u0644 \u06CC\u06A9 \u0628\u0627\u0632\u06CC \u0647\u06CC\u062C\u0627\u0646\u200C\u0627\u0646\u06AF\u06CC\u0632\u0647! \u{1F4CA}
- \u0686\u0648\u0628\u200C\u062E\u0637: \u062F\u0633\u062A\u0647\u200C\u0647\u0627\u06CC \u06F5\u062A\u0627\u06CC\u06CC \u062F\u0631\u0633\u062A \u0645\u06CC\u200C\u06A9\u0646\u06CC\u0645 (\u534C) \u062A\u0627 \u0634\u0645\u0631\u062F\u0646 \u0631\u0627\u062D\u062A \u0628\u0634\u0647!
- \u0634\u0627\u0646\u0633: \u0647\u0631 \u0631\u0646\u06AF\u06CC \u06A9\u0647 \u062A\u0648 \u0686\u0631\u062E\u0646\u062F\u0647 \u0628\u06CC\u0634\u062A\u0631 \u0628\u0627\u0634\u0647\u060C \u0634\u0627\u0646\u0633 \u0627\u06CC\u0633\u062A\u0627\u062F\u0646 \u0631\u0648\u0634 \u0628\u06CC\u0634\u062A\u0631\u0647. \u{1F3A1}
\u062D\u0627\u0644\u0627 \u0628\u06AF\u0648: \u0627\u06AF\u0631 \u06F3 \u062A\u0627 \u0633\u06CC\u0628 \u0642\u0631\u0645\u0632 \u0648 \u06F1 \u062F\u0648\u0646\u0647 \u0633\u06CC\u0628 \u0633\u0628\u0632 \u062A\u0648 \u0633\u0628\u062F \u0628\u0627\u0634\u0647\u060C \u0634\u0627\u0646\u0633 \u06A9\u062F\u0648\u0645 \u0628\u06CC\u0634\u062A\u0631\u0647\u061F \u{1F34E}\u2728`;
  }
  return `\u0633\u0644\u0627\u0645 \u0642\u0647\u0631\u0645\u0627\u0646 \u0645\u0647\u0631\u0628\u0627\u0646\u0645! \u{1F31F}
\u062E\u0648\u0634\u062D\u0627\u0644\u0645 \u06A9\u0647 \u0627\u06CC\u0646 \u0633\u0648\u0627\u0644 \u0642\u0634\u0646\u06AF \u0631\u0648 \u0627\u0632 \u0645\u0646 \u067E\u0631\u0633\u06CC\u062F\u06CC: \xAB${prompt}\xBB
\u0628\u06CC\u0627 \u0628\u0627 \u0647\u0645 \u0622\u0631\u0648\u0645 \u0648 \u0642\u062F\u0645\u200C\u0628\u0647\u200C\u0642\u062F\u0645 \u0628\u0627 \u06CC\u06A9 \u0645\u062B\u0627\u0644 \u0633\u0627\u062F\u0647 \u0628\u0631\u0631\u0633\u06CC\u0634 \u06A9\u0646\u06CC\u0645.
\u062F\u0648\u0633\u062A \u062F\u0627\u0631\u06CC \u0628\u0631\u0627\u062A \u0628\u0627 \u0634\u06A9\u0644\u060C \u067E\u06CC\u062A\u0632\u0627 \u06CC\u0627 \u0634\u06A9\u0644\u0627\u062A \u0645\u062B\u0627\u0644 \u0628\u0632\u0646\u0645 \u062A\u0627 \u0642\u0634\u0646\u06AF \u062A\u0648 \u0630\u0647\u0646\u062A \u0646\u0642\u0634 \u0628\u0628\u0646\u062F\u0647\u061F \u{1F355}\u{1F36B}\u2728`;
}

// src/server/routes/tutorRouter.ts
var dailyTipCache = null;
var DAILY_TIP_AI_COOLDOWN_MS = 5 * 60 * 1e3;
function getCachedDailyTipDate() {
  return dailyTipCache?.date || null;
}
function createTutorRouter() {
  const router = import_express.default.Router();
  router.post(["/api/tutor/chat", "/tutor/chat", "/chat", "/api/chat"], async (req, res) => {
    const { prompt: rawPrompt, history, chapterId, chapterMastery: clientMastery } = req.body || {};
    if (!rawPrompt || typeof rawPrompt !== "string" || !rawPrompt.trim()) {
      return res.status(400).json({ error: "\u0645\u062A\u0646 \u0633\u0648\u0627\u0644 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
    }
    const prompt = rawPrompt.trim().slice(0, 1200);
    try {
      const identity = tokenManager.resolveIdentity(req);
      const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;
      const safeMatch = findVerifiedSafeResponse(prompt);
      if (safeMatch) {
        tokenManager.recordCacheHitSaved("tutor_chat");
        const verifiedText = safeMatch.svgDiagram ? `${safeMatch.socraticResponse}

${safeMatch.svgDiagram}` : safeMatch.socraticResponse;
        const validated = validateAndCorrectTutorResponse(verifiedText, {
          userTurns: 1,
          studentPrompt: prompt
        });
        return res.json({
          text: validated.cleanText,
          isVerified: true,
          safeTopic: safeMatch.title
        });
      }
      const profileQuota = checkAiQuota(storedProfile);
      if (!profileQuota.allowed) {
        return res.status(402).json({
          error: "\u0633\u0647\u0645\u06CC\u0647 \u0631\u0627\u06CC\u06AF\u0627\u0646 \u0627\u0645\u0631\u0648\u0632 \u062A\u0645\u0627\u0645 \u0634\u062F",
          code: "QUOTA_EXCEEDED"
        });
      }
      const tmCheck = await tokenManager.checkAndConsumeRequest(identity, storedProfile, "tutor_chat");
      if (!tmCheck.allowed) {
        return res.status(429).json({
          error: tmCheck.message || "\u0633\u0647\u0645\u06CC\u0647 \u062F\u0631\u062E\u0648\u0627\u0633\u062A\u200C\u0647\u0627\u06CC \u0631\u0648\u0632\u0627\u0646\u0647 \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC \u0634\u0645\u0627 \u062A\u06A9\u0645\u06CC\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A.",
          code: "QUOTA_EXCEEDED",
          reason: tmCheck.reason,
          remainingRequests: 0,
          dailyLimit: tmCheck.dailyLimit,
          resetAtIso: tmCheck.resetAtIso
        });
      }
      const userId = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "anonymous";
      if (userId) {
        const rateLimit = await checkRateLimit(userId, 50);
        if (!rateLimit.success) {
          const resetTime = new Date(rateLimit.resetTime).toLocaleTimeString("fa-IR");
          return res.status(429).json({
            error: `\u062A\u0639\u062F\u0627\u062F \u0633\u0648\u0627\u0644\u0627\u062A \u0634\u0645\u0627 \u062F\u0631 \u0627\u06CC\u0646 \u0633\u0627\u0639\u062A \u0628\u0647 \u067E\u0627\u06CC\u0627\u0646 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0628\u0639\u062F \u0627\u0632 \u0633\u0627\u0639\u062A ${resetTime} \u0645\u062C\u062F\u062F\u0627\u064B \u062A\u0645\u0631\u06CC\u0646 \u06A9\u0646\u06CC\u0645 \u0642\u0647\u0631\u0645\u0627\u0646\u0645! \u{1F31F}`
          });
        }
      }
      const contents = [];
      if (Array.isArray(history) && history.length > 0) {
        let lastRole = null;
        history.slice(-6).forEach((msg) => {
          if (!msg || typeof msg.text !== "string" || !msg.text.trim()) return;
          const role = msg.sender === "user" ? "user" : "model";
          if (contents.length === 0 && role === "model") return;
          const compactText = msg.text.replace(/<svg[\s\S]*?<\/svg>/gi, "[\u0634\u06A9\u0644 \u0622\u0645\u0648\u0632\u0634\u06CC]").trim().slice(0, 400);
          if (!compactText) return;
          if (role !== lastRole) {
            contents.push({ role, parts: [{ text: compactText }] });
            lastRole = role;
          }
        });
      }
      if (contents.length > 0 && contents[contents.length - 1].role === "user") {
        contents[contents.length - 1] = { role: "user", parts: [{ text: prompt.slice(0, 500) }] };
      } else {
        contents.push({ role: "user", parts: [{ text: prompt.slice(0, 500) }] });
      }
      const userTurns = (Array.isArray(history) ? history.filter((m) => m?.sender === "user").length : 0) + 1;
      const mergedMastery = {
        ...clientMastery && typeof clientMastery === "object" ? clientMastery : {},
        ...storedProfile?.chapterMastery || {}
      };
      const { systemInstruction: systemInstructionWithTurn } = buildDynamicTutorSystemInstruction({
        userTurns,
        prompt,
        history: Array.isArray(history) ? history : [],
        chapterId: typeof chapterId === "string" ? chapterId : void 0,
        chapterMastery: mergedMastery
      });
      let responseText = "";
      try {
        responseText = await generateGeminiContentWithFallback(contents, {
          systemInstruction: systemInstructionWithTurn,
          temperature: 0.45,
          maxOutputTokens: 600,
          endpointTag: "tutor_chat",
          identity
        });
      } catch (err) {
        console.warn("[Gemini Chat Error / Quota Exhausted]:", err?.message || err);
      }
      if (responseText && responseText.trim()) {
        if (storedProfile) {
          const updatedStored = consumeAiQuota(storedProfile);
          await userStore.saveProfile({ ...storedProfile, ...updatedStored, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }).catch(() => {
          });
        }
        const validated = validateAndCorrectTutorResponse(responseText, {
          userTurns,
          studentPrompt: prompt
        });
        return res.json({
          text: validated.cleanText,
          corrected: validated.corrected,
          issuesCount: validated.issues.length,
          remainingRequests: tmCheck.remainingRequests,
          dailyLimit: tmCheck.dailyLimit
        });
      }
      if (process.env.GROQ_API_KEY) {
        try {
          const groqText = await generateGroqContent(
            contents,
            systemInstructionWithTurn,
            450,
            identity,
            "tutor_chat"
          );
          if (groqText && groqText.trim()) {
            if (storedProfile) {
              const updatedStored = consumeAiQuota(storedProfile);
              await userStore.saveProfile({ ...storedProfile, ...updatedStored, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }).catch(() => {
              });
            }
            const validated = validateAndCorrectTutorResponse(groqText, {
              userTurns,
              studentPrompt: prompt
            });
            return res.json({
              text: validated.cleanText,
              provider: "groq",
              remainingRequests: tmCheck.remainingRequests,
              dailyLimit: tmCheck.dailyLimit
            });
          }
        } catch (groqErr) {
          console.warn("[Groq Chat Error]:", groqErr?.message || groqErr);
        }
      }
      if (process.env.DEEPSEEK_API_KEY) {
        try {
          const dsText = await callDeepSeekChat(
            systemInstructionWithTurn,
            contents,
            prompt,
            identity,
            "tutor_chat"
          );
          if (dsText && dsText.trim()) {
            if (storedProfile) {
              const updatedStored = consumeAiQuota(storedProfile);
              await userStore.saveProfile({ ...storedProfile, ...updatedStored, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }).catch(() => {
              });
            }
            const validated = validateAndCorrectTutorResponse(dsText, {
              userTurns,
              studentPrompt: prompt
            });
            return res.json({
              text: validated.cleanText,
              provider: "deepseek",
              remainingRequests: tmCheck.remainingRequests,
              dailyLimit: tmCheck.dailyLimit
            });
          }
        } catch (dsErr) {
          console.warn("[DeepSeek Chat Error]:", dsErr?.message || dsErr);
        }
      }
      const fallbackMessage = `\u0633\u0644\u0627\u0645 \u0642\u0647\u0631\u0645\u0627\u0646! \u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627 \u062F\u0631 \u0627\u06CC\u0646 \u0644\u062D\u0638\u0647 \u062A\u0631\u0627\u0641\u06CC\u06A9 \u0633\u0646\u06AF\u06CC\u0646\u06CC \u0627\u0632 \u0633\u0648\u0627\u0644\u0627\u062A \u0628\u0686\u0647\u200C\u0647\u0627 \u0631\u0648 \u062F\u0627\u0631\u0647 \u0648 \u062A\u0627\u0631\u0647\u0627\u06CC \u0635\u0648\u062A\u06CC\u200C\u0627\u0634 \u06A9\u0645\u06CC \u062E\u0633\u062A\u0647 \u0634\u062F\u0647! \u{1F989}\u2615

\u0627\u0645\u0627 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u0647\u06CC\u0686\u200C\u0648\u0642\u062A \u0645\u062A\u0648\u0642\u0641 \u0646\u0645\u06CC\u0634\u0647! \u0628\u0631\u0627\u06CC \u0633\u0648\u0627\u0644 \u062C\u0627\u0644\u0628 \u062A\u0648: \xAB${prompt}\xBB\u060C \u06CC\u0627\u062F\u062A \u0628\u0627\u0634\u0647 \u06A9\u0647 \u062A\u0648\u06CC \u062D\u0644 \u0645\u0633\u0626\u0644\u0647\u200C\u0647\u0627\u06CC \u0631\u06CC\u0627\u0636\u06CC \u0647\u0645\u06CC\u0634\u0647 \u0627\u0648\u0644 \u0628\u0627\u06CC\u062F \u062F\u0627\u062F\u0647\u200C\u0647\u0627 \u0631\u0648 \u062C\u062F\u0627 \u06A9\u0646\u06CC\u0645 \u0648 \u0642\u062F\u0645\u200C\u0628\u0647\u200C\u0642\u062F\u0645 \u067E\u06CC\u0634 \u0628\u0631\u06CC\u0645. \u062F\u0648\u0633\u062A \u062F\u0627\u0631\u06CC \u06A9\u062F\u0648\u0645 \u0628\u062E\u0634 \u0627\u0632 \u0627\u06CC\u0646 \u0645\u0633\u0626\u0644\u0647 \u0631\u0648 \u0628\u0627 \u06A9\u0645\u06A9 \u062C\u062F\u0648\u0644 \u0627\u0631\u0632\u0634 \u0645\u06A9\u0627\u0646\u06CC \u06CC\u0627 \u0631\u0633\u0645 \u0634\u06A9\u0644 \u062D\u0644 \u06A9\u0646\u06CC\u0645\u061F \u2728`;
      const quotaValidated = validateAndCorrectTutorResponse(fallbackMessage);
      return res.json({
        text: quotaValidated.cleanText,
        isQuotaFallback: true
      });
    } catch (criticalErr) {
      console.error("[Critical Tutor Chat Exception]:", criticalErr);
      const safeFallback = generateFallbackTutorResponse(prompt);
      const validatedFallback = validateAndCorrectTutorResponse(safeFallback);
      return res.json({ text: validatedFallback.cleanText, isFallback: true });
    }
  });
  router.post(["/api/tutor/solve-image", "/tutor/solve-image", "/solve-image"], async (req, res) => {
    try {
      const { imageBase64, mimeType = "image/png", userQuestion = "" } = req.body || {};
      if (!imageBase64 || typeof imageBase64 !== "string") {
        return res.status(400).json({ error: "\u062A\u0635\u0648\u06CC\u0631 \u0627\u0631\u0633\u0627\u0644 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      if (imageBase64.length > 5e6) {
        return res.status(413).json({ error: "\u062D\u062C\u0645 \u062A\u0635\u0648\u06CC\u0631 \u0627\u0631\u0633\u0627\u0644\u06CC \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 (\u062D\u062F\u0627\u06A9\u062B\u0631 \u06F3.\u06F5 \u0645\u06AF\u0627\u0628\u0627\u06CC\u062A) \u0627\u0633\u062A." });
      }
      const { cleanBase64, mimeType: extractedMime } = parseBase64Image(imageBase64, mimeType);
      const allowedImageMimes = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/jpg", "image/webp"]);
      if (!allowedImageMimes.has(extractedMime.toLowerCase())) {
        return res.status(400).json({ error: "\u0641\u0631\u0645\u062A \u062A\u0635\u0648\u06CC\u0631 \u067E\u0634\u062A\u06CC\u0628\u0627\u0646\u06CC \u0646\u0645\u06CC\u200C\u0634\u0648\u062F. \u0644\u0637\u0641\u0627\u064B \u0639\u06A9\u0633 PNG\u060C JPG \u06CC\u0627 WEBP \u0627\u0631\u0633\u0627\u0644 \u06A9\u0646\u06CC\u062F." });
      }
      const identity = tokenManager.resolveIdentity(req);
      const ocrRate = await checkRateLimit(identity.primaryKey, 20, 3600, "rl_ocr");
      if (!ocrRate.success) {
        return res.status(429).json({
          error: "\u062A\u0639\u062F\u0627\u062F \u0627\u0633\u06A9\u0646 \u0639\u06A9\u0633 \u062F\u0631 \u0627\u06CC\u0646 \u0633\u0627\u0639\u062A \u0628\u0647 \u062D\u062F \u0645\u062C\u0627\u0632 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u06A9\u0645\u06CC \u0628\u0639\u062F \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.",
          code: "RATE_LIMIT_EXCEEDED"
        });
      }
      const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;
      const tmCheck = await tokenManager.checkAndConsumeRequest(identity, storedProfile, "solve_image");
      if (!tmCheck.allowed) {
        return res.status(429).json({
          error: tmCheck.message || "\u0633\u0647\u0645\u06CC\u0647 \u0631\u0648\u0632\u0627\u0646\u0647 \u067E\u0631\u062F\u0627\u0632\u0634 \u062A\u0635\u0648\u06CC\u0631 \u0634\u0645\u0627 \u0628\u0647 \u067E\u0627\u06CC\u0627\u0646 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0641\u0631\u062F\u0627 \u062F\u0648\u0628\u0627\u0631\u0647 \u0627\u0645\u062A\u062D\u0627\u0646 \u06A9\u0646\u06CC\u062F.",
          code: "QUOTA_EXCEEDED",
          reason: tmCheck.reason,
          remainingRequests: 0,
          dailyLimit: tmCheck.dailyLimit,
          resetAtIso: tmCheck.resetAtIso
        });
      }
      const promptText = `\u0627\u06CC\u0646 \u062A\u0635\u0648\u06CC\u0631 \u062A\u0645\u0631\u06CC\u0646 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u0631\u0627 \u062A\u062D\u0644\u06CC\u0644 \u06A9\u0646 \u0648 \u0642\u062F\u0645\u200C\u0628\u0647\u200C\u06AF\u0627\u0645 \u062D\u0644\u0634 \u06A9\u0646.${userQuestion ? ` \u06CC\u0627\u062F\u062F\u0627\u0634\u062A \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632: ${String(userQuestion).slice(0, 200)}` : ""}`;
      let responseText = "";
      try {
        responseText = await generateGeminiContentWithFallback(
          [
            {
              role: "user",
              parts: [
                { inlineData: { data: cleanBase64, mimeType: extractedMime } },
                { text: promptText }
              ]
            }
          ],
          {
            systemInstruction: IMAGE_SOLVER_SYSTEM_INSTRUCTION,
            temperature: 0.35,
            maxOutputTokens: 700,
            endpointTag: "solve_image",
            identity
          }
        );
      } catch (err) {
        if (err?.message === "GEMINI_API_KEY_MISSING") {
          throw err;
        }
      }
      if (responseText) {
        if (storedProfile) {
          const updatedStored = consumeAiQuota(storedProfile);
          await userStore.saveProfile({ ...storedProfile, ...updatedStored, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }).catch(() => {
          });
        }
        return res.json({
          explanation: responseText,
          remainingRequests: tmCheck.remainingRequests,
          dailyLimit: tmCheck.dailyLimit
        });
      }
      throw new Error("\u0627\u0645\u06A9\u0627\u0646 \u062A\u062D\u0644\u06CC\u0644 \u062A\u0635\u0648\u06CC\u0631 \u0628\u0627 \u0645\u062F\u0644\u200C\u0647\u0627\u06CC \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0634\u062A.");
    } catch (err) {
      console.warn("[Image Solver Quota/Error Fallback]:", err?.message || err);
      if (err?.message === "GEMINI_API_KEY_MISSING") {
        return res.status(500).json({
          error: "\u06A9\u0644\u06CC\u062F API \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0645\u062D\u06CC\u0637\u06CC \u0645\u062A\u063A\u06CC\u0631 GEMINI_API_KEY \u0631\u0627 \u062A\u0646\u0638\u06CC\u0645 \u06A9\u0646\u06CC\u062F."
        });
      }
      return res.json({
        explanation: `\u062A\u0635\u0648\u06CC\u0631 \u062A\u0645\u0631\u06CC\u0646 \u0634\u0645\u0627 \u062F\u0631\u06CC\u0627\u0641\u062A \u0634\u062F! \u{1F4F8}\u{1F989}

\u0627\u0632 \u0622\u0646\u062C\u0627 \u06A9\u0647 \u062F\u0631 \u0627\u06CC\u0646 \u0644\u062D\u0638\u0647 \u062A\u0631\u0627\u0641\u06CC\u06A9 \u067E\u0631\u062F\u0627\u0632\u0634 \u062A\u0635\u0648\u06CC\u0631 \u0628\u0627\u0644\u0627\u0633\u062A\u060C \u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627 \u067E\u06CC\u0634\u0646\u0647\u0627\u062F \u0645\u06CC\u200C\u06A9\u0646\u062F \u0627\u0628\u062A\u062F\u0627 \u0628\u0647 \u0633\u0648\u0627\u0644\u0627\u062A \u062A\u0645\u0631\u06CC\u0646 \u0646\u06AF\u0627\u0647\u06CC \u0628\u06CC\u0646\u062F\u0627\u0632\u06CC\u062F. \u0628\u0631\u0627\u06CC \u062D\u0644 \u0627\u06CC\u0646 \u062A\u0645\u0631\u06CC\u0646\u060C \u06A9\u0627\u0641\u06CC \u0627\u0633\u062A \u0627\u0639\u062F\u0627\u062F \u0631\u0627 \u06CC\u0627\u062F\u062F\u0627\u0634\u062A \u06A9\u0646\u06CC\u062F \u0648 \u0642\u062F\u0645\u200C\u0628\u0647\u200C\u0642\u062F\u0645 \u0628\u0627 \u06A9\u0645\u06A9 \u0631\u0648\u0634 \u06A9\u062A\u0627\u0628 \u062F\u0631\u0633\u06CC \u062D\u0644\u0634 \u06A9\u0646\u06CC\u062F. \u062F\u0648\u0633\u062A \u062F\u0627\u0631\u06CC \u062F\u0631 \u06A9\u062F\u0627\u0645 \u0628\u062E\u0634 \u0628\u06CC\u0634\u062A\u0631 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC\u06CC\u200C\u0627\u062A \u06A9\u0646\u0645\u061F \u2728`,
        isQuotaFallback: true
      });
    }
  });
  router.post(["/api/tutor/generate-quiz", "/tutor/generate-quiz", "/generate-quiz"], async (req, res) => {
    const { chapterId = "patterns", chapterTitle, difficulty = "medium", count = 3 } = req.body;
    const safeCount = Math.min(5, Math.max(1, Number(count) || 3));
    try {
      const identity = tokenManager.resolveIdentity(req);
      const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;
      const tmCheck = await tokenManager.checkAndConsumeRequest(identity, storedProfile, "generate_quiz");
      if (!tmCheck.allowed) {
        const fallbackList2 = SAMPLE_QUIZZES[chapterId] || SAMPLE_QUIZZES["patterns"] || [];
        const questions2 = [...fallbackList2].sort(() => 0.5 - Math.random()).slice(0, safeCount);
        return res.json({ questions: questions2, fallback: true, quotaLimited: true });
      }
      let responseText = "";
      const prompt = `${safeCount} \u0633\u0648\u0627\u0644 \u0686\u0647\u0627\u0631\u06AF\u0632\u06CC\u0646\u0647\u200C\u0627\u06CC \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u0641\u0635\u0644 \xAB${chapterTitle || chapterId}\xBB \u0633\u0637\u062D \xAB${difficulty}\xBB \u0628\u0633\u0627\u0632.`;
      try {
        responseText = await generateGeminiContentWithFallback(prompt, {
          systemInstruction: COMPACT_QUESTION_SYSTEM_PROMPT,
          maxOutputTokens: 1e3,
          endpointTag: "generate_quiz",
          identity,
          responseMimeType: "application/json",
          responseSchema: {
            type: import_genai2.Type.ARRAY,
            description: "\u0641\u0647\u0631\u0633\u062A\u06CC \u0627\u0632 \u0633\u0648\u0627\u0644\u0627\u062A \u0686\u0647\u0627\u0631\u06AF\u0632\u06CC\u0646\u0647\u200C\u0627\u06CC \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646",
            items: {
              type: import_genai2.Type.OBJECT,
              properties: {
                question: { type: import_genai2.Type.STRING, description: "\u0645\u062A\u0646 \u0633\u0648\u0627\u0644 \u0628\u0627 \u0627\u0639\u062F\u0627\u062F \u0641\u0627\u0631\u0633\u06CC \u0648 \u0648\u0627\u0636\u062D" },
                options: {
                  type: import_genai2.Type.ARRAY,
                  items: { type: import_genai2.Type.STRING },
                  description: "4 \u06AF\u0632\u06CC\u0646\u0647 \u0628\u0631\u0627\u06CC \u067E\u0627\u0633\u062E"
                },
                correctAnswerIndex: { type: import_genai2.Type.INTEGER, description: "\u0627\u0646\u062F\u06CC\u0633 \u06AF\u0632\u06CC\u0646\u0647 \u0635\u062D\u06CC\u062D \u0627\u0632 0 \u062A\u0627 3" },
                explanation: { type: import_genai2.Type.STRING, description: "\u062A\u0648\u0636\u06CC\u062D \u06A9\u0648\u062A\u0627\u0647 \u067E\u0627\u0633\u062E" },
                hint: { type: import_genai2.Type.STRING, description: "\u06CC\u06A9 \u0631\u0627\u0647\u0646\u0645\u0627\u06CC\u06CC \u06A9\u0648\u062A\u0627\u0647" }
              },
              required: ["question", "options", "correctAnswerIndex", "explanation", "hint"]
            }
          }
        });
      } catch {
      }
      if (responseText) {
        try {
          const quizData = JSON.parse(responseText);
          if (Array.isArray(quizData) && quizData.length > 0) {
            return res.json({ questions: quizData });
          }
        } catch {
          console.warn("Quiz JSON parse failed, falling back to curriculum bank");
        }
      }
      const fallbackList = SAMPLE_QUIZZES[chapterId] || SAMPLE_QUIZZES["patterns"] || [];
      const questions = [...fallbackList].sort(() => 0.5 - Math.random()).slice(0, count);
      return res.json({ questions, fallback: true });
    } catch {
      const fallbackList = SAMPLE_QUIZZES[chapterId] || SAMPLE_QUIZZES["patterns"] || [];
      return res.json({ questions: fallbackList.slice(0, count), fallback: true });
    }
  });
  router.get(["/api/tutor/daily-tip", "/tutor/daily-tip", "/daily-tip"], async (req, res) => {
    const forceRefresh = req.query.refresh === "true";
    const todayDateStr = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    if (!forceRefresh && dailyTipCache && dailyTipCache.date === todayDateStr && dailyTipCache.tip) {
      tokenManager.recordCacheHitSaved("daily_tip");
      return res.json({ tip: dailyTipCache.tip, cached: true, date: todayDateStr });
    }
    if (forceRefresh && dailyTipCache && dailyTipCache.tip && Date.now() - dailyTipCache.lastAiAt < DAILY_TIP_AI_COOLDOWN_MS) {
      tokenManager.recordCacheHitSaved("daily_tip");
      return res.json({ tip: dailyTipCache.tip, cached: true, cooldown: true, date: todayDateStr });
    }
    const fallbacks = [
      "\u0631\u0627\u0632 \u062C\u062F\u0648\u0644 \u0636\u0631\u0628 \u06F9: \u0627\u0646\u06AF\u0634\u062A\u0627\u0646 \u062F\u0648 \u062F\u0633\u062A\u062A \u0631\u0648 \u0628\u0627\u0632 \u06A9\u0646! \u0628\u0631\u0627\u06CC \u0636\u0631\u0628 \u062F\u0631 \u06F3\u060C \u0627\u0646\u06AF\u0634\u062A \u0633\u0648\u0645 \u0631\u0648 \u062E\u0645 \u06A9\u0646\u061B \u06F2 \u062A\u0627 \u0633\u0645\u062A \u0686\u067E \u0648 \u06F7 \u062A\u0627 \u0633\u0645\u062A \u0631\u0627\u0633\u062A \u06CC\u0639\u0646\u06CC \u06F2\u06F7! \u270B\u2728",
      "\u0646\u06A9\u062A\u0647 \u062A\u0646\u062F \u0648 \u062A\u06CC\u0632: \u0628\u0631\u0627\u06CC \u0628\u0647 \u062F\u0633\u062A \u0622\u0648\u0631\u062F\u0646 \u0645\u062D\u06CC\u0637 \u0647\u0631 \u0634\u06A9\u0644\u06CC\u060C \u06A9\u0627\u0641\u06CC\u0647 \u0645\u062B\u0644 \u06CC\u06A9 \u0645\u0648\u0631\u0686\u0647 \u062F\u0648\u0631 \u062A\u0627 \u062F\u0648\u0631 \u0636\u0644\u0639\u200C\u0647\u0627\u0634 \u0631\u0627\u0647 \u0628\u0631\u06CC \u0648 \u0647\u0645\u0634\u0648\u0646 \u0631\u0648 \u0628\u0627 \u0647\u0645 \u062C\u0645\u0639 \u06A9\u0646\u06CC! \u{1F41C}\u{1F4CF}",
      "\u06CC\u0627\u062F\u062A \u0628\u0627\u0634\u0647 \u062F\u0631 \u06A9\u0633\u0631\u0647\u0627\u060C \u0639\u062F\u062F \u067E\u0627\u06CC\u06CC\u0646\u06CC (\u0645\u062E\u0631\u062C) \u0647\u0645\u06CC\u0634\u0647 \u0645\u06CC\u06AF\u0647 \u06A9\u06CC\u06A9 \u06CC\u0627 \u067E\u06CC\u062A\u0632\u0627\u0645\u0648\u0646 \u0628\u0647 \u0686\u0646\u062F \u062A\u0627 \u062A\u06CC\u06A9\u0647 \u0645\u0633\u0627\u0648\u06CC \u0628\u0631\u06CC\u062F\u0647 \u0634\u062F\u0647! \u{1F355}\u{1F370}",
      "\u062A\u0631\u0641\u0646\u062F \u062C\u0627\u0644\u0628 \u0633\u0627\u0639\u062A \u0628\u0639\u062F\u0627\u0632\u0638\u0647\u0631: \u0647\u0631 \u0648\u0642\u062A \u062E\u0648\u0627\u0633\u062A\u06CC \u0628\u062F\u0648\u0646\u06CC \u0633\u0627\u0639\u062A \u06F3 \u0628\u0639\u062F\u0627\u0632\u0638\u0647\u0631 \u062F\u0631 \u0633\u06CC\u0633\u062A\u0645 \u06F2\u06F4 \u0633\u0627\u0639\u062A\u0647 \u0686\u0646\u062F \u0645\u06CC\u0634\u0647\u060C \u06A9\u0627\u0641\u06CC\u0647 \u0628\u0627 \u06F1\u06F2 \u062C\u0645\u0639\u0634 \u06A9\u0646\u06CC (\u06F3 + \u06F1\u06F2 = \u06F1\u06F5)! \u23F0\u2600\uFE0F",
      "\u0639\u062F\u062F \u06F4 \u0631\u0642\u0645\u06CC \u0627\u0632 \u06F4 \u062A\u0627 \u062E\u0648\u0646\u0647 \u062A\u0634\u06A9\u06CC\u0644 \u0634\u062F\u0647: \u06CC\u06A9\u06CC\u060C \u062F\u0647\u200C\u062A\u0627\u06CC\u06CC\u060C \u0635\u062F\u062A\u0627\u06CC\u06CC \u0648 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC! \u0647\u0631 \u06F1\u06F0 \u062A\u0627 \u0635\u062F\u062A\u0627\u06CC\u06CC \u06CC\u06A9 \u0647\u0632\u0627\u0631\u062A\u0627\u06CC\u06CC \u0645\u06CC\u0633\u0627\u0632\u0647! \u{1F3DB}\uFE0F\u{1F522}"
    ];
    try {
      const identity = tokenManager.resolveIdentity(req);
      const budgetAvailable = await tokenManager.isGlobalBudgetAvailable();
      if (!budgetAvailable) {
        const randomTip2 = fallbacks[Math.floor(Math.random() * fallbacks.length)];
        dailyTipCache = { date: todayDateStr, tip: randomTip2, lastAiAt: Date.now() };
        return res.json({ tip: randomTip2, cached: false, fallback: true, date: todayDateStr });
      }
      const prompt = "\u06CC\u06A9 \u0646\u06A9\u062A\u0647 \u0631\u06CC\u0627\u0636\u06CC \u062C\u0627\u0644\u0628 \u0648 \u0628\u0633\u06CC\u0627\u0631 \u06A9\u0648\u062A\u0627\u0647 \u0628\u0631\u0627\u06CC \u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u06A9\u0644\u0627\u0633 \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646 \u0628\u0646\u0648\u06CC\u0633.";
      let responseText = "";
      try {
        responseText = await generateGeminiContentWithFallback(prompt, {
          systemInstruction: DAILY_TIP_SYSTEM_INSTRUCTION,
          temperature: 0.7,
          maxOutputTokens: 180,
          endpointTag: "daily_tip",
          identity
        });
      } catch {
      }
      if (responseText) {
        dailyTipCache = { date: todayDateStr, tip: responseText.trim(), lastAiAt: Date.now() };
        return res.json({ tip: responseText.trim(), cached: false, date: todayDateStr });
      }
      const randomTip = fallbacks[Math.floor(Math.random() * fallbacks.length)];
      dailyTipCache = { date: todayDateStr, tip: randomTip, lastAiAt: Date.now() };
      return res.json({ tip: randomTip, cached: false, fallback: true, date: todayDateStr });
    } catch {
      const randomTip = fallbacks[Math.floor(Math.random() * fallbacks.length)];
      return res.json({ tip: randomTip, cached: false, fallback: true, date: todayDateStr });
    }
  });
  return router;
}

// src/server/routes/userRouter.ts
var import_crypto3 = __toESM(require("crypto"), 1);
var import_express2 = __toESM(require("express"), 1);

// src/utils/mistakeStore.ts
var cachedKv3 = null;
var kvAttempted3 = false;
async function getSafeKv3() {
  if (kvAttempted3) return cachedKv3;
  kvAttempted3 = true;
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      const kvModule = await import("@vercel/kv");
      cachedKv3 = kvModule.kv || kvModule.default?.kv || kvModule;
      return cachedKv3;
    } catch (e) {
      console.warn("[mistakeStore] Failed to load KV client dynamically:", e);
    }
  }
  return null;
}
var inMemoryMistakes = /* @__PURE__ */ new Map();
var saveMistake = async (userId, mistake) => {
  const newMistake = {
    ...mistake,
    id: Date.now().toString(),
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    resolved: false
  };
  const key = `mistakes:${userId}`;
  const kv = await getSafeKv3();
  if (kv && typeof kv.get === "function" && typeof kv.set === "function") {
    try {
      const current = await kv.get(key) || [];
      const updated = [newMistake, ...Array.isArray(current) ? current : []].slice(0, 50);
      await kv.set(key, updated);
      return newMistake;
    } catch (err) {
      console.warn("[KV] Error saving mistake, falling back to local storage:", err);
    }
  }
  if (typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(`local_${key}`);
      const current = raw ? JSON.parse(raw) : [];
      const updated = [newMistake, ...current].slice(0, 50);
      localStorage.setItem(`local_${key}`, JSON.stringify(updated));
    } catch (e) {
    }
  } else {
    const current = inMemoryMistakes.get(key) || [];
    inMemoryMistakes.set(key, [newMistake, ...current].slice(0, 50));
  }
  return newMistake;
};
var getMistakes = async (userId) => {
  const key = `mistakes:${userId}`;
  const kv = await getSafeKv3();
  if (kv && typeof kv.get === "function") {
    try {
      const stored = await kv.get(key);
      if (Array.isArray(stored)) return stored;
    } catch (err) {
      console.warn("[KV] Error getting mistakes:", err);
    }
  }
  if (typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(`local_${key}`);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }
  return inMemoryMistakes.get(key) || [];
};
var resolveMistake = async (userId, mistakeId) => {
  const key = `mistakes:${userId}`;
  const kv = await getSafeKv3();
  if (kv && typeof kv.get === "function" && typeof kv.set === "function") {
    try {
      const current2 = await kv.get(key) || [];
      if (Array.isArray(current2)) {
        const updated2 = current2.map((m) => m.id === mistakeId ? { ...m, resolved: true } : m);
        await kv.set(key, updated2);
        return updated2.filter((m) => m.resolved).length;
      }
    } catch (err) {
      console.warn("[KV] Error resolving mistake:", err);
    }
  }
  if (typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(`local_${key}`);
      const current2 = raw ? JSON.parse(raw) : [];
      const updated2 = current2.map((m) => m.id === mistakeId ? { ...m, resolved: true } : m);
      localStorage.setItem(`local_${key}`, JSON.stringify(updated2));
      return updated2.filter((m) => m.resolved).length;
    } catch (e) {
      return 0;
    }
  }
  const current = inMemoryMistakes.get(key) || [];
  const updated = current.map((m) => m.id === mistakeId ? { ...m, resolved: true } : m);
  inMemoryMistakes.set(key, updated);
  return updated.filter((m) => m.resolved).length;
};
var deleteMistakesForUser = async (userId) => {
  const key = `mistakes:${userId}`;
  const kv = await getSafeKv3();
  if (kv && typeof kv.del === "function") {
    try {
      await kv.del(key);
    } catch (err) {
      console.warn("[KV] Error deleting mistakes:", err);
    }
  }
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.removeItem(`local_${key}`);
    } catch {
    }
  }
  inMemoryMistakes.delete(key);
};

// src/services/smsService.ts
var KavenegarSmsService = class {
  constructor(apiKey, templateName, senderNumber) {
    this.apiKey = apiKey || process.env.KAVENEGAR_API_KEY || "";
    this.templateName = templateName || process.env.KAVENEGAR_OTP_TEMPLATE || "math-tutor-otp";
    this.senderNumber = senderNumber || process.env.KAVENEGAR_SENDER;
  }
  async sendOtp(phoneNumber, code) {
    if (!this.apiKey) {
      console.warn("[SMS] \u06A9\u0644\u06CC\u062F KAVENEGAR_API_KEY \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A. \u0627\u0631\u0633\u0627\u0644 \u0628\u0647 \u0635\u0648\u0631\u062A \u0634\u0628\u06CC\u0647\u200C\u0633\u0627\u0632\u06CC \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F.");
      return { success: true, messageId: "mock_" + Date.now() };
    }
    const cleanPhone = phoneNumber.replace(/[^\d]/g, "");
    try {
      const lookupUrl = `https://api.kavenegar.com/v1/${this.apiKey}/verify/lookup.json`;
      const lookupParams = new URLSearchParams({
        receptor: cleanPhone,
        token: code,
        template: this.templateName
      });
      const response = await fetch(`${lookupUrl}?${lookupParams.toString()}`, {
        method: "GET",
        headers: { "Accept": "application/json" }
      });
      const data = await response.json();
      if (response.ok && data.return?.status === 200) {
        const msgId = data.entries?.[0]?.messageid?.toString();
        console.log(`[SMS] OTP Sent: success, Kavenegar Status: 200, MessageId: ${msgId}`);
        return { success: true, messageId: msgId };
      }
      const status = data.return?.status;
      const errorMsg = data.return?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0648\u0628\u200C\u0633\u0631\u0648\u06CC\u0633 \u06A9\u0627\u0648\u0647\u200C\u0646\u06AF\u0627\u0631";
      console.error(`[SMS] OTP Sent: fail, Kavenegar Status: ${status}, Error: ${errorMsg}`);
      if (this.senderNumber) {
        console.log("[SMS] Fallback to direct send...");
        return await this.sendSimpleSms(cleanPhone, code);
      }
      return { success: false, error: `${errorMsg} (\u06A9\u062F \u062E\u0637\u0627: ${status})` };
    } catch (err) {
      console.error("[Kavenegar Network Error]", err);
      if (this.senderNumber) {
        return await this.sendSimpleSms(cleanPhone, code);
      }
      return { success: false, error: err?.message || "\u0639\u062F\u0645 \u0627\u0645\u06A9\u0627\u0646 \u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u0633\u0627\u0645\u0627\u0646\u0647 \u067E\u06CC\u0627\u0645\u06A9 \u06A9\u0627\u0648\u0647\u200C\u0646\u06AF\u0627\u0631" };
    }
  }
  /**
   * ارسال پیامک ساده در صورت عدم تایید یا غیاب الگوی Verify
   */
  async sendSimpleSms(cleanPhone, code) {
    try {
      const sendUrl = `https://api.kavenegar.com/v1/${this.apiKey}/sms/send.json`;
      const messageText = `\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0648\u0631\u0648\u062F \u0628\u0647 \u0622\u0645\u0648\u0632\u06AF\u0627\u0631 \u0631\u06CC\u0627\u0636\u06CC \u0633\u0648\u0645 \u062F\u0628\u0633\u062A\u0627\u0646:
${code}
\u0627\u0639\u062A\u0628\u0627\u0631: \u06F3 \u062F\u0642\u06CC\u0642\u0647`;
      const sendParams = new URLSearchParams({
        receptor: cleanPhone,
        message: messageText,
        sender: this.senderNumber || ""
      });
      const res = await fetch(`${sendUrl}?${sendParams.toString()}`, {
        method: "POST",
        headers: { "Accept": "application/json" }
      });
      const data = await res.json();
      if (res.ok && data.return?.status === 200) {
        return { success: true, messageId: data.entries?.[0]?.messageid?.toString() };
      }
      return { success: false, error: data.return?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0627\u0631\u0633\u0627\u0644 \u067E\u06CC\u0627\u0645\u06A9 \u0639\u0627\u062F\u06CC \u06A9\u0627\u0648\u0647\u200C\u0646\u06AF\u0627\u0631" };
    } catch (sendErr) {
      return { success: false, error: sendErr?.message || "\u062E\u0637\u0627\u06CC \u0634\u0628\u06A9\u0647 \u062F\u0631 \u0627\u0631\u0633\u0627\u0644 \u067E\u06CC\u0627\u0645\u06A9 \u06A9\u0627\u0648\u0647\u200C\u0646\u06AF\u0627\u0631" };
    }
  }
};
var MockDevSmsService = class {
  async sendOtp(phoneNumber, code) {
    const maskedPhone = phoneNumber && phoneNumber.length >= 7 ? `${phoneNumber.slice(0, 4)}***${phoneNumber.slice(-4)}` : "\u06F0\u06F9***";
    const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
    console.log(`
=================================================`);
    console.log(`\u{1F4F1} [SMS SERVICE - DEV MOCK MODE]`);
    console.log(`\u0628\u0647 \u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644: ${maskedPhone}`);
    if (!isProd) {
      console.log(`\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0648\u0631\u0648\u062F: [ ${code} ]`);
    }
    console.log(`\u0645\u062F\u062A \u0627\u0639\u062A\u0628\u0627\u0631: \u06F3 \u062F\u0642\u06CC\u0642\u0647`);
    console.log(`\u0648\u0636\u0639\u06CC\u062A \u06A9\u0627\u0648\u0647\u200C\u0646\u06AF\u0627\u0631: \u06A9\u0644\u06CC\u062F \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647\u061B \u062F\u0631 \u062D\u0627\u0644\u062A \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC`);
    console.log(`=================================================
`);
    return { success: true, messageId: "mock_" + Date.now() };
  }
};
function getSmsService() {
  const apiKey = process.env.KAVENEGAR_API_KEY;
  if (apiKey && apiKey.trim().length > 10) {
    return new KavenegarSmsService(apiKey.trim());
  }
  return new MockDevSmsService();
}

// src/services/paymentStore.ts
var import_crypto2 = __toESM(require("crypto"), 1);
var INTENT_TTL_SECONDS = 60 * 60 * 2;
function isKvAvailable() {
  return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
}
async function kvGet(key) {
  if (!isKvAvailable()) return null;
  try {
    const res = await fetch(`${process.env.KV_REST_API_URL}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` }
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.result) return null;
    return typeof data.result === "string" ? JSON.parse(data.result) : data.result;
  } catch (err) {
    console.warn("[PaymentStore] KV get failed, falling back to memory:", err);
    return null;
  }
}
async function kvSet(key, value, exSeconds) {
  if (!isKvAvailable()) return;
  try {
    const suffix = exSeconds ? `?EX=${exSeconds}` : "";
    await fetch(`${process.env.KV_REST_API_URL}/set/${encodeURIComponent(key)}${suffix}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(value)
    });
  } catch (err) {
    console.warn("[PaymentStore] KV set failed, falling back to memory:", err);
  }
}
function buildReceiptKey(provider, tokenOrRef) {
  const hash = import_crypto2.default.createHash("sha256").update(`${provider}:${tokenOrRef.trim()}`).digest("hex");
  return `${provider}:${hash}`;
}
var MemoryOrKvPaymentStore = class {
  constructor() {
    this.intents = /* @__PURE__ */ new Map();
    this.authorityIndex = /* @__PURE__ */ new Map();
    this.transactionsByReceipt = /* @__PURE__ */ new Map();
    this.userHistory = /* @__PURE__ */ new Map();
  }
  async saveIntent(intent) {
    this.intents.set(intent.intentId, intent);
    await kvSet(`pay:intent:${intent.intentId}`, intent, INTENT_TTL_SECONDS);
    if (intent.authority) {
      this.authorityIndex.set(intent.authority, intent.intentId);
      await kvSet(`pay:auth:${intent.authority}`, intent.intentId, INTENT_TTL_SECONDS);
    }
  }
  async getIntent(intentId) {
    const clean = intentId.trim();
    const remote = await kvGet(`pay:intent:${clean}`);
    if (remote) {
      this.intents.set(clean, remote);
      return remote;
    }
    return this.intents.get(clean) || null;
  }
  async getIntentByAuthority(authority) {
    const clean = authority.trim();
    const remoteIntentId = await kvGet(`pay:auth:${clean}`);
    const intentId = remoteIntentId || this.authorityIndex.get(clean);
    if (!intentId) return null;
    return this.getIntent(intentId);
  }
  async markIntentStatus(intentId, status) {
    const existing = await this.getIntent(intentId);
    if (!existing) return;
    existing.status = status;
    await this.saveIntent(existing);
  }
  async getVerifiedByReceiptKey(receiptKey) {
    const remote = await kvGet(`pay:receipt:${receiptKey}`);
    if (remote) {
      this.transactionsByReceipt.set(receiptKey, remote);
      return remote;
    }
    return this.transactionsByReceipt.get(receiptKey) || null;
  }
  async saveVerifiedTransaction(tx) {
    this.transactionsByReceipt.set(tx.receiptKey, tx);
    await kvSet(`pay:receipt:${tx.receiptKey}`, tx);
    const existingList = await this.getUserTransactions(tx.userId);
    const updatedList = [tx, ...existingList.filter((item) => item.transactionId !== tx.transactionId)].slice(0, 30);
    this.userHistory.set(tx.userId, updatedList);
    await kvSet(`pay:user_txns:${tx.userId}`, updatedList);
  }
  async getUserTransactions(userId) {
    const clean = userId.trim();
    const remote = await kvGet(`pay:user_txns:${clean}`);
    if (Array.isArray(remote)) {
      this.userHistory.set(clean, remote);
      return remote;
    }
    return this.userHistory.get(clean) || [];
  }
  async deleteUserPaymentData(userId) {
    const clean = userId.trim();
    if (!clean) return;
    this.userHistory.delete(clean);
    for (const [id, intent] of this.intents.entries()) {
      if (intent.userId === clean) {
        this.intents.delete(id);
      }
    }
    for (const [key, tx] of this.transactionsByReceipt.entries()) {
      if (tx.userId === clean) {
        this.transactionsByReceipt.set(key, {
          ...tx,
          userId: "erased_user"
        });
      }
    }
    if (isKvAvailable()) {
      try {
        await fetch(`${process.env.KV_REST_API_URL}/del/${encodeURIComponent(`pay:user_txns:${clean}`)}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}` }
        });
      } catch (err) {
        console.warn("[PaymentStore] KV delete failed:", err);
      }
    }
  }
  clearMemory() {
    this.intents.clear();
    this.authorityIndex.clear();
    this.transactionsByReceipt.clear();
    this.userHistory.clear();
  }
};
var paymentStore = new MemoryOrKvPaymentStore();

// src/services/reportStore.ts
var cachedKv4 = null;
var kvLoadAttempted2 = false;
async function getSafeKv4() {
  if (kvLoadAttempted2) return cachedKv4;
  kvLoadAttempted2 = true;
  if (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN) {
    try {
      const kvModule = await import("@vercel/kv");
      cachedKv4 = kvModule.kv || kvModule.default?.kv || kvModule;
      return cachedKv4;
    } catch (err) {
      console.warn("[ReportStore] @vercel/kv could not be loaded, using memory fallback:", err);
    }
  }
  return null;
}
var memoryReportsMap = /* @__PURE__ */ new Map();
var memoryPendingKeys = [];
var memoryReviewedKeys = [];
function sanitizeText(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;").replace(/\//g, "&#x2F;");
}
var ReportStoreService = class {
  async saveReport(request) {
    const timestamp = request.timestamp || Date.now();
    const key = `report:${timestamp}:${request.messageId}`;
    const sanitizedExplanation = sanitizeText(request.explanation);
    const sanitizedQuestion = sanitizeText(request.question);
    const reportItem = {
      id: key,
      sessionId: request.sessionId,
      messageId: request.messageId,
      question: sanitizedQuestion,
      aiResponse: request.aiResponse,
      issueType: request.issueType,
      explanation: sanitizedExplanation,
      userId: request.userId,
      timestamp,
      status: "pending"
    };
    const kv = await getSafeKv4();
    if (kv && typeof kv.set === "function") {
      try {
        const TTL_90_DAYS = 90 * 24 * 60 * 60;
        await kv.set(key, JSON.stringify(reportItem), { ex: TTL_90_DAYS });
        if (typeof kv.lpush === "function") {
          await kv.lpush("reports:pending", key);
          if (typeof kv.ltrim === "function") {
            await kv.ltrim("reports:pending", 0, 499);
          }
        }
      } catch (err) {
        console.warn("[ReportStore] KV save failed, falling back to memory:", err);
      }
    }
    memoryReportsMap.set(key, reportItem);
    if (!memoryPendingKeys.includes(key)) {
      memoryPendingKeys.unshift(key);
      if (memoryPendingKeys.length > 500) memoryPendingKeys.pop();
    }
    console.log(`[ReportService] New report filed (Type: ${request.issueType}, Message: ${request.messageId})`);
    return reportItem;
  }
  async getAllReports(options = {}) {
    const kv = await getSafeKv4();
    let reportsList = [];
    if (kv && typeof kv.lrange === "function") {
      try {
        const pendingKeys = await kv.lrange("reports:pending", 0, -1) || [];
        const reviewedKeys = await kv.lrange("reports:reviewed", 0, -1) || [];
        const allKeys = Array.from(/* @__PURE__ */ new Set([...pendingKeys, ...reviewedKeys]));
        for (const k of allKeys) {
          const raw = await kv.get(k);
          if (raw) {
            const item = typeof raw === "string" ? JSON.parse(raw) : raw;
            reportsList.push(item);
          }
        }
      } catch (err) {
        console.warn("[ReportStore] KV read failed, using memory:", err);
      }
    }
    if (reportsList.length === 0) {
      reportsList = Array.from(memoryReportsMap.values());
    }
    reportsList.sort((a, b) => b.timestamp - a.timestamp);
    if (options.status && options.status !== "all") {
      reportsList = reportsList.filter((r) => r.status === options.status);
    }
    if (options.issueType && options.issueType !== "all") {
      reportsList = reportsList.filter((r) => r.issueType === options.issueType);
    }
    if (options.search && options.search.trim()) {
      const q = options.search.trim().toLowerCase();
      reportsList = reportsList.filter(
        (r) => r.question && r.question.toLowerCase().includes(q) || r.explanation && r.explanation.toLowerCase().includes(q) || r.userId && r.userId.toLowerCase().includes(q) || r.aiResponse && r.aiResponse.toLowerCase().includes(q)
      );
    }
    return reportsList;
  }
  async markReviewed(reportKey) {
    const report = memoryReportsMap.get(reportKey);
    const kv = await getSafeKv4();
    if (kv) {
      try {
        const raw = await kv.get(reportKey);
        if (raw) {
          const item = typeof raw === "string" ? JSON.parse(raw) : raw;
          item.status = "reviewed";
          item.reviewedAt = (/* @__PURE__ */ new Date()).toISOString();
          await kv.set(reportKey, JSON.stringify(item));
          if (typeof kv.lrem === "function") {
            await kv.lrem("reports:pending", 0, reportKey);
          }
          if (typeof kv.lpush === "function") {
            await kv.lpush("reports:reviewed", reportKey);
          }
        }
      } catch (err) {
        console.warn("[ReportStore] KV markReviewed failed:", err);
      }
    }
    if (report) {
      report.status = "reviewed";
      report.reviewedAt = (/* @__PURE__ */ new Date()).toISOString();
      const pIdx = memoryPendingKeys.indexOf(reportKey);
      if (pIdx > -1) memoryPendingKeys.splice(pIdx, 1);
      if (!memoryReviewedKeys.includes(reportKey)) memoryReviewedKeys.unshift(reportKey);
      return true;
    }
    return true;
  }
  async deleteReport(reportKey) {
    const kv = await getSafeKv4();
    if (kv) {
      try {
        if (typeof kv.del === "function") await kv.del(reportKey);
        if (typeof kv.lrem === "function") {
          await kv.lrem("reports:pending", 0, reportKey);
          await kv.lrem("reports:reviewed", 0, reportKey);
        }
      } catch (err) {
        console.warn("[ReportStore] KV delete failed:", err);
      }
    }
    memoryReportsMap.delete(reportKey);
    const pIdx = memoryPendingKeys.indexOf(reportKey);
    if (pIdx > -1) memoryPendingKeys.splice(pIdx, 1);
    const rIdx = memoryReviewedKeys.indexOf(reportKey);
    if (rIdx > -1) memoryReviewedKeys.splice(rIdx, 1);
    return true;
  }
  async deleteReportsForUser(userId) {
    const cleanId = (userId || "").trim();
    if (!cleanId) return 0;
    const all = await this.getAllReports();
    const matching = all.filter((r) => r.userId === cleanId);
    for (const item of matching) {
      await this.deleteReport(item.id);
    }
    return matching.length;
  }
};
var reportStore = new ReportStoreService();

// src/server/routes/userRouter.ts
var leaderboardStore = /* @__PURE__ */ new Map([
  ["sara_m", {
    id: "sara_m",
    name: "\u0633\u0627\u0631\u0627 \u0645\u062D\u0645\u062F\u06CC",
    avatar: "fox",
    stars: 185,
    level: 7,
    solvedCount: 124,
    weeklyStars: 42,
    monthlyStars: 110,
    yearlyStars: 185,
    unlockedBadges: ["b1", "b2", "b3", "b4"],
    chapterMastery: { patterns: 95, place_value: 90, fractions: 85, multiplication_division: 80, perimeter_area: 75 },
    lastActive: (/* @__PURE__ */ new Date()).toISOString()
  }],
  ["amir_r", {
    id: "amir_r",
    name: "\u0627\u0645\u06CC\u0631\u0631\u0636\u0627 \u0631\u0636\u0627\u06CC\u06CC",
    avatar: "lion",
    stars: 162,
    level: 6,
    solvedCount: 98,
    weeklyStars: 38,
    monthlyStars: 92,
    yearlyStars: 162,
    unlockedBadges: ["b1", "b2", "b3"],
    chapterMastery: { patterns: 90, place_value: 88, fractions: 80, multiplication_division: 75 },
    lastActive: (/* @__PURE__ */ new Date()).toISOString()
  }],
  ["kian_h", {
    id: "kian_h",
    name: "\u06A9\u06CC\u0627\u0646 \u062D\u0633\u06CC\u0646\u06CC",
    avatar: "bear",
    stars: 145,
    level: 5,
    solvedCount: 86,
    weeklyStars: 35,
    monthlyStars: 85,
    yearlyStars: 145,
    unlockedBadges: ["b1", "b2"],
    chapterMastery: { patterns: 88, place_value: 85, fractions: 75 },
    lastActive: (/* @__PURE__ */ new Date()).toISOString()
  }],
  ["ava_a", {
    id: "ava_a",
    name: "\u0622\u0648\u0627 \u0627\u062D\u0645\u062F\u06CC",
    avatar: "owl",
    stars: 128,
    level: 5,
    solvedCount: 74,
    weeklyStars: 28,
    monthlyStars: 70,
    yearlyStars: 128,
    unlockedBadges: ["b1", "b3"],
    chapterMastery: { patterns: 82, place_value: 80, fractions: 70 },
    lastActive: (/* @__PURE__ */ new Date()).toISOString()
  }],
  ["mamin_k", {
    id: "mamin_k",
    name: "\u0645\u062D\u0645\u062F\u0627\u0645\u06CC\u0646 \u06A9\u0631\u06CC\u0645\u06CC",
    avatar: "rabbit",
    stars: 110,
    level: 4,
    solvedCount: 62,
    weeklyStars: 22,
    monthlyStars: 60,
    yearlyStars: 110,
    unlockedBadges: ["b1"],
    chapterMastery: { patterns: 80, place_value: 75 },
    lastActive: (/* @__PURE__ */ new Date()).toISOString()
  }],
  ["raha_k", {
    id: "raha_k",
    name: "\u0631\u0647\u0627 \u06A9\u0627\u0638\u0645\u06CC",
    avatar: "panda",
    stars: 95,
    level: 4,
    solvedCount: 51,
    weeklyStars: 19,
    monthlyStars: 52,
    yearlyStars: 95,
    unlockedBadges: ["b1"],
    chapterMastery: { patterns: 78, place_value: 70 },
    lastActive: (/* @__PURE__ */ new Date()).toISOString()
  }],
  ["soheil_z", {
    id: "soheil_z",
    name: "\u0633\u0647\u06CC\u0644 \u0632\u0627\u0631\u0639\u06CC",
    avatar: "fox",
    stars: 88,
    level: 3,
    solvedCount: 45,
    weeklyStars: 15,
    monthlyStars: 45,
    yearlyStars: 88,
    unlockedBadges: ["b1"],
    chapterMastery: { patterns: 75, place_value: 65 },
    lastActive: (/* @__PURE__ */ new Date()).toISOString()
  }],
  ["fateme_s", {
    id: "fateme_s",
    name: "\u0641\u0627\u0637\u0645\u0647 \u0633\u0627\u062F\u0627\u062A \u0645\u0648\u0633\u0648\u06CC",
    avatar: "owl",
    stars: 76,
    level: 3,
    solvedCount: 38,
    weeklyStars: 12,
    monthlyStars: 40,
    yearlyStars: 76,
    unlockedBadges: ["b1"],
    chapterMastery: { patterns: 70, place_value: 60 },
    lastActive: (/* @__PURE__ */ new Date()).toISOString()
  }]
]);
var otpStore = /* @__PURE__ */ new Map();
function createUserRouter() {
  const router = import_express2.default.Router();
  router.get("/api/user/mistakes/:userId", requireStudentAuth, async (req, res) => {
    try {
      const authPhone = req.authenticatedPhone;
      const requestedId = String(req.params.userId || "").trim().replace(/[^\d+]/g, "");
      if (requestedId !== authPhone) {
        return res.status(403).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632 \u0628\u0647 \u062F\u0641\u062A\u0631\u0686\u0647 \u0627\u0634\u062A\u0628\u0627\u0647\u0627\u062A \u06A9\u0627\u0631\u0628\u0631 \u062F\u06CC\u06AF\u0631." });
      }
      const mistakes = await getMistakes(authPhone);
      res.json({ mistakes });
    } catch {
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u0627\u0634\u062A\u0628\u0627\u0647\u0627\u062A" });
    }
  });
  router.post("/api/user/mistakes", requireStudentAuth, async (req, res) => {
    try {
      const authPhone = req.authenticatedPhone;
      const { userId, mistake } = req.body || {};
      const requestedId = userId ? String(userId).trim().replace(/[^\d+]/g, "") : authPhone;
      if (requestedId !== authPhone) {
        return res.status(403).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632 \u0628\u0647 \u062B\u0628\u062A \u0627\u0634\u062A\u0628\u0627\u0647 \u0628\u0631\u0627\u06CC \u06A9\u0627\u0631\u0628\u0631 \u062F\u06CC\u06AF\u0631." });
      }
      if (!mistake || typeof mistake !== "object") {
        return res.status(400).json({ error: "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0627\u0634\u062A\u0628\u0627\u0647 \u0646\u0627\u0642\u0635 \u0627\u0633\u062A." });
      }
      const saved = await saveMistake(authPhone, mistake);
      res.json({ success: true, mistake: saved });
    } catch {
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0630\u062E\u06CC\u0631\u0647 \u0627\u0634\u062A\u0628\u0627\u0647" });
    }
  });
  router.post("/api/user/mistakes/resolve", requireStudentAuth, async (req, res) => {
    try {
      const authPhone = req.authenticatedPhone;
      const { userId, mistakeId } = req.body || {};
      const requestedId = userId ? String(userId).trim().replace(/[^\d+]/g, "") : authPhone;
      if (requestedId !== authPhone) {
        return res.status(403).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632 \u0628\u0647 \u0648\u06CC\u0631\u0627\u06CC\u0634 \u0627\u0634\u062A\u0628\u0627\u0647\u0627\u062A \u06A9\u0627\u0631\u0628\u0631 \u062F\u06CC\u06AF\u0631." });
      }
      if (!mistakeId) {
        return res.status(400).json({ error: "\u0634\u0646\u0627\u0633\u0647 \u0627\u0634\u062A\u0628\u0627\u0647 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
      }
      const resolvedCount = await resolveMistake(authPhone, String(mistakeId));
      res.json({ success: true, resolvedCount });
    } catch {
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0628\u0647\u200C\u0631\u0648\u0632\u0631\u0633\u0627\u0646\u06CC \u0627\u0634\u062A\u0628\u0627\u0647" });
    }
  });
  router.get("/api/leaderboard", (req, res) => {
    try {
      const timeframe = req.query.timeframe || "weekly";
      const users = Array.from(leaderboardStore.values());
      users.sort((a, b) => {
        if (timeframe === "weekly") return b.weeklyStars - a.weeklyStars || b.stars - a.stars;
        if (timeframe === "monthly") return b.monthlyStars - a.monthlyStars || b.stars - a.stars;
        return b.yearlyStars - a.yearlyStars || b.stars - a.stars;
      });
      const rankedUsers = users.map((user, idx) => ({
        ...user,
        id: /^09\d{9}$/.test(user.id) ? `stu_${import_crypto3.default.createHash("sha256").update(user.id).digest("hex").slice(0, 12)}` : user.id,
        phoneNumber: void 0,
        rank: idx + 1
      }));
      res.json({ timeframe, users: rankedUsers });
    } catch (err) {
      console.error("Error fetching leaderboard:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u062C\u062F\u0648\u0644 \u0628\u0631\u062A\u0631\u06CC\u0646\u200C\u0647\u0627" });
    }
  });
  router.post("/api/leaderboard/sync", (req, res) => {
    try {
      const { userId, name, avatar, stars, level, solvedCount, unlockedBadges, chapterMastery } = req.body;
      if (!userId || !name) {
        return res.status(400).json({ error: "\u0634\u0646\u0627\u0633\u0647 \u06A9\u0627\u0631\u0628\u0631 \u0648 \u0646\u0627\u0645 \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
      }
      const safeUserId = /^09\d{9}$/.test(String(userId)) ? `stu_${import_crypto3.default.createHash("sha256").update(String(userId)).digest("hex").slice(0, 12)}` : String(userId).slice(0, 64);
      const existing = leaderboardStore.get(safeUserId);
      const prevWeekly = existing?.weeklyStars || 0;
      const prevMonthly = existing?.monthlyStars || 0;
      const prevYearly = existing?.yearlyStars || 0;
      const starDiff = stars - (existing?.stars || 0);
      const updatedEntry = {
        id: safeUserId,
        name: String(name).slice(0, 32) || "\u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u06A9\u0648\u0634\u0627",
        avatar: avatar || "fox",
        phoneNumber: "",
        stars: stars || 0,
        level: level || 1,
        solvedCount: solvedCount || 0,
        weeklyStars: Math.max(0, prevWeekly + (starDiff > 0 ? starDiff : 0)),
        monthlyStars: Math.max(0, prevMonthly + (starDiff > 0 ? starDiff : 0)),
        yearlyStars: Math.max(stars || 0, prevYearly),
        unlockedBadges: unlockedBadges || [],
        chapterMastery: chapterMastery || {},
        lastActive: (/* @__PURE__ */ new Date()).toISOString()
      };
      leaderboardStore.set(safeUserId, updatedEntry);
      res.json({
        success: true,
        entry: { ...updatedEntry, phoneNumber: void 0 }
      });
    } catch (err) {
      console.error("Error syncing leaderboard:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC \u06A9\u0627\u0631\u0646\u0627\u0645\u0647" });
    }
  });
  router.get("/api/leaderboard/report-card/:userId", (req, res) => {
    try {
      const { userId } = req.params;
      const user = leaderboardStore.get(userId);
      if (!user) {
        return res.status(404).json({ error: "\u06A9\u0627\u0631\u0646\u0627\u0645\u0647 \u06A9\u0627\u0631\u0628\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      }
      res.json({ reportCard: { ...user, phoneNumber: void 0 } });
    } catch (err) {
      console.error("Error fetching public report card:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u06A9\u0627\u0631\u0646\u0627\u0645\u0647 \u0639\u0645\u0648\u0645\u06CC" });
    }
  });
  router.post("/api/auth/send-otp", async (req, res) => {
    try {
      const { phoneNumber } = req.body;
      if (!phoneNumber || typeof phoneNumber !== "string") {
        return res.status(400).json({ error: "\u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0648\u0627\u0631\u062F \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      const cleanPhone = phoneNumber.trim().replace(/[^\d+]/g, "");
      if (!/^09\d{9}$/.test(cleanPhone) && !/^\+989\d{9}$/.test(cleanPhone)) {
        return res.status(400).json({
          error: "\u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0648\u0627\u0631\u062F \u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A. \u0646\u0645\u0648\u0646\u0647 \u0645\u0639\u062A\u0628\u0631: 09123456789"
        });
      }
      const clientIp = req.headers["x-vercel-forwarded-for"]?.split(",")[0]?.trim() || req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "anonymous-ip";
      const [ipOtpRate, phoneOtpRate] = await Promise.all([
        checkRateLimit(clientIp, 10, 600, "rl_otp_ip"),
        checkRateLimit(cleanPhone, 5, 600, "rl_otp_phone")
      ]);
      if (!ipOtpRate.success || !phoneOtpRate.success) {
        return res.status(429).json({
          error: "\u062F\u0631\u062E\u0648\u0627\u0633\u062A \u0627\u0631\u0633\u0627\u0644 \u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0686\u0646\u062F \u062F\u0642\u06CC\u0642\u0647 \u0635\u0628\u0631 \u06A9\u0646\u06CC\u062F."
        });
      }
      const existingRecord = otpStore.get(cleanPhone);
      const now = Date.now();
      if (existingRecord?.lockedUntil && now < existingRecord.lockedUntil) {
        const waitSeconds = Math.ceil((existingRecord.lockedUntil - now) / 1e3);
        return res.status(429).json({
          error: `\u062A\u0639\u062F\u0627\u062F \u062A\u0644\u0627\u0634\u200C\u0647\u0627\u06CC \u0646\u0627\u0645\u0648\u0641\u0642 \u0634\u0645\u0627 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0628\u0648\u062F\u0647 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B ${waitSeconds} \u062B\u0627\u0646\u06CC\u0647 \u062F\u06CC\u06AF\u0631 \u0635\u0628\u0631 \u06A9\u0646\u06CC\u062F.`
        });
      }
      const code = import_crypto3.default.randomInt(1e3, 1e4).toString();
      const expiresAt = now + 3 * 60 * 1e3;
      otpStore.set(cleanPhone, { code, expiresAt, attempts: 0 });
      const activeSmsService = getSmsService();
      const smsResult = await activeSmsService.sendOtp(cleanPhone, code);
      if (!smsResult.success) {
        console.error(`[AUTH OTP] SMS Send Fail: ${smsResult.error}`);
        return res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0627\u0631\u0633\u0627\u0644 \u067E\u06CC\u0627\u0645\u06A9. \u0644\u0637\u0641\u0627\u064B \u0628\u0639\u062F\u0627\u064B \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F." });
      }
      res.json({
        success: true,
        message: "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u06F4 \u0631\u0642\u0645\u06CC \u067E\u06CC\u0627\u0645\u06A9 \u0634\u062F.",
        demoCode: !IS_PRODUCTION ? code : void 0,
        expiresInSeconds: 180
      });
    } catch (err) {
      console.error("Error sending OTP:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0627\u0631\u0633\u0627\u0644 \u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F" });
    }
  });
  router.post("/api/auth/verify-otp", async (req, res) => {
    try {
      const { phoneNumber, code, studentName } = req.body;
      if (!phoneNumber || !code) {
        return res.status(400).json({ error: "\u0634\u0645\u0627\u0631\u0647 \u0645\u0648\u0628\u0627\u06CC\u0644 \u0648 \u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
      }
      const cleanPhone = phoneNumber.trim().replace(/[^\d+]/g, "");
      const record = otpStore.get(cleanPhone);
      const now = Date.now();
      if (!record) {
        return res.status(400).json({ error: "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u0647 \u06CC\u0627 \u062F\u0631\u062E\u0648\u0627\u0633\u062A \u0646\u0634\u062F\u0647 \u0627\u0633\u062A. \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F." });
      }
      if (record.lockedUntil && now < record.lockedUntil) {
        const waitSec = Math.ceil((record.lockedUntil - now) / 1e3);
        return res.status(429).json({ error: `\u062D\u0633\u0627\u0628 \u0645\u0648\u0642\u062A\u0627\u064B \u0642\u0641\u0644 \u0627\u0633\u062A. ${waitSec} \u062B\u0627\u0646\u06CC\u0647 \u0628\u0639\u062F \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F.` });
      }
      if (now > record.expiresAt) {
        otpStore.delete(cleanPhone);
        return res.status(400).json({ error: "\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u0647 \u0627\u0633\u062A. \u062F\u0631\u062E\u0648\u0627\u0633\u062A \u0645\u062C\u062F\u062F \u0627\u0631\u0633\u0627\u0644 \u06A9\u0646\u06CC\u062F." });
      }
      if (record.code !== String(code).trim()) {
        record.attempts = (record.attempts || 0) + 1;
        if (record.attempts >= 4) {
          record.lockedUntil = now + 5 * 60 * 1e3;
          return res.status(429).json({ error: "\u062A\u0639\u062F\u0627\u062F \u062A\u0644\u0627\u0634\u200C\u0647\u0627\u06CC \u0627\u0634\u062A\u0628\u0627\u0647 \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0628\u0648\u062F. \u062D\u0633\u0627\u0628 \u06F5 \u062F\u0642\u06CC\u0642\u0647 \u0642\u0641\u0644 \u0634\u062F." });
        }
        return res.status(400).json({
          error: `\u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F \u0648\u0627\u0631\u062F \u0634\u062F\u0647 \u0627\u0634\u062A\u0628\u0627\u0647 \u0627\u0633\u062A. (\u062A\u0644\u0627\u0634 ${record.attempts} \u0627\u0632 \u06F4)`
        });
      }
      otpStore.delete(cleanPhone);
      let existingProfile = await userStore.getProfile(cleanPhone);
      if (!existingProfile) {
        const nowIso = (/* @__PURE__ */ new Date()).toISOString();
        existingProfile = {
          userId: cleanPhone,
          hashedPhone: maskPhoneNumber(cleanPhone),
          phoneNumber: cleanPhone,
          isLoggedIn: true,
          name: studentName && studentName.trim() ? studentName.trim() : "\u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u06A9\u0648\u0634\u0627",
          avatar: "fox",
          stars: 0,
          xp: 0,
          level: 1,
          streakDays: 1,
          solvedCount: 0,
          scannedImagesCount: 0,
          unlockedBadges: [],
          chapterMastery: {
            patterns: 0,
            place_value: 0,
            fractions: 0,
            multiplication_division: 0,
            perimeter_area: 0,
            regrouping: 0,
            statistics: 0,
            advanced_multiplication: 0
          },
          history: [],
          createdAt: nowIso,
          updatedAt: nowIso,
          serverVersion: 1
        };
        await userStore.saveProfile(existingProfile);
      }
      const sessionToken = signSessionToken(cleanPhone);
      res.json({
        success: true,
        message: "\u0648\u0631\u0648\u062F \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0627\u0646\u062C\u0627\u0645 \u0634\u062F.",
        token: sessionToken,
        profile: existingProfile
      });
    } catch (err) {
      console.error("Error verifying OTP:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0628\u0631\u0631\u0633\u06CC \u06A9\u062F \u062A\u0627\u06CC\u06CC\u062F" });
    }
  });
  router.post("/api/auth/logout", requireStudentAuth, (req, res) => {
    const token = req.sessionToken;
    if (token) {
      revokeSessionToken(token);
    }
    res.json({ success: true, message: "\u0646\u0634\u0633\u062A \u06A9\u0627\u0631\u0628\u0631\u06CC \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0628\u0633\u062A\u0647 \u0648 \u0628\u0627\u0637\u0644 \u0634\u062F." });
  });
  router.get("/api/user/profile", requireStudentAuth, async (req, res) => {
    try {
      const authPhone = req.authenticatedPhone;
      const requestedPhone = typeof req.query.phone === "string" ? req.query.phone.trim().replace(/[^\d+]/g, "") : authPhone;
      if (requestedPhone !== authPhone) {
        return res.status(403).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632 \u0628\u0647 \u067E\u0631\u0648\u0641\u0627\u06CC\u0644 \u06A9\u0627\u0631\u0628\u0631 \u062F\u06CC\u06AF\u0631." });
      }
      const profile = await userStore.getProfile(authPhone);
      if (!profile) {
        return res.status(404).json({ error: "\u067E\u0631\u0648\u0641\u0627\u06CC\u0644 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F." });
      }
      res.json({ success: true, profile });
    } catch (err) {
      console.error("Error fetching user profile:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u067E\u0631\u0648\u0641\u0627\u06CC\u0644" });
    }
  });
  router.post("/api/user/sync", requireStudentAuth, async (req, res) => {
    try {
      const authPhone = req.authenticatedPhone;
      const { phoneNumber, profile } = req.body;
      if (!profile) {
        return res.status(400).json({ error: "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC \u0646\u0627\u0642\u0635 \u0627\u0633\u062A." });
      }
      const cleanPhone = phoneNumber ? String(phoneNumber).trim().replace(/[^\d+]/g, "") : authPhone;
      if (cleanPhone !== authPhone) {
        return res.status(403).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632 \u0628\u0647 \u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC \u062D\u0633\u0627\u0628 \u062F\u06CC\u06AF\u0631." });
      }
      const { mergedProfile, conflictResolved } = await userStore.syncProgress(authPhone, profile);
      const publicBoardId = `stu_${import_crypto3.default.createHash("sha256").update(authPhone).digest("hex").slice(0, 12)}`;
      const existingLeaderboard = leaderboardStore.get(publicBoardId);
      leaderboardStore.set(publicBoardId, {
        id: publicBoardId,
        name: mergedProfile.name || "\u062F\u0627\u0646\u0634\u200C\u0622\u0645\u0648\u0632 \u06A9\u0648\u0634\u0627",
        avatar: mergedProfile.avatar || "fox",
        phoneNumber: "",
        stars: mergedProfile.stars || 0,
        level: mergedProfile.level || 1,
        solvedCount: mergedProfile.solvedCount || 0,
        weeklyStars: Math.max(existingLeaderboard?.weeklyStars || 0, mergedProfile.stars || 0),
        monthlyStars: Math.max(existingLeaderboard?.monthlyStars || 0, mergedProfile.stars || 0),
        yearlyStars: Math.max(existingLeaderboard?.yearlyStars || 0, mergedProfile.stars || 0),
        unlockedBadges: mergedProfile.unlockedBadges || [],
        chapterMastery: mergedProfile.chapterMastery || {},
        lastActive: (/* @__PURE__ */ new Date()).toISOString()
      });
      res.json({ success: true, mergedProfile, conflictResolved });
    } catch (err) {
      console.error("Error syncing user progress:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0647\u0645\u06AF\u0627\u0645\u200C\u0633\u0627\u0632\u06CC \u067E\u06CC\u0634\u0631\u0641\u062A" });
    }
  });
  router.delete("/api/user/data", requireStudentAuth, async (req, res) => {
    try {
      const authPhone = req.authenticatedPhone;
      const sessionToken = req.sessionToken;
      const cleanPhone = req.body?.phoneNumber ? String(req.body.phoneNumber).trim().replace(/[^\d+]/g, "") : authPhone;
      if (cleanPhone !== authPhone) {
        return res.status(403).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632 \u0628\u0631\u0627\u06CC \u062D\u0630\u0641 \u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631 \u062F\u06CC\u06AF\u0631." });
      }
      const publicBoardId = `stu_${import_crypto3.default.createHash("sha256").update(authPhone).digest("hex").slice(0, 12)}`;
      await userStore.deleteProfile(authPhone);
      await deleteMistakesForUser(authPhone);
      await paymentStore.deleteUserPaymentData(authPhone);
      await reportStore.deleteReportsForUser(authPhone);
      leaderboardStore.delete(authPhone);
      leaderboardStore.delete(publicBoardId);
      otpStore.delete(authPhone);
      if (sessionToken) revokeSessionToken(sessionToken);
      revokeAllSessionsForUser(authPhone);
      res.json({
        success: true,
        erasedAt: (/* @__PURE__ */ new Date()).toISOString(),
        deletedScope: ["profile", "mistakes", "leaderboard", "otp", "sessions", "reports", "payment_history"],
        message: "\u062A\u0645\u0627\u0645 \u0627\u0637\u0644\u0627\u0639\u0627\u062A\u060C \u0633\u0648\u0627\u0628\u0642 \u0622\u0645\u0648\u0632\u0634\u06CC\u060C \u06AF\u0632\u0627\u0631\u0634\u200C\u0647\u0627 \u0648 \u0646\u0634\u0633\u062A\u200C\u0647\u0627\u06CC \u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u067E\u0627\u06A9 \u0634\u062F."
      });
    } catch {
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u067E\u0627\u06A9\u200C\u0633\u0627\u0632\u06CC \u062F\u0627\u062F\u0647\u200C\u0647\u0627\u06CC \u06A9\u0627\u0631\u0628\u0631" });
    }
  });
  return router;
}

// src/server/routes/subscriptionRouter.ts
var import_crypto5 = __toESM(require("crypto"), 1);
var import_express3 = __toESM(require("express"), 1);

// src/services/storeVerifier.ts
var import_crypto4 = __toESM(require("crypto"), 1);
var PAYLOAD_HMAC_SECRET = (process.env.PAYMENT_PAYLOAD_SECRET || "").trim() || SESSION_JWT_SECRET;
var bazaarAccessTokenCache = null;
function createSignedDeveloperPayload(params) {
  const claims = {
    iid: params.intentId,
    uid: params.userId,
    pid: params.planId,
    prv: params.provider,
    nonce: import_crypto4.default.randomBytes(8).toString("hex"),
    exp: Math.floor(Date.now() / 1e3) + (params.ttlSeconds || 7200)
  };
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const sig = import_crypto4.default.createHmac("sha256", PAYLOAD_HMAC_SECRET).update(body).digest("base64url");
  return `od1.${body}.${sig}`;
}
function verifySignedDeveloperPayload(payload, expected) {
  if (!payload || typeof payload !== "string") {
    return { valid: false, reason: "missing_payload" };
  }
  const parts = payload.trim().split(".");
  if (parts.length !== 3 || parts[0] !== "od1") {
    return { valid: false, reason: "malformed_payload" };
  }
  const [, body, sig] = parts;
  const expectedSig = import_crypto4.default.createHmac("sha256", PAYLOAD_HMAC_SECRET).update(body).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !import_crypto4.default.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: "invalid_signature" };
  }
  try {
    const claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!claims?.iid || !claims?.uid || !claims?.pid || typeof claims.exp !== "number") {
      return { valid: false, reason: "incomplete_claims" };
    }
    if (Math.floor(Date.now() / 1e3) > claims.exp) {
      return { valid: false, reason: "expired_payload" };
    }
    if (expected?.userId && claims.uid !== expected.userId) {
      return { valid: false, reason: "user_mismatch" };
    }
    if (expected?.planId && claims.pid !== expected.planId) {
      return { valid: false, reason: "plan_mismatch" };
    }
    if (expected?.provider && claims.prv !== expected.provider) {
      return { valid: false, reason: "provider_mismatch" };
    }
    return { valid: true, claims };
  } catch {
    return { valid: false, reason: "decode_error" };
  }
}
function isSandboxBillingAllowed() {
  if (process.env.ALLOW_SANDBOX_BILLING === "true") return true;
  if (process.env.ALLOW_SANDBOX_BILLING === "false") return false;
  return !IS_PRODUCTION;
}
function getPaymentGatewayStatus() {
  const bazaarConfigured = Boolean(
    (process.env.BAZAAR_CLIENT_ID || "").trim() && (process.env.BAZAAR_CLIENT_SECRET || "").trim() && (process.env.BAZAAR_REFRESH_TOKEN || "").trim()
  );
  const myketConfigured = Boolean((process.env.MYKET_ACCESS_TOKEN || "").trim());
  const zarinpalConfigured = Boolean((process.env.ZARINPAL_MERCHANT_ID || "").trim());
  const zarinpalSandbox = process.env.ZARINPAL_SANDBOX === "true" || !IS_PRODUCTION;
  return {
    bazaarConfigured,
    myketConfigured,
    zarinpalConfigured,
    zarinpalSandbox,
    sandboxBillingAllowed: isSandboxBillingAllowed(),
    packageName: (process.env.BAZAAR_PACKAGE_NAME || "ir.ostaddana.math3").trim()
  };
}
async function getBazaarAccessToken() {
  if (bazaarAccessTokenCache && Date.now() < bazaarAccessTokenCache.expiresAtMs - 3e4) {
    return bazaarAccessTokenCache.token;
  }
  const clientId = (process.env.BAZAAR_CLIENT_ID || "").trim();
  const clientSecret = (process.env.BAZAAR_CLIENT_SECRET || "").trim();
  const refreshToken = (process.env.BAZAAR_REFRESH_TOKEN || "").trim();
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("BAZAAR_NOT_CONFIGURED");
  }
  const form = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken
  });
  const res = await fetch("https://pardakht.cafebazaar.ir/devapi/v2/auth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString()
  });
  const data = await res.json();
  if (!res.ok || !data?.access_token) {
    throw new Error(data?.error_description || "\u062E\u0637\u0627 \u062F\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u062A\u0648\u06A9\u0646 \u062F\u0633\u062A\u0631\u0633\u06CC \u0627\u0632 \u0633\u0631\u0648\u0631 \u06A9\u0627\u0641\u0647\u200C\u0628\u0627\u0632\u0627\u0631");
  }
  const expiresInSec = Number(data.expires_in) || 3600;
  bazaarAccessTokenCache = {
    token: data.access_token,
    expiresAtMs: Date.now() + expiresInSec * 1e3
  };
  return data.access_token;
}
async function verifyBazaarPurchase(params) {
  const status = getPaymentGatewayStatus();
  const token = params.purchaseToken.trim();
  if (!status.bazaarConfigured) {
    if (isSandboxBillingAllowed() && token.startsWith("sandbox_bazaar_")) {
      return {
        valid: true,
        mode: "sandbox",
        orderId: `BZ-SANDBOX-${Date.now()}`,
        gatewayRefId: token,
        consumed: params.billingType === "consumable"
      };
    }
    return {
      valid: false,
      mode: "live",
      statusCode: 503,
      error: "\u0627\u062D\u0631\u0627\u0632 \u0647\u0648\u06CC\u062A \u0633\u0631\u0648\u0631 \u06A9\u0627\u0641\u0647\u200C\u0628\u0627\u0632\u0627\u0631 \u0647\u0646\u0648\u0632 \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0645\u062D\u06CC\u0637\u06CC \u0641\u0639\u0627\u0644 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A."
    };
  }
  try {
    const accessToken = await getBazaarAccessToken();
    const pkg = (process.env.BAZAAR_PACKAGE_NAME || "ir.ostaddana.math3").trim();
    const encodedSku = encodeURIComponent(params.sku);
    const encodedTok = encodeURIComponent(token);
    const url = params.billingType === "subscription" ? `https://pardakht.cafebazaar.ir/devapi/v2/api/applications/${pkg}/subscriptions/${encodedSku}/purchases/${encodedTok}/?access_token=${encodeURIComponent(accessToken)}` : `https://pardakht.cafebazaar.ir/devapi/v2/api/validate/${pkg}/inapp/${encodedSku}/purchases/${encodedTok}/?access_token=${encodeURIComponent(accessToken)}`;
    const res = await fetch(url, { method: "GET" });
    const data = await res.json();
    if (!res.ok) {
      return {
        valid: false,
        mode: "live",
        statusCode: res.status === 404 ? 400 : 502,
        error: data?.error_description || data?.error || "\u0631\u0633\u06CC\u062F \u062E\u0631\u06CC\u062F \u062F\u0631 \u0633\u0631\u0648\u0631 \u06A9\u0627\u0641\u0647\u200C\u0628\u0627\u0632\u0627\u0631 \u062A\u0627\u06CC\u06CC\u062F \u0646\u0634\u062F."
      };
    }
    if (typeof data.purchaseState === "number" && data.purchaseState !== 0) {
      return {
        valid: false,
        mode: "live",
        statusCode: 402,
        error: "\u0627\u06CC\u0646 \u062A\u0631\u0627\u06A9\u0646\u0634 \u062F\u0631 \u06A9\u0627\u0641\u0647\u200C\u0628\u0627\u0632\u0627\u0631 \u0644\u063A\u0648 \u06CC\u0627 \u0628\u0627\u0632\u067E\u0631\u062F\u0627\u062E\u062A \u0634\u062F\u0647 \u0627\u0633\u062A."
      };
    }
    if (data.validUntilTimestampMsec && Number(data.validUntilTimestampMsec) < Date.now()) {
      return {
        valid: false,
        mode: "live",
        statusCode: 402,
        error: "\u0645\u0647\u0644\u062A \u0627\u06CC\u0646 \u0627\u0634\u062A\u0631\u0627\u06A9 \u062F\u0631 \u06A9\u0627\u0641\u0647\u200C\u0628\u0627\u0632\u0627\u0631 \u0628\u0647 \u067E\u0627\u06CC\u0627\u0646 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A."
      };
    }
    return {
      valid: true,
      mode: "live",
      orderId: data.orderId || `BZ-${token.slice(0, 12)}`,
      gatewayRefId: token,
      purchaseTimeMillis: Number(data.purchaseTime) || Date.now(),
      consumed: data.consumptionState === 0
    };
  } catch (err) {
    return {
      valid: false,
      mode: "live",
      statusCode: 502,
      error: err?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0627\u0631\u062A\u0628\u0627\u0637 \u0628\u0627 \u0648\u0628\u200C\u0633\u0631\u0648\u06CC\u0633 \u06A9\u0627\u0641\u0647\u200C\u0628\u0627\u0632\u0627\u0631"
    };
  }
}
async function verifyMyketPurchase(params) {
  const status = getPaymentGatewayStatus();
  const token = params.purchaseToken.trim();
  if (!status.myketConfigured) {
    if (isSandboxBillingAllowed() && token.startsWith("sandbox_myket_")) {
      return {
        valid: true,
        mode: "sandbox",
        orderId: `MK-SANDBOX-${Date.now()}`,
        gatewayRefId: token,
        consumed: params.billingType === "consumable"
      };
    }
    return {
      valid: false,
      mode: "live",
      statusCode: 503,
      error: "\u062A\u0648\u06A9\u0646 \u0648\u0628\u200C\u0633\u0631\u0648\u06CC\u0633 \u0645\u0627\u06CC\u06A9\u062A (MYKET_ACCESS_TOKEN) \u062F\u0631 \u0633\u0631\u0648\u0631 \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A."
    };
  }
  try {
    const pkg = (process.env.MYKET_PACKAGE_NAME || "ir.ostaddana.math3").trim();
    const myketToken = (process.env.MYKET_ACCESS_TOKEN || "").trim();
    const resourceType = params.billingType === "subscription" ? "subscriptions" : "products";
    const url = `https://developer.myket.ir/api/applications/${pkg}/purchases/${resourceType}/${encodeURIComponent(
      params.sku
    )}/tokens/${encodeURIComponent(token)}`;
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "X-Access-Token": myketToken,
        Accept: "application/json"
      }
    });
    const data = await res.json();
    if (!res.ok) {
      return {
        valid: false,
        mode: "live",
        statusCode: res.status === 404 ? 400 : 502,
        error: data?.message || "\u0631\u0633\u06CC\u062F \u062E\u0631\u06CC\u062F \u0627\u0632 \u0633\u0648\u06CC \u0633\u0631\u0648\u0631 \u0645\u0627\u06CC\u06A9\u062A \u062A\u0627\u06CC\u06CC\u062F \u0646\u0634\u062F."
      };
    }
    if (typeof data.purchaseState === "number" && data.purchaseState !== 0) {
      return {
        valid: false,
        mode: "live",
        statusCode: 402,
        error: "\u0627\u06CC\u0646 \u0633\u0641\u0627\u0631\u0634 \u062F\u0631 \u0645\u0627\u06CC\u06A9\u062A \u0644\u063A\u0648 \u06CC\u0627 \u0645\u0633\u062A\u0631\u062F \u0634\u062F\u0647 \u0627\u0633\u062A."
      };
    }
    return {
      valid: true,
      mode: "live",
      orderId: data.orderId || `MK-${token.slice(0, 12)}`,
      gatewayRefId: token,
      purchaseTimeMillis: Number(data.purchaseTime) || Date.now(),
      consumed: data.consumptionState === 0
    };
  } catch (err) {
    return {
      valid: false,
      mode: "live",
      statusCode: 502,
      error: err?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0627\u0631\u062A\u0628\u0627\u0637 \u0628\u0627 \u0633\u0631\u0648\u0631 \u0645\u0627\u06CC\u06A9\u062A"
    };
  }
}
async function requestZarinpalPayment(params) {
  const status = getPaymentGatewayStatus();
  if (!status.zarinpalConfigured) {
    if (isSandboxBillingAllowed()) {
      const mockAuthority = `A000000000000000000000000000${Date.now().toString().slice(-8)}`;
      const sep = params.callbackUrl.includes("?") ? "&" : "?";
      return {
        success: true,
        mode: "sandbox",
        authority: mockAuthority,
        redirectUrl: `${params.callbackUrl}${sep}Authority=${encodeURIComponent(mockAuthority)}&Status=OK&sandbox=1`
      };
    }
    return {
      success: false,
      mode: "live",
      error: "\u0634\u0646\u0627\u0633\u0647 \u067E\u0630\u06CC\u0631\u0646\u062F\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 (ZARINPAL_MERCHANT_ID) \u062F\u0631 \u0633\u0631\u0648\u0631 \u062A\u0646\u0638\u06CC\u0645 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A."
    };
  }
  const host = status.zarinpalSandbox ? "https://sandbox.zarinpal.com" : "https://api.zarinpal.com";
  const startPayHost = status.zarinpalSandbox ? "https://sandbox.zarinpal.com/pg/StartPay" : "https://www.zarinpal.com/pg/StartPay";
  try {
    const res = await fetch(`${host}/pg/v4/payment/request.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        merchant_id: (process.env.ZARINPAL_MERCHANT_ID || "").trim(),
        amount: params.amountRial,
        callback_url: params.callbackUrl,
        description: params.description,
        metadata: params.mobile ? { mobile: params.mobile } : void 0
      })
    });
    const data = await res.json();
    const authority = data?.data?.authority;
    if (res.ok && data?.data?.code === 100 && authority) {
      return {
        success: true,
        mode: status.zarinpalSandbox ? "sandbox" : "live",
        authority,
        redirectUrl: `${startPayHost}/${authority}`
      };
    }
    return {
      success: false,
      mode: status.zarinpalSandbox ? "sandbox" : "live",
      error: data?.errors?.message || "\u0627\u06CC\u062C\u0627\u062F \u062A\u0631\u0627\u06A9\u0646\u0634 \u062F\u0631 \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F."
    };
  } catch (err) {
    return {
      success: false,
      mode: status.zarinpalSandbox ? "sandbox" : "live",
      error: err?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644"
    };
  }
}
async function verifyZarinpalPayment(params) {
  const status = getPaymentGatewayStatus();
  if (!status.zarinpalConfigured) {
    if (isSandboxBillingAllowed() && params.authority.startsWith("A000")) {
      return {
        valid: true,
        mode: "sandbox",
        gatewayRefId: `ZP-SANDBOX-${Date.now().toString().slice(-6)}`,
        orderId: params.authority
      };
    }
    return {
      valid: false,
      mode: "live",
      statusCode: 503,
      error: "\u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u0631\u0648\u06CC \u0633\u0631\u0648\u0631 \u067E\u06CC\u06A9\u0631\u0628\u0646\u062F\u06CC \u0646\u0634\u062F\u0647 \u0627\u0633\u062A."
    };
  }
  const host = status.zarinpalSandbox ? "https://sandbox.zarinpal.com" : "https://api.zarinpal.com";
  try {
    const res = await fetch(`${host}/pg/v4/payment/verify.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        merchant_id: (process.env.ZARINPAL_MERCHANT_ID || "").trim(),
        amount: params.expectedAmountRial,
        authority: params.authority.trim()
      })
    });
    const data = await res.json();
    const code = data?.data?.code;
    if (res.ok && (code === 100 || code === 101)) {
      return {
        valid: true,
        mode: status.zarinpalSandbox ? "sandbox" : "live",
        gatewayRefId: String(data.data.ref_id || params.authority),
        orderId: params.authority
      };
    }
    return {
      valid: false,
      mode: status.zarinpalSandbox ? "sandbox" : "live",
      statusCode: 402,
      error: data?.errors?.message || "\u062A\u0627\u06CC\u06CC\u062F \u062A\u0631\u0627\u06A9\u0646\u0634 \u062A\u0648\u0633\u0637 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F."
    };
  } catch (err) {
    return {
      valid: false,
      mode: status.zarinpalSandbox ? "sandbox" : "live",
      statusCode: 502,
      error: err?.message || "\u062E\u0637\u0627 \u062F\u0631 \u0627\u0633\u062A\u0639\u0644\u0627\u0645 \u0648\u0636\u0639\u06CC\u062A \u062A\u0631\u0627\u06A9\u0646\u0634 \u0627\u0632 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644"
    };
  }
}
function resolvePlanSku(plan, provider) {
  switch (provider) {
    case "bazaar":
      return plan.skuBazaar;
    case "myket":
      return plan.skuMyket;
    case "zarinpal":
      return plan.zarinpalSku;
    default:
      return plan.id;
  }
}

// src/server/routes/subscriptionRouter.ts
function escapeHtml(raw) {
  return String(raw).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function buildZarinpalCallbackHtml(params) {
  const safeTitle = escapeHtml(params.title);
  const safeMessage = escapeHtml(params.message);
  const safeRef = params.refId ? escapeHtml(params.refId) : "";
  const safePlan = params.planTitle ? escapeHtml(params.planTitle) : "";
  const appReturnUrl = params.ok ? "ir.ostaddana.math3://payment-result?status=success" : "ir.ostaddana.math3://payment-result?status=failed";
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body { font-family: Tahoma, sans-serif; background: #FBF6EC; color: #26354D; margin: 0; padding: 24px; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { max-width: 420px; width: 100%; background: #fff; border-radius: 24px; padding: 28px; box-shadow: 0 12px 32px rgba(38,53,77,0.12); text-align: center; border: 2px solid ${params.ok ? "#34D399" : "#FBBF24"}; }
    .icon { font-size: 48px; margin-bottom: 12px; }
    h1 { font-size: 20px; margin: 0 0 10px; }
    p { font-size: 14px; line-height: 1.8; color: #475569; margin: 0 0 16px; }
    .meta { background: #F8FAFC; border-radius: 12px; padding: 12px; font-size: 12px; color: #334155; margin-bottom: 18px; }
    .btn { display: inline-block; text-decoration: none; background: ${params.ok ? "#059669" : "#D97706"}; color: #fff; padding: 12px 22px; border-radius: 14px; font-weight: bold; font-size: 14px; margin: 4px; }
    .btn-sec { background: #E2E8F0; color: #1E293B; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">${params.ok ? "\u{1F31F}" : "\u26A0\uFE0F"}</div>
    <h1>${safeTitle}</h1>
    <p>${safeMessage}</p>
    ${safeRef || safePlan ? `<div class="meta">${safePlan ? `<div>\u0637\u0631\u062D: <strong>${safePlan}</strong></div>` : ""}${safeRef ? `<div>\u06A9\u062F \u067E\u06CC\u06AF\u06CC\u0631\u06CC: <strong>${safeRef}</strong></div>` : ""}</div>` : ""}
    <div>
      <a class="btn" href="${appReturnUrl}">\u0628\u0627\u0632\u06AF\u0634\u062A \u0628\u0647 \u0627\u067E\u0644\u06CC\u06A9\u06CC\u0634\u0646 \u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627</a>
      <a class="btn btn-sec" href="/">\u0646\u0633\u062E\u0647 \u0648\u0628</a>
    </div>
  </div>
</body>
</html>`;
}
async function verifyAndApplyStorePurchase(params) {
  const { userId, provider } = params;
  let plan = params.planId ? findPricingPlanById(params.planId) : void 0;
  if (!plan && params.sku) {
    plan = findPricingPlanBySku(params.sku);
  }
  if (!plan || plan.id === "free") {
    return { ok: false, statusCode: 400, error: "\u0637\u0631\u062D \u06CC\u0627 \u0634\u0646\u0627\u0633\u0647 \u0645\u062D\u0635\u0648\u0644 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." };
  }
  const resolvedSku = resolvePlanSku(plan, provider);
  let matchedIntent = params.intentId ? await paymentStore.getIntent(params.intentId) : null;
  if (params.developerPayload) {
    const payloadCheck = verifySignedDeveloperPayload(params.developerPayload, {
      userId,
      planId: plan.id,
      provider
    });
    if (!payloadCheck.valid) {
      return {
        ok: false,
        statusCode: 403,
        error: "\u0627\u0645\u0636\u0627\u06CC \u0627\u0645\u0646\u06CC\u062A\u06CC \u0631\u0633\u06CC\u062F \u062E\u0631\u06CC\u062F \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A \u06CC\u0627 \u0645\u062A\u0639\u0644\u0642 \u0628\u0647 \u0627\u06CC\u0646 \u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u0646\u06CC\u0633\u062A."
      };
    }
    if (!matchedIntent && payloadCheck.claims?.iid) {
      matchedIntent = await paymentStore.getIntent(payloadCheck.claims.iid);
    }
  }
  const rawTokenOrRef = (params.purchaseToken || params.authority || "").trim();
  if (!rawTokenOrRef) {
    return { ok: false, statusCode: 400, error: "\u062A\u0648\u06A9\u0646 \u06CC\u0627 \u06A9\u062F \u067E\u06CC\u06AF\u06CC\u0631\u06CC \u062A\u0631\u0627\u06A9\u0646\u0634 \u0627\u0631\u0633\u0627\u0644 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." };
  }
  const receiptKey = buildReceiptKey(provider, rawTokenOrRef);
  const existingTx = await paymentStore.getVerifiedByReceiptKey(receiptKey);
  if (existingTx) {
    if (existingTx.userId !== userId) {
      return {
        ok: false,
        statusCode: 409,
        error: "\u0627\u06CC\u0646 \u0631\u0633\u06CC\u062F \u062E\u0631\u06CC\u062F \u0642\u0628\u0644\u0627\u064B \u0628\u0631\u0627\u06CC \u062D\u0633\u0627\u0628 \u06A9\u0627\u0631\u0628\u0631\u06CC \u062F\u06CC\u06AF\u0631\u06CC \u062B\u0628\u062A \u0634\u062F\u0647 \u0627\u0633\u062A."
      };
    }
    const existingProfile = await getOrCreateStoredProfile(userId);
    return {
      ok: true,
      statusCode: 200,
      alreadyProcessed: true,
      transaction: existingTx,
      profile: existingProfile
    };
  }
  const expectedAmountRial = matchedIntent?.finalPriceRial || plan.priceRial;
  const expectedAmountToman = matchedIntent?.finalPriceToman || plan.priceToman;
  let verification;
  if (provider === "bazaar") {
    verification = await verifyBazaarPurchase({
      sku: resolvedSku,
      purchaseToken: rawTokenOrRef,
      billingType: plan.billingType
    });
  } else if (provider === "myket") {
    verification = await verifyMyketPurchase({
      sku: resolvedSku,
      purchaseToken: rawTokenOrRef,
      billingType: plan.billingType
    });
  } else if (provider === "zarinpal") {
    verification = await verifyZarinpalPayment({
      authority: rawTokenOrRef,
      expectedAmountRial
    });
  } else if (provider === "manual") {
    if (!isSandboxBillingAllowed()) {
      return {
        ok: false,
        statusCode: 402,
        error: "\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC \u062F\u0633\u062A\u06CC \u062F\u0631 \u0646\u0633\u062E\u0647 \u0646\u0647\u0627\u06CC\u06CC \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0627\u0632 \u06A9\u0627\u0641\u0647\u200C\u0628\u0627\u0632\u0627\u0631\u060C \u0645\u0627\u06CC\u06A9\u062A \u06CC\u0627 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u0627\u0642\u062F\u0627\u0645 \u06A9\u0646\u06CC\u062F."
      };
    }
    verification = {
      valid: true,
      mode: "sandbox",
      orderId: `MANUAL-${Date.now()}`,
      gatewayRefId: rawTokenOrRef,
      consumed: true
    };
  } else {
    return { ok: false, statusCode: 400, error: "\u062F\u0631\u06AF\u0627\u0647 \u067E\u0631\u062F\u0627\u062E\u062A \u0646\u0627\u0645\u0639\u062A\u0628\u0631 \u0627\u0633\u062A." };
  }
  if (!verification.valid) {
    if (matchedIntent) {
      await paymentStore.markIntentStatus(matchedIntent.intentId, "failed");
    }
    return {
      ok: false,
      statusCode: verification.statusCode || 402,
      error: verification.error || "\u062A\u0627\u06CC\u06CC\u062F \u062A\u0631\u0627\u06A9\u0646\u0634 \u0627\u0632 \u0633\u0648\u06CC \u0633\u0631\u0648\u06CC\u0633 \u067E\u0631\u062F\u0627\u062E\u062A \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F."
    };
  }
  const stored = await getOrCreateStoredProfile(userId);
  const updatedProfile = activatePlan(stored, plan.id);
  const profileToSave = {
    ...stored,
    ...updatedProfile,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  await userStore.saveProfile(profileToSave);
  const txRecord = {
    transactionId: `TXN_${Date.now()}_${import_crypto5.default.randomBytes(3).toString("hex").toUpperCase()}`,
    receiptKey,
    intentId: matchedIntent?.intentId,
    provider,
    userId,
    planId: plan.id,
    sku: resolvedSku,
    purchaseToken: provider === "bazaar" || provider === "myket" ? rawTokenOrRef : void 0,
    orderId: verification.orderId,
    gatewayRefId: verification.gatewayRefId || rawTokenOrRef,
    amountToman: expectedAmountToman,
    amountRial: expectedAmountRial,
    verifiedAt: (/* @__PURE__ */ new Date()).toISOString(),
    consumed: Boolean(verification.consumed || plan.billingType === "consumable"),
    mode: verification.mode
  };
  await paymentStore.saveVerifiedTransaction(txRecord);
  if (matchedIntent) {
    await paymentStore.markIntentStatus(matchedIntent.intentId, "completed");
  }
  return {
    ok: true,
    statusCode: 200,
    alreadyProcessed: false,
    transaction: txRecord,
    profile: profileToSave
  };
}
function createSubscriptionRouter() {
  const router = import_express3.default.Router();
  router.post("/api/subscription/activate-test", async (req, res) => {
    if (!ADMIN_SECRET) {
      return res.status(503).json({ error: "ADMIN_SECRET \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0633\u0631\u0648\u0631 \u062A\u0639\u0631\u06CC\u0641 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." });
    }
    if (!isValidAdminSecretHeader(req.headers["x-admin-secret"] || req.headers["authorization"])) {
      return res.status(403).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632 (Admin Secret \u0646\u0627\u0645\u0639\u062A\u0628\u0631)" });
    }
    const { userId, planId = "yearly" } = req.body;
    if (!userId) {
      return res.status(400).json({ error: "\u0634\u0646\u0627\u0633\u0647 \u06A9\u0627\u0631\u0628\u0631 (userId \u06CC\u0627 phone) \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
    }
    try {
      const stored = await getOrCreateStoredProfile(userId);
      const updated = activatePlan(stored, planId);
      await userStore.saveProfile({ ...stored, ...updated });
      return res.json({
        success: true,
        message: "\u0627\u0634\u062A\u0631\u0627\u06A9 \u062A\u0633\u062A\u06CC \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0631\u0648\u06CC \u0633\u0631\u0648\u0631 \u0641\u0639\u0627\u0644 \u0634\u062F.",
        profile: updated
      });
    } catch (err) {
      console.error("Error activating test subscription:", err);
      return res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC \u0627\u0634\u062A\u0631\u0627\u06A9 \u0622\u0632\u0645\u0627\u06CC\u0634\u06CC" });
    }
  });
  router.get("/api/subscription/plans", (req, res) => {
    res.json({
      success: true,
      plans: PRICING_PLANS,
      baseDollarRateToman: 24e4,
      activeFestival: "\u062A\u062E\u0641\u06CC\u0641 \u0648\u06CC\u0698\u0647 \u0633\u0627\u0644 \u062A\u062D\u0635\u06CC\u0644\u06CC \u06F1\u06F4\u06F0\u06F4-\u06F1\u06F4\u06F0\u06F5",
      gateways: getPaymentGatewayStatus()
    });
  });
  router.get("/api/payments/status", (req, res) => {
    res.json({
      success: true,
      ...getPaymentGatewayStatus()
    });
  });
  router.post("/api/subscription/validate-coupon", (req, res) => {
    const { code, planId } = req.body;
    const cleanCode = (code || "").trim().toUpperCase();
    const coupon = DISCOUNT_COUPONS[cleanCode];
    if (!coupon) {
      return res.status(400).json({ error: "\u06A9\u062F \u062A\u062E\u0641\u06CC\u0641 \u0648\u0627\u0631\u062F \u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A \u06CC\u0627 \u0645\u0646\u0642\u0636\u06CC \u0634\u062F\u0647 \u0627\u0633\u062A." });
    }
    const plan = findPricingPlanById(planId);
    const basePrice = plan ? plan.priceToman : 0;
    const discountAmount = Math.round(basePrice * coupon.percent / 100);
    const finalPrice = Math.max(0, basePrice - discountAmount);
    res.json({
      valid: true,
      code: cleanCode,
      percent: coupon.percent,
      label: coupon.label,
      originalPrice: basePrice,
      discountAmount,
      finalPrice,
      finalPriceRial: finalPrice * 10
    });
  });
  router.post("/api/payments/intent", requireStudentAuth, async (req, res) => {
    try {
      const authenticatedPhone = req.authenticatedPhone;
      const { planId, provider = "bazaar", couponCode } = req.body || {};
      const validProviders = ["bazaar", "myket", "zarinpal", "manual"];
      if (!validProviders.includes(provider)) {
        return res.status(400).json({ error: "\u062F\u0631\u06AF\u0627\u0647 \u067E\u0631\u062F\u0627\u062E\u062A \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
      const plan = findPricingPlanById(String(planId || ""));
      if (!plan || plan.id === "free") {
        return res.status(400).json({ error: "\u0637\u0631\u062D \u0627\u0634\u062A\u0631\u0627\u06A9 \u06CC\u0627 \u0628\u0633\u062A\u0647 \u0633\u0648\u0627\u0644 \u0627\u0646\u062A\u062E\u0627\u0628\u200C\u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
      const cleanCoupon = typeof couponCode === "string" ? couponCode.trim().toUpperCase() : "";
      const coupon = cleanCoupon ? DISCOUNT_COUPONS[cleanCoupon] : void 0;
      const originalPriceToman = plan.priceToman;
      const discountToman = coupon ? Math.round(originalPriceToman * coupon.percent / 100) : 0;
      const finalPriceToman = Math.max(1e3, originalPriceToman - discountToman);
      const finalPriceRial = finalPriceToman * 10;
      const intentId = `INT_${Date.now()}_${import_crypto5.default.randomBytes(6).toString("hex")}`;
      const sku = resolvePlanSku(plan, provider);
      const developerPayload = createSignedDeveloperPayload({
        intentId,
        userId: authenticatedPhone,
        planId: plan.id,
        provider
      });
      const now = Date.now();
      const expiresAt = new Date(now + 2 * 60 * 60 * 1e3).toISOString();
      let authority;
      let redirectUrl;
      let mode = "live";
      if (provider === "zarinpal") {
        const baseAppUrl = (process.env.ZARINPAL_CALLBACK_URL || "").trim() || `${(process.env.APP_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "")}/api/payments/zarinpal/callback`;
        const zpRes = await requestZarinpalPayment({
          amountRial: finalPriceRial,
          description: `\u062E\u0631\u06CC\u062F ${plan.title} - \u0627\u067E\u0644\u06CC\u06A9\u06CC\u0634\u0646 \u0627\u0633\u062A\u0627\u062F \u062F\u0627\u0646\u0627 (${authenticatedPhone})`,
          callbackUrl: baseAppUrl,
          mobile: authenticatedPhone
        });
        if (!zpRes.success || !zpRes.authority) {
          return res.status(503).json({
            error: zpRes.error || "\u0627\u0645\u06A9\u0627\u0646 \u0627\u062A\u0635\u0627\u0644 \u0628\u0647 \u062F\u0631\u06AF\u0627\u0647 \u0632\u0631\u06CC\u0646\u200C\u067E\u0627\u0644 \u0648\u062C\u0648\u062F \u0646\u062F\u0627\u0631\u062F."
          });
        }
        authority = zpRes.authority;
        redirectUrl = zpRes.redirectUrl;
        mode = zpRes.mode;
      } else if (provider === "manual" && !isSandboxBillingAllowed()) {
        return res.status(403).json({
          error: "\u067E\u0631\u062F\u0627\u062E\u062A \u062F\u0633\u062A\u06CC \u062F\u0631 \u0646\u0633\u062E\u0647 \u0646\u0647\u0627\u06CC\u06CC \u063A\u06CC\u0631\u0641\u0639\u0627\u0644 \u0627\u0633\u062A."
        });
      }
      await paymentStore.saveIntent({
        intentId,
        userId: authenticatedPhone,
        planId: plan.id,
        billingType: plan.billingType,
        provider,
        sku,
        couponCode: coupon ? cleanCoupon : void 0,
        originalPriceToman,
        discountToman,
        finalPriceToman,
        finalPriceRial,
        developerPayload,
        authority,
        status: "created",
        createdAt: new Date(now).toISOString(),
        expiresAt
      });
      return res.json({
        success: true,
        intentId,
        provider,
        planId: plan.id,
        billingType: plan.billingType,
        sku,
        developerPayload,
        authority,
        redirectUrl,
        mode,
        amountToman: finalPriceToman,
        amountRial: finalPriceRial,
        expiresAt,
        gateways: getPaymentGatewayStatus()
      });
    } catch (err) {
      console.error("Error creating payment intent:", err);
      return res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0627\u06CC\u062C\u0627\u062F \u067E\u06CC\u0634\u200C\u0641\u0627\u06A9\u062A\u0648\u0631 \u067E\u0631\u062F\u0627\u062E\u062A" });
    }
  });
  router.post("/api/payments/verify", requireStudentAuth, async (req, res) => {
    try {
      const authenticatedPhone = req.authenticatedPhone;
      const {
        provider = "bazaar",
        planId,
        sku,
        purchaseToken,
        authority,
        developerPayload,
        intentId
      } = req.body || {};
      const result = await verifyAndApplyStorePurchase({
        userId: authenticatedPhone,
        provider,
        planId,
        sku,
        purchaseToken,
        authority,
        developerPayload,
        intentId
      });
      if (!result.ok) {
        return res.status(result.statusCode).json({ error: result.error });
      }
      return res.json({
        success: true,
        alreadyProcessed: Boolean(result.alreadyProcessed),
        transaction: result.transaction,
        subscription: result.profile?.subscription,
        profile: result.profile,
        message: result.alreadyProcessed ? "\u0627\u06CC\u0646 \u062E\u0631\u06CC\u062F \u0642\u0628\u0644\u0627\u064B \u062A\u0627\u06CC\u06CC\u062F \u0648 \u0631\u0648\u06CC \u062D\u0633\u0627\u0628 \u0634\u0645\u0627 \u0641\u0639\u0627\u0644 \u0634\u062F\u0647 \u0627\u0633\u062A." : "\u062A\u0631\u0627\u06A9\u0646\u0634 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062A\u0627\u06CC\u06CC\u062F \u0648 \u0627\u0634\u062A\u0631\u0627\u06A9 \u0634\u0645\u0627 \u0641\u0639\u0627\u0644 \u0634\u062F! \u{1F31F}"
      });
    } catch (err) {
      console.error("Error verifying purchase:", err);
      return res.status(500).json({ error: "\u062E\u0637\u0627\u06CC \u0633\u0631\u0648\u0631 \u062F\u0631 \u062A\u0627\u06CC\u06CC\u062F \u062E\u0631\u06CC\u062F" });
    }
  });
  router.post("/api/payments/restore", requireStudentAuth, async (req, res) => {
    try {
      const authenticatedPhone = req.authenticatedPhone;
      const purchases = Array.isArray(req.body?.purchases) ? req.body.purchases.slice(0, 20) : [];
      if (purchases.length === 0) {
        const currentProfile = await getOrCreateStoredProfile(authenticatedPhone);
        return res.json({
          success: true,
          restoredCount: 0,
          alreadyProcessedCount: 0,
          skippedCount: 0,
          profile: currentProfile
        });
      }
      let restoredCount = 0;
      let alreadyProcessedCount = 0;
      let skippedCount = 0;
      let latestProfile = await getOrCreateStoredProfile(authenticatedPhone);
      for (const item of purchases) {
        if (!item || !item.purchaseToken || item.provider !== "bazaar" && item.provider !== "myket") {
          skippedCount++;
          continue;
        }
        const outcome = await verifyAndApplyStorePurchase({
          userId: authenticatedPhone,
          provider: item.provider,
          planId: item.planId,
          sku: item.sku,
          purchaseToken: item.purchaseToken,
          developerPayload: item.developerPayload
        });
        if (outcome.ok) {
          if (outcome.alreadyProcessed) alreadyProcessedCount++;
          else restoredCount++;
          if (outcome.profile) latestProfile = outcome.profile;
        } else {
          skippedCount++;
        }
      }
      return res.json({
        success: true,
        restoredCount,
        alreadyProcessedCount,
        skippedCount,
        profile: latestProfile,
        subscription: latestProfile.subscription
      });
    } catch (err) {
      console.error("Error restoring store purchases:", err);
      return res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0628\u0627\u0632\u06CC\u0627\u0628\u06CC \u062E\u0631\u06CC\u062F\u0647\u0627\u06CC \u0642\u0628\u0644\u06CC" });
    }
  });
  router.get("/api/payments/history", requireStudentAuth, async (req, res) => {
    try {
      const authenticatedPhone = req.authenticatedPhone;
      const transactions = await paymentStore.getUserTransactions(authenticatedPhone);
      return res.json({
        success: true,
        transactions: transactions.map((t) => ({
          transactionId: t.transactionId,
          provider: t.provider,
          planId: t.planId,
          sku: t.sku,
          gatewayRefId: t.gatewayRefId,
          amountToman: t.amountToman,
          verifiedAt: t.verifiedAt,
          mode: t.mode
        }))
      });
    } catch {
      return res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u062A\u0627\u0631\u06CC\u062E\u0686\u0647 \u062A\u0631\u0627\u06A9\u0646\u0634\u200C\u0647\u0627" });
    }
  });
  router.get("/api/payments/zarinpal/callback", async (req, res) => {
    const authority = typeof req.query.Authority === "string" ? req.query.Authority.trim() : "";
    const status = typeof req.query.Status === "string" ? req.query.Status.trim() : "";
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (!authority || status !== "OK") {
      return res.status(200).send(
        buildZarinpalCallbackHtml({
          ok: false,
          title: "\u067E\u0631\u062F\u0627\u062E\u062A \u0644\u063A\u0648 \u0634\u062F",
          message: "\u062A\u0631\u0627\u06A9\u0646\u0634 \u062A\u0648\u0633\u0637 \u06A9\u0627\u0631\u0628\u0631 \u0644\u063A\u0648 \u0634\u062F \u06CC\u0627 \u062F\u0631\u06AF\u0627\u0647 \u0628\u0627\u0646\u06A9\u06CC \u0622\u0646 \u0631\u0627 \u062A\u0627\u06CC\u06CC\u062F \u0646\u06A9\u0631\u062F. \u0647\u06CC\u0686 \u0645\u0628\u0644\u063A\u06CC \u0627\u0632 \u062D\u0633\u0627\u0628 \u0634\u0645\u0627 \u06A9\u0633\u0631 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A."
        })
      );
    }
    const intent = await paymentStore.getIntentByAuthority(authority);
    if (!intent) {
      return res.status(404).send(
        buildZarinpalCallbackHtml({
          ok: false,
          title: "\u062A\u0631\u0627\u06A9\u0646\u0634 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F",
          message: "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u0627\u06CC\u0646 \u062A\u0631\u0627\u06A9\u0646\u0634 \u062F\u0631 \u0633\u0631\u0648\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F \u06CC\u0627 \u0645\u0647\u0644\u062A \u0622\u0646 \u0628\u0647 \u067E\u0627\u06CC\u0627\u0646 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A."
        })
      );
    }
    const result = await verifyAndApplyStorePurchase({
      userId: intent.userId,
      provider: "zarinpal",
      planId: intent.planId,
      authority,
      intentId: intent.intentId
    });
    if (!result.ok) {
      return res.status(200).send(
        buildZarinpalCallbackHtml({
          ok: false,
          title: "\u062E\u0637\u0627 \u062F\u0631 \u062A\u0627\u06CC\u06CC\u062F \u067E\u0631\u062F\u0627\u062E\u062A",
          message: result.error || "\u062A\u0627\u06CC\u06CC\u062F \u067E\u0631\u062F\u0627\u062E\u062A \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F. \u062F\u0631 \u0635\u0648\u0631\u062A \u06A9\u0633\u0631 \u0648\u062C\u0647\u060C \u0645\u0628\u0644\u063A \u0638\u0631\u0641 \u06F7\u06F2 \u0633\u0627\u0639\u062A \u0628\u0647 \u062D\u0633\u0627\u0628 \u0634\u0645\u0627 \u0628\u0627\u0632\u0645\u06CC\u200C\u06AF\u0631\u062F\u062F."
        })
      );
    }
    const plan = findPricingPlanById(intent.planId);
    return res.status(200).send(
      buildZarinpalCallbackHtml({
        ok: true,
        title: "\u067E\u0631\u062F\u0627\u062E\u062A \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0627\u0646\u062C\u0627\u0645 \u0634\u062F!",
        message: "\u0627\u0634\u062A\u0631\u0627\u06A9 \u0637\u0644\u0627\u06CC\u06CC \u0634\u0645\u0627 \u0641\u0639\u0627\u0644 \u0634\u062F. \u0627\u06A9\u0646\u0648\u0646 \u0645\u06CC\u200C\u062A\u0648\u0627\u0646\u06CC\u062F \u0628\u0647 \u0627\u067E\u0644\u06CC\u06A9\u06CC\u0634\u0646 \u0628\u0631\u06AF\u0631\u062F\u06CC\u062F.",
        refId: result.transaction?.gatewayRefId,
        planTitle: plan?.title
      })
    );
  });
  router.post("/api/subscription/purchase", requireStudentAuth, async (req, res) => {
    try {
      const authenticatedPhone = req.authenticatedPhone;
      const { planId, platform = "manual", gatewayRefId, purchaseToken, developerPayload, intentId } = req.body || {};
      if (!planId) {
        return res.status(400).json({ error: "\u0637\u0631\u062D \u0627\u0634\u062A\u0631\u0627\u06A9 \u0645\u0634\u062E\u0635 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      const plan = findPricingPlanById(String(planId));
      if (!plan || plan.id === "free") {
        return res.status(400).json({ error: "\u0637\u0631\u062D \u0627\u0646\u062A\u062E\u0627\u0628\u06CC \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
      const tokenOrRef = (purchaseToken || gatewayRefId || "").trim();
      if (IS_PRODUCTION && !tokenOrRef) {
        return res.status(402).json({
          error: "\u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC \u0627\u0634\u062A\u0631\u0627\u06A9 \u062F\u0631 \u0646\u0633\u062E\u0647 \u0646\u0647\u0627\u06CC\u06CC \u062A\u0646\u0647\u0627 \u067E\u0633 \u0627\u0632 \u062A\u0627\u06CC\u06CC\u062F \u0631\u0633\u0645\u06CC \u062A\u0631\u0627\u06A9\u0646\u0634 \u0627\u0632 \u062F\u0631\u06AF\u0627\u0647 \u067E\u0631\u062F\u0627\u062E\u062A \u06CC\u0627 \u0645\u0627\u0631\u06A9\u062A \u0627\u0646\u062C\u0627\u0645 \u0645\u06CC\u200C\u0634\u0648\u062F."
        });
      }
      const provider = platform === "bazaar" || platform === "myket" || platform === "zarinpal" ? platform : "manual";
      const result = await verifyAndApplyStorePurchase({
        userId: authenticatedPhone,
        provider,
        planId: plan.id,
        purchaseToken: tokenOrRef || `sandbox_manual_${Date.now()}`,
        developerPayload,
        intentId
      });
      if (!result.ok) {
        return res.status(result.statusCode).json({ error: result.error });
      }
      return res.json({
        success: true,
        transactionId: result.transaction?.transactionId,
        platform: provider,
        planId: plan.id,
        subscription: result.profile?.subscription,
        profile: result.profile,
        message: "\u0627\u0634\u062A\u0631\u0627\u06A9 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0641\u0639\u0627\u0644 \u0634\u062F. \u0628\u0647 \u062C\u0645\u0639 \u0645\u0634\u062A\u0631\u06A9\u06CC\u0646 \u0637\u0644\u0627\u06CC\u06CC \u0622\u0645\u0648\u0632\u06AF\u0627\u0631 \u062E\u0648\u0634 \u0622\u0645\u062F\u06CC\u062F! \u{1F31F}"
      });
    } catch (err) {
      console.error("Error processing subscription purchase:", err);
      return res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0641\u0639\u0627\u0644\u200C\u0633\u0627\u0632\u06CC \u0627\u0634\u062A\u0631\u0627\u06A9" });
    }
  });
  return router;
}

// src/server/routes/questionBankRouter.ts
var import_express4 = __toESM(require("express"), 1);
var lastAutoGrowAt = 0;
var AUTO_GROW_COOLDOWN_MS = 5 * 60 * 1e3;
var MAX_DAILY_AI_AUTOGROW = 6;
var autoGrowAiTracker = { date: getTodayKey(), count: 0 };
function createQuestionBankRouter() {
  const router = import_express4.default.Router();
  router.get("/api/questions", async (req, res) => {
    try {
      const chapterId = req.query.chapterId || "patterns";
      const difficulty = req.query.difficulty || void 0;
      const questions = await questionBankService.getQuestions(chapterId, difficulty);
      res.json({ success: true, chapterId, difficulty, count: questions.length, questions });
    } catch (err) {
      console.error("Error fetching questions:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u0633\u0648\u0627\u0644\u0627\u062A" });
    }
  });
  router.get("/api/questions/random", async (req, res) => {
    try {
      const chapterId = req.query.chapterId || "patterns";
      const difficulty = req.query.difficulty || void 0;
      const count = parseInt(req.query.count, 10) || 5;
      const questions = await questionBankService.getRandomQuestions(chapterId, difficulty, count);
      res.json({ success: true, chapterId, difficulty, count: questions.length, questions });
    } catch (err) {
      console.error("Error fetching random questions:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u0633\u0648\u0627\u0644\u0627\u062A \u062A\u0635\u0627\u062F\u0641\u06CC" });
    }
  });
  router.post("/api/questions/answer", async (req, res) => {
    try {
      const { questionId, isCorrect } = req.body;
      if (questionId) {
        await questionBankService.recordAnswer(questionId, Boolean(isCorrect));
      }
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062B\u0628\u062A \u067E\u0627\u0633\u062E" });
    }
  });
  router.post("/api/report-answer", async (req, res) => {
    try {
      const { sessionId, messageId, question, aiResponse, issueType, explanation, userId, timestamp } = req.body;
      if (!messageId || !question || !aiResponse || !issueType || !userId) {
        return res.status(400).json({
          error: "\u0627\u0637\u0644\u0627\u0639\u0627\u062A \u06AF\u0632\u0627\u0631\u0634 \u0646\u0627\u0642\u0635 \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u062A\u0645\u0627\u0645\u06CC \u0641\u06CC\u0644\u062F\u0647\u0627\u06CC \u0627\u0644\u0632\u0627\u0645\u06CC \u0631\u0627 \u0627\u0631\u0633\u0627\u0644 \u06A9\u0646\u06CC\u062F."
        });
      }
      const validTypes = ["wrong_calculation", "wrong_method", "irrelevant", "inappropriate"];
      if (!validTypes.includes(issueType)) {
        return res.status(400).json({ error: "\u0646\u0648\u0639 \u0627\u0634\u06A9\u0627\u0644 \u0627\u0646\u062A\u062E\u0627\u0628\u06CC \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
      const rateCheck = await checkRateLimit(userId, 10, 3600, "reports_user");
      if (!rateCheck.success) {
        return res.status(429).json({
          error: "\u062A\u0639\u062F\u0627\u062F \u06AF\u0632\u0627\u0631\u0634\u200C\u0647\u0627\u06CC \u0634\u0645\u0627 \u062F\u0631 \u0627\u06CC\u0646 \u0633\u0627\u0639\u062A \u0628\u06CC\u0634 \u0627\u0632 \u062D\u062F \u0645\u062C\u0627\u0632 (\u062D\u062F\u0627\u06A9\u062B\u0631 \u06F1\u06F0 \u06AF\u0632\u0627\u0631\u0634 \u062F\u0631 \u0633\u0627\u0639\u062A) \u0627\u0633\u062A. \u0644\u0637\u0641\u0627\u064B \u0628\u0639\u062F\u0627\u064B \u062F\u0648\u0628\u0627\u0631\u0647 \u062A\u0644\u0627\u0634 \u06A9\u0646\u06CC\u062F."
        });
      }
      const saved = await reportStore.saveReport({
        sessionId: sessionId || "default_session",
        messageId,
        question,
        aiResponse,
        issueType,
        explanation,
        userId,
        timestamp: timestamp || Date.now()
      });
      res.json({
        success: true,
        message: "\u06AF\u0632\u0627\u0631\u0634 \u0634\u0645\u0627 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062B\u0628\u062A \u0634\u062F.",
        reportId: saved.id
      });
    } catch (err) {
      console.error("[Report API Exception]:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062B\u0628\u062A \u06AF\u0632\u0627\u0631\u0634 \u067E\u0627\u0633\u062E \u0627\u0634\u062A\u0628\u0627\u0647" });
    }
  });
  router.get("/api/admin/reports", async (req, res) => {
    try {
      if (!ADMIN_SECRET) {
        return res.status(503).json({ error: "ADMIN_SECRET \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0633\u0631\u0648\u0631 \u062A\u0639\u0631\u06CC\u0641 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      if (!isValidAdminSecretHeader(req.headers["x-admin-secret"] || req.headers["authorization"])) {
        return res.status(401).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632. \u06A9\u0644\u06CC\u062F \u0627\u062F\u0645\u06CC\u0646 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
      const { status, issueType, search } = req.query;
      const reports = await reportStore.getAllReports({ status, issueType, search });
      res.json({ success: true, count: reports.length, reports });
    } catch (err) {
      console.error("[Admin Reports Exception]:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u0644\u06CC\u0633\u062A \u06AF\u0632\u0627\u0631\u0634\u200C\u0647\u0627" });
    }
  });
  router.post("/api/admin/reports/action", async (req, res) => {
    try {
      if (!ADMIN_SECRET) {
        return res.status(503).json({ error: "ADMIN_SECRET \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0633\u0631\u0648\u0631 \u062A\u0639\u0631\u06CC\u0641 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      if (!isValidAdminSecretHeader(req.headers["x-admin-secret"] || req.headers["authorization"])) {
        return res.status(401).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632. \u06A9\u0644\u06CC\u062F \u0627\u062F\u0645\u06CC\u0646 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
      const { reportKey, action } = req.body;
      if (!reportKey || !action) {
        return res.status(400).json({ error: "\u0634\u0646\u0627\u0633\u0647 \u06AF\u0632\u0627\u0631\u0634 \u0648 \u0646\u0648\u0639 \u0639\u0645\u0644\u06CC\u0627\u062A \u0627\u0644\u0632\u0627\u0645\u06CC \u0627\u0633\u062A." });
      }
      if (action === "mark_reviewed") {
        await reportStore.markReviewed(reportKey);
        return res.json({ success: true, message: "\u06AF\u0632\u0627\u0631\u0634 \u0628\u0647 \u0639\u0646\u0648\u0627\u0646 \u0628\u0631\u0631\u0633\u06CC\u200C\u0634\u062F\u0647 \u0639\u0644\u0627\u0645\u062A\u200C\u06AF\u0630\u0627\u0631\u06CC \u0634\u062F." });
      } else if (action === "delete") {
        await reportStore.deleteReport(reportKey);
        return res.json({ success: true, message: "\u06AF\u0632\u0627\u0631\u0634 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062D\u0630\u0641 \u0634\u062F." });
      } else {
        return res.status(400).json({ error: "\u0646\u0648\u0639 \u0639\u0645\u0644\u06CC\u0627\u062A \u0645\u0634\u062E\u0635 \u0634\u062F\u0647 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
    } catch (err) {
      console.error("[Admin Report Action Exception]:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0627\u0646\u062C\u0627\u0645 \u0639\u0645\u0644\u06CC\u0627\u062A \u0631\u0648\u06CC \u06AF\u0632\u0627\u0631\u0634" });
    }
  });
  router.post("/api/questions/:id/flag", async (req, res) => {
    try {
      const questionId = req.params.id;
      const { reason = "\u06AF\u0632\u0627\u0631\u0634 \u0627\u0634\u06A9\u0627\u0644 \u062A\u0648\u0633\u0637 \u06A9\u0627\u0631\u0628\u0631" } = req.body;
      const result = await questionBankService.flagQuestion(questionId, reason);
      if (!result) {
        return res.status(404).json({ error: "\u0633\u0648\u0627\u0644 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F" });
      }
      res.json({
        success: true,
        message: "\u0633\u0648\u0627\u0644 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u06AF\u0632\u0627\u0631\u0634 \u0648 \u0645\u0648\u0642\u062A\u0627\u064B \u0627\u0632 \u0686\u0631\u062E\u0647 \u0622\u0632\u0645\u0648\u0646 \u062E\u0627\u0631\u062C \u06AF\u0631\u062F\u06CC\u062F.",
        questionId
      });
    } catch (err) {
      console.error("Error flagging question:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062B\u0628\u062A \u06AF\u0632\u0627\u0631\u0634 \u0633\u0648\u0627\u0644" });
    }
  });
  router.post("/api/questions/:id/approve", async (req, res) => {
    try {
      if (!ADMIN_SECRET) {
        return res.status(503).json({ error: "ADMIN_SECRET \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0633\u0631\u0648\u0631 \u062A\u0639\u0631\u06CC\u0641 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      if (!isValidAdminSecretHeader(req.headers["x-admin-secret"] || req.headers["authorization"])) {
        return res.status(401).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632. \u06A9\u0644\u06CC\u062F \u0627\u062F\u0645\u06CC\u0646 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
      const questionId = req.params.id;
      const result = await questionBankService.approveQuestion(questionId);
      if (!result) {
        return res.status(404).json({ error: "\u0633\u0648\u0627\u0644 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F" });
      }
      res.json({
        success: true,
        message: "\u0633\u0648\u0627\u0644 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062A\u0627\u06CC\u06CC\u062F \u0648 \u0628\u0647 \u0628\u0627\u0646\u06A9 \u0631\u0633\u0645\u06CC \u0627\u0636\u0627\u0641\u0647 \u0634\u062F.",
        question: result
      });
    } catch (err) {
      console.error("Error approving question:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062A\u0627\u06CC\u06CC\u062F \u0633\u0648\u0627\u0644" });
    }
  });
  router.post("/api/questions/:id/reject", async (req, res) => {
    try {
      if (!ADMIN_SECRET) {
        return res.status(503).json({ error: "ADMIN_SECRET \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0633\u0631\u0648\u0631 \u062A\u0639\u0631\u06CC\u0641 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." });
      }
      if (!isValidAdminSecretHeader(req.headers["x-admin-secret"] || req.headers["authorization"])) {
        return res.status(401).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632. \u06A9\u0644\u06CC\u062F \u0627\u062F\u0645\u06CC\u0646 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
      }
      const questionId = req.params.id;
      const { reason = "\u0631\u062F \u062A\u0648\u0633\u0637 \u06A9\u0627\u0631\u0634\u0646\u0627\u0633 \u0645\u062D\u062A\u0648\u0627" } = req.body;
      const result = await questionBankService.rejectQuestion(questionId, reason);
      if (!result) {
        return res.status(404).json({ error: "\u0633\u0648\u0627\u0644 \u0645\u0648\u0631\u062F \u0646\u0638\u0631 \u06CC\u0627\u0641\u062A \u0646\u0634\u062F" });
      }
      res.json({ success: true, message: "\u0633\u0648\u0627\u0644 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0631\u062F \u0634\u062F.", questionId });
    } catch (err) {
      console.error("Error rejecting question:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0631\u062F \u0633\u0648\u0627\u0644" });
    }
  });
  router.post("/api/questions/generate", async (req, res) => {
    try {
      const { chapterId = "patterns", difficulty = "medium", existingTitles = [], count = 5 } = req.body;
      const preStats = await questionBankService.getStats();
      if (preStats.remainingCapacity <= 0) {
        return res.json({
          success: true,
          limitReached: true,
          generatedCount: 0,
          newQuestions: [],
          stats: preStats,
          message: `\u0628\u0627\u0646\u06A9 \u0633\u0648\u0627\u0644\u0627\u062A \u0628\u0647 \u0633\u0642\u0641 \u06A9\u0627\u0645\u0644 (${preStats.maxQuestions} \u0633\u0648\u0627\u0644) \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A.`
        });
      }
      const identity = tokenManager.resolveIdentity(req);
      const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;
      const tmCheck = await tokenManager.checkAndConsumeRequest(identity, storedProfile, "question_bank");
      const safeCount = Math.min(5, Math.max(3, Number(count) || 5), preStats.remainingCapacity);
      const { saved, stats } = await generateAndPersistQuestionBatch(
        chapterId,
        difficulty,
        existingTitles,
        safeCount,
        !tmCheck.allowed,
        identity
      );
      res.json({
        success: true,
        limitReached: stats.remainingCapacity <= 0,
        quotaFallbackUsed: !tmCheck.allowed,
        generatedCount: saved.length,
        newQuestions: saved,
        stats,
        message: `\u062A\u0639\u062F\u0627\u062F ${saved.length} \u0633\u0648\u0627\u0644 \u062C\u062F\u06CC\u062F \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u062F\u0631 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u0630\u062E\u06CC\u0631\u0647 \u0634\u062F.`
      });
    } catch (err) {
      console.error("Error generating questions batch:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0641\u0631\u0622\u06CC\u0646\u062F \u062A\u0648\u0644\u06CC\u062F \u0633\u0648\u0627\u0644" });
    }
  });
  router.post("/api/questions/auto-grow", async (req, res) => {
    try {
      const preStats = await questionBankService.getStats();
      if (preStats.remainingCapacity <= 0) {
        return res.json({
          success: true,
          limitReached: true,
          skipped: false,
          generatedCount: 0,
          newQuestions: [],
          stats: preStats,
          message: "\u0628\u0627\u0646\u06A9 \u0633\u0648\u0627\u0644\u0627\u062A \u0628\u0647 \u0638\u0631\u0641\u06CC\u062A \u0646\u0647\u0627\u06CC\u06CC \u06F5\u06F0\u06F0\u06F0 \u0633\u0648\u0627\u0644 \u0631\u0633\u06CC\u062F\u0647 \u0627\u0633\u062A."
        });
      }
      const now = Date.now();
      if (now - lastAutoGrowAt < AUTO_GROW_COOLDOWN_MS) {
        return res.json({
          success: true,
          skipped: true,
          generatedCount: 0,
          newQuestions: [],
          stats: preStats,
          message: "\u0631\u0634\u062F \u062E\u0648\u062F\u06A9\u0627\u0631 \u0628\u0647\u200C\u062A\u0627\u0632\u06AF\u06CC \u0627\u0646\u062C\u0627\u0645 \u0634\u062F\u0647 \u0627\u0633\u062A."
        });
      }
      lastAutoGrowAt = now;
      const today = getTodayKey();
      if (autoGrowAiTracker.date !== today) {
        autoGrowAiTracker = { date: today, count: 0 };
      }
      const budgetOk = await tokenManager.isGlobalBudgetAvailable();
      const useDeterministicOnly = !budgetOk || autoGrowAiTracker.count >= MAX_DAILY_AI_AUTOGROW;
      if (!useDeterministicOnly) {
        autoGrowAiTracker.count += 1;
      }
      const { chapterId, difficulty } = await questionBankService.pickNextGrowthTarget();
      const existingInBucket = await questionBankService.getQuestions(chapterId, difficulty);
      const recentTitles = existingInBucket.slice(-5).map((q) => q.question);
      const batchCount = Math.min(5, preStats.remainingCapacity);
      const { saved, stats } = await generateAndPersistQuestionBatch(
        chapterId,
        difficulty,
        recentTitles,
        batchCount,
        useDeterministicOnly
      );
      res.json({
        success: true,
        skipped: false,
        limitReached: stats.remainingCapacity <= 0,
        chapterId,
        difficulty,
        generatedCount: saved.length,
        newQuestions: saved,
        stats,
        message: `\u062A\u0639\u062F\u0627\u062F ${saved.length} \u0633\u0648\u0627\u0644 \u062C\u062F\u06CC\u062F \u0628\u0631\u0627\u06CC \u0641\u0635\u0644 ${chapterId} \u062A\u0648\u0644\u06CC\u062F \u0648 \u062F\u0631 \u062F\u06CC\u062A\u0627\u0628\u06CC\u0633 \u0630\u062E\u06CC\u0631\u0647 \u0634\u062F.`
      });
    } catch (err) {
      console.warn("[AutoGrow] Background generation skipped due to error:", err?.message || err);
      const stats = await questionBankService.getStats().catch(() => null);
      res.json({
        success: false,
        skipped: true,
        generatedCount: 0,
        newQuestions: [],
        stats,
        message: "\u062F\u0631 \u0627\u06CC\u0646 \u0644\u062D\u0638\u0647 \u062A\u0648\u0644\u06CC\u062F \u062E\u0648\u062F\u06A9\u0627\u0631 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F\u061B \u0633\u0648\u0627\u0644\u0627\u062A \u0630\u062E\u06CC\u0631\u0647\u200C\u0634\u062F\u0647 \u0622\u0645\u0627\u062F\u0647 \u0627\u0633\u062A\u0641\u0627\u062F\u0647 \u0647\u0633\u062A\u0646\u062F."
      });
    }
  });
  router.get("/api/questions/export-offline", async (req, res) => {
    try {
      const [questions, stats] = await Promise.all([
        questionBankService.getAllExportQuestions(),
        questionBankService.getStats()
      ]);
      res.json({ success: true, count: questions.length, stats, questions });
    } catch (err) {
      console.error("Error exporting offline question bank:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062E\u0631\u0648\u062C\u06CC \u0628\u0627\u0646\u06A9 \u0633\u0648\u0627\u0644\u0627\u062A \u0622\u0641\u0644\u0627\u06CC\u0646" });
    }
  });
  router.get("/api/questions/stats", async (req, res) => {
    try {
      const stats = await questionBankService.getStats();
      res.json({ success: true, stats });
    } catch (err) {
      console.error("Error getting question stats:", err);
      res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u062F\u0631\u06CC\u0627\u0641\u062A \u0622\u0645\u0627\u0631 \u0628\u0627\u0646\u06A9 \u0633\u0648\u0627\u0644\u0627\u062A" });
    }
  });
  return router;
}

// server.ts
var app = (0, import_express5.default)();
app.disable("x-powered-by");
app.use(import_express5.default.json({ limit: "5mb" }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "geolocation=(), usb=(), interest-cohort=()");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  next();
});
app.use((req, res, next) => {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : "";
  if (origin && isAllowedCorsOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Admin-Secret");
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }
  next();
});
app.use(
  "/api",
  createServerlessRateLimiter({
    windowSeconds: 60,
    maxRequests: 60,
    keyPrefix: "ostad_api"
  })
);
var PORT = 3e3;
app.get("/api/health", async (req, res) => {
  const geminiKey = process.env.GEMINI_API_KEY;
  const deepseekKey = process.env.DEEPSEEK_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  const kavenegarKey = process.env.KAVENEGAR_API_KEY;
  const geminiConfigured = Boolean(geminiKey && geminiKey.trim().length > 0);
  const deepseekConfigured = Boolean(deepseekKey && deepseekKey.trim().length > 0);
  const groqConfigured = Boolean(groqKey && groqKey.trim().length > 0);
  const kavenegarConfigured = Boolean(kavenegarKey && kavenegarKey.trim().length > 10);
  const globalStats = await tokenManager.getGlobalStats();
  res.json({
    status: "ok",
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    geminiConfigured,
    deepseekConfigured,
    groqConfigured,
    groqModel: groqConfigured ? process.env.GROQ_MODEL || "qwen/qwen3.8-27b" : null,
    kavenegarConfigured,
    models: PRIMARY_MODELS,
    cachedDailyTipDate: getCachedDailyTipDate(),
    tokenManager: {
      date: globalStats.date,
      requestsToday: globalStats.requests,
      blockedRequestsToday: globalStats.blockedRequests,
      cacheHitsSavedToday: globalStats.cacheHitsSaved,
      totalTokensToday: globalStats.totalTokens
    },
    message: geminiConfigured ? "\u0633\u0631\u0648\u06CC\u0633 \u0647\u0648\u0634 \u0645\u0635\u0646\u0648\u0639\u06CC \u0622\u0645\u0648\u0632\u06AF\u0627\u0631 \u0628\u0627 \u0645\u0648\u0641\u0642\u06CC\u062A \u0641\u0639\u0627\u0644 \u0648 \u0622\u0645\u0627\u062F\u0647 \u067E\u0627\u0633\u062E\u06AF\u0648\u06CC\u06CC \u0627\u0633\u062A." : "\u06A9\u0644\u06CC\u062F GEMINI_API_KEY \u06CC\u0627\u0641\u062A \u0646\u0634\u062F. \u0633\u06CC\u0633\u062A\u0645 \u062F\u0631 \u062D\u0627\u0644\u062A \u0645\u062D\u0644\u06CC \u0648 \u0641\u0627\u0644\u200C\u0628\u06A9 \u06A9\u0627\u0631 \u0645\u06CC\u200C\u06A9\u0646\u062F."
  });
});
app.get("/api/token-manager/status", async (req, res) => {
  try {
    const identity = tokenManager.resolveIdentity(req);
    const storedProfile = identity.userId ? await getOrCreateStoredProfile(identity.userId) : null;
    const status = await tokenManager.getQuotaStatus(identity, storedProfile);
    res.json({ success: true, ...status });
  } catch {
    res.status(500).json({ error: "\u062E\u0637\u0627 \u062F\u0631 \u0628\u0631\u0631\u0633\u06CC \u0648\u0636\u0639\u06CC\u062A \u0633\u0647\u0645\u06CC\u0647 \u0631\u0648\u0632\u0627\u0646\u0647" });
  }
});
app.get("/api/admin/token-stats", async (req, res) => {
  if (!ADMIN_SECRET) {
    return res.status(503).json({ error: "ADMIN_SECRET \u062F\u0631 \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u0633\u0631\u0648\u0631 \u062A\u0639\u0631\u06CC\u0641 \u0646\u0634\u062F\u0647 \u0627\u0633\u062A." });
  }
  if (!isValidAdminSecretHeader(req.headers["x-admin-secret"] || req.headers["authorization"])) {
    return res.status(401).json({ error: "\u062F\u0633\u062A\u0631\u0633\u06CC \u063A\u06CC\u0631\u0645\u062C\u0627\u0632. \u06A9\u0644\u06CC\u062F \u0627\u062F\u0645\u06CC\u0646 \u0645\u0639\u062A\u0628\u0631 \u0646\u06CC\u0633\u062A." });
  }
  const stats = await tokenManager.getGlobalStats();
  res.json({
    success: true,
    config: getTokenManagerConfig(),
    stats
  });
});
app.use(createTutorRouter());
app.use(createUserRouter());
app.use(createSubscriptionRouter());
app.use(createQuestionBankRouter());
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = import_path2.default.join(process.cwd(), "dist");
    app.use(import_express5.default.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(import_path2.default.join(distPath, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}
var server_default = app;
if (process.env.NODE_ENV !== "test" && !process.env.VITEST && !process.env.VERCEL && !process.env.SERVERLESS) {
  startServer();
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  generateGroqContent
});
//# sourceMappingURL=server.cjs.map
