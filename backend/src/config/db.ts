import mongoose from "mongoose";
import { env } from "./env";

/**
 * MongoDB connection with:
 * - Exponential backoff retries (up to 5 attempts)
 * - Connection event monitoring (disconnect/reconnect/error)
 * - Graceful shutdown handler (SIGINT/SIGTERM)
 * - IPv4-first DNS resolution for ISPs with broken IPv6
 */
export async function connectDB(): Promise<void> {
  const MAX_RETRIES = 5;

  // Force IPv4 DNS resolution if not already set — fixes broken IPv6 on many ISPs
  if (!process.env.NODE_OPTIONS?.includes("dns-result-order")) {
    try {
      const dns = await import("dns");
      dns.setDefaultResultOrder("ipv4first");
      console.log("🔧 DNS set to ipv4first (fixes IPv6 connectivity issues)");
    } catch {
      // Node < 16.4, ignore
    }
  }

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await mongoose.connect(env.MONGO_URI, {
        serverSelectionTimeoutMS: 15000,
        connectTimeoutMS: 15000,
        socketTimeoutMS: 45000,
        retryWrites: true,
        retryReads: true,
        maxPoolSize: 10,        // Max connections in the pool
        minPoolSize: 2,         // Keep at least 2 connections warm
        heartbeatFrequencyMS: 10000,
        // Use directConnection for non-SRV strings
        ...(env.MONGO_URI.startsWith("mongodb+srv") ? {} : { directConnection: false }),
      });
      console.log("✅ MongoDB connected:", mongoose.connection.host);
      break;
    } catch (err: any) {
      console.error(`❌ MongoDB connection attempt ${attempt}/${MAX_RETRIES} failed:`, err.message);
      if (attempt < MAX_RETRIES) {
        const delay = Math.min(attempt * 2000, 10000);
        console.log(`⏳ Retrying in ${delay / 1000}s...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      } else {
        console.error("❌ All MongoDB connection attempts failed. Exiting.");
        process.exit(1);
      }
    }
  }

  // --- Connection event monitoring ---
  const conn = mongoose.connection;

  conn.on("disconnected", () => {
    console.warn("⚠️  MongoDB disconnected. Mongoose will auto-reconnect.");
  });

  conn.on("reconnected", () => {
    console.log("🔄 MongoDB reconnected successfully.");
  });

  conn.on("error", (err) => {
    console.error("❌ MongoDB connection error:", err.message);
  });

  // --- Ensure indexes are built ---
  try {
    // syncIndexes() creates missing indexes and drops obsolete ones
    // This ensures the text index on Question.title and compound indexes are live
    const models = mongoose.modelNames();
    for (const modelName of models) {
      await mongoose.model(modelName).syncIndexes();
    }
    console.log(`📇 MongoDB indexes synced for ${models.length} model(s)`);
  } catch (err: any) {
    // Non-fatal: indexes might already exist or the collection might not yet exist
    console.warn("⚠️  Index sync warning:", err.message);
  }

  // --- Graceful shutdown ---
  const shutdown = async (signal: string) => {
    console.log(`\n🛑 ${signal} received. Closing MongoDB connection...`);
    await mongoose.connection.close();
    console.log("✅ MongoDB connection closed gracefully.");
    process.exit(0);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}
