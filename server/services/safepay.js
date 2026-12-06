import Safepay from "@sfpy/node-core";

let cachedClient = null;
let cachedKey = "";

export const getSafepayEnv = () => {
  const raw = String(process.env.SAFEPAY_ENV || "sandbox").trim().toLowerCase();
  if (raw === "production" || raw === "live") return "production";
  if (raw === "development" || raw === "dev") return "development";
  return "sandbox";
};

export const getSafepayHost = (env = getSafepayEnv()) => {
  if (env === "production") return "https://api.getsafepay.com";
  if (env === "development") return "https://dev.api.getsafepay.com";
  return "https://sandbox.api.getsafepay.com";
};

export const getSafepay = () => {
  const secretKey = process.env.SAFEPAY_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error("SAFEPAY_SECRET_KEY is not configured");
  }

  const env = getSafepayEnv();
  const host = getSafepayHost(env);
  const cacheKey = `${secretKey}:${host}`;

  if (!cachedClient || cachedKey !== cacheKey) {
    cachedClient = new Safepay(secretKey, { authType: "secret", host });
    cachedKey = cacheKey;
  }

  return cachedClient;
};

export default { getSafepay, getSafepayEnv, getSafepayHost };
