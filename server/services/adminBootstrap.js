import User from "../models/User.js";
import { recordAuditLog } from "../utils/audit.js";

export const ADMIN_BOOTSTRAP_PHRASE = "PROMOTE THIS ACCOUNT TO FIRST ADMIN";

export const bootstrapFirstAdmin = async ({ email, confirmationPhrase }) => {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error("Account email is required.");
  }

  if (String(confirmationPhrase || "").trim() !== ADMIN_BOOTSTRAP_PHRASE) {
    throw new Error(
      `Confirmation phrase must match "${ADMIN_BOOTSTRAP_PHRASE}" exactly.`
    );
  }

  const existingAdminCount = await User.countDocuments({ role: "admin" });
  if (existingAdminCount > 0) {
    throw new Error(
      "An administrator account already exists. Bootstrap can only be run once to create the first administrator."
    );
  }

  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw new Error(
      "No account found with that email. Sign in first through Google OAuth, then re-run this command."
    );
  }

  if (!user.googleId || user.emailVerified === false) {
    throw new Error(
      "Account identity is not verified. Only verified accounts can be promoted to administrator."
    );
  }

  if (user.accountStatus === "suspended") {
    throw new Error("Suspended or disabled accounts cannot be promoted to administrator.");
  }

  const previousRole = user.role;
  user.role = "admin";
  if (previousRole === "seller") {
    user.shopName = "";
    user.shopDescription = "";
  }
  await user.save();

  await recordAuditLog({
    actorId: user._id,
    actorType: "cli",
    action: "ADMIN_BOOTSTRAP",
    targetType: "User",
    targetId: user._id,
    reason: "One-time first administrator CLI bootstrap",
    metadata: {
      email: user.email,
      previousRole,
      newRole: "admin",
    },
  });

  return user;
};
