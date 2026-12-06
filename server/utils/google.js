import { OAuth2Client } from "google-auth-library";

const googleClient = new OAuth2Client();

export const verifyGoogleToken = async (idToken) => {
  if (!idToken) {
    throw new Error("Google ID token is required");
  }

  if (process.env.MOCK_EXTERNAL_SERVICES === "true") {
    try {
      const payload = JSON.parse(Buffer.from(idToken, "base64url").toString("utf8"));
      if (!payload.sub || !payload.email || !payload.name || payload.email_verified !== true) throw new Error("Invalid mock Google token");
      return payload;
    } catch { throw new Error("Mock Google token must be a base64url-encoded verified profile"); }
  }

  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();

  if (!payload) {
    throw new Error("Google token payload is missing");
  }

  return payload;
};