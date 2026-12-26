import mongoose from "mongoose";
import { env } from "./env.js";

export function isPlaceholderMongoUri() {
  return (
    !env.MONGODB_URI ||
    env.MONGODB_URI.includes("localhost:27017") ||
    env.MONGODB_URI.includes("<username>")
  );
}

export async function connectDB() {
  const conn = await mongoose.connect(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
  });
  console.log(`[AI DB] Connected to MongoDB: ${conn.connection.host}`);
  return conn;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    console.log("[AI DB] MongoDB connection closed.");
  }
}

export function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}
