import mongoose from "mongoose";
import { env } from "./env.js";

const PLACEHOLDER_URIS = new Set([
  "mongodb://localhost:27017/influencer_portal",
  "mongodb+srv://<username>:<password>@<cluster>.mongodb.net/influencer_portal",
]);

let shutdownRegistered = false;

export function isPlaceholderMongoUri(uri = env.MONGODB_URI) {
  return !uri || PLACEHOLDER_URIS.has(uri) || uri.includes("<username>");
}

export async function connectDB() {
  if (isPlaceholderMongoUri()) {
    console.warn(
      "[DB] MONGODB_URI is still a placeholder. Skipping MongoDB connection; health check remains available."
    );
    return null;
  }

  try {
    const conn = await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[DB] Connected to MongoDB: ${conn.connection.host}`);

    if (!shutdownRegistered) {
      shutdownRegistered = true;
      const gracefulExit = async (signal) => {
        console.log(`[DB] ${signal} received. Closing MongoDB connection...`);
        await disconnectDB();
        process.exit(0);
      };
      process.once("SIGINT", () => gracefulExit("SIGINT"));
      process.once("SIGTERM", () => gracefulExit("SIGTERM"));
    }

    return conn;
  } catch (err) {
    console.error(`[DB] MongoDB connection failed: ${err.message}`);
    return null;
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log("[DB] MongoDB connection closed.");
  }
}
