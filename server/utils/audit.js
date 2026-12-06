import AuditLog from "../models/AuditLog.js";

const REDACTED_KEYS = new Set([
  "password",
  "token",
  "secret",
  "cookie",
  "credential",
  "session",
  "authorization",
]);

const sanitizeMetadata = (input) => {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const clean = {};
  for (const [key, value] of Object.entries(input)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) continue;
    clean[key] = value;
  }
  return clean;
};

export const recordAuditLog = async ({
  actorId = null,
  actorType = "admin",
  action,
  targetType,
  targetId = null,
  reason = "",
  metadata = {},
  session = null,
}) => {
  const payload = {
    actorId,
    actorType,
    action,
    targetType,
    targetId,
    reason: String(reason || "").trim().slice(0, 500),
    metadata: sanitizeMetadata(metadata),
  };

  if (session) {
    const [created] = await AuditLog.create([payload], { session });
    return created;
  }
  return AuditLog.create(payload);
};
