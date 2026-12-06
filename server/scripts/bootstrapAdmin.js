import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { ADMIN_BOOTSTRAP_PHRASE, bootstrapFirstAdmin } from "../services/adminBootstrap.js";

const run = async () => {
  if (!process.env.MONGO_URI?.trim()) {
    throw new Error("MONGO_URI is not configured in server/.env");
  }

  await connectDB();

  const rl = readline.createInterface({ input, output });
  try {
    console.log("\n=== First Administrator Secure Bootstrap ===");
    console.log("Only an existing verified account can be promoted, and only when no admin exists.\n");

    const email = await rl.question("Verified account email to promote: ");
    const phrase = await rl.question(
      `Type "${ADMIN_BOOTSTRAP_PHRASE}" to confirm: `
    );

    const promoted = await bootstrapFirstAdmin({
      email,
      confirmationPhrase: phrase,
    });

    console.log(
      `\nSuccess: Account ${promoted.email} (ID: ${promoted._id}) is now the first administrator.`
    );
    console.log(
      "Sign out and sign in again (or refresh your session) so your browser loads the admin role.\n"
    );
  } finally {
    rl.close();
  }
};

run()
  .catch((error) => {
    console.error(`\nAdmin bootstrap aborted: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
