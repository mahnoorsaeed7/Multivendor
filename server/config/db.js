// import fs from "node:fs";
// import { resolve } from "node:path";
// import mongoose from "mongoose";

// let memoryReplSet = null;

// export const connectDB = async () => {
//   const uri = process.env.MONGO_URI;
//   if (!uri) {
//     throw new Error("MONGO_URI is not configured");
//   }

//   try {
//     const connection = await mongoose.connect(uri, {
//       serverSelectionTimeoutMS: 3000,
//     });
//     console.log(`MongoDB Connected: ${connection.connection.host}`);
//     return connection;
//   } catch (error) {
//     if (process.env.NODE_ENV !== "production") {
//       console.log("External/local MongoDB not running. Initializing embedded replica set for local development...");
//       const { MongoMemoryReplSet } = await import("mongodb-memory-server");
//       const dbPath = resolve(process.cwd(), ".mongodb-data");
//       fs.mkdirSync(dbPath, { recursive: true });

//       memoryReplSet = await MongoMemoryReplSet.create({
//         replSet: { count: 1, storageEngine: "wiredTiger" },
//         instanceOpts: [{ port: 27017, dbPath }],
//       });

//       const baseUri = memoryReplSet.getUri();
//       const localUri = baseUri.includes("?")
//         ? baseUri.replace("?", "multivendor_db?")
//         : `${baseUri.replace(/\/$/, "")}/multivendor_db`;
//       const connection = await mongoose.connect(localUri);
//       console.log(`Local MongoDB Replica Set Connected: ${connection.connection.host}`);

//       process.on("SIGINT", async () => {
//         await mongoose.disconnect().catch(() => {});
//         await memoryReplSet?.stop().catch(() => {});
//         process.exit(0);
//       });

//       process.on("SIGTERM", async () => {
//         await mongoose.disconnect().catch(() => {});
//         await memoryReplSet?.stop().catch(() => {});
//         process.exit(0);
//       });

//       return connection;
//     }

//     throw error;
//   }
// };


// import mongoose from "mongoose";

// export const connectDB = async () => {
//   const mongoURI = process.env.MONGO_URI?.trim();

//   if (!mongoURI) {
//     throw new Error("MONGO_URI is missing from server/.env");
//   }

//   const connection = await mongoose.connect(mongoURI, {
//     serverSelectionTimeoutMS: 15000,
//   });

//   console.log(
//     `MongoDB Atlas Connected: ${connection.connection.host}`
//   );

//   return connection;
// };



import dns from "node:dns";
import mongoose from "mongoose";

// Use process-level DNS servers for MongoDB Atlas SRV resolution.
// This does not modify Windows network settings.
dns.setServers(["1.1.1.1", "8.8.8.8"]);

export const connectDB = async () => {
  const mongoURI = process.env.MONGO_URI?.trim();

  if (!mongoURI) {
    throw new Error("MONGO_URI is missing from server/.env");
  }

  const connection = await mongoose.connect(mongoURI, {
    serverSelectionTimeoutMS: 15000,
  });

  console.log(
    `MongoDB Atlas Connected: ${connection.connection.host}`
  );

  return connection;
};

