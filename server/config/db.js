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

// Use process-level DNS servers for MongoDB Atlas SRV resolution only in local
// non-Vercel development. This never alters Windows DNS settings and avoids
// overriding Vercel or production DNS resolution.
if (
  !process.env.VERCEL &&
  process.env.NODE_ENV !== "production" &&
  process.env.NODE_ENV !== "test"
) {
  dns.setServers(["1.1.1.1", "8.8.8.8"]);
}

const globalForMongoose = globalThis;
const cached =
  globalForMongoose.__mongooseCache ||
  (globalForMongoose.__mongooseCache = {
    conn: null,
    promise: null,
    listenersAttached: false,
  });

if (!cached.listenersAttached) {
  mongoose.connection.on("disconnected", () => {
    cached.conn = null;
    cached.promise = null;
  });
  cached.listenersAttached = true;
}

export const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    cached.conn = mongoose;
    return cached.conn;
  }

  if (mongoose.connection.readyState === 2 && !cached.promise) {
    await mongoose.connection.asPromise();
    cached.conn = mongoose;
    return cached.conn;
  }

  if (!cached.promise) {
    const mongoURI = process.env.MONGO_URI?.trim();

    if (!mongoURI) {
      throw new Error("MONGO_URI is not configured");
    }

    cached.promise = mongoose
      .connect(mongoURI, {
        serverSelectionTimeoutMS: 15000,
      })
      .then((connection) => {
        console.log(`MongoDB Atlas Connected: ${connection.connection.host}`);
        return connection;
      })
      .catch((error) => {
        cached.promise = null;
        cached.conn = null;
        throw error;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
};

